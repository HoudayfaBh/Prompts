#!/bin/zsh
# usage: soul.sh <name> <aspect> [withstyle]
p="$(cat $1.txt)"; [ -n "$3" ] && p="$p $(cat style.txt)"
higgsfield generate create soul_cinematic --prompt "$p" --aspect_ratio $2 --quality 2k --wait --wait-timeout 15m --json > $1.json 2>$1.err || cat $1.err
u=$(grep -o '"result_url": *"[^"]*"' $1.json | head -1 | cut -d'"' -f4)
[ -n "$u" ] && curl -sf -o $1.png "$u" && echo "$1 ok"; rm -f $1.err
