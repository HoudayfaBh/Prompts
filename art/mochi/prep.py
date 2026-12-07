# Trim, resize and measure MOCHI assets -> site/public/mochi (+ dims.json)
import json, numpy as np
from PIL import Image
from scipy import ndimage as nd
G='art/mochi/gen/'; OUT='site/public/mochi/'
F=['strawberry','matcha','mango','sesame','imo']
dims={}
def trim(im, pad=6):
    a0=np.array(im).astype(np.float32); A=a0[...,3]; t=np.clip((A-18)/(64-18),0,1); a0[...,3]=A*t*t*(3-2*t); im=Image.fromarray(a0.round().astype(np.uint8))
    a=np.array(im.getchannel('A')); ys,xs=np.where(a>0)
    b=(max(xs.min()-pad,0),max(ys.min()-pad,0),min(xs.max()+pad+1,im.width),min(ys.max()+pad+1,im.height)); return im.crop(b)
def save(im,name,maxw):
    if im.width>maxw: im=im.resize((maxw,round(im.height*maxw/im.width)),Image.LANCZOS)
    im.save(OUT+name+'.webp',quality=90,method=6); return im
for f in F:
    w=save(trim(Image.open(G+f'whole_{f}.png').convert('RGBA')),f'whole_{f}',1100)
    o=save(trim(Image.open(G+f'open_{f}.png').convert('RGBA')),f'open_{f}',1600)
    a=np.array(o.getchannel('A')).astype(float)/255
    solid=(a>0.85).sum(0)/o.height
    c=o.width//2; lo=int(o.width*.3); hi=int(o.width*.7)
    sm=nd.uniform_filter1d(solid,9)
    thr=sm[lo:hi].max()*0.42
    i=c+np.argmin(sm[c-o.width//8:c+o.width//8])-o.width//8
    l=i
    while l>lo and sm[l]<thr: l-=1
    r=i
    while r<hi and sm[r]<thr: r+=1
    # vertical centre of strands
    band=a[:,l:r]; rows=band.mean(1); vc=float((rows*np.arange(o.height)).sum()/max(rows.sum(),1e-6))/o.height
    dims[f]={'whole':[w.width,w.height],'open':[o.width,o.height],'band':[l/o.width,r/o.width],'vc':vc}
    print(f,dims[f])
# the open and closed box share one crop so they stay registered
ob=Image.open(G+'box.png').convert('RGBA'); cb=Image.open(G+'box_closed.png').convert('RGBA')
def bbox(im):
    a=np.array(im.getchannel('A')); ys,xs=np.where(a>24); return xs.min(),ys.min(),xs.max()+1,ys.max()+1
b1,b2=bbox(ob),bbox(cb); bb=(max(min(b1[0],b2[0])-6,0),max(min(b1[1],b2[1])-6,0),min(max(b1[2],b2[2])+6,ob.width),min(max(b1[3],b2[3])+6,ob.height))
for n,im in [('box',ob),('box_closed',cb)]:
    a0=np.array(im).astype(np.float32); A=a0[...,3]; t=np.clip((A-18)/46,0,1); a0[...,3]=A*t*t*(3-2*t)
    c=Image.fromarray(a0.round().astype(np.uint8)).crop(bb); c=c.resize((2000,round(c.height*2000/c.width)),Image.LANCZOS); c.save(OUT+n+'.webp',quality=90,method=6)
dims['box']=[2000,c.height]; print('box',dims['box'])
for n,mw in [('usu',1200),('kine',1300)]:
    im=save(trim(Image.open(G+n+'.png').convert('RGBA')),n,mw); dims[n]=[im.width,im.height]
# ingredient sheets -> pieces
for f in F:
    im=Image.open(G+f'ing_{f}.png').convert('RGBA'); a=np.array(im.getchannel('A'))
    lab,n=nd.label(nd.binary_dilation(a>20,iterations=6)); objs=nd.find_objects(lab)
    areas=nd.sum(a>20,lab,range(1,n+1)); big=areas.max()
    pieces=[]
    for k,(sl,ar) in enumerate(zip(objs,areas)):
        if ar<big*0.04: continue
        m=(lab[sl]==k+1); crop=np.array(im)[sl].copy(); crop[...,3]=crop[...,3]*m
        p=Image.fromarray(crop); p=trim(p,4)
        if p.width>700 or p.height>700: p.thumbnail((700,700),Image.LANCZOS)
        name=f'ing_{f}_{len(pieces)}'; p.save(OUT+name+'.webp',quality=88,method=6); pieces.append([p.width,p.height])
    dims['ing_'+f]=pieces; print(f,'pieces',len(pieces))
json.dump(dims,open('site/mochi/dims.json','w'),indent=1)
