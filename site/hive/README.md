# HIVE

A product site for an imagined AI colony. Each section is one thing real ants do, and the feature it stands for.

1. **Top.** An ant carries the last piece. 2. **Trails.** A working colony finds food; its roads are simulated, not drawn. 3. **Castes.** Six kinds of agent. 4. **A job.** Three recordings with a tape to drag. 5. **Tools.** Army ants become a bridge. 6. **Memory.** Down through a cast nest. 7. **Trust.** A quorum. 8. **Plans.** 9. **Start.** The piece arrives, as a full stop.

- `glsl.ts`, `stage.ts` every picture, redrawn as raster lines: absent in the light, thick in the dark, broken where they begin, closed to one-bit pixels in the darkest parts. A section arrives by swelling up out of the lines of the one before. Orange is keyed by saturation, so it survives in a monochrome picture.
- `scenes.ts` what each section shows, in which two colours, where it sits, and which parts of a still sway (antennae, jaws, abdomens).
- `crew.ts` small ants, and headings carried in one load at a time. Reads the same glyphs as the typeface.
- `trails.ts` the colony. Most of it walks unseen so that roads form within a scroll; a few dozen ants are shown, strolling. The reading side is a wall to them.
- `run.ts` the recordings.
- `art/hive/` `glyphs.txt` and `font.py` make Petiole, the typeface. `pack.sh` packs the stills and the one film.

Everything sits on one unit, `u`: raster lines are 2u apart, pixels u wide, type in whole units.

`?s=castes.5` starts part way, `?debug` puts the parts on `window`. Reduced motion shows settled states; without WebGL the words stand on flat colour. No sound.
