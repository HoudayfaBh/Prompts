#!/bin/zsh
# gen.sh <slug>: paint one top sheet into its template -> gen/<slug>.png
cd "$(dirname "$0")"
s=$1
higgsfield generate create gpt_image_2_6 --prompt "$(cat prompts/style.txt) $(cat prompts/$s.txt)" --aspect_ratio 9:16 --quality high --resolution 4k --background opaque --image-references tpl/$s.png --wait --wait-timeout 25m --json > gen/$s.log 2>&1
u=$(grep -oE 'https://[^"]+\.(png|webp|jpg|jpeg)' gen/$s.log | head -1)
[ -n "$u" ] && curl -sL "$u" -o gen/$s.png && echo "$s ok" || echo "$s FAILED"
