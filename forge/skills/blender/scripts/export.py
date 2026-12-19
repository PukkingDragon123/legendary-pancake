# export.py MODEL OUT TARGET   TARGET: web|godot (.glb) · unreal (.fbx) · unity (.fbx) · roblox (.fbx)
# Applies transforms, checks budgets, writes the file, prints warnings. Test-import the result in the engine.
import sys, os, argparse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import bl_common as B

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
ap = argparse.ArgumentParser(); ap.add_argument('model'); ap.add_argument('out'); ap.add_argument('target')
a = ap.parse_args(argv)
objs = B.load(os.path.abspath(a.model))
bpy.ops.object.select_all(action='DESELECT')
for o in objs:
    o.select_set(True)
bpy.context.view_layer.objects.active = objs[0]
bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
n = B.tris(objs); warn = []
if a.target == 'roblox':
    if any(B.tris([o]) > 20000 for o in objs):
        warn.append('a MeshPart is over 20k tris: split or decimate')
    if sum(len(o.data.materials) for o in objs) > len(objs):
        warn.append('Roblox MeshParts take 1 texture each: bake to one material per part')
if a.target in ('unreal', 'unity', 'roblox'):
    kw = dict(filepath=os.path.abspath(a.out), use_selection=True, apply_unit_scale=True, mesh_smooth_type='FACE',
              use_tspace=True, add_leaf_bones=False, bake_anim=True, path_mode='COPY', embed_textures=a.target != 'unreal')
    if a.target == 'unity':
        kw['apply_scale_options'] = 'FBX_SCALE_UNITS'
    bpy.ops.export_scene.fbx(**kw)
else:
    bpy.ops.export_scene.gltf(filepath=os.path.abspath(a.out), export_format='GLB', use_selection=True)
print(f'{a.target} -> {a.out}  tris {n}', *('WARN: ' + w for w in warn), sep='\n')
