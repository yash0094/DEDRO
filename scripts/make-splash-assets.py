# Builds the splash assets from the full logo: the D alone (transparent) so it sits on the navy screen.
#   app/assets/splash-icon.png : 1024 canvas, D about 50% wide (safe for Android 12 round splash)
#   app/assets/logo-d.png      : tight square crop of the D, used by the animated opening screen
# Usage: python3 scripts/make-splash-assets.py   (needs Pillow + numpy)
from PIL import Image
import numpy as np
src = Image.open('scripts/icon-source/logo-full.png').convert('RGB')
a = np.asarray(src).astype(float)
lum = 0.299 * a[..., 0] + 0.587 * a[..., 1] + 0.114 * a[..., 2]
t = np.clip((lum - 55) / (95 - 55), 0, 1)
alpha = t * t * (3 - 2 * t)                      # dim purple tile -> transparent, bright metal -> opaque
d = Image.fromarray(np.dstack([a, alpha * 255]).astype(np.uint8), 'RGBA')
box = d.split()[3].point(lambda v: 255 if v > 40 else 0).getbbox()
cx, cy = (box[0] + box[2]) // 2, (box[1] + box[3]) // 2
half = max(box[2] - box[0], box[3] - box[1]) // 2 + 6
tight = d.crop((cx - half, cy - half, cx + half, cy + half))
tight.resize((512, 512), Image.LANCZOS).save('app/assets/logo-d.png')
N, W = 1024, 512                                  # D about 50% of the canvas
canvas = Image.new('RGBA', (N, N), (0, 0, 0, 0))
canvas.alpha_composite(tight.resize((W, W), Image.LANCZOS), ((N - W) // 2, (N - W) // 2))
canvas.save('app/assets/splash-icon.png')
print('ok', box)
