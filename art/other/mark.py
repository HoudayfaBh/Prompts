import json, sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
import pathops
f=TTFont('imbue-latin-opsz-normal.woff2')
inst=instantiateVariableFont(f,{'wght':560,'opsz':100})
gs=inst.getGlyphSet(); cmap=inst.getBestCmap()
C=718  # the thorn line
def thorn(x0,dirn,c=C,h=150,reach=92,drop=46):
    # base on the stem edge from c-h*.45 to c+h*.55, apex out and slightly down
    p=pathops.Path(); pen=p.getPen()
    s=dirn; top=c+h*.55; bot=c-h*.45; ax=x0-s*reach; ay=c-drop
    pen.moveTo((x0+s*14,top))
    pen.qCurveTo((x0-s*reach*.25,c+h*.05),(ax,ay))
    pen.qCurveTo((x0-s*reach*.35,c-drop*.55),(x0+s*14,bot))
    pen.closePath(); return p
SP={ # (x, dir) dir=+1 thorn points left (outward from a left edge), -1 points right
 'A':{'O':[(56,1),(706,-1)],'T':[(270,1),(466,-1)],'H':[(134,1),(746,-1)],'E':[(134,1)],'R':[(138,1)]},
 'B':{'O':[],'T':[],'H':[(134,1)],'E':[(134,1)],'R':[(138,1)]},
 'C':{'O':[],'T':[(270,1),(466,-1)],'H':[(134,1),(746,-1)],'E':[(134,1)],'R':[(138,1)]},
}
def build(v):
    out=[];x=0
    for ch in 'OTHER':
        g=gs[cmap[ord(ch)]]; p=pathops.Path(); g.draw(p.getPen(glyphSet=gs) if False else p.getPen())
        for (sx,d) in SP[v][ch]:
            p=pathops.op(p,thorn(sx,d),pathops.PathOp.UNION)
        sp=SVGPathPen(None); p.draw(sp)
        out.append((x,sp.getCommands())); x+=g.width
    return out,x
if __name__=='__main__':
    rows=''; y=0
    for v in 'ABC':
        parts,w=build(v)
        rows+=f'<g transform="translate(60 {y+1500}) scale(1 -1.18)">'+''.join(f'<path transform="translate({x} 0)" d="{d}"/>' for x,d in parts)+'</g>'
        y+=1900
    svg=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -100 {w+120} {y+100}" width="{(w+120)/3}" height="{(y+100)/3}"><rect y="-100" width="100%" height="200%" fill="#20200f"/><g fill="#f4ead0">{rows}</g></svg>'
    open('variants.svg','w').write(svg)
