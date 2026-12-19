import bpy, numpy as np, sys
sys.path.insert(0, '/tmp/claude-0/s/893759136029/scratchpad/kj'); import uvov
bpy.ops.wm.open_mainfile(filepath='/tmp/claude-0/s/893759136029/scratchpad/kj/out/haar.blend'); me = bpy.data.objects['Haar_lo'].data
uv = np.zeros(len(me.loops) * 2); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
ls = np.zeros(len(me.polygons), int); me.polygons.foreach_get('loop_start', ls); T = np.stack([uv[ls], uv[ls + 1], uv[ls + 2]], 1)
print('after repack overlapping pairs', len(uvov.tri_overlap_pairs(T)), 'tris', len(T))
