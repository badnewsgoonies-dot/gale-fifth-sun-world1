#!/bin/bash
export PATH="/home/geni/.local/bin:$PATH"
cd /home/geni/.gemini/tmp/orch-minimal/gale-fifth-sun
rm -rf src/physics src/input src/beat src/combat tests/*
rm -f status.txt

for W in physics input beat combat; do
  PROMPT=$(cat "gale-${W}-obj.txt")
  codex exec --full-auto --skip-git-repo-check --cd /home/geni/.gemini/tmp/orch-minimal/gale-fifth-sun "$PROMPT" > "gale-${W}.log" 2>&1 &
done
wait
echo "All workers finished." > status.txt
