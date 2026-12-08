#!/bin/zsh
# usage: gen.sh name "subject" [shape]   -> gen/name.png via Codex image generation
cd "${0:A:h}/gen"
STYLE="Linocut relief print illustration, bold black ink and pure white paper only, no grey, no gradients. Strong carved gouge marks, rough hand-printed edges, expressive and slightly unsettling, like a punk zine poster. Shapes are filled with white paper and carved black lines so they are opaque."
BG="${4:-Isolated on a fully transparent background, no text, no letters, no frame.}"
codex exec --skip-git-repo-check --sandbox workspace-write "Use your built-in image_generation tool (do not write code, do not draw with Python) to generate exactly one image, ${3:-landscape}, with this prompt verbatim: '$STYLE $2 $BG' Then copy the generated file from ~/.codex/generated_images to ./$1.png. If generation fails, say exactly why." < /dev/null > ../log_$1.txt 2>&1
ls -la $1.png 2>/dev/null || echo "$1 FAILED"
