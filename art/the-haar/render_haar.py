# render_haar.py -- TEX OUT.png VIEWS [W H samples]   unlit (texture-only) renders of Haar_lo, Standard view transform
# VIEWS: comma list of name:yaw:pitch[:target=x/y/z][:dist] ; presets: 3q,front,side,back,head,top,hero
import bpy, sys, math, numpy as np
from mathutils import Vector
KJ = '/tmp/claude-0/s/893759136029/scratchpad/kj/'
argv = sys.argv[sys.argv.index('--') + 1:]
TEX, OUT, VIEWS = argv[0], argv[1], argv[2]
W, H, SMP = (int(argv[3]), int(argv[4]), int(argv[5])) if len(argv) > 5 else (900, 700, 16)
bpy.ops.wm.open_mainfile(filepath=KJ + 'out/haar.blend'); sc = bpy.context.scene
bpy.data.objects['Haar_hi'].hide_render = True
lo = bpy.data.objects['Haar_lo']
m = bpy.data.materials.new('Haar'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = bpy.data.images.load(TEX); tx.interpolation = 'Linear'
em = nt.nodes.new('ShaderNodeEmission'); tr = nt.nodes.new('ShaderNodeBsdfTransparent'); mx = nt.nodes.new('ShaderNodeMixShader')
out = nt.nodes.new('ShaderNodeOutputMaterial')
nt.links.new(tx.outputs['Color'], em.inputs['Color']); nt.links.new(tx.outputs['Alpha'], mx.inputs['Fac'])
nt.links.new(tr.outputs[0], mx.inputs[1]); nt.links.new(em.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], out.inputs['Surface'])
lo.data.materials.clear(); lo.data.materials.append(m)
for p in lo.data.polygons: p.use_smooth = True
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SMP; sc.cycles.use_denoising = False
sc.cycles.max_bounces = 0; sc.cycles.transparent_max_bounces = 16; sc.cycles.use_adaptive_sampling = False
sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
sc.render.resolution_x, sc.render.resolution_y = W, H; sc.render.resolution_percentage = 100; sc.render.film_transparent = False
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.36, 0.37, 0.38, 1)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.lens = 50; cam.data.sensor_width = 36; cam.data.clip_start = 0.05; cam.data.clip_end = 100
V = np.array([v.co[:] for v in lo.data.vertices]); C0 = (V.min(0) + V.max(0)) / 2; R0 = np.linalg.norm(V.max(0) - V.min(0)) / 2
PRE = {'3q': (-35, 12), 'front': (0, 6), 'side': (90, 5), 'back': (180 + 35, 18), 'top': (-20, 55), 'sideL': (-90, 5)}
HEAD = (-0.375, -0.676, 1.42)
imgs = []
for k, spec in enumerate(VIEWS.split(',')):
    f = spec.split(':'); name = f[0]
    if name == 'head': yaw, pitch, tgt, dist = -32, 10, Vector(HEAD), 1.55
    elif name == 'hero': yaw, pitch, tgt, dist = -28, -4, Vector((C0[0] + 0.1, C0[1] - 0.6, 0.2)), 6.2
    elif name in PRE: (yaw, pitch), tgt, dist = PRE[name], Vector(C0), None
    else: yaw, pitch, tgt, dist = float(f[1]), float(f[2]), Vector(C0), None
    if len(f) > 3 and f[3]: tgt = Vector([float(x) for x in f[3].split('/')])
    if len(f) > 4: dist = float(f[4])
    a, p = math.radians(yaw), math.radians(pitch)
    dv = Vector((math.sin(a) * math.cos(p), -math.cos(a) * math.cos(p), math.sin(p)))
    fov = 2 * math.atan(18 / cam.data.lens)
    if dist is None: dist = R0 * 0.80 / math.tan(fov / 2 * min(1, H / W))
    if name == 'hero': cam.data.lens = 24
    else: cam.data.lens = 50
    cam.location = tgt + dv * dist; cam.rotation_euler = (-dv).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = OUT.replace('.png', f'_{k}.png'); bpy.ops.render.render(write_still=True)
    imgs.append(sc.render.filepath)
import cv2
ims = [cv2.imread(f) for f in imgs]
if len(ims) > 1:
    cols = 2 if len(ims) > 1 else 1; rows = (len(ims) + cols - 1) // cols
    while len(ims) < rows * cols: ims.append(np.full_like(ims[0], 90))
    grid = np.vstack([np.hstack(ims[r * cols:(r + 1) * cols]) for r in range(rows)])
    cv2.imwrite(OUT, grid)
else: cv2.imwrite(OUT, ims[0])
print('wrote', OUT)
