# bake_maps.py MODEL OUTDIR [--size 1024] [--strokes strokes.png] [--curv 1.5 gain] [--curv-dist 0.03 of size] [--samples 32]
# Bakes the hand-paint helper maps that paint_composite.py reads, 8-bit PNG, Non-Color, margin 8:
#   matid (slot index / 255, 255 = empty UV space) · ao · curv (128 = flat, >128 convex edges) · up (world normal Z)
#   height (world Z 0..1) · noise (object-space) · light (diffuse bake of the review rig, normalized) · [strokes]
# Joins meshes in memory (source file untouched). Makes UVs with Smart UV Project if missing.
import sys, os, argparse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np
import bl_common as B

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
ap = argparse.ArgumentParser(); ap.add_argument('model'); ap.add_argument('out')
ap.add_argument('--size', type=int, default=1024); ap.add_argument('--strokes', default='')
ap.add_argument('--curv', type=float, default=1.5); ap.add_argument('--curv-dist', type=float, default=0.03); ap.add_argument('--samples', type=int, default=32)
a = ap.parse_args(argv); os.makedirs(a.out, exist_ok=True)

objs = B.load(os.path.abspath(a.model)); sc = bpy.context.scene
for o in list(sc.objects):
    if o.type in ('LIGHT', 'CAMERA'):
        bpy.data.objects.remove(o)
bpy.ops.object.select_all(action='DESELECT')
for o in objs:
    o.select_set(True)
bpy.context.view_layer.objects.active = objs[0]
if len(objs) > 1:
    bpy.ops.object.join()
ob = bpy.context.view_layer.objects.active
if not ob.data.uv_layers:
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.02); bpy.ops.object.mode_set(mode='OBJECT')
    print('made UVs (smart project) — real assets should have hand-made UVs')
nslots = max(1, len(ob.material_slots))
if not ob.material_slots:
    ob.data.materials.append(bpy.data.materials.new('m0'))
B.cycles(sc, a.samples, 64)
sc.render.bake.margin = 8; sc.render.bake.use_clear = True
lo, hi = B.bounds([ob]); zr = max(hi.z - lo.z, 1e-6)
img = bpy.data.images.new('bake', a.size, a.size, alpha=False)
img.colorspace_settings.name = 'Non-Color'


def mat(i, kind):
    m = bpy.data.materials.new(f'bk_{kind}_{i}'); m.use_nodes = True
    nt = m.node_tree; N = nt.nodes; L = nt.links; N.clear()
    out = N.new('ShaderNodeOutputMaterial'); tex = N.new('ShaderNodeTexImage'); tex.image = img
    N.active = tex; tex.select = True
    if kind in ('ao', 'light'):
        bsdf = N.new('ShaderNodeBsdfDiffuse'); bsdf.inputs[0].default_value = (1, 1, 1, 1); L.new(bsdf.outputs[0], out.inputs[0]); return m
    em = N.new('ShaderNodeEmission'); L.new(em.outputs[0], out.inputs[0])
    geo = N.new('ShaderNodeNewGeometry')
    if kind == 'mask':
        em.inputs[0].default_value = (1, 1, 1, 1)
    elif kind == 'matid':
        v = i / 255; em.inputs[0].default_value = (v, v, v, 1)
    elif kind == 'curv':  # AO-based: convex = thin inside, concave = occluded outside (smooth on low poly, unlike Pointiness)
        d = (hi - lo).length * a.curv_dist
        aoi = N.new('ShaderNodeAmbientOcclusion'); aoi.inside = True; aoi.only_local = True; aoi.samples = 16
        aoo = N.new('ShaderNodeAmbientOcclusion'); aoo.only_local = True; aoo.samples = 16
        aoi.inputs['Distance'].default_value = aoo.inputs['Distance'].default_value = d
        sub = N.new('ShaderNodeMath'); sub.operation = 'SUBTRACT'
        mad = N.new('ShaderNodeMath'); mad.operation = 'MULTIPLY_ADD'; mad.use_clamp = True
        mad.inputs[1].default_value = 0.5 * a.curv; mad.inputs[2].default_value = 0.5
        L.new(aoo.outputs['AO'], sub.inputs[0]); L.new(aoi.outputs['AO'], sub.inputs[1])
        L.new(sub.outputs[0], mad.inputs[0]); L.new(mad.outputs[0], em.inputs[0])
    elif kind in ('up', 'height'):
        sep = N.new('ShaderNodeSeparateXYZ'); mr = N.new('ShaderNodeMapRange')
        L.new(geo.outputs['Normal' if kind == 'up' else 'Position'], sep.inputs[0]); L.new(sep.outputs[2], mr.inputs[0])
        mr.inputs[1].default_value, mr.inputs[2].default_value = (-1, 1) if kind == 'up' else (lo.z, hi.z)
        L.new(mr.outputs[0], em.inputs[0])
    elif kind == 'noise':
        tc = N.new('ShaderNodeTexCoord'); nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 4.0
        L.new(tc.outputs['Object'], nz.inputs[0]); L.new(nz.outputs['Fac'], em.inputs[0])
    elif kind == 'strokes':
        tc = N.new('ShaderNodeTexCoord'); st = N.new('ShaderNodeTexImage'); st.image = bpy.data.images.load(os.path.abspath(a.strokes))
        st.image.colorspace_settings.name = 'Non-Color'; st.projection = 'BOX'; st.projection_blend = 0.3
        L.new(tc.outputs['Object'], st.inputs[0]); L.new(st.outputs[0], em.inputs[0])
    return m


def bake(kind):
    for i in range(nslots):
        ob.material_slots[i].material = mat(i, kind)
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    if kind == 'ao':
        bpy.ops.object.bake(type='AO')
    elif kind == 'light':
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'})
    else:
        bpy.ops.object.bake(type='EMIT')
    px = np.array(img.pixels[:], dtype=np.float32).reshape(a.size, a.size, 4)[..., 0]
    return np.flipud(px)


def save(name, arr):  # via bpy so it works inside stock Blender (no Pillow there)
    f = np.flipud(np.clip(arr, 0, 1)).astype(np.float32)
    im = bpy.data.images.new('o_' + name, a.size, a.size, alpha=False); im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(np.stack([f, f, f, np.ones_like(f)], -1).ravel())
    im.filepath_raw = os.path.join(os.path.abspath(a.out), name + '.png'); im.file_format = 'PNG'; im.save()


mask = bake('mask') > 0.5
mid = bake('matid'); mid[~mask] = 1.0; save('matid', mid)
for k in ('curv', 'up', 'height', 'noise'):
    save(k, bake(k))
if a.strokes:
    save('strokes', bake('strokes'))
B.world(sc, (1, 1, 1), 1.0); sc.cycles.samples = a.samples; save('ao', bake('ao'))
B.world(sc, (0.15, 0.16, 0.2), 0.3); B.three_point()
lt = bake('light'); v = lt[mask]
if v.size:
    lo_, hi_ = np.percentile(v, 2), np.percentile(v, 98); lt = np.clip((lt - lo_) / max(hi_ - lo_, 1e-6), 0, 1)
save('light', lt)
print('baked ->', a.out, 'slots', nslots, 'size', a.size)
