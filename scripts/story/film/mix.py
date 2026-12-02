# [film21] The soundtrack: the score (score.py) with the film's sound cues (from window.__sfx: game sprites, plus a
# synthesised phone buzz) and quiet ambience beds (night crickets, dawn birds). Every cue gets a short fade in and out,
# so nothing clicks. python3 mix.py <score.wav> <sfx.json> <game public/sfx dir> <out.wav>
import json, subprocess, sys, wave
import numpy as np

SR = 48000
DUR = 150.0
score_f, cues_f, sfx_dir, out = sys.argv[1:5]

def decode(path, ss=None, t=None):
    cmd = ['ffmpeg', '-v', 'error']
    if ss is not None:
        cmd += ['-ss', str(ss)]
    if t is not None:
        cmd += ['-t', str(t)]
    cmd += ['-i', path, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-']
    raw = subprocess.run(cmd, capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).copy()

def fade(a, fi=0.01, fo=0.04):
    n = len(a)
    i = min(n, int(fi * SR)); o = min(n, int(fo * SR))
    if i: a[:i] *= np.linspace(0, 1, i)[:, None]
    if o: a[n - o:] *= np.linspace(1, 0, o)[:, None]
    return a

N = int(SR * DUR)
mix = np.zeros((N, 2), np.float32)
def put(a, t, vol):
    i = int(t * SR)
    if i >= N: return
    j = min(N, i + len(a))
    mix[i:j] += a[:j - i] * vol

score = decode(score_f)[:N]
put(score, 0, 1.0)

man = json.load(open(sfx_dir + '/manifest.json'))
clips = {c: (f, v) for f, s in man['sprites'].items() for c, v in s['clips'].items()}
packs = {}
for f, s in man.get('packs', {}).items() if isinstance(man.get('packs'), dict) else []:
    pass

def buzz():
    # a phone vibrating on wood: two short pulses of a 160 Hz buzz with a rattle
    t = np.arange(int(0.75 * SR)) / SR
    env = ((t < 0.28) * np.sin(np.pi * np.clip(t / 0.28, 0, 1)) ** 0.5 + ((t > 0.4) & (t < 0.68)) * np.sin(np.pi * np.clip((t - 0.4) / 0.28, 0, 1)) ** 0.5)
    y = (np.sign(np.sin(2 * np.pi * 158 * t)) * 0.35 + np.sin(2 * np.pi * 158 * t) * 0.65) * env
    y += np.random.default_rng(3).normal(0, 0.15, len(t)) * env * (np.sin(2 * np.pi * 79 * t) > 0.6)
    # soften: one-pole lowpass
    a = np.exp(-2 * np.pi * 1400 / SR); s = 0.0; o = np.empty_like(y)
    for i, v in enumerate(y):
        s = a * s + (1 - a) * v; o[i] = s
    return np.stack([o, o], axis=1).astype(np.float32) * 0.8

for t, cid, vol in json.load(open(cues_f)):
    if cid == 'buzz':
        put(fade(buzz()), t, vol); continue
    if cid not in clips:
        print('missing', cid); continue
    f, (st, d) = clips[cid]
    a = decode(f'{sfx_dir}/{f}', st, d + 0.02)
    put(fade(a, 0.006, min(0.08, d * 0.3)), t, vol)

# ambience beds from the game's packs (byte ranges of concatenated MP3s; looped, long fades)
import os, tempfile
def bed(pack, clip, t0, t1, vol, fi=2.0, fo=2.5):
    lo, hi = man['packs'][pack + '.mp3']['clips'][clip]
    raw = open(f'{sfx_dir}/{pack}.mp3', 'rb').read()[lo:hi]
    tf = tempfile.NamedTemporaryFile(suffix='.mp3', delete=False); tf.write(raw); tf.close()
    a = decode(tf.name); os.unlink(tf.name)
    need = int((t1 - t0) * SR)
    # loop with a short crossfade
    xf = int(0.5 * SR)
    outb = a.copy()
    while len(outb) < need:
        seg = a.copy()
        r = np.linspace(0, 1, xf)[:, None]
        outb[-xf:] = outb[-xf:] * (1 - r) + seg[:xf] * r
        outb = np.concatenate([outb, seg[xf:]])
    a = outb[:need].copy()
    n = len(a); i = int(fi * SR); o = int(fo * SR)
    a[:i] *= np.linspace(0, 1, i)[:, None] ** 2
    a[n - o:] *= np.linspace(1, 0, o)[:, None] ** 2
    put(a, t0, vol)

bed('pack_sleep', 'amb_night', 0, 23.8, 0.16)
bed('pack_sleep', 'amb_night', 119.5, 135.8, 0.1)
bed('pack_music', 'alarm_birds', 134.8, 146, 0.07)

# gentle master: soft clip and level
peak = np.abs(mix).max()
mix = mix / max(peak, 1e-6) * 0.5
mix = np.tanh(mix * 1.1) / np.tanh(1.1)
fo = int(1.2 * SR)
mix[-fo:] *= np.linspace(1, 0, fo)[:, None]
fi = int(0.05 * SR)
mix[:fi] *= np.linspace(0, 1, fi)[:, None]
pcm = (np.clip(mix, -1, 1) * 32767).astype('<i2')
with wave.open(out, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print('ok', out)
