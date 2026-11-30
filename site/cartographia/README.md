# Cartographia

A voyage told by scrolling. Every symbol on the map becomes the thing it stands for, and turns back into a symbol on a map the visitor drew.

1. **The old names.** The title is an archipelago. The sea rises and drowns it.
2. **The course.** A rose of thirty-two winds. Point, and that is the course.
3. **The sea.** The chart tips back, its rose rises as the sun, the ship stands up off the paper. Three instruments, three panels.
4. **The sounding.** Down the line, through ruled water, to *no bottom*.
5. **The margin.** The monster's eye. It follows you, and the storm is already in its pupil.
6. **The north wind** leaves his corner. Hold the helm.
7. **The other chart.** The rain stops mid-air and is the sky. Bring the astrolabe's rule to the burning star for a latitude.
8. **Landfall**, through a glass you move.
9. **The blank.** Draw a coast. It grows shoals, hills, woods, towns and colour. Scroll on and the pen draws one for you.
10. **The chart**, with your course, latitude and coast on it, to keep as a PNG.

Almost no 3D: the only perspective is the chart tipping over. No sound.

- `glsl.ts` every shader. An engraving is a flat colour plate plus ink whose alpha is *when* it is cut, so any threshold is a drawing half made (`art/cartographia/process.py` works the times out). `chartFS` is every map: land is a distance field, so coasts are sharp at any zoom and waterlines follow from it.
- `land.ts` the fields: the title from its letters, the island from the visitor's line. `ripple.ts` the wave equation that bends the engraved water.
- `stage.ts` the press: sprites, panels, lines, and laying one scene over another. `voyage.ts` the scenes and what the visitor can do in them; `AT` is the timetable. `story.ts` the words.

`?s=12.5` starts part way. `?debug` puts `voyage`, `stage` and `jump(s)` on `window`; `?manual` also stops the clock, and `step(dt)` moves it.
