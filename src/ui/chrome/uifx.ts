// Particles for the interface, painted smooth and anti-aliased at device resolution on one overlay canvas above the
// UI: [fix25] (they were pixel-art sprites snapped to an art-pixel grid) leaves and petals that turn and flip as they
// fall, acorns that spin and bounce, curls of wood shaving, torn paper, ink drops that splat, downy feathers, gold
// leaf that flashes as it turns, snow; and lights (glints, golden motes, embers, fireflies) added on top. A press on
// any control answers with a quiet ring of light where the finger came down. Nothing is drawn over the text the
// player reads (headings, titles, toasts, speech bubbles, dialogs): those are cut out of the layer every frame.
//   uiBurst(kind, x, y, n)  /  uiBurstAt(el, kind, n)  /  uiFx.burst(kind, el | {x, y}, n)
// OWNED BY THE FX BUILDER.
import { reducedMotion } from './swing.ts';
import type { PixKind } from '../fx/pixel.ts';

export type UiFxKind = 'puff' | 'sparkle' | 'hearts' | 'magic' | 'coins' | 'stars' | 'snow' | 'leaves' | 'confetti'
  | 'dust' | 'chips' | 'paper' | 'ink' | 'embers' | 'feathers' | 'acorns' | 'motes'
  | 'glints' | 'glintsCool' | 'flakes' | 'petals' | 'motesCool' | 'shavings' | 'press' | 'pressGold';

interface P {
  spr: PixKind; glow: boolean; x: number; y: number; vx: number; vy: number; g: number; drag: number;
  life: number; age: number; fps: number; f0: number; ph: number; sway: number;
  /** a floor (CSS px) to bounce or land on, and what happens there */
  floor?: number; onFloor?: 'bounce' | 'splat' | 'rest';
  trail?: [number, number][]; swirl?: { ox: number; oy: number; r: number; w: number; vy: number };
  fire?: boolean; fadeIn: number;
  /** turn (radians) and its speed; size (CSS px); a ring's radius growth (press) */
  rot: number; vr: number; sz: number; ring?: number;
}
const parts: P[] = [];
let cv: HTMLCanvasElement | null = null, ctx: CanvasRenderingContext2D | null = null;
let raf = 0, last = 0, W = 0, H = 0, B = 1;
let ambientOn = false, ambientBox = { x: 0, y: 0, w: 0, h: 0 };
type Win = Window & { __chromeT?: number };

const R = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const CAP = 360;

/** what particles and light keep off: the text the player reads */
const SHIELD = '.lvup-title, .lvup-medal b, .lvup-card h3, .lvup-unlock span, .hh-toast, .hh-bubble, .lg-bubble, .bubble, .modal h2, .modal .muted, .sheet h2, .sheet h3, .hh-ticket, .hh-name, .hh-num, .hh-rank, .hh-toollabel, .hh-nav, h1, [data-fx-shield]';
/** Screen rects of the text that light and particles keep off (also used by the light of src/ui/fx/moment.ts). */
export function shieldRects(): DOMRect[] {
  const out: DOMRect[] = [];
  if (typeof document === 'undefined') return out;
  document.querySelectorAll(SHIELD).forEach((e) => {
    const r = e.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.width * r.height < innerWidth * innerHeight * 0.5) out.push(r);
  });
  return out;
}

function ensure() {
  if (cv || typeof document === 'undefined') return;
  cv = document.createElement('canvas');
  cv.className = 'hh-uifx';
  cv.setAttribute('aria-hidden', 'true');
  Object.assign(cv.style, { position: 'fixed', left: '0', top: '0', zIndex: '70', pointerEvents: 'none', });
  document.body.appendChild(cv);
  ctx = cv.getContext('2d');
  fit();
  addEventListener('resize', fit);
}
function fit() {
  if (!cv) return;
  B = Math.min(3, Math.max(1, devicePixelRatio || 1));
  W = Math.ceil(innerWidth); H = Math.ceil(innerHeight);
  cv.width = Math.round(W * B); cv.height = Math.round(H * B);
  cv.style.width = `${W}px`; cv.style.height = `${H}px`;
}
function start() {
  ensure();
  if (!raf) { last = 0; raf = requestAnimationFrame(step); }
}

/** the size of each kind (CSS px across) */
const SIZE: Record<PixKind, number> = {
  leaf: 11, leafGold: 11, leafRed: 11, leafOak: 12, petal: 8, petalWhite: 8, feather: 14, acorn: 9, shaving: 10, paper: 9, ink: 5, inkSplat: 9,
  flake: 7, snow: 6, glint: 12, glintCool: 12, glintRose: 12, mote: 7, moteCool: 7, moteRose: 7, moteViolet: 7, ember: 5, firefly: 8, puff: 16, dust: 5, seed: 6, coin: 9,
};
function base(spr: PixKind, x: number, y: number, glow = false): P {
  return { spr, glow, x, y, vx: 0, vy: 0, g: 0, drag: 0, life: 1, age: 0, fps: 10, f0: Math.floor(Math.random() * 12), ph: Math.random() * 6.28, sway: 0, fadeIn: 0.06, rot: Math.random() * 6.28, vr: R(-5, 5), sz: SIZE[spr] * R(0.8, 1.15) };
}
function spawn(kind: UiFxKind, x: number, y: number, i: number): P[] {
  const a = Math.random() * Math.PI * 2, s = (lo: number, hi: number) => R(lo, hi);
  switch (kind) {
    // [fix25] a press: one soft ring of light opening from the finger (and on gold, a pair of small glints)
    case 'press': case 'pressGold': return i ? [] : [{ ...base('puff', x, y, true), life: 0.42, fps: 0, f0: 0, fadeIn: 0.01, vr: 0, rot: 0, ring: kind === 'pressGold' ? 2 : 1, sz: 1 }];
    case 'puff': { const p = base('puff', x, y); const v = s(40, 90); return [{ ...p, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.5 - 18, drag: 3.2, g: -10, life: s(0.6, 0.85), fps: 0, f0: 0 }]; }
    case 'sparkle': case 'glints': case 'glintsCool': case 'stars': {
      const p = base(kind === 'glintsCool' ? 'glintCool' : 'glint', x, y, true), v = kind === 'stars' ? s(90, 200) : s(40, 140);
      return [{ ...p, x: x + R(-8, 8), y: y + R(-8, 8), vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, drag: 3, g: 30, life: s(0.55, 0.9), fps: s(8, 11), f0: 0 }];
    }
    case 'hearts': return i % 3 === 2
      ? [{ ...base('moteRose', x, y, true), x: x + R(-20, 20), vx: R(-12, 12), vy: R(-60, -30), drag: 0.6, g: -6, life: s(1.2, 1.7), fps: 5, sway: 10 }]
      : [{ ...base(i % 2 ? 'petal' : 'petalWhite', x, y), vx: R(-80, 80), vy: R(-150, -70), drag: 1.6, g: 120, life: s(1.4, 2), fps: s(9, 14), sway: 36 }];
    case 'petals': return [{ ...base(Math.random() < 0.65 ? 'petal' : 'petalWhite', x, y), x: x + R(-40, 40), vx: R(-40, 40), vy: R(-90, -20), drag: 1.8, g: 70, life: s(1.8, 2.6), fps: s(8, 13), sway: 40 }];
    case 'magic': return [{ ...base(pick(['moteViolet', 'moteCool', 'mote'] as PixKind[]), x, y, true), life: s(0.9, 1.5), fps: 6, trail: [], swirl: { ox: x, oy: y, r: s(6, 16), w: s(4, 8) * (Math.random() < 0.5 ? -1 : 1), vy: s(-60, -25) } }];
    case 'coins': case 'acorns': return [{ ...base('acorn', x, y), vx: R(-120, 120), vy: R(-300, -170), drag: 0.4, g: 900, life: s(1.2, 1.6), fps: s(12, 18), floor: y + R(24, 44), onFloor: 'bounce' }];
    case 'snow': return [{ ...base('snow', x, y, true), x: x + R(-60, 60), vx: R(-16, 16), vy: R(12, 40), drag: 0.3, g: 5, life: s(1.8, 2.8), fps: s(3, 6), sway: 18 }];
    case 'leaves': return [{ ...base(pick(['leaf', 'leafGold', 'leafRed', 'leafOak'] as PixKind[]), x, y), vx: R(-90, 90), vy: R(-150, -50), drag: 1.5, g: 110, life: s(1.6, 2.4), fps: s(10, 16), sway: 40 }];
    case 'confetti': case 'flakes': return kind === 'confetti' && i % 4 === 3
      ? [{ ...base('petal', x, y), vx: R(-150, 150), vy: R(-320, -160), drag: 1.8, g: 260, life: s(1.6, 2.2), fps: s(10, 14), sway: 30 }]
      : [{ ...base('flake', x, y), x: x + R(-90, 90), y: y + R(-40, 30), vx: R(-170, 170), vy: R(-300, -90), drag: 2.1, g: 200, life: s(1.7, 2.5), fps: s(8, 16), sway: 34 }];
    case 'dust': { const v = s(25, 80); return [{ ...base('dust', x, y), vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.5 - 12, drag: 3, g: -6, life: s(0.45, 0.85), fps: 0 }]; }
    case 'chips': case 'shavings': return [{ ...base('shaving', x, y), vx: R(-110, 110), vy: R(-230, -110), drag: 0.8, g: 700, life: s(0.9, 1.3), fps: s(12, 20), floor: y + R(18, 34), onFloor: 'rest' }];
    case 'paper': return [{ ...base('paper', x, y), vx: R(-90, 90), vy: R(-170, -70), drag: 1.8, g: 150, life: s(1.2, 1.9), fps: s(7, 11), sway: 34 }];
    case 'ink': return [{ ...base('ink', x, y), vx: R(-130, 130), vy: R(-190, -60), drag: 2, g: 520, life: s(0.9, 1.3), fps: 0, f0: 0, floor: y + R(8, 26), onFloor: 'splat' }];
    case 'embers': return [{ ...base('ember', x, y, true), x: x + R(-14, 14), vx: R(-20, 20), vy: R(-90, -40), drag: 0.6, g: -30, life: s(0.8, 1.5), fps: s(10, 14), sway: 14, fire: true }];
    case 'feathers': return [{ ...base('feather', x, y), vx: R(-60, 60), vy: R(-110, -40), drag: 2.2, g: 60, life: s(1.8, 2.6), fps: s(5, 8), sway: 60 }];
    case 'motes': case 'motesCool': return [{ ...base(kind === 'motesCool' ? 'moteCool' : 'mote', x, y, true), x: x + R(-60, 60), y: y + R(-40, 40), vx: R(-8, 8), vy: R(-26, -6), life: s(1.4, 2.4), fps: s(3, 5), sway: 8, fadeIn: 0.35 }];
  }
}

/** Throw `n` particles of `kind` from a screen point (CSS px). */
export function uiBurst(kind: UiFxKind, x: number, y: number, n = 10): void {
  if (typeof document === 'undefined') return;
  if (reducedMotion()) n = Math.ceil(n / 3);
  if (parts.length + n > CAP) parts.splice(0, Math.min(parts.length, parts.length + n - CAP));
  for (let i = 0; i < n; i++) for (const p of spawn(kind, x, y, i)) parts.push(p);
  start();
}
/** Burst from the centre of an element. */
export function uiBurstAt(el: Element | null, kind: UiFxKind, n = 10) { if (!el) return; const r = el.getBoundingClientRect(); uiBurst(kind, r.left + r.width / 2, r.top + r.height / 2, n); }
/** The same, as one object: `uiFx.burst('leaves', el)` or `uiFx.burst('glints', { x, y }, 8)`. */
export const uiFx = {
  burst(kind: UiFxKind, at: Element | { x: number; y: number } | null, n = 10) { if (!at) return; if ('getBoundingClientRect' in at) uiBurstAt(at, kind, n); else uiBurst(kind, at.x, at.y, n); },
  ambient: (box: { x: number; y: number; w: number; h: number } | null) => uiAmbient(box),
};

/** Fireflies drifting over a screen box (e.g. the HUD at night); `null` stops them. */
export function uiAmbient(box: { x: number; y: number; w: number; h: number } | null) {
  ambientOn = !!box && !reducedMotion();
  if (box) ambientBox = box;
  if (ambientOn) start();
}

// the last place the player touched (so effects can come from the button that was pressed)
let lastPt = { x: 0, y: 0 };
if (typeof window !== 'undefined') addEventListener('pointerdown', (e) => { lastPt = { x: e.clientX, y: e.clientY }; }, true);
export const lastPointer = () => ({ ...lastPt });

function step(now: number) {
  raf = 0;
  const frozen = (window as Win).__chromeT;
  const dt = frozen !== undefined ? 0 : Math.min(0.05, Math.max(0, (now - (last || now)) / 1000));
  last = now;
  if (!ctx || !cv) return;
  if (innerWidth > W + 1 || innerHeight > H + 1 || Math.min(3, Math.max(1, devicePixelRatio || 1)) !== B) fit();
  // ambient fireflies
  let flies = 0;
  for (const p of parts) if (p.spr === 'firefly') flies++;
  if (ambientOn && flies < 7 && Math.random() < dt * 2) {
    const b = ambientBox;
    parts.push({ ...base('firefly', R(b.x, b.x + b.w), R(b.y, b.y + b.h), true), vx: R(-8, 8), vy: R(-6, 6), life: R(5, 9), fps: R(2, 4), sway: 0, fadeIn: 0.8 });
  }
  const c = ctx;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, cv.width, cv.height);
  c.imageSmoothingEnabled = true;
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.age += dt;
    if (p.spr === 'firefly' && !ambientOn && p.life - p.age > 0.8) p.age = p.life - 0.8;
    if (p.age >= p.life) { parts.splice(i, 1); continue; }
    move(p, dt);
  }
  // objects, then lights (their glow added on top)
  for (const p of parts) if (!p.glow) draw(c, p);
  c.globalCompositeOperation = 'lighter';
  for (const p of parts) if (p.glow) draw(c, p);
  c.globalCompositeOperation = 'source-over';
  c.setTransform(1, 0, 0, 1, 0, 0);
  if (parts.length) {
    c.globalCompositeOperation = 'destination-out';
    c.globalAlpha = 1; c.fillStyle = '#000';
    for (const r of shieldRects()) c.fillRect(Math.floor((r.left - 2) * B), Math.floor((r.top - 2) * B), Math.ceil((r.width + 4) * B), Math.ceil((r.height + 4) * B));
    c.globalCompositeOperation = 'source-over';
  }
  if (parts.length || ambientOn) raf = requestAnimationFrame(step);
}

function move(p: P, dt: number) {
  if (p.swirl) {
    // swirl around a rising centre, the orbit widening, a short trail behind
    const w = p.swirl;
    w.oy += w.vy * dt; w.vy -= 12 * dt; p.ph += w.w * dt; w.r += dt * 24;
    p.trail!.unshift([p.x, p.y]); if (p.trail!.length > 5) p.trail!.pop();
    p.x = w.ox + Math.cos(p.ph) * w.r; p.y = w.oy + Math.sin(p.ph) * w.r * 0.55;
    return;
  }
  if (p.spr === 'firefly') {
    p.ph += dt;
    p.vx += Math.sin(p.ph * 0.9 + p.f0) * 6 * dt; p.vy += Math.cos(p.ph * 1.3) * 5 * dt;
    p.vx *= 1 - dt * 0.3; p.vy *= 1 - dt * 0.3;
    p.x += p.vx * dt; p.y += p.vy * dt;
    return;
  }
  p.rot += p.vr * dt;
  const k = Math.max(0, 1 - p.drag * dt);
  p.vx *= k; p.vy = p.vy * k + p.g * dt;
  if (p.sway) p.vx += Math.sin(p.age * 2.6 + p.ph) * p.sway * 2 * dt;
  if (p.floor !== undefined && p.vy > 0 && p.y + p.vy * dt > p.floor) {
    if (p.onFloor === 'splat') { p.spr = 'inkSplat'; p.vr = 0; p.sz = SIZE.inkSplat; p.vx = 0; p.vy = 0; p.g = 0; p.y = p.floor; p.fps = 14; p.f0 = 0; p.floor = undefined; p.life = Math.min(p.life, p.age + 0.9); p.sway = 0; return; }
    if (p.onFloor === 'rest') { p.vr = 0; p.vy = 0; p.g = 0; p.vx = 0; p.fps = 0; p.y = p.floor; p.floor = undefined; return; }
    p.vy *= -0.38; p.vx *= 0.6;
    if (Math.abs(p.vy) < 50) { p.vr = 0; p.vy = 0; p.g = 0; p.vx *= 0.5; p.fps = 0; p.floor = undefined; }
  }
  p.x += p.vx * dt; p.y += p.vy * dt;
}

const LEAF: Partial<Record<PixKind, [string, string, string]>> = {
  leaf: ['#9cb556', '#5d7a2c', '#3e5620'], leafGold: ['#f2c766', '#c98f2a', '#8a5c16'], leafRed: ['#e58a5a', '#b5482a', '#76281a'], leafOak: ['#d8a462', '#9c6a32', '#62401e'],
  petal: ['#fbd3da', '#e8a0b0', '#b86a80'], petalWhite: ['#fffaf2', '#efe2d4', '#c9b6a4'], feather: ['#fbf5ea', '#e2d4bc', '#a8957a'],
};
const LIGHT: Partial<Record<PixKind, string>> = {
  mote: '255,217,138', moteCool: '190,224,255', moteRose: '255,184,200', moteViolet: '214,184,255', ember: '255,150,70', firefly: '226,255,150',
  glint: '255,240,192', glintCool: '216,236,255', glintRose: '255,208,220', snow: '250,252,255', puff: '255,240,210', dust: '232,214,180',
};
const easeOut = (k: number) => 1 - (1 - k) * (1 - k) * (1 - k);
/** a soft round light: a bright core and a wide falloff */
function softDot(c: CanvasRenderingContext2D, r: number, rgb: string, a: number) {
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(0.25, `rgba(${rgb},${a * 0.55})`); g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill();
}
/** a four-point glint: two long, thin rays and a soft core */
function glint(c: CanvasRenderingContext2D, r: number, rgb: string, a: number) {
  softDot(c, r * 0.55, rgb, a * 0.8);
  c.fillStyle = `rgba(${rgb},${a})`;
  c.beginPath(); c.moveTo(-r, 0); c.quadraticCurveTo(0, -r * 0.12, r, 0); c.quadraticCurveTo(0, r * 0.12, -r, 0); c.fill();
  c.beginPath(); c.moveTo(0, -r); c.quadraticCurveTo(r * 0.12, 0, 0, r); c.quadraticCurveTo(-r * 0.12, 0, 0, -r); c.fill();
}

function draw(c: CanvasRenderingContext2D, p: P) {
  const k = p.age / p.life;
  let a = Math.min(1, p.age / Math.max(0.01, p.fadeIn)) * (k > 0.62 ? 1 - (k - 0.62) / 0.38 : 1);
  if (p.spr === 'firefly') a *= 0.55 + 0.45 * Math.sin(p.age * 2.4 + p.f0);
  if (p.fire) a *= 0.8 + 0.2 * Math.sin(p.age * 30 + p.ph);
  if (a <= 0.02) return;
  c.setTransform(B, 0, 0, B, p.x * B, p.y * B);
  c.globalAlpha = 1;
  const r = p.sz / 2, spr = p.spr;
  // tumbling: things that fall flip over as they turn (their width shrinks to an edge and back)
  const flip = Math.cos(p.age * Math.max(2, p.fps) * 0.7 + p.ph);
  if (p.ring) {
    // [fix25] the press: a ring of warm light opening and fading, a soft bloom inside it
    const e = easeOut(Math.min(1, k * 1.1)), R0 = 5 + e * 20, fa = (1 - k) * (1 - k);
    softDot(c, R0 * 0.9, '255,238,200', 0.22 * fa);
    c.strokeStyle = `rgba(255,236,196,${0.55 * fa})`; c.lineWidth = 0.8 + 1.6 * (1 - e);
    c.beginPath(); c.arc(0, 0, R0, 0, Math.PI * 2); c.stroke();
    if (p.ring === 2) for (const [dx, dy, s] of [[-10, -9, 6], [11, -5, 4.5]]) { c.save(); c.translate(dx * (0.6 + e * 0.6), dy * (0.6 + e * 0.6)); glint(c, s * Math.sin(Math.min(1, k * 1.4) * Math.PI), '255,236,180', 0.9 * fa); c.restore(); }
    return;
  }
  if (p.trail) p.trail.forEach(([tx, ty], i) => { c.save(); c.setTransform(B, 0, 0, B, tx * B, ty * B); softDot(c, 2.4 - i * 0.3, '255,232,176', a * (0.4 - i * 0.07)); c.restore(); });
  const lt = LIGHT[spr];
  if (lt && spr !== 'puff' && spr !== 'dust') {
    if (spr === 'glint' || spr === 'glintCool' || spr === 'glintRose') { c.rotate(p.rot * 0.15); glint(c, r * (0.4 + Math.sin(Math.min(1, k) * Math.PI) * 0.8), lt, a); return; }
    if (spr === 'snow') { softDot(c, r, lt, a * 0.9); c.fillStyle = `rgba(${lt},${a})`; c.beginPath(); c.arc(0, 0, r * 0.32, 0, Math.PI * 2); c.fill(); return; }
    softDot(c, r * 1.3, lt, a * 0.9);
    return;
  }
  if (spr === 'puff' || spr === 'dust') { softDot(c, r * (1 + k * 0.6), lt!, a * (spr === 'puff' ? 0.5 : 0.42)); return; }
  c.globalAlpha = a;
  c.rotate(p.rot);
  const leaf = LEAF[spr];
  if (leaf) {
    c.scale(1, Math.max(0.18, Math.abs(flip)));
    const [hi, mid, lo] = leaf, back = flip < 0;
    const g = c.createLinearGradient(0, -r * 0.6, 0, r * 0.6);
    g.addColorStop(0, back ? mid : hi); g.addColorStop(1, back ? lo : mid);
    c.fillStyle = g;
    c.beginPath();
    if (spr === 'feather') { c.moveTo(-r, 0); c.bezierCurveTo(-r * 0.4, -r * 0.42, r * 0.6, -r * 0.3, r, 0); c.bezierCurveTo(r * 0.6, r * 0.24, -r * 0.4, r * 0.36, -r, 0); }
    else if (spr === 'petal' || spr === 'petalWhite') { c.moveTo(-r, 0); c.bezierCurveTo(-r * 0.5, -r * 0.9, r, -r * 0.7, r, 0); c.bezierCurveTo(r, r * 0.7, -r * 0.5, r * 0.9, -r, 0); }
    else { c.moveTo(-r, 0); c.quadraticCurveTo(-r * 0.1, -r * 0.62, r, 0); c.quadraticCurveTo(-r * 0.1, r * 0.62, -r, 0); }
    c.fill();
    if (spr !== 'petal' && spr !== 'petalWhite') { c.strokeStyle = lo; c.globalAlpha = a * 0.6; c.lineWidth = 0.6; c.beginPath(); c.moveTo(-r * 1.15, 0); c.lineTo(r * 0.85, 0); c.stroke(); }
    return;
  }
  switch (spr) {
    case 'acorn': {
      const g = c.createRadialGradient(-r * 0.3, -r * 0.1, r * 0.1, 0, r * 0.1, r * 0.9);
      g.addColorStop(0, '#e6a95c'); g.addColorStop(1, '#7c4a1c');
      c.fillStyle = g; c.beginPath(); c.ellipse(0, r * 0.18, r * 0.62, r * 0.78, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#6a4626'; c.beginPath(); c.ellipse(0, -r * 0.32, r * 0.74, r * 0.4, 0, Math.PI, 0); c.lineTo(r * 0.74, -r * 0.26); c.quadraticCurveTo(0, -r * 0.08, -r * 0.74, -r * 0.26); c.fill();
      c.strokeStyle = '#4a2e16'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(0, -r * 0.7); c.lineTo(r * 0.12, -r * 0.98); c.stroke();
      return;
    }
    case 'shaving': {
      c.lineCap = 'round';
      c.strokeStyle = '#a8783e'; c.lineWidth = r * 0.5; c.beginPath(); c.arc(0, 0, r * 0.62, 0.2, 4.6); c.stroke();
      c.strokeStyle = '#ecc88a'; c.lineWidth = r * 0.3; c.beginPath(); c.arc(0, 0, r * 0.62, 0.3, 4.4); c.stroke();
      return;
    }
    case 'paper': {
      c.scale(Math.max(0.2, Math.abs(flip)), 1);
      c.fillStyle = flip < 0 ? '#e2d6bc' : '#f6eedb';
      c.beginPath(); c.moveTo(-r, -r * 0.7); c.lineTo(r * 0.8, -r * 0.85); c.lineTo(r, r * 0.6); c.lineTo(-r * 0.2, r * 0.8); c.lineTo(-r * 0.85, r * 0.5); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(120,96,60,.35)'; c.lineWidth = 0.5; c.stroke();
      return;
    }
    case 'flake': case 'coin': {
      // gold leaf: a thin sheet that flashes bright as it turns to the light
      const f = Math.abs(flip), sh = Math.pow(Math.max(0, flip), 6);
      c.scale(Math.max(0.12, f), 1);
      const g = c.createLinearGradient(-r, -r, r, r);
      g.addColorStop(0, '#fff3c0'); g.addColorStop(0.45, '#e6b44a'); g.addColorStop(1, '#9a6a1e');
      c.fillStyle = g;
      c.beginPath(); c.moveTo(-r * 0.9, -r * 0.5); c.quadraticCurveTo(0, -r * 0.8, r * 0.8, -r * 0.4); c.quadraticCurveTo(r, r * 0.2, r * 0.5, r * 0.7); c.quadraticCurveTo(-r * 0.4, r * 0.9, -r * 0.8, r * 0.3); c.closePath(); c.fill();
      if (sh > 0.05) { c.globalAlpha = a * sh; c.fillStyle = '#fffbe8'; c.fill(); }
      return;
    }
    case 'ink': { c.fillStyle = '#1e2a66'; c.beginPath(); c.ellipse(0, 0, r * 0.7, r, 0, 0, Math.PI * 2); c.fill(); return; }
    case 'inkSplat': {
      c.fillStyle = '#1e2a66';
      c.beginPath(); c.ellipse(0, 0, r * 0.6, r * 0.42, 0, 0, Math.PI * 2); c.fill();
      for (let i = 0; i < 4; i++) { const an = p.ph + i * 1.7, d = r * (0.75 + (i % 2) * 0.2); c.beginPath(); c.arc(Math.cos(an) * d, Math.sin(an) * d * 0.7, r * 0.12, 0, Math.PI * 2); c.fill(); }
      return;
    }
    default: softDot(c, r, '255,236,200', a * 0.5);
  }
}

if (typeof window !== 'undefined') (window as unknown as { hhUiFx: unknown }).hhUiFx = { uiBurst, uiAdvance: (s: number) => uiAdvance(s), shieldRects, count: () => parts.length };

/** Dev/screenshot helper: run the particle simulation forward by `sec` seconds right now. */
export function uiAdvance(sec: number) {
  for (let t = 0; t < sec; t += 1 / 60) for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.age += 1 / 60; if (p.age >= p.life) parts.splice(i, 1); else move(p, 1 / 60); }
  start();
}

// ------------------------------------------------------------------ small bursts on every interaction
let auto = false;
/**
 * Once: small pixel bursts on every press, toggle, slider drag, tab change, sheet, dialog and toast across the whole
 * interface (delegated listeners; screens can still throw their own bigger bursts): wood dust, a curl of shaving, a
 * scrap of paper, a glint on the gold buttons.
 */
export function installUiFxAuto() {
  if (auto || typeof document === 'undefined') return;
  auto = true;
  let lastSlide = 0;
  document.addEventListener('pointerdown', (e) => {
    const t = e.target as Element | null;
    const el = t?.closest?.('button, [role="button"], [role="switch"], a, label, .tag, .seg button, input[type="range"]');
    if (!el || el.matches('input[type="range"]')) return;
    // [fix25] a quiet ring of light where the finger came down (gold buttons add two small glints)
    uiBurst(el.matches('.btn.pillow.honey, .hh-btn-gold') ? 'pressGold' : 'press', e.clientX, e.clientY, 1);
  }, { capture: true, passive: true });
  document.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement | null;
    if (!t || t.type !== 'range') return;
    const now = performance.now();
    if (now - lastSlide < 90) return;
    lastSlide = now;
    const r = t.getBoundingClientRect(), k = (+t.value - +(t.min || 0)) / ((+(t.max || 100) - +(t.min || 0)) || 1);
    uiBurst('motes', r.left + r.width * k, r.top + r.height / 2, 1);
  }, { capture: true, passive: true });
  // sheets, dialogs and toasts arriving: paper scraps and dust where they land
  const mo = new MutationObserver((recs) => {
    for (const rec of recs) for (const n of rec.addedNodes) {
      if (!(n instanceof HTMLElement)) continue;
      const hit = n.matches('.sheet, .modal-back, .hh-toast, .lvup, .bp-back') ? n : null;
      if (!hit) continue;
      requestAnimationFrame(() => {
        const box = (hit.matches('.modal-back') ? hit.querySelector('.modal') : hit) as HTMLElement | null;
        if (!box) return;
        const r = box.getBoundingClientRect();
        if (hit.matches('.hh-toast') || hit.matches('.lvup')) return;
        void r; // [fix25] sheets and dialogs arrive quietly (their own motion is enough)
      });
    }
  });
  const root = document.getElementById('ui') ?? document.body;
  mo.observe(root, { childList: true, subtree: true });
}
