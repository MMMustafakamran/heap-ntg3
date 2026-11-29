# heap-ntg3: Google Antigravity + angular

<!-- GENERATED from registry.json by 2-shared/qa-kit/registry.py. Do not edit: change the registry entry. -->

Docs QA harness for CopilotKit + Google Antigravity (angular): https://docs.copilotkit.ai/angular/google-antigravity. One route per doc page, doc code verbatim, one clip per page. The goal is to show doc defects; fixes that hide one are banned. Overview: [readme.md](readme.md).

## Rules

`.qa/` is the vendored copy of the shared tooling and rules (written by the sync script; never edit it here). Only the core is always loaded; open the pack for the job at hand.

@.qa/rules/CORE.md

- Building or changing a page, probing, findings: [.qa/rules/packs/build.md](.qa/rules/packs/build.md)
- Recorder actions, evidence, Notepad note: [.qa/rules/packs/clip.md](.qa/rules/packs/clip.md)
- Narration: [.qa/rules/packs/voice.md](.qa/rules/packs/voice.md)
- Doc drift and versions: [.qa/rules/packs/drift.md](.qa/rules/packs/drift.md)
- Report rows: [.qa/rules/packs/report.md](.qa/rules/packs/report.md)
- Reviewing clips: [.qa/rules/packs/review.md](.qa/rules/packs/review.md)

## This repo

- GitHub: `MMMustafakamran/heap-ntg3` (branch `main`), peer `copilotkit-antigravity-angular`.
- Ports (never 3000 / 8000):
  - **4280**: frontend (ng serve)
  - **8280**: Copilot Runtime (frontend/server.ts)
  - **8281**: agent server (backend/agent_server.py), one AG-UI endpoint per agent
  - **8284**: interrupt and sub-agents server (backend/interrupts_server.py)
  - **8285**: Gemini key/model pool
  - **8286**: MCP Apps runtime
  - **8287**: Threads runtime (frontend/server.pages.ts; only up with CPK_INTELLIGENCE_API_KEY)
  - **8288**: Voice runtime
- Keys: `GEMINI_API_KEY`, `GEMINI_POOL_KEYS`, `OPENAI_API_KEY`, `CPK_INTELLIGENCE_API_KEY`. Names in `.env.example`; values in gitignored env files locally and GitHub secrets in CI. Never print or commit them.
- Local pool keys: `backend/pool.env` (`GEMINI_POOL_KEYS`, `GEMINI_POOL_OPENAI_KEY`).
- `ng serve` type-checks: Angular TS errors are dev blockers.
- Start everything: `bash start-all.sh`. Recorder: `autorecorder/` (`npm run record -- --pages=<id>`, `doctor`); `autorecorder/core/` is generated, never edited here.
- `assignment.json` is the single record per page: status, findings, clip and Loom link, and for a finding clip its doc evidence, Notepad note and level (`finding`).
