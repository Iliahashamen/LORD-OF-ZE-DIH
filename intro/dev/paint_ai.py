"""Paints over a rough picture with Stable Diffusion XL base 1.0 (OpenRAIL++-M), on the processor. Run: paint_ai.py <model dir> <jobs.json>
A job: {"in": rough picture or null, "out": file, "prompt", "neg", "size": [w, h], "strength": 0..1, "steps", "cfg", "seed", "mask": file or null (white = paint here), "box": [x0, y0, x1, y1] of the picture to work on (pasted back softly)}"""
import sys, json, time, os
import numpy as np, torch
from PIL import Image, ImageFilter
from diffusers import StableDiffusionXLPipeline, StableDiffusionXLImg2ImgPipeline, StableDiffusionXLInpaintPipeline, DPMSolverMultistepScheduler
torch.set_num_threads(os.cpu_count()); M = sys.argv[1]; J = json.load(open(sys.argv[2])); T0 = time.time()
P = StableDiffusionXLPipeline.from_pretrained(M, torch_dtype=torch.bfloat16); P.vae.to(torch.float32); P.vae.config.force_upcast = False
P.scheduler = DPMSolverMultistepScheduler.from_config(P.scheduler.config, use_karras_sigmas=True, algorithm_type='dpmsolver++'); P.set_progress_bar_config(disable=True); P.unet.to(memory_format=torch.channels_last); P.vae.enable_tiling()
_d = P.vae.decode; P.vae.decode = lambda z, *a, **k: _d(z.float(), *a, **k); _e = P.vae.encode; P.vae.encode = lambda x, *a, **k: _e(x.float(), *a, **k)
I = StableDiffusionXLImg2ImgPipeline(**P.components); N = StableDiffusionXLInpaintPipeline(**P.components); [q.set_progress_bar_config(disable=True) for q in (I, N)]
STYLE = 'detailed painted fantasy game art, painterly, thin dark outlines. '      # first: only 77 words are read
NEG = 'photo, 3d render, cgi, plastic, blurry, lowres, deformed, extra limbs, extra fingers, bad anatomy, text, letters, watermark, signature, frame, nudity'
print('loaded', round(time.time() - T0), flush=True)
for j in J:
    t = time.time(); g = torch.Generator().manual_seed(j.get('seed', 1)); w, h = j.get('size', [1344, 768]); k = dict(prompt=STYLE + j['prompt'], negative_prompt=NEG + ', ' + j.get('neg', ''), num_inference_steps=j.get('steps', 24), guidance_scale=j.get('cfg', 6.5), generator=g)
    with torch.inference_mode(), torch.autocast('cpu', dtype=torch.bfloat16, enabled=False):
        if not j.get('in'): o = P(width=w, height=h, **k).images[0]
        else:
            src = Image.open(j['in']).convert('RGB'); box = j.get('box') or [0, 0, *src.size]; c = src.crop(box).resize((w, h), Image.LANCZOS)
            if j.get('mask'): m = Image.open(j['mask']).convert('L').resize(src.size).crop(box).resize((w, h)); o = N(image=c, mask_image=m, width=w, height=h, strength=j.get('strength', .6), **k).images[0]
            else: o = I(image=c, strength=j.get('strength', .5), **k).images[0]
            if j.get('box') or j.get('mask'):
                bw, bh = box[2] - box[0], box[3] - box[1]; o = o.resize((bw, bh), Image.LANCZOS); a = Image.new('L', (bw, bh), 0); e = max(4, min(bw, bh) // 14); a.paste(255, (e, e, bw - e, bh - e)); a = a.filter(ImageFilter.GaussianBlur(e / 2.2))
                if j.get('mask'): a = Image.fromarray(np.minimum(np.asarray(a), np.asarray(Image.open(j['mask']).convert('L').resize(src.size).crop(box).filter(ImageFilter.GaussianBlur(e / 5)))))
                src.paste(o, box[:2], a); o = src
    o.save(j['out'], quality=95); print(j['out'], round(time.time() - t), 's', flush=True)
