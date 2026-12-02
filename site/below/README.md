# BELOW — The deep-sea explorers

Three acts in about ten screens: the hero and its descent, the logbook seen through the faceplate, and the surface. An antique twelve-bolt diving helmet hangs in petrol-blue water under a full-width "BELOW" wordmark. The whole picture is printed in four inks (petrol, muted turquoise, aged brass, warm ivory) through a blue-noise grain. Reference: `ms3.mp4` (a dithered bust that turns to the cursor and breaks up under it). Built in a different way from THE UNKNOWN, which used the same video.

- **The helmet is code-made** (`helmet.ts`, no model files): an ellipsoid bonnet with two solder seams, a hinged faceplate with a wing-nut clamp, two side ports and a top port with guard bars, a corselet with a chest, four brail plates with twelve studs and wing nuts, an exhaust valve with a knurled cap, a spitcock, two goosenecks with couplings, and a maker's plate engraved from a canvas ("BELOW · DEEP-SEA EXPLORATION · No. 1872").
- **Light.** Ambient occlusion is baked per vertex on load from 72 depth maps. A sun shadow map is redrawn every frame because the helmet turns. Caustics are projected straight down in world space, so they slide over the brass as it turns. Reflections come from an analytic underwater sky (Snell's window, turquoise scatter, dark below). Verdigris collects in crevices and in run-off streaks.
- **Gaze.** The faceplate turns toward the hand on a heavy, underdamped spring (about ±54° yaw and ±9° pitch), with a buoyant bob and a roll that follows the turn. When no hand is present it rests three-quarters on.
- **Water.** A wave-equation height field (one cell per 3.5 css px, 120 steps a second) takes the hand's stroke. Its slope bends the whole picture, with a red/blue split at the bends. Crests catch a glint, and where the water focuses, the light brightens. The wordmark, the snow and the background all move with it. A click drops a ripple. On arrival the helmet sinks into place through a splash ring.
- **Bubbles.** The exhaust valve breathes every 5 to 9 s, and harder when the helmet turns fast. A fast hand leaves small bubbles. With sound on, each bubble is a short chirp.
- **Descent (scroll).** The depth runs 38 m to 1,240 m on a log scale. Daylight, caustics, shafts and the wordmark fade, and the gauge reads live pressure, temperature and daylight. Below about 1,000 m the hand becomes the lamp: a narrow cone lights the brass and the silt where it points. On phones it sweeps by itself.
- **Print.** `render.ts` composes the half-resolution water and shafts with the wordmark, the helmet, snow and bubbles, then quantises the result to six steps on a cool or a warm ramp. A blue-noise threshold picks the step, and a second one picks the ramp: lit helmet prints brass, verdigris and water print turquoise. `?ink=0` shows it in continuous tone.

## The logbook and the surface (`log.ts`, scroll 1.35–9.6 screens)

- **Into the helmet.** The helmet turns to face us (1.35–1.8), and the camera dollies into the faceplate glass (1.5–2.38). The glass darkens to black as the camera reaches it, so the switch to the inside view does not jump (checked with a pop detector).
- **Through the porthole.** The print pass draws a brass rim with twelve screws and the dark copper inside of the bonnet. The rim closes in from beyond the corners. The water comes up from black, and breath fog and condensation form on the inside of the glass. Ripples stay outside the glass.
- **Sightings.** There are five GPT Image specimen plates (ivory on black; luminance is the alpha) at 1,450, 2,100, 3,300, 4,700 and 8,336 m, one per 0.95 screens. Each rises past the glass at scroll speed. Each moves with a one-sided travelling wave in the vertex shader (tail, arms or web) and stays dark until the lamp finds it. Each answers the lamp in its own way: the lure brightens, the squid draws its cloak, the dumbo flaps its ears, the bell swings (and strikes, with sound on; a click swings it too), and the snailfish flicks its tail. With no hand present, the lamp goes looking for the nearest sighting. Their logbook entries ride beside them, and the gauge keeps counting down to 8,336 m.
- **Ascent and surface.** The depth rewinds, about 46 bubbles a second stream up, and the rim swings out past the edges. Snell's window comes down into view: a squeezed sky with the sun and a moving wave net, a bright rim, a mirror of the deep around it, and shafts converging on it. The cursor's ripples bend it. Last come "Come down with us.", three expeditions, and the call to action.
- Snow moves with depth (`uRise`), so it streams up on the way down and down on the way up.

## Assets

- `public/below/water.mp3`: a Mirelo hydrophone ambience (30 s, 7.5 credits; prompt in `art/below/ambience.txt`). The tail is crossfaded into the head for a seamless 26 s loop at −24 LUFS. No music.
- `public/below/log/*.webp`: five GPT Image 2.6 plates (2k, about 10 credits; prompts in `art/below/*.txt`, made by `art/below/gen.sh`).
- Fonts: Marcellus (wordmark, logo, plate), Gloock (headlines, entry titles, depth reading; chosen over Marcellus, Bricolage, Fraunces and Archivo after the user asked for something bolder) and Chivo Mono (text, gauge).

## Checks

- Per act at 1440×813@2x: hero about 4–5 ms, dolly 5.2, logbook 3.2, surface 2.4 ms. Earlier, before the logbook: about 4.2 ms per frame (60 manual steps, each followed by a 1 px `readPixels`, headless Chrome on Apple silicon). Before optimisation it was 14.9 ms. Material noise moved to vertices, the shadow filter went from 25 taps to 9, the background renders at half resolution, and there is no MSAA: the grain hides the edges.
- Phones (`?lite`): DPR 1.5, a coarser wave grid, fewer particles, a self-sweeping gaze and lamp, and the readings in a row under the wordmark.
- `?debug&manual` exposes `below.step(dt)`, `below.go(screens)`, `below.point(x, y)`, `below.leave()`, `below.R` and `below.S`.
