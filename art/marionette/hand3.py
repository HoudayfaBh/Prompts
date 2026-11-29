import numpy as np,json,scipy.sparse as sp
from glb import write
import bpy,bmesh
from mathutils.bvhtree import BVHTree
from mathutils import Vector
z=np.load('seg.npz',allow_pickle=True);V,F,lab,names=z['V'].copy(),z['F'],z['lab'],list(z['names']);fit=json.load(open('fit3.json'))
tips=dict(zip(['thumb','index','middle','ring','pinky'],z['tips']))
C={};R={};D={}
for f,l in fit.items():
  for i,x in enumerate(l):
    n='wrist' if f=='wrist' else f'{f}{i}'
    d=np.array(x[:3]);r=x[3];p=np.array(x[4:7]);pr=x[7]
    c=(d+p)/2;top=d[1]-r;bot=p[1]+pr;c[1]=(top+bot)/2;C[n]=c;R[n]=(r+pr)/2 if i>0 else r;D[n]=(bot-top)/2
def lap(F,n):
  e=np.vstack([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]);e=np.vstack([e,e[:,::-1]]);A=sp.csr_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(n,n));A.data[:]=1
  return sp.diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A
def vn(V,F):
  n=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]);N=np.zeros_like(V)
  for k in range(3):np.add.at(N,F[:,k],n)
  return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12)
import fast_simplification as fs
parts=[]
target={'palm':64000,'forearm':14000}
balls=np.array([C[n] for n in C]);br=np.array([max(R[n],D[n]) for n in C])
def smooth(v,f,it,w):
  L=lap(f,len(v))
  for _ in range(it):
    v=v+(.5*w)[:,None]*(L@v-v);v=v+(-.52*w)[:,None]*(L@v-v)
  return v
for i,n in enumerate(names):
  f=F[lab==i];u,inv=np.unique(f,return_inverse=True);v=V[u].copy();f=inv.reshape(-1,3)
  # border verts pinned
  e=np.sort(np.vstack([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]),1);ue,ct=np.unique(e,axis=0,return_counts=True);bd=np.unique(ue[ct==1])
  db=np.min([np.linalg.norm(v-balls[k],axis=1)/br[k] for k in range(len(balls))],axis=0)
  w=np.clip((db-1.0)/.25,0,1);w[bd]=0
  v=smooth(v,f,45,np.clip(w+.35,0,1)*(~np.isin(np.arange(len(v)),bd)))
  if n not in('palm','forearm'):
    L=lap(f,len(v));wf=np.clip((db-1.15)/.5,0,1);
    if not n.endswith('2') and n!='thumb1':
      for _ in range(160):v=v+(.5*wf)[:,None]*(L@v-v);v=v-(.5*wf*.9)[:,None]*(L@v-v)
  if n=='palm':
    # soften the tendons: heavy diffusion away from sockets, keep volume
    L=lap(f,len(v));w2=np.clip((db-1.22)/.75,0,1);w2=w2*w2*(3-2*w2);N0=vn(v,f);o=v.copy()
    for _ in range(1500):v=v+(.6*w2)[:,None]*(L@v-v)
    v=v+N0*(.0055*w2)[:,None]
  tgt=target.get(n,12000)
  if len(f)>tgt:
    v2,f2=fs.simplify(v.astype(np.float32),f.astype(np.int32),1-tgt/len(f));v,f=np.asarray(v2,float),np.asarray(f2)
  parts.append((n,v,f))
# skin-thickness: scale finger segments about their bone for a fuller, less skeletal read
chain={f:[f'{f}{i}' for i in range(len(fit[f]))] for f in tips}
fat=1.27
def axis(n):
  f=n[:-1];i=int(n[-1]);a=C[n];b=C[f'{f}{i+1}'] if f'{f}{i+1}' in C else tips[f];b=b.copy()
  return a,b
out=[]
for n,v,f in parts:
  if n[:-1] in tips:
    a,b=axis(n);b=b.copy();d=(b-a)/np.linalg.norm(b-a);r=v-a;t=r@d;v=a+np.outer(t,d)+(r-np.outer(t,d))*fat
  if n=='palm': # keep sockets in step with the fuller fingers
    for k in C:
      if k!='wrist' and k.endswith('0'):
        r=v-C[k];l=np.linalg.norm(r,axis=1);w=np.exp(-(l/(br[list(C).index(k)]*1.35))**4);v=v+r*(w*(fat-1))[:,None]
  if n=='forearm':
    y=v[:,2];y0=.33;v[:,2]=np.where(y<y0,y0+(y-y0)*2.6,y);v[:,0:2]=v[:,0:2]
  out.append((n,v,f))
for k in C:
  if k!='wrist':R[k]*=fat;D[k]*=fat
# balls
def ball(c,rx,ry,rz,X,Y,Z,nu=48,nv=32):
  th=np.linspace(0,np.pi,nv+1);ph=np.linspace(0,2*np.pi,nu+1)
  T,P=np.meshgrid(th,ph,indexing='ij');u=np.stack([np.sin(T)*np.cos(P),np.cos(T),np.sin(T)*np.sin(P)],-1).reshape(-1,3)
  p=u*[rx,ry,rz];nn=u/[rx,ry,rz];nn/=np.linalg.norm(nn,axis=1,keepdims=True);M=np.stack([X,Y,Z])
  id=lambda i,j:i*(nu+1)+j;f=[]
  for i in range(nv):
    for j in range(nu):f+=[[id(i,j),id(i,j+1),id(i+1,j)],[id(i,j+1),id(i+1,j+1),id(i+1,j)]]
  f=np.array(f);q=c+p@M
  g=np.cross(q[f[:,1]]-q[f[:,0]],q[f[:,2]]-q[f[:,0]]);
  if (g*(q[f].mean(1)-c)).sum()<0:f=f[:,::-1]
  return q,f,nn@M
sph=[]
for k,c in C.items():
  if k=='wrist':d=np.array([0,0,1.])
  else:a,b=axis(k);d=(b-a);d[1]=0;d/=np.linalg.norm(d)
  Y=np.array([0,1.,0]);X=np.cross(Y,d)
  q,f,nn=ball(c,R[k]*.99,D[k]*.985,R[k]*.99 if k!='wrist' else D[k]*.97,X,Y,d);sph.append(('ball_'+k,q,f,nn))
# AO
allV=[];allF=[];o=0
for n,v,f in out:allV.append(v);allF.append(f+o);o+=len(v)
for n,v,f,_ in sph:allV.append(v);allF.append(f+o);o+=len(v)
AV=np.vstack(allV);AF=np.vstack(allF);bv=BVHTree.FromPolygons(AV.tolist(),AF.tolist())
rng=np.random.default_rng(3);u=rng.random((40,2));ph=2*np.pi*u[:,0];cz=np.sqrt(1-u[:,1]);sz=np.sqrt(u[:,1]);H=np.stack([sz*np.cos(ph),sz*np.sin(ph),cz],-1)
def ao(v,N,maxd=.07):
  r=np.zeros(len(v))
  for i in range(len(v)):
    n=N[i];t=np.cross(n,[1,0,0] if abs(n[0])<.8 else [0,1,0]);t/=np.linalg.norm(t)+1e-9;b=np.cross(n,t);W=H[:,[0]]*t+H[:,[1]]*b+H[:,[2]]*n;p=Vector(v[i]+n*.0012);s=0
    for w in W:
      h=bv.ray_cast(p,Vector(w),maxd)
      s+=1 if h[0] is None else min(1,(h[3]/maxd))**1.0
    r[i]=s/len(H)
  return r
glb=[];toY=lambda a:np.c_[a[:,0],a[:,2],-a[:,1]]
parent={'palm':'wrist','forearm':'wrist'}
for n,v,f in out:
  N=vn(v,f);L=lap(f,len(v));N0=N.copy()
  for _ in range(16 if n=='palm' else 9):
    M=L@N;M/=np.linalg.norm(M,axis=1,keepdims=True)+1e-9;k=np.clip(((M*N0).sum(1)-.55)/.35,0,1)[:,None];N=N*(1-.8*k)+M*(.8*k);N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-9
  a=ao(v,N0);glb.append(dict(name=n,pos=toY(v),nrm=toY(N),idx=f,attrs={'_AO':a}));print(n,len(v),len(f),a.mean().round(3))
for n,v,f,N in sph:
  a=ao(v,N);glb.append(dict(name=n,pos=toY(v),nrm=toY(N),idx=f,attrs={'_AO':a}))
c1=lambda p:[float(p[0]),float(p[2]),float(-p[1])]
ex=dict(joints={k:c1(v) for k,v in C.items()},tips={k:c1(v) for k,v in tips.items()},R={k:float(v) for k,v in R.items()},D={k:float(v) for k,v in D.items()})
json.dump(ex,open('hand_rig.json','w'),indent=1);write('hand_raw.glb',glb,ex)
