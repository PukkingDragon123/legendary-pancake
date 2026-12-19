# The Haar — body (posed CC-BY base, reworked) + added anatomy + story props.  -> parts.npz (all lo meshes with part ids + attrs)
import numpy as np, json, sys, os
KJ = '/tmp/claude-0/s/893759136029/scratchpad/kj/'
sys.path.insert(0, KJ)
from geom import nrm, tube, revolve, sheet, scute, ptframes
from scipy.spatial import cKDTree
import trimesh_lite as TL
PART = ['skin', 'mouth', 'tooth', 'claw', 'eye', 'turret', 'barbel', 'gillflap', 'gill', 'scute', 'sail', 'rope', 'trap', 'float', 'grass', 'fin']
PID = {k: i for i, k in enumerate(PART)}
d = np.load(KJ + 'base_raw.npz'); F0 = d['F']; lab = d['lab']; keep = np.load(KJ + 'keep.npy'); P0 = np.load(KJ + 'posed2_V.npy').astype(float)
J = {k: {kk: np.array(vv) for kk, vv in v.items()} for k, v in json.load(open(KJ + 'joints.json')).items()}
HF = {k: np.array(v) for k, v in json.load(open(KJ + 'head_frame.json')).items()}
TPJ = json.load(open(KJ + 'tailpath.json')); C1 = np.array(TPJ['C1']); ZG = TPJ['ZG']
rng = np.random.default_rng(11)
OBJ = []                                     # (name, V, F, A, pid)
def add(name, V, F, A, pid): OBJ.append((name, np.asarray(V, float), np.asarray(F, int), np.asarray(A, float), PID[pid]))
# ---------------- body
ids = np.where(keep)[0]; re = -np.ones(len(P0), int); re[ids] = np.arange(len(ids))
Fk = F0[keep[F0].all(1)]; Vb = P0[ids]; Fb = re[Fk]; labk = lab[ids]
fpid = np.zeros(len(Fb), int); fl = labk[Fb[:, 0]]
cnt = np.bincount(lab); zc = Vb[Fb].mean(1)[:, 2]
for i, l in enumerate(fl):
    if l == 0: fpid[i] = PID['skin']
    elif l in (3, 50): fpid[i] = PID['eye']
    elif l in (1, 2, 5): fpid[i] = PID['mouth']
    elif cnt[l] == 58: fpid[i] = PID['tooth'] if zc[i] > 1.0 else PID['claw']
    else: fpid[i] = PID['skin']
keepf = fpid != PID['eye']; keepf = keepf
# ---------------- kaiju bulk: heavier thighs and shins, thicker neck and arms (radial push from the bone axes), and a
#                  heavier tail root (radial push from the designed tail curve), so it stands like something enormous
Wt0 = np.load(KJ + 'weights.npz'); wn0 = list(Wt0['names']); Wk0 = Wt0['W'][keep]
disp = np.zeros_like(Vb)
for b, s_ in (('thigh.R', 0.24), ('thigh.L', 0.24), ('shin.R', 0.14), ('shin.L', 0.14), ('neck', 0.14), ('arm.R', 0.10), ('arm.L', 0.10), ('chest', 0.06)):
    w = Wk0[:, wn0.index(b)]; m = w > 0.02
    ab = J[b]['t'] - J[b]['h']; t_ = np.clip(((Vb[m] - J[b]['h']) @ ab) / (ab @ ab), 0, 1); c_ = J[b]['h'] + t_[:, None] * ab
    disp[m] += (w[m] * s_)[:, None] * (Vb[m] - c_)
wt_tail = sum(Wk0[:, wn0.index(f'tail{i}')] for i in range(6)); mt = wt_tail > 0.02
best = np.full(mt.sum(), 1e9); sarc = np.zeros(mt.sum()); cc = np.zeros((mt.sum(), 3)); cum = 0.0; Pt = Vb[mt]
for a_, b_ in zip(C1[:-1], C1[1:]):
    ab = b_ - a_; L = np.linalg.norm(ab)
    if L < 1e-6: continue
    t_ = np.clip(((Pt - a_) @ ab) / (L * L), 0, 1); c_ = a_ + t_[:, None] * ab; d_ = np.linalg.norm(Pt - c_, axis=1)
    k_ = d_ < best; best[k_] = d_[k_]; sarc[k_] = cum + t_[k_] * L; cc[k_] = c_[k_]; cum += L
ft = sarc / cum; st = 0.24 * (1 - np.clip(ft / 0.55, 0, 1)) ** 1.5
disp[mt] += (wt_tail[mt] * st)[:, None] * (Pt - cc)
Vb += disp
print('bulk max disp', round(float(np.linalg.norm(disp, axis=1).max()), 3), 'mean (moved)', round(float(np.linalg.norm(disp, axis=1)[np.linalg.norm(disp, axis=1) > 1e-4].mean()), 3))
BODY = (Vb, Fb[keepf], fpid[keepf])
main = labk == 0; mi = np.where(main)[0]; rm = -np.ones(len(Vb), int); rm[mi] = np.arange(len(mi))
Fm = Fb[main[Fb].all(1)]
RC = TL.Caster(Vb[mi], rm[Fm])
def onsurf(center, outdir, far=1.2):
    """outer surface point seen from outside along outdir (cast inward)"""
    o = np.asarray(center) + nrm(outdir) * far; h = RC.cast(o, -nrm(outdir))
    return h
# ---------------- eye turrets: fleshy stalks with a lid cup round the lower eyeball
xa, fw, up, mid = HF['x'], HF['fw'], HF['up'], HF['mid']
for p in (3, 50):                                   # bigger, bulging mudskipper eyes
    m = lab[ids] == p; E = Vb[m].mean(0); Vb[m] = E + (Vb[m] - E) * 1.40
NSEG_T = 20; TUR = {}
for p, side in ((3, -1), (50, 1)):
    ax = nrm(up * 0.92 + xa * side * 0.30 - fw * 0.08)
    m = lab[ids] == p; Vb[m] += ax * 0.065                # raised on a short fleshy stalk
    E = Vb[m].mean(0); re_ = np.linalg.norm(Vb[m] - E, axis=1).mean(); TUR[side] = (ax, E, re_)
    # inflate the skin under the eye into a flared trumpet the stalk grows out of: alternate radial projection onto the
    # trumpet with laplacian smoothing (constrained smoothing) so the mound has no folds and no flat spots
    import scipy.sparse as sps
    Fs = Fb[fpid == PID['skin']]; e_ = np.vstack([Fs[:, [0, 1]], Fs[:, [1, 2]], Fs[:, [2, 0]]])
    Adj = sps.coo_matrix((np.ones(len(e_)), (e_[:, 0], e_[:, 1])), shape=(len(Vb), len(Vb))).tocsr(); Adj = ((Adj + Adj.T) > 0).astype(float)
    deg = np.asarray(Adj.sum(1)).ravel() + 1e-9; R = re_ * 1.12
    def trumpet_push():
        q = Vb - E; h = q @ ax; rv = q - np.outer(h, ax); r = np.linalg.norm(rv, axis=1)
        hn = -h / R; rfill = R * (1.16 + 1.84 * np.clip((hn - 1.3) / 2.3, 0, 1) ** 1.6)
        w = np.clip((hn - 1.0) / 0.4, 0, 1) * np.clip((4.4 - hn) / 0.8, 0, 1) * (labk == 0)
        push = (r < rfill) & (w > 0) & (r > 1e-6)
        Vb[push] += (rv[push] / r[push, None]) * ((rfill[push] - r[push]) * w[push])[:, None]
        return push
    region = np.zeros(len(Vb), bool)
    for it in range(5):
        pu = trumpet_push(); region |= pu
        if it == 4: break
        reg_ = region.astype(float); reg_ = np.minimum(1.0, reg_ + Adj @ reg_); sm = (reg_ > 0) & (labk == 0)
        for _ in range(2):
            avg = (Adj @ Vb) / deg[:, None]; Vb[sm] += 0.4 * (avg[sm] - Vb[sm])
    print('mound', side, 'region verts', int(region.sum()))
RC = TL.Caster(Vb[mi], rm[Fm])
for p, side in ((3, -1), (50, 1)):
    ax, E, re_ = TUR[side]
    # skirt (hidden in the skull) -> waisted stalk with telescoping folds -> lid cup hugging the lower eyeball
    re_ = re_ * 1.12                                      # the eyeball itself is rebuilt as a sphere of this radius
    prof = [(2.9, -3.4), (2.35, -3.1), (1.8, -2.7), (1.50, -2.25), (1.36, -1.8), (1.33, -1.3), (1.40, -0.85), (1.36, -0.45), (1.20, -0.15), (1.07, 0.03), (1.003, -0.02)]
    prof = [(r * re_, h * re_) for r, h in prof]
    V, Fq, A = revolve(E, ax, prof, 18, ref=fw); NSEG_T = 18
    # six fleshy folds that twist gently up the stalk and gather under the lid (drawstring cup, not a can)
    for j, am in {5: 0.035, 6: 0.075, 7: 0.10, 8: 0.11, 9: 0.06}.items():
        o = E + ax * prof[j][1]
        for k in range(NSEG_T):
            w = np.cos(6 * 2 * np.pi * k / NSEG_T + 0.45 * j); V[j * NSEG_T + k] = o + (V[j * NSEG_T + k] - o) * (1 + am * w)
    u_ = nrm(np.cross(ax, fw)); v_ = np.cross(ax, u_); npull = 0
    for j in range(5):                                    # base rings never float outside the skull: tuck them under the skin
        for k in range(NSEG_T):
            a = 2 * np.pi * k / NSEG_T; dd = np.cos(a) * u_ + np.sin(a) * v_
            o = E + ax * prof[j][1]; hit = RC.cast(o + dd * 0.8, -dd)
            if hit is None: continue
            sr = float((hit - o) @ dd)
            if sr < prof[j][0] + 0.004: V[j * NSEG_T + k] = o + dd * max(sr - 0.012, 0.2 * prof[j][0]); npull += 1
    print('turret', side, 'eye r', round(re_, 4), 'pulled', npull)
    add(f'turret{side}', V, Fq, A, 'turret')
    # bulging eyeball: a real sphere cap (pole on the turret axis) down to 115 deg, hidden below the lid
    th = np.radians(np.linspace(14, 115, 7)); u2 = nrm(np.cross(ax, fw)); v2 = np.cross(ax, u2); ns = 18
    V = [E + ax * re_]; A = [(0, 0, 0)]
    for jj, t in enumerate(th):
        for k in range(ns):
            a = 2 * np.pi * k / ns; V.append(E + ax * re_ * np.cos(t) + re_ * np.sin(t) * (np.cos(a) * u2 + np.sin(a) * v2)); A.append(((jj + 1) / len(th), k / ns, 0))
    V = np.array(V); Fq = [(0, 1 + k, 1 + (k + 1) % ns) for k in range(ns)]
    for jj in range(len(th) - 1):
        for k in range(ns):
            a = 1 + jj * ns + k; b = 1 + jj * ns + (k + 1) % ns; Fq += [(a, b + ns, b), (a, a + ns, b + ns)]
    Fq = np.array(Fq); f0 = Fq[0]; fnrm = np.cross(V[f0[1]] - V[f0[0]], V[f0[2]] - V[f0[0]])
    if fnrm @ ax < 0: Fq = Fq[:, ::-1]
    c1 = V[Fq[40]].mean(0); n1 = np.cross(V[Fq[40][1]] - V[Fq[40][0]], V[Fq[40][2]] - V[Fq[40][0]])
    assert n1 @ (c1 - E) > 0, 'eye sphere winding'
    add(f'eye{side}', V, Fq, np.array(A, float), 'eye')
# ---------------- barbels: two long drooping whiskers from the lip corners, two short chin feelers
def barbel(root, d0, L, r0, droop, wav, n=22, seed=0):
    t = np.linspace(0, 1, n); g = np.array([0, 0, -1.0]); C = []
    side = nrm(np.cross(d0, g))
    for ti in t:
        s = ti * L; C.append(root + d0 * s + g * droop * s * s + side * wav * np.sin(ti * np.pi * 1.6 + seed) * ti)
    R = r0 * (1 - 0.85 * t ** 0.9) + 0.002
    return tube(np.array(C), R, 6)
for side in (-1, 1):
    h = onsurf(mid + fw * 0.10 - up * 0.07 + xa * side * 0.10, xa * side, 1.0)
    if h is None: continue
    root = h - xa * side * 0.01
    d0 = nrm(xa * side * 0.75 + fw * 0.45 - up * 0.25)
    V, Fq, A = barbel(root, nrm(xa * side * 0.8 + fw * 0.35 - up * 0.1), 0.66, 0.017, 1.55, 0.06, n=18, seed=side); add(f'barbel{side}', V, Fq, A, 'barbel')
# chin feelers under the open lower jaw
H = Vb[main]; Lc = np.stack([(H - mid) @ xa, (H - mid) @ fw, (H - mid) @ up], 1)
cand = (np.abs(Lc[:, 0]) < 0.12) & (Lc[:, 1] > 0.15) & (Lc[:, 2] < -0.05)
chin = H[cand][np.argmin(Lc[cand][:, 2])] if cand.any() else mid - up * 0.3 + fw * 0.3
for side in (-1, 1):
    root = chin + xa * side * 0.045 + up * 0.01
    d0 = nrm(-up * 0.8 + fw * 0.35 + xa * side * 0.25)
    V, Fq, A = barbel(root, d0, 0.26, 0.010, 0.9, 0.025, n=10, seed=2 + side); add(f'chinbarbel{side}', V, Fq, A, 'barbel')
# ---------------- gill slits: three crescent flaps per neck side, coral filaments peeking from under the free edge
nh, nt = J['neck']['h'], J['neck']['t']; nax = nrm(nt - nh); ndor = nrm(J['neck']['dorsal'] - nax * (J['neck']['dorsal'] @ nax))
for side in (-1, 1):
    lat = nrm(np.cross(nax, ndor) * side); lat = lat if lat @ xa * side > 0 else -lat
    for k, fr in enumerate((0.30, 0.52, 0.74)):
        c = nh + (nt - nh) * fr; arc = []; nrs = []
        for phi in np.radians(np.linspace(-36, 28, 11)):
            dd = nrm(np.cos(phi) * lat + np.sin(phi) * (-ndor)); h = onsurf(c, dd, 0.8)
            if h is not None: arc.append(h); nrs.append(dd)
        if len(arc) < 5: continue
        arc = np.array(arc); nrs = np.array(nrs)
        back = -nax                                  # free edge trails toward the shoulders
        wid = 0.042 - 0.006 * k
        lift = np.sin(np.linspace(0, np.pi, len(arc))) ** 0.8
        Bs = arc - nrs * 0.006; Ts = arc + back * (wid * (0.25 + 0.75 * lift))[:, None] + nrs * (0.004 + 0.015 * lift[:, None])
        V, Fq, A = sheet(Bs, Ts, 0.008, np.cross(nrm(np.gradient(arc, axis=0)), back)); add(f'gillflap{side}_{k}', V, Fq, A, 'gillflap')
        # filaments: frilly strip just under the free edge
        fb = arc + back * (wid * 0.25 * lift)[:, None] + nrs * 0.001; ft = arc + back * (wid * (0.10 + 0.32 * lift))[:, None] + nrs * (0.002 + 0.004 * lift[:, None])
        n2 = 2 * len(arc); tt = np.linspace(0, len(arc) - 1, n2)
        fbi = np.array([np.interp(tt, np.arange(len(arc)), fb[:, j]) for j in range(3)]).T
        fti = np.array([np.interp(tt, np.arange(len(arc)), ft[:, j]) for j in range(3)]).T
        sc_ = np.ones((len(tt), 1))
        V, Fq, A = sheet(fbi, fbi + (fti - fbi) * sc_, 0.008, np.cross(nrm(np.gradient(fbi, axis=0)), back)); add(f'gill{side}_{k}', V, Fq, A, 'gill')

# ================= stage B: scutes, torn tail sail, trap line + traps + floats, grass tufts
def cast_n(center, outdir, far=1.2):
    h = onsurf(center, outdir, far)
    return (h, RC.last_n.copy()) if h is not None else (None, None)
# spine: head joint -> neck -> chest -> hip, then the designed tail path
Tn, Nn, Bnn = ptframes(C1)
Utail = np.cross(Nn, Tn); Utail = Utail * np.sign(Utail[:, 2:3] + 1e-9)
sp_pts = [J['neck']['t'], J['neck']['h'], J['chest']['h'], J['pelvis']['h']]
sp_dor = [J['neck']['dorsal'], J['neck']['dorsal'], J['chest']['dorsal'], J['pelvis']['dorsal']]
for i in range(1, len(C1)):
    sp_pts.append(C1[i]); sp_dor.append(nrm(Utail[i] * 0.9 + np.array([0, 0.25, 0]) * max(0, 1 - i / 8)))
sp_pts = np.array(sp_pts, float); sp_dor = nrm(np.array(sp_dor, float))
seg = np.linalg.norm(np.diff(sp_pts, axis=0), axis=1); sL = np.r_[0, np.cumsum(seg)]; Ltot = sL[-1]
torso_len = sL[3]
def spine_at(s):
    i = np.clip(np.searchsorted(sL, s) - 1, 0, len(seg) - 1); t = (s - sL[i]) / max(seg[i], 1e-9)
    p = sp_pts[i] + (sp_pts[i + 1] - sp_pts[i]) * t; dd = nrm(sp_dor[i] + (sp_dor[i + 1] - sp_dor[i]) * t)
    tg = nrm(sp_pts[i + 1] - sp_pts[i]); return p, dd, tg
tail_len = Ltot - torso_len
def tail_f(s): return (s - torso_len) / tail_len
def size_at(s):
    if s < torso_len: return np.interp(s / torso_len, [0, 0.2, 0.5, 1.0], [0.09, 0.16, 0.21, 0.19])
    f = tail_f(s); return np.interp(f, [0, 0.3, 0.8, 1.0], [0.17, 0.13, 0.07, 0.04])
s = 0.03; k = 0
while s < Ltot * 0.92:
    sz = size_at(s) * rng.uniform(0.9, 1.1); p, dd, tg = spine_at(s); f = tail_f(s)
    rows = [(0.0, 1.0)] if f < 0.30 else []
    rows += [(-1, 0.55), (1, 0.55)] if (s > 0.12 and f < 0.85) else []
    for side, scl in rows:
        lat = nrm(np.cross(tg, dd)); d2 = nrm(dd * np.cos(np.radians(30 * abs(side))) + lat * side * np.sin(np.radians(30)))
        h, n_ = cast_n(p, d2, 1.0)
        if h is None or rng.random() < 0.07: continue                 # a few scutes torn off by old trap lines
        fwd = -tg if s < torso_len else tg                           # keels point down the back / down the tail
        fwd = nrm(fwd + rng.normal(0, 0.08, 3))
        V, Fq, A = scute(h - n_ * 0.012, n_, fwd, sz * scl * (0.55 if rng.random() < 0.06 else 1.0), keel=0.50 if side == 0 else 0.34, aspect=0.66, grid=3 if side == 0 else 2)
        A[:, 2] = k; add(f'scute{k}', V, Fq, A, 'scute'); k += 1
    s += sz * (0.78 if f < 0.30 else 1.05)
print('scutes', k)
# torn tail sail: bony rays raking back toward the tail tip, membrane sagging between the ray tips, torn V-notches, broken rays
rs = np.random.default_rng(23); NR = 24
f_r = np.linspace(0.315, 0.962, NR) + rs.uniform(-0.28, 0.28, NR) * (0.647 / (NR - 1)); f_r.sort()
env = lambda f: 0.44 * np.sin(np.pi * np.clip((f - 0.28) / 0.72, 0, 1)) ** 0.7
H_r = env(f_r) * rs.uniform(0.86, 1.06, NR)
broken = rs.random(NR) < 0.16; broken[[0, NR - 1]] = False; H_r[broken] *= rs.uniform(0.55, 0.75, broken.sum())
sag = rs.uniform(0.18, 0.32, NR - 1); tears = {5: 0.42, 12: 0.28, 18: 0.50}     # gap index -> membrane left at the notch bottom
fcol = [0.29]; hcol = [0.004]
for i in range(NR - 1):
    for x in (0.0, 0.2, 0.4, 0.6, 0.8):
        f = f_r[i] + (f_r[i + 1] - f_r[i]) * x; h_ = H_r[i] + (H_r[i + 1] - H_r[i]) * x
        h_ *= 1 - sag[i] * np.sin(np.pi * x) ** 1.2
        if i in tears: h_ *= 1 - (1 - tears[i]) * max(0.0, 1 - abs(2 * x - 1) / 0.75) ** 0.8
        fcol.append(f); hcol.append(h_)
fcol += [f_r[-1], 0.975]; hcol += [H_r[-1], 0.004]
fcol = np.array(fcol); hcol = np.array(hcol); Bs = []; Ts = []; Sd = []; fk = []
for f, hh in zip(fcol, hcol):
    sp = torso_len + f * tail_len; p, dd, tg = spine_at(sp)
    h, n_ = cast_n(p, dd, 0.8)
    if h is None: continue
    up_ = nrm(dd * 0.85 + n_ * 0.15)
    Bs.append(h - up_ * 0.02); Ts.append(h + up_ * hh + tg * hh * 0.30); Sd.append(nrm(np.cross(tg, up_))); fk.append(f)
Bs, Ts, Sd, fk = map(np.array, (Bs, Ts, Sd, fk))
V, Fq, A = sheet(Bs, Ts, 0.014, Sd); A[:, 0] = np.tile(np.repeat(fk, 2), 2); add('sail', V, Fq, A, 'sail')
json.dump({'f_r': f_r.tolist(), 'H_r': H_r.tolist(), 'broken': broken.tolist(), 'tears': {str(k): v for k, v in tears.items()},
           'fcol': fk.tolist(), 'hcol': hcol[np.isin(fcol, fk)].tolist()}, open(KJ + 'out/sail_rays.json', 'w'))
print('sail columns', len(fk))
# lobe-fin fringe along the back edge of each arm (lungfish): elbow-heavy, rays, scalloped free edge
for arm, fore in (('arm.R', 'fore.R'), ('arm.L', 'fore.L')):
    a0 = J[arm]['h'] + (J[arm]['t'] - J[arm]['h']) * 0.35; el = J[arm]['t']; wr = J[fore]['t'] + (J[fore]['t'] - J[fore]['h']) * 0.10
    path = np.vstack([a0 + (el - a0) * t for t in np.linspace(0, 1, 9)[:-1]] + [el + (wr - el) * t for t in np.linspace(0, 1, 10)])
    tgs = nrm(np.gradient(path, axis=0)); Bs = []; Ts = []; Sd = []
    nf = len(path); tt = np.linspace(0, 1, nf)
    for i in range(nf):
        a = tgs[i]; back = np.array([0.0, 1.0, -0.35]); post = nrm(back - a * (back @ a))
        h, n_ = cast_n(path[i], post, 0.5)
        if h is None: continue
        hgt = 0.085 * np.sin(np.pi * np.clip(tt[i] * 1.02, 0, 1)) ** 0.75 * (1 - 0.22 * abs(np.sin(tt[i] * np.pi * 6.5)))
        out_ = nrm(post * 0.85 - a * 0.35)
        Bs.append(h - post * 0.006); Ts.append(h + out_ * max(hgt, 0.004)); Sd.append(nrm(np.cross(a, post)))
    V, Fq, A = sheet(np.array(Bs), np.array(Ts), 0.010, np.array(Sd)); add(f'fin{arm[-1]}', V, Fq, A, 'fin')
# trap line: rope hugging the body from the left shoulder across the back, round the hip and along the tail
def surf_pt(s, ang_deg, side, lift=0.012):
    p, dd, tg = spine_at(s); lat = nrm(np.cross(tg, dd)); a = np.radians(ang_deg)
    d2 = nrm(dd * np.cos(a) + lat * side * np.sin(a)); h, n_ = cast_n(p, d2, 1.0)
    return None if h is None else h + n_ * lift
anchors = [(0.10, 70, 1), (0.22, 35, 1), (0.34, 5, 1), (0.47, 40, -1), (0.62, 80, -1), (0.75, 95, -1),
           (torso_len + 0.10 * tail_len, 60, -1), (torso_len + 0.18 * tail_len, 15, 1), (torso_len + 0.26 * tail_len, 55, 1),
           (torso_len + 0.36 * tail_len, 85, 1)]
A_ = [surf_pt(sv if sv > 1 else sv * torso_len, an, sd) for sv, an, sd in anchors]
A_ = np.array([a for a in A_ if a is not None])
from geom import tube as _tube
def catm(pts, n):
    pts = np.asarray(pts); ext = np.vstack([2 * pts[0] - pts[1], pts, 2 * pts[-1] - pts[-2]]); out = []
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1:i + 3]
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(pts[-1]); return np.array(out)
R_ = catm(A_, 6)
# re-project each rope sample onto the skin (+radius) so it hugs the body
cen = np.array([spine_at(min(max(i / len(R_) * (anchors[-1][0]), 0.01), Ltot))[0] for i in range(len(R_))])
for i in range(len(R_)):
    c_ = sp_pts[np.argmin(np.linalg.norm(sp_pts - R_[i], axis=1))]; dirn = nrm(R_[i] - c_)
    h, n_ = cast_n(c_, dirn, 1.0)
    if h is not None: R_[i] = h + n_ * 0.010
# dangling end with a hanging section off the tail flank
end = R_[-1]; dang = np.array([end + np.array([0.05 * t, 0.06 * t, -0.18 * t * t]) for t in np.linspace(0, 1, 8)[1:]])
R_ = np.vstack([R_, dang])
V, Fq, A = _tube(R_, 0.0115, 5, twist=40.0); add('rope', V, Fq, A, 'rope')
# traps (woven cones) tied along the line, floats between
def trap(at, hang_dir, L=0.24, r=0.066, k=0):
    ax = nrm(hang_dir); prof = [(r * 0.25, 0.0), (r * 0.55, L * 0.15), (r * 0.85, L * 0.45), (r, L * 0.8), (r * 1.08, L * 0.92), (r * 0.98, L)]
    V, Fq, A = revolve(at, ax, prof, 10); A[:, 2] = k; add(f'trap{k}', V, Fq, A, 'trap')
    tie = np.array([at - ax * 0.02 * t for t in range(4)])[::-1]
def float_(at, k):
    V, Fq, A = revolve(at, nrm(rng.normal(0, 1, 3)), [(0.0, -0.036), (0.026, -0.032), (0.033, 0.0), (0.026, 0.032), (0.0, 0.036)], 8); A[:, 2] = k; add(f'float{k}', V, Fq, A, 'float')
idx_tr = [int(len(R_) * t) for t in (0.18, 0.41, 0.63, 0.86)]
for k_, i in enumerate(idx_tr):
    i = min(i, len(R_) - 2); c_ = sp_pts[np.argmin(np.linalg.norm(sp_pts - R_[i], axis=1))]; out = nrm(R_[i] - c_)
    hang = nrm(np.array([0, 0, -1.0]) * 0.75 + out * 0.45 + rng.normal(0, 0.12, 3))
    trap(R_[i] + out * 0.03, hang, k=k_)
for k_, t in enumerate((0.08, 0.30, 0.52, 0.74, 0.95)):
    i = min(int(len(R_) * t), len(R_) - 1); c_ = sp_pts[np.argmin(np.linalg.norm(sp_pts - R_[i], axis=1))]
    float_(R_[i] + nrm(R_[i] - c_) * 0.022, k_)
# grass tufts growing from the crust on the back (crossed cards; blades painted with alpha later)
gk = 0
for sv, ang, side in ((0.30, 30, 1), (0.36, 50, -1), (0.42, 20, -1), (0.55, 45, 1), (0.62, 25, 1), (0.70, 60, -1), (0.40, 70, 1), (0.66, 70, -1)):
    p = surf_pt(sv * torso_len, ang, side, 0.0)
    if p is None: continue
    _, n_ = cast_n(spine_at(sv * torso_len)[0], nrm(p - spine_at(sv * torso_len)[0]), 1.0)
    hgt = rng.uniform(0.07, 0.12); wid = hgt * 0.9
    for c in range(3):
        a = np.pi * c / 3 + rng.uniform(0, 0.5); t1 = nrm(np.cross(n_, [np.cos(a), np.sin(a), 0.3]))
        lean = nrm(n_ + rng.normal(0, 0.25, 3) + np.array([0.15, 0, 0]))
        V = np.array([p - t1 * wid / 2 - n_ * 0.01, p + t1 * wid / 2 - n_ * 0.01, p + t1 * wid / 2 + lean * hgt, p - t1 * wid / 2 + lean * hgt])
        A = np.array([[0, 0, gk], [1, 0, gk], [1, 1, gk], [0, 1, gk]], float)
        add(f'grass{gk}_{c}', V, np.array([[0, 1, 2], [0, 2, 3]]), A, 'grass')
    gk += 1

Wt = np.load(KJ + 'weights.npz'); wn = list(Wt['names']); Wk_ = Wt['W'][keep]
hw = Wk_[:, wn.index('head')] + 0.5 * Wk_[:, wn.index('neck')]
skin_v = np.unique(BODY[1][BODY[2] == PID['skin']]); cand = skin_v[hw[skin_v] > 0.5]
SP = float(os.environ.get('ANCHOR_SP', 0.040)); key = np.floor(Vb[cand] / SP).astype(np.int64)
_, first = np.unique(key[:, 0] * 73856093 ^ key[:, 1] * 19349663 ^ key[:, 2] * 83492791, return_index=True)
ANCHOR = cand[first]; print('head anchors', len(ANCHOR), 'of', len(cand), 'head skin verts')
import pickle; pickle.dump({'BODY': BODY, 'OBJ': OBJ, 'PART': PART, 'ANCHOR': ANCHOR}, open(KJ + 'out/parts_A.pkl', 'wb'))
print('objects', len(OBJ), 'body tris', len(Fb), 'parts tris', sum(len(o[2]) for o in OBJ))
