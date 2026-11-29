import * as THREE from 'three';
import { NOISE, BAYER, INKS, LIGHT } from './glsl';
import type { BustBake, BustData } from './Bust';

/**
 * The sculpture's grain. Two ping-ponged textures hold, for every texel of the bust's atlas,
 * how far that grain has drifted from home (xyz), how agitated it is (w), and its velocity.
 */
export class Dust {
  readonly points: THREE.Points;
  readonly material: THREE.ShaderMaterial;
  readonly sim: THREE.ShaderMaterial;
  private a: THREE.WebGLRenderTarget;
  private b: THREE.WebGLRenderTarget;
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  constructor(private renderer: THREE.WebGLRenderer, size: number, bake: BustBake, data: BustData, light: Record<string, THREE.IUniform>) {
    const make = () => new THREE.WebGLRenderTarget(size, size, {
      count: 2, type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false,
      minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
    });
    this.a = make(); this.b = make();

    this.sim = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
      uniforms: {
        uOff: { value: null }, uVel: { value: null }, uPos: { value: bake.position }, uNor: { value: bake.normal },
        uModel: { value: new THREE.Matrix4() }, uVP: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() },
        uAspect: { value: 1 }, uDt: { value: 1 / 60 }, uTime: { value: 0 },
        uA: { value: new THREE.Vector2(9, 9) }, uB: { value: new THREE.Vector2(9, 9) }, uMove: { value: new THREE.Vector2() },
        uRadius: { value: 0.16 }, uBrush: { value: 0 },
        uCutA: { value: new THREE.Vector2() }, uCutB: { value: new THREE.Vector2() }, uCut: { value: 0 },
        uInit: { value: 0 }, uInitAmp: { value: 1 },
      },
      vertexShader: `out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
      fragmentShader: /* glsl */ `
        precision highp float; in vec2 vUv;
        layout(location=0) out vec4 oOff; layout(location=1) out vec4 oVel;
        uniform sampler2D uOff,uVel,uPos,uNor; uniform mat4 uModel,uVP; uniform vec3 uEye;
        uniform float uAspect,uDt,uTime,uRadius,uBrush,uCut,uInit,uInitAmp;
        uniform vec2 uA,uB,uMove,uCutA,uCutB;
        ${NOISE}
        float seg(vec2 p,vec2 a,vec2 b,out vec2 n){ vec2 ab=b-a; float h=clamp(dot(p-a,ab)/max(dot(ab,ab),1e-7),0.,1.); vec2 d=p-a-ab*h; float l=length(d); n=d/max(l,1e-5); return l; }
        void main(){
          vec4 P=texture(uPos,vUv);
          if(P.a<.1){ oOff=vec4(0.); oVel=vec4(0.); return; }
          vec3 home=P.xyz, N=texture(uNor,vUv).xyz;
          vec4 O=texture(uOff,vUv); vec3 V=texture(uVel,vUv).xyz;
          // hash on position, so seam-bleed texels always move exactly like the grain they copy
          vec3 h=fract(sin(vec3(dot(home,vec3(127.1,311.7,74.7)),dot(home,vec3(269.5,183.3,246.1)),dot(home,vec3(113.5,271.9,124.6))))*43758.5453);
          if(uInit>.5){
            vec3 s=swirl(home*1.6,h.x*.4);
            vec3 o=s*.22+(h-.5)*.35+normalize(vec3(home.x,0.,home.z)+1e-4)*(.12+.45*h.y*h.y)+vec3(0.,-.35-.5*h.z*(1.-home.y*.4),0.);
            oOff=vec4(o*uInitAmp,.12+.34*h.x+.34*(home.y*.5+.5)); oVel=vec4(s*.15,0.); return;
          }
          vec3 off=O.xyz; float heat=O.w;
          vec4 wp=uModel*vec4(home+off,1.); vec3 wn=mat3(uModel)*N;
          vec4 c=uVP*wp; vec2 sp=c.xy/c.w; sp.x*=uAspect;
          float facing=smoothstep(-.35,.25,dot(wn,normalize(uEye-wp.xyz)));
          vec2 n; float d=seg(sp,uA,uB,n);
          float edge=.72+.5*vnoise(sp*9.+uTime*.4);
          float w=(1.-smoothstep(.25,1.,d/(uRadius*edge)))*mix(.25,1.,facing)*uBrush;
          vec3 F=vec3(0.); mat3 inv=transpose(mat3(uModel));
          if(w>.001){
            float spd=clamp(length(uMove),0.,1.6);
            heat=max(heat,w*(.55+.55*min(1.,spd*2.)));
            vec3 push=vec3(uMove*2.6+n*(.22+.5*spd),.35*spd*(h.x-.2));
            F+=inv*push*w*(.35+1.3*h.x);
            F+=N*w*(.12+.5*spd)*h.y;
          }
          if(uCut>.001){
            vec2 cn; float cd=seg(sp,uCutA,uCutB,cn);
            vec2 dir=normalize(uCutB-uCutA+1e-5);
            float side=sign(dir.x*(sp.y-uCutA.y)-dir.y*(sp.x-uCutA.x));
            float cw=exp(-cd*cd/.0011)+.18*exp(-cd*cd/.012)*step(.55,h.x);
            heat=max(heat,cw*1.1*uCut);
            V+=inv*vec3(dir*side*(.2+.6*h.y)+vec2(-dir.y,dir.x)*side*(.15+1.3*h.z*h.z)+dir*(h.x-.4)*.6,(h.y-.3)*.5)*cw*uCut;
          }
          float hot=smoothstep(0.,.55,heat);
          F+=(swirl((home+off)*3.4+h*.25,uTime*.5)*.10+(h-.5)*.22)*hot*hot*smoothstep(.0,.03,length(off)+w*.03);
          F+=vec3(0.,.035,0.)*hot;
          float k=mix(26.,1.1,hot)*(.7+.6*h.z);
          float damp=mix(8.6,2.1,hot);
          V+=(F*6.-k*off)*uDt; V*=exp(-damp*uDt);
          float sl=length(V); if(sl>2.5) V*=2.5/sl;
          off+=V*uDt; heat=max(0.,heat-uDt*(.17+.14*h.y));
          float ol=length(off);
          if(ol<.0012&&heat<.02&&w<.001){ off*=0.; V*=0.; }
          oOff=vec4(off,heat); oVel=vec4(V,0.);
        }`,
    });
    this.scene.add(Object.assign(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.sim), { frustumCulled: false }));

    const n = bake.uvs.length / 2;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aUv', new THREE.BufferAttribute(bake.uvs, 2));
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        ...light,
        uOff: { value: null }, uPos: { value: bake.position }, uNor: { value: bake.normal }, uMap: { value: data.map },
        uDepth: { value: null }, uRes: { value: new THREE.Vector2() }, uCell: { value: 2 }, uGrain: { value: 2 },
        uGridRes: { value: new THREE.Vector2() }, uFlash: { value: 0 },
      },
      vertexShader: /* glsl */ `
        attribute vec2 aUv; uniform sampler2D uOff,uPos,uNor,uMap,uDepth; uniform float uGrain,uFlash; uniform vec2 uRes;
        varying vec3 vInk;
        ${NOISE} ${BAYER} ${INKS} ${LIGHT}
        void main(){
          vec4 O=texture2D(uOff,aUv); float d=length(O.xyz);
          vec3 h=hash32(aUv*4096.+7.);
          if(d<.0022+.006*h.x){ gl_Position=vec4(9.,9.,9.,1.); gl_PointSize=0.; return; }
          vec4 NA=texture2D(uNor,aUv);
          vec4 wp=modelMatrix*vec4(texture2D(uPos,aUv).xyz+O.xyz,1.);
          vec3 N=normalize(mat3(modelMatrix)*NA.xyz), V=normalize(cameraPosition-wp.xyz);
          vec4 c=projectionMatrix*viewMatrix*wp;
          vec2 s=c.xy/c.w*.5+.5;
          // hidden behind the part of the sculpture that is still solid
          float sd=textureLod(uDepth,s,0.).r, z=c.z/c.w*.5+.5;
          if(z>sd+.0004){ gl_Position=vec4(9.,9.,9.,1.); gl_PointSize=0.; return; }
          // drifting grains loosen their orientation, so a cloud reads as powder and not as a warped surface
          float loose=smoothstep(.01,.16,d);
          N=normalize(mix(N,normalize(h*2.-1.+V*.4),loose*.35));
          vec3 alb=textureLod(uMap,aUv,1.).rgb;
          vec4 k=sculptTone(N,V,wp.xyz,alb,NA.a,.7);
          k.x=mix(k.x,k.x*.95+.10,loose);
          k.w=mix(k.w,k.w+.16,loose);
          k.x+=uFlash*O.w*.35;
          vInk=pickInk(k,h.y,h.z);
          // dust thins as it travels
          if(h.x>1.12-.5*smoothstep(.04,.34,d)){ gl_Position=vec4(9.,9.,9.,1.); gl_PointSize=0.; return; }
          gl_Position=c; gl_PointSize=uGrain*(h.z>.82?1.5:1.);
        }`,
      fragmentShader: `varying vec3 vInk; void main(){ gl_FragColor=vec4(vInk,1.); }`,
    });
    this.points = new THREE.Points(g, this.material);
    this.points.frustumCulled = false;
  }

  get offset() { return this.a.textures[0]; }

  private pass() {
    this.sim.uniforms.uOff.value = this.a.textures[0];
    this.sim.uniforms.uVel.value = this.a.textures[1];
    this.renderer.setRenderTarget(this.b);
    this.renderer.render(this.scene, this.cam);
    [this.a, this.b] = [this.b, this.a];
  }

  scatter(amount: number) {
    this.sim.uniforms.uInit.value = 1; this.sim.uniforms.uInitAmp.value = amount;
    this.pass();
    this.sim.uniforms.uInit.value = 0;
  }

  step(dt: number, time: number) {
    const u = this.sim.uniforms;
    u.uTime.value = time;
    u.uDt.value = dt;
    this.pass();
    u.uCut.value = 0;
  }
}
