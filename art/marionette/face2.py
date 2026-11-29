import numpy as np,scipy.sparse as sp,fast_simplification as fs,json
from scipy.sparse.csgraph import connected_components
from scipy.interpolate import CubicSpline
from glb import write
z=np.load('face900.npz');V,F=z['V'],z['F'];cv=np.load('curv.npy')
def vn(V,F):
  n=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]);N=np.zeros_like(V)
  for k in range(3):np.add.at(N,F[:,k],n)
  return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12)
def lap(F,n):
  e=np.vstack([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]);e=np.vstack([e,e[:,::-1]]);A=sp.csr_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(n,n));A.data[:]=1
  return sp.diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A
px=np.array([90,130,185,235,285,340,400,460,510,550,585,606]);py=np.array([328,338,356,376,388,391,384,374,357,347,350,367])
X=.28-px*.00035;Y=.175-py*.000351;o=np.argsort(X);cs=CubicSpline(X[o],Y[o])
curve=lambda ax:cs(np.clip(ax,.066,.25))
def compact(V,F):
  u,i=np.unique(F,return_inverse=True);return V[u],i.reshape(-1,3),u
# 1 drop back cap
N=vn(V,F);fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]);fn/=np.linalg.norm(fn,axis=1,keepdims=True)+1e-15
fc=V[F].mean(1);bk=np.where((fn[:,2]<-.3))[0]
idx=-np.ones(len(V),int);A=sp.coo_matrix((np.ones(len(bk)*2),(np.r_[F[bk,0],F[bk,1]],np.r_[F[bk,1],F[bk,2]])),shape=(len(V),)*2)
nc,l=connected_components(A,directed=False);fl=l[F[bk,0]];big=np.bincount(fl).argmax();kill=np.zeros(len(F),bool);kill[bk[fl==big]]=True
F=F[~kill];print('cap',kill.sum())
A=sp.coo_matrix((np.ones(len(F)*2),(np.r_[F[:,0],F[:,1]],np.r_[F[:,1],F[:,2]])),shape=(len(V),)*2);nc,l=connected_components(A,directed=False);b=np.bincount(l[F[:,0]]).argmax();F=F[l[F[:,0]]==b]
V,F,u=compact(V,F);cv=cv[u]
# 2 de-ripple
ax=np.abs(V[:,0]);f=V[:,1]-curve(ax);ineye=(ax>.064)&(ax<.252)&(V[:,2]>0)
dl=np.where(ineye,np.abs(f),9)
w=np.clip((dl-.0022)/.004,0,1)
lips=(ax<.14)&(V[:,1]>-.31)&(V[:,1]<-.19)
L=lap(F,len(V));crease=np.clip(cv/np.percentile(cv,99.7),0,1)*lips
for _ in range(6):crease=np.maximum(crease*.97,L@crease)
w=w*np.where(lips,np.clip(.55-crease*1.5,0.02,1),1)
e=np.sort(np.vstack([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]),1);ue,ct=np.unique(e,axis=0,return_counts=True);bd=np.unique(ue[ct==1]);w[bd]=.3
for _ in range(90):
  V=V+(.55*w)[:,None]*(L@V-V);V=V+(-.56*w)[:,None]*(L@V-V)
# extra shrink-smoothing where the ripples live
rip=np.maximum.reduce([np.exp(-((ax/.03)**2+((V[:,1]-.0)/.11)**2)),np.exp(-(((ax-.235)/.03)**2+((V[:,1]-.04)/.035)**2)),np.exp(-(((ax-.09)/.05)**2+((V[:,1]-.06)/.02)**2)),np.exp(-(((ax-.16)/.1)**2+((V[:,1]-.0)/.03)**2))])*(V[:,2]>0)
wr=w*np.clip(rip*1.5,0,1)
for _ in range(160):V=V+(.5*wr)[:,None]*(L@V-V)
# 2b mirror the cleaner half
def half(V,F):
  x=V[:,0];x=np.where(np.abs(x)<1e-6,-1e-6,x);nv=list(V);out=list(F[(x[F]<0).all(1)]);c={}
  def cp(a,b):
    k=(min(a,b),max(a,b))
    if k not in c:
      t=x[a]/(x[a]-x[b]);p=V[a]+(V[b]-V[a])*t;p[0]=0;c[k]=len(nv);nv.append(p)
    return c[k]
  mix=F[(x[F]<0).any(1)&(x[F]>0).any(1)]
  for t in mix:
    n=x[t]<0
    for k in range(3):
      if n[k]!=n[(k+1)%3] and n[k]!=n[(k+2)%3]:break
    a,b,d=t[k],t[(k+1)%3],t[(k+2)%3];p,q=cp(a,b),cp(a,d)
    if n[k]:out.append([a,p,q])
    else:out+=[[p,b,d],[p,d,q]]
  return compact(np.array(nv),np.array(out))[:2]
V,F=half(V,F);seam=V[:,0]>-1e-9;n0=len(V);mp=np.arange(n0)+n0;mp[seam]=np.where(seam)[0]
V=np.vstack([V,V*[-1,1,1]]);F=np.vstack([F,mp[F][:,::-1]]);V,F,_=compact(V,F)
L=lap(F,len(V));wm=np.exp(-(V[:,0]/.007)**2)*.5
li=(V[:,1]<-.19)&(V[:,1]>-.31);wm*=np.where(li,.35,1)
for _ in range(60):V=V+wm[:,None]*(L@V-V);V=V-(wm*.8)[:,None]*(L@V-V)
print('mirrored',len(V),len(F))
# 3 decimate
v,fq=fs.simplify(V.astype(np.float32),F.astype(np.int32),1-190000/len(F));v=np.asarray(v,float);F=np.asarray(fq);V=v
L=lap(F,len(V));ax=np.abs(V[:,0]);f=V[:,1]-curve(ax);w=np.where((ax>.064)&(ax<.252),np.clip((np.abs(f)-.003)/.006,0,1),1)*.6
w[(ax<.14)&(V[:,1]>-.31)&(V[:,1]<-.19)]=.1
for _ in range(14):V=V+(.5*w)[:,None]*(L@V-V);V=V+(-.52*w)[:,None]*(L@V-V)
N=vn(V,F)
# 4 eyeballs
eyes=[]
U0,U1=.080,.236
for s in(-1,1):
  q=(V[:,0]*s>.115)&(V[:,0]*s<.195)&(N[:,2]>.2)&(V[:,2]>0);g=V[:,1]-curve(np.abs(V[:,0]));q&=(g>.006)&(g<.045);P=V[q]
  s_=np.linalg.lstsq(np.c_[2*P,np.ones(len(P))],(P**2).sum(1),rcond=None)[0];c=s_[:3];R=np.sqrt(s_[3]+c@c);e=np.linalg.norm(P-c,axis=1)-R
  print('eye',s,c.round(4),'R',R.round(4),'res',np.abs(e).mean().round(5),np.abs(e).max().round(5));eyes.append([*c,R])
# force a common radius
Rm=np.mean([e[3] for e in eyes])
# 5 slit
def slit(V,F,s):
  ax=V[:,0]*s;g=V[:,1]-curve(ax);reg=(ax>U0-.02)&(ax<U1+.02)&(V[:,2]>0)&(np.abs(g)<.03)
  g=np.where(np.abs(g)<2e-5,2e-5,g)
  inr=lambda p:(p*s>U0)&(p*s<U1)
  up={};dn={};newV=list(V);out=[];cache={};segs=[];side=np.zeros(len(V),np.int8)
  def cutpt(a,b):
    k=(min(a,b),max(a,b))
    if k not in cache:
      t=g[a]/(g[a]-g[b]);p=V[a]+(V[b]-V[a])*t;i=len(newV);newV.append(p)
      if inr(p[0]):j=len(newV);newV.append(p.copy())
      else:j=i
      cache[k]=(i,j)
    return cache[k]
  for t in F:
    if not reg[t].all():out.append(t);continue
    sg=g[t]>0
    if sg.all() or (~sg).all():out.append(t);continue
    # lone vertex
    for k in range(3):
      if sg[k]!=sg[(k+1)%3] and sg[k]!=sg[(k+2)%3]:break
    a,b,c=t[k],t[(k+1)%3],t[(k+2)%3];p,q=cutpt(a,b),cutpt(a,c);iu=0 if sg[k] else 1
    out.append([a,p[iu],q[iu]]);o=1-iu;out.append([p[o],b,c]);out.append([p[o],c,q[o]]);segs.append((p,q,sg[k]))
  up=np.array([i for i,j in cache.values() if i!=j]);dn=np.array([j for i,j in cache.values() if i!=j])
  SD=np.where(g>0,1,-1);SD=np.r_[SD,np.zeros(len(newV)-len(V),int)];SD[dn]=-1;SD[up]=1;return np.array(newV),np.array(out),up,dn,SD,segs
rims=[]
for s in(-1,1):
  V,F,up,dn,SD,segs=slit(V,F,s);rims.append((s,up,dn,SD,segs));print('slit',s,len(up))
N=vn(V,F)
# 6 open morph
D=np.zeros_like(V)
S01=lambda x:np.clip(x,0,1)
ss=lambda x:S01(x)**2*(3-2*S01(x))
for (s,up,dn,SD,segs),E in zip(rims,eyes):
  c=np.array(E[:3]);ax=V[:,0]*s;g=V[:,1]-curve(ax);u=(ax-U0)/(U1-U0)
  shape=np.where((u>0)&(u<1),np.sin(np.pi*np.clip(u,0,1)**.92)**.75,0)
  isup=g>0;isup[:len(SD)]=SD>0
  reg=(V[:,2]>0)&(u>0)&(u<1)
  wu=np.where(reg&isup,shape*(1-ss(np.abs(g)/.066))**1.0,0);wd=np.where(reg&~isup,shape*(1-ss(np.abs(g)/.04)),0)
  th=wu*(.0405/Rm)-wd*(.0075/Rm)
  r=V-c;cs_,sn=np.cos(th),np.sin(th);nr=r.copy();nr[:,1]=r[:,1]*cs_+r[:,2]*sn;nr[:,2]=-r[:,1]*sn+r[:,2]*cs_
  # keep lid outside the ball
  rad=np.linalg.norm(nr,axis=1);mask=(wu+wd)>1e-4
  mn=Rm+.0005;sc=np.where(mask&(rad<mn),1+(mn/np.maximum(rad,1e-6)-1)*np.clip((wu+wd)*3,0,1),1);nr*=sc[:,None]
  D+=np.where(mask[:,None],nr-r,0)
# 7 lid thickness ring
newV=[];newD=[];newF=[];base=len(V);extra=0
for (s,up,dn,SD,segs),E in zip(rims,eyes):
  c=np.array(E[:3]);dup=set(up.tolist())
  for k in(0,1):
    m={}
    def ring(i):
      if i not in m:
        p=V[i];d=c-p;d/=np.linalg.norm(d);m[i]=base+len(newV)
        for depth in(.0013,.012):newV.append(p+d*depth);newD.append(D[i])
      return m[i]
    for p,q,lone in segs:
      if not((p[0]!=p[1]) or (q[0]!=q[1])):continue
      i,j=p[k],q[k];a,b=ring(i),ring(j)
      # lone-up triangle runs p->q with its body above
      flip=(k==0)==bool(lone)
      Q=[(i,j,b,a),(a,b,b+1,a+1)]
      for A_,B_,C_,D_ in Q:newF+=[[A_,C_,B_],[A_,D_,C_]] if flip else [[A_,B_,C_],[A_,C_,D_]]
V2=np.vstack([V,newV]);D2=np.vstack([D,newD]);F2=np.vstack([F,newF])
N0=vn(V2,F);N0=N0[:len(V)];N0=np.vstack([N0,np.zeros((len(newV),3))])
Nf=vn(V2,F2);N0[len(V):]=Nf[len(V):]
N1=vn(V2+D2,F);N1[len(V):]=vn(V2+D2,F2)[len(V):]
# outside moved regions N1==N0
np.savez('face_f.npz',V=V2,F=F2,N=N0,D=D2,N1=N1)
json.dump(dict(eyes=[dict(c=e[:3],R=e[3]) for e in eyes],R=Rm,base=base),open('eyes.json','w'))
print(len(V2),len(F2))
parts=[dict(name='face',pos=V2,nrm=N0,idx=F2)];write('face_closed.glb',parts)
def sph(c,R):
  th=np.linspace(0,np.pi,33);ph=np.linspace(0,2*np.pi,65);T,P=np.meshgrid(th,ph,indexing='ij');u=np.stack([np.sin(T)*np.cos(P),np.cos(T),np.sin(T)*np.sin(P)],-1).reshape(-1,3);f=[]
  for i in range(32):
    for j in range(64):a=i*65+j;f+=[[a,a+1,a+65],[a+1,a+66,a+65]]
  return c+u*R,np.array(f),u
p=[dict(name='face',pos=V2+D2,nrm=N1,idx=F2)]
for e in eyes:
  a,b,c=sph(np.array(e[:3]),Rm-.002);p.append(dict(name='eye',pos=a,nrm=c,idx=b))
write('face_open.glb',p)
