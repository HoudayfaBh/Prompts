#!/bin/zsh
# COVE transitions: Kling 3.0 Omni first/last frame, 1080p.
# usage: ./vid.sh <name> <start> <end> <seconds> "<prompt>"
cd "${0:A:h}"
name=$1 a=$2 b=$3 dur=$4 prompt=$5
echo "$prompt" > vid/$name.txt
higgsfield generate create kling_o3_flf --prompt "$prompt" --start-image frames/$a.png --end-image frames/$b.png --duration $dur --mode pro --sound off --aspect_ratio 16:9 --wait --wait-timeout 25m --json > vid/$name.log 2>&1
u=$(python3 -c "import json,sys; print(json.load(open('vid/$name.log'))[0].get('result_url') or '')" 2>/dev/null)
[[ -n $u ]] && curl -s -o vid/$name.mp4 "$u" && echo "ok $name" || { echo "FAIL $name"; tail -5 vid/$name.log; }
