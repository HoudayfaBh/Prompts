import * as THREE from 'three';

// Shared by the hero mobile and the services fan.

export const renderer = (canvas: HTMLCanvasElement, dpr: number, shadows: boolean) => {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  r.setPixelRatio(dpr);
  r.setClearColor(0x000000, 0);
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.NoToneMapping;
  r.shadowMap.enabled = shadows;
  r.shadowMap.type = THREE.PCFShadowMap;
  return r;
};

/** sRGB hex from a CSS custom property value */
export const col = (hex: string) => new THREE.Color().setStyle(hex, THREE.SRGBColorSpace);

/**
 * A printed plate: a photo or a flat colour, lit softly so the picture keeps its true colour
 * (front-on it shows the texture as is; turned away from the light it darkens a little,
 * and a faint sheen moves across it as it turns). Optional shadow receiving.
 */
export const plateMaterial = (opts: { map?: THREE.Texture | null; color?: THREE.Color; receive?: boolean; light: THREE.Vector3 }) => {
  const m = new THREE.ShaderMaterial({
    lights: !!opts.receive,
    uniforms: THREE.UniformsUtils.merge([
      opts.receive ? THREE.UniformsLib.lights : {},
      {
        map: { value: null },
        useMap: { value: 0 },
        tint: { value: new THREE.Color(1, 1, 1) },
        L: { value: new THREE.Vector3() },
        crop: { value: new THREE.Vector4(1, 1, 0, 0) },
        lift: { value: 0 },
        fade: { value: 1 },
      },
    ]),
    vertexShader: /* glsl */ `
      #include <common>
      ${opts.receive ? '#include <shadowmap_pars_vertex>' : ''}
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vView;
      uniform vec4 crop;
      void main() {
        vUv = uv * crop.xy + crop.zw;
        vec3 objectNormal = normal;
        vec3 transformedNormal = normalMatrix * objectNormal;
        vN = normalize((modelMatrix * vec4(normal, 0.0)).xyz);
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vec4 mv = viewMatrix * worldPosition;
        vView = normalize(cameraPosition - worldPosition.xyz);
        gl_Position = projectionMatrix * mv;
        ${opts.receive ? '#include <shadowmap_vertex>' : ''}
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      ${opts.receive ? '#include <packing>\n#include <lights_pars_begin>\n#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>' : ''}
      uniform sampler2D map;
      uniform float useMap;
      uniform vec3 tint;
      uniform vec3 L;
      uniform float lift;
      uniform float fade;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vView;
      void main() {
        vec3 c = tint;
        if (useMap > 0.5) c *= texture2D(map, vUv).rgb;
        vec3 n = normalize(vN);
        if (!gl_FrontFacing) n = -n;
        float facing = max(dot(n, vView), 0.0);
        float d = max(dot(n, normalize(L)), 0.0);
        float sh = 1.0;
        ${opts.receive ? 'sh = mix(0.62, 1.0, getShadowMask());' : ''}
        float shade = (0.86 + 0.16 * d) * mix(0.8, 1.0, facing) * sh;
        vec3 h = normalize(normalize(L) + vView);
        float sheen = pow(max(dot(n, h), 0.0), 40.0) * 0.06;
        vec3 outc = c * shade + sheen + lift * 0.035;
        gl_FragColor = vec4(outc, fade);
        #include <colorspace_fragment>
      }`,
    transparent: false,
  });
  m.uniforms.L.value.copy(opts.light);
  if (opts.map) { m.uniforms.map.value = opts.map; m.uniforms.useMap.value = 1; }
  if (opts.color) m.uniforms.tint.value.copy(opts.color);
  return m;
};

export const loadTexture = (src: string | HTMLImageElement | HTMLCanvasElement, r: THREE.WebGLRenderer) => {
  const t = src instanceof HTMLCanvasElement ? new THREE.CanvasTexture(src) : new THREE.Texture(src as HTMLImageElement);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, r.capabilities.getMaxAnisotropy());
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
};

/** Rounded rectangle shape, w x h, origin at the bottom centre unless told otherwise */
export const roundRect = (w: number, h: number, r: number, ox = -w / 2, oy = 0) => {
  const s = new THREE.Shape();
  s.moveTo(ox + r, oy);
  s.lineTo(ox + w - r, oy);
  s.absarc(ox + w - r, oy + r, r, -Math.PI / 2, 0, false);
  s.lineTo(ox + w, oy + h - r);
  s.absarc(ox + w - r, oy + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(ox + r, oy + h);
  s.absarc(ox + r, oy + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(ox, oy + r);
  s.absarc(ox + r, oy + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
};

/** Thin slab from a shape: caps get UVs spanning the shape's bounds (u right, v up). */
export const slab = (shape: THREE.Shape, depth: number, curve = 24) => {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: curve });
  g.translate(0, 0, -depth / 2);
  g.computeBoundingBox();
  const b = g.boundingBox!;
  const pos = g.attributes.position as THREE.BufferAttribute;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const w = b.max.x - b.min.x, h = b.max.y - b.min.y;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) - b.min.x) / w, (pos.getY(i) - b.min.y) / h);
  uv.needsUpdate = true;
  return g;
};
