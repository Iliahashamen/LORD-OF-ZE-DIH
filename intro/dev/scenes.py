"""The landscapes of the story pictures without figures. Run: scenes.py <work dir> <1 | 3 | 4 | 5 | 6 | 7 | landing | goblin | wood>, then night (made from 1) and fallen (made from 7). Then cast.py puts the painted figures in."""
import sys, os, json
import numpy as np
from PIL import Image
OUT, K = sys.argv[1], sys.argv[2]; K = int(K) if K.isdigit() else K
import paint
sys.argv[2:] = []; import bake as b
HD = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/hd/buildings/')
# nobody in the landscape: every figure comes back empty and is not drawn
_stage = b.stage
def stage(B, im, x, y, height, *a, **k):
    if im is not None and height != 800: _stage(B, im, x, y, height * TALL, *a, **k)
TALL = 1.; b.stage = stage; b.unit = lambda *a, **k: None; b.KING = b.ILL = b.CYB = lambda *a, **k: None
NEW = {'house_halftimber_front_b': 'house', 'house_halftimber_front_c': 'house_2', 'house_halftimber_gable': 'house_3', 'house_halftimber_front_a': 'house_2', 'farmhouse': 'farm', 'windmill': 'market', 'humanhall': 'humanhall_3',
       'orchall': 'orchall', 'orc_hut': 'orc_hut', 'orc_farmhouse': 'orc_farmhouse', 'orc_tower': 'orc_tower'}
def pic(p, noshadow=True):
    n = os.path.basename(p)[:-4]
    if n.startswith('flag'): return None
    if n in NEW: im = Image.open(HD + NEW[n] + '.pic').convert('RGBA'); return im.crop(im.getbbox())
    return paint.pic(p, noshadow)
b.pic = pic; b.thaw = lambda im, *a: im
if K in ('goblin', 'wood'):         # no snow here: moss, green trees, and the houses of the goblins
    TH = json.load(open(HD + '../../terrain/decor_thaw.json')); SH = Image.open(HD + '../terrain/decor_thaw.pic').convert('RGBA'); ALT = {'pine_b': 'bare_b', 'pine_d': 'bare_c'} if K == 'goblin' else {}
    def decor(k):
        x, y, w, h = TH[ALT.get(k, k)]['rect']; q = np.asarray(SH.crop((x, y, x + w, y + h))).copy(); q[..., 3] = np.where(q[..., 3] > 170, q[..., 3], 0); im = Image.fromarray(q); return im.crop(im.getbbox())
    b.decor = decor; C = b.C
    def moss(L, h, f, snow_lo=.60):
        G = (C(112, 108, 62) if K == 'goblin' else C(52, 74, 48))[None, None] * (.45 + 1.1 * f[..., None]); return b.over(G, C(96, 90, 82)[None, None] * (.45 + 1.0 * f[..., None]), b.ss(snow_lo - .12, snow_lo + .06, L.slope + (f - .5) * .30))
    b.snowland = moss
if K == 'goblin': NEW.update({'orchall': 'g_hall', 'orc_hut': 'g_hut', 'orc_farmhouse': 'g_market', 'orc_tower': 'g_tower', 'wall': 'g_wall', 'gate': 'g_gate', 'walltower': 'g_walltower'})
if K == 'wood': TALL = 2.5; paint.enlarge = lambda im: im.resize((im.width * 4, im.height * 4), Image.LANCZOS); b.cached = lambda n, f: (np.zeros((b.H, b.W, 3)), np.zeros((b.H, b.W), bool), np.full((b.H, b.W), 1e9), b.cam(*b.HUTCAM))
if K == 'landing': b.saucer = lambda *a: None
# only a light brush: the enlargement keeps clean edges
def finish(img, seed, r=3, tone=None, a=None, lev=None):
    if lev: img = np.clip((img - lev[0]) / (lev[1] - lev[0]), 0, 1.4) ** lev[2]
    x = np.clip(img, 0, 1.4); x = np.where(x > .75, .75 + .25 * np.tanh((x - .75) / .25), x); g = x.mean(-1, keepdims=True); x = g + (x - g) * .96
    return np.clip(x, 0, 1), a
b.finish = finish
if K in (1, 3):          # a closer camera: the throne and whoever holds it
    eye, tgt = (-1.25, 2.55, -4.3), (-1.25, 2.22, .6); fov = np.radians(62); b.CAMS['terrace'] = b.cam(eye, tgt, fov); sd = b.sdf_render
    b.sdf_render = lambda scene, e, t, f, *a, **k: sd(scene, eye, tgt, fov, *a, **k); b.HOR = int(450 - b.FOC * .33 / 4.9)
def night():
    """The terrace of picture 1 in the dark, lights in the town, and something round that flies much too fast."""
    z = np.load(OUT + '/s1.npz'); B, F, A = (z[i].astype('f4') for i in 'BFA'); C = b.C; yy, xx = np.mgrid[0:b.H, 0:b.W]; rg = np.random.default_rng(9)
    def dark(c, k): g = c.mean(-1, keepdims=True); return (g + (c - g) * .45) ** 1.35 * C(66, 92, 150) * k
    up = b.ss(430, 120, yy)[..., None]; B = dark(B, .95) * (1 - .45 * up)
    for _ in range(420): x, y = rg.integers(2, b.W - 3), int(rg.random() ** 1.3 * 300); B[y:y + 2, x:x + 2] += rg.random() ** 3 * .9 * (1 - min(1, B[y, x].mean() * 3))
    for _ in range(70): x, y, s = rg.uniform(190, 740), rg.uniform(395, 480), rg.uniform(1.6, 3); B += C(255, 170, 70) * (np.exp(-((xx - x) ** 2 + (yy - y) ** 2) / s ** 2) * .9 + np.exp(-((xx - x) ** 2 + (yy - y) ** 2) / (s * 5) ** 2) * .16)[..., None]
    X, Y, S = 455, 165, 215; d = (xx - X) * .94 - (yy - Y) * -.34; e = (xx - X) * -.34 * -1 * -1 + (yy - Y) * .94                          # the trail behind it
    t = b.ss(0, 60, -d) * b.ss(620, 60, -d); 
    for o, w, a in ((0, 30, .34), (-26, 5, .5), (22, 4, .5), (4, 3, .7)): B += (C(120, 255, 205) * a * (t * np.exp(-((e - o) / w) ** 2))[..., None])
    b.saucer(B, X, Y, S, 1.9); F = dark(F, 1.5) * (1 + .5 * np.exp(-((xx - 600) / 420) ** 2))[..., None] + F * C(60, 255, 180) * (.16 * np.exp(-((xx - 560) ** 2 + (yy - 420) ** 2) / 420 ** 2))[..., None]; return np.clip(B, 0, 1), np.clip(F, 0, 1), A


def fallen():
    """Close to the town of picture 7, in the evening, burning."""
    z = np.load(OUT + '/s7.npz'); B = z['B'].astype('f4'); C = b.C; q = (np.clip(B[345:345 + 405, 440:440 + 720], 0, 1) * 255).astype('u1'); q = np.asarray(Image.fromarray(q).resize((b.W, b.H), Image.LANCZOS)).astype('f4') / 255
    yy, xx = np.mgrid[0:b.H, 0:b.W]; g = q.mean(-1, keepdims=True); B = (g + (q - g) * .6) * (C(190, 112, 92) * b.ss(700, 0, yy)[..., None] + C(104, 84, 112) * b.ss(0, 700, yy)[..., None])
    for i, (x, y, s) in enumerate(((330, 470, 90), (610, 420, 70), (900, 440, 80), (1180, 470, 110), (1390, 430, 70), (760, 330, 60), (120, 440, 60))): b.smoke(B, x, y - s * .5, 420, 60 + s * .5, C(50, 40, 44), .62, 60 + i, .5, C(150, 60, 20) * .8); b.fire(B, x, y, s, i * 7, .16)
    return np.clip(B, 0, 1), np.zeros_like(B), np.zeros(B.shape[:2])


if __name__ == '__main__':
    B, F, A = {1: lambda: b.panel13(True), 'landing': b.panel2, 'goblin': b.panel7, 'wood': b.panel_ill, 'night': night, 'fallen': fallen, 3: lambda: b.panel13(False), 4: b.panel4, 5: b.panel5, 6: b.panel_ill, 7: b.panel7}[K]()
    np.savez('%s/s%s.npz' % (OUT, K), B=B.astype('f2'), F=F.astype('f2'), A=A.astype('f2'))
    Image.fromarray((np.clip(B * (1 - A[..., None]) + F * A[..., None], 0, 1) * 255).astype('u1')).save('%s/s%s.jpg' % (OUT, K), quality=88)
