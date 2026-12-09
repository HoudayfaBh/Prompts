#!/bin/zsh
cd "$(dirname $0)"
BG="Square image. Background: a smooth soft gradient from pale peach at the top through dusty rose to soft violet-plum at the bottom, no texture. Soft diffused studio light, gentle shadow, high-end minimal 3D product render, calm and premium, no text, no logo, no border."
./codex_ref.sh c_breath "/Users/bhhoudayfa/Inspora/Promptinspo/art/lull/gen/plume_presets_ref.png" "A single small soft cumulus cloud puff floating in the centre, airy and slightly translucent, lit from inside with warm peach and rose light, very soft edges, dreamy. $BG"
./codex_ref.sh c_rain "/Users/bhhoudayfa/Inspora/Promptinspo/art/lull/gen/plume_presets_ref.png" "A single large glossy clear glass water droplet resting in the centre, perfectly smooth, refracting the soft gradient behind it, one soft highlight, tiny caustic glow below. $BG"
./codex_ref.sh c_moon "/Users/bhhoudayfa/Inspora/Promptinspo/art/lull/gen/plume_presets_ref.png" "A smooth crescent moon object in the centre, made of matte pearl-white ceramic with a faint satin sheen, gently glowing, floating, soft shadow. $BG"
./codex_ref.sh c_rest "/Users/bhhoudayfa/Inspora/Promptinspo/art/lull/gen/plume_presets_ref.png" "A plump soft pillow in the centre, made of pale lilac satin with gentle folds and a soft dent in the middle, cosy, floating slightly. $BG"
./codex_ref.sh w_dream "/Users/bhhoudayfa/Inspora/Promptinspo/art/lull/gen/plume_presets_ref.png" "Fine-art editorial photograph, square. A young man with short dark hair, in a loose cream linen shirt, asleep on his side on a bank of soft white clouds high in a pastel dusk sky, peach and lavender light, eyes closed, peaceful. Dreamy, soft, slightly surreal, high-end fashion editorial, natural skin, shallow depth of field, no text."
echo DONE
