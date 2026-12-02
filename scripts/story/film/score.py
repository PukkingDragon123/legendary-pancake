# [film21] The film's score: a slow 3/4 lullaby for solo piano and a soft string pad, written to the film's sections.
# 72 bpm in 3/4: one bar = 2.5 s, so every section of the film starts on a downbeat (0, 10, 30, 110, 120, 135, 145 s).
# Piano: University of Iowa Musical Instrument Samples (Steinway, pp and mf; free for any use), prepared by
# prep_piano.py. Pad: additive strings synthesised here. Reverb: a synthetic hall impulse. Output: 48 kHz stereo wav.
# python3 score.py <notes dir> <out.wav>
import sys
import numpy as np

SR = 48000
DUR = 150.0
BAR = 2.5
BEAT = BAR / 3
notes_dir, out = sys.argv[1], sys.argv[2]
rng = np.random.default_rng(7)

NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
def midi(n):  # 'Db4' -> 61
    name, octv = n[:-1], int(n[-1])
    return 12 * (octv + 1) + NAMES.index(name)
def nname(m):
    return f'{NAMES[m % 12]}{m // 12 - 1}'

cache = {}
def sample(m, dyn):
    m = max(midi('C2'), min(midi('C7'), m))
    k = (m, dyn)
    if k not in cache:
        try:
            cache[k] = np.load(f'{notes_dir}/{dyn}.{nname(m)}.npy')
        except FileNotFoundError:
            cache[k] = np.load(f'{notes_dir}/{"mf" if dyn == "pp" else "pp"}.{nname(m)}.npy')
    return cache[k]

N = int(SR * (DUR + 8))
piano = np.zeros((N, 2), np.float32)
pad = np.zeros((N, 2), np.float32)

def play(t, m, vel=0.5, hold=None):
    """one piano note at t seconds; vel 0..1 picks the layer and scales it; hold = seconds until the pedal lifts"""
    if t >= DUR:
        return
    t += rng.normal(0, 0.006)
    dyn = 'pp' if vel < 0.55 else 'mf'
    s = sample(m, dyn)
    g = (vel / 0.55 if dyn == 'pp' else vel / 1.0) * (9.0 if dyn == 'pp' else 2.6)
    n = len(s)
    if hold is not None:
        n = min(n, int((hold + 0.6) * SR))
    seg = s[:n].copy()
    if hold is not None and n > int(hold * SR):
        r = n - int(hold * SR)
        seg[-r:] *= np.linspace(1, 0, r)[:, None] ** 1.5
    # a touch of stereo placement by pitch (low left, high right, as a pianist hears it)
    pan = np.clip((m - 60) / 48, -0.35, 0.35)
    seg = seg * np.array([1 - pan, 1 + pan], np.float32)
    i = max(0, int(t * SR))
    j = min(N, i + len(seg))
    piano[i:j] += seg[:j - i] * g

def saw(freq, n, cents=0.0):
    f = freq * 2 ** (cents / 1200)
    t = np.arange(n) / SR
    vib = 1 + 0.0018 * np.sin(2 * np.pi * 4.6 * t + rng.uniform(0, 6))
    ph = 2 * np.pi * np.cumsum(f * vib) / SR
    y = np.zeros(n, np.float32)
    k = 1
    while k * f < 3200 and k <= 18:
        y += (np.sin(k * ph + rng.uniform(0, 6)) / k * np.exp(-k * f / 1400)).astype(np.float32)
        k += 1
    return y

def chord_pad(t0, t1, ms, vol=0.05, att=1.6, rel=1.8):
    """a sustained string pad on midi notes ms from t0 to t1"""
    if t0 >= DUR:
        return
    n = int((t1 - t0 + rel) * SR)
    env = np.ones(n, np.float32)
    a = int(att * SR); r = int(rel * SR)
    env[:a] = np.linspace(0, 1, a) ** 2
    env[-r:] *= np.linspace(1, 0, r) ** 2
    out = np.zeros((n, 2), np.float32)
    for m in ms:
        f = 440 * 2 ** ((m - 69) / 12)
        l = saw(f, n, -5) + saw(f, n, 3) * 0.7
        rr = saw(f, n, 5) + saw(f, n, -3) * 0.7
        out[:, 0] += l; out[:, 1] += rr
    out *= (env * vol / max(1, len(ms)) ** 0.5)[:, None]
    i = int(t0 * SR)
    j = min(N, i + n)
    pad[i:j] += out[:j - i]

# ------------------------------------------------------------------ harmony (D-flat major; B-flat minor for the problem)
C = {
    'Db': ['Db2', 'Ab2', 'Db3', 'F3', 'Ab3', 'Eb4'],
    'Db/F': ['F2', 'Ab2', 'Db3', 'F3', 'Ab3', 'Db4'],
    'Ab/C': ['C3', 'Ab2', 'Eb3', 'Ab3', 'C4', 'Eb4'],
    'Bbm': ['Bb1', 'F2', 'Bb2', 'Db3', 'F3', 'C4'],
    'Bbm7': ['Bb1', 'F2', 'Ab2', 'Db3', 'F3', 'Ab3'],
    'Gb': ['Gb1', 'Db2', 'Gb2', 'Bb2', 'Db3', 'F3'],
    'Gbmaj7': ['Gb1', 'Db2', 'Bb2', 'Db3', 'F3', 'Bb3'],
    'Ebm7': ['Eb2', 'Bb2', 'Db3', 'Gb3', 'Bb3', 'Db4'],
    'Ab': ['Ab1', 'Eb2', 'Ab2', 'C3', 'Eb3', 'Ab3'],
    'Absus': ['Ab1', 'Eb2', 'Ab2', 'Db3', 'Eb3', 'Ab3'],
    'Fm7': ['F2', 'C3', 'Eb3', 'Ab3', 'C4', 'Eb4'],
    'Gb/Bb': ['Bb1', 'Gb2', 'Db3', 'Gb3', 'Bb3', 'Db4'],
    'Bbm/Ab': ['Ab1', 'F2', 'Bb2', 'Db3', 'F3', 'Bb3'],
}
M = {k: [midi(x) for x in v] for k, v in C.items()}

def bar_t(b):
    return b * BAR

def arpeggio(b, ch, vel=0.42, up=12, pattern=(0, 2, 3, 4, 3, 2), hold=BAR, lift=0):
    """one bar of flowing eighth notes: bass on the downbeat, the chord rising and falling above it"""
    t = bar_t(b)
    ms = M[ch]
    play(t, ms[0] + lift, vel * 1.05, hold)
    for i, k in enumerate(pattern):
        if i == 0:
            continue
        play(t + i * BEAT / 2, ms[min(k + 1, 5)] + up, vel * (0.78 + 0.08 * (i == 3)), hold - i * BEAT / 2)

def block(b, ch, vel=0.4, up=12, hold=BAR, roll=0.035):
    t = bar_t(b)
    ms = M[ch]
    play(t, ms[0], vel, hold)
    for i, m in enumerate(ms[2:]):
        play(t + roll * (i + 1), m + up, vel * 0.8, hold)

def mel(b, beat, note, vel=0.5, hold=None):
    t = bar_t(b) + beat * BEAT
    play(t, midi(note), vel, hold if hold is not None else BAR * 1.5)

# ------------------------------------------------------------------ 0-10 s (bars 0-3): the opener
for b, ch in enumerate(['Db', 'Gbmaj7', 'Bbm7', 'Absus']):
    block(b, ch, 0.34 if b else 0.3, up=12, hold=BAR, roll=0.06)
    chord_pad(bar_t(b), bar_t(b + 1), [m + 12 for m in M[ch][2:5]], vol=0.032 + 0.008 * b)
mel(0, 1.5, 'F5', 0.34); mel(1, 0, 'Bb5', 0.38); mel(1, 1.5, 'Ab5', 0.33); mel(2, 0, 'F5', 0.36); mel(2, 2, 'Db6', 0.3); mel(3, 0, 'Eb5', 0.36)

# ------------------------------------------------------------------ 10-30 s (bars 4-11): the problem, sparse and minor
prob = ['Bbm', 'Gbmaj7', 'Bbm/Ab', 'Gb', 'Bbm', 'Ebm7', 'Gb', 'Absus']
for i, ch in enumerate(prob):
    b = 4 + i
    t = bar_t(b)
    play(t, M[ch][0] + 12, 0.32, BAR)
    play(t + BEAT * 1.0, M[ch][3] + 12, 0.24, BAR - BEAT)
    play(t + BEAT * 2.0, M[ch][4] + 12, 0.22, BAR - 2 * BEAT)
    chord_pad(t, t + BAR, [m + 12 for m in M[ch][1:4]], vol=0.026)
for b, beat, n in [(5, 0, 'Db5'), (6, 1, 'C5'), (7, 0, 'Bb4'), (9, 0, 'Db5'), (10, 0, 'Eb5'), (10, 2, 'F5'), (11, 0, 'Eb5')]:
    mel(b, beat, n, 0.3)

# ------------------------------------------------------------------ 30-110 s (bars 12-43): the app, a flowing lullaby
loop = ['Db', 'Ab/C', 'Bbm', 'Gb', 'Db/F', 'Gbmaj7', 'Ebm7', 'Absus']
tune = [  # (bar in loop, beat, note)
    [(0, 0, 'Ab4'), (0, 2, 'Db5'), (1, 0, 'C5'), (1, 2, 'Eb5'), (2, 0, 'Db5'), (2, 2, 'F5'), (3, 0, 'Bb4'),
     (4, 0, 'Ab4'), (4, 2, 'Db5'), (5, 0, 'F5'), (5, 2, 'Gb5'), (6, 0, 'F5'), (6, 1, 'Eb5'), (6, 2, 'Db5'), (7, 0, 'Eb5')],
    [(0, 0, 'F5'), (0, 2, 'Ab5'), (1, 0, 'Ab5'), (1, 2, 'Gb5'), (2, 0, 'F5'), (2, 2, 'Db5'), (3, 0, 'Db5'), (3, 2, 'Bb4'),
     (4, 0, 'Ab4'), (4, 2, 'F5'), (5, 0, 'F5'), (5, 2, 'Eb5'), (6, 0, 'Db5'), (6, 2, 'Bb4'), (7, 0, 'C5'), (7, 2, 'Eb5')],
]
for rep in range(4):
    for i, ch in enumerate(loop):
        b = 12 + rep * 8 + i
        v = [0.34, 0.37, 0.4, 0.42][rep]
        arpeggio(b, ch, v, up=12 if rep < 3 else 12)
        if rep >= 2:
            chord_pad(bar_t(b), bar_t(b + 1), [m + 12 for m in M[ch][2:5]], vol=0.022 + 0.006 * rep)
    if rep >= 1:
        for (bb, beat, n) in tune[(rep - 1) % 2]:
            up = 12 if rep == 3 else 0
            mel(12 + rep * 8 + bb, beat, nname(midi(n) + up), 0.42 if rep < 3 else 0.36)

# ------------------------------------------------------------------ 110-120 s (bars 44-47): research, suspended
for i, ch in enumerate(['Gbmaj7', 'Fm7', 'Ebm7', 'Absus']):
    b = 44 + i
    block(b, ch, 0.36, up=12, hold=BAR, roll=0.05)
    play(bar_t(b) + BEAT * 1.5, M[ch][4] + 24, 0.26, BAR)
    chord_pad(bar_t(b), bar_t(b + 1), [m + 12 for m in M[ch][2:5]], vol=0.034)

# ------------------------------------------------------------------ 120-135 s (bars 48-53): how it helps, rising
rise = ['Bbm', 'Gb', 'Db', 'Ab/C', 'Bbm', 'Gbmaj7']
for i, ch in enumerate(rise):
    b = 48 + i
    arpeggio(b, ch, 0.44 + 0.015 * i, up=12)
    chord_pad(bar_t(b), bar_t(b + 1), [m + 12 for m in M[ch][2:5]] + [M[ch][3] + 24], vol=0.038 + 0.004 * i)
for b, beat, n in [(48, 0, 'F5'), (48, 2, 'Db6'), (49, 0, 'Db6'), (49, 2, 'Bb5'), (50, 0, 'Ab5'), (50, 2, 'F5'), (51, 0, 'Eb5'), (51, 2, 'Ab5'),
                   (52, 0, 'F5'), (52, 2, 'Db6'), (53, 0, 'F6'), (53, 2, 'Eb6')]:
    mel(b, beat, n, 0.44)

# ------------------------------------------------------------------ 135-145 s (bars 54-57): prevention, the sunrise
for i, ch in enumerate(['Db', 'Ab/C', 'Gb/Bb', 'Absus']):
    b = 54 + i
    arpeggio(b, ch, 0.42, up=24, pattern=(0, 1, 2, 3, 4, 3))
    play(bar_t(b), M[ch][0], 0.4, BAR)
    chord_pad(bar_t(b), bar_t(b + 1), [m + 12 for m in M[ch][2:5]], vol=0.036)
for b, beat, n in [(54, 0, 'Db6'), (55, 0, 'C6'), (55, 2, 'Eb6'), (56, 0, 'Db6'), (56, 2, 'Bb5'), (57, 0, 'Ab5')]:
    mel(b, beat, n, 0.4)

# ------------------------------------------------------------------ 145-150 s (bars 58-59): the last chord
block(58, 'Db', 0.38, up=12, hold=6, roll=0.09)
mel(58, 0.5, 'F5', 0.3, 6); mel(58, 1.5, 'Ab5', 0.26, 6); mel(58, 2.5, 'Eb6', 0.22, 6)
chord_pad(bar_t(58), DUR + 2, [m + 12 for m in M['Db'][2:5]], vol=0.03, rel=2.5)

# ------------------------------------------------------------------ mix, reverb, master
def fftconv(x, h):
    n = len(x) + len(h) - 1
    L = 1 << (n - 1).bit_length()
    return np.fft.irfft(np.fft.rfft(x, L) * np.fft.rfft(h, L), L)[:n]

def hall(rt=2.6, pre=0.022, seed=1):
    r = np.random.default_rng(seed)
    n = int(SR * rt * 1.4)
    t = np.arange(n) / SR
    ir = r.normal(0, 1, (n, 2)) * np.exp(-6.9 * t / rt)[:, None]
    # darker as it decays: a one-pole lowpass whose cutoff falls with time, done in blocks
    y = np.zeros_like(ir)
    s = np.zeros(2)
    for i0 in range(0, n, 2048):
        fc = 9000 * np.exp(-t[i0] / (rt * 0.5)) + 1200
        a = np.exp(-2 * np.pi * fc / SR)
        blk = ir[i0:i0 + 2048]
        for k in range(len(blk)):
            s = a * s + (1 - a) * blk[k]
            y[i0 + k] = s
    y[: int(pre * SR)] = 0
    return y / np.sqrt((y ** 2).sum(axis=0))

ir = hall()
dry = piano * 0.85 + pad
wet = np.stack([fftconv(dry[:, c], ir[:, c]) for c in range(2)], axis=1)[:N]
mix = dry * 0.62 + wet * 0.55
# gentle high shelf cut and low cut via simple one-pole filters
def onepole_lp(x, fc):
    a = np.exp(-2 * np.pi * fc / SR)
    y = np.empty_like(x)
    s = np.zeros(x.shape[1])
    for i0 in range(0, len(x), 65536):
        blk = x[i0:i0 + 65536]
        # vectorised IIR by cumulative trick is awkward; loop over samples in numpy chunks
        for k in range(len(blk)):
            s = a * s + (1 - a) * blk[k]
            y[i0 + k] = s
    return y
mix = mix[: int(DUR * SR)]
# high-pass (DC and room rumble from the sample recordings) by an FFT ramp below 45 Hz
for ch in range(2):
    F = np.fft.rfft(mix[:, ch]); f = np.fft.rfftfreq(len(mix), 1 / SR)
    F *= np.clip((f - 20) / 25, 0, 1) ** 2
    mix[:, ch] = np.fft.irfft(F, len(mix))
# fade in from silence and out to silence
fi = int(0.8 * SR); fo = int(2.2 * SR)
mix[:fi] *= np.linspace(0, 1, fi)[:, None] ** 2
mix[-fo:] *= np.linspace(1, 0, fo)[:, None] ** 1.6
peak = np.abs(mix).max()
mix = mix / peak * 0.5  # about -6 dBFS peak; the final mix sets the level
import wave
pcm = (np.clip(mix, -1, 1) * 32767).astype('<i2')
with wave.open(out, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print('ok', out, round(float(peak), 3))
