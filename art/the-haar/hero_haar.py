# hero_haar.py -- TEX OUT.png [W H samples]
# Hero shot of The Haar: low camera on an estuary mudflat at dusk, sea fog (haar) via the mist pass, steam venting from the
# gill bellows, scale cues (grandma's eel-trap stake line, a dinghy, a stilt hut). Everything unlit with painted shading,
# matching the creature's hand-painted texture.
import bpy, sys, math, numpy as np, json
from mathutils import Vector
KJ = '/tmp/claude-0/s/893759136029/scratchpad/kj/'
argv = sys.argv[sys.argv.index('--') + 1:]
TEX, OUT = argv[0], argv[1]
W, H, SMP = (int(argv[2]), int(argv[3]), int(argv[4])) if len(argv) > 4 else (1920, 1080, 32)
CAM = argv[5] if len(argv) > 5 else 'hero'
bpy.ops.wm.open_mainfile(filepath=KJ + 'out/haar.blend'); sc = bpy.context.scene
bpy.data.objects['Haar_hi'].hide_render = True
lo = bpy.data.objects['Haar_lo']
TPJ = json.load(open(KJ + 'tailpath.json')); ZG = TPJ['ZG']
rng = np.random.default_rng(5)
HF = {k: np.array(v) for k, v in json.load(open(KJ + 'head_frame.json')).items()}
Vl = np.array([v.co[:] for v in lo.data.vertices]); C0 = (Vl.min(0) + Vl.max(0)) / 2
feet = Vl[Vl[:, 2] < ZG + 0.08]; FC = feet[:, :2].mean(0) if len(feet) else C0[:2]
fw2 = HF['fw'][:2] / np.linalg.norm(HF['fw'][:2])
def rot2(v, deg): a = math.radians(deg); return np.array([v[0] * math.cos(a) - v[1] * math.sin(a), v[0] * math.sin(a) + v[1] * math.cos(a)])
L_KEY = Vector((0.30, -0.35, 1.0)).normalized()

def painted_mat(name, base, ramp=(0.62, 1.12), alpha=None):
    """unlit material with painted light: emission = base * map(n.L) -- consistent with the baked painted light"""
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); N = nt.nodes; Lk = nt.links
    out = N.new('ShaderNodeOutputMaterial'); em = N.new('ShaderNodeEmission'); geo = N.new('ShaderNodeNewGeometry')
    dot = N.new('ShaderNodeVectorMath'); dot.operation = 'DOT_PRODUCT'; dot.inputs[1].default_value = L_KEY
    mr = N.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = -1; mr.inputs['From Max'].default_value = 1
    mr.inputs['To Min'].default_value = ramp[0]; mr.inputs['To Max'].default_value = ramp[1]
    mul = N.new('ShaderNodeMixRGB'); mul.blend_type = 'MULTIPLY'; mul.inputs['Fac'].default_value = 1.0
    if isinstance(base, tuple): mul.inputs['Color1'].default_value = (*base, 1)
    else: Lk.new(base(N, Lk), mul.inputs['Color1'])
    Lk.new(geo.outputs['Normal'], dot.inputs[0]); Lk.new(dot.outputs['Value'], mr.inputs['Value'])
    Lk.new(mr.outputs['Result'], mul.inputs['Color2']); Lk.new(mul.outputs['Color'], em.inputs['Color'])
    if alpha is None: Lk.new(em.outputs[0], out.inputs['Surface'])
    else:
        tr = N.new('ShaderNodeBsdfTransparent'); mx = N.new('ShaderNodeMixShader'); Lk.new(alpha(N, Lk), mx.inputs['Fac'])
        Lk.new(tr.outputs[0], mx.inputs[1]); Lk.new(em.outputs[0], mx.inputs[2]); Lk.new(mx.outputs[0], out.inputs['Surface'])
    return m
def srgb(h): h = h.lstrip('#'); return tuple((int(h[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4))

# ---- creature: unlit texture (alpha for the grass cards)
m = bpy.data.materials.new('Haar'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = bpy.data.images.load(TEX); tx.interpolation = 'Linear'
em = nt.nodes.new('ShaderNodeEmission'); tr = nt.nodes.new('ShaderNodeBsdfTransparent'); mx = nt.nodes.new('ShaderNodeMixShader'); out = nt.nodes.new('ShaderNodeOutputMaterial')
nt.links.new(tx.outputs['Color'], em.inputs['Color']); nt.links.new(tx.outputs['Alpha'], mx.inputs['Fac'])
nt.links.new(tr.outputs[0], mx.inputs[1]); nt.links.new(em.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], out.inputs['Surface'])
lo.data.materials.clear(); lo.data.materials.append(m)
for p in lo.data.polygons: p.use_smooth = True

# ---- mudflat: painted wet mud, dry ridges, sky-reflecting puddles and a tidal channel
def mud_color(N, Lk):
    tc = N.new('ShaderNodeTexCoord'); n1 = N.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value = 0.55; n1.inputs['Detail'].default_value = 6
    n2 = N.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = 3.5; n2.inputs['Detail'].default_value = 3
    Lk.new(tc.outputs['Object'], n1.inputs['Vector']); Lk.new(tc.outputs['Object'], n2.inputs['Vector'])
    r1 = N.new('ShaderNodeValToRGB'); e = r1.color_ramp.elements
    e[0].position = 0.40; e[0].color = (*srgb('#2f2820'), 1); e[1].position = 0.62; e[1].color = (*srgb('#5d5141'), 1)
    el = e.new(0.50); el.color = (*srgb('#463b2f'), 1)
    Lk.new(n1.outputs['Fac'], r1.inputs['Fac'])
    pud = N.new('ShaderNodeValToRGB'); pe = pud.color_ramp.elements
    pe[0].position = 0.33; pe[0].color = (1, 1, 1, 1); pe[1].position = 0.37; pe[1].color = (0, 0, 0, 1)
    Lk.new(n1.outputs['Fac'], pud.inputs['Fac'])
    mixp = N.new('ShaderNodeMixRGB'); mixp.inputs['Color2'].default_value = (*srgb('#6d757a'), 1)
    Lk.new(pud.outputs['Color'], mixp.inputs['Fac']); Lk.new(r1.outputs['Color'], mixp.inputs['Color1'])
    mixd = N.new('ShaderNodeMixRGB'); mixd.blend_type = 'MULTIPLY'; mixd.inputs['Fac'].default_value = 0.25
    Lk.new(mixp.outputs['Color'], mixd.inputs['Color1']); Lk.new(n2.outputs['Color'], mixd.inputs['Color2'])
    return mixd.outputs['Color']
bpy.ops.mesh.primitive_plane_add(size=240, location=(0, 0, ZG - 0.004)); ground = bpy.context.active_object
ground.data.materials.append(painted_mat('mud', mud_color, ramp=(0.95, 1.05)))

# ---- grandma's eel-trap stake line: marches from the foreground to the creature's feet; flattened where it walked through
stake_m = painted_mat('stake', srgb('#3b3026'), ramp=(0.55, 1.15)); rope_m = painted_mat('ropeL', srgb('#6b5b45'), ramp=(0.6, 1.1))
def stake(x, y, h, lean):
    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.010 + 0.005 * rng.random(), depth=h, location=(x, y, ZG + h / 2 - 0.03))
    o = bpy.context.active_object; o.rotation_euler = (lean[0], lean[1], 0); o.data.materials.append(stake_m)
    top = o.matrix_world @ Vector((0, 0, h / 2)); return Vector(top)
def rope(a, b, sag):
    cu = bpy.data.curves.new('r', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.0035; cu.bevel_resolution = 1
    sp = cu.splines.new('POLY'); sp.points.add(7)
    for i in range(8):
        t = i / 7; q = a.lerp(b, t); q.z -= sag * math.sin(math.pi * t); sp.points[i].co = (*q, 1)
    o = bpy.data.objects.new('rope', cu); sc.collection.objects.link(o); o.data.materials.append(rope_m)
def trap_line(P0, P1, step, wreck_r):
    L = np.linalg.norm(P1 - P0); n = int(L / step); prev = None
    for i in range(n + 1):
        q = P0 + (P1 - P0) * i / n + rng.normal(0, 0.03, 2); dF = np.linalg.norm(q - FC); h = 0.20 + 0.07 * rng.random()
        if dF < wreck_r:                                    # trampled: snapped stumps and stakes laid over away from the foot
            away = (q - FC) / max(dF, 1e-3)
            if rng.random() < 0.45: stake(q[0], q[1], h * 0.35, (rng.normal(0, 0.2), rng.normal(0, 0.2))); prev = None; continue
            ang = 0.9 + 0.5 * rng.random(); stake(q[0], q[1], h, (-away[1] * ang, away[0] * ang)); prev = None; continue
        top = stake(q[0], q[1], h, (rng.normal(0, 0.10), rng.normal(0, 0.10)))
        if prev is not None: rope(prev, top, 0.03 + 0.03 * rng.random())
        prev = top
side_ = rot2(fw2, -90)                                      # the creature's right
AZ = float(CAM[4:]) if CAM.startswith('hero') and len(CAM) > 4 else -50.0
import os
HD_ = float(os.environ.get('HERO_D', 6.6)); CDV = rot2(fw2, AZ); CPOS = FC + CDV * HD_                   # camera ground position
cf = -CDV; cl = rot2(cf, 90)                                 # camera forward / left on the ground
trap_line(CPOS + cf * 2.3 + cl * 1.7, FC + cf * 0.5 + cl * 0.45, 0.42, 0.85)            # leading line into the feet
trap_line(FC + cf * 0.9 + cl * -1.2, FC + cf * 6.5 + cl * -5.0, 0.55, 0.0)              # continues beyond, into the haar
trap_line(CPOS + cf * 5.0 + cl * 5.5, FC + cf * 7.0 + cl * 2.0, 0.6, 0.0)               # a second line far left

# ---- a dinghy beached in the mud (scale cue): hull from a squashed half sphere, thwart, painted teal with a rust stripe
hull_m = painted_mat('hull', srgb('#3f6b6a'), ramp=(0.55, 1.15)); in_m = painted_mat('hullin', srgb('#5b4a3a'), ramp=(0.7, 1.05))
dp = CPOS + cf * 3.0 + cl * -1.2
bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=10, radius=1.0, location=(dp[0], dp[1], ZG + 0.02))
hull = bpy.context.active_object
for v in hull.data.vertices:
    y = v.co.y; v.co.x *= (1 - 0.85 * max(0.0, y) ** 1.6) * (0.85 if y < -0.6 else 1.0)
    if y < -0.75: v.co.y = -0.75
hull.scale = (0.08, 0.21, 0.055); hull.rotation_euler = (0.04, 0.06, math.radians(110))
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='DESELECT'); bpy.ops.object.mode_set(mode='OBJECT')
for v in hull.data.vertices: v.select = v.co.z > 0.05
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.delete(type='VERT'); bpy.ops.object.mode_set(mode='OBJECT')
sol = hull.modifiers.new('S', 'SOLIDIFY'); sol.thickness = 0.06; sol.material_offset = 1
hull.data.materials.append(hull_m); hull.data.materials.append(in_m)

# ---- stilt hut on the far bank (scale cue): box, pitched roof, four legs, a lit window (warm, the only other light)
hut_m = painted_mat('hut', srgb('#6a5a48'), ramp=(0.55, 1.15)); roof_m = painted_mat('roof', srgb('#4a3d33'), ramp=(0.5, 1.2))
win_m = bpy.data.materials.new('win'); win_m.use_nodes = True; win_m.node_tree.nodes.clear()
we = win_m.node_tree.nodes.new('ShaderNodeEmission'); we.inputs['Color'].default_value = (*srgb('#ffb46a'), 1); we.inputs['Strength'].default_value = 1.6
wo = win_m.node_tree.nodes.new('ShaderNodeOutputMaterial'); win_m.node_tree.links.new(we.outputs[0], wo.inputs['Surface'])
HX, HY = (FC + cf * 5.5 + cl * 4.2).tolist()
bpy.ops.mesh.primitive_cube_add(size=1, location=(HX, HY, ZG + 0.42)); hb = bpy.context.active_object; hb.scale = (0.36, 0.28, 0.24); hb.rotation_euler = (0, 0, 0.5); hb.data.materials.append(hut_m)
bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.33, depth=0.2, location=(HX, HY, ZG + 0.64)); rf = bpy.context.active_object
rf.scale = (1.25, 0.95, 1); rf.rotation_euler = (0, 0, 0.5 + math.pi / 4); rf.data.materials.append(roof_m)
for sx in (-1, 1):
    for sy in (-1, 1):
        c, s_ = math.cos(0.5), math.sin(0.5); ox, oy = sx * 0.15, sy * 0.11
        bpy.ops.mesh.primitive_cylinder_add(vertices=5, radius=0.012, depth=0.36, location=(HX + ox * c - oy * s_, HY + ox * s_ + oy * c, ZG + 0.16))
        bpy.context.active_object.data.materials.append(stake_m)
bpy.ops.mesh.primitive_plane_add(size=0.06, location=(HX - 0.12, HY - 0.155, ZG + 0.44)); wn = bpy.context.active_object
wn.rotation_euler = (math.radians(90), 0, 0.5); wn.data.materials.append(win_m)

# ---- steam from the gill bellows: soft noisy cards blowing back and up, warm-tinted by the coral glow
d = np.load(KJ + 'out/lo_mesh.npz'); V = d['V']; T = d['T']; pid = d['pid']
gill_c = V[T[pid == 8].ravel()]
def steam_alpha(N, Lk):
    tc = N.new('ShaderNodeTexCoord'); gr = N.new('ShaderNodeTexGradient'); gr.gradient_type = 'SPHERICAL'
    mp = N.new('ShaderNodeMapping'); mp.inputs['Location'].default_value = (0.5, 0.5, 0); Lk.new(tc.outputs['UV'], mp.inputs['Vector'])
    sub = N.new('ShaderNodeVectorMath'); sub.operation = 'SUBTRACT'; sub.inputs[1].default_value = (0.5, 0.5, 0); Lk.new(tc.outputs['UV'], sub.inputs[0])
    sc2 = N.new('ShaderNodeVectorMath'); sc2.operation = 'SCALE'; sc2.inputs['Scale'].default_value = 2.0; Lk.new(sub.outputs[0], sc2.inputs[0])
    Lk.new(sc2.outputs[0], gr.inputs['Vector'])
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 9.0; nz.inputs['Detail'].default_value = 9; nz.inputs['Roughness'].default_value = 0.62; nz.inputs['Distortion'].default_value = 0.8; Lk.new(tc.outputs['Generated'], nz.inputs['Vector'])
    mul = N.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; Lk.new(gr.outputs['Fac'], mul.inputs[0]); Lk.new(nz.outputs['Fac'], mul.inputs[1])
    pw = N.new('ShaderNodeMath'); pw.operation = 'MULTIPLY'; pw.inputs[1].default_value = 1.15; Lk.new(mul.outputs[0], pw.inputs[0])
    cl = N.new('ShaderNodeMath'); cl.operation = 'MINIMUM'; cl.inputs[1].default_value = 0.62; Lk.new(pw.outputs[0], cl.inputs[0])
    return cl.outputs[0]
steam_m = painted_mat('steam', srgb('#d9cbbd'), ramp=(1.0, 1.0), alpha=steam_alpha)
if len(gill_c):
    HFx = HF['x']; HFfw = HF['fw']
    for side in (-1, 1):
        sel = gill_c[((gill_c - gill_c.mean(0)) @ HFx) * side > 0]
        if len(sel) == 0: continue
        c0 = sel.mean(0); out_ = HFx * side * 0.75 - HFfw * 0.45 + np.array([0, 0, 0.45]); out_ /= np.linalg.norm(out_)
        CAMP = Vector((CPOS[0], CPOS[1], ZG + float(os.environ.get('HERO_H', 0.32))))
        for k in range(11):
            t = k / 10.0; sz = 0.09 + 0.50 * t ** 1.3
            loc = c0 + HFx * side * 0.05 + out_ * (0.04 + 0.85 * t ** 1.1) + np.array([0, 0, 0.25 * t * t]) + rng.normal(0, 0.015 + 0.04 * t, 3)
            bpy.ops.mesh.primitive_plane_add(size=sz, location=tuple(loc)); o = bpy.context.active_object; o.data.materials.append(steam_m)
            o.rotation_euler = (CAMP - Vector(tuple(loc))).to_track_quat('Z', 'Y').to_euler(); o.scale = (1.0 + 0.6 * t, 1.0, 1.0)

# ---- dusk sky: pale peach haze at the horizon -> slate blue overhead
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; WN = w.node_tree.nodes; WL = w.node_tree.links
bg = WN['Background']; tcw = WN.new('ShaderNodeTexCoord'); sxyz = WN.new('ShaderNodeSeparateXYZ'); ramp = WN.new('ShaderNodeValToRGB')
WL.new(tcw.outputs['Generated'], sxyz.inputs[0]); WL.new(sxyz.outputs['Z'], ramp.inputs['Fac'])
re_ = ramp.color_ramp.elements; re_[0].position = 0.0; re_[0].color = (*srgb('#c9b39c'), 1); re_[1].position = 0.45; re_[1].color = (*srgb('#56626f'), 1)
mid_ = re_.new(0.12); mid_.color = (*srgb('#a39a93'), 1)
WL.new(ramp.outputs['Color'], bg.inputs['Color'])

# ---- camera
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
if CAM.startswith('hero'):
    cam.data.lens = float(os.environ.get('HERO_LENS', 32))
    tgt = Vector((FC[0], FC[1], ZG + float(os.environ.get('HERO_T', 1.42)))); pos = Vector((CPOS[0], CPOS[1], ZG + float(os.environ.get('HERO_H', 0.32))))
else:
    yaw, pitch, dist = [float(x) for x in CAM.split(':')]; cam.data.lens = 35; tgt = Vector((C0[0], C0[1], ZG + 0.9))
    a, p_ = math.radians(yaw), math.radians(pitch); pos = tgt + Vector((math.sin(a) * math.cos(p_), -math.cos(a) * math.cos(p_), math.sin(p_))) * dist
cam.location = pos; cam.rotation_euler = (tgt - pos).to_track_quat('-Z', 'Y').to_euler(); cam.data.clip_end = 300

# ---- render: beauty pass, then a data pass (camera distance, height) for the haar fog, composited in numpy
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SMP; sc.cycles.use_denoising = False
sc.cycles.max_bounces = 0; sc.cycles.transparent_max_bounces = 24
sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
sc.render.resolution_x, sc.render.resolution_y = W, H; sc.render.resolution_percentage = 100
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_depth = '16'
raw = OUT.replace('.png', '_raw.png'); sc.render.filepath = raw; bpy.ops.render.render(write_still=True)
# data pass: R = camera distance / 60, G = (z - ZG) / 4 ; steam cards hidden; transparent film marks the sky
dm = bpy.data.materials.new('data'); dm.use_nodes = True; nt = dm.node_tree; nt.nodes.clear(); N = nt.nodes; Lk = nt.links
cd = N.new('ShaderNodeCameraData'); geo = N.new('ShaderNodeNewGeometry'); sx = N.new('ShaderNodeSeparateXYZ'); Lk.new(geo.outputs['Position'], sx.inputs[0])
m1 = N.new('ShaderNodeMath'); m1.operation = 'DIVIDE'; m1.inputs[1].default_value = 60.0; Lk.new(cd.outputs['View Distance'], m1.inputs[0])
m2 = N.new('ShaderNodeMath'); m2.operation = 'SUBTRACT'; m2.inputs[1].default_value = ZG; Lk.new(sx.outputs['Z'], m2.inputs[0])
m3 = N.new('ShaderNodeMath'); m3.operation = 'DIVIDE'; m3.inputs[1].default_value = 4.0; Lk.new(m2.outputs[0], m3.inputs[0])
cmb = N.new('ShaderNodeCombineXYZ'); Lk.new(m1.outputs[0], cmb.inputs[0]); Lk.new(m3.outputs[0], cmb.inputs[1])
emd = N.new('ShaderNodeEmission'); Lk.new(cmb.outputs[0], emd.inputs['Color']); od = N.new('ShaderNodeOutputMaterial'); Lk.new(emd.outputs[0], od.inputs['Surface'])
for o in sc.objects:
    if o.type != 'MESH' or o.hide_render: continue
    if o.data.materials and o.data.materials[0].name.startswith('steam'): o.hide_render = True; continue
    for i in range(len(o.data.materials)): o.data.materials[i] = dm
    if not o.data.materials: o.data.materials.append(dm)
sc.render.film_transparent = True; sc.view_settings.view_transform = 'Raw'; sc.render.image_settings.color_mode = 'RGBA'
sc.cycles.samples = 4; sc.render.filepath = OUT.replace('.png', '_data.png'); bpy.ops.render.render(write_still=True)
import cv2
beauty = cv2.imread(raw, cv2.IMREAD_UNCHANGED)[..., :3][..., ::-1].astype(np.float32) / 65535.0
dat = cv2.imread(OUT.replace('.png', '_data.png'), cv2.IMREAD_UNCHANGED).astype(np.float32) / 65535.0
dist = dat[..., 2] * 60.0; hz = dat[..., 1] * 4.0; a = dat[..., 3]
lin = lambda c: np.array([(int(c[i:i + 2], 16) / 255.0) for i in (1, 3, 5)], np.float32)
fog_far = lin('#a59c94'); fog_low = lin('#b9aea2')
fd = 1 - np.exp(-np.maximum(dist - 3.0, 0) / 14.0)                     # distance haze
fh = np.exp(-np.maximum(hz, 0) / 0.35) * (1 - np.exp(-np.maximum(dist - 1.5, 0) / 5.0)) * 0.55   # haar lying low on the flats
fog = np.clip(fd * 0.85 + fh, 0, 0.92) * a
yy = np.linspace(0, 1, beauty.shape[0])[:, None, None]
fcol = fog_far * (1 - yy) * 0.3 + fog_low * (0.7 + 0.3 * yy)
img = beauty * (1 - fog[..., None]) + fcol * fog[..., None]
# sky stays as rendered but softens into the haze at the horizon line
cv2.imwrite(OUT, (np.clip(img, 0, 1)[..., ::-1] * 255 + 0.5).astype(np.uint8))
print('wrote', OUT)
