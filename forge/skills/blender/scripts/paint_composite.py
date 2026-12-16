# paint_composite.py MAPS_DIR PALETTE.json OUT.png [--seed 1] [--strokes strokes.png]
# required maps: matid, ao, curv (128=flat), up, height; optional (seamless, preferred): noise, light, strokes.
# PALETTE.json: {"0":["#2b1d3a","#5a3a4f","#9a5a4a","#d99a5a","#f6d98a"], ...}  ramp per material id, dark->light, hue-shifted.
import os, json, argparse, numpy as np, cv2
ap=argparse.ArgumentParser(); ap.add_argument('maps'); ap.add_argument('pal'); ap.add_argument('out')
ap.add_argument('--seed',type=int,default=1); ap.add_argument('--strokes',default='')
a=ap.parse_args(); P_=lambda n: f'{a.maps}/{n}.png'
rd=lambda n: cv2.imread(P_(n),cv2.IMREAD_GRAYSCALE); opt=lambda n: rd(n)/255. if os.path.exists(P_(n)) else None
mid=rd('matid'); ao=rd('ao')/255.; cv=rd('curv')/255.; up=rd('up')/255.; ht=rd('height')/255.; nz=opt('noise'); lt=opt('light')
P={int(k):np.array([[int(h[i:i+2],16) for i in (5,3,1)] for h in v],np.float32) for k,v in json.load(open(a.pal)).items()}
rng=np.random.default_rng(a.seed); H,W=mid.shape
low=lambda s: cv2.resize(rng.random((H//s+1,W//s+1)).astype(np.float32),(W,H),interpolation=cv2.INTER_CUBIC)
n1=cv2.GaussianBlur(nz.astype(np.float32),(0,0),3) if nz is not None else low(24); n2=nz if nz is not None else low(6)
n3=cv2.GaussianBlur(nz.astype(np.float32),(0,0),8) if nz is not None else low(32)
key,kw=(lt,0.75) if lt is not None else (up,0.55)
edge=np.clip((cv-0.55)/0.15,0,1)*np.clip((n2-0.25)/0.2,0,1); cav=np.clip((0.45-cv)/0.15,0,1)
t=np.clip(0.5+kw*(key-0.5)+0.20*(ht-0.5)+0.06*(n1-0.5)+0.35*edge-0.30*cav-0.35*(1-ao),0,1)
out=np.zeros((H,W,3),np.float32)
for k,ramp in P.items():
    m=mid==k
    if not m.any(): continue
    n=len(ramp); x=t[m]*(n-1); lo=np.minimum(x.astype(int),n-2); f=x-lo; f=f*f*(3-2*f)
    out[m]=ramp[lo]*(1-f)[:,None]+ramp[lo+1]*f[:,None]
o8=np.clip(out,0,255).astype(np.uint8); hsv=cv2.cvtColor(o8,cv2.COLOR_BGR2HSV).astype(np.int16)
hsv[...,0]=(hsv[...,0]+np.round((n3-0.5)*6).astype(np.int16))%180; o8=cv2.cvtColor(hsv.astype(np.uint8),cv2.COLOR_HSV2BGR)
sf=a.strokes or (P_('strokes') if os.path.exists(P_('strokes')) else '')
if sf:
    s=cv2.resize(cv2.imread(sf,cv2.IMREAD_GRAYSCALE),(W,H)).astype(np.float32)/127.5-1
    o8=np.clip(o8*(1+0.15*s[...,None]),0,255).astype(np.uint8)
bg=~np.isin(mid,list(P))
if bg.any() and (~bg).any():
    _,lab=cv2.distanceTransformWithLabels(bg.astype(np.uint8),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
    lut=np.zeros((lab.max()+1,3),np.uint8); lut[lab[~bg]]=o8[~bg]; o8[bg]=lut[lab[bg]]
cv2.imwrite(a.out,o8); print(a.out,W,H)
