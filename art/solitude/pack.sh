#!/bin/zsh
# Films and stills -> site/public/solitude. Loops are trimmed of the repeated last frame; a light
# denoise saves bitrate, and the grain is put back live in the shader.
FF=${FF:-ffmpeg}; O=../../site/public/solitude; cd ${0:A:h}
for n in drift leave wander remember see return; do
  g="null"; [ $n = return ] && g="hflip"
  crf=18; [ $n = wander ] && crf=22
  # drop the first frames (the model's grain settles there), then fold the last second into the first
  "$FF" -loglevel error -y -i f-$n.mp4 -filter_complex "[0]fps=24,hqdn3d=0.8:0.8:3:3,$g,format=yuv420p,split[x][y];[x]trim=start_frame=28:end_frame=143,settb=1/24,setpts=N,fps=24[b];[y]trim=start_frame=4:end_frame=28,settb=1/24,setpts=N,fps=24[h];[b][h]xfade=transition=fade:duration=1:offset=3.791667,trim=end_frame=115" -r 24 -an -c:v libx264 -preset slow -profile:v high -pix_fmt yuv420p -crf $crf -g 48 -movflags +faststart -colorspace bt709 -color_primaries bt709 -color_trc bt709 $O/$n.mp4
  # the still is the film's own first frame, so the hand-over cannot be seen
  "$FF" -loglevel error -y -i $O/$n.mp4 -frames:v 1 -c:v libwebp -quality 88 $O/$n.webp
done
"$FF" -loglevel error -y -i 3c-notice-2.png -vf "crop=iw-20:ih-12" -c:v libwebp -quality 84 $O/garden.webp
"$FF" -loglevel error -y -i 3a-notice-2.png -vf "scale=1600:-1" -c:v libwebp -quality 84 $O/sill.webp
"$FF" -loglevel error -y -i 3b-notice-1.png -vf "scale=1100:-1" -c:v libwebp -quality 84 $O/hands.webp
# sound beds: fold the tail into the head so they loop
for n in meadow room water dawn; do
  "$FF" -loglevel error -y -i a-$n.mp3 -i a-$n.mp3 -filter_complex "[0]atrim=start=2:end=50,asetpts=PTS-STARTPTS[b];[1]atrim=start=0:end=2,asetpts=PTS-STARTPTS[h];[b][h]acrossfade=d=2:c1=qsin:c2=qsin,loudnorm=I=-26:TP=-3,aresample=44100" -c:a libmp3lame -b:a 112k $O/$n.mp3
done
