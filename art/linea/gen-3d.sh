#!/bin/zsh
# gen-3d.sh <name>   <name>.png -> <name>.glb with Hunyuan3D v3 (40k faces, PBR)
cd "${0:h}"
n=$1
[[ -s $n.glb ]] && exit 0
id=$(higgsfield upload create ./$n.png 2>&1 | tail -1)
higgsfield generate create hunyuan3d_v3_image_to_3d --image $id --face_count 40000 --enable_pbr true --wait --wait-timeout 25m > $n-3d.log 2>&1
u=$(grep -oE 'https://[^ "]+\.glb' $n-3d.log | head -1)
[[ -n $u ]] && curl -sfL -o $n.glb "$u" && echo "$n glb ok" || { echo "$n FAILED"; tail -3 $n-3d.log }
