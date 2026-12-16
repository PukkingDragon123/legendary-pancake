# Blender pipeline Claude can drive (blender/workflow)
Drive: live `uvx mcp-for-blender` + addon → `execute_blender_code`, `look`, `get_scene_info` (save first; localhost only) · headless `blender -b -P job.py -- args` · wheel `pip install bpy` (5.x = Python 3.13). Standard jobs → repo scripts (`bake_maps.py`, `paint_composite.py`, `turntable.py`, `export.py`); custom shaping → the ops below. All ops ran headless on bpy 5.2.6 LTS (Dec 2026), incl. a full skin→retopo→bake→paint→turntable→GLB/FBX run.

## Gotchas (each hit while testing)
- No GPU/EGL in cloud → EEVEE + Workbench renders abort; use Cycles CPU 32 spp. EEVEE id = `BLENDER_EEVEE` (4.2–4.4: `BLENDER_EEVEE_NEXT`). Shader-to-RGB toon is EEVEE-only → bake painted light into albedo instead.
- Holding `mesh.uv_layers…data` / `vertices` across `mode_set` → dangling pointer → random `free(): invalid pointer` crashes. Re-fetch after every mode switch.
- AO/EMIT bakes see every render-visible mesh: a coincident hi copy makes AO black → hide all but lo (+hi for NORMAL).
- `Pointiness` curvature is per-vertex → blotchy squares on low poly → `bake_maps.py` now bakes curv from inside/outside AO (fixed); for sharp hard-surface edges also try `curv_from_normal`.
- 5.x: `Action.fcurves` gone → `bpy_extras.anim_utils.action_get_channelbag_for_slot(act, slot).fcurves`; `Material.use_nodes` deprecated (always on). Crease = attribute `crease_edge` (4.0+).
- Curve modifier slides a mesh that moves while it is live → apply, then move. Smart UV on organic; sharp-edge seams + unwrap on hard surface (seams-only on a smooth mesh = one swirled island).
- Default AgX view desaturates paint → `Standard`. Unlit: Background shader → glTF `KHR_materials_unlit` (Sketchfab shadeless); Emission → black base + emissive (wrong). `Closest` → glTF NEAREST (pixel textures).
- Sketchfab faceCount includes outline shells/double-sided copies (WW1 Plane 3.85k tris → 7.7k listed). Budget without them.

## Stages → gate
| # | stage | settings | gate (fail = redo) |
|---|---|---|---|
| 1 | blockout | 1 u = 1 m; 3–7 primitives; big/med/small 60/30/10; ref image as camera bg | solid black silhouette reads at 64 px |
| 2 | organic shaping (no sculpt) | skin → lattice → soft_move → curve → subd+crease; bevel 2–5% of size | no straight silhouette edge >15%; limbs/planks taper ≥30% |
| 3 | retopo | hi = voxel 0.004–0.01 m (bake source); lo = quadriflow or manual to style budget | tris ≤ budget; ≥3 loops per joint |
| 4 | UV + texel density | px/m from the style file; pack ≥65% fill (else raise TD or lower res) | `td()` within ±10% on every object |
| 5 | bake | AO, GRADIENT, EDGE, NORMAL hi→lo; 16 px margin; Cycles 16–32 spp | no black blotches / ray misses |
| 6 | texture | `paint()` base → overpaint focal 20% (Blender texture paint, Krita, Aseprite) | style-file checklist |
| 7 | review | `turntable()` 8 views or `scripts/turntable.py` sheet | art-director gate vs refs |
| 8 | export | GLB web/Godot/Sketchfab; FBX Unity/Roblox; apply transforms | re-import: scale 1, tris logged, textures embedded |

## The 10 ops (paste into `execute_blender_code` or import as a module)
```python
import bpy,bmesh,math,numpy as np; from mathutils import Vector; D=bpy.data
def setup():  # 0 metres, Standard view (AgX dulls paint), Cycles CPU (no GPU needed)
    bpy.ops.wm.read_factory_settings(use_empty=True); S=bpy.context.scene; S.view_settings.view_transform='Standard'
    S.render.engine='CYCLES'; S.cycles.device='CPU'; S.cycles.samples=32; return S
def link(o): bpy.context.scene.collection.objects.link(o); return o
def sel(o,*more): bpy.ops.object.select_all(action='DESELECT'); [x.select_set(True) for x in (o,)+more]; bpy.context.view_layer.objects.active=o
def apply_all(o): sel(o); [bpy.ops.object.modifier_apply(modifier=m.name) for m in list(o.modifiers)]
def skin(name,pts,edges,radii,subd=2):  # 1 SKIN: organic body from a vertex skeleton, radii (x,y) per vertex
    me=D.meshes.new(name); me.from_pydata(pts,edges,[]); o=link(D.objects.new(name,me)); o.modifiers.new("Skin",'SKIN').branch_smoothing=0.6
    for v,r in zip(me.skin_vertices[0].data,radii): v.radius=r
    me.skin_vertices[0].data[0].use_root=True; o.modifiers.new("Sub",'SUBSURF').levels=subd; sel(o); bpy.ops.object.convert(target='MESH'); return o
def subd_crease(o,levels=2,deg=50,w=0.8):  # 2 SUBD+CREASE: crisp accents on edges sharper than deg
    bm=bmesh.new(); bm.from_mesh(o.data); cl=bm.edges.layers.float.get('crease_edge') or bm.edges.layers.float.new('crease_edge')
    for e in [e for e in bm.edges if len(e.link_faces)==2 and math.degrees(e.calc_face_angle())>deg]: e[cl]=w
    bm.to_mesh(o.data); bm.free(); m=o.modifiers.new("Sub",'SUBSURF'); m.levels=m.render_levels=levels; return m
def lattice(o,fn,res=(3,3,4)):  # 3 LATTICE: fn(co in -.5..+.5)->offset: sag, taper, S-bend, squash
    lt=D.lattices.new("L"); lt.points_u,lt.points_v,lt.points_w=res; lo=link(D.objects.new("L",lt))
    lo.location=sum((o.matrix_world@Vector(b) for b in o.bound_box),Vector())/8; lo.scale=o.dimensions*1.05
    for p in lt.points: p.co_deform=Vector(p.co_deform)+Vector(fn(Vector(p.co)))
    o.modifiers.new("Lat",'LATTICE').object=lo; return lo
def soft_move(o,center,radius,offset):  # 4 PROPORTIONAL EDIT without a viewport (smooth falloff)
    bm=bmesh.new(); bm.from_mesh(o.data); c,d=Vector(center),Vector(offset)
    for v in bm.verts: t=(v.co-c).length/radius; v.co+=d*(1-t)**2*(1+2*t) if t<1 else Vector()
    bm.to_mesh(o.data); bm.free()
def curve_deform(o,pts):  # 5 CURVE: mesh built along +X with many loops -> tail/horn/tentacle. Apply BEFORE moving the mesh
    cu=D.curves.new("C",'CURVE'); cu.dimensions='3D'; sp=cu.splines.new('BEZIER'); sp.bezier_points.add(len(pts)-1)
    for bp,co in zip(sp.bezier_points,pts): bp.co=co; bp.handle_left_type=bp.handle_right_type='AUTO'
    m=o.modifiers.new("Crv",'CURVE'); m.object=link(D.objects.new("C",cu)); m.deform_axis='POS_X'; return m.object
def retopo(o,faces=1500,voxel=0.006):  # 6 RETOPO: voxel hi (bake source) + quadriflow lo shrinkwrapped to hi
    hi=link(o.copy()); hi.data=o.data.copy(); hi.name=o.name+"_hi"; hi.modifiers.new("R",'REMESH').voxel_size=voxel; apply_all(hi)
    lo=link(o.copy()); lo.data=o.data.copy(); lo.name=o.name+"_lo"; apply_all(lo); bpy.ops.object.quadriflow_remesh(target_faces=faces)
    lo.modifiers.new("SW",'SHRINKWRAP').target=hi; apply_all(lo); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40)); return hi,lo
def td(o,res):  # texel density in px/m for texture size res
    bm=bmesh.new(); bm.from_mesh(o.data); bm.transform(o.matrix_world); uv=bm.loops.layers.uv.active; a3=a2=0
    for f in bm.faces: l=[x[uv].uv for x in f.loops]; a3+=f.calc_area(); a2+=abs(sum(l[i].x*l[i-1].y-l[i-1].x*l[i].y for i in range(len(l))))/2
    bm.free(); return math.sqrt(a2/a3)*res
def uv_td(o,px_per_m=512,res=1024,organic=True,pixel_snap=False):  # 7 UV: unwrap -> exact px/m -> pack (no rescale) [-> pixel grid]
    sel(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    if organic: bpy.ops.uv.smart_project(angle_limit=math.radians(60),island_margin=0.01)
    else: bpy.ops.mesh.select_all(action='DESELECT'); bpy.ops.mesh.edges_select_sharp(sharpness=math.radians(60)); bpy.ops.mesh.mark_seam(); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.unwrap(method='MINIMUM_STRETCH',margin=0.01)
    bpy.ops.object.mode_set(mode='OBJECT'); k=px_per_m/td(o,res); uvd=o.data.uv_layers.active.data; [setattr(d,'uv',d.uv*k) for d in uvd]
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.pack_islands(margin=0.01,rotate=True,scale=False); bpy.ops.object.mode_set(mode='OBJECT')
    if pixel_snap: [setattr(d,'uv',(round(d.uv.x*res)/res,round(d.uv.y*res)/res)) for d in o.data.uv_layers.active.data]  # re-fetch: refs die on mode_set
    return td(o,res)
def bake(lo,kind,res=1024,hi=None,path="/tmp"):  # 8 BAKE 'AO'|'GRADIENT'(bbox Z)|'EDGE'(bevel vs true normal)|'NORMAL'(hi->lo)
    if not lo.data.materials: lo.data.materials.append(D.materials.new("Bake"))
    N,L=lo.active_material.node_tree.nodes,lo.active_material.node_tree.links; out=N.get("Material Output"); keep=out.inputs[0].links[0].from_socket if out.inputs[0].links else None
    img=D.images.new(kind,res,res,float_buffer=kind=='NORMAL'); tmp=[]; nd=lambda tp:(tmp.append(N.new(tp)),tmp[-1])[1]; t=nd('ShaderNodeTexImage'); t.image=img; N.active=t
    if kind in('GRADIENT','EDGE'):
        e,mr=nd('ShaderNodeEmission'),nd('ShaderNodeMapRange'); L.new(mr.outputs[0],e.inputs[0]); L.new(e.outputs[0],out.inputs[0])
        if kind=='GRADIENT': tc,sx=nd('ShaderNodeTexCoord'),nd('ShaderNodeSeparateXYZ'); L.new(tc.outputs['Generated'],sx.inputs[0]); L.new(sx.outputs['Z'],mr.inputs[0])
        else:
            bv,g,dp=nd('ShaderNodeBevel'),nd('ShaderNodeNewGeometry'),nd('ShaderNodeVectorMath'); bv.inputs['Radius'].default_value=0.01; bv.samples=8; dp.operation='DOT_PRODUCT'
            L.new(bv.outputs[0],dp.inputs[0]); L.new(g.outputs['Normal'],dp.inputs[1]); L.new(dp.outputs['Value'],mr.inputs[0]); mr.inputs['From Min'].default_value,mr.inputs['From Max'].default_value=1.0,0.92
    vis={o:o.hide_render for o in D.objects}; [setattr(o,'hide_render',o not in (lo,hi)) for o in D.objects]; sel(lo,*([hi] if hi else []))  # hidden hi, else AO=black
    if kind=='NORMAL': img.colorspace_settings.name='Non-Color'; bpy.ops.object.bake(type='NORMAL',use_selected_to_active=True,cage_extrusion=0.02,max_ray_distance=0.1,margin=16)
    else: bpy.ops.object.bake(type='AO' if kind=='AO' else 'EMIT',margin=16)
    [N.remove(n) for n in tmp]; keep and L.new(keep,out.inputs[0]); [setattr(o,'hide_render',v) for o,v in vis.items()]
    img.filepath_raw=f"{path}/{lo.name}_{kind}.png"; img.file_format='PNG'; img.save(); return img
def arr(img): a=np.empty(len(img.pixels),np.float32); img.pixels.foreach_get(a); return a.reshape(img.size[1],img.size[0],4)
def curv_from_normal(nimg,k=4.0): n=arr(nimg)[...,:3]*2-1; return np.clip(0.5+k*(np.gradient(n[...,0],axis=1)+np.gradient(n[...,1],axis=0)),0,1)
def paint(ao,grad,edge,shadow,mid,light,path):  # 9 PAINT IN CODE: gradient x AO + edge glint -> 3-key hue-shifted ramp; overpaint focal after
    v=np.clip(0.25+0.45*arr(grad)[...,0]**0.8,0,1)*(0.55+0.45*arr(ao)[...,0]); v=np.clip(v+0.35*arr(edge)[...,0],0,1)[...,None]
    s,m,l=(np.array(c,np.float32) for c in (shadow,mid,light)); rgb=np.where(v<0.5,s+(m-s)*v/0.5,m+(l-m)*(v-0.5)/0.5)
    img=D.images.new("albedo",v.shape[1],v.shape[0]); img.pixels.foreach_set(np.dstack([rgb,np.ones(v.shape)]).astype(np.float32).ravel()); img.filepath_raw=path; img.file_format='PNG'; img.save(); return img
def unlit(o,img,pixel=False):  # Background shader -> glTF KHR_materials_unlit; pixel=True -> NEAREST sampler
    m=D.materials.new("Unlit"); N,L=m.node_tree.nodes,m.node_tree.links; [N.remove(n) for n in list(N) if n.type!='OUTPUT_MATERIAL']; t,b=N.new('ShaderNodeTexImage'),N.new('ShaderNodeBackground')
    t.image=img; t.interpolation='Closest' if pixel else 'Linear'; L.new(t.outputs[0],b.inputs[0]); L.new(b.outputs[0],N["Material Output"].inputs[0]); o.data.materials.clear(); o.data.materials.append(m)
def turntable(o,n=8,res=512,path="/tmp/turn"):  # 10 REVIEW: camera + warm key / cool fill / rim orbit together around bbox centre
    S=bpy.context.scene; S.render.resolution_x=S.render.resolution_y=res; S.world=S.world or D.worlds.new("W"); S.world.color=(.2,.2,.22); h=max(o.dimensions)
    piv=link(D.objects.new("Piv",None)); piv.location=sum((o.matrix_world@Vector(b) for b in o.bound_box),Vector())/8; S.camera=cam=link(D.objects.new("Cam",D.cameras.new("Cam"))); cam.data.lens=85
    for ob,loc,e,col in [(cam,(0,-3.2,.8),0,0)]+[(link(D.objects.new(k,D.lights.new(k,'AREA'))),p,e,c) for k,p,e,c in (("Key",(2,-2,3),250,(1,.93,.85)),("Fill",(-3,-1.5,1),60,(.8,.88,1)),("Rim",(0,3,2.5),200,(1,1,1)))]:
        ob.parent=piv; ob.location=Vector(loc)*h; ob.constraints.new('TRACK_TO').target=piv; ob.type=='LIGHT' and (setattr(ob.data,'energy',e*h*h),setattr(ob.data,'color',col))
    for i in range(n): piv.rotation_euler.z=2*math.pi*i/n; S.render.filepath=f"{path}_{i:02d}.png"; bpy.ops.render.render(write_still=True)
def export(o,path):  # GLB: web/Godot/Sketchfab · FBX: Unity/Roblox
    sel(o); (bpy.ops.export_scene.gltf(filepath=path,export_format='GLB',use_selection=True,export_apply=True) if path.endswith(".glb") else
     bpy.ops.export_scene.fbx(filepath=path,use_selection=True,apply_scale_options='FBX_SCALE_ALL',axis_forward='-Z',axis_up='Y',mesh_smooth_type='FACE',path_mode='COPY',embed_textures=True))
```
Usage (tested): `S=setup(); b=skin("Beast",pts,edges,radii); lattice(b,lambda c:(0,0,-.08) if c.z<0 else (0,0,0)); apply_all(b); soft_move(b,(.85,0,.78),.12,(.05,0,.02)); hi,lo=retopo(b,1200); uv_td(lo,512,1024); maps=[bake(lo,k,1024,path=P) for k in ("AO","GRADIENT","EDGE")]; paint(*maps,(.16,.12,.30),(.55,.32,.22),(.98,.80,.52),P+"/albedo.png")` → `unlit()` → `turntable(lo)` → `export(lo,P+"/beast.glb")`. Pixel assets: `uv_td(o,32,64,organic=False,pixel_snap=True)` + `unlit(o,img,pixel=True)`.
Ramps: pass the style file's shadow/mid/light keys (shadow cooler +20–40° hue, light warmer). Never ship the code base unpainted: overpaint focal zones, then gate.

## Sources
https://docs.blender.org/api/current/ · https://docs.blender.org/manual/en/latest/addons/import_export/scene_gltf2.html · https://github.com/ahujasid/blender-mcp · https://pypi.org/project/bpy/ · https://github.com/noio/Pixel-Unwrapper
