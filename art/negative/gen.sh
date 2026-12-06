#!/bin/zsh
# NEGATIVE photographs (higgsfield CLI).
# usage: ./gen.sh <name> <model> <aspect> "<prompt>"
cd "${0:A:h}"
name=$1 model=$2 ar=$3 prompt=$4
if [[ $model == gpt_image_2_6 ]]; then
  args=(--prompt "$prompt" --aspect_ratio $ar --resolution 2k --quality high --wait --json)
else
  args=(--prompt "$prompt" --aspect_ratio $ar --quality 2k --wait --json)
fi
echo "$prompt" > gen/$name.txt
higgsfield generate create $model "${args[@]}" > gen/$name.log 2>&1
u=$(python3 -c "import json,sys; print(json.load(open('gen/$name.log'))[0].get('result_url') or '')" 2>/dev/null)
[[ -n $u ]] && curl -s -o gen/$name.png "$u" && echo "ok $name" || { echo "FAIL $name"; tail -5 gen/$name.log; }
