import numpy as np
from scipy.sparse import coo_matrix, diags
def adjacency(F, n):
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])
    A = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)).tocsr(); A.data[:] = 1; return A
def laplace_smooth(V, A, it=10, lam=0.5, mask=None, taubin=True):
    deg = np.asarray(A.sum(1)).ravel(); deg[deg == 0] = 1; Dinv = diags(1 / deg)
    M = Dinv @ A; X = V.copy()
    m = np.ones(len(V), bool) if mask is None else mask
    for i in range(it):
        L = M @ X - X; X[m] += lam * L[m]
        if taubin:
            L = M @ X - X; X[m] += -0.53 * L[m]
    return X
def vnormals(V, F):
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); N = np.zeros_like(V)
    for k in range(3): np.add.at(N, F[:, k], n)
    return N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-12)
def grow(mask, A, steps=1):
    m = mask.astype(float)
    for _ in range(steps): m = np.maximum(m, (A @ m > 0).astype(float))
    return m > 0
def smooth_field(f, A, it=5):
    deg = np.asarray(A.sum(1)).ravel(); deg[deg == 0] = 1
    for _ in range(it): f = 0.5 * f + 0.5 * (A @ f) / deg
    return f
