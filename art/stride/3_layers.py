import numpy as np,trimesh,pyfqmr,scipy.sparse as sp,scipy.sparse.csgraph as cg,shapely.geometry as sg,shapely.ops as so
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree
z=np.load('seg1.npz');P=z['P'];f=z['f'];up=z['up'].copy();lo=z['lo'].copy()
def keep_big(mask,f):
  e=np.vstack([f[:,[0,1]],f[:,[1,2]]]);e=e[mask[e].all(1)];M=sp.csr_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(len(mask),)*2);k,l=cg.connected_components(M,directed=False);c=np.bincount(l[mask],minlength=k);return mask&(l==c.argmax())
u=up>0;up=np.where(u&~keep_big(u,f),-.5,up)
def iso(V,F,s):
  """split a mesh along s=0 -> (V, F, sign per face, s at verts)"""
  s=np.where(np.abs(s)<1e-4,1e-4,s);pos=s>0;k=pos[F].sum(1);same=(k==0)|(k==3);Fs=F[same];Fc=F[~same];V=list([V]);n0=len(V[0]);cache={};new=[];out=[]
  def mid(a,b):
    key=(a,b) if a<b else (b,a)
    if key not in cache:
      t=s[a]/(s[a]-s[b]);cache[key]=n0+len(new);new.append(V[0][a]+(V[0][b]-V[0][a])*t)
    return cache[key]
  for tri in Fc:
    p=pos[tri];odd=0
    for i in range(3):
      if p[i]!=p[(i+1)%3] and p[i]!=p[(i+2)%3]:odd=i
    a,b,c=tri[odd],tri[(odd+1)%3],tri[(odd+2)%3];ab=mid(a,b);ac=mid(a,c);out+= [(a,ab,ac),(ab,b,c),(ab,c,ac)]
  out=np.array(out,int).reshape(-1,3);VV=np.vstack([V[0],np.array(new).reshape(-1,3)]);FF=np.vstack([Fs,out]);sg_=np.r_[pos[Fs].all(1),np.tile([1,0,0],len(Fc)).astype(bool)]
  # sign of split triangles: the odd corner's own sign
  if len(Fc):
    odds=out[0::3,0];sv=pos[odds];sg_[len(Fs):]=np.c_[sv,~sv,~sv].ravel()
  return VV,FF,sg_,len(new)
def sub(V,F):
  u_,i=np.unique(F,return_inverse=True);return V[u_],i.reshape(-1,3)
VU,FU,sU,_=iso(P,f,up);lo2=np.r_[lo,np.full(len(VU)-len(P),-.5)]
upper=sub(VU,FU[sU]);rest=FU[~sU]
VO,FO,sO,_=iso(VU,rest,lo2);sole=sub(VO,FO[sO]);foam=sub(VO,FO[~sO])
def big(m):
  t=trimesh.Trimesh(*m,process=False);c=trimesh.graph.connected_components(t.face_adjacency,nodes=np.arange(len(t.faces)),min_len=1);c=max(c,key=len);return sub(t.vertices,t.faces[c])
upper,sole,foam=big(upper),big(sole),big(foam)
def loops(m):
  F=m[1];e=np.vstack([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]);k=np.sort(e,1);_,i,c=np.unique(k,axis=0,return_index=True,return_counts=True);b=e[i[c==1]];nx={};[nx.setdefault(a,[]).append(d) for a,d in b];L=[];used=set()
  for a in list(nx):
    if a in used:continue
    l=[a];used.add(a)
    while True:
      n=[x for x in nx.get(l[-1],[]) if x not in used]
      if not n:break
      l.append(n[0]);used.add(n[0])
    L.append(l)
  L.sort(key=len,reverse=True);return L
print('faces',len(upper[1]),len(foam[1]),len(sole[1]))
for nm,m in(('upper',upper),('foam',foam),('sole',sole)):print(nm,[ (len(l),m[0][l][:,1].mean().round(3)) for l in loops(m)[:4]])
zc=lambda x:.034*np.clip((x-.02)/.47,0,1)**2-.016*np.exp(-(x/.2)**2)
def resample(L,n=360):
  L=np.vstack([L,L[:1]]);d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(L,axis=0),axis=1))];t=np.linspace(0,d[-1],n,endpoint=False);return np.c_[[np.interp(t,d,L[:,i]) for i in range(3)]].T
def smooth(L,s):return np.c_[[gaussian_filter1d(L[:,i],s,mode='wrap') for i in range(3)]].T
# --- foam: two loops, top and bottom
fl=sorted(loops(foam)[:2],key=lambda l:foam[0][l][:,1].mean());bot,top=[smooth(resample(foam[0][l],640),1.) for l in fl]
print('top loop',top.min(0).round(3),top.max(0).round(3),'bot',bot.min(0).round(3),bot.max(0).round(3))
xs=np.linspace(-.5,.5,201)
def mean_y(L):
  o=np.argsort(L[:,0]);return gaussian_filter1d(np.interp(xs,L[o,0],gaussian_filter1d(L[o,1],10)),8)
yt,yb=mean_y(top),mean_y(bot)
pl=gaussian_filter1d(yb+(yt-yb)*np.interp(xs,[-.5,-.2,.1,.5],[.50,.44,.46,.50]),10)
plate_y=lambda x:np.interp(x,xs,pl)
def cap(L,height,rings=13,flip=False):
  """rings from the loop in to the spine; height(p_rim, t, xz)->y"""
  L=resample(L,640);sx=np.clip(L[:,0],-.27,.27);sp_=np.c_[sx,zc(sx)];V=[];n=len(L)
  for k in range(rings+1):
    t=1-(1-k/rings)**1.6;xz=L[:,[0,2]]*(1-t)+sp_*t;y=height(L,t,xz);V.append(np.c_[xz[:,0],y,xz[:,1]])
  V=np.vstack(V);F=[]
  for k in range(rings):
    for i in range(n):
      a=k*n+i;b=k*n+(i+1)%n;c=a+n;d=b+n;F+=[(a,b,c),(b,d,c)]
  F=np.array(F);nrm=trimesh.Trimesh(V,F,process=False).face_normals[:,1].mean()
  if (nrm<0)!=flip:F=F[:,::-1]
  return V,F
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
bed=lambda x:np.interp(x,xs,np.minimum(yt-.026,yt*.75+pl*.25+.0))
E={}
E['bed']=cap(top,lambda L,t,xz:L[:,1]*(1-ss(0,.2,t))+bed(xz[:,0])*ss(0,.2,t)-.006*ss(.1,1,t))
up_l=smooth(resample(upper[0][loops(upper)[0]],640),1.)
E['strobel']=cap(up_l,lambda L,t,xz:L[:,1]*(1-ss(0,.25,t))+(bed(xz[:,0])+.004)*ss(0,.25,t),flip=True)
E['foamB']=cap(bot,lambda L,t,xz:L[:,1]*(1-ss(0,.3,t))+np.interp(xz[:,0],xs,yb)*ss(0,.3,t),flip=True)
so_l=smooth(resample(sole[0][loops(sole)[0]],640),1.)
E['soleT']=cap(so_l,lambda L,t,xz:L[:,1]*(1-ss(0,.3,t))+(np.interp(xz[:,0],xs,yb)-.006*ss(0,.1,t))*ss(0,.3,t))
VF,FF,sF,_=iso(foam[0],foam[1],foam[0][:,1]-plate_y(foam[0][:,0]));ft,fb=big(sub(VF,FF[sF])),big(sub(VF,FF[~sF]))
l1=[l for l in loops(ft)[:2] if abs(ft[0][l][:,1]-plate_y(ft[0][l][:,0])).mean()<.004][0];mid=resample(ft[0][l1],640);print('mid loop',mid.min(0).round(3),mid.max(0).round(3))
groove=lambda L,t,xz:plate_y(xz[:,0])
E['ftB']=cap(mid,lambda L,t,xz:plate_y(xz[:,0])+.0016*ss(.03,.1,t),flip=True);E['fbT']=cap(mid,lambda L,t,xz:plate_y(xz[:,0])-.0016*ss(.03,.1,t))
# --- carbon plate: inset outline, forked toe, heel window, waist cut-outs
poly=sg.Polygon(mid[:,[0,2]]).buffer(0);inn=poly.buffer(-.030,join_style=1)
c=lambda x,z,rx,rz,a=0:so.transform(lambda X,Y,Z=None:(X*rx*np.cos(a)-Y*rz*np.sin(a)+x,X*rx*np.sin(a)+Y*rz*np.cos(a)+z),sg.Point(0,0).buffer(1,64))
fork=sg.Polygon([(.60,zc(.5)-.034),(.60,zc(.5)+.034),(.30,zc(.3)+.015),(.22,zc(.22)+.004),(.22,zc(.22)-.004),(.30,zc(.3)-.015)]).buffer(.012).buffer(-.004)
waist=so.unary_union([c(-.02,.178+zc(0),.17,.060),c(-.02,-.178+zc(0),.17,.060)])
holes=so.unary_union([c(-.26,zc(-.26),.085,.034)]+[c(-.08+.05*i,zc(-.08+.05*i)+s*(.036-.0035*i),.018,.009,.0) for i in range(5) for s in(1,-1)])
pp=inn.difference(fork).difference(waist).difference(holes).buffer(-.006).buffer(.012).buffer(-.006);pp=max(pp.geoms,key=lambda g:g.area) if pp.geom_type!='Polygon' else pp
def slab(poly,y,th,ch,dens=.012):
  """extrude with a chamfer, then follow y(x,z)"""
  import triangle as tr
  def pslg(g):
    pts=[];seg=[];hs=[]
    for r in [g.exterior,*g.interiors]:
      r=sg.LinearRing(r.coords);n=max(12,int(r.length/(dens*.55)));q=np.array([r.interpolate(i/n,True).coords[0] for i in range(n)]);b=len(pts);pts+=q.tolist();seg+=[(b+i,b+(i+1)%n) for i in range(n)]
    for r in g.interiors:hs.append(sg.Polygon(r).representative_point().coords[0])
    d=dict(vertices=np.array(pts),segments=np.array(seg));
    if hs:d['holes']=np.array(hs)
    return d
  g=poly.simplify(.0006);d=pslg(g);t=tr.triangulate(d,f'pYYq28a{dens*dens*.5:.7f}');v=t['vertices'];F=t['triangles'];nb=len(d['vertices']);seg=d['segments'];n=len(v)
  # outline normals for the chamfer
  nm=np.zeros((n,2));
  for a,b in seg:
    e=v[b]-v[a];q=np.array([e[1],-e[0]])/(np.linalg.norm(e)+1e-9);nm[a]+=q;nm[b]+=q
  nm[:nb]/=np.linalg.norm(nm[:nb],axis=1,keepdims=True)+1e-9
  # orientation: point inward
  for i in range(0,nb,max(1,nb//40)):
    pass
  ins=np.array([g.contains(sg.Point(*(v[i]+nm[i]*.0008))) for i in range(nb)]);nm[:nb][~ins]*=-1
  vi=v+nm*ch;Y=lambda q:y(q[:,0],q[:,1]);top=np.c_[vi[:,0],Y(vi)+th/2,vi[:,1]];bt=np.c_[vi[:,0],Y(vi)-th/2,vi[:,1]];rim=v[:nb];rt=np.c_[rim[:,0],Y(rim)+th/2-ch,rim[:,1]];rb=np.c_[rim[:,0],Y(rim)-th/2+ch,rim[:,1]]
  V=np.vstack([top,bt,rt,rb]);f_=[*map(tuple,F[:,::-1]),*map(tuple,F+n)]
  for a,b in seg:
    T=(a,b);R=(2*n+a,2*n+b);Q=(2*n+nb+a,2*n+nb+b);B_=(n+a,n+b)
    for (p,q),(r,s) in((T,R),(R,Q),(Q,B_)):f_+=[(p,q,r),(q,s,r)]
  m=trimesh.Trimesh(V,np.array(f_),process=False);m.fix_normals();
  if m.volume<0:m.invert()
  return np.array(m.vertices),np.array(m.faces)
E['plate']=slab(pp,lambda x,z:plate_y(x),.0085,.0022,.010)
tl=smooth(top,14);tp=sg.Polygon(tl[:,[0,2]]).buffer(0).buffer(-.04,join_style=1).buffer(.06,join_style=1).buffer(-.032,join_style=1);dist=lambda x,z:np.array([tp.exterior.distance(sg.Point(a,b)) for a,b in zip(x,z)])
def insole(x,z):
  d=dist(x,z);cup=np.exp(-(d/.022)**2)*np.interp(x,[-.5,-.25,.02,.2,.5],[.030,.030,.022,.006,.004]);arch=.016*np.exp(-((x+.03)/.12)**2)*ss(.0,.11,z-zc(x));return bed(x)+.010+cup+arch
E['insole']=slab(tp,insole,.011,.0035,.009)
import subprocess,sys
def simp(m,n,k):
  v,F=m;t=trimesh.Trimesh(v,F,process=False);vn=np.array(t.vertex_normals)
  v.astype('<f4').tofile(f'sp_{k}_v.bin');F.astype('<u4').tofile(f'sp_{k}_f.bin');vn.astype('<f4').tofile(f'sp_{k}_n.bin')
  print(subprocess.run(['node','3b_simplify.mjs',sys.argv[1],k,str(n)],capture_output=True,text=True));o=np.fromfile(f'sp_{k}_o.bin','<u4').reshape(-1,3).astype(np.int64);return sub(v,o)
B=dict(upper=simp(upper,125000,'upper'),foamT=simp(ft,14000,'foamT'),foamB=simp(fb,14000,'foamB'),sole=simp(sole,30000,'sole'))
out={}
for k,(v,F) in B.items():out['m_'+k+'_v']=v;out['m_'+k+'_f']=F;print(k,len(v),len(F))
for k,(v,F) in E.items():out['e_'+k+'_v']=v;out['e_'+k+'_f']=F;print('  extra',k,len(v),len(F))
np.savez('parts.npz',**out,plx=xs,ply=pl)
# exploded preview
c={'upper':(90,130,160),'foamT':(235,228,212),'foamB':(225,218,205),'sole':(60,60,64),'strobel':(150,150,150),'bed':(250,240,225),'ftB':(250,240,225),'fbT':(250,240,225),'foamB_':(235,228,212),'soleT':(90,90,94),'plate':(30,30,34),'insole':(240,110,50)}
off={'upper':.34,'strobel':.34,'insole':.20,'bed':.06,'foamT':.06,'ftB':.06,'plate':-.04,'fbT':-.14,'foamB':-.14,'sole':-.27,'soleT':-.27}
M=[]
for D,pre in((B,''),(E,'e')):
  for k,(v,F) in D.items():
    t=trimesh.Trimesh(v+[0,off[k] if not(pre and k=='foamB') else off['foamB'],0],F,process=False);t.visual.vertex_colors=np.array([*c[k],255],np.uint8);M.append(t)
trimesh.util.concatenate(M).export('ex.ply')
