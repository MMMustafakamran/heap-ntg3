#!/usr/bin/env bash
# CI only: writes this repo's env files from the job's secrets (never logged). Called by the
# generated .github/workflows/daily.yml; this file is the repo-specific part of that workflow.
set -eu
[ -n "${GEMINI_POOL_KEYS:-}${GEMINI_POOL_OPENAI_KEY:-}" ] || echo "::warning::no Gemini/OpenAI secret set; the Antigravity agent will fail"
# HARNESS: real keys live in the pool on :8285 (job env); dummy key + base URL + local workspace dirs here.
printf 'GEMINI_API_KEY=pool\nGOOGLE_API_KEY=pool\nGOOGLE_GEMINI_BASE_URL=http://localhost:8285\nANTIGRAVITY_WORKSPACE=./.ws\nANTIGRAVITY_SAVE_DIR=./.sessions\n' > backend/.env
[ -n "${CPK_INTELLIGENCE_API_KEY:-}" ] || echo "::warning::secret CPK_INTELLIGENCE_API_KEY is not set; the threads pages will show the locked state"
