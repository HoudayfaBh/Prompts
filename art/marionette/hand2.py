import trimesh,numpy as np,json,scipy.sparse as sp,sys
from scipy.sparse.csgraph import maximum_flow,connected_components
from glb import write
m=trimesh.load('../gen/m_hand_hy.glb',force='mesh');m.merge_vertices()
V=np.c_[m.vertices[:,0],-m.vertices[:,2],m.vertices[:,1]].copy();F=m.faces.copy()
fit=json.load(open('fit2.json'))
def vn(V,F):
  n=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]);N=np.zeros_like(V)
  for k in range(3):np.add.at(N,F[:,k],n)
  return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12)
N=vn(V,F)
tips={}
for f in ['ring','middle','index','pinky','thumb']:
  a=np.array(fit[f][-1][:3]);b=np.array(fit[f][-2][:3]);d=(a-b)/np.linalg.norm(a-b)
  rel=V-a;t=rel@d;lat=np.linalg.norm(rel-t[:,None]*d,axis=1);s=(lat<.045)&(t>0);i=np.argmax(np.where(s,t,-1));tips[f]=V[i];print(f,'tip',V[i].round(3))
J=[]  # name,parent,c,R,d
wr=fit['wrist'][0]
J.append(dict(n='wrist',p=None,c=np.array(wr[:3]),R=wr[3],d=np.array([0,0,1.])))
for f in ['thumb','index','middle','ring','pinky']:
  pts=[np.array(x[:3]) for x in fit[f]]+[tips[f]]
  for i,x in enumerate(fit[f]):
    d=pts[i+1]-pts[i];J.append(dict(n=f'{f}{i}',p=('wrist' if i==0 else f'{f}{i-1}'),c=pts[i],R=x[3],d=d/np.linalg.norm(d)))
# remove ball faces
isball=np.zeros(len(V),bool)
for j in J:
  r=V-j['c'];L=np.linalg.norm(r,axis=1);isball|=(np.abs(L-j['R'])<.0011)&((r*N).sum(1)/L>.9)
fb=isball[F].sum(1)>=3
F2=F[~fb];print('ball faces',fb.sum())
# dual graph
def dual(F):
  e=np.sort(np.vstack([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]),1);fi=np.tile(np.arange(len(F)),3)
  o=np.lexsort((e[:,1],e[:,0]));e=e[o];fi=fi[o];s=(e[1:]==e[:-1]).all(1);return e[:-1][s],fi[:-1][s],fi[1:][s]
e,a,b=dual(F2)
fn=np.cross(V[F2[:,1]]-V[F2[:,0]],V[F2[:,2]]-V[F2[:,0]]);fn/=np.maximum(np.linalg.norm(fn,axis=1,keepdims=True),1e-15);fc=V[F2].mean(1)
el=np.linalg.norm(V[e[:,0]]-V[e[:,1]],axis=1)
conc=((fc[b]-fc[a])*fn[a]).sum(1)/np.maximum(np.linalg.norm(fc[b]-fc[a],axis=1),1e-9) # >0 concave
# vertex-smoothed concavity
vc=np.zeros(len(V));vk=np.zeros(len(V))
for k in range(2):np.add.at(vc,e[:,k],conc);np.add.at(vk,e[:,k],1)
vc/=np.maximum(vk,1)
for _ in range(2):
  s=np.zeros(len(V));k_=np.zeros(len(V))
  for p,q in((0,1),(1,0)):np.add.at(s,e[:,p],vc[e[:,q]]);np.add.at(k_,e[:,p],1)
  vc=.5*vc+.5*s/np.maximum(k_,1)
ec=(vc[e[:,0]]+vc[e[:,1]])/2
cap=el/el.mean()*np.exp(-np.clip(ec,-.1,.25)*22)
alive=np.ones(len(e),bool);cut=np.zeros(len(e),bool)
for j in J:
  R=j['R'];k=1.75;r=fc-j['c'];t=r@j['d'];lat=np.linalg.norm(r-t[:,None]*j['d'],axis=1)
  K=3.1 if j["n"]=="pinky0" else 2.4 if j["n"].endswith("0") else (3.4 if j["n"]!="wrist" else 2.4);loc=np.where((np.linalg.norm(r,axis=1)<R*K)&(lat<R*K*.9))[0]
  src=loc[t[loc]<-R*1.0];snk=loc[(t[loc]>R*1.25)&(lat[loc]<R*1.6)] if j['n']=='pinky0' else loc[(t[loc]>R*1.0)]
  id=-np.ones(len(F2),int);id[loc]=np.arange(len(loc))+2
  s=(id[a]>0)&(id[b]>0)
  pen=1+6*(np.abs((r[a[s]]@j['d']))/R)**2
  w=np.maximum(1,(cap[s]*1000*pen).astype(np.int32));A=id[a[s]];B=id[b[s]];n=len(loc)+2;INF=10**8
  G=sp.csr_matrix((np.r_[w,w,np.full(len(src),INF),np.full(len(snk),INF)].astype(np.int32),(np.r_[A,B,np.zeros(len(src),int),id[snk]],np.r_[B,A,id[src],np.ones(len(snk),int)])),shape=(n,n))
  fl=maximum_flow(G,0,1);res=(G-fl.flow);res.data[res.data<0]=0;res.eliminate_zeros()
  from scipy.sparse.csgraph import breadth_first_order
  reach=np.zeros(n,bool);reach[breadth_first_order(res,0,return_predecessors=False)]=True
  side=np.zeros(len(F2),np.int8);side[loc]=np.where(reach[2:],1,2)
  c=s&((side[a]+side[b])==3);cut|=c
  print(j['n'],'R',R.__round__(4),'flow',fl.flow_value,'cut edges',c.sum(),'loc',len(loc))
keep=~cut
ncomp,lab=connected_components(sp.coo_matrix((np.ones(keep.sum()),(a[keep],b[keep])),shape=(len(F2),)*2),directed=False)
sz=np.bincount(lab);o=np.argsort(-sz);print(ncomp,sz[o[:24]])
# name comps by centroid nearest mid-bone
names=[('forearm',np.array([-.015,0,.25])),('palm',np.array([0,-.005,.64]))]
for f in ['thumb','index','middle','ring','pinky']:
  pts=[np.array(x[:3]) for x in fit[f]]+[tips[f]]
  for i in range(len(fit[f])):names.append((f'{f}{i}',(pts[i]+pts[i+1])/2))
assign={}
for c in o[:40]:
  if sz[c]<400:continue
  q=fc[lab==c].mean(0);d=[np.linalg.norm(q-x[1]) for x in names];i=int(np.argmin(d));print(c,sz[c],q.round(3),names[i][0],round(d[i],3));assign[c]=names[i][0]
np.savez('seg.npz',V=V,F=F2,lab=np.array([list(dict.fromkeys(n for n,_ in names)).index(assign[l]) if l in assign else -1 for l in lab]),names=[n for n,_ in names],tips=np.array([tips[f] for f in ['thumb','index','middle','ring','pinky']]))
