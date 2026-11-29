import sys;from fk import *
import struct,os,fast_simplification as fs
from scipy.spatial import cKDTree
D='../../site/public/surface'
def pack(v,idx,uv,w,name):
  o=np.argsort(-w,1)[:,:4];ww=np.take_along_axis(w,o,1);ww/=ww.sum(1,keepdims=True);wb=np.round(ww*255).astype(int);wb[:,0]+=255-wb.sum(1)
  lo,hi=v.min(0),v.max(0);q=np.round((v-lo)/(hi-lo)*65535).astype('<u2')
  import trimesh
  n=np.array(trimesh.Trimesh(v,idx,process=False).vertex_normals);
  # merge split normals by position
  t=cKDTree(v);u,inv=np.unique(q,axis=0,return_inverse=True);acc=np.zeros((len(u),3));np.add.at(acc,inv.ravel(),n);n=acc[inv.ravel()];n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
  hd=dict(count=len(v),tri=len(idx)*3,lo=lo.tolist(),hi=hi.tolist(),wide=len(v)>65535)
  blob=b''.join([np.c_[q,np.zeros(len(v),'<u2')].astype('<u2').tobytes(),np.round(np.clip(uv,0,1)*65535).astype('<u2').tobytes(),np.c_[np.round(n*127),np.zeros(len(v))].astype('i1').tobytes(),o.astype('u1').tobytes(),wb.astype('u1').tobytes(),idx.astype('<u2').tobytes()])
  open(f'{D}/{name}.bin','wb').write(blob);print(name,len(blob)//1024,'KB');return hd
H={}
H['hand']=pack(l['v'].astype(float),l['f'],l['uv'],W[l['src']],'hand')
lv,lf=fs.simplify(l['lv'].astype('f4'),l['lf'].astype('i4'),1-16000/len(l['lf']))
_,i=cKDTree(l['lv']).query(lv);H['far']=pack(lv.astype(float),lf,np.zeros((len(lv),2)),W[i],'far')
H['joints']={n:head[n].round(5).tolist() for n in names};H['parent']={n:par[n] for n in names};H['axis']={n:a.round(5).tolist() for n,a in ax.items()};H['tips']={k:J[k+'3'] for k in F};H['names']=names
json.dump(H,open('../../site/surface/rig.json','w'))
from PIL import Image
for k in 'ab':
  im=Image.open(f'nrm_{k}.webp');im.save(f'{D}/nrm_{k}.webp',quality=84,method=6)
  a=np.array(Image.open(f'crk_{k}.webp'));m=np.array(Image.open('misc.webp'));Image.fromarray(a).save(f'{D}/crk_{k}.webp',quality=84,method=6)
Image.open('misc.webp').save(f'{D}/misc.webp',quality=84,method=6)
# torn edge strip
from scipy.ndimage import gaussian_filter,maximum_filter
t=np.array(Image.open('torn.png').convert('RGB')).astype(float)/255;lum=t.mean(2);a=np.clip((lum-.05)/.16,0,1);a=a*a*(3-2*a)
bg=gaussian_filter((lum>.2).astype(float),14);a=np.maximum(a,np.clip((bg-.55)/.3,0,1));t2=t/np.maximum(a[...,None],.35)
x0=430;s=np.dstack([np.clip(t2,0,1),a])[:,x0:];im=Image.fromarray((s*255).astype('u1'),'RGBA');print(im.size);im.resize((1024,1296),3).save(f'{D}/torn.webp',quality=86,method=6)
# paper: tileable height/normal
p=np.array(Image.open('paper.png').convert('L')).astype(float)/255;p=p-gaussian_filter(p,60,mode='wrap')
n=p.shape[0];b=256
def wrap(a):
  c=a.shape[0]-b;o=a[:c,:].copy();r=np.linspace(0,1,b)[:,None];r=r*r*(3-2*r);k=np.sqrt(r*r+(1-r)**2);o[:b]=(a[:b]*r+a[c:c+b]*(1-r))/k;return o
p=wrap(wrap(p).T).T;h=gaussian_filter(p,.8,mode='wrap')
gx=np.roll(h,-1,1)-np.roll(h,1,1);gy=np.roll(h,-1,0)-np.roll(h,1,0)
hh=np.clip(.5+p*2.2,0,1);o=np.dstack([np.clip(.5-gx*3.2,0,1),np.clip(.5+gy*3.2,0,1),hh]);Image.fromarray((o*255).astype('u1')).resize((1024,1024),3).save(f'{D}/paper.webp',quality=86,method=6)
for f in sorted(os.listdir(D)):print(f,os.path.getsize(D+'/'+f)//1024)
