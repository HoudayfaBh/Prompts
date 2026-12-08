#!/bin/zsh
# usage: part.sh name "what to keep"  -> registered part of the lanternfly
cd "${0:A:h}/gen"
codex exec --skip-git-repo-check --sandbox workspace-write "Use your built-in image_generation tool (do not write code, do not draw with Python) to edit the attached reference image and generate exactly one image, landscape, same size as the reference, with this prompt verbatim: 'Exactly the same copperplate engraving of a spotted lanternfly as in the reference image, same style, same black ink line work and same flat magenta wash, at exactly the same size and position to the pixel. $2 Everything else is removed, leaving pure flat white background (#FFFFFF). No text, no shadow, no border.' Then copy the generated file from ~/.codex/generated_images to ./$1.png. If generation fails, say exactly why." -i lanternfly.png < /dev/null > ../log_$1.txt 2>&1
ls -la $1.png 2>/dev/null || echo "$1 FAILED"
