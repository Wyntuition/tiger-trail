"""Renders plants to pictures with see-through backgrounds: fern, palm frond, grass, dry grass, flowers. Run: python3 cards.py"""
import bpy, math, random, sys, numpy as np
from mathutils import Vector, Matrix
def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 24; s.cycles.use_denoising = False
    s.render.film_transparent = True; s.render.image_settings.color_mode = 'RGBA'; s.view_settings.view_transform = 'Standard'; w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.9, 0.95, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.75
    l = bpy.data.lights.new('l', 'SUN'); l.energy = 2.2; l.angle = 0.2; o = bpy.data.objects.new('l', l); o.rotation_euler = (math.radians(38), math.radians(-22), 0); s.collection.objects.link(o); return s
def cam(s, w, h, px, py):
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = max(w, h); o = bpy.data.objects.new('c', c); o.location = (0, h/2, 10); s.collection.objects.link(o); s.camera = o; s.render.resolution_x, s.render.resolution_y = px, py
class M:
    def __init__(self): self.v, self.f, self.c = [], [], []
    def strip(self, pts, widths, cols, side=None, fold=0.0):
        """a leaf: a bent strip with a fold along its middle"""
        k0 = len(self.v)
        for i, (p, w, c) in enumerate(zip(pts, widths, cols)):
            t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized(); q = side or t.cross(Vector((0, 0, 1))); q = q.normalized() if q.length > 1e-6 else Vector((1, 0, 0))
            self.v += [p - q*w + Vector((0, 0, fold*w)), p, p + q*w + Vector((0, 0, fold*w))]; self.c += [c, tuple(x*1.25 for x in c), c]
            if i: a = k0 + i*3; self.f += [(a-3, a-2, a+1, a), (a-2, a-1, a+2, a+1)]
    def make(self, s, rough=0.55):
        m = bpy.data.meshes.new('m'); m.from_pydata(self.v, [], self.f); at = m.color_attributes.new('c', 'FLOAT_COLOR', 'POINT')
        for i, c in enumerate(self.c): at.data[i].color = (*c, 1)
        for p in m.polygons: p.use_smooth = True
        mt = bpy.data.materials.new('m'); mt.use_nodes = True; n = mt.node_tree; b = n.nodes['Principled BSDF']; a = n.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'c'; n.links.new(a.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough
        tr = n.nodes.new('ShaderNodeBsdfTranslucent'); n.links.new(a.outputs[0], tr.inputs[0]); mx = n.nodes.new('ShaderNodeMixShader'); mx.inputs[0].default_value = 0.35; n.links.new(b.outputs[0], mx.inputs[1]); n.links.new(tr.outputs[0], mx.inputs[2]); n.links.new(mx.outputs[0], n.nodes['Material Output'].inputs[0])
        m.materials.append(mt); o = bpy.data.objects.new('m', m); s.collection.objects.link(o)
R = random.Random(4); mix = lambda a, b, k: tuple(x + (y - x)*k for x, y in zip(a, b))
def leaf(m, o, ang, L, w, c0, c1, droop=0.15, curl=0.0, n=8):
    pts, ws, cs = [], [], []
    for i in range(n + 1):
        f = i/n; a = ang + curl*f; pts.append(o + Vector((math.cos(a)*L*f, math.sin(a)*L*f, 0.05*L*math.sin(f*3) - droop*L*f*f))); ws.append(w*(math.sin(math.pi*min(1, f*0.93 + 0.07))**0.7)*(1 - 0.25*f)); cs.append(mix(c0, c1, f))
    m.strip(pts, ws, cs, fold=0.35)
def fern():
    s = fresh(); m = M(); N = 34
    for i in range(N):
        f = i/N; y = 0.10 + f*1.84; L = 0.52*math.sin(math.pi*(0.16 + 0.84*f))**0.8*(1 - 0.35*f) + 0.02; o = Vector((0.03*math.sin(f*2.5), y, 0.05*math.sin(f*3)))
        for sd in (-1, 1):
            a = math.pi/2 - sd*(1.32 - 0.45*f + R.uniform(-.05, .05)); K = max(5, int(19*L/0.5)); g = R.uniform(0.85, 1.15); bend = sd*-0.25
            for k in range(K):  # each side branch has its own small leaves
                q = (k + .5)/K; p = o + Vector((math.cos(a + bend*q)*L*q, math.sin(a + bend*q)*L*q, -0.10*q*q*L)); l2 = 0.085*(1 - q*0.85)*(L/0.45)**0.5
                for s2 in (-1, 1): c = (0.045*g, 0.15*g, 0.022*g); leaf(m, p, a + bend*q + s2*1.05, l2, 0.021*(1 - .5*q), c, (0.09*g, 0.25*g, 0.035*g), n=3)
            m.strip([o, o + Vector((math.cos(a + bend/2)*L*.5, math.sin(a + bend/2)*L*.5, -.01)), o + Vector((math.cos(a + bend)*L, math.sin(a + bend)*L, -.1*L))], [.005, .004, .001], [(0.10, .16, .04)]*3)
    m.strip([Vector((0.03*math.sin(f*2.5), f*1.96, 0.05*math.sin(f*3))) for f in np.linspace(0, 1, 14)], list(np.linspace(.013, .002, 14)), [(0.13, .12, .045)]*14); m.make(s); cam(s, 1, 2, 512, 1024); return s
def palm():
    s = fresh(); m = M(); N = 46
    for i in range(N):
        f = i/N; y = 0.14 + f*1.62
        for sd in (-1, 1):
            g = R.uniform(0.8, 1.2); L = (0.50*math.sin(math.pi*(0.2 + 0.72*f))**0.6)*R.uniform(.9, 1.06); a = math.pi/2 - sd*(1.12 - 0.72*f + R.uniform(-.09, .09)); leaf(m, Vector((0, y, 0)), a, L, 0.019, (0.05*g, 0.14*g, 0.025*g), (0.13*g, 0.22*g, 0.045*g), droop=R.uniform(.1, .4), curl=sd*-R.uniform(.1, .4))
    m.strip([Vector((0, f*1.8, 0.01)) for f in np.linspace(0, 1, 9)], list(np.linspace(.018, .003, 9)), [(0.2, .22, .07)]*9); m.make(s); cam(s, 1, 2, 512, 1024); return s
def grass(dry, seed):
    s = fresh(); m = M(); r = random.Random(seed)
    for i in range(150 if not dry else 120):
        x = r.gauss(0, 0.125); L = r.uniform(.4, .95)*(1 - abs(x)*0.9); a = math.pi/2 - x*r.uniform(.8, 2.2) + r.gauss(0, .10); g = r.uniform(.65, 1.3); old = r.random() < (0.75 if dry else 0.13)
        c0, c1 = ((0.16*g, .125*g, .05*g), (0.42*g, .33*g, .15*g)) if old else ((0.03*g, .075*g, .015*g), (0.13*g, .235*g, .045*g)) if not dry else ((0.08*g, .10*g, .03*g), (0.27*g, .27*g, .09*g))
        curl = -math.copysign(r.uniform(.05, .8), x + r.gauss(0, .1)); o = Vector((x, 0, r.uniform(-.3, .3))); pts = []; p = o.copy()
        for k in range(10): pts.append(p.copy()); b = a + curl*(k/9)**1.6; p = p + Vector((math.cos(b), math.sin(b), 0))*L/9
        w = r.uniform(.0045, .0085); m.strip(pts, [w*(1 - (k/9)**2.4) + .0006 for k in range(10)], [mix(c0, c1, k/9) for k in range(10)], fold=.5)
        if dry and r.random() < 0.3:  # seed heads
            t = pts[-1]; d = (pts[-1] - pts[-2]).normalized(); h = math.atan2(d.y, d.x)
            for k in range(22): leaf(m, t - d*0.006*k, h + r.uniform(-.7, .7), r.uniform(.02, .045), .0028, (0.45*g, .34*g, .2*g), (0.62*g, .5*g, .34*g), n=2)
    m.make(s, .6); cam(s, 1, 1, 512, 512); return s
def flower():
    s = fresh(); m = M(); r = random.Random(3)
    for i in range(9):
        x = r.uniform(-.3, .3); h = r.uniform(.4, .85); top = Vector((x*1.3, h, r.uniform(0, .3))); m.strip([Vector((x*.4, 0, 0)), Vector((x, h*.5, 0)), top], [.006, .005, .004], [(0.05, .13, .03)]*3)
        for k in range(3): leaf(m, Vector((x*.7, h*r.uniform(.1, .5), 0)), r.uniform(.3, 2.8), r.uniform(.1, .18), .02, (0.04, .12, .025), (0.1, .22, .05), n=5)
        for k in range(11): leaf(m, top, k*math.tau/11, .075, .017, (0.95, .8, .35), (0.95, .95, .92), droop=.3, n=4)
        for k in range(7): leaf(m, top + Vector((0, 0, .02)), k*.9, .018, .008, (0.85, .45, .02), (0.9, .6, .05), n=2)
    m.make(s); cam(s, 1, 1, 512, 512); return s
ALL = dict(fern=fern, palm=palm, grass=lambda: grass(False, 5), dry=lambda: grass(True, 8), flower=flower)
for k in sys.argv[1:] or ALL: s = ALL[k](); s.render.filepath = f'/home/user/tiger-proto/studio/out/{k}.png'; bpy.ops.render.render(write_still=True)
