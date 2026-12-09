#!/bin/zsh
# FORMA stills on the ChatGPT plan (free). Output gen/<name>.png
# b* = book spreads (one per discipline), w* = selected work prints, a* = small pictures set into the approach statement.
cd "$(dirname $0)" && mkdir -p gen && cd gen
S=" Contemporary art-directed colour photograph for a design studio's portfolio, medium format colour film, crisp natural sunlight with clean shadows, natural true colours, not HDR, calm and sophisticated, the palette held to soft pistachio green, burnt orange, terracotta and warm ivory. Modest clothing. No text, no letters, no numbers, no logos, no watermarks."
typeset -A P SZ
P[b1]="Brand identity still life: an unbranded stationery and packaging system laid out on a warm ivory travertine table in hard sun: plain pistachio-green boxes, a stack of burnt-orange business cards, folded ivory letterpress paper, a glossy pistachio ceramic cup and a terracotta seal, arranged in a precise grid with long crisp shadows, blank surfaces with no print."; SZ[b1]="landscape 1536x1024"
P[b2]="Wide landscape campaign photograph: a man in his late twenties in a relaxed burnt-orange suit and a cream t-shirt sits on a long low pistachio-green plinth in a wide sunlit ivory plaster room, placed on the right third of the frame, one elbow on his knee, looking calmly towards the light, a large soft shadow of a tall window falling across the wall on the left, generous empty wall space, full figure."; SZ[b2]="landscape 1536x1024 (wide, wider than tall)"
P[b3]="Digital studio scene: a man's hands in a burnt-orange knit sweater holding a smartphone over a pistachio-green desk, the phone screen showing an abstract layout of large soft colour blocks in ivory, pistachio and orange with no writing, a closed laptop and a ceramic cup nearby, warm sun across the desk, shallow depth of field."; SZ[b3]="landscape 1536x1024"
P[w1]="A ceramics brand still life: three hand-thrown vases glazed in glossy pistachio green and one in burnt orange, standing on a ledge of terracotta tiles against a warm ivory plaster wall, hard sun and sculptural shadows, editorial product photograph."; SZ[w1]="portrait 1024x1536"
P[w2]="A small boutique hotel courtyard on the Mediterranean: ivory plaster arches, burnt-orange striped canvas awnings, pistachio-green shutters, a single wrought iron chair, terracotta floor, deep blue sky, hard noon sun, architectural photograph, no people."; SZ[w2]="portrait 1024x1536"
P[w3]="An aperitif brand: three unlabelled glass bottles of glowing burnt-orange liqueur and two short glasses with ice on a round pistachio-green pedestal, backlit by sun so the liquid glows, warm ivory backdrop, long coloured shadows, product photograph."; SZ[w3]="portrait 1024x1536"
P[w4]="Menswear lookbook: a man in his thirties with a neat beard wearing a pistachio-green knit polo, wide cream trousers and a burnt-orange overshirt over his shoulder, walking past a warm ivory plaster wall in sun, three-quarter figure, natural mid-stride, editorial fashion photograph."; SZ[w4]="portrait 1024x1536"
P[w5]="An art-book publisher's still life with no people at all: tall stacks of art books with plain cloth covers in pistachio, burnt orange and ivory on a pale oak table by a sunny window, one book standing open showing a full-bleed landscape photograph, a ceramic cup beside it, editorial still life, covers have no writing, the room is empty."; SZ[w5]="portrait 1024x1536"
P[a1]="Close-up of a man's hand holding a soft pencil over a sheet of ivory tracing paper with loose sketch lines, a pistachio-green and a burnt-orange colour swatch card beside it, sunlight, shallow depth of field."; SZ[a1]="square 1024x1024"
P[a2]="Portrait of a smiling man in his forties with short grey hair and a trimmed beard wearing a burnt-orange crewneck, against a pistachio-green painted wall in soft sun, head and shoulders, warm and candid."; SZ[a2]="square 1024x1024"
P[a3]="Close-up still life with no people and no hands: printed proof sheets with bold abstract colour compositions in pistachio, burnt orange and ivory clipped to a cork board with two bulldog clips, a metal ruler leaning beside them, sunlight, studio detail."; SZ[a3]="square 1024x1024"
one() {
  local n=$1
  [ -s $n.png ] && return
  codex exec --skip-git-repo-check --sandbox workspace-write "Use your built-in image_generation tool (do not write code, do not draw with Python) to make exactly this image, in ${SZ[$n]} format, passing the prompt verbatim: ${P[$n]}${S} Then copy the generated file from ~/.codex/generated_images to ./$n.png in the current directory." < /dev/null > $n.codex.log 2>&1
  echo "$n done: $(ls -la $n.png 2>/dev/null)"
}
if (( $# )); then names=($@); else names=(b1 b2 b3 w1 w2 w3 w4 w5 a1 a2 a3); fi
while (( ${#names} )); do
  for n in ${names[1,3]}; do one $n & done; wait
  names=(${names[4,-1]})
done
