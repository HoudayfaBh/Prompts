#!/bin/bash
cd "$(dirname "$0")"
t(){ ./gen.sh $1 $2 $3 ${4:-transparent} ship.png & }
t sun 1:1 2k; t swell 21:9 2k; t crests 21:9 2k; t wave 3:2 2k; t leviathan 16:9 2k; t eye 16:9 2k opaque; wait
t deep 4:3 2k; t boreas 3:2 2k; t clouds 21:9 2k; t sky 1:1 2k; t astrolabe 1:1 2k; t alidade 21:9 1k; wait
t tools 3:2 2k; t lead 9:16 1k; t hand 3:2 2k; t coast 21:9 2k; t headland 3:2 2k; t navigator 2:3 2k; wait
t birds 3:2 2k; t marks 5:4 2k; t cartouche 3:2 2k; wait
