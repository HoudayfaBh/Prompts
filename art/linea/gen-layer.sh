#!/bin/zsh
# gen-layer.sh <name>   layer-style.txt + <name>.txt -> <name>.png, transparent, 21:9 4k
cd "${0:h}"
n=$1
[[ -s $n.png ]] && exit 0
higgsfield generate create gpt_image_2_6 --prompt "$(cat layer-style.txt) $(cat $n.txt)" --aspect_ratio 21:9 --resolution 4k --quality high --background transparent --output_format png --wait --wait-timeout 20m > $n.log 2>&1
u=$(grep -oE 'https://[^ "]+\.(png|webp)[^ "]*' $n.log | head -1)
[[ -n $u ]] && curl -sfL -o $n.png "$u" && echo "$n ok" || { echo "$n FAILED"; tail -3 $n.log }
