"""Sculpts the tiger: muscles, bones and skin as soft shapes that melt together, then one smooth surface.
The pose is the game's standing pose, so the skeleton fits. x = forward, y = up, z = left. Run: python3 sculpt.py"""
import numpy as np, math, json, sys
from skimage import measure

VOX = float(sys.argv[1]) if len(sys.argv) > 1 else 0.0055
LO, HI = np.array([-1.42, -0.03, -0.02]), np.array([1.95, 1.86, 0.50])
ax = [np.arange(LO[i], HI[i], VOX, dtype=np.float32) for i in range(3)]
D = np.full([len(a) for a in ax], 9.0, dtype=np.float32)

# ---- the skeleton, the same numbers as in the game (rig.json is read by tiger.js) ----
def two_bone(L1, L2, tx, ty, s):
    d = math.hypot(tx, ty); aim = math.atan2(tx, -ty)
    a = math.acos((L1*L1 + d*d - L2*L2) / (2*L1*d)); b = math.acos((L1*L1 + L2*L2 - d*d) / (2*L1*L2))
    h = aim + s*a; k = -s*(math.pi - b)
    kn = (L1*math.sin(h), -L1*math.cos(h)); f = h + k
    return h, k, kn, (kn[0] + L2*math.sin(f), kn[1] - L2*math.cos(f))
RIG = dict(front=dict(x=0.66, y=1.0, z=0.185, L1=0.46, L2=0.50), hind=dict(x=-0.74, y=1.0, z=0.17, L1=0.47, L2=0.46, L3=0.27),
           paw=0.065, neck=[0.86, 1.16], head=[1.27, 1.37], tail=[-1.06, 1.2], tailStep=0.142, tailJoints=9)
F, H = RIG['front'], RIG['hind']
fh, fk, fe, fw = two_bone(F['L1'], F['L2'], 0.03, -(F['y'] - RIG['paw'] - 0.035), -1)
E = (F['x'] + fe[0], F['y'] + fe[1]); W = (F['x'] + fw[0], F['y'] + fw[1])
ha = 0.40; toe = (H['x'] - 0.05, RIG['paw'] + 0.0); hock = (toe[0] - math.sin(ha)*H['L3'], toe[1] + math.cos(ha)*H['L3'])
hh, hk, hkn, hf = two_bone(H['L1'], H['L2'], hock[0] - H['x'], hock[1] - H['y'], 1)
K = (H['x'] + hkn[0], H['y'] + hkn[1])
RIG['bind'] = dict(front=[fh, fk], hind=[hh, hk], hock=ha, elbow=E, wrist=W, knee=K, hockAt=hock, toe=toe)
json.dump(RIG, open('out/rig.json', 'w'))
print('elbow', E, 'wrist', W, 'knee', K, 'hock', hock, 'toe', toe)

# ---- soft shapes ----
def box(c, r):
    s = []
    for i in range(3):
        a = np.searchsorted(ax[i], c[i] - r[i]); b = np.searchsorted(ax[i], c[i] + r[i])
        s.append(slice(max(0, a), max(0, b)))
    return tuple(s)
def pts(s): return np.meshgrid(ax[0][s[0]], ax[1][s[1]], ax[2][s[2]], indexing='ij', sparse=True)
def smin(a, b, k):
    h = np.clip(0.5 + 0.5*(b - a)/k, 0, 1); return b + (a - b)*h - k*h*(1 - h)
def add(d, s, k): D[s] = smin(D[s], d, k)
def cut(d, s, k): D[s] = -smin(-D[s], d, k)
def ell(c, r, k=0.08, rot=0, yaw=0, op=add, tilt=0):
    m = max(r)*1.45 + k*2.2 + 0.05; s = box(c, (m, m, m))
    X, Y, Z = pts(s); X = X - c[0]; Y = Y - c[1]; Z = Z - c[2]
    if yaw: X, Z = X*math.cos(yaw) + Z*math.sin(yaw), -X*math.sin(yaw) + Z*math.cos(yaw)
    if rot: X, Y = X*math.cos(rot) + Y*math.sin(rot), -X*math.sin(rot) + Y*math.cos(rot)
    if tilt: Y, Z = Y*math.cos(tilt) + Z*math.sin(tilt), -Y*math.sin(tilt) + Z*math.cos(tilt)
    k0 = np.sqrt((X/r[0])**2 + (Y/r[1])**2 + (Z/r[2])**2); k1 = np.sqrt((X/r[0]**2)**2 + (Y/r[1]**2)**2 + (Z/r[2]**2)**2) + 1e-6
    op((k0*(k0 - 1)/k1).astype(np.float32), s, k)
def cone(a, b, ra, rb, k=0.06, op=add, flat=1.0):
    a, b = np.array(a, float), np.array(b, float); m = max(ra, rb) + k*2.2 + 0.05
    c = (a + b)/2; s = box(c, np.abs(a - b)/2 + m)
    X, Y, Z = pts(s); v = b - a; L = v@v
    t = np.clip(((X - a[0])*v[0] + (Y - a[1])*v[1] + (Z - a[2])*v[2]) / L, 0, 1)
    d = np.sqrt((X - a[0] - v[0]*t)**2 + (Y - a[1] - v[1]*t)**2 + ((Z - a[2] - v[2]*t)/flat)**2) - (ra + (rb - ra)*t)
    op(d.astype(np.float32), s, k)
def path(p, r, k, op=cut):
    for a, b in zip(p, p[1:]): cone(a, b, r, r, k, op)

# ---- trunk ----
ell((0.38, 1.00, 0), (0.62, 0.415, 0.265), 0.1)          # rib cage
ell((-0.22, 0.99, 0), (0.62, 0.30, 0.235), 0.12)         # belly
ell((-0.74, 1.09, 0), (0.36, 0.30, 0.215), 0.12)         # hips
ell((0.84, 1.02, 0), (0.22, 0.27, 0.19), 0.12)           # breast
cone((-0.95, 1.24, 0), (0.55, 1.30, 0), 0.10, 0.10, 0.12) # back
ell((0.60, 1.335, 0.075), (0.21, 0.10, 0.055), 0.07, rot=0.12)  # shoulder blade top
ell((-0.80, 1.27, 0.09), (0.2, 0.09, 0.07), 0.08)        # hip bone
ell((-0.44, 0.77, 0.10), (0.24, 0.13, 0.075), 0.12, rot=0.15) # loose skin at the flank
# ---- neck ----
cone((0.78, 1.15, 0), (1.22, 1.37, 0), 0.275, 0.175, 0.12)
cone((0.90, 1.0, 0), (1.27, 1.25, 0), 0.19, 0.12, 0.1)
ell((1.0, 1.25, 0.12), (0.26, 0.14, 0.09), 0.08, rot=0.4)
# ---- front leg ----
fz = F['z']
ell((0.66, 1.10, 0.185), (0.165, 0.30, 0.085), 0.08, rot=-0.28)   # shoulder
ell((0.76, 0.93, 0.19), (0.13, 0.17, 0.09), 0.07, rot=0.2)        # point of the shoulder
ell((0.55, 0.80, 0.185), (0.15, 0.165, 0.075), 0.07, rot=0.5)     # triceps
cone((F['x'] + 0.03, 0.93, fz), (E[0] + 0.02, E[1], fz), 0.15, 0.108, 0.07)
ell((E[0] - 0.045, E[1] + 0.035, fz), (0.05, 0.05, 0.045), 0.05)  # elbow
cone((E[0] + 0.02, E[1], fz), (W[0], W[1] + 0.07, fz), 0.105, 0.074, 0.05)
ell((E[0] + 0.05, E[1] - 0.11, fz + 0.01), (0.085, 0.17, 0.076), 0.05, rot=-0.2)  # forearm
cone((W[0], W[1] + 0.09, fz), (W[0] + 0.02, W[1] - 0.01, fz), 0.076, 0.080, 0.04)
# ---- hind leg ----
hz = H['z']
ell((-0.70, 0.90, 0.165), (0.235, 0.33, 0.11), 0.09, rot=0.3)    # thigh
ell((-0.90, 0.95, 0.13), (0.13, 0.25, 0.09), 0.08, rot=0.15)      # back of the thigh
cone((H['x'] + 0.02, 0.92, hz), (K[0] - 0.02, K[1], hz), 0.18, 0.115, 0.08)
ell((K[0] - 0.01, K[1] + 0.05, hz), (0.10, 0.15, 0.078), 0.07, rot=0.5)  # knee
cone((K[0] - 0.03, K[1], hz), (hock[0] + 0.01, hock[1], hz), 0.112, 0.064, 0.05)
ell(((K[0]*0.62 + hock[0]*0.38) - 0.035, K[1]*0.62 + hock[1]*0.38, hz), (0.14, 0.09, 0.066), 0.05, rot=0.75)  # calf
ell((hock[0] - 0.022, hock[1] + 0.02, hz), (0.05, 0.058, 0.042), 0.03, rot=-0.3)  # heel
cone((hock[0], hock[1], hz), (toe[0], toe[1] + 0.02, hz), 0.062, 0.068, 0.035)
# ---- paws: a pad, four toes with knuckles ----
def paw(px, pz, s):
    ell((px + 0.035*s, 0.062, pz), (0.105*s, 0.062, 0.082*s), 0.03)
    for dx, dz, r in [(0.10, -0.062, 0.036), (0.135, -0.022, 0.039), (0.135, 0.023, 0.039), (0.10, 0.062, 0.036)]:
        cone((px + (dx - 0.06)*s, 0.072, pz + dz*0.92*s), (px + dx*s, 0.040, pz + dz*1.08*s), r*s, r*0.95*s, 0.014)
    for dz in (-0.043, 0.0, 0.043):
        cone((px + 0.10*s, 0.085, pz + dz*s), (px + 0.19*s, 0.03, pz + dz*1.1*s), 0.004, 0.004, 0.016, cut)
paw(W[0] + 0.02, fz, 1.22); paw(toe[0] + 0.0, hz, 1.12)
# ---- tail: straight back here; the game bends it ----
T = RIG['tail']; tl = RIG['tailStep']*RIG['tailJoints']
# (added as its own part below, because it is longer than this grid)

# ---- head: hp puts head coordinates in place ----
HO, PIT, HS = (1.41, 1.42), -0.13, 1.2
def hp(x, y, z=0): return (HO[0] + HS*(x*math.cos(PIT) - y*math.sin(PIT)), HO[1] + HS*(x*math.sin(PIT) + y*math.cos(PIT)), z*HS)
def he(c, r, k=0.03, rot=0, yaw=0, op=add, tilt=0): ell(hp(*c), [q*HS for q in r], k*HS, PIT + rot, yaw, op, tilt)
def hc(a, b, ra, rb, k=0.03, op=add): cone(hp(*a), hp(*b), ra*HS, rb*HS, k*HS, op)
he((-0.03, 0.015, 0), (0.20, 0.150, 0.150), 0.06)            # skull
he((0.075, 0.045, 0), (0.12, 0.090, 0.098), 0.05, rot=-0.25)  # forehead
he((0.02, -0.045, 0.098), (0.13, 0.100, 0.066), 0.05, yaw=0.12) # cheek bone and jaw muscle
he((-0.08, -0.06, 0.105), (0.09, 0.135, 0.065), 0.05)         # ruff
hc((0.10, 0.045, 0), (0.262, 0.004, 0), 0.070, 0.047, 0.045)  # bridge of the nose
he((0.215, -0.040, 0.043), (0.100, 0.050, 0.050), 0.034, yaw=0.14) # whisker pads
he((0.285, -0.040, 0.026), (0.040, 0.042, 0.032), 0.018)      # front of the lip
he((0.302, 0.004, 0), (0.026, 0.024, 0.036), 0.016, rot=-0.3)  # nose
he((0.296, 0.002, 0.025), (0.020, 0.018, 0.014), 0.010)       # nose wing
hc((-0.02, -0.095, 0.055), (0.20, -0.098, 0.030), 0.060, 0.042, 0.04) # lower jaw
he((0.10, -0.085, 0.05), (0.13, 0.05, 0.045), 0.04)
he((0.240, -0.103, 0), (0.050, 0.030, 0.042), 0.022)           # chin
he((0.118, 0.083, 0.062), (0.050, 0.020, 0.038), 0.028, rot=-0.35, yaw=0.5) # brow
he((0.105, -0.004, 0.105), (0.055, 0.022, 0.028), 0.03, rot=-0.2, yaw=0.45) # under the eye
# ears: a round shell, open to the front
def ear():
    c = (-0.085, 0.160, 0.112)
    he(c, (0.032, 0.070, 0.062), 0.028, rot=0.10, yaw=0.42, tilt=0.36)
    he((c[0] + 0.036, c[1] + 0.012, c[2] + 0.014), (0.034, 0.052, 0.044), 0.012, rot=0.10, yaw=0.42, tilt=0.36, op=cut)
ear()
# eye: a hollow, then lids like thin ropes over the eyeball
EYE = (0.1405, 0.040, 0.0705); ER = 0.0275
he(EYE, (0.036, 0.026, 0.036), 0.012, yaw=0.6, op=cut)
def lid(up):
    p = []
    for i in range(9):
        a = -1.15 + 2.3*i/8
        oz, oy = math.sin(a)*0.030, (0.0195 if up else -0.0155)*math.cos(a)**0.8 + 0.006*math.sin(a)*(1) - 0.001
        ox = math.sqrt(max(0.00001, (ER + 0.0025)**2 - min((ER+0.0015)**2, oz*oz + oy*oy)))
        y = 0.62; p.append((EYE[0] + ox*math.cos(y) - oz*math.sin(y), EYE[1] + oy, EYE[2] + ox*math.sin(y) + oz*math.cos(y)))
    for a, b in zip(p, p[1:]): hc(a, b, 0.0062, 0.0062, 0.007)
lid(True); lid(False)
# mouth line, the line under the nose, nostrils
path([hp(0.318, -0.070, 0.0), hp(0.304, -0.082, 0.028), hp(0.262, -0.088, 0.060), hp(0.19, -0.083, 0.083), hp(0.12, -0.078, 0.102)], 0.0035, 0.009)
path([hp(0.330, -0.018, 0.0), hp(0.327, -0.070, 0.0)], 0.0028, 0.009)
path([hp(0.329, -0.001, 0.013), hp(0.320, -0.007, 0.024), hp(0.306, -0.004, 0.034)], 0.0050, 0.004)

# ---- skin ----
V, FA, _, _ = measure.marching_cubes(D, 0.0, spacing=(VOX,)*3); V = V + LO
# mirror: keep z >= 0 and copy it to the other side
print('half', len(V), len(FA))
np.savez('out/half.npz', v=V.astype(np.float32), f=FA.astype(np.int32))
EY = [hp(*EYE), ER*HS]; RIG['headScale'] = HS; RIG['eye'] = EY; RIG['headAt'] = HO; RIG['headPitch'] = PIT; json.dump(RIG, open('out/rig.json', 'w'))
