# bb_to_blend.py MODEL.bbmodel OUT(.blend|.glb) [--anim NAME --t SEC]
# Converts a Blockbench model to a Blender mesh (cubes with inflate, element + bone rotations, per-face UVs with
# rotation, embedded textures, nearest filtering, alpha). Then gate it: blender/scripts/turntable.py OUT gate.jpg
# Units: 16 Blockbench px = 1 m. Handles bbmodel v4 (outliner groups) and v5 (groups[] + outliner uuids).
import sys, os, json, math, base64, tempfile, argparse
import bpy, mathutils

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
ap = argparse.ArgumentParser(); ap.add_argument('model'); ap.add_argument('out')
a = ap.parse_args(argv)
M = json.load(open(a.model, encoding='utf-8'))
bpy.ops.wm.read_factory_settings(use_empty=True)
res = M.get('resolution', {'width': 16, 'height': 16})
tmp = tempfile.mkdtemp()

# textures -> materials
mats, tex_uv, uuid_ix = [], [], {}
for i, t in enumerate(M.get('textures', [])):
    src = t.get('source', '')
    path = os.path.join(tmp, f'tex{i}.png')
    if src.startswith('data:'):
        open(path, 'wb').write(base64.b64decode(src.split(',', 1)[1]))
    elif t.get('path') and os.path.exists(t['path']):
        path = t['path']
    img = bpy.data.images.load(path); img.pack()
    m = bpy.data.materials.new(t.get('name', f'tex{i}')); m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links; b = N.get('Principled BSDF')
    tx = N.new('ShaderNodeTexImage'); tx.image = img; tx.interpolation = 'Closest'
    L.new(tx.outputs[0], b.inputs['Base Color']); L.new(tx.outputs[1], b.inputs['Alpha'])
    b.inputs['Roughness'].default_value = 1.0
    if 'Specular IOR Level' in b.inputs:
        b.inputs['Specular IOR Level'].default_value = 0.0
    mats.append(m); uuid_ix[t.get('uuid')] = i
    tex_uv.append((t.get('uv_width') or res['width'], t.get('uv_height') or res['height']))
if not mats:
    mats.append(bpy.data.materials.new('none')); tex_uv.append((res['width'], res['height']))


def rot_matrix(r):  # Blockbench / three.js Euler order ZYX -> Rz @ Ry @ Rx
    rx, ry, rz = (math.radians(v) for v in r)
    return (mathutils.Matrix.Rotation(rz, 3, 'Z') @ mathutils.Matrix.Rotation(ry, 3, 'Y') @ mathutils.Matrix.Rotation(rx, 3, 'X'))


def xf(origin, rot):
    o = mathutils.Vector(origin); R = rot_matrix(rot)
    return lambda v: R @ (v - o) + o


# element -> chain of bone transforms (inner first)
groups = {g['uuid']: g for g in M.get('groups', []) if isinstance(g, dict)}
chain = {}


def walk(items, stack):
    for it in items:
        if isinstance(it, str):
            chain[it] = list(stack)
        elif isinstance(it, dict):
            g = groups.get(it.get('uuid'), it)
            f = xf(g.get('origin', [0, 0, 0]), g.get('rotation', [0, 0, 0])) if any(g.get('rotation', [0, 0, 0])) else None
            walk(it.get('children', []), ([f] if f else []) + stack)


walk(M.get('outliner', []), [])

# face corners TL, TR, BR, BL seen from outside (Blockbench coords: +x east, +y up, +z south)
def corners(f, t):
    x1, y1, z1 = f; x2, y2, z2 = t
    return {'north': [(x2, y2, z1), (x1, y2, z1), (x1, y1, z1), (x2, y1, z1)],
            'south': [(x1, y2, z2), (x2, y2, z2), (x2, y1, z2), (x1, y1, z2)],
            'east': [(x2, y2, z2), (x2, y2, z1), (x2, y1, z1), (x2, y1, z2)],
            'west': [(x1, y2, z1), (x1, y2, z2), (x1, y1, z2), (x1, y1, z1)],
            'up': [(x1, y2, z1), (x2, y2, z1), (x2, y2, z2), (x1, y2, z2)],
            'down': [(x1, y1, z2), (x2, y1, z2), (x2, y1, z1), (x1, y1, z1)]}


verts, faces, uvs, mids = [], [], [], []
for e in M.get('elements', []):
    if e.get('type', 'cube') != 'cube' or e.get('visibility') is False:
        continue
    inf = e.get('inflate', 0)
    fr = [v - inf for v in e['from']]; to = [v + inf for v in e['to']]
    ex = []
    rot = e.get('rotation', [0, 0, 0])
    if isinstance(rot, dict):  # legacy {angle, axis, origin}
        r3 = [0, 0, 0]; r3['xyz'.index(rot['axis'])] = rot['angle']; ex.append(xf(rot.get('origin', e.get('origin', [0, 0, 0])), r3))
    elif any(rot):
        ex.append(xf(e.get('origin', [0, 0, 0]), rot))
    ex += chain.get(e.get('uuid'), [])
    for name, cs in corners(fr, to).items():
        fd = (e.get('faces') or {}).get(name)
        if not fd or fd.get('texture') is None or fd.get('texture') is False:
            continue
        ti = fd['texture'] if isinstance(fd['texture'], int) else uuid_ix.get(fd['texture'], 0)
        ti = min(ti, len(mats) - 1); W, H = tex_uv[ti]
        u1, v1, u2, v2 = fd.get('uv', [0, 0, W, H])
        uv = [(u1, v1), (u2, v1), (u2, v2), (u1, v2)]
        k = int(fd.get('rotation', 0)) // 90 % 4
        uv = [uv[(i - k) % 4] for i in range(4)]
        base = len(verts)
        for c in cs:
            p = mathutils.Vector(c)
            for f in ex:
                p = f(p)
            verts.append((p.x / 16, -p.z / 16, p.y / 16))  # BB (x,y,z) -> Blender (x,-z,y), 16 px = 1 m
        faces.append([base + 3, base + 2, base + 1, base])  # CCW from outside
        uvs.append([(u / W, 1 - v / H) for u, v in (uv[3], uv[2], uv[1], uv[0])])
        mids.append(ti)

me = bpy.data.meshes.new(M.get('name') or 'bbmodel'); me.from_pydata(verts, [], faces)
uvl = me.uv_layers.new(name='UV')
for p, fu, mi in zip(me.polygons, uvs, mids):
    p.material_index = mi
    for li, u in zip(p.loop_indices, fu):
        uvl.data[li].uv = u
for m in mats:
    me.materials.append(m)
ob = bpy.data.objects.new(me.name, me); bpy.context.scene.collection.objects.link(ob)
out = os.path.abspath(a.out)
if out.endswith('.blend'):
    bpy.ops.wm.save_as_mainfile(filepath=out)
else:
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB')
print(f'{a.model} -> {out}  cubes-faces {len(faces)}  textures {len(mats)}')
