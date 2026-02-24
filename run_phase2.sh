#!/bin/bash
export PATH="/home/geni/.local/bin:$PATH"
cd /home/geni/.gemini/tmp/orch-minimal/gale-fifth-sun
rm -rf src/enemies src/levels tests/enemies tests/levels
rm -f status2.txt

for W in enemies levels; do
  PROMPT=$(cat "gale-${W}-obj.txt")
  codex exec --full-auto --skip-git-repo-check --cd /home/geni/.gemini/tmp/orch-minimal/gale-fifth-sun "$PROMPT" > "gale-${W}.log" 2>&1 &
done
wait
echo "Phase 2 workers finished." > status2.txt
