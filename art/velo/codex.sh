#!/bin/zsh
# VELO stills on the ChatGPT plan (free). Output gen/<name>.png
# m* = hero mobile plates (front/back), c* = capability fan blades, w* = selected work, a* = approach.
cd "$(dirname $0)" && mkdir -p gen && cd gen
S=" Contemporary art-directed photograph for a creative agency portfolio, medium format, soft natural daylight, gentle film grain, true natural colours, sophisticated and calm with a quietly playful touch, generous negative space, a restrained palette of deep burgundy, soft blush pink and warm cream. Any person is a man, fully and modestly dressed. No text, no letters, no numbers, no logos, no watermarks."
typeset -A P SZ
P[m1]="Head-and-shoulders portrait of a man in his thirties with short dark hair and a trimmed beard in clean side profile, wearing a deep burgundy knit turtleneck, against a seamless soft blush pink backdrop, subject centred."; SZ[m1]="square 1024x1024"
P[m2]="A man's hand in a cream shirt cuff gently presenting one perfect matte blush pink sphere on his open palm, against a deep burgundy painted wall, subject centred, minimal."; SZ[m2]="square 1024x1024"
P[m3]="One sculptural glossy burgundy ceramic vase with a soft twisted organic shape on a warm cream plinth, against a pale blush wall, crisp curved shadow, subject centred, minimal still life."; SZ[m3]="square 1024x1024"
P[m4]="Looking up at a sweeping curved cream plaster staircase with a blush pink wall and a single deep burgundy handrail, clean modern architecture, soft shadows, centred composition."; SZ[m4]="square 1024x1024"
P[m5]="A single deep burgundy ranunculus flower in a slim clear glass vase on a cream linen surface against a soft blush backdrop, centred, quiet still life."; SZ[m5]="square 1024x1024"
P[m6]="A man in a cream suit seen from behind, sitting on a large blush pink geometric block in a seamless burgundy studio, playful contemporary art photograph, centred."; SZ[m6]="square 1024x1024"
P[c1]="A man in a relaxed deep burgundy suit standing in a bright cream studio, studying a wall pinned with blank cream cards, blush paper swatches and burgundy colour chips arranged in a tidy grid, thinking, three-quarter view, editorial."; SZ[c1]="portrait 1024x1536"
P[c2]="Brand identity still life: blank stationery, business cards, a wax seal in burgundy, a blush pink envelope, embossed cream paper and a small ribbon-free gift box, neatly arranged on a warm cream stone surface with soft shadows, nothing printed on any item."; SZ[c2]="portrait 1024x1536"
P[c3]="A man's hand in a burgundy sleeve holding a modern smartphone whose screen shows an abstract interface of soft blush and burgundy rounded shapes and photo tiles with no readable text, against a warm cream background, shallow depth of field."; SZ[c3]="portrait 1024x1536"
P[c4]="Behind the scenes of a campaign photoshoot: a man in a cream knit and burgundy trousers posing on a blush pink set beside a large burgundy cylinder plinth, a softbox light stand visible at the edge of frame, playful contemporary campaign."; SZ[c4]="portrait 1024x1536"
P[w1]="A luxury fragrance and skincare range: sculptural burgundy glass bottles with cream stone caps and small blush jars with blank labels, arranged on stepped blush pink travertine blocks, soft daylight shadows, product art direction."; SZ[w1]="landscape 1536x1024"
P[w2]="The lobby of a boutique hotel: deep burgundy velvet armchairs, a round cream marble table, tall arched cream plaster walls and a blush pink rug, afternoon sun through an arched window, interior design editorial, nobody present."; SZ[w2]="landscape 1536x1024"
P[w3]="A modern patisserie counter with stacked blank blush pink pastry boxes tied with burgundy cord, a few refined pastries on cream ceramic plates, warm cream tiles, morning light, branded but with no printing, food editorial."; SZ[w3]="landscape 1536x1024"
P[w4]="A man in a burgundy overshirt sitting in a cream lounge chair holding a smartphone showing a clean banking app of blush and burgundy cards and soft charts with no readable text, a blush wall behind, lifestyle product photograph."; SZ[w4]="landscape 1536x1024"
P[w5]="A city wall pasted with a row of large bold abstract art festival posters made of big soft circles, ovals and curved stripes in burgundy, blush pink and cream, afternoon sun and a long shadow, street photograph, the posters have no writing at all."; SZ[w5]="landscape 1536x1024"
P[a1]="Two men in conversation at a round cream table in a calm studio, one in burgundy, one in cream, coffee cups and an open notebook, blush wall, candid documentary moment, seen from a respectful distance."; SZ[a1]="square 1024x1024"
P[a2]="Top-down photograph of a cream desk with pencil sketches of simple shapes on tracing paper, a row of burgundy and blush paper swatches, a pencil and a brass ruler, tidy and calm."; SZ[a2]="square 1024x1024"
P[a3]="A man in a cream apron pulling a fresh screen print of a big burgundy circle from a screen-printing frame in a bright studio, blush prints drying on a line behind, craft and making."; SZ[a3]="square 1024x1024"
P[a4]="A man in a burgundy coat walking up a wide curved blush pink outdoor staircase toward a cream wall in bright sunlight, long shadow, optimistic architectural photograph, small figure in a large frame."; SZ[a4]="square 1024x1024"
one() {
  local n=$1
  [ -s $n.png ] && return
  codex exec --skip-git-repo-check --sandbox workspace-write "Use your built-in image_generation tool (do not write code, do not draw with Python) to make exactly this image, in ${SZ[$n]} format, passing the prompt verbatim: ${P[$n]}${S} Then copy the generated file from ~/.codex/generated_images to ./$n.png in the current directory." < /dev/null > $n.codex.log 2>&1
  echo "$n done: $(ls -la $n.png 2>/dev/null)"
}
if (( $# )); then names=($@); else names=(m1 m2 m3 m4 m5 m6 c1 c2 c3 c4 w1 w2 w3 w4 w5 a1 a2 a3 a4); fi
while (( ${#names} )); do
  for n in ${names[1,3]}; do one $n & done; wait
  names=(${names[4,-1]})
done
