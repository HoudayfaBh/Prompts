#!/bin/bash
# gen.sh name aspect resolution style [background] [reference.png ...]
# prompt = style-<style>.txt + <name>.txt ; skips names that already have a picture.
cd "$(dirname "$0")"; n=$1; [ -f $n.png ] && exit 0; r=""; for x in "${@:6}"; do r="$r --image-references $x"; done
for k in 1 2 3; do
  higgsfield generate create gpt_image_2_6 --prompt "$(cat style-$4.txt) $(cat $n.txt)" --quality high --aspect_ratio $2 --resolution $3 --background ${5:-opaque} --output_format png $r --wait --wait-timeout 20m > $n.log 2>&1
  u=$(grep -oE 'https://[^ "]+\.(png|webp|jpg)[^ "]*' $n.log | head -1); [ -z "$u" ] && u=$(grep -oE 'https://[^ "]+' $n.log | head -1)
  if [ -n "$u" ]; then curl -s -o $n.png "$u"; echo "$n ok"; exit 0; fi; sleep 12
done; echo "$n FAILED $(tail -1 $n.log)"
