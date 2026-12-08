#!/bin/zsh
# Card portraits for "Recent moves" on the ChatGPT plan (free). Output gen/m*.png
cd "$(dirname $0)/gen"
S=" Contemporary editorial colour photograph for a creative magazine, medium format, one soft studio flash, true warm skin tones, sharp eyes, chest-up framing in portrait orientation (1024x1280 or the closest portrait size), a seamless plain paper backdrop, modest everyday clothing, no text, no logos, no jewellery."
typeset -A P
P[m1]="A Middle Eastern man in his thirties with a short dark beard, wearing a coral knit sweater, turning his head towards the camera with a quick warm smile, against a seamless mint green paper backdrop."
P[m2]="A Scandinavian man in his forties with light freckles and swept-back fair hair, wearing a deep teal button-up shirt, looking straight into the camera with a calm confident expression, against a seamless warm cream paper backdrop."
P[m3]="A Latino man in his mid twenties with curly dark hair, wearing a mint green zip jacket, laughing with his chin slightly raised, against a seamless turquoise paper backdrop."
P[m4]="A West African man in his thirties with close-cropped hair, wearing a cream ribbed turtleneck, a thoughtful half smile, shoulders angled away while he looks back to the camera, against a seamless deep teal paper backdrop."
P[m5]="A Japanese man in his fifties with short salt-and-pepper hair and thin round glasses, wearing a deep green chore jacket over a cream shirt, a gentle amused expression, against a seamless pale mint paper backdrop."
P[m6]="A young Indian man in his early twenties with wavy black hair, wearing a turquoise hoodie with over-ear headphones resting around his neck, an eager bright grin, against a seamless warm cream paper backdrop."
one() {
  local n=$1
  [ -s $n.png ] && return
  codex exec --skip-git-repo-check --sandbox workspace-write "Use your built-in image_generation tool (do not write code, do not draw with Python) to make exactly this image, passing the prompt verbatim: ${P[$n]}${S} Then copy the generated file from ~/.codex/generated_images to ./$n.png in the current directory." < /dev/null > $n.codex.log 2>&1
  echo "$n done: $(ls -la $n.png 2>/dev/null)"
}
for n in m1 m2 m3; do one $n & done; wait
for n in m4 m5 m6; do one $n & done; wait
