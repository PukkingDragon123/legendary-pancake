// Every screen transition as a small lit 3D set on one WebGL overlay (one renderer, one camera, ACES tone mapping)
// that plays WITH the game: each takes a still of the screen as it was (the world and the interface over it, see
// trans/grab.ts) and, once the new place has drawn, a still of that; and each can lean on the live world itself (its
// real camera pushes in, its real depth of field racks out, its light falls to night) while it plays. The twenty:
//
//   page       the screen itself is a paper page: it lifts at the corner, curls over (lit back, shadow) onto the new place
//   shutters   walnut louvred shutters on brass hinges swing shut over the live world, light through the louvres
//   curtain    heavy velvet drawn on a brass rail, its folds gathering and falling open
//   iris       a brushed-steel iris in a brass bezel closes over the actual frame, the world pushing in behind it
//   mosaic     the screen breaks into thick walnut tiles that flip over in a wave and land with the new place on them
//   clock      a brass hand sweeps round, laying a guilloche enamel dial over the screen, then sweeping it away
//   blueprint  a scan line redraws the screen as a cyanotype of itself; the new place is redrawn back into colour
//   moon       the scene grades to night under a rising, cratered moon and stars (the world's own light falls too)
//   sunrise    dawn: light shafts through the scene's own silhouettes from a rising sun, flooding gold
//   candle     lit by one candle as the lights go down; snuffed (smoke in the moonlight), relit on the new place
//   fireflies  dusk falls; fireflies light warm pools on the scene, gather into a glow and scatter onto the new place
//   focus      the lens racks out of focus (the world's real depth of field too), bokeh blooming; racks into the new place
//   leaves     the camera pushes through the oak's leaves (the real camera), out the other side into the next place
//   clouds     the camera climbs into lit cumulus and comes down through them into the new place
//   snow       frost creeps over the glass from its edges, the world blurring behind it; it melts off the new place
//   rain       rain on the window: drops lens the scene, the glass fogs, the new place clears behind it
//   ripple     a drop falls into a still pond that holds the scene; the rings refract it and settle on the new one
//   ink        indigo ink blooms through the water over the screen and clears off the new place
//   dream      the scene is caught in a glass bubble that floats away; a new bubble brings the next place
//   feathers   down and barred owl feathers drift across as the scene softens to cream
//
// Every pose is a pure function of the run's clock T (0..1 covering, 1..2 uncovering): at T = 1 the screen is covered.
// The sets are built and compiled in idle time after loading (prewarm3D), one per idle slice; anything not ready is
// built on first use. Nothing is allocated per frame; screen passes are a handful of texture taps.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { GameAsk, Kit, Run, Set3D, Shots } from './trans/kit.ts';
import { KEY_DIR } from './trans/kit.ts';
import { gameFrame, gameOn, gfx, neutral, preloadDom, shot, take, type Shot } from './trans/grab.ts';
import { noise } from './trans/screen.ts';
import { blueprint, candle, clouds, dream, fireflies, focus, ink, moon, rain, ripple, snow, sunrise } from './trans/passes.ts';
import { clock, curtain, iris, mosaic, page, shutters } from './trans/solids.ts';
import { feathers, leaves } from './trans/drift.ts';

/** the twenty */
const MAIN = ['focus', 'leaves', 'page', 'shutters', 'curtain', 'iris', 'mosaic', 'clock', 'blueprint', 'moon', 'sunrise', 'candle', 'fireflies', 'clouds', 'snow', 'rain', 'ripple', 'ink', 'dream', 'feathers'] as const;
type Main = (typeof MAIN)[number];
/** older names callers may still use */
const ALIAS = { dither: 'focus', fade: 'focus', blinds: 'shutters', acorns: 'shutters', stars: 'clouds', plumes: 'feathers', branch: 'leaves' } as const;
export type Kind3D = Main | keyof typeof ALIAS;
const BUILD: Record<Main, (k: Kit) => Set3D> = { focus, leaves, page, shutters, curtain, iris, mosaic, clock, blueprint, moon, sunrise, candle, fireflies, clouds, snow, rain, ripple, ink, dream, feathers };
export const KINDS_3D: Kind3D[] = [...MAIN];
export const is3D = (k: string): k is Kind3D => k in BUILD || k in ALIAS;
export const canon3D = (k: Kind3D): Main => (k in ALIAS ? ALIAS[k as keyof typeof ALIAS] : (k as Main));

export interface Opts3D {
  /** play it the other way round (pages turn back, the hand runs anticlockwise, the wave starts at the other end) */
  rev?: boolean;
  /** the centre (CSS px): the iris closes on it, the clock turns round it, the fireflies gather at it, the drop falls on it */
  x?: number; y?: number;
  /** only cover this rectangle of the screen (CSS px) */
  rect?: { x: number; y: number; w: number; h: number };
}

/** a still's texture on the overlay (remade when the still changes size) */
function stillTex(s: Shot, cur: THREE.Texture | null): THREE.CanvasTexture {
  let t = cur as THREE.CanvasTexture | null;
  if (!t || t.image !== s.canvas || t.userData.w !== s.w || t.userData.h !== s.h) {
    t?.dispose();
    t = new THREE.CanvasTexture(s.canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.userData.w = s.w; t.userData.h = s.h;
  }
  t.needsUpdate = true;
  return t;
}

class Trans3D {
  readonly canvas: HTMLCanvasElement;
  private r: THREE.WebGLRenderer;
  private sets = new Map<string, Set3D>();
  readonly kit: Kit;
  private W = 0; private H = 0; private px = 0;
  /** resolution scale under the device's own (lowered on a device that cannot keep up) */
  scale = 1;
  readonly old = shot();
  readonly nu = shot();

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'hh-trans3d';
    Object.assign(this.canvas.style, { position: 'fixed', left: '0', top: '0', width: '100vw', height: '100vh', zIndex: '61', pointerEvents: 'none', display: 'none' });
    document.body.appendChild(this.canvas);
    const dpr = devicePixelRatio || 1;
    // a phone's dense screen is smooth enough without multisampling; a plain 1x screen gets it
    this.r = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: dpr < 1.75, premultipliedAlpha: true, stencil: false, powerPreference: 'high-performance' });
    this.r.setClearColor(0x000000, 0);
    this.r.toneMapping = THREE.ACESFilmicToneMapping;
    this.r.toneMappingExposure = 1.1;
    this.r.outputColorSpace = THREE.SRGBColorSpace;
    // The game's ink (gfx/ink.ts) patches three's opaque_fragment chunk so opaque materials write an ink class into
    // alpha instead of 1. Here alpha is coverage over the page, so this renderer compiles its own programs from the
    // unpatched chunk (as onboard/overlay3d.ts does), or every solid thing would come out a third opaque.
    const SC = THREE.ShaderChunk as unknown as Record<string, string> & { __hhInkOrig?: string };
    const plain = <A extends unknown[], R>(f: (...a: A) => R) => (...a: A): R => {
      const cur = SC.opaque_fragment;
      if (SC.__hhInkOrig) SC.opaque_fragment = SC.__hhInkOrig;
      try { return f(...a); } finally { SC.opaque_fragment = cur; }
    };
    this.r.render = plain(this.r.render.bind(this.r));
    this.r.compile = plain(this.r.compile.bind(this.r));
    let env: THREE.Texture | null = null;
    try { const pm = new THREE.PMREMGenerator(this.r); env = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); } catch { /* no reflections */ }
    const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    const shots: Shots = { tOld: { value: null }, tNew: { value: null }, uHasOld: { value: 0 }, uHasNew: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, tNoise: { value: noise() } };
    this.kit = { cam, env, run: { rev: false, cx: 0.5, cy: 0.5 }, key: KEY_DIR, shots };
    const nav = navigator as Navigator & { deviceMemory?: number };
    if ((nav.deviceMemory ?? 8) <= 2) this.scale = 0.8;
  }

  private size(cap = 1.5) {
    const k = Math.min(cap, devicePixelRatio || 1) * this.scale; // a transition is in motion: 1.5x is plenty
    const W = innerWidth, H = innerHeight;
    if (W === this.W && H === this.H && k === this.px) return;
    this.W = W; this.H = H; this.px = k;
    this.r.setPixelRatio(k);
    this.r.setSize(W, H, false);
    this.r.getDrawingBufferSize(this.kit.shots.uRes.value);
    this.kit.cam.aspect = W / H;
    this.kit.cam.updateProjectionMatrix();
  }
  set(kind: Kind3D): Set3D {
    const c = canon3D(kind);
    let s = this.sets.get(c);
    if (!s) { s = BUILD[c](this.kit); this.sets.set(c, s); }
    return s;
  }
  opts(o: Opts3D = {}) {
    const run: Run = this.kit.run;
    run.rev = !!o.rev;
    run.cx = o.x !== undefined ? o.x / Math.max(1, innerWidth) : 0.5;
    run.cy = o.y !== undefined ? o.y / Math.max(1, innerHeight) : 0.5;
    const rc = o.rect;
    this.canvas.style.clipPath = rc ? `inset(${rc.y}px ${Math.max(0, innerWidth - rc.x - rc.w)}px ${Math.max(0, innerHeight - rc.y - rc.h)}px ${rc.x}px)` : '';
  }
  /** take a still of the screen as it is now: 'old' (as a transition begins) or 'new' (the new place, before the reveal) */
  grab(which: 'old' | 'new') {
    const s = which === 'old' ? this.old : this.nu, sh = this.kit.shots;
    if (which === 'old') { sh.uHasOld.value = 0; sh.uHasNew.value = 0; } else sh.uHasNew.value = 0;
    const k = Math.min(1.25, devicePixelRatio || 1) * this.scale;
    take(s, k, () => {
      if (which === 'old') { sh.tOld.value = stillTex(s, sh.tOld.value); sh.uHasOld.value = 1; }
      else { sh.tNew.value = stillTex(s, sh.tNew.value); sh.uHasNew.value = 1; }
    }, which === 'old' ? 60 : 160);
  }
  /** forget the stills (a run is over) */
  drop() { const sh = this.kit.shots; sh.uHasOld.value = 0; sh.uHasNew.value = 0; }
  /** draw the frame for clock T (0..2) at wall time `time` (s); `game`: lean on the live game too */
  draw(kind: Kind3D, T: number, time: number, game = false) {
    if (import.meta.env.DEV) { const w = window as unknown as Dev; w.__transT = T; w.__transN = (w.__transN ?? 0) + 1; }
    const s = this.set(kind);
    this.size(s.px ?? 1.5);
    s.pose(T, time);
    if (game) { neutral(gfx); s.game?.(T, gfx as GameAsk); gameFrame(); }
    this.r.render(s.scene, this.kit.cam);
  }
  /** build a set, upload everything and compile its shaders now (so its first run has no hitch) */
  warm(kind: Kind3D) {
    const s = this.set(kind);
    this.size(s.px ?? 1.5);
    s.scene.traverse((o) => { o.visible = true; });
    this.r.compile(s.scene, this.kit.cam);
    // one real frame (hidden) uploads the geometry and instance buffers too
    s.pose(0.6, 0);
    this.r.render(s.scene, this.kit.cam);
    this.r.clear();
  }
  show(on: boolean) { this.canvas.style.display = on ? 'block' : 'none'; this.canvas.style.pointerEvents = on ? 'auto' : 'none'; }
  /** wait for the GPU (for measuring) */
  sync() { const gl = this.r.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, PX); }
}
const PX = new Uint8Array(4);

let runner: Trans3D | null = null;
let runId = 0;
let failed = false;
/** the overlay (made on first use); null if WebGL is not available */
function get(): Trans3D | null {
  if (runner || failed) return runner;
  try { runner = new Trans3D(); } catch (e) { console.warn('3D transitions unavailable', e); failed = true; }
  return runner;
}

type Dev = { hhTrans?: { log?: boolean; seek?: number | null }; __transT?: number; __transN?: number };
/** dev: a run's clock can be set by hand (hhTrans.seek = T, 0..2) to look at its frames in the real game, live */
const devClock = () => (import.meta.env.DEV && typeof window !== 'undefined' ? (window as unknown as Dev).hhTrans : undefined);
/** a device that cannot keep up: draw the next frames at a lower resolution (down to 70%) */
function adapt(tr: Trans3D, dts: number[]) {
  if (dts.length < 8) return;
  const s = dts.slice(-8).sort((a, b) => a - b)[4];
  if (s > 24 && tr.scale > 0.7) tr.scale = Math.max(0.7, tr.scale - 0.15);
}

let holdRaf = 0;
function stopHold() { if (holdRaf) cancelAnimationFrame(holdRaf); holdRaf = 0; }

/**
 * Animate one half of a transition: 'in' covers (T 0..1; it takes the still of the screen first), 'out' uncovers
 * (T 1..2; it takes the still of the new place first). Resolves at the end.
 */
export function animate3D(kind: Kind3D, half: 'in' | 'out', ms: number, o?: Opts3D): Promise<boolean> {
  const tr = get();
  if (!tr) return Promise.resolve(false);
  stopHold();
  if (o) tr.opts(o);
  gameOn(true);
  if (half === 'in') tr.grab('old'); else tr.grab('new');
  tr.show(true);
  const id = ++runId;
  const dts: number[] = [];
  return new Promise((res) => {
    let over = false;
    const end = (ok: boolean) => {
      if (over) return; over = true;
      if (half === 'out' && id === runId) { tr.show(false); gameOn(false); tr.drop(); }
      if (import.meta.env.DEV && (window as unknown as Dev).hhTrans?.log && dts.length) {
        const s = [...dts].sort((a, b) => a - b);
        console.log(`[trans] ${kind} ${half}: ${dts.length} frames, median ${s[s.length >> 1].toFixed(1)} ms, worst ${s[s.length - 1].toFixed(1)} ms`);
      }
      res(ok);
    };
    const t0 = performance.now();
    let last = 0;
    const dev = devClock();
    const seek = () => (dev && typeof dev.seek === 'number' ? Math.max(0, Math.min(1, dev.seek - (half === 'in' ? 0 : 1))) : -1);
    const step = (now: number) => {
      if (over) return;
      if (last && seek() < 0) { dts.push(now - last); adapt(tr, dts); } // (a dev clock set by hand is not a slow device)
      last = now;
      const sk = seek();
      const k = sk >= 0 ? sk : Math.min(1, (now - t0) / ms);
      try { tr.draw(kind, (half === 'in' ? 0 : 1) + k, now / 1000, true); } catch (e) { console.warn('3D transition frame failed', e); end(false); return; }
      if (k < 1) requestAnimationFrame(step); else end(true);
    };
    requestAnimationFrame(step);
    // animation frames stall in background tabs: never let the change of place wait on them
    const guard = () => { if (seek() >= 0) setTimeout(guard, ms + 600); else end(true); };
    setTimeout(guard, ms + 600);
  });
}
/** Get the transitions ready in idle moments after the game has loaded: one set per idle slice. */
export function prewarm3D() {
  if (typeof window === 'undefined') return;
  const idle = (f: () => void) => ((window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => void }).requestIdleCallback ?? ((g: () => void) => setTimeout(g, 200)))(f, { timeout: 4000 });
  // the ones the game plays most first
  const kinds: Kind3D[] = ['focus', 'leaves', 'shutters', 'page', 'moon', 'clouds', 'mosaic', 'curtain', 'blueprint', 'feathers', 'sunrise', 'clock', 'iris', 'dream', 'fireflies', 'ripple', 'ink', 'rain', 'snow', 'candle'];
  const next = () => {
    const k = kinds.shift(); if (!k) { preloadDom(); return; }
    const tr = get(); if (!tr) return;
    if (tr.canvas.style.display === 'block') { kinds.unshift(k); setTimeout(() => idle(next), 500); return; } // a transition is playing
    try { tr.warm(k); } catch (e) { console.warn('transition warm-up failed', k, e); }
    idle(next);
  };
  idle(next);
}
/** hold the covered frame (while the swap in the middle runs), still moving gently, until the reveal starts */
export function hold3D(kind: Kind3D, o?: Opts3D) {
  const tr = get(); if (!tr) return;
  if (o) tr.opts(o);
  tr.show(true);
  stopHold();
  const f = (now: number) => { try { tr.draw(kind, 1, now / 1000, true); } catch { return; } holdRaf = requestAnimationFrame(f); };
  f(performance.now());
}
export function hide3D() { stopHold(); runner?.show(false); gameOn(false); runner?.drop(); }
/** dev: one still frame at clock T (0..2) */
export function preview3D(kind: Kind3D, T: number, o?: Opts3D, time = performance.now() / 1000): boolean {
  const tr = get();
  if (!tr) return false;
  tr.opts(o ?? {});
  tr.show(true);
  tr.draw(kind, T, time);
  return true;
}
/** dev: take a still now ('old' or 'new') from whatever is on screen */
export function grab3D(which: 'old' | 'new') { get()?.grab(which); }
/** dev: the cost of one kind's frames, the GPU waited for each frame (ms) */
export function bench3D(kind: Kind3D, frames = 40) {
  const tr = get();
  if (!tr) return null;
  tr.opts({});
  tr.show(true);
  tr.warm(kind);
  for (let i = 0; i < 4; i++) { tr.draw(kind, i / 2, i / 60); tr.sync(); }
  const ts: number[] = [];
  for (let i = 0; i < frames; i++) { const t0 = performance.now(); tr.draw(kind, (2 * i) / (frames - 1), i / 60); tr.sync(); ts.push(performance.now() - t0); }
  tr.show(false);
  ts.sort((a, b) => a - b);
  const r = (v: number) => Math.round(v * 10) / 10;
  return { kind, avg: r(ts.reduce((a, b) => a + b, 0) / ts.length), p50: r(ts[ts.length >> 1]), p95: r(ts[Math.floor(ts.length * 0.95)]), max: r(ts[ts.length - 1]) };
}
if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as { hhTrans: unknown }).hhTrans = {
    log: false,
    kinds: [...MAIN],
    preview: (kind: Kind3D, T: number, o?: Opts3D, time?: number) => preview3D(kind, T, o, time),
    grab: grab3D,
    hide: hide3D,
    bench: bench3D,
    benchAll: (frames = 40) => MAIN.map((k) => bench3D(k, frames)),
  };
}
