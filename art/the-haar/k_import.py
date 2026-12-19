# import the CC-BY base (Retro Tyrannosaurus by Graham.Jolliffe), weld, report structure, save base.npz + quick grey views
import bpy, bmesh, numpy as np, sys, json, math
from mathutils import Vector
SRC = '/tmp/claude-0/s/893759136029/scratchpad/dl_retro/x/scene.gltf'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC, merge_vertices=True)
obs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
o = obs[0]
dg = bpy.context.evaluated_depsgraph_get()
me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg)
me.transform(o.matrix_world)
bm = bmesh.new(); bm.from_mesh(me)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
bm.verts.ensure_lookup_table()
V = np.array([v.co[:] for v in bm.verts], np.float32)
F = [[v.index for v in f.verts] for f in bm.faces]
# loose parts
lab = -np.ones(len(V), int); k = 0
for v in bm.verts:
    if lab[v.index] >= 0: continue
    st = [v]; lab[v.index] = k
    while st:
        x = st.pop()
        for e in x.link_edges:
            y = e.other_vert(x)
            if lab[y.index] < 0: lab[y.index] = k; st.append(y)
    k += 1
print('verts', len(V), 'faces', len(F), 'tris', sum(len(f) - 2 for f in F), 'parts', k)
lo, hi = V.min(0), V.max(0); print('bbox lo', lo.round(3), 'hi', hi.round(3), 'size', (hi - lo).round(3))
for p in range(k):
    m = lab == p
    if m.sum() < 20 and k > 30: continue
    print(' part', p, m.sum(), 'centre', V[m].mean(0).round(3), 'size', (V[m].max(0) - V[m].min(0)).round(3))
# uv per loop
uvl = bm.loops.layers.uv.active
FUV = [[tuple(l[uvl].uv) for l in f.loops] for f in bm.faces] if uvl else None
np.savez('base_raw.npz', V=V, F=np.array([f for f in F if len(f) == 3]), lab=lab)
bm.free()
