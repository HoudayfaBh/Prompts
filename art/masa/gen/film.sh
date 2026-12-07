#!/bin/bash
n=$1; s=$2; e=$3
higgsfield generate create kling_o3_flf --prompt "$(cat $n.prompt)" --start-image $s --end-image $e --mode pro --duration 5 --sound off --aspect_ratio 16:9 --wait --wait-timeout 25m 2>&1 | tee $n.log | grep -oE 'https://[^ "]+\.mp4' | head -1 > $n.url
curl -s -o $n.mp4 "$(cat $n.url)"
