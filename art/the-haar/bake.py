# bake hi -> lo helper maps into numpy: pos, nrm (world), pid, loc, curv (pointiness), ao, uvmask
import bpy, numpy as np, sys, time
KJ = '/tmp/claude-0/s/893759136029/scratchpad/kj/'
RES = int(sys.argv[sys.argv.index('--') + 1]) if '--' in sys.argv else 4096
kinds = sys.argv[sys.argv.index('--') + 2].split(',') if '--' in sys.argv and len(sys.argv) > sys.argv.index('--') + 2 else ['pid', 'pos', 'nrm', 'loc', 'curv', 'ao']
bpy.ops.wm.open_mainfile(filepath=KJ + 'out/haar.blend'); sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.use_denoising = False
lo = bpy.data.objects['Haar_lo']; hi = bpy.data.objects['Haar_hi']
V = np.array([v.co[:] for v in hi.data.vertices]); LO = V.min(0) - 0.01; EXT = float((V.max(0) - V.min(0)).max() + 0.02)
np.save(KJ + 'out/bake_meta.npy', np.r_[LO, EXT])
# lo material: image target
ml = bpy.data.materials.new('M_lo'); nt = ml.node_tree; tex = nt.nodes.new('ShaderNodeTexImage'); nt.nodes.active = tex
lo.data.materials.clear(); lo.data.materials.append(ml)
mh = bpy.data.materials.new('M_hi'); hi.data.materials.clear(); hi.data.materials.append(mh)
N = mh.node_tree.nodes; L = mh.node_tree.links
for n in list(N):
    if n.type != 'OUTPUT_MATERIAL': N.remove(n)
out = [n for n in N if n.type == 'OUTPUT_MATERIAL'][0]
geo = N.new('ShaderNodeNewGeometry'); em = N.new('ShaderNodeEmission'); L.new(em.outputs[0], out.inputs[0])
att_pid = N.new('ShaderNodeAttribute'); att_pid.attribute_type = 'GEOMETRY'; att_pid.attribute_name = 'pid'
att_loc = N.new('ShaderNodeAttribute'); att_loc.attribute_type = 'GEOMETRY'; att_loc.attribute_name = 'LOC'
vsub = N.new('ShaderNodeVectorMath'); vsub.operation = 'SUBTRACT'; vsub.inputs[1].default_value = LO.tolist()
vsc = N.new('ShaderNodeVectorMath'); vsc.operation = 'SCALE'; vsc.inputs['Scale'].default_value = 1.0 / EXT
L.new(geo.outputs['Position'], vsub.inputs[0]); L.new(vsub.outputs[0], vsc.inputs[0])
nsc = N.new('ShaderNodeVectorMath'); nsc.operation = 'MULTIPLY_ADD'; nsc.inputs[1].default_value = (0.5, 0.5, 0.5); nsc.inputs[2].default_value = (0.5, 0.5, 0.5)
L.new(geo.outputs['Normal'], nsc.inputs[0])
pdiv = N.new('ShaderNodeMath'); pdiv.operation = 'DIVIDE'; pdiv.inputs[1].default_value = 255.0; L.new(att_pid.outputs['Fac'], pdiv.inputs[0])
src = {'pos': vsc.outputs[0], 'nrm': nsc.outputs[0], 'pid': pdiv.outputs[0], 'loc': att_loc.outputs['Color'], 'curv': geo.outputs['Pointiness']}
bk = sc.render.bake; bk.use_selected_to_active = True; bk.cage_extrusion = 0.012; bk.max_ray_distance = 0.05; bk.margin = 16; bk.use_clear = True
bpy.ops.object.select_all(action='DESELECT'); hi.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active = lo
for k in kinds:
    t0 = time.time(); res = RES if k != 'ao' else RES // 2
    img = bpy.data.images.new('bk_' + k, res, res, alpha=True, float_buffer=True); img.colorspace_settings.name = 'Non-Color'; img.generated_color = (0, 0, 0, 0)
    tex.image = img
    if k == 'ao':
        sc.cycles.samples = 48; sc.world = sc.world or bpy.data.worlds.new('W')
        bpy.ops.object.bake(type='AO')
    else:
        sc.cycles.samples = 1 if k == 'pid' else 4
        L.new(src[k], em.inputs[0]); bpy.ops.object.bake(type='EMIT')
    a = np.empty(res * res * 4, np.float32); img.pixels.foreach_get(a); a = a.reshape(res, res, 4)[::-1]
    np.save(KJ + f'out/bk_{k}.npy', a.astype(np.float16) if k not in ('pid',) else np.rint(a[..., 0] * 255).astype(np.uint8))
    if k == 'pid': np.save(KJ + 'out/bk_mask.npy', (a[..., 3] > 0.5))
    print(k, res, 'done in', round(time.time() - t0, 1), 's', flush=True)
