# The Crimson Ronin

A hero section. `npm install`, then `npm run dev` (http://localhost:5177) or `npm run build`.

- `src/webgl/Bust.ts` loads the sculpture and unwraps it: every texel of its UV atlas becomes one grain of dust. Ambient occlusion is baked here at load.
- `src/webgl/Dust.ts` GPU simulation of those grains: cursor brush, blade cut, healing.
- `src/webgl/Stage.ts` light, shadow, sun, four-ink print, cut, pointer, framing. Framing is in `resize()`.
- `src/webgl/glsl.ts` ink colours (`INKS`) and the sculpture's lighting (`sculptTone`).
- `art/` source views and the uncompressed mesh (not shipped). Generated with Higgsfield.

Feel: brush size is `uRadius` in `Stage.resize()`. Healing time is the `heat` decay near the end of the sim shader in `Dust.ts`. Turning speed is the `yaw` line in `Stage.tick()`.
