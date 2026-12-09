#!/bin/zsh
# usage: ./codex.sh name "prompt"   (run from art/iris)
cd "$(dirname $0)/gen"
codex exec --skip-git-repo-check --sandbox workspace-write "Use your built-in image_generation tool (do not write code, do not draw with Python, do not edit an existing file). Pass this prompt to it verbatim: \"$2\". Then copy the newly generated PNG from ~/.codex/generated_images (the newest file) to ./$1.png in the current directory. Do nothing else." < /dev/null > "$1.log" 2>&1
ls -la "$1.png" 2>/dev/null || echo "MISSING $1"
