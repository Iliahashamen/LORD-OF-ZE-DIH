"""JOHN BLACK: the sheet of the old orc boss (tools/src/zazi.png) in black steel."""
import os, shutil
import numpy as np
from PIL import Image
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets/units/")
a = np.asarray(Image.open(D + "../../tools/src/zazi.png").convert("RGBA")).astype(np.float32); h = np.asarray(Image.fromarray(a[..., :3].astype(np.uint8)).convert("HSV")).astype(np.float32)
red = np.clip((h[..., 1] - 90) / 60, 0, 1) * ((h[..., 0] < 18) | (h[..., 0] > 238)); g = a[..., :3].mean(-1, keepdims=True)
steel = g * np.array([.62, .64, .74]) + 6; skin = a[..., :3] * .80 * np.array([.92, .98, 1.02])
a[..., :3] = skin * (1 - red[..., None]) + steel * red[..., None]
Image.fromarray(a.clip(0, 255).astype(np.uint8)).save(D + "john.png", optimize=True); shutil.copy(D + "../../tools/src/zazi.json", D + "john.json")
