# bb_build.py TEMPLATE.bbmodel SPEC.json OUT.bbmodel [--px 1]   (TEMPLATE = any .bbmodel from the user's Blockbench version)
# SPEC: {"name":"..","seed":1,"palette":{"skin":[dark..light],"bark":{"ramp":[..],"pattern":"planks","edge":true}},
#        "bones":[{"name":"head","pivot":[0,24,0],"parent":null,"cubes":[{"from":[..],"to":[..],"mat":"skin","rot":[0,0,0],"inflate":0,"decals":{"south":"face.png"}}]}]}
# patterns: spots|stripes|planks|bricks|noise. One material per body part so limbs don't merge into the torso.
import json, uuid, copy, base64, io, random, math, argparse
from PIL import Image
ap=argparse.ArgumentParser(); ap.add_argument('tpl'); ap.add_argument('spec'); ap.add_argument('out'); ap.add_argument('--px',type=float,default=1.0)
a=ap.parse_args(); T=json.load(open(a.tpl,encoding='utf-8')); S=json.load(open(a.spec)); seed=S.get('seed',1); rnd=random.Random(seed)
FA={'north':(0,1),'south':(0,1),'east':(2,1),'west':(2,1),'up':(0,2),'down':(0,2)}
TONE={'up':-1,'south':-2,'east':-2,'north':-3,'west':-3,'down':-4}
hexc=lambda h:tuple(int(h[i:i+2],16) for i in (1,3,5))+(255,)
def pdelta(p,X,Y):
    if p=='stripes': return -1 if (Y//3)%2 else 0
    if p=='planks': return -1 if Y%4==3 or (X+7*(Y//4))%11==0 else 0
    if p=='bricks': return -1 if Y%3==2 or (X+(Y//3%2)*3)%6==5 else 0
    if p=='spots': return -1 if hash((X//3,Y//3,seed))%5==0 else 0
    if p=='noise': return rnd.choice((-1,0,0,1))
    return 0
faces=[]
for b in S['bones']:
    for c in b['cubes']:
        sz=[abs(c['to'][i]-c['from'][i]) for i in range(3)]
        for fn,(u,v) in FA.items(): faces.append([c,fn,max(1,round(sz[u]*a.px)),max(1,round(sz[v]*a.px))])
area=sum(f[2]*f[3] for f in faces)
W=2**math.ceil(math.log2(max(16,math.sqrt(area*1.4),max(f[2] for f in faces))))
x=y=rowh=0
for f in sorted(faces,key=lambda f:-f[3]):
    if x+f[2]>W: x=0; y+=rowh; rowh=0
    f.append((x,y)); x+=f[2]; rowh=max(rowh,f[3])
H=2**math.ceil(math.log2(max(16,y+rowh))); atlas=Image.new('RGBA',(W,H),(0,0,0,0))
for c,fn,w,h,(x,y) in faces:
    M=S['palette'][c['mat']]; D=M if isinstance(M,dict) else {'ramp':M}
    ramp=[hexc(q) for q in D['ramp']]; n=len(ramp); i=max(0,n+TONE[fn]); side=fn not in ('up','down')
    for yy in range(h):
        for xx in range(w):
            if side and h>=4: k=i+1-round(2*yy/(h-1))
            elif side: k=i+1 if yy==0 else (i-1 if yy==h-1 and h>2 else i)
            else: k=i
            k+=pdelta(D.get('pattern'),xx,yy)
            if D.get('edge') and (xx in (0,w-1) or yy in (0,h-1)) and rnd.random()<0.6: k-=1
            if rnd.random()<0.05: k+=rnd.choice((-1,1))
            atlas.putpixel((x+xx,y+yy),ramp[max(0,min(n-1,k))])
    d=(c.get('decals') or {}).get(fn)
    if d: atlas.alpha_composite(Image.open(d).convert('RGBA').resize((w,h),Image.NEAREST),(x,y))
uvmap={(id(c),fn):(x,y,w,h) for c,fn,w,h,(x,y) in faces}
tplE=next((e for e in T.get('elements',[]) if e.get('type','cube')=='cube'),{})
tplN=next((n for n in T.get('outliner',[]) if isinstance(n,dict)),{})
tplG=(T.get('groups') or [None])[0]
els=[]; nodes={}; groups=[]
for b in S['bones']:
    gid=str(uuid.uuid4()); kids=[]
    for c in b['cubes']:
        e=copy.deepcopy(tplE); e.pop('uv_offset',None)
        e.update({'name':c.get('name',b['name']),'uuid':str(uuid.uuid4()),'from':c['from'],'to':c['to'],'origin':c.get('origin',b['pivot'])})
        if 'box_uv' in e: e['box_uv']=False
        if any(c.get('rot',[0,0,0])): e['rotation']=c['rot']
        else: e.pop('rotation',None)
        if c.get('inflate'): e['inflate']=c['inflate']
        else: e.pop('inflate',None)
        e['faces']={}
        for fn in FA:
            x,y,w,h=uvmap[(id(c),fn)]; fd=copy.deepcopy((tplE.get('faces') or {}).get(fn,{})); fd.pop('rotation',None)
            fd.update(uv=[x,y,x+w,y+h],texture=0); e['faces'][fn]=fd
        els.append(e); kids.append(e['uuid'])
    node={k:copy.deepcopy(v) for k,v in tplN.items() if k!='children'}; node.update(uuid=gid,children=kids)
    if 'name' in tplN or tplG is None: node['name']=b['name']
    if 'origin' in tplN or tplG is None: node['origin']=b['pivot']
    if tplG is not None:
        g=copy.deepcopy(tplG); g.pop('children',None); g.update(uuid=gid,name=b['name'],origin=b['pivot']); groups.append(g)
    nodes[b['name']]=(node,b.get('parent'))
roots=[]
for name,(node,parent) in nodes.items(): (nodes[parent][0]['children'] if parent in nodes else roots).append(node)
buf=io.BytesIO(); atlas.save(buf,'PNG'); atlas.save(a.out.rsplit('.',1)[0]+'_atlas.png')
tx=copy.deepcopy((T.get('textures') or [{}])[0])
tx.update(name=S['name']+'.png',width=W,height=H,uv_width=W,uv_height=H,uuid=str(uuid.uuid4()),
          source='data:image/png;base64,'+base64.b64encode(buf.getvalue()).decode())
for k in ('path','relative_path'):
    if k in tx: tx[k]=''
T.update(name=S['name'],elements=els,outliner=roots,textures=[tx],animations=[],resolution={'width':W,'height':H})
if tplG is not None: T['groups']=groups
json.dump(T,open(a.out,'w',encoding='utf-8')); print(a.out,len(els),'cubes',W,'x',H)
