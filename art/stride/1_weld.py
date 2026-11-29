import numpy as np,trimesh,scipy.sparse as sp
from scipy.ndimage import gaussian_filter1d
from PIL import Image
z=np.load('work_raw.npz');V=z['v'].astype(np.float64);F=z['f'];UV=z['uv']
col=np.array(Image.open('work_col.png').convert('RGB')).astype(np.float32)/255;H=col.shape[0]
px=np.clip((UV[:,0]*H).astype(int),0,H-1);py=np.clip(((1-UV[:,1])*H).astype(int),0,H-1);lum=col[py,px].mean(1)
# weld
q=np.round(V*2e5).astype(np.int64);_,first,inv=np.unique(q,axis=0,return_index=True,return_inverse=True);inv=inv.ravel()
P=V[first];L=np.bincount(inv,lum)/np.bincount(inv);f=inv[F];ok=(f[:,0]!=f[:,1])&(f[:,1]!=f[:,2])&(f[:,0]!=f[:,2]);f=f[ok]
n=len(P);m=trimesh.Trimesh(P,f,process=False);N=np.array(m.vertex_normals)
e=np.vstack([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]);A=sp.csr_matrix((np.ones(len(e)*2),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),shape=(n,n));A.data[:]=1
W=sp.diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A
def sm(x,k):
  for _ in range(k):x=W@x
  return x
Ls=sm(L,6)
print('lum hist',np.histogram(Ls,bins=12,range=(0,1)))
# which end is the toe: collar/pull loop high end is heel
for a,b in((-.49,-.3),(.3,.49)):
  s=(P[:,0]>a)&(P[:,0]<b);print('x',a,b,'ymax',P[s,1].max())
np.savez('seg0.npz',P=P,f=f,N=N,L=L,Ls=Ls)
wm=Ls>.62
for x in np.arange(-.48,.49,.08):
  s=(abs(P[:,0]-x)<.02);sw=s&wm;print(round(x,2),'z',P[s,2].min().round(3),P[s,2].max().round(3),'y',P[s,1].min().round(3),P[s,1].max().round(3),'white',(np.percentile(P[sw,1],[1,50,99]).round(3) if sw.any() else None))
