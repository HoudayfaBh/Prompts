#!/bin/bash
n=$1
higgsfield generate create gpt_image_2_6 --prompt "$(cat menu/$n.prompt)" --image plate.png --aspect_ratio 16:9 --quality high --resolution 2k --wait --wait-timeout 10m 2>&1 | grep -oE 'https://[^ "]+\.png' | head -1 > menu/$n.url
curl -s -o menu/$n.png "$(cat menu/$n.url)"
