"""Real-ESRGAN (BSD-3) with torch. up(rgb 0..1 HxWx3, weights) -> 4x. Weights: RealESRGAN_x4plus.pth (figures) or realesr-general-x4v3.pth (landscapes)."""
import numpy as np, torch, torch.nn as nn, torch.nn.functional as F
torch.set_num_threads(2)


class Dense(nn.Module):
    def __init__(s, n=64, g=32):
        super().__init__()
        for i in range(5): setattr(s, f'conv{i + 1}', nn.Conv2d(n + i * g, g if i < 4 else n, 3, 1, 1))

    def forward(s, x):
        q = [x]
        for i in range(4): q.append(F.leaky_relu(getattr(s, f'conv{i + 1}')(torch.cat(q, 1)), .2))
        return s.conv5(torch.cat(q, 1)) * .2 + x


class RRDB(nn.Module):
    def __init__(s): super().__init__(); s.rdb1, s.rdb2, s.rdb3 = Dense(), Dense(), Dense()
    def forward(s, x): return s.rdb3(s.rdb2(s.rdb1(x))) * .2 + x


class Net(nn.Module):
    def __init__(s):
        super().__init__(); c = lambda a, b: nn.Conv2d(a, b, 3, 1, 1)
        s.conv_first = c(3, 64); s.body = nn.Sequential(*[RRDB() for _ in range(23)]); s.conv_body, s.conv_up1, s.conv_up2, s.conv_hr = (c(64, 64) for _ in range(4)); s.conv_last = c(64, 3)

    def forward(s, x):
        f = s.conv_first(x); f = f + s.conv_body(s.body(f)); l = lambda v: F.leaky_relu(v, .2); u = lambda v: F.interpolate(v, scale_factor=2, mode='nearest')
        f = l(s.conv_up1(u(f))); f = l(s.conv_up2(u(f))); return s.conv_last(l(s.conv_hr(f)))


class Small(nn.Module):
    def __init__(s):
        super().__init__(); b = [nn.Conv2d(3, 64, 3, 1, 1), nn.PReLU(64)]
        for _ in range(32): b += [nn.Conv2d(64, 64, 3, 1, 1), nn.PReLU(64)]
        s.body = nn.Sequential(*b, nn.Conv2d(64, 48, 3, 1, 1))

    def forward(s, x): return F.pixel_shuffle(s.body(x), 4) + F.interpolate(x, scale_factor=4, mode='nearest')


_n = {}


def up(rgb, path, tile=200, pad=12):
    if path not in _n:
        d = torch.load(path, map_location='cpu', weights_only=True); d = d.get('params_ema', d.get('params', d)); m = Net() if 'conv_first.weight' in d else Small(); m.load_state_dict(d); _n[path] = m.eval()
    x = torch.from_numpy(np.ascontiguousarray(rgb).astype('f4')).permute(2, 0, 1)[None]; h, w = x.shape[2:]; o = torch.zeros(1, 3, h * 4, w * 4)
    with torch.inference_mode():
        for y in range(0, h, tile):
            for a in range(0, w, tile):
                y0, x0, y1, x1 = max(0, y - pad), max(0, a - pad), min(h, y + tile + pad), min(w, a + tile + pad); q = _n[path](x[:, :, y0:y1, x0:x1]); ye, xe = min(h, y + tile), min(w, a + tile)
                o[:, :, y * 4:ye * 4, a * 4:xe * 4] = q[:, :, (y - y0) * 4:(ye - y0) * 4, (a - x0) * 4:(xe - x0) * 4]
    return o[0].permute(1, 2, 0).clamp(0, 1).numpy()
