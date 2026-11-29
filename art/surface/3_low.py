import numpy as np,trimesh,fast_simplification as fs,xatlas,json,scipy.sparse as sp
z=np.load('raw.npz');g=z['v'];f=z['f'];V=np.c_[-g[:,2],g[:,1],g[:,0]].astype(np.float64)
m0=trimesh.Trimesh(V,f,process=False)
P={'index':[(-.047,.165),(-.053,.297),(-.058,.367),(-.057,.437)],'middle':[(.036,.175),(.048,.335),(.054,.402),(.055,.480)],
'ring':[(.106,.158),(.142,.300),(.152,.358),(.156,.425)],'pinky':[(.158,.115),(.207,.225),(.222,.275),(.236,.322)],
'thumb':[(-.07,-.015),(-.137,.080),(-.186,.150),(-.246,.208)],'wrist':[(.045,-.085)],'elbow':[(.04,-.45)]}
J={}
for k,l in P.items():
  for i,(x,y) in enumerate(l):
    loc,_,_=m0.ray.intersects_location([[x,y,1]],[[0,0,-1]]);zs=np.sort(loc[:,2])
    b=.12 if i==0 and k in('index','middle','ring','pinky') else .05 if i in(1,2) else 0
    J[f'{k}{i}']=(x,y,float((zs[0]+zs[-1])/2+b*(zs[-1]-zs[0])));print(k,i,zs.round(3))
# forearm extension
def ext(v):
  v=v.copy();y=v[:,1];a=-.27;t=np.clip((a-y)/.12,0,None);y2=np.where(y<a,a-(a-y)*(1+1.5*np.clip((a-y)/.10,0,1)),y);v[:,1]=y2;return v
H=ext(V);E=np.array(J['elbow0']);J['elbow0']=tuple(ext(E[None])[0])
# curvature-based cavity on the high mesh
e=np.vstack([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]);A=sp.csr_matrix((np.ones(len(e)*2),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),shape=(len(V),)*2);A.data[:]=1
L=sp.diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A
N=np.array(trimesh.Trimesh(H,f,process=False).vertex_normals);s=H.copy();cav=[]
for i in range(1,121):
  s=L@s
  if i in(20,120):cav.append(((H-s)*N).sum(1))
c=np.tanh(cav[0]/.00045)*.5+np.tanh(cav[1]/.0022)*.5;print('cav',np.percentile(c,[1,50,99]))
np.savez('high.npz',v=H,f=f,n=N,cav=c*.5+.5)
lv,lf=fs.simplify(H.astype(np.float32),f.astype(np.int32),1-70000/len(f),agg=3)
print(len(lv),len(lf))
vm,idx,uv=xatlas.parametrize(lv,lf)
print('charts verts',len(vm));np.savez('low.npz',v=lv[vm],f=idx,uv=uv,src=vm,lv=lv,lf=lf);json.dump(J,open('joints.json','w'),indent=1)
