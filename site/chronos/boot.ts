import './style.css';

/** Everything on the bench needs WebGL 2. Without it there is still a shop. */
const gl = document.createElement('canvas').getContext('webgl2'); gl?.getExtension('WEBGL_lose_context')?.loseContext();
if (gl && !location.search.includes('plain')) import('./main').catch((e) => { console.error(e); return import('./plain'); }); else import('./plain');
