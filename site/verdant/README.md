# VERDANT

A landscape architecture studio that draws gardens to outgrow it. One continuous shot of 24 screens:

1. **Ground**: the site is surveyed (contour lines while loading), drawn (the sketch inks itself, lines first, washes after) and grown (the photograph rises out of the drawing from the ground up). A lens under the hand shows the first drawing; a click turns the whole garden back into it.
2. **Time**: the same courtyard back to planting day and forward to year 25, with each pixel growing in its own order (`age.webp`, made from how much planting day and year 25 differ).
3. **Below**: the garden lifts and the section drawing opens under it. Press and hold to rain: the soil wets from the top, along the roots, and the cistern fills.
4. **Palette**: a sheet of tracing paper slides over and six herbarium specimens are laid on it. Hover lifts one.
5. **Work**: four projects, each with a tracing-paper drawing registered to its photograph. The sheet slides off as the project arrives; drag it back and the lines meet the photograph.
6. **Practice**, then **Visit**: the drawing again; click to plant trees, and the grown garden opens inside each canopy.

All pictures are GPT Image 2.6. The sketch, the two earlier ages, the section and the four project drawings were made with the finished photograph as a reference, so they line up with it. The ambience is a Mirelo field recording, looped. Sources and prompts: `art/verdant/`, packed by `art/verdant/pack.py`.

Phones get native scroll, smaller pictures, no lens or dragging, a taller section without notes, and specimen labels on touch. `?debug` exposes `verdant.go(s)`, `verdant.plant(x, y)` and `verdant.bench(n)`.

The email address `studio@verdant.example` is a placeholder.
