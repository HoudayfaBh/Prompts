#!/bin/zsh
# Every picture in the atlas. Finished ones are skipped.
cd "${0:h}"
./gen.sh script 16:9 4k & ./gen.sh diagrams 4:3 2k & ./gen.sh observer 3:4 2k & ./gen.sh eye-open 21:9 2k &
./gen.sh cyclone 4:3 2k & ./gen.sh things 1:1 2k & ./gen.sh matter 21:9 2k & ./gen.sh paper 1:1 2k & wait
./gen.sh chair 3:4 2k observer.png & ./gen.sh fall 2:3 2k observer.png & ./gen.sh eye-shut 21:9 2k eye-open.png & ./gen.sh match 2:3 2k & wait
