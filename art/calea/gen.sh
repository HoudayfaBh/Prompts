#!/bin/zsh
# gen.sh <name> <aspect> <quality> <resolution> <background> <prompt-file> [reference images...]
# Generates one GPT Image 2.6 still into art/calea/<name>.png (log in <name>.log).
cd "$(dirname "$0")"
name=$1 ar=$2 q=$3 res=$4 bg=$5 pf=$6; shift 6
refs=(); for r in "$@"; do refs+=(--image-references "$r"); done
higgsfield generate create gpt_image_2_6 --prompt "$(cat $pf)" --aspect_ratio $ar --quality $q --resolution $res --background $bg "${refs[@]}" --wait --wait-timeout 15m --json > $name.log 2>&1
u=$(grep -oE 'https://[^"]+\.(png|webp|jpg|jpeg)' $name.log | head -1)
[ -n "$u" ] && curl -sL "$u" -o $name.png && echo "$name ok" || echo "$name FAILED"
