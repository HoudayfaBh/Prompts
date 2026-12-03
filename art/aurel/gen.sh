#!/bin/bash
# gen.sh name aspect resolution [background] [reference.png ...]   (prompt = style.txt + name.txt)
cd "$(dirname "$0")"; n=$1; a=$2; r=$3; b=${4:-opaque}; shift 4 2>/dev/null; [ -f $n.png ] && exit 0
refs=""; for x in "$@"; do refs="$refs --image-references $x"; done
for k in 1 2 3; do
  higgsfield generate create gpt_image_2_6 --prompt "$(cat style.txt) $(cat $n.txt)" --quality high --aspect_ratio $a --resolution $r --background $b --output_format png $refs --wait --wait-timeout 20m > $n.log 2>&1
  u=$(grep -oE 'https://[^ "]+\.(png|webp|jpg)[^ "]*' $n.log | head -1)
  if [ -n "$u" ]; then curl -s -o $n.png "$u"; echo "$n ok"; exit 0; fi; sleep 12
done; echo "$n FAILED $(tail -2 $n.log)"
