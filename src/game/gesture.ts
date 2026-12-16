// [play27] The magic-ink recogniser: a $1 unistroke recogniser (Wobbrock, Wilson & Li, 2007) with a few safeguards.
// A stroke is resampled to 64 evenly spaced points, turned so its first point sits at angle 0 from the centroid (so a
// circle started anywhere, or a star started at any of its points, lines up), scaled into a square (uniformly when the
// stroke is nearly a line) and centred; then it is compared with every template at the best small extra turn (a
// golden-section search over +-45 degrees). Templates are drawn here from parametric shapes, each in both directions,
// mirrored, and in a few variants (a spiral of 1.5 to 2.5 turns, a zigzag of 3 to 6 strokes, a lightning bolt...).
//   recognise(points, allow?)  -> { shape, score, best }  (shape is null when nothing matched well enough)
//   shapePath(shape)           -> the shape's own drawing, in a unit box (for the rune glyphs on the tokens and cards)
// Pure and DOM-free: unit-tested in gesture.test.ts.

export type Shape = 'circle' | 'star' | 'heart' | 'spiral' | 'zigzag' | 'triangle' | 'infinity' | 'check';
export const SHAPES: Shape[] = ['circle', 'star', 'heart', 'spiral', 'zigzag', 'triangle', 'infinity', 'check'];
export interface Pt { x: number; y: number }
export interface Match {
  /** the recognised shape, or null when the stroke matched nothing well enough */
  shape: Shape | null;
  /** 0..1 how well it matched the best template */
  score: number;
  /** the closest shape, even when it was not close enough */
  best: Shape | null;
}

const N = 64;
const SIZE = 250;
const HALF_DIAG = 0.5 * Math.sqrt(2 * SIZE * SIZE);
const RANGE = (45 * Math.PI) / 180;
const PREC = (2 * Math.PI) / 180;
const PHI = 0.5 * (-1 + Math.sqrt(5));
/** the score a stroke needs to count as a shape */
export const MIN_SCORE = 0.8;
/** and how far ahead of the next-best different shape it must be, when both are close */
const MARGIN = 0.012;

// ------------------------------------------------------------------ geometry

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
export function pathLength(p: Pt[]): number { let d = 0; for (let i = 1; i < p.length; i++) d += dist(p[i - 1], p[i]); return d; }
function centroid(p: Pt[]): Pt { let x = 0, y = 0; for (const q of p) { x += q.x; y += q.y; } return { x: x / p.length, y: y / p.length }; }
export function bounds(p: Pt[]) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const q of p) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** `n` points evenly spaced along the stroke. */
export function resample(pts: Pt[], n = N): Pt[] {
  const src = pts.map((p) => ({ x: p.x, y: p.y }));
  const I = pathLength(src) / (n - 1);
  const out: Pt[] = [{ ...src[0] }];
  if (!(I > 0)) { while (out.length < n) out.push({ ...src[0] }); return out; }
  let D = 0;
  for (let i = 1; i < src.length; i++) {
    const d = dist(src[i - 1], src[i]);
    if (D + d >= I && d > 0) {
      const t = (I - D) / d, q = { x: src[i - 1].x + t * (src[i].x - src[i - 1].x), y: src[i - 1].y + t * (src[i].y - src[i - 1].y) };
      out.push(q);
      src.splice(i, 0, q);
      D = 0;
    } else D += d;
  }
  while (out.length < n) out.push({ ...src[src.length - 1] });
  return out.slice(0, n);
}
function rotateBy(p: Pt[], a: number): Pt[] {
  const c = centroid(p), cs = Math.cos(a), sn = Math.sin(a);
  return p.map((q) => ({ x: (q.x - c.x) * cs - (q.y - c.y) * sn + c.x, y: (q.x - c.x) * sn + (q.y - c.y) * cs + c.y }));
}
function scaleTo(p: Pt[], size = SIZE): Pt[] {
  const b = bounds(p), w = Math.max(b.w, 1e-6), h = Math.max(b.h, 1e-6);
  // a stroke that is nearly a line is scaled uniformly (stretching its thin side would only magnify the wobble)
  const thin = Math.min(w, h) / Math.max(w, h) < 0.3;
  const sx = thin ? size / Math.max(w, h) : size / w, sy = thin ? size / Math.max(w, h) : size / h;
  return p.map((q) => ({ x: q.x * sx, y: q.y * sy }));
}
function translateToOrigin(p: Pt[]): Pt[] { const c = centroid(p); return p.map((q) => ({ x: q.x - c.x, y: q.y - c.y })); }
function normalise(pts: Pt[]): Pt[] {
  let p = resample(pts);
  const c = centroid(p);
  p = rotateBy(p, -Math.atan2(c.y - p[0].y, c.x - p[0].x));
  return translateToOrigin(scaleTo(p));
}
function pathDistance(a: Pt[], b: Pt[]): number { let d = 0; for (let i = 0; i < a.length; i++) d += dist(a[i], b[i]); return d / a.length; }
function distanceAtAngle(p: Pt[], t: Pt[], a: number) { return pathDistance(rotateBy(p, a), t); }
function distanceAtBestAngle(p: Pt[], t: Pt[]): number {
  let a = -RANGE, b = RANGE;
  let x1 = PHI * a + (1 - PHI) * b, f1 = distanceAtAngle(p, t, x1);
  let x2 = (1 - PHI) * a + PHI * b, f2 = distanceAtAngle(p, t, x2);
  while (Math.abs(b - a) > PREC) {
    if (f1 < f2) { b = x2; x2 = x1; f2 = f1; x1 = PHI * a + (1 - PHI) * b; f1 = distanceAtAngle(p, t, x1); }
    else { a = x1; x1 = x2; f1 = f2; x2 = (1 - PHI) * a + PHI * b; f2 = distanceAtAngle(p, t, x2); }
  }
  return Math.min(f1, f2);
}

// ------------------------------------------------------------------ the shapes

const P = (x: number, y: number): Pt => ({ x, y });
/** points along a polyline, densified so every segment is drawn evenly */
function poly(v: Pt[], per = 24): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < v.length - 1; i++) for (let k = 0; k < per; k++) { const t = k / per; out.push(P(v[i].x + (v[i + 1].x - v[i].x) * t, v[i].y + (v[i + 1].y - v[i].y) * t)); }
  out.push(v[v.length - 1]);
  return out;
}
function curve(f: (t: number) => Pt, t0: number, t1: number, n = 96): Pt[] { const out: Pt[] = []; for (let i = 0; i <= n; i++) out.push(f(t0 + ((t1 - t0) * i) / n)); return out; }
/** screen coordinates: y grows downwards */
const circleAt = (a0: number) => curve((t) => P(Math.cos(t), Math.sin(t)), a0, a0 + Math.PI * 2);
const heartAt = (t0: number) => curve((t) => P(16 * Math.sin(t) ** 3 / 16, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16), t0, t0 + Math.PI * 2, 128);
const spiral = (turns: number, inward: boolean) => {
  const T = turns * Math.PI * 2, c = curve((t) => { const r = 0.12 + (t / T) * 0.88; return P(Math.cos(t) * r, Math.sin(t) * r); }, 0, T, Math.round(64 * turns));
  return inward ? c.reverse() : c;
};
const star = () => poly(Array.from({ length: 6 }, (_, i) => { const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5; return P(Math.cos(a), Math.sin(a)); }));
const triangle = () => poly([-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6, -Math.PI / 2].map((a) => P(Math.cos(a), Math.sin(a))));
/** a zigzag of `n` strokes left to right */
const zigzag = (n: number, h = 0.7) => poly(Array.from({ length: n + 1 }, (_, i) => P(i / n * 2 - 1, i % 2 ? h / 2 : -h / 2)));
/** a lightning bolt: down to the left, across to the right, and down to the left again */
const bolt = () => poly([P(0.35, -1), P(-0.3, 0.05), P(0.3, -0.05), P(-0.35, 1)]);
const infinity = (t0: number) => curve((t) => P(Math.cos(t), Math.sin(2 * t) / 2), t0, t0 + Math.PI * 2, 128);
const check = (long = 2.2) => poly([P(-0.5, -0.1), P(0, 0.5), P(0.5 * long * 0.8, -0.5 * long * 0.7)]);

/** The shape's own clean drawing, as a rune for the tokens and cards, in a unit box centred at 0 (y down). */
export function shapePath(s: Shape): Pt[] {
  switch (s) {
    case 'circle': return circleAt(-Math.PI / 2);
    case 'star': return star();
    case 'heart': return heartAt(0);
    case 'spiral': return spiral(2.25, false);
    case 'zigzag': return bolt();
    case 'triangle': return triangle();
    case 'infinity': return infinity(0);
    case 'check': return check();
  }
}

function variants(s: Shape): Pt[][] {
  switch (s) {
    case 'circle': return [circleAt(0), curve((t) => P(Math.cos(t) * 1, Math.sin(t) * 0.8), 0, Math.PI * 2.08)];
    case 'star': return [star()];
    case 'heart': return [heartAt(0), heartAt(Math.PI), heartAt(0.6), heartAt(-0.6)];
    case 'spiral': return [1.5, 2, 2.5, 3].flatMap((n) => [spiral(n, false), spiral(n, true)]);
    case 'zigzag': return [zigzag(3), zigzag(4), zigzag(5), zigzag(6), zigzag(4, 1.4), bolt()];
    case 'triangle': return [triangle()];
    case 'infinity': return [infinity(0), infinity(Math.PI / 2), infinity(-Math.PI / 2)];
    case 'check': return [check(1.6), check(2.2), check(3)];
  }
}

interface Template { shape: Shape; pts: Pt[] }
let TEMPLATES: Template[] | null = null;
function templates(): Template[] {
  if (TEMPLATES) return TEMPLATES;
  const out: Template[] = [];
  for (const s of SHAPES) for (const v of variants(s)) {
    for (const mirror of [1, -1]) for (const rev of [false, true]) {
      const p = v.map((q) => P(q.x * mirror, q.y));
      out.push({ shape: s, pts: normalise(rev ? p.reverse() : p) });
    }
  }
  return (TEMPLATES = out);
}

/** True when a stroke is long enough to be read as a drawing (not a tap or a twitch), in px. */
export function isDrawing(pts: Pt[], minPx = 60): boolean {
  if (pts.length < 6) return false;
  const b = bounds(pts);
  return pathLength(pts) >= minPx && Math.max(b.w, b.h) >= minPx * 0.5;
}

/** How much a stroke doubles back along the line from its start to its end: 0 = always onwards, 1 = as much back as on.
 * A zigzag or a tick keeps going one way; a scrawl that only happens to look like one wanders back and forth. */
export function backtrack(pts: Pt[]): number {
  const a = pts[0], b = pts[pts.length - 1], L = dist(a, b);
  if (L < 1e-6) return 1;
  const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
  let on = 0, back = 0;
  for (let i = 1; i < pts.length; i++) { const d = (pts[i].x - pts[i - 1].x) * ux + (pts[i].y - pts[i - 1].y) * uy; if (d > 0) on += d; else back -= d; }
  return on > 0 ? back / on : 1;
}
/** the score each shape needs (the simplest ones, which a scrawl can resemble, a little more) */
const NEED: Partial<Record<Shape, number>> = { check: 0.86, zigzag: 0.84 };

/** Read a stroke. `allow` limits the shapes it may be (e.g. the spells, or the trick runes). */
export function recognise(pts: Pt[], allow: readonly Shape[] = SHAPES): Match {
  if (!isDrawing(pts, 24)) return { shape: null, score: 0, best: null };
  const p = normalise(pts);
  const best = new Map<Shape, number>();
  for (const t of templates()) {
    if (!allow.includes(t.shape)) continue;
    const d = distanceAtBestAngle(p, t.pts);
    if (d < (best.get(t.shape) ?? Infinity)) best.set(t.shape, d);
  }
  const ranked = [...best.entries()].sort((a, b) => a[1] - b[1]);
  if (!ranked.length) return { shape: null, score: 0, best: null };
  const score = (d: number) => Math.max(0, 1 - d / HALF_DIAG);
  const [s0, d0] = ranked[0], sc = score(d0), sc2 = ranked[1] ? score(ranked[1][1]) : 0;
  let ok = sc >= (NEED[s0] ?? MIN_SCORE) && (sc - sc2 >= MARGIN || sc >= 0.9);
  if (ok && (s0 === 'zigzag' || s0 === 'check') && backtrack(resample(pts)) > 0.2) ok = false;
  return { shape: ok ? s0 : null, score: sc, best: s0 };
}
