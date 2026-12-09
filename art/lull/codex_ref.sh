#!/bin/zsh
# usage: ./codex_ref.sh name ref.png "prompt"   — image generation with a style reference
cd "$(dirname $0)/gen"
codex exec --skip-git-repo-check --sandbox workspace-write "Use your built-in image_generation tool (do not write code, do not draw with Python, do not edit an existing file). The attached image is a STYLE reference only (rendering, softness, lighting, finish); do not copy its subjects. Pass this prompt to it: \"$3\". Then copy the newly generated PNG from ~/.codex/generated_images (the newest file) to ./$1.png in the current directory. Do nothing else." -i "$2" < /dev/null > "$1.log" 2>&1
ls -la "$1.png" 2>/dev/null || echo "MISSING $1"
