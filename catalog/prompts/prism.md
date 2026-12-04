Build PRISM: a six-chapter scroll website for a creative studio (identity, art direction, digital experiences). The whole site is told through one piece of glass. A real-time triangular prism refracts the page behind it, and it carries the visitor from chapter to chapter: hero, portal, column, sculpture. The page itself is monochrome; colour only appears where light passes through glass.

## Concept
- Chapter 1, the page: a glass prism floats over a huge wordmark and bends it into spectral fringes. It casts a soft shadow on the paper with a coloured caustic in it.
- Chapter 2, the angle: the prism turns end-on and dives at the camera. Its triangular end face is a window into a dark room, and when it covers the screen you are inside. There, a sentence is cut into glass shards hanging at different depths. They only line up into readable type from one exact scroll position.
- Chapter 3, the practice: in the same dark room, the shards burst away and four glass cards rise on a ring (Identity, Art direction, Digital experiences, Motion). They turn from card to card with the scroll while a giant marquee of the practice names drifts behind them, bent by the cards' glass edges.
- Chapter 4, the work: the prism stands up as a tall glass column. It sweeps across the screen at scroll speed, and each project plate is revealed on its trailing side.
- Chapter 5, the index: the column sweeps into a deep space. The camera flies forward through nine pictures hung at different depths, and through the words "We bend light / for a living." set among them.
- Chapter 6, contact: the camera pulls back. The column is a sculpture standing in a dark studio, in a band of light, throwing a spectrum across the floor that follows the cursor.

## Look
- Palette: paper `#eeeff1`, ink `#121317`, mute `#6c6f78`, light `#f4f4f6`. Chapter 2 is ink `#07070b` with a violet → blue → cyan glow. Chapter 4 is graphite `#1a1b21` lit by warm white `#fff0d6`. The only accent is a spectrum (`#ff4f3a → #ffa63a → #f2ea5a → #4fe08a → #36b6ff → #6a5bff → #b65bff`), used on the email underline and the button's hover dot.
- Type: Host Grotesk Variable. Wordmark 800 with −0.055em tracking. Headlines 700–750 with −0.05em tracking and line height 0.84–0.9. Body 500. Labels in Martian Mono, 10.5px uppercase.
- Chrome: a fixed bar with a three-facet triangle mark, a pill nav (Work, Perspective, Contact), and a "Start a project" pill with a dot that blooms into a conic spectrum on hover. The bar switches between ink and light themes depending on the world in the middle of the screen. No blend modes.
- Film grain is multiplicative (about 3%), so black stays black.

## Architecture
- One fixed WebGL canvas (three.js) and one tall spacer for the scroll height (about 14 screens). Lenis smooth scroll on desktop.
- Each chapter is a "world" rendered into a half-float render target:
  - hero: a 2D shader
  - angle: a 3D scene
  - plates: a 2D image shader
  - studio: a ray-cast floor and wall
- A composite pass shows one world, or two worlds split at the column. The glass mesh is drawn last and samples both targets.
- Every world's HTML text sits in a fixed layer. During a sweep, the old layer is clipped to the left of the column and the new one to its right with `clip-path: inset()`, so the text rides on its plate and never fades.
- Timeline, in screens of scroll:
  - portal 0.08–1.45
  - sentence to 4.15
  - practice cards to 8.15
  - six sweeps of 1.0 screens: angle → four plates (holds of 0.85) → index (hold of 2.6) → studio
  - finale pull-back of 1.3, about 21 screens in all

## The glass
- Geometry: a triangular bar (side 1) with rounded long edges (r 0.075) and quarter-round bevels on both ends (r 0.06). It is built with zero length, and an `aEnd` attribute (−1 or +1) pushes each end out by a `uHalf` uniform. The same mesh is a short hero prism and a 3.3-unit column without stretching its bevels. `aCap` marks the flat end faces.
- Shading traces each wavelength through the solid. There are 9 samples from red to violet, with IOR spread around 1.52 by ±0.05.
  - Refract in at the surface.
  - Intersect the three face planes and two cap planes, using face normals, the inradius, and the half length passed as uniforms.
  - Refract out. On total internal reflection, reflect and try again, up to 3 bounces. A ray that never escapes sees a procedural studio environment: grey floor, white ceiling, a soft box that follows the cursor, a strip light, and in the finale the warm light source itself.
  - Project the exit point plus the exit direction times a depth (2.2–3.5) to the screen and sample the world there. The world is chosen by the unclamped position, and the pixel is mirrored back on screen, so nothing flips when the column enters or leaves the frame.
- Weight the samples with a hue spectrum and normalise. Add Fresnel (Schlick) and a faint cyan-green edge tint.
- The end faces bypass all of this in the portal: no offset, no Fresnel, so they are a clean window onto the next world. The handover at full cover is pixel-identical.

## Chapter 1
- The wordmark "PRISM" is drawn to a canvas the size of the screen, 90% of its width, with manual tracking and pair kerning. On portrait screens it is turned on its side, reading upwards, at 66% of the height.
- The prism lies along X, tipped toward the viewer, and bobs gently. Hover tilts it (±0.5 rad yaw, ±0.32 pitch), which sweeps the refraction across the letters.
- Shadow: the six corners of the bar are projected along the light onto a plane behind it, then onto the screen. Their convex hull goes to the shader as a polygon SDF and draws a soft cool shadow. Inside it, a band shifted across the bar's axis is coloured by a spectrum, plus a warm focus line, and dimmed over ink.
- Small HTML: lede bottom left, a moving scroll hairline, "Fig. 01 Crown glass, 60°" bottom right.

## Chapter 2
- The prism slerps to end-on in the first 55% of the portal. Its distance to the camera is then log-interpolated, a constant zoom rate, down to the distance at which the inscribed circle of the end face covers the screen diagonal.
- The angle scene:
  - The sentence ("Change the angle, / change the light.", four lines on portrait) is drawn white on a transparent canvas.
  - The plane is cut into about 13×6 jittered grid triangles. Each carries its centroid, random numbers and barycentrics.
  - In the vertex shader each shard is rotated about its centroid by a scatter amount, then scaled about the true viewpoint C0 by 0.5–1.48. It slides along its own ray, so from C0 the pieces tile the sentence exactly.
  - The camera orbits ±0.92 rad yaw with a little pitch. It holds flat around the middle of the chapter (`u²(2−u)` easing, slope matched where the portal hands over).
  - Shards are premultiplied glass: a faint body, thin rims from barycentrics in spectrum colours, Fresnel, and type with a chromatic split that grows with scatter. They nearly disappear when aligned.
- At the true angle, a two-line note (bottom left) and three disciplines (bottom right) rise out of line masks.

## Chapter 3: practice
- The orbit carries on past the sentence at the same speed, then settles: yaw eases out with `1 − e^(−h/0.65)`, and pitch drops to a near-level view.
- The shards burst along their own outward lines and leave the frame.
- Four 3:4 cards (1.5 × 2.0) on a ring of radius 2.05 rise from below and spin into place.
  - Once the ring has settled, the first card holds for half a screen. Then the ring turns 90° per 0.72 screens with a soft detent (`c − 0.82·sin(2πc)/2π`): it slows at each card but never fully stops, with a little inertia (damped at 6/s) on top of the smooth scroll.
  - Hover tilts the ring and moves the card sheen.
- Each card is a canvas texture: a photograph, its number, the title (700) and one line, printed inside a rounded rectangle.
  - The outer 7.5% is glass. It samples the room's background, including the marquee, offset along the screen-space gradient of the rounded-rect SDF and split into RGB.
  - A thin bright edge line, a specular sheen and a Fresnel sheen.
  - Cards turned away from the front dim to 42%. Their backs show the picture mirrored and faint behind glass.
- The marquee is part of the room's background shader: one cycle of "Identity ▲ Art direction ▲ Digital experiences ▲ Motion ▲" in Host Grotesk 600, about 29% of the screen height. It enters from the right edge and flows left at 0.45 screen widths per screen of scroll.
- The chapter label slides from "02 Perspective" to "03 Practice". A two-line note rises out of its masks.

## Chapter 4: work
- Four 16:9 photographic plates, each themed on light:
  - a glass-slab sculpture throwing a rainbow in a limestone gallery
  - a man before ribbons of refracted light in a black room
  - a white monolith with a triangular window on a reflecting pool
  - a man in an ivory coat behind reeded glass
- Each plate covers the screen, slowly zooms from 1.1 to 1.025 over its life, drifts slightly with its sweep and with the cursor, and has a scrim lower left and under the bar.
- Captions: a huge name (12.5vw, 750) and a mono meta row (type, disciplines, year), with "03 Selected work 01 / 04" top left.
- The column: close camera (fov 52), vertex toward the viewer. It travels from just off the right edge to just off the left edge, half linear and half smootherstep, and turns 0.9 rad as it goes.

## Chapter 5: index
- A dark space (`#08080b`) with a faint far light and a thin spectral ring around it.
- Nine pictures with mono captions (name left; type and year right) hang on alternating sides every ~4 units in depth. The words "We bend light / for a living." (7.4 units wide) sit on the path between the fifth and sixth pictures.
- The camera flies from z 7 to −41 across the chapter's whole life, including both sweeps, with a gentle sway and cursor parallax. It passes through the words.
- Pictures fade into the dark with depth and fade out just before they pass the camera.
- Hover (raycast) turns the picture toward the cursor, grows it 6% and draws a spectral rim.
- On narrow screens the field tightens toward the path and the pictures and words shrink.

## Chapter 6: contact
- The last sweep leaves the column just off-screen left. The camera then pulls back and pans (fov 52 → 34) until the column stands at about 30% of the width. The contact block is on the right: "Let's find your angle.", one line, a big email with a spectrum underline, and a footer with "Back to the first light".
- The studio is ray-cast per pixel: a floor and a back wall with a cove.
  - A band of warm light crosses the floor through the column's foot.
  - The column's shadow (hull of the footprint and its copy along the light) is sharp at the foot and soft at the tip.
  - Beside the shadow, a caustic widens and fans into a full spectrum.
  - Contact darkness at the foot.
- The cursor turns the light ±0.6 rad and lengthens it, so the band, shadow and spectrum swing visibly. The column turns a little with the cursor too.

## Details
- Compile every material and upload every texture before the first frame.
- Phones: canvas pixel ratio 1.25, 5 spectral samples, fewer shards, smaller images, native scroll, no hover.
- Honour reduced motion: no idle bob, native scroll.
