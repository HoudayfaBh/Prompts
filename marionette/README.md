# The Puppet Master

A hero section. `npm install`, then `npm run dev` (http://localhost:5179) or `npm run build`.

- `src/stage.ts` composition, what each finger does, tension, cutting and retying, camera, framing. The hands' resting posture is `POSE` at the top.
- `src/hand.ts` the jointed hand: 16 rigid porcelain parts on ball joints, plus the thread wound on each fingertip.
- `src/face.ts` the mask: ten springs under the skin, a soft rigid body, the eyelids, the gaze.
- `src/threads.ts` the strings: simulated, plucked, severed, retied.
- `src/glsl.ts` light and materials. `room()` is the studio (softboxes as rectangles), `pulled()` is how skin stretches.
- `src/post.ts` depth of field, halation, grade, grain.
- `src/sound.ts` ten tuned strings, synthesised live. Off until asked for.
- `art/` source views (generated with Higgsfield) and the scripts that cut, rigged and baked the models. Not shipped.

Feel: reach of the cursor is the `0.21` in `Stage.tick()`. How far skin stretches is `0.125`. How long a single cut thread stays cut is `3.6` seconds.
