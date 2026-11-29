import numpy as np,json
from scipy.spatial.transform import Rotation as R
J=json.load(open('joints.json'));l=np.load('low.npz');w=np.load('weights.npz');names=[str(x) for x in w['names']];W=w['w']
F=('thumb','index','middle','ring','pinky')
head={'forearm':J['elbow0'],'hand':J['wrist0']};par={'forearm':None,'hand':'forearm'};ax={}
for k in F:
  for i in range(3):
    n=f'{k}{i}';head[n]=J[n];par[n]='hand' if i==0 else f'{k}{i-1}';d=np.array(J[f'{k}{i+1}'])-np.array(J[n]);d/=np.linalg.norm(d)
    a=np.cross(d,[0,0,-1]);a/=np.linalg.norm(a)
    if k=='thumb':
      a=a*.55+np.array([0,0,-1])*.8;a-=d*(a@d);a/=np.linalg.norm(a)
    ax[n]=a
head={k:np.array(v,float) for k,v in head.items()}
def pose(flex,spread={},wrist=(0,0,0),thumbOpp=0):
  M={}
  for n in names:
    q=np.eye(3)
    if n=='hand':q=R.from_euler('xyz',wrist).as_matrix()
    elif n!='forearm':
      q=R.from_rotvec(ax[n]*flex.get(n,0)).as_matrix()
      if n[-1]=='0':
        q=R.from_rotvec([0,0,spread.get(n[:-1],0)]).as_matrix()@q
        if n=='thumb0':q=R.from_rotvec([0,thumbOpp,0]).as_matrix()@q
    T=np.eye(4);T[:3,:3]=q;T[:3,3]=head[n]-q@head[n]
    M[n]=T if par[n] is None else M[par[n]]@T
  T=np.stack([M[n] for n in names]);v=np.c_[l['lv'],np.ones(len(l['lv']))]
  return np.einsum('vb,bij,vj->vi',W,T,v)[:,:3],M
def fl(th,ix,mi,ri,pi):return {f'{k}{i}':a[i] for k,a in zip(F,(th,ix,mi,ri,pi)) for i in range(3)}
