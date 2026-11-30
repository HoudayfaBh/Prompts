/* The drawing. Everything here writes ink, not light: r how much paper shows through the blue (the drawn line),
   g how much of that is warm, a how solid the thing is. The sheet turns that into a cyanotype. */
import { MARBLE, MAXPL, NOISE, SKIN, STUDIO, UNROLL } from './glsl';

/* Engraving: parallel lines along a field f, thin in the dark and swelling where it is light. `per` is how far apart
   they are on the screen, in pixels, whatever the size of the thing: they double or halve as they need to. */
const BURIN = /* glsl */ `
uniform float uDpr;
float lines(float f,float w,float aa){ float d=abs(fract(f+.5)-.5)*2.; return (1.-smoothstep(w-aa,w+aa,d))*clamp(w/aa*1.4,0.,1.); }
float burin(float f,float light,float per){
  float g=max(length(vec2(dFdx(f),dFdy(f))),1e-7), l=log2(1./(g*per*uDpr)), o=floor(l), k=l-o, F=exp2(o), w=clamp(light,0.,1.), aa=g*F*1.6;
  return max(lines(f*F,w*mix(1.,.5,k),aa),lines(f*F*2.,w*k,aa*2.));   // a new line grows between every two as they part, so the weight never jumps
}
`;

export const ENGRAVE_VERT = /* glsl */ `
${SKIN}
#ifdef SMOOTH
attribute vec4 nrm;
#endif
varying vec3 vW,vR,vN0; varying vec2 vUv; varying vec3 vA,vB,vC;
void main(){
  mat4 s=skinM(); vec4 w=modelMatrix*(s*vec4(position,1.)); mat3 m=mat3(modelMatrix)*mat3(s); vA=m[0]; vB=m[1]; vC=m[2];
#ifdef SMOOTH
  vN0=normalize(m*nrm.xyz); vUv=vec2(nrm.w*.5+.5,0.);
#else
  vN0=normalize(m*normal); vUv=uv;
#endif
  vW=w.xyz; vR=position; gl_Position=projectionMatrix*viewMatrix*w;
}`;

/* The hands as a plate engraver would cut them: rings round every finger, crossed where the light is strongest. */
export const ENGRAVE_FRAG = /* glsl */ `
precision highp float;
${NOISE}
${STUDIO}
${BURIN}
uniform sampler2D uNrm,uMisc; uniform float uFade;
varying vec3 vW,vR,vN0; varying vec2 vUv; varying vec3 vA,vB,vC;
void main(){
  vec3 n=normalize(vN0), v=normalize(cameraPosition-vW); float ao, li, nv;
#ifdef SMOOTH
  ao=vUv.x; nv=max(dot(n,v),0.); vec3 r=reflect(-v,n); float L=dot(room(r,.10),vec3(.3,.5,.2));
  li=.07+.85*(1.-exp(-L*.62)); li*=smoothstep(.2,.9,ao);
#else
  n=normalize(mat3(vA,vB,vC)*(texture2D(uNrm,vUv).xyz*2.-1.)); ao=texture2D(uMisc,vUv).r; nv=max(dot(n,v),0.);
  float d=clamp((dot(n,uKeyDir)+.25)/1.25,0.,1.); li=.06+.82*pow(d,1.35)+.22*pow(max(dot(n,D_RIMR)*.6+.4,0.),3.); li*=.35+.65*ao;
#endif
  float f=dot(vR,vec3(.10,1.,.26))*9.+.10*sin(vR.x*14.)+.06*sin(vR.z*22.+vR.y*4.);
  float ink=burin(f,li*.80,4.4)*.92;
  float f2=dot(vR,vec3(.86,.42,-.30))*9.;
  ink=max(ink,burin(f2,(li-.60)*.9,4.4)*step(.6,li)*.8);
  // the outline: where the surface turns away
  float e=nv/max(length(vec2(dFdx(nv),dFdy(nv))),1e-4); ink=max(ink,1.-smoothstep(.6*uDpr,1.9*uDpr,e));
  ink=max(ink,li*li*.22);
  gl_FragColor=vec4(ink*uFade,0.,0.,uFade);
}`;

export const FACE_VERT = /* glsl */ `
#define MAXPL ${MAXPL}
${UNROLL}
attribute float cut; varying vec3 vR,vW,vN; varying float vCut,vTh; uniform vec4 uPl[MAXPL];
void main(){
  vR=position; vCut=cut; vTh=0.; vec3 n0=normalize(position); int own=int(cut+.5)-1; if(own>=0) n0=uPl[own].xyz;
  vN=normalize(mat3(modelMatrix)*n0); vec4 w=modelMatrix*vec4(position,1.);
  if(uBend<.9995){ vec3 nb; w.xyz=unroll(w.xyz-uHub,nb,vTh)+uHub; vN=nb; }
  vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w;
}`;

/* A part. Its skin is engraved along the latitudes of the sphere, its cut faces hatched as a section is: marble one way,
   chrome both ways, travertine along its beds. KIND 0 marble, 1 chrome, 2 travertine. */
export const FACE_FRAG = /* glsl */ `
precision highp float;
#define MAXPL ${MAXPL}
${NOISE}
${STUDIO}
${MARBLE}
${BURIN}
uniform vec4 uPl[MAXPL]; uniform vec3 uAxis; uniform float uR,uBend,uGrain,uVis,uHot,uWire;
varying vec3 vR,vW,vN; varying float vCut,vTh;
float iso(float a,float k){ return 1.-smoothstep(.4*uDpr,1.2*uDpr,abs(a-k)/max(length(vec2(dFdx(a),dFdy(a))),2e-3)); }
float vein(float a){ return max(iso(a,.22)*.55,iso(a,.55)*.8)+smoothstep(.2,.9,a)*.10; }
uniform vec3 uHub;
vec3 pick(int o){ vec3 n=vec3(0.,1.,0.); for(int k=0;k<MAXPL;k++) if(k==o) n=uPl[k].xyz; return n; }
void main(){
  int own=int(vCut+.5)-1; if(uBend<.9995&&(own>=0||vTh>2.8)) discard;
  vec3 n=normalize(vN), v=normalize(cameraPosition-vW), rn=normalize(vR), t1=normalize(cross(uAxis,vec3(.31,.1,.94))), t2=cross(uAxis,t1);
  float flat_=1.-uBend, d=clamp((dot(n,uKeyDir)+.3)/1.3,0.,1.), ink=0.;
  float lat=asin(clamp(dot(rn,uAxis),-1.,1.)), lon=atan(dot(rn,t2),dot(rn,t1)), cl=cos(lat);
  if(own<0){
    vec3 P=vR*uGrain; float li;
#if KIND==1
    vec3 r=reflect(-v,n); r=normalize(r*1.5+(vW-uHub)); float L=dot(room(r,.07),vec3(.3,.5,.2)); li=mix(.10+.80*(1.-exp(-L*.75)),.13+.09*sin(lat*3.+lon*2.),flat_);
    ink=burin(lat*8.,li*.88,mix(4.6,5.6,flat_))*mix(1.,.72,flat_);
#elif KIND==0
    vec4 M=marble(P+vec3(-3.4,2.1,7.7)); li=mix(.04+.50*pow(d,1.5),.07,flat_);
    ink=burin(lat*8.,li*(1.-.75*M.a),6.4)*mix(.85,.30,flat_); ink=max(ink,vein(M.a));
#else
    vec4 M=travertine(P,uAxis); li=mix(.10+.40*d,.20,flat_); ink=burin(lat*8.+.12*sin(lon*9.),li*(.5+.9*M.r),3.6)*.9; ink*=1.-.6*M.a;
#endif
    // the globe's own lines
    float mer=lon*12./3.14159265, par=lat*12./3.14159265;
    float fm=abs(fract(mer+.5)-.5), fp=abs(fract(par+.5)-.5), gm=max(length(vec2(dFdx(lon),dFdy(lon)))*3.8197,1e-6);
    if(gm<.5) ink=max(ink,(1.-smoothstep(.4*uDpr,1.2*uDpr,fm/gm))*.46*uWire*smoothstep(.02,.2,cl));
    ink=max(ink,(1.-smoothstep(.4*uDpr,1.2*uDpr,fp/max(length(vec2(dFdx(par),dFdy(par))),1e-6)))*.46*uWire);
    ink+=.05*li;
  } else {
    vec3 pn=pick(own), u=normalize(cross(pn,abs(pn.y)<.8?vec3(0.,1.,0.):vec3(1.,0.,0.))), w=cross(pn,u);
    float a=float(own)*.7+.5, f=(dot(vR,u)*cos(a)+dot(vR,w)*sin(a))*16.;
#if KIND==1
    float g=(dot(vR,w)*cos(a)-dot(vR,u)*sin(a))*16.; ink=max(burin(f,.13,6.5),burin(g,.13,6.5))*.62+.04;
#elif KIND==0
    vec4 M=marble(vR*uGrain+vec3(-3.4,2.1,7.7)); ink=burin(f,.15,7.)*.62+.05; ink=max(ink,vein(M.a));
#else
    vec4 M=travertine(vR*uGrain,uAxis); ink=burin(dot(vR,uAxis)*30.+.10*sin(vR.x*40.),.12+.5*M.r*.6,3.6)*.7+.05;
#endif
    ink*=.55+.6*d;
  }
  float hot=uHot*(.35+.65*ink);
  gl_FragColor=vec4(clamp(ink+hot*.16,0.,1.)*uVis,hot*uVis,0.,uVis);
}`;

/* Every drawn line is a strip of constant width on the screen. iM: which frames its two ends live in.
   iS: distance along its curve at either end, the whole length, and a number of its own. iK: what it is, and whose.
   kinds: 0 edge on the skin, 1 edge inside, 2 a whole cut, 3 the way a part came, 4 the axis, 5 horizon of a part */
export const LINE_VERT = /* glsl */ `
#define NM 22
${UNROLL}
attribute vec2 corner; attribute vec3 iA,iB; attribute vec2 iM,iK; attribute vec4 iS;
uniform mat4 uMat[NM]; uniform float uVis[NM],uHotP[NM]; uniform vec2 uRes; uniform float uDpr,uW,uHidden,uCut,uApart,uFocus,uCuts;
varying float vS,vA,vHot,vSide,vT,vHalf; varying vec2 vK;
void main(){
  vec4 a=uMat[int(iM.x+.5)]*vec4(iA,1.), b=uMat[int(iM.y+.5)]*vec4(iB,1.); float th=0.; float kind=iK.x;
  if(uBend<.9995&&(kind<.5||(kind>1.5&&kind<2.5))){ vec3 nb; float ta,tb; a.xyz=unroll(a.xyz-uHub,nb,ta)+uHub; b.xyz=unroll(b.xyz-uHub,nb,tb)+uHub; th=max(ta,tb); }
  vec4 ca=projectionMatrix*viewMatrix*a, cb=projectionMatrix*viewMatrix*b;
  vec2 pa=ca.xy/ca.w*uRes*.5, pb=cb.xy/cb.w*uRes*.5, dir=pb-pa; float len=length(dir); dir=len>1e-4?dir/len:vec2(1.,0.);
  float al=1., w=1.; vHot=0.;
  int who=int(iK.y+.5);
  if(kind<.5){ w=1.35; al=.95; } else if(kind<1.5){ w=1.0; al=.85*smoothstep(.90,1.,uBend); } else if(kind<2.5){ w=.7; al=.20*uCuts; }
  else if(kind<3.5){ w=.7; al=.55*uApart; } else if(kind<4.5){ w=.8; al=.6*smoothstep(.5,1.,uBend); } else { w=1.5; al=.95*smoothstep(.90,1.,uBend); }
  if(kind<1.5||(kind>2.5&&kind<3.5)||kind>4.5){ al*=uVis[who]; vHot=uHotP[who]*(kind>2.5&&kind<3.5?.5:1.); w+=vHot*.5; } else al*=1.-uFocus;
  if(kind>1.5&&kind<2.5){ float h=1.-smoothstep(.1,.5,abs(uCut-iK.y)); vHot=h; al=mix(al,1.,h); w=mix(w,2.0,h); }
  if(uHidden>.5){ if(kind>1.5&&kind<2.5){ al*=.5+.5*vHot; } else if(kind<1.5) { al*=.55; w*=.85; vHot*=.6; } else if(kind>4.5) al=0.; else al*=.35; }
  vHalf=w*uW*uDpr*.5; float o=vHalf+uDpr;
  vec2 p=mix(pa,pb,corner.x)+dir*(corner.x*2.-1.)*min(vHalf*.5,1.)+vec2(-dir.y,dir.x)*corner.y*o;
  vec4 c=mix(ca,cb,corner.x); gl_Position=vec4(p/(uRes*.5)*c.w,c.z-.00022*c.w*(uHidden>.5?-.2:1.),c.w);
  if(th>2.74||al<.004||len>max(uRes.x,uRes.y)) gl_Position=vec4(2.,2.,2.,1.);
  vS=mix(iS.x,iS.y,corner.x); vT=vS/max(iS.z,1e-5); vA=al; vSide=corner.y*o; vK=vec2(kind,iS.w);
}`;
export const LINE_FRAG = /* glsl */ `
precision highp float;
uniform float uDpr,uHidden,uDraw; varying float vS,vA,vHot,vSide,vT,vHalf; varying vec2 vK;
void main(){
  // drawn by hand: each starts when it starts, and runs its length
  float k=clamp(uDraw*2.2-vK.y*1.2,0.,1.); if(vT>k*1.001) discard;
  float a=vA*(1.-smoothstep(vHalf-.5*uDpr,vHalf+.5*uDpr,abs(vSide)));
  float u=vS*1000.; // millimetres
  if(uHidden>.5||(vK.x>2.5&&vK.x<3.5)){ float p=fract(u/7.); a*=smoothstep(.0,.06,p)*(1.-smoothstep(.52,.58,p)); }
  else if(vK.x>3.5&&vK.x<4.5){ float p=fract(u/34.); a*=max(1.-step(.62,p),step(.75,p)*(1.-step(.87,p))); }
  if(a<.004) discard;
  gl_FragColor=vec4(1.,vHot,0.,a);
}`;

/* The plane of a cut, shown as a disc a little larger than the hole it made. */
export const DISC_VERT = `varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); }`;
export const DISC_FRAG = /* glsl */ `
precision highp float; varying vec2 vP; uniform float uK,uDpr,uIn;
float ln(float f,float w){ float g=max(fwidth(f),1e-6); return 1.-smoothstep(w*uDpr*.5,(w*.5+.8)*uDpr,abs(f)/g); }
void main(){
  float r=length(vP); float h=abs(fract((vP.x+vP.y)*16.)-.5); float g=max(fwidth((vP.x+vP.y)*16.),1e-6);
  float in_=step(r,uIn), ink=(1.-smoothstep(.3*uDpr,1.1*uDpr,h/g))*(in_*.34+.10);
  ink=max(ink,ln(r-.995,1.)*.8); ink=max(ink,ln(r-uIn,1.6)); ink=max(ink,max(ln(vP.x,.8),ln(vP.y,.8))*.35*step(r,uIn*.16));
  ink+=.05*in_; gl_FragColor=vec4(1.,1.,0.,ink*uK);
}`;

/* The sheet. Two pictures of one world, the real one and the drawn one, and the front between them: it opens from
   where the sphere was touched, burns, goes the bronze of an unwashed print, and settles into blue. */
export const SHEET_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tReal,tDraw,tPaper; uniform vec2 uRes,uO,uC; uniform vec3 uLens; uniform float uAspect,uTime,uFront,uDpr,uRing,uCross,uPort,uDraw,uBurn,uQuiet;
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ return vn(p)*.5+vn(p*2.1+5.3)*.27+vn(p*4.3+9.1)*.15+vn(p*8.9+2.7)*.08; }
float seg(float x,float w){ return 1.-smoothstep(w*.5,w*.5+1.2,abs(x)*uRes.y*.5/uDpr); }
void main(){
  vec2 q=(vUv-.5)*vec2(uAspect,1.)*2.;
  vec2 pu=(vUv-.5)*.986+.5; if(uPort>.5) pu=vec2(pu.y,1.-pu.x); vec3 pap=texture2D(tPaper,pu).rgb; float lum=dot(pap,vec3(.3,.55,.15));
  // the glass
  vec2 dl=q-uLens.xy; float ll=length(dl), lr=uLens.z, in_=lr>.004?1.-smoothstep(lr-1.5*uDpr*2./uRes.y,lr,ll):0.;
  // the front
  vec2 df=q-uO; float d=length(df); float ang=atan(df.y,df.x);
  float x=uFront-d, pxl=2.*uDpr/uRes.y, on=smoothstep(-pxl*.6,pxl*.6,x);
  vec2 rv=vUv; float rim=0.;
  if(lr>.004){ float e=clamp(ll/lr,0.,1.); rim=pow(e,9.); rv-=dl/vec2(uAspect,1.)*.5*rim*.10*in_; }
  vec3 real=texture2D(tReal,rv).rgb; real*=1.-in_*(.10+.42*rim);
  // ---- paper
  float wash=(fb(q*2.4+3.)-.5)*.62+(fb(q*8.+11.)-.5)*.16+(lum-.18)*.7; float dev=smoothstep(.10,.74,x+wash*smoothstep(.02,.5,uFront));
  vec3 blue=pow(pap,vec3(1.12)); float bare=smoothstep(.45,.72,lum); blue=mix(vec3(dot(blue,vec3(.3,.59,.11))),blue,mix(.86,.9,bare)); blue*=mix(vec3(.74,.80,.82),vec3(.905,.885,.865),bare);
  blue*=1.-.16*smoothstep(.5,1.5,length(q*vec2(.7,1.)));
  vec3 raw=mix(vec3(.235,.195,.140),vec3(.50,.43,.33),smoothstep(.05,.5,lum)); raw*=.62+.45*fb(q*3.+7.); raw=mix(raw,vec3(.62,.55,.45),exp(-max(x,0.)/.10)*.55);
  vec3 sheet=mix(raw,blue,dev);
  // ---- construction: the ring the hero closed, its ticks, its centre lines, drawn right across
  vec4 D=texture2D(tDraw,vUv+(vec2(vn(vUv*uRes*.11/uDpr),vn(vUv*uRes*.11/uDpr+40.))-.5)*.55*uDpr/uRes);
  float solid=D.a, con=0.; vec2 qc=q-uC; float dc=length(qc), tr=atan(qc.x,qc.y)/6.2831853+.5;
  float pen=smoothstep(0.,.02,uDraw*1.3-tr);
  con+=seg(dc-uRing,.9)*pen*.60; con+=seg(dc-uRing*1.44,.7)*pen*.22*step(.5,fract(tr*90.))+seg(dc-uRing*2.45,.7)*pen*.13;
  float ta=fract(tr*36.-uTime*.012+.5)-.5, qt=1.-step(.5,abs(fract(tr*4.-uTime*.012/9.+.5)-.5)*9.), tl=uRing*mix(.030,.075,qt);
  con+=seg(ta/36.*6.2831853*dc,.8)*step(uRing+.012,dc)*step(dc,uRing+.012+tl)*pen*.55;
  float fine=fract(tr*180.-uTime*.06+.5)-.5; con+=seg(fine/180.*6.2831853*dc,.7)*step(uRing*1.44,dc)*step(dc,uRing*1.44+.012)*pen*.28;
  con*=uCross;
  float reach=uDraw*2.4; con+=(seg(qc.x,.7)+seg(qc.y,.7))*step(dc,reach)*.17*mix(1.,.6,1.-uCross);
  float tooth=clamp(.80+(lum-.12)*1.1+(h21(floor(vUv*uRes/uDpr*.8))-.5)*.10,.5,1.08);
  float calm=1.-uQuiet*.86*smoothstep(.62,1.50,length((q-uC)*vec2(.86,1.06)));   // the chart sinks into the paper towards the corners, where the words are
  if(uPort>.5) calm*=1.-uQuiet*.82*smoothstep(.50,.74,abs(q.y-.10));
  float v=clamp(D.r*calm+con*(1.-solid),0.,1.)*tooth*(1.-bare);
  sheet*=1.-.20*solid*dev*(1.-bare)*(1.-uQuiet);
  vec3 ivory=vec3(.925,.905,.850), mid=vec3(.36,.52,.64), warm=vec3(.93,.74,.52);
  vec3 ink=mix(mid,ivory,smoothstep(.15,.75,v)); ink=mix(ink,warm,clamp(D.g,0.,1.)*.95);
  vec3 drawn=mix(sheet,mix(ink,vec3(.93,.80,.58),(1.-dev)*.7),clamp(v*1.18,0.,1.)*mix(.75,1.,dev));
  // ---- exposure: a hot lip, and light thrown ahead of it on to whatever is still real
  // the ring itself, with its ticks, and a little light thrown ahead of it
  float ahead=exp(-max(-x,0.)/.13)*(1.-on), fa=(ang/6.2831853+.5)*72., ft=fract(fa)-.5, big=1.-step(.5,abs(fract(fa/18.+.5)-.5)*18.);
  real+=real*vec3(1.,.82,.62)*ahead*.38*uBurn+vec3(.055,.040,.026)*ahead*uBurn;
  vec3 c=mix(real,drawn,on*(1.-in_));
  float edge=seg(x,1.3)+seg(ft/72.*6.2831853*d,.8)*step(x,-.010)*step(-.010-mix(.016,.036,big),x)*.75+exp(-abs(x)/.012)*.16;
  c=mix(c,vec3(.96,.92,.85),clamp(edge,0.,1.)*uBurn*(1.-in_)*smoothstep(0.,.03,uFront));
  // ---- the rim of the glass
  if(lr>.004&&on>.0){ float px=uRes.y*.5/uDpr, e=abs(ll-lr)*px; float tk=fract((atan(dl.x,dl.y)/6.2831853+.5)*36.)-.5;
    c=mix(c,vec3(.925,.89,.82),(1.-smoothstep(.4,1.4,e))*.85*on);
    c=mix(c,vec3(.925,.89,.82),seg(tk/36.*6.2831853*ll,.8)*step(lr+.008,ll)*step(ll,lr+.020)*.45*on);
    c*=1.-.30*(1.-in_)*exp(-max(ll-lr,0.)*26.)*on; c+=vec3(.9,.7,.5)*rim*in_*.05; }
  c+=(h21(vUv*uRes+fract(uTime)*91.)-.5)*.018;
  gl_FragColor=vec4(c,1.);
}`;
