#!/bin/bash
n=$1
higgsfield generate create bytedance_video_upscale --video "$(cat $n.url)" --resolution 4k --preset aigc --fps 24 --wait --wait-timeout 30m > $n-4k.log 2>&1
grep -oE 'https://[^ "]+\.mp4' $n-4k.log | grep -v "$(cat $n.url)" | head -1 > $n-4k.url
curl -s -o $n-4k.mp4 "$(cat $n-4k.url)"
