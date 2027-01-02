"""Painted pictures (1136x640) become the story's: enlarged by the same small network as all art, 1920x1080, saved light. The wand gets its words here, burned in like by a laser.
Run: finish.py <folder of the network, see cast.py> <painted folder> <out folder> name=file..."""
import sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
NET, SRC, OUT = sys.argv[1:4]
import sr
HERE = os.path.dirname(os.path.abspath(__file__)); SMALL = NET + '/realesr-general-x4v3.pth'
def laser(im, text, box):
    """text along the shaft: burnt dark round the letters, white hot green inside, a glow on the silver."""
    k = 4; w, h = [int(v * k) for v in (box[2] - box[0], box[3] - box[1])]; f = None
    for s in range(20, 900, 4):
        g = ImageFont.truetype(HERE + '/../../assets/fonts/display.ttf', s); b = g.getbbox(text)
        if b[2] - b[0] > w or b[3] - b[1] > h: break
        f = g
    b = f.getbbox(text); m = Image.new('L', (im.width * 2, im.height * 2)); t = Image.new('L', (b[2] - b[0] + 8, b[3] - b[1] + 8)); ImageDraw.Draw(t).text((4 - b[0], 4 - b[1]), text, font=f, fill=255, stroke_width=3)
    t = t.resize((t.width // 2, t.height // 2), 1); cx, cy = (box[0] + box[2]), (box[1] + box[3]); m.paste(t, (int(cx - t.width / 2), int(cy - t.height / 2))); m = m.resize(im.size, 1)
    a = np.asarray(im).astype('f4') / 255; g = lambda r: np.asarray(m.filter(ImageFilter.GaussianBlur(r))).astype('f4')[..., None] / 255
    a = a * (1 - np.clip(g(7) * 1.7, 0, .84)); a = a + g(16) * np.array([.05, .75, .25]) * .45 + g(5) * np.array([.02, .8, .22]) * .4; c = g(.6); a = a * (1 - c) + np.array([.88, 1., .90]) * c
    return Image.fromarray((np.clip(a, 0, 1) * 255).astype('u1'))
def oil(im):
    """One brush and one varnish over all pictures: thin dark outlines are painted over, flat strokes (Kuwahara), a little relief of paint and canvas, warm old tones."""
    from scipy.ndimage import grey_closing, uniform_filter as uf, gaussian_filter as gf
    a = np.pad(np.asarray(im).astype('f4') / 255, ((12, 12), (12, 12), (0, 0)), 'reflect'); l = a.mean(2); c = np.dstack([grey_closing(a[..., i], size=(9, 9)) for i in range(3)]); w = np.clip((c.mean(2) - l - .05) / .22, 0, 1); busy = gf(w, 7)
    w = gf(w * np.clip(1.25 - busy * 1.6, .25, 1) * .62, .8)[..., None]; a = a * (1 - w) + np.dstack([gf(c[..., i], 1.5) for i in range(3)]) * w          # where many lines meet, as in a face, more of them stay
    r = 5; n = r + 1; out = np.zeros_like(a); best = np.full(l.shape, 9., 'f4'); l = a.mean(2)
    for oy in (-r // 2, r // 2 + 1):
        for ox in (-r // 2, r // 2 + 1):
            o = (oy, ox); m = np.roll(uf(l, n), o, (0, 1)); v = np.roll(uf(l * l, n), o, (0, 1)) - m * m; k = v < best; best[k] = v[k]
            for i in range(3): out[..., i][k] = np.roll(uf(a[..., i], n), o, (0, 1))[k]
    k = (.60 - .48 * np.clip(gf(np.abs(l - gf(l, 3)), 9) / .045 - .35, 0, 1))[..., None]; a = (a * (1 - k) + out * k)[12:-12, 12:-12]; l = a.mean(2);      # fine things like small faces stay clear
    h = gf(np.random.default_rng(4).random(l.shape).astype('f4'), (1.1, 3.2)); h = (h - h.mean()) / h.std() * .012; e = l - gf(l, 2.2); gy, gx = np.gradient(gf(l, 1) * 1.2 + h)
    a = a + (h * .5 + e * .25 - (gx + gy) * .18)[..., None]; g = a.mean(2, keepdims=True); a = g + (a - g) * .92; a = a * np.array([1.02, .995, .93]) + np.array([.018, .012, .0])
    yy, xx = np.mgrid[-1:1:l.shape[0] * 1j, -1:1:l.shape[1] * 1j]; a = a * (1 - .16 * np.clip(xx ** 2 * .6 + yy ** 2 * .6 - .25, 0, 1))[..., None]; return Image.fromarray((np.clip(a, 0, 1) * 255).astype('u1'))
for p in sys.argv[4:]:
    n, f = p.split('='); im = Image.open('%s/%s.png' % (SRC, f)).convert('RGB'); q = np.clip(sr.up(np.asarray(im).astype('f4') / 255, SMALL), 0, 1); q = Image.fromarray((q * 255).astype('u1')); h = round(q.width * 9 / 16)
    y = (q.height - h) // 2; q = q.crop((0, y, q.width, y + h)).resize((1920, 1080), Image.LANCZOS)
    q = oil(q)
    if n == 'amsterdam_2b': q = laser(q, 'THIS DOES NOT BELONG TO THE ELVES', [v * 1920 / 1136 for v in (128, 318, 952, 349)])
    q.save('%s/%s.webp' % (OUT, n), quality=84, method=6); print(n, os.path.getsize('%s/%s.webp' % (OUT, n)) // 1024, 'KB', flush=True)
