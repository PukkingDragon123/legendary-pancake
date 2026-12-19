# paint_haar.py RES OUT.png  -- hand-painted albedo for The Haar, painted in texture space from baked hi->lo maps.
# Locked handpainted DNA: light + AO painted in, hue-shifted ramps (shadow -> blue/violet, light -> yellow),
# tops +15..25 %, bottoms -25..40 %, broken top-facing edge glints, 3 hue families + coral accent <= 10 %.
import numpy as np, cv2, json, pickle, sys, time, math
from scipy.spatial import cKDTree
KJ = '/tmp/claude-0/s/893759136029/scratchpad/kj/'
sys.path.insert(0, KJ)
import noise3 as N3
RES = int(sys.argv[1]); OUT = sys.argv[2]; S = 4096 // RES
T0 = time.time()
def log(*a): print(f'[{time.time() - T0:6.1f}s]', *a, flush=True)
def hexc(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)
def sstep(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def lerp(a, b, t): t = np.asarray(t, np.float32); t = t[:, None] if t.ndim == 1 else t; return a + (b - a) * t
def nrm(v): return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)
def frac(x): return x - np.floor(x)
def fbm(p, f, o=3, seed=0): return N3.fbm((p * f).astype(np.float64), o, seed).astype(np.float32)

# ------------------------------------------------------------------ colour ramps
def rgb2hsv(c):
    r, g, b = c[:, 0], c[:, 1], c[:, 2]; mx = c.max(1); mn = c.min(1); df = mx - mn + 1e-8
    h = np.where(mx == r, ((g - b) / df) % 6, np.where(mx == g, (b - r) / df + 2, (r - g) / df + 4)) * 60
    s = np.where(mx > 1e-6, (mx - mn) / np.maximum(mx, 1e-6), 0); return h, s, mx
def hsv2rgb(h, s, v):
    h = (h % 360) / 60; i = np.floor(h).astype(np.int64) % 6; f = h - np.floor(h)
    p = v * (1 - s); q = v * (1 - s * f); t = v * (1 - s * (1 - f))
    return np.stack([np.choose(i, [v, q, p, p, t, v]), np.choose(i, [t, v, v, q, p, p]), np.choose(i, [p, p, t, v, v, q])], 1).astype(np.float32)
def toward(h, tgt, amt): d = (tgt - h + 180) % 360 - 180; return h + np.sign(d) * np.minimum(np.abs(d), amt)
def shade(c, t):
    """hue-shifted value ramp: t=+1 -> +24 % value, hue 7 deg toward yellow; t=-1 -> -42 % value, hue 10 deg toward blue-violet"""
    h, s, v = rgb2hsv(c); tp = np.clip(t, 0, 1); tn = np.clip(-t, 0, 1)
    h = toward(h, 58.0, 5 * tp); h = toward(h, 255.0, 10 * tn)
    s = np.clip(s * (1 - 0.10 * tp + 0.14 * tn), 0, 1); v = np.clip(v * (1 + 0.27 * tp - 0.46 * tn), 0, 1)
    return hsv2rgb(h, s, v)

# ------------------------------------------------------------------ palette (3 families: umber/mud, sea-grass olive, bone; accent coral)
C = {k: hexc(v) for k, v in dict(
    UMB_D='#3e3024', UMB_M='#5c4431', UMB_L='#7d6047', BELLY='#8e7a5b', BELLY_L='#a6906c',
    OLV_D='#34371f', OLV='#4f5430', OLV_L='#757843', BLOTCH='#2a2018', SPECK='#b9a47e',
    CR_L='#917d60', CR_M='#7b6a52', CR_D='#2e241b', CR_DUST='#a08c6c', DAMP='#46382a', WETMUD='#2f251c',
    BONE='#ddcfac', BONE_M='#b6a27c', BONE_D='#7a6849', HORN='#3b3028',
    MOUTH='#7c3a37', MOUTH_D='#391a1c', MOUTH_L='#c0817a',
    COR_D='#8e3b2c', COR='#e8794f', COR_L='#ffc59c', COR_SKIN='#c9714f', GILL_DEEP='#3a1714',
    MEM_L='#7d5a42', MEM_EDGE='#a87a58', NET='#75644a', NET_D='#3b3126', SHEEN='#b9b8a3',
    IRIS='#b88a3e', IRIS_L='#e4bd6c', IRIS_D='#3a2a1a', PUPIL='#1e1916', EYEBALL='#3a3324', GLINT='#f3eee0',
    ROPE='#8c7b5a', ROPE_D='#463a2b', WILLOW='#a58c5e', WILLOW_G='#8e8774', GAP='#2c241b',
    FLOAT='#b5594b', CORK='#8b6b48', GRASS_D='#3d4824', GRASS='#6b7a36', STRAW='#c7b57c',
    WET='#d3dbd4').items()}

# ------------------------------------------------------------------ load bakes
LO_ = np.load(KJ + 'out/bake_meta.npy'); EXT = np.float32(LO_[3]); LO_ = LO_[:3].astype(np.float32)
d = np.load(KJ + 'out/lo_mesh.npz'); UV = d['UV']; TPID = d['pid'].astype(np.int32); TV = d['V'].astype(np.float32); TT = d['T']
TIf = np.full((RES, RES), -1.0, np.float32)
for i, tri in enumerate(np.round(np.stack([UV[..., 0] * RES - 0.5, (1 - UV[..., 1]) * RES - 0.5], -1) * 16).astype(np.int32)):
    cv2.fillConvexPoly(TIf, tri, float(i), lineType=cv2.LINE_8, shift=4)
TI = TIf.astype(np.int32); del TIf
inside = TI >= 0; cov = inside.astype(np.uint8)
reg = cv2.dilate(cov, np.ones((3, 3), np.uint8), iterations=max(2, 8 // S)) > 0
def full(name, ch=None):
    a = np.load(KJ + f'out/bk_{name}.npy')[::S, ::S]
    return a[..., :ch].astype(np.float32) if ch else a
posF = full('pos', 3) * EXT + LO_
tcen = TV[TT].mean(1); trad = np.linalg.norm(TV[TT] - tcen[:, None], axis=2).max(1)
ti = TI[inside]; okv = np.linalg.norm(posF[inside] - tcen[ti], axis=1) <= trad[ti] + 0.06
valid = np.zeros((RES, RES), bool); valid[inside] = okv
log('inside', int(inside.sum()), 'bad bake texels', int((~okv).sum()))
_, lab = cv2.distanceTransformWithLabels((~valid).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
vidx = np.flatnonzero(valid.ravel())
I = np.flatnonzero(reg); NT = len(I)
SRC = vidx[lab.ravel()[I] - 1]
assert (SRC[valid.ravel()[I]] == I[valid.ravel()[I]]).all(), 'label order assumption broken'
PID = TPID[TI.ravel()[SRC]].astype(np.uint8)
P = posF.reshape(-1, 3)[SRC]; del posF
NN = nrm(full('nrm', 3).reshape(-1, 3)[SRC] * 2 - 1); LOC = full('loc', 3).reshape(-1, 3)[SRC]; CURV = full('curv', 1).reshape(-1)[SRC]
ao2 = np.load(KJ + 'out/bk_ao.npy')[..., 0].astype(np.float32); ao2 = cv2.GaussianBlur(ao2, (0, 0), 1.2)
AO = cv2.resize(ao2, (RES, RES), interpolation=cv2.INTER_LINEAR).reshape(-1)[SRC]
del ao2
log('loaded', NT, 'texels', 'cover', round(cov.mean(), 3))
PART = ['skin', 'mouth', 'tooth', 'claw', 'eye', 'turret', 'barbel', 'gillflap', 'gill', 'scute', 'sail', 'rope', 'trap', 'float', 'grass', 'fin']
PI = {k: i for i, k in enumerate(PART)}
TPJ = json.load(open(KJ + 'tailpath.json')); C1 = np.array(TPJ['C1'], np.float32); ZG = np.float32(TPJ['ZG'])
J = {k: {kk: np.array(vv, np.float32) for kk, vv in v.items()} for k, v in json.load(open(KJ + 'joints.json')).items()}
HF = {k: np.array(v, np.float32) for k, v in json.load(open(KJ + 'head_frame.json')).items()}
PK = pickle.load(open(KJ + 'out/parts_A.pkl', 'rb')); Vb, Fb, fpb = PK['BODY']; OBJ = {o[0]: o for o in PK['OBJ']}

# ------------------------------------------------------------------ region weights (bone groups) + dorsal field from the skin weights
W = np.load(KJ + 'weights.npz'); Wn = list(W['names']); Wk = W['W'][np.load(KJ + 'keep.npy')].astype(np.float32)
GR = {'head': ['head'], 'neck': ['neck'], 'torso': ['pelvis', 'chest'], 'tail': [f'tail{i}' for i in range(6)],
      'leg': ['thigh.R', 'shin.R', 'foot.R', 'thigh.L', 'shin.L', 'foot.L'], 'arm': ['arm.R', 'fore.R', 'arm.L', 'fore.L']}
GK = list(GR); Gv = np.stack([Wk[:, [Wn.index(b) for b in GR[g]]].sum(1) for g in GK], 1); Gv /= Gv.sum(1, keepdims=True) + 1e-6
cx = -0.56
dor_b = {}
for b in Wn:
    if b.startswith('tail'): dor_b[b] = np.array([0, 0.25, 1.0], np.float32)
    elif b.split('.')[0] in ('thigh', 'shin', 'foot', 'arm', 'fore'):
        sd = 1.0 if (J[b]['h'][0] > cx) else -1.0; dor_b[b] = np.array([sd, 0.35, 0.45], np.float32)
    else: dor_b[b] = J[b]['dorsal']
Dv = nrm(Wk @ np.stack([nrm(dor_b[b]) for b in Wn]))
tree_b = cKDTree(Vb.astype(np.float32))
Av = nrm(Wk @ np.stack([nrm(J[b]['t'] - J[b]['h']) for b in Wn]))
REG = np.zeros((NT, 6), np.float32); DOR = np.zeros((NT, 3), np.float32); AXF = np.zeros((NT, 3), np.float32)
for a in range(0, NT, 1_000_000):
    dd, ii = tree_b.query(P[a:a + 1_000_000], k=6, workers=4); w = 1 / (dd + 4e-3) ** 2; w /= w.sum(1, keepdims=True)
    REG[a:a + 1_000_000] = (Gv[ii] * w[..., None]).sum(1); DOR[a:a + 1_000_000] = (Dv[ii] * w[..., None]).sum(1)
    AXF[a:a + 1_000_000] = (Av[ii] * w[..., None]).sum(1)
DOR = nrm(DOR); AXF = nrm(AXF)
lab_k = np.load(KJ + 'base_raw.npz')['lab'][np.load(KJ + 'keep.npy')]
EYEC = {}; EYEAX = {}
for _p, _s in ((3, -1), (50, 1)):
    EYEC[_s] = Vb[lab_k == _p].mean(0).astype(np.float32); EYEAX[_s] = nrm(HF['up'] * 0.92 + HF['x'] * _s * 0.30 - HF['fw'] * 0.08); RG = {g: REG[:, i] for i, g in enumerate(GK)}
log('regions')

# ------------------------------------------------------------------ helpers on texel subsets
def vor(p, cell, seed, jit=0.15):
    """surface voronoi: one seed per occupied voxel, picked from the texels themselves -> f1, f2, cell rand, nearest seed"""
    rng = np.random.default_rng(seed); k = np.floor(p / cell).astype(np.int64)
    key = (k[:, 0] * 73856093) ^ (k[:, 1] * 19349663) ^ (k[:, 2] * 83492791)
    perm = rng.permutation(len(p)); _, first = np.unique(key[perm], return_index=True)
    sd = p[perm[first]] + rng.normal(0, cell * jit, (len(first), 3)).astype(np.float32)
    rid = rng.random(len(sd)).astype(np.float32)
    dd, ii = cKDTree(sd).query(p, k=2, workers=4)
    return dd[:, 0].astype(np.float32), dd[:, 1].astype(np.float32), rid[ii[:, 0]], sd[ii[:, 0]]
def vor2(p, cell, seed, jit=0.15):
    """voronoi with the exact distance to the shared cell border and both seeds"""
    rng = np.random.default_rng(seed); k = np.floor(p / cell).astype(np.int64)
    key = (k[:, 0] * 73856093) ^ (k[:, 1] * 19349663) ^ (k[:, 2] * 83492791)
    perm = rng.permutation(len(p)); _, first = np.unique(key[perm], return_index=True)
    sd = p[perm[first]] + rng.normal(0, cell * jit, (len(first), 3)).astype(np.float32)
    rid = rng.random(len(sd)).astype(np.float32)
    dd, ii = cKDTree(sd).query(p, k=2, workers=4); q1 = sd[ii[:, 0]]; q2 = sd[ii[:, 1]]
    f1 = dd[:, 0].astype(np.float32); f2 = dd[:, 1].astype(np.float32)
    dB = (f2 * f2 - f1 * f1) / (2 * np.linalg.norm(q2 - q1, axis=1) + 1e-9)
    return f1, f2, rid[ii[:, 0]], q1, q2, dB.astype(np.float32)
LB = nrm(np.array([0.25, -0.40, 1.0], np.float32))                 # painted key for small forms: high, a touch frontal
def tang(v, n): return v - n * (n * v).sum(1, keepdims=True)
def bumps(p, n, cell, seed):
    """painted pebbles: returns (lit -1..1 on each bump, dome 0..1, crease 0..1, rid, r)"""
    f1, f2, rid, q = vor(p, cell, seed)
    dv = tang(p - q, n); lt = tang(np.broadcast_to(LB, p.shape), n)
    lit = np.clip((dv * lt).sum(1) / (cell * 0.5), -1, 1)
    r = np.clip(f1 / (cell * 0.62), 0, 1); dome = 1 - r * r
    crease = 1 - sstep(0.0, cell * 0.11, f2 - f1)
    return lit, dome, crease, rid, r
def polyproj(p, pts):
    best = np.full(len(p), 1e9, np.float32); s_ = np.zeros(len(p), np.float32); c_ = np.zeros_like(p); t_ = np.zeros_like(p); cum = 0.0
    for a, b in zip(pts[:-1], pts[1:]):
        ab = b - a; L = float(np.linalg.norm(ab))
        if L < 1e-6: continue
        u = ab / L
        t = np.clip((p - a) @ u, 0, L); c = a + t[:, None] * u; dd = np.linalg.norm(p - c, axis=1)
        m = dd < best; best[m] = dd[m]; s_[m] = cum + t[m]; c_[m] = c[m]; t_[m] = u; cum += L
    return s_, c_, t_, best
def near_dist(src, dst, sub=3):
    if len(src) == 0: return np.full(len(dst), 9.0, np.float32)
    return cKDTree(src[::sub]).query(dst, k=1, workers=4)[0].astype(np.float32)

COL = np.zeros((NT, 3), np.float32); TB = np.zeros(NT, np.float32)   # albedo + per-texel detail shading offset
ALPHA = np.ones(NT, np.float32); GLOSS = np.zeros(NT, np.float32)    # gloss = wet highlight strength (added after shading)
NOLIGHT = np.zeros(NT, np.float32)                                    # 1 = painted glow, not darkened by light
Z = P[:, 2]; HG = np.clip((Z - ZG) / 2.65, 0, 1)
cv_ = CURV - np.median(CURV[PID == 0]); CV = np.clip(cv_ / (np.percentile(np.abs(cv_[PID == 0]), 90) + 1e-6), -2, 2)  # ~-1..1

# =================================================================== SKIN (body, turrets, outer gill flaps)
def crust_field(ix):
    """dried mud crust height field: legs to the lower thigh, lower half of the dragged tail, belly splash, back patch round the grass"""
    p = P[ix]; z = p[:, 2] - ZG
    s_t, c_t, t_t, r_t = polyproj(p, C1[::2])
    hc_tail = (c_t[:, 2] - ZG) - 0.45 * r_t
    hc = RG['leg'][ix] * 0.80 + RG['torso'][ix] * 0.58 + RG['tail'][ix] * hc_tail + (RG['head'][ix] + RG['neck'][ix] + RG['arm'][ix]) * -1
    wob = (fbm(p, 2.2, 3, 31) - 0.5) * 0.22 + (fbm(p, 9.0, 2, 32) - 0.5) * 0.07
    drip = sstep(0.62, 0.8, fbm(p * np.array([1, 1, 0.18], np.float32), 14.0, 2, 33)) * 0.10   # tongues reaching up
    lvl = hc + wob + drip - z
    g = (P[PID == PI['grass']]); g = g[LOC[PID == PI['grass']][:, 1] < 0.08]
    dg = near_dist(g, p, 1) if len(g) else np.full(len(ix), 9, np.float32)
    patch = 0.085 + 0.06 * (fbm(p, 4.0, 3, 34) - 0.5) * 2 - dg
    return lvl, patch, (s_t, c_t, r_t)
def paint_skin(ix, focal_boost=0.0):
    p = P[ix]; n = NN[ix]; nz = n[:, 2]; cs = (n * DOR[ix]).sum(1)
    head = RG['head'][ix]; neck = RG['neck'][ix]; tors = RG['torso'][ix]; tail = RG['tail'][ix]; leg = RG['leg'][ix]; arm = RG['arm'][ix]
    focal = np.clip(head + neck * 0.9 + tors * sstep(0.55, 0.85, p[:, 2]) * 0.8 + focal_boost, 0, 1)
    # --- countershading: dark wet umber back, warm umber flanks, muted khaki belly, paler throat
    w1 = fbm(p, 2.6, 3, 1)
    tcs = sstep(-0.45, 0.25, cs + (w1 - 0.5) * 0.5)
    col = lerp(C['BELLY'], C['UMB_M'], sstep(0.0, 0.5, tcs)); col = lerp(col, C['UMB_D'], sstep(0.45, 1.0, tcs))
    col = lerp(col, C['BELLY_L'], np.clip(head + neck, 0, 1) * (1 - tcs) * 0.4)
    moss = sstep(0.57, 0.72, fbm(p, 2.2, 3, 2)) * sstep(0.45, 0.85, tcs) * sstep(-0.1, 0.6, nz)
    col = lerp(col, C['OLV'], moss * 0.5)
    warm = (fbm(p, 5.0, 2, 3) - 0.5) * 2; col = col * (1 + 0.05 * warm[:, None] * np.array([1.0, 0.55, -0.35], np.float32))
    # --- brush strokes along the long axes of the body parts: soft value marks + warm/cool alternation (hand-painted feel)
    ax_ = AXF[ix]; pa = (p * ax_).sum(1); qs = p * 26.0 - ax_ * (pa * (26.0 - 3.2))[:, None]
    stroke = (fbm(qs, 1.0, 2, 80) - 0.5) * 2; stroke2 = (fbm(qs * 2.1, 1.0, 1, 81) - 0.5) * 2
    col = col * (1 + (0.050 * stroke + 0.025 * stroke2)[:, None]) * (1 + 0.022 * stroke[:, None] * np.array([1.0, 0.25, -0.8], np.float32))
    # --- designed pattern: ragged dark saddles across the back and tail, spaced along the spine
    spn = np.stack([J['neck']['t'], J['neck']['h'], J['chest']['h'], J['pelvis']['h']]); spn = np.vstack([spn, C1[::3]])
    s_sp, c_sp, _, r_sp = polyproj(p, spn)
    bph = s_sp / 0.30 + (fbm(p, 3.5, 3, 61) - 0.5) * 0.55
    saddle = sstep(0.62, 0.5, np.abs(frac(bph) - 0.5) * 2) * sstep(-0.25, 0.35, cs) * sstep(0.35, 0.7, s_sp) * (1 - head)
    col = lerp(col, C['BLOTCH'] * 1.08, saddle * 0.5)
    # --- big soft blotches (lungfish mottling), sparse; a smaller set on the head
    wp = p + (np.stack([fbm(p, 4, 2, 4), fbm(p, 4, 2, 5), fbm(p, 4, 2, 6)], 1) - 0.5) * 0.08
    f1, f2, rid, _ = vor(wp, 0.16, 7); rad = 0.16 * (0.20 + 0.16 * rid)
    bl = (1 - sstep(rad * 0.62, rad, f1)) * (rid > 0.48) * sstep(-0.3, 0.3, cs)
    f1h, _, ridh, _ = vor(wp, 0.075, 8); radh = 0.075 * (0.18 + 0.16 * ridh)
    blh = (1 - sstep(radh * 0.6, radh, f1h)) * (ridh > 0.5) * sstep(-0.2, 0.3, cs)
    hz_ = np.clip(head + neck * 0.6, 0, 1)
    bl = np.maximum(bl * (1 - hz_), blh * hz_) * (0.8 + 0.2 * fbm(p, 30, 2, 9))
    col = lerp(col, C['BLOTCH'], bl * 0.45)
    tb = np.zeros(len(ix), np.float32)
    # --- tubercles: coarse on the back/tail, fine on head/neck/arms (focal), painted per-pebble light + crease lines
    lit1, dome1, cr1, rid1, _ = bumps(p, n, 0.030, 11)
    lit2, dome2, cr2, rid2, r2 = bumps(p, n, 0.0145, 12)
    mfine = np.clip(head + neck * 0.8 + arm + leg * 0.35 + (1 - tcs) * 0.25, 0, 1)
    lit = lit1 * (1 - mfine) + lit2 * mfine; dome = dome1 * (1 - mfine) + dome2 * mfine; cr = cr1 * (1 - mfine) + cr2 * mfine
    belly_flat = sstep(0.25, -0.35, cs)                       # pebbles flatten out on the belly
    amp = (0.55 - 0.3 * belly_flat) * (0.8 + 0.35 * focal)
    tb += amp * (0.42 * lit + 0.18 * (dome - 0.55)) - cr * (0.30 + 0.25 * focal) * (1 - 0.5 * belly_flat)
    caps = (np.where(mfine > 0.5, rid2, rid1) > 0.86) * dome * (1 - belly_flat)    # a few pale-capped tubercles
    col = lerp(col, C['UMB_L'], caps * 0.10 * sstep(0.1, 0.5, cs))
    # --- croc belly plates on the ventral torso / throat, in spine coordinates
    sp_pts = np.stack([J['pelvis']['h'] + np.array([0, 0.05, -0.3], np.float32), J['pelvis']['h'], J['chest']['h'], J['neck']['h'], J['neck']['t'], J['head']['t']])
    s_, c_, t_, r_ = polyproj(p, sp_pts); rr = p - c_; ven = nrm(tang(-DOR[ix], t_)); sid = np.cross(t_, ven)
    th = np.arctan2((rr * sid).sum(1), (rr * ven).sum(1)); lat = th * r_
    small = sstep(1.0, 1.25, s_)                                 # throat: smaller plates
    rh = 0.050 * (1 - small) + 0.034 * small; cw = 0.064 * (1 - small) + 0.044 * small
    su = s_ / rh + (fbm(p, 6, 2, 13) - 0.5) * 0.35; fu = frac(su); row = np.floor(su)
    fv = frac(lat / cw + 0.5 + 0.13 * np.sin(row * 2.3)); du = np.minimum(fu, 1 - fu) * rh; dv_ = np.minimum(fv, 1 - fv) * cw
    groove = 1 - sstep(0.0018, 0.0042, np.minimum(du, dv_))
    pl = sstep(0.55, 0.15, np.abs(th) / 1.0) * sstep(-0.05, -0.35, cs) * np.clip(tors + neck + head * 0.4, 0, 1) * sstep(0.95, 0.55, np.abs(th))
    col = lerp(col, lerp(C['BELLY'], C['BELLY_L'], 0.35 + 0.3 * fbm(p, 30, 2, 14)), pl * 0.85)
    tb += pl * (-0.75 * groove + 0.32 * sstep(0.80, 0.93, fu) * (1 - groove) - 0.22 * sstep(0.25, 0.02, fu) + 0.12 * (1 - np.abs(fv - 0.5) * 2))
    tb *= 1 - 0.0 * pl
    # --- croc scale rows on the flanks and tail sides (designed, low contrast): rounded rectangles in offset rows along the
    #     body path, each lit as a shallow dome from the painted key, thin dark creases between them
    bpath = np.vstack([np.stack([J['head']['t'], J['neck']['t'], J['neck']['h'], J['chest']['h'], J['pelvis']['h']]), C1[1:]]).astype(np.float32)
    sB, cB, tB, rB = polyproj(p, bpath); rrB = p - cB; venB = nrm(tang(-DOR[ix], tB)); sidB = np.cross(tB, venB)
    thB = np.arctan2((rrB * sidB).sum(1), (rrB * venB).sum(1)); latB = np.abs(thB) * rB
    tailw = np.clip(tail, 0, 1); rh2 = 0.060 * (1 - 0.45 * tailw * sstep(2.0, 4.5, sB)); cw2 = 0.074 * (1 - 0.40 * tailw * sstep(2.0, 4.5, sB))
    su2 = sB / rh2 + (fbm(p, 5, 2, 82) - 0.5) * 0.45; row2 = np.floor(su2); fu2 = frac(su2)
    sv2 = latB / cw2 + 0.5 * (row2 % 2) + (fbm(p, 6, 2, 83) - 0.5) * 0.35; fv2 = frac(sv2)
    dx2 = (fu2 - 0.5) * 2; dy2 = (fv2 - 0.5) * 2; sd2 = (np.abs(dx2) ** 4 + np.abs(dy2) ** 4) ** 0.25
    crease2 = sstep(0.86, 0.97, sd2); dome2s = 1 - sd2 ** 2
    offv = tB * (dx2 * rh2 * 0.5)[:, None] + nrm(np.cross(n, tB)) * (np.sign(thB) * dy2 * cw2 * 0.5)[:, None]
    lit2s = np.clip((offv * nrm(tang(np.broadcast_to(LK, p.shape), n))).sum(1) / (0.5 * np.minimum(rh2, cw2)), -1, 1)
    flank = sstep(0.50, 0.70, np.abs(thB)) * sstep(2.75, 2.35, np.abs(thB)) * np.clip(tors + tail - head - neck * 0.5 - leg - arm, 0, 1)
    jit2 = frac(np.sin(row2 * 12.9898 + np.floor(sv2) * 78.233) * 43758.5453)
    col = lerp(col, col * (0.94 + 0.12 * jit2)[:, None], flank)
    col = lerp(col, C['UMB_D'] * 0.85, crease2 * flank * 0.35)
    tb += flank * (0.20 * lit2s * dome2s - 0.38 * crease2 + 0.05 * (dome2s - 0.5))
    tb -= flank * 0.5 * (amp * (0.42 * lit + 0.18 * (dome - 0.55)))          # pebbles calm down under the scale rows
    # --- joint wrinkles: knees, ankles, elbows, wrists (concentric folds across the limb axis, broken)
    for jb, rad in (('shin.R', 0.16), ('shin.L', 0.16), ('foot.R', 0.11), ('foot.L', 0.11), ('fore.R', 0.09), ('fore.L', 0.09)):
        jp = J[jb]['h']; axj = nrm(J[jb]['t'] - J[jb]['h']); dj = np.linalg.norm(p - jp, axis=1)
        wj = np.exp(-(dj / rad) ** 2) * sstep(0.35, 0.55, fbm(p, 9, 2, 84))
        if wj.max() < 0.02: continue
        aj = (p - jp) @ axj; phj = frac(aj / 0.026 + (fbm(p, 14, 2, 85) - 0.5) * 0.8)
        tb += wj * (-0.45 * np.exp(-((phj - 0.5) / 0.09) ** 2) + 0.22 * np.exp(-((phj - 0.68) / 0.08) ** 2))
    # --- neck / throat folds and joint creases
    sN = (p - J['neck']['h']) @ nrm(J['neck']['t'] - J['neck']['h'])
    fold_ph = frac(sN / 0.046 + (fbm(p, 7, 2, 15) - 0.5) * 0.7)
    fold = (1 - sstep(0.0, 0.12, np.abs(fold_ph - 0.5) * 2 - 0.8)) * 0 + sstep(0.86, 0.97, 1 - np.abs(fold_ph - 0.5) * 2) * 0
    fl = np.exp(-((fold_ph - 0.5) / 0.07) ** 2); fl_hi = np.exp(-((fold_ph - 0.62) / 0.06) ** 2)
    fm = np.clip(neck * 1.2 * sstep(0.35, -0.1, cs) + head * sstep(-0.15, -0.5, cs) * 0.8, 0, 1) * sstep(0.15, 0.45, fbm(p, 5, 2, 16) + 0.25)
    tb += fm * (-0.55 * fl + 0.3 * fl_hi)
    tb += np.clip(-CV[ix], 0, 2) * -0.30 + np.clip(CV[ix], 0, 2) * 0.10
    # --- lips and sensory pits (focal): pale lip band, dark lip seam, rows of pores along both jaws
    mp = P[PID == PI['mouth']]; dm = near_dist(mp, p, 2)
    hm = sstep(0.25, 0.6, head)
    lipb = sstep(0.030, 0.014, dm) * hm; seam = sstep(0.009, 0.004, dm) * hm
    col = lerp(col, C['BELLY_L'] * 0.92, lipb * 0.55); col = lerp(col, C['UMB_D'] * 0.55, seam * 0.75); tb += lipb * 0.12 - seam * 0.3
    f1p, _, ridp, qp = vor(p, 0.017, 28)
    band = sstep(0.026, 0.036, dm) * sstep(0.12, 0.09, dm) * hm
    pit = (1 - sstep(0.0026, 0.0036, f1p)) * (ridp > 0.55) * band
    prim = (sstep(0.0060, 0.0038, f1p) - (1 - sstep(0.0026, 0.0036, f1p))).clip(0, 1) * (ridp > 0.55) * band
    col = lerp(col, C['UMB_D'] * 0.45, pit * 0.85); col = lerp(col, C['BELLY_L'], prim * 0.25)
    # --- dark frog stripe from under each eye turret back past the jaw hinge (side-projected decal in the head frame, focal)
    hm_ = np.clip(head + neck * 0.6, 0, 1); stripe = np.zeros(len(ix), np.float32)
    if hm_.max() > 0.05 and len(mp):
        xa_, fw_, up_, mid_ = HF['x'], HF['fw'], HF['up'], HF['mid']
        q2 = np.stack([(p - mid_) @ fw_, (p - mid_) @ up_], 1).astype(np.float32); lx = (p - mid_) @ xa_; nx = n @ xa_
        for side in (-1, 1):
            ms = ((mp - mid_) @ xa_) * side > 0.05
            if not ms.any(): continue
            corner = mp[ms][np.argmin((mp[ms] - mid_) @ fw_)]
            e2 = np.array([(EYEC[side] - mid_) @ fw_ - 0.02, (EYEC[side] - mid_) @ up_ - 0.13], np.float32)
            c2 = np.array([(corner - mid_) @ fw_ - 0.12, (corner - mid_) @ up_ + 0.01], np.float32)
            seg = c2 - e2; t = np.clip(((q2 - e2) @ seg) / (seg @ seg), 0, 1)
            bow = np.array([0.0, -0.035], np.float32) * np.sin(np.pi * t)[:, None]
            d_ = np.linalg.norm(q2 - (e2 + t[:, None] * seg + bow), axis=1)
            onside = sstep(0.03, 0.10, lx * side) * sstep(0.15, 0.45, nx * side)
            wid = 0.030 * (0.8 + 0.6 * fbm(p, 11, 2, 90 + side)) * (1 - 0.35 * t)
            stripe = np.maximum(stripe, sstep(wid, wid * 0.55, d_) * onside * sstep(0.0, 0.06, t) * sstep(1.0, 0.85, t))
        stripe *= hm_
        col = lerp(col, C['BLOTCH'], stripe * 0.62); tb -= stripe * 0.04
        if __import__('os').environ.get('DEBUG_STRIPE'): col = lerp(col, np.array([1, 0, 0], np.float32), (stripe > 0.05).astype(np.float32))
    # --- rope rub: pale worn skin where the trap line has sawn into the hide for years
    rp = P[PID == PI['rope']]; dr = near_dist(rp, p, 2)
    rub = sstep(0.030, 0.012, dr); col = lerp(col, C['BELLY'] * 0.95, rub * 0.35); tb -= sstep(0.014, 0.008, dr) * 0.5
    # --- barnacle clusters on shoulders / upper back / upper tail
    bm = sstep(0.62, 0.74, fbm(p, 3.2, 3, 17)) * sstep(0.1, 0.5, cs) * np.clip(tors * sstep(0.2, 0.7, p[:, 2]) + tail * 0.7 + neck * 0.4, 0, 1)
    f1b, f2b, ridb, qb = vor(p, 0.016, 18); rb = 0.016 * (0.22 + 0.16 * ridb)
    ring = sstep(rb, rb * 0.82, f1b) * (ridb > 0.25) * bm; hole = sstep(rb * 0.42, rb * 0.30, f1b) * ring
    blit = np.clip((tang(p - qb, n) * tang(np.broadcast_to(LB, p.shape), n)).sum(1) / rb, -1, 1)
    col = lerp(col, lerp(C['BONE_M'], C['BONE'], 0.4 + 0.4 * ridb) * 0.92, ring * (1 - hole)); col = lerp(col, C['UMB_D'] * 0.55, hole)
    tb = tb * (1 - ring) + ring * (0.45 * blit - 0.4 * hole + 0.1)
    # --- coral glow halo round the gill slits (painted light: not darkened later)
    gp = P[PID == PI['gill']]; dgl = near_dist(gp, p, 2); glow = np.exp(-(dgl / 0.020) ** 2) * (1 - sstep(0.4, 0.9, cs))
    # --- wet skin: broad sheen on upper forms broken by noise, crisp glints on pebble tops (focal), gravity streaks
    sheen = sstep(0.45, 0.80, nz) * sstep(0.50, 0.62, fbm(p, 6, 3, 41)) * (1 - belly_flat)
    keyd = (n * LB).sum(1)
    wetband = sstep(0.90, 0.95, keyd) * sstep(0.52, 0.62, fbm(p, 11, 2, 44)) * (1 - belly_flat)
    pebg = sstep(0.6, 0.9, lit) * sstep(0.5, 0.8, dome) * np.where(mfine > 0.5, rid2 > 0.72, rid1 > 0.72) * sstep(0.2, 0.7, nz) * sstep(0.3, 0.8, focal)
    streak = sstep(0.64, 0.80, fbm(p * np.array([1, 1, 0.12], np.float32), 20.0, 3, 19)) * sstep(-0.4, 0.2, nz) * (1 - sstep(0.85, 0.98, nz))
    tb -= streak * 0.16
    gloss = np.clip(sheen * 0.20 + wetband * 0.45 + pebg * 0.50, 0, 1)
    # --- dried estuary mud: flat plates, thin dark cracks (big network + finer subdivision higher up), bevel-lit plate edges,
    #     hairline cracks, flaked plates, wider gaps where the coat thins out, damp tide line, sparse splatter, wet mud at the ground
    lvl, patch, (s_t, c_t, r_t) = crust_field(ix)
    lvl = np.maximum(lvl, patch)
    crust = sstep(-0.004, 0.006, lvl)
    damp = sstep(-0.06, -0.004, lvl) * (1 - crust)
    pw = p + (fbm(p, 8, 2, 20)[:, None] - 0.5) * 0.03
    hgt = p[:, 2] - ZG
    A1 = vor2(pw, 0.080, 21); A2 = vor2(pw, 0.044, 27)
    sub = sstep(0.10, 0.40, hgt + (fbm(p, 5, 2, 24) - 0.5) * 0.25)             # finer subdivision higher up the coat
    d2e = np.where(sub > 0.5, A2[5], 9.0).astype(np.float32); use2 = d2e < A1[5]
    dB = np.minimum(A1[5], d2e); q1 = np.where(use2[:, None], A2[3], A1[3]); q2 = np.where(use2[:, None], A2[4], A1[4])
    rc = A1[2]
    thin = sstep(0.0, 0.025, lvl)
    cw = (0.0016 + 0.0010 * fbm(p, 40, 2, 28)) * (1 + 0.9 * (1 - thin)) * np.where(use2, 0.8, 1.0)
    crack = 1 - sstep(cw * 0.55, cw, dB)
    en = nrm(tang(q2 - q1, n)); Lt = nrm(tang(np.broadcast_to(LB, p.shape), n)); face = (en * Lt).sum(1)
    lip = sstep(0.008, 0.0022, dB) * (1 - crack)
    edge_hi = lip * sstep(0.15, 0.6, face); edge_lo = lip * sstep(-0.15, -0.6, face)
    hair = (1 - sstep(0.0005, 0.0014, vor2(p, 0.021, 22)[5])) * sstep(0.45, 0.6, fbm(p, 12, 2, 29)) * (1 - crack)
    flake = (rc < 0.07) * sstep(0.0, 0.05, lvl)
    tilt = (frac(rc * 7.31) - 0.5) * 0.22
    ccol = lerp(C['CR_M'], C['CR_L'], np.clip(0.3 + 0.45 * frac(rc * 3.7) + 0.25 * (fbm(p, 14, 3, 23) - 0.5), 0, 1))
    ccol = lerp(ccol, C['CR_DUST'], sstep(0.55, 0.95, nz) * 0.35 * (1 - crack))
    ccol = lerp(ccol, C['DAMP'], 0.45 * sstep(0.06, 0.0, lvl))
    ccol = lerp(ccol, C['CR_D'], np.clip(crack * (0.55 + 0.45 * thin) + hair * 0.35, 0, 1))
    ccol = lerp(ccol, C['DAMP'], (crack * (1 - thin)) * 0.6)
    ccol = lerp(ccol, C['DAMP'], flake * 0.8)
    tcr = tilt * (1 - crack) + 0.30 * edge_hi - 0.28 * edge_lo - 0.55 * crack - 0.12 * hair - 0.25 * flake
    sp1 = vor(p, 0.026, 25); above = np.clip(-lvl, 0, 1)
    splat = (1 - sstep(0.0038, 0.0058, sp1[0])) * (sp1[2] > 1 - 0.55 * np.exp(-above / 0.08)) * (1 - crust) * (lvl > -0.4)
    wet_mud = sstep(0.03, -0.02, hgt - 0.06) * (tail + leg)
    col = lerp(col, C['DAMP'], damp * 0.5); col = lerp(col, ccol, crust); col = lerp(col, C['CR_M'], splat * 0.75)
    col = lerp(col, C['WETMUD'], wet_mud * 0.8)
    tb = tb * (1 - crust) + tcr * crust - 0.15 * damp - 0.1 * splat
    gloss = gloss * (1 - crust) * (1 - splat) + wet_mud * 0.3 * sstep(0.55, 0.8, fbm(p, 25, 2, 26)) + damp * 0.12 * sheen
    return col, tb, gloss, glow, crust

LK = nrm(np.array([0.30, -0.35, 1.0], np.float32))                 # painted key: high, front-left
def paint_lit(col, ix, tb, extra_ao=1.0):
    """global painted light: key from the baked hi normal, vertical value gradient, AO, detail, cool ground bounce"""
    n = NN[ix]; nz = n[:, 2]; kd = n @ LK
    tl = sstep(-0.85, 0.95, kd) * 2 - 1
    th = (HG[ix] - 0.42) * 0.9
    tao = -(1 - AO[ix]) * 1.1 * extra_ao
    t = np.clip(0.80 * tl + 0.30 * th + tao + tb, -1.3, 1.0)
    out = shade(col, t)
    bounce = sstep(-0.30, -0.85, nz) * 0.12 * min(extra_ao, 1.0)
    out = lerp(out, out * np.array([0.92, 1.0, 1.08], np.float32) + 0.025, bounce)
    return out, t

# =================================================================== run all parts
m_skin = np.flatnonzero(PID == PI['skin'])
col, tb, gloss, glow, crust = paint_skin(m_skin); log('skin painted')
lit, t = paint_lit(col, m_skin, tb)
# edge glints: broken, top-facing convex edges only
e = sstep(0.55, 1.4, CV[m_skin]) * sstep(0.3, 0.8, NN[m_skin, 2]) * sstep(0.45, 0.6, fbm(P[m_skin], 30, 2, 40))
lit = lerp(lit, shade(lit, np.full(len(m_skin), 1.0, np.float32)) * 1.06, e * 0.65)
lit = lerp(lit, C['SHEEN'], np.clip(gloss, 0, 1) * 0.45)
lit = lerp(lit, C['COR_SKIN'] * 1.05, glow * 0.32)
COL[m_skin] = lit; CRUST = np.zeros(NT, np.float32); CRUST[m_skin] = crust

# --- turrets: skin + telescoping ring folds + pale lid rim + dark inner lip
m = np.flatnonzero(PID == PI['turret'])
if len(m):
    col, tb, gloss, glow, _ = paint_skin(m, focal_boost=0.6); j = LOC[m, 0]
    col = lerp(col, lerp(C['UMB_D'], C['UMB_M'], 0.3 + 0.3 * fbm(P[m], 8, 2, 59)), 0.35 + 0.25 * sstep(0.5, 0.2, j)); tb *= 0.9
    # the six twisting folds of the geometry (same revolve frame + phase as build.py): crease dark, ridge lifted
    pt_ = P[m]; sdt = np.sign((pt_ - HF['mid']) @ HF['x']); ang = np.zeros(len(m), np.float32)
    for sd_ in (-1, 1):
        kk = sdt == sd_; axs = EYEAX[sd_]; u_ = nrm(np.cross(axs, HF['fw'])); v_ = np.cross(axs, u_); q_ = pt_[kk] - EYEC[sd_]
        ang[kk] = np.arctan2(q_ @ v_, q_ @ u_)
    w = np.cos(6 * ang + 0.45 * j * 10 + (fbm(pt_, 14, 2, 61) - 0.5) * 0.7)
    zone = sstep(0.45, 0.62, j) * sstep(0.97, 0.90, j)
    crease = sstep(-0.55, -0.95, w) * zone; ridge = sstep(0.40, 0.95, w) * zone
    tb += -0.38 * crease + 0.12 * ridge; col = lerp(col, C['UMB_D'] * 0.75, crease * 0.35)
    tb += -0.30 * np.exp(-((j - 0.84) / 0.025) ** 2)                      # pinch under the lid shoulder
    # lid: darker fleshy lip (eyelid flesh, warm), broken wet light on its top edge, dark wet inner lip
    lid = sstep(0.84, 0.88, j) * sstep(0.975, 0.95, j); inner = sstep(0.95, 0.995, j)
    col = lerp(col, lerp(C['UMB_M'], C['COR_SKIN'], 0.30), lid * 0.55); col = lerp(col, C['UMB_D'] * 0.5, inner * 0.85)
    tb += lid * 0.12 - inner * 0.6
    wet_edge = np.exp(-((j - 0.93) / 0.018) ** 2) * sstep(0.35, 0.75, NN[m, 2]) * sstep(0.45, 0.62, fbm(pt_, 40, 2, 63))
    gloss = np.clip(gloss + wet_edge * 0.9, 0, 1); rim = wet_edge * 0
    lit, _ = paint_lit(col, m, tb); lit = lerp(lit, C['WET'], np.clip(gloss, 0, 1) * 0.5)
    COL[m] = lit
log('turrets')

# --- eyes: bronze mudskipper iris, horizontal amphibian pupil, painted glint at 10-11 o'clock
m = np.flatnonzero(PID == PI['eye'])
if len(m):
    xa, fw, up = HF['x'], HF['fw'], HF['up']
    out_col = np.zeros((len(m), 3), np.float32); tbe = np.zeros(len(m), np.float32)
    pe = P[m]; sd_t = np.sign((pe - HF['mid']) @ xa)
    for side in (-1, 1):
        E = EYEC[side]; k = sd_t == side
        ax = nrm(up * 0.92 + xa * side * 0.30 - fw * 0.08)
        g = nrm(ax * 0.70 + xa * side * 0.32 + fw * 0.42)
        dvec = nrm(pe[k] - E); ex = nrm(np.cross(g, up)) * 1.0; ey = nrm(np.cross(ex, g))
        a = np.arccos(np.clip(dvec @ g, -1, 1)); lx = dvec @ ex; ly = dvec @ ey
        ang = np.arctan2(ly, lx)
        iris = sstep(0.86, 0.80, a); limb = np.exp(-((a - 0.80) / 0.06) ** 2)
        pup = sstep(1.0, 0.93, np.sqrt((lx / 0.46) ** 2 + (ly / 0.17) ** 2))
        icol = lerp(C['IRIS'], C['IRIS_L'], sstep(0.75, 0.2, a) * 0.8)
        f1_, f2_, rid_, q1_, q2_, dB_ = vor2(pe[k], 0.017, 70 + side)
        vein = sstep(0.0013, 0.0005, dB_) * sstep(0.10, 0.25, a) * (0.55 + 0.45 * sstep(0.45, 0.75, a))
        icol = icol * (0.90 + 0.16 * rid_[:, None]) * (1.04 - 0.10 * sstep(0.0, 0.004, f1_))[:, None]
        icol = lerp(icol, C['IRIS_D'], vein * 0.45); icol = lerp(icol, C['IRIS_D'], limb * 0.85)
        coll = np.exp(-((np.sqrt((lx / 0.46) ** 2 + (ly / 0.17) ** 2) - 1.18) / 0.10) ** 2)
        icol = lerp(icol, C['IRIS_L'] * 1.08, coll * 0.55)
        c = lerp(C['EYEBALL'], icol, iris); c = lerp(c, C['PUPIL'], pup)
        hl = nrm(g + up * 0.42 - np.array([1, 0, 0], np.float32) * 0.30)
        hd = np.arccos(np.clip(dvec @ hl, -1, 1)); hl2 = nrm(g - up * 0.25 + np.array([1, 0, 0], np.float32) * 0.22)
        glint = sstep(0.17, 0.12, hd); glint2 = sstep(0.07, 0.045, np.arccos(np.clip(dvec @ hl2, -1, 1)))
        out_col[k] = c; tbe[k] = 0.2 * (dvec @ up) - 0.0
        out_col[k] = lerp(out_col[k], C['GLINT'], np.maximum(glint, glint2 * 0.35))
    lit, _ = paint_lit(out_col, m, tbe * 0.5, extra_ao=0.6)
    gl = (lit.max(1) > 0.9)
    COL[m] = np.where(gl[:, None], out_col, lit)
log('eyes')

# --- barbels: umber root -> khaki -> pale coral-bone tip, faint rings
m = np.flatnonzero(PID == PI['barbel'])
if len(m):
    s = LOC[m, 0]; col = lerp(C['UMB_M'], C['BELLY'], sstep(0.1, 0.75, s)); col = lerp(col, C['COR_L'] * 0.85, sstep(0.7, 1.0, s) * 0.6)
    rings = np.exp(-((frac(s * 13) - 0.5) / 0.12) ** 2) * sstep(0.05, 0.2, s) * sstep(0.95, 0.7, s)
    col = lerp(col, C['UMB_D'], rings * 0.35 + (1 - sstep(0.0, 0.12, s)) * 0.3)
    lit, _ = paint_lit(col, m, -rings * 0.2); top = sstep(0.4, 0.9, NN[m, 2])
    COL[m] = lerp(lit, C['WET'], top * 0.35 * sstep(0.5, 0.65, fbm(P[m], 40, 2, 42)))

# --- gill flaps: outer face = neck skin with a dark free edge + pale lip; inner face = flesh pink catching the glow
m = np.flatnonzero(PID == PI['gillflap'])
if len(m):
    col, tb, gloss, glow, _ = paint_skin(m, focal_boost=0.5); v = LOC[m, 1]
    # which face of the double-sided flap looks INTO the neck (gill chamber) vs out (skin): from the baked normal
    nh_, nt_ = J['neck']['h'], J['neck']['t']; ab_ = nt_ - nh_; t_ = np.clip(((P[m] - nh_) @ ab_) / (ab_ @ ab_), 0, 1.3)
    radv = nrm(P[m] - (nh_ + t_[:, None] * ab_)); inner = (NN[m] * radv).sum(1) < -0.05
    col = lerp(col, C['UMB_D'] * 0.8, sstep(0.55, 0.9, v) * 0.6); lip = sstep(0.88, 0.97, v)
    col = lerp(col, C['BELLY'] * 0.9, lip * 0.35); tb += -sstep(0.5, 0.85, v) * 0.12 + lip * 0.28
    col = np.where(inner[:, None], lerp(lerp(C['COR_D'], C['GILL_DEEP'], sstep(0.0, 0.35, v)), hexc('#22110f'), sstep(0.35, 0.9, v)), col)
    lit, _ = paint_lit(col, m, tb); lit = lerp(lit, C['COR'] * 0.9, np.where(inner, 0.22, 0.05) * glow * sstep(0.2, 0.9, v))
    COL[m] = lerp(lit, C['WET'], gloss * 0.4)

# --- gill filaments (coral accent): 13 lamellae per frill, wine-dark gaps, deep root -> coral -> pale glowing tips
m = np.flatnonzero(PID == PI['gill'])
if len(m):
    u, v = LOC[m, 0], LOC[m, 1]
    ph = u * 13 + 0.18 * np.sin(v * 3.1 + u * 7); lam = 1 - np.abs(frac(ph) - 0.5) * 2
    body = sstep(0.18, 0.5, lam) * sstep(1.0, 0.86, v + 0.12 * (1 - lam))
    col = lerp(hexc('#1e0e0c'), C['GILL_DEEP'], sstep(0.05, 0.5, v)); col = lerp(col, C['COR'], sstep(0.62, 0.9, v) * lam ** 0.5)
    col = lerp(hexc('#24100e'), col, body)
    lit, _ = paint_lit(col, m, 0.25 * (lam - 0.5), extra_ao=0.5)
    COL[m] = lerp(lit, col * 1.05, 0.6 * sstep(0.35, 0.9, v))   # the tips glow: barely darkened by the painted light
# --- scutes: bone-umber osteoderms, lit keel ridge, mossy bases, chipped tips, growth striae
m = np.flatnonzero(PID == PI['scute'])
if len(m):
    u, v, sid = LOC[m, 0], LOC[m, 1], LOC[m, 2]; rnd = frac(np.sin(sid * 12.9898) * 43758.5453)
    rr = np.sqrt(((u - 0.5) * 2) ** 2 + ((v - 0.5) * 2) ** 2); ridge = 1 - np.abs(v - 0.5) * 2
    col = lerp(C['UMB_D'], C['UMB_L'], sstep(0.2, 0.9, ridge) * 0.75 + 0.2 * rnd)
    col = lerp(col, C['BONE_D'], sstep(0.8, 0.97, ridge) * 0.55)
    stri = 0.5 + 0.5 * np.cos((v - 0.5) * 2 * np.pi * 7 + np.sin(u * 7) * 0.5)
    col = col * (0.9 + 0.12 * stri[:, None])
    moss = sstep(0.55, 0.95, rr) * (0.5 + 0.5 * sstep(0.4, 0.7, fbm(P[m], 30, 2, 43)))
    col = lerp(col, C['OLV_D'], moss * 0.8)
    tip = sstep(0.82, 0.97, ridge) * sstep(0.35, 0.05, np.abs(u - 0.42)) * (rnd > 0.35)
    col = lerp(col, C['BONE_D'], tip * 0.45)
    keel_l = sstep(0.75, 0.95, ridge) * sstep(0.2, 0.8, NN[m, 2])
    lit, _ = paint_lit(col, m, 0.35 * keel_l - 0.25 * sstep(0.7, 1.0, rr) + 0.1 * (stri - 0.5))
    lp = (ld_c := CRUST[m] if False else 0)
    COL[m] = lerp(lit, C['WET'], sstep(0.6, 0.95, NN[m, 2]) * keel_l * 0.35)

# --- torn sail: bony segmented rays (lit on the upward-facing side), mottled membrane going warm and translucent toward the
#     frayed edge, veins, spots, torn notches, and a length of grandma's net snagged over a few rays
m = np.flatnonzero(PID == PI['sail'])
if len(m):
    SR = json.load(open(KJ + 'out/sail_rays.json')); f_r = np.array(SR['f_r'], np.float32); brk = np.array(SR['broken'], bool)
    fk = np.array(SR['fcol'], np.float32); hk = np.array(SR['hcol'], np.float32)
    f, v = LOC[m, 0], LOC[m, 1]; p = P[m]
    Vs = OBJ['sail'][1]; nb = len(Vs) // 4; base_pts = Vs[0:2 * nb:2]
    arc = np.r_[0, np.cumsum(np.linalg.norm(np.diff(base_pts, axis=0), axis=1))].astype(np.float32)
    um = np.interp(f, fk, arc).astype(np.float32); ym = (v * np.interp(f, fk, hk)).astype(np.float32)
    j = np.clip(np.searchsorted(f_r, f) - 1, 0, len(f_r) - 2); gl = f_r[j + 1] - f_r[j]
    x = np.clip((f - f_r[j]) / gl, 0, 1); outside = (f < f_r[0]) | (f > f_r[-1])
    wr = 0.11 - 0.05 * v
    rayL = 1 - sstep(wr * 0.7, wr, x); rayR = 1 - sstep(wr * 0.7, wr, 1 - x)
    ray = np.clip(np.maximum(rayL, rayR) * (~outside), 0, 1)
    onR = rayR > rayL; side_lit = np.where(onR, 1.0, -1.0); across = np.clip(np.where(onR, 1 - x, x) / wr, 0, 1)
    rid_ray = np.where(onR, j + 1, j); brk_t = brk[rid_ray] & (v > 0.86)
    seg = frac(ym / 0.034 + frac(rid_ray * 0.618)); joint = (1 - sstep(0.0, 0.12, np.minimum(seg, 1 - seg))) * ray
    w1 = fbm(p, 6, 2, 44)
    mem = lerp(C['UMB_D'], C['UMB_M'], 0.35 + 0.4 * w1); mem = lerp(mem, C['OLV'], sstep(0.55, 0.7, fbm(p, 4, 2, 49)) * 0.35)
    mem = lerp(mem, C['MEM_L'], sstep(0.30, 0.95, v) * 0.65)
    thin = np.sin(np.pi * x) * sstep(0.35, 0.9, v); mem = lerp(mem, C['BELLY'], thin * 0.18)
    edge = sstep(0.90, 0.985, v); mem = lerp(mem, C['MEM_EDGE'], edge * 0.55); mem = lerp(mem, C['COR_SKIN'], edge * 0.18)
    vein = (np.exp(-((x - 0.34) / 0.035) ** 2) + np.exp(-((x - 0.67) / 0.035) ** 2)) * sstep(0.2, 0.5, v) * (1 - ray)
    mem = lerp(mem, C['UMB_D'], vein * 0.22)
    f1s, _, rids, _ = vor(p, 0.055, 51); spot = (1 - sstep(0.008 + 0.008 * rids, 0.018 + 0.010 * rids, f1s)) * (rids > 0.7) * sstep(0.15, 0.4, v)
    mem = lerp(mem, C['BLOTCH'], spot * 0.30)
    rcol = lerp(C['UMB_M'], C['BONE_D'], 0.3 + 0.5 * sstep(0.2, 0.9, v)); rcol = lerp(rcol, C['UMB_D'], (1 - sstep(0.05, 0.25, v)) * 0.6)
    rcol = lerp(rcol, C['UMB_D'] * 0.8, joint * 0.3); rcol = lerp(rcol, C['HORN'], brk_t * 0.7)
    col = lerp(mem, rcol, ray)
    tears = {int(k): vv for k, vv in SR['tears'].items()}; tgap = np.isin(j, list(tears.keys()))
    fray = tgap * sstep(0.86, 0.97, v) * (1 - ray); nick = fray * sstep(0.6, 0.75, fbm(p, 60, 2, 52))
    col = lerp(col, C['MEM_EDGE'] * 1.1, fray * 0.35); col = lerp(col, C['UMB_D'] * 0.6, nick * 0.7)
    # net: diamond mesh sagging over ~0.45 m of sail, knots, torn ragged border, soft shadow on the membrane
    um0 = float(np.interp(0.54, fk, arc)); du = (um - um0) / 0.24
    yn = ym + 0.05 * du ** 2
    nm = sstep(1.0, 0.8, np.sqrt(du ** 2 + ((ym - 0.15) / 0.12) ** 2) + (fbm(p, 9, 2, 53) - 0.5) * 0.5)
    def lat(a, b):
        da = np.abs(frac((a + b) / 0.045 + 0.5) - 0.5) * 0.045; db = np.abs(frac((a - b) / 0.045 + 0.5) - 0.5) * 0.045
        return da, db
    da, db = lat(um, yn); cord = (1 - sstep(0.0013, 0.0022, np.minimum(da, db))) * nm
    knot = (1 - sstep(0.0025, 0.0038, np.sqrt(da ** 2 + db ** 2))) * nm
    sa, sb = lat(um - 0.004, yn + 0.004); shad = (1 - sstep(0.0016, 0.0032, np.minimum(sa, sb))) * nm * (1 - cord)
    col = lerp(col, col * 0.55, shad * 0.6)
    ncol = lerp(C['NET'], C['NET_D'], sstep(0.45, 0.75, fbm(p, 40, 2, 54))); col = lerp(col, ncol, np.clip(cord + knot, 0, 1))
    tbs = ray * (0.15 + 0.35 * side_lit * across) - 0.22 * (1 - sstep(wr, wr * 2.2, x)) * (1 - ray) + 0.10 * thin - 0.2 * spot - 0.15 * vein
    tbs = tbs * (1 - cord) + cord * 0.25 + knot * 0.1 - shad * 0.2
    lit, _ = paint_lit(col, m, tbs, extra_ao=0.7)
    lit = lerp(lit, col * 1.04, 0.35 * sstep(0.45, 0.95, v) * (1 - ray) * (1 - cord))   # translucent upper membrane
    COL[m] = lit

# --- lobe fins on the arms: skin at the root -> warm translucent membrane with rays -> pale coral-tinged edge
m = np.flatnonzero(PID == PI['fin'])
if len(m):
    u, v = LOC[m, 0], LOC[m, 1]; p = P[m]
    xr = frac(u * 9 + 0.12 * v); dray = np.minimum(xr, 1 - xr); ray = (1 - sstep(0.07, 0.12, dray)) * sstep(0.08, 0.25, v)
    mem = lerp(C['UMB_D'], C['UMB_M'], 0.4 + 0.3 * fbm(p, 9, 2, 57)); mem = lerp(mem, C['MEM_L'], sstep(0.20, 0.95, v) * 0.8)
    mem = lerp(mem, C['MEM_EDGE'], sstep(0.82, 0.97, v) * 0.55); mem = lerp(mem, C['COR_SKIN'], sstep(0.88, 0.99, v) * 0.22)
    f1s, _, rids, _ = vor(p, 0.03, 58); spot = (1 - sstep(0.006, 0.009, f1s)) * (rids > 0.5) * sstep(0.2, 0.5, v)
    mem = lerp(mem, C['BLOTCH'], spot * 0.4)
    col = lerp(mem, lerp(C['BONE_D'], C['UMB_M'], 0.4), ray * 0.75)
    tb = ray * np.where(xr < 0.5, 0.28, -0.18) + 0.08 * np.sin(np.pi * xr) - 0.15 * spot
    lit, _ = paint_lit(col, m, tb, extra_ao=0.7); lit = lerp(lit, col * 1.04, 0.3 * sstep(0.4, 0.95, v) * (1 - ray))
    COL[m] = lit

# --- rope: weathered hemp, 3-strand lay, algae, lighter on top
m = np.flatnonzero(PID == PI['rope'])
if len(m):
    Vr = OBJ['rope'][1]; nring = (len(Vr) - 2) // 5; cen = Vr[:nring * 5].reshape(nring, 5, 3).mean(1)
    tt = np.linspace(0, 1, 6, endpoint=False)[:, None]
    dens = np.concatenate([cen[i] + (cen[i + 1] - cen[i]) * tt for i in range(nring - 1)] + [cen[-1:]]).astype(np.float32)
    sL = np.r_[0, np.cumsum(np.linalg.norm(np.diff(dens, axis=0), axis=1))].astype(np.float32)
    Tg = nrm(np.gradient(dens, axis=0)); Nr = nrm(np.cross(Tg, np.array([0, 0, 1], np.float32))); Br = np.cross(Tg, Nr)
    dd, ii = cKDTree(dens).query(P[m], k=1, workers=4); r = P[m] - dens[ii]
    ang = np.arctan2((r * Br[ii]).sum(1), (r * Nr[ii]).sum(1))
    ph = frac(3 * ang / (2 * np.pi) + sL[ii] / 0.016); strand = np.abs(ph - 0.5) * 2
    col = lerp(C['ROPE'], C['ROPE_D'], sstep(0.55, 0.95, strand)); col = col * (0.9 + 0.15 * fbm(P[m], 120, 2, 47)[:, None])
    alg = sstep(0.5, 0.75, fbm(P[m], 6, 3, 48)) * 0.75; col = lerp(col, C['OLV_D'] * 1.1, alg)
    lit, _ = paint_lit(col, m, -0.45 * sstep(0.6, 0.95, strand) + 0.2 * sstep(0.45, 0.1, strand))
    COL[m] = lit

# --- eel traps: woven withies over stakes, weathered grey, mud at the mouth
m = np.flatnonzero(PID == PI['trap'])
if len(m):
    out_col = np.zeros((len(m), 3), np.float32); out_tb = np.zeros(len(m), np.float32)
    tnames = sorted(k for k in OBJ if k.startswith('trap')); tcen = np.array([OBJ[k][1].mean(0) for k in tnames], np.float32)
    tid = np.argmin(np.linalg.norm(P[m][:, None, :] - tcen[None], axis=2), 1)
    for k in np.unique(tid):
        kk = tid == k; Vt = OBJ[tnames[k]][1]; rings = Vt.reshape(-1, 10, 3).mean(1); O = rings[0]; ax = nrm(rings[-1] - rings[0])
        u_ = nrm(np.cross(ax, [1.0, 0, 0])); v_ = np.cross(ax, u_)
        q = P[m][kk] - O; th = np.arctan2(q @ v_, q @ u_); j = LOC[m][kk, 0]
        st = frac(th / (2 * np.pi) * 16); stake = np.abs(st - 0.5) * 2 < 0.36
        wv = j * 15; row = np.floor(wv); fw_ = frac(wv); col_i = np.floor(th / (2 * np.pi) * 16)
        weaver_band = np.abs(fw_ - 0.5) * 2 < 0.78
        over = ((row + col_i) % 2 == 0)
        show_weaver = weaver_band & (over | ~stake)
        gap = ~weaver_band & ~stake
        prof_w = 1 - (np.abs(fw_ - 0.5) * 2 / 0.78) ** 2; prof_s = 1 - (np.abs(st - 0.5) * 2 / 0.36) ** 2
        base = lerp(C['WILLOW'], C['WILLOW_G'], sstep(0.35, 0.7, fbm(P[m][kk], 20, 2, 49 + k)))
        c = np.where(show_weaver[:, None], base, base * 0.82); c = np.where(gap[:, None], C['GAP'], c)
        rimb = sstep(0.84, 0.88, j) * sstep(0.97, 0.93, j); c = lerp(c, C['WILLOW'] * 1.08, rimb)
        c = lerp(c, C['WETMUD'], sstep(0.82, 1.0, j) * 0.5 * fbm(P[m][kk], 25, 2, 50 + k))
        c = lerp(c, C['OLV_D'], sstep(0.62, 0.8, fbm(P[m][kk], 18, 2, 51 + k)) * 0.5)
        out_col[kk] = c; out_tb[kk] = np.where(show_weaver, 0.35 * prof_w - 0.15, np.where(stake, 0.3 * prof_s - 0.2, -0.6))
    lit, _ = paint_lit(out_col, m, out_tb); COL[m] = lit

# --- floats: faded coral-red paint, chipped to cork, grandma's bone band
m = np.flatnonzero(PID == PI['float'])
if len(m):
    j = LOC[m, 0]; ch = sstep(0.55, 0.62, fbm(P[m], 90, 3, 52))
    col = lerp(C['FLOAT'], C['CORK'], ch); band = sstep(0.40, 0.44, j) * sstep(0.60, 0.56, j); col = lerp(col, C['BONE_M'], band * 0.9 * (1 - ch * 0.6))
    col = lerp(col, C['OLV_D'], sstep(0.62, 0.8, fbm(P[m], 30, 2, 53)) * 0.6)
    lit, _ = paint_lit(col, m, -0.2 * ch); COL[m] = lerp(lit, C['WET'], sstep(0.55, 0.9, NN[m, 2]) * 0.3 * (1 - ch))

# --- grass: painted blades on the cards (alpha), olive roots -> straw tips
m = np.flatnonzero(PID == PI['grass'])
if len(m):
    u, v, gid = LOC[m, 0], LOC[m, 1], LOC[m, 2]
    rng = np.random.default_rng(60); cov_ = np.zeros(len(m), np.float32); tip = np.zeros(len(m), np.float32); shadeb = np.zeros(len(m), np.float32)
    for b in range(11):
        u0 = rng.uniform(0.12, 0.88, 64); hgt = rng.uniform(0.55, 1.0, 64); lean = rng.uniform(-0.35, 0.35, 64); wid = rng.uniform(0.035, 0.065, 64)
        gi = np.rint(gid).astype(int) % 64; cardk = np.floor(u * 0) ; seedo = (gi * 7 + b) % 64
        cxb = u0[seedo] + lean[seedo] * (v / hgt[seedo]) ** 2; hw = np.maximum(wid[seedo] * (1 - np.clip(v / hgt[seedo], 0, 1)) ** 0.9, 1e-4)
        inside = sstep(hw, hw * 0.6, np.abs(u - cxb)) * (v < hgt[seedo])
        nb = inside > cov_; tip = np.where(nb, v / hgt[seedo], tip); shadeb = np.where(nb, np.sign(u - cxb) * 0.5 + (b % 3 - 1) * 0.15, shadeb); cov_ = np.maximum(cov_, inside)
    col = lerp(C['GRASS_D'], C['GRASS'], sstep(0.0, 0.45, tip)); col = lerp(col, C['STRAW'], sstep(0.55, 1.0, tip) * 0.85)
    col = shade(col, np.clip(0.25 * shadeb + 0.4 * (tip - 0.5), -1, 1).astype(np.float32))
    COL[m] = col; ALPHA[m] = cov_

# --- teeth: bone, stained at the gum, pale tips
m = np.flatnonzero(PID == PI['tooth'])
if len(m):
    a = AO[m]; col = lerp(C['BONE_D'], C['BONE'], sstep(0.45, 0.95, a)); lit, _ = paint_lit(col, m, 0.2 * np.clip(CV[m], 0, 1), extra_ao=0.4)
    COL[m] = lit
# --- mouth: mauve-red gums / tongue, deep inside, wet highlights
m = np.flatnonzero(PID == PI['mouth'])
if len(m):
    col = lerp(C['MOUTH_D'], C['MOUTH'], sstep(0.25, 0.9, AO[m]))
    lit, _ = paint_lit(col, m, 0.0, extra_ao=0.5); hi = sstep(0.55, 0.9, NN[m, 2]) * sstep(0.66, 0.74, fbm(P[m], 45, 2, 55)) * sstep(0.5, 0.8, AO[m])
    COL[m] = lerp(lit, C['MOUTH_L'], hi * 0.45)
# --- claws: dark horn, paler worn tips, mud on the toes
m = np.flatnonzero(PID == PI['claw'])
if len(m):
    col = lerp(C['HORN'], C['BONE_M'] * 0.9, sstep(0.3, 1.4, CV[m])); hz = P[m, 2] - ZG
    col = lerp(col, C['CR_M'], sstep(0.25, 0.1, hz) * sstep(0.45, 0.6, fbm(P[m], 30, 2, 56)))
    lit, _ = paint_lit(col, m, 0.1); COL[m] = lit
log('parts done')

# =================================================================== finish: brush grain, value clamps, fill, downsample
grain = (fbm(P, 55, 2, 70) - 0.5) * 0.05; COL *= (1 + grain)[:, None]
COL = np.clip(COL, 0.045, 0.975)
white = (COL.min(1) > 0.88).mean(); log('white area', round(float(white) * 100, 2), '%')
img = np.zeros((RES * RES, 4), np.float32); img[I, :3] = COL; img[I, 3] = ALPHA
img = img.reshape(RES, RES, 4); m0 = reg.astype(np.float32)
# push-pull fill of the empty texture area so mips do not bleed black
acc = [(img * m0[..., None], m0)]
while acc[-1][1].shape[0] > 8:
    a, w = acc[-1]; a2 = cv2.resize(a, (a.shape[1] // 2, a.shape[0] // 2), interpolation=cv2.INTER_AREA); w2 = cv2.resize(w, (w.shape[1] // 2, w.shape[0] // 2), interpolation=cv2.INTER_AREA)
    acc.append((a2, w2))
fill = acc[-1][0] / np.maximum(acc[-1][1][..., None], 1e-6)
for a, w in acc[-2::-1]:
    up_ = cv2.resize(fill, (a.shape[1], a.shape[0]), interpolation=cv2.INTER_LINEAR)
    fill = np.where(w[..., None] > 0.999, a / np.maximum(w[..., None], 1e-6), a + up_ * (1 - w[..., None]))
def kuwahara(img, r):
    """classic 4-quadrant Kuwahara on an RGB float image (box sums via cv2.boxFilter): painterly flat patches, edges kept"""
    k = r + 1; lum = img @ np.array([0.3, 0.59, 0.11], np.float32)
    mean = cv2.boxFilter(img, -1, (k, k), normalize=True, borderType=cv2.BORDER_REFLECT)
    m2 = cv2.boxFilter(lum * lum, -1, (k, k), normalize=True, borderType=cv2.BORDER_REFLECT)
    m1 = cv2.boxFilter(lum, -1, (k, k), normalize=True, borderType=cv2.BORDER_REFLECT); var = m2 - m1 * m1
    best = None; bv = None
    for dy, dx in ((-r, -r), (-r, 0), (0, -r), (0, 0)):
        sh = lambda a: np.roll(np.roll(a, -dy - r // 2, 0), -dx - r // 2, 1)
        v = sh(var); mm = sh(mean)
        if best is None: best, bv = mm.copy(), v.copy()
        else: sel = v < bv; best[sel] = mm[sel]; bv[sel] = v[sel]
    return best
grass_bg = np.zeros((RES, RES), bool)
out = np.where(m0[..., None] > 0, img, fill)
kr = max(2, RES // 1024)                                   # 2 px at 2K, 4 px at 4K
kw = kuwahara(out[..., :3].copy(), kr)
pmask = np.zeros(RES * RES, np.float32); pmask[I] = np.isin(PID, [PI['skin'], PI['turret'], PI['gillflap'], PI['sail'], PI['scute'], PI['fin']]).astype(np.float32)
pmask = cv2.GaussianBlur(pmask.reshape(RES, RES), (0, 0), 1.0)[..., None]
out[..., :3] = out[..., :3] * (1 - 0.65 * pmask) + kw * (0.65 * pmask)
out[..., 3] = np.where(m0 > 0, img[..., 3], 1.0)
o8 = (np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8)
cv2.imwrite(OUT, cv2.cvtColor(o8, cv2.COLOR_RGBA2BGRA))
if RES == 4096:
    o2 = cv2.resize(out, (2048, 2048), interpolation=cv2.INTER_AREA)
    cv2.imwrite(OUT.replace('.png', '_2k.png'), cv2.cvtColor((np.clip(o2, 0, 1) * 255 + 0.5).astype(np.uint8), cv2.COLOR_RGBA2BGRA))
log('saved', OUT)
