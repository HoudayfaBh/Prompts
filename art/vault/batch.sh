#!/bin/zsh
# The rest of the collection, two at a time, in the same catalogue style as the jar and the rangefinder.
cd "${0:A:h}"
typeset -A W
W[iron]="A slice of meteoric iron, about thirty centimetres across, cut flat and etched with acid so its face shows a bright criss-cross Widmanstätten lattice of interlocking silver-grey bands; a rough dark-brown fusion crust along the outer edge. The slice stands upright on its edge in a small blackened steel cradle, its etched face turned to the camera."
W[calibre]="An uncased antique pocket-watch movement of the 1920s, about six centimetres across, standing upright in a small polished brass display stand: frosted German silver plates and bridges, gold chatons, deep red jewels, a large balance wheel with blued steel screws, blued steel screws everywhere, fine perlage, the gear train visible. The movement faces the camera."
W[bismuth]="A large lab-grown bismuth crystal, about twenty centimetres tall: a tower of square stepped hopper terraces spiralling inward, its surface an iridescent oxide film of gold, magenta, violet, blue and green, crisp geometric edges catching the light."
W[form]="An abstract sculpture in highly polished golden bronze, about seventy centimetres tall: one smooth continuous form like a tall pebble pierced by a single soft oval opening, mirror polished so it holds warm reflections and dark highlights, standing on a small square black stone base. Mid-century modernist."
W[bowl]="An antique Japanese stoneware tea bowl, about thirteen centimetres across, with a dark ash-glazed body of earthy brown and charcoal, broken once and repaired with gold kintsugi: bright raised gold seams running down its sides where the pieces were joined. Seen from slightly above so the rim and the inside are partly visible."
W[streamliner]="A 1930s hand-beaten polished aluminium wind-tunnel model of a streamlined car, about forty-five centimetres long, a single teardrop body with covered wheels and a long tapering tail fin, faint hammer marks across the bright metal, standing on a slim chromed steel rod mounted on a small black base. Seen in three-quarter view from the front left."
W[ammonite]="A large fossil ammonite, about twenty-five centimetres across, cut in half and polished: the face shows the spiralling chambers, some filled with honey-coloured calcite crystals and some with grey stone, the outer shell keeping patches of iridescent opal-like red and green nacre. It stands upright on its edge in a slim brass stand, the cut face to the camera."
W[glass]="A tall Venetian mouth-blown glass bottle of 1958, about forty centimetres tall, sea-green and deep teal glass with a thick heavy base, a slender long neck and a small round stopper, the glass so clear that light passes through it and pools in colour inside it, a few tiny trapped air bubbles."
W[ewer]="A twelfth-century Persian cast bronze ewer, about forty centimetres tall, with a pear-shaped faceted body, a tall flaring spout, a curved handle with a small knob, its surface covered in fine inlaid silver and copper decoration of interlacing geometric stars and scrolling vine arabesques only, with no writing of any kind, dark aged bronze with a warm patina."
W[radio]="A 1940s American tabletop radio cast in polished cherry-red Catalin, about thirty centimetres wide, with rounded art deco corners, a butterscotch-yellow speaker grille of vertical ribs, two butterscotch knobs and a round tuning dial behind a small glass window with no numbers on it. Seen in three-quarter view from the front right."
run() { ./gen.sh $1 "$W[$1]"; }
names=(iron calibre bismuth form bowl streamliner ammonite glass ewer radio)
for ((i = 1; i <= $#names; i += 2)); do
  run $names[i] &
  (( i + 1 <= $#names )) && run $names[i+1] &
  wait
done
echo done-all
