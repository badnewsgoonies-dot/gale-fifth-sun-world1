#!/bin/bash
export PATH="/home/geni/.local/bin:$PATH"
cd /home/geni/.gemini/tmp/orch-minimal/gale-fifth-sun
rm -rf src/main.ts tests/integration
rm -f status4.txt

PROMPT=$(cat "gale-integration-obj.txt")
codex exec --full-auto --skip-git-repo-check --cd /home/geni/.gemini/tmp/orch-minimal/gale-fifth-sun "$PROMPT" > "gale-integration.log" 2>&1 &

wait
echo "Integration finished." > status4.txt
