// Everything a visitor reads that is likely to change lives here.

export const me = {
  name: 'Houdayfa',
  /** CHANGE THIS. The form and every mail link use it. */
  email: 'hello@example.com',
  /** A form service (Formspree, Basin, your own endpoint). Empty: the form opens the visitor's mail app, already filled in. */
  endpoint: '',
  links: [{ label: 'GitHub', href: 'https://github.com/HoudayfaBh' }],
};

export type Project = {
  slug: string; name: string; kind: string; line: string; idea: string; how: string; made: string[]; shots: number;
  /** dark core, glow, highlight, light, far corner */
  tint: [string, string, string, string, string];
};

/** In the order of the index. `featured` picks the ones on the drum. */
export const projects: Project[] = [
  { slug: 'architect', name: 'The Architect', kind: 'Studio site', shots: 2, line: 'A hand of marble and a hand of chrome set a sphere, part by part.',
    idea: 'An invented design studio whose whole pitch is one gesture. Bring the cursor close and two hands come in, turn their wrists and fit twenty pieces of stone and metal into a sphere. Touch it and matter turns into its own drawing: a live cyanotype, measured and dimensioned.',
    how: 'The sphere has no model file. A ball is cut by planes when the page loads, and each piece keeps the planes that made it, so it knows its own way out and its own way home. Every line on the blueprint is solved from those same planes.',
    made: ['Art direction', '3D', 'GLSL', 'TypeScript'], tint: ['#0b0a0c', '#2a2422', '#8a6a4c', '#e7d9c4', '#34456a'] },
  { slug: 'cartographia', name: 'Cartographia', kind: 'Story', shots: 2, line: 'A voyage off the edge of the chart, engraved and coloured by hand.',
    idea: 'A story told by scrolling, where each symbol on an old map becomes the thing it stands for. The title drowns, the compass rises as the sun, the sea monster follows you with its eye. At the end you draw the missing coast yourself and keep the chart.',
    how: 'Each engraving is a flat colour plate plus ink whose transparency says when it was cut, so any threshold is a drawing half made. Land is a distance field, which keeps every coast sharp at any zoom and grows its waterlines for free.',
    made: ['Story', 'Illustration', 'GLSL', 'Canvas'], tint: ['#04221f', '#0c7466', '#e0492d', '#f5dfa8', '#17a08c'] },
  { slug: 'solitude', name: 'Solitude', kind: 'Mood piece', shots: 2, line: 'One night alone, told in seven pictures and a single small light.',
    idea: 'A quiet site for nobody in particular. Seven scenes, each with one figure and one warm light, from a boat moored in a meadow to the way back home. A button takes everything away except the picture and the sound, for one minute.',
    how: 'Every transition is one light becoming another: the next scene’s lamps come through the dark first, then the rest of it. Stars, fireflies, sparks and grain are drawn live over footage that starts from its own first frame.',
    made: ['Art direction', 'Film', 'Shaders', 'Sound'], tint: ['#031824', '#0a4f78', '#e0a21c', '#ffe9a6', '#1d7fa8'] },
  { slug: 'unwritten', name: 'The Unwritten', kind: 'Interactive essay', shots: 2, line: 'Socrates wrote nothing. Four people wrote him down.',
    idea: 'A poster of one portrait in four media that line up exactly: oil, engraving, halftone, geometry. Brush a scrap and it turns over to another account of the same man. Hold, and the scraps bind into the book he never wrote, with paper theatres inside.',
    how: 'Nothing is lit. It is all cut paper, drop shadows and one tooth over the whole sheet. The pop-ups are real mechanisms: each layer stands parallel to the page behind it, so its movement follows from two page angles.',
    made: ['Concept', 'Collage', 'Typography', 'WebGL'], tint: ['#2a0b12', '#b8443f', '#f0958a', '#ffe3cf', '#1c6650'] },
  { slug: 'terra', name: 'TERRA', kind: 'Hospitality', shots: 2, line: 'A desert retreat cut into a canyon, in one unbroken shot.',
    idea: 'A booking site where scrolling is the time of day. One continuous shot runs from first light along the pool, through the building and out to the stars, and the copy arrives when the light does.',
    how: 'Footage is decoded frame by frame in the browser and interpolated between frames, with relief from depth. The house letters were drawn for the project and stand in the landscape, in front of the canyon and behind the rocks.',
    made: ['Film', 'Lettering', 'WebCodecs', 'Shaders'], tint: ['#1c0b05', '#8c3d15', '#e58a3e', '#ffe0b8', '#b04f22'] },
  { slug: 'hive', name: 'HIVE', kind: 'Product site', shots: 2, line: 'An AI colony that works the way ants do.',
    idea: 'A product site for an imagined colony of small agents. Each section is one thing real ants do and the feature it stands for: trails, castes, bridges, memory, quorum. The ant roads on the page are walked into being by a working colony.',
    how: 'Every picture is redrawn as raster lines, down to one-bit pixels in the darkest parts. A section arrives by swelling up out of the lines of the one before. The typeface was drawn pixel by pixel for this project.',
    made: ['Branding', 'Type design', 'Simulation', 'GLSL'], tint: ['#141411', '#3c3a33', '#d8601c', '#eceade', '#6a685c'] },
  { slug: 'ronin', name: 'The Crimson Ronin', kind: 'Studio site', shots: 2, line: 'A warrior of dust. Brush it away, or cut it in two.',
    idea: 'An independent studio that answers only to the work. Its emblem is a helmeted figure printed in four inks, made of dust that scatters under the cursor. Drag across it and you have drawn a blade.',
    how: 'A sculpture is unwrapped so that every texel becomes one grain, each with its own place to return to. The grains are simulated on the graphics card, shaded as a statue and printed as ink.',
    made: ['Art direction', 'Sculpture', 'GPU simulation', 'Print'], tint: ['#120605', '#8a130c', '#e8301a', '#ffcfa6', '#3a0f0c'] },
  { slug: 'stride', name: 'STRIDE', kind: 'Product site', shots: 2, line: 'A trail shoe for the hours before light. Your cursor is the lamp.',
    idea: 'The ribs on the shoe and the contour lines on the ground are retroreflective, so they flare wherever you aim. Scrolling is a climb, and it gets light at the top. On the way, the shoe comes apart in six layers.',
    how: 'One set of baked maps becomes every colourway and every layer. The wordmark is a distance field that pushes the terrain up, so the contour lines climb its sides.',
    made: ['Product', '3D', 'Shaders', 'Sound design'], tint: ['#07090f', '#2c1d78', '#7a5cf0', '#d9d2ff', '#c8501e'] },
  { slug: 'vista', name: 'VISTA', kind: 'Product site', shots: 2, line: 'A ski goggle that shows you the mountain the cloud is hiding.',
    idea: 'The page opens on a glacier drained of colour by flat light. Move over the goggle and its lens opens onto the same mountain at first light. Click, and it comes to your eye until the lens is the whole screen.',
    how: 'No model file: the goggle is built from two outlines and a strap path. The lens and the landscape share one picture, so the glass always shows exactly what the weather is covering.',
    made: ['Product', '3D', 'Optics', 'Film'], tint: ['#111a26', '#4a6285', '#d98a9c', '#fff0e4', '#7f93b4'] },
  { slug: 'surface', name: 'Beyond the Surface', kind: 'Hero', shots: 2, line: 'Take hold of the page, pull, and tear your way through.',
    idea: 'Two ivory hands wait on a sheet of heavy paper. Press and pull, and they come to where you pressed, strain, and rip the page open onto a sea under lightning on the other side.',
    how: 'The paper is a cloth simulation in two halves joined along a ragged seam. The headline is set into the sheet, so the words tear with it. The sound is a recorded tear, scrubbed by how fast the paper gives.',
    made: ['Concept', 'Rigging', 'Cloth simulation', 'Sound'], tint: ['#120c2e', '#3b2cc0', '#b59bff', '#efe6d4', '#6f5cf0'] },
  { slug: 'marionette', name: 'Lachesis', kind: 'Hero', shots: 1, line: 'Two porcelain hands, ten red threads, one face.',
    idea: 'A house for things that move. Your cursor moves the hands, the hands pull the threads, and the threads pull a face. Click a thread and it is cut. Wait, and it is tied again.',
    how: 'Each hand is sixteen rigid parts on ball joints. The mask hangs on ten springs under the skin and stretches where it is held. The threads are simulated, plucked, severed and retied.',
    made: ['Character', 'Rigging', 'Physics', 'GLSL'], tint: ['#0d0304', '#5c0d12', '#c9242a', '#f1e4d8', '#2a0a0c'] },
  { slug: 'clause', name: 'CLAUSE®', kind: 'Shop', shots: 1, line: 'Twenty-four frames on a rail. Turn every one in your hand.',
    idea: 'An archive of experimental eyewear, hung on wires from a steel rail in a concrete room. Walk the rail, switch collections and they reel up and drop back down with a spring. Click one and it is yours to turn.',
    how: 'No model files and no video. All twenty-four frames are generated in code, down to lens curves and acetate, and every wire swings.',
    made: ['Branding', 'Procedural 3D', 'Interface', 'TypeScript'], tint: ['#131415', '#55585a', '#b9f21d', '#f0f1ee', '#2f3234'] },
  { slug: 'abyss', name: 'ABYSS', kind: 'Hero', shots: 1, line: 'A flight through a dark ocean of living light.',
    idea: 'A studio that goes beneath. The page drops you into black water full of jellyfish and plankton that part around the cursor and light up when they are disturbed.',
    how: 'The whole ocean is procedural. The animals are drawn in shaders, and the space wraps around the camera, so the flight never ends.',
    made: ['Art direction', 'Procedural 3D', 'GLSL', 'Sound'], tint: ['#010a12', '#0a5a72', '#36c8dc', '#d6fbff', '#0f7c8f'] },
  { slug: 'obsidian', name: 'OBSIDIAN', kind: 'Hero', shots: 1, line: 'A flight through a valley of black glass and embers.',
    idea: 'Shaped by curiosity, defined by contrast. A valley of volcanic glass splits along glowing seams as you pass over it, and the shards answer the cursor.',
    how: 'Crystals, rock and terrain are generated at load and instanced by the thousand. Embers are simulated and the light comes from the cracks.',
    made: ['Art direction', 'Procedural 3D', 'GLSL', 'Sound'], tint: ['#080303', '#5a1606', '#e2501a', '#ffd0a0', '#25252c'] },
];
export const featured = projects.slice(0, 7);
export const bySlug = (s: string) => projects.find((p) => p.slug === s);
