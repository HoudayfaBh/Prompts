#!/bin/zsh
# gen.sh <name> <aspect> <resolution>  Reads <name>.txt, writes <name>.png (GPT Image 2.6, high).
cd "${0:h}"
n=$1 a=$2 r=$3
[[ -s $n.png ]] && exit 0
url=$(higgsfield generate create gpt_image_2_6 --prompt "$(cat $n.txt)" --aspect_ratio $a --resolution $r --quality high --background opaque --output_format png --wait --wait-timeout 15m 2>$n.log | grep -oE 'https://[^ "]+\.(png|webp|jpe?g)' | tail -1)
[[ -n $url ]] && curl -sfL -o $n.png "$url" && echo "$n ok" || { echo "$n FAILED"; tail -3 $n.log }
