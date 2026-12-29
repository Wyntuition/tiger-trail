"""Cuts the photo textures to game size. Run: python3 pictures.py <x-aframe-enviropacks asset folder> <ez-tree pictures folder>
Sources: Poly Haven and ambientCG (CC0), ez-tree (MIT), and our own renders from cards.py."""
import sys, os, numpy as np
from PIL import Image
from scipy import ndimage as nd
A, E = sys.argv[1], sys.argv[2]; O = '../js/assets/'
def fit(a, mean, con=1.0):  # give a photo the brightness we want, so the layers match
    a = a.astype(np.float32); m = a.reshape(-1, 3).mean(0); return np.clip((a - m)*con + np.array(mean), 0, 255).astype(np.uint8)
def flat(a, k):  # take away large light and dark spots, so the repeat is not seen
    a = a.astype(np.float32); b = np.stack([nd.gaussian_filter(a[..., c], 90, mode='wrap') for c in range(3)], -1); return np.clip(a - (b - b.mean((0, 1)))*k, 0, 255)
G = [('aerial_grass_rock_2k_jpg/aerial_grass_rock_%s_2k.jpg', 'diff', 'nor', (92, 104, 46), .75, 1.0), ('forrest_ground_03_2k_jpg/forrest_ground_03_%s_2k.jpg', 'diff', 'nor', (112, 86, 60), .6, 1.15), ('mossy_rock_2k_jpg/mossy_rock_%s_2k.jpg', 'diff', 'nor', (108, 108, 88), .5, 1.0), ('Snow003_2K-JPG/Snow003_2K_%s.jpg', 'Color', 'Normal', (232, 239, 247), .3, 1.0), ('sandstone_cracks_2k_jpg/sandstone_cracks_%s_2k.jpg', 'diff', 'nor', (150, 116, 78), .6, 1.0)]
S = 1024; col, nor = [], []
for f, c, n, mean, k, con in G:
    col.append(fit(flat(np.asarray(Image.open(f'{A}/{f % c}').convert('RGB').resize((S, S), Image.LANCZOS)), k), mean, con)); nor.append(np.asarray(Image.open(f'{A}/{f % n}').convert('RGB').resize((S, S), Image.LANCZOS)))
for i, n in enumerate(['grass', 'litter', 'rock', 'snow', 'cracks']): Image.fromarray(col[i]).save(f'{O}ground-{n}.webp', quality=76, method=6); Image.fromarray(nor[i]).resize((512, 512), Image.LANCZOS).save(f'{O}ground-{n}-n.webp', quality=80, method=6)
def spread(im, size):  # colour runs on under the clear parts, so leaf edges have no dark line
    a = np.asarray(im.convert('RGBA').resize(size, Image.LANCZOS)).copy(); i = nd.distance_transform_edt(a[..., 3] < 200, return_distances=False, return_indices=True); a[..., :3] = a[i[0], i[1], :3]; return Image.fromarray(a)
for src, name, size in [(f'{E}/16_ME.png', 'leaf-ash', (512, 512)), (f'{E}/17_wE.png', 'leaf-aspen', (512, 512)), (f'{E}/18_cE.png', 'leaf-oak', (512, 512)), (f'{E}/19_IE.png', 'leaf-pine', (512, 512)), ('out/fern.png', 'fern', (512, 1024)), ('out/palm.png', 'palm', (512, 1024)), ('out/grass.png', 'grass', (512, 512)), ('out/dry.png', 'dry', (512, 512)), ('out/flower.png', 'flower', (256, 256))]: spread(Image.open(src), size).save(f'{O}{name}.webp', quality=82, method=6, exact=True)
b = 'bark_brown_02_2k_jpg/bark_brown_02_'; Image.open(f'{A}/{b}diff_2k.jpg').convert('RGB').resize((512, 1024), Image.LANCZOS).save(O + 'bark.webp', quality=78); Image.open(f'{A}/{b}nor_2k.jpg').convert('RGB').resize((512, 1024), Image.LANCZOS).save(O + 'bark-n.webp', quality=80)
for i, n in ((1, 'birch'), (2, 'birch-n')): f = [q for q in os.listdir(E) if q.startswith(f'{i}_')][0]; Image.open(f'{E}/{f}').convert('RGB').resize((512, 512), Image.LANCZOS).save(f'{O}{n}.webp', quality=78)
