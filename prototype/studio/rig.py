"""Gives the skin its bones: Blender works out how much each bone moves each point. Run: python3 rig.py"""
import bpy, json, numpy as np, math
R = json.load(open('out/rig.json')); B = R['bind']; F, H = R['front'], R['hind']
bpy.ops.wm.open_mainfile(filepath='/tmp/tiger.blend')
bones = [('pelvis', (-1.0, 1.12, 0), (-0.12, 1.08, 0)), ('chest', (-0.12, 1.08, 0), (0.80, 1.14, 0)), ('neck', (0.86, 1.16, 0), (*R['head'], 0)), ('head', (*R['head'], 0), (1.78, 1.36, 0))]
T, st = R['tail'], R['tailStep']
for j in range(R['tailJoints']): bones.append((f'tail{j}', (T[0] - st*j, T[1], 0), (T[0] - st*(j + 1), T[1], 0)))
for s, n in ((1, 'l'), (-1, 'r')):
    z = F['z']*s; e, w = B['elbow'], B['wrist']
    bones += [(f'f{n}0', (F['x'], F['y'], z), (*e, z)), (f'f{n}1', (*e, z), (*w, z)), (f'f{n}2', (*w, z), (w[0] + 0.16, 0.05, z))]
    z = H['z']*s; k, h, t = B['knee'], B['hockAt'], B['toe']
    bones += [(f'h{n}0', (H['x'], H['y'], z), (*k, z)), (f'h{n}1', (*k, z), (*h, z)), (f'h{n}2', (*h, z), (*t, z)), (f'h{n}3', (*t, z), (t[0] + 0.16, 0.045, z))]
a = bpy.data.armatures.new('a'); ao = bpy.data.objects.new('a', a); bpy.context.collection.objects.link(ao)
bpy.context.view_layer.objects.active = ao; bpy.ops.object.mode_set(mode='EDIT')
for n, h, t in bones: b = a.edit_bones.new(n); b.head, b.tail = h, t
bpy.ops.object.mode_set(mode='OBJECT')
names = [b[0] for b in bones]
from mathutils import kdtree
low = bpy.data.objects['low']; bpy.ops.object.select_all(action='DESELECT'); low.select_set(True); ao.select_set(True); bpy.context.view_layer.objects.active = ao
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
m = low.data; W = np.zeros((len(m.vertices), len(names)), np.float32); gi = {g.index: names.index(g.name) for g in low.vertex_groups}
for v in m.vertices:
    for g in v.groups: W[v.index, gi[g.group]] = g.weight
P = np.array([v.co[:] for v in m.vertices]); print('no weight', (W.sum(1) < 1e-4).sum())
# a leg never pulls the other side; the head keeps its shape
for i, n in enumerate(names):
    if len(n) == 3 and n[1] in 'lr': W[(P[:, 2] < -0.01) if n[1] == 'l' else (P[:, 2] > 0.01), i] = 0
hd = np.clip((P[:, 0] - 1.24)/0.10, 0, 1); hi = names.index('head'); W = W/np.maximum(W.sum(1, keepdims=True), 1e-6); W *= (1 - hd)[:, None]; W[:, hi] += hd
# even out between neighbours, so joints fold softly
E = np.array([e.vertices[:] for e in m.edges]); deg = np.bincount(E.ravel(), minlength=len(P))[:, None]
for _ in range(5):
    S = np.zeros_like(W); np.add.at(S, E[:, 0], W[E[:, 1]]); np.add.at(S, E[:, 1], W[E[:, 0]]); W = 0.5*W + 0.5*S/np.maximum(deg, 1)
kd = kdtree.KDTree(len(P)); [kd.insert(p, i) for i, p in enumerate(P)]; kd.balance()
for n in ('low', 'far'):
    d = dict(np.load(f'out/{n}.npz')); q = np.array([kd.find(p)[1] for p in d['p']]); w = W[q]
    top = np.argsort(-w, 1)[:, :4]; tw = np.take_along_axis(w, top, 1); tw /= tw.sum(1, keepdims=True); d['si'], d['sw'] = top.astype(np.uint8), tw; np.savez(f'out/{n}.npz', **d)
json.dump([dict(name=n, head=list(map(float, h))) for n, h, t in bones], open('out/bones.json', 'w')); print('ok', len(names))
