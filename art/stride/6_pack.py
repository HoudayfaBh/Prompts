import numpy as np,json,os,sys,trimesh
from PIL import Image
from scipy.ndimage import gaussian_filter,maximum_filter,minimum_filter
from scipy.spatial import cKDTree
OUT=sys.argv[1]
z=np.load('parts.npz');l=np.load('low.npz');V=l['v'].astype(float);F=l['f'].astype(np.int64);UV=l['uv'].astype(float);pid=l['pid']
def weld_n(v,f):
  t=trimesh.Trimesh(v,f,process=False);n=np.array(t.vertex_normals);_,inv=np.unique(np.round(v*1e5).astype(int),axis=0,return_inverse=True);inv=inv.ravel();a=np.zeros((inv.max()+1,3));np.add.at(a,inv,n);n=a[inv];return n/(np.linalg.norm(n,axis=1,keepdims=True)+1e-9)
N=weld_n(V,F)
LAY={'upper':0,'foamT':2,'foamB':4,'sole':5};lay=np.array([0,2,4,5])[pid];kind=np.zeros(len(V),int)
EX=[('insole',1,3),('bed',2,1),('ftB',2,1),('plate',3,4),('fbT',4,1),('foamB',4,1),('soleT',5,5),('strobel',0,2)]
vs,ns,us,ls,ks,fs=[V],[N],[UV],[lay],[kind],[F];o=len(V)
for k,a,b in EX:
  v,f=z[f'e_{k}_v'],z[f'e_{k}_f'];n=weld_n(v,f)
  if k in('plate','insole'):
    # keep the machined edge crisp: area weighted corner normals
    t=trimesh.Trimesh(v,f,process=False);n=np.array(t.vertex_normals)
  vs.append(v);ns.append(n);us.append(np.full((len(v),2),.5));ls.append(np.full(len(v),a));ks.append(np.full(len(v),b));fs.append(f+o);o+=len(v)
V=np.vstack(vs);N=np.vstack(ns);UV=np.vstack(us);lay=np.concatenate(ls);kind=np.concatenate(ks);Fb=fs[0];Fe=np.vstack(fs[1:])
# compression weight for the foot strike: foam squashes between plate and ground
lo,hi=V.min(0),V.max(0);q=np.round((V-lo)/(hi-lo)*65535).astype('<u2')
np.c_[q,(lay+kind*256).astype('<u2')].astype('<u2').tofile('pk_pos.bin');np.round(np.clip(UV,0,1)*65535).astype('<u2').tofile('pk_uv.bin');np.c_[np.round(N*127),np.zeros(len(N))].astype('i1').tofile('pk_n.bin')
np.vstack([Fb,Fe]).astype('<u4').tofile('pk_i.bin')
json.dump(dict(count=len(V),base=int(len(Fb)*3),tri=int((len(Fb)+len(Fe))*3),lo=lo.tolist(),hi=hi.tolist(),plx=z['plx'].round(4).tolist()[::4],ply=z['ply'].round(5).tolist()[::4]),open('pk.json','w'))
print(len(V),len(Fb),len(Fe),lo,hi)
n=np.load('b_nrm.npy').astype('f4')/65535*2-1;n=np.dstack([n[...,0],n[...,2],-n[...,1]]);ln=np.linalg.norm(n,axis=2,keepdims=True);bad=ln[...,0]<.5;n/=np.maximum(ln,1e-3);print('missing',bad.mean())
from scipy.ndimage import distance_transform_edt
mx0=np.load('b_mix.npy');hole=np.load('b_nrm.npy').max(2)==0;fill=distance_transform_edt(hole,return_distances=False,return_indices=True);n=n[fill[0],fill[1]];print('filled',hole.mean())
rng=np.random.default_rng(1);d=rng.random(n.shape,dtype='f4')-rng.random(n.shape,dtype='f4');e=np.clip(np.round((n*.5+.5)*255+d*.5),0,255).astype('u1')
for s,nm in((4096,'nrm'),(2048,'nrm-2k')):
  im=Image.fromarray(e) if s==4096 else Image.fromarray(np.clip(np.round((n*.5+.5)*255),0,255).astype('u1')).resize((s,s),3);im.save(f'{OUT}/{nm}.webp',quality=90,method=4)
m=mx0[fill[0],fill[1]].astype('f4')/65535;lum,ao,rib=m[...,0],m[...,1],m[...,2]
mask=np.clip((rib-.30)/.32,0,1);loc=gaussian_filter(lum,14)+.02;det=np.clip(lum/loc*.5,0,1)
o=np.dstack([det,np.clip(ao,0,1),mask]);o=(o*255).astype('u1')
for s,nm in((4096,'mix'),(2048,'mix-2k')):Image.fromarray(o).resize((s,s),3).save(f'{OUT}/{nm}.webp',quality=86,method=4)
Image.fromarray(o).resize((900,900)).save('rend/mix.jpg');Image.fromarray(e).resize((900,900)).save('rend/nrm.jpg')
