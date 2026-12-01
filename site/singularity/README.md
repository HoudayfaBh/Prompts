# SINGULARITY

One unbroken shot, 25.5 screens long. Someone leaves a chair to look at the strangest thing in the sky.

The words and pictures must stay respectful of Islamic belief: nothing that denies or sidesteps God, no chance or fate as an explanation, no eternal return, no cosmic figure or hand that could be taken for Him. Keep to wonder, and to the limits of what we know.

1. **The title.** A picture behind the hole, so it bends with everything else. The hole follows the hand. Scrolled, the letters fall in and the person sitting on the T stays.
2. **The watcher.** Infinity, behind their back.
3. **The fall.** Two exact clocks. Light from every moment of it is still on its way: move across to pull the moments apart.
4. **Past the line.** The hand is the only light. A match goes out; the last words are stretched to threads.
5. **Through.** The threads part round a hole like water round a stone, and behind it is a bent tube of torn paper and engraving. The hand leans it.
6. **The other.** Someone in the same chair, a human being (the line beside the figure says so), with the hole for a head (the same ray tracer, printed in negative). It turns to the hand. Draw on the coat to open it.
7. **The moth.** Lorenz's line, and two lives along it. Click to begin them elsewhere.
8. **The chair.** The page tears along the moth's body. Sitting down goes back to the title.

Colour means motion: teal toward, red away.

- `main.ts` the score. Everything is a function of `s`, in screens scrolled; `play(s)` says what each moment shows. `toS`/`toY` map scroll to score, so a shorter track plays the same score faster (phones).
- `index.html`, `style.css` the words and pictures, all fixed over the canvas in four depths: behind the figures 1, figures 2, the dark 3, words 4.
- `stage.ts` the canvas. `sheet()` draws the white page into its own picture, because the throat looks out on it and the tear shows past it. The brush mask over the coat is a small 2D canvas. `say()` sets the big words behind the figure.
- `glsl.ts` every scene. `HOLE` integrates u'' = -u + 3/2 u² per pixel, `TUNNEL` walks rays to the wall of a curved tube (and to the things drifting in it), `FIG` is the figure, `DARK` the writing, `PRINT` the grain and the tear.
- `marks.ts` the moth: wings, the attractor, the two lives. `gl.ts` the little WebGL it needs. `sound.ts` air and wind, off until asked for. No music.
- `art/singularity/` prompts (`all.sh`, `prompts2.py` and `all2.sh`; Higgsfield, GPT Image 2.6) and `pack.py`.

`?at=12.5` opens there. `?debug` puts the parts on `window`; `&manual` also stops the clock, and `step(dt, n)` moves it, `jumpTo(s)` goes to a place in the score. `?plain` is the page without WebGL. Phones: smaller textures, fewer steps, no glow, native scroll, fewer copies.
