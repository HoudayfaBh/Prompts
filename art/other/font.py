import sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.pointInsidePen import PointInsidePen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.boundsPen import BoundsPen
import pathops
WGHT=float(sys.argv[1]) if len(sys.argv)>1 else 560
f=TTFont('imbue-latin-opsz-normal.woff2')
inst=instantiateVariableFont(f,{'wght':WGHT,'opsz':100})
gs=inst.getGlyphSet(); cmap=inst.getBestCmap()
C=718
def inside(g,x,y):
    p=PointInsidePen(gs,(x,y)); g.draw(p); return p.getResult()
def runs(g,y,x0,x1):
    r=[];prev=False;s=0
    for x in range(x0,x1,2):
        v=inside(g,x,y)
        if v and not prev: s=x
        if not v and prev: r.append((s,x))
        prev=v
    return r
def thorn(x0,dirn,c=C,h=140,reach=80,drop=42):
    p=pathops.Path(); pen=p.getPen(); s=dirn
    top=c+h*.55; bot=c-h*.45; ax=x0-s*reach; ay=c-drop
    pen.moveTo((x0+s*14,top)); pen.qCurveTo((x0-s*reach*.25,c+h*.05),(ax,ay)); pen.qCurveTo((x0-s*reach*.35,c-drop*.55),(x0+s*14,bot)); pen.closePath(); return p
SKIP=set('AVWXYZS')  # diagonals / no vertical outer edge at the thorn line
FORCE={'T':[(None,1),(None,-1)]}
glyf=inst['glyf']; report={}
for ch in 'ABCDEFGHIJKLMNOPQRSTUVWXYZ':
    if ch in SKIP: continue
    name=cmap[ord(ch)]; g=gs[name]
    bp=BoundsPen(gs); g.draw(bp); xmin,ymin,xmax,ymax=bp.bounds
    rs=runs(g,C,-20,g.width+20)
    if not rs: continue
    adds=[]
    L=rs[0][0]; R=rs[-1][1]
    def vert(x,side):
        # edge roughly vertical: same edge position within 10 units at C±90
        ok=True
        for dy in (-90,90):
            r=runs(g,C+dy,-20,g.width+20)
            if not r: return False
            e=r[0][0] if side<0 else r[-1][1]
            ok&=abs(e-x)<=10
        return ok
    def clear(x,side):
        for dy in range(-260,261,40):
            r=runs(g,C+dy,-20,g.width+20)
            if not r: continue
            e=r[0][0] if side<0 else r[-1][1]
            if (side<0 and e<x-10) or (side>0 and e>x+10): return False
        return True
    if L<=0.42*g.width and vert(L,-1) and clear(L,-1): adds.append((L,1))
    if ch in 'OQTHJ' and R>=0.58*g.width and vert(R,1) and clear(R,1): adds.append((R,-1))
    if not adds: continue
    p=pathops.Path(); g.draw(p.getPen())
    for x,d in adds: p=pathops.op(p,thorn(x,d),pathops.PathOp.UNION)
    tp=TTGlyphPen(gs); p.draw(Cu2QuPen(tp,1.0,reverse_direction=False))
    glyf[name]=tp.glyph(); report[ch]=adds
print(report)
# names
for rec in inst['name'].names:
    if rec.nameID in (1,4,16): rec.string='OTHER Display'
    if rec.nameID==6: rec.string='OTHERDisplay-Regular'
    if rec.nameID==3: rec.string='OTHER Display; thorned cut of Imbue (OFL)'
inst.flavor='woff2'; inst.save('other-display.woff2'); print('saved')
