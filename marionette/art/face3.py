import bpy
import numpy as np,json
from mathutils.bvhtree import BVHTree
from mathutils import Vector
from glb import write
z=np.load('face_f.npz');V,F,N,D,N1=[z[k] for k in('V','F','N','D','N1')];E=json.load(open('eyes.json'))
bv=BVHTree.FromPolygons(V.tolist(),F.tolist())
rng=np.random.default_rng(3);u=rng.random((48,2));ph=2*np.pi*u[:,0];cz=np.sqrt(1-u[:,1]);sz=np.sqrt(u[:,1]);H=np.stack([sz*np.cos(ph),sz*np.sin(ph),cz],-1)
a=np.ones(len(V))
for i in range(len(V)):
  n=N[i];t=np.cross(n,[1,0,0] if abs(n[0])<.8 else [0,1,0]);t/=np.linalg.norm(t)+1e-9;b=np.cross(n,t);W=H[:,[0]]*t+H[:,[1]]*b+H[:,[2]]*n;p=Vector(V[i]+n*.002);s=0
  for w in W:
    h=bv.ray_cast(p,Vector(w),.4);s+=1 if h[0] is None else (h[3]/.4)**.6
  a[i]=s/len(H)
import scipy.sparse as sp
e=np.vstack([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]);e=np.vstack([e,e[:,::-1]]);A=sp.csr_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(len(V),)*2);A.data[:]=1;L=sp.diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A
for _ in range(3):a=.5*a+.5*(L@a)
RING=int(json.load(open('eyes.json')).get('base',len(a)));a[RING:]=0
mv=np.linalg.norm(D,axis=1)>1e-6
DN=np.where(mv[:,None],N1-N,0)
write('face_raw.glb',[dict(name='face',pos=V,nrm=N,idx=F,attrs={'_AO':a,'_OPEN':D,'_OPENN':DN})],E);print(len(V),len(F),a.min(),a.mean())
from scipy.spatial import cKDTree
P={'browIn':(.06,.155),'browOut':(.2,.165),'cheek':(.245,-.02),'mouth':(.125,-.235),'jaw':(.15,-.4)}
fr=N[:,2]>-.2;T=cKDTree(V[fr][:,:2]);
Z={}
for k,(x,y) in P.items():
  for s,n in((-1,'L'),(1,'R')):
    d,i=T.query([s*x,y],k=20);idx=np.where(fr)[0][i];j=idx[np.argmax(V[idx][:,2])];Z[k+n]=dict(p=V[j].round(4).tolist(),n=N[j].round(3).tolist());print(k+n,Z[k+n])
json.dump(Z,open('anchors.json','w'))
