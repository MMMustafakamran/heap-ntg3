#!/usr/bin/env node
// One-time per repo: move the finding tables out of autorecorder/actions/*.ts into assignment.json.
//
//   node .qa/tools/migrate_findings.mjs [--write]        (run from the repo root; needs autorecorder deps)
//
// Reads the FINDING_NOTES / FINDING_EVIDENCE / KNOWN_ISSUE exports of every actions file (with tsx, the
// same way evidence_check.mjs does) and writes them onto the matching page of assignment.json as
//   "finding": { "level": 1|2, "evidence": [...], "note": ["line", ...] }
// A recorder id that is not an assignment page id is matched by docPath (pages.config.ts) and stored
// with "page": "<recorder id>". Without --write it only prints what it would do.
// Afterwards, replace the three literals in the actions file with:
//   import { loadFindings } from '../core/findings';
//   export const { FINDING_NOTES, FINDING_EVIDENCE, KNOWN_ISSUE } = loadFindings();
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = process.cwd();
const REC = path.join(ROOT, "autorecorder");
const WRITE = process.argv.includes("--write");
const url = (p) => JSON.stringify(pathToFileURL(path.join(REC, p)).href);
const files = fs.readdirSync(path.join(REC, "actions")).filter((f) => f.endsWith(".ts"));
const code = `(async () => {
const out = { notes: {}, evidence: {}, known: [], pages: [] };
for (const f of [${files.map((f) => url("actions/" + f)).join(",")}]) {
  try {
    const m = await import(f);
    if (m.FINDING_NOTES) Object.assign(out.notes, m.FINDING_NOTES);
    if (m.FINDING_EVIDENCE) Object.assign(out.evidence, m.FINDING_EVIDENCE);
    if (m.KNOWN_ISSUE) out.known.push(...m.KNOWN_ISSUE);
  } catch (e) { console.error('skip ' + f + ': ' + e.message); }
}
const cfg = await import(${url("config/pages.config.ts")});
out.pages = cfg.PAGES.map((p) => ({ id: p.id, docPath: p.docPath ?? null }));
console.log('@@' + JSON.stringify(out));
})();
`;
const raw = execFileSync(process.execPath, [path.join(REC, "node_modules", "tsx", "dist", "cli.mjs"), "-e", code],
  { cwd: REC, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
const t = JSON.parse(raw.slice(raw.lastIndexOf("@@") + 2));

const file = path.join(ROOT, "assignment.json");
const a = JSON.parse(fs.readFileSync(file, "utf8"));
const norm = (s) => (s || "").replace(/^\/+|\/+$/g, "").toLowerCase();
const byId = new Map(a.pages.map((p) => [p.id, p]));
const byDoc = new Map(a.pages.map((p) => [norm(p.docPath), p]));
const docOf = new Map(t.pages.map((p) => [p.id, norm(p.docPath)]));
const ids = [...new Set([...Object.keys(t.notes), ...Object.keys(t.evidence), ...t.known])];
let done = 0;
const missing = [];
for (const id of ids) {
  const page = byId.get(id) ?? byDoc.get(docOf.get(id));
  if (!page) { missing.push(id); continue; }
  const f = { level: t.known.includes(id) ? 2 : 1 };
  if (page.id !== id) f.page = id;
  if (t.evidence[id]?.length) f.evidence = t.evidence[id];
  if (t.notes[id]) f.note = t.notes[id].split("\n");
  // a page filmed in several clips: one finding per clip, on the link whose clip belongs to this id
  if (page.finding && (page.finding.page ?? page.id) !== id) {
    const link = (page.links ?? []).find((l) => !l.finding);
    if (link) link.finding = f; else missing.push(id + " (no free link on " + page.id + ")");
  } else page.finding = f;
  done++;
  console.log(`  ${id} -> page ${page.id}: level ${f.level}, ${f.evidence?.length ?? 0} evidence, ${f.note?.length ?? 0} note lines`);
}
for (const m of missing) console.log(`  !! ${m}: no assignment.json page (by id or docPath); left in the actions file`);
if (WRITE) fs.writeFileSync(file, JSON.stringify(a, null, 1) + "\n");
console.log(`${done} finding(s) ${WRITE ? "written to" : "would be written to"} assignment.json, ${missing.length} unmatched`);
process.exit(missing.length ? 1 : 0);
