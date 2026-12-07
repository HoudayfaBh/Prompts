#!/bin/zsh
# THE VAULT objects (GPT Image 2.6 on the higgsfield CLI), cut out on a transparent ground.
# usage: ./gen.sh <name> "<what the object is>"
cd "${0:A:h}"
name=$1 what=$2
style="Museum catalogue photograph of one single object, isolated on a fully transparent background. $what The object stands upright and is seen straight on from the front, camera level with the middle of the object, the whole object in frame with a clear margin on every side, centred. Lit by one narrow warm spotlight from directly above and a little in front of it: the top surfaces are bright, the light falls off towards the base, the shadows stay deep but keep their detail, and a faint cool rim light comes from behind on the right. Photorealistic, razor sharp from front to back, 100 mm lens at f/11, true materials and fine surface detail. No text, no lettering, no numbers, no logos, no inscriptions, no hands, no people, no ground, no cast shadow on any surface, no backdrop."
echo "$style" > gen/$name.txt
higgsfield generate create gpt_image_2_6 --prompt "$style" --aspect_ratio 1:1 --resolution 2k --quality high --background transparent --wait --json > gen/$name.log 2>&1
u=$(python3 -c "import json,sys; print(json.load(open('gen/$name.log'))[0].get('result_url') or '')" 2>/dev/null)
[[ -n $u ]] && curl -s -o gen/$name.png "$u" && echo "ok $name" || { echo "FAIL $name"; tail -5 gen/$name.log; }
