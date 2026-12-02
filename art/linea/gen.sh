#!/bin/zsh
# gen.sh <name>   Reads style.txt + <name>.txt, writes <name>.png (GPT Image 2.6, 21:9, 4k, high).
cd "${0:h}"
n=$1
[[ -s $n.png ]] && exit 0
higgsfield generate create gpt_image_2_6 --prompt "$(cat style.txt) $(cat $n.txt)" --aspect_ratio 21:9 --resolution 4k --quality high --background opaque --output_format png --wait --wait-timeout 20m > $n.log 2>&1
u=$(grep -oE 'https://[^ "]+\.(png|webp|jpe?g)[^ "]*' $n.log | head -1)
[[ -n $u ]] && curl -sfL -o $n.png "$u" && echo "$n ok" || { echo "$n FAILED"; tail -3 $n.log }
