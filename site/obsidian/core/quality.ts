import { QUALITY, type QualitySettings, type Tier } from '../config';

/** True when a WebGL2 context can actually be created (three.js r163+ needs it). */
export function webglAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

function gpuName(): string {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return '';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return name;
  } catch {
    return '';
  }
}

/**
 * Pick a quality tier from device signals. `?quality=low|medium|high` overrides.
 * The Experience additionally adapts pixel ratio at runtime from frame timings.
 */
export function detectQuality(): QualitySettings {
  const forced = new URLSearchParams(location.search).get('quality') as Tier | null;
  if (forced && forced in QUALITY) return { tier: forced, ...QUALITY[forced] };

  const coarse = matchMedia('(pointer: coarse)').matches;
  const small = Math.min(screen.width, screen.height) < 820;
  const cores = navigator.hardwareConcurrency || 4;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const gpu = gpuName().toLowerCase();

  let tier: Tier = 'high';
  if (/swiftshader|llvmpipe|software|basic render/.test(gpu)) tier = 'low';
  else if (coarse && small) tier = 'low';
  else if (coarse || cores <= 4 || memory <= 4 || /intel|mali|adreno \d{3}\b|powervr/.test(gpu)) tier = 'medium';
  if (/apple m\d|apple gpu/.test(gpu) && !coarse) tier = 'high';

  return { tier, ...QUALITY[tier] };
}

export const prefersReducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
