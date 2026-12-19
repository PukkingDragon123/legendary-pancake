# export_glb.py -- TEX OUT.glb : game-ready Haar: low mesh, one unlit material (KHR_materials_unlit), alpha-clip grass, double-sided
import bpy, sys
KJ = '/tmp/claude-0/s/893759136029/scratchpad/kj/'
argv = sys.argv[sys.argv.index('--') + 1:]; TEX, OUT = argv[0], argv[1]
bpy.ops.wm.open_mainfile(filepath=KJ + 'out/haar.blend')
for o in list(bpy.data.objects):
    if o.name != 'Haar_lo': bpy.data.objects.remove(o, do_unlink=True)
lo = bpy.data.objects['Haar_lo']; lo.name = 'TheHaar'
m = bpy.data.materials.new('TheHaar_handpainted'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); N = nt.nodes; L = nt.links
tx = N.new('ShaderNodeTexImage'); tx.image = bpy.data.images.load(TEX); tx.interpolation = 'Linear'
em = N.new('ShaderNodeEmission'); lp = N.new('ShaderNodeLightPath'); t1 = N.new('ShaderNodeBsdfTransparent'); t2 = N.new('ShaderNodeBsdfTransparent')
mixL = N.new('ShaderNodeMixShader'); mixA = N.new('ShaderNodeMixShader'); rnd = N.new('ShaderNodeMath'); rnd.operation = 'ROUND'
out = N.new('ShaderNodeOutputMaterial')
L.new(tx.outputs['Color'], em.inputs['Color'])
L.new(lp.outputs['Is Camera Ray'], mixL.inputs[0]); L.new(t1.outputs[0], mixL.inputs[1]); L.new(em.outputs[0], mixL.inputs[2])
L.new(tx.outputs['Alpha'], rnd.inputs[0]); L.new(rnd.outputs[0], mixA.inputs[0]); L.new(t2.outputs[0], mixA.inputs[1]); L.new(mixL.outputs[0], mixA.inputs[2])
L.new(mixA.outputs[0], out.inputs['Surface'])
m.use_backface_culling = False
lo.data.materials.clear(); lo.data.materials.append(m)
for p in lo.data.polygons: p.use_smooth = True
if 'pid' in lo.data.attributes: lo.data.attributes.remove(lo.data.attributes['pid'])
bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); bpy.context.view_layer.objects.active = lo
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_apply=True,
                          export_copyright='The Haar. Based on "Retro Tyrannosaurus" by Graham (sketchfab.com/Graham.Jolliffe), CC-BY-4.0')
print('tris', sum(len(p.vertices) - 2 for p in lo.data.polygons), 'wrote', OUT)
