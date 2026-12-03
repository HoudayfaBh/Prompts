# Prepares OTHER's images: web sizes, the crow as olive ink, paper grain, CMYK halftones for the loupe.
import numpy as np, sys
from PIL import Image
from pathlib import Path
A=Path(__file__).parent/'gen'; O=Path(sys.argv[1]); HT_ONLY='--ht-only' in sys.argv
def save(im,name,h=None,w=None,q=82):
    im=im.copy()
    if h: im=im.resize((round(im.width*h/im.height),h),Image.LANCZOS)
    if w: im=im.resize((w,round(im.height*w/im.width)),Image.LANCZOS)
    im.save(O/f'{name}.webp',quality=q,method=6); print(name,im.size)
if not HT_ONLY:
  for k in ['kiln','salt','north','archive']:
    im=Image.open(A/f'{k}.png').convert('RGB'); save(im,k,h=1400); save(im,k+'-s',h=900,q=78)
if not HT_ONLY:
  for k in ['press','pixels','film']:
      im=Image.open(A/f'{k}.png').convert('RGB'); save(im,k,w=1920,q=80)
  cov=Image.open(A/'cover.png').convert('RGBA'); save(cov,'cover',h=1500,q=86); save(cov,'cover-s',h=1000,q=80)
  hand=Image.open(A/'hand.png').convert('RGBA'); save(hand,'hand',h=1100,q=86)
  # crow: luminance -> alpha of olive ink
  c=np.asarray(Image.open(A/'crow.png').convert('RGBA')).astype(np.float32)/255
  lum=c[...,:3]@np.array([.299,.587,.114]); a=np.clip((1-lum)*1.15,0,1)*c[...,3]
  ink=np.array([0x1e,0x22,0x14])/255
  out=np.dstack([np.broadcast_to(ink,a.shape+(3,)),a]); save(Image.fromarray((out*255).astype(np.uint8),'RGBA'),'crow',h=1100,q=88)
  # paper grain tile
  rng=np.random.default_rng(7); n=rng.normal(0,1,(256,256))
  from scipy.ndimage import gaussian_filter
  g=gaussian_filter(n,.6)+0.5*gaussian_filter(rng.normal(0,1,(256,256)),2.5,mode='wrap')
  g=(g-g.min())/(g.max()-g.min()); al=(np.abs(g-.5)*2)**1.4*0.55
  tile=np.dstack([np.full_like(g,40),np.full_like(g,38),np.full_like(g,20),al*255]).astype(np.uint8)
  Image.fromarray(tile,'RGBA').save(Path(__file__).parents[2]/'site/other/grain.png'); print('grain')
# CMYK halftone for the loupe
def halftone(rgb,alpha=None,cell=13):
    H,W=rgb.shape[:2]; r,g,b=[rgb[...,i] for i in range(3)]
    k0=1-np.max(rgb,axis=2); d=np.maximum(1-k0,1e-4)
    C=(1-r-k0)/d; M=(1-g-k0)/d; Y=(1-b-k0)/d
    k=np.clip((k0-0.12)/0.88,0,1)**1.15  # lighter black plate, no dots in the highlights
    yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
    paper=np.array([0.965,0.945,0.9])
    out=np.ones((H,W,3))*paper
    inks={'Y':((0.98,0.9,0.15),0),'C':((0.1,0.62,0.85),15),'M':((0.88,0.2,0.52),75),'K':((0.1,0.1,0.09),45)}
    from scipy.ndimage import map_coordinates
    for key,(col,ang) in inks.items():
        v={'C':C,'M':M,'Y':Y,'K':k}[key]
        t=np.deg2rad(ang); u= xx*np.cos(t)+yy*np.sin(t); w=-xx*np.sin(t)+yy*np.cos(t)
        fu=(u/cell)%1-.5; fw=(w/cell)%1-.5
        cu=(np.floor(u/cell)+.5)*cell; cw=(np.floor(w/cell)+.5)*cell
        cx=cu*np.cos(t)-cw*np.sin(t); cy=cu*np.sin(t)+cw*np.cos(t)
        val=map_coordinates(v,[np.clip(cy,0,H-1),np.clip(cx,0,W-1)],order=1)
        dist=np.sqrt(fu*fu+fw*fw)
        rad=np.sqrt(np.clip(val,0,1)/np.pi)*1.02
        cov=np.clip((rad-dist)*cell*0.9+.5,0,1)
        out=out*(1-cov[...,None]*(1-np.array(col)))
    if alpha is not None: out=np.dstack([out,alpha])
    return Image.fromarray((np.clip(out,0,1)*255).astype(np.uint8),'RGBA' if alpha is not None else 'RGB')
for k in ['kiln','salt','north','archive']:
    im=Image.open(A/f'{k}.png').convert('RGB'); im=im.resize((1440,1800),Image.LANCZOS)
    halftone(np.asarray(im)/255.).save(O/f'ht-{k}.webp',quality=72,method=6); print('ht',k)
im=Image.open(A/'cover.png').convert('RGBA').resize((1308,1752),Image.LANCZOS); a=np.asarray(im)/255.
halftone(a[...,:3],a[...,3]).save(O/'ht-cover.webp',quality=74,method=6); print('ht cover')
