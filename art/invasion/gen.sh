#!/bin/zsh
# usage: gen.sh name "subject" [shape] [-i ref]  -> gen/name.png via Codex image generation
cd "${0:A:h}/gen"
STYLE="A 19th-century natural-history copperplate engraving as printed in a scientific atlas: fine black ink line work, cross-hatching and stipple shading, crisp and extremely detailed, then hand-coloured with ONE flat transparent hot-magenta watercolour wash (pure magenta, hex #E0177D) applied only where described. No other colour anywhere: everything else is black ink on pure white."
BG="Pure flat white background (#FFFFFF) with nothing else on it: no paper texture, no border, no cast shadow, no text, no labels, no numbers, no ruler, no pin."
REF=()
[[ -n "$4" ]] && REF=(-i "$4")
codex exec --skip-git-repo-check --sandbox workspace-write "Use your built-in image_generation tool (do not write code, do not draw with Python) to generate exactly one image, ${3:-portrait}, with this prompt verbatim: '$STYLE Subject: $2 $BG' Then copy the generated file from ~/.codex/generated_images to ./$1.png. If generation fails, say exactly why." $REF < /dev/null > ../log_$1.txt 2>&1
ls -la $1.png 2>/dev/null || echo "$1 FAILED"
