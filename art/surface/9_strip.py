from PIL import Image
import numpy as np
from scipy.ndimage import gaussian_filter
from PIL import Image;import os
D='../../site/public/surface/torn.webp'
import numpy as np
exec(open('8_export.py').read().split('# torn edge strip')[1].split('# paper')[0].split("x0=430")[0].replace('D}','D}'))
s=np.dstack([np.clip(t2,0,1),a])
# crop x 630..1330 of the original, dilate colour under the fibres so filtering never picks up black
s=s[:,635:1335];c=s[...,:3];al=s[...,3:]
for r in(4,16,60):
  w=np.dstack([gaussian_filter(al[...,0],r)]*3);b=np.dstack([gaussian_filter(c[...,i]*al[...,0],r) for i in range(3)])/np.maximum(w,1e-4);k=np.clip(al*3,0,1) if r==4 else np.ones_like(al)
  c=np.where(al>.12,c,np.where(w>.02,b,c))
Image.fromarray((np.clip(np.dstack([c,al]),0,1)*255).astype('u1'),'RGBA').resize((560,1638),3).save(D,quality=88,method=6);print(os.path.getsize(D)//1024)
