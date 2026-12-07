#!/bin/zsh
# Two test photographs for the finished-building version, made from the new clean renders.
cd "${0:A:h}"
KEEP="Architectural photograph for a magazine. Keep the reference's camera position and composition exactly: every edge, wall, window, opening, the causeway and the horizon stay where they are, same outline, same proportions, same perspective. Turn this plain 3D render into a photograph of the finished building as it stands today:"
END="Calm shallow water around it reflecting the building, hazy low evening sun, soft warm light. Crisp, detailed, believable materials. No text, no logos, no vehicles, no women. Medium-format camera, natural colour, fine grain."

./gen.sh p4a 16:9 2k ref/w4a.png 0 "$KEEP an art gallery, one long bar held out high over the water from a single pier. The bar is clad in large honed pale travertine panels with horizontal veining and fine shadow joints; its near end is one full-height wall of clear glass in slim bronze frames showing a warmly lit gallery with a sculpture on a plinth and large paintings; a long recessed ribbon window with slim bronze mullions runs along its flank showing the same gallery; the underside is a soffit of warm oak slats with small recessed lights glowing; the pier is smooth cast concrete with a tall glazed entrance at water level, lit from inside. A slim stone causeway crosses the water and two men in dark coats walk on it, small, for scale. $END" &

./gen.sh p2b 16:9 2k ref/w2b.png 0 "$KEEP the round inner court of a public library, three storeys of curved floor-to-ceiling glass in slim bronze frames between thin white concrete floor edges, seen from the stone causeway that crosses the court's shallow water towards the low passage out under the ring. Behind the glass on every floor: warmly lit reading rooms, tall oak bookcases full of books, reading tables with small brass lamps, a few men reading or standing at the shelves. Ceilings with small round downlights. $END" &
wait
