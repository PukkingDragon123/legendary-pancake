# re-unwrap Haar_lo without overlaps: smart project (tighter angle) -> faces still overlapping get their own islands -> average scale -> pack
import bpy, bmesh, numpy as np, math, cv2, sys
sys.path.insert(0, '/tmp/claude-0/s/893759136029/scratchpad/kj'); import uvov
KJ = '/tmp/claude-0/s/893759136029/scratchpad/kj/'
ANG = float(sys.argv[sys.argv.index('--') + 1]) if '--' in sys.argv else 40
bpy.ops.wm.open_mainfile(filepath=KJ + 'out/haar.blend')
lo = bpy.data.objects['Haar_lo']; bpy.context.view_layer.objects.active = lo
for o in bpy.context.scene.objects: o.select_set(o == lo)
def uv_tris():
    me = lo.data; uv = np.zeros(len(me.loops) * 2); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    li = np.zeros(len(me.polygons) * 3, int); me.polygons.foreach_get('loop_start', li[:len(me.polygons)])
    ls = li[:len(me.polygons)]; return np.stack([uv[ls], uv[ls + 1], uv[ls + 2]], 1)
def overlaps(T, RES=2048):
    px = np.stack([T[..., 0] * RES, (1 - T[..., 1]) * RES], -1); c = px.mean(1, keepdims=True); v = px - c
    L = np.linalg.norm(v, axis=2, keepdims=True); shr = c + v * np.clip(1 - 0.75 / np.maximum(L, 1e-9), 0, 1)
    own = np.full((RES, RES), -1, np.int32); bad = set(); pts = np.round((shr - 0.5) * 16).astype(np.int32)
    for i, tri in enumerate(pts):
        x0, y0 = np.maximum(tri.min(0) // 16 - 1, 0); x1, y1 = np.minimum(tri.max(0) // 16 + 2, RES)
        if x1 <= x0 or y1 <= y0: continue
        sub = np.zeros((y1 - y0, x1 - x0), np.uint8)
        cv2.fillConvexPoly(sub, tri - np.array([x0 * 16, y0 * 16]), 1, lineType=cv2.LINE_8, shift=4); m = sub > 0
        if not m.any(): continue
        prev = own[y0:y1, x0:x1][m]; hit = np.unique(prev[prev >= 0])
        if len(hit): bad.add(i); bad.update(int(h) for h in hit)
        own[y0:y1, x0:x1][m] = i
    return bad
for rnd in range(3):
    T = uv_tris(); bad = set(i for pr in uvov.tri_overlap_pairs(T) for i in pr); print('round', rnd, 'overlapping faces', len(bad), flush=True)
    if not bad: break
    bpy.ops.object.mode_set(mode='EDIT'); bm = bmesh.from_edit_mesh(lo.data); bm.faces.ensure_lookup_table(); uvl = bm.loops.layers.uv.active
    off = 0
    for fi in sorted(bad):                       # each offending face becomes its own planar island, at world scale
        f = bm.faces[fi]; n = f.normal.normalized(); co = [l.vert.co for l in f.loops]
        a = (co[1] - co[0]).normalized(); b = n.cross(a)
        for l in f.loops:
            d = l.vert.co - co[0]; l[uvl].uv = (2.0 + off * 0.0 + d.dot(a) * 0.25, 2.0 + d.dot(b) * 0.25)
        off += 1
    bmesh.update_edit_mesh(lo.data)
    bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(shape_method='CONCAVE', margin=0.0025, rotate=True, scale=True, margin_method='FRACTION')
    bpy.ops.object.mode_set(mode='OBJECT')
T = uv_tris(); bad = set(i for pr in uvov.tri_overlap_pairs(T) for i in pr); print('final overlapping faces', len(bad))
area = 0.0
for t in T: area += abs((t[1, 0] - t[0, 0]) * (t[2, 1] - t[0, 1]) - (t[2, 0] - t[0, 0]) * (t[1, 1] - t[0, 1])) / 2
print('uv fill', round(area, 3))
bpy.ops.wm.save_as_mainfile(filepath=KJ + 'out/haar_uv2.blend')
