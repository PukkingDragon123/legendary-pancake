# apply_paint.py MODEL TEXTURE.png OUT(.glb|.blend) [--emissive 0]
# Hand-painted finish: joins meshes, puts ONE diffuse-only material on every face (Base Color = TEXTURE, rough 1,
# specular 0; --emissive 0.0-1.0 mixes in unlit so it reads like the painted look with PBR off). Same UVs as the bake.
import sys, os, argparse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import bl_common as B

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
ap = argparse.ArgumentParser(); ap.add_argument('model'); ap.add_argument('tex'); ap.add_argument('out')
ap.add_argument('--emissive', type=float, default=0.0)
a = ap.parse_args(argv)
objs = B.load(os.path.abspath(a.model))
bpy.ops.object.select_all(action='DESELECT')
for o in objs:
    o.select_set(True)
bpy.context.view_layer.objects.active = objs[0]
if len(objs) > 1:
    bpy.ops.object.join()
ob = bpy.context.view_layer.objects.active
m = bpy.data.materials.new('painted'); m.use_nodes = True
N = m.node_tree.nodes; L = m.node_tree.links
bsdf = N.get('Principled BSDF')
tex = N.new('ShaderNodeTexImage'); tex.image = bpy.data.images.load(os.path.abspath(a.tex)); tex.interpolation = 'Linear'
L.new(tex.outputs[0], bsdf.inputs['Base Color'])
bsdf.inputs['Roughness'].default_value = 1.0
for k in ('Specular IOR Level', 'Specular'):
    if k in bsdf.inputs:
        bsdf.inputs[k].default_value = 0.0
if a.emissive > 0:
    L.new(tex.outputs[0], bsdf.inputs['Emission Color']); bsdf.inputs['Emission Strength'].default_value = a.emissive
ob.data.materials.clear(); ob.data.materials.append(m)
for p in ob.data.polygons:
    p.material_index = 0
if a.out.endswith('.blend'):
    tex.image.pack(); bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(a.out))
else:
    bpy.ops.export_scene.gltf(filepath=os.path.abspath(a.out), export_format='GLB', use_selection=False)
print('painted ->', a.out)
