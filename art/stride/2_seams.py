import numpy as np,trimesh,scipy.sparse as sp
from scipy.ndimage import gaussian_filter1d
z=np.load('seg0.npz');P=z['P'];f=z['f'];L=z['L'];Ls=z['Ls'];n=len(P)
# --- a foot is not an oval: pinch the waist, sweep the toe inward (left shoe: medial = -z or +z decided by pull of warp)
def warp(p):
  p=p.copy();x=p[:,0];w=1-.085*np.exp(-((x+.06)/.17)**2);p[:,2]*=w
  t=np.clip((x-.02)/.47,0,1);p[:,2]+=.034*t*t-.016*np.exp(-((x-.0)/.2)**2);return p
P=warp(P)
m=trimesh.Trimesh(P,f,process=False);N=np.array(m.vertex_normals)
e=np.vstack([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]);A=sp.csr_matrix((np.ones(len(e)*2),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),shape=(n,n));A.data[:]=1
W=sp.diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A
def sm(x,k):
  for _ in range(k):x=W@x
  return x
# angle around the last: centreline parameter
def ang(p):
  x=p[:,0];zc=.034*np.clip((x-.02)/.47,0,1)**2-.016*np.exp(-(x/.2)**2);cx=np.clip(x,-.27,.27);return np.arctan2(p[:,2]-zc,(x-cx)*1.0+1e-9),cx
def param(p):
  # perimeter coordinate in [0,1): walks round a stadium
  x=p[:,0];zc=.034*np.clip((x-.02)/.47,0,1)**2-.016*np.exp(-(x/.2)**2);d=p[:,2]-zc;h=.27;r=.2
  s=np.where(x>h,np.arctan2(d,x-h)*r,0);top=d>0
  s=np.where(x<=h,np.where(x>=-h,np.where(top,np.pi/2*r+(h-x),-np.pi/2*r-(h-x)),0),s)
  a=np.arctan2(d,-(x+h));s=np.where(x<-h,np.where(top,np.pi/2*r+2*h+(np.pi/2-a)*r,-(np.pi/2*r+2*h+(np.pi/2+a)*r)),s)
  T=2*np.pi*r+4*h;return (s/T)%1
s=param(P);B=240;b=np.minimum((s*B).astype(int),B-1)
import scipy.sparse.csgraph as cg
w0=(Ls>.64)&(P[:,1]<.07);k_,l_=cg.connected_components(A[w0][:,w0]);c_=np.bincount(l_);print('white comps',np.sort(c_)[::-1][:6])
big=np.zeros(n,bool);big[np.where(w0)[0][np.isin(l_,np.where(c_>1500)[0])]]=True
big&=P[:,1]<np.interp(P[:,0],[-.49,-.4,-.3,-.2,0,.2,.3,.49],[.07,.06,.0,-.02,-.035,-.08,-.09,-.08])
white=big
zc=.034*np.clip((P[:,0]-.02)/.47,0,1)**2-.016*np.exp(-(P[:,0]/.2)**2)
U=np.full(B,np.nan);Lo=np.full(B,np.nan)
for k in range(B):
  y=P[white&(b==k),1]
  if len(y)>120:
    # main band: densest run
    Lo[k]=np.percentile(y,1.5);U[k]=np.percentile(y,98.5)
def fix(a,lo,hi):
  g=~np.isnan(a);g&=(a>lo)&(a<hi);i=np.arange(B);x=np.r_[i[g]-B,i[g],i[g]+B];v=np.tile(a[g],3);o=np.interp(i,x,v)
  from scipy.ndimage import median_filter
  return gaussian_filter1d(median_filter(o,9,mode='wrap'),2.5,mode='wrap')
tip=np.abs(((np.arange(B)+.5)/B+.5)%1-.5)<.03
U[tip]=np.nan;Lo[tip]=np.nan
U=fix(U,-.2,.06);Lo=fix(Lo,-.23,-.05)
print('U',U[::12].round(3));print('L',Lo[::12].round(3))
su=s*B-.5;ii=np.floor(su).astype(int);fr=su-ii
uu=U[ii%B]*(1-fr)+U[(ii+1)%B]*fr;ll=Lo[ii%B]*(1-fr)+Lo[(ii+1)%B]*fr
# inner lining
rad=np.c_[P[:,0]-np.clip(P[:,0],-.27,.27),P[:,2]-zc];rl=np.linalg.norm(rad,axis=1)+1e-9;nd=(N[:,[0,2]]*rad).sum(1)/rl
wh=sm((Ls>.6).astype(float),4)
inner=(P[:,1]>ll+.03)&(~big)&((nd<-.15)|((N[:,1]>.35)&(rl<.14)))
tipv=np.abs((s+.5)%1-.5)<.06
mu=np.where(tipv,uu-.006,ll+.62*(uu-ll));ml=np.where(tipv,ll+.004,ll+.38*(uu-ll))
isw=sm(big.astype(float),4)>.5
isw|=tipv&(P[:,1]<mu)&(P[:,1]>ml)
up=np.where(inner|((~isw)&(P[:,1]>mu)),1.,-1.);lo=np.where((~isw)&(P[:,1]<ml)&~inner,1.,-1.)
# despeckle: high pieces are always upper, soles always sole
up=np.where(P[:,1]>uu+.03,1.,up);lo=np.where(P[:,1]<ll-.02,1.,lo);up=np.where(P[:,1]<ll,-1.,up)
su_=sm(up,26);sl_=sm(lo,26)
np.savez('seg1.npz',P=P,f=f,N=N,L=L,Ls=Ls,up=su_,lo=sl_,s=s,uu=uu,ll=ll,inner=inner)
# quick look
def comps(mask):
  fm=mask[f].all(1);c=trimesh.graph.connected_components(f[fm][:,[0,1]],nodes=np.where(mask)[0],min_len=1);return sorted([len(x) for x in c],reverse=True)[:8]
import scipy.sparse.csgraph as cg
for nm,mk in(('upper',su_>0),('sole',sl_>0),('foam',(su_<=0)&(sl_<=0))):
  M=A[mk][:,mk];k,l=cg.connected_components(M);print(nm,mk.sum(),np.sort(np.bincount(l))[::-1][:8])
