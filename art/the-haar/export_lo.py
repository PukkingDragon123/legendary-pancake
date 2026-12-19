import bpy, numpy as np
KJ = '/tmp/claude-0/s/893759136029/scratchpad/kj/'
bpy.ops.wm.open_mainfile(filepath=KJ + 'out/haar.blend'); lo = bpy.data.objects['Haar_lo']; me = lo.data
V = np.array([v.co[:] for v in me.vertices], np.float32)
T = np.array([p.vertices[:] for p in me.polygons], np.int32)
uvl = me.uv_layers.active.data; UV = np.array([[uvl[li].uv[:] for li in p.loop_indices] for p in me.polygons], np.float32)
pid = np.zeros(len(me.polygons), np.int32); me.attributes['pid'].data.foreach_get('value', pid)
np.savez(KJ + 'out/lo_mesh.npz', V=V, T=T, UV=UV, pid=pid); print(V.shape, T.shape, UV.shape)
