#!/bin/bash
export PATH="/home/geni/.local/bin:$PATH"
cd /home/geni/.gemini/tmp/orch-minimal/gale-fifth-sun
rm -rf src/scenes src/render src/ui src/audio tests/scenes tests/audio
rm -f status3.txt

for W in scenes audio; do
  PROMPT=$(cat "gale-${W}-obj.txt")
  codex exec --full-auto --skip-git-repo-check --cd /home/geni/.gemini/tmp/orch-minimal/gale-fifth-sun "$PROMPT" > "gale-${W}.log" 2>&1 &
done
wait
echo "Phase 3 workers finished." > status3.txt
