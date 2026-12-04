Build PASSAGE: a 28-screen scroll story of a night train from a city terminus to the sea, told in 1930s Art Deco lithograph posters with real paper laid over them (a punched ticket, a stamped passport, postcards, streamers). Make it warm, glamorous and tactile.

## Concept
The Golden Age of Travel as one journey. Each act is a poster plate with its own interaction and its own exit (light, steam, glass, crest, flash, card, blind, whip pan). It opens on a proof that prints itself in three inks the hand can push out of register, and ends with a liner sailing into the sun as streamers snap.

## Look
- Palette:
  - Base colours: navy `#16203a`, ink `#0e1426`, cream `#f2e7cd`, paper `#ece0c2`, brass `#c9963f`, red `#c23b2b`, teal `#2f6b64`, gold `#f0c982`.
  - Stamp inks: `#5b3a78`, `#b2382c`, `#24477c`, `#2f6152`.
- Type:
  - Federo for Deco titles, uppercase with 0.38–0.42em tracking. Draw the title letter by letter into a texture.
  - Jost Variable for body text.
  - Big Shoulders Display Variable for condensed labels and stamps.
  - La Belle Aurore for postcard handwriting.
- First screen:
  - A cream proof sheet with crop marks, registration targets, a colour bar, and the line "Proof Nº 1 · three inks on cream".
  - Inside it, a poster of an iron-and-glass terminus at dusk, with an engine headlamp at the far end.
  - "PASSAGE" set large under the vault.
  - A man in a camel coat standing in front of the print's edge at bottom left.
  - The ticket at bottom right.
  - A frosted route pill at top centre with eight stops and a glowing brass train marker.

## Motion and interaction
1. The press: a single 1.25 s roller sweep prints all three inks, and the letters settle 0.06 s apart.
   - The shader splits each picture into navy, gold and crimson by optical density.
   - Each plate rides an underdamped spring (k 150, c 11) driven by pointer velocity: gold ×0.016, crimson ×−0.013, navy ×0.003, capped at 18, 15 and 5 px.
   - The registration targets split by the same amounts. When the hand stops, everything springs back.
2. Clicking the ticket punches a real hole through an SVG mask, up to nine times.
3. Scrolling opens the margins, parts the letters and zooms 11× down the platform into the headlamp.
4. The engine: holding "Hold to raise steam" adds 0.42 pressure per second; releasing bleeds 0.35 per second.
   - The gauge needle sweeps −120° to +120°.
   - The steam swells and the shake grows with pressure².
   - At full pressure the whistle goes and the page auto-scrolls on for 3.4 s.
5. Night: a walnut sleeping car whose window shows looping parallax mountains, a village and telegraph poles. Clicking the lamp puts it out, and the night comes to the glass.
6. Frontier: falling snow. Clicking the passport stamps worn visas dated today. The passport shuts, and its crest becomes the first arch of a stepped Deco tunnel. The tunnel's daylight becomes the sun behind a viaduct.
7. The South: four postcards land, and a world opens out of each. Clicking a card flips it to a handwritten line.
8. A blind comes down, then goes up on the shore.
9. The quay: a streaked whip pan lands on a liner and a waving crowd.
   - Each click throws a paper streamer: a verlet rope pinned to a hand and to the ship's rail. It pulls but never pushes.
   - Streamers snap when stretched, float on the water and burst into confetti.
   - Scrolling sails the ship into the sun, and "BON VOYAGE" rises.

## Content
- Hero: "The Golden Age of Travel", "A night train to the sea." / "Departs 19:40 from platform one."
- Route stops: Terminus 19:40, Night 22:00, Frontier 00:14, Dawn 06:12, The South 09:00, The sea 19:05, The quay 20:00.
- Luggage tags:
  - "Seven forty. The engine has been breathing since noon."
  - "Midnight at the frontier. Papers, please."
  - "The ship sails at eight. Throw a streamer to someone on deck."
- Passport: "Laissez-passer".
- Postcards: VAL MIRÒ, LAC ORSEL, SAN AURE, CAP LUMEN.
- Finale: "Until the next departure." with the button "Travel again".

## Imagery and assets
Generate every plate with an image model from one style prompt: "an original 1930s Art Deco railway travel poster printed as a stone lithograph; flat colour, airbrushed gradients, crayon grain, navy, cream, brass, vermilion and teal, no text." Make the hall and locomotive first, then use them as style references for the compartment (window keyed out), the traveller (a man), looping night panoramas, a snowy border station, a dawn viaduct, four southern scenes, the harbour, a liner and a crowd of men in hats. The ticket is SVG; stamps are canvas.

## Build
- Stack: Vite + TypeScript, raw WebGL2, Lenis (lerp 0.075, wheelMultiplier 0.8), Fontsource.
- Structure: `main.ts` (the score, a function of screens scrolled), `gl.ts` (scene target, then a post pass with zoom blur, paper tooth, grain, vignette, flash), `glsl.ts` (three-ink print, steam, rays, snow, tunnel, blind), `ticket.ts`, `quay.ts`, `stamps.ts`.
- Performance:
  - Phones: smaller pictures, DPR 1.25 instead of 1.5, native scroll, no hover. Hold and tap still work.
  - Reduced motion: skip the press animation and the parallax.
  - No WebGL: the first poster stands still behind the words.
- Sound: none.
