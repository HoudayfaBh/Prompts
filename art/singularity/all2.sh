#!/bin/zsh
# The pictures of the second edition. Finished ones are skipped.
cd "${0:h}"
./gen.sh other 3:4 4k observer.png & ./gen.sh moth 16:9 4k & ./gen.sh wall 16:9 4k & ./gen.sh debris 1:1 4k & ./gen.sh hand 3:4 2k & wait
./gen.sh within 3:4 4k other.png
