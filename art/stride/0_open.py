import sys,numpy as np,trimesh
m=trimesh.load(sys.argv[1],force='mesh',process=False)
print(m.vertices.min(0),m.vertices.max(0),len(m.faces),type(m.visual))
mm=trimesh.Trimesh(m.vertices,m.faces,process=True);mm.merge_vertices(merge_tex=True,merge_norm=True);print('wt',mm.is_watertight,len(mm.vertices))
cs=mm.split(only_watertight=False);print(len(cs));
for c in sorted(cs,key=lambda c:-len(c.faces))[:14]:print(len(c.faces),c.is_watertight,c.vertices.min(0).round(3),c.vertices.max(0).round(3))
mat=m.visual.material
for n,im in(('col',mat.baseColorTexture),('nrm',mat.normalTexture),('orm',mat.metallicRoughnessTexture)):
  im.convert('RGB').save(f'work_{n}.png');print(n,im.size)
np.savez('work_raw.npz',v=m.vertices,f=m.faces,uv=m.visual.uv)
