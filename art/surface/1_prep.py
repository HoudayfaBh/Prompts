import numpy as np,trimesh,fast_simplification as fs
m=trimesh.load('hand.glb',force='mesh',process=False)
v=np.array(m.vertices);f=np.array(m.faces)
print(v.min(0),v.max(0))
m=trimesh.Trimesh(v,f,process=True);m.merge_vertices()
cs=m.split(only_watertight=False);cs=sorted(cs,key=lambda c:-len(c.faces));print([len(c.faces) for c in cs[:6]])
m=cs[0];v=np.array(m.vertices)
np.savez('raw.npz',v=v,f=np.array(m.faces));print(v.min(0),v.max(0),len(v),m.is_watertight)
