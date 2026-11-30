# Solitude

One night alone, in seven pictures. Each holds one figure and one small warm light.

1. **Drift.** A rowing boat moored in a meadow. 2. **Leave.** A door with no house. 3. **Wander.** Paper birds out of a skylight. 4. **Notice.** A dark room: still lifes as bright as the pointer that passes over them. 5. **Remember.** A house that is only in the water. 6. **See.** 7. **Return.**

*Sit a while* takes everything away but the picture and the sound for one minute.

- `scenes.ts` the seven places: where the light is, what must stay in frame, how many stars, fireflies and sparks.
- `stage.ts`, `glsl.ts` the pictures. A scene is a still that hands over to a six-second film whose first frame it is. Stars, the shooting star, fireflies, sparks, halation and grain are live. A transition is one light becoming another: the next picture's lamps come through the dark first, then the rest of it.
- `sound.ts` four recorded beds of natural sound that follow the story. No music. Off until asked.
- `main.ts` words, scroll, the dark room, the minute.
- `art/solitude/` prompts, `soul.sh` (stills), `film.sh` (films; 96 credits each, do not rerun lightly), `pack.sh` (both into `public`).

`?s=4.5` starts part way, `?minute=10` shortens the minute, `?debug` puts `stage` on `window`. Reduced motion shows stills and plain dissolves; without WebGL the first picture stands behind the words.
