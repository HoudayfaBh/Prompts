cd "${0:h}"
for p in limonaia aragosta lepre falena; do ./gen.sh plate-$p 1:1 4k opaque plate-saltimbanco.png & ./gen.sh card-$p 4:5 2k opaque & done; wait
./gen.sh table 16:9 4k opaque plate-saltimbanco.png plate-limonaia.png & ./gen.sh painter 4:5 2k opaque & 
for i in item-saltimbanco-{bowl,pot,cup} item-limonaia-{platter,jug,jar}; do ./gen.sh $i 1:1 2k transparent plate-${${i#item-}%-*}.png & done; wait
for i in item-aragosta-{bowl,dish,pitcher} item-lepre-{bowl,tureen,egg}; do ./gen.sh $i 1:1 2k transparent plate-${${i#item-}%-*}.png & done; wait
for i in item-falena-{vase,tea,candle}; do ./gen.sh $i 1:1 2k transparent plate-${${i#item-}%-*}.png & done; wait
./gen.sh stems 4:5 2k transparent
