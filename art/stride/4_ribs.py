import numpy as np,scipy.sparse as sp
z=np.load('seg1.npz');P=z['P'];f=z['f'];L=z['L'];N=z['N'];n=len(P)
e=np.vstack([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]);A=sp.csr_matrix((np.ones(len(e)*2),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),shape=(n,n));A.data[:]=1
W=sp.diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A
def sm(x,k):
  for _ in range(k):x=W@x
  return x
dark=1-np.clip((sm(L,3)-.17)/.20,0,1)
s=P.copy();H=[]
for i in range(1,141):
  s=W@s
  if i in(40,140):H.append(((P-s)*N).sum(1))
c=H[1];print('convex pct',np.percentile(c,[1,10,50,90,99]))
conv=np.clip(.5+c/.006,0,1)
m=sm(dark,16)*.60+conv*.40
m=sm(m,6);print(np.histogram(m,12,(0,1))[0])
raw=np.load('work_raw.npz')['v'].astype(float);q=np.round(raw*2e5).astype(np.int64);_,inv=np.unique(q,axis=0,return_inverse=True);np.save('mask_raw.npy',m[inv.ravel()].astype('f4'))
