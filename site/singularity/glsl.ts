/** Every fragment shader. Lengths in the hole are in Schwarzschild radii; in the tunnel, the wall is about 1.25 from the middle. */
export const BASE = `in vec2 uv;out vec4 o;uniform vec2 uRes;uniform float uTime;
#define PI 3.14159265
#define TAU 6.2831853
const vec3 BONE=vec3(.915,.894,.842),TEAL=vec3(.22,.74,.86),CORAL=vec3(1.,.36,.2);
float h1(vec2 p){uvec2 q=uvec2(ivec2(floor(p*8.)))*uvec2(1597334673u,3812015801u);uint n=(q.x^q.y)*1597334673u;n^=n>>15;n*=2246822519u;return float(n>>8)*(1./16777216.);}
vec2 h2(vec2 p){float n=h1(p);return vec2(n,h1(p+n+7.1));}
/* Points with a sharp core. d is the size of a cell. */
float stars(vec2 p,float dens){vec2 c=floor(p),f=fract(p)-.5;vec2 r=h2(c);float m=h1(c+3.7);if(m>dens)return 0.;vec2 q=f-(r-.5)*.8;float d=length(q);return smoothstep(.05,.0,d)*pow(h1(c+9.1),3.)*1.8+smoothstep(.16,.0,d)*.05;}
/* Anything pulled out long enough is only threads. */
float threads(sampler2D t,float x){float a=textureLod(t,vec2(x*.23,.5),0.).r,b=textureLod(t,vec2(x*1.9,.2),0.).r,c=textureLod(t,vec2(x*8.7,.8),0.).r;return smoothstep(.5,.95,b*.62+c*.48)*(.12+.88*smoothstep(.32,.75,a));}`;

/**
 * A black hole, one ray per pixel. In the plane that holds the ray and the hole, light obeys u'' = -u + 3/2 u² (u = 1/r),
 * so each ray is sixty steps of that, and where it crosses the disc is known beforehand as an angle.
 */
export const HOLE = `${BASE}
uniform vec2 uC;uniform float uView,uIncl,uRoll,uPull,uMono,uGain,uIn,uOut,uScriptK,uTitleA,uStar,uLens,uFade;uniform sampler2D tScript,tNoise,tTitle;
vec4 disc(float r,float th,float g){
  float om=.62*pow(3./r,1.5),lr=log(r);vec2 acc=vec2(0.);float streak=0.;
  for(int k=0;k<2;k++){
    float f=fract(uTime/26.+.5*float(k)),w=1.-abs(2.*f-1.),t=(f-.5)*26.,a=(th+om*t*.36+uTime*.02)/TAU+float(k)*.37;
    vec2 q=vec2(a*uScriptK,lr*uScriptK/TAU*1.7778);
    acc+=w*vec2(textureGrad(tScript,q,dFdx(lr)*vec2(0.,.0)+vec2(fwidth(r)/r*.12,0.),vec2(0.,fwidth(lr)*uScriptK/TAU*1.)).r,0.);
    float n=texture(tNoise,vec2(a*3.,lr*2.3)).r*.6+texture(tNoise,vec2(a*7.,lr*9.)).r*.5;streak+=w*smoothstep(.42,.95,n);
  }
  float x=(r-uIn)/(uOut-uIn),edge=smoothstep(0.,.045,x)*(1.-smoothstep(.45,1.,x));
  float emit=pow(uIn/r,1.45);
  float body=(streak*1.15+.1)*emit*1.7+acc.x*(.42+.9*emit)*1.5;
  float b=g*g*g;
  vec3 tint=g>1.?mix(BONE,TEAL,clamp((g-1.)*2.4,0.,.92)):mix(BONE,CORAL,clamp((1.-g)*2.2,0.,.92));
  tint=mix(tint,vec3(1.),smoothstep(.9,2.6,body*b)*.75);tint=mix(tint,BONE,uMono);
  return vec4(tint*body*b*edge*uGain,clamp((streak*.75+.22)*emit*1.6+acc.x*.7,0.,1.)*edge);
}
void main(){
  vec2 p=(uv*uRes-uC)/(uRes.y*.5);float cr=cos(uRoll),sr=sin(uRoll);vec2 bv=p*uView;vec2 bq=vec2(cr*bv.x+sr*bv.y,-sr*bv.x+cr*bv.y);
  float b=max(length(bq),1e-4);vec2 bh=bq/b,bo=bv/b;
  vec3 n=vec3(0.,cos(uIncl),sin(uIncl));vec3 e1=vec3(1.,0.,0.),e2=cross(n,e1);
  float bn=bh.y*n.y;float ph=atan(-n.z,bn);if(ph<0.)ph+=PI;if(ph<=0.)ph+=PI;
  float u=0.,v=1./b,phi=0.,h=.085,next=ph;int hit=0;vec3 col=vec3(0.);float alpha=0.;bool fell=false;float big=b>14.?1.:0.;
  for(int i=0;i<STEPS;i++){
    float a=-u+1.5*u*u,u1=u+h*v+.5*h*h*a,a1=-u1+1.5*u1*u1,v1=v+.5*h*(a+a1);
    if(phi+h>=next){
      float t=(next-phi)/h,uc=mix(u,u1,t);
      if(uc>0.){float r=1./uc;if(r>uIn&&r<uOut){
        float c=cos(next),s=sin(next);vec3 er=vec3(bh*s,c),ep=vec3(bh*c,-s),x=er*r;float vc=mix(v,v1,t);
        vec3 k=normalize(-(ep*uc-er*vc));float beta=min(sqrt(.5/max(r-1.,.2)),.62);vec3 tg=normalize(cross(n,er));
        float g=sqrt(max(1.-1.5/r,.02))/(1.-beta*dot(tg,k))*1.06;
        float th=atan(dot(x,e2),dot(x,e1));vec4 d=disc(r,th,g);
        col+=(1.-alpha)*d.rgb;alpha+=(1.-alpha)*d.a;}}
      next+=PI;hit++;
    }
    u=u1;v=v1;phi+=h;
    if(u>1.){fell=true;break;}
    if(u<0.){phi-=u/v;break;}
  }
  if(!fell&&u>.02&&b<2.7)fell=true;
  /* What is behind: the title, and stars. */
  if(!fell){
    float al=phi-PI;vec2 pos;float ok=1.;
    if(al>1.35)ok=0.;
    float D=uLens*(1.-smoothstep(4.5,13.,b));
    float s=b-D*tan(min(al,1.35));pos=bo*s;
    float pl=uPull;float rr=length(pos)+1e-3;float sw=pl*9./(rr+1.2);float cs=cos(sw),sn=sin(sw);vec2 q=mat2(cs,-sn,sn,cs)*pos;q*=1.+pl*pl*26./(rr*rr+.4)+pl*.25;
    vec2 tp=(q/uView*(uRes.y*.5)+uC)/uRes;
    if(ok>0.){
      vec4 t=vec4(0.);vec2 gx=dFdx(uv),gy=dFdy(uv);
      if(s>0.&&tp.x>0.&&tp.x<1.&&tp.y>0.&&tp.y<1.)t=textureGrad(tTitle,tp,gx*1.2,gy*1.2);
      float near=1.+1.6*pl*smoothstep(8.,1.,rr);
      vec2 sp=pos/uView;float st=(stars(sp*34.+uC/uRes*8.,.42)+stars(sp*71.+3.,.3)*.6)*uStar;
      vec3 bg=BONE*st*(1.-t.a)+t.rgb*2.5*uTitleA*near*(1.-pl*pl);
      col+=(1.-alpha)*bg;
    }
  }
  /* Light that went round: a thin line at the edge of the shadow. */
  float ring=exp(-abs(b-2.62)/.028)*.6+exp(-abs(b-2.62)/.16)*.12;
  col+=mix(vec3(1.,.93,.84),BONE,uMono)*ring*uGain;
  o=vec4(col*uFade,fell?1.:alpha);
}`;

/** The way down. Lines of writing in orbit, seen from the one who stays. Horizon = 1. */
export const FALL = `${BASE}
uniform float uScale,uDrop,uRed,uNight,uHatch;uniform vec2 uC;uniform sampler2D tScript,tNoise;
void main(){
  vec2 px=uv*uRes-uC;px.y+=uDrop;float d=length(px),r=d/uScale,lr=log(max(r,1e-3)),a=atan(px.x,px.y);
  float aa=fwidth(lr);vec3 col=vec3(0.);
  /* The lettering keeps its size while the hole grows: each doubling hands over to a finer sheet. */
  float lv=max(log2(uScale/(uRes.y*.34)),0.),n0=floor(lv),ff=smoothstep(.25,.85,lv-n0);
  for(int k=0;k<2;k++)for(int j=0;j<2;j++){
    float f=float(k),K=(k==0?5.:9.)*exp2(n0+float(j)),w=j==0?1.-ff:ff;if(w<.01)continue;
    float ph=uTime*(.01+.006*f)*(k==0?1.:-1.)*5./K*(k==0?1.:1.8)+float(j)*.31;vec2 q=vec2(a/TAU*K+ph,lr*K/TAU*1.7778);
    float s=textureGrad(tScript,q,vec2(1.,0.)*K/TAU/d,vec2(0.,1.)*K/TAU*1.7778/d).r;
    float fade=smoothstep(1.02,1.02+.5/exp2(n0*.8),r)*(k==0?1.:.45);
    col+=BONE*s*w*fade*(.2+.75*exp(-max(r-1.,0.)*.5));
  }
  float n=texture(tNoise,vec2(a/TAU*6.+uTime*.01,lr*1.5)).r*texture(tNoise,vec2(a/TAU*14.-uTime*.006,lr*6.)).r;
  col+=BONE*smoothstep(.16,.5,n)*.22*smoothstep(1.,1.3,r)*exp(-(r-1.)*.45);
  float ring=exp(-abs(lr-log(1.5))/(.0024+aa*.8))*.9+exp(-abs(lr-log(1.5))/.03)*.16;
  col+=BONE*ring;
  float edge=exp(-max(r-1.,0.)/.012)*.55+exp(-max(r-1.,0.)/.1)*.18;
  col+=mix(BONE,CORAL,uRed)*edge*step(.99,r);
  col*=smoothstep(1.-fwidth(r),1.+fwidth(r),r);
  col=mix(col,col*mix(vec3(1.),CORAL*1.1,.85),uRed*smoothstep(3.,1.,r));
  col+=BONE*stars(px/uRes.y*26.+4.,.3)*smoothstep(2.,8.,r)*.5;
  o=vec4(col*(1.-uNight),1.);
}`;

/** Past the line. There is no light but the one you bring; by it, everything anyone has worked out about this place, up to the part nobody has. */
export const DARK = `${BASE}
uniform vec2 uHand,uEmber,uC;uniform float uLamp,uEmberA,uHatch,uFade;uniform sampler2D tScript,tNoise;
void main(){
  vec2 px=uv*uRes,p0=(px-uC)/(uRes.y*.5),p=p0;p.y=mix(p.y,p.y*.004,uHatch);
  float r=length(p),lr=log(max(r,1e-3)),a=atan(p.x,p.y)+lr*.55;vec3 col=vec3(0.);float s=0.;
  for(int k=0;k<2;k++){float K=k==0?3.:6.;vec2 q=vec2(a/TAU*K+uTime*(k==0?.006:-.004),lr*K/TAU*1.7778+uTime*.004);float m=K/TAU/(max(r,.02)*uRes.y*.5);s+=textureGrad(tScript,q,vec2(m,0.),vec2(0.,m*1.7778)).r*(k==0?1.:.6);}
  s*=smoothstep(.2,.36,r);
  vec2 d=(px-uHand)/(uRes.y*.5);float l=.75*exp(-dot(d,d)*9.)+.42*exp(-dot(d,d)*2.2);
  vec2 e=(px-uEmber)/(uRes.y*.5);float g=exp(-dot(e,e)*3.2)*uEmberA;
  float n=texture(tNoise,p0*.35+uTime*.004).r;
  col=BONE*(s*2.3+.16*n+.05)*l*uLamp+BONE*s*.035;
  col+=mix(CORAL,vec3(1.,.7,.45),exp(-length(e)*9.))*(s*1.1+.05)*g;
  col=mix(col,BONE*threads(tNoise,p0.x)*.62,uHatch*uHatch);
  o=vec4(col*uFade,1.);
}`;

/**
 * The way through. A hole opens in whatever is on the screen, which parts around it like water round a stone, and behind it
 * is a bent tube: rays are walked to its wall, so the near turns hide the far ones. Things drift in it.
 */
export const TUNNEL = `${BASE}
uniform float uZ,uEnd,uDrift,uOpen,uVel,uFov,uRoll,uVeil,uFade;uniform vec2 uSteer;uniform sampler2D tWall,tNoise,tScript,tObj,tWord,tB;
vec2 path(float z){float w=z+uDrift,a=smoothstep(0.,10.,uEnd-z);return a*vec2(sin(w*.34)*1.5+sin(w*.15+1.)*1.7,cos(w*.29)*1.3+sin(w*.12)*1.3);}
float bump(float th,float z){float w=z+uDrift,tw=th/TAU+w*.05;float n=textureLod(tNoise,vec2(tw,w*.04),3.2).r;float s=.5+.5*sin(th*2.+w*.8+n*4.);return (n-.5)*.26-s*s*s*.34;}
void main(){
  vec2 p=(uv*uRes-uRes*.5)/(uRes.y*.5);float rho=length(p),phi=atan(p.y,p.x);
  float ragged=texture(tNoise,vec2(phi/TAU*3.,uTime*.02)).r*.2+texture(tNoise,vec2(phi/TAU*9.,.4-uTime*.015)).r*.07,Ro=uOpen*(.86+ragged);
  vec3 col=vec3(0.);
  float inside=1.-smoothstep(Ro-.012,Ro+.004,rho);
  if(inside>0.){
    vec3 ro=vec3(path(uZ)+uSteer*.34,uZ),f=normalize(vec3(path(uZ+1.8)+uSteer*.6-ro.xy,1.8)),rt=normalize(cross(vec3(0.,1.,0.),f)),up=cross(f,rt);
    float c=cos(uRoll),s=sin(uRoll);vec2 q2=mat2(c,-s,s,c)*p*uFov*clamp(.72/max(uOpen,.05),1.,2.6);vec3 rd=normalize(f+rt*q2.x+up*q2.y);
    float t=.02;vec3 q=ro;vec2 o2=vec2(0.);bool out_=false;
    for(int i=0;i<STEPS;i++){q=ro+rd*t;if(q.z>uEnd){out_=true;break;}o2=q.xy-path(q.z);float d=1.25+bump(atan(o2.y,o2.x),q.z)-length(o2);if(d<.003+.003*t||t>30.)break;t+=d*.6;}
    float fog=exp(-t*.085);
    if(out_)col=texture(tB,uv).rgb;
    else{
      float th=atan(o2.y,o2.x),w=q.z+uDrift,ln=max(length(o2),.01);vec2 er=o2/ln;
      float b0=bump(th,q.z),dz=(bump(th,q.z+.07)-b0)/.07,dt=(bump(th+.05,q.z)-b0)/(.05*ln);
      vec3 n=normalize(vec3(-er+vec2(-er.y,er.x)*dt,dz));float ci=max(dot(n,-rd),.05);
      float px=uFov*2./uRes.y*t;vec2 gu=vec2(px/ci*.11+abs(uVel)*.01*fog,px/ci*.11),gv=vec2(0.,px*2./7.85);
      float tw=th/TAU+w*.13;vec2 uvw=vec2(w*.2,tw*2.);
      float tx=textureGrad(tWall,uvw,gu,gv).r;
      float sc=textureGrad(tScript,vec2(w*.4,tw*5.),gu*1.6,gv*1.7).r;
      float hd=max(dot(n,-rd),0.),rim=smoothstep(0.,1.2,-dz);
      float s0=.5+.5*sin(th*2.+w*.8+textureLod(tNoise,vec2(th/TAU+w*.05,w*.04),3.2).r*4.);float lit=(.05+.95*pow(hd,1.1))*fog*(.3+.9*s0*s0)+rim*.5*fog*s0;
      float lum=(pow(tx,1.35)*1.5+sc*.34*(1.-tx))*lit;
      float gl=exp(-max(uEnd-q.z,0.)*.26);lum+=(.2+.9*tx)*gl*(.3+.7*max(n.z,0.))*.95;
      float k=clamp(.6+abs(uVel)*.4,0.,1.);vec3 near=uVel>=0.?CORAL:TEAL,far=uVel>=0.?TEAL:CORAL;
      vec3 deep=mix(near*vec3(.82,.3,.24),far*vec3(.5,.8,.85),smoothstep(1.5,9.,t));col=mix(mix(BONE*.6,deep,k)*lum*1.35,BONE*lum*1.1,smoothstep(.18,.95,lum)*(1.-.25*k)+.35*gl);
    }
    /* what is carried along */
    float acc=0.;vec3 oc=vec3(0.);float S=1.55,b=floor((uZ+uDrift)/S);
    for(int i=1;i<9;i++){
      float id=b+float(i),zi=id*S-uDrift;if(zi>uEnd-1.2)break;float h=h1(vec2(id,3.)),h3=h1(vec2(id,8.));bool word=mod(id,3.)<.5;
      float an=h*TAU+id*2.4,rr=word?.3:.42+.28*h3;vec3 ce=vec3(path(zi)+rr*vec2(cos(an),sin(an)),zi);
      float ti=dot(ce-ro,f)/dot(rd,f);if(ti<.12||ti>t)continue;
      vec2 l=vec2(dot(ro+rd*ti-ce,rt),dot(ro+rd*ti-ce,up));float sz=word?.95:.3+.2*h3;vec4 tx;float lod=log2(max(uFov*2./uRes.y*ti/sz*256.,1.));
      if(word){l=l/vec2(sz,sz*.25);if(abs(l.x)>1.||abs(l.y)>1.)continue;float row=mod(floor(id/3.),10.);vec2 wuv=vec2(mod(row,2.)*.5,floor(row*.5)*.2)+(l*.5+.5)*vec2(.5,.2);float a=textureLod(tWord,wuv,lod-.4).r;tx=vec4(BONE*a,a);}
      else{float ro_=uTime*(h-.5)*.7+h*6.+uZ*.35*(h3-.5);float cc=cos(ro_),ss=sin(ro_);l=mat2(cc,-ss,ss,cc)*l/sz;if(abs(l.x)>.97||abs(l.y)>.97)continue;float ce2=mod(id*5.+floor(id/9.),9.);vec2 cell=vec2(mod(ce2,3.),floor(ce2/3.));tx=textureLod(tObj,(cell+l*.5+.5)/3.,lod);}
      float a=tx.a*smoothstep(.14,.5,ti);float lf=exp(-ti*.13)*(.55+.6*exp(-ti*.4));oc+=(1.-acc)*tx.rgb*lf*smoothstep(.14,.5,ti);acc+=(1.-acc)*a;if(acc>.98)break;
    }
    col=col*(1.-acc)+oc;
    col*=.55+.45*smoothstep(0.,.1*uOpen,Ro-rho)+.0;
  }
  if(inside<1.){
    float r2=max(rho*rho,1e-4),k=min(Ro*Ro/r2,1.),sw=k*k*2.2;vec2 pr=mat2(cos(sw),-sin(sw),sin(sw),cos(sw))*p;float x=pr.x*(1.-k);
    float v=threads(tNoise,x);float edge=exp(-(rho-Ro)*9.);
    vec3 ve=BONE*(v*.62+edge*.5*smoothstep(0.,.12,uOpen)*(.4+v))*uVeil;col=mix(ve,col,inside);
  }
  o=vec4(col*uFade,1.);
}`;

/** The other side. Someone in a chair, with the hole for a head. Where the hand has been, the coat is open. */
export const FIG = `${BASE}
uniform vec4 uF;uniform vec2 uHead;uniform float uHeadS,uShadow,uAll,uTypeA,uHalo,uFigA,uBend;uniform sampler2D tFig,tCos,tMask,tHead,tType,tScript,tNoise;
const vec3 PAGE=vec3(.913,.893,.84),INK=vec3(.043);
void main(){
  vec2 px=uv*uRes,hd=(px-uHead)/uHeadS;float L=max(length(hd),1e-3);vec3 col=PAGE;
  vec2 bp=px-hd/L*uHeadS*uBend*.17/(L*L+.18);
  float ty=textureGrad(tType,bp/uRes,vec2(1./uRes.x,0.),vec2(0.,1./uRes.y)).r;col=mix(col,INK,ty*uTypeA);
  float a=atan(hd.x,hd.y),lr=log(L);
  for(int k=0;k<2;k++){float K=k==0?4.:9.;vec2 q=vec2(a/TAU*K+uTime*(k==0?.012:-.008),lr*K/TAU*1.7778-uTime*.002);float m=K/TAU/(L*uHeadS);float s=textureGrad(tScript,q,vec2(m,0.),vec2(0.,m*1.7778)).r;col=mix(col,INK,s*uHalo*(k==0?.5:.3)*smoothstep(.55,1.,L)*exp(-L*.3)*(1.-ty*uTypeA));}
  vec2 q=(px-uF.xy)/uF.zw*.5+.5;
  if(uFigA>.002&&q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.){
    vec2 ga=vec2(.5/uF.z,0.),gb=vec2(0.,.5/uF.w);vec4 f=textureGrad(tFig,q,ga,gb),c=textureGrad(tCos,q,ga,gb);float m=texture(tMask,q).r;
    float n=texture(tNoise,q*vec2(1.5,2.)).r*.6+texture(tNoise,q*vec2(7.,9.)).r*.3+texture(tNoise,q*vec2(23.,31.)).r*.12;
    float chest=1.-smoothstep(.0,1.,length((q-vec2(.5,.56))*vec2(1.,.8))*1.15),k=m*1.5+uAll*(1.1+chest)-n*.62;
    float w=.012,in_=smoothstep(.3,.3+w,k),rim=smoothstep(.2,.2+w,k)-in_,sh=smoothstep(.3,.3+w,k)-smoothstep(.38,.5,k);
    vec3 fig=col*(1.-f.a*uFigA)+f.rgb*uFigA;
    vec3 cc=c.rgb/max(c.a,.02);float st=stars(q*vec2(90.,120.),.4)*.8;cc+=BONE*st*(1.-smoothstep(.05,.3,cc.r));
    float al=max(c.a,f.a);vec3 ins=mix(fig,cc*(1.-.55*sh),c.a*uFigA);
    col=mix(fig,ins,in_);col=mix(col,vec3(.985,.972,.94),rim*f.a*uFigA);
  }
  if(abs(hd.x)<1.&&abs(hd.y)<1.&&uFigA>.002){
    vec4 h=textureLod(tHead,hd*.5+.5,0.);float e=1.-smoothstep(.82,1.,max(abs(hd.x),abs(hd.y)));float l=clamp(dot(h.rgb,vec3(.4))*1.15,0.,1.)*e;
    float s=1.-smoothstep(uShadow-.006,uShadow+.006,L);
    col=mix(col,INK*.6,s*uFigA);col=mix(col,mix(INK,vec3(.97,.95,.9),s),l*uFigA);
  }
  o=vec4(col,1.);
}`;

/** The end. Star trails written by hand, wheeling round a pole above a wet plain. */
export const TRAILS = `${BASE}
uniform vec2 uPole;uniform float uHor,uOpen,uChairH,uTilt,uAlign;uniform vec2 uChair;uniform float uGone;uniform sampler2D tScript,tNoise,tChair,tMan;
vec4 who(vec2 t,float l){vec4 a=l<0.?texture(tMan,t):textureLod(tMan,t,l),b=l<0.?texture(tChair,t):textureLod(tChair,t,l);float n=texture(tNoise,t*vec2(1.3,2.6)*.6).r*.8+t.y*.35;float k=smoothstep(n-.12,n+.12,uGone*1.35-.1);return mix(a,b,k);}
float ring(vec2 q,float t){float r=length(q),a=atan(q.x,q.y),lr=log(max(r,1e-3));float s=0.;
  for(int k=0;k<2;k++){float f=float(k),K=k==0?3.:7.;vec2 c=vec2(a/TAU*K+t*(k==0?.012:.007),lr*K/TAU*1.7778-t*.004);s+=texture(tScript,c).r*(k==0?.75:.5);}
  float st=texture(tNoise,vec2(a/TAU*3.+t*.01,lr*20.)).r;s+=smoothstep(.6,.95,st)*.4*smoothstep(1.4,.05,r);
  return s;}
vec3 sky(vec2 p,float t){vec2 q=(p-uPole);float r=length(q);float s=ring(q,t);
  float glow=exp(-r*3.4)*.34+exp(-r*14.)*1.3;vec3 c=BONE*(s*(.3+1.9*exp(-r*1.5))*smoothstep(.0,.06,r)+glow);
  float m=abs(dot(q,normalize(vec2(.62,.78))));float al=dot(q,normalize(vec2(-.78,.62)));
  float n=texture(tNoise,q*.9+t*.002).r,n2=texture(tNoise,q*4.3).r*.6+texture(tNoise,q*11.).r*.4;c+=BONE*exp(-m*m*60.)*smoothstep(.03,.4,al)*(smoothstep(.2,.8,n)*(.12+.5*smoothstep(.3,.75,n2))+stars(q*90.,.8)*1.6*smoothstep(.1,.6,n));
  return c;}
void main(){
  vec2 p=(uv*uRes-vec2(uRes.x*.5,0.))/uRes.y;float hy=uHor;vec3 col;float t=uTime;
  float asp=uChair.x;
  if(p.y>hy){col=sky(p,t);col*=smoothstep(hy-.01,hy+.12,p.y)*.35+.65;}
  else{float d=hy-p.y;float z=1./(d+.012);vec2 w=vec2(p.x*z*.6,z*.5);float n=texture(tNoise,w*vec2(.05,.22)+vec2(0.,t*.01)).r-.5,n2=texture(tNoise,w*vec2(.16,.7)-vec2(t*.012,0.)).r-.5;
    vec2 m=vec2(p.x+(n*.05+n2*.02)*(d*2.+.1),hy+d*1.05+(n*.16+n2*.07)*(d+.04)*1.3);
    col=sky(m,t)*(.62-.35*smoothstep(0.,hy,d));}
  /* the chair, and the chair in the floor */
  vec2 c=vec2(p.x-uPole.x,p.y-uChair.y)/uChairH;vec2 tc=vec2(c.x/asp+.5,c.y);
  if(tc.x>0.&&tc.x<1.&&tc.y>0.&&tc.y<1.){vec4 s=who(tc,-1.);col=col*(1.-s.a)+s.rgb*.85;}
  float ry=-c.y;float rip=(texture(tNoise,vec2(p.x*.6,p.y*9.+t*.02)).r-.5)*.07*ry;vec2 rc=vec2((c.x+rip)/asp+.5,ry*1.02);
  if(rc.x>0.&&rc.x<1.&&rc.y>0.&&rc.y<1.){vec4 s=who(rc,1.5+ry*2.);col=mix(col,col*.1,s.a*.85*(1.-ry*.45));}
  o=vec4(col*uOpen,1.);
}`;

export const DOWN = `${BASE}uniform sampler2D t;uniform float uCut;void main(){vec2 d=1./uRes;vec3 c=texture(t,uv+d*vec2(-.5,-.5)).rgb+texture(t,uv+d*vec2(.5,-.5)).rgb+texture(t,uv+d*vec2(-.5,.5)).rgb+texture(t,uv+d*vec2(.5,.5)).rgb;c=min(c*.25,vec3(4.));if(uCut>0.){float l=max(c.r,max(c.g,c.b));c*=smoothstep(uCut,uCut+.7,l);}o=vec4(c,1.);}`;
export const UP = `${BASE}uniform sampler2D t,t2;uniform float uMix;void main(){vec2 d=1./uRes;vec3 c=vec3(0.);for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)c+=texture(t,uv+d*vec2(x,y)).rgb*(x==0?2.:1.)*(y==0?2.:1.);o=vec4(c/16.*uMix+texture(t2,uv).rgb,1.);}`;
/** Last pass: glow, the photocopier's grain, and the page torn down the middle, with whatever is behind it. */
export const PRINT = `${BASE}uniform sampler2D t,tG,tPage;uniform float uGlow,uGrain,uVig,uTear,uFlat,uTearX;
void main(){
  vec2 s=uv,c=uv-.5;float page=0.,lip=0.,shade=0.;vec2 ps=uv;
  if(uTear>=0.){
    float x=(uv.x-uTearX)*uRes.x/uRes.y,y=uv.y;
    float rough=(h1(vec2(floor(y*uRes.y*.4),1.))-.5)*.004+(h1(vec2(floor(y*64.),2.))-.5)*.012+sin(y*19.)*.006+sin(y*47.+1.)*.004;
    float curve=uTear*(.5+.5*smoothstep(0.,1.,y*.6+uTear));float w=uTear*uTear*1.35*curve*2.;float side=x>0.?1.:-1.;
    float d=abs(x)-w-rough*smoothstep(0.,.04,uTear)*side;page=smoothstep(0.,.0015,d);lip=page*(1.-smoothstep(.0,.007+.004*h1(vec2(floor(y*uRes.y*.25),5.)),d))*smoothstep(0.,.03,uTear);
    shade=(1.-page)*exp(d*(14.-6.*uTear));ps=vec2(uv.x-side*w*uRes.y/uRes.x,uv.y);
  }
  vec3 col=texture(t,s).rgb;if(uGlow>0.)col+=texture(tG,s).rgb*uGlow;
  vec3 f=col/(1.+col*.22);f=1.-exp(-f*1.28);f*=1.-dot(c,c)*uVig;col=max(mix(f,min(col,1.),uFlat),vec3(.022));
  if(uTear>=0.){col*=1.-.75*shade;vec3 pg=texture(tPage,ps).rgb;pg=mix(pg,vec3(.985,.975,.945),lip);col=mix(col,pg,page);}
  float g=h1(floor(gl_FragCoord.xy)+floor(uTime*14.)*vec2(17.,31.))-.5,l=dot(col,vec3(.3,.6,.1));
  col+=g*uGrain*(.35+1.1*l*(1.3-l));
  o=vec4(col,1.);
}`;
