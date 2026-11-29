# TERRA

A desert retreat cut into a canyon. Served at `/terra/` by `npm run dev` in the repo root.

Scroll is the time of day: one unbroken shot from first light (06:10) to the last lamp (21:45), along the pool, through the building and out to the stars.

- `stage.ts` draws everything: footage, letters, foreground rocks, dust. `DAY` is the timetable the whole page keys off, in screens of scroll.
- `film.ts` decodes the footage with WebCodecs into a pool of textures. Without WebCodecs, or with reduced motion, five stills dissolve instead.
- `glsl.ts` relief from depth, motion interpolation between frames, sunrise, water, the words on the passage walls, fire and stars.
- `glyphs.ts` the house letters, drawn for this project. T E R A H, enough for TERRA and AETHER.
- `story.ts` what the copy does and when. `STOPS` are the navigation targets, `CLOCK` the hour shown in the bar.
- `reserve.ts` the booking panel. It sends nothing: connect a booking engine in the submit handler.
- `sound.ts` wind, passage, fire and crickets, synthesised. Off until asked for.
- `art/terra/` keyframes and clips (Higgsfield: GPT Image 2.6, Kling 3.0 4K) and the numbered scripts that turn them into `.film` files.

`?debug` exposes `stage` and `go(screens)`.

Place names, prices and figures in the copy are invented.
