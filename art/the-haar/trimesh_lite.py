# minimal ray caster (Moller-Trumbore over candidate triangles from a KD grid of centroids)
import numpy as np
from scipy.spatial import cKDTree
class Caster:
    def __init__(self, V, F):
        self.V = np.asarray(V, float); self.F = np.asarray(F, int)
        self.A = self.V[self.F[:, 0]]; self.E1 = self.V[self.F[:, 1]] - self.A; self.E2 = self.V[self.F[:, 2]] - self.A
    def cast(self, o, d, tmax=10.0):
        o = np.asarray(o, float); d = np.asarray(d, float); d = d / np.linalg.norm(d)
        p = np.cross(d, self.E2); det = (self.E1 * p).sum(1); ok = np.abs(det) > 1e-12
        inv = np.where(ok, 1 / np.where(ok, det, 1), 0); s = o - self.A
        u = (s * p).sum(1) * inv; q = np.cross(s, self.E1); v = (q * d).sum(1) * inv; t = (q * self.E2).sum(1) * inv
        hit = ok & (u >= 0) & (v >= 0) & (u + v <= 1) & (t > 1e-6) & (t < tmax)
        if not hit.any(): return None
        i = np.where(hit)[0][np.argmin(t[hit])]; self.last_n = np.cross(self.E1[i], self.E2[i]); self.last_n /= np.linalg.norm(self.last_n) + 1e-12
        if self.last_n @ d > 0: self.last_n = -self.last_n
        return o + d * t[i]
