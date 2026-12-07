#!/bin/zsh
# The prints: surreal landscapes painted in oil, in the manner of nineteenth-century landscape painting.
cd "${0:A:h}"
STYLE="A museum-quality oil painting on canvas, in the manner of nineteenth-century Romantic landscape painting: luminous atmospheric light, glazed skies, visible confident brushwork, rich but natural colour. A quietly surreal, dreamlike landscape. The painting fills the whole image edge to edge, no frame, no wall, no border, no signature, no text. No people."
typeset -A P
P[door]="4:5|A lone limestone doorway standing in a mirror-flat sea at the blue hour; through the doorway, a warm sunlit afternoon of apricot dunes, as if it opened onto another day."
P[stair]="4:5|A white stone stair rising out of a perfectly still lake and climbing into soft fog, its top step lost in the mist; pale dawn light."
P[lighthouse]="3:2|A tall lighthouse standing far inland in a golden field of wheat at dusk, its beam turning slowly over the field; violet evening sky."
P[table]="3:2|One long wooden table running straight across a frozen lake to the horizon, its far end vanishing into the winter haze; cold pink afternoon light."
P[boat]="4:5|A small red rowing boat resting high on a blue glacier, far from any water, under towering clouds; crisp mountain light."
P[island]="4:5|A green island floating above a deep canyon, its river pouring off the edge in a long waterfall that dissolves into mist far below; golden evening light."
P[train]="3:2|A lit night train crossing a long stone viaduct high above a sea of moonlit clouds, mountains rising beyond; deep blue night."
P[tree]="4:5|A small whitewashed house on a sand dune with a whole great tree growing up through its roof, leaves spreading over it; late afternoon sun."
P[moon]="3:2|An enormous pale moon resting for a moment on the crest of a desert dune at dusk, far larger than any real moon; warm sand, violet sky."
P[arches]="4:5|Tall white arches of salt standing in a shallow pink lake, perfectly reflected in the still water; soft hazy morning light."
P[orchard]="3:2|Rows of blossoming fruit trees standing knee-deep in a clear still lake, their reflections below them; spring morning light."
P[uphill]="4:5|A silver river climbing a green hill in slow loops, as calm as if it were flowing down; storm light breaking through clouds."
P[palms]="3:2|A quiet desert oasis of date palms under a fresh fall of snow, the pool steaming slightly; cold clear winter evening."
P[observatory]="4:5|A white observatory dome deep in a narrow red canyon, its slit open to a strip of evening sky with the first stars."
P[rain]="3:2|A single dark cloud raining on one small field in a wide sunny valley, sunshine everywhere else; summer afternoon."
P[rooms]="4:5|A row of open doorways half buried in a great sand dune, each one glowing with warm lamplight from inside; blue dusk."
P[iceberg]="3:2|A blue iceberg stranded among orange desert dunes, slowly melting into a small lake at its foot; hot clear light."
P[bridge]="4:5|An old stone bridge leaving a sea cliff and stopping in mid-air over the sea; dramatic sunset clouds."
P[windows]="3:2|Lit windows set into a dark sea cliff above crashing surf, far from any road; stormy twilight."
mkdir -p gen/prints
for id in ${(k)P}; do
  [[ -f gen/p_$id.png ]] && continue
  ar=${P[$id]%%|*}; txt=${P[$id]#*|}
  ./gen.sh p_$id $ar - "$STYLE $txt" &
  while (( $(jobs -r | wc -l) >= 6 )); do sleep 2; done
done
wait
