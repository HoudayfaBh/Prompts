import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/** The volume dial: an anodised knob on a printed scale plate, with a ring of
 *  serif type orbiting it. Everything is built here, no model files. */

const SWEEP = THREE.MathUtils.degToRad(135); // value 0 at -135°, 11 at +135°, clockwise from up

export interface Dial {
  resize(): void;
  render(s: { value: number; turn: number; px: number; py: number; enter: number }): void;
}

function grooveNormalMap(size: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const rings = 46;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size * 2 - 1, v = (y + 0.5) / size * 2 - 1;
      const r = Math.hypot(u, v) || 1e-6;
      // A lathe-turned face: fine concentric grooves, slightly sharper at the bottom of each.
      const ph = r * rings * Math.PI * 2;
      const slope = Math.cos(ph) * 0.55 + Math.cos(ph * 2) * 0.12;
      const s = r < 0.2 ? slope * (r / 0.2) : slope;
      const nx = (u / r) * s * 0.5, ny = -(v / r) * s * 0.5;
      const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      const i = (y * size + x) * 4;
      d[i] = (nx * 0.5 + 0.5) * 255; d[i + 1] = (ny * 0.5 + 0.5) * 255; d[i + 2] = nz * 255; d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}

/** Ticks in R, numerals in G: the plate shader colours them by the current value. */
function scaleTexture(size: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, size, size);
  const cx = size / 2, R = size / 2;
  ctx.translate(cx, cx);
  const minor = 55;
  for (let k = 0; k <= minor; k++) {
    const f = k / minor;
    const a = -SWEEP + f * SWEEP * 2;
    const major = k % 5 === 0;
    ctx.save();
    ctx.rotate(a);
    ctx.fillStyle = 'rgb(255,0,0)';
    const w = major ? size * 0.009 : size * 0.0045;
    const r0 = R * (major ? 0.705 : 0.73), r1 = R * 0.79;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -r1, w, r1 - r0, w / 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = 'rgb(0,255,0)';
  ctx.font = `600 ${size * 0.052}px "Geist Variable", Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let n = 0; n <= 11; n++) {
    const a = -SWEEP + (n / 11) * SWEEP * 2;
    const r = R * 0.885;
    ctx.fillText(String(n), Math.sin(a) * r, -Math.cos(a) * r);
  }
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8;
  return t;
}

function ringTexture(w: number, h: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d')!;
  const fs = Math.round(h * 0.8);
  const parts: [string, boolean][] = [
    ['Quiet brands, ', false], ['turned up', true], ['  ✺  ', false],
    ['Ideas worth ', false], ['hearing', true], ['  ✺  ', false],
  ];
  const fontOf = (it: boolean) => `${it ? 'italic 560' : '640'} ${fs}px "Playfair Variable", Georgia, serif`;
  let unit = 0;
  for (const [s, it] of parts) { ctx.font = fontOf(it); unit += ctx.measureText(s).width; }
  const reps = Math.max(1, Math.round(w / unit));
  ctx.scale(w / (reps * unit), 1);
  ctx.textBaseline = 'alphabetic';
  let x = 0;
  for (let r = 0; r < reps; r++) {
    for (const [s, it] of parts) {
      ctx.font = fontOf(it);
      ctx.fillStyle = it ? '#ff5212' : s.includes('✺') ? '#ff7a3d' : '#1f130d';
      ctx.fillText(s, x, h * 0.78);
      x += ctx.measureText(s).width;
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

export function createDial(canvas: HTMLCanvasElement, light: boolean): Dial {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;

  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 100);
  const camPos = new THREE.Vector3(0, 2.75, 11.6);

  const key = new THREE.DirectionalLight(0xfff1e6, 2.3);
  key.position.set(-4.5, 6, 7);
  key.castShadow = true;
  key.shadow.mapSize.set(light ? 512 : 1024, light ? 512 : 1024);
  key.shadow.camera.left = -2.2; key.shadow.camera.right = 2.2;
  key.shadow.camera.top = 2.2; key.shadow.camera.bottom = -2.2;
  key.shadow.camera.near = 1; key.shadow.camera.far = 20;
    key.shadow.bias = -0.0006;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffc9a8, 1.1);
  rim.position.set(6, -1, -3);
  scene.add(rim);
  scene.add(new THREE.AmbientLight(0xfff3ea, 0.25));

  // ---------- the dial (face along +Z) ----------
  const world = new THREE.Group();
  scene.add(world);
  const dial = new THREE.Group();
  world.add(dial);

  // Scale plate
  const PR = 1.66;
  const plateMat = new THREE.MeshStandardMaterial({ color: 0xf3ebe1, roughness: 0.6, metalness: 0 });
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(PR, PR, 0.08, 160).rotateX(Math.PI / 2), plateMat);
  plate.position.z = -0.04;
  plate.receiveShadow = true;
  dial.add(plate);

  const uValue = { value: 0 };
  const faceMat = new THREE.MeshStandardMaterial({ color: 0xf6efe6, roughness: 0.55, map: scaleTexture(light ? 1024 : 2048) });
  faceMat.onBeforeCompile = (sh) => {
    sh.uniforms.uValue = uValue;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uValue;')
      .replace('#include <map_fragment>', `
        vec4 m = texture2D(map, vMapUv);
        vec2 p = vMapUv - 0.5;
        float ang = atan(p.x, p.y);
        float lim = -${SWEEP.toFixed(5)} + uValue * ${(SWEEP * 2).toFixed(5)} + 0.012;
        float lit = step(ang, lim);
        vec3 inkC = vec3(0.012, 0.006, 0.004);
        vec3 orC = vec3(1.0, 0.085, 0.006);
        vec3 tick = mix(vec3(0.62, 0.55, 0.5), orC, lit);
        diffuseColor.rgb = mix(diffuseColor.rgb, tick, m.r);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.42, 0.36, 0.31), inkC, lit), m.g * 0.92);
      `);
  };
  const face = new THREE.Mesh(new THREE.CircleGeometry(PR * 0.995, 160), faceMat);
  face.position.z = 0.001;
  face.receiveShadow = true;
  dial.add(face);

  // Knob: lathe profile with a chamfered top, knurled grip on the side
  const H = 0.66, R = 1;
  const prof = [
    [0.0, H], [0.8, H], [0.86, H - 0.006], [0.915, H - 0.028], [0.958, H - 0.07], [0.984, H - 0.12], [0.997, H - 0.17],
    [1.0, H - 0.2], [1.0, 0.05], [0.99, 0.012], [0.96, 0.0],
  ].reverse().map(([r, y]) => new THREE.Vector2(r * R, y));
  const N = 90; // ridges
  const lathe = new THREE.LatheGeometry(prof, N * 6);
  {
    const pos = lathe.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const r = Math.hypot(v.x, v.z);
      if (r > 0.995 * R && v.y > 0.04 && v.y < H - 0.19) {
        const a = Math.atan2(v.z, v.x);
        const ridge = Math.pow(0.5 + 0.5 * Math.cos(a * N), 0.7);
        const nr = R - 0.028 * (1 - ridge);
        v.x *= nr / r; v.z *= nr / r;
        pos.setXYZ(i, v.x, v.y, v.z);
      }
    }
    lathe.computeVertexNormals();
    lathe.rotateX(Math.PI / 2);
  }
  const knobMat = new THREE.MeshPhysicalMaterial({
    color: 0xff4a10, metalness: 0.42, roughness: 0.36, clearcoat: 0.55, clearcoatRoughness: 0.28,
  });
  const knob = new THREE.Group();
  const body = new THREE.Mesh(lathe, knobMat);
  body.castShadow = true;
  knob.add(body);

  const capMat = new THREE.MeshPhysicalMaterial({
    color: 0xff5214, metalness: 0.5, roughness: 0.3, clearcoat: 0.4, clearcoatRoughness: 0.2,
    normalMap: grooveNormalMap(light ? 512 : 1024), normalScale: new THREE.Vector2(0.55, 0.55),
  });
  const cap = new THREE.Mesh(new THREE.CircleGeometry(0.8 * R, 128), capMat);
  cap.position.z = H + 0.0015;
  knob.add(cap);

  const lineMat = new THREE.MeshStandardMaterial({ color: 0xfbf2e8, roughness: 0.45, emissive: 0x3a2418, emissiveIntensity: 0.2 });
  const line = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.02), lineMat);
  line.position.set(0, 0.47, H + 0.008);
  knob.add(line);
  const dot = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 24).rotateX(Math.PI / 2), lineMat);
  dot.position.set(0, 0.12, H + 0.008);
  knob.add(dot);
  dial.add(knob);

  // Soft ground shadow so it sits in the page
  const sc = document.createElement('canvas');
  sc.width = sc.height = 128;
  const sctx = sc.getContext('2d')!;
  const g = sctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(120,45,8,0.2)'); g.addColorStop(0.5, 'rgba(120,45,8,0.07)'); g.addColorStop(1, 'rgba(110,40,5,0)');
  sctx.fillStyle = g; sctx.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, 1.3),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false, toneMapped: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0.15, -2.35, -0.2);
  world.add(shadow);

  // ---------- ring of type around the world Y axis ----------
  const RR = 2.95, RH = 0.52;
  const tw = light ? 4096 : 8192;
  const th = Math.round(tw / ((2 * Math.PI * RR) / RH));
  const tex = ringTexture(tw, th);
  const texBack = tex.clone();
  texBack.repeat.x = -1;
  texBack.needsUpdate = true;
  const ringGeo = new THREE.CylinderGeometry(RR, RR, RH, 256, 1, true);
  const ringFront = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.FrontSide, depthWrite: false, toneMapped: false }));
  const ringBack = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ map: texBack, transparent: true, side: THREE.BackSide, depthWrite: false, opacity: 0.2, toneMapped: false }));
  ringBack.renderOrder = 1;
  ringFront.renderOrder = 2;
  const ring = new THREE.Group();
  ring.add(ringBack, ringFront);
  ring.rotation.z = THREE.MathUtils.degToRad(-6);
  world.add(ring);

  // Base orientation: face the camera, turned a little so the knurl shows.
  const baseQ = new THREE.Quaternion();
  const tmpM = new THREE.Matrix4();
  const euler = new THREE.Euler();
  const look = camPos.clone();
  tmpM.lookAt(look, new THREE.Vector3(), new THREE.Vector3(0, 1, 0));
  baseQ.setFromRotationMatrix(tmpM);

  let w = 0, h = 0;
  const resize = () => {
    const r = canvas.getBoundingClientRect();
    w = Math.max(1, Math.round(r.width)); h = Math.max(1, Math.round(r.height));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, light ? 1.5 : 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Keep the knob a steady share of the height; on narrow screens fit the ring's width.
    const narrow = camera.aspect < 1.05;
    camera.fov = narrow ? 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(13.5)) / camera.aspect)) : 24;
    camera.updateProjectionMatrix();
  };
  resize();

  return {
    resize,
    render({ value, turn, px, py, enter }) {
      uValue.value = value;
      knob.rotation.z = -(-SWEEP + value * SWEEP * 2);
      ringFront.rotation.y = ringBack.rotation.y = turn;
      const e = enter;
      world.position.y = -0.35 + (1 - e) * -0.6;
      world.scale.setScalar(0.92 + 0.08 * e);
      ring.scale.set(0.86 + 0.14 * e, 1, 0.86 + 0.14 * e);
      // dial faces the camera, yawed so the grip shows, following the pointer gently
      euler.set(THREE.MathUtils.degToRad(-4 + py * 4), THREE.MathUtils.degToRad(-24 + px * 6), 0);
      dial.quaternion.copy(baseQ).multiply(new THREE.Quaternion().setFromEuler(euler));
      camera.position.set(camPos.x + px * 0.25, camPos.y - py * 0.15, camPos.z);
      camera.lookAt(0, -0.15, 0);
      renderer.render(scene, camera);
    },
  };
}
