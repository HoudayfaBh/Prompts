#!/bin/zsh
# convert generated PNGs into site/public/signal JPGs (crop 3% film edges off photos)
FF="/Applications/Screen Studio.app/Contents/Resources/app.asar.unpacked/bin/ffmpeg-darwin-arm64"
cd "$(dirname "$0")/gen"; OUT=../../../site/public/signal; mkdir -p $OUT
ls -la $OUT
# v2 plates (Higgsfield GPT Image 2.6): stations at 4:5 2k, the TV at 16:9 4k
for n in lighthouse man towers dish; do [ -f hf/$n.png ] && "$FF" -v error -y -i hf/$n.png -vf "crop=iw*0.965:ih*0.965,scale=1400:-1" -q:v 3 $OUT/st_$n.jpg; done
[ -f hf/tv.png ] && "$FF" -v error -y -i hf/tv.png -q:v 4 $OUT/tv.jpg && "$FF" -v error -y -i hf/tv.png -vf scale=1920:-1 -q:v 4 $OUT/tv-1920.jpg
