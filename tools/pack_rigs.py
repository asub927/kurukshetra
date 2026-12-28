"""Cuts the jointed-figure sheets into parts and writes public/art/{hi,lo}/rig_*.webp and rig.json.
Usage: python3 tools/pack_rigs.py <folder with parts_*.png, props.png, sama_far2.jpg, under.png>
Points are pixels on the 1254 px sheets. `a` is the joint a part hangs from, `b` the far joint."""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd
SRC = sys.argv[1]; OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'art')
# name: (point inside the part's box, a, b, optional cut (keep 'up' or 'down' of y, rounded)), optional scale
RIGS = {
  'krishna': dict(ppm=715, head=((300, 200), (428, 585), None, None, .80), body=((950, 700), (948, 1180), None), neck=(952, 80), near=(812, 178), far=(1120, 178),
    un=((100, 750), (122, 750), (112, 965), ('up', 985)), fn=((290, 1000), (290, 900), (308, 1150), ('down', 872)), uf=((455, 750), (455, 750), (450, 965), ('up', 985)), ff=((610, 1000), (612, 900), (612, 1150), ('down', 872)),
    eyes=[(384, 352, 31), (474, 349, 19)], brow=-34, mouth=(442, 452, 25), hair='#17131f', skin='#6ea0f0', lash=1),
  'arjuna': dict(ppm=715, head=((300, 200), (360, 560), None, None, .80), body=((950, 700), (985, 1175), None), neck=(961, 72), near=(800, 155), far=(1158, 150),
    un=((120, 760), (133, 755), (112, 955), ('up', 980)), fn=((290, 1000), (290, 900), (290, 1130), ('down', 872)), uf=((455, 760), (460, 755), (456, 955), ('up', 980)), ff=((610, 1000), (615, 900), (606, 1140), ('down', 872)),
    eyes=[(313, 330, 29), (414, 330, 25)], brow=-33, mouth=(366, 420, 24), tash=1, hair='#17120f', skin='#e08a4c'),
  'yudhishthira': dict(ppm=715, head=((300, 200), (385, 520), None, [(0, 0), (1254, 0), (1254, 455), (452, 455), (448, 520), (475, 560), (385, 600), (300, 560), (292, 500), (280, 545), (0, 545)], .80), body=((950, 700), (960, 1170), None), neck=(937, 85), near=(782, 172), far=(1120, 178),
    un=((120, 720), (130, 715), (112, 930), ('up', 955)), fn=((285, 1000), (285, 880), (292, 1130), ('down', 850)), uf=((450, 720), (450, 715), (450, 930), ('up', 955)), ff=((600, 1000), (592, 880), (614, 1130), ('down', 850)),
    eyes=[(394, 318, 29), (484, 316, 17)], brow=-32, mouth=(448, 414, 24), tash=1, hair='#17120f', skin='#e9a066'),
  'balarama': dict(ppm=715, flip=1, head=((400, 200), (392, 525), None, [(0, 0), (1254, 0), (1254, 552), (560, 552), (528, 538), (480, 508), (494, 565), (400, 592), (305, 565), (314, 508), (296, 530), (238, 550), (0, 550)], .80), body=((950, 700), (965, 1175), None), neck=(964, 78), near=(1118, 172), far=(818, 172),
    un=((455, 720), (455, 715), (450, 915), ('up', 940)), fn=((620, 1000), (620, 880), (622, 1130), ('down', 850)), uf=((120, 720), (125, 715), (116, 915), ('up', 940)), ff=((285, 1000), (285, 880), (282, 1130), ('down', 850)),
    eyes=[(352, 326, 30), (258, 324, 18)], brow=-33, mouth=(300, 446, 25), hair='#17131a', skin='#fbdccb'),
  'bhima': dict(ppm=750, head=((300, 100), (378, 405), None, None, .98), torso=((900, 200), (905, 398), None), neck=(918, 62), near=(752, 150), far=(1085, 140), hips=((930, 600), (930, 446), None), hn=(858, 540), hf=(1000, 540),
    un=((180, 1000), (200, 1025), (112, 1212), None), uf=((460, 1000), (468, 1025), (546, 1210), None), fist=((800, 1150), (686, 1040), (872, 1200), None), open=((1050, 1100), (955, 1040), (1130, 1160), None),
    tn=((200, 700), (200, 505), (198, 900), None), tf=((540, 700), (548, 505), (530, 900), None), sn=((1080, 800), (1088, 705), (1066, 925), None), sf=((790, 800), (795, 712), (775, 928), None),
    eyes=[(404, 224, 24), (473, 222, 14)], brow=-27, mouth=(446, 303, 20), tash=1, hair='#17120f', skin='#eda872'),
  'dury': dict(ppm=750, head=((300, 100), (322, 440), None, None, .94), torso=((800, 200), (775, 398), None), neck=(771, 62), near=(652, 160), far=(925, 150), hips=((980, 600), (975, 468), None), hn=(905, 560), hf=(1040, 560),
    un=((130, 1000), (140, 1000), (124, 1212), None), uf=((420, 1000), (412, 1000), (432, 1212), None), fist=((700, 1100), (603, 1058), (815, 1138), None), open=((1050, 1130), (918, 1052), (1130, 1150), None),
    tn=((220, 700), (232, 540), (214, 905), None), tf=((550, 700), (526, 540), (556, 905), None), sn=((830, 800), (828, 727), (800, 930), None), sf=((1090, 800), (1088, 727), (1068, 930), None),
    eyes=[(402, 264, 23), (446, 263, 8)], brow=-26, mouth=(434, 366, 17), tash=1, hair='#17120f', skin='#dfa06e'),
  'props': dict(ppm=750, bmace=((190, 700), (197, 980), (197, 150), None), dmace=((500, 700), (503, 980), (503, 150), None), bow=((830, 640), (842, 640), (842, 40), None), plough=((1100, 700), (1115, 900), (1115, 120), None)),
}
PARTS = ('head', 'body', 'torso', 'hips', 'un', 'fn', 'uf', 'ff', 'fist', 'open', 'tn', 'tf', 'sn', 'sf', 'bmace', 'dmace', 'bow', 'plough')
rig = {}
def save(im, name, small=.5):
    im.save(f'{OUT}/hi/{name}.webp', quality=88, method=6, alpha_quality=96); im.resize((max(1, round(im.width * small)), max(1, round(im.height * small))), Image.LANCZOS).save(f'{OUT}/lo/{name}.webp', quality=88, method=6)
for who, R in RIGS.items():
    sheet = Image.open(f'{SRC}/{"props" if who == "props" else "parts_" + who}.png').convert('RGBA'); arr = np.asarray(sheet); lab, k = nd.label(arr[..., 3] > 40); obj = nd.find_objects(lab); W = sheet.width; flip = R.get('flip'); m = {}
    for p in PARTS:
        if p not in R: continue
        spec = R[p]; spec = spec if len(spec) > 3 else (spec[0], spec[1], None, spec[2]); at, a, b, cut = spec[:4]; s = spec[4] if len(spec) > 4 else 1
        i = lab[at[1], at[0]]
        if not i: i = min((j + 1 for j in range(k) if nd.sum(lab == j + 1) > 5000), key=lambda j: max(0, obj[j-1][1].start - at[0], at[0] - obj[j-1][1].stop) + max(0, obj[j-1][0].start - at[1], at[1] - obj[j-1][0].stop))
        mask = nd.binary_dilation(lab == i, iterations=3) & (arr[..., 3] > 0); keep = mask
        if cut:
            g = Image.new('L', sheet.size, 0); d = ImageDraw.Draw(g)
            if isinstance(cut, tuple):  # rounded joint end, 58 px radius
                y = cut[1]; xs = np.where(lab[y] == i)[0]; x0, x1 = xs.min(), xs.max(); r = (x1 - x0) / 2
                if cut[0] == 'up': d.rectangle((0, 0, W, y - r * .6), fill=255); d.ellipse((x0, y - r * 1.5, x1, y + r * .5), fill=255)
                else: d.rectangle((0, y + r * .6, W, W), fill=255); d.ellipse((x0, y - r * .5, x1, y + r * 1.5), fill=255)
            else: d.polygon(cut, fill=255)
            keep = mask & (np.asarray(g) > 128)
        px = arr.copy(); al = px[..., 3].astype(np.float32) * keep
        if isinstance(cut, tuple):  # ink the new edge so a bent joint still reads as drawn
            edge = keep & ~nd.binary_erosion(keep, iterations=7) & nd.binary_dilation(mask & ~keep, iterations=9); px[edge, :3] = (22, 14, 16)
        elif cut: al = np.where(keep, nd.gaussian_filter(keep.astype(np.float32), 1.2), 0) * al
        px[..., 3] = al.clip(0, 255).astype(np.uint8); ys, xs = np.where(al > 20); x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        im = Image.fromarray(px).crop((x0, y0, x1, y1)); q = R['ppm'] / s
        X = (lambda v: (x1 - v) / q) if flip else (lambda v: (v - x0) / q)
        if flip: im = im.transpose(Image.FLIP_LEFT_RIGHT)
        e = dict(w=(x1 - x0) / q, h=(y1 - y0) / q, a=[X(a[0]), (a[1] - y0) / q])
        if b: e['b'] = [X(b[0]), (b[1] - y0) / q]
        if p in ('body', 'torso'): e.update({n: [X(R[n][0]), (R[n][1] - y0) / q] for n in ('neck', 'near', 'far')})
        if p == 'hips': e.update({n: [X(R[n][0]), (R[n][1] - y0) / q] for n in ('hn', 'hf')})
        if p == 'head': e.update(eyes=[[X(x), (y - y0) / q, w / q] for x, y, w in R['eyes']], brow=R['brow'] / q, mouth=[X(R['mouth'][0]), (R['mouth'][1] - y0) / q, R['mouth'][2] / q], tash=R.get('tash', 0), hair=R['hair'], skin=R['skin'], lash=R.get('lash', 0))
        m[p] = json.loads(json.dumps(e), parse_float=lambda v: round(float(v), 4)); save(im, f'rig_{who}_{p}', .55)
    rig[who] = m
json.dump(rig, open(f'{OUT}/rig.json', 'w'), separators=(',', ':'))
save(Image.open(f'{SRC}/sama_far2.jpg').convert('RGB'), 'sama')
u = Image.open(f'{SRC}/under.png').convert('RGB'); save(u.resize((2240, 1260), Image.LANCZOS).filter(ImageFilter.UnsharpMask(2, 60, 2)), 'under')
print(sum(os.path.getsize(f'{OUT}/hi/{f}') for f in os.listdir(f'{OUT}/hi') if f.startswith(('rig', 'sama', 'under'))) // 1024, 'KB')
