# style_dna.py build REFDIR DNA.json | check DNA.json IMG_OR_DIR...   (same scale/framing/background as the refs)
import sys, os, json
import numpy as np
from PIL import Image, ImageFilter
def load(p):
    fs=[os.path.join(p,f) for f in sorted(os.listdir(p))] if os.path.isdir(p) else [p]
    for f in fs:
        if f.lower().endswith(('.png','.jpg','.jpeg','.webp')):
            try: im=Image.open(f).convert('RGB'); im.thumbnail((256,256)); yield f,im
            except Exception: pass
def feats(im):
    hsv=np.asarray(im.convert('HSV'),np.float32)/255; h,s,v=hsv[...,0],hsv[...,1],hsv[...,2]
    e=np.asarray(im.convert('L').filter(ImageFilter.FIND_EDGES),np.float32)/255
    _,c=np.unique((np.asarray(im)//32).reshape(-1,3),axis=0,return_counts=True); c=np.sort(c)[::-1]
    return {'sat':float(s.mean()),'val':float(v.mean()),'contrast':float(v.std()),'edges':float(e.mean()),
            'flat':float(c[:8].sum()/c.sum()),'warm':float((((h<0.17)|(h>0.92))&(s>0.2)).mean())}
def palette(ims,k=16):
    rng=np.random.default_rng(0); px=np.concatenate([np.asarray(i).reshape(-1,3)[::7] for i in ims]).astype(np.float32)
    px=px[rng.choice(len(px),min(len(px),40000),replace=False)]; c=px[rng.choice(len(px),k,replace=False)]
    for _ in range(15):
        l=((px[:,None]-c[None])**2).sum(-1).argmin(1)
        c=np.array([px[l==i].mean(0) if (l==i).any() else c[i] for i in range(k)])
    o=np.argsort(-np.bincount(l,minlength=k)); return ['#%02x%02x%02x'%tuple(int(x) for x in c[i]) for i in o]
def pdist(im,pal):
    P=np.array([[int(h[i:i+2],16) for i in (1,3,5)] for h in pal],np.float32); px=np.asarray(im).reshape(-1,3)[::5].astype(np.float32)
    return float(np.sqrt(((px[:,None]-P[None])**2).sum(-1).min(1)).mean())
if sys.argv[1]=='build':
    ims=[im for _,im in load(sys.argv[2])]; pal=palette(ims); F=[dict(feats(i),pdist=pdist(i,pal)) for i in ims]
    dna={k:{'mean':float(np.mean([f[k] for f in F])),'std':float(np.std([f[k] for f in F]))+1e-3} for k in F[0]}
    dna.update(palette=pal,n=len(ims)); json.dump(dna,open(sys.argv[3],'w'),indent=1); print(len(ims),'refs',pal[:8])
else:
    dna=json.load(open(sys.argv[2])); bad=0
    for p in sys.argv[3:]:
        for f,im in load(p):
            x=dict(feats(im),pdist=pdist(im,dna['palette'])); off={k:round((x[k]-dna[k]['mean'])/dna[k]['std'],1) for k in x}
            off={k:z for k,z in off.items() if abs(z)>2}; bad+=bool(off); print(('FAIL ' if off else 'ok   ')+os.path.basename(f),off or '')
    sys.exit(1 if bad else 0)
