// Every shader on the page. Colours are graded in display space and handed on in linear light.

export const QUAD = /* glsl */ `varying vec2 vUv; varying vec2 vS; void main(){ vUv=uv; vS=vec2(uv.x,1.-uv.y); gl_Position=vec4(position.xy,1.,1.); }`;

const NOISE = /* glsl */ `
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+17.; a*=.5; } return s; }
`;

/** The mountain: the still the page rests on, the flight it dissolves into, and the two ways of seeing them. */
const WORLD = /* glsl */ `
uniform sampler2D uA,uB,uStill; uniform float uMix,uStrip,uMoving,uStillK,uTime,uPush,uFog; uniform vec4 uCover; uniform vec3 uFit,uRoomTint; uniform vec2 uPar,uRes;
${NOISE}
vec3 lin(vec3 c){ return pow(max(c,0.),vec3(2.2)); }
float luma(vec3 c){ return dot(c,vec3(.3,.55,.15)); }
vec2 cuv(vec2 u){ return vec2(u.x,u.y*uStrip); }
/* the flight is framed wider than the still; this puts the same peaks in the same place */
vec2 fit(vec2 u){ return u*uFit.x+uFit.yz; }
/* nearness, 1 at the camera, 0 at the sky */
float nearIn(sampler2D t,vec2 u){ u=clamp(u,vec2(.004),vec2(.996)); float d=texture2D(t,vec2(u.x*.5,uStrip+u.y*(1.-uStrip))).r; return d*d; }
float nearAt(vec2 u){ return uStillK>.5?nearIn(uStill,u):nearIn(uA,fit(u)); }
vec2 flowAt(vec2 u){ u=clamp(u,vec2(.006),vec2(.994)); float y=uStrip+u.y*(1.-uStrip);
  vec2 e=(vec2(texture2D(uA,vec2(.5+u.x*.25,y)).r,texture2D(uA,vec2(.75+u.x*.25,y)).r)*255.-128.)/127.; e=sign(e)*max(abs(e)-.016,0.)/.984; return sign(e)*e*e*.07; }
/* between two pictures of the flight: carry both along the motion and meet in the middle */
vec3 flight(vec2 u){ vec2 f=vec2(0.); if(uMoving>.5&&uMix>.002){ f=flowAt(u); f=flowAt(u-f*uMix); }
  vec2 a=clamp(u-f*uMix,vec2(.001),vec2(.999)),b=clamp(u+f*(1.-uMix),vec2(.001),vec2(.999)); return mix(texture2D(uA,cuv(a)).rgb,texture2D(uB,cuv(b)).rgb,uMix); }
vec3 pic(vec2 u){ vec3 c=vec3(0.); if(uStillK<.999) c=flight(fit(u)); if(uStillK>.001) c=mix(c,texture2D(uStill,cuv(clamp(u,vec2(.001),vec2(.999)))).rgb,uStillK); return c; }
/* screen (y down) to the picture: near ground answers the hand a little more than far peaks */
vec2 film(vec2 s,out float d){ vec2 u=(s-.5)*uCover.xy+uCover.zw; vec2 c=vec2(.5,.42); u=c+(u-c)*(1.-uPush);
  vec2 v=u; for(int i=0;i<3;i++){ d=nearAt(v); v=u+uPar*(d-.2); } d=nearAt(v); return v; }
/* what a lens does: x warmth, y contrast, z saturation, w lift */
vec3 see(vec3 c,vec4 k){ float y=luma(c); c=mix(vec3(y),c,k.z); c=(c-.5)*k.y+.5+k.w; c*=vec3(1.+.11*k.x,1.+.015*k.x,1.-.13*k.x); return clamp(c,0.,1.3); }
/* flat light: the same picture with the colour drained and the shadows closed up, and a little air between you and the far ranges */
vec3 flatLight(vec3 c,float d,vec2 s){ float y=luma(c); vec3 g=mix(vec3(y),c,.4); g=(g-.5)*.84+.515; g*=vec3(.9,.955,1.05);
  float f=clamp(1.-exp(-(1./(d+.035)-1.)*uFog),0.,1.); vec3 air=mix(vec3(.64,.69,.77),vec3(.74,.775,.83),smoothstep(.55,.15,s.y)); return mix(g,air,f); }
/* the white room, in linear light */
vec3 room(vec2 s){ float g=s.x*.55+(1.-s.y)*.45; vec3 c=mix(vec3(.975,.968,.962),vec3(.93,.945,.968),smoothstep(.0,1.,g)); c=mix(c,c*uRoomTint,.32); return lin(c-length(s-vec2(.5,.45))*.03); }
`;

/** Frost. Crystals grow from seeds wherever the trail says the hand has been, whole plates at a time, and shrink back the same way. */
export const FROST = /* glsl */ `
uniform sampler2D uTrail;
vec4 seeds(vec2 p){ vec2 i=floor(p),f=fract(p),id=vec2(0.); float d1=9.,d2=9.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(float(x),float(y)); vec2 o=vec2(h21(i+g),h21(i+g+57.)); vec2 r=g+o-f; float d=dot(r,r); if(d<d1){ d2=d1; d1=d; id=i+g; } else if(d<d2) d2=d; }
  return vec4(sqrt(d1),sqrt(d2)-sqrt(d1),id); }
float trailAt(vec2 u){ vec2 in_=step(vec2(0.),u)*step(u,vec2(1.)); return texture2D(uTrail,clamp(u,0.,1.)).r*in_.x*in_.y; }
/* premultiplied: rgb to add, a to cover with. n and v are in view space. */
vec4 frost(vec2 uv,vec3 n,vec3 v){ const vec2 M=vec2(1.84,1.1); vec2 q=uv*M; vec3 col=vec3(0.); float cover=0.;
  /* breath first: a fine rime ahead of the crystals, with the odd glint in it */
  float m=trailAt(uv), rime=smoothstep(.04,.62,m)*(.3+.16*vn(q*70.)); vec2 gi=floor(q*230.);
  col=vec3(.87,.92,.99)*rime+step(.988,h21(gi))*rime*1.6; cover=rime;
  for(int i=0;i<3;i++){ float k=float(i), sc=i==0?6.5:i==1?14.:31.; vec2 p=q*sc+k*7.3; vec4 c=seeds(p);
    vec2 o=vec2(h21(c.zw),h21(c.zw+57.)); float g=smoothstep(.0,1.,(trailAt((c.zw+o-k*7.3)/sc/M)-(.1+.5*h21(c.zw+9.)+.1*k))/.36); if(g<.001) continue;
    /* six arms from a seed, each with side branches that shorten towards the tip */
    vec2 w=p-(c.zw+o); float rr=length(w), a=atan(w.y,w.x)+h21(c.zw+3.)*1.0472, arm=floor((a+.5236)/1.0472), aa=abs(mod(a+.5236,1.0472)-.5236);
    float along=rr*cos(aa), perp=rr*sin(aa), reach=g*(.44+.34*h21(c.zw+2.)), taper=max(1.-along/reach,0.);
    float barb=pow(.5+.5*cos(along*(34.+12.*h21(c.zw+4.))),5.)*smoothstep(.05,.13,along);
    float wd=(.02+.13*barb)*taper, in_=max(smoothstep(wd,wd*.4,perp)*step(along,reach),smoothstep(.07,.035,rr/max(g,.01)));
    vec3 fn=normalize(n+vec3((vec2(h21(c.zw+arm),h21(c.zw+arm+31.))-.5)*1.1,0.)); vec3 r=reflect(-v,fn);
    float sp=pow(max(dot(r,normalize(vec3(-.35,.8,.5))),0.),40.)+pow(max(dot(r,normalize(vec3(.6,.35,.7))),0.),60.);
    float al=in_*(i==0?.9:i==1?.8:.62);
    vec3 ice=vec3(.84,.91,1.)*(.7+.3*h21(c.zw+arm+5.))*(.86+.3*max(fn.y,0.))+sp*2.6+(1.-taper)*.12;
    col=col*(1.-al)+ice*al; cover=cover+(1.-cover)*al; }
  return vec4(col,cover); }
`;

export const BACK = /* glsl */ `precision highp float; varying vec2 vS; uniform float uFlat,uWhite,uShade; uniform vec4 uSee,uFoot; uniform vec3 uSpill;
${WORLD}
void main(){ vec3 col;
  if(uWhite<.999){ float d; vec2 v=film(vS,d); vec3 c=pic(v);
    col=mix(see(c,uSee),flatLight(c,d,vS),uFlat);
    col*=1.-uShade*(.6*smoothstep(.52,1.02,vS.y)+.26*smoothstep(.2,0.,vS.y)); col=lin(col);
    /* the goggle stands on the snow: it takes the light off the ground under it, and an open lens throws its colour forward */
    vec2 q=(vS-uFoot.xy)*vec2(uRes.x/uRes.y,1.)/uFoot.z; float ax=abs(q.x)-.52;
    col*=1.-uFoot.w*(.5*exp(-(ax*ax*14.+q.y*q.y*120.))+.3*exp(-(q.x*q.x*1.1+(q.y-.03)*(q.y-.03)*46.)))*vec3(1.,.95,.84);
    col+=uSpill*exp(-(q.x*q.x*.8+(q.y-.2)*(q.y-.2)*9.))*smoothstep(-.03,.12,q.y); }
  if(uWhite>.001) col=mix(col,room(vS),uWhite);
  gl_FragColor=vec4(col,1.); }`;

export const LENS_VERT = /* glsl */ `attribute vec2 extra; varying vec3 vN,vV; varying vec2 vUv,vEx;
void main(){ vUv=uv; vEx=extra; vec4 mv=modelViewMatrix*vec4(position,1.); vV=mv.xyz; vN=normalMatrix*normal; gl_Position=projectionMatrix*mv; }`;

export const LENS_FRAG = /* glsl */ `precision highp float; varying vec3 vN,vV; varying vec2 vUv,vEx;
uniform sampler2D uEtch; uniform float uWindow,uOpen,uWhite,uHover,uGlass,uFlat; uniform vec2 uCursor; uniform vec3 uCoatA,uCoatB,uCoatC,uTint; uniform vec4 uSee;
${WORLD}
${FROST}
vec3 coat(float x,float ndv){ float k=clamp(x*1.1-.05+(1.-ndv)*.5,0.,1.); return k<.5?mix(uCoatA,uCoatB,k*2.):mix(uCoatB,uCoatC,k*2.-1.); }
/* what a mirror finds in the white room: a long soft box overhead, a strip to one side, a pale floor */
vec3 boxes(vec3 r){ float top=smoothstep(.16,.3,r.y)*smoothstep(.8,.6,r.y)*smoothstep(.92,.7,abs(r.x+.08)); float strip=smoothstep(.075,.03,abs(r.x-.52-r.y*.28))*smoothstep(-.5,-.3,r.y)*smoothstep(.14,.04,r.y); float floor_=smoothstep(.05,-.8,r.y);
  return vec3(.36)+top*vec3(1.2)+strip*vec3(1.15,1.08,1.)+floor_*vec3(.42); }
/* and on the mountain: blue overhead, the bright band of the horizon, snow underneath */
vec3 skies(vec3 r){ vec3 c=mix(vec3(.5,.56,.74),mix(vec3(1.05,.8,.7),vec3(.26,.36,.6),smoothstep(.0,.55,r.y)),smoothstep(-.12,.04,r.y));
  return lin(mix(c,vec3(luma(c))*vec3(.9,.955,1.05),uFlat*.55)); }
void main(){
  vec2 sc=gl_FragCoord.xy/uRes; sc.y=1.-sc.y;
  vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n; vec3 v=normalize(-vV); float ndv=clamp(dot(n,v),0.,1.), fr=pow(1.-ndv,4.);
  vec3 col;
  if(vEx.x>1.5||!gl_FrontFacing){
    /* from behind: the base tint, looking out at the room */
    col=room(sc)*mix(vec3(1.),uTint,.82)*.96+fr*.25;
  } else if(vEx.x>.5){
    /* the polished edge */
    col=mix(mix(uCoatA,uCoatB,.45)*(1.1+1.6*ndv),vec3(.9,.93,1.)*(.5+ndv),uWindow*.7)+fr;
  } else {
    vec3 r=reflect(-v,n), ct=coat(vUv.x,ndv);
    vec2 dc=(vUv-uCursor)*vec2(1.84,1.1); float near=exp(-dot(dc,dc)/.09)*uHover, rim=smoothstep(.034,.004,vEx.y);
    if(uWindow>.5){
      /* on the mountain the lens is glass: the picture behind it, a little bent, a little paler, until it is opened */
      float nz=fbm(vUv*vec2(9.,5.4)+uTime*.05), tr=texture2D(uTrail,vUv).r;
      float open=smoothstep(.34,.56,tr+(nz-.5)*.3);
      float r0=length((vUv-vec2(.5,.66))*vec2(1.84,1.1)); open=max(open,smoothstep(.13,-.13,r0-uOpen*1.75+.27+(nz-.5)*.26));
      float d; vec2 f=film(sc-vec2(n.x,-n.y)*uGlass,d); vec3 p=pic(f);
      vec3 seen=lin(see(p,uSee)), behind=lin(mix(see(p,uSee),flatLight(p,d,sc),uFlat));
      vec3 mirror=ct*skies(r);
      float band=smoothstep(.22,.0,abs(r.x*.8-r.y*.4+.3))+.5*smoothstep(.06,.0,abs(r.x*.8-r.y*.4-.16));
      vec3 pane=mix(behind,vec3(luma(behind))+.03,.2)*1.12*mix(vec3(1.),uTint,.2)+mirror*(.1+.55*fr)+band*vec3(.05,.052,.06);
      col=mix(pane,seen+mirror*fr*.4,open);
      float wave=open*(1.-open)*4.; col+=mix(ct,vec3(1.),.6)*wave*.4;
      col+=texture2D(uEtch,vUv).r*mix(.34,.2,open);
      /* the rim is a line of light that follows the hand round */
      col+=mix(ct,vec3(1.),.8)*rim*(.2+.14*open+3.4*near)+near*.04;
      col=mix(col,room(sc),uWhite);
    } else {
      /* in the room it is a mirror, and the cold takes it where the hand rests */
      col=ct*boxes(r)*(1.+fr*.6);
      col+=texture2D(uEtch,vUv).r*.3;
      col+=mix(ct,vec3(1.),.65)*rim*(.3+1.6*near);
      vec4 ice=frost(vUv,n,v); col=col*(1.-ice.a)+ice.rgb;
      col=mix(col,room(sc),uWhite);
    }
  }
  gl_FragColor=vec4(col,1.); }`;

/** Frost on the frame and strap: the same map, reached from where the surface sits behind the lens. */
export const BODY_VERT_PARS = /* glsl */ `varying vec3 vFrost;`;
export const BODY_VERT = /* glsl */ `vFrost=vec3(asin(clamp(position.x/1.06,-1.,1.))*1.06/1.84+.5,position.y/1.1+.5,smoothstep(-.95,-.4,position.z));`;
export const BODY_FRAG_PARS = /* glsl */ `varying vec3 vFrost; uniform float uFrostK;
${NOISE}
${FROST}`;
export const BODY_FRAG = /* glsl */ `if(uFrostK>.001){ vec4 ice=frost(vFrost.xy,normal,normalize(vViewPosition))*vFrost.z*uFrostK; outgoingLight=outgoingLight*(1.-ice.a)+ice.rgb; }`;

/** Where the hand has been on the goggle. It spreads like breath on glass and dries from the edges. */
export const TRAIL = /* glsl */ `precision highp float; varying vec2 vUv; uniform sampler2D uPrev; uniform vec2 uFrom,uTo; uniform float uPaint,uGrow,uDry,uTime,uSize;
${NOISE}
void main(){ const vec2 M=vec2(1.84,1.1); float c=texture2D(uPrev,vUv).r, m=c;
  float r=uGrow*(.35+1.3*vn(vUv*vec2(12.,7.)+uTime*.3));
  for(int i=0;i<8;i++){ float a=float(i)*.7854; m=max(m,texture2D(uPrev,vUv+vec2(cos(a),sin(a))*r/M).r); }
  c=mix(c,m,.7)-uDry;
  vec2 p=vUv*M,a=uFrom*M,b=uTo*M,ab=b-a; float h=clamp(dot(p-a,ab)/max(dot(ab,ab),1e-6),0.,1.), d=length(p-a-ab*h);
  c=max(c,uPaint*smoothstep(uSize,uSize*.25,d));
  gl_FragColor=vec4(clamp(c,0.,1.),0.,0.,1.); }`;

/** Air over whatever has just been drawn: the quad sits at the back and only passes where something is in front of it. */
export const VEIL_VERT = /* glsl */ `varying vec2 vS; void main(){ vS=vec2(uv.x,1.-uv.y); gl_Position=vec4(position.xy,.99995,1.); }`;
export const VEIL = /* glsl */ `precision highp float; varying vec2 vS; uniform float uVeil,uAir;
${WORLD}
void main(){ vec3 c=room(vS); if(uAir>.5) c=lin(mix(vec3(.64,.69,.77),vec3(.74,.775,.83),smoothstep(.55,.15,vS.y))); gl_FragColor=vec4(c,uVeil); }`;

export const BLOOM_DOWN = /* glsl */ `precision highp float; varying vec2 vUv; uniform sampler2D uT; uniform vec2 uP; uniform float uFirst;
vec3 g(vec2 o){ vec3 c=min(texture2D(uT,vUv+o*uP).rgb,vec3(8.)); if(uFirst>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.9,1.7,l); } return c; }
void main(){ vec3 c=g(vec2(0.))*.25; c+=(g(vec2(-1,-1))+g(vec2(1,-1))+g(vec2(-1,1))+g(vec2(1,1)))*.125; c+=(g(vec2(-2,0))+g(vec2(2,0))+g(vec2(0,-2))+g(vec2(0,2)))*.0625; gl_FragColor=vec4(c,1.); }`;
export const BLOOM_UP = /* glsl */ `precision highp float; varying vec2 vUv; uniform sampler2D uT,uB; uniform vec2 uP;
void main(){ vec3 c=texture2D(uT,vUv).rgb*4.; c+=texture2D(uT,vUv+uP).rgb+texture2D(uT,vUv-uP).rgb+texture2D(uT,vUv+vec2(uP.x,-uP.y)).rgb+texture2D(uT,vUv+vec2(-uP.x,uP.y)).rgb;
  c+=(texture2D(uT,vUv+vec2(uP.x,0)).rgb+texture2D(uT,vUv-vec2(uP.x,0)).rgb+texture2D(uT,vUv+vec2(0,uP.y)).rgb+texture2D(uT,vUv-vec2(0,uP.y)).rgb)*2.; gl_FragColor=vec4(texture2D(uB,vUv).rgb+c/16.,1.); }`;
/** Glow, a soft shoulder so the white room stays white, and a little grain. */
export const FINISH = /* glsl */ `precision highp float; varying vec2 vUv; uniform sampler2D uT,uB; uniform float uTime,uGlow;
float h(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
void main(){ vec3 c=texture2D(uT,vUv).rgb+texture2D(uB,vUv).rgb*uGlow; c=max(c,0.);
  c=mix(c,1.-.3*exp(-(c-.7)/.3),step(.7,c)); c=pow(c,vec3(1./2.2));
  c+=(h(vec3(gl_FragCoord.xy,mod(uTime*24.,61.)))-.5)*.014; gl_FragColor=vec4(c,1.); }`;
