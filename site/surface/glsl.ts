/* Light and materials. Everything is lit by one warm key, a soft room, and
   whatever comes through the tear (a rectangle of cold light). */

export const NOISE = /* glsl */ `
float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vn2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float vn3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm2(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn2(p); p=p*2.03+17.1; a*=.5; } return s; }
float fbm3(vec3 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn3(p); p=p*2.03+11.7; a*=.5; } return s; }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
`;

export const LIGHT = /* glsl */ `
uniform sampler2D uShadow; uniform mat4 uShadowM; uniform vec3 uKeyDir; uniform vec3 uKeyCol; uniform float uDay;
uniform float uTexel; uniform float uDepthSpan; uniform float uShadowSpan;
uniform vec3 uSlit[4]; uniform vec3 uSlitCol; uniform float uTime;
const float PI=3.14159265;
vec2 vogel(int i,int n,float r){ float a=float(i)*2.399963+r; return vec2(cos(a),sin(a))*sqrt((float(i)+.5)/float(n)); }
/* percentage-closer soft shadows; penumbra in scene units */
float shadow(vec3 p,vec3 n,float softness){
  vec4 q=uShadowM*vec4(p+n*.006,1.); vec3 c=q.xyz*.5+.5;
  if(dot(n,uKeyDir)<-.25) return 0.;
  if(c.x<0.||c.x>1.||c.y<0.||c.y>1.||c.z>1.) return 1.;
  float r=ign(gl_FragCoord.xy+5.588238*floor(mod(uTime*60.,64.)))*6.2831853, search=.11*softness/uShadowSpan, blk=0., cnt=0.;
  for(int i=0;i<9;i++){ float d=texture(uShadow,c.xy+vogel(i,9,r)*search).r; if(d<c.z-.0006){ blk+=d; cnt+=1.; } }
  if(cnt<.5) return 1.;
  float gap=(c.z-blk/cnt)*uDepthSpan, w=clamp(gap*.26*softness,.0035,.13)/uShadowSpan, s=0.;
  for(int i=0;i<14;i++) s+=step(c.z-.0007-w*.03,texture(uShadow,c.xy+vogel(i,14,r)*w).r);
  return s/14.;
}
/* diffuse light from the tear, as a polygon */
vec3 edgeF(vec3 a,vec3 b){ float c=clamp(dot(a,b),-.9999,.9999); float t=acos(c); return cross(a,b)*(t/max(sin(t),1e-4)); }
float slit(vec3 p,vec3 n){
  if(uSlitCol.b<.001) return 0.;
  vec3 a=normalize(uSlit[0]-p),b=normalize(uSlit[1]-p),c=normalize(uSlit[2]-p),d=normalize(uSlit[3]-p);
  vec3 F=(edgeF(a,b)+edgeF(b,c)+edgeF(c,d)+edgeF(d,a))/6.2831853;
  if(dot(F,a+b+c+d)<0.) F=-F;
  float f=length(F)+1e-5; float k=dot(F/f,n);
  return f*max(0.,(f*f+k)/(f+1.))*smoothstep(-.40,.45,k);
}
/* the room the statue stands in: tall soft window upper left, dim warm wall, low bounce */
vec3 room(vec3 d){
  float win=smoothstep(.20,.75,dot(d,normalize(vec3(-.62,.55,.55))));
  float strip=smoothstep(.10,.0,abs(d.x-.78)-.06)*smoothstep(-.3,.6,d.y)*smoothstep(-.2,.3,d.z);
  vec3 wall=mix(vec3(.30,.255,.205),vec3(.62,.58,.52),smoothstep(-.8,.9,d.y));
  return wall*.62+vec3(1.5,1.38,1.2)*win*win+vec3(.5,.52,.58)*strip;
}
vec3 ambient(vec3 n){
  vec3 up=vec3(.395,.385,.385), dn=vec3(.225,.180,.142);
  vec3 a=mix(dn,up,.5+.5*n.y); a*=mix(vec3(.62,.565,.51),vec3(1.08),.5+.5*dot(n,normalize(vec3(-.5,.35,.8))));
  return a;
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

export const DEPTH_HAND_VERT = /* glsl */ `
${SKIN}
void main(){ gl_Position=projectionMatrix*viewMatrix*modelMatrix*(skinM()*vec4(position,1.)); }`;
export const DEPTH_FRAG = `void main(){ gl_FragColor=vec4(1.); }`;

export const HAND_FRAG = /* glsl */ `
precision highp float;
${NOISE}
${LIGHT}
uniform sampler2D uNrm,uCrk,uMisc; uniform float uFront,uPulse; uniform vec3 uGlowA,uGlowB;
uniform vec3 uSheetCol; uniform float uFlash;
varying vec3 vW,vR,vN0; varying vec2 vUv; varying vec3 vA,vB,vC;
float ggx(float nh,float a){ float a2=a*a,d=nh*nh*(a2-1.)+1.; return a2/(PI*d*d); }
void main(){
  vec3 on=texture2D(uNrm,vUv).xyz*2.-1.;
  vec3 n=normalize(mat3(vA,vB,vC)*on), ng=normalize(vN0);
  vec3 crk=texture2D(uCrk,vUv).rgb; crk.r=smoothstep(.16,.95,crk.r); vec3 misc=texture2D(uMisc,vUv).rgb;
  float ao=misc.r, cav=misc.g, thin=1.-misc.b;
  vec3 v=normalize(cameraPosition-vW);
  // stone
  float cloud=fbm3(vR*7.+3.), fine=fbm3(vR*46.), vein=abs(fbm3(vR*vec3(5.,3.4,5.)+fbm3(vR*9.)*1.3)-.47);
  vec3 alb=mix(vec3(.63,.555,.455),vec3(.80,.75,.665),smoothstep(.25,.72,cloud));
  alb=mix(alb,vec3(.47,.42,.37),smoothstep(.045,.0,vein)*smoothstep(.35,.7,cloud)*.55);
  alb*=.86+.26*fine; float spk=vn3(vR*420.); alb*=1.-.16*smoothstep(.72,.95,spk); alb*=.95+.10*vn3(vR*190.);
  alb=mix(alb*vec3(.58,.46,.34),alb,smoothstep(.14,.62,cav+.10*(fine-.5)));          // patina in the folds
  alb=mix(alb,vec3(.90,.86,.785),smoothstep(.62,.98,cav)*.5);                          // handled high points
  alb=mix(alb,vec3(.88,.84,.77)*(.82+.3*fine),crk.b*.55);                              // bare plaster in chips
  alb*=mix(vec3(1.),vec3(.25,.175,.12),crk.r*.80);
  float rough=mix(.36,.62,smoothstep(.3,.8,fine))+crk.b*.25; rough=clamp(rough,.2,.95);
  ao=pow(ao,1.25); float occ=ao*(1.-.75*crk.r);
  // key with light travelling under the skin of the stone
  float sh=shadow(vW,ng,1.); vec3 L=uKeyDir; float nl=dot(n,L);
  vec3 wrap=vec3(.24,.15,.10); vec3 dif=clamp((vec3(nl)+wrap)/(1.+wrap),0.,1.); dif*=dif*.35+.65;
  vec3 sss=mix(vec3(sh),pow(vec3(sh),vec3(.62,.82,1.)),.8);
  vec3 col=alb*uKeyCol*.95*dif*sss*mix(1.,occ,.45);
  // room, and the sheet lying just under the hand
  vec3 multi=pow(vec3(occ),mix(vec3(1.),vec3(.78,.94,1.06),.9));
  col+=alb*ambient(n)*multi*uDay;
  float nearS=exp(-max(vW.z,0.)*2.2);
  col+=alb*uSheetCol*vec3(1.,.90,.76)*max(-n.z*.6+.35,0.)*.30*nearS*occ*uDay;
  // thin parts let the window through
  col+=alb*vec3(1.,.62,.36)*pow(max(dot(-n,L),0.),1.4)*thin*.16*uKeyCol*sh;
  // light from under the page
  float E=slit(vW,n), B=slit(vW,-n);
  col+=alb*uSlitCol*vec3(.72,.78,1.)*E*mix(1.,occ,.7)*.42+alb*uSlitCol*vec3(.62,.46,1.)*B*thin*.34;
  // polish
  vec3 h=normalize(L+v); float nv=max(dot(n,v),.02), f=.04+.96*pow(1.-nv,5.);
  float sp=ggx(max(dot(n,h),0.),rough*rough)*max(nl,0.);
  col+=uKeyCol*sp*(.04+.96*pow(1.-max(dot(h,v),0.),5.))*sh*.46*(1.-crk.r);
  vec3 r=reflect(-v,n); col+=room(r)*f*smoothstep(.05,.8,occ)*(1.-rough*.7)*.62*uDay;
  vec3 Rr=normalize(mix(n,r,.75)); col+=uSlitCol*slit(vW,Rr)*(f*1.6+.03)*occ;
  // the cracks: light climbs from the fingertips
  float t=crk.g*1.6, lit=smoothstep(uFront,uFront-.16,t);
  float live=.55+.45*sin(uTime*2.1-t*22.+vn3(vR*18.)*6.); float edge=exp(-pow((t-uFront)/.05,2.));
  vec3 gl=mix(uGlowA,uGlowB,smoothstep(.0,.8,t+.25*vn3(vR*9.)));
  col+=gl*pow(crk.r,1.35)*lit*(uPulse*(.5+live)*3.4+edge*3.2*step(.02,uFront))*(1.+uFlash);
  col+=gl*alb*smoothstep(.0,.6,crk.r)*lit*uPulse*.20;
  gl_FragColor=vec4(col,1.);
}`;

export const SHEET_VERT = /* glsl */ `
attribute vec2 rest; attribute vec2 edge; // edge.x = distance past the seam (+ is over the hole), edge.y = how open this row is
uniform float uAspect;
varying vec3 vW,vN; varying vec2 vRest,vEdge;
void main(){ vW=position; vN=normal; vRest=rest; vEdge=edge; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;

const SHEET_EDGE = /* glsl */ `
uniform sampler2D uTorn; uniform float uSide; uniform float uSeed;
varying vec2 vEdge,vRest;
const float STRIP=.17;
/* the photographed tear: rgb + coverage */
vec4 torn(out float k){
  k=smoothstep(.0,.012,vEdge.y);
  float u=vEdge.x/STRIP+.46, v=vRest.y/(STRIP*2.925)+(uSide>0.?.37:.0)+uSeed;
  v=abs(fract(v*.5)*2.-1.);
  vec4 t=texture2D(uTorn,vec2(clamp(u,.002,.998),v));
  t.a*=step(u,.995);
  if(u<.02) t.a=1.;
  return t;
}
float cover(out vec4 t,out float k){
  t=torn(k);
  float closed=step(vEdge.x,.0004);
  return mix(closed,t.a,k);
}
`;

export const SHEET_DEPTH_FRAG = /* glsl */ `
precision highp float;
${SHEET_EDGE}
void main(){ vec4 t; float k; if(cover(t,k)<.5) discard; gl_FragColor=vec4(1.); }`;

export const SHEET_FRAG = /* glsl */ `
precision highp float;
${NOISE}
${LIGHT}
${SHEET_EDGE}
uniform sampler2D uPaper,uPrint; uniform float uAspect,uScar; uniform vec2 uPrintPx; uniform vec4 uBlob[24];
uniform vec3 uSheetCol,uInk,uGlowA;
varying vec3 vW,vN;
void main(){
  vec4 T; float k; float a=cover(T,k); if(a<.02) discard;
  vec3 n=normalize(vN); bool back=!gl_FrontFacing; vec3 g=back?-n:n;
  vec3 pp=texture2D(uPaper,vRest*1.15).xyz, p2=texture2D(uPaper,vRest.yx*.43+.31).xyz;
  vec3 X=normalize(dFdx(vW)*dFdy(vRest.y)-dFdy(vW)*dFdx(vRest.y)); float flip=sign(dFdx(vRest.x)*dFdy(vRest.y)-dFdy(vRest.x)*dFdx(vRest.y)); X*=flip;
  X=normalize(X-g*dot(X,g)); vec3 Y=cross(g,X); if(back) Y=-Y;
  vec2 b=(pp.xy-.5)*.62+(p2.xy-.5)*.8;
  // letterpress: ink bites into the sheet
  vec2 uv=vec2(vRest.x/(2.*uAspect)+.5,vRest.y*.5+.5); vec2 px=1./uPrintPx;
  float ink=0.; float bite=0.; vec2 db=vec2(0.);
  if(!back&&uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.){
    ink=texture2D(uPrint,uv).r;
    float L0=1.6; vec2 q=px*2.2;
    float l=textureLod(uPrint,uv-vec2(q.x,0.),L0).r,r=textureLod(uPrint,uv+vec2(q.x,0.),L0).r,d=textureLod(uPrint,uv-vec2(0.,q.y),L0).r,u=textureLod(uPrint,uv+vec2(0.,q.y),L0).r;
    db=vec2(l-r,d-u)*-.62; bite=textureLod(uPrint,uv,3.).r;
  }
  vec3 nn=normalize(g+X*(b.x*1.+db.x)+Y*(b.y*1.+db.y));
  // stock
  float tone=vn2(vRest*1.7+4.)*.6+vn2(vRest*5.1+9.)*.4, spk=pp.z*.6+p2.z*.4;
  vec3 alb=uSheetCol*(.955+.07*tone)*(.90+.19*spk);
  if(back) alb*=vec3(.93,.91,.90);
  float inkA=ink*smoothstep(-.45,.15,spk-.30+.55*ink);
  alb=mix(alb,uInk*(.8+.5*spk),inkA*.985);
  alb*=1.-.05*bite*(1.-ink);
  // torn core
  float u=vEdge.x/STRIP+.46, core=smoothstep(.16,.30,u)*k;
  float lum=dot(T.rgb,vec3(.333));
  vec3 feather=mix(vec3(.80,.755,.69),vec3(1.04,1.02,.99),smoothstep(.2,.92,lum))*mix(.50,1.02,lum*lum);
  alb=mix(alb,feather,core); alb=mix(alb,alb*(.70+.36*lum),smoothstep(.02,.16,u)*(1.-core)*k*.6);
  // occlusion under the hands
  float occ=1.;
  for(int i=0;i<24;i++){ vec3 d=uBlob[i].xyz-vW; float l2=dot(d,d),r=uBlob[i].w; float f=r*r/(l2+r*r*.35)*clamp(dot(normalize(d),g)*.8+.35,0.,1.); occ*=1.-min(f*.40,.62); }
  float sh=shadow(vW,g,1.); float nl=dot(nn,uKeyDir); float facing=dot(g,uKeyDir);
  vec3 wrap=vec3(.14,.10,.07);
  vec3 col=alb*uKeyCol*clamp((vec3(nl)+wrap)/(1.+wrap),0.,1.)*pow(vec3(sh),vec3(.90,.98,1.04));
  col+=alb*uKeyCol*vec3(.85,.66,.46)*max(-facing,0.)*.28*(1.-inkA)*sh;       // light through the sheet
  col+=alb*ambient(nn)*1.12*mix(vec3(.60,.50,.42)*occ,vec3(1.),occ)*uDay;
  // light of the other side: on the face, and glowing through the thin edge
  float E=slit(vW,nn), B=slit(vW,-g); float thinE=mix(.05,.26,smoothstep(-.12,.5,u)*k);
  col+=alb*uSlitCol*E*.6+uSlitCol*alb*vec3(.72,.60,1.)*B*thinE*(1.-inkA*.9);
  col+=uSlitCol*core*k*smoothstep(.35,.95,u)*.022*(.2+lum);
  // where it healed
  float sc=uScar*exp(-pow(vEdge.x/.0030,2.))*(1.-k); col+=uGlowA*sc*(1.1+.5*sin(uTime*3.+vRest.y*30.)); 
  gl_FragColor=vec4(col,a);
}`;
