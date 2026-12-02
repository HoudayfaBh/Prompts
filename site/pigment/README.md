# PIGMENT — The origins of colour

One continuous shot (about 25 screens) from a painting back to where its colours came from. Every chapter is a plate; the next one is swept up over it like a sheet of paint, at exactly the speed of the scroll, while the old one drifts up more slowly and darkens (stencil-masked brush edge, `EDGE`/`RIM` in `glsl.ts`). Page text lives in one container per plate and travels with it. Hover and scroll drive everything; the only clicks are optional ones (a daub on the wheel, navigation).

| S (screens) | Plate | What moves |
| --- | --- | --- |
| 0 | The Colourman's Table | Hover a pigment (label row, or rest on the painting) and the painting becomes a map of it; the headline becomes "This blue was once *a stone*." |
| 0.45–3 | Closer | The frame tilts and falls into the blue sleeve: paint surface, then grains; a magnification counter and notes pinned to the painting. |
| 3–6.4 | I Ground — ultramarine | Notes on the lapis; moving over it grinds it (muller cursor), and so does the scroll; dust falls into a heap and the word fills with blue. |
| 6.4–9.6 | II Dug — ochre | The cursor is the torch; three hands are blown onto the wall as you scroll. |
| 9.6–14.4 | III Harvested — carmine, Tyrian purple | Notes on the cochineal; the scroll crushes it and crimson spreads; 12,000 murex shells settle into a heap under 1.4 g of dye. |
| 14.4–19.4 | IV Fired — Egyptian blue | The scroll heats the crucible to 850 °C (notes on its contents); it cools blue and gets its own beat; then vermilion, Prussian blue and mauve paint themselves on. |
| 19.4–21.5 | The palette | A wheel of 24 pigments that rests while you scroll past (it only drifts a little). Hover a colour to read it; click to turn the wheel to it and keep it. Nothing is chosen on arrival. |
| 21.5–25.3 | Back to the table | The painting, sorted into seven heaps of powder (by hue, as a conservator would), flies back together with the scroll; the frame closes; the hand parts the grains to the chalk ground. |

- `scene.ts` draws the plates from S (`SHEETS` sets when each rises); `main.ts` moves the text containers, pins notes to objects (`project()` mirrors the sprite lens), and runs the hover; `data.ts` is the pigments; `buildGrains()` sorts the painting into heaps.
- Pictures: GPT Image 2.6 (`art/pigment/gen.sh`, prompts beside it), packed by `art/pigment/pack.py`. The hero is `hero-man.png`, made from `hero.png` as a registered reference. No sound (removed at the user's request; the generated originals are still in `art/pigment/sound`).
- `?debug` exposes `pigment.go(S)`, `hover(i)`, `wheel(i)`; `?lite` forces the phone mode.
- In dev, `main.ts` declines full reloads that the shared Vite server sends when another hero's script changes (Vite 8 reloads every open page then); its own files still reload it. The guard is not in the build.
