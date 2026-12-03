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

const _up = new THREE.Vector3(0, 1, 0);

export interface Pose { pos: THREE.Vector3; at: THREE.Vector3; fov: number; roll?: number }
export const pose = (pos: THREE.Vector3 | [number, number, number], at: THREE.Vector3 | [number, number, number], fov = 35, roll = 0): Pose => ({
  pos: Array.isArray(pos) ? new THREE.Vector3(...pos) : pos.clone(), at: Array.isArray(at) ? new THREE.Vector3(...at) : at.clone(), fov, roll,
});
export function mixPose(a: Pose, b: Pose, k: number): Pose {
  return { pos: a.pos.clone().lerp(b.pos, k), at: a.at.clone().lerp(b.at, k), fov: a.fov + (b.fov - a.fov) * k, roll: (a.roll ?? 0) + ((b.roll ?? 0) - (a.roll ?? 0)) * k };
}
/** A pose, or one worked out when it is needed (framing that follows the screen's shape or a moving subject). */
export type PoseOf = Pose | (() => Pose);
const poseOf = (p: PoseOf): Pose => (typeof p === 'function' ? p() : p);
/** One shot of a cut list: from `t` for `dur` seconds the camera moves from `a` to `b` (holds `a` without b). */
export interface Shot { t: number; dur: number; a: PoseOf; b?: PoseOf; ease?: Ease; /** arc the move through this point */ via?: THREE.Vector3 }
/** The camera at time t of a cut list (shots in order; each shot starts as a cut). */
export function shotAt(list: Shot[], t: number): Pose {
  let s = list[0];
  for (const x of list) if (t >= x.t) s = x;
  const a = poseOf(s.a);
  if (!s.b) return a;
  const b = poseOf(s.b);
  const k = (s.ease ?? EASE.inOut)((t - s.t) / s.dur);
  const p = mixPose(a, b, k);
  if (s.via) p.pos.copy(new THREE.QuadraticBezierCurve3(a.pos, s.via, b.pos).getPoint(k));
  return p;
}

/** The letterbox bar height in CSS px (cineview.css --bar: min(12vh, 96px)). */
export const barPx = () => Math.min(innerHeight * 0.12, 96);
/** The share of the screen's height left between the bars. */
export const visFrac = () => 1 - (2 * barPx()) / Math.max(1, innerHeight);
/** The height the end card takes at the bottom (cineview.tsx sets the bottom bar to this while the card is up). */
export const cardPx = () => (cardWide() ? Math.min(innerHeight * 0.26, 136) : Math.min(innerHeight * 0.36, innerHeight < 640 ? 178 : 192));
/** On a wide screen the end card lays its words and buttons side by side (a shorter bar, more picture). */
export const cardWide = () => innerWidth >= 760 && innerWidth / Math.max(1, innerHeight) >= 1.25;
/** The picture left for the scene: its height in screen fractions and how far its centre sits above the screen's
 * centre (in NDC, -1..1), between the top bar and the bottom bar or the end card. */
function region(card: boolean): { frac: number; lift: number } {
  const H = Math.max(1, innerHeight), top = barPx(), bot = card ? Math.max(barPx(), cardPx()) : barPx();
  return { frac: (H - top - bot) / H, lift: (bot - top) / H };
}

/**
 * A pose that frames a subject (a sphere: centre `c`, radius `r`) seen from a direction (`yaw` round y, 0 = from +z;
 * `pitch` up from level), so it fills `fill` of the picture between the letterbox bars at the screen's current shape,
 * portrait or landscape. `dx`/`dy` move the subject off centre (fractions of the half-width / half-height between the
 * bars: dx > 0 puts it right of centre, dy > 0 above).
 */
export function frameOn(c: THREE.Vector3, r: number, yaw: number, pitch: number, o: FrameOpts = {}): Pose {
  const fov = o.fov ?? 34, fill = o.fill ?? 0.8, aspect = o.aspect ?? innerWidth / Math.max(1, innerHeight);
  const fv = fitFov(fov, aspect), tv = Math.tan((fv * Math.PI) / 360), R = region(!!o.card);
  const th = tv * aspect, tvis = tv * R.frac;
  const dist = r / (Math.min(th, tvis) * fill);
  const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  const pos = c.clone().addScaledVector(dir, dist);
  const fwd = dir.clone().negate(), right = new THREE.Vector3().crossVectors(fwd, _up).normalize(), up = new THREE.Vector3().crossVectors(right, fwd);
  const at = c.clone().addScaledVector(right, -(o.dx ?? 0) * th * dist).addScaledVector(up, -(o.dy ?? 0) * tvis * dist - R.lift * tv * dist);
  return { pos, at, fov, roll: o.roll ?? 0 };
}
export interface FrameOpts { fov?: number; fill?: number; dx?: number; dy?: number; roll?: number; aspect?: number; /** compose for the end card: the subject sits in the picture above it */ card?: boolean }
/**
 * Frame a group of points (each with `pad` of room to its sides and half that above and below) seen from yaw/pitch: the camera backs off until every
 * point fits the picture between the bars, width and height each on their own (a tall group fills a tall screen, a
 * wide one a wide screen), nearer points counted bigger. `fill`, `dx`, `dy` as in frameOn.
 */
export function frameAll(pts: THREE.Vector3[], pad: number, yaw: number, pitch: number, o: FrameOpts = {}): Pose {
  const fov = o.fov ?? 34, fill = o.fill ?? 0.8, aspect = o.aspect ?? innerWidth / Math.max(1, innerHeight);
  const fv = fitFov(fov, aspect), tv = Math.tan((fv * Math.PI) / 360), R = region(!!o.card);
  const th = tv * aspect * fill, tvis = tv * R.frac * fill;
  const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  const fwd = dir.clone().negate(), right = new THREE.Vector3().crossVectors(fwd, _up).normalize(), up = new THREE.Vector3().crossVectors(right, fwd);
  const c0 = new THREE.Box3().setFromPoints(pts).getCenter(new THREE.Vector3());
  // centre the group on screen (its extent across and up the picture)
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const d = new THREE.Vector3();
  for (const p of pts) { d.subVectors(p, c0); const x = d.dot(right), y = d.dot(up); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const c = c0.clone().addScaledVector(right, (x0 + x1) / 2).addScaledVector(up, (y0 + y1) / 2);
  let dist = 0.2;
  for (const p of pts) {
    d.subVectors(p, c);
    const x = Math.abs(d.dot(right)) + pad, y = Math.abs(d.dot(up)) + pad * 0.5, z = d.dot(dir) + pad * 0.5;
    dist = Math.max(dist, x / th + z, y / tvis + z);
  }
  const pos = c.clone().addScaledVector(dir, dist);
  const at = c.clone().addScaledVector(right, -(o.dx ?? 0) * (th / fill) * dist).addScaledVector(up, -(o.dy ?? 0) * (tvis / fill) * dist - R.lift * tv * dist);
  return { pos, at, fov, roll: o.roll ?? 0 };
}
/** Which shot is on at t (for cut detection). */
export const shotIndex = (list: Shot[], t: number) => { let i = 0; list.forEach((x, j) => { if (t >= x.t) i = j; }); return i; };

/** Field of view (vertical) for a shot framed at `fov` on a landscape screen, widened on tall ones so the subject fits. */
export function fitFov(fov: number, aspect: number, wide = 1.3): number {
  if (aspect >= wide) return fov;
  const h = Math.tan((fov * Math.PI) / 360) * wide / Math.max(0.35, aspect);
  return Math.min(78, (Math.atan(h) * 360) / Math.PI);
}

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
  /** [ui26] rewards shown as inked 3D icons with counts that roll up (icon names from the icon atlas) */
  rewards?: { icon: string; n: number; label: string }[];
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
  /** a tap to skip, handled by the script itself (a world cinematic jumps to its end state); without it the director
   * fast-forwards the timeline */
  skip?(): void;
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
  /** after a skip has fast-forwarded (the set clears the bursts that all fired at once) */
  onSkipped: (() => void) | null = null;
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
    if (this.s.skip) { this.s.skip(); patch({ caption: '' }); return; }
    this.skipping = true;
    sound.muted = true;
    const step = 1 / 30;
    try { while (!this.holding && !this.done && this.t < this.s.dur) this.tick(step); } finally { sound.muted = false; this.skipping = false; }
    try { this.onSkipped?.(); } catch { /* */ }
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
