# organic_icon.py SPEC.json OUT.png  Native-res organic pixel icon: wobbly blob/poly silhouettes, per-pixel height-field light,
# smooth shiny forms or crystal cells (per-cell materials via "mats"), clustered speckle ("grain" 1 or 2), gamma for darker shadows.
# SPEC: {"size":32,"seed":1,"gamma":1.45,"sparkle":0,"light":[-0.6,-0.7,0.75],"ramps":{"rock":[8 steps dark..light],"gem":[..]},
#  "parts":[{"mat":"rock","blobs":[[cx,cy,rx,ry]],"wobble":0.16,"speckle":0.12,"grain":1,"bumps":12},
#           {"mat":"gem","blobs":[[..]],"wobble":0.1,"bumps":1.5,"lumpy":3,"shiny":true,"speckle":0.03,"grain":1},
#           {"mat":"gem","mats":["gem","gemB"],"poly":[[x,y],..],"style":"crystal","cells":12}]}
# Then pixel_polish.py -> pixel_tools.py outline.
import json, sys, math, numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
sp=json.load(open(sys.argv[1])); n=sp.get('size',32); SS=4; N=n*SS; rng=np.random.default_rng(sp.get('seed',1))
L=np.array(sp.get('light',[-0.6,-0.7,0.75]),float); L/=np.linalg.norm(L); Hh=L+np.array([0,0,1.]); Hh/=np.linalg.norm(Hh)
yy,xx=(np.mgrid[0:N,0:N]+0.5)/SS
hx=lambda h:tuple(int(h[i:i+2],16) for i in (1,3,5))
names=list(sp['ramps']); R=[[hx(c) for c in sp['ramps'][k]] for k in names]
V=np.zeros((N,N)); M=np.zeros((N,N),np.int16); CR=np.zeros((N,N),bool)
def shape(p):
    wob=p.get('wobble',0.2); m=np.zeros((N,N),bool)
    for cx,cy,rx,ry in p.get('blobs',[]):
        ang=np.arctan2(yy-cy,xx-cx); ph=rng.random(3)*6.28
        r=1+wob*(0.5*np.sin(3*ang+ph[0])+0.3*np.sin(5*ang+ph[1])+0.2*np.sin(9*ang+ph[2]))
        m|=((xx-cx)/rx)**2+((yy-cy)/ry)**2<=r**2
    if p.get('poly'):
        im=Image.new('L',(N,N),0); ImageDraw.Draw(im).polygon([(x*SS,y*SS) for x,y in p['poly']],fill=255)
        f=ndi.gaussian_filter(np.asarray(im,float)/255,SS*0.9)+(ndi.gaussian_filter(rng.random((N,N)),SS*1.2)-0.5)*wob*2
        m|=f>0.5
    return m
for p in sp['parts']:
    m=shape(p)
    if not m.any(): continue
    d=ndi.distance_transform_edt(m)/SS; h=np.sqrt(np.clip(d/max(d.max(),1e-6),0,1))*p.get('z',1)*6
    if p.get('style')=='crystal':
        k=p.get('cells',6); ys,xs=yy[m],xx[m]; idx=rng.choice(len(xs),min(k,len(xs)),replace=False); pts=np.c_[xs[idx],ys[idx]]
        cell=np.argmin((xx[...,None]-pts[:,0])**2+(yy[...,None]-pts[:,1])**2,axis=2); cx0,cy0=xs.mean(),ys.mean()
        nrm=np.zeros((N,N,3)); nrm[...,2]=1; MM=np.full((N,N),names.index(p['mat'])+1,np.int16); mats=p.get('mats',[p['mat']])
        for i,(px_,py_) in enumerate(pts):
            MM[cell==i]=names.index(mats[int(rng.integers(len(mats)))])+1
            dx,dy=px_-cx0,py_-cy0; r=math.hypot(dx,dy)+1e-6; t=math.radians(rng.uniform(20,60))
            nrm[cell==i]=[dx/r*math.sin(t),dy/r*math.sin(t),math.cos(t)]
    else:
        MM=np.full((N,N),names.index(p['mat'])+1,np.int16)
        hb=h+ndi.gaussian_filter(rng.random((N,N)),SS*p.get('lumpy',1.5))*p.get('bumps',8)
        gy,gx=np.gradient(hb); nrm=np.dstack([-gx*SS,-gy*SS,np.ones((N,N))])
    nrm/=np.linalg.norm(nrm,axis=2,keepdims=True)
    lam=np.clip(nrm@L,0,1); ao=np.clip(0.6+d/4,0,1); v=0.18+0.75*lam*ao
    if p.get('style')=='crystal' or p.get('shiny'): v=0.2+0.62*v+0.32*np.clip(nrm@Hh,0,1)**30; CR|=m
    sk=p.get('speckle',0)
    if sk:
        g=p.get('grain',2); cl=np.kron(rng.random((n//g+1,n//g+1)),np.ones((g*SS,g*SS)))[:N,:N]; v=v+np.where(cl>1-sk,0.16,np.where(cl<sk,-0.14,0))
    V[m]=np.clip(v[m],0,1); M[m]=MM[m]
    if p.get('style')!='crystal' and not p.get('shiny'): CR&=~m
V=V**sp.get('gamma',1.0)
o=Image.new('RGBA',(n,n),(0,0,0,0)); px=o.load(); best=[]
for by in range(n):
    for bx in range(n):
        bm=M[by*SS:(by+1)*SS,bx*SS:(bx+1)*SS]
        if (bm>0).sum()*2<bm.size: continue
        vals,cnt=np.unique(bm[bm>0],return_counts=True); mat=vals[cnt.argmax()]; r=R[mat-1]
        v=V[by*SS:(by+1)*SS,bx*SS:(bx+1)*SS][bm==mat].mean(); px[bx,by]=r[min(len(r)-1,int(v*len(r)))]+(255,)
        if CR[by*SS:(by+1)*SS,bx*SS:(bx+1)*SS].mean()>0.5: best.append((v,bx,by,mat))
for v,bx,by,mat in sorted(best,reverse=True)[:sp.get('sparkle',2)]: px[bx,by]=R[mat-1][-1]+(255,)
o.save(sys.argv[2]); print(sys.argv[2])
