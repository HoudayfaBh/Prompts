import bpy,numpy as np,json
from mathutils import Vector
l=np.load('low.npz');J=json.load(open('joints.json'));v,f=l['lv'],l['lf']
bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene
m=bpy.data.meshes.new('h');m.from_pydata(v.tolist(),[],f.tolist());m.update();o=bpy.data.objects.new('h',m);sc.collection.objects.link(o)
ar=bpy.data.armatures.new('a');ao=bpy.data.objects.new('a',ar);sc.collection.objects.link(ao);bpy.context.view_layer.objects.active=ao;bpy.ops.object.mode_set(mode='EDIT')
B={}
def bone(n,a,b,p=None):
  e=ar.edit_bones.new(n);e.head=a;e.tail=b
  if p:e.parent=ar.edit_bones[p]
bone('forearm',J['elbow0'],J['wrist0']);W=Vector(J['wrist0'])
for k in('index','middle','ring','pinky'):
  p0=Vector(J[k+'0']);bone('mc_'+k,W+(p0-W)*.12,p0,'forearm');par='mc_'+k
  for i in range(3):bone(f'{k}{i}',J[f'{k}{i}'],J[f'{k}{i+1}'],par);par=f'{k}{i}'
par='forearm'
for i in range(3):bone(f'thumb{i}',J[f'thumb{i}'],J[f'thumb{i+1}'],par);par=f'thumb{i}'
bpy.ops.object.mode_set(mode='OBJECT')
o.select_set(True);ao.select_set(True);bpy.context.view_layer.objects.active=ao;bpy.ops.object.parent_set(type='ARMATURE_AUTO')
names=['forearm','hand']+[f'thumb{i}' for i in range(3)]+[f'{k}{i}' for k in('index','middle','ring','pinky') for i in range(3)]
Wt=np.zeros((len(v),len(names)));gi={g.index:g.name for g in o.vertex_groups}
for x in m.vertices:
  for g in x.groups:
    n=gi[g.group];n='hand' if n.startswith('mc_') else n;Wt[x.index,names.index(n)]+=g.weight
s=Wt.sum(1);print('unweighted',(s<.01).sum())
Wt[s<.01,0]=1;Wt/=Wt.sum(1,keepdims=True)
import scipy.sparse as sp
e=np.vstack([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]);A=sp.csr_matrix((np.ones(len(e)*2),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),shape=(len(v),)*2);A.data[:]=1
L=sp.diags(1/np.asarray(A.sum(1)).ravel())@A
for _ in range(6):Wt=.5*Wt+.5*(L@Wt)
Wt/=Wt.sum(1,keepdims=True);np.savez('weights.npz',w=Wt,names=names)
