# lit_icon.py  library for cut/hard pixel icons (3D-to-pixel): facets with real normals, light, shine, env reflection.
# from lit_icon import Icon,to_pixels; I=Icon(); I.fan(pts,center,tilt=55,fire=(1,)); I.facet(pts,normal,'gem'); I.rockblob(pts,seed)
# V,M=I.render(); to_pixels(V,M,{1:gem_ramp,2:rock_ramp,3:fire_ramp}).save(..)  (ramps = lists of RGB tuples)
# fan(): auto-facets a polygon around an inner point (flip=-1 for the table seen through the stone). Then pixel_polish -> outline.
import numpy as np, math
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
S=8; N=32*S
L=np.array([-0.55,-0.65,0.75]); L/=np.linalg.norm(L); Hh=L+np.array([0,0,1.]); Hh/=np.linalg.norm(Hh)
def nrm(v): v=np.array(v,float); return v/np.linalg.norm(v)
class Icon:
    def __init__(s): s.id=Image.new('I',(N,N),0); s.d=ImageDraw.Draw(s.id); s.f={}; s.k=0; s.rock=np.zeros((N,N),bool)
    def facet(s,pts,n,mat='gem'):
        s.k+=1; s.d.polygon([(x*S,y*S) for x,y in pts],fill=s.k); s.f[s.k]=(nrm(n),mat); return s.k
    def fan(s,pts,c,tilt=50,mat='gem',flip=1,fire=()):
        t=math.radians(tilt); n=len(pts)
        for i in range(n):
            a,b=pts[i],pts[(i+1)%n]; dx,dy=(a[0]+b[0])/2-c[0],(a[1]+b[1])/2-c[1]; r=math.hypot(dx,dy) or 1
            s.facet([a,b,c],(flip*dx/r*math.sin(t),flip*dy/r*math.sin(t),math.cos(t)),'fire' if i in fire else mat)
    def rockblob(s,pts,seed=0):
        m=Image.new('L',(N,N),0); ImageDraw.Draw(m).polygon([(x*S,y*S) for x,y in pts],fill=255); s.rock|=np.array(m)>0; s.seed=seed
    def render(s):
        idm=np.array(s.id); V=np.zeros((N,N)); M=np.zeros((N,N),np.uint8)
        for k,(n,mat) in s.f.items():
            m=idm==k
            if not m.any(): continue
            lam=max(0,n@L); spec=max(0,n@Hh)**24; r=2*n[2]*n-np.array([0,0,1.])
            env=0.9 if -0.8<r[1]<-0.3 else (0.12 if r[1]>0.25 else 0.45)
            V[m]=min(1,0.22+0.4*lam+0.36*env+0.7*spec); M[m]={'gem':1,'fire':3,'rockf':2}[mat]
        if s.rock.any():
            rng=np.random.default_rng(getattr(s,'seed',0)); dist=ndi.distance_transform_edt(s.rock)
            h=np.sqrt(np.clip(dist/dist.max(),0,1))*30+ndi.gaussian_filter(rng.random((N,N)),6)*60+ndi.gaussian_filter(rng.random((N,N)),2)*10
            gy,gx=np.gradient(h); nn=np.dstack([-gx,-gy,np.ones_like(h)*1.2]); nn/=np.linalg.norm(nn,axis=2,keepdims=True)
            lam=np.clip(nn@L,0,1); ao=np.clip(dist/(6*S),0.6,1)
            rv=np.clip(0.22+0.78*lam*ao,0,1); free=s.rock&(M==0); V[free]=rv[free]; M[free]=2
        return V,M
def to_pixels(V,M,ramps):
    o=Image.new('RGBA',(32,32),(0,0,0,0)); p=o.load()
    for by in range(32):
        for bx in range(32):
            bm=M[by*S:(by+1)*S,bx*S:(bx+1)*S]; bv=V[by*S:(by+1)*S,bx*S:(bx+1)*S]
            if (bm>0).sum()*2<bm.size: continue
            vals,cnt=np.unique(bm[bm>0],return_counts=True); mat=vals[cnt.argmax()]
            r=ramps[mat]; v=bv[bm==mat].mean(); p[bx,by]=r[min(len(r)-1,int(v*len(r)))]+(255,)
    return o
