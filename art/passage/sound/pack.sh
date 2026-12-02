#!/bin/bash
# Beds become seamless loops (tail cross-faded into head), one-shots are trimmed and brought up to -2 dB peak.
FF="/Applications/Screen Studio.app/Contents/Resources/app.asar.unpacked/bin/ffmpeg-darwin-arm64"
cd "$(dirname "$0")"; OUT=../../../site/public/passage/sound; mkdir -p $OUT
for n in hall steam wheels border tunnel dawn sea quay; do
  d=$("$FF" -i $n.mp3 2>&1 | grep -oE "Duration: [0-9:.]+" | grep -oE "[0-9.]+$"); c=2
  "$FF" -loglevel error -y -i $n.mp3 -filter_complex "[0]atrim=start=$c,asetpts=PTS-STARTPTS[a];[0]atrim=end=$c,asetpts=PTS-STARTPTS[b];[a][b]acrossfade=d=$c:c1=qsin:c2=qsin,loudnorm=I=-20:TP=-2" -ar 44100 -b:a 112k $OUT/$n.mp3
done
for n in whistle punch stamp tear flip horn; do
  p=$("$FF" -i $n.mp3 -af volumedetect -f null - 2>&1 | grep -oE "max_volume: [-0-9.]+" | grep -oE "[-0-9.]+$"); g=$(echo "-2 - ($p)" | bc)
  "$FF" -loglevel error -y -i $n.mp3 -af "silenceremove=start_periods=1:start_threshold=-50dB,volume=${g}dB,afade=t=out:st=$( [ $n = whistle ] && echo 5.4 || ([ $n = horn ] && echo 5.4 || echo 1.6) ):d=0.4" -ar 44100 -b:a 128k $OUT/$n.mp3
done
ls -la $OUT
