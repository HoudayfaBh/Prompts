import numpy as np,json,scipy.sparse as sp,scipy.sparse.csgraph as cg
from scipy.spatial import cKDTree
from scipy.ndimage import distance_transform_edt
from PIL import Image
z=np.load('high.npz');V,F,N=z['v'],z['f'],z['n'];J=json.load(open('joints.json'))
e=np.vstack([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]);e=np.unique(np.sort(e,1),axis=0);ln=np.linalg.norm(V[e[:,0]]-V[e[:,1]],axis=1)
A=sp.csr_matrix((np.r_[ln,ln],(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),shape=(len(V),)*2)
kd=cKDTree(V);tips=[kd.query(J[k+'3'])[1] for k in('thumb','index','middle','ring','pinky')]
geo=cg.dijkstra(A,indices=tips,min_only=True);print('geo',geo.max())
pos=np.load('b_pos.npy').reshape(-1,3);R=4096
low=np.load('low.npz')
# coverage from uv raster: position baked with margin, texels outside are 0
cov=(np.abs(pos).sum(1)>1e-5);ti=np.where(cov)[0];P=pos[ti];print('cov',cov.mean())
nrm=np.load('b_nrm.npy').reshape(-1,3)[ti]*2-1;nrm/=np.linalg.norm(nrm,axis=1,keepdims=True)+1e-9
def vn(p,f,seed):
  p=p*f+seed;i=np.floor(p).astype(np.int64);u=p-i;u=u*u*(3-2*u);r=0
  for dx in(0,1):
    for dy in(0,1):
      for dzz in(0,1):
        h=(i[:,0]+dx)*374761393+(i[:,1]+dy)*668265263+(i[:,2]+dzz)*2147483647;h=(h^(h>>13))*1274126177&0xffffffff;h=(h^(h>>16))&0xffff
        r=r+h/65535*(u[:,0] if dx else 1-u[:,0])*(u[:,1] if dy else 1-u[:,1])*(u[:,2] if dzz else 1-u[:,2])
  return r
def fbm(p,f,s,o=4):return sum(vn(p,f*2**k,s+k*17.3)*.5**k for k in range(o))/sum(.5**k for k in range(o))
def walk(p,d,L,w0,rng,out,gen,surf):
  step=.00034;n=int(L/step);hd=d.copy();off=0.;tgt=0.;left=0;wob=0.;ww=1.;wt=1.
  for k in range(n):
    r,i=kd.query(p,k=3);nn=N[i].mean(0);nn/=np.linalg.norm(nn);c=V[i].mean(0);p=p+(c-p)@nn*nn
    hd=hd-nn*(hd@nn);hd/=np.linalg.norm(hd)+1e-9
    new=left<=0
    if new:
      left=int(rng.uniform(6,70) if rng.random()<.7 else rng.uniform(2,8));tgt=np.clip(rng.normal()*.55,-1.2,1.2);wt=rng.uniform(.55,1.35);hd=hd+np.cross(nn,hd)*rng.normal()*.10;hd/=np.linalg.norm(hd)
    left-=1;off+=(tgt-off)*.55;wob=wob*.82+rng.normal()*.12;ww+=(wt-ww)*.10
    a=off+wob;d=hd*np.cos(a)+np.cross(nn,hd)*np.sin(a)
    t=k/n;w=w0*.92*(1-t)**.55*ww
    out.append((*p,w,geo[i[0]]));p=p+d*step
    if gen<3 and new and k>4 and rng.random()<(.26 if gen==0 else .20) and t<.85:
      s_=-np.sign(tgt) if abs(tgt)>.05 else rng.choice([-1,1]);a=s_*rng.uniform(.45,1.1);dd=hd*np.cos(a)+np.cross(nn,hd)*np.sin(a)
      walk(p.copy(),dd,L*(1-t)*rng.uniform(.18,.6),w*.72,rng,out,gen+1,surf)
def surfpt(x,y,side):
  k=(np.abs(V[:,0]-x)<.006)&(np.abs(V[:,1]-y)<.006);i=np.where(k)[0];return V[i[np.argmax(V[i,2]*side)]]
V_={'a':[((-.052,.31,1),(.3,-1,0),.34,.0021),((.06,.12,1),(-.2,-1,0),.42,.0024),((.19,.19,1),(-.5,-1,0),.36,.0019),((-.12,.05,1),(.9,-.3,0),.28,.0018),((.0,-.15,1),(.5,-1,0),.5,.0023),((.148,.33,1),(-.1,-1,0),.16,.0014),((.05,.37,1),(.1,-1,0),.18,.0015),((.05,.0,-1),(.3,-1,0),.4,.002),((.10,-.4,1),(-.6,-.8,0),.4,.0021),((-.02,.1,-1),(.4,.9,0),.25,.0016),((.06,-.6,1),(.5,-.8,0),.3,.002),((-.2,.165,1),(.6,-.8,0),.2,.0014),((.10,.10,1),(.5,-.9,0),.5,.0026),((-.08,.02,1),(.85,-.35,0),.34,.0020)],
 'b':[((.05,.28,1),(-.1,-1,0),.40,.0023),((-.04,.12,1),(.5,-1,0),.45,.0024),((.12,.19,1),(.1,-1,0),.30,.0019),((.10,-.05,1),(-.8,-.6,0),.4,.0022),((-.055,.40,1),(0,-1,0),.16,.0014),((.215,.25,1),(-.4,-1,0),.2,.0015),((-.16,.11,1),(.7,-.5,0),.26,.0018),((.0,-.25,1),(.5,-.9,0),.4,.0022),((.02,.05,-1),(-.3,-1,0),.4,.002),((.08,.12,-1),(.3,1,0),.2,.0015),((.08,-.5,1),(-.5,-.9,0),.3,.0019),((.16,.10,1),(-.75,-.6,0),.42,.0025),((-.02,.02,1),(.25,-1,0),.5,.0022)]}
NB=fbm(P,160,3.1,3);big=fbm(P,9,7.7,4);mid=fbm(P,42,1.7,3)
misc=np.load('b_misc.npy').reshape(-1,3)[ti]
def fill(img):
  # dilate into margin
  return img
def save(chan,name,q,size=R):
  o=np.zeros((R*R,chan.shape[1]));o[ti]=chan;o=o.reshape(R,R,-1)
  idx=distance_transform_edt(~cov.reshape(R,R),return_distances=False,return_indices=True);o=o[idx[0],idx[1]]
  im=Image.fromarray((np.clip(o[::-1],0,1)*255+.5).astype('u1'));
  if size!=R:im=im.resize((size,size),3)
  im.save(name,quality=q,method=6);import os;print(name,os.path.getsize(name)//1024,'KB',flush=True)
for k,S in V_.items():
  rng=np.random.default_rng(11 if k=='a' else 29);out=[]
  for (x,y,s),d,L,w in S:walk(surfpt(x,y,s).copy(),np.array(d,float),L,w,rng,out,0,None)
  C=np.array(out);print(k,'crack points',len(C))
  dist,i=cKDTree(C[:,:3]).query(P,distance_upper_bound=.012,workers=-1);i=np.minimum(i,len(C)-1);near=np.isfinite(dist)
  w=np.where(near,C[i,3],1)*(.75+.5*NB);dd=np.where(near,dist,1)
  # fine jagged offset
  dd=np.abs(dd+(NB-.5)*.00055)
  g=np.clip(1-dd/w,0,1);g=g*g*(3-2*g)
  chipw=w*2.6*np.clip((mid-.46)*5,0,1);ch=np.clip(1-dd/np.maximum(chipw,1e-5),0,1);ch=np.where(ch>0,np.clip(ch*3,0,1),0)*near
  dirv=np.where(near[:,None],P-C[i,:3],0);dirv-=nrm*(dirv*nrm).sum(1,keepdims=True);dirv/=np.linalg.norm(dirv,axis=1,keepdims=True)+1e-9
  slope=(g*(1-g)*4)*1.15+ch*(1-ch)*4*.4
  # pits
  ps=rng.choice(len(V),2600,replace=False);ps=ps[(fbm(V[ps],14,5,3)>.5)];pr=rng.pareto(2.6,len(ps))*.0007+.0005;pr=np.minimum(pr,.0042)
  pd,pi=cKDTree(V[ps]).query(P,distance_upper_bound=.005,workers=-1);pn=np.isfinite(pd);pi=np.minimum(pi,len(ps)-1);rr=pr[pi]*(.6+.8*NB)
  pt=np.where(pn,np.clip(1-pd/rr,0,1),0);pt=np.clip(pt*2.2,0,1);pdir=np.where(pn[:,None],P-V[ps][pi],0);pdir-=nrm*(pdir*nrm).sum(1,keepdims=True);pdir/=np.linalg.norm(pdir,axis=1,keepdims=True)+1e-9
  n2=nrm-dirv*slope[:,None]-pdir*(pt*(1-pt)*4*.7)[:,None]
  # plaster tooth
  ep=.0008
  gr=np.stack([vn(P+np.eye(3)[a]*ep,420,9.)-vn(P,420,9.) for a in range(3)],1)+.7*np.stack([vn(P+np.eye(3)[a]*ep*3,120,4.)-vn(P,120,4.) for a in range(3)],1)+.8*np.stack([vn(P+np.eye(3)[a]*ep*6,44,2.)-vn(P,44,2.) for a in range(3)],1)
  n2=n2-gr*(.30+.12*np.clip((big-.45)*6,0,1)[:,None]+.6*ch[:,None]);n2/=np.linalg.norm(n2,axis=1,keepdims=True)
  # inverted so the pits read as holes: groove walls face inward
  save(n2*.5+.5,f'nrm_{k}.webp',88)
  save(np.c_[np.maximum(g,0),np.where(near,C[i,4],1.2)/1.6,np.clip(ch*.6+pt*.9,0,1)],f'crk_{k}.webp',86,2048)
save(misc,'misc.webp',86,2048)
np.savez('tone.npz',big=1)
