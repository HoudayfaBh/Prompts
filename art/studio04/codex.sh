#!/bin/zsh
# STUDIO 04 stills on the ChatGPT plan (free). Output gen/<name>.png
# h* = hero grid cells, f* = faces of the practice slabs, w* = selected work.
# Swap any picture (same name) and rerun export.py: the site needs no other change.
cd "$(dirname $0)" && mkdir -p gen && cd gen
S=" Contemporary art-directed photograph for a digital design studio's portfolio, soft natural studio light, subtle film grain, true colours, clean and sophisticated, generous negative space, a restrained palette of royal blue, soft powder blue and white with a vivid orange accent. No text, no letters, no numbers, no logos, no watermarks."
typeset -A P SZ
P[h1]="Studio portrait of a man in his late twenties with short dark hair and a neat beard, wearing a boxy royal blue work jacket over a white t-shirt, holding a large flat orange paper disc beside his face, looking into the camera with a slight smile, seamless powder blue paper backdrop, playful contemporary campaign image, waist up."; SZ[h1]="portrait 1024x1536"
P[h2]="Sculptural still life: a glossy royal blue sphere resting in the curve of a matte powder blue arch-shaped plinth, a small matte orange cube balanced on the top of the arch, seamless white backdrop fading to pale blue, crisp soft shadows, contemporary set design."; SZ[h2]="portrait 1024x1536"
P[h3]="Seen from slightly above: a man's hand with a royal blue sweater cuff placing a small orange rounded block on top of a tidy stack of white and powder blue rounded blocks on a white table, playful design studio moment, shallow depth of field."; SZ[h3]="landscape 1536x1024"
P[f1]="Brand identity still life on a pale powder blue surface: a blank royal blue hardcover notebook, a few white business cards with an orange edge, a folded orange tote bag and a white paper cup with a royal blue sleeve, all with no print at all, neatly arranged, soft light from above, slight angle."; SZ[f1]="landscape 1536x1024"
P[f2]="A thin white desktop monitor on a light oak desk in a bright studio, the screen shows a bold abstract web page layout made only of big royal blue blocks, one orange circle and a photograph of a pale blue sky, no readable text, a white keyboard, a powder blue wall behind."; SZ[f2]="landscape 1536x1024"
P[f3]="A man's hand holding a modern smartphone in front of a powder blue background, the screen shows a clean app interface made only of rounded cards in royal blue, orange and white with simple icons and no readable text, close-up product photograph."; SZ[f3]="landscape 1536x1024"
P[f4]="A man in a dark navy jacket standing in a dark gallery room, facing a huge wall projection of soft flowing royal blue and orange geometric shapes, his silhouette lit by the projection, immersive interactive installation, wide shot."; SZ[f4]="landscape 1536x1024"
P[w1]="Specialty coffee packaging: three plain matte coffee bags in royal blue, orange and powder blue with blank labels and two white ceramic cups on a pale stone counter in a bright minimal cafe, morning light, art-directed product photograph."; SZ[w1]="landscape 1536x1024"
P[w2]="A bright modern museum foyer with large wayfinding graphics: huge royal blue circles and bold white arrows painted on white walls, a long orange bench, one man in a dark coat walking in the distance, architectural photograph."; SZ[w2]="landscape 1536x1024"
P[w3]="Handmade ceramics in glossy royal blue and matte orange glazes: vases and bowls on white plinths of different heights, seamless powder blue backdrop, soft shadows, e-commerce campaign still life."; SZ[w3]="landscape 1536x1024"
P[w4]="Two modern smartphones lying on a powder blue surface, their screens show a banking app made of royal blue and orange rounded cards with no readable text, an orange payment card beside them, top-down product photograph."; SZ[w4]="landscape 1536x1024"
P[w5]="A contemporary white building facade with rounded windows and vivid orange awnings against a deep royal blue sky, sharp midday shadows, architecture photograph."; SZ[w5]="landscape 1536x1024"
P[w6]="Over-ear headphones in powder blue and a small royal blue speaker standing on a round orange pedestal, seamless white backdrop, studio product photograph with soft shadows."; SZ[w6]="landscape 1536x1024"
one() {
  local n=$1
  [ -s $n.png ] && return
  codex exec --skip-git-repo-check --sandbox workspace-write "Use your built-in image_generation tool (do not write code, do not draw with Python) to make exactly this image, in ${SZ[$n]} format, passing the prompt verbatim: ${P[$n]}${S} Then copy the generated file from ~/.codex/generated_images to ./$n.png in the current directory." < /dev/null > $n.codex.log 2>&1
  echo "$n done: $(ls -la $n.png 2>/dev/null)"
}
if (( $# )); then names=($@); else names=(h1 h2 h3 f1 f2 f3 f4 w1 w2 w3 w4 w5 w6); fi
while (( ${#names} )); do
  for n in ${names[1,3]}; do one $n & done; wait
  names=(${names[4,-1]})
done
