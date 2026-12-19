import bpy, numpy as np, math, sys
KJ = '/tmp/claude-0/s/893759136029/scratchpad/kj/'
bpy.ops.wm.open_mainfile(filepath=KJ + 'out/haar.blend'); lo = bpy.data.objects['Haar_lo']
bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); bpy.context.view_layer.objects.active = lo
def fill():
    me = lo.data; uvl = me.uv_layers.active.data; s = 0
    for p in me.polygons:
        a = [uvl[i].uv for i in p.loop_indices]; s += abs((a[1].x - a[0].x) * (a[2].y - a[0].y) - (a[2].x - a[0].x) * (a[1].y - a[0].y)) / 2
    return s
# focal texel density: eyes (pupil/glint read), teeth and turrets get more texels than the uniform layout
PSC = {4: 2.4, 2: 1.4, 5: 1.25}
me = lo.data; pid = np.zeros(len(me.polygons), np.int32); me.attributes['pid'].data.foreach_get('value', pid)
uvl = me.uv_layers.active.data
for k, f in PSC.items():
    li = [i for p_, q in zip(me.polygons, pid) if q == k for i in p_.loop_indices]
    if not li: continue
    c = np.mean([uvl[i].uv[:] for i in li], 0)
    for i in li: uvl[i].uv = (c[0] + (uvl[i].uv[0] - c[0]) * f, c[1] + (uvl[i].uv[1] - c[1]) * f)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.select_all(action='SELECT')
for kw in (dict(shape_method='CONCAVE', margin=0.0018, rotate=True, rotate_method='ANY', scale=True, margin_method='FRACTION'),):
    bpy.ops.uv.pack_islands(**kw)
    bpy.ops.object.mode_set(mode='OBJECT'); print(kw, 'fill', round(fill(), 3)); bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.wm.save_as_mainfile(filepath=KJ + 'out/haar.blend')
