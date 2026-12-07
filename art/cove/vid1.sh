#!/bin/zsh
# COVE, film first: one continuous shot from a start picture only (no end picture forced).
# The next picture of the tour is then made from this film's own last frame.
# usage: ./vid1.sh <name> <start> <seconds> "<prompt>"
cd "${0:A:h}"
name=$1 a=$2 dur=$3 prompt=$4
echo "$prompt" > vid/$name.txt
higgsfield generate create kling_o3_flf --prompt "$prompt" --start-image frames/$a.png --duration $dur --mode pro --sound off --aspect_ratio 16:9 --wait --wait-timeout 25m --json > vid/$name.log 2>&1
u=$(python3 -c "import json,sys; print(json.load(open('vid/$name.log'))[0].get('result_url') or '')" 2>/dev/null)
[[ -n $u ]] && curl -s -o vid/$name.mp4 "$u" && echo "ok $name" || { echo "FAIL $name"; tail -5 vid/$name.log; }
