/** Shared GLSL: noise, the Bayer screen, and the sculpture's light. */

export const NOISE = /* glsl */ `
float hash12(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float hash13(vec3 p3){ p3=fract(p3*.1031); p3+=dot(p3,p3.zyx+31.32); return fract((p3.x+p3.y)*p3.z); }
vec3 hash32(vec2 p){ vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); p3+=dot(p3,p3.yxz+33.33); return fract((p3.xxy+p3.yzz)*p3.zyx); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x),mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
// divergence-free swirl: cheap curl of layered sines
vec3 swirl(vec3 p,float t){
  vec3 q=p+.35*vec3(sin(p.y*1.7+t),sin(p.z*1.9-t*.8),sin(p.x*1.5+t*.6));
  return vec3(
    cos(q.y*2.1+t*.7)*1.1-sin(q.z*1.7-t*.5),
    cos(q.z*2.3-t*.6)*1.1-sin(q.x*1.9+t*.4),
    cos(q.x*2.0+t*.5)*1.1-sin(q.y*1.8-t*.7));
}
`;

export const BAYER = /* glsl */ `
float bayer2(vec2 a){ a=floor(a); return fract(a.x*.5+a.y*a.y*.75); }
float bayer4(vec2 a){ return bayer2(.5*a)*.25+bayer2(a); }
float bayer8(vec2 a){ return bayer4(.5*a)*.25+bayer2(a); }
`;

/** Four printing inks. Everything on screen is one of these, never a blend. */
export const INKS = /* glsl */ `
const vec3 SUMI  = vec3(.055,.047,.043);
const vec3 SHU   = vec3(.835,.153,.071);
const vec3 IVORY = vec3(.929,.878,.788);
const vec3 BRONZE= vec3(.725,.522,.255);
// tone: x = ivory light, y = vermilion weight, z = bronze weight, w = rim (vermilion light)
vec3 pickInk(vec4 k,float t,float t2){
  if(t<k.x){
    if(t2<k.z) return BRONZE;
    if(t2<k.z+k.y) return SHU;
    return IVORY;
  }
  if(fract(t+.5)<k.w) return SHU;
  return SUMI;
}
`;

export const LIGHT = /* glsl */ `
uniform sampler2D uShadow; uniform mat4 uShadowMat; uniform float uSunPow; uniform vec3 uKeyDir; uniform vec2 uSink;
float shadowAt(vec3 wp,vec3 N){
  vec4 s=uShadowMat*vec4(wp+N*.012,1.); s.xyz=s.xyz*.5+.5;
  if(s.x<0.||s.x>1.||s.y<0.||s.y>1.) return 1.;
  float sum=0.; vec2 px=vec2(1./1024.);
  for(int x=0;x<2;x++)for(int y=0;y<2;y++){
    float d=texture2D(uShadow,s.xy+(vec2(x,y)-.5)*1.6*px).r; sum+=step(s.z-.0035,d); }
  return sum*.25;
}
// returns ink tone (see INKS)
vec4 sculptTone(vec3 N,vec3 V,vec3 wp,vec3 alb,float ao,float rough){
  float ly=wp.y;
  float lum=dot(alb,vec3(.299,.587,.114));
  float mx=max(alb.r,max(alb.g,alb.b)), mn=min(alb.r,min(alb.g,alb.b));
  float sat=(mx-mn)/max(mx,.02);
  float hue=(alb.g-alb.b)/max(mx-mn,.004);           // 0 = red, 1 = yellow
  float red=smoothstep(.22,.40,sat)*(1.-smoothstep(.36,.56,hue))*smoothstep(.07,.2,mx);
  float brz=smoothstep(.34,.52,sat)*smoothstep(.38,.52,hue)*smoothstep(.16,.32,mx);
  float sh=shadowAt(wp,N);
  float key=max(dot(N,uKeyDir),0.)*sh;
  vec3 H=normalize(uKeyDir+V);
  float spec=pow(max(dot(N,H),0.),mix(34.,12.,rough))*sh*mix(.75,.3,rough);
  float fill=max(dot(N,normalize(vec3(.85,.15,.45))),0.);
  float top=.5+.5*N.y;
  float a=ao*ao;
  float detail=mix(.40,1.55,smoothstep(.05,.46,lum));  // worn edges and chips in the carving catch more light
  float L=(key*1.05+fill*.20+top*.08+.20*max(N.z,0.)*smoothstep(.2,.9,ao))*detail*mix(.35,1.,a)+spec*a;
  L*=mix(.25,1.,ao);
  L=L/(1.+L*.28);
  L=pow(max(L,0.),1.6)*1.04;
  L*=smoothstep(uSink.x,uSink.y,ly);   // the shoulders sink into the ink
  float fres=pow(1.-max(dot(N,V),0.),2.2);
  float back=max(dot(N,normalize(vec3(-.1,.25,-1.))),0.);
  float rim=fres*(.30+1.1*back)*ao*uSunPow*smoothstep(uSink.x,uSink.y,ly);
  float sink=smoothstep(uSink.x,uSink.y,ly);
  L=clamp(L+(red*(.16+.22*key)*ao+brz*(.16+.30*key+spec*.5)*ao)*sink,0.,1.);
  brz*=1.-.8*smoothstep(.45,.95,spec+key*.25);
  return vec4(L,clamp(red,0.,1.)*(1.-brz),clamp(brz,0.,1.)*.95,clamp(rim*.9,0.,.85));
}
`;
