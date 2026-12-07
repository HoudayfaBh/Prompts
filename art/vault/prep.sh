#!/bin/zsh
# Crop each cut-out to its own outline and save it for the site.
# usage: ./prep.sh jar camera ...
cd "${0:A:h}"
FF="/Applications/Screen Studio.app/Contents/Resources/app.asar.unpacked/bin/ffmpeg-darwin-arm64"
out=../../site/public/vault
mkdir -p $out
for n in "$@"; do
  c=$("$FF" -hide_banner -loop 1 -i gen/$n.png -vf "alphaextract,cropdetect=limit=10:round=2:reset=0" -frames:v 4 -f null - 2>&1 | grep -o 'crop=[0-9:]*' | tail -1)
  [[ -z $c ]] && { echo "no outline for $n"; continue; }
  "$FF" -hide_banner -loglevel error -y -i gen/$n.png -vf "$c,scale='if(gt(iw,ih),1500,-2)':'if(gt(iw,ih),-2,1500)':flags=lanczos" -c:v libwebp -q:v 90 -frames:v 1 $out/$n.webp
  "$FF" -hide_banner -loglevel error -y -i gen/$n.png -vf "$c,scale='if(gt(iw,ih),760,-2)':'if(gt(iw,ih),-2,760)':flags=lanczos" -c:v libwebp -q:v 86 -frames:v 1 $out/$n-s.webp
  echo "$n $c"
done
