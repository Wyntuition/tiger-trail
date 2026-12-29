"""Paints the coats on the skin's flat map: every dot knows its place on the body, so stripes follow the real shape.
Run: python3 paint.py [size] [coat ...]"""
import numpy as np, json, math, sys
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd
S = int(sys.argv[1]) if len(sys.argv) > 1 else 2048
R = json.load(open('out/rig.json')); d = np.load('out/low.npz'); V, N, UV, F = d['p'], d['n'], d['uv'], d['f']
def raster():
    P = np.zeros((S, S, 6), np.float32); M = np.zeros((S, S), bool); A = np.concatenate([V, N], 1); T = UV*S - 0.5; T[:, 1] = S - 1 - T[:, 1]
    for f in F:
        t = T[f]; x0, y0 = np.floor(t.min(0) - 1).astype(int); x1, y1 = np.ceil(t.max(0) + 1).astype(int); x0, y0 = max(0, x0), max(0, y0); x1, y1 = min(S - 1, x1), min(S - 1, y1)
        X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); a, b, c = t; D = (b[0]-a[0])*(c[1]-a[1]) - (c[0]-a[0])*(b[1]-a[1])
        if abs(D) < 1e-9: continue
        v = ((X-a[0])*(c[1]-a[1]) - (c[0]-a[0])*(Y-a[1]))/D; w = ((b[0]-a[0])*(Y-a[1]) - (X-a[0])*(b[1]-a[1]))/D; u = 1 - v - w
        k = (u > -0.02) & (v > -0.02) & (w > -0.02); P[Y[k], X[k]] = u[k][:, None]*A[f[0]] + v[k][:, None]*A[f[1]] + w[k][:, None]*A[f[2]]; M[Y[k], X[k]] = True
    return P, M
P, M = raster(); idx = nd.distance_transform_edt(~M, return_distances=False, return_indices=True)
p = P[M][:, :3]; n = P[M][:, 3:]; n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
x, y, z = p.T; az = np.abs(z); sd = np.sign(z)
sm = lambda a, b, v: (lambda t: t*t*(3 - 2*t))(np.clip((v - a)/(b - a), 0, 1))
rs = np.random.RandomState(3); G = [nd.gaussian_filter(rs.randn(64, 64, 64).astype(np.float32), 1.0, mode='wrap') for _ in range(3)]; G = [g/g.std() for g in G]
def noise(f, i=0, st=(1, 1, 1)): return nd.map_coordinates(G[i], [(x*st[0]*f) % 64, (y*st[1]*f) % 64, (z*st[2]*f + 7*i) % 64], order=1, mode='wrap')
# head coordinates
HO, PIT, HS = R['headAt'], R['headPitch'], R['headScale']
dx, dy = (x - HO[0])/HS, (y - HO[1])/HS; hx = dx*math.cos(PIT) + dy*math.sin(PIT); hy = -dx*math.sin(PIT) + dy*math.cos(PIT); hz = az/HS
hn = n[:, 0]*math.cos(PIT) + n[:, 1]*math.sin(PIT)
head = sm(-0.24, -0.15, hx)*(y > 1.12); D3 = lambda c: np.sqrt((hx - c[0])**2 + (hy - c[1])**2 + (hz - c[2])**2)
ear = (hy > 0.125) & (hz > 0.05) & (np.sqrt((hx + 0.075)**2 + (hy - 0.165)**2*0.6 + (hz - 0.115)**2) < 0.105); earF = sm(-0.1, 0.35, hn)*ear
front = (x > 0.2) & (y < 0.80); hind = (x < -0.3) & (y < 0.80)
COATS = {  # back, side, white, stripe, how many stripes, how wide, white reach
  'bengal': ((178, 98, 42), (208, 134, 68), (240, 230, 212), (22, 16, 13), 17, 1.0, 0.0, 11),
  'malayan': ((168, 88, 36), (198, 122, 58), (236, 224, 203), (18, 13, 10), 20, 0.78, -0.04, 23),
  'sumatran': ((158, 80, 34), (190, 112, 50), (230, 216, 192), (15, 11, 9), 23, 0.86, -0.05, 37),
  'amur': ((186, 118, 62), (212, 154, 94), (246, 240, 230), (44, 33, 26), 14, 0.78, 0.06, 51)}

def brush(im, pts, k):  # a tapered stroke
    a = np.array(pts, float); t = np.gradient(a[:, :2], axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9; q = np.stack([-t[:, 1], t[:, 0]], 1)
    im.polygon([tuple(v) for v in np.concatenate([a[:, :2] + q*a[:, 2:3], (a[:, :2] - q*a[:, 2:3])[::-1]])], fill=k)
def trunk(seed, count, wide):
    """The side of the body, rolled flat: across = along the back, down = from the spine to the belly."""
    W, H = 2800, 1500; r = np.random.RandomState(seed); im = Image.new('L', (W, H), 0); g = ImageDraw.Draw(im); X = lambda v: (v + 1.4)*1000; 
    for i in range(count):
        c = -1.12 + 2.28*(i + r.uniform(-0.18, 0.18))/(count - 1); rump = max(0, (-0.35 - c)/0.7); sh = max(0, (c - 0.45)/0.6)
        ln = r.uniform(0.60, 0.92)*(1 - 0.12*sh); w0 = r.uniform(13, 21)*wide*(17/count)**0.5; lean = r.uniform(-60, 30) + rump*330 - sh*60; sway, ph = r.uniform(8, 26), r.uniform(0, 6)
        def line(o, f0, f1, wk, bend=0):
            pt = []
            for k in range(41):
                f = f0 + (f1 - f0)*k/40; e = k/40; tp = min(1, 0.42 + 2.1*e)*min(1, (1 - e)*2.6)**0.8; pt.append((X(c) + o + lean*f*f + sway*math.sin(f*6 + ph) + bend*math.sin(math.pi*e), 14 + f*H, w0*wk*tp*(1 + 0.22*math.sin(f*17 + ph)) + 1.0))
            brush(g, pt, 255)
        kind = r.rand(); s0 = r.uniform(0, 0.02) if r.rand() < 0.75 else r.uniform(0.05, 0.13)
        if kind < 0.42:  # a loop: two lines that open and close
            b = r.uniform(24, 38); line(0, s0, ln, 0.72, b); line(0, s0 + 0.04, ln*r.uniform(0.75, 1), 0.72, -b)
        elif kind < 0.7:  # a fork
            m = r.uniform(0.22, 0.42); line(0, s0, ln, 1); line(0, m, min(0.95, ln + 0.05), 0.6, r.choice([-1, 1])*r.uniform(40, 60))
        else: line(0, s0, ln*0.55, 1.05); line(r.uniform(-14, 14), ln*0.62, ln + 0.06, 0.8)
        if r.rand() < 0.75: o = 1140/count; line(o, r.uniform(0.28, 0.45), r.uniform(0.6, 0.8), 0.45)
        if r.rand() < 0.5: o = 1140/count; line(o*0.9, 0.0, r.uniform(0.1, 0.18), 0.5)
    return np.asarray(im.filter(ImageFilter.GaussianBlur(2.2)), np.float32)/255
def legs(seed, rows, wide, outer, y0, y1):
    """A leg, rolled flat: across = around the leg (middle = outside), down = from top to paw."""
    W, H = 1200, 1000; r = np.random.RandomState(seed); im = Image.new('L', (W, H), 0); g = ImageDraw.Draw(im)
    for i in range(rows):
        cy = H*(i + 0.5 + r.uniform(-0.2, 0.2))/rows; c = W*r.uniform(0.40, 0.60); hw = W*outer*r.uniform(0.7, 1.15); b = r.uniform(-40, 40); w0 = r.uniform(12, 20)*wide*(1.1 - 0.5*i/rows)
        for sg in ([1, -1] if r.rand() < 0.75 else [r.choice([1, -1])]):
            gap = 0 if r.rand() < 0.5 else W*0.05; brush(g, [(c + sg*(gap + hw*k/20), cy + b*(k/20)**2 + 9*math.sin(k*0.5 + i), w0*min(1, .5 + k/8)*(1 - (k/20)**2.2) + 0.8) for k in range(21)], 255)
        if r.rand() < 0.45: brush(g, [(c - 50 + 9*k, cy + 0.45*H/rows + 5*math.sin(k), 7*wide*math.sin(math.pi*(k + .5)/12)) for k in range(12)], 255)
    return np.asarray(im.filter(ImageFilter.GaussianBlur(2.2)), np.float32)/255
def polyd(pts, a, b):  # distance to a line, and how far along it
    best = np.full(len(a), 9.0, np.float32); al = np.zeros(len(a), np.float32); q = np.array(pts, float); m = len(q) - 1
    for i in range(m):
        v = q[i+1] - q[i]; t = np.clip(((a - q[i, 0])*v[0] + (b - q[i, 1])*v[1])/(v@v + 1e-12), 0, 1); e = np.hypot(a - q[i, 0] - v[0]*t, b - q[i, 1] - v[1]*t); k = e < best; best[k] = e[k]; al[k] = (i + t[k])/m
    return best, al
def curve(a, b, c, k=9): t = np.linspace(0, 1, k)[:, None]; return (1-t)**2*np.array(a) + 2*t*(1-t)*np.array(b) + t*t*np.array(c)

def coat(name):
    back, side, white, stripe, count, wide, wr, seed = COATS[name]; back, side, white, stripe = [np.array(c, np.float32)/255 for c in (back, side, white, stripe)]
    j = 0.0022*noise(420, 0, (0.5, 1, 1)) + 0.0028*noise(95, 1); j2 = 0.007*noise(60, 2)
    xx, yy = x + j + j2, y + j*0.5
    # base colours
    k = sm(0.98, 1.38, y + 0.05*noise(9, 1))[:, None]; col = side*(1 - k) + back*k
    under = sm(0.10, 0.62, -n[:, 1] + np.clip(0.80 + wr - y, -1, 0.10)*1.1*sm(0.45, 0.62, y) - 0.5*sm(0.6, 0.45, y) + 0.10*noise(14, 1))*sm(1.10, 0.86, y)*(x > -1.05)
    inner = 0.95*sm(0.15, 0.65, -n[:, 2]*sd + 0.12*noise(16, 2))*sm(0.92, 0.72, y)*(az > 0.015); chest = sm(0.35, 0.85, n[:, 0])*sm(1.02, 0.84, y)*(x > 0.7)*0.75
    throat = sm(0.15, 0.7, -n[:, 1])*(x > 0.85)*(y > 0.85); tl = sm(-1.10, -1.2, x); tu = sm(0.0, 0.6, -n[:, 1])*tl*0.8; paws = sm(0.20, 0.05, y)*0.30
    w = np.clip(np.maximum.reduce([under*(1 - tl), inner, chest, throat, tu, paws]), 0, 1)
    face = [((0.128, 0.076, 0.070), 0.026, 1), ((0.125, -0.006, 0.092), 0.030, 0.9), ((0.255, -0.050, 0.055), 0.062, 1), ((0.215, -0.062, 0.075), 0.055, 1), ((0.315, -0.055, 0.025), 0.036, 1), ((0.0, -0.070, 0.150), 0.092, 1), ((-0.10, -0.12, 0.15), 0.09, .9), ((0.20, -0.11, 0.0), 0.10, 1)]
    for c, r_, a in face: w = np.maximum(w, a*head*sm(r_*1.25, r_*0.75, D3(c) + 0.006*noise(40, 1)))
    w = np.where(head > 0.5, np.maximum(w, sm(0.25, 0.7, -n[:, 1])*(hx > -0.2)), w)
    col = col*(1 - w[:, None]) + white*w[:, None]
    # stripes
    ang = np.arctan2(az, y - 1.03 + 0.0*x)/math.pi; st = np.zeros(len(x), np.float32)
    for s, sdv in ((1, 0), (-1, 1)):
        a = trunk(seed + sdv, count, wide); h = nd.map_coordinates(a, [np.clip((ang + j)*1500, 0, 1499), np.clip((xx + 1.4)*1000, 0, 2799)], order=1); st = np.where((sd >= 0) == (s > 0), h, st)
    st *= sm(1.14, 1.05, x + 0.25*(y - 1.25))*sm(0.62, 0.80, y + 0.03*noise(12))*(1 - tl)*(1 - 0.75*under)
    B = R['bind']
    def bands(x0, rows, outer, y0, y1, mask, sdx, wd):
        out = np.zeros(len(x), np.float32)
        for s in (1, -1):
            a = legs(sdx + s, rows, wd, outer, y0, y1); an = np.arctan2(x - x0(y), (az - 0.17)); u = 0.5 + an/(2*math.pi)
            h = nd.map_coordinates(a, [np.clip((y1 - yy)/(y1 - y0)*1000, 0, 999), np.clip((u + j)*1200, 0, 1199)], order=1); out = np.where((sd >= 0) == (s > 0), h, out)
        return out*mask
    st = np.maximum(st, bands(lambda q: np.interp(q, [0.1, 0.31, 0.58, 0.95], [-0.80, -0.895, -0.56, -0.74]), 9, 0.34, 0.10, 0.95, hind*sm(0.86, 0.76, y + 0.02*noise(12)), seed + 5, wide))
    st = np.maximum(st, bands(lambda q: np.interp(q, [0.1, 0.56, 0.9], [0.69, 0.53, 0.66]), 7, 0.17, 0.12, 0.88, front*sm(0.86, 0.74, y), seed + 9, wide*0.6))
    st *= 1 - 0.85*inner*(y < 0.6)
    # neck: collars that run from the nape to the throat
    r = np.random.RandomState(seed + 77)
    for i in range(3):
        c = 1.00 + i*0.075; e = xx + (y - 1.25)*0.42 - c - 0.012*np.sin(ang*14 + i*2 + sd); wd = 0.0115*wide*(0.55 + 0.6*np.sin(np.clip(ang/0.72, 0, 1)*math.pi)); st = np.maximum(st, sm(1.25, 0.75, np.abs(e)/np.maximum(wd, 1e-4))*sm(0.74, 0.62, ang)*(head < 0.5))
    # tail rings and tip
    tt = (R['tail'][0] - x)/(R['tailStep']*R['tailJoints']); ring = sm(0.05, 0.35, np.sin(tt*2*math.pi*8.5 + 0.8 + 6*j) - 0.12 - 0.25*np.maximum(0, -n[:, 1]))*sm(0.10, 0.2, tt); st = np.maximum(st, np.maximum(ring, sm(0.90, 0.93, tt))*tl)
    # face: lines on the forehead (seen from above) and on the cheeks (seen from the side)
    st *= 1 - (hx > -0.17)*(y > 1.12); jx, jy, jz = hx + j*0.6, hy + j*0.6, hz + j*0.5; up = sm(0.15, 0.45, n[:, 1])*head*(~ear); sdm = sm(0.15, 0.4, np.abs(n[:, 2]))*head*(~ear)
    L = []
    for i in range(6): o = -0.085 + i*0.036; L.append((up, jx, jz, curve((o + 0.008, 0.004 + 0.004*(i % 2)), (o + 0.024, 0.030), (o - 0.004, 0.074 - 0.006*i)), 0.0068*wide))
    L += [(up, jx, jz, [(-0.13, 0.001), (0.0, 0.001), (0.095, 0.0)], 0.0042*wide), (up, jx, jz, curve((0.125, 0.018), (0.10, 0.036), (0.108, 0.062)), 0.0042*wide), (up, jx, jz, curve((0.085, 0.05), (0.06, 0.082), (0.03, 0.10)), 0.006*wide)]
    for a, b, c, q in [((0.055, 0.055), (0.020, 0.0), (0.045, -0.075), .0075), ((0.0, 0.085), (-0.030, 0.01), (-0.004, -0.105), .0095), ((-0.055, 0.09), (-0.085, -0.02), (-0.052, -0.135), .010), ((-0.115, 0.07), (-0.135, -0.04), (-0.105, -0.15), .010), ((0.105, 0.012), (0.075, -0.012), (0.078, -0.048), .0048), ((-0.028, 0.10), (-0.05, 0.04), (-0.028, -0.02), .005)]: L.append((sdm, jx, jy, curve(a, b, c), q*wide))
    for m, a, b, pts, wd in L: e, al = polyd(pts, a, b); st = np.maximum(st, m*sm(1.3, 0.7, e/(wd*(0.25 + np.sin(np.clip(al*0.94 + 0.03, 0, 1)*math.pi)**0.7))))
    EYE = (0.1405, 0.040, 0.0705); de = D3(EYE); st = np.maximum(st, sm(0.040, 0.033, de + 0.003*noise(60))*head)
    e, al = polyd(curve((0.158, 0.026), (0.176, 0.008), (0.196, -0.006)), hx, hy); st = np.maximum(st, sm(0.0085, 0.0045, e)*(1 - al*0.7)*head*(hz > 0.02))
    col = col*(1 - st[:, None]) + stripe*st[:, None]
    # ears: black back with a white spot, pale inside
    bk = ear & (hn < 0.12); spot = 0.8*sm(0.030, 0.012, np.sqrt((hy - 0.180)**2 + (hz - 0.118)**2)); c2 = stripe*(1 - spot[:, None]) + white*spot[:, None]; edge = sm(-0.16, -0.03, hy - 0.265 + 0.10); q = (bk*sm(0.128, 0.142, hy))[:, None]; col = col*(1 - q) + c2*q
    q = (earF*sm(0.128, 0.145, hy)*0.9)[:, None]; col = col*(1 - q) + (white*0.9 + side*0.05)*q
    # nose, lips, whisker spots, claws' shadow
    nz = head*sm(0.292, 0.300, hx + 0.35*np.maximum(0, hy - 0.004))*sm(-0.022, -0.012, hy)*sm(0.046, 0.038, hz); pink = np.array([0.60, 0.33, 0.28], np.float32)*(1 + 0.07*noise(70)[:, None]); col = col*(1 - nz[:, None]) + pink*nz[:, None]
    mo = head*sm(0.0075, 0.004, np.minimum(polyd([(0.330, -0.070), (0.304, -0.082), (0.262, -0.088), (0.19, -0.083), (0.12, -0.078)], hx, hy)[0], 9)); mo = np.maximum(mo, head*sm(0.0045, 0.0022, hz)*(hx > 0.29)*(hy < -0.016)*(hy > -0.08)); mo = np.maximum(mo, 0.9*sm(0.013, 0.008, D3((0.322, -0.006, 0.025))))
    col = col*(1 - mo[:, None]) + np.array([0.05, 0.035, 0.035], np.float32)*mo[:, None]
    for i in range(4):
        for m in range(4): q = head*sm(0.0052, 0.0030, np.hypot(hx - (0.285 - 0.026*m - 0.004*i), hy + 0.022 + 0.0135*i + 0.002*m))*(hz > 0.03)*0.75; col = col*(1 - q[:, None]) + stripe*q[:, None]
    # hair: fine light and dark strands along the lie of the coat, and patches of tone
    hair = noise(300, 0, (0.22, 1, 1)); col *= (1 + 0.085*hair + 0.05*noise(26, 2) + 0.045*noise(7, 1))[:, None]
    q = np.clip(0.10*noise(260, 1, (0.2, 1, 1)), 0, 1)[:, None]; col = col*(1 - q) + np.array([1, .93, .8])*q
    im = np.zeros((S, S, 3), np.float32); im[M] = np.clip(col, 0, 1); im = im[idx[0], idx[1]]; Image.fromarray((im*255).astype(np.uint8)).save(f'out/coat-{name}.png')
def fur():
    """Red: how long the hair is. Green: shade in the folds. Blue: how wet and shiny (nose, lips)."""
    L = 0.42 + 0.30*sm(0.95, 0.70, y)*(y > 0.6) + 0.25*sm(0.9, 1.15, x)*(1 - head); L = np.where(y < 0.6, 0.34, L); L = np.where(y < 0.16, 0.16, L)
    L = np.maximum(L, 0.55*sm(-1.08, -1.2, x)); ruff = head*sm(0.17, 0.05, np.sqrt((hx + 0.10)**2 + (hy + 0.08)**2*0.7 + (hz - 0.15)**2)); L = L*(1 - head) + head*(0.20 + 0.80*ruff + 0.35*sm(0.6, 1.0, -n[:, 1])*(hx < 0.27))
    L = np.where(head > .5, L*sm(0.33, 0.12, hx + 0.02), L); L = np.where(head > .5, np.maximum(L, 0.09*(hx < 0.285)), L); L *= sm(0.032, 0.055, D3((0.1405, 0.040, 0.0705)))*0.999 + 0.001; L = np.where(ear, 0.16 + 0.5*earF*sm(0.19, 0.13, hy), L)
    wet = head*np.maximum(sm(0.290, 0.300, hx)*(hy > -0.022)*(hz < 0.046), sm(0.007, 0.004, polyd([(0.330, -0.070), (0.262, -0.088), (0.12, -0.078)], hx, hy)[0])); L = L*(1 - wet)
    a = np.asarray(Image.open('out/ao.png').convert('L').resize((S, S), Image.LANCZOS), np.float32)/255; im = np.zeros((S, S, 3), np.float32); im[M] = np.stack([np.clip(L, 0, 1), a[M], wet], 1); im = im[idx[0], idx[1]]
    Image.fromarray((im*255).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS).save('out/fur.png')
if __name__ == '__main__':
    fur()
    for c in (sys.argv[2:] or COATS): coat(c); print(c)
