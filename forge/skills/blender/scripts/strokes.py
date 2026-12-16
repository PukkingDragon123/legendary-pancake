# strokes.py W H OUT.png [--n 1400] [--angle 80] [--seed 1]  tapered brush-stroke texture (128 = neutral) for the triplanar bake
import argparse, math, random
from PIL import Image, ImageDraw, ImageFilter
ap=argparse.ArgumentParser(); ap.add_argument('W',type=int); ap.add_argument('H',type=int); ap.add_argument('out')
ap.add_argument('--n',type=int,default=1400); ap.add_argument('--angle',type=float,default=80); ap.add_argument('--seed',type=int,default=1)
a=ap.parse_args(); rnd=random.Random(a.seed); im=Image.new('L',(a.W,a.H),128); d=ImageDraw.Draw(im)
for _ in range(a.n):
    x,y=rnd.random()*a.W,rnd.random()*a.H; L=rnd.uniform(.03,.09)*a.W; w=rnd.uniform(.004,.012)*a.W
    ang=math.radians(a.angle+rnd.gauss(0,12)); dx,dy=math.cos(ang),math.sin(ang); nx,ny=-dy,dx
    p0=(x-dx*L/2,y-dy*L/2); p1=(x+dx*L/2,y+dy*L/2); g=max(0,min(255,int(128+rnd.gauss(0,22))))
    d.polygon([(p0[0]+nx*w*.2,p0[1]+ny*w*.2),(x+nx*w,y+ny*w),p1,(x-nx*w,y-ny*w),(p0[0]-nx*w*.2,p0[1]-ny*w*.2)],fill=g)
im.filter(ImageFilter.GaussianBlur(max(1,a.W/1024))).save(a.out)
