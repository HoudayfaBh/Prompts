import numpy as np,bpy,xatlas,time
z=np.load('parts.npz');K=['upper','foamT','foamB','sole'];V=[];F=[];pid=[];o=0
for i,k in enumerate(K):
  v,f=z[f'm_{k}_v'],z[f'm_{k}_f'];V.append(v);F.append(f+o);o+=len(v);pid+= [i]*len(v)
V=np.vstack(V);F=np.vstack(F);pid=np.array(pid)
import os
t=time.time()
if os.path.exists('low.npz') and os.environ.get('KEEP'):
  _l=np.load('low.npz');vm,idx,uv=_l['src'],_l['f'],_l['uv'];
else:
  a=xatlas.Atlas();a.add_mesh(V.astype('f4'),F.astype('u4'));co=xatlas.ChartOptions();co.max_iterations=3;co.max_cost=6.;co.normal_deviation_weight=1.2;co.normal_seam_weight=2.;co.roundness_weight=.01;co.straightness_weight=2.;po=xatlas.PackOptions();po.resolution=4096;po.padding=5;po.bilinear=True;a.generate(co,po);vm,idx,uv=a[0];np.savez('low.npz',v=V[vm],f=idx,uv=uv,pid=pid[vm],src=vm)
L=V[vm];0 and np.savez('low.npz',v=L,f=idx,uv=uv,pid=pid[vm],src=vm)
raw=np.load('work_raw.npz')
def warp(p):
  p=p.copy();x=p[:,0];w=1-.085*np.exp(-((x+.06)/.17)**2);p[:,2]*=w
  t=np.clip((x-.02)/.47,0,1);p[:,2]+=.034*t*t-.016*np.exp(-((x-.0)/.2)**2);return p
HV=warp(raw['v'].astype(float));HF=raw['f'];HU=raw['uv']
# blender z-up: (x,-z,y)
S=lambda v:np.c_[v[:,0],-v[:,2],v[:,1]]
bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene
def mk(n,v,f,uv):
  f=f[(f[:,0]!=f[:,1])&(f[:,1]!=f[:,2])&(f[:,0]!=f[:,2])];_,k=np.unique(np.sort(f,1),axis=0,return_index=True);f=f[np.sort(k)]
  m=bpy.data.meshes.new(n);m.vertices.add(len(v));m.vertices.foreach_set('co',v.astype('f4').ravel());m.loops.add(len(f)*3);m.loops.foreach_set('vertex_index',f.astype('i4').ravel());m.polygons.add(len(f));m.polygons.foreach_set('loop_start',np.arange(0,len(f)*3,3,dtype='i4'));m.update(calc_edges=True)
  u=m.uv_layers.new(name='uv');u.data.foreach_set('uv',uv[f.ravel()].astype('f4').ravel());m.polygons.foreach_set('use_smooth',np.ones(len(f),bool));o=bpy.data.objects.new(n,m);sc.collection.objects.link(o);return o
hi=mk('hi',S(HV),HF,HU)
at_=hi.data.attributes.new('rib','FLOAT','POINT');at_.data.foreach_set('value',np.load('mask_raw.npy'))
lo=mk('lo',S(L),idx,uv)
bpy.context.view_layer.objects.active=lo;lo.select_set(True);bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.remove_doubles(threshold=2e-6);bpy.ops.object.mode_set(mode='OBJECT');lo.select_set(False)
bpy.context.view_layer.objects.active=hi;hi.select_set(True);bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.remove_doubles(threshold=2e-6);bpy.ops.object.mode_set(mode='OBJECT')
m=bpy.data.materials.new('hm');m.use_nodes=True;nt=m.node_tree;nt.nodes.clear();N=nt.nodes.new;lk=nt.links.new
out=N('ShaderNodeOutputMaterial');em=N('ShaderNodeEmission');bs=N('ShaderNodeBsdfDiffuse');tc=N('ShaderNodeTexImage');tc.image=bpy.data.images.load('//work_col.png' if 0 else __import__('os').path.abspath('work_col.png'));tc.image.colorspace_settings.name='Non-Color'
tn=N('ShaderNodeTexImage');tn.image=bpy.data.images.load(__import__('os').path.abspath('work_nrm.png'));tn.image.colorspace_settings.name='Non-Color';nm=N('ShaderNodeNormalMap');lk(tn.outputs[0],nm.inputs['Color']);nm.inputs['Strength'].default_value=.8;lk(nm.outputs[0],bs.inputs['Normal'])
ao=N('ShaderNodeAmbientOcclusion');ao.samples=24;ao.inputs['Distance'].default_value=.16;cc=N('ShaderNodeCombineColor');lk(tc.outputs[0],cc.inputs[0]);lk(ao.outputs['AO'],cc.inputs[1])
ao2=N('ShaderNodeAmbientOcclusion');ao2.samples=16;ao2.inputs['Distance'].default_value=.018;ma=N('ShaderNodeMath');ma.operation='MULTIPLY_ADD';ma.inputs[1].default_value=.55;ma.inputs[2].default_value=.45;lk(ao2.outputs['AO'],ma.inputs[0]);mb=N('ShaderNodeMath');mb.operation='MULTIPLY';lk(ma.outputs[0],mb.inputs[0]);lk(ao.outputs['AO'],mb.inputs[1]);lk(mb.outputs[0],cc.inputs[1]);ra=N('ShaderNodeAttribute');ra.attribute_name='rib';lk(ra.outputs['Fac'],cc.inputs[2]);lk(cc.outputs[0],em.inputs[0]);hi.data.materials.append(m)
sc.render.engine='CYCLES';p=bpy.context.preferences.addons['cycles'].preferences;p.compute_device_type='METAL';p.get_devices();[setattr(d,'use',True) for d in p.devices];sc.cycles.device='GPU'
lm=bpy.data.materials.new('lm');lm.use_nodes=True;lo.data.materials.append(lm);T=lm.node_tree.nodes.new('ShaderNodeTexImage');lm.node_tree.nodes.active=T;R=4096
def bake(name,typ,smp):
  im=bpy.data.images.new(name,R,R,float_buffer=True,is_data=True);T.image=im;sc.cycles.samples=smp
  for o in bpy.data.objects:o.select_set(False)
  hi.select_set(True);lo.select_set(True);bpy.context.view_layer.objects.active=lo;kw=dict(normal_space='OBJECT') if typ=='NORMAL' else {}
  bpy.ops.object.bake(type=typ,use_selected_to_active=True,cage_extrusion=.003,max_ray_distance=.008,margin=8,margin_type='EXTEND',**kw)
  a=np.empty(R*R*4,'f4');im.pixels.foreach_get(a);a=a.reshape(R,R,4)[::-1,:,:3];np.save(name+'.npy',(np.clip(a,0,1)*65535).astype('u2'));print(name,a.mean((0,1)),time.time()-t)
lk(bs.outputs[0],out.inputs[0]);bake('b_nrm','NORMAL',4)
lk(em.outputs[0],out.inputs[0]);bake('b_mix','EMIT',12)
