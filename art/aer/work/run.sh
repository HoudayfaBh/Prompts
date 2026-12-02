n=$1; a=$2
for k in 1 2 3; do
  higgsfield generate create gpt_image_2_6 --prompt "$(cat style.txt) $(cat $n.txt)" --quality high --aspect_ratio $a --resolution 2k --background opaque --output_format png --wait --wait-timeout 20m > $n.log 2>&1
  u=$(grep -oE 'https://[^ "]+\.(png|webp|jpe?g)' $n.log | tail -1)
  if [ -n "$u" ]; then curl -s -o $n.png "$u"; echo "$n ok"; exit 0; fi; sleep 10
done; echo "$n FAILED"; tail -3 $n.log
