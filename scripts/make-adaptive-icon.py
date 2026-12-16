# Builds app/assets/adaptive-foreground.png from the full logo so the D sits inside Android's safe area.
# Usage: python3 scripts/make-adaptive-icon.py   (needs Pillow)
from PIL import Image, ImageDraw, ImageFilter
SCALE = 0.68          # logo size as a share of the 1024 canvas (safe area is ~61% wide for a circle)
FEATHER = 60          # soft edge so the tile melts into the background colour
src = Image.open('scripts/icon-source/logo-full.png').convert('RGB')
w, h = src.size
# average colour of the outer ring = background colour to use in app.json
ring = [src.getpixel((x, y)) for x in range(0, w, 8) for y in (3, h - 4)] + [src.getpixel((x, y)) for y in range(0, h, 8) for x in (3, w - 4)]
bg = tuple(sum(c[i] for c in ring) // len(ring) for i in range(3))
print('backgroundColor:', '#%02X%02X%02X' % bg)
N = 1024
side = int(N * SCALE)
tile = src.resize((side, side), Image.LANCZOS).convert('RGBA')
mask = Image.new('L', (side, side), 0)
ImageDraw.Draw(mask).rectangle([FEATHER, FEATHER, side - FEATHER, side - FEATHER], fill=255)
mask = mask.filter(ImageFilter.GaussianBlur(FEATHER / 2.2))
tile.putalpha(mask)
out = Image.new('RGBA', (N, N), (0, 0, 0, 0))
out.alpha_composite(tile, ((N - side) // 2, (N - side) // 2))
out.save('app/assets/adaptive-foreground.png')
# preview: what a round launcher would show
prev = Image.new('RGBA', (N, N), bg + (255,)); prev.alpha_composite(out)
m = Image.new('L', (N, N), 0); ImageDraw.Draw(m).ellipse([N * 0.1667, N * 0.1667, N * 0.8333, N * 0.8333], fill=255)
circ = Image.new('RGB', (N, N), (0, 0, 0)); circ.paste(prev.convert('RGB'), mask=m)
circ.resize((400, 400)).save('/tmp/icon_preview.png')
