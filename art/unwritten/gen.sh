#!/bin/bash
# gen.sh name aspect resolution [reference.png]
cd "$(dirname "$0")"; n=$1; [ -f $n.png ] && exit 0; r=""; [ -n "$4" ] && r="--image $4"
for k in 1 2 3 4 5 6; do higgsfield generate create gpt_image_2_6 --prompt "$(cat $n.txt)" --quality high --aspect_ratio $2 --resolution $3 --background transparent --output_format png $r --wait --wait-timeout 20m > $n.log 2>&1; u=$(grep -oE 'https://[^ "]+' $n.log | head -1); if [ -n "$u" ]; then curl -s -o $n.png "$u"; echo "$n ok"; exit 0; fi; sleep 12; done; echo "$n FAILED $(tail -1 $n.log)"
