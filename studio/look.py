"""Draws the model to check it. Run: python3 look.py <object> <out prefix> [view ...]"""
import bpy, sys, math
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath='/tmp/tiger.blend'); name, out, views = sys.argv[1], sys.argv[2], sys.argv[3:]
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = 760, 500
for o in bpy.data.objects: o.hide_render = o.name != name
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.45, .5, .55, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .6
l = bpy.data.lights.new('s', 'SUN'); l.energy = 3.5; l.angle = .1; s = bpy.data.objects.new('s', l); s.rotation_euler = Vector((-.5, -1, -.7)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(s)
c = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(cam); sc.camera = cam
V = {'side': ((.1, 1.1, 7), (.1, .9, 0), 60), 'q': ((4.6, 2.0, 4.2), (.2, .9, 0), 62), 'face': ((3.4, 1.55, .9), (1.45, 1.4, 0), 120), 'front': ((3.6, 1.45, 0), (1.45, 1.4, 0), 120), 'headside': ((1.45, 1.45, 2.4), (1.45, 1.4, 0), 120), 'top': ((0.1, 7, .01), (.1, 0, 0), 60), 'back': ((-4.4, 2, 3.4), (-.2, .9, 0), 62)}
for i, v in enumerate(views):
    p, t, f = V[v]; cam.location = p; d = (Vector(t) - Vector(p)); q = d.to_track_quat('-Z', 'Y'); 
    # y is up here
    z = -d.normalized(); x = Vector((0, 1, 0)).cross(z).normalized() if v != 'top' else Vector((1, 0, 0)); y = z.cross(x)
    from mathutils import Matrix
    cam.rotation_euler = Matrix((x, y, z)).transposed().to_euler(); c.lens = f
    sc.render.filepath = f'{out}{i}.jpg'; sc.render.image_settings.file_format = 'JPEG'; bpy.ops.render.render(write_still=True)
