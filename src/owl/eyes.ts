// Simple ink-dot eyes, the way the toy line paints its faces (art/blender/lib/face.py): two small solid ink
// dots, a little uneven in size and shape (never a matched pair), no whites, no iris, no catchlight. Each eye is
// a canvas drawn onto a decal patch cut from the owl's own head facets (eye_l / eye_r in the GLB), so the dots sit
// right on the hand-painted face and still blink and emote:
//   normal  a dot (it squashes as the lid comes down, rides up into a crescent when the cheeks lift)
//   closed  a soft downward arc (asleep, calm)       happy   a ^ arc
//   heart   a little heart                            star / sparkle  a star
//   spiral  a dizzy spiral                            wide    a bigger, rounder dot
//   half    a sleepy half dot under a lid line        squint  > <
// [owl27] Everything is plain ink: the old anime set draws as ink forms too (sparkly is a normal dot, shock a wide
// dot, teary a dot with a small ink tear), the embarrassed blush is three little ink ticks and the brow a fine ink
// stroke. Queen Neve keeps her lash ticks. Drawn with smooth, anti-aliased canvas paths (clean ink, no pixel steps).
import * as THREE from 'three';

export type EyeMode = 'normal' | 'happy' | 'closed' | 'heart' | 'star' | 'spiral' | 'sparkle' | 'wide' | 'sparkly' | 'shock' | 'half' | 'teary' | 'squint' | 'none';

export interface EyeState {
  /** 0 = fully open, 1 = closed */
  lid: number;
  /** 0..1 the cheeks lifting under the eye (smiling, sleepy) */
  low: number;
  /** -1..1 lid slant: + grumpy (inner corner down), - worried (inner corner up) */
  tilt: number;
  /** glance direction -1..1: the dot drifts a little toward it */
  lx: number;
  ly: number;
  /** 2.5..8 (5 = normal): the dot grows a touch in the dark and when delighted */
  pupil: number;
  mode: EyeMode;
  tear: boolean;
  /** 0..1 a quick squint (the old nictitating blink) */
  nict?: number;
  /** 0..1 embarrassed blush patches under the eye */
  blush?: number;
  /** -1..1 a bold brow over the eye: + determined (inner end down), - worried (inner end up), 0 none */
  brow?: number;
  /** seconds: drives the twinkle of sparkly eyes and the wobble of teary ones */
  t?: number;
}

export const defaultEye = (): EyeState => ({ lid: 0, low: 0, tilt: 0, lx: 0, ly: 0, pupil: 5, mode: 'normal', tear: false, nict: 0 });

/** Canvas texels per eye (the decal patch spans the whole canvas). */
export const EYE_N = 256; // [anime6] high resolution: smooth, crisp eyes and expressions even in close-ups
const N = EYE_N;
const C = (N - 1) / 2;
/** The dot's radius as a share of the half patch (the GLB's patch is 2.1 toy eye radii across each way); the dots
 * are drawn smaller than the toy's eye radius: small solid ink dots, the way the owner likes them. */
export const DOT_SHARE = 0.58 / 2.1;
/** Legacy: the old eye plane's size factor (kept for callers that size planes from it). */
export const EYE_PLANE = 2.1;

export interface EyeColours {
  /** the ink */
  ink: string;
  /** a heart's colour */
  heart?: string;
  /** a star's colour */
  star?: string;
  /** lash ticks (Queen Neve) */
  lashes?: boolean;
  /** emissive (celestial: little gold lights) */
  glow?: boolean;
  /** legacy fields (old callers pass them; ignored) */
  iris?: string; lid?: string; rim?: string; slit?: boolean; style?: string;
}

const hex = (s: string) => parseInt(s.replace('#', ''), 16);

/** A small seeded random (each eye its own wobble). */
function rnd(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 10000) / 10000; };
}

export class Eye {
  readonly canvas: HTMLCanvasElement;
  readonly tex: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;
  private key = '';
  private cols!: EyeColours;
  private ink = 0x231f1b;
  /** this eye's own wobble: a lumpy outline and a slightly different size from its twin */
  private wob: number[];
  private size: number;
  /** a host's own scale for the drawn eye (Barnaby's eyes sit far apart on a big head) */
  scale = 1;

  /** side: -1 for the eye at -x, +1 for the eye at +x */
  constructor(private side: number, cols: EyeColours, seed = 7) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = N; this.canvas.height = N;
    this.ctx = this.canvas.getContext('2d')!;
    this.tex = new THREE.CanvasTexture(this.canvas);
    // [anime6] smooth, high-resolution eyes: filtered up close, mipmapped far away (no pixel stair-steps)
    this.tex.magFilter = THREE.LinearFilter;
    this.tex.minFilter = THREE.LinearMipmapLinearFilter;
    this.tex.generateMipmaps = true;
    this.tex.anisotropy = 4;
    this.tex.flipY = false; // (the decals' UVs come from glTF: v runs down the patch)
    this.tex.colorSpace = THREE.SRGBColorSpace;
    const r = rnd(seed * 31 + (side > 0 ? 17 : 5));
    this.wob = [r() * 6.28, r() * 6.28, r() * 6.28, 0.05 + r() * 0.04, 0.03 + r() * 0.03, 0.02 + r() * 0.02];
    // never a matched pair: one dot a touch smaller and rounder
    this.size = side > 0 ? 0.93 + r() * 0.03 : 1.0;
    this.setColours(cols);
  }

  setColours(cols: EyeColours) {
    this.cols = cols;
    this.ink = hex(cols.ink ?? '#231f1b');
    this.key = '';
  }

  get glow() { return !!this.cols.glow; }

  draw(s: EyeState): boolean {
    const q = (v: number, k: number) => Math.round(v * k);
    const nict = s.nict ?? 0;
    const key = [q(s.lid, 24), q(s.low, 16), q(s.tilt, 8), q(s.lx, 10), q(s.ly, 10), q(s.pupil, 4), s.mode, s.tear ? 1 : 0, q(nict, 8), q(s.blush ?? 0, 3), q(s.brow ?? 0, 6), this.scale].join(',');
    if (key === this.key) return false;
    this.key = key;
    const g = this.ctx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, N, N);
    // y up, the origin at the patch's centre (the patch's v runs up the face)
    g.setTransform(1, 0, 0, -1, C, C);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const ink = this.cols.ink ?? '#231f1b';
    const R0 = C * DOT_SHARE * this.size * this.scale;
    const inner = -this.side; // +1 when the inner corner is toward +x on this canvas (canvas x runs with the owl's x)
    const [p0, p1, p2, a1, a2, a3] = this.wob;
    const lump = (th: number) => 1 + a1 * Math.sin(2 * th + p0) + a2 * Math.sin(3 * th + p1) + a3 * Math.sin(5 * th + p2);
    /** an organic filled oval, lumpy like the dots */
    const blob = (cx: number, cy: number, rx: number, ry: number, c: string) => {
      g.beginPath();
      for (let i = 0; i <= 72; i++) {
        const th = (i / 72) * Math.PI * 2, rr = lump(th);
        const x = cx + Math.cos(th) * rx * rr, y = cy + Math.sin(th) * ry * rr;
        if (i) g.lineTo(x, y); else g.moveTo(x, y);
      }
      g.closePath();
      g.fillStyle = c;
      g.fill();
    };
    /** a brush stroke along a polyline: full in the middle, tapering toward both ends */
    const stroke = (pts: [number, number][], w: number, c: string) => {
      // resample finely, then build the stroke's outline from its tapered half widths
      const fine: [number, number][] = [];
      for (let i = 0; i + 1 < pts.length; i++) {
        const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
        const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2));
        for (let k = 0; k < n; k++) fine.push([x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n]);
      }
      fine.push(pts[pts.length - 1]);
      if (fine.length < 2) return;
      const L: [number, number][] = [], Rt: [number, number][] = [];
      const half = (i: number) => (w / 2) * (0.55 + 0.45 * Math.sin(Math.PI * (i / (fine.length - 1))));
      for (let i = 0; i < fine.length; i++) {
        const a = fine[Math.max(0, i - 1)], b = fine[Math.min(fine.length - 1, i + 1)];
        const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, h = half(i);
        L.push([fine[i][0] - (dy / l) * h, fine[i][1] + (dx / l) * h]);
        Rt.push([fine[i][0] + (dy / l) * h, fine[i][1] - (dx / l) * h]);
      }
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(L[0][0], L[0][1]);
      for (const p of L) g.lineTo(p[0], p[1]);
      for (let i = Rt.length - 1; i >= 0; i--) g.lineTo(Rt[i][0], Rt[i][1]);
      g.closePath();
      g.fill();
      // round ends
      for (const i of [0, fine.length - 1]) { g.beginPath(); g.arc(fine[i][0], fine[i][1], half(i), 0, Math.PI * 2); g.fill(); }
    };
    const arc = (cx: number, cy: number, rx: number, ry: number, a0: number, a1_: number, n = 24) => {
      const pts: [number, number][] = [];
      for (let i = 0; i <= n; i++) { const a = a0 + (a1_ - a0) * (i / n); pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); }
      return pts;
    };
    /** a small ink tear (an outlined drop) below the inner corner */
    const tearDrop = (cx: number, cy: number, k: number) => {
      g.strokeStyle = ink;
      g.lineWidth = Math.max(1.5, k * 0.3);
      g.beginPath();
      for (let i = 0; i <= 40; i++) {
        // a drop: drawn to a point at the top, round below
        const t = (i / 40) * Math.PI * 2;
        const x = cx + k * 0.72 * Math.sin(t) * Math.abs(Math.sin(t / 2)) ** 1.2, y = cy + k * Math.cos(t);
        if (i) g.lineTo(x, y); else g.moveTo(x, y);
      }
      g.closePath();
      g.stroke();
    };

    let mode: EyeMode = s.mode;
    // [owl27] no anime: sparkly is a plain dot, shock a wide one, teary a dot with an ink tear
    if (mode === 'sparkly' || mode === 'teary') mode = 'normal';
    else if (mode === 'shock') mode = 'wide';
    const teary = s.mode === 'teary' || s.tear;
    let lid = Math.max(s.lid, nict * 0.55);
    if (mode === 'wide') lid = Math.min(lid, 0.02);
    // a blink closes even a heart or a star for a moment
    if (lid > 0.86 && (mode === 'normal' || mode === 'wide' || mode === 'sparkle')) mode = 'closed';
    const W = R0 * 0.62; // stroke weight of the arcs

    if (mode === 'normal' || mode === 'wide' || mode === 'half') {
      const grow = mode === 'wide' ? 1.22 : 0.92 + (s.pupil - 5) * 0.035;
      if (mode === 'half') lid = Math.max(lid, 0.5);
      const rx = R0 * grow, ry0 = R0 * grow * 1.06;
      // the lid squashes the dot from the top (slanted by tilt); the cheeks push up from below
      const ox = s.lx * R0 * 0.22, oy = s.ly * R0 * 0.18 - lid * R0 * 0.35;
      const ry = ry0 * (1 - lid * 0.78);
      blob(ox, oy, rx, ry, ink);
      // the slant of the lid: a straight cut across the top (the cut line runs through x = ox at height top)
      g.globalCompositeOperation = 'destination-out';
      g.fillStyle = '#000';
      const top = oy + ry * (1 - lid * 0.25);
      const slope = -s.tilt * inner * 0.35 * Math.min(1, lid * 3 + Math.abs(s.tilt) * 0.6);
      const X = R0 * 3;
      g.beginPath();
      g.moveTo(-X, top + slope * (-X - ox));
      g.lineTo(X, top + slope * (X - ox));
      g.lineTo(X, C * 2);
      g.lineTo(-X, C * 2);
      g.closePath();
      g.fill();
      // smiling cheeks: a round bite out of the bottom
      const low = s.low;
      if (low > 0.05) {
        const by = oy - ry * (1.95 - low * 1.1), br = ry * 1.25;
        g.beginPath();
        g.arc(ox, by, br, 0, Math.PI * 2);
        g.fill();
      }
      g.globalCompositeOperation = 'source-over';
      // sleepy: a heavy lid line drooping over the half dot
      if (mode === 'half') stroke([[inner * R0 * 1.15, top + R0 * 0.05], [0, top + R0 * 0.08], [-inner * R0 * 1.25, top - R0 * 0.3]], W * 0.8, ink);
      // the old face's tiny glint up and to the left (gone when the lid is half down)
      if (lid < 0.5 && !this.cols.glow) {
        g.beginPath();
        g.arc(ox - rx * 0.36, oy + ry * 0.38 * (1 - lid), Math.max(1.2, R0 * 0.2), 0, Math.PI * 2);
        g.fillStyle = '#f3efe6';
        g.fill();
      }
    } else if (mode === 'closed') {
      // a gentle downward arc: asleep, or the bottom of a blink
      stroke(arc(0, R0 * 0.35, R0 * 1.05, R0 * 0.62, Math.PI * 1.08, Math.PI * 1.92), W, ink);
    } else if (mode === 'happy') {
      stroke(arc(0, -R0 * 0.55, R0 * 1.25, R0 * 1.15, Math.PI * 0.08, Math.PI * 0.92), W * 1.15, ink);
    } else if (mode === 'heart') {
      const k = R0 * 0.072;
      g.beginPath();
      for (let i = 0; i <= 64; i++) {
        const t = (i / 64) * Math.PI * 2;
        const x = 16 * Math.sin(t) ** 3, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
        if (i) g.lineTo(x * k, y * k + R0 * 0.1); else g.moveTo(x * k, y * k + R0 * 0.1);
      }
      g.closePath();
      g.fillStyle = this.cols.heart ?? '#a85a62';
      g.fill();
      g.strokeStyle = ink;
      g.lineWidth = Math.max(1.5, R0 * 0.16);
      g.stroke();
    } else if (mode === 'star' || mode === 'sparkle') {
      const ro = R0 * (mode === 'star' ? 1.35 : 1.2), ri = ro * 0.46;
      g.beginPath();
      for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? ri : ro; if (i) g.lineTo(Math.cos(a) * r, Math.sin(a) * r); else g.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
      g.closePath();
      g.fillStyle = mode === 'star' ? this.cols.star ?? '#d8b45c' : ink;
      g.fill();
    } else if (mode === 'spiral') {
      const pts: [number, number][] = [];
      for (let i = 0; i <= 60; i++) { const t = i / 60, a = t * Math.PI * 4.2 * inner, r = R0 * (0.12 + 1.0 * t); pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
      stroke(pts, W * 0.7, ink);
    } else if (mode === 'squint') {
      // > <: squeezed shut, the point toward the beak
      stroke([[-inner * R0 * 0.95, R0 * 0.85], [inner * R0 * 0.8, 0], [-inner * R0 * 0.95, -R0 * 0.85]], W, ink);
    }

    // overlays at the eye's own size, whatever the host's scale: a fine ink brow, embarrassed ink ticks, a tear
    const RO = C * DOT_SHARE * this.size, sk = Math.max(1, this.scale);
    const brow = s.brow ?? 0;
    if (Math.abs(brow) > 0.08) {
      const base = RO * 2.05 * Math.min(1.15, sk);
      const yi = base - RO * 0.6 * brow, yo = base + RO * 0.32 * brow;
      stroke([[inner * RO * 1.2, yi], [0, (yi + yo) / 2 + RO * 0.14], [-inner * RO * 1.25, yo]], RO * 0.34, ink);
    }
    if ((s.blush ?? 0) > 0.3) {
      const cx = -inner * RO * 0.55, cy = -RO * 2.1;
      for (const k of [-0.7, 0, 0.7]) stroke([[cx + k * RO - RO * 0.2, cy - RO * 0.32], [cx + k * RO + RO * 0.2, cy + RO * 0.32]], Math.max(2, RO * 0.2), ink);
    }
    if (teary && mode !== 'closed' && mode !== 'happy') tearDrop(inner * R0 * 0.55, -R0 * 1.55, R0 * 0.42);

    // Queen Neve: three lash ticks flicking out from the outer top of each eye
    if (this.cols.lashes && mode !== 'heart' && mode !== 'star' && mode !== 'spiral') {
      const out = -inner;
      const top = mode === 'closed' ? R0 * 0.0 : mode === 'happy' ? R0 * 0.5 : R0 * (1.0 - lid * 0.8);
      for (let i = 0; i < 3; i++) {
        const a = 0.35 + i * 0.32;
        const x0 = out * R0 * (0.35 + i * 0.28), y0 = top - i * R0 * 0.12;
        stroke([[x0, y0], [x0 + out * Math.cos(a) * R0 * 0.55, y0 + Math.sin(a) * R0 * 0.55 + R0 * 0.1]], R0 * 0.26, ink);
      }
    }
    this.tex.needsUpdate = true;
    return true;
  }
}
