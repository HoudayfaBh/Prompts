import bpy,numpy as np
z=np.load('high.npz');l=np.load('low.npz')
bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene
def mk(n,v,f):
  m=bpy.data.meshes.new(n);m.from_pydata(v.tolist(),[],f.tolist());m.update();o=bpy.data.objects.new(n,m);sc.collection.objects.link(o);m.polygons.foreach_set('use_smooth',[True]*len(m.polygons));return o
hi=mk('hi',z['v'],z['f']);lo=mk('lo',l['v'],l['f'])
a=hi.data.attributes.new('cav','FLOAT','POINT');a.data.foreach_set('value',z['cav'].astype('f4'))
u=lo.data.uv_layers.new(name='uv');fl=l['f'].reshape(-1);u.data.foreach_set('uv',l['uv'][fl].astype('f4').reshape(-1))
m=bpy.data.materials.new('m');m.use_nodes=True;nt=m.node_tree;nt.nodes.clear()
out=nt.nodes.new('ShaderNodeOutputMaterial');em=nt.nodes.new('ShaderNodeEmission');nt.links.new(em.outputs[0],out.inputs[0])
at=nt.nodes.new('ShaderNodeAttribute');at.attribute_name='cav';co=nt.nodes.new('ShaderNodeCombineColor')
ao=nt.nodes.new('ShaderNodeAmbientOcclusion');ao.samples=16;ao.inputs['Distance'].default_value=.22
th=nt.nodes.new('ShaderNodeAmbientOcclusion');th.samples=16;th.inside=True;th.inputs['Distance'].default_value=.12
nt.links.new(ao.outputs['AO'],co.inputs[0]);nt.links.new(at.outputs['Fac'],co.inputs[1]);nt.links.new(th.outputs['AO'],co.inputs[2]);nt.links.new(co.outputs[0],em.inputs[0])
hi.data.materials.append(m)
sc.render.engine='CYCLES';p=bpy.context.preferences.addons['cycles'].preferences;p.compute_device_type='METAL';p.get_devices();[setattr(d,'use',True) for d in p.devices];sc.cycles.device='GPU'
lm=bpy.data.materials.new('lm');lm.use_nodes=True;lo.data.materials.append(lm);T=lm.node_tree.nodes.new('ShaderNodeTexImage');lm.node_tree.nodes.active=T
R=4096
def bake(name,type,smp,**k):
  im=bpy.data.images.new(name,R,R,float_buffer=True,is_data=True);T.image=im;sc.cycles.samples=smp
  for o in bpy.data.objects:o.select_set(False)
  hi.select_set(k.get('s2a',True));lo.select_set(True);bpy.context.view_layer.objects.active=lo
  kw=dict(normal_space='OBJECT') if type=='NORMAL' else {}
  bpy.ops.object.bake(type=type,use_selected_to_active=k.get('s2a',True),cage_extrusion=.004,max_ray_distance=.01,margin=12,**kw)
  a=np.empty(R*R*4,'f4');im.pixels.foreach_get(a);np.save(name+'.npy',a.reshape(R,R,4)[...,:3].astype('f4'));print('baked',name,flush=True)
bake('b_nrm','NORMAL',4)
bake('b_misc','EMIT',24)
nt2=lm.node_tree
for n in [n for n in nt2.nodes if n!=T]:nt2.nodes.remove(n)
o2=nt2.nodes.new('ShaderNodeOutputMaterial');e2=nt2.nodes.new('ShaderNodeEmission');g=nt2.nodes.new('ShaderNodeNewGeometry');nt2.links.new(g.outputs['Position'],e2.inputs[0]);nt2.links.new(e2.outputs[0],o2.inputs[0]);nt2.nodes.active=T
bake('b_pos','EMIT',1,s2a=False)
