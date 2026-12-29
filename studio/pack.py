"""Writes the game's files: the mesh as a script (some hosts do not serve model files), the coats as pictures. Run: python3 pack.py"""
import numpy as np, json, base64, os
from PIL import Image
R, B = json.load(open('out/rig.json')), json.load(open('out/bones.json')); out = {}
for n in ('low', 'far'):
    d = np.load(f'out/{n}.npz'); p = d['p']; lo, hi = p.min(0), p.max(0)
    nn = d['n']/np.maximum(np.linalg.norm(d['n'], axis=1, keepdims=True), 1e-9); sw = np.round(d['sw']*255).astype(int); sw[:, 0] += 255 - sw.sum(1)
    parts = dict(p=np.round((p - lo)/(hi - lo)*65535).astype('<u2'), n=np.round(nn*127).astype('i1'), uv=np.round(np.clip(d['uv'], 0, 1)*65535).astype('<u2'), si=d['si'].astype('u1'), sw=sw.astype('u1'), i=d['f'].astype('<u2'))
    out[n] = dict(lo=lo.tolist(), hi=hi.tolist(), **{k: base64.b64encode(v.tobytes()).decode() for k, v in parts.items()})
os.makedirs('../js/assets', exist_ok=True)
open('../js/assets/tiger-mesh.js', 'w').write('// Made by studio/pack.py from the Blender sculpt. Do not edit.\nexport const RIG = ' + json.dumps(R) + ';\nexport const BONES = ' + json.dumps(B) + ';\nexport const MESH = ' + json.dumps(out) + ';\n')
for c in ('bengal', 'malayan', 'sumatran', 'amur'):
    if os.path.exists(f'out/coat-{c}.png'): Image.open(f'out/coat-{c}.png').save(f'../js/assets/coat-{c}.webp', quality=84, method=6)
Image.open('out/fur.png').save('../js/assets/fur.webp', quality=88, method=6)
Image.open('out/normal.png').convert('RGB').resize((1024, 1024), Image.LANCZOS).save('../js/assets/tiger-normal.webp', quality=88, method=6)
os.system('ls -la ../js/assets')
