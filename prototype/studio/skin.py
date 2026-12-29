"""Turns the sculpt into a game mesh in Blender: joins the halves and the tail, smooths, makes the light mesh. Run: python3 skin.py"""
import bpy, bmesh, numpy as np, json, math, sys
RIG = json.load(open('out/rig.json'))
bpy.ops.wm.read_factory_settings(use_empty=True)
def obj(name, v, f):
    m = bpy.data.meshes.new(name); m.from_pydata(v.tolist(), [], f.tolist()); m.update()
    o = bpy.data.objects.new(name, m); bpy.context.collection.objects.link(o); return o
def mod(o, kind, **k):
    m = o.modifiers.new(kind, kind)
    for a, b in k.items(): setattr(m, a, b)
    bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.modifier_apply(modifier=m.name)
d = np.load('out/half.npz'); v, f = d['v'], d['f']
# cut at the middle and mirror
o = obj('tiger', v, f)
bm = bmesh.new(); bm.from_mesh(o.data)
bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 0), plane_no=(0, 0, 1), clear_inner=True)
bm.to_mesh(o.data); bm.free()
mod(o, 'MIRROR', use_axis=(False, False, True), use_mirror_merge=True, merge_threshold=0.0006, use_bisect_axis=(False, False, False))
# tail
T, st, n = RIG['tail'], RIG['tailStep'], RIG['tailJoints']; L = st*n; tv, tf = [], []; R, S = 60, 20
for i in range(R + 1):
    t = i/R; x = T[0] + 0.16 - (L + 0.16)*t; r = 0.082*(1 - t)**0.7*0.35 + 0.047 - 0.012*t
    if t > 0.96: r *= math.sqrt(max(0, 1 - ((t - 0.96)/0.04)**2))
    for s in range(S): a = s/S*2*math.pi; tv.append((x, T[1] - 0.02*(1 - t)**3 + math.sin(a)*r, math.cos(a)*r))
for i in range(R):
    for s in range(S): a, b = i*S + s, i*S + (s + 1) % S; tf.append((a, a + S, b + S, b))
tail = obj('tail', np.array(tv), np.array(tf))
bm = bmesh.new(); bm.from_mesh(tail.data); bmesh.ops.holes_fill(bm, edges=bm.edges[:]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bm.to_mesh(tail.data); bm.free()
bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bm.to_mesh(o.data); bm.free()
mod(o, 'BOOLEAN', operation='UNION', object=tail, solver='EXACT'); bpy.data.objects.remove(tail)
mod(o, 'SMOOTH', factor=0.5, iterations=3)
o.name = 'high'; print('high', len(o.data.vertices))
for p in o.data.polygons: p.use_smooth = True
def light(name, tris):
    l = o.copy(); l.data = o.data.copy(); l.name = name; bpy.context.collection.objects.link(l)
    mod(l, 'TRIANGULATE'); mod(l, 'DECIMATE', ratio=tris/len(l.data.polygons), use_symmetry=True, symmetry_axis='Z')
    mod(l, 'TRIANGULATE'); print(name, len(l.data.polygons)); return l
light('low', 17000); light('far', 4500)
bpy.ops.wm.save_as_mainfile(filepath='/tmp/tiger.blend')
# a flat map of the skin, for painting
for n in ('low', 'far'):
    l = bpy.data.objects[n]; bpy.ops.object.select_all(action='DESELECT'); l.select_set(True); bpy.context.view_layer.objects.active = l
    if n == 'low':
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(70), island_margin=0.003, area_weight=0.3); bpy.ops.object.mode_set(mode='OBJECT')
    else:
        l.data.uv_layers.new(name='UVMap') if not l.data.uv_layers else None
        mod(l, 'DATA_TRANSFER', object=bpy.data.objects['low'], use_loop_data=True, data_types_loops={'UV'}, loop_mapping='POLYINTERP_NEAREST')
    for p in l.data.polygons: p.use_smooth = True
# small forms of the sculpt, as a normal map for the light mesh
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 1
low, high = bpy.data.objects['low'], bpy.data.objects['high']
im = bpy.data.images.new('n', 2048, 2048, alpha=False, float_buffer=False); im.colorspace_settings.name = 'Non-Color'
ao = bpy.data.images.new('ao', 1024, 1024, alpha=False); ao.colorspace_settings.name = 'Non-Color'
mt = bpy.data.materials.new('m'); mt.use_nodes = True; low.data.materials.clear(); low.data.materials.append(mt)
nd = mt.node_tree.nodes.new('ShaderNodeTexImage'); mt.node_tree.nodes.active = nd
bpy.ops.object.select_all(action='DESELECT'); high.select_set(True); low.select_set(True); bpy.context.view_layer.objects.active = low
nd.image = im; bpy.ops.object.bake(type='NORMAL', use_selected_to_active=True, cage_extrusion=0.012, max_ray_distance=0.03, margin=8)
im.filepath_raw = 'out/normal.png'; im.file_format = 'PNG'; im.save()
bpy.data.objects['far'].hide_render = True; high.hide_render = True; sc.cycles.samples = 48; nd.image = ao; bpy.ops.object.select_all(action='DESELECT'); low.select_set(True)
bpy.ops.object.bake(type='AO', margin=8); ao.filepath_raw = 'out/ao.png'; ao.file_format = 'PNG'; ao.save()
high.hide_render = False
for n in ('low', 'far'):
    m = bpy.data.objects[n].data; m.calc_loop_triangles(); L = len(m.loops)
    co = np.empty(len(m.vertices)*3, np.float32); m.vertices.foreach_get('co', co); vn = np.empty(len(m.vertices)*3, np.float32); m.vertices.foreach_get('normal', vn)
    uv = np.empty(L*2, np.float32); m.uv_layers.active.data.foreach_get('uv', uv); vi = np.empty(L, np.int32); m.loops.foreach_get('vertex_index', vi)
    tl = np.empty(len(m.loop_triangles)*3, np.int32); m.loop_triangles.foreach_get('loops', tl)
    # one vertex for each different (point, uv)
    key = np.concatenate([vi[:, None], np.round(uv.reshape(-1, 2)*8192).astype(np.int32)], 1); u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    np.savez(f'out/{n}.npz', p=co.reshape(-1, 3)[u[:, 0]], n=vn.reshape(-1, 3)[u[:, 0]], uv=uv.reshape(-1, 2)[first], f=inv.reshape(-1)[tl].reshape(-1, 3).astype(np.int32)); print(n, 'verts', len(u))
