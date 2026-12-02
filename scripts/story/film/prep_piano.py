# Decode the University of Iowa MIS piano samples (free for any use) into trimmed float32 .npy notes for score.py.
# python3 prep_piano.py <aiff dir> <out dir>
import os, subprocess, sys
import numpy as np

src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
SR = 48000
for f in sorted(os.listdir(src)):
    if not f.endswith('.aiff'):
        continue
    name = f[len('Piano.'):-len('.aiff')]  # e.g. pp.C4
    dst = os.path.join(out, name + '.npy')
    if os.path.exists(dst):
        continue
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.join(src, f), '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    a = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).copy()
    env = np.abs(a).max(axis=1)
    peak = env.max()
    if peak <= 0:
        continue
    on = int(np.argmax(env > peak * 0.02))
    on = max(0, on - int(0.004 * SR))
    a = a[on:on + SR * 14]
    n = len(a)
    fade = min(n, int(1.5 * SR))
    a[n - fade:] *= np.linspace(1, 0, fade)[:, None] ** 2
    np.save(dst, a.astype(np.float32))
    print(name, round(n / SR, 2), round(float(peak), 3))
