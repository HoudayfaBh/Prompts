Build an interactive paper-theatre book about Socrates, who wrote nothing: a portrait in scraps of four media is gathered into a book that opens into four pop-up spreads, the last left blank for the visitor.

## Concept
Four men wrote Socrates down and none agree: Plato in oil, Xenophon in engraving, Aristophanes in halftone, Aristotle in geometry. The poster is one portrait in all four media, registered exactly and cut into scraps, some blank. Hold, and the scraps close up and pages slide underneath until portrait and title become a book cover. Open it: a cave, a river, an arrow, and a blank page where the visitor's sentence is set as his face and later fills the blank scraps. Nothing is lit: everything is printed paper with drop shadows and one layer of paper tooth.

## Look
- Palette (flat inks): ink `#13211b`, rose `#efa094` (poster ground), ivory `#f1e5cc`, red `#b92f1b`, cinnabar `#cf3a24`, viridian `#0d4a39`, ochre `#e5ac3b`, soot `#15110d`, celadon `#a9cdb9`. Spreads flood the background: Cave soot, River celadon, Arrow ochre, blank page ivory.
- Type: Old Standard TT (regular and italic) for all interface text, 17 to 23px; numerals I to IV at clamp(56px, 6vw, 96px). The cover title "UnWRITTEN" is set letter by letter in clashing faces: Bodoni Moda 900 and italic, Monsieur La Doulaise, UnifrakturMaguntia, League Gothic, Jacques Francois Shadow, Anybody 900 ultra-expanded, some on ink or red paper blocks. Pages carry GFS Didot Greek from the Phaedrus.
- Composition: portrait centred on rose. Bottom-right: lede, the five hands with sigla (P, X, A, Σ, ⟨ ⟩), and a 132px round ink "Hold to bind him" button with an ivory arc. Thin ink boxes with italic labels annotate one scrap of each hand.

## Motion and interaction
1. Intro (3.2 s): scraps fly in and settle; crosshair cursor.
2. Brushing a scrap turns it over to the same patch in another hand. Hovering a name turns every scrap to that hand.
3. Cut-out thoughts (a door ajar, a ladder, a moon, a boat) stand in the open head; near one, an ink label shows it, e.g. "the answer, two days late".
4. Hold (pointer, Space or button) about 5.2 s to bind; release early and it drifts apart. At whole, the book sways with the pointer and side quotes fade in.
5. "Open the book" (2.9 s): the book lies down, the camera rises, pages fall like card with a small bounce (about 2.2 s); the background wipes in as a circle from below.
6. Cave: the cursor is the fire; the chained men's shadows move with it, and one turns. River: press to step in; the count of rivers grows. Arrow: press to halve the distance; it never quite lands. Blank page: a sentence (90 characters) is set live as a face; "Sign it" keeps it in localStorage only.

## Content
- Lede: "Socrates wrote nothing. Four people wrote him down, and no two of them met the same man."
- Hands: "Plato loved him, and made him beautiful", "Aristotle never met him, but measured him", "You have not written yet" (and Xenophon, Aristophanes).
- Bound: "Writing is strangely like painting. Its figures stand there as if alive, but ask them anything and they keep a solemn silence." (Phaedrus 275d). "This is the book he never wrote. One place in it is still blank." "Open the book", "Let it come apart".
- Spreads: I "They had seen nothing of themselves, or of one another, but the shadows a fire threw on the wall." II "On those who step into the same rivers, other and again other waters flow." III "The arrow in flight is standing still." IV "Like a tablet on which nothing has actually been written." with "Write one true sentence. It will be read as his face." Nav "Back", "Turn the page", "Close the book".

## Imagery and assets
- Four registered heads of an old Greek philosopher (bald dome, snub nose, curled grey beard, three-quarter view looking up-left): oil, copperplate engraving, marble halftone, geometric construction. Generate the first, then the rest from it as reference so they align.
- Transparent paper-theatre cut-outs, 19th-century copperplate engraving in green-black ink with misregistered gouache washes (viridian, cinnabar, ochre, ivory): twelve thought objects, a basket, five chained seated men seen from behind (one looking back), a rock, a man wading, a sun, a kneeling archer, an arrow, a tortoise, an apple, a hand, a wave.
- Pages, title glyphs and the motto ring are drawn on canvas at runtime.

## Build
- Stack: Vite + TypeScript, Three.js r187 (unlit planes, custom background wipe and paper-tooth shaders), Fontsource. No GSAP.
- Structure: `stage` (modes, camera, turns), `hero` (scraps, brushing), `book` (cards, binding), `theatre` (pop-ups), `type` (canvas glyphs, pages), `paper` (cut-outs, shadows, tooth), `sound`.
- Performance: spread art loads only when the book opens. Portrait screens: no margin notes, compact footer, 104px hold button. prefers-reduced-motion: 0.4 s intro, 0.6 s opening, static paper tooth.
- Sound (off until toggled, synthesised noise): faint room air, paper rustle on turns and landings, a dry pen scratch as letters are typed, a splash for each river step, a short whoosh for each halving, in a small room reverb.
