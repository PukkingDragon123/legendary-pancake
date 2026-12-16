// [play27] Magic ink: the stroke you draw, as light, like a sparkler in a long-exposure photograph. A white-hot core inside
// a warm gold glow, brightest at the moving tip, with fine sparks spitting off it; the trail stays lit while you draw.
// On release it either gathers itself into a small bright knot that flies down to your owl's feet (where the 3D rune
// circle takes over), or, when it was not a rune, cools to an ember red and dims away.
import type { Pt } from '../../game/gesture.ts';

interface P { x: number; y: number; t: number }
interface Stroke { pts: P[]; done: boolean; endAt: number; mode: 'live' | 'fade' | 'gather' | 'fizzle'; to?: { x: number; y: number }; dur: number; onDone?: () => void }
interface Spark { x: number; y: number; vx: number; vy: number; age: number; life: number; hot: number }

const GOLD = [255, 196, 96];
const EMBER = [214, 92, 52];

export class InkLayer {
  readonly canvas: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private strokes: Stroke[] = [];
  private sparks: Spark[] = [];
  private raf = 0;
  private last = 0;
  private dpr = 1;
  private live: Stroke | null = null;

  constructor(host: HTMLElement) {
    const c = document.createElement('canvas');
    c.className = 'pl-ink';
    c.setAttribute('aria-hidden', 'true');
    host.appendChild(c);
    this.canvas = c;
    this.g = c.getContext('2d')!;
    this.resize();
  }
  resize() {
    this.dpr = Math.min(2, devicePixelRatio || 1);
    this.canvas.width = Math.round(innerWidth * this.dpr);
    this.canvas.height = Math.round(innerHeight * this.dpr);
  }
  dispose() { cancelAnimationFrame(this.raf); this.raf = 0; this.canvas.remove(); }
  get drawing() { return !!this.live; }

  begin(x: number, y: number) {
    const s: Stroke = { pts: [{ x, y, t: performance.now() }], done: false, endAt: 0, mode: 'live', dur: 0.9 };
    this.strokes.push(s);
    this.live = s;
    this.kick();
  }
  add(x: number, y: number) {
    const s = this.live;
    if (!s) return;
    const p = s.pts[s.pts.length - 1], d = Math.hypot(x - p.x, y - p.y);
    if (d < 1.5) return;
    // fill long jumps so the glow stays round
    const n = Math.min(12, Math.floor(d / 6));
    const now = performance.now();
    for (let i = 1; i <= n; i++) s.pts.push({ x: p.x + ((x - p.x) * i) / (n + 1), y: p.y + ((y - p.y) * i) / (n + 1), t: now });
    s.pts.push({ x, y, t: now });
    if (s.pts.length > 900) s.pts.splice(0, s.pts.length - 900);
    // sparks from the tip, more when moving fast
    const k = Math.min(4, 1 + d / 10);
    for (let i = 0; i < k; i++) this.spark(x, y, 1);
  }
  /** Finish the stroke and return its points. */
  end(): Pt[] {
    const s = this.live;
    this.live = null;
    if (!s) return [];
    s.done = true; s.endAt = performance.now(); s.mode = 'fade'; s.dur = 0.9;
    return s.pts.map((p) => ({ x: p.x, y: p.y }));
  }
  /** The last stroke gathers into a knot of light and flies to (x, y); `onDone` when it lands. */
  gather(x: number, y: number, onDone?: () => void) {
    const s = this.strokes[this.strokes.length - 1];
    if (!s) { onDone?.(); return; }
    s.mode = 'gather'; s.to = { x, y }; s.endAt = performance.now(); s.dur = 0.55; s.onDone = onDone;
    this.kick();
  }
  /** The last stroke was not a rune: it cools and dims away. */
  fizzle() {
    const s = this.strokes[this.strokes.length - 1];
    if (!s) return;
    s.mode = 'fizzle'; s.endAt = performance.now(); s.dur = 1.1;
    for (let i = 0; i < 14; i++) { const p = s.pts[Math.floor(Math.random() * s.pts.length)]; this.spark(p.x, p.y, 0.4); }
    this.kick();
  }
  clear() { this.strokes = []; this.sparks = []; this.live = null; this.paint(); }

  private spark(x: number, y: number, hot: number) {
    const a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 220;
    this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, age: 0, life: 0.18 + Math.random() * 0.4, hot });
    if (this.sparks.length > 220) this.sparks.splice(0, this.sparks.length - 220);
  }
  private kick() {
    if (this.raf) return;
    this.last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.step(dt, now);
      this.paint(now);
      this.raf = this.strokes.length || this.sparks.length ? requestAnimationFrame(loop) : 0;
    };
    this.raf = requestAnimationFrame(loop);
  }
  private step(dt: number, now: number) {
    for (const s of this.sparks) { s.age += dt; s.vy += 260 * dt; s.vx *= Math.exp(-dt * 3); s.vy *= Math.exp(-dt * 2); s.x += s.vx * dt; s.y += s.vy * dt; }
    this.sparks = this.sparks.filter((s) => s.age < s.life);
    for (let i = this.strokes.length - 1; i >= 0; i--) {
      const s = this.strokes[i];
      if (s.mode === 'live') continue;
      const k = (now - s.endAt) / 1000 / s.dur;
      if (s.mode === 'gather' && Math.random() < 0.6) { const p = this.gatherPt(s, s.pts[s.pts.length - 1], Math.min(1, k)); this.spark(p.x, p.y, 1); }
      if (k >= 1) { this.strokes.splice(i, 1); s.onDone?.(); }
    }
  }
  private gatherPt(s: Stroke, p: P, k: number): { x: number; y: number } {
    const to = s.to!;
    let cx = 0, cy = 0;
    for (const q of s.pts) { cx += q.x; cy += q.y; }
    cx /= s.pts.length; cy /= s.pts.length;
    const e = k * k * (3 - 2 * k), sh = 1 - e * 0.92;
    return { x: cx + (to.x - cx) * e + (p.x - cx) * sh, y: cy + (to.y - cy) * e + (p.y - cy) * sh };
  }

  private paint(now = performance.now()) {
    const g = this.g, d = this.dpr;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    g.setTransform(d, 0, 0, d, 0, 0);
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const s of this.strokes) this.paintStroke(s, now);
    for (const sp of this.sparks) {
      const a = 1 - sp.age / sp.life, c = sp.hot > 0.5 ? GOLD : EMBER;
      g.strokeStyle = `rgba(${c[0]},${Math.min(255, c[1] + 40 * a)},${c[2] + 60 * a},${0.85 * a})`;
      g.lineWidth = 1.3;
      g.beginPath(); g.moveTo(sp.x, sp.y); g.lineTo(sp.x - sp.vx * 0.025, sp.y - sp.vy * 0.025); g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
  }

  private paintStroke(s: Stroke, now: number) {
    const g = this.g, pts = s.pts, n = pts.length;
    if (!n) return;
    const k = s.mode === 'live' ? 0 : Math.min(1, (now - s.endAt) / 1000 / s.dur);
    // the whole trail: bright, then dimming (fade), cooling (fizzle) or gathering into a knot (gather)
    let all = 1;
    if (s.mode === 'fade') all = 1 - k;
    if (s.mode === 'fizzle') all = (1 - k) * (1 - k);
    if (s.mode === 'gather') all = 1 - Math.max(0, (k - 0.75) / 0.25) * 0.6;
    const cool = s.mode === 'fizzle' ? Math.min(1, k * 2.2) : 0;
    const col = GOLD.map((v, i) => Math.round(v + (EMBER[i] - v) * cool));
    const at = (p: P) => (s.mode === 'gather' ? this.gatherPt(s, p, k) : p);
    const head = pts[n - 1];
    // in chunks, each as bright as its age: the newest part (the sparkler's head) is the brightest
    const CH = 10;
    const passes: [number, number, boolean][] = [[28, 0.07, false], [16, 0.15, false], [8, 0.34, false], [4, 0.55, false], [2.4, 1, true]];
    for (const [w, a0, core] of passes) {
      for (let i = 0; i < n - 1; i += CH) {
        const j = Math.min(n - 1, i + CH);
        const age = (now - pts[j].t) / 1000;
        const live = s.mode === 'live' ? 0.78 + 0.22 * Math.exp(-age * 1.6) : 0.85;
        const a = a0 * live * all;
        if (a < 0.004) continue;
        g.lineWidth = w * (s.mode === 'gather' ? 1 - k * 0.5 : 1);
        g.strokeStyle = core ? `rgba(255,${246 - cool * 120},${222 - cool * 160},${a})` : `rgba(${col[0]},${col[1]},${col[2]},${a})`;
        g.beginPath();
        const p0 = at(pts[i]);
        g.moveTo(p0.x, p0.y);
        for (let m = i + 1; m <= j; m++) { const p = at(pts[m]); g.lineTo(p.x, p.y); }
        g.stroke();
      }
    }
    // beads of brighter light along the trail, twinkling (a sparkler's long exposure is never an even line)
    if (s.mode !== 'fizzle') {
      for (let i = 3; i < n; i += 9) {
        const tw = 0.5 + 0.5 * Math.sin(now * 0.011 + i * 1.7);
        const a = 0.55 * tw * all;
        if (a < 0.05) continue;
        const p = at(pts[i]), r = 2.2 + tw * 2.6;
        const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 2.4);
        gr.addColorStop(0, `rgba(255,252,240,${a})`); gr.addColorStop(0.35, `rgba(255,220,150,${a * 0.5})`); gr.addColorStop(1, 'rgba(255,180,80,0)');
        g.fillStyle = gr;
        g.beginPath(); g.arc(p.x, p.y, r * 2.4, 0, Math.PI * 2); g.fill();
      }
    }
    // the hot head of the sparkler while drawing, and the bright knot while gathering
    if (s.mode === 'live' || s.mode === 'gather') {
      const p = at(head), r = s.mode === 'gather' ? 12 + 24 * k : 18;
      const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      gr.addColorStop(0, `rgba(255,250,236,${0.9 * all})`); gr.addColorStop(0.3, `rgba(255,214,140,${0.45 * all})`); gr.addColorStop(1, 'rgba(255,170,60,0)');
      g.fillStyle = gr;
      g.beginPath(); g.arc(p.x, p.y, r, 0, Math.PI * 2); g.fill();
    }
  }
}
