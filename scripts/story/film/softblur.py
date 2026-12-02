# [film21] Soften a legible in-world sign out of a plate: a blurred copy shows through a feathered ellipse.
# python3 softblur.py <in.png> <out.png> cx cy rx ry [radius]
import sys
from PIL import Image, ImageDraw, ImageFilter
src, dst, cx, cy, rx, ry = sys.argv[1], sys.argv[2], *map(float, sys.argv[3:7])
r = float(sys.argv[7]) if len(sys.argv) > 7 else 9
im = Image.open(src).convert('RGB')
bl = im.filter(ImageFilter.GaussianBlur(r))
m = Image.new('L', im.size, 0)
ImageDraw.Draw(m).ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=255)
m = m.filter(ImageFilter.GaussianBlur(min(rx, ry) * 0.45))
Image.composite(bl, im, m).save(dst)
