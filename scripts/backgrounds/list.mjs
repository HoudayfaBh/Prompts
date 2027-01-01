// The Backgrounds page's pictures, in the order it shows them, except that scenes of one design
// are kept apart (`list`, at the end). Each is one 16:9 scene that
// works alone behind a hero: no lettering, no buttons, no product.
//
// design  the design it comes from        name   what it is called on the page
// tags    abstract, nature, space, illustrated, places, figures (dark and light are measured)
// motion  how it could move, for the films to come
//
// Taken from the running page (scripts/backgrounds/shoot.mjs):
//   query, scroll (screens), mouse ([[x, y], ...] as shares of the screen), settle and wait (ms, before and after the pointer)
//   css    what to take off, on top of clean.js     keep   what clean.js must leave (parts drawn in CSS)
//   patch  [file, find, replace] in the code the page is served
// Or, with `file`, a hero's own full picture under site/public; crop is where a taller one is cut (0 top, 1 bottom).
//
// film    the scene as a video that loops (scripts/backgrounds/film.mjs): seconds, fps (30), and either
//   what is added to the scene for it: patch, css, pointer ((t) => [x, y], a closed path), warm (seconds run before the first frame),
//          blend (seconds of its end laid over its start, for a scene whose motion cannot be made to end where it began), or
//   file   a film the hero was made with, from the repository's root (art/ stays on this Mac), and its blend; `from` leaves out
//          its first seconds, and `back` plays it there and back instead, turning round at that frame
//   opens  the loop's frame the film begins with, which is also the scene's picture, where its first is not the best one
// The patches time a scene's own motion to come round in exactly `seconds`: `turn` is one round, as an angle.

const gone = (selectors) => `${selectors} { display: none !important; }`;

/** GLSL or JS: the angle at time `t` of something that comes round n times in L seconds. */
const turn = (t, L, n = 1) => `(${t} * ${((Math.PI * 2 * n) / L).toFixed(7)})`;
/** GLSL: a small circle, for a noise to be read along: it ends where it began. */
const circle = (t, L, r, n = 1, at = 0) => `(${r.toFixed(3)} * vec2(cos(${turn(t, L, n)} + ${at.toFixed(2)}), sin(${turn(t, L, n)} + ${at.toFixed(2)})))`;

const scenes = [
  { id: 'singularity-hole', design: 'singularity', name: 'Event horizon', tags: ['space'], motion: 'the disc turns and the hole follows a slow cursor',
    css: gone('img, .obs'), mouse: [[0.6, 0.45], [0.5, 0.5]],
    patch: [['singularity/stage.ts', 'uTitleA: s.title', 'uTitleA: 0'], ['singularity/main.ts', 'seat(E.obs, (stage ? 1 : 0)', 'seat(E.obs, 0'],
      ['singularity/main.ts', 'vh * (tall ? .46 : .4)]', 'vh * .5]']],
    film: { seconds: 16, blend: 3, patch: [['singularity/stage.ts', 'uTime: this.time % 10', 'uTime: 0'], ['singularity/stage.ts', 'uGrain: .085', 'uGrain: .05']], pointer: '(t) => { const a = t * Math.PI / 8; return [0.5 + 0.16 * Math.sin(a), 0.5 + 0.12 * Math.sin(a) * Math.cos(a)]; }' } },
  { id: 'hive-ant', design: 'hive', name: 'Worker ant', tags: ['figures', 'illustrated'], motion: 'the ant works its cube, drawn in moving lines', css: gone('.bubble, #crew'),
    patch: [['hive/glsl.ts', 'bool b = fract(css.y / tp) > 1. - f;', 'bool b = false;']],
    film: { seconds: 145 / 24, fps: 24 } },
  { id: 'stride-contours', design: 'stride', name: 'Contour lines', tags: ['abstract'], motion: 'the lines wander and a lamp passes over them',
    mouse: [[0.4, 0.5], [0.66, 0.4]],
    patch: [['stride/stage.ts', 'g.visible = p.vis && this.intro > .01;', 'g.visible = false;'], ['stride/stage.ts', 'hb[0].set((w - ww) / 2 * D', 'hb[0].set(-1e5'],
      // without the shoe the lines are the picture: drawn brighter, and the lamp reaches further
      ['stride/glsl.ts', 'c+=tint*(ln*.012+maj*.022)', 'c+=vec3(.8,.9,1.)*(ln*.055+maj*.12)'], ['stride/glsl.ts', 'vec3 c=rock*(.10+.26*ml)', 'vec3 c=rock*(.22+.62*ml)'],
      ['stride/glsl.ts', 'float cone=exp(-r*r*7.5)*uLampOn, core=exp(-r*r*30.)*uLampOn;', 'float cone=exp(-r*r*3.)*uLampOn, core=exp(-r*r*9.)*uLampOn;']],
    film: { seconds: 16, patch: [
      ['stride/glsl.ts', 'texture2D(uT,m+vec2(.31,.12))', `texture2D(uT,m+vec2(.31,.12)+${circle('uTime', 16, 0.03)})`],
      ['stride/glsl.ts', 'texture2D(uT,m*.37+.5)', `texture2D(uT,m*.37+.5+${circle('uTime', 16, 0.03, -1, 2)})`],
      ['stride/stage.ts', 'const auto = !px.moved', 'const auto = true'],
      ['stride/stage.ts', 'Math.sin(q * .55 + .6)', `Math.sin(${turn('q', 16)} + .6)`], ['stride/stage.ts', 'Math.sin(q * .83)', `Math.sin(${turn('q', 16, 2)})`]] } },
  { id: 'solitude-lantern', design: 'solitude', name: 'Lantern field', tags: ['illustrated', 'figures'], motion: 'as filmed', file: 'solitude/drift.webp',
    film: { seconds: 29 / 6, fps: 24, blend: 29 / 24, file: 'art/solitude/f-drift.mp4' } },
  { id: 'forma-garden', design: 'forma', name: 'Blue garden tiles', tags: ['illustrated'], motion: 'tiles turn over, one by one',
    css: gone('#plate, .stems, .buds'), patch: [['forma/main.ts', 'heroWall.quiet = [', 'heroWall.quiet = [0, 0, 0, 0]; ['],
      ['forma/wall.ts', 'if (this.idle > 1.6 && !still', 'if (false && !still']],
    film: { seconds: 12, patch: [
      // tiles turn for nine seconds, and all lie flat again before the twelfth
      ['forma/wall.ts', 'if (false && !still', 'if (window.__t % 12 > .4 && window.__t % 12 < 8.6'], ['forma/wall.ts', 'Math.random() < dt * (touch ? .6 : 1.3)', 'Math.random() < dt * 5'],
      ['forma/wall.ts', 'touch ? 1.25 : 1.6', '2'],
      ['forma/wall.ts', 'if (this.awake-- <= 0) return;', '']] } },
  { id: 'linea-dusk', design: 'linea', name: 'Alps at dusk', tags: ['nature'], motion: 'the reflections shimmer as the light goes',
    patch: [['linea/main.ts', 'scene.add(trainRoot);', ''], ['linea/world.ts', 'group.add(deck);', ''], ['linea/world.ts', 'group.add(ribbon(', 'void (ribbon('],
      ['linea/world.ts', 'group.add(sl);', ''], ['linea/world.ts', 'group.add(piers);', ''], ['linea/world.ts', 'group.add(lamps);', '']],
    film: { seconds: 16, patch: [ // its water is nearly still: finer, stronger ripples, drawn every frame
      ['linea/main.ts', '(stage === "seat" || idleTick)', 'false'],
      ['linea/world.ts', 'n(p + vec2(t, 0.0)) - n(p + vec2(0.0, t * 0.7) + 7.3)', `n(p + ${circle('uTime', 16, 1.1)}) - n(p + ${circle('uTime', 16, 0.9, -1, 1)} + 7.3) + 0.6 * (n(p * vec2(5., 4.) + ${circle('uTime', 16, 1.6)}) - n(p * vec2(5., 4.) + ${circle('uTime', 16, 1.6, -1, 2)} + 5.1))`],
      ['linea/world.ts', 'n(p * 2.1 - vec2(t * 0.6, 0.0) + 3.1) - n(p * 1.7 + vec2(0.0, t) + 1.7)', `n(p * 2.1 + ${circle('uTime', 16, 1.2, 1, 3)} + 3.1) - n(p * 1.7 + ${circle('uTime', 16, 1.2, -1, 4)} + 1.7) + 0.6 * (n(p * vec2(4., 5.) + ${circle('uTime', 16, 1.6, 1, 5)} + 9.2) - n(p * vec2(4., 5.) + ${circle('uTime', 16, 1.6, -1)} + 2.4))`],
      ['linea/world.ts', 'g *= 0.011 * exp(-dist / 260.0);', 'g *= 0.030 * exp(-dist / 420.0);']] } },
  { id: 'quell-gradient', design: 'quell', name: 'Night into day', tags: ['abstract'], motion: 'the colours flow into each other',
    css: `${gone('.h-band')} .hero { padding: 0 !important; } .h-win { width: calc(100vw + 80px) !important; height: calc(100vh + 80px) !important; margin: -40px !important; }`,
    film: { seconds: 20, patch: [
      ['quell/mesh.ts', 'vec2(t * 0.02, uSeed)', `vec2(0., uSeed) + ${circle('t', 20, 0.25)}`], ['quell/mesh.ts', 'vec2(uSeed * 1.7, -t * 0.017)', `vec2(uSeed * 1.7, 0.) + ${circle('t', 20, 0.25, -1)}`],
      ['quell/mesh.ts', 'sin(t * (0.04 + 0.011 * fi) + s)', `sin(${turn('t', 20)} * (mod(fi, 2.) * 2. - 1.) + s)`], ['quell/mesh.ts', 'cos(t * (0.034 + 0.009 * fi) + s * 1.31)', `cos(${turn('t', 20)} + s * 1.31)`],
      ['quell/mesh.ts', 'fract(t * 5.0) * vec2(41.0, 89.0)', 'vec2(0.)'], ['quell/mesh.ts', 'col += gr * 0.07;', 'col += gr * 0.012;'],
      // its print texture, light specks and a dot grid, looks like dirt over a whole screen
      ['quell/mesh.ts', 'step(0.985, sp) * 0.06', '0.'], ['quell/mesh.ts', 'smoothstep(0.95, 0.35, length(cell)) * 0.028', '0.']] } },
  { id: 'folio-glow', design: 'folio', name: 'Ember glow', tags: ['abstract'], motion: 'the glow turns slowly round the dark', css: gone('.figures, #water'),
    patch: [['folio/glsl.ts', 'c += (c1 * .55 + c4 * .12) * exp(-f * f * 2.6) * (.30 + .55 * uGlow);', '']],
    film: { seconds: 16, patch: [
      ['folio/glsl.ts', 'noise(p * 1.15 + t)', `noise(p * 1.15 + ${circle('uT', 16, 0.55)})`], ['folio/glsl.ts', 'noise(p * 1.15 + 7.3 - t * 1.2)', `noise(p * 1.15 + 7.3 + ${circle('uT', 16, 0.6, -1, 1)})`],
      ['folio/glsl.ts', 'fract(uT) * 61.', '0.'], ['folio/glsl.ts', '- .5) * .020;', '- .5) * .012;']] } },
  { id: 'pelagic-reef', design: 'pelagic', name: 'Painted ocean', tags: ['illustrated', 'nature'], motion: 'sunrays, jellyfish and the ribbon float', keep: '.flare',
    film: { seconds: 15.125, fps: 24, css: '.bank .ribbon { animation-duration: 7.5625s !important; }', patch: [
      // every jellyfish pulses three times (jelly.mp4 lasts 121 frames), and wanders once round
      ['pelagic/main.ts', 'Number(v.dataset.rate ?? 1)', '1'], ['pelagic/main.ts', 'px: 19 + Math.random() * 9', 'px: 15.125'], ['pelagic/main.ts', 'py: 13 + Math.random() * 6', 'py: 15.125'],
      ['pelagic/main.ts', 'Math.sin(s * .9 + d.ph)', `Math.sin(${turn('s', 15.125, 2)} + d.ph)`], ['pelagic/main.ts', 's * 6.283 /', 's * 6.2831853 /']] } },
  { id: 'solitude-lake', design: 'solitude', name: 'House in the lake', tags: ['illustrated', 'figures'], motion: 'as filmed', file: 'solitude/remember.webp',
    film: { seconds: 29 / 6, fps: 24, blend: 29 / 24, file: 'art/solitude/f-remember.mp4' } },
  { id: 'signal-wave', design: 'signal', name: 'Pixel wave', tags: ['abstract'], motion: 'the wave rolls and throws off pixels',
    film: { seconds: 12, patch: [
      // four swells a quarter of their road apart: each ends where the next one began
      ['signal/main.ts', 'const SPEED = lite ? .04 : .03;', 'const SPEED = .32 / 12;'], ['signal/main.ts', 'u,\n\t\tpeak: .85 + .15 * hash(i, 1, 6),', 'u: i * .32 - .14,\n\t\tpeak: .92,'], ['signal/main.ts', 'p.peak = .8 + .2 * hash(hero.next++, 1, 6);', ''],
      ['signal/main.ts', 'p.u = -.14;', 'p.u -= 1.28;'],
      ['signal/main.ts', 'Math.sin(u * 9 - t * .9)', `Math.sin(u * 9 - ${turn('t', 12, 2)})`], ['signal/main.ts', 'Math.sin(u * 31 - t * 1.4)', `Math.sin(u * 31 - ${turn('t', 12, 3)})`],
      ['signal/main.ts', 'Math.sin(u * 23 + t * 1.7) * Math.sin(u * 7 - t * .6)', `Math.sin(u * 23 + ${turn('t', 12, 3)}) * Math.sin(u * 7 - ${turn('t', 12, 1)})`], ['signal/main.ts', 'Math.sin(u * 70 - t * 5.2)', `Math.sin(u * 70 - ${turn('t', 12, 10)})`],
      ['signal/main.ts', '(t * .045 + k * .55) % 1.3 - .15', '(t * .65 / 12 + k * .65) % 1.3 - .15'],
      // the noise repeats every 18 rows, and climbs 18 or 36 of them
      ['signal/main.ts', 'y0 = (yi & 255) << 8, y1 = (yi + 1 & 255) << 8', 'y0 = ((yi % 18 + 18) % 18) << 8, y1 = (((yi + 1) % 18 + 18) % 18) << 8'], ['signal/main.ts', 'const T1 = t * 1.5, T2 = t * 2.9', 'const T1 = t * 1.5, T2 = t * 3'],
      ['signal/main.ts', 'Math.floor(t * 60)', 'Math.round(t % 12 * 60) % 720'], ['signal/main.ts', 'Math.floor(t * 600)', 'Math.round(t % 12 * 60) % 720 * 10'],
      ['signal/main.ts', 'const band = (t * .07 % 1.4 - .2) * innerHeight;', 'const band = -9e9;']] } },
  { id: 'sumi-dragon', design: 'sumi', name: 'Ink dragon', tags: ['illustrated', 'figures'], motion: 'smoke drifts, embers glow', css: gone('[data-k]'),
    patch: [['sumi/main.ts', 'world.kanji.uniforms.uIn.value = smooth(.35, 2.2, t - t0);', 'world.kanji.uniforms.uIn.value = 0;']],
    film: { seconds: 14, blend: 3 } },
  { id: 'lull-clouds', design: 'lull', name: 'Pink cloud', tags: ['nature', 'abstract'], motion: 'the cloud breathes', css: gone('.dots'),
    film: { seconds: 10, patch: [
      ['lull/cloud.ts', 'n2(uv * 3.2 + t * 0.05)', `n2(uv * 3.2 + ${circle('t', 10, 0.4)})`], ['lull/cloud.ts', 'n2(uv * 3.2 + 9.7 - t * 0.04)', `n2(uv * 3.2 + 9.7 + ${circle('t', 10, 0.4, -1, 1)})`]] } },
  { id: 'iris-bloom', design: 'iris', name: 'Iris', tags: ['nature'], motion: 'the focus moves from flower to flower', css: gone('.ring-card, .af, .dots'),
    film: { seconds: 16, patch: [
      ['iris/lens.ts', 'Math.sin(time * .9 +', `Math.sin(${turn('time', 16, 2)} +`], ['iris/lens.ts', 'Math.sin(time * .5 +', `Math.sin(${turn('time', 16)} +`],
      // the bloom, the far flower, the near one, and back
      ['iris/main.ts', 'narrow() ? HERO_N : HERO, () => .56)', 'HERO, () => { const c = ((window.__t || 0) % 16 + 16) % 16; return c < 6 ? .56 : c < 10 ? .06 : c < 14 ? .3 : .56; })']] } },
  { id: 'unknown-well', design: 'unknown', name: 'Gravity well', tags: ['space'], motion: 'rings run across the floor, stars turn',
    patch: [['unknown/main.ts', 'R.titleShow = smooth(.1, 1.2, since);', 'R.titleShow = 0;'], ['unknown/main.ts', 'R.titleLetters = smooth(0, .3, since);', 'R.titleLetters = 0;'],
      ['unknown/render.ts', 'vec4 A = texture(tA, uv);', 'vec4 A = vec4(0.);'], ['unknown/render.ts', 'vec4 B = texture(tB, uv);', 'vec4 B = vec4(0.);']],
    film: { seconds: 16, patch: [
      ['unknown/render.ts', 'n.z * 24.0;', 'n.z * 24.0 - time * .5;'], ['unknown/render.ts', 'vec2(time * 0.006, -time * 0.003)', circle('time', 16, 0.2)],
      ['unknown/render.ts', 'sin(time * (0.5 + h * 2.0)', `sin(${turn('time', 16)} * floor(2. + h * 1000. - 986.)`], ['unknown/render.ts', 'sin(time * (0.7 + hx)', `sin(${turn('time', 16)} * floor(2. + (hx - .93) * 60.)`]] } },
  { id: 'unknown-nebula', design: 'unknown', name: 'Blue nebula', tags: ['space'], motion: 'stars drift past the planet', file: 'unknown/cosmos.webp' },
  { id: 'musashi-mist', design: 'musashi', name: 'Ink mountains', tags: ['illustrated', 'nature'], motion: 'mist moves between the ridges',
    patch: [['musashi/main.ts', 'u.uWordDay.value.set(wx,', 'u.uWordDay.value.set(-1e5,'], ['musashi/main.ts', 'u.uWordDusk.value.set(wx,', 'u.uWordDusk.value.set(-1e5,'],
      ['musashi/stage.ts', 'this.figMesh.visible = true;', 'this.figMesh.visible = false;'],
      ['musashi/stage.ts', 'const back = new THREE.Points(g, this.motes);', 'const back = new THREE.Points(new THREE.BufferGeometry(), this.motes);'], ['musashi/stage.ts', 'const front = new THREE.Points(g, this.motes);', 'const front = new THREE.Points(new THREE.BufferGeometry(), this.motes);']],
    film: { seconds: 20, patch: [
      ['musashi/glsl.ts', 'fract(uTime * 7.13) * 97.0', '0.'],
      // banks of mist cross the ridges: a noise that repeats across, so that it can pass and be back
      ['musashi/glsl.ts', 'vec3 dayPlate(vec2 p) {', `float bank(vec2 p, float P) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); float a = mod(i.x, P), b = mod(i.x + 1., P);
  return mix(mix(hash(vec2(a, i.y)), hash(vec2(b, i.y)), f.x), mix(hash(vec2(a, i.y + 1.)), hash(vec2(b, i.y + 1.)), f.x), f.y); }
vec3 dayPlate(vec2 p) {`],
      ['musashi/glsl.ts', 'c = mix(c, PAPER * (1.0 + fb * 0.06), mist * 0.85);', `c = mix(c, PAPER * (1.0 + fb * 0.06), mist * 0.85);
  { vec2 q = p / uView.y; float s = uTime / 20.; float b = .55 * bank(q * vec2(2., 6.) + vec2(-s * 4., 0.), 4.) + .3 * bank(q * vec2(4., 12.) + vec2(-s * 8., 3.), 8.) + .15 * bank(q * vec2(9., 22.) + vec2(-s * 9., 7.), 9.);
    c = mix(c, PAPER * (1.02 + fb * .06), smoothstep(.38, .72, b) * smoothstep(.2, .45, q.y) * .9); }`]] } },
  { id: 'membrane-hand', design: 'membrane', name: 'Behind the sheet', tags: ['figures', 'abstract'], motion: 'the hand presses and slides behind the sheet',
    patch: [['membrane/art.ts', 'title("Behind the"', 'title(" "'], ['membrane/art.ts', 'title("Membrane"', 'title(" "'],
      ['membrane/art.ts', 'dot(x + small * .38, y - small * .35, small * .38);', ''], ['membrane/art.ts', 'label("BOTANICAL PRINT STUDIO"', 'label(" "']],
    film: { seconds: 8, patch: [
      // it presses towards us, slides a little, and lets go
      ['membrane/main.ts', 'Math.sin(now * .00167)', `Math.sin(${turn('now', 8000)})`], ['membrane/main.ts', '+ breath * .0018', `+ breath * .010`], ['membrane/main.ts', '+ breath * .003;', `+ Math.cos(${turn('now', 8000)}) * .014;`],
      ['membrane/main.ts', '.86 + breath * .025', '.80 + breath * .16']] } },
  { id: 'solitude-door', design: 'solitude', name: 'Open door', tags: ['illustrated', 'figures'], motion: 'as filmed', file: 'solitude/leave.webp',
    film: { seconds: 29 / 6, fps: 24, blend: 29 / 24, file: 'art/solitude/f-leave.mp4' } },
  { id: 'leeward-pressure', design: 'leeward', name: 'Pressure lines', tags: ['abstract'], motion: 'the isobars breathe and drift',
    css: `${gone('.nav, .users, .ask, .chips, .probe')} .frame { max-width: none !important; border: 0 !important; } .hero { height: 100vh !important; max-height: none !important; border: 0 !important; }`,
    patch: [['leeward/field.ts', 'mix(0.13, 0.3, major)', 'mix(0.42, 0.95, major)'], ['leeward/field.ts', 'smoothstep(0.35, 1.25, d)', 'smoothstep(0.35 * uDpr, 1.25 * uDpr, d)']],
    film: { seconds: 16, patch: [
      ['leeward/main.ts', 'v.energy = damp(v.energy, swell, 3, dt);', `v.energy = .16 - .16 * Math.cos(${turn('clock', 16)});`],
      ['leeward/field.ts', 'fbm(q * 1.7 + vec2(t * 0.03, -t * 0.018) + uSeed)', `fbm(q * 1.7 + ${circle('t', 16, 0.16)} + uSeed)`],
      ['leeward/field.ts', 'fbm(q * 4.2 - vec2(t * 0.02, 0.0) + uSeed * 2.0)', `fbm(q * 4.2 + ${circle('t', 16, 0.16, -1)} + uSeed * 2.0)`]] } },
  { id: 'leeward-front', design: 'leeward', name: 'Weather front', tags: ['abstract'], motion: 'bands of colour drift like weather on a map',
    css: `${gone('.nav, .users, .ask, .chips, .probe')} .frame { max-width: none !important; border: 0 !important; } .hero { height: 100vh !important; max-height: none !important; border: 0 !important; }`,
    patch: [['leeward/field.ts', 'if (mode == 0) {', 'if (mode == 99) {'], ['leeward/field.ts', 'c += g * 0.11;', 'c += g * 0.025;']],
    film: { seconds: 16, patch: [
      ['leeward/main.ts', 'v.energy = damp(v.energy, swell, 3, dt);', `v.energy = .3 - .3 * Math.cos(${turn('clock', 16)});`],
      ['leeward/field.ts', 'fbm(q * 1.25 + vec2(t * 0.03, t * 0.017) + uSeed)', `fbm(q * 1.25 + ${circle('t', 16, 0.2)} + uSeed)`]] } },
  { id: 'mochi-powder', design: 'mochi', name: 'Blue powder', tags: ['abstract'], motion: 'powder drifts across the blue',
    patch: [['mochi/main.ts', 'x.fillText("MOCHI", wx, wy);', ''], ['mochi/main.ts', 'x.fillText(label, lx, ly);', ''], ['mochi/main.ts', 'scene.add(m);', ''],
      ['mochi/main.ts', 'uShadow.value[i].set(o.r.x + o.r.w * .5', 'uShadow.value[i].set(-1e5']],
    film: { seconds: 16, patch: [
      // sifted again for every frame, each size of it moving round its own circle
      ['mochi/main.ts', 'const bake = powderBakeMat();', 'const bake = powderBakeMat(); bake.uniforms.uT = { value: 0 };'],
      ['mochi/main.ts', 'if (introAt < 0) introAt = time;', 'if (introAt < 0) introAt = time; bake.uniforms.uT.value = time; renderer.setRenderTarget(densRT); renderer.render(bakeScene, cam); renderer.setRenderTarget(null);'],
      ['mochi/gl.ts', 'uniform vec2 uRes; uniform vec4 uQuiet[3];', 'uniform vec2 uRes; uniform float uT; uniform vec4 uQuiet[3];'],
      ['mochi/gl.ts', 'fbm(p / 520. + 3.1)', `fbm(p / 520. + 3.1 + ${circle('uT', 16, 0.3)})`], ['mochi/gl.ts', 'fbm(p / 70. + 9.7)', `fbm(p / 70. + 9.7 + ${circle('uT', 16, 1.1, 1, 0.4)})`]] } },
  { id: 'hollis-rest', design: 'hollis', name: 'Lavender rest', tags: ['figures'], motion: 'mist drifts, he breathes', file: 'hollis/hero.webp', crop: 0.2 },
  { id: 'hollis-crescent', design: 'hollis', name: 'Crescent', tags: ['abstract', 'space'], motion: 'the glow rises under the moon', file: 'hollis/foot.webp' },
  { id: 'aurel-dawn', design: 'aurel', name: 'Dawn lake', tags: ['illustrated', 'nature'], motion: 'the sun rises in the water', file: 'aurel/dawn.webp' },
  { id: 'aurel-clouds', design: 'aurel', name: 'Golden clouds', tags: ['illustrated', 'nature'], motion: 'the clouds roll', file: 'aurel/mist.webp' },
  { id: 'solitude-star', design: 'solitude', name: 'Falling star', tags: ['illustrated', 'figures'], motion: 'as filmed', file: 'solitude/wander.webp',
    film: { seconds: 29 / 6, fps: 24, blend: 29 / 24, file: 'art/solitude/f-wander.mp4' } },
  { id: 'solitude-rift', design: 'solitude', name: 'Light rift', tags: ['illustrated', 'figures'], motion: 'as filmed', file: 'solitude/see.webp',
    film: { seconds: 29 / 6, fps: 24, blend: 29 / 24, file: 'art/solitude/f-see.mp4' } },
  { id: 'solitude-home', design: 'solitude', name: 'Homecoming', tags: ['illustrated', 'figures'], motion: 'as filmed', file: 'solitude/return.webp',
    film: { seconds: 29 / 6, fps: 24, blend: 29 / 24, file: 'art/solitude/f-return.mp4' } },
  { id: 'sunder-field', design: 'sunder', name: 'Yellow field', tags: ['nature', 'figures'], motion: 'the flowers and his coat move in the wind, clouds roll over', file: 'sunder/field.webp',
    film: { from: 1.25, seconds: 165 / 24, fps: 24, blend: .25, opens: 62, file: 'art/sunder/bg-field.mp4' } },
  { id: 'pigment-cave', design: 'pigment', name: 'Cave hands', tags: ['places'], motion: 'torchlight wanders and flickers over the wall', file: 'pigment/img/cave.webp',
    scroll: 7.8, film: { seconds: 16, patch: [
      // the wall alone, still and filling the screen: without the hands the scroll blows on it, and lit by a torch that goes round
      ['pigment/scene.ts', 'this.hands(S);', 'this.hands(0);'],
      ['pigment/scene.ts', 'const cy = H / 2 + dy * .85;', 'const cy = H / 2;'],
      ['pigment/scene.ts', 'const bh = H * 1.2', 'const bh = H'],
      ['pigment/scene.ts', 's.has ? s.px : W * (.56 + .1 * Math.sin(t * .3))', `W * (.5 + .27 * Math.sin(${turn('t', 16)}))`],
      ['pigment/scene.ts', 's.has ? s.py : H * (.5 + .06 * Math.sin(t * .5))', `H * (.48 + .1 * Math.sin(${turn('t', 16, 2)}))`],
      ['pigment/glsl.ts', '0.1 * fbm(vec2(uTime * 3.1, 0.3)) + 0.04 * sin(uTime * 17.0)', `0.13 * fbm(${circle('uTime', 16, 7.5)} + 20.) + 0.02 * sin(${turn('uTime', 16, 23)}) + 0.014 * sin(${turn('uTime', 16, 41)})`],
      ['pigment/glsl.ts', 'exp(-dot(d, d) * 3.2)', 'exp(-dot(d, d) * 1.7)'],
      ['pigment/glsl.ts', 'vec3(1.0, 0.72, 0.42)', 'vec3(1., .8, .55)'], ['pigment/glsl.ts', 'vec3(0.08, 0.06, 0.05)', 'vec3(.24, .18, .135)'],
      ['pigment/glsl.ts', 'fract(uTime * 7.3) * 91.0); o = vec4(vec3(n), 1.0) * uAmt;', '0.); o = vec4(vec3(n), 1.0) * uAmt * .4;']] } },
  { id: 'pelagic-kelp', design: 'pelagic', name: 'Kelp dusk', tags: ['illustrated', 'nature'], motion: 'kelp and sunrays sway', file: 'pelagic/end.webp',
    film: { back: 132, fps: 24, opens: 78, file: 'art/pelagic/bg-kelp.mp4' } },
  { id: 'terra-fire', design: 'terra', name: 'Desert fire', tags: ['places'], motion: 'the fire flickers under the stars', file: 'terra/k5.webp',
    film: { from: 2.708, seconds: 6.5, fps: 24, blend: .25, file: 'art/terra/bg-fire.mp4' } },
  { id: 'sumi-red', design: 'sumi', name: 'Red ink', tags: ['abstract'], motion: 'the ink spreads', file: 'sumi/red.webp' },
  { id: 'underground-exit', design: 'underground', name: 'Way out', tags: ['illustrated', 'places'], motion: 'light pours down the steps', file: 'underground/exit.webp', crop: 0.4 },
];

/** The scenes in order, each at least `gap` places after the last one of the same design. */
const apart = (rest, gap = 5) => {
  const out = [];
  while (rest.length) {
    const near = out.slice(-gap).map((b) => b.design);
    const far = (b) => { const i = near.lastIndexOf(b.design); return i < 0 ? Infinity : near.length - i; };
    // The first that is far enough; near the end, when none is, the farthest.
    const next = rest.find((b) => far(b) === Infinity) ?? rest.reduce((a, b) => (far(b) > far(a) ? b : a));
    out.push(next);
    rest = rest.filter((b) => b !== next);
  }
  return out;
};
export const list = apart(scenes);

if (process.argv[1] === new URL(import.meta.url).pathname) console.log(JSON.stringify(list));
