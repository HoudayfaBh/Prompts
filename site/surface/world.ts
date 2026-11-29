import * as THREE from 'three';
import { NOISE, SKIN } from './glsl';
import { POSES, Rig, clonePose, mix } from './hand';

/** The other side: a black sea, a few impossible hands, and the tear hanging in the sky like a star. */
const AIR = /* glsl */ `
${NOISE}
uniform sampler2D uSeam; uniform float uTime,uLife; uniform vec3 uEye;
const float FAR=-190.;
/* the rift: the page's own tear, seen from behind */
vec2 rift(float y){ float t=clamp((y-2.)/150.,0.,1.); float s=texture2D(uSeam,vec2(t,.5)).r;
  return vec2(s*30., pow(max(sin(clamp((y-8.)/128.,0.,1.)*3.14159),0.),1.35)*5.4*uLife); }
vec3 riftLight(vec3 ro,vec3 rd){
  if(rd.z>-.02) return vec3(0.);
  float T=(FAR-ro.z)/rd.z; vec3 p=ro+rd*T; float y=abs(p.y); vec2 r=rift(y);
  float sd=p.x-r.x, a=abs(sd), rag=(vn2(vec2(y*.30,sd>0.?3.:9.))-.5)*2.6+(vn2(vec2(y*1.1,a*.9+(sd>0.?5.:7.)))-.5)*1.0+(vn2(vec2(y*3.6,a*3.+(sd>0.?1.:2.)))-.5)*.45;
  float hw=r.y*(.62+.38*vn2(vec2(y*.06,sd>0.?20.:30.)))+rag*smoothstep(0.,2.5,r.y); float d=a-hw;
  float top=smoothstep(168.,96.,y)*smoothstep(-6.,12.,y);
  float in_=smoothstep(.22,-.22,d)*step(.02,r.y);
  // ivory daylight from the page
  vec3 c=mix(vec3(1.50,1.22,.86),vec3(.82,.66,.47),smoothstep(.1,.9,fbm2(vec2(p.x*.30,y*.045)+3.)))*in_*mix(.62,1.,smoothstep(-.2,-2.4,d));
  float lip=smoothstep(.0,.55,d)*smoothstep(1.5,.55,d)*step(.02,r.y); c+=vec3(.60,.55,.75)*lip*(.25+.5*vn2(vec2(y*2.5,d*2.)));
  c+=vec3(.36,.29,1.25)*exp(-max(d,0.)*.95)*(1.-in_)*top*.42*uLife;
  c+=vec3(.12,.09,.95)*exp(-max(d,0.)*.17)*(1.-in_)*top*.19*uLife;
  c+=vec3(.020,.018,.28)*exp(-max(d,0.)*.042)*(1.-in_)*top*.22*uLife;
  // fine curtains combed out of the wound
  float sg=sign(p.x-r.x), w=fbm2(vec2(a*.022-uTime*.010+sg*9.,y*.010)), yy=y+w*46.*smoothstep(0.,50.,a);
  float st=pow(vn2(vec2(yy*.13,a*.006+uTime*.02)),3.)*.55+pow(vn2(vec2(yy*.62+3.,a*.010-uTime*.03)),5.)*.35;
  float reach=exp(-a*.026)*smoothstep(0.,9.,a)*top;
  c+=mix(vec3(.10,.10,1.05),vec3(.34,.09,.80),smoothstep(6.,60.,a))*reach*st*.30*uLife;
  return c;
}
vec3 haze(vec3 rd){
  vec3 c=mix(vec3(.0024,.0030,.016),vec3(.0007,.0007,.0048),smoothstep(.0,.55,abs(rd.y)));
  float k=max(dot(rd,normalize(vec3(0.,.19,-1.))),0.);
  c+=vec3(.0035,.0042,.050)*pow(k,8.)*uLife*.8+vec3(.022,.018,.20)*pow(k,70.)*uLife*.4;
  c+=vec3(.006,.0085,.070)*exp(-abs(rd.y)*24.)*(.3+uLife*.8);
  return c;
}
`;

export class World {
  readonly cam = new THREE.PerspectiveCamera(38, 1, 0.5, 600);
  readonly scene = new THREE.Scene();
  private solid = new THREE.Group();
  private reflected: THREE.WebGLRenderTarget;
  readonly target: THREE.WebGLRenderTarget;
  readonly rays: THREE.WebGLRenderTarget;
  private u: Record<string, THREE.IUniform>;
  private sky: THREE.Mesh; private water: THREE.Mesh; private flakes!: THREE.Points;
  private rig = new Rig(); private pa = clonePose(POSES.rise); private seamTex: THREE.DataTexture;
  private hero!: THREE.Mesh; private look = new THREE.Vector2(); private close = 0;
  readonly riftScreen = new THREE.Vector2(0.5, 0.6);
  private raysMat: THREE.ShaderMaterial; private fs = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private raysScene = new THREE.Scene();
  ripple = new THREE.Vector4(0, 0, 0, 99);

  constructor(far: THREE.BufferGeometry, near: THREE.BufferGeometry, tex: Record<string, THREE.Texture>) {
    const half = { type: THREE.HalfFloatType, depthBuffer: true };
    this.reflected = new THREE.WebGLRenderTarget(2, 2, half); this.target = new THREE.WebGLRenderTarget(2, 2, { ...half, samples: 4 });
    this.rays = new THREE.WebGLRenderTarget(2, 2, { ...half, depthBuffer: false });
    this.seamTex = new THREE.DataTexture(new Float32Array(128 * 4), 128, 1, THREE.RGBAFormat, THREE.FloatType); this.seamTex.minFilter = this.seamTex.magFilter = THREE.NearestFilter;
    this.u = { uSeam: { value: this.seamTex }, uTime: { value: 0 }, uLife: { value: 0 }, uEye: { value: new THREE.Vector3() }, uFlip: { value: 0 }, uInv: { value: new THREE.Matrix4() }, uMirror: { value: this.reflected.texture }, uRes: { value: new THREE.Vector2(1, 1) }, uRipple: { value: this.ripple }, uDpr: { value: 1 } };

    this.sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: this.u, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vP; void main(){ vP=position.xy; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: /* glsl */ `precision highp float; varying vec2 vP; uniform mat4 uInv; uniform float uFlip; ${AIR}
      void main(){ vec4 q=uInv*vec4(vP,1.,1.); vec3 rd=normalize(q.xyz/q.w-uEye); vec3 ro=uEye; if(uFlip>.5){ rd.y=-rd.y; }
        vec3 c=haze(rd)+riftLight(ro,rd);
        vec2 sp=rd.xy/max(-rd.z,.2)*190.; vec2 g=floor(sp); float s=h21(g); vec2 o=fract(sp)-.5; c+=vec3(.45,.5,1.)*step(.990,s)*smoothstep(.04,.4,rd.y)*exp(-dot(o,o)*38.)*(.06+.30*h21(g+7.))*(.6+.4*sin(uTime*1.7+s*900.));
        gl_FragColor=vec4(c,1.); }`,
    }));
    this.sky.frustumCulled = false; this.sky.renderOrder = -10;

    const stone = (skinned: boolean) => new THREE.ShaderMaterial({
      uniforms: { ...this.u, ...(skinned ? { uBones: { value: this.rig.bones }, uNrm: { value: tex.nrm }, uCrk: { value: tex.crk }, uMisc: { value: tex.misc } } : {}) },
      vertexShader: `${skinned ? SKIN : ''} varying vec3 vW,vN,vR,vA,vB,vC; varying vec2 vUv; void main(){ vUv=uv; ${skinned ? 'mat4 s=skinM();' : 'mat4 s=mat4(1.);'} vec4 w=modelMatrix*(s*vec4(position,1.)); vW=w.xyz; vN=normalize(mat3(modelMatrix)*mat3(s)*normal); vR=position; mat3 m=mat3(modelMatrix)*mat3(s); vA=m[0]; vB=m[1]; vC=m[2]; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: /* glsl */ `precision highp float; varying vec3 vW,vN,vR,vA,vB,vC; varying vec2 vUv; uniform float uFlip; ${skinned ? 'uniform sampler2D uNrm,uCrk,uMisc;' : ''} ${AIR}
      void main(){
        if(uFlip>.5&&vW.y>0.) discard; if(uFlip<.5&&vW.y<-.2) discard;
        vec3 p=vec3(vW.x,abs(vW.y),vW.z), n=normalize(vN), eye=uEye; 
        float e=.05; vec3 q=vR*30.; float a=fbm3(q); vec3 bump=vec3(fbm3(q+vec3(e,0,0)),fbm3(q+vec3(0,e,0)),fbm3(q+vec3(0,0,e)))-a; ${skinned ? 'n=normalize(normalize(mat3(vA,vB,vC)*(texture2D(uNrm,vUv).xyz*2.-1.))*vec3(1.,uFlip>.5?1.:1.,1.)-bump*1.2); float crk=smoothstep(.04,.45,texture2D(uCrk,vUv).r); vec3 ms=texture2D(uMisc,vUv).rgb;' : 'n=normalize(n-bump*3.2); float crk=0.; vec3 ms=vec3(.9,.6,.5);'}
        if(uFlip>.5) n.y=-n.y; vec3 v=normalize(eye-p); vec3 L=normalize(vec3(rift(60.).x,62.,FAR)-p);
        float rim=pow(1.-max(dot(n,v),0.),2.6), bk=max(dot(n,L),0.), wrap=max(dot(n,L)*.6+.4,0.);
        vec3 alb=vec3(.50,.48,.56)*(.55+.7*a);
        alb*=mix(.35,1.,ms.r)*mix(.6,1.1,ms.g); vec3 c=alb*vec3(.034,.036,.150)*(.50+.45*n.y+.40*n.x);
        c+=alb*vec3(.22,.19,1.25)*(bk*1.2+wrap*wrap*.20)*uLife;
        c+=mix(vec3(.40,.33,1.9),vec3(1.5,1.25,1.15),smoothstep(12.,34.,p.y)*smoothstep(30.,4.,abs(p.x-rift(p.y).x*.4)))*rim*smoothstep(-.35,.5,dot(n,L))*2.1*uLife;
        ${skinned ? 'c*=1.-.7*crk; c+=vec3(.30,.14,1.4)*crk*(.42+.30*sin(uTime*1.3-vR.y*16.+a*5.))*uLife*smoothstep(1.,14.,p.y);' : 'float cr=smoothstep(.020,.0,abs(fbm3(vR*9.+fbm3(vR*21.)*.7)-.5)); c*=1.-.6*cr;'}
        c*=mix(.45,1.,smoothstep(0.,2.2,p.y+a*1.5));
        // air
        float d=length(p-eye); vec3 rd=(p-eye)/d; vec3 air=haze(vec3(rd.x,abs(rd.y),rd.z));
        float f=1.-exp(-d*.0042); float mist=exp(-p.y*.24)*(.55+.6*fbm2(vec2(p.x*.05+uTime*.05,p.y*.12-uTime*.02)));
        f=clamp(f+mist*(1.-exp(-d*.018))*.95,0.,1.);
        gl_FragColor=vec4(mix(c,air*1.12,f),1.); }`, side: THREE.DoubleSide,
    });
    this.hero = new THREE.Mesh(near, stone(true)); this.hero.frustumCulled = false; this.hero.scale.setScalar(31); this.hero.position.set(1.5, 7.5, -62); this.hero.rotation.set(0.1, Math.PI + 0.42, 0.03);
    this.solid.add(this.hero);
    const fixed = stone(false), r = new Rig();
    const place = (pose: keyof typeof POSES, to: keyof typeof POSES, t: number, s: number, x: number, y: number, z: number, rx: number, ry: number, rz: number, flip = 1) => {
      mix(r.pose, POSES[pose], POSES[to], t); r.solve(); const m = new THREE.Mesh(r.bake(far), fixed); m.scale.set(s * flip, s, s); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.frustumCulled = false; this.solid.add(m);
    };
    place('rise', 'grasp', 0.35, 19, -21, 3.4, -44, 0.12, Math.PI * 0.66, 0.16, -1);
    place('reach', 'grasp', 0.5, 17, 24, 2.2, -50, -0.06, Math.PI * 1.36, -0.22);
    place('grasp', 'grasp', 0, 20, -44, 1.5, -92, 0.1, Math.PI * 0.85, 0.10);
    place('reach', 'rise', 0.5, 18, 48, 2.5, -104, 0.05, Math.PI * 1.2, -0.08, -1);
    place('hook', 'rise', 0.5, 15, 22, 0.4, -128, 0, Math.PI * 1.1, 0.06);
    place('rise', 'reach', 0.4, 15, -22, 1.6, -140, 0, Math.PI * 0.9, -0.05, -1);
    this.scene.add(this.sky, this.solid);

    this.water = new THREE.Mesh(new THREE.PlaneGeometry(1200, 420, 1, 1).rotateX(-Math.PI / 2).translate(0, 0, -150), new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: /* glsl */ `precision highp float; varying vec3 vW; uniform sampler2D uMirror; uniform vec2 uRes; uniform vec4 uRipple; ${AIR}
      vec2 wave(vec2 p){ float e=.06; vec2 g=vec2(0.); float a=1.; mat2 m=mat2(.8,.6,-.6,.8);
        for(int i=0;i<4;i++){ vec2 q=p*vec2(.34,1.)+vec2(uTime*.10*float(i+1),uTime*.16); float n=vn2(q); g+=vec2(vn2(q+vec2(e,0.))-n,vn2(q+vec2(0.,e))-n)/e*a; p=m*p*2.05; a*=.52; } return g; }
      void main(){
        vec3 d=vW-uEye; float L=length(d); vec3 rd=d/L; float fade=1./(1.+L*.028);
        vec2 g=wave(vW.xz*.55)*.5+wave(vW.xz*.08+9.)*.35; 
        float r=length(vW.xz-uRipple.xy), k=uRipple.w; g+=normalize(vW.xz-uRipple.xy+1e-4)*sin(r*3.2-k*7.)*exp(-pow(r-k*2.4,2.)*.22)*exp(-k*.8)*1.3*step(k,9.);
        vec3 n=normalize(vec3(-g.x*.09,1.,-g.y*.09));
        vec2 uv=gl_FragCoord.xy/uRes; float gr=max(-rd.y,.004);
        vec2 off=vec2(n.x*.16,-abs(n.z)*.55)*fade*(.35+.65*smoothstep(0.,.25,gr));
        vec3 c=vec3(0.); float s=fade*.055*smoothstep(0.,.12,gr)+.0015;
        for(int i=0;i<7;i++){ float t=(float(i)-3.)/3.; c+=texture2D(uMirror,clamp(uv+off+vec2(0.,t*s),.001,.999)).rgb; } c/=7.;
        float F=.03+.97*pow(1.-max(dot(-rd,n),0.),4.2);
        vec3 col=c*F*1.02+vec3(.0012,.0016,.0085);
        vec3 h=normalize(normalize(vec3(rift(50.).x,50.,FAR)-vW)-rd); col+=vec3(.62,.50,2.4)*pow(max(dot(n,h),0.),420.)*1.5*uLife*fade;
        float f=1.-exp(-L*.0090); vec3 air=haze(vec3(rd.x,.0,rd.z)); col=mix(col,air,clamp(f*f*.95,0.,1.));
        float m=fbm2(vec2(vW.x*.02+uTime*.03,vW.z*.035-uTime*.02)); col+=air*pow(m,2.)*smoothstep(12.,100.,L)*.42;
        gl_FragColor=vec4(col,1.); }`,
    }));
    this.water.frustumCulled = false; this.scene.add(this.water);

    const N = 420, pos = new Float32Array(N * 3), sd = new Float32Array(N);
    for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 60; pos[i * 3 + 1] = Math.random() * 30; pos[i * 3 + 2] = 14 - Math.random() * 60; sd[i] = Math.random(); }
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); fg.setAttribute('sd', new THREE.BufferAttribute(sd, 1));
    this.flakes = new THREE.Points(fg, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float sd; uniform float uTime,uDpr; varying float vA,vS; void main(){ vec3 p=position; p.y=mod(p.y-uTime*(.18+.35*sd),30.); p.x+=sin(uTime*.25+sd*40.)*1.4; p.z+=cos(uTime*.2+sd*70.)*1.1; vec4 m=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; float d=-m.z; gl_PointSize=uDpr*clamp((26.+50.*sd)/d,1.,26.); vA=smoothstep(1.,5.,d)*smoothstep(60.,20.,d)*smoothstep(0.,1.5,p.y); vS=sd+uTime*(.2+sd*.4); }',
      fragmentShader: 'varying float vA,vS; uniform float uLife; void main(){ vec2 q=gl_PointCoord*2.-1.; float c=cos(vS*4.),s=sin(vS*4.); q=mat2(c,-s,s,c)*q; q.x*=1.2+1.6*abs(sin(vS*5.)); float a=smoothstep(1.,.2,length(q)); gl_FragColor=vec4(vec3(.42,.40,1.1)*(.25+.75*abs(sin(vS*5.)))*a*vA*uLife,1.); }',
    }));
    this.flakes.frustumCulled = false; this.scene.add(this.flakes);

    this.raysMat = new THREE.ShaderMaterial({
      uniforms: { uSrc: { value: this.target.texture }, uC: { value: this.riftScreen } }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `precision highp float; varying vec2 vUv; uniform sampler2D uSrc; uniform vec2 uC; float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
      void main(){ vec2 d=vec2(uC.x,mix(vUv.y,uC.y,.55))-vUv; vec3 s=vec3(0.); float w=1.,t=0.; vec2 u=vUv+d*ign(gl_FragCoord.xy)/30.*.9; for(int i=0;i<30;i++){ vec3 c=min(texture2D(uSrc,u).rgb,vec3(4.)); s+=max(c-vec3(.25,.25,.55),0.)*w; t+=w; w*=.955; u+=d/30.*.9; } gl_FragColor=vec4(s/t,1.); }`,
    });
    this.raysScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.raysMat));
  }

  setSeam(seam: Float32Array, cx: number) {
    const d = this.seamTex.image.data as Float32Array, n = seam.length;
    for (let i = 0; i < 128; i++) { const f = (i / 127) * (n - 1), j = Math.min(n - 2, f | 0); d[i * 4] = seam[j] + (seam[j + 1] - seam[j]) * (f - j) - cx; }
    this.seamTex.needsUpdate = true;
  }
  setSize(w: number, h: number, dpr: number) {
    const ar = w / h; w = Math.round(w * 0.74); h = Math.round(h * 0.74); dpr *= 0.74;
    this.target.setSize(w, h); this.reflected.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); this.rays.setSize(Math.ceil(w / 4), Math.ceil(h / 4));
    this.cam.aspect = ar; (this.u.uRes.value as THREE.Vector2).set(w, h); this.u.uDpr.value = dpr;
  }
  /** Something touched the water, at a point on the screen. */
  touch(nx: number, ny: number) {
    const d = new THREE.Vector3(nx, ny, 0.5).unproject(this.cam).sub(this.cam.position).normalize(); if (d.y > -0.01) return;
    const t = -this.cam.position.y / d.y; if (t > 80) return; this.ripple.set(this.cam.position.x + d.x * t, this.cam.position.z + d.z * t, 0, 0);
  }
  render(r: THREE.WebGLRenderer, t: number, dt: number, dive: number, life: number, px: number, py: number, held: number, x0 = 0, x1 = 1) {
    // only the part that shows through the tear
    const cut = (t: THREE.WebGLRenderTarget, m: number) => { const a = Math.max(0, x0 - m), b = Math.min(1, x1 + m); t.scissorTest = a > 0 || b < 1; t.scissor.set(Math.floor(a * t.width), 0, Math.ceil((b - a) * t.width), t.height); };
    cut(this.target, 0.02); cut(this.reflected, 0.12); cut(this.rays, 0);
    this.look.x += (px - this.look.x) * Math.min(1, dt * 2.2); this.look.y += (py - this.look.y) * Math.min(1, dt * 2.2); this.ripple.w += dt;
    this.close += (held - this.close) * Math.min(1, dt * 1.2);
    const c = this.cam, narrow = Math.max(0, 1 - c.aspect);
    c.fov = 38 + narrow * 26; c.position.set(this.look.x * 2.6, 3.3 + this.look.y * 0.9, 30 - 24 * dive); const side = -7 * Math.min(1, Math.max(0, c.aspect - 0.9)); c.lookAt(side + this.look.x * 7, 14.5 + this.look.y * 2.5 - 1.5 * dive, -62); c.updateProjectionMatrix(); c.updateMatrixWorld();
    this.u.uTime.value = t; this.u.uLife.value = life; (this.u.uEye.value as THREE.Vector3).copy(c.position);
    (this.u.uInv.value as THREE.Matrix4).multiplyMatrices(c.matrixWorld, c.projectionMatrixInverse);
    mix(this.pa, POSES.rise, POSES.grasp, 0.10 + 0.12 * Math.sin(t * 0.33) + 0.45 * this.close, (f) => 0.10 + 0.11 * Math.sin(t * 0.42 - f * 0.7) + 0.5 * this.close);
    mix(this.rig.pose, this.pa, this.pa, 0); this.rig.pose.wrist[1] += this.look.x * 0.18; this.rig.pose.wrist[0] += this.look.y * -0.10; this.rig.solve();
    const p = new THREE.Vector3(0, 46, -190).project(c); this.riftScreen.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5);
    this.solid.scale.y = -1; this.solid.updateMatrixWorld(true); this.u.uFlip.value = 1; this.water.visible = this.flakes.visible = false;
    r.setRenderTarget(this.reflected); r.clear(); r.render(this.scene, c);
    this.solid.scale.y = 1; this.solid.updateMatrixWorld(true); this.u.uFlip.value = 0; this.water.visible = this.flakes.visible = true;
    r.setRenderTarget(this.target); r.clear(); r.render(this.scene, c);
    r.setRenderTarget(this.rays); r.render(this.raysScene, this.fs);
  }
}
