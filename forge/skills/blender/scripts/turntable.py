# turntable.py MODEL OUT.jpg [--size 256] [--samples 24] [--bg 0.06]
# Gate sheet for any model (.blend/.glb/.fbx/.obj): 3/4, front, side, back-3/4 (lit, review rig) + flat/unlit read
# + grayscale value check + silhouette + wireframe, 4x2 cells, <=1024 px, stats footer. Also writes OUT.json (stats).
# Run: python turntable.py ... (pip bpy)  or  blender -b -P turntable.py -- MODEL OUT.jpg
import sys, os, json, argparse, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import bl_common as B
try:
    from PIL import Image, ImageDraw, ImageOps
except ImportError:  # stock Blender has no Pillow: run once with  blender -b --python-expr "import pip; pip.main(['install','pillow'])"
    sys.exit('turntable.py needs Pillow: run it with `python` + pip bpy, or pip-install pillow into Blender\'s python')

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
ap = argparse.ArgumentParser(); ap.add_argument('model'); ap.add_argument('out')
ap.add_argument('--size', type=int, default=256); ap.add_argument('--samples', type=int, default=24)
ap.add_argument('--bg', type=float, default=0.06)
a = ap.parse_args(argv)

objs = B.load(os.path.abspath(a.model))
sc = bpy.context.scene
for o in list(sc.objects):
    if o.type in ('LIGHT', 'CAMERA'):
        bpy.data.objects.remove(o)
B.cycles(sc, a.samples, a.size)
tmp = tempfile.mkdtemp()


def shot(name, yaw, pitch):
    B.camera_on(objs, yaw, pitch)
    sc.render.filepath = os.path.join(tmp, name + '.png')
    bpy.ops.render.render(write_still=True)
    return Image.open(sc.render.filepath).convert('RGBA')


B.world(sc, (0.18, 0.19, 0.22), 0.6); B.three_point()
views = [('3q', 35, 20), ('front', 0, 6), ('side', 90, 6), ('back', 215, 20)]
cells = [(n, shot(n, y, p)) for n, y, p in views]
# flat / unlit read: no lamps, white world
for o in list(sc.objects):
    if o.type == 'LIGHT':
        o.hide_render = True
B.world(sc, (1, 1, 1), 1.0)
flat = shot('flat', 35, 20)
# wireframe via material override
wm = bpy.data.materials.new('wire'); wm.use_nodes = True
nt = wm.node_tree; nt.nodes.clear()
wf = nt.nodes.new('ShaderNodeWireframe'); wf.use_pixel_size = True; wf.inputs[0].default_value = 1.0
mix = nt.nodes.new('ShaderNodeMixRGB'); mix.inputs[1].default_value = (0.82, 0.82, 0.85, 1); mix.inputs[2].default_value = (0.05, 0.05, 0.08, 1)
em = nt.nodes.new('ShaderNodeEmission'); out = nt.nodes.new('ShaderNodeOutputMaterial')
nt.links.new(wf.outputs[0], mix.inputs[0]); nt.links.new(mix.outputs[0], em.inputs[0]); nt.links.new(em.outputs[0], out.inputs[0])
sc.view_layers[0].material_override = wm
wire = shot('wire', 35, 20)


def on_bg(im, v):
    bg = Image.new('RGBA', im.size, (int(v * 255),) * 3 + (255,))
    return Image.alpha_composite(bg, im).convert('RGB')


lit3q = cells[0][1]
gray = ImageOps.grayscale(on_bg(lit3q, a.bg)).convert('RGB')
sil = Image.new('RGB', lit3q.size, (255, 255, 255)); sil.paste((0, 0, 0), mask=lit3q.split()[3].point(lambda v: 255 if v > 8 else 0))
tiles = [on_bg(im, a.bg) for _, im in cells] + [on_bg(flat, a.bg), gray, sil, on_bg(wire, a.bg)]
labels = ['3/4', 'front', 'side', 'back 3/4', 'flat (unlit read)', 'values', 'silhouette', 'wire']
s = a.size
sheet = Image.new('RGB', (4 * s, 2 * s + 18), (20, 20, 22)); d = ImageDraw.Draw(sheet)
for i, (t, l) in enumerate(zip(tiles, labels)):
    x, y = (i % 4) * s, (i // 4) * s
    sheet.paste(t, (x, y)); d.text((x + 4, y + 3), l, fill=(255, 220, 120))
mats = sorted({m.name for o in objs for m in o.data.materials if m})
imgs = sorted({f'{i.name}:{i.size[0]}x{i.size[1]}' for i in bpy.data.images if i.size[0] > 0})
lo, hi = B.bounds(objs)
stats = {'tris': B.tris(objs), 'objects': len(objs), 'materials': mats, 'images': imgs,
         'size_m': [round(v, 3) for v in (hi - lo)], 'uv': all(o.data.uv_layers for o in objs)}
d.text((4, 2 * s + 3), f"tris {stats['tris']}  objs {len(objs)}  mats {len(mats)}  tex {', '.join(imgs)[:90]}  size {stats['size_m']}", fill=(220, 220, 220))
if sheet.width > 1024:
    sheet = sheet.resize((1024, int(sheet.height * 1024 / sheet.width)))
sheet.save(a.out, quality=90)
json.dump(stats, open(os.path.splitext(a.out)[0] + '.json', 'w'), indent=1)
print(a.out, json.dumps(stats))
