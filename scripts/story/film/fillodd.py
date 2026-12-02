# [film21] Fill each missing frame by blending its two rendered neighbours (50/50); frames at a gap's edge copy the
# nearest one. python3 fillodd.py <frames dir> [n]
import os, sys, shutil
from PIL import Image
D = sys.argv[1]
n = int(sys.argv[2]) if len(sys.argv) > 2 else 4500
p = lambda i: os.path.join(D, f'f{i:05d}.jpg')
have = {i for i in range(n) if os.path.exists(p(i))}
filled = 0
for i in range(n):
    if i in have:
        continue
    a = max((j for j in have if j < i), default=None)
    b = min((j for j in have if j > i), default=None)
    if a is not None and b is not None and b - a == 2:
        Image.blend(Image.open(p(a)), Image.open(p(b)), 0.5).save(p(i), quality=93)
    else:
        shutil.copy(p(a if a is not None else b), p(i))
    filled += 1
print('filled', filled)
