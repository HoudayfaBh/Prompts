#!/bin/zsh
# All the station photographs: guide render (geometry) + the hero photograph (materials and light).
cd "${0:A:h}"
KEEP="The FIRST reference is a plain 3D render: use it ONLY for geometry, camera and composition. Keep every architectural line exactly where it is in that render, the same lens and framing, the same positions and sizes of the walls, the curving stair and its solid parapet, the dome and its coffers, every picture frame and every picture light. Do not add, remove or move anything structural. The SECOND reference is a photograph of the same house: match its materials, colours, lamps and dusk light exactly."
LOOK="The house: a tall oval stair hall. Walls of deep Pompeian red polished lime plaster (marmorino) with a soft sheen. A cantilevered staircase of pale Portland stone spirals up the wall, its open side closed by a smooth solid stone parapet with a moulded stone handrail (no balusters, no metal railing); the underside of each flight is carved with sunk stone panels. A carved stone string course runs along the wall just above the treads. Landscape paintings hang in carved antique gilt frames, each lit from above by a slim brass picture light that throws a warm pool on the red wall. A deep moulded cornice, and above it an oval coffered dome of pale stone with gilded ribs and small gilt rosettes rising to an oval glass lantern of fine bronze glazing bars, deep blue dusk sky in the glass. Pale limestone floor with a dark marble compass inlay. On the ground floor, turned stone urns stand on stone plinths against the wall. At the top landing, a carved stone doorway with a closed dark oak door."
END="Quiet and rich. No people, no chandelier, no plants, no furniture, no text, no logos. A real architectural photograph for World of Interiors: medium-format camera, true perspective, natural light falloff into soft shadow, fine film grain, exquisite tactile materials."
typeset -A V
V[s1]="Standing on the floor of the hall, looking straight up into the stairwell: the stair's carved undersides spiral round overhead, the red walls with their lit pictures rise to the cornice, and at the top the coffered dome and the glowing blue lantern. Breathtaking vertical drama, warm lamplight below, cool blue light falling from the lantern."
V[s2]="Standing on the floor at the foot of the stair, turned towards it: the first stone treads and the start of the parapet, the paintings stepping up the red wall, the carved underside of the flight above."
V[c0]="On the first steps of the stair beside the wall, looking up the climb: treads curving away, the parapet sweeping up on the right, paintings along the wall, warm lamplight."
V[c1]="On the stair beside the wall, looking up the climb: treads curving away, the parapet sweeping up on the right, paintings stepping up the red wall, the urns on plinths on the floor below, warm lamplight."
V[c2]="On the stair beside the wall, looking up the climb: treads curving away, the parapet sweeping up on the right and beyond it the open well of the oval hall, warm lamplight."
V[c3]="Higher on the stair beside the wall, looking up the climb: the treads curve away, the parapet on the right, the carved underside of the flight above crossing overhead, lamplight mixing with the first cool blue light from the lantern."
V[c4]="Halfway up, looking out over the parapet and down into the well: across the void the far wall with its lit paintings, the lower flight of the stair curving below, the floor with its compass inlay far down. Vertiginous, cool blue lantern light mixing with warm lamps."
V[c5]="Halfway up, looking out over the parapet into the well: the other flights of the stair sweeping round the oval, paintings on the far wall, the floor far below. Cool blue lantern light mixing with warm lamps."
V[c6]="High on the stair beside the wall, looking up the climb: treads curving away, the parapet on the right, paintings along the red wall, the cornice close above. Blue lantern light and warm picture lights."
V[c7]="Near the top of the stair, looking up: the coffered dome close overhead with its gilded ribs, the stone doorway at the landing ahead, the parapet curving round, paintings on the wall at the left. Blue dusk light from the lantern washing the dome, warm picture lights."
V[c8]="On the upper landing, looking up into the coffered dome and the glowing lantern: gilded ribs, the cornice, the carved stone doorway on the left. Blue dusk light from the lantern, warm lamps."
V[top]="From the upper landing, looking across and down into the oval well: the whole stair spiralling down past the lit paintings on the red walls to the floor far below. The grand final view, warm lamps and blue lantern light."
for id in ${(k)V}; do
  [[ -f gen/$id.png ]] && continue
  ./gen.sh $id 3:2 guide/$id.png,gen/s0_a.png "Architectural interior photograph of a grand private house. $KEEP $LOOK ${V[$id]} $END" &
  while (( $(jobs -r | wc -l) >= 6 )); do sleep 2; done
done
wait
