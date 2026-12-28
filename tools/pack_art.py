"""Packs cut-out drawings into public/art: named poses, matched scale, foot anchors, mace positions.
Usage: python3 tools/pack_art.py <folder with cut/ and the 16:9 panels>"""
import json, os, shutil, sys
import numpy as np
from PIL import Image, ImageFilter
SRC = sys.argv[1]; OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'art'); PPM = 480  # drawing pixels per metre
POSES = {'idle': 's1_0', 'walkA': 's1_1', 'pass': 's1_2', 'walkB': 's1_3', 'crouch': 's2_0', 'block': 's2_1', 'blockLow': 's2_2', 'jump': 's2_3', 'thrust': 's3_0', 'fall': 's3_1', 'back': 's3_2', 'windS': 's3_3',
  'windO': 's4_0', 'smash': 's4_1', 'windB': 's4_2', 'side': 's4_3', 'windL': 's5_0', 'upper': 's5_1', 'rising': 's5_2', 'thigh': 's5_3', 'kick': 's6_0', 'windA': 's6_1', 'air': 's6_2', 'grab': 's6_3', 'rush': 's7_0', 'win': 's7_1',
  'parried': 's7_2', 'face': 's7_3', 'belly': 's8_0', 'flung': 's8_1', 'down': 's8_2', 'rise': 's8_3', 'dizzy': 's9_0', 'roar': 's9_1', 'propped': 's9_2', 'calm': 's9_3'}
SCALE = {'bhima': dict(s1=1, s2=1.06, s3=1.03, s4=1, s5=1.02, s6=.99, s7=.96, s8=1.1, s9=1.02), 'dury': dict(s1=1, s2=1.09, s3=1.06, s4=1.05, s5=.95, s6=.97, s7=.95, s8=1.06, s9=.97, x=.99)}
# mace heads read off a 3 x 3 contact sheet, 357.33 px per 2048 px sheet
MACE = {'bhima': dict(idle=(136,53), windS=(954,207), thrust=(897,56), fall=(1046,130), back=(897,221), windO=(32,399), smash=(318,508), windB=(29,629), side=(333,588), windL=(384,491), upper=(683,380), rising=(500,572), thigh=(689,647), windA=(926,387), air=(880,653), grab=(928,640), rush=(33,818), roar=(893,792)),
        'dury': dict(idle=(142,45), windS=(953,202), thrust=(896,64), fall=(1044,136), windO=(37,409), smash=(326,513), windB=(30,609), side=(335,599), windL=(396,494), upper=(679,385), rising=(508,565), thigh=(689,642), windA=(938,404), air=(874,633), grab=(926,628), rush=(32,833), roar=(903,770))}
AIR = {'jump', 'windA', 'air', 'flung', 'down', 'propped'}
shutil.rmtree(OUT, ignore_errors=True)
for d in ('hi', 'lo'): os.makedirs(f'{OUT}/{d}')
box = json.load(open(f'{SRC}/cut/meta.json')); atlas = {}
def save(im, name):
    im.save(f'{OUT}/hi/{name}.webp', quality=86, method=6, alpha_quality=95); w, h = im.size
    im.resize((round(w * .5), round(h * .5)), Image.LANCZOS).save(f'{OUT}/lo/{name}.webp', quality=86, method=6)
for who in ('bhima', 'dury'):
    ps = dict(POSES)
    if who == 'dury': ps.update(back='x_0', proud='x_2')
    for name, src in ps.items():
        im = Image.open(f'{SRC}/cut/{who}_{src}.png'); a = np.asarray(im)[..., 3] > 128; sheet, q = src.split('_'); k = PPM * SCALE[who][sheet]
        h, w = a.shape; ys, xs = np.where(a[int(h * .95):]); ax = xs.mean() if name in ('kick', 'pass') else (xs.min() + xs.max()) / 2
        if name in AIR: ax = np.where(a)[1].mean()
        e = dict(w=round(w / k, 4), h=round(h / k, 4), ax=round(ax / w, 4))
        if name in MACE[who] or (who, name) == ('dury', 'back'):
            i = int(sheet[1:]) - 1 if sheet != 'x' else 0; f = 2048 / 357.33
            sx, sy = ((MACE[who][name][0] - i % 3 * 357.33) * f, (MACE[who][name][1] - i // 3 * 357.33) * f) if sheet != 'x' else (985, 376)
            _, _, x0, y0 = box[f'{who}_{src}']; e['m'] = [round((sx - x0 - ax) / k, 3), round((h - (sy - y0)) / k, 3)]
        atlas[f'{who}_{name}'] = e; save(im, f'{who}_{name}')
for s, t in (('crowd1', 'a'), ('crowd2', 'b')):
    for q, n in enumerate(('krishna', 'arjuna', 'yudhishthira', 'balarama')):
        im = Image.open(f'{SRC}/cut/{s}_{q}.png'); a = np.asarray(im)[..., 3] > 128; h, w = a.shape; xs = np.where(a[int(h * .95):])[1]
        atlas[f'{n}_{t}'] = dict(w=round(w / PPM, 4), h=round(h / PPM, 4), ax=round((xs.min() + xs.max()) / 2 / w, 4)); save(im.resize((round(w * .75), round(h * .75)), Image.LANCZOS), f'{n}_{t}')
near = Image.open(f'{SRC}/cut/near.png'); al = np.asarray(near)[..., 3]; top = int(np.where((al > 128).sum(1) > 20)[0][0]); lip = int(np.where((al > 128).mean(1) > .97)[0][0]); print('near', near.size, top, lip)
near = near.crop((0, top, near.width, near.height)); W = 4096; f = W / near.width; near = near.resize((W, round(near.height * f)), Image.LANCZOS); g = np.asarray(near).astype(np.float32); g[..., :3] = np.clip(g[..., :3] * [1.18, 1.52, 1.34], 0, 255); near = Image.fromarray(g.astype(np.uint8), 'RGBA').filter(ImageFilter.UnsharpMask(2, 70, 2)); save(near, 'near'); atlas['near'] = dict(w=1, h=round(near.height / W, 4), ax=round((lip - top) * f / near.height, 4))
r = Image.open(f'{SRC}/cut/reeds.png')
for n, b in (('reedL', (0, 0, r.width // 2, r.height)), ('reedR', (r.width // 2, 0, r.width, r.height))):
    c = r.crop(b); c = c.crop(c.getchannel('A').point(lambda v: 255 if v > 60 else 0).getbbox()); atlas[n] = dict(w=round(c.width / c.height, 4), h=1, ax=.5); save(c.resize((round(c.width * 900 / c.height), 900), Image.LANCZOS), n)
save(Image.open(f'{SRC}/far.jpg').convert('RGB'), 'far')
for n, f in dict(title='p_title2', lake='p_lake', hall='p_hall', vow='p_vow', signal='p_signal', blow='p_blow', fallen='p_fallen', balarama='p_balarama', whatif='p_whatif').items():
    save(Image.open(f'{SRC}/{f}.jpg').convert('RGB').resize((2240, 1260), Image.LANCZOS), 'p_' + n)
t = Image.open(f'{SRC}/p_title2.jpg').convert('RGB'); s = t.width / 1430
for n, (x, y, z) in dict(bhima=(712, 208, 200), duryodhana=(1112, 122, 200)).items():
    c = t.crop([round(v * s) for v in (x, y, x + z, y + z)]).resize((256, 256), Image.LANCZOS)
    (c if n == 'bhima' else c.transpose(Image.FLIP_LEFT_RIGHT)).save(f'{OUT}/face_{n}.webp', quality=88)
json.dump(atlas, open(os.path.join(OUT, 'atlas.json'), 'w'), separators=(',', ':')); print({k: v for k, v in atlas.items() if 'dury' in k or 'near' in k})
