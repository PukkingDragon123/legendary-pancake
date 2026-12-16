# pixel_tools.py CMD IN OUT [opts]: downsample --scale 8 | quantize --pal pal.json | cleanup [--keep "#fff,.."] | outline [--selout] | preview --scale 4
import json, argparse, colorsys
from collections import Counter
from PIL import Image
ap=argparse.ArgumentParser(); ap.add_argument('cmd'); ap.add_argument('inp'); ap.add_argument('out')
ap.add_argument('--scale',type=int,default=8); ap.add_argument('--pal',default=''); ap.add_argument('--keep',default=''); ap.add_argument('--selout',action='store_true')
a=ap.parse_args(); im=Image.open(a.inp).convert('RGBA'); W,H=im.size; px=im.load()
hx=lambda h:tuple(int(h.strip()[i:i+2],16) for i in (1,3,5))
def nb(x,y):
    for dx,dy in ((1,0),(-1,0),(0,1),(0,-1)):
        if 0<=x+dx<W and 0<=y+dy<H: yield x+dx,y+dy,dx,dy
if a.cmd=='downsample':
    s=a.scale; o=Image.new('RGBA',(W//s,H//s),(0,0,0,0)); op=o.load()
    for by in range(H//s):
        for bx in range(W//s):
            cs=[px[bx*s+i,by*s+j] for j in range(s) for i in range(s)]; vis=[c[:3] for c in cs if c[3]>=128]
            if len(vis)*2>=len(cs): op[bx,by]=Counter(vis).most_common(1)[0][0]+(255,)
    o.save(a.out)
elif a.cmd=='quantize':
    P=[hx(h) for h in json.load(open(a.pal))]
    for y in range(H):
        for x in range(W):
            c=px[x,y]; px[x,y]=(min(P,key=lambda p:sum((p[i]-c[i])**2 for i in range(3)))+(255,)) if c[3]>=128 else (0,0,0,0)
    im.save(a.out)
elif a.cmd=='cleanup':
    keep={hx(h) for h in a.keep.split(',') if h.strip()}; src=im.copy(); sp=src.load()
    for y in range(H):
        for x in range(W):
            c=sp[x,y]
            if c[3] and c[:3] in keep: continue
            ns=[sp[u,v] for u,v,_,_ in nb(x,y)]
            if ns and not any(n==c for n in ns):
                top,k=Counter(ns).most_common(1)[0]
                if k>=3: px[x,y]=top
    im.save(a.out)
elif a.cmd=='outline':
    src=im.copy(); sp=src.load()
    for y in range(H):
        for x in range(W):
            if sp[x,y][3]: continue
            ns=[(sp[u,v],dx,dy) for u,v,dx,dy in nb(x,y) if sp[u,v][3]]
            if not ns: continue
            c=Counter(n[0] for n in ns).most_common(1)[0][0]; h,s,v=colorsys.rgb_to_hsv(*(q/255 for q in c[:3]))
            lit=a.selout and any(dx>0 or dy>0 for _,dx,dy in ns)
            d=((0.72-h+0.5)%1)-0.5; h=(h+d*0.15)%1; s=min(1,s*1.1+0.1); v=v*(0.6 if lit else 0.3)
            px[x,y]=tuple(int(q*255) for q in colorsys.hsv_to_rgb(h,s,v))+(255,)
    im.save(a.out)
elif a.cmd=='preview':
    im.resize((W*a.scale,H*a.scale),Image.NEAREST).save(a.out)
