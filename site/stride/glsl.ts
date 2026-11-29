export const VERTEX_PARS = /* glsl */ `
attribute vec2 part; varying vec2 vPart, vTex; varying vec3 vObj, vObjN, vWp;
uniform float uOff[6]; uniform float uFan, uSquash, uRoll;
vec3 strike(vec3 p){
  // the foam between ground and foot gives way; everything above rides down with it
  float load=uSquash*(1.+.35*(uRoll*-p.x*2.)); float h=clamp(p.y+.2534,0.,.21), t=h/.21;
  float give=t*t*(3.-2.*t); p.y-=load*.085*give;
  float b=sin(3.14159*clamp((p.y+.235)/.2,0.,1.)); p.xz*=1.+load*.055*b*vec2(.45,1.);
  return p;
}`;
export const VERTEX_BEGIN = /* glsl */ `
vPart=part; vTex=uv; vObj=position; vObjN=normal.xyz;
int li=int(part.x+.5); transformed=strike(transformed);
transformed.y+=uOff[li]; { float a=uFan*(part.x-2.5); float cs=cos(a), sn=sin(a); transformed.xz=mat2(cs,-sn,sn,cs)*transformed.xz; }
vWp=(modelMatrix*vec4(transformed,1.)).xyz;`;

/** Turns the baked maps into materials: which surface is this, what colour, how rough, how metallic, does it answer the lamp. */
export const MATERIAL_PARS = /* glsl */ `
varying vec2 vPart, vTex; varying vec3 vObj, vObjN, vWp;
uniform mat3 normalMatrix; uniform sampler2D uNrm, uMix; uniform float uTime, uFilm, uRough, uMetal, uHot, uIso, uLit, uLampOn, uDawn;
uniform vec3 uBody, uRib, uFoam, uLow, uSole, uAcc, uLamp, uLampCol;
float gRough, gMetal, gAO, gRetro, gFabric, gKnit, gGlow; vec3 gObjN, gMixS;
vec3 spectrum(float t){ return .5+.5*cos(6.28318*(t+vec3(.0,.33,.67))); }
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.yzx+33.33); return fract((p.x+p.y)*p.z); }
float n31(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float line(float x, float w){ float f=abs(fract(x)-.5); float a=fwidth(x); return 1.-smoothstep(w,w+a*1.2,.5-f); }`;

export const MATERIAL_FRAG = /* glsl */ `
{
  float L=vPart.x, K=vPart.y; vec3 p=vObj; vec3 mx=texture2D(uMix,vTex).rgb; gMixS=mx; gAO=1.; gRetro=0.; gFabric=0.; gKnit=0.; gRough=.6; gMetal=0.; gGlow=0.;
  vec3 c=uBody; float det=clamp(mx.r*2.,.35,1.6);
  if(K<.5){
    gAO=pow(mx.g,.85);
    if(L<.5){
      float m=smoothstep(.12,.88,mx.b);
      float cl=p.x<-.22?mix(.10,.085,smoothstep(-.36,-.22,p.x)):mix(.085,.150,smoothstep(-.22,.03,p.x));
      float knit=smoothstep(cl-.004,cl+.004,p.y)*(1.-smoothstep(.0,.03,p.x));
      float loop=knit*step(p.x,-.36)*smoothstep(.4,.6,m);
      float bump=smoothstep(-.005,.005,(-.147+.69*(p.x-.265))-p.y)*step(.24,p.x)*smoothstep(.15,.5,m);
      gKnit=knit*(1.-loop); gFabric=(1.-m)*(1.-knit);
      vec3 fab=uBody*mix(1.,det,.75); vec3 kn=mix(uBody,uRib,.35)*det;
      c=mix(fab,uRib,m*(1.-knit)); c=mix(c,kn,gKnit); c=mix(c,uAcc,loop); c=mix(c,uSole*1.4,bump);
      gRough=mix(uRough,.34,m); gRough=mix(gRough,.86,gKnit); gRough=mix(gRough,.55,bump); gRough=mix(gRough,.7,loop);
      gMetal=uMetal*gFabric+uMetal*.35*m*(1.-knit)*(1.-bump);
      gRetro=smoothstep(.42,.80,m)*(1.-knit)*(1.-bump); float tongue=smoothstep(0.,.018,p.y-(.052-.36*p.x))*smoothstep(-.17,-.12,p.x)*(1.-smoothstep(.26,.31,p.x)); gRetro*=1.-.88*tongue; gRetro=max(gRetro,loop*.5);
    } else if(L<4.5){
      float lo=step(3.,L); c=mix(uFoam,uLow,lo);
      c=mix(c,uLow,(1.-lo)*smoothstep(.1,-.5,p.x)*.35);
      float dark=smoothstep(.5,.8,mx.b)*smoothstep(.40,.44,p.x); c=mix(c,uSole*1.4,dark);
      gRough=.4+.1*n31(p*260.); gMetal=uFilm*.25; c*=mix(1.,det,.12);
    } else { c=uSole*mix(1.,det,.5); gRough=.62; gAO=mix(1.,gAO,.8); }
  } else if(K<1.5){ float lo=step(3.,L); c=mix(uFoam,mix(uLow,uFoam,.22),lo); float cell=n31(p*340.)*.5+n31(p*760.)*.5; c*=.78+.26*cell; float e=smoothstep(.0,.085,.165*(1.-.45*smoothstep(.2,.5,abs(p.x)))-abs(p.z-.034*pow(clamp((p.x-.02)/.47,0.,1.),2.))); float gr=line(n31(vec3(p.xz*8.,3.))*9.+p.x*3.,.07); c*=1.-.30*gr*e; gRough=.88; gAO=mix(.55,.95,e); }
  else if(K<2.5){ c=uBody*.4+.02; float st=line(p.x*90.,.12)+line(p.z*90.,.12); c*=1.+.25*st; gRough=.9; }
  else if(K<3.5){
    // sockliner: perforations, heel print in contour lines
    c=uAcc*.82; float d=length(p.xz-vec2(-.27,0.)); float r=line(d*46.+.6*n31(vec3(p.xz*14.,1.)),.16)*step(d,.135); c=mix(c,c*.32,r);
    vec2 g=p.xz*44.; g.x+=.5*mod(floor(g.y),2.); float h=length(fract(g)-.5); float on=step(-.02,p.x)*step(p.x,.34)*step(abs(p.z-.02),.085); c=mix(c,c*.12,on*(1.-smoothstep(.15,.22,h))); c*=.9+.16*n31(p*420.); gRough=.88;
  } else if(K<4.5){
    // carbon twill
    vec2 w=p.xz*150.; vec2 id=floor(w); float tw=step(2.,mod(id.x+id.y,4.)); float th=sin((tw>.5?w.x:w.y)*3.14159); c=mix(vec3(.012),vec3(.034),tw)*(.75+.35*abs(th)); c+=uLow*.05*tw; gRough=mix(.24,.36,tw); gMetal=.35; 
    float edge=smoothstep(.0,.6,1.-abs(normalize(vObjN).y)); c=mix(c,vec3(.02),edge);
  } else { c=uSole*2.2; float gr=line(p.x*26.+abs(p.z)*14.,.05); c*=(.85+.3*n31(p*300.))*(1.+.5*gr); gRough=.7; }
  diffuseColor.rgb=c;
}`;
export const MATERIAL_ROUGH = 'float roughnessFactor = clamp(gRough,.08,1.);';
export const MATERIAL_NORMAL = /* glsl */ `
vec3 gn=normalize(vObjN); vec3 tn=texture2D(uNrm,vTex).xyz*2.-1.; bool baked=vPart.y<.5;
gObjN = baked && dot(tn,gn)>-.25 ? normalize(tn) : gn;
if(baked && gFabric>.02){ // ripstop, laid over the last from the side
  vec3 an=abs(gn); vec2 q=an.y>an.z?vObj.xz:vObj.xy; vec2 w=q*62.; float ax=fwidth(w.x)+fwidth(w.y); float k=gFabric*(1.-smoothstep(.25,.8,ax));
  vec2 d=vec2(cos(6.28318*w.x),cos(6.28318*w.y))*exp(-18.*pow(abs(fract(w)-.5),vec2(2.))); vec2 f=sin(6.28318*w*7.)*.25; d=d*.9+f*(1.-smoothstep(.08,.22,ax));
  gObjN=normalize(gObjN+k*.10*(an.y>an.z?vec3(d.x,0.,d.y):vec3(d.x,d.y,0.)));
}
vec3 normal=normalize(normalMatrix*gObjN); float faceDirection=gl_FrontFacing?1.:-1.; if(!baked) normal*=sign(dot(normal,normalize(vViewPosition)))>=0.||gl_FrontFacing?1.:-1.;
vec3 nonPerturbedNormal=normal;
{ // nacre: the colour of the film turns with the angle
  vec3 sn=normalize(normalMatrix*mix(gn,gObjN,.35)); float nv=clamp(abs(dot(sn,normalize(vViewPosition))),0.,1.); float th=nv*.95+vObj.x*.55+vObj.y*.5+.12*n31(vObj*7.)+uTime*.012;
  float k1=.5+.5*cos(6.28318*(th+.05)), k2=.5+.5*cos(6.28318*(th*1.5+.42)), k3=pow(1.-nv,2.6);
  vec3 film=mix(vec3(.035,.05,.50),vec3(.30,.05,.58),k1); film=mix(film,vec3(.01,.36,.52),k2*k2*.75); film=mix(film,vec3(1.,.27,.05),clamp(k3*.95+pow(k1*(1.-k2),4.)*.35,0.,1.));
  float fm=uFilm*(gFabric+gRetro*.35+(vPart.y<.5&&vPart.x>.5&&vPart.x<4.5?.35:0.)); diffuseColor.rgb=mix(diffuseColor.rgb,film*(.30+.7*diffuseColor.rgb)+diffuseColor.rgb*.15,clamp(fm,0.,1.)*.9);
}`;
export const MATERIAL_RETRO = /* glsl */ `
{
  reflectedLight.directDiffuse*=mix(1.,gAO,.7); reflectedLight.indirectDiffuse*=gAO; reflectedLight.indirectSpecular*=mix(gAO*gAO,1.,.12); reflectedLight.directSpecular*=gAO;
  // headlamp: a soft cone along the cursor. Beaded ribs send it straight back.
  vec3 V=normalize(cameraPosition-vWp), Lm=normalize(uLamp-vWp); vec3 nW=inverseTransformDirection(normal,viewMatrix);
  float r=length(vWp.xy-uLamp.xy); float cone=exp(-r*r*7.5)*uLampOn; float core=exp(-r*r*30.)*uLampOn; float nl=max(dot(nW,Lm),0.); vec3 H=normalize(Lm+V); float nh=max(dot(nW,H),0.);
  float a=mix(220.,10.,gRough); vec3 f0=mix(vec3(.04),diffuseColor.rgb,gMetal);
  reflectedLight.directDiffuse+=diffuseColor.rgb*uLampCol*nl*cone*gAO*(1.-gMetal*.6)*1.25;
  reflectedLight.directSpecular+=f0*uLampCol*pow(nh,a)*(a+8.)*.018*cone*gAO*nl;
  float back=pow(max(dot(V,Lm),0.),14.)*smoothstep(-.1,.55,dot(nW,V)); vec3 bead=mix(vec3(1.),spectrum(r*1.7-.08+.16*dot(nW,V)),.62);
  float spark=.72+.55*smoothstep(.45,.95,n31(vObj*1500.));
  totalEmissiveRadiance+=gRetro*back*bead*uLampCol*spark*(cone*.75+core*1.0)*(1.-uDawn*.75);
  // layers: the one being named stays lit, the rest fall back
  float on=uHot<0.?1.:1.-smoothstep(.3,.7,abs(vPart.x-uHot)); float k=mix(1.,mix(.36,1.15,on),uIso)*uLit;
  reflectedLight.directDiffuse*=k; reflectedLight.indirectDiffuse*=k; reflectedLight.directSpecular*=k; reflectedLight.indirectSpecular*=k; totalEmissiveRadiance*=mix(1.,k,.6);
}`;

export const QUAD = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';

/** Tileable terrain: height and slope, made once. */
export const TERRAIN = /* glsl */ `precision highp float; varying vec2 vUv;
vec2 hs(vec2 p){ p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))); return fract(sin(p)*43758.5453)*2.-1.; }
float pn(vec2 p, float per){ vec2 i=floor(p), f=fract(p), u=f*f*f*(f*(f*6.-15.)+10.);
  #define G(o) dot(hs(mod(i+o,per)),f-o)
  return mix(mix(G(vec2(0,0)),G(vec2(1,0)),u.x),mix(G(vec2(0,1)),G(vec2(1,1)),u.x),u.y); }
float H(vec2 p){ vec2 w=vec2(pn(p*3.+7.,3.),pn(p*3.+19.,3.))*.16; p+=w; float h=0., a=.5, f=3.; for(int i=0;i<4;i++){ h+=a*pn(p*f+float(i)*13.7,f); a*=.42; f*=2.; } return h; }
void main(){ float e=1./1024.; float h=H(vUv); gl_FragColor=vec4(h,(H(vUv+vec2(e,0))-h)/e,(H(vUv+vec2(0,e))-h)/e,1.); }`;

export const GROUND = /* glsl */ `precision highp float; varying vec2 vUv;
uniform sampler2D uT, uWord, uShade; uniform vec2 uRes, uLamp; uniform float uTime, uPan, uLampOn, uDawn, uIn, uTintK, uShadeK; uniform vec3 uTint; uniform vec4 uBox[2]; uniform vec4 uHit[4];
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 spectrum(float t){ return .5+.5*cos(6.28318*(t+vec3(0.,.33,.67))); }
void main(){
  vec2 px=vUv*uRes; float vh=uRes.y; vec2 p=vec2(px.x-.5*uRes.x,px.y)/vh; vec2 m=(p+vec2(0.,-uPan))*.62;
  vec4 t=texture2D(uT,m+vec2(.31,.12)), t2=texture2D(uT,m*.37+.5); float h=t.x*.62+t2.x*1.2; vec2 g=t.yz*.62+t2.yz*.444;
  // the name is a landform: contour lines climb the sides of the letters
  float plateau=0., rim=0.;
  for(int i=0;i<2;i++){ vec4 b=uBox[i]; vec2 q=(px-b.xy)/b.zw; if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.){ float d=texture2D(uWord,q).r; float s=smoothstep(.34,.60,d); float dx=texture2D(uWord,q+vec2(4./2048.,0.)).r-d, dy=texture2D(uWord,q+vec2(0.,4./640.)).r-d; plateau=max(plateau,s); h=mix(h,h*.35+.42,s)+.10*smoothstep(.0,.32,d)*(1.-s); g=mix(g,g*.35,s)+vec2(dx,dy)*26.*(1.-abs(s*2.-1.)); rim=max(rim,1.-smoothstep(.0,.022,abs(d-.5))); } }
  float ring=0.; for(int i=0;i<4;i++){ vec4 k=uHit[i]; float a=uTime-k.z; if(a<0.||a>3.2||k.w<=0.) continue; vec2 d=p-k.xy; float r=length(d), f=r-a*.95; float w=exp(-f*f*70.)*exp(-a*1.5)*k.w; h+=.11*w*sin(f*30.); ring+=w; g+=normalize(d+1e-4)*w*1.6; }
  float N=27., v=h*N; float fw=max(length(vec2(dFdx(v),dFdy(v))),1e-4); float idx=abs(fract(v)-.5); float ln=1.-smoothstep(.0,1.,(.5-idx)/fw-.35); float maj=1.-smoothstep(0.,1.,(.5-abs(fract(v/5.)-.5))*5./fw-.75);
  ln*=smoothstep(1.1,.35,fw); 
  vec2 lp=uLamp/vh; vec2 dl=p-vec2(lp.x-.5*uRes.x/vh,lp.y); float r=length(dl);
  float cone=exp(-r*r*7.5)*uLampOn, core=exp(-r*r*30.)*uLampOn;
  vec3 n=normalize(vec3(-g*.34,1.)); vec3 L=normalize(vec3(-dl,.42)); float lam=max(dot(n,L),0.); float grain=.82+.36*h21(floor(px*.75));
  float shade=1.; { vec2 off=(px-uLamp)*.07; vec2 q=(px-off)/uRes; float s=textureLod(uShade,q,3.5).r*.5+textureLod(uShade,q,5.).r*.5; shade=1.-uShadeK*smoothstep(.02,.75,s)*.85; }
  vec3 rock=vec3(.028,.033,.038); vec3 moon=normalize(vec3(-.55,.6,.5)); float ml=max(dot(n,moon),0.);
  vec3 c=rock*(.10+.26*ml)*vec3(.75,.92,1.25);
  vec3 warm=vec3(1.,.86,.66);
  c+=rock*warm*lam*(cone*1.1+core*.75)*grain*shade*mix(1.,.45,plateau);
  vec3 tint=mix(vec3(1.),uTint,uTintK);
  c+=tint*(ln*.012+maj*.022)*(1.-.5*plateau)*mix(1.,1.5,uTintK); c+=rock*uTint*uTintK*.25;
  vec3 bead=mix(vec3(1.),spectrum(r*1.5-.1),.42); c+=(ln*.55+maj*1.0)*bead*warm*(cone*.20+core*.62)*shade*(1.-.35*plateau); c+=rim*bead*warm*(cone*.20+core*.28)*shade; c+=rim*tint*.02;
  c+=(ln*.5+maj)*ring*vec3(1.,.82,.6)*.9*shade;
  // first light, only at the end of the climb
  if(uDawn>0.){ float y=vUv.y; vec3 sky=mix(vec3(.62,.21,.07),vec3(.14,.10,.17),smoothstep(0.,.62,y)); sky=mix(sky,vec3(.03,.045,.085),smoothstep(.45,1.,y)); float sun=max(dot(n,normalize(vec3(.25,-.75,.35))),0.); c+=uDawn*(sky*(.20+.85*sun*sun)*.62+(ln*.03+maj*.06)*vec3(1.,.55,.3)*(1.-y*.6)); }
  c*=mix(.0,1.,smoothstep(0.,1.,uIn*1.7-length(p-vec2(0.,.5))*.7)); 
  gl_FragColor=vec4(c,1.);
}`;
