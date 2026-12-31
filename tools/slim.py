"""Fewer steps of transparency in the big rendered sheets: soft shadows and steam look the same and the web download loses a quarter.
python3 tools/slim.py name ..."""
import sys
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
for n in sys.argv[1:]:
    f = "assets/units/%s.png" % n; a = np.array(Image.open(f).convert("RGBA")); al = a[..., 3].astype(int)
    a[..., 3] = np.where(al > 246, 255, np.where(al < 8, 0, (al + 6) // 12 * 12)).clip(0, 255); a[a[..., 3] == 0] = 0; Image.fromarray(a).save(f)
