"""Reads MegaGlest .g3d (version 4) and renders it with moderngl."""
import struct, os
import numpy as np
from PIL import Image


def load(path):
    b = open(path, "rb").read(); assert b[:3] == b"G3D" and b[3] == 4, (path, b[:4]); n = struct.unpack_from("<H", b, 4)[0]; p = 7; out = []
    for _ in range(n):
        name = b[p:p + 64].split(b"\0")[0].decode("latin1"); fc, vc, ic = struct.unpack_from("<3I", b, p + 64); col = struct.unpack_from("<8f", b, p + 76); prop, tex = struct.unpack_from("<2I", b, p + 108); p += 116
        ts = []
        for i in range(32):
            if tex >> i & 1: ts.append(b[p:p + 64].split(b"\0")[0].decode("latin1")); p += 64
        v = np.frombuffer(b, "<f4", fc * vc * 3, p).reshape(fc, vc, 3); p += v.nbytes; nn = np.frombuffer(b, "<f4", fc * vc * 3, p).reshape(fc, vc, 3); p += nn.nbytes
        uv = np.zeros((vc, 2), "f4")
        if tex: uv = np.frombuffer(b, "<f4", vc * 2, p).reshape(vc, 2); p += uv.nbytes
        ix = np.frombuffer(b, "<u4", ic, p).reshape(-1, 3); p += ix.nbytes
        t = None
        if ts:
            q = os.path.join(os.path.dirname(path), ts[0])
            if os.path.exists(q): t = np.asarray(Image.open(q).convert("RGBA"))[::-1].copy()
        out.append(dict(name=name, v=v, n=nn, uv=uv, ix=ix, tex=t, col=col[:3], prop=prop))
    return out
