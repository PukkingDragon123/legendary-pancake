# lineup.py OUT.jpg KEY.json --anchors DIR --cands DIR [--n 8] [--seed 0]  |  lineup.py --score KEY.json "3,7,12"
# Same framing/background/size for both sets. Never show KEY.json to the critic. PASS when detection - false alarms <= 25%.
import os, sys, json, random, argparse
from PIL import Image, ImageDraw
ap=argparse.ArgumentParser(); ap.add_argument('out',nargs='?'); ap.add_argument('key',nargs='?'); ap.add_argument('--anchors'); ap.add_argument('--cands')
ap.add_argument('--n',type=int,default=8); ap.add_argument('--seed',type=int,default=0); ap.add_argument('--score',nargs=2,metavar=('KEY','PICKS'))
a=ap.parse_args()
if a.score:
    k=json.load(open(a.score[0])); picked={int(x) for x in a.score[1].split(',') if x.strip()}
    c={int(i) for i,s in k.items() if s=='cand'}; hit=len(picked&c)/max(1,len(c)); fa=len(picked-c)/max(1,len(k)-len(c))
    print(f'detected {hit:.0%}, false alarms {fa:.0%} ->','PASS' if hit-fa<=0.25 else 'FAIL'); sys.exit(0)
ls=lambda d:[os.path.join(d,f) for f in sorted(os.listdir(d)) if f.lower().endswith(('.png','.jpg','.jpeg','.webp'))]
rnd=random.Random(a.seed); A,C=ls(a.anchors),ls(a.cands)
items=[(f,'anchor') for f in rnd.sample(A,min(a.n,len(A)))]+[(f,'cand') for f in rnd.sample(C,min(a.n,len(C)))]; rnd.shuffle(items)
cols,cell=4,256; rows=-(-len(items)//cols); g=Image.new('RGB',(cols*cell,rows*cell),(24,24,24)); dr=ImageDraw.Draw(g)
for i,(f,_) in enumerate(items):
    im=Image.open(f).convert('RGB'); im.thumbnail((cell-8,cell-8)); x,y=(i%cols)*cell,(i//cols)*cell
    g.paste(im,(x+(cell-im.width)//2,y+(cell-im.height)//2)); dr.text((x+4,y+4),str(i),fill=(255,255,0))
g.thumbnail((1024,1024)); g.save(a.out,quality=85); json.dump({str(i):s for i,(_,s) in enumerate(items)},open(a.key,'w')); print(a.out,len(items))
