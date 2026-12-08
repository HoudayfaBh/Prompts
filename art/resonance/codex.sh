#!/bin/zsh
# Small capability stills on the ChatGPT plan (free). Output in gen/c_*.png
cd "$(dirname $0)/gen"
BW=" Black and white monochrome fine-art photograph, rich tonal range, fine grain, medium format, no text, no logos. Portrait 4:5 framing (1024x1280 or the closest portrait size)."
typeset -A P
P[c_strategy]="A man's hand drawing one long flowing pencil line across a large sheet of tracing paper on a wooden drafting table, soft window light, close crop."
P[c_campaigns]="A man in work clothes pasting a large blank poster onto a tall plaster city wall with a long-handled paste brush, seen from the side, soft daylight."
P[c_digital]="A man's hand reaching towards a large dark glass screen in a dim studio, the screen glowing with fine concentric circles of light, reflections on the glass."
P[c_content]="A vintage cinema film camera on a wooden tripod standing alone in a field of tall grass at dusk, low sun behind, soft haze."
for n in c_strategy c_campaigns c_digital c_content; do
  [ -f $n.png ] && continue
  codex exec --skip-git-repo-check --sandbox workspace-write "Use your built-in image generation tool to make exactly this image, passing the prompt verbatim: ${P[$n]}${BW} Save the result as $n.png in the current directory." < /dev/null > $n.codex.log 2>&1
  echo "$n done: $(ls $n.png 2>/dev/null)"
done
