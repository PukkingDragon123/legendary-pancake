# pose the body by LBS (tail un-rotated), ground the FEET, then re-path the tail along a designed S-curve lying on the mud
import numpy as np, json, sys, os
os.chdir('/tmp/claude-0/s/893759136029/scratchpad/kj'); sys.path.insert(0, '.')
from pose import apply, solve
from bones import B
from scipy.spatial import cKDTree
V0 = np.load('base_raw.npz')['V']; W0 = np.load('weights.npz')['W']; names = list(np.load('weights.npz')['names'])
p = json.load(open('pose3.json'))
for k in range(6): p[f'tail{k}']['rot'] = []
json.dump(p, open('pose5.json', 'w'), indent=0)
P, T = apply(V0, W0, p); P = P.astype(np.float64)
foot = (W0[:, names.index('foot.R')] + W0[:, names.index('foot.L')]) > 0.5
ZG = -1.03; shift = np.array([0, 0, ZG - P[foot][:, 2].min()]); P += shift
J = [(T['tail0'] @ np.append(B['tail0'][0], 1))[:3] + shift] + [(T[f'tail{k}'] @ np.append(B[f'tail{k}'][1], 1))[:3] + shift for k in range(6)]
J = np.array(J)
def catmull(pts, n=400):
    pts = np.asarray(pts, float); ext = np.vstack([2 * pts[0] - pts[1], pts, 2 * pts[-1] - pts[-2]]); out = []
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1:i + 3]
        for t in np.linspace(0, 1, n // (len(pts) - 1), endpoint=False):
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(pts[-1]); return np.array(out)
def rmf(C, up0):
    Tg = np.gradient(C, axis=0); Tg /= np.linalg.norm(Tg, axis=1, keepdims=True)
    r = np.cross(up0, Tg[0]); r /= np.linalg.norm(r); R = [r]
    for i in range(len(C) - 1):
        v1 = C[i + 1] - C[i]; c1 = v1 @ v1; rL = R[-1] - (2 / c1) * (v1 @ R[-1]) * v1; tL = Tg[i] - (2 / c1) * (v1 @ Tg[i]) * v1
        v2 = Tg[i + 1] - tL; c2 = v2 @ v2; rn = rL - (2 / c2) * (v2 @ rL) * v2 if c2 > 1e-12 else rL; R.append(rn / np.linalg.norm(rn))
    R = np.array(R); U = np.cross(Tg, R); return Tg, R, U
def arclen(C): return np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
C0 = catmull(J); s0 = arclen(C0); L0 = s0[-1]
T0, R0, U0 = rmf(C0, np.array([0, 0, 1.0]))
# designed path: leaves the hip along the old tangent, drops to the mud, S-curves to +x, tip lifts
h = J[0]; t0 = T0[0]
D = np.array([h, h + t0 * 0.42, [h[0] + 0.02, h[1] + 0.78, ZG + 0.42], [h[0] + 0.12, h[1] + 1.25, ZG + 0.22], [h[0] + 0.45, h[1] + 1.78, ZG + 0.17],
              [h[0] + 0.95, h[1] + 2.12, ZG + 0.14], [h[0] + 1.5, h[1] + 2.28, ZG + 0.13], [h[0] + 2.0, h[1] + 2.22, ZG + 0.20]])
C1 = catmull(D, 700); s1 = arclen(C1); L1 = s1[-1]
T1, R1, U1 = rmf(C1, np.array([0, 0, 1.0]))
print('old length', round(L0, 2), 'new', round(L1, 2))
tw = sum(W0[:, names.index(f'tail{k}')] for k in range(6)) + W0[:, names.index('pelvis')] * 0
reg = tw > 1e-4
kd = cKDTree(C0); _, ii = kd.query(P[reg]); ii = np.clip(ii, 0, len(C0) - 1)
o = P[reg] - C0[ii]; a = (o * R0[ii]).sum(1); b = (o * U0[ii]).sum(1); c = (o * T0[ii]).sum(1)
f = s0[ii] / L0                                   # 0..1 along the tail
sn = f * L1; jj = np.clip(np.searchsorted(s1, sn), 0, len(C1) - 1)
lat = 1.0 - 0.32 * np.clip((f - 0.35) / 0.65, 0, 1) ** 1.2      # paddle: thinner side to side
ver = 1.0 + 0.30 * np.sin(np.clip((f - 0.3) / 0.7, 0, 1) * np.pi * 0.85)  # deeper top to bottom
Pn = C1[jj] + R1[jj] * (a * lat)[:, None] + U1[jj] * (b * ver)[:, None] + T1[jj] * c[:, None]
w = np.clip(tw[reg], 0, 1)[:, None]
blend = np.clip((f - 0.0) / 0.12, 0, 1)[:, None] * 0 + 1.0
Pt = P.copy(); Pt[reg] = P[reg] + (Pn - P[reg]) * w
# ground the tail: lift sinking bins so the underside rests 2 cm into the mud
fb = np.zeros(len(P)); fb[reg] = f
bins = np.linspace(0, 1, 41); lift = np.zeros(40)
for i in range(40):
    m = reg & (fb >= bins[i]) & (fb < bins[i + 1]) & (tw > 0.5)
    if m.sum(): lift[i] = max(0, (ZG - 0.02) - Pt[m][:, 2].min())
lift = np.convolve(np.pad(lift, 3, mode='edge'), np.ones(7) / 7, 'valid')
li = np.interp(fb, (bins[:-1] + bins[1:]) / 2, lift) * reg * np.clip(tw, 0, 1)
Pt[:, 2] += li
print('lift max', lift.max().round(3))
np.save('posed_V.npy', Pt.astype(np.float32))
json.dump({'C1': C1[::10].tolist(), 'ZG': ZG}, open('tailpath.json', 'w'))
