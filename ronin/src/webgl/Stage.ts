import * as THREE from 'three';
import gsap from 'gsap';
import { NOISE, BAYER, INKS, LIGHT } from './glsl';
import { loadBust, bakeBust } from './Bust';
import { Dust } from './Dust';

export interface Anchor { name: string; point: THREE.Vector3; normal: THREE.Vector3; }
export interface Projected { x: number; y: number; visible: number; }

const FS_VERT = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(20, 1, 1, 14);
  readonly reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private coarse = matchMedia('(pointer: coarse)').matches;

  private pivot = new THREE.Group();
  private bust!: THREE.Mesh;
  private bustMat!: THREE.ShaderMaterial;
  private dust!: Dust;

  private sceneRT!: THREE.WebGLRenderTarget;
  private frameRT!: THREE.WebGLRenderTarget;
  private shadowRT!: THREE.WebGLRenderTarget;
  private trailA!: THREE.WebGLRenderTarget;
  private trailB!: THREE.WebGLRenderTarget;
  private bustScene = new THREE.Scene();
  private dustScene = new THREE.Scene();
  private fsScene = new THREE.Scene();
  private fsQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private lightCam = new THREE.OrthographicCamera(-1.35, 1.35, 1.35, -1.35, 0.5, 7);
  private shadowMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  private keyDir = new THREE.Vector3(-0.56, 0.62, 0.72).normalize();

  private light = {
    uShadow: { value: null as THREE.Texture | null },
    uShadowMat: { value: new THREE.Matrix4() },
    uSunPow: { value: 1 },
    uKeyDir: { value: this.keyDir },
    uSink: { value: new THREE.Vector2(-0.98, -0.42) },
  };
  private composite!: THREE.ShaderMaterial;
  private final!: THREE.ShaderMaterial;
  private trail!: THREE.ShaderMaterial;
  private ash!: THREE.ShaderMaterial;

  private dpr = 1; private w = 1; private h = 1; private cell = 2; private maxDpr = 2;
  private time = 0; private last = 0; private acc = 0; private running = false;
  private slow = 0; private frames = 0;

  // pointer, in clip units with x scaled by aspect
  private target = new THREE.Vector2(9, 9);
  private cur = new THREE.Vector2(9, 9);
  private prev = new THREE.Vector2(9, 9);
  private look = new THREE.Vector2();
  private lookTarget = new THREE.Vector2();
  private inside = false;
  private ghost = 0; // demo brush strength, before the visitor takes over

  yaw = -0.62; private spin = 0; private turning = 0;
  anchors: Anchor[] = [];
  onFrame: (p: Projected[], yaw: number) => void = () => {};
  state = { sun: 0, rise: 0, shear: 0, gap: 0, flash: 0, line: 0 };

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false });
    if (!this.renderer.extensions.has('EXT_color_buffer_float')) throw new Error('This GPU cannot run the simulation');
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.autoClear = false;
    this.renderer.info.autoReset = true;
    this.fsQuad.frustumCulled = false;
    this.fsScene.add(this.fsQuad);
    this.bustScene.add(this.pivot);
  }

  async load(url: string, onProgress: (p: number) => void) {
    const data = await loadBust(url, onProgress);
    const size = this.coarse ? 512 : 1024;
    const bake = bakeBust(this.renderer, data, size);

    this.shadowRT = new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.shadowRT.depthTexture = new THREE.DepthTexture(1024, 1024, THREE.UnsignedIntType);
    this.light.uShadow.value = this.shadowRT.depthTexture;

    this.bustMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        ...this.light, uMap: { value: data.map }, uNormalMap: { value: data.normalMap }, uOrm: { value: data.ormMap },
        uHasN: { value: data.normalMap ? 1 : 0 }, uHasO: { value: data.ormMap ? 1 : 0 },
        uOff: { value: null }, uNor: { value: bake.normal }, uTime: { value: 0 },
      },
      vertexShader: `varying vec2 vUv; varying vec3 vN,vW; void main(){ vUv=uv; vN=mat3(modelMatrix)*normal; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; varying vec3 vN,vW;
        uniform sampler2D uMap,uNormalMap,uOrm,uOff,uNor; uniform float uHasN,uHasO;
        ${NOISE} ${LIGHT}
        void main(){
          float d=length(texture2D(uOff,vUv).xyz);
          if(d>.0025+.016*hash13(vec3(gl_FragCoord.xy,1.))) discard;
          vec3 N=normalize(vN), V=normalize(cameraPosition-vW);
          if(!gl_FrontFacing){ // the armour is empty: through a wound you see only the sun's glow inside it
            float g=.05+.16*smoothstep(-.9,.9,-N.z);
            gl_FragColor=vec4(0.,0.,0.,g); return; }
          if(uHasN>.5){
            vec3 dx=dFdx(vW),dy=dFdy(vW); vec2 ux=dFdx(vUv),uy=dFdy(vUv);
            vec3 T=dx*uy.y-dy*ux.y, B=dy*ux.x-dx*uy.x; float s=ux.x*uy.y-ux.y*uy.x;
            float m=max(dot(T,T),dot(B,B));
            if(m>1e-14){ float q=sign(s)/sqrt(m); vec3 nt=texture2D(uNormalMap,vUv).xyz*2.-1.; nt.xy*=1.25;
              N=normalize(T*q*nt.x+B*q*nt.y+N*nt.z); }
          }
          float ao=texture2D(uNor,vUv).a;
          float rough=uHasO>.5?texture2D(uOrm,vUv).g:.7;
          gl_FragColor=sculptTone(N,V,vW,texture2D(uMap,vUv).rgb,ao,rough);
        }`,
    });
    this.bust = new THREE.Mesh(data.geometry, this.bustMat);
    this.bust.frustumCulled = false;
    this.pivot.add(this.bust);

    this.dust = new Dust(this.renderer, size, bake, data, this.light);
    this.dustScene.add(this.dust.points);
    this.dust.points.matrixAutoUpdate = false;

    const tOpt: THREE.RenderTargetOptions = { type: THREE.HalfFloatType, depthBuffer: false };
    this.trailA = new THREE.WebGLRenderTarget(192, 108, tOpt);
    this.trailB = new THREE.WebGLRenderTarget(192, 108, tOpt);
    this.trail = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, vertexShader: FS_VERT,
      uniforms: { t: { value: null }, uA: { value: new THREE.Vector2() }, uB: { value: new THREE.Vector2() }, uMove: { value: new THREE.Vector2() }, uAspect: { value: 1 }, uDt: { value: 0.016 } },
      fragmentShader: `varying vec2 vUv; uniform sampler2D t; uniform vec2 uA,uB,uMove; uniform float uAspect,uDt;
        void main(){ vec2 p=(vUv*2.-1.)*vec2(uAspect,1.);
          vec2 v=texture2D(t,vUv).xy; vec2 b=texture2D(t,vUv-v*.02).xy; v=mix(v,b,.85);
          vec2 ab=uB-uA; float h=clamp(dot(p-uA,ab)/max(dot(ab,ab),1e-7),0.,1.); float d=length(p-uA-ab*h);
          v+=uMove*exp(-d*d/.016)*3.2*uDt; v*=exp(-1.15*uDt);
          gl_FragColor=vec4(clamp(v,-1.,1.),0.,1.); }`,
    });

    this.composite = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, vertexShader: FS_VERT,
      uniforms: {
        uScene: { value: null }, uDepth: { value: null }, uTrail: { value: null }, uCell: { value: 2 },
        uGrid: { value: new THREE.Vector2() }, uTime: { value: 0 }, uSun: { value: 0 }, uC: { value: new THREE.Vector3() }, uFlash: { value: 0 },
      },
      fragmentShader: /* glsl */ `
        varying vec2 vUv; uniform sampler2D uScene,uDepth,uTrail; uniform vec2 uGrid; uniform float uCell,uTime,uSun,uFlash; uniform vec3 uC;
        ${NOISE} ${BAYER} ${INKS}
        float sunInk(vec2 guv){
          vec2 asp=vec2(uGrid.x/uGrid.y,1.);
          vec2 tr=texture2D(uTrail,guv).xy; float ta=length(tr);
          vec2 p=(guv-.5)*asp-tr*.16;
          vec2 q=p-uC.xy; float R=uC.z; float r=length(q);
          float grit=ta*(hash12(floor(guv*uGrid))-.5)*.16;
          float e=R*uSun-r+grit;
          // bokashi: the disc is wiped to black towards its foot, as on a woodblock
          float wipe=smoothstep(-.98,.10,q.y/R);
          float m=fbm(vec2(p.x*1.5-uTime*.022,p.y*7.5+uTime*.008)+3.1);
          float m2=fbm(vec2(p.x*3.1+uTime*.03,p.y*13.-uTime*.006)+9.7);
          float mist=smoothstep(.40,.72,m*.7+m2*.35);
          float body=mix(.0,1.15,wipe)-mist*mix(.75,.16,smoothstep(-.2,.85,q.y/R));
          float disc=step(0.,e)*clamp(body,0.,1.);
          float halo=exp(-abs(e)*9.5)*.26*uSun*wipe*wipe;
          halo+=smoothstep(.46,.8,m)*.055*uSun*smoothstep(1.15,.2,length(p*vec2(.8,1.))); // smoke, in the black
          return max(disc-ta*.22*step(0.,e),max(0.,halo-.024)+ta*.10*step(e,0.)*uSun);
        }
        void main(){
          vec2 c=floor(gl_FragCoord.xy/uCell); ivec2 ic=ivec2(c); vec2 guv=(c+.5)/uGrid;
          float t=bayer8(c)+.5/64.; float t2=bayer4(c+vec2(1.,3.))+.5/16.;
          float z=texelFetch(uDepth,ic,0).r;
          float s=sunInk(guv);
          vec3 col;
          if(z<1.){ vec4 k=texelFetch(uScene,ic,0); k.w*=1.-.94*clamp(s*1.2,0.,1.); col=pickInk(k,t,t2); }
          else col=t<s*(1.+uFlash*.0)?SHU:SUMI;
          gl_FragColor=vec4(col,1.);
        }`,
    });

    this.final = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, vertexShader: FS_VERT,
      uniforms: {
        uFrame: { value: null }, uRes: { value: new THREE.Vector2() }, uCell: { value: 2 }, uA: { value: new THREE.Vector2() }, uB: { value: new THREE.Vector2(1, 0) },
        uShear: { value: 0 }, uGap: { value: 0 }, uLine: { value: 0 }, uFlash: { value: 0 }, uTime: { value: 0 },
      },
      fragmentShader: /* glsl */ `
        uniform sampler2D uFrame; uniform vec2 uRes,uA,uB; uniform float uCell,uShear,uGap,uLine,uFlash,uTime;
        ${NOISE} ${INKS}
        void main(){
          vec2 px=gl_FragCoord.xy, q=px; vec3 col;
          vec2 ab=uB-uA; float L=max(length(ab),1.); vec2 dir=ab/L, n=vec2(-dir.y,dir.x);
          float perp=dot(px-uA,n), along=dot(px-uA,dir);
          bool wound=false;
          if(abs(uShear)+uGap>.0001){
            float sd=perp>0.?1.:-1.;
            float near=exp(-pow(max(0.,max(-along,along-L))/(uRes.y*.75),2.));
            vec2 sh=dir*sd*floor(uShear*min(uRes.x*.9,uRes.y)*near/uCell+.5)*uCell;
            float g=uGap*uRes.y*near;
            wound=abs(perp)<g;
            q=px-sh-n*sd*g;
          }
          if(wound) col=SUMI;
          else col=texture2D(uFrame,abs(1.-abs(1.-q/uRes))).rgb;
          // the edge of the blade: a tapering stroke of light
          if(uLine>.001){
            float u=along/L; float head=uLine<.5?uLine*2.:1.; float tail=uLine<.5?0.:(uLine-.5)*2.;
            float taper=smoothstep(tail-.02,mix(tail,head,.5),u)*(1.-smoothstep(mix(tail,head,.6),head+.01,u));
            float wd=uRes.y*.0042*taper*(1.-tail);
            if(abs(perp)<wd&&u>tail-.02&&u<head+.02) col=IVORY;
            else if(abs(perp)<wd*2.6&&hash12(floor(px/uCell))<.35) col=SHU;
          }
          col+=(hash12(px+fract(uTime)*61.)-.5)*.018;
          gl_FragColor=vec4(col,1.);
        }`,
    });

    // ash on the air
    const N = this.reduced ? 0 : this.coarse ? 90 : 190;
    const seed = new Float32Array(N * 3).map(() => Math.random());
    const ag = new THREE.BufferGeometry();
    ag.setAttribute('position', new THREE.BufferAttribute(seed, 3));
    this.ash = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: { uTime: { value: 0 }, uAspect: { value: 1 }, uPx: { value: 2 }, uOn: this.light.uSunPow, uDepth: { value: null }, uTrail: { value: null } },
      vertexShader: `uniform float uTime,uAspect,uPx; uniform sampler2D uDepth,uTrail; varying float vK; ${NOISE}
        void main(){ float sp=.012+.03*position.z; float l=fract(position.y+uTime*sp);
          vec2 p=vec2(position.x*2.2-1.1,l*2.2-1.1);
          p.x+=.07*sin(uTime*.35+position.z*40.+l*5.)+l*.12; p.y+=.02*sin(uTime*.8+position.x*50.);
          p+=texture2D(uTrail,p*.5+.5).xy*vec2(1./uAspect,1.)*.6*position.z;
          vK=position.z*step(.12,fract(position.x*91.7));
          float life=smoothstep(0.,.1,l)*(1.-smoothstep(.75,1.,l));
          bool behind=fract(position.x*37.)<.6&&textureLod(uDepth,p*.5+.5,0.).r<1.;
          gl_Position=behind||hash12(position.xy)>life?vec4(9.):vec4(p,0.,1.); gl_PointSize=uPx*(position.z>.85?2.:1.); }`,
      fragmentShader: `varying float vK; ${INKS} void main(){ gl_FragColor=vec4(vK>.72?IVORY:vK>.55?BRONZE:SHU,1.); }`,
    });
    const ashPts = new THREE.Points(ag, this.ash);
    ashPts.frustumCulled = false; ashPts.renderOrder = 2;
    this.dustScene.add(ashPts);

    this.resize();
    addEventListener('resize', () => this.resize());
    if (!this.reduced) this.dust.scatter(1);
    this.updatePivot();
    this.draw();          // compile everything behind the loader
  }

  resize() {
    this.w = innerWidth; this.h = innerHeight;
    this.dpr = Math.min(devicePixelRatio || 1, this.maxDpr);
    this.renderer.setPixelRatio(1);
    const W = Math.round(this.w * this.dpr), H = Math.round(this.h * this.dpr);
    this.renderer.setSize(W, H, false);
    // dot size follows the sculpture, so the screen is as fine on a laptop as on a wall
    this.cell = Math.max(2, Math.round(Math.max(1.35, Math.min(this.h, this.w * 1.1) / 560) * this.dpr));
    const gw = Math.ceil(W / this.cell), gh = Math.ceil(H / this.cell);
    this.sceneRT?.dispose(); this.sceneRT?.depthTexture?.dispose(); this.frameRT?.dispose();
    this.sceneRT = new THREE.WebGLRenderTarget(gw, gh, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, samples: 4 });
    this.sceneRT.depthTexture = new THREE.DepthTexture(gw, gh, THREE.UnsignedIntType);
    this.frameRT = new THREE.WebGLRenderTarget(W, H, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });

    const aspect = this.w / this.h;
    this.camera.aspect = (gw * this.cell) / (gh * this.cell);
    const portrait = aspect < 0.95;
    // visible height in world units; the bust is 2 tall
    const vh = portrait ? Math.max(2.95, 1.5 / aspect) : Math.max(1.95, 3.05 / aspect);
    const dist = 6.2;
    this.camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(vh / 2 / dist));
    const cy = portrait ? 1 - vh * 0.25 : 1 + vh * 0.125 - vh / 2;
    this.camera.position.set(0, cy + 0.12, dist);
    this.camera.lookAt(0, cy, 0);
    this.camera.updateProjectionMatrix(); this.camera.updateMatrixWorld();

    const c = this.composite.uniforms;
    c.uGrid.value.set(gw, gh); c.uCell.value = this.cell;
    this.light.uSink.value.set(portrait ? -0.82 : -0.98, portrait ? -0.12 : -0.42);
    const sunR = portrait ? Math.min(0.3, 0.43 * aspect) : Math.min(0.405, aspect * 0.27);
    c.uC.value.set(0, portrait ? 0.035 : -0.015, sunR);
    c.uScene.value = this.sceneRT.texture; c.uDepth.value = this.sceneRT.depthTexture;
    const d = this.dust.material.uniforms;
    d.uDepth.value = this.sceneRT.depthTexture; d.uGrain.value = Math.max(1.25 * this.dpr, this.cell * 0.62) * (this.coarse ? 1.6 : 1);
    this.dust.sim.uniforms.uAspect.value = aspect;
    this.trail.uniforms.uAspect.value = aspect;
    const f = this.final.uniforms;
    f.uRes.value.set(W, H); f.uCell.value = this.cell; f.uFrame.value = this.frameRT.texture;
    this.ash.uniforms.uAspect.value = aspect; this.ash.uniforms.uPx.value = Math.max(1.4 * this.dpr, this.cell * 0.8);
    this.ash.uniforms.uDepth.value = this.sceneRT.depthTexture;

    // keep the visitor's cursor the same physical weight in every viewport
    this.dust.sim.uniforms.uRadius.value = portrait ? 0.15 : 0.185;
  }

  /** Assemble the sculpture out of dust while the sun comes up behind it. */
  rise(discPx = 0) {
    const c = this.composite.uniforms.uC.value as THREE.Vector3;
    this.state.sun = discPx / 2 / (c.z * this.h);   // the loader's disc is the sun, before it rises
    this.running = true;
    this.last = performance.now();
    this.renderer.setAnimationLoop((t) => this.tick(t));
    if (this.reduced) { this.state.sun = 1; this.turning = 0; return; }
    gsap.to(this.state, { sun: 1, duration: 2.4, ease: 'expo.inOut', delay: 0.1 });
    gsap.to(this, { turning: 1, duration: 3.2, ease: 'power2.inOut', delay: 1.2 });
    gsap.fromTo(this, { yaw: -1.5 }, { yaw: -0.5, duration: 3.6, ease: 'expo.out' });
    // one unattended stroke across the mask, so the interaction announces itself
    const g = { t: 0 };
    gsap.to(g, {
      t: 1, duration: 1.5, ease: 'sine.inOut', delay: 4.2,
      onStart: () => { if (!this.inside) { this.ghost = 1; this.prev.set(0.6, 0.3); this.cur.copy(this.prev); this.target.copy(this.prev); } },
      onUpdate: () => { if (this.ghost) this.target.set(0.6 - g.t * 1.15, 0.3 - 0.22 * Math.sin(g.t * Math.PI) - g.t * 0.1); },
      onComplete: () => { this.ghost = 0; if (!this.inside) { this.target.set(9, 9); this.cur.set(9, 9); this.prev.set(9, 9); } },
    });
  }

  private toClip(x: number, y: number, out: THREE.Vector2) {
    return out.set(((x / this.w) * 2 - 1) * (this.w / this.h), 1 - (y / this.h) * 2);
  }

  pointer(x: number, y: number) {
    this.toClip(x, y, this.target);
    if (!this.inside || this.ghost) { this.cur.copy(this.target); this.prev.copy(this.target); }
    this.ghost = 0; this.inside = true;
    this.lookTarget.set((x / this.w) * 2 - 1, (y / this.h) * 2 - 1);
  }

  leave() { this.inside = false; this.target.set(9, 9); this.cur.set(9, 9); this.prev.set(9, 9); this.lookTarget.set(0, 0); }

  wheel(dy: number) { this.spin = THREE.MathUtils.clamp(this.spin + dy * 0.0022, -5, 5); }

  /** One stroke of the blade: the print is cut along the line, slides, and slowly closes. */
  cut(x0: number, y0: number, x1: number, y1: number) {
    const u = this.dust.sim.uniforms;
    this.toClip(x0, y0, u.uCutA.value); this.toClip(x1, y1, u.uCutB.value);
    const f = this.final.uniforms;
    f.uA.value.set(x0 * this.dpr, (this.h - y0) * this.dpr);
    f.uB.value.set(x1 * this.dpr, (this.h - y1) * this.dpr);
    gsap.killTweensOf(this.state, 'shear,gap,flash,line');
    const s = this.state;
    s.shear = 0; s.gap = 0; s.line = 0; s.flash = 1;
    const k = this.reduced ? 0.35 : 1;
    gsap.to(s, { line: 1, duration: 0.42, ease: 'power3.inOut', onComplete: () => { s.line = 0; } });
    gsap.delayedCall(0.14, () => { u.uCut.value = 1; });
    gsap.to(s, { shear: 0.021 * k, duration: 0.5, delay: 0.16, ease: 'expo.out' });
    gsap.to(s, { gap: 0.0022, duration: 0.3, delay: 0.16, ease: 'expo.out' });
    gsap.to(s, { shear: 0, duration: 1.5, delay: 0.95, ease: 'expo.inOut' });
    gsap.to(s, { gap: 0, duration: 1.3, delay: 1.0, ease: 'expo.inOut' });
    gsap.to(s, { flash: 0, duration: 2.2, delay: 0.2, ease: 'power2.out' });
  }

  private updatePivot() {
    this.pivot.rotation.set(this.look.y * 0.09, this.yaw + this.look.x * 0.2, 0);
    this.pivot.updateMatrixWorld(true);
  }

  private tick(now: number) {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now; this.time += dt;
    // hold frame rate on slower machines by giving up resolution, never motion
    this.frames++;
    if (this.frames > 90 && !document.hidden) {
      this.slow = this.slow * 0.96 + (dt > 0.024 ? 1 : 0) * 0.04;
      if (this.slow > 0.6 && this.maxDpr > 1) { this.maxDpr = this.maxDpr > 1.5 ? 1.5 : 1; this.slow = 0; this.frames = 0; this.resize(); }
    }

    const ease = 1 - Math.exp(-dt * 3.2);
    this.look.x += (this.lookTarget.x - this.look.x) * ease;
    this.look.y += (this.lookTarget.y - this.look.y) * ease;
    this.spin *= Math.exp(-dt * 1.9);
    // linger on the mask, hurry past the nape
    const front = 0.5 + 0.5 * Math.cos(this.yaw);
    this.yaw += ((0.40 - 0.23 * front * front) * this.turning + this.spin) * dt;
    this.updatePivot();

    this.acc = Math.min(this.acc + dt, 0.05);
    const H = 1 / 60;
    if (this.acc < H * 0.5) { /* high refresh: simulate on alternate frames */ } else {
      const steps = Math.max(1, Math.min(2, Math.round(this.acc / H)));
      const sdt = Math.min(this.acc / steps, 1 / 45);
      this.acc = 0;
      for (let i = 0; i < steps; i++) this.simulate(sdt);
    }
    this.draw();
    this.onFrame(this.anchors.map((a) => this.project(a)), this.pivot.rotation.y);
  }

  private simulate(dt: number) {
    this.prev.copy(this.cur);
    this.cur.lerp(this.target, 1 - Math.exp(-dt * 22));
    const u = this.dust.sim.uniforms;
    const live = this.target.x < 8;
    u.uA.value.copy(this.prev); u.uB.value.copy(this.cur);
    u.uMove.value.subVectors(this.cur, this.prev).divideScalar(dt).multiplyScalar(0.35);
    if (u.uMove.value.length() > 1.6) u.uMove.value.setLength(1.6);
    u.uBrush.value = live ? 1 : 0;
    u.uModel.value.copy(this.pivot.matrixWorld);
    u.uVP.value.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    u.uEye.value.copy(this.camera.position);
    this.dust.step(dt, this.time);

    const t = this.trail.uniforms;
    t.uA.value.copy(this.prev); t.uB.value.copy(this.cur);
    if (live) t.uMove.value.copy(u.uMove.value); else t.uMove.value.set(0, 0);
    t.uDt.value = dt; t.t.value = this.trailA.texture;
    this.fs(this.trail, this.trailB);
    [this.trailA, this.trailB] = [this.trailB, this.trailA];
  }

  private fs(mat: THREE.Material, rt: THREE.WebGLRenderTarget | null) {
    this.fsQuad.material = mat;
    this.renderer.setRenderTarget(rt);
    this.renderer.render(this.fsScene, this.ortho);
  }

  private draw() {
    const r = this.renderer;
    // shadow from the key light
    this.lightCam.position.copy(this.keyDir).multiplyScalar(4);
    this.lightCam.lookAt(0, 0, 0); this.lightCam.updateMatrixWorld();
    this.light.uShadowMat.value.multiplyMatrices(this.lightCam.projectionMatrix, this.lightCam.matrixWorldInverse);
    this.light.uSunPow.value = this.state.sun;
    r.setClearColor(0x000000, 0);
    this.bust.material = this.shadowMat;
    this.light.uShadow.value = null;
    r.setRenderTarget(this.shadowRT); r.clear(); r.render(this.bustScene, this.lightCam);
    this.light.uShadow.value = this.shadowRT.depthTexture;

    this.bustMat.uniforms.uOff.value = this.dust.offset;
    this.bust.material = this.bustMat;
    r.setRenderTarget(this.sceneRT); r.clear(); r.render(this.bustScene, this.camera);

    const c = this.composite.uniforms;
    c.uTime.value = this.time; c.uSun.value = this.state.sun; c.uTrail.value = this.trailA.texture;
    r.setRenderTarget(this.frameRT); r.clear();
    this.fs(this.composite, this.frameRT);

    const d = this.dust.material.uniforms;
    d.uOff.value = this.dust.offset; d.uFlash.value = this.state.flash;
    this.dust.points.matrix.copy(this.pivot.matrixWorld); this.dust.points.matrixWorldNeedsUpdate = true;
    this.ash.uniforms.uTime.value = this.time; this.ash.uniforms.uTrail.value = this.trailA.texture;
    r.render(this.dustScene, this.camera);

    const f = this.final.uniforms;
    f.uShear.value = this.state.shear; f.uGap.value = this.state.gap; f.uLine.value = this.state.line; f.uTime.value = this.time;
    this.fs(this.final, null);
  }

  private tmp = new THREE.Vector3(); private tmpN = new THREE.Vector3();
  private project(a: Anchor): Projected {
    const n = this.tmpN.copy(a.normal).transformDirection(this.pivot.matrixWorld);
    const p = this.tmp.copy(a.point).applyMatrix4(this.pivot.matrixWorld);
    const facing = n.dot(this.camera.position.clone().sub(p).normalize());
    p.project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * this.w, y: (0.5 - p.y * 0.5) * this.h, visible: THREE.MathUtils.smoothstep(facing, 0.05, 0.4) };
  }

  /** Where the sun sits, as a fraction of the viewport height below centre. */
  get sunDrop() { return -(this.composite.uniforms.uC.value as THREE.Vector3).y; }

  pause(v: boolean) {
    if (!this.running) return;
    this.renderer.setAnimationLoop(v ? null : (t) => this.tick(t));
    this.last = performance.now();
  }
}
