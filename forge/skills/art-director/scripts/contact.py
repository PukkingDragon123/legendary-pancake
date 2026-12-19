# contact.py OUT.jpg SRC... [--cols 10] [--cell 100] [--label]  One <=1024px grid; --label numbers cells + writes OUT.jpg.txt
import os, argparse
from PIL import Image, ImageDraw
ap=argparse.ArgumentParser(); ap.add_argument('out'); ap.add_argument('src',nargs='+'); ap.add_argument('--cols',type=int,default=10)
ap.add_argument('--cell',type=int,default=100); ap.add_argument('--label',action='store_true')
a=ap.parse_args(); fs=[]
for s in a.src: fs+=[os.path.join(s,f) for f in sorted(os.listdir(s))] if os.path.isdir(s) else [s]
fs=[f for f in fs if f.lower().endswith(('.png','.jpg','.jpeg','.webp'))]
rows=-(-len(fs)//a.cols); g=Image.new('RGB',(a.cols*a.cell,max(rows,1)*a.cell),(24,24,24)); dr=ImageDraw.Draw(g)
for i,f in enumerate(fs):
    try:
        im=Image.open(f).convert('RGB'); im.thumbnail((a.cell,a.cell)); x,y=(i%a.cols)*a.cell,(i//a.cols)*a.cell
        g.paste(im,(x+(a.cell-im.width)//2,y+(a.cell-im.height)//2))
        if a.label: dr.text((x+3,y+2),str(i),fill=(255,255,0))
    except Exception: pass
g.thumbnail((1024,1024)); g.save(a.out,quality=82)
if a.label: open(a.out+'.txt','w').write('\n'.join(f'{i} {f}' for i,f in enumerate(fs)))
print(a.out,len(fs))
