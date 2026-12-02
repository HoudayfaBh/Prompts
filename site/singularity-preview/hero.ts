import { BASE } from '../singularity/glsl';

/**
 * The opening. The dark of SINGULARITY's fourth scene, with the crumpled page of equations in it: the hand is the light for
 * both. Scrolled, everything is pulled flat into threads, which is where the way through opens.
 */
export const HERO = `${BASE}
uniform vec2 uHand,uPaper;uniform float uLamp,uHatch,uFade,uPaperS,uPaperA;uniform sampler2D tScript,tNoise,tPaper;
void main(){
  vec2 px=uv*uRes,c=uRes*.5,p0=(px-c)/(uRes.y*.5),p=p0;float sq=mix(1.,.004,uHatch);p.y*=sq;
  float r=length(p),lr=log(max(r,1e-3)),a=atan(p.x,p.y)+lr*.55;float s=0.;
  for(int k=0;k<2;k++){float K=k==0?3.:6.;vec2 q=vec2(a/TAU*K+uTime*(k==0?.006:-.004),lr*K/TAU*1.7778+uTime*.004);float m=K/TAU/(max(r,.02)*uRes.y*.5);s+=textureGrad(tScript,q,vec2(m,0.),vec2(0.,m*1.7778)).r*(k==0?1.:.6);}
  s*=smoothstep(.2,.36,r);
  vec2 d=(px-uHand)/(uRes.y*.5);float l=.75*exp(-dot(d,d)*9.)+.42*exp(-dot(d,d)*2.2);
  float n=texture(tNoise,p0*.35+uTime*.004).r;
  vec3 col=BONE*(s*2.3+.16*n+.05)*l*uLamp+BONE*s*.035;
  /* the page, pulled flat about the same line as the writing */
  vec2 pq=(vec2(px.x,c.y+(px.y-c.y)*sq)-uPaper)/uPaperS*.5+.5;
  if(pq.x>0.&&pq.x<1.&&pq.y>0.&&pq.y<1.){
    float e=smoothstep(0.,.04,min(min(pq.x,pq.y),min(1.-pq.x,1.-pq.y)));
    float pa=textureGrad(tPaper,pq,vec2(.5/uPaperS,0.),vec2(0.,.5*sq/uPaperS)).r*e;
    col+=BONE*pa*(.2+1.55*l*uLamp)*uPaperA*(1.-.6*uHatch);
  }
  col=mix(col,BONE*threads(tNoise,p0.x)*.62,uHatch*uHatch);
  o=vec4(col*uFade,1.);
}`;
