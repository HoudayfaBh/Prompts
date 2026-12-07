#!/bin/bash
n=$1
higgsfield generate create gpt_image_2_6 --prompt "$(cat $n.prompt)" --image hero.png --aspect_ratio 16:9 --quality xhigh --resolution 2k --wait --wait-timeout 10m 2>&1 | grep -oE 'https://[^ "]+\.png' | head -1 > $n.url
curl -s -o $n.png "$(cat $n.url)"
