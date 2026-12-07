#!/bin/zsh
# COVE stills (GPT Image 2.6 on the higgsfield CLI).
# usage: ./gen.sh <name> <aspect> <res> <ref[,ref]|-> "<prompt>"
cd "${0:A:h}"
name=$1 ar=$2 res=$3 ref=$4 prompt=$5
args=(--prompt "$prompt" --aspect_ratio $ar --resolution $res --quality high --wait --json)
[[ $ref != - ]] && for r in ${(s:,:)ref}; do args+=(--image-references $r); done
echo "$prompt" > gen/$name.txt
higgsfield generate create gpt_image_2_6 "${args[@]}" > gen/$name.log 2>&1
u=$(python3 -c "import json,sys; print(json.load(open('gen/$name.log'))[0].get('result_url') or '')" 2>/dev/null)
[[ -n $u ]] && curl -s -o gen/$name.png "$u" && echo "ok $name" || { echo "FAIL $name"; tail -5 gen/$name.log; }
