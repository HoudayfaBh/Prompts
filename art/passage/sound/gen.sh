#!/bin/bash
# gen.sh name seconds "prompt"   -> name.mp3 (or whatever the model returns)
cd "$(dirname "$0")"; n=$1; ls $n.* >/dev/null 2>&1 && ls $n.* | grep -qv log && exit 0
for k in 1 2 3; do higgsfield generate create mirelo_text_to_audio --prompt "$3" --duration $2 --wait --wait-timeout 15m > $n.log 2>&1; u=$(grep -oE 'https://[^ "]+' $n.log | head -1); if [ -n "$u" ]; then ext=$(echo "$u" | sed -E 's/.*\.([a-z0-9]+)(\?.*)?$/\1/'); curl -s -o $n.$ext "$u"; echo "$n ok $ext"; exit 0; fi; sleep 10; done; echo "$n FAILED $(tail -2 $n.log)"
