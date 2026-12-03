#!/bin/zsh
cd "$(dirname $0)"
while IFS=$'\t' read -r name ar q bg prompt; do
  (
    out=$(higgsfield generate create gpt_image_2_6 --prompt "$prompt" --aspect_ratio "$ar" --quality "$q" --resolution 2k --background "$bg" --wait --wait-timeout 15m --json 2>&1)
    url=$(echo "$out" | grep -oE 'https://[^"]+\.(png|jpg|jpeg|webp)' | head -1)
    if [ -n "$url" ]; then curl -sL "$url" -o "gen/$name.png" && echo "OK $name"; else echo "FAIL $name"; echo "$out" > "gen/$name.err"; fi
  ) &
done < prompts.tsv
wait
echo DONE
