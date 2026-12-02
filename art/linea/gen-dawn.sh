#!/bin/zsh
cd "${0:h}"
[[ -s dawn.png ]] && exit 0
higgsfield generate create gpt_image_2_6 --prompt "$(cat dawn.txt)" --aspect_ratio 21:9 --resolution 4k --quality high --background opaque --output_format png --wait --wait-timeout 20m > dawn.log 2>&1
u=$(grep -oE 'https://[^ "]+\.(png|webp|jpe?g)[^ "]*' dawn.log | head -1)
[[ -n $u ]] && curl -sfL -o dawn.png "$u" && echo "dawn ok" || { echo "dawn FAILED"; tail -3 dawn.log }
