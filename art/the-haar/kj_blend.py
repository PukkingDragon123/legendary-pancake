# build Blender objects: Haar_hi (bake source) + Haar_lo (game mesh <=13k tris, smart UVs), attributes pid (face) + LOC (point)
import bpy, bmesh, numpy as np, pickle, sys, math
KJ = '/tmp/claude-0/s/893759136029/scratchpad/kj/'
D = pickle.load(open(KJ + 'out/parts_A.pkl', 'rb')); PART = D['PART']
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
def mk(name, V, F, pid_face, A=None):
    me = bpy.data.meshes.new(name); me.from_pydata(np.asarray(V).tolist(), [], np.asarray(F).tolist()); me.update()
    at = me.attributes.new('pid', 'INT', 'FACE'); at.data.foreach_set('value', np.asarray(pid_face, np.int32))
    lc = me.attributes.new('LOC', 'FLOAT_COLOR', 'POINT')
    Av = np.zeros((len(V), 4), np.float32); Av[:, 3] = 1
    if A is not None: Av[:, :3] = A
    lc.data.foreach_set('color', Av.ravel())
    for p in me.polygons: p.use_smooth = True
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o
def sel(*obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
Vb, Fb, fp = D['BODY']
# ---- hi body: whole thing subdivided twice
bh = mk('body_hi', Vb, Fb, fp); m = bh.modifiers.new('S', 'SUBSURF'); m.levels = m.render_levels = 2
sel(bh); bpy.ops.object.modifier_apply(modifier='S')
# ---- lo body: per component decimation
ratios = {'skin': float(__import__('os').environ.get('SKIN_R', 0.35)), 'mouth': 0.26, 'tooth': 0.12, 'claw': 0.16, 'eye': 0.34}
los = []
for k, r in ratios.items():
    pid = PART.index(k); fm = fp == pid
    if not fm.any(): continue
    used = np.unique(Fb[fm]); re = -np.ones(len(Vb), int); re[used] = np.arange(len(used))
    o = mk('lo_' + k, Vb[used], re[Fb[fm]], np.full(fm.sum(), pid))
    d = o.modifiers.new('D', 'DECIMATE'); d.ratio = r; d.use_collapse_triangulate = True
    if k == 'skin' and 'ANCHOR' in D:
        anc = re[D['ANCHOR']]; anc = anc[anc >= 0]; vg = o.vertex_groups.new(name='protect'); vg.add(anc.tolist(), 1.0, 'REPLACE')
        d.vertex_group = 'protect'; d.invert_vertex_group = True; d.vertex_group_factor = 1.0
    sel(o); bpy.ops.object.modifier_apply(modifier='D'); los.append(o)
    print(k, 'tris', sum(len(p.vertices) - 2 for p in o.data.polygons))
# ---- parts (same mesh in hi and lo)
his = [bh]
for name, V, F, A, pid in D['OBJ']:
    o = mk(name + '_lo', V, F, np.full(len(F), pid), A); los.append(o)
    h = mk(name + '_hi', V, F, np.full(len(F), pid), A); his.append(h)
sel(*los); bpy.ops.object.join(); lo = bpy.context.view_layer.objects.active; lo.name = 'Haar_lo'
sel(*his); bpy.ops.object.join(); hi = bpy.context.view_layer.objects.active; hi.name = 'Haar_hi'
bpy.ops.object.select_all(action='DESELECT')
# triangulate lo and report
sel(lo); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.quads_convert_to_tris()
bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0.004, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
bpy.ops.uv.pack_islands(margin=0.003, rotate=True)
bpy.ops.object.mode_set(mode='OBJECT')
print('LO tris', len(lo.data.polygons), 'verts', len(lo.data.vertices), '| HI tris', sum(len(p.vertices) - 2 for p in hi.data.polygons))
bpy.ops.wm.save_as_mainfile(filepath=KJ + 'out/haar.blend')
