#!/bin/zsh
# usage: film.sh <name>   k-<name>.png + v-<name>.txt -> f-<name>.mp4
n=$1
higgsfield generate create seedance_2_5 --mode omni_reference --prompt "$(cat v-$n.txt)" --start-image k-$n.png --end-image k-$n.png --duration 6 --resolution 1080p --bitrate_mode high --generate_audio false --aspect_ratio 16:9 --wait --wait-timeout 25m --json > f-$n.json 2>f-$n.err || cat f-$n.err
u=$(grep -o '"result_url": *"[^"]*"' f-$n.json | head -1 | cut -d'"' -f4)
[ -n "$u" ] && curl -sf -o f-$n.mp4 "$u" && echo "$n ok"; rm -f f-$n.err
