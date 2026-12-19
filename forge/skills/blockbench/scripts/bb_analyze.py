# bb_analyze.py MODEL.bbmodel OUTDIR -> spec.json + textures/*.png (proportions, cuboid vocabulary, texel density, ramps, timing)
import sys, os, json, base64, io, colorsys, statistics as st
from collections import Counter
from PIL import Image
m=json.load(open(sys.argv[1],encoding='utf-8')); out=sys.argv[2]; os.makedirs(os.path.join(out,'textures'),exist_ok=True)
els={e['uuid']:e for e in m.get('elements',[]) if 'uuid' in e}
cubes=[e for e in els.values() if e.get('type','cube')=='cube' and 'from' in e]
texs=m.get('textures',[]); res=m.get('resolution',{})
gnames={g.get('uuid'):g.get('name') for g in m.get('groups',[]) if isinstance(g,dict)}
def tscale(i):
    t=texs[i] if isinstance(i,int) and 0<=i<len(texs) else {}
    w=t.get('width') or res.get('width',16); return w/(t.get('uv_width') or res.get('width') or w)
AX={'north':(0,1),'south':(0,1),'east':(2,1),'west':(2,1),'up':(0,2),'down':(0,2)}
dens=[]; mins=[]; rots=Counter(); infl=0
for e in cubes:
    f,t=e['from'],e['to']; size=[abs(t[i]-f[i]) for i in range(3)]; mins.append(min(size))
    rots.update(round(abs(x),1) for x in (e.get('rotation') or []) if x); infl+=bool(e.get('inflate'))
    for fn,fc in (e.get('faces') or {}).items():
        uv=fc.get('uv'); ax=AX.get(fn)
        if not uv or not ax or fc.get('texture') is None: continue
        s=tscale(fc['texture'])
        for k,axis in enumerate(ax):
            if size[axis]>=1: dens.append(abs(uv[k+2]-uv[k])*s/size[axis])
def bbox(es):
    lo=[min(min(e['from'][i],e['to'][i]) for e in es) for i in range(3)]; hi=[max(max(e['from'][i],e['to'][i]) for e in es) for i in range(3)]
    return [round(hi[i]-lo[i],2) for i in range(3)]
groups={}
def walk(n,acc):
    if isinstance(n,str):
        if n in els and 'from' in els[n]: acc.append(els[n])
    elif isinstance(n,dict):
        for c in n.get('children',[]): walk(c,acc)
def collect(nodes):
    for n in nodes:
        if isinstance(n,dict):
            acc=[]; walk(n,acc); name=n.get('name') or gnames.get(n.get('uuid')) or '?'
            if name in groups: name=f'{name}#{len(groups)}'
            if acc: groups[name]={'cubes':len(acc),'size':bbox(acc)}
            collect(n.get('children',[]))
collect(m.get('outliner',[]))
size=bbox(cubes) if cubes else [0,0,0]; H=size[1] or 1
heads=[g for k,g in groups.items() if 'head' in k.lower()]; head=max(heads,key=lambda g:g['size'][1]) if heads else None
spec={'cubes':len(cubes),'meshes':sum(1 for e in els.values() if e.get('type')=='mesh'),'bones':len(groups),
      'size_units':size,'height_blocks':round(H/16,2),'heads_tall':round(H/head['size'][1],2) if head and head['size'][1] else None,
      'parts':{k:{'cubes':g['cubes'],'size':g['size'],'h_ratio':round(g['size'][1]/H,3)} for k,g in groups.items()},
      'texel_density':{'median':round(st.median(dens),2),'min':round(min(dens),2),'max':round(max(dens),2)} if dens else None,
      'detail_ratio':round(sum(1 for x in mins if x<=1)/len(mins),2) if mins else 0,
      'rotations':dict(rots),'inflated':infl,'textures':{},'animations':[]}
for i,t in enumerate(texs):
    src=t.get('source') or ''
    if not src.startswith('data:image'): continue
    im=Image.open(io.BytesIO(base64.b64decode(src.split(',',1)[1]))).convert('RGBA'); im.save(os.path.join(out,'textures',f'{i}.png'))
    data=im.get_flattened_data() if hasattr(im,'get_flattened_data') else im.getdata()
    px=[c for c in data if c[3]>0]; cnt=Counter(c[:3] for c in px); bins={}
    for c,n in cnt.items():
        if n<3: continue
        h,s,v=colorsys.rgb_to_hsv(*(x/255 for x in c)); bins.setdefault(int(h*12) if s>0.15 else 'grey',set()).add(round(v*20))
    spec['textures'][t.get('name',str(i))]={'size':list(im.size),'unique':len(cnt),'top16':['#%02x%02x%02x'%c for c,_ in cnt.most_common(16)],
        'ramp_steps':{str(k):len(v) for k,v in bins.items()},'semi_alpha':sum(1 for c in px if c[3]<255)}
for a in m.get('animations',[]):
    kf=[k for an in (a.get('animators') or {}).values() for k in an.get('keyframes',[])]
    ts=sorted({round(k.get('time',0),3) for k in kf}); gaps=[b-x for x,b in zip(ts,ts[1:])]
    spec['animations'].append({'name':a.get('name'),'length':a.get('length'),'loop':a.get('loop'),'keys':len(kf),
        'median_gap_s':round(st.median(gaps),3) if gaps else None,
        'interp':dict(Counter(k.get('interpolation','linear') for k in kf)),'channels':dict(Counter(k.get('channel') for k in kf))})
json.dump(spec,open(os.path.join(out,'spec.json'),'w'),indent=1)
print(json.dumps({k:spec[k] for k in ('cubes','bones','height_blocks','heads_tall','texel_density','detail_ratio','inflated')}))
