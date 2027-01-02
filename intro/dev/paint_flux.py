"""Changes a painted picture by words with FLUX.2 klein 4B (Apache 2.0), on the processor: new expression, same character, same brush. Run: paint_flux.py <model dir> <jobs.json>
A job: {"in": picture or list of pictures, "box": part of the first picture to send or null, "out": file, "prompt", "size": [w, h], "steps": 4, "seed", "raw": true if the first picture is a sheet and keeps its size}. The answer is the whole part, unmasked; cast.py's figures take only the face of it."""
import sys, json, time, os, gc
import torch
from PIL import Image
from diffusers import Flux2KleinPipeline
torch.set_num_threads(os.cpu_count()); M, J = sys.argv[1], json.load(open(sys.argv[2])); D = torch.bfloat16
P = Flux2KleinPipeline.from_pretrained(M, transformer=None, vae=None, dtype=D); E = {}
with torch.inference_mode():
    for p in {j['prompt'] for j in J}: E[p] = P.encode_prompt(p)[0]
print('prompts', len(E), flush=True); del P; gc.collect()
P = Flux2KleinPipeline.from_pretrained(M, text_encoder=None, tokenizer=None, dtype=D); P.set_progress_bar_config(disable=True)
for j in J:
    t = time.time(); s = j.get('in') or []; s = [Image.open(f).convert('RGB') for f in ([s] if isinstance(s, str) else s)]; w, h = j.get('size', [768, 768])
    if s and j.get('box'): s[0] = s[0].crop(j['box'])
    if s and not j.get('raw'): s[0] = s[0].resize((w, h), Image.LANCZOS)
    with torch.inference_mode(): o = P(image=s or None, prompt_embeds=E[j['prompt']], width=w, height=h, num_inference_steps=j.get('steps', 4), guidance_scale=1., generator=torch.Generator().manual_seed(j.get('seed', 1))).images[0]
    o.save(j['out']); print(j['out'], round(time.time() - t), 's', flush=True)
