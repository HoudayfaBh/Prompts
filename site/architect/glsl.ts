/* One studio, three materials. Everything is lit by the same room: a key softbox overhead,
   two strips behind for the edges, and a warm stone floor that only shows in reflections. */

export const MAXPL = 10;

export const NOISE = /* glsl */ `
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vn3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm3(vec3 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn3(p); p=p*2.03+11.7; a*=.5; } return s; }
float fbm2(vec3 p){ return vn3(p)*.62+vn3(p*2.07+7.3)*.38; }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
/* Light is stored squeezed into 0..1, so that an edge between a softbox and the dark resolves to a grey, not a staircase. */
vec3 pack(vec3 c){ return c/(1.+max(c.r,max(c.g,c.b))); }
vec3 unpack(vec3 c){ return c/max(1.-max(c.r,max(c.g,c.b)),.03); }
`;

export const STUDIO = /* glsl */ `
uniform sampler2D uShadow; uniform mat4 uShadowM; uniform vec3 uKeyDir; uniform float uDepthSpan,uShadowSpan,uTime,uLight;
const float PI=3.14159265;
const vec3 KEY_C=vec3(2.50,2.40,2.26);
const vec3 D_RIMR=vec3(.7794,.2998,-.5501), D_RIML=vec3(-.8662,.0600,-.4961), D_TOP=vec3(.1005,.9042,-.4150), D_FILL=vec3(.5494,-.0999,.8296);

/* a softbox: a rectangle on the sky, seen from anywhere */
float rect(vec3 d,vec3 c,vec2 h,float s){
  float k=dot(d,c); if(k<.05) return 0.;
  vec3 u=normalize(cross(vec3(0.,1.,0.),c)),v=cross(c,u),t=d/k;
  vec2 e=abs(vec2(dot(t,u),dot(t,v)))-h, m=1.-smoothstep(-vec2(s),vec2(s),e);
  return m.x*m.y;
}
/* the room as a mirror sees it. s: how blurred (0 chrome, .3 honed stone) */
vec3 room(vec3 d,float s){
  // above the horizon a soft grey ceiling, brighter towards the camera: it is what gives chrome its body. Below it, the dark.
  float up=smoothstep(-.05,.60,d.y);
  vec3 c=vec3(.0105,.0102,.0100)+vec3(.250,.258,.276)*up*(.30+.70*smoothstep(-.9,.75,d.z))+vec3(.060,.062,.066)*exp(-pow((d.y-.03)/.07,2.));
  c+=vec3(1.,.962,.915)*9.5*rect(d,uKeyDir,vec2(.52,.33),s+.014);
  c+=vec3(.87,.93,1.)*7.0*rect(d,D_RIMR,vec2(.085,.66),s+.02);
  c+=vec3(1.,.92,.84)*4.4*rect(d,D_RIML,vec2(.070,.58),s+.02);
  c+=vec3(1.,.99,.97)*5.2*rect(d,D_TOP,vec2(.80,.030),s+.010);
  c+=vec3(.80,.87,1.)*1.25*rect(d,D_FILL,vec2(.46,.66),s+.12);
  float f=smoothstep(.02,-.62,d.y);                                    // a floor of warm stone, falling off into the dark
  c+=(vec3(.40,.31,.225)*.11+vec3(.090,.090,.092))*f*(.30+.70*smoothstep(-1.,.5,d.z))*(1.-.6*smoothstep(-.45,-1.,d.y));
  c+=vec3(1.,.95,.90)*.55*rect(vec3(d.x,-d.y,d.z),uKeyDir,vec2(.52,.33),s+.16);   // the key, dull in the polished floor
  return c*uLight;
}
vec2 vogel(int i,int n,float r){ float a=float(i)*2.399963+r; return vec2(cos(a),sin(a))*sqrt((float(i)+.5)/float(n)); }
/* percentage-closer soft shadow of the key */
float shadow(vec3 p,vec3 n){
  vec4 q=uShadowM*vec4(p+n*.007,1.); vec3 c=q.xyz*.5+.5;
  if(c.x<0.||c.x>1.||c.y<0.||c.y>1.||c.z>1.) return 1.;
  float r=ign(gl_FragCoord.xy+5.588238*floor(mod(uTime*60.,64.)))*6.2831853, search=.07/uShadowSpan, blk=0., cnt=0.;
  for(int i=0;i<9;i++){ float d=texture(uShadow,c.xy+vogel(i,9,r)*search).r; if(d<c.z-.0008){ blk+=d; cnt+=1.; } }
  if(cnt<.5) return 1.;
  float gap=(c.z-blk/cnt)*uDepthSpan, w=clamp(gap*.24,.003,.055)/uShadowSpan, s=0.;
  for(int i=0;i<24;i++) s+=step(c.z-.0009-w*.03,texture(uShadow,c.xy+vogel(i,24,r)*w).r);
  return s/24.;
}
/* what the room gives a matte surface, by hand */
vec3 ambient(vec3 n){
  vec3 a=vec3(.030,.029,.029)*(.6+.4*n.y);
  a+=vec3(.87,.93,1.)*.62*pow(max(dot(n,D_RIMR)*.62+.38,0.),2.2);
  a+=vec3(1.,.92,.84)*.34*pow(max(dot(n,D_RIML)*.62+.38,0.),2.2);
  a+=vec3(1.,.99,.97)*.16*max(dot(n,D_TOP),0.);
  a+=vec3(.78,.86,1.)*.10*max(dot(n,D_FILL)*.7+.3,0.);
  a+=vec3(1.,.70,.46)*.085*max(-n.y*.75+.25,0.);
  return a*uLight;
}
/* a: albedo. sss: how far light travels inside (0 dense, 1 marble). thin: how little stone is behind. refl: what the polish shows */
vec3 stone(vec3 a,vec3 p,vec3 n,vec3 ng,vec3 v,float ao,float thin,float sss,vec3 refl){
  float sh=shadow(p,ng), nl=dot(n,uKeyDir);
  vec3 w=vec3(.30,.25,.21)*sss, dif=clamp((vec3(nl)+w)/(1.+w),0.,1.);
  vec3 pen=mix(vec3(sh),pow(vec3(sh),vec3(.70,.86,1.0)),.8*sss);        // the edge of a shadow goes warm inside the stone
  vec3 c=a*KEY_C*uLight*dif*pen*mix(1.,ao,.35);
  vec3 occ=pow(vec3(ao),mix(vec3(1.),vec3(.80,.95,1.06),sss));
  c+=a*ambient(n)*occ;
  c+=a*vec3(1.,.78,.58)*KEY_C*uLight*pow(max(dot(-n,uKeyDir)*.8+.2,0.),1.5)*thin*sss*.13;   // and comes out the far side of anything thin
  float nv=max(dot(n,v),.02), F=.042+.958*pow(1.-nv,5.);
  return c+refl*F*smoothstep(.0,.6,ao);
}
`;

/* Carrara: a cool white ground, soft grey weather, a few dark veins and a breath of ochre. */
export const MARBLE = /* glsl */ `
vec4 marble(vec3 p){
  vec3 q=p+(vec3(fbm2(p*.9+3.1),fbm2(p*.9+17.4),fbm2(p*.9+41.2))-.5)*1.5;
  float cloud=fbm3(q*.55+5.), patch_=smoothstep(.36,.62,fbm2(q*.42+9.));
  float v1=abs(fbm3(q*.80+vn3(q*2.3)*.35)-.5)*2., vein=pow(1.-smoothstep(0.,.085,v1),1.6)*patch_;
  float v2=abs(fbm2(q*2.6+2.)-.5)*2., hair=(1.-smoothstep(0.,.045,v2))*smoothstep(.42,.66,cloud);
  vec3 a=mix(vec3(.775,.780,.785),vec3(.925,.918,.905),smoothstep(.28,.70,cloud));
  a=mix(a,vec3(.33,.345,.37),vein*.66); a=mix(a,vec3(.50,.49,.47),hair*.34);
  a=mix(a,a*vec3(1.,.925,.80),smoothstep(.52,.82,fbm2(q*.33+30.))*.55);
  return vec4(a,max(vein,hair*.4));
}
/* travertine: beds laid down across the axis, and the small holes the water left */
vec4 travertine(vec3 p,vec3 axis){
  float h=dot(p,axis); vec3 q=p-axis*h;
  float bed=vn3(vec3(h*5.2+fbm2(q*.9)*1.1,q.x*.22,q.z*.22)), fine=vn3(vec3(h*19.,q.x*.7,q.z*.7));
  vec3 a=mix(vec3(.50,.385,.270),vec3(.80,.685,.530),smoothstep(.15,.85,bed*.7+fine*.3));
  float pit=smoothstep(.70,.86,vn3(vec3(h*14.,q.x*3.2,q.z*3.2)+3.))*smoothstep(.35,.6,bed);
  a*=1.-.55*pit;
  return vec4(a,pit);
}
`;

export const SKIN = /* glsl */ `
uniform mat4 uBones[17];
attribute vec4 bone; attribute vec4 weight;
mat4 skinM(){ return uBones[int(bone.x+.5)]*weight.x+uBones[int(bone.y+.5)]*weight.y+uBones[int(bone.z+.5)]*weight.z+uBones[int(bone.w+.5)]*weight.w; }
`;

export const HAND_VERT = /* glsl */ `
${SKIN}
varying vec3 vW,vR,vN0; varying vec2 vUv; varying vec3 vA,vB,vC;
void main(){
  mat4 s=skinM(); vec4 w=modelMatrix*(s*vec4(position,1.));
  mat3 m=mat3(modelMatrix)*mat3(s); vA=m[0]; vB=m[1]; vC=m[2]; vN0=normalize(m*normal);
  vW=w.xyz; vR=position; vUv=uv; gl_Position=projectionMatrix*viewMatrix*w;
}`;
/* the chrome hand has no maps: its normal is its own, and nrm.w is how much of the room each point sees */
export const CHROME_VERT = /* glsl */ `
${SKIN}
attribute vec4 nrm;
varying vec3 vW,vR,vN0; varying vec3 vA,vB,vC; varying float vAo;
void main(){
  mat4 s=skinM(); vec4 w=modelMatrix*(s*vec4(position,1.));
  mat3 m=mat3(modelMatrix)*mat3(s); vA=m[0]; vB=m[1]; vC=m[2]; vN0=normalize(m*nrm.xyz); vAo=nrm.w*.5+.5;
  vW=w.xyz; vR=position; gl_Position=projectionMatrix*viewMatrix*w;
}`;
export const HAND_DEPTH_VERT = /* glsl */ `
${SKIN}
void main(){ gl_Position=projectionMatrix*viewMatrix*modelMatrix*(skinM()*vec4(position,1.)); }`;
export const DEPTH_VERT = `void main(){ gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); }`;
export const DEPTH_FRAG = `void main(){ gl_FragColor=vec4(1.); }`;

/* uLod 1: the light mesh that only mirrors ever see; no maps. */
const HAND_HEAD = /* glsl */ `
precision highp float;
${NOISE}
${STUDIO}
uniform sampler2D uNrm,uMisc; uniform float uLod,uFade;
varying vec3 vW,vR,vN0; varying vec2 vUv; varying vec3 vA,vB,vC;
`;

export const MARBLE_HAND_FRAG = /* glsl */ `
${HAND_HEAD}
${MARBLE}
void main(){
  vec3 ng=normalize(vN0), n=ng; float ao=1., cav=.5, thin=.25;
  if(uLod<.5){ n=normalize(mat3(vA,vB,vC)*(texture2D(uNrm,vUv).xyz*2.-1.)); vec3 m=texture2D(uMisc,vUv).rgb; ao=m.r; cav=m.g; thin=1.-m.b; }
  vec3 v=normalize(cameraPosition-vW);
  vec4 M=marble(vR*8.6+vec3(1.7,4.2,.6)); vec3 alb=M.rgb;
  float fine=vn3(vR*210.);
  alb*=.965+.07*fine;
  alb=mix(alb*vec3(.80,.765,.72),alb,smoothstep(.10,.55,cav));            // what the polisher's cloth never reached
  float rough=mix(.085,.20,M.a)+.10*(1.-smoothstep(.2,.6,cav));
  vec3 r=reflect(-v,n);
  vec3 col=stone(alb,vW,n,ng,v,pow(ao,1.2),thin,1.,room(r,rough*.55)*mix(1.,.82,M.a));
  col+=KEY_C*uLight*smoothstep(.972,.992,vn3(vR*900.))*pow(max(dot(n,normalize(uKeyDir+v)),0.),60.)*.5;   // the crystal catches
  gl_FragColor=vec4(pack(col*uFade),1.);
}`;

export const CHROME_HAND_FRAG = /* glsl */ `
precision highp float;
${NOISE}
uniform samplerCube uEnv; uniform vec3 uEnvPos; uniform float uEnvSize,uTime,uFade;
varying vec3 vW,vR,vN0; varying vec3 vA,vB,vC; varying float vAo;
void main(){
  vec3 ng=normalize(vN0), n=ng; float ao=vAo;
  // liquid: the surface is never quite still
  vec3 q=vR*3.1; float t=uTime*.13;
  vec3 w=vec3(vn3(q+vec3(t,0.,-t)),vn3(q.yzx+vec3(7.,t,3.)),vn3(q.zxy+vec3(-t,13.,t)))-.5;
  vec3 ww=normalize(mat3(vA,vB,vC)*w+1e-5)*length(w); n=normalize(n+(ww-n*dot(ww,n))*.085);
  vec3 v=normalize(cameraPosition-vW), r=reflect(-v,n);
  r=normalize(r+ng*max(-dot(r,ng),0.)*1.2);                                 // never look inside yourself
  float lod=clamp(log2(max(length(fwidth(r))*uEnvSize*1.2,1.)),0.,5.);                // a tight curve holds the whole room in a few pixels: let it blur
  vec3 e=unpack(textureLod(uEnv,normalize(r*1.35+(vW-uEnvPos)),lod).rgb);
  float nv=max(dot(n,v),0.); vec3 f0=vec3(.795,.812,.838), F=f0+(1.-f0)*pow(1.-nv,5.);
  float occ=mix(.08,1.,smoothstep(.30,.92,ao));
  gl_FragColor=vec4(pack(e*F*occ*uFade),1.);
}`;

/* The skin of the sphere, unrolling. Seen from the front, the sphere is projected from its far pole on to a flat
   sheet (stereographic: every circle stays a circle); uBend takes it from sphere (1) to sheet (0) through ever
   larger spheres, so nothing tears. p is relative to the middle; nb the bent normal; th how far round the back. */
export const UNROLL = /* glsl */ `
uniform float uBend,uS; uniform vec3 uHub;
vec3 unroll(vec3 p,out vec3 nb,out float th){
  float r=length(p); vec3 d=p/max(r,1e-5); th=acos(clamp(d.z,-1.,1.));
  float l=length(d.xy); vec2 e=l>1e-5?d.xy/l:vec2(0.);
  float rho=2.*uS*tan(min(th,2.96)*.5), tk=2.*atan(rho*uBend/(2.*uS)), Rk=uS/uBend, s=sin(tk*.5);
  nb=vec3(e*sin(tk),cos(tk));
  return vec3(e*Rk*sin(tk),-2.*s*s*Rk+uS*uBend)+nb*(r-uS);
}`;

export const PIECE_VERT = /* glsl */ `
#define MAXPL ${MAXPL}
${UNROLL}
attribute float cut; varying vec3 vR,vW,vBN; varying float vCut,vTh;
uniform vec4 uPl[MAXPL]; uniform vec3 uPlI[MAXPL]; uniform int uPlN;
void main(){
  vTh=0.; vBN=vec3(0.,0.,1.); vR=position; vCut=cut; vec3 p=position;
  // where two pieces meet at home, each reaches a hair into the other, so no light leaks through the joint
  for(int k=0;k<MAXPL;k++){ if(k>=uPlN) break; if(uPl[k].w-dot(uPl[k].xyz,position)<2e-5) p+=uPl[k].xyz*.0005*(1.-smoothstep(0.,.004,uPlI[k].x)); }
  vec4 w=modelMatrix*vec4(p,1.); if(uBend<.9995) w.xyz=unroll(w.xyz-uHub,vBN,vTh)+uHub;
  vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w;
}`;

/* A piece knows the planes that cut it (uPl, in its own space) and, for each, how far away its
   neighbour across that plane is (uPlI.x) and whether that neighbour is the same material (uPlI.y).
   From that: rounded edges with no extra geometry, the dark of a closing joint, and joints between
   like and like that close without a trace. MAT 0 marble, 1 chrome, 2 travertine. */
export const PIECE_FRAG = /* glsl */ `
precision highp float;
#define MAXPL ${MAXPL}
${NOISE}
${STUDIO}
${MARBLE}
uniform mat4 modelMatrix; uniform vec4 uPl[MAXPL]; uniform vec3 uPlI[MAXPL]; uniform int uPlN;
uniform float uR,uHeal,uPulse,uBevel,uEnvSize,uSeat,uGrain; uniform samplerCube uEnv; uniform vec3 uCentre,uAxis,uWarm; uniform float uBend;
varying vec3 vR,vW,vBN; varying float vCut,vTh;
void main(){
  if(uBend<.9995&&(vCut>.5||vTh>2.8)) discard;
  int own=int(vCut+.5)-1; vec3 rn=normalize(vR), n0=rn; float open=1.;
  for(int k=0;k<MAXPL;k++) if(k==own){ n0=uPl[k].xyz; open=uPlI[k].x; }
  float depth=max(uR-length(vR),0.), px=min(length(fwidth(vR)),.05);
  vec3 acc=n0; float groove=0., line=0., rim=0.;
  for(int k=0;k<MAXPL;k++){ if(k>=uPlN) break; if(k==own) continue;
    float d=max(uPl[k].w-dot(uPl[k].xyz,vR),0.); vec3 I=uPlI[k];
    float shut=1.-smoothstep(.0,.010,I.x), like=I.y*shut*uHeal;
    float bw=max(uBevel,px*1.6)*(1.-like), t=clamp(1.-d/max(bw,1e-5),0.,1.); t*=t;
    acc+=uPl[k].xyz*t; rim=max(rim,t);
    groove=max(groove,t*shut*(1.-like));
    line+=exp(-d*d/(uBevel*uBevel*.5))*I.y*shut*uPulse;
  }
  if(own>=0){ float t=clamp(1.-depth/max(uBevel,px*1.6),0.,1.); t*=t; acc+=rn*t; rim=max(rim,t); }
  mat3 Mr=mat3(modelMatrix); vec3 n=normalize(Mr*normalize(acc)), ng=normalize(Mr*n0);
  if(uBend<.9995){ vec3 fl=normalize(vBN+vec3(0.,0.,1e-4)); n=normalize(fl*.5+ng*.55+(n-ng)*.8+vec3(0.,0.,1e-4)); ng=fl; }
  vec3 v=normalize(cameraPosition-vW), r=reflect(-v,n);
  // a cut face deep in a narrow joint sees almost nothing
  float ao=own<0?1.:clamp(open/(open+depth*.85+.004),0.,1.); ao=mix(.05,1.,ao);
  vec3 rp=normalize(r*1.5+(vW-uCentre));
  vec3 col; vec3 P=vR*uGrain;
#if MAT==1
  float lod=clamp(log2(max(length(fwidth(r))*uEnvSize*.42,1.)),0.,5.);
  vec3 e=unpack(textureLod(uEnv,rp,lod).rgb); float nv=max(dot(n,v),0.); vec3 f0=vec3(.795,.812,.838);
  col=e*(f0+(1.-f0)*pow(1.-nv,5.))*ao;
#else
  #if MAT==0
  vec4 M=marble(P+vec3(-3.4,2.1,7.7)); float rough=own<0?mix(.07,.16,M.a):.34, sss=1., thin=.30+.25*rim;
  #else
  vec4 M=travertine(P,uAxis); float rough=(own<0?.26:.44)+.3*M.a, sss=.45, thin=.2;
  #endif
  vec3 alb=M.rgb*(.97+.06*vn3(vR*520.));
  vec3 e=unpack(textureLod(uEnv,rp,1.2+rough*14.).rgb);
  col=stone(alb,vW,n,ng,v,ao,thin,sss,e*mix(1.,.8,M.a));
#endif
  col*=1.-.82*groove;
  // light held between two faces as they come together, and running along a joint as it heals
  float near=exp(-open/.045)*smoothstep(.0,.008,open)*(own<0?0.:1.);
  col+=uWarm*near*(.25+.75*smoothstep(0.,uR*.8,depth))*.55;
  col+=uWarm*(line*1.6+uSeat*rim*.5);
  gl_FragColor=vec4(pack(col),1.);
}`;

export const ROOM_VERT = `varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); }`;
/* What the mirrors see: a photograph of the studio (a panorama, turned so its softbox sits where the key is),
   with its lamps pushed back up to the brightness a camera would have clipped. */
export const ROOM_FRAG = /* glsl */ `
precision highp float;
${NOISE}
uniform sampler2D uPano; uniform float uLight,uTurn,uGain,uHot,uSat,uLift;
varying vec3 vD;
void main(){
  vec3 d=normalize(vD);
  vec2 uv=vec2(atan(d.x,-d.z)/6.2831853+.5+uTurn,asin(clamp(d.y,-1.,1.))/3.14159265+.5);
  vec3 c=pow(textureLod(uPano,uv,0.).rgb,vec3(2.2)); float l=max(c.r,max(c.g,c.b));
  c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,uSat)*uGain*(1.+uHot*smoothstep(.45,.92,l));   // the floor's warmth, but only a little of it: this is silver
  c+=vec3(.92,.95,1.)*uLift*smoothstep(-.15,.7,d.y)*(.4+.6*smoothstep(-.9,.8,d.z));        // and the air of the room, which the photograph left black
  gl_FragColor=vec4(pack(c*uLight),1.);
}`;

/* The wall behind: charcoal, a pool of light, and the architect's construction lines. */
export const BACK_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv; uniform vec2 uC; uniform float uAspect,uP,uWhole,uTime,uRad,uPx,uIntro,uLight;
vec3 pack(vec3 c){ return c/(1.+max(c.r,max(c.g,c.b))); }
float seg(float x,float w){ return 1.-smoothstep(w*.5,w*.5+uPx*1.2,abs(x)); }
void main(){
  vec2 q=(vUv-.5)*vec2(uAspect,1.)*2.-uC; float d=length(q), a=atan(q.x,q.y);
  vec3 c=vec3(.00560,.00545,.00535);
  c+=vec3(.0200,.0185,.0170)*exp(-d*d*1.25)*(.50+.50*uP);
  c+=vec3(.030,.0205,.0125)*exp(-d*d*4.2)*uWhole;
  // the ring closes in as the work comes together; ticks every ten degrees, long ones at the quarters
  float e=uP*uP*(3.-2.*uP), rr=mix(uRad*2.95,uRad*1.42,e), lines=0.;
  float turn=a/6.2831853+.5, drawn=smoothstep(0.,.01,uIntro*1.02-turn);
  lines+=seg(d-rr,uPx)*drawn*(.55+.45*e);
  float ta=fract(turn*36.-uTime*.012+.5)-.5, quarter=1.-step(.5,abs(fract(turn*4.-uTime*.012/9.+.5)-.5)*9.);
  float len=uRad*mix(.045,.11,quarter);
  lines+=seg(ta/36.*6.2831853*d,uPx)*step(rr+uRad*.03,d)*smoothstep(rr+uRad*.03+len+uPx,rr+uRad*.03+len,d)*drawn*.8;
  // centre lines, broken where the work is
  float gapR=rr+uRad*.34, far=1.-smoothstep(uRad*4.6,uRad*6.4,d);
  lines+=(seg(q.x,uPx)+seg(q.y,uPx))*step(gapR,d)*far*.38*uIntro;
  c+=vec3(.86,.70,.53)*lines*.050*uLight;
  gl_FragColor=vec4(pack(c*uIntro),1.);
}`;

export const DUST_VERT = /* glsl */ `
attribute vec4 seed; uniform float uTime,uPxH; varying float vA;
void main(){
  vec3 p=position; float t=uTime*.03;
  p+=vec3(sin(t*(1.+seed.x)+seed.y*6.3),sin(t*(.7+seed.z)+seed.w*6.3)*.6,cos(t*(.8+seed.w)+seed.x*6.3))*.22;
  vec4 mv=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv;
  float blur=abs(-mv.z-4.)*.9; gl_PointSize=uPxH*(.0016+.0030*seed.z+blur*.004)*(4./-mv.z);
  vA=(.25+.75*seed.w)/(1.+blur*blur*18.);
}`;
export const DUST_FRAG = /* glsl */ `
precision highp float; varying float vA; uniform float uLight;
void main(){ vec2 q=gl_PointCoord-.5; float d=dot(q,q)*4.; gl_FragColor=vec4(vec3(1.,.90,.78)*.34*vA*uLight*smoothstep(1.,.2,d),1.); }`;

/* marble dust thrown off a joint as a piece goes home */
export const CHIP_VERT = /* glsl */ `
attribute vec4 life; uniform float uPxH; varying float vA;
void main(){ vec4 mv=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; float k=life.x; gl_PointSize=uPxH*life.y*(4./-mv.z)*(.6+.8*k); vA=(1.-k)*(1.-k)*step(0.,k)*life.z; }`;
export const CHIP_FRAG = /* glsl */ `
precision highp float; varying float vA; uniform vec3 uTint;
void main(){ vec2 q=gl_PointCoord-.5; float d=dot(q,q)*4.; gl_FragColor=vec4(uTint*vA*smoothstep(1.,.0,d),1.); }`;
