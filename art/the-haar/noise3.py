# vectorized 3D value noise, fbm and voronoi (f1, f2) for painting on world positions
import numpy as np

M = np.int64(0xFFFFFFFF)


def _h(ix, iy, iz, seed=0, k=0):
    h = (ix * np.int64(73856093)) ^ (iy * np.int64(19349663)) ^ (iz * np.int64(83492791)) ^ np.int64(seed * 2654435761 + k * 97531)
    h = h & M
    h = ((h ^ (h >> 13)) * np.int64(1274126177)) & M
    h = h ^ (h >> 16)
    return (h & 0xFFFFFF).astype(np.float32) / np.float32(0xFFFFFF)


def vnoise(p, seed=0):
    """p (n,3) -> (n,) in [0,1]"""
    i = np.floor(p).astype(np.int64); f = (p - i).astype(np.float32); u = f * f * (3 - 2 * f)
    out = np.zeros(len(p), np.float32)
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (u[:, 0] if dx else 1 - u[:, 0]) * (u[:, 1] if dy else 1 - u[:, 1]) * (u[:, 2] if dz else 1 - u[:, 2])
                out += w * _h(i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz, seed)
    return out


def fbm(p, octaves=4, seed=0, lac=2.03, gain=0.5):
    a, s, out, norm = 1.0, 1.0, np.zeros(len(p), np.float32), 0.0
    for o in range(octaves):
        out += a * vnoise(p * s + o * 17.31, seed + o); norm += a; a *= gain; s *= lac
    return out / norm


def voronoi(p, seed=0, jitter=0.85):
    """returns f1, f2 distances and the id hash of the nearest cell"""
    i = np.floor(p).astype(np.int64)
    f1 = np.full(len(p), 9.0, np.float32); f2 = np.full(len(p), 9.0, np.float32); cid = np.zeros(len(p), np.float32)
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                cx, cy, cz = i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz
                q = np.stack([cx + 0.5 + jitter * (_h(cx, cy, cz, seed, 1) - 0.5),
                              cy + 0.5 + jitter * (_h(cx, cy, cz, seed, 2) - 0.5),
                              cz + 0.5 + jitter * (_h(cx, cy, cz, seed, 3) - 0.5)], 1)
                d = np.linalg.norm(p - q, axis=1).astype(np.float32)
                nid = _h(cx, cy, cz, seed, 4)
                closer = d < f1
                f2 = np.where(closer, f1, np.minimum(f2, d)); cid = np.where(closer, nid, cid); f1 = np.where(closer, d, f1)
    return f1, f2, cid
