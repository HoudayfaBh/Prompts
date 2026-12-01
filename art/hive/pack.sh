#!/bin/zsh
# Stills and the one film -> site/public/hive. Everything is grey except the hero, whose orange cube the shader keys.
# usage: FF=/path/to/ffmpeg ./pack.sh
FF=${FF:-ffmpeg}; O=../../site/public/hive; cd ${0:A:h}
p() { "$FF" -loglevel error -y -i $1.png -vf "scale=$2:-2:flags=area,format=gray" -c:v libwebp -quality ${3:-82} $O/$1.webp }
for n in scout cutter carrier builder soldier nurse; do p $n 1280; done
p bridge 2200; p sizes 2000; p ring 1200; p nest 1100
# the film starts and ends on the same frame; drop the repeat
"$FF" -loglevel error -y -i f-hero.mp4 -vf "fps=24,hqdn3d=0.6:0.6:2:2,format=yuv420p" -an -c:v libx264 -preset slow -profile:v high -crf 17 -g 48 -movflags +faststart -colorspace bt709 -color_primaries bt709 -color_trc bt709 $O/hero.mp4
"$FF" -loglevel error -y -i $O/hero.mp4 -frames:v 1 -c:v libwebp -quality 88 $O/hero.webp
