# Pull the textures out of a GLB and print how they are used.
import json, struct, sys, io
from PIL import Image
src = sys.argv[1]
b = open(src, 'rb').read()
jl = struct.unpack_from('<I', b, 12)[0]
j = json.loads(b[20:20 + jl])
bin0 = 20 + jl + 8
for m in j['materials']:
    print('material', m.get('name'), {k: v for k, v in m.get('pbrMetallicRoughness', {}).items()}, 'normal' in str(m))
for i, im in enumerate(j['images']):
    bv = j['bufferViews'][im['bufferView']]
    data = b[bin0 + bv.get('byteOffset', 0): bin0 + bv.get('byteOffset', 0) + bv['byteLength']]
    img = Image.open(io.BytesIO(data))
    print('image', i, im.get('mimeType'), img.size, img.mode, len(data) // 1024, 'KB')
    img.save(f'{src[:-4]}-tex{i}.png')
for i, t in enumerate(j['textures']):
    print('texture', i, '-> image', t['source'])
