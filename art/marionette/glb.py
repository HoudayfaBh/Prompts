import json,struct,numpy as np
def write(path,parts,extras=None):
  """parts: list of dict(name, pos, nrm, idx, attrs={'COLOR_0':..,'_X':..}, t=(x,y,z), extras)"""
  bufs=[];views=[];acc=[];meshes=[];nodes=[]
  off=0
  def add(a,target,ct,tp,mm=False):
    nonlocal off
    b=a.tobytes();pad=(-len(b))%4
    views.append(dict(buffer=0,byteOffset=off,byteLength=len(b),target=target));bufs.append(b+b'\0'*pad);off+=len(b)+pad
    d=dict(bufferView=len(views)-1,componentType=ct,count=len(a) if tp!='SCALAR' or a.ndim==1 else a.size,type=tp)
    if mm:d['min']=a.min(0).tolist();d['max']=a.max(0).tolist()
    acc.append(d);return len(acc)-1
  for p in parts:
    at=dict(POSITION=add(p['pos'].astype('<f4'),34962,5126,'VEC3',True),NORMAL=add(p['nrm'].astype('<f4'),34962,5126,'VEC3'))
    for k,v in p.get('attrs',{}).items():
      v=np.asarray(v,'<f4');at[k]=add(v,34962,5126,'SCALAR' if v.ndim==1 else f'VEC{v.shape[1]}')
    meshes.append(dict(name=p['name'],primitives=[dict(attributes=at,indices=add(p['idx'].astype('<u4').ravel(),34963,5125,'SCALAR'))]))
    n=dict(name=p['name'],mesh=len(meshes)-1)
    if 't' in p:n['translation']=[float(x) for x in p['t']]
    if 'extras' in p:n['extras']=p['extras']
    nodes.append(n)
  g=dict(asset=dict(version='2.0'),scene=0,scenes=[dict(nodes=list(range(len(nodes))))],nodes=nodes,meshes=meshes,accessors=acc,bufferViews=views,buffers=[dict(byteLength=off)])
  if extras:g['scenes'][0]['extras']=extras
  j=json.dumps(g).encode();j+=b' '*((-len(j))%4);B=b''.join(bufs)
  open(path,'wb').write(struct.pack('<III',0x46546C67,2,28+len(j)+len(B))+struct.pack('<II',len(j),0x4E4F534A)+j+struct.pack('<II',len(B),0x004E4942)+B)
