"""The landscapes of the prologue without figures. Run: scenes.py <work dir> <panel>. Then cast.py puts the painted figures in."""
import sys, os
import numpy as np
from PIL import Image
OUT, K = sys.argv[1], int(sys.argv[2])
import paint
import bake as b
HD = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/hd/buildings/')
# nobody in the landscape: every figure comes back empty and is not drawn
_stage = b.stage
def stage(B, im, x, y, height, *a, **k):
    if im is not None and height != 800: _stage(B, im, x, y, height, *a, **k)
b.stage = stage; b.unit = lambda *a, **k: None; b.KING = b.ILL = b.CYB = lambda *a, **k: None
NEW = {'house_halftimber_front_b': 'house', 'house_halftimber_front_c': 'house_2', 'house_halftimber_gable': 'house_3', 'house_halftimber_front_a': 'house_2', 'farmhouse': 'farm', 'windmill': 'market', 'humanhall': 'humanhall_3',
       'orchall': 'orchall', 'orc_hut': 'orc_hut', 'orc_farmhouse': 'orc_farmhouse', 'orc_tower': 'orc_tower'}
def pic(p, noshadow=True):
    n = os.path.basename(p)[:-4]
    if n.startswith('flag'): return None
    if n in NEW: im = Image.open(HD + NEW[n] + '.pic').convert('RGBA'); return im.crop(im.getbbox())
    return paint.pic(p, noshadow)
b.pic = pic; b.thaw = lambda im, *a: im
# only a light brush: the enlargement keeps clean edges
def finish(img, seed, r=3, tone=None, a=None, lev=None):
    if lev: img = np.clip((img - lev[0]) / (lev[1] - lev[0]), 0, 1.4) ** lev[2]
    x = np.clip(img, 0, 1.4); x = np.where(x > .75, .75 + .25 * np.tanh((x - .75) / .25), x); g = x.mean(-1, keepdims=True); x = g + (x - g) * .96
    return np.clip(x, 0, 1), a
b.finish = finish
if K in (1, 3):          # a closer camera: the throne and whoever holds it
    eye, tgt = (-1.25, 2.55, -4.3), (-1.25, 2.22, .6); fov = np.radians(62); b.CAMS['terrace'] = b.cam(eye, tgt, fov); sd = b.sdf_render
    b.sdf_render = lambda scene, e, t, f, *a, **k: sd(scene, eye, tgt, fov, *a, **k); b.HOR = int(450 - b.FOC * .33 / 4.9)
if __name__ == '__main__':
    B, F, A = {1: lambda: b.panel13(True), 2: b.panel2, 3: lambda: b.panel13(False), 4: b.panel4, 5: b.panel5, 6: b.panel_ill, 7: b.panel7}[K]()
    np.savez('%s/s%d.npz' % (OUT, K), B=B.astype('f2'), F=F.astype('f2'), A=A.astype('f2'))
    Image.fromarray((np.clip(B * (1 - A[..., None]) + F * A[..., None], 0, 1) * 255).astype('u1')).save('%s/s%d.jpg' % (OUT, K), quality=88)
