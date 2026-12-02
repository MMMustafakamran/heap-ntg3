# Clip pack: how the recorder films a page

Applies to every repo's `autorecorder/` (`cli.ts` → `core/engine.ts` → `actions/*.ts`; config in `config/{pages,project,selectors}.config.ts`; output in `videos/`). Commands per repo: `npm run record[:all|:list|:doctor]`.

## AUTORECORDER §1. Clips must look hand-recorded
- Scroll with the real mouse wheel. Move the cursor with the human glide helpers.
- Highlight faulty text the way a person would: drag-select it with the mouse, then pause on it.
- **Never inject anything onto the page:** no red boxes, outlines, captions, labels or arrows. All explanation goes in Notepad (and narration).
- **The terminal window at the end of failure clips is intentional, keep it.** A failed take ends with a big **Windows Terminal** window titled `Windows PowerShell` over a dimmed backdrop: a **real shell** (pwsh, or Windows PowerShell, via node-pty in the repo root; Linux CI uses the runner's preinstalled pwsh with a Windows-style prompt; bash only as a fallback) where `ls logs`, `Get-Content <log> -Tail 15` and `Select-String error <log> | select -Last 5` (bash fallback: `ls logs/`, `tail`, `grep`) on the server logs are pasted in and run live (pasted, not typed), so the viewer sees the real terminal error. It shows **only what that shell printed** (no header, no summary; the browser console stays in the `.error.log`): the recorder's own "Recorder verdict" summary goes to `videos/logs/<page-id>.error.log`, never on camera, because a page action can write that text in advance. It is not an injected overlay and reviewers never flag it. Produced by `core/engine.ts` `showFailureEvidence()` + `core/failure-terminal.ts` + `core/failure-evidence.ts` (see `qa-kit/recorder/README.md`).
- **Terminal only when it shows the error.** A failed take ends on a terminal only when a server this take touched printed an error during the take (or crashed): a compile error, a traceback, a 4xx/5xx, a refused connection. When the failure is only visible in the demo (nothing rendered, a wrong or plain-text reply) and every server log stays clean, the clip ends after the demo with no terminal. **Server terminal:** repos whose `start-all.sh` runs each server through `.qa/tools/ptyrun.cjs` show that server's own terminal (tab titled with its command, real output streamed live, wheel-scrolled up to the error; `core/server-terminal.ts`); helper logs (model key pool, typecheck, record) are never shown. Repos not on `ptyrun.cjs` yet keep the PowerShell window reading the logs.

## AUTORECORDER §2. Finding clips (❌ / ⚠️ pages)
Order: **doc (with highlight) → ide (with added code) → demo → Notepad note.**

Full clips:

1. **Doc:** the docs page under test, wheel-scrolled to each faulty snippet or sentence (empty or cut-off snippet, undefined identifier, wrong-framework code, "Not supported" banner, a missing piece). Click a language tab first if the snippet sits behind one. Drag-select each one, pause on it. Each highlight is an `evidence` mark inside the `doc` segment, so it comes before the IDE segment.
2. **IDE:** VS Code with the doc's code, scrolled through normally. **Only code that had to be added to make the page run at all** (a missing helper, file or stand-in the page never shows) is drag-selected and held ~2 s. Other HARNESS changes (agent ids, runtime URLs, ports, wiring) are not highlighted or mentioned: their `HARNESS` comment in the code is enough, the viewer reads it while it scrolls by. Set it per IDE tab with `addedText` (exact text of one added line, in the page's `ideTabs`); the recorder finds it by text, warns and skips if it isn't there. One entry per added line. Nothing added → no selection. Applies to ❌ and ⚠️ whenever the failure comes from a missing or partial snippet.
   - **Code tags:** tag harness code `ADDED:` (code the doc never gives, needed to run the page: highlighted + voiced) or `CHANGED:` (wiring: agent ids, ports, URLs, config: never highlighted, never voiced). Comment forms: `// ADDED:`, `# ADDED:`, `/* ADDED:`, `{/* ADDED:`, `<!-- ADDED:` (same for `CHANGED:`). The recorder drag-selects **every block** of `ADDED:` lines in each IDE tab file by itself (a run of tagged lines; a comment-only tag line also covers the code below it up to the first blank line, at most 6 lines; a file whose header comment says ADDED is one block: header + first lines, never the whole file), emits `mark('added', '<file>: <first line>')` per block (`added`, `added#2` ...) and holds the selection until that mark's narration line has finished (~2 s without audio). `addedText` (the exact text of one added line) is the fallback for added code without a tag; it also emits an `added` mark. Plain `HARNESS` comments select nothing.
   - A tab with added blocks, or whose range is (nearly) the whole file, is scrolled, not drag-selected: only added code is selected (a whole-file drag read as select-all to reviewers).
3. **Demo:** show the defect happening in the app (crash, error banner, nothing rendered, a plain text reply where a component should be).
4. **Notepad:** open it from the simulated taskbar and paste the note in (one Ctrl+V, not typed). It stays open until the Notepad voice-over has finished.

Level 2 (`KNOWN_ISSUE`, already reported): doc opening line → ide → demo, and the clip ends after the demo. No highlight, no Notepad.

A failed take still ends with the failure terminal (AUTORECORDER §1).

**Check every evidence text against the rendered page, not the `.md` export.** The two can differ.

CI enforces it: `tools/evidence_check.mjs` (plan job) holds a page whose `FINDING_EVIDENCE` text is not in the live page's rendered HTML, and `tools/gate.py` (after Record) retakes a finding clip once when an `evidence` checkpoint failed or the `notepad` / `notepad-closed` mark is missing, then warns.

### Notepad note

- About **5-8 lines**, always in this order: **what the doc says should happen → what happened instead → why it broke / what's missing**, then the harness fix if any. A viewer who skips the doc and code segments must still know what broke.
- **Written like the owner jots it down in a hurry**: no title line and **no finding numbers**; no capital letters at all, error names included (`ModuleNotFoundError` -> `modulenotfound`); hard tokens shortened or loose (`google-genai 2.x` -> `google genai 2`); no brackets, quotes or colons; sloppy commas (`genai 2,new`), uneven lines, shorthand (u, thru, dont); a slip or two left in. Example:
  ```
  install step only says pip install ag-ui-antigravity google-antigravity
  but subagents.py imports httpx right at the top
  httpx used to come in thru google genai 2,new genai 3 doesnt have it anymore
  so with todays versions the server just crashes on start,modulenotfound no module named httpx
  page never says to install httpx so u cant run it as written
  ```
- Package and file names keep their letters (lowercased) so the note still points at the right thing.
- **No long URLs.** Drop the scheme (`https://`, `http://`, `wss://`, `ws://`): `https://example.com/x` → `example.com/x`.
- Always pass the note through `humanizeNote()` (shared: `core/overlays/note-style.ts`) and put it in with `typeInNotepad`, which pastes it (`{ typed: true }` types it key by key). Deterministic per note. Write the note text plainly; `humanizeNote` drops titles and finding numbers, lowercases, shortens versions and strips brackets.
- `closeNotepad` keeps the window up until the clip's Notepad voice-over has finished (the `notepad` line plus its `+` lines, timed from the saved audio in `narration/audio/`); the engine names the clip per take (`setNotepadClip`).
- Chat prompts in the demo are still typed, at a slower human pace. The failure terminal's commands are pasted.
- **React Native emulator exception:** on the Android emulator the chat prompt is **pasted in one go** (one adb `input text`, via `pastePrompt()` in `actions/android.actions.ts`), no typing effect. `ANDROID_TYPE=human` switches to per-character `typeHuman` pacing. Applies to every `*/react-native` repo.
- Call `openNotepad` / `typeInNotepad` / `closeNotepad` from the page's action, not from `core/`.

## AUTORECORDER §3. Working clips (✅ pages)
- **Every clip, ✅ and ❌/⚠️, shows `VERSIONS.md`:** the core appends it as the last IDE tab (scrolled ~3 s, never selected, no mark, never spoken) unless the page lists it already; missing locally → skipped with a log line.

- No Notepad segment, no doc-evidence step.
- Exception: temperature-only pages get the temperature line highlighted and a short "temp issue" note (QA-RULES §7).

## AUTORECORDER §4. Timeline marks
- Every clip emits a mark at the start of each segment with `mark(label, detail?)` from `core/timeline.ts`. Labels in use: `doc`, `ide`, `added` (one per added-code block inside `ide`, detail = `<file>: <first line>`), `terminal`, `demo`, `action`, `click`, `sent` (the prompt went out), `waiting` (React Native: once, ~8 s after the send while the screen is unchanged), `result` (the reply was judged: finished, given up on or never came), `error`, `evidence` (one per highlighted snippet, detail = the text), `notepad`, `notepad-closed`, `failure` (failed take: the error terminal follows), `end`.
- Finding clip order: `doc` → `evidence` (inside the doc segment, before `ide`) → `ide` → `added` (each added block) → `demo` → `action` → `sent` → `waiting` → `result` → `notepad` → `notepad-closed` → `end`. On React Native the engine emits its own `action` first, so the prompt's is `action#2`.
- **Key moments are events, not marks:** the core logs `step` (prompt sent, reply started, reply finished, and every `waitStep(page, target, label)` in a page action; `step-missing` when it times out), `click` (every demo click, with the clicked element's name, a keyframe just before and ~0.6 s after) and `ui` (meaningful UI changes from an observer on the demo page: buttons, inputs, images/iframes/canvas, surfaces, error banners, text changes outside the chat; ≤ 30 per clip), each with a keyframe. Marks cut segments, so these stay events (`<clip>.events.jsonl`; the probe's `result.json` `ui` / `steps`). Schema: `qa-kit/recorder/SCHEMA.md`.
- **Run end from the network:** `core/run-watch.ts` reads the run POST's stream (AG-UI `RUN_FINISHED` / `RUN_ERROR`, or the response ending) and logs `run-started` / `run-finished` / `run-error` steps. The core reply wait (probe and take) gives up once the run has ended and the screen stayed still for `runQuietMs` (default 8 s, 3 s after an error), logging `run-finished-nothing-rendered` or `run-error: <message>`; the reply checkpoint still fails. Page actions race their own element waits with `waitForUiOrRunEnd(page, target, { timeoutMs })`. No browser network (React Native emulator): no-op.
- **Expected UI:** a page may set `expectUi` (`expectUiFor('interrupt')` or its own `{name, selector?, text?, role?, changed?}` list): checked when the reply finishes and when the page action ends, one checkpoint `ui:<name>` each. Logging only.
- The `end` mark never sits past the saved video's length.
- The timeline is saved next to the video as `<clip>.timeline.json` (schema 2: `marks` plus `checkpoints`, `keyframes`, `durationS`), with `<clip>.events.jsonl` and `<clip>.frames/`. `t` in seconds from video start. Contract: `qa-kit/recorder/SCHEMA.md`.
- Narration lines attach to these labels (VOICE). A missing mark means the clip can't be narrated. A new segment type needs a new `mark()` at its start.

## AUTORECORDER §5. Reference implementation (copy when porting)
| What | Where |
|---|---|
| `humanizeNote()`, `showDocEvidence()`, `FINDING_EVIDENCE`, `writeFinding()`, `dragSelect()` | `archive/langgraph/react/autorecorder/actions/langgraph.actions.ts` |
| Notepad overlay: `openNotepad`, `typeInNotepad` (`'\b'` = backspace), `closeNotepad` | `archive/langgraph/react/autorecorder/core/overlays/notepad.ts` |
| Timeline: `startTimeline`, `mark`, `saveTimeline` | `archive/langgraph/react/autorecorder/core/timeline.ts` |

`FINDING_EVIDENCE` entry: `{ text, caption, clickTab? }`. `text` is matched on the rendered page; `caption` goes to the recorder log only, never on screen.

Each repo is handed off alone: vendor a copy of shared recorder code into it (no `file:` deps, no sibling-folder imports). Master core: `qa-kit/recorder/core/` (`2-shared/qa-kit/sync.sh` writes it to each repo's `autorecorder/core/`, guarded by `CORE_MANIFEST.json`).
