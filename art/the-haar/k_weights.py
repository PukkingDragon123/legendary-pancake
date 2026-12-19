# Blender bone-heat weights for the base skeleton -> weights.npz (nV x nB), loose parts copy nearest body vertex
import bpy, numpy as np, sys
sys.path.insert(0, '/tmp/claude-0/s/893759136029/scratchpad/kj')
from bones import B
from mathutils import Vector
from scipy.spatial import cKDTree
d = np.load('/tmp/claude-0/s/893759136029/scratchpad/kj/base_raw.npz'); V, F, lab = d['V'], d['F'], d['lab']
bpy.ops.wm.read_factory_settings(use_empty=True)
main = lab == 0; idx = np.where(main)[0]; remap = -np.ones(len(V), int); remap[idx] = np.arange(len(idx))
Fm = F[main[F].all(1)]
me = bpy.data.meshes.new('body'); me.from_pydata(V[idx].tolist(), [], remap[Fm].tolist()); me.update()
ob = bpy.data.objects.new('body', me); bpy.context.scene.collection.objects.link(ob)
arm = bpy.data.armatures.new('rig'); ao = bpy.data.objects.new('rig', arm); bpy.context.scene.collection.objects.link(ao)
bpy.context.view_layer.objects.active = ao; bpy.ops.object.mode_set(mode='EDIT')
for n, (h, t, p) in B.items():
    eb = arm.edit_bones.new(n); eb.head = h; eb.tail = t
for n, (h, t, p) in B.items():
    if p: arm.edit_bones[n].parent = arm.edit_bones[p]
bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); ao.select_set(True); bpy.context.view_layer.objects.active = ao
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
names = list(B.keys()); Wm = np.zeros((len(idx), len(names)), np.float32)
gi = {g.index: g.name for g in ob.vertex_groups}
for v in me.vertices:
    for g in v.groups:
        n = gi[g.group]
        if n in names: Wm[v.index, names.index(n)] = g.weight
s = Wm.sum(1); print('zero-weight verts', int((s < 1e-6).sum()), 'of', len(s))
# fill zero rows from nearest weighted vertex
ok = s > 1e-6; kd = cKDTree(V[idx][ok]); _, nn = kd.query(V[idx][~ok]); Wm[~ok] = Wm[ok][nn]
Wm /= Wm.sum(1, keepdims=True)
W = np.zeros((len(V), len(names)), np.float32); W[idx] = Wm
kd = cKDTree(V[idx]); _, nn = kd.query(V[~main]); W[~main] = Wm[nn]
np.savez('/tmp/claude-0/s/893759136029/scratchpad/kj/weights.npz', W=W, names=np.array(names))
print('dominant bone counts', {n: int((W.argmax(1) == i).sum()) for i, n in enumerate(names)})
