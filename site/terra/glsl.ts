export const quadVS = `#version 300 es
in vec2 p; out vec2 s; void main(){ s=vec2(p.x*.5+.5,.5-p.y*.5); gl_Position=vec4(p,0.,1.); }`;

const common = `#version 300 es
precision highp float;
uniform vec2 res; uniform float time; uniform float dawn; uniform float sun;
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+17.; a*=.5; } return s; }
/* First light. A front of sun crosses the page from the left; behind it day, ahead of it the hour before. */
float lit(vec2 s){ float e=dawn*1.75-.35; return 1.-smoothstep(e-.34,e+.16,s.x*.82+(s.y-.5)*.22+(fbm(s*3.)-.5)*.28); }
vec3 before(vec3 c){ float y=dot(c,vec3(.3,.55,.15)); return mix(c,vec3(y),.55)*vec3(.30,.33,.44)*(.35+.75*y); }
vec3 grain(vec3 c,vec2 f){ return c+(h21(f+fract(time)*61.)-.5)*.022; }
`;

export const sceneFS = common + `
in vec2 s; out vec4 o;
uniform sampler2D A,B,sky,wall; uniform float mixAB,strip,hasDepth,moving;
uniform vec4 cover; uniform vec2 par; uniform float push;
uniform vec3 water; uniform float night,fire,wallOn,walk,bright;
vec2 cuv(vec2 u){ return vec2(u.x,u.y*strip); }
float depth(vec2 u){ u=clamp(u,vec2(.004),vec2(.996)); return hasDepth<.5?.5:texture(A,vec2(u.x*.5,strip+u.y*(1.-strip))).r; }
vec2 flow(vec2 u){ u=clamp(u,vec2(.006),vec2(.994)); float y=strip+u.y*(1.-strip);
  vec2 e=(vec2(texture(A,vec2(.5+u.x*.25,y)).r,texture(A,vec2(.75+u.x*.25,y)).r)*255.-128.)/127.; e=sign(e)*max(abs(e)-.016,0.)/.984; return sign(e)*e*e*.07; }
/* Between two pictures: carry both along the motion and meet in the middle. */
vec3 pic(vec2 u){ vec2 f=vec2(0.); if(moving>.5&&mixAB>.002){ f=flow(u); f=flow(u-f*mixAB); }
  vec2 a=clamp(u-f*mixAB,vec2(.001),vec2(.999)),b=clamp(u+f*(1.-mixAB),vec2(.001),vec2(.999)); return mix(texture(A,cuv(a)).rgb,texture(B,cuv(b)).rgb,mixAB); }
float stars(vec2 q,float n,float lim){ vec2 g=q*n,i=floor(g),f=fract(g)-.5; float r=h21(i); if(r<lim) return 0.;
  vec2 j=(vec2(h21(i+7.),h21(i+13.))-.5)*.7; float m=pow(h21(i+3.),3.); float tw=.72+.28*sin(time*(1.+3.*h21(i+5.))+r*80.);
  return smoothstep(.06+.10*m,0.,length(f-j))*(.34+1.25*m)*tw; }
void main(){
  vec2 u=(s-.5)*cover.xy+cover.zw;
  vec2 c=vec2(.5,.56);
  u=c+(u-c)*(1.-push*.02);
  /* relief: near things answer the pointer more than far ones */
  vec2 v=u; for(int i=0;i<4;i++){ float d=depth(v); v=u+par*(d-.45)-(u-c)*push*.05*d; }
  /* still water is never quite still */
  float w=0.;
  if(water.x>.001){ float edge=min(v.x-(.385-(v.y-.645)*1.42),(.615+(v.y-.645)*1.5)-v.x); w=water.x*smoothstep(.0,.03,edge)*smoothstep(.66,.72,v.y); }
  if(water.y>.001) w=max(w,water.y*smoothstep(.70,.75,v.y));
  if(w>0.){ float z=1./(v.y-.60); vec2 k=vec2(v.x*z*7.,z*26.); float r=vn(k+vec2(time*.35,time*.9))+.5*vn(k*2.3-vec2(time*.5,-time*1.3))-.75; v.x+=r*.0042*w; v.y+=r*.0016*w; }
  if(fire>.001){ vec2 f=(v-vec2(.502,.775))/vec2(.045,.085); float m=fire*smoothstep(1.,.2,length(f)); v.x+=m*(fbm(vec2(v.x*60.,v.y*34.+time*3.4))-.5)*.011; v.y+=m*(fbm(vec2(v.x*52.+9.,v.y*30.+time*4.1))-.5)*.016; }
  vec3 col=pic(v);
  float y=dot(col,vec3(.3,.55,.15));
  /* words painted on the passage walls, carried by the camera */
  if(wallOn>.002){
    vec2 vp=vec2(.497,.695); vec2 d=vec2((v.x-vp.x)*1.7778,v.y-vp.y); float z=1./max(abs(d.x),.012);
    float Y=d.y*z, L=step(d.x,0.); float t0=-.74,t1=-.12; float ty=(Y-t0)/(t1-t0);
    float run=z-mix(1.35,1.5,L)+walk; float tx=run/(mix(10.4,10.6,L)*(t1-t0));
    if(L<.5) tx=1.-tx;
    if(ty>0.&&ty<1.&&tx>0.&&tx<1.){ float a=textureGrad(wall,vec2(tx,(ty+(1.-L))*.5),vec2(dFdx(tx),0.),vec2(0.,dFdy(ty)*.5)).r;
      a*=wallOn*smoothstep(16.,7.,z); col=mix(col,(col*1.1+vec3(.96,.84,.68)*(.16+y*1.25)),a*.92); y=dot(col,vec3(.3,.55,.15)); }
  }
  if(fire>.001){ float g=exp(-pow(length((u-vec2(.5,.84))*vec2(1.,1.9)),2.)*7.); col*=1.+fire*g*((vn(vec2(time*5.,3.))-.5)*.30+(vn(vec2(time*13.,9.))-.5)*.14); }
  if(night>.001){
    float m=texture(sky,clamp(v,0.,1.)).r*night; 
    if(m>.01){ vec2 q=(v-vec2(.62,-.12))*vec2(1.7778,1.); float th=time*.0035+night*.10; q=mat2(cos(th),-sin(th),sin(th),cos(th))*q;
      float hz=smoothstep(.56,.25,v.y); float st=stars(q,170.,.74)+stars(q+3.,95.,.86)*1.2+stars(q+9.,46.,.93)*1.5;
      float b=q.x*.80+q.y*.25+.02; float way=exp(-b*b*26.)*fbm(q*5.+4.)*fbm(q*13.); col+=m*hz*(vec3(.86,.90,1.)*st*.85+vec3(.46,.44,.58)*way*1.05+vec3(1.,.8,.62)*way*stars(q+21.,240.,.6)*.9); }
  }
  col=mix(before(col),col,lit(s))*bright;
  float vig=smoothstep(1.25,.35,length((s-.5)*vec2(1.,.9))); col*=mix(.74,1.,vig);
  o=vec4(grain(col,gl_FragCoord.xy),1.);
}`;

export const spriteVS = `#version 300 es
in vec2 p; uniform vec4 box; uniform vec4 uvr; uniform vec2 res; out vec2 t; out vec2 s; out vec2 q;
void main(){ q=p*.5+.5; q.y=1.-q.y; vec2 px=box.xy+q*box.zw; t=uvr.xy+q*uvr.zw; s=px/res; gl_Position=vec4(s.x*2.-1.,1.-s.y*2.,0.,1.); }`;

export const rockFS = common + `
in vec2 t,s,q; out vec4 o; uniform sampler2D tex; uniform float blur,shade,alpha,warm;
void main(){ vec4 c=blur<.05?texture(tex,t):textureLod(tex,t,blur);
  vec3 k=c.rgb*shade; k=mix(k,k*vec3(1.05,.93,.82),warm);
  k=mix(before(k),k,lit(s)); k*=mix(.36,1.,smoothstep(1.02,.62,s.y));
  o=vec4(grain(k,gl_FragCoord.xy),1.)*c.a*alpha; }`;

export const letterFS = common + `
in vec2 t,s,q; out vec4 o; uniform sampler2D tex,sky; uniform vec4 cover; uniform float useSky,night,alpha;
uniform vec3 ink; uniform float foot;
void main(){ float a=texture(tex,t).r; if(a<.003) discard;
  vec3 k=ink*mix(1.,.80,smoothstep(.45,1.1,q.y)*foot);
  k*=mix(vec3(1.),vec3(1.02,.97,.90),s.x*foot);
  float l=mix(lit(s),1.,useSky);
  if(useSky>.5){ vec2 u=(s-.5)*cover.xy+cover.zw; a*=texture(sky,u).r; k=mix(k,mix(vec3(.93,.90,.90),vec3(1.,.86,.70),smoothstep(.15,.5,s.y)),night); }
  a*=l*alpha; o=vec4(grain(k,gl_FragCoord.xy),1.)*a; }`;

export const dustVS = `#version 300 es
in vec4 d; uniform float time,run; uniform vec2 par,res; uniform float dpr; out float a; out vec2 sp;
void main(){ float z=d.z; vec2 p=d.xy; p.x=fract(p.x+time*(.004+.010*z)+sin(time*.2+d.w*40.)*.01); p.y=fract(p.y-time*.003*(1.+z)+sin(time*.31+d.w*70.)*.012-run*.35*z);
  vec2 c=(p-.5)*1.15+par*z*2.; c*=1.+.0*z; sp=c+.5; gl_Position=vec4(c.x*2.,-c.y*2.,0.,1.); gl_PointSize=(1.2+pow(z,5.)*13.)*dpr*res.y/dpr/900.; a=(.30+.70*pow(sin(time*.4+d.w*50.)*.5+.5,2.))*mix(.55,.11,pow(z,3.)); }`;
export const dustFS = `#version 300 es
precision highp float; in float a; in vec2 sp; out vec4 o; uniform vec3 tint; uniform float amt,dawn;
void main(){ float r=length(gl_PointCoord-.5); float m=smoothstep(.5,.0,r); float e=dawn*1.75-.35; float l=1.-smoothstep(e-.3,e+.1,sp.x*.82); o=vec4(tint*m*a*amt*l,0.); }`;
