# tiny numpy orthographic rasterizer for planning views (flat-shaded, z-buffer), with a metric grid
import numpy as np
from PIL import Image, ImageDraw, ImageFont
def render(V, F, view='side', px=200, lo=None, hi=None, col=None, light=(0.4, -0.5, 0.75)):
    # view axes: (right, up, toward-viewer)
    if isinstance(view, tuple):
        yaw, pitch = np.radians(view[0]), np.radians(view[1])
        f = np.array([np.sin(yaw) * np.cos(pitch), -np.cos(yaw) * np.cos(pitch), np.sin(pitch)])   # toward viewer
        r = np.cross([0, 0, 1], f); r /= np.linalg.norm(r); u = np.cross(f, r)
        ax = (r, u, f)
    else: ax = {'side': ([0, -1, 0], [0, 0, 1], [1, 0, 0]),      # seen from +x, head (-y) on the right
          'front': ([1, 0, 0], [0, 0, 1], [0, -1, 0]),     # seen from -y (head side)
          'top': ([1, 0, 0], [0, -1, 0], [0, 0, 1]),
          'back': ([-1, 0, 0], [0, 0, 1], [0, 1, 0]),
          'side_l': ([0, 1, 0], [0, 0, 1], [-1, 0, 0])}[view]
    R = np.array(ax, np.float32)
    if isinstance(view, tuple): pass
    P = V @ R.T
    if lo is None: lo = P.min(0) - 0.05
    if hi is None: hi = P.max(0) + 0.05
    W = int((hi[0] - lo[0]) * px); H = int((hi[1] - lo[1]) * px)
    img = np.ones((H, W, 3), np.float32) * 0.13; zb = np.full((H, W), -1e9, np.float32)
    T = P[F]; n = np.cross(V[F][:, 1] - V[F][:, 0], V[F][:, 2] - V[F][:, 0]); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    L = (0.45 * R[0] + 0.55 * R[1] + 0.7 * R[2]).astype(np.float32); L /= np.linalg.norm(L)
    sh = np.clip(n @ L, 0, 1) * 0.75 + 0.2
    xs = (T[..., 0] - lo[0]) * px; ys = (hi[1] - T[..., 1]) * px; zs = T[..., 2]
    for i in range(len(F)):
        x0, x1 = int(max(xs[i].min(), 0)), int(min(xs[i].max() + 1, W)); y0, y1 = int(max(ys[i].min(), 0)), int(min(ys[i].max() + 1, H))
        if x0 >= x1 or y0 >= y1: continue
        gx, gy = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5)
        (ax_, bx, cx), (ay, by, cy) = xs[i], ys[i]
        d = (by - cy) * (ax_ - cx) + (cx - bx) * (ay - cy)
        if abs(d) < 1e-12: continue
        w0 = ((by - cy) * (gx - cx) + (cx - bx) * (gy - cy)) / d; w1 = ((cy - ay) * (gx - cx) + (ax_ - cx) * (gy - cy)) / d; w2 = 1 - w0 - w1
        m = (w0 >= -1e-6) & (w1 >= -1e-6) & (w2 >= -1e-6)
        z = w0 * zs[i][0] + w1 * zs[i][1] + w2 * zs[i][2]
        sub = zb[y0:y1, x0:x1]; upd = m & (z > sub)
        sub[upd] = z[upd]
        c = (col[i] if col is not None else np.array([0.75, 0.72, 0.68])) * sh[i]
        img[y0:y1, x0:x1][upd] = c
    im = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)); d = ImageDraw.Draw(im)
    for g in np.arange(np.ceil(lo[0] * 4) / 4, hi[0], 0.25):
        x = (g - lo[0]) * px; d.line([(x, 0), (x, H)], fill=(60, 60, 70) if abs(g * 2 - round(g * 2)) > 1e-3 else (90, 90, 110)); d.text((x + 2, 2), f'{g:.2f}', fill=(150, 150, 170))
    for g in np.arange(np.ceil(lo[1] * 4) / 4, hi[1], 0.25):
        y = (hi[1] - g) * px; d.line([(0, y), (W, y)], fill=(60, 60, 70) if abs(g * 2 - round(g * 2)) > 1e-3 else (90, 90, 110)); d.text((2, y + 2), f'{g:.2f}', fill=(150, 150, 170))
    return im, (R, lo, hi, px)
