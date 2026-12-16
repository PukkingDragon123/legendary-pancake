// Full-screen transitions. Every kind is a lit 3D set on one WebGL overlay that plays with the game: it takes a
// still of the screen, leans on the live world's camera, focus and light, and takes a still of the new place before the
// reveal (src/ui/chrome/trans3d.ts lists the twenty; trans/ holds them). With calm motion (or no WebGL) a plain soft
// fade stands in. `mid` runs while the screen is fully covered; the reveal waits (covered, still gently moving) until
// the new place has drawn its first heavy frames; the promise resolves when the screen is clear again. What each
// change of place means picks its transition (panelTransition): going to sleep is the moon rising, the morning a
// sunrise, the shop wooden shutters, the book a page turning, travel clouds, the wardrobe velvet curtains; anything
// else takes the next of a gentle rotation that follows the time of day.
// Non-blocking flourishes: flourish('letterbox' | 'levelup' | 'sparkle').
//
// Wiring: installPanelTransitions() makes every change of `panel` (opening, closing, switching)
// play a transition picked by panelTransition(from, to). questionTransition() wipes one card (the
// interview), directorBlend() eases the 3D camera to a shot with letterbox bars.
import { sound } from '../../audio/sound.ts';
import { phase } from '../../game/night.ts';
import { level, save } from '../../game/store.ts';
import type { CamShot, Scene } from '../../world/scene.ts';
import { panel, sceneRef, type Panel } from '../state.ts';
import { hash } from '../real/paint.ts';
const smooth = (t: number) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
import { reducedMotion } from './swing.ts';
import { animate3D, canon3D, hold3D, hide3D, KINDS_3D, preview3D, type Kind3D, type Opts3D } from './trans3d.ts'; // every kind is a lit 3D set
import { preloadDom } from './trans/grab.ts';

export type TransitionKind = Kind3D;
export const TRANSITION_KINDS: TransitionKind[] = [...KINDS_3D];
export interface TransitionOpts {
  /** centre of the iris / clock / fireflies (CSS px); defaults to the middle of the screen */
  x?: number; y?: number;
  /** 1 = normal; 1.5 = faster */
  speed?: number;
  /** play it the other way round (pages turn back, the clock hand runs anticlockwise, curtains open the other way) */
  reverse?: boolean;
  /** limit to a rectangle of the screen (CSS px); used by questionTransition */
  rect?: { x: number; y: number; w: number; h: number };
}

// ------------------------------------------------------------------ the plain fade (calm motion, or no WebGL)

interface Run { W: number; H: number; k: number; rect?: { x0: number; y0: number; x1: number; y1: number } }

let cv: HTMLCanvasElement | null = null, ctx: CanvasRenderingContext2D | null = null;
let busy = false;

function ensure() {
  if (cv) return;
  cv = document.createElement('canvas');
  cv.className = 'hh-trans';
  Object.assign(cv.style, { position: 'fixed', left: '0', top: '0', zIndex: '60', pointerEvents: 'none', display: 'none' });
  document.body.appendChild(cv);
  ctx = cv.getContext('2d');
}
function setup(o: TransitionOpts): Run {
  ensure();
  const k = 1, W = Math.ceil(innerWidth), H = Math.ceil(innerHeight); // a flat colour: no need for device pixels
  cv!.width = W; cv!.height = H;
  cv!.style.width = `${W}px`; cv!.style.height = `${H}px`;
  cv!.style.display = 'block';
  const r: Run = { W, H, k };
  if (o.rect) r.rect = { x0: o.rect.x, y0: o.rect.y, x1: o.rect.x + o.rect.w, y1: o.rect.y + o.rect.h };
  return r;
}
/** a soft dusk fading in (in) or out (out), p 0..1 */
function paint(r: Run, phase: 'in' | 'out', p: number) {
  const g = ctx!;
  g.clearRect(0, 0, r.W, r.H);
  const e = smooth(p), a = phase === 'in' ? e : 1 - e;
  const X0 = r.rect?.x0 ?? 0, Y0 = r.rect?.y0 ?? 0, RW = r.rect ? r.rect.x1 - X0 : r.W, RH = r.rect ? r.rect.y1 - Y0 : r.H;
  const gr = g.createLinearGradient(0, Y0, 0, Y0 + RH);
  gr.addColorStop(0, `rgba(22,26,46,${a})`); gr.addColorStop(1, `rgba(40,40,70,${a})`);
  g.fillStyle = gr; g.fillRect(X0, Y0, RW, RH);
}

// ------------------------------------------------------------------ running

// [audio3] soft hand-made whooshes and real foley (sfx sprites): wood, cloth, paper, water, a match, chimes
type Main = ReturnType<typeof canon3D>;
const SOUND: Record<Main, [string, number, number?]> = {
  focus: ['whoosh_soft', 0.22, 0.85], leaves: ['leaf_rustle', 0.5], page: ['page_turn', 0.55], shutters: ['door_close', 0.4, 1.15], curtain: ['whoosh_cloth', 0.5],
  iris: ['place_metal', 0.3, 0.8], mosaic: ['tick_wood', 0.45], clock: ['clock_wind', 0.35, 1.2], blueprint: ['paper_rustle', 0.45], moon: ['chime_sweep', 0.3, 0.8],
  sunrise: ['bird_song', 0.3], candle: ['match_strike', 0.35], fireflies: ['sparkle_fizz', 0.3], clouds: ['wind_gust', 0.28, 1.15], snow: ['star_shimmer', 0.3, 0.9],
  rain: ['hop_wet', 0.35, 0.8], ripple: ['hop_wet', 0.4, 0.65], ink: ['whoosh_soft', 0.3, 0.7], dream: ['chime_sweep', 0.35, 1.1], feathers: ['feather_ruffle', 0.45],
};
/** seconds to cover and to uncover (unhurried, never slow: the reveal half carries most of the motion) */
const DUR: Record<Main, [number, number]> = {
  focus: [0.6, 0.8], leaves: [0.85, 1.0], page: [0.55, 1.0], shutters: [0.8, 0.9], curtain: [0.75, 0.85], iris: [0.7, 0.8], mosaic: [0.85, 0.95], clock: [0.85, 0.9],
  blueprint: [0.8, 0.85], moon: [1.0, 1.0], sunrise: [0.8, 1.0], candle: [1.0, 1.0], fireflies: [1.0, 1.0], clouds: [0.9, 1.0], snow: [0.95, 1.0], rain: [0.9, 1.0],
  ripple: [0.9, 1.0], ink: [0.9, 1.0], dream: [0.95, 1.0], feathers: [0.9, 1.0],
};
/** a kind's [cover, uncover] seconds at normal speed */
export const transitionTiming = (kind: TransitionKind): [number, number] => DUR[canon3D(kind)];
const FADE: [number, number] = [0.35, 0.4];

function animate(r: Run, phase: 'in' | 'out', dur: number): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const t0 = performance.now();
    const finish = () => { if (done) return; done = true; resolve(); };
    const frame = (now: number) => {
      if (done) return;
      const p = Math.min(1, (now - t0) / 1000 / dur);
      paint(r, phase, p);
      if (p >= 1) finish(); else requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    // animation frames stall in background tabs: never let the change of place depend on them
    setTimeout(() => { if (!done) { paint(r, phase, 1); finish(); } }, dur * 1000 + 350);
  });
}

/**
 * Wait, while the screen is covered, until the new place has drawn its first frames: a new 3D place compiles its
 * shaders and uploads its textures on its first frames, and those long frames must not land on the reveal.
 */
function settled(): Promise<void> {
  return new Promise((res) => {
    const t0 = performance.now();
    let n = 0, last = t0;
    const step = (now: number) => {
      const long = now - last > 40;
      last = now;
      n = long ? 0 : n + 1;
      // two smooth frames in a row (at least 110 ms in all), or give up waiting after 1.5 s
      if ((n >= 2 && now - t0 > 110) || now - t0 > 1500) res(); else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    setTimeout(res, 1600); // animation frames stall in background tabs
  });
}

/** loading veils a new place shows until its 3D is in (the bedroom's night veil) */
const VEILS = '.bd-veil';
const veiled = () => {
  for (const e of document.querySelectorAll<HTMLElement>(VEILS)) {
    if (!e.isConnected || !e.getClientRects().length) continue;
    const s = getComputedStyle(e);
    if (s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.02) return true;
  }
  return false;
};
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/**
 * While the new place is still loading (a 3D stage whose models are not in, or a loading veil), stay covered, up to
 * 4 s: the still taken for the reveal is then of the place itself, not of its empty set or its veil.
 */
async function unveiled(): Promise<void> {
  const t0 = performance.now();
  let waited = false;
  try {
    const st = (sceneRef.current as unknown as { stage?: { ready?: Promise<unknown> } } | null)?.stage;
    if (st?.ready) {
      let done = false;
      void st.ready.then(() => { done = true; }, () => { done = true; });
      await Promise.resolve();
      if (!done) { waited = true; await Promise.race([st.ready.catch(() => undefined), wait(3500)]); }
    }
  } catch { /* no scene */ }
  while (veiled() && performance.now() - t0 < 4000) { waited = true; await wait(60); }
  if (waited) await settled();
  await camStill();
}
/**
 * The new place often swings its camera to a view of its own as it opens: wait (up to 0.9 s) until the world's camera
 * has come to rest, so the still taken for the reveal matches the live world it hands over to (no jump, no doubled edges).
 */
function camStill(): Promise<void> {
  const cam = (sceneRef.current as unknown as { stage?: { camera?: { matrixWorld: { elements: ArrayLike<number> } } } | null; camera?: { matrixWorld: { elements: ArrayLike<number> } } } | null);
  const get = () => (cam?.stage?.camera ?? cam?.camera)?.matrixWorld.elements;
  if (!get()) return Promise.resolve();
  return new Promise((res) => {
    const t0 = performance.now();
    let prev = Array.from(get()!), calm = 0;
    const step = () => {
      const e = get();
      if (!e) { res(); return; }
      let d = 0;
      for (let i = 0; i < 16; i++) d = Math.max(d, Math.abs(e[i] - prev[i]) * (i >= 12 ? 1 : 4));
      prev = Array.from(e);
      calm = d < 0.004 ? calm + 1 : 0;
      if (calm >= 3 || performance.now() - t0 > 900) res(); else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    setTimeout(res, 1000);
  });
}

const o3 = (o: TransitionOpts): Opts3D => ({ rev: o.reverse, x: o.x, y: o.y, rect: o.rect });
const play = (kind: TransitionKind) => { const s = SOUND[canon3D(kind)]; if (s) try { sound.play(s[0], { volume: s[1], rate: s[2] ?? 1, gap: 80 }); } catch { /* not ready */ } };

/** Cover the screen with a transition, run `mid`, then reveal the new place. */
export async function transition(kind: TransitionKind, mid?: () => void | Promise<void>, o: TransitionOpts = {}): Promise<void> {
  if (typeof document === 'undefined' || busy) { await mid?.(); return; }
  busy = true;
  try {
    if (!reducedMotion()) {
      play(kind);
      const [din, dout] = DUR[canon3D(kind)].map((d) => (d * 1000) / (o.speed ?? 1));
      if (await animate3D(kind, 'in', din, o3(o))) {
        hold3D(kind);
        try { await mid?.(); } catch (e) { console.warn('transition mid failed', e); }
        preloadDom(); // the new place's images, decoded for its still while it settles
        await settled();
        await unveiled();
        if (canon3D(kind) === 'page') try { sound.play('ui_page', { volume: 0.35, gap: 80 }); } catch { /* */ }
        await animate3D(kind, 'out', dout);
        return;
      }
      hide3D(); // no WebGL for the overlay: the plain fade instead
    }
    const r = setup(o);
    cv!.style.pointerEvents = 'auto'; // no double taps while covered
    const [din, dout] = FADE.map((d) => d / (o.speed ?? 1));
    await animate(r, 'in', din);
    try { await mid?.(); } catch (e) { console.warn('transition mid failed', e); }
    await settled();
    cv!.style.pointerEvents = 'none';
    await animate(r, 'out', dout);
  } finally {
    busy = false;
    if (cv) { ctx?.clearRect(0, 0, cv.width, cv.height); cv.style.display = 'none'; cv.style.pointerEvents = 'none'; }
  }
}

/**
 * Start fully covered and reveal: for changes that already happened (the night falling, the
 * morning arriving). Paints the covered frame synchronously, so it is up before the next paint.
 */
export async function reveal(kind: TransitionKind, o: TransitionOpts = {}): Promise<void> {
  if (typeof document === 'undefined' || busy) return;
  busy = true;
  try {
    if (!reducedMotion()) {
      hold3D(kind, o3(o));
      play(kind);
      await new Promise((res) => setTimeout(res, 160));
      if (await animate3D(kind, 'out', (DUR[canon3D(kind)][1] * 1000) / (o.speed ?? 1))) return;
      hide3D();
    }
    const r = setup(o);
    paint(r, 'in', 1);
    await new Promise((res) => setTimeout(res, 160));
    await animate(r, 'out', FADE[1] / (o.speed ?? 1));
  } finally {
    busy = false;
    if (cv) { ctx?.clearRect(0, 0, cv.width, cv.height); cv.style.display = 'none'; }
  }
}

/** True while a transition covers (or is uncovering) the screen. */
export const transitioning = () => busy;

/** Dev/screenshot helper: draw one still frame of a transition and leave it on screen (`t`: the wall clock, s). */
export function previewTransition(kind: TransitionKind, phase: 'in' | 'out', p: number, t = 0.6, o: TransitionOpts = {}) {
  if (preview3D(kind, (phase === 'in' ? 0 : 1) + p, o3(o), t)) return;
  const r = setup(o);
  paint(r, phase, p);
}
export function clearTransition() { hide3D(); if (cv) { ctx?.clearRect(0, 0, cv.width, cv.height); cv.style.display = 'none'; } }

// ------------------------------------------------------------------ which transition for which change of place

const OPEN: Partial<Record<NonNullable<Panel>, [TransitionKind, TransitionOpts?]>> = {
  sleep: ['moon'], night: ['moon'], clock: ['clock'], book: ['page'], build: ['blueprint'], decorate: ['blueprint'], shop: ['shutters'], wardrobe: ['curtain'],
  map: ['clouds'], quests: ['mosaic', { speed: 1.15 }], settings: ['iris', { speed: 1.15 }], breathe: ['feathers'],
};
const CLOSE: Partial<Record<NonNullable<Panel>, [TransitionKind, TransitionOpts?]>> = {
  sleep: ['candle', { speed: 1.15 }], night: ['sunrise'], clock: ['clock', { reverse: true, speed: 1.2 }], book: ['page', { reverse: true, speed: 1.1 }],
  build: ['blueprint', { speed: 1.2 }], decorate: ['blueprint', { speed: 1.2 }], shop: ['shutters', { speed: 1.1 }], wardrobe: ['curtain', { speed: 1.15 }],
  map: ['clouds', { speed: 1.1 }], quests: ['mosaic', { reverse: true, speed: 1.25 }], settings: ['iris', { speed: 1.25 }], breathe: ['feathers', { speed: 1.15 }],
};
/** the rotation for every other change of place: daylight ones by day, night ones after dusk */
const DAY: TransitionKind[] = ['focus', 'leaves', 'ripple', 'dream', 'rain', 'ink', 'snow'];
const NIGHT: TransitionKind[] = ['fireflies', 'dream', 'ink', 'ripple', 'focus', 'candle', 'snow'];
let turn = 0;
function rotation(): TransitionKind {
  let night = 0;
  try { night = (sceneRef.current as unknown as { sky?: { night?: number } } | null)?.sky?.night ?? 0; } catch { /* */ }
  const list = night > 0.5 ? NIGHT : DAY;
  return list[turn++ % list.length];
}
/** The transition (and options) for a change of place, or null for none. */
export function panelTransition(from: Panel, to: Panel): [TransitionKind, TransitionOpts] | null {
  if (from === to) return null;
  const pick = to ? OPEN[to] : from ? CLOSE[from] : undefined;
  if (!pick) return to || from ? [rotation(), { speed: 1.2 }] : null;
  return [pick[0], { ...(pick[1] ?? {}) }];
}

let installed = false;
/**
 * Make every change of `panel` (open, close, switch) play its transition: assignments made while
 * no transition runs are held until the screen is covered. Also: the night falls with stars when
 * Pip leaves, the morning rises with the sun, level-ups burst, and camera view changes get
 * letterbox bars. Safe to call more than once.
 */
export function installPanelTransitions() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  const d = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(panel), 'value');
  if (d?.get && d.set) {
    const get = d.get, put = d.set;
    let pending: { v: Panel } | null = null;
    const eligible = () => {
      try { return save.peek().onboarded && phase.peek() === 'day' && document.visibilityState === 'visible' && !(window as unknown as { __chromeHold?: boolean }).__chromeHold; } catch { return false; }
    };
    Object.defineProperty(panel, 'value', {
      configurable: true,
      get() { return get.call(this); },
      set(v: Panel) {
        if (pending) { pending.v = v; return; }           // a later change wins while one is pending
        const from = panel.peek();
        const k = busy || !eligible() ? null : panelTransition(from, v);
        if (!k) { put.call(this, v); return; }
        pending = { v };
        void transition(k[0], () => { const t = pending!.v; pending = null; put.call(panel, t); }, k[1]);
      },
    });
  }
  // the night and the morning
  let ph = phase.peek();
  phase.subscribe((v) => {
    const was = ph; ph = v;
    if (was === v) return;
    if (v === 'morning' && (was === 'ringing' || was === 'sleeping')) void reveal('sunrise', { x: innerWidth * 0.5 });
  });
  // level-ups burst with light
  let lv = level.peek().level;
  level.subscribe((l) => { if (l.level > lv) flourish('levelup'); lv = l.level; });
  // camera view changes get cinematic letterbox bars
  const hookScene = () => {
    const sc = sceneRef.current;
    if (!sc) { setTimeout(hookScene, 500); return; }
    const setView = sc.setView.bind(sc);
    sc.setView = (v) => { const was = sc.view; setView(v); if (was !== v && !busy && phase.peek() !== 'sleeping') flourish('letterbox'); };
  };
  hookScene();
}

// ------------------------------------------------------------------ local wipes (the interview's cards)

/** Wipe one rectangle (e.g. the interview clipboard page) with a quick transition, swapping its content in `mid`. */
export function questionTransition(mid?: () => void | Promise<void>, o: { rect?: DOMRect | { x: number; y: number; width: number; height: number }; kind?: TransitionKind; reverse?: boolean; speed?: number } = {}): Promise<void> {
  const rc = o.rect;
  const rect = rc ? { x: rc.x, y: rc.y, w: rc.width, h: rc.height } : undefined;
  return transition(o.kind ?? 'mosaic', mid, { rect, reverse: o.reverse, speed: o.speed ?? 1.8 });
}

// ------------------------------------------------------------------ flourishes (non-blocking overlays)

let fcv: HTMLCanvasElement | null = null, fctx: CanvasRenderingContext2D | null = null, fraf = 0;
interface Fl { kind: 'letterbox' | 'levelup' | 'sparkle'; t0: number; dur: number; x: number; y: number }
const flList: Fl[] = [];
function fensure() {
  if (fcv) return;
  fcv = document.createElement('canvas');
  fcv.className = 'hh-flourish';
  Object.assign(fcv.style, { position: 'fixed', left: '0', top: '0', zIndex: '55', pointerEvents: 'none', display: 'none' });
  document.body.appendChild(fcv);
  fctx = fcv.getContext('2d');
}
/** A short flourish over everything that does not block input: letterbox bars, a level-up burst, a sparkle pop. */
export function flourish(kind: Fl['kind'], o: { x?: number; y?: number } = {}) {
  if (typeof document === 'undefined' || reducedMotion()) return;
  fensure();
  const dur = kind === 'letterbox' ? 1.5 : kind === 'levelup' ? 1.1 : 0.6;
  const ex = flList.find((f) => f.kind === kind);
  if (ex && kind === 'letterbox') { ex.t0 = Math.min(ex.t0, performance.now() - 0.3 * 1000); return; }
  flList.push({ kind, t0: performance.now(), dur, x: o.x ?? innerWidth / 2, y: o.y ?? innerHeight * 0.42 });
  if (!fraf) fraf = requestAnimationFrame(floop);
}
function floop(now: number) {
  fraf = 0;
  const k = Math.min(2, Math.max(1, devicePixelRatio || 1)), W = Math.ceil(innerWidth), H = Math.ceil(innerHeight);
  if (fcv!.width !== Math.round(W * k) || fcv!.height !== Math.round(H * k)) { fcv!.width = Math.round(W * k); fcv!.height = Math.round(H * k); fcv!.style.width = `${W}px`; fcv!.style.height = `${H}px`; }
  fcv!.style.display = 'block';
  const g = fctx!;
  g.setTransform(k, 0, 0, k, 0, 0);
  g.clearRect(0, 0, W, H);
  for (let i = flList.length - 1; i >= 0; i--) {
    const f = flList[i], t = (now - f.t0) / 1000 / f.dur;
    if (t >= 1) { flList.splice(i, 1); continue; }
    if (f.kind === 'letterbox') {
      // bars slide in, hold while the camera moves, slide out
      const kk = t < 0.2 ? smooth(t / 0.2) : t > 0.78 ? 1 - smooth((t - 0.78) / 0.22) : 1;
      const bh = kk * Math.min(52, H * 0.075);
      if (bh > 0.5) {
        g.fillStyle = '#0e1220'; g.fillRect(0, 0, W, bh); g.fillRect(0, H - bh, W, bh);
        g.fillStyle = 'rgba(216,160,64,.8)'; g.fillRect(0, bh - 1.5, W, 1.5); g.fillRect(0, H - bh, W, 1.5);
      }
    } else if (f.kind === 'levelup') {
      // soft rings of light and rays bursting from the point, then glints
      const R = smooth(t) * Math.hypot(W, H) * 0.6;
      g.globalAlpha = 1 - t;
      for (let kk = 0; kk < 3; kk++) {
        const rr = R - kk * 16;
        if (rr <= 0) continue;
        g.strokeStyle = ['rgba(255,226,150,.9)', 'rgba(255,190,90,.7)', 'rgba(255,250,236,.6)'][kk]; g.lineWidth = 5 - kk;
        g.beginPath(); g.arc(f.x, f.y, rr, 0, Math.PI * 2); g.stroke();
      }
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.2, gr = g.createLinearGradient(f.x, f.y, f.x + Math.cos(a) * R * 0.8, f.y + Math.sin(a) * R * 0.8);
        gr.addColorStop(0, 'rgba(255,236,170,0)'); gr.addColorStop(0.5, 'rgba(255,236,170,.6)'); gr.addColorStop(1, 'rgba(255,236,170,0)');
        g.strokeStyle = gr; g.lineWidth = 3; g.beginPath(); g.moveTo(f.x + Math.cos(a) * R * 0.25, f.y + Math.sin(a) * R * 0.25); g.lineTo(f.x + Math.cos(a) * R * 0.8, f.y + Math.sin(a) * R * 0.8); g.stroke();
      }
      for (let i = 0; i < 10; i++) {
        const a = i * 2.39996, d = R * (0.4 + hash(i, 1, 5) * 0.5);
        if (Math.sin(t * 20 + i) < -0.3) continue;
        glint(g, f.x + Math.cos(a) * d, f.y + Math.sin(a) * d, 7);
      }
      g.globalAlpha = 1;
    } else {
      const R = smooth(t) * 22;
      g.globalAlpha = 1 - t;
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; glint(g, f.x + Math.cos(a) * R, f.y + Math.sin(a) * R, 6); }
      g.globalAlpha = 1;
    }
  }
  if (flList.length) fraf = requestAnimationFrame(floop);
  else fcv!.style.display = 'none';
}
function glint(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, 'rgba(255,250,230,.95)'); gr.addColorStop(1, 'rgba(255,230,160,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(255,252,236,.95)';
  for (const a of [0, Math.PI / 2]) { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(-r * 1.3, 0); g.quadraticCurveTo(0, -r * 0.16, r * 1.3, 0); g.quadraticCurveTo(0, r * 0.16, -r * 1.3, 0); g.fill(); g.restore(); }
}

// ------------------------------------------------------------------ camera: ease the 3D camera to a shot

/**
 * Take the camera from where it is to `to` over `ms` (ease in-out), with letterbox bars, then hand
 * it back to the scene (or hold the shot while `hold` is true). Resolves when the move is done.
 */
export function directorBlend(scene: Scene, to: CamShot, ms = 1200, o: { hold?: boolean; bars?: boolean } = {}): Promise<void> {
  const c = (scene as unknown as { cur?: { yaw: number; pitch: number; dist: number; target: CamShot['target'] } }).cur;
  if (!c) { return Promise.resolve(); }
  const from = { yaw: c.yaw, pitch: c.pitch, dist: c.dist, target: c.target.clone() };
  let dy = to.yaw - from.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
  if (o.bars !== false) flourish('letterbox');
  const t0 = performance.now();
  const prev = scene.director;
  return new Promise((done) => {
    let fin = false;
    scene.director = () => {
      const k = clamp((performance.now() - t0) / ms, 0, 1), e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
      const shot: CamShot = { yaw: from.yaw + dy * e, pitch: from.pitch + (to.pitch - from.pitch) * e, dist: from.dist + (to.dist - from.dist) * e, target: from.target.clone().lerp(to.target, e), fov: to.fov, snap: true };
      if (k >= 1 && !fin) { fin = true; if (!o.hold) setTimeout(() => { if (scene.director) scene.director = prev; }, 0); done(); }
      return shot;
    };
  });
}

// dev: play any kind over a real change of place (window.hhTrans.run('page', 'book')), for looking at it in the game
if (import.meta.env.DEV && typeof window !== 'undefined') {
  const w = window as unknown as { hhTrans?: Record<string, unknown> };
  const put = () => {
    w.hhTrans ??= {};
    w.hhTrans.run = (kind: TransitionKind, to: Panel, o: TransitionOpts = {}) => transition(kind, () => { panel.value = to; }, o);
    w.hhTrans.pick = panelTransition;
  };
  put();
  setTimeout(put, 0);
}
