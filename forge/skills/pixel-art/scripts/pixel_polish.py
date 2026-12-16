# pixel_polish.py IN.png RAMPS.json OUT.png [--gems gem,gemC] [--flecks 5] [--rim 2] [--seed 1]
# Hand-pixel finishing pass (run before outline). Every pixel must be a color from RAMPS.json ({"name":[dark..light]}).
#  rim: 1px highlight inside the lit top/left edge (+RIM steps) | shadow: 1px darker inside the bottom/right edge |
#  flecks: N deliberate light pixels in gem materials, mid-tone areas, lit side first, >=3px apart
import json, argparse, random
from PIL import Image
ap=argparse.ArgumentParser(); ap.add_argument('inp'); ap.add_argument('ramps'); ap.add_argument('out')
ap.add_argument('--gems',default=''); ap.add_argument('--flecks',type=int,default=5); ap.add_argument('--rim',type=int,default=2); ap.add_argument('--seed',type=int,default=1)
a=ap.parse_args(); R=json.load(open(a.ramps)); hx=lambda h:tuple(int(h[i:i+2],16) for i in (1,3,5))
lut={hx(c):(k,i) for k,v in R.items() for i,c in enumerate(v)}; RR={k:[hx(c) for c in v] for k,v in R.items()}
im=Image.open(a.inp).convert('RGBA'); W,H=im.size; src=im.copy(); sp=src.load(); px=im.load(); rnd=random.Random(a.seed)
op=lambda x,y: 0<=x<W and 0<=y<H and sp[x,y][3]>0
gems=set(g for g in a.gems.split(',') if g); cand=[]
for y in range(H):
    for x in range(W):
        if not op(x,y) or sp[x,y][:3] not in lut: continue
        k,i=lut[sp[x,y][:3]]; n=len(RR[k])
        if not op(x,y-1) or not op(x-1,y): i=min(n-1,i+a.rim)
        elif not op(x,y+1) or not op(x+1,y): i=max(0,i-1)
        elif k in gems and 2<=i<=n-4: cand.append((x+y+rnd.uniform(-6,6),x,y,k))
        px[x,y]=RR[k][i]+(255,)
picked=[]
for _,x,y,k in sorted(cand):
    if len(picked)>=a.flecks: break
    if all(abs(x-u)+abs(y-v)>=3 for u,v in picked): picked.append((x,y)); px[x,y]=RR[k][-2]+(255,)
im.save(a.out); print(a.out,len(picked),'flecks')
