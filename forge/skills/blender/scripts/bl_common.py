# bl_common.py  shared helpers for the forge Blender scripts (import with sys.path insert; runs inside bpy).
import bpy, os, math, mathutils


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def load(path):
    """Load .blend/.glb/.gltf/.fbx/.obj into an empty scene; returns mesh objects."""
    ext = os.path.splitext(path)[1].lower()
    if ext == '.blend':
        bpy.ops.wm.open_mainfile(filepath=path)
    else:
        reset()
        if ext in ('.glb', '.gltf'):
            bpy.ops.import_scene.gltf(filepath=path)
        elif ext == '.fbx':
            bpy.ops.import_scene.fbx(filepath=path)
        elif ext == '.obj':
            bpy.ops.wm.obj_import(filepath=path)
        else:
            raise SystemExit('unsupported: ' + ext)
    return [o for o in bpy.context.scene.objects if o.type == 'MESH']


def bounds(objs):
    pts = [o.matrix_world @ mathutils.Vector(c) for o in objs for c in o.bound_box]
    lo = mathutils.Vector([min(p[i] for p in pts) for i in range(3)])
    hi = mathutils.Vector([max(p[i] for p in pts) for i in range(3)])
    return lo, hi


def cycles(scene, samples=24, size=512, transparent=True):
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = False
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.film_transparent = transparent
    scene.view_settings.view_transform = 'Standard'
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'


def world(scene, color=(0.06, 0.06, 0.07), strength=1.0):
    w = scene.world or bpy.data.worlds.new('W')
    scene.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground')
    bg.inputs[0].default_value = (*color, 1)
    bg.inputs[1].default_value = strength


def light(name, kind, energy, color, rot_deg, loc=(0, 0, 10)):
    d = bpy.data.lights.new(name, kind)
    d.energy = energy
    d.color = color
    if kind == 'SUN':
        d.angle = math.radians(8)
    o = bpy.data.objects.new(name, d)
    bpy.context.scene.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = [math.radians(a) for a in rot_deg]
    return o


def three_point():
    """Warm key top-front-left, cool fill, rim: the review rig used for every gate render."""
    light('key', 'SUN', 3.2, (1.0, 0.93, 0.82), (50, 0, -35))
    light('fill', 'SUN', 0.9, (0.75, 0.85, 1.0), (65, 0, 140))
    light('rim', 'SUN', 2.0, (1.0, 1.0, 1.0), (-60, 0, 170))


def camera_on(objs, yaw, pitch=20, lens=50, margin=1.15):
    lo, hi = bounds(objs)
    c = (lo + hi) / 2
    r = (hi - lo).length / 2 * margin
    cam = bpy.context.scene.camera
    if cam is None:
        cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
        bpy.context.scene.collection.objects.link(cam)
        bpy.context.scene.camera = cam
    cam.data.lens = lens
    dist = r / math.tan(cam.data.angle / 2)
    y, p = math.radians(yaw), math.radians(pitch)
    cam.location = c + mathutils.Vector((math.sin(y) * math.cos(p), -math.cos(y) * math.cos(p), math.sin(p))) * dist
    cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam.data.clip_end = dist * 10
    return cam


def tris(objs):
    dg = bpy.context.evaluated_depsgraph_get()
    n = 0
    for o in objs:
        m = o.evaluated_get(dg).to_mesh()
        m.calc_loop_triangles()
        n += len(m.loop_triangles)
        o.evaluated_get(dg).to_mesh_clear()
    return n
