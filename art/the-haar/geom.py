# geometry helpers (numpy only): tubes, revolves, strips, scutes; return (V, F, A) with A = per-vertex local attr (3 floats)
import numpy as np
def nrm(v): v = np.asarray(v, float); return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)
def ptframes(C, up=(0, 0, 1)):
    T = nrm(np.gradient(C, axis=0)); n = np.cross(T[0], up)
    if np.linalg.norm(n) < 1e-6: n = np.cross(T[0], [1, 0, 0])
    n = nrm(n); N = [n]
    for i in range(1, len(C)):
        n = N[-1] - T[i] * (N[-1] @ T[i]); N.append(nrm(n))
    N = np.array(N); Bn = np.cross(T, N); return T, N, Bn
def tube(C, R, nseg=8, cap=True, twist=0.0):
    C = np.asarray(C, float); R = np.broadcast_to(np.asarray(R, float), (len(C),))
    T, N, Bn = ptframes(C); V = []; A = []
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]; s = s / max(s[-1], 1e-9)
    for i in range(len(C)):
        for k in range(nseg):
            a = 2 * np.pi * k / nseg + twist * s[i]
            V.append(C[i] + R[i] * (np.cos(a) * N[i] + np.sin(a) * Bn[i])); A.append((s[i], k / nseg, 0))
    F = []
    for i in range(len(C) - 1):
        for k in range(nseg):
            a, b = i * nseg + k, i * nseg + (k + 1) % nseg; F += [(a, b, b + nseg), (a, b + nseg, a + nseg)]
    V = np.array(V); A = np.array(A, float)
    if cap:
        tip = len(V); V = np.vstack([V, C[-1] + T[-1] * R[-1] * 0.6]); A = np.vstack([A, [1, 0, 0]])
        o = (len(C) - 1) * nseg; F += [(o + k, o + (k + 1) % nseg, tip) for k in range(nseg)]
        base = len(V); V = np.vstack([V, C[0] - T[0] * R[0] * 0.3]); A = np.vstack([A, [0, 0, 0]])
        F += [((k + 1) % nseg, k, base) for k in range(nseg)]
    return V, np.array(F), A
def revolve(O, ax, prof, nseg=16, ref=(1, 0, 0)):
    ax = nrm(ax); u = nrm(np.cross(ax, ref)); v = np.cross(ax, u); V = []; A = []
    for j, (r, h) in enumerate(prof):
        for k in range(nseg):
            a = 2 * np.pi * k / nseg; V.append(O + ax * h + r * (np.cos(a) * u + np.sin(a) * v)); A.append((j / (len(prof) - 1), k / nseg, 0))
    F = []
    for j in range(len(prof) - 1):
        for k in range(nseg):
            a, b = j * nseg + k, j * nseg + (k + 1) % nseg; F += [(a, b, b + nseg), (a, b + nseg, a + nseg)]
    return np.array(V), np.array(F), np.array(A, float)
def sheet(Bs, Ts, thick, side):
    """double-sided membrane between base line Bs and top line Ts (n x 3), thickness along side (n x 3)"""
    n = len(Bs); side = nrm(side); V = []; A = []
    for s_ in (1, -1):
        for i in range(n):
            V.append(Bs[i] + side[i] * thick * 0.5 * s_); A.append((i / (n - 1), 0, s_ * 0.5 + 0.5))
            V.append(Ts[i] + side[i] * thick * 0.15 * s_); A.append((i / (n - 1), 1, s_ * 0.5 + 0.5))
    F = []
    for i in range(n - 1):
        a, b, c, d = 2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1; F += [(a, b, c), (a, c, d)]
        o = 2 * n; a, b, c, d = o + 2 * i, o + 2 * i + 2, o + 2 * i + 3, o + 2 * i + 1; F += [(a, c, b), (a, d, c)]
        F += [(2 * i + 1, 2 * i + 3, o + 2 * i + 3), (2 * i + 1, o + 2 * i + 3, o + 2 * i + 1)]     # top edge closes the sheet
    return np.array(V), np.array(F), np.array(A, float)
def scute(c, nrm_, fwd, size, keel=0.38, aspect=0.72, sink=0.25, grid=4):
    """keeled osteoderm: oval base on the surface, ridge along fwd, peak slightly behind centre"""
    n_ = nrm(nrm_); f = nrm(fwd - n_ * (fwd @ n_)); s = np.cross(n_, f); V = []; A = []
    g = grid
    for i in range(g + 1):
        for j in range(g + 1):
            u = -1 + 2 * i / g; v = -1 + 2 * j / g
            r = max(abs(u), abs(v)); ang = np.arctan2(v, u); rr = np.hypot(u, v)
            # squircle -> oval
            k = r / max(rr, 1e-9) if rr > 1e-9 else 0; uu, vv = u * k, v * k
            h = keel * max(0, 1 - abs(vv) ** 1.4) * max(0, 1 - ((uu + 0.15) / 1.15) ** 2) ** 0.7 - sink * (r ** 3)
            V.append(c + f * uu * size * 0.5 + s * vv * size * 0.5 * aspect + n_ * h * size); A.append((uu * 0.5 + 0.5, vv * 0.5 + 0.5, h))
    F = []
    for i in range(g):
        for j in range(g):
            a = i * (g + 1) + j; b = a + 1; cc = a + g + 2; d = a + g + 1; F += [(a, d, cc), (a, cc, b)]
    return np.array(V), np.array(F), np.array(A, float)
