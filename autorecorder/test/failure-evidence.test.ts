import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  buildFailureEvidence,
  findAnchor,
  snapshotLogOffsets,
  writeFailureLog,
} from '../core/failure-evidence';
import { failureCommands, pickLogs, searchWord } from '../core/failure-terminal';

test('findAnchor prefers a traceback, then the last error-like line', () => {
  assert.equal(findAnchor(['ok', 'Traceback (most recent call last):', '  File x', 'ValueError: bad']), 1);
  assert.equal(findAnchor(['INFO started', 'GET /run 404', 'INFO idle']), 1);
  assert.equal(findAnchor(['a', 'b']), -1);
  assert.equal(findAnchor([]), -1);
});

test('log tail is sliced from the offset taken when the page started', () => {
  const dir = mkdtempSync(join(tmpdir(), 'evidence-'));
  const backend = join(dir, 'backend.log');
  writeFileSync(backend, 'old line 1\nold line 2\n');
  const logs = snapshotLogOffsets(dir);
  assert.equal(logs.length, 1);
  writeFileSync(backend, 'old line 1\nold line 2\nnew INFO\nnew Exception: boom\n');

  const ev = buildFailureEvidence({ pageId: 'p', error: 'Demo step failed: x', logs });
  const section = ev.sections.find((s) => s.title.startsWith('backend.log'))!;
  assert.deepEqual(section.lines, ['new INFO', 'new Exception: boom']);
  assert.equal(section.anchor, 1);
  assert.ok(ev.text.includes('>> new Exception: boom'));

  const file = writeFailureLog(dir, ev);
  assert.equal(readFileSync(file, 'utf8'), ev.text);
  assert.ok(file.endsWith('p.error.log'));
});

test('long logs are windowed around the anchor, not truncated at the head', () => {
  const lines = Array.from({ length: 200 }, (_, i) => (i === 150 ? 'RuntimeError: here' : `line ${i}`));
  const dir = mkdtempSync(join(tmpdir(), 'evidence-'));
  writeFileSync(join(dir, 'frontend.log'), lines.join('\n'));
  const ev = buildFailureEvidence({ pageId: 'p', error: 'x', logs: snapshotLogOffsets(dir).map((l) => ({ ...l, fromByte: 0 })), maxLines: 30 });
  const s = ev.sections.find((x) => x.title.startsWith('frontend.log'))!;
  assert.equal(s.lines.length, 30);
  assert.equal(s.lines[s.anchor], 'RuntimeError: here');
  assert.ok(s.omittedBefore > 0);
});

test('the failure terminal tails the log holding the error, without idle heartbeat lines, and searches one word', () => {
  const root = mkdtempSync(join(tmpdir(), 'evidence-root-'));
  const logs = join(root, 'logs');
  mkdirSync(logs);
  writeFileSync(join(logs, 'agent-8152.log'), 'boot\n');
  writeFileSync(join(logs, 'vite-5150.log'), 'ready\n');
  writeFileSync(join(logs, 'record.log'), 'recorder output\n');
  writeFileSync(join(logs, 'logcat.log'), 'device output\n');
  const sources = snapshotLogOffsets(join(root, 'videos'), [logs]);
  assert.deepEqual(sources.map((s) => s.title), ['agent-8152.log', 'vite-5150.log']);
  writeFileSync(join(logs, 'vite-5150.log'), 'ready\nGET / 200\n');
  writeFileSync(join(logs, 'agent-8152.log'), 'boot\nPOST /runs 200\nValueError: graph not found\nWorker stats active=0\n');

  const picked = pickLogs(sources);
  assert.equal(picked.grepLog?.title, 'agent-8152.log');

  assert.deepEqual(failureCommands('bash', root, sources), [
    'ls logs/',
    "tail -n 40 logs/agent-8152.log | grep -v 'Worker stats' | tail -n 15",
    'grep -i error logs/agent-8152.log | tail -n 5',
  ]);
  assert.deepEqual(failureCommands('powershell', root, sources), [
    'ls logs',
    "Get-Content logs\\agent-8152.log -Tail 40 | Select-String -NotMatch 'Worker stats' | select -Last 15",
    'Select-String error logs\\agent-8152.log | select -Last 5',
  ]);
});

test('the search word is the shortest plain word that finds the error line', () => {
  const root = mkdtempSync(join(tmpdir(), 'evidence-root-'));
  const logs = join(root, 'logs');
  mkdirSync(logs);
  writeFileSync(join(logs, 'agent-8152.log'), 'boot\n');
  const sources = snapshotLogOffsets(join(root, 'videos'), [logs]);
  writeFileSync(join(logs, 'agent-8152.log'), 'boot\nPOST /runs 404 Not Found\n');
  assert.equal(searchWord(sources[0]), '404');
  writeFileSync(join(logs, 'agent-8152.log'), 'boot\nrequest failed after 3 tries\n');
  assert.equal(searchWord(sources[0]), 'failed');
  assert.deepEqual(failureCommands('powershell', root, sources), [
    'ls logs',
    'Get-Content logs\\agent-8152.log -Tail 15',
    'Select-String failed logs\\agent-8152.log | select -Last 5',
  ]);
});

test('a second log is tailed only when it holds an error too', () => {
  const root = mkdtempSync(join(tmpdir(), 'evidence-root-'));
  const logs = join(root, 'logs');
  mkdirSync(logs);
  writeFileSync(join(logs, 'agent-8152.log'), 'boot\n');
  writeFileSync(join(logs, 'runtime-8151.log'), 'ready\n');
  writeFileSync(join(logs, 'web-5150.log'), 'ready\n');
  const sources = snapshotLogOffsets(join(root, 'videos'), [logs]);
  writeFileSync(join(logs, 'agent-8152.log'), 'boot\nTraceback (most recent call last):\n  File "x"\nValueError: bad\n');
  writeFileSync(join(logs, 'runtime-8151.log'), 'ready\nPOST /api 200\n');
  writeFileSync(join(logs, 'web-5150.log'), 'ready\nTypeError: fetch failed\n');
  assert.deepEqual(failureCommands('bash', root, sources), [
    'ls logs/',
    'tail -n 15 logs/agent-8152.log',
    'tail -n 15 logs/web-5150.log',
    'grep -i error logs/web-5150.log | tail -n 5',
  ]);
});

test('with no error in any log, only the log this page wrote most to is tailed and nothing is searched', () => {
  const root = mkdtempSync(join(tmpdir(), 'evidence-root-'));
  const logs = join(root, 'logs');
  mkdirSync(logs);
  writeFileSync(join(logs, 'a.log'), 'x\n');
  writeFileSync(join(logs, 'b.log'), 'y\n');
  const sources = snapshotLogOffsets(join(root, 'videos'), [logs]);
  writeFileSync(join(logs, 'a.log'), 'x\none\n');
  writeFileSync(join(logs, 'b.log'), 'y\none\ntwo\nthree\n');
  assert.deepEqual(failureCommands('bash', root, sources), ['ls logs/', 'tail -n 15 logs/b.log']);
});
