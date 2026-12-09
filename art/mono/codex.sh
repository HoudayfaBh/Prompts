#!/bin/zsh
# MONO & CO. stills on the ChatGPT plan (free). Output gen/<name>.png
# f* = hero frieze tiles, b* = backs of the folded strip, w* = selected work, p1 = process poster.
cd "$(dirname $0)" && mkdir -p gen && cd gen
S=" Contemporary art-directed photograph for a design studio's portfolio, medium format, soft natural studio light, subtle film grain, natural true colours, calm and sophisticated, generous negative space, a restrained palette of deep indigo blue, soft butter yellow and warm ivory. No text, no letters, no numbers, no logos, no watermarks."
typeset -A P SZ
P[f1]="Studio portrait of a man in his thirties with a short beard, seen in clean side profile, wearing a deep indigo knit turtleneck, head and shoulders, against a seamless warm ivory paper backdrop, a soft butter yellow light falling on the wall behind him."; SZ[f1]="portrait 1024x1536"
P[f2]="Still life of one sculptural glossy ceramic vase in soft butter yellow with a round body and a small neck, standing on an ivory stone plinth in front of a deep indigo painted wall, a crisp curved shadow, minimal."; SZ[f2]="square 1024x1024"
P[f3]="Top-down photograph of a man's hands in indigo shirt cuffs arranging blank printed proof sheets and colour swatch cards in deep indigo, butter yellow and ivory on a pale wooden studio table, a pencil and a metal ruler, tidy design studio."; SZ[f3]="square 1024x1024"
P[f4]="Architectural detail: a curving ivory plaster staircase seen from below against a deep indigo-blue sky, one clean diagonal shadow, a single butter yellow handrail, minimal modern architecture photograph."; SZ[f4]="square 1024x1024"
P[b1]="Unbranded packaging still life: plain matte boxes, a tall glass jar and a folded paper bag in butter yellow, deep indigo and ivory, stacked on a stone plinth, soft studio shadows, contemporary product art direction, blank packaging with no print."; SZ[b1]="portrait 1024x1536"
P[b2]="Full-length photograph of a man in a long deep indigo coat and ivory trousers holding a large sheet of butter yellow paper high above his head like a canopy, standing in a seamless ivory studio cyclorama, playful contemporary campaign image, modest clothing."; SZ[b2]="portrait 1024x1536"
P[b3]="A concrete city wall pasted with a grid of bold abstract graphic posters made only of big circles, half circles and arches in deep indigo and butter yellow on ivory paper, afternoon sun and a long shadow, street photograph, the posters have no writing at all."; SZ[b3]="portrait 1024x1536"
P[w1]="A specialty coffee roaster's packaging range: three plain coffee bags and two ceramic cups in butter yellow and deep indigo with blank labels, arranged on a warm ivory stone counter in a bright minimal cafe, morning light, art-directed product photograph."; SZ[w1]="landscape 1536x1024"
P[w2]="A modern metro station concourse with large clean wayfinding: big deep indigo circles and bold white arrows on ivory wall panels, a butter yellow stripe along the wall, polished floor, one man in a dark coat walking in the far distance, architectural photograph."; SZ[w2]="landscape 1536x1024"
P[w3]="A sculptural rounded lounge chair upholstered in butter yellow boucle in a sunlit room with warm ivory plaster walls and one deep indigo wall, long window shadows on the floor, interior design editorial photograph."; SZ[w3]="landscape 1536x1024"
P[w4]="A minimalist bookshelf speaker in deep indigo fabric and a pair of ivory over-ear headphones on a round butter yellow pedestal, seamless ivory backdrop, studio product photograph with soft shadows."; SZ[w4]="landscape 1536x1024"
P[w5]="A stack of art books with bold geometric covers made of circles, arches and stripes in deep indigo, butter yellow and ivory, one book lying open showing a full-bleed photograph, on a pale oak table, editorial still life, covers have no writing."; SZ[w5]="landscape 1536x1024"
P[p1]="A man in a relaxed deep indigo suit and ivory sneakers caught mid-jump with his knees tucked, joyful, against a seamless warm ivory wall with a big soft butter yellow circle painted behind him, playful contemporary fashion editorial, full figure."; SZ[p1]="portrait 1024x1536"
one() {
  local n=$1
  [ -s $n.png ] && return
  codex exec --skip-git-repo-check --sandbox workspace-write "Use your built-in image_generation tool (do not write code, do not draw with Python) to make exactly this image, in ${SZ[$n]} format, passing the prompt verbatim: ${P[$n]}${S} Then copy the generated file from ~/.codex/generated_images to ./$n.png in the current directory." < /dev/null > $n.codex.log 2>&1
  echo "$n done: $(ls -la $n.png 2>/dev/null)"
}
if (( $# )); then names=($@); else names=(f1 f2 f3 f4 b1 b2 b3 w1 w2 w3 w4 w5 p1); fi
while (( ${#names} )); do
  for n in ${names[1,3]}; do one $n & done; wait
  names=(${names[4,-1]})
done
