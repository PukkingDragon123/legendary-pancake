// [cine18] The cinematic director every big moment shares: a timeline (events at times, a per-frame callback), the
// letterbox and caption overlay state (src/ui/cineview.tsx draws it), tap to skip (fast-forwards to the end so the
// scene lands in its final state, sounds muted), an end card that holds the last shot until a button is pressed,
// camera shake, light flashes, and camera helpers (poses, eased shots, Catmull-Rom moves) for any camera.
// The director knows nothing about which scene it drives: a script moves its own camera from frame(t).
import * as THREE from 'three';
import { signal } from '@preact/signals';
import { sound } from '../../audio/sound.ts';

// ------------------------------------------------------------------ easing

export const clamp01 = (k: number) => Math.max(0, Math.min(1, k));
export const span = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
export const EASE = {
  linear: (k: number) => clamp01(k),
  /** smootherstep: gentle start and end */
  inOut: (k: number) => { k = clamp01(k); return k * k * k * (k * (k * 6 - 15) + 10); },
  out: (k: number) => 1 - Math.pow(1 - clamp01(k), 3),
  in: (k: number) => Math.pow(clamp01(k), 3),
  expoOut: (k: number) => (k >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp01(k))),
  /** a small overshoot, then settle */
  back: (k: number) => { k = clamp01(k); const c = 1.70158, c3 = c + 1; return 1 + c3 * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); },
  /** a springy pop: overshoots and wobbles back to 1 */
  spring: (k: number) => { k = clamp01(k); return 1 - Math.exp(-6 * k) * Math.cos(k * 11); },
};
export type Ease = (k: number) => number;

// ------------------------------------------------------------------ camera poses

export interface Pose { pos: THREE.Vector3; at: THREE.Vector3; fov: number; roll?: number }
export const pose = (pos: THREE.Vector3 | [number, number, number], at: THREE.Vector3 | [number, number, number], fov = 35, roll = 0): Pose => ({
  pos: Array.isArray(pos) ? new THREE.Vector3(...pos) : pos.clone(), at: Array.isArray(at) ? new THREE.Vector3(...at) : at.clone(), fov, roll,
});
export function mixPose(a: Pose, b: Pose, k: number): Pose {
  return { pos: a.pos.clone().lerp(b.pos, k), at: a.at.clone().lerp(b.at, k), fov: a.fov + (b.fov - a.fov) * k, roll: (a.roll ?? 0) + ((b.roll ?? 0) - (a.roll ?? 0)) * k };
}
/** One shot of a cut list: from `t` for `dur` seconds the camera moves from `a` to `b` (holds `a` without b). */
export interface Shot { t: number; dur: number; a: Pose; b?: Pose; ease?: Ease; /** arc the move through this point */ via?: THREE.Vector3 }
/** The camera at time t of a cut list (shots in order; each shot starts as a cut). */
export function shotAt(list: Shot[], t: number): Pose {
  let s = list[0];
  for (const x of list) if (t >= x.t) s = x;
  if (!s.b) return s.a;
  const k = (s.ease ?? EASE.inOut)((t - s.t) / s.dur);
  const p = mixPose(s.a, s.b, k);
  if (s.via) p.pos.copy(new THREE.QuadraticBezierCurve3(s.a.pos, s.via, s.b.pos).getPoint(k));
  return p;
}
/** Which shot is on at t (for cut detection). */
export const shotIndex = (list: Shot[], t: number) => { let i = 0; list.forEach((x, j) => { if (t >= x.t) i = j; }); return i; };

/** Field of view (vertical) for a shot framed at `fov` on a landscape screen, widened on tall ones so the subject fits. */
export function fitFov(fov: number, aspect: number, wide = 1.3): number {
  if (aspect >= wide) return fov;
  const h = Math.tan((fov * Math.PI) / 360) * wide / Math.max(0.35, aspect);
  return Math.min(78, (Math.atan(h) * 360) / Math.PI);
}

const _up = new THREE.Vector3(0, 1, 0);
/** Put a camera at a pose (with the director's shake). */
export function applyPose(cam: THREE.PerspectiveCamera, p: Pose, shake = 0, t = 0) {
  cam.position.copy(p.pos);
  const at = p.at.clone();
  if (shake > 0) {
    const s = shake * shake * 0.06 * p.pos.distanceTo(p.at) * 0.3;
    cam.position.x += (Math.sin(t * 37.1) + Math.sin(t * 23.3)) * s; cam.position.y += (Math.sin(t * 41.7) + Math.sin(t * 19.9)) * s;
    at.x += Math.sin(t * 29.3) * s * 0.5; at.y += Math.sin(t * 33.9) * s * 0.5;
  }
  cam.up.copy(_up);
  cam.lookAt(at);
  if (p.roll) cam.rotateZ(p.roll);
  const fov = fitFov(p.fov, cam.aspect);
  if (Math.abs(cam.fov - fov) > 1e-4) { cam.fov = fov; cam.updateProjectionMatrix(); }
}

// ------------------------------------------------------------------ overlay state (drawn by src/ui/cineview.tsx)

export interface CardAction { label: string; tone?: 'gold' | 'green' | 'cream'; icon?: string; id?: string }
export interface CardSpec {
  /** a small line above the title (a rarity, "Quest complete") */
  kicker?: string;
  /** the kicker's colour */
  tone?: string;
  title: string;
  sub?: string;
  actions: CardAction[];
}
export interface CineUI {
  id: number;
  /** letterbox bars in (0 hidden .. 1 in) */
  bars: boolean;
  caption: string;
  capId: number;
  skip: boolean;
  /** a flash of light over the frame: colour and 0..1 strength (the view eases it out) */
  flash: { color: string; k: number; id: number } | null;
  /** a dip to black (loading the set, a hard cut) */
  dip: boolean;
  card: CardSpec | null;
  /** a big number or word that pops in the frame (a level, a score) */
  big: { text: string; sub?: string; id: number } | null;
}
export const cineUI = signal<CineUI | null>(null);
let uid = 0;
const patch = (p: Partial<CineUI>) => { if (cineUI.value) cineUI.value = { ...cineUI.value, ...p }; };

// ------------------------------------------------------------------ the director

export type EndHow = 'done' | 'skip' | 'cancel';
export interface CineScript {
  /** seconds until the end (or the end card) */
  dur: number;
  events?: [number, () => void][];
  /** captions shown from a time (marked up like Pip's lines: *gold*, _whisper_) */
  captions?: [number, string][];
  /** every frame (move the camera from here) */
  frame(t: number, dt: number): void;
  /** the end card (the last shot holds until one of its buttons is pressed) */
  card?: () => CardSpec | null;
  /** clean up */
  end?(how: EndHow, action: string | null): void;
}

/** The running cinematic (only one at a time). */
export let current: Director | null = null;

export class Director {
  t = 0;
  /** true while a skip fast-forwards (scripts mute their sounds and big bursts) */
  skipping = false;
  /** camera shake, decays by itself */
  shakeK = 0;
  done = false;
  holding = false;
  private ei = 0;
  private ci = 0;
  private evs: [number, () => void][] = [];
  private resolve!: (r: { how: EndHow; action: string | null }) => void;
  readonly finished: Promise<{ how: EndHow; action: string | null }>;
  s: CineScript | null = null;
  /** Start a cinematic (the bars slide in at once; `load` the script when its set is ready, or pass it now). */
  constructor(s: CineScript | null, o: { bars?: boolean; dip?: boolean } = {}) {
    current?.cancel();
    current = this;
    this.finished = new Promise((r) => { this.resolve = r; });
    cineUI.value = { id: ++uid, bars: o.bars !== false, caption: '', capId: 0, skip: true, flash: null, dip: !!o.dip, card: null, big: null };
    if (s) this.load(s);
  }
  load(s: CineScript) {
    if (this.done) return;
    this.s = s;
    this.evs = [...(s.events ?? [])].sort((a, b) => a[0] - b[0]);
  }
  /** Advance by dt (the scene calls this every frame). */
  tick(dt: number) {
    if (this.done || !this.s) return;
    dt = Math.min(dt, 0.1);
    if (!this.holding) this.t += dt;
    const t = this.t;
    while (this.ei < this.evs.length && this.evs[this.ei][0] <= t) { try { this.evs[this.ei++][1](); } catch (e) { console.warn('cine event', e); } }
    const caps = this.s.captions ?? [];
    while (this.ci < caps.length && caps[this.ci][0] <= t) { const c = caps[this.ci++]; if (!this.skipping) patch({ caption: c[1], capId: this.ci }); }
    this.shakeK = Math.max(0, this.shakeK - dt * 1.8);
    try { this.s.frame(t, dt); } catch (e) { console.warn('cine frame', e); }
    if (!this.holding && t >= this.s.dur) this.reachEnd();
  }
  private reachEnd() {
    const card = this.s?.card?.() ?? null;
    if (card) {
      this.holding = true;
      patch({ card, skip: false, caption: '' });
    } else this.finish('done', null);
  }
  /** A tap: skip to the end (fast-forwarding so everything lands where it ends). */
  skip() {
    if (this.done || this.holding) return;
    if (!this.s) { this.cancel(); return; }
    if (this.t < 0.35) return;
    this.skipping = true;
    sound.muted = true;
    const step = 1 / 30;
    try { while (!this.holding && !this.done && this.t < this.s.dur) this.tick(step); } finally { sound.muted = false; this.skipping = false; }
    if (!this.holding && !this.done) this.reachEnd();
    patch({ flash: null, big: cineUI.value?.big ?? null });
  }
  /** An end-card button. */
  choose(action: string) { if (this.holding && !this.done) this.finish('done', action); }
  cancel() { this.finish('cancel', null); }
  private finish(how: EndHow, action: string | null) {
    if (this.done) return;
    this.done = true;
    if (current === this) current = null;
    try { this.s?.end?.(how, action); } catch (e) { console.warn('cine end', e); }
    if (cineUI.value) cineUI.value = null;
    this.resolve({ how, action });
  }
  // ---- for scripts
  caption(text: string) { if (!this.skipping) patch({ caption: text, capId: ++uid }); }
  flash(color = '#fff6dc', k = 0.85) { if (!this.skipping) patch({ flash: { color, k, id: ++uid } }); }
  shake(k: number) { if (!this.skipping) this.shakeK = Math.max(this.shakeK, k); }
  dip(on: boolean) { patch({ dip: on }); }
  big(text: string | null, sub?: string) { patch({ big: text === null ? null : { text, sub, id: ++uid } }); }
  /** play a sound unless skipping */
  sfx(id: string, o: { volume?: number; rate?: number } = {}) { if (!this.skipping) sound.play(id, o); }
}

/** Skip the running cinematic (the overlay's tap). */
export function skipCine() { current?.skip(); }
/** Press an end-card button. */
export function chooseCine(id: string) { current?.choose(id); }
