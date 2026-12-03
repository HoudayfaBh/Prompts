#!/bin/bash
# gen.sh name seconds "prompt"
cd "$(dirname "$0")"; n=$1; [ -f $n.mp3 ] || [ -f $n.wav ] && exit 0
for k in 1 2 3; do
  higgsfield generate create mirelo_text_to_audio --prompt "$3 No music, no melody, no voices." --duration $2 --wait --wait-timeout 15m > $n.log 2>&1
  u=$(grep -oE 'https://[^ "]+\.(mp3|wav|m4a|ogg)[^ "]*' $n.log | head -1); [ -z "$u" ] && u=$(grep -oE 'https://[^ "]+' $n.log | head -1)
  if [ -n "$u" ]; then ext=$(echo "$u" | grep -oE '\.(mp3|wav|m4a|ogg)' | head -1); curl -s -o $n${ext:-.mp3} "$u"; echo "$n ok $ext"; exit 0; fi; sleep 10
done; echo "$n FAILED $(tail -1 $n.log)"
