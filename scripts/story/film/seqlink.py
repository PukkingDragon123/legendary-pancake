# [film21] Link a complete 30 fps sequence (00000.jpg ... 04499.jpg) into <out dir>, each frame pointing at the
# rendered frame, or the nearest rendered one before it while a pass is still missing. Prints how many were filled.
# python3 seqlink.py <frames dir> <out dir> [n]
import os, sys
src, out = sys.argv[1], sys.argv[2]
n = int(sys.argv[3]) if len(sys.argv) > 3 else 4500
os.makedirs(out, exist_ok=True)
for f in os.listdir(out):
    os.unlink(os.path.join(out, f))
have = {int(f[1:-4]) for f in os.listdir(src) if f.startswith('f') and f.endswith('.jpg')}
filled = 0
for i in range(n):
    j = i
    while j not in have and j > 0:
        j -= 1
    if j not in have:
        j = min(have)
    if j != i:
        filled += 1
    os.symlink(os.path.join(src, f'f{j:05d}.jpg'), os.path.join(out, f'{i:05d}.jpg'))
print('filled', filled, 'of', n)
