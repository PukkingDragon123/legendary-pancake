// [play27] Play mode's 3D side: the close-up camera on your owl in the living room, and everything your owl does while
// you play: leaning into a stroke, the spells (an orb to chase, a starfall, hearts of light, a dizzy whirl, a crackle,
// a levitation in a ring of light, a figure-eight flight), the emotes, the tricks (done well, half done, wrong or with a
// wobble) and the treats. Only the owl's public API is used (src/owl/actor.ts): moods, actions, `hold` poses, `lookAt`,
// its node's transform; the newer actions (wiggle, cuddle, bounce, twirl, highfive, bow, roll, puff) and
// `poke(localPoint, impulse)` are used when the actor has them, with procedural stand-ins when it doesn't.
// Light comes from the scene's own particle layer (warm motes, glints, feathers, gold leaf) and one point light the
// scene already owns, so playing never adds a light (which would recompile every material).
import * as THREE from 'three';
import type { CamShot, Scene } from '../../world/scene.ts';
import type { OwlAction, OwlActor, OwlHold, OwlMood } from '../../owl/actor.ts';
import { featherColour } from '../../owl/model.ts';
import { SPR } from '../../world/fx.ts';
import { sound } from '../../audio/sound.ts';
import { shapePath, type Pt, type Shape } from '../../game/gesture.ts';
import type { EmoteId, Outcome, TrickId } from '../../game/play.ts';

export type Zone = 'head' | 'chin' | 'belly' | 'side';
const M = THREE.MathUtils;
const R = (a: number, b: number) => a + Math.random() * (b - a);
const ease = (x: number) => M.smootherstep(x, 0, 1);
const env = (k: number, a = 0.15, b = 0.2) => M.smoothstep(k, 0, a) * (1 - M.smoothstep(k, 1 - b, 1));

/** An impulse for owl.poke that reads as a vector and, used as a number, as its strength (whichever the actor wants). */
class Impulse extends THREE.Vector3 { valueOf() { return this.length(); } }
interface Pokeable { poke?: (p: THREE.Vector3, i: Impulse) => void }

/** A procedural clip: what the owl's body does for a while. */
interface Clip {
  name: string;
  dur: number;
  t: number;
  /** k = t / dur (0..1) */
  tick(f: Frame, k: number, dt: number, c: Clip): void;
  end?(): void;
  /** how far the camera pulls back while it plays (1 = not at all) */
  pull?: number;
  /** does the camera follow the owl up and around */
  follow?: boolean;
}
/** What this frame does to the owl: node offsets (around the body's middle) and a held pose. */
interface Frame { off: THREE.Vector3; rot: THREE.Euler; scl: THREE.Vector3; hold: OwlHold; look: THREE.Vector3 | null }

// ------------------------------------------------------------------ painted light

const texCache = new Map<string, THREE.Texture>();
function canvasTex(key: string, n: number, paint: (g: CanvasRenderingContext2D, n: number) => void): THREE.Texture {
  let t = texCache.get(key);
  if (t) return t;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  paint(c.getContext('2d')!, n);
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return t;
}
/** a soft round glow */
const glowTex = () => canvasTex('glow', 128, (g, n) => {
  const gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.12, 'rgba(255,250,235,0.9)'); gr.addColorStop(0.35, 'rgba(255,230,180,0.32)'); gr.addColorStop(0.7, 'rgba(255,210,150,0.07)'); gr.addColorStop(1, 'rgba(255,200,140,0)');
  g.fillStyle = gr; g.fillRect(0, 0, n, n);
});
/** a vertical veil of light (the levitation's column), bright at the bottom */
const veilTex = () => canvasTex('veil', 64, (g, n) => {
  const gr = g.createLinearGradient(0, n, 0, 0);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, n, n);
});

/**
 * The rune circle: the drawn shape inside an engraved double ring with fine graduations and small diamond studs (like
 * the dial of an old brass astrolabe), as light on the floor. Drawn white; the material tints it gold.
 */
function runeCanvas(stroke: Pt[], reveal: number, c?: HTMLCanvasElement): HTMLCanvasElement {
  const n = 512;
  c ??= document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, n, n);
  const C = n / 2;
  g.lineCap = 'round'; g.lineJoin = 'round';
  const ring = (r: number, w: number, a = 1, from = 0, to = Math.PI * 2) => { g.globalAlpha = a; g.lineWidth = w; g.beginPath(); g.arc(C, C, r, from - Math.PI / 2, to - Math.PI / 2); g.stroke(); };
  const glowPass = (f: () => void) => {
    g.strokeStyle = 'rgba(255,255,255,1)';
    g.shadowColor = 'rgba(255,255,255,0.9)';
    g.shadowBlur = 14; f();
    g.shadowBlur = 0; f();
  };
  const sweep = Math.PI * 2 * M.clamp(reveal * 1.6, 0, 1);
  glowPass(() => {
    ring(C * 0.93, 3.2, 1, 0, sweep);
    ring(C * 0.86, 1.6, 0.85, 0, sweep);
    ring(C * 0.62, 1.4, 0.6, 0, sweep);
  });
  // graduations between the outer rings, a longer one every fifth, and eight diamond studs
  g.globalAlpha = 0.75; g.lineWidth = 1.6;
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    if (a > sweep) break;
    const r0 = C * (i % 6 === 0 ? 0.865 : 0.88), r1 = C * 0.915;
    g.beginPath(); g.moveTo(C + Math.sin(a) * r0, C - Math.cos(a) * r0); g.lineTo(C + Math.sin(a) * r1, C - Math.cos(a) * r1); g.stroke();
  }
  g.globalAlpha = 1;
  g.fillStyle = '#fff';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    if (a > sweep) break;
    const r = C * 0.74, x = C + Math.sin(a) * r, y = C - Math.cos(a) * r, s = i % 2 ? 6 : 9;
    g.shadowColor = 'rgba(255,255,255,0.9)'; g.shadowBlur = 10;
    g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s * 0.6, y); g.lineTo(x, y + s); g.lineTo(x - s * 0.6, y); g.closePath(); g.fill();
    g.shadowBlur = 0;
  }
  // the drawn shape in the middle, fitted into the inner ring and drawn on as it appears
  if (stroke.length > 1) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of stroke) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
    const s = (C * 0.95) / Math.max(x1 - x0, y1 - y0, 1), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const m = Math.max(2, Math.floor(stroke.length * M.clamp(reveal * 1.4 - 0.15, 0, 1)));
    glowPass(() => {
      g.globalAlpha = 1; g.lineWidth = 5;
      g.beginPath();
      for (let i = 0; i < m; i++) { const p = stroke[i], x = C + (p.x - cx) * s, y = C + (p.y - cy) * s; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
      g.stroke();
    });
  }
  g.globalAlpha = 1;
  return c;
}

// ------------------------------------------------------------------ the stage

export interface StageEvents {
  /** the owl finished its reaction to something (a trick, a spell, a treat) */
  idle?(): void;
}

export class PlayStage {
  readonly group = new THREE.Group();
  private sc: Scene;
  private owl: OwlActor;
  private base = new THREE.Vector3();
  private dims = { h: 1.6, w: 1.2, d: 1.1, eye: 1.0 };
  private clip: Clip | null = null;
  private f: Frame = { off: new THREE.Vector3(), rot: new THREE.Euler(0, 0, 0, 'YXZ'), scl: new THREE.Vector3(1, 1, 1), hold: {}, look: null };
  private time = 0;
  private ready = false;
  private ticker: (dt: number, t: number) => void;
  private light: THREE.PointLight | null;
  private lightWant = 0;
  private lightCol = new THREE.Color(1, 0.8, 0.5);
  private runes: { mesh: THREE.Mesh; tex: THREE.CanvasTexture; canvas: HTMLCanvasElement; stroke: Pt[]; t: number; life: number; drawn: number }[] = [];
  private camPull = 1;
  private camFollow = 0;
  private camTarget = new THREE.Vector3();
  /** where the finger is (world point in front of the owl), null when it is away */
  private finger: THREE.Vector3 | null = null;
  private fingerT = 0;
  /** looking at you after something happened */
  private gazeT = 0;
  // petting
  private pet = { hearts: 0, on: false, zone: 'head' as Zone, side: 0, heat: 0, rub: 0, speed: 0, t: 0, coo: 0, mote: 0, cool: 0, last: new THREE.Vector2(), lastAt: 0, hit: new THREE.Vector3(), amt: 0 };
  /** callbacks to the interface */
  onPetTick: ((zone: Zone) => void) | null = null;
  onShake: (() => void) | null = null;
  events: StageEvents = {};
  private saved: { shift: number; blur: number | null; place: Scene['owlPlace'] } | null = null;
  private blush: THREE.Sprite[] = [];
  private blushT = 0;

  constructor(sc: Scene) {
    this.sc = sc;
    this.owl = sc.owl;
    this.group.name = 'play27';
    this.light = (sc as unknown as { glow?: THREE.PointLight }).glow ?? null;
    this.ticker = (dt) => this.update(dt);
    for (let i = 0; i < 2; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: new THREE.Color(1.2, 0.42, 0.42), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      s.renderOrder = 6;
      this.blush.push(s);
      this.group.add(s);
    }
  }

  // ---------------------------------------------------------------- enter / leave

  /**
   * Move in close: the camera comes down to your owl's eye level and your owl hops a step towards you, out in front of
   * whatever it was standing by (the room view always has a clear line to it, so a step along that line is clear too).
   */
  enter(onReady?: () => void) {
    const sc = this.sc;
    this.saved = { shift: sc.shift, blur: sc.blurOverride, place: sc.owlPlace };
    sc.scene.add(this.group);
    sc.tickers.add(this.ticker);
    if (sc.outside) sc.setOutside(false);
    sc.keepRoom = true;
    sc.blurOverride = 0.62;
    this.measure();
    this.base.copy(sc.owlPlace === 'inside' ? this.owl.node.position : sc.spot('inside'));
    this.frameFrom();
    sc.director = (dt) => this.shot(dt);
    const go = () => {
      const from = this.owl.node.position.clone();
      this.base.copy(from);
      this.measure();
      this.frameFrom();
      // the step forward: up to 0.9 m, leaving the camera room to stand back (it never leaves the room)
      const step = M.clamp(this.reach - 3.4, 0, 0.9);
      this.base.add(new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(step));
      this.reach -= step;
      this.owl.node.rotation.y = 0;
      this.ready = true;
      this.owl.setMood('happy', 1.4);
      this.gazeT = 3;
      const d = from.clone().sub(this.base);
      if (step > 0.05) {
        this.owlSound('hop');
        this.play({
          name: 'arrive', dur: 0.62,
          tick: (f, k) => {
            const u = ease(k), a = Math.sin(Math.PI * k);
            f.off.copy(d).multiplyScalar(1 - u); f.off.y += a * 0.34;
            f.hold.wingL = a * 0.7; f.hold.wingR = a * 0.7; f.hold.tuft = a * 0.4;
            f.scl.set(1 - a * 0.04, 1 + a * 0.06, 1 - a * 0.04);
            if (k > 0.9) f.scl.set(1.06, 0.92, 1.06);
          },
          end: () => { this.owlSound('land'); this.sc.fx.burst('dust', this.base.x, this.base.y + 0.05, this.base.z, 4); },
        });
      }
      onReady?.();
    };
    if (sc.owlPlace === 'inside' && this.owl.pose === 'stand' && !(sc as unknown as { trip: unknown }).trip) go();
    else sc.moveOwl('inside', go);
  }

  /** Back to the room: everything put back as it was. */
  leave() {
    const sc = this.sc, o = this.owl;
    this.endClip();
    sc.tickers.delete(this.ticker);
    if (sc.director) sc.director = null;
    sc.keepRoom = false;
    if (this.saved) { sc.shift = this.saved.shift; sc.blurOverride = this.saved.blur; }
    o.hold = null; o.lookAt = null;
    if (o.pose === 'fly') o.pose = 'stand';
    if (this.ready) { o.node.position.copy(this.base); o.node.rotation.set(0, 0, 0); o.node.scale.setScalar(1); }
    if (this.light) this.light.intensity = 0;
    for (const r of this.runes) { r.mesh.geometry.dispose(); (r.mesh.material as THREE.Material).dispose(); r.tex.dispose(); }
    this.runes = [];
    sc.scene.remove(this.group);
  }
  /** free the blush sprites' materials (the stage is not used again) */
  dispose() { for (const s of this.blush) s.material.dispose(); }

  private measure() {
    const o = this.owl, n = o.node;
    const pos = n.position.clone(), rot = n.rotation.clone(), s = n.scale.clone();
    n.position.set(0, 0, 0); n.rotation.set(0, 0, 0); n.scale.setScalar(1);
    n.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(n);
    let eye = 0;
    try { eye = o.faceCentre().y; } catch { eye = 0; }
    n.position.copy(pos); n.rotation.copy(rot); n.scale.copy(s);
    n.updateMatrixWorld(true);
    if (!b.isEmpty()) {
      const h = M.clamp(b.max.y, 0.8, 3), w = M.clamp(b.max.x - b.min.x, 0.6, 2.6), d = M.clamp(b.max.z - b.min.z, 0.5, 2.6);
      this.dims = { h, w, d, eye: eye > 0.2 && eye < h ? eye : h * 0.66 };
    }
  }

  /**
   * the camera: in front of your owl, a little above its eyes, from the side the room is normally seen from, closer
   * than the room view (but never out past the open front of the room, where the camera would see the meadow under
   * the floor); pulled back for the big moves
   */
  private shot(dt: number): CamShot {
    const a = this.sc.camera.aspect, portrait = a < 1, D = this.dims;
    const lens = portrait ? 50 : 38;
    // the owl fills about 42% of a phone's height (between the plaque and the control strip), 55% of a wide screen's;
    // where the room is too shallow for the camera to stand that far back, the lens widens instead
    const wk = this.wideK += ((this.wide ? 1 : 0) - this.wideK) * Math.min(1, dt * 2.5);
    const fill = M.lerp(portrait ? 0.42 : 0.55, portrait ? 0.3 : 0.4, wk), want = D.h / fill / 2;
    const dist = Math.min(want / Math.tan(M.degToRad(lens / 2)), this.reach);
    const pullTo = this.clip?.pull ?? 1;
    this.camPull += (pullTo - this.camPull) * Math.min(1, dt * 2.2);
    const far = dist * this.camPull, d = Math.min(far, this.reach * 1.02);
    const fov = M.clamp(M.radToDeg(2 * Math.atan((want * far) / dist / d)), lens, 74);
    const fw = this.clip?.follow ? 1 : 0;
    this.camFollow += (fw - this.camFollow) * Math.min(1, dt * 2.5);
    const base = this.base;
    this.camTarget.set(base.x, base.y + D.h * 0.52, base.z);
    if (this.camFollow > 0.001) {
      const p = this.owl.node.position;
      this.camTarget.lerp(new THREE.Vector3(p.x, p.y + D.h * 0.5, p.z), this.camFollow * 0.6);
    }
    // the strip at the bottom of a phone covers about a quarter: the owl stands in the clear space above it
    this.sc.shift = portrait ? M.lerp(0.2, 0.3, wk) : M.lerp(0.12, 0.3, wk);
    return { yaw: this.yaw, pitch: portrait ? M.lerp(0.14, 0.34, wk) : M.lerp(0.11, 0.24, wk), dist: d, target: this.camTarget.clone(), fov };
  }
  /** frame a little wider and from higher up, so the rune circles on the floor show above the taller strip */
  wide = false;
  private wideK = 0;
  /** the room view's angle on the owl, and how far back the camera may stand (the room's open front) */
  private yaw = 0.1;
  private reach = 5;
  private frameFrom() {
    const cam = this.sc.camera.position, b = this.base;
    const dx = cam.x - b.x, dz = cam.z - b.z;
    this.yaw = M.clamp(Math.atan2(dx, dz), -0.4, 0.4);
    this.reach = M.clamp(Math.hypot(dx, dz) * 0.97, 2.6, 8);
  }

  // ---------------------------------------------------------------- the frame

  private update(dt: number) {
    this.time += dt;
    const o = this.owl, f = this.f, n = o.node;
    if (!this.ready) return;
    f.off.set(0, 0, 0); f.rot.set(0, 0, 0); f.scl.set(1, 1, 1); f.hold = {}; f.look = null;

    // the finger, or you
    this.fingerT -= dt; this.gazeT -= dt;
    if (this.finger && this.fingerT > 0) f.look = this.finger;
    else if (this.gazeT > 0) f.look = this.sc.camera.position;

    this.stepPet(dt);
    const c = this.clip;
    if (c) {
      c.t += dt;
      const k = Math.min(1, c.t / c.dur);
      c.tick(f, k, dt, c);
      if (c.t >= c.dur) { this.endClip(); this.gazeT = 2.2; this.events.idle?.(); }
    }

    // apply: offsets turn round the middle of the body, so a roll or a flop pivots on the belly, not the toes
    const mid = this.dims.h * 0.42;
    const q = new THREE.Quaternion().setFromEuler(f.rot);
    const piv = new THREE.Vector3(0, mid, 0).applyQuaternion(q);
    n.position.set(this.base.x + f.off.x, this.base.y + f.off.y + mid - piv.y, this.base.z + f.off.z);
    n.position.x -= piv.x; n.position.z -= piv.z;
    // lying on its side it rests on its flank, not on air
    const lie = Math.abs(Math.sin(f.rot.z)) * Math.abs(Math.cos(f.rot.x));
    n.position.y -= lie * Math.max(0, mid - this.dims.w * 0.42);
    n.quaternion.copy(q);
    n.scale.copy(f.scl);
    o.lookAt = f.look ? f.look.clone() : null;
    o.hold = Object.keys(f.hold).length ? { ...f.hold } : null;

    // a stuck unknown action never freezes the idle life
    const anyO = o as unknown as { action: string };
    if (anyO.action !== 'none') { this.actT += dt; if (this.actT > 6) { anyO.action = 'none'; this.actT = 0; } } else this.actT = 0;

    this.stepRunes(dt);
    this.stepBlush(dt);
    if (this.light) {
      const L = this.light;
      L.intensity += (this.lightWant - L.intensity) * Math.min(1, dt * 6);
      L.color.copy(this.lightCol);
      L.distance = 4.5; L.decay = 1.6;
      this.lightWant *= Math.exp(-dt * 0.9);
    }
  }
  private actT = 0;

  private endClip() {
    const c = this.clip;
    this.clip = null;
    if (c?.end) c.end();
    if (this.owl.pose === 'fly') this.owl.pose = 'stand';
  }
  private play(c: Omit<Clip, 't'>) {
    this.endClip();
    this.clip = { ...c, t: 0 };
  }
  /** is the owl busy with something (a trick, a spell, a treat)? */
  get busy() { return !!this.clip; }

  /** Play an actor action if the actor knows it; else `fb` (an action or a procedural clip). Returns true if it knew it. */
  private act(a: string, fb?: OwlAction | null): boolean {
    const o = this.owl as unknown as { play(a: string): void; action: string; actLen?: number };
    let ok = true;
    try { o.play(a); } catch { ok = false; }
    if (ok && 'actLen' in o && !(typeof o.actLen === 'number' && Number.isFinite(o.actLen) && o.actLen > 0)) ok = false;
    if (!ok) { o.action = 'none'; if (fb) this.owl.play(fb); }
    return ok;
  }
  private mood(m: OwlMood, s: number) { this.owl.setMood(m, s); }
  private say(id: string, volume = 0.4, rate = 1) { try { sound.play(id, { volume, rate, gap: 120 }); } catch { /* */ } }
  /** your owl's own voice (the scene picks its species' call) */
  private owlSound(id: 'hoot' | 'flap' | 'hop' | 'land' | 'happy' | 'rustle', _volume = 0.45) { try { this.owl.hooks.sound?.(id); } catch { /* */ } }

  // ---------------------------------------------------------------- points on the owl

  /** world point at a height on the owl (0 feet .. 1 crown), a little in front of its surface */
  at(v: number, fwd = 0.5, side = 0): THREE.Vector3 {
    const n = this.owl.node, D = this.dims;
    return new THREE.Vector3(side * D.w * 0.5, v * D.h, fwd * D.d * 0.5).applyQuaternion(n.quaternion).add(n.position);
  }
  /** the owl's head (between the eyes) */
  face(): THREE.Vector3 { try { return this.owl.faceCentre(); } catch { return this.at(0.66, 0.6); } }
  get ground(): THREE.Vector3 { return this.base.clone(); }

  /**
   * Where a screen ray meets your owl (an ellipsoid round its body), and which part that is. Null when it misses.
   * `pad` grows the ellipsoid a little (a finger is not a mouse pointer).
   */
  hit(ray: THREE.Ray, pad = 1.08): { p: THREE.Vector3; zone: Zone; side: number } | null {
    const D = this.dims, n = this.owl.node;
    const c = new THREE.Vector3(n.position.x, n.position.y + D.h * 0.5, n.position.z);
    const r = new THREE.Vector3(D.w * 0.5 * pad, D.h * 0.5 * pad, D.d * 0.5 * pad);
    const o = ray.origin.clone().sub(c).divide(r), d = ray.direction.clone().divide(r);
    const A = d.dot(d), B = 2 * o.dot(d), C = o.dot(o) - 1, disc = B * B - 4 * A * C;
    if (disc < 0) return null;
    const t = (-B - Math.sqrt(disc)) / (2 * A);
    if (t < 0) return null;
    const p = ray.at(t, new THREE.Vector3());
    const lp = n.worldToLocal(p.clone());
    const v = lp.y / D.h, eye = this.dims.eye / D.h, side = M.clamp(lp.x / (D.w * 0.5), -1, 1);
    let zone: Zone;
    if (v > eye - 0.02) zone = 'head';
    else if (v > eye - 0.2 && Math.abs(side) < 0.55) zone = 'chin';
    else if (Math.abs(side) > 0.62) zone = 'side';
    else zone = 'belly';
    return { p, zone, side };
  }
  /** a world point for the owl to look at, on the screen ray at about two thirds of the way to it */
  fingerPoint(ray: THREE.Ray): THREE.Vector3 {
    const d = ray.origin.distanceTo(this.face());
    return ray.at(d * 0.62, new THREE.Vector3());
  }
  /** follow the finger (or the mouse) with the eyes and head for a moment */
  track(ray: THREE.Ray | null) {
    if (!ray) { this.fingerT = 0; return; }
    this.finger = this.fingerPoint(ray);
    this.fingerT = 1.2;
  }
  /** look up at you for a while */
  gaze(s = 2) { this.gazeT = s; }

  // ---------------------------------------------------------------- petting

  petStart(ray: THREE.Ray, x: number, y: number): boolean {
    const h = this.hit(ray);
    if (!h) return false;
    const P = this.pet;
    P.on = true; P.zone = h.zone; P.side = h.side; P.last.set(x, y); P.lastAt = performance.now(); P.hit.copy(h.p);
    this.track(ray);
    if (this.clip && this.clip.name.startsWith('pet') === false && this.clip.name !== 'shake') return true;
    return true;
  }
  petMove(ray: THREE.Ray, x: number, y: number) {
    const P = this.pet;
    if (!P.on) return;
    this.track(ray);
    const now = performance.now(), dtm = Math.max(8, now - P.lastAt);
    const dx = x - P.last.x, dy = y - P.last.y, dd = Math.hypot(dx, dy);
    P.last.set(x, y); P.lastAt = now;
    const h = this.hit(ray, 1.2);
    if (!h) return;
    P.zone = h.zone; P.side = h.side; P.hit.copy(h.p);
    P.speed = P.speed * 0.7 + (dd / dtm) * 1000 * 0.3;
    P.amt += dd;
    // the stroke ruffles the fluff where it passes (when the actor can take a poke there)
    const pk = this.owl as unknown as Pokeable;
    if (typeof pk.poke === 'function' && pk.poke.length >= 1 && dd > 1) {
      const cam = this.sc.camera, right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
      const imp = new Impulse().addScaledVector(right, dx * 0.004).addScaledVector(up, -dy * 0.004).addScaledVector(cam.getWorldDirection(new THREE.Vector3()), 0.006);
      const n = this.owl.node, inv = n.quaternion.clone().invert();
      imp.applyQuaternion(inv);
      try { pk.poke(n.worldToLocal(h.p.clone()), imp); } catch { /* an actor that cannot take it */ }
    }
  }
  petEnd() { this.pet.on = false; this.pet.amt = 0; }

  private stepPet(dt: number) {
    const P = this.pet, f = this.f, o = this.owl;
    P.cool -= dt;
    // rubbing too fast for too long builds up into a playful shake
    const fast = P.on ? Math.max(0, P.speed - 1100) / 1000 : 0;
    P.rub = Math.max(0, P.rub + fast * dt * 1.6 - dt * 0.55);
    P.speed *= Math.exp(-dt * 5);
    P.heat += ((P.on && P.amt > 4 ? 1 : 0) - P.heat) * Math.min(1, dt * (P.on ? 3.5 : 2));
    if (P.rub > 1 && P.cool <= 0 && !this.busy) { P.rub = 0; P.cool = 3; this.shake(); return; }
    if (P.heat < 0.02 || (this.clip && this.clip.name !== 'petted')) return;
    const k = P.heat, t = this.time;
    // eyes on the hand
    if (P.on) f.look = this.finger;
    switch (P.zone) {
      case 'head':
        // a happy squint, leaning up into the scratch, the head tipping towards the hand
        this.mood('happy', 0.5);
        f.hold.lid = 0.62 * k; f.hold.roll = -P.side * 0.3 * k + Math.sin(t * 2.2) * 0.06 * k; f.hold.pitch = -0.12 * k; f.hold.tuft = -0.45 * k; f.hold.sy = 0.03 * k;
        f.rot.z = -P.side * 0.08 * k + Math.sin(t * 2.2) * 0.02 * k; f.rot.x = 0.05 * k;
        break;
      case 'chin':
        // melting: eyes shut, chin up, sinking into its fluff
        this.mood('calm', 0.6);
        f.hold.lid = 0.85 * k; f.hold.pitch = -0.42 * k; f.hold.sy = -0.08 * k; f.hold.tuft = -0.7 * k; f.hold.wingL = -0.06 * k; f.hold.wingR = -0.06 * k;
        f.scl.set(1 + 0.05 * k, 1 - 0.05 * k, 1 + 0.05 * k);
        f.rot.x = -0.07 * k; f.rot.z = Math.sin(t * 1.3) * 0.03 * k;
        break;
      case 'belly':
        // ticklish: a wriggle, wings flapping in, a giggly hoot now and then
        this.mood('flustered', 0.6);
        f.rot.y = Math.sin(t * 17) * 0.11 * k; f.rot.z = Math.sin(t * 11) * 0.05 * k;
        f.hold.wingL = (0.35 + Math.sin(t * 19) * 0.25) * k; f.hold.wingR = (0.35 + Math.sin(t * 19 + 1.2) * 0.25) * k; f.hold.sy = Math.abs(Math.sin(t * 9)) * 0.04 * k;
        if (P.on && (o as unknown as { action: string }).action === 'none' && Math.random() < dt * 0.7) this.act('wiggle', null);
        break;
      case 'side':
        // the wing feathers fluff up where you stroke
        this.mood('happy', 0.5);
        f.hold.wingL = P.side < 0 ? 0.28 * k : 0; f.hold.wingR = P.side > 0 ? 0.28 * k : 0; f.hold.roll = P.side * 0.12 * k; f.hold.lid = 0.25 * k;
        if (P.on && Math.random() < dt * 1.2) this.feathers(P.hit, 1);
        break;
    }
    if (!P.on) return;
    // the coo, and a few warm motes (or a stray feather) drifting up from the hand
    if ((P.coo -= dt) <= 0) { P.coo = 1.6 + Math.random(); this.say(P.zone === 'belly' ? 'pet_happy' : 'pet_purr', P.zone === 'belly' ? 0.3 : 0.34, 0.95 + Math.random() * 0.15); }
    if ((P.mote -= dt) <= 0 && P.amt > 30) {
      P.mote = 0.75;
      const at = P.hit.clone().add(new THREE.Vector3(0, 0.1, 0.12));
      if (P.zone === 'side') this.feathers(at, 1);
      else {
        this.sc.fx.burst('hearts', at.x, at.y, at.z, 2);
        // now and then a small heart of light drifts up from your hand
        if ((P.hearts = (P.hearts + 1) % 2) === 0) this.lightShape('heart', at.clone().add(new THREE.Vector3(R(-0.1, 0.1), 0.15, 0.1)), 0.26, [0xffb8a0, 0xffd8b0, 0xfff0d8], { rise: 0.42, n: 22, life: 1.7 });
      }
      this.onPetTick?.(P.zone);
    }
  }

  /** a playful ruffle-and-shake after too much rubbing */
  shake() {
    this.petEnd();
    this.act('ruffle');
    this.mood('excited', 2.2);
    this.feathers(this.at(0.55, 0.7), 6);
    this.say('feather_ruffle', 0.45);
    this.onShake?.();
    this.play({
      name: 'shake', dur: 1.6,
      tick: (f, k) => {
        const e = k < 0.35 ? 0 : env((k - 0.35) / 0.65, 0.1, 0.4);
        f.rot.y = Math.sin(this.time * 34) * 0.22 * e; f.rot.z = Math.sin(this.time * 29) * 0.08 * e;
        f.scl.set(1 + 0.08 * e, 1 + 0.03 * e, 1 + 0.08 * e); f.hold.tuft = 0.8 * e; f.hold.wingL = 0.4 * e; f.hold.wingR = 0.4 * e; f.hold.lid = 0.6 * e;
        if (k > 0.97 && this.owl.action === 'none') this.owl.play('hop');
      },
    });
  }

  // ---------------------------------------------------------------- particles

  feathers(at: THREE.Vector3, n: number, col?: number) {
    const fx = this.sc.fx, c = col ?? featherColour(this.owl.model.look.palette);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      fx.emit({ x: at.x, y: at.y, z: at.z, vx: Math.cos(a) * R(0.4, 1), vy: R(0.4, 1.1), vz: Math.sin(a) * R(0.4, 1) + 0.3, life: R(1.8, 2.6), frame: SPR.feather1, color: c, size: R(0.14, 0.2), gravity: 0.9, drag: 2.3, flutter: 0.6, land: true, floor: this.base.y });
    }
  }
  /** motes of light along a shape (a heart, a star...) in the plane facing the camera, drifting up together */
  lightShape(shape: Shape, at: THREE.Vector3, size: number, col: number[], o: { rise?: number; n?: number; life?: number; delay?: number } = {}) {
    const fx = this.sc.fx, cam = this.sc.camera;
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    const pts = shapePath(shape), n = o.n ?? 34;
    for (let i = 0; i < n; i++) {
      const p = pts[Math.floor((i / n) * (pts.length - 1))];
      const w = at.clone().addScaledVector(right, p.x * size * 0.5).addScaledVector(up, -p.y * size * 0.5);
      fx.emit({ x: w.x, y: w.y, z: w.z, vy: o.rise ?? 0.32, life: o.life ?? 1.9, frame: i % 5 ? SPR.mote : SPR.spark1, color: col[i % col.length], size: i % 5 ? R(0.035, 0.05) : 0.07, flutter: 0.04, fadeIn: 0.25, fadeOut: 0.9, delay: (o.delay ?? 0) + (i / n) * 0.35 });
    }
  }
  private flash(col: number, amt: number) { this.lightCol.setHex(col); this.lightWant = Math.max(this.lightWant, amt); if (this.light) this.light.position.copy(this.at(0.45, 1.6)).add(new THREE.Vector3(0, 0.2, 0.4)); }

  // ---------------------------------------------------------------- the rune circle

  /** The drawn shape becomes a ring of light on the floor under your owl. */
  rune(stroke: Pt[], life = 3.6) {
    const canvas = runeCanvas(stroke, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const size = M.clamp(this.dims.h * 1.35, 1.6, 2.6);
    const mat = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(2.4, 1.6, 0.75), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), mat);
    mesh.position.copy(this.base).add(new THREE.Vector3(0, 0.025, 0.05));
    mesh.renderOrder = 4;
    this.group.add(mesh);
    this.runes.push({ mesh, tex, canvas, stroke, t: 0, life, drawn: 0 });
    this.flash(0xffc070, 3.2);
    this.say('chime_sweep', 0.32, 1.1);
    // motes rising out of the ring
    const fx = this.sc.fx, b = this.base;
    for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; fx.emit({ x: b.x + Math.cos(a) * size * 0.45, y: b.y + 0.05, z: b.z + Math.sin(a) * size * 0.45, vy: R(0.25, 0.6), life: R(1.4, 2.2), frame: SPR.mote, color: i % 2 ? 0xffd890 : 0xfff0c8, size: R(0.03, 0.05), flutter: 0.1, fadeIn: 0.2, fadeOut: 0.9, delay: 0.2 + i * 0.03 }); }
  }
  private stepRunes(dt: number) {
    for (let i = this.runes.length - 1; i >= 0; i--) {
      const r = this.runes[i];
      r.t += dt;
      const appear = M.clamp(r.t / 0.7, 0, 1), fade = 1 - M.smoothstep(r.t, r.life - 1.1, r.life);
      const mat = r.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = M.smoothstep(appear, 0, 0.6) * fade * (0.85 + 0.15 * Math.sin(this.time * 5));
      const s = 0.55 + 0.45 * (1 - (1 - appear) ** 3);
      r.mesh.scale.setScalar(s);
      r.mesh.rotation.y = r.t * 0.22;
      const reveal = M.clamp(r.t / 0.9, 0, 1);
      if (reveal < 1 || r.drawn < 1) { runeCanvas(r.stroke, reveal, r.canvas); r.tex.needsUpdate = true; r.drawn = reveal; }
      if (r.t >= r.life) { this.group.remove(r.mesh); r.mesh.geometry.dispose(); mat.dispose(); r.tex.dispose(); this.runes.splice(i, 1); }
    }
  }

  // ---------------------------------------------------------------- spells

  /** Cast a recognised spell: its rune on the floor and your owl's reaction. */
  spell(shape: Shape, stroke: Pt[]) {
    this.petEnd();
    this.rune(stroke, shape === 'circle' || shape === 'triangle' || shape === 'infinity' ? 5 : 3.6);
    switch (shape) {
      case 'circle': this.orb(); break;
      case 'star': this.starfall(); break;
      case 'heart': this.fondness(); break;
      case 'spiral': this.whirl(); break;
      case 'zigzag': this.spark(); break;
      case 'triangle': this.lift(); break;
      case 'infinity': this.flight(4.6, 1); break;
      default: this.curious();
    }
  }

  /** a scribble: a curious head tilt */
  curious() {
    this.mood('curious', 2.2);
    this.owl.emote('ask', 0.2);
    this.owlSound('hoot', 0.25);
    this.play({ name: 'curious', dur: 1.8, tick: (f, k) => { const e = env(k, 0.15, 0.3); f.hold.roll = 0.32 * e; f.hold.pitch = 0.06 * e; f.look = this.sc.camera.position; } });
  }

  private orb() {
    const D = this.dims, b = this.base;
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: new THREE.Color(2.6, 2.1, 1.3), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: new THREE.Color(3, 3, 2.7), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    spr.scale.setScalar(0.62); core.scale.setScalar(0.2);
    spr.renderOrder = core.renderOrder = 7;
    this.group.add(spr, core);
    const rad = M.clamp(D.h * 0.55, 0.7, 1.05), a0 = Math.PI / 2;
    const pos = new THREE.Vector3();
    let trail = 0, lastA = a0;
    this.say('tp_shimmer', 0.3, 1.2);
    this.mood('excited', 4.6);
    this.play({
      name: 'orb', dur: 4.8, pull: 1.35, follow: false,
      tick: (f, k, dt) => {
        // the orb rises out of the rune, circles twice round your owl, weaving up and down, then dives into its wings
        const rise = M.smoothstep(k, 0, 0.12), dive = M.smoothstep(k, 0.86, 1);
        const a = a0 + ease(M.clamp((k - 0.08) / 0.8, 0, 1)) * Math.PI * 4;
        const r = rad * rise * (1 - dive * 0.9);
        const y = b.y + M.lerp(0.2, D.h * (0.55 + 0.25 * Math.sin(a * 1.5)), rise) - dive * D.h * 0.15;
        pos.set(b.x + Math.cos(a) * r, y, b.z + Math.sin(a) * r);
        spr.position.copy(pos); core.position.copy(pos);
        const pulse = 0.9 + 0.1 * Math.sin(this.time * 9);
        spr.scale.setScalar(0.62 * pulse * (1 - dive * 0.7)); core.scale.setScalar(0.2 * (1 - dive * 0.6));
        this.lightCol.setHex(0xffd890); this.lightWant = 3.2 * (1 - dive);
        if (this.light) this.light.position.copy(pos);
        // a comet's tail of motes
        if ((trail -= dt) <= 0) { trail = 0.035; this.sc.fx.emit({ x: pos.x, y: pos.y, z: pos.z, vx: R(-0.05, 0.05), vy: R(0, 0.08), life: R(0.5, 0.9), frame: SPR.mote, color: Math.random() < 0.5 ? 0xffe2a0 : 0xfff6dc, size: R(0.03, 0.06), fadeOut: 0.5 }); }
        // your owl chases it round: eyes and head on it, its body turning after it with little hops
        f.look = pos.clone();
        const face = Math.atan2(pos.x - b.x, pos.z - b.z);
        f.rot.y = M.lerp(0, face, M.smoothstep(k, 0.06, 0.2) * (1 - M.smoothstep(k, 0.88, 1)));
        // keep the turn continuous as the orb goes round (no snapping back at the half turn)
        f.rot.y = this.unwrap(f.rot.y);
        f.hold.wingL = f.hold.wingR = 0.25 + Math.max(0, Math.sin(a * 2)) * 0.35;
        if (Math.floor(a / Math.PI) !== Math.floor(lastA / Math.PI) && k < 0.85) this.owl.play('hop');
        lastA = a;
        if (dive > 0.95 && spr.visible) {
          spr.visible = core.visible = false;
          this.sc.fx.burst('sparkle', pos.x, pos.y, pos.z, 12); this.sc.fx.burst('reward', b.x, b.y + D.h * 0.5, b.z, 10);
          this.say('pop_sparkle', 0.4); this.mood('joy', 1.6); this.owl.play('hop');
        }
      },
      end: () => { this.group.remove(spr, core); spr.material.dispose(); core.material.dispose(); this.unwrapped = null; },
    });
  }
  /** continuous yaw (no jump from +pi to -pi) for things that turn round and round */
  private unwrapped: number | null = null;
  private unwrap(a: number): number {
    if (this.unwrapped === null) { this.unwrapped = a; return a; }
    let d = a - (this.unwrapped % (Math.PI * 2));
    d = ((d + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    this.unwrapped += d;
    return this.unwrapped;
  }

  private starfall() {
    const D = this.dims, b = this.base, fx = this.sc.fx;
    this.say('star_shimmer', 0.4);
    this.mood('starry', 3);
    this.flash(0xffe0a0, 2.4);
    let drop = 0;
    this.play({
      name: 'starfall', dur: 2.8, pull: 1.12,
      tick: (f, k, dt) => {
        // gold falling from above, glints and turning gold leaf
        if (k < 0.75 && (drop -= dt) <= 0) {
          drop = 0.02;
          const x = b.x + R(-1, 1) * D.w * 1.1, z = b.z + R(-0.6, 0.8) * D.d, y = b.y + D.h * R(1.3, 1.9);
          if (Math.random() < 0.7) fx.emit({ x, y, z, vy: R(-1.2, -0.6), life: R(1, 1.5), frame: SPR.spark1, color: Math.random() < 0.5 ? 0xffd070 : 0xfff2c8, size: R(0.08, 0.14), gravity: 0.6, fadeIn: 0.1, fadeOut: 0.5, floor: b.y });
          else fx.emit({ x, y, z, vx: R(-0.2, 0.2), vy: R(-0.6, -0.2), vz: R(-0.2, 0.2), life: R(1.6, 2.2), frame: SPR.pixel, color: [0xe0a838, 0xf0c860, 0xc88a2c][Math.floor(Math.random() * 3)], size: R(0.06, 0.09), gravity: 1.2, drag: 1.4, flutter: 0.4, land: true, floor: b.y });
        }
        f.look = new THREE.Vector3(b.x, b.y + D.h * 2.2, b.z + D.d * 0.8);
        f.hold.wingL = f.hold.wingR = 0.6 * env(k, 0.2, 0.3);
        if ((k > 0.18 && k - dt / 2.8 <= 0.18) || (k > 0.48 && k - dt / 2.8 <= 0.48)) this.owl.play('hop');
      },
    });
  }

  private fondness() {
    const D = this.dims, b = this.base;
    this.say('pet_purr', 0.4); this.owlSound('happy', 0.4);
    this.mood('love', 3.2);
    this.flash(0xff9c8c, 2.2);
    const cuddle = this.act('cuddle', null);
    [0, 0.5, 1.1].forEach((d, i) => this.lightShape('heart', new THREE.Vector3(b.x + (i - 1) * D.w * 0.55, b.y + D.h * (0.95 + i * 0.12), b.z + D.d * 0.6), D.w * (0.42 - i * 0.07), [0xffb0a0, 0xffd2b0, 0xff9c8c], { delay: d, rise: 0.28 }));
    this.sc.fx.burst('hearts', b.x, b.y + D.h * 0.7, b.z + D.d * 0.4, 4);
    this.play({
      name: 'fondness', dur: 3,
      tick: (f, k) => {
        if (cuddle) return;
        // wrapping its wings round itself, swaying, eyes closed in a hug
        const e = env(k, 0.18, 0.25);
        f.hold.wingL = f.hold.wingR = 0.55 * e; f.hold.fwd = 0.9 * e; f.hold.sy = -0.05 * e; f.hold.lid = 0.7 * e;
        f.rot.z = Math.sin(this.time * 2.4) * 0.06 * e; f.hold.roll = Math.sin(this.time * 2.4) * 0.12 * e;
        f.scl.set(1 + 0.03 * e, 1 - 0.02 * e, 1 + 0.03 * e);
      },
    });
  }

  private whirl() {
    const D = this.dims, b = this.base, fx = this.sc.fx;
    this.say('whoosh_soft', 0.45); this.mood('dizzy', 3.4);
    let sw = 0;
    this.play({
      name: 'whirl', dur: 3.2,
      tick: (f, k, dt) => {
        // spun round by the spell, then a wobbly, dizzy sway with a few lights circling its head
        const spin = ease(M.clamp(k / 0.32, 0, 1)) * Math.PI * 4;
        const wob = M.smoothstep(k, 0.25, 0.35) * (1 - M.smoothstep(k, 0.85, 1));
        f.rot.y = spin + Math.sin(this.time * 3.1) * 0.25 * wob;
        f.rot.z = Math.sin(this.time * 4.2) * 0.16 * wob; f.rot.x = Math.sin(this.time * 2.7 + 1) * 0.08 * wob;
        f.off.x = Math.sin(this.time * 2.1) * 0.06 * wob;
        f.hold.roll = Math.sin(this.time * 3.3) * 0.3 * wob; f.hold.wingL = 0.4 * wob + Math.max(0, Math.sin(this.time * 4.2)) * 0.5 * wob; f.hold.wingR = 0.4 * wob + Math.max(0, -Math.sin(this.time * 4.2)) * 0.5 * wob;
        if (wob > 0.3 && (sw -= dt) <= 0) {
          sw = 0.12;
          const h = this.face().add(new THREE.Vector3(0, D.h * 0.18, 0));
          const a = this.time * 5;
          fx.emit({ x: h.x + Math.cos(a) * D.w * 0.4, y: h.y, z: h.z + Math.sin(a) * D.w * 0.3, life: 0.7, frame: SPR.spark1, color: 0xfff0c8, size: 0.06, tx: h.x, ty: h.y, tz: h.z, pull: 0.2, swirl: 4, fadeIn: 0.1, fadeOut: 0.4 });
        }
        if (k > 0.97) void b;
      },
    });
  }

  private spark() {
    const D = this.dims, b = this.base, fx = this.sc.fx;
    this.say('sparkle_fizz', 0.5); this.say('pop_puff', 0.35, 0.8);
    this.mood('surprised', 1.8);
    this.flash(0xd8e4ff, 6);
    // jagged threads of light crackling round your owl
    for (let s = 0; s < 4; s++) {
      const a = R(0, Math.PI * 2);
      let p = new THREE.Vector3(b.x + Math.cos(a) * D.w * 0.9, b.y + D.h * R(0.9, 1.4), b.z + Math.sin(a) * D.d * 0.9 + 0.2);
      for (let i = 0; i < 9; i++) {
        const q = p.clone().add(new THREE.Vector3(R(-0.18, 0.18), -D.h * 0.11, R(-0.18, 0.18)));
        for (let j = 0; j < 3; j++) { const w = p.clone().lerp(q, j / 3); fx.emit({ x: w.x, y: w.y, z: w.z, life: 0.28, frame: SPR.spark1, color: j % 2 ? 0xffffff : 0xcfe0ff, size: 0.05, fadeOut: 0.2, delay: s * 0.06 + i * 0.012 }); }
        p = q;
      }
    }
    fx.burst('shock', b.x, b.y + D.h * 0.5, b.z, 1, 0xe0ecff);
    const puff = this.act('puff', null);
    this.feathers(this.at(0.6, 0.6), 5);
    this.play({
      name: 'spark', dur: 2,
      tick: (f, k) => {
        if (puff) return;
        // a startled puff-up: every feather on end, then settling back down with a shiver
        const e = k < 0.12 ? M.smoothstep(k, 0, 0.12) : 1 - M.smoothstep(k, 0.35, 1);
        const jig = Math.sin(this.time * 40) * 0.02 * e;
        f.scl.set(1 + 0.16 * e + jig, 1 + 0.07 * e, 1 + 0.16 * e + jig);
        f.hold.tuft = 1.2 * e; f.hold.wingL = f.hold.wingR = 0.5 * e; f.hold.sy = 0.05 * e;
        f.off.y = Math.max(0, Math.sin(Math.min(1, k / 0.25) * Math.PI)) * 0.18;
      },
    });
  }

  private lift() {
    const D = this.dims, b = this.base, fx = this.sc.fx;
    this.say('tp_shimmer', 0.4, 0.9);
    this.mood('calm', 4.6);
    // a column of soft light round your owl and a ring of light that rises with it
    const veil = new THREE.Mesh(new THREE.CylinderGeometry(D.w * 0.75, D.w * 0.85, D.h * 1.6, 40, 1, true).translate(0, D.h * 0.8, 0),
      new THREE.MeshBasicMaterial({ map: veilTex(), color: new THREE.Color(1.3, 0.9, 0.42), transparent: true, opacity: 0, depthWrite: false, side: THREE.FrontSide, blending: THREE.AdditiveBlending }));
    veil.position.copy(b);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(D.w * 0.72, 0.018, 8, 80).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.2, 1.1), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    veil.renderOrder = ring.renderOrder = 5;
    this.group.add(veil, ring);
    let mt = 0;
    this.play({
      name: 'lift', dur: 4.8, pull: 1.25, follow: true,
      tick: (f, k, dt) => {
        const up = ease(M.clamp((k - 0.08) / 0.3, 0, 1)) * (1 - ease(M.clamp((k - 0.78) / 0.2, 0, 1)));
        const e = env(k, 0.1, 0.12);
        f.off.y = up * D.h * 0.45 + Math.sin(this.time * 2.2) * 0.04 * up;
        f.rot.y = Math.sin(this.time * 0.9) * 0.35 * up;
        f.hold.wingL = f.hold.wingR = 0.55 * up + Math.sin(this.time * 2.2) * 0.08 * up; f.hold.tuft = 0.2 * up; f.hold.pitch = -0.08 * up;
        (veil.material as THREE.MeshBasicMaterial).opacity = 0.16 * e;
        (ring.material as THREE.MeshBasicMaterial).opacity = 0.9 * e;
        ring.position.set(b.x, b.y + 0.05 + f.off.y + D.h * (0.15 + 0.1 * Math.sin(this.time * 1.7)), b.z);
        ring.scale.setScalar(1 + 0.04 * Math.sin(this.time * 3));
        this.lightCol.setHex(0xffd49a); this.lightWant = 2.4 * e;
        if (this.light) this.light.position.set(b.x, b.y + 0.3, b.z + 0.5);
        if ((mt -= dt) <= 0 && e > 0.2) { mt = 0.06; const a = R(0, Math.PI * 2), r = D.w * R(0.55, 0.8); fx.emit({ x: b.x + Math.cos(a) * r, y: b.y + R(0, 0.3), z: b.z + Math.sin(a) * r, vy: R(0.5, 0.9), life: R(1.2, 1.8), frame: SPR.mote, color: Math.random() < 0.5 ? 0xffd890 : 0xfff0c8, size: R(0.025, 0.045), fadeIn: 0.2, fadeOut: 0.7 }); }
        if (k > 0.96 && k - dt / 4.8 <= 0.96) { fx.burst('dust', b.x, b.y, b.z, 5); this.owlSound('land', 0.3); this.mood('joy', 1.2); }
      },
      end: () => { this.group.remove(veil, ring); veil.geometry.dispose(); ring.geometry.dispose(); (veil.material as THREE.Material).dispose(); (ring.material as THREE.Material).dispose(); },
    });
  }

  /** a figure-eight flight round the room (the infinity spell and the loop-the-loop trick); `amp` < 1 for a half try */
  flight(dur: number, amp: number, after?: () => void) {
    const D = this.dims, b = this.base, fx = this.sc.fx;
    const A = (this.sc.camera.aspect < 1 ? 0.78 : M.clamp(D.w * 0.8, 0.8, 1.25)) * amp, H = D.h * 0.42 * Math.max(0.5, amp);
    const prev = new THREE.Vector3(), cur = new THREE.Vector3();
    let yaw = 0, tr = 0, flying = false;
    this.mood('excited', dur);
    this.play({
      name: 'flight', dur, pull: 1.4, follow: true,
      tick: (f, k, dt) => {
        // take off, one figure eight (a sideways 8 round the spot), land
        const lift = M.smoothstep(k, 0, 0.14) * (1 - M.smoothstep(k, 0.86, 1));
        const u = M.clamp((k - 0.1) / 0.78, 0, 1), th = ease(u) * Math.PI * 2;
        cur.set(Math.sin(th) * A, lift * H + Math.sin(th * 2) * 0.1 * lift, ((Math.sin(th * 2) / 2) * A * 0.7 - 0.35) * lift);
        f.off.copy(cur);
        if (!flying && lift > 0.05) { flying = true; this.owl.pose = 'fly'; this.owlSound('flap', 0.4); }
        if (flying && lift < 0.04 && k > 0.5) { flying = false; this.owl.pose = 'stand'; fx.burst('dust', b.x, b.y, b.z, 5); this.owlSound('land', 0.35); }
        const v = cur.clone().sub(prev);
        if (v.lengthSq() > 1e-7 && u > 0 && u < 1) yaw = Math.atan2(v.x, v.z);
        f.rot.y = this.unwrap(M.lerp(0, yaw, M.smoothstep(k, 0.08, 0.16) * (1 - M.smoothstep(k, 0.84, 0.94))));
        f.rot.z = -Math.cos(th) * 0.3 * lift;
        prev.copy(cur);
        if ((tr -= dt) <= 0 && lift > 0.3) { tr = 0.04; const p = this.owl.node.position; fx.emit({ x: p.x, y: p.y + D.h * 0.5, z: p.z, vy: 0.05, life: R(0.8, 1.2), frame: SPR.mote, color: Math.random() < 0.5 ? 0xffe2a0 : 0xfff6dc, size: R(0.03, 0.05), fadeOut: 0.7 }); }
      },
      end: () => { this.unwrapped = null; if (this.owl.pose === 'fly') this.owl.pose = 'stand'; after?.(); },
    });
  }

  // ---------------------------------------------------------------- emotes

  emote(id: EmoteId | TrickId) {
    this.petEnd();
    const D = this.dims, b = this.base, fx = this.sc.fx, o = this.owl;
    const head = this.face();
    switch (id) {
      case 'happy':
        o.setMood('joy', 2.2); o.play('hop'); o.emote('hearts', 0.1); fx.burst('hearts', head.x, head.y + D.h * 0.2, head.z + 0.2, 3);
        this.lightShape('heart', new THREE.Vector3(b.x, b.y + D.h * 1.05, b.z + D.d * 0.5), D.w * 0.32, [0xffb0a0, 0xffd2b0], { n: 26 });
        this.say('pet_happy', 0.35); this.bounceClip(1.4, 1);
        break;
      case 'dance': o.play('dance'); this.say('star_shimmer', 0.2); this.clipFor('dance', 2.6); break;
      case 'sleepy': o.play('yawn'); o.setMood('sleepy', 3.4); fx.burst('zzz', head.x + 0.15, head.y + 0.2, head.z, 4); this.clipFor('sleepy', 3, (f, k) => { const e = env(k, 0.3, 0.3); f.hold.sy = -0.05 * e; f.hold.roll = 0.18 * e; f.hold.lid = 0.3 * e; }); break;
      case 'wave': o.play('wave'); this.owlSound('hoot', 0.3); this.clipFor('wave', 1.5, (_f, k) => { if (k > 0.4 && k < 0.42) fx.burst('sparkle', b.x + D.w * 0.6, b.y + D.h * 0.9, b.z + D.d * 0.4, 4); }); break;
      case 'love': this.fondness(); break;
      case 'surprised':
        o.setMood('surprised', 1.8); o.emote('bang'); this.feathers(this.at(0.7, 0.6), 7); this.owlSound('hoot', 0.4);
        this.clipFor('surprised', 1.5, (f, k) => { const e = k < 0.1 ? k / 0.1 : 1 - M.smoothstep(k, 0.3, 1); f.off.y = Math.sin(Math.min(1, k / 0.3) * Math.PI) * 0.22; f.scl.set(1 + 0.08 * e, 1 + 0.04 * e, 1 + 0.08 * e); f.hold.tuft = 1 * e; f.hold.wingL = f.hold.wingR = 0.7 * e; });
        break;
      case 'proud':
        o.play('present'); fx.burst('reward', b.x, b.y + D.h * 0.6, b.z + 0.2, 12); this.flash(0xffd890, 2); this.say('reward_xp', 0.3);
        this.clipFor('proud', 2.4, (f, k) => { const e = env(k, 0.2, 0.25); f.hold.pitch = -0.2 * e; f.scl.set(1 + 0.04 * e, 1 + 0.03 * e, 1 + 0.04 * e); f.hold.tuft = 0.5 * e; });
        break;
      case 'shy':
        o.setMood('shy', 2.8); this.blushT = 2.8; this.say('pet_purr', 0.25, 1.2);
        this.clipFor('shy', 2.8, (f, k) => { const e = env(k, 0.2, 0.25); f.hold.pitch = 0.16 * e; f.hold.roll = 0.18 * e; f.hold.wingL = f.hold.wingR = 0.3 * e; f.hold.fwd = 0.7 * e; f.rot.y = -0.25 * e + Math.sin(this.time * 3) * 0.05 * e; f.hold.lx = -0.5 * e; });
        break;
      case 'cheer': {
        const bounced = this.act('bounce', null);
        o.setMood('excited', 2.4); this.say('reward_quest', 0.3); this.owlSound('happy', 0.4);
        fx.burst('confetti', b.x, b.y + D.h * 1.1, b.z + 0.2, 26);
        const pal = [0xf2d39a, 0xf0b8b0, 0xfaf3e6, featherColour(o.model.look.palette)];
        for (let i = 0; i < 10; i++) this.feathers(this.at(1.05, 0.4, R(-0.4, 0.4)), 1, pal[i % pal.length]);
        this.clipFor('cheer', 2.2, (f, k) => {
          const e = env(k, 0.1, 0.25);
          f.hold.wingL = f.hold.wingR = (1.5 + Math.sin(this.time * 12) * 0.2) * e;
          if (!bounced) f.off.y = Math.abs(Math.sin(k * Math.PI * 3)) * 0.2 * e;
        });
        break;
      }
      case 'bow': this.bow(1); break;
      default: this.trickMove(id as TrickId, 1); break;
    }
    if (id !== 'dance') o.emote('sparkle', 0.15);
  }
  /** a clip that just holds the stage for an action's length (with optional extra body language) */
  private clipFor(name: string, dur: number, tick?: Clip['tick']) { this.play({ name, dur, tick: tick ?? (() => undefined) }); }
  private bounceClip(dur: number, amp: number) { this.play({ name: 'bounce', dur, tick: (f, k) => { f.off.y += Math.abs(Math.sin(k * Math.PI * 2)) * 0.12 * amp * (1 - k); } }); }

  private bow(amp: number, after?: () => void) {
    const known = amp >= 1 && this.act('bow', null);
    this.mood('proud', 2.2);
    this.clipFor('bow', 2, (f, k) => {
      if (!known) {
        const e = env(k, 0.3, 0.35) * amp;
        f.rot.x = 0.42 * e; f.hold.pitch = 0.3 * e; f.hold.wingL = 0.45 * e; f.hold.wingR = 0.2 * e; f.hold.fwd = 0.6 * e; f.hold.lid = 0.5 * e;
      }
      if (k >= 1 && after) after();
    });
  }

  // ---------------------------------------------------------------- tricks

  /** Your owl tries a trick: done well, half done, the wrong one, or a wobble. `after` when it is over. */
  trick(id: TrickId, out: Outcome, did?: TrickId) {
    this.petEnd();
    if (out === 'success') { this.trickMove(id, 1); return; }
    if (out === 'wrong' && did) {
      this.trickMove(did, 1);
      const c = this.clip;
      if (c) { const end = c.end; c.end = () => { end?.(); setTimeout(() => { if (!this.busy) this.oops(); }, 60); }; }
      return;
    }
    if (out === 'partial') {
      this.trickMove(id, 0.45);
      const c = this.clip;
      if (c) { c.dur *= 0.6; const end = c.end; c.end = () => { end?.(); setTimeout(() => { if (!this.busy) this.oops(); }, 60); }; }
      return;
    }
    this.wobble();
  }
  /** "oh..." a sheepish little head tilt */
  private oops() {
    this.mood('shy', 1.6);
    this.play({ name: 'oops', dur: 1.3, tick: (f, k) => { const e = env(k, 0.2, 0.3); f.hold.roll = -0.3 * e; f.hold.pitch = 0.1 * e; f.look = this.sc.camera.position; } });
  }
  private wobble() {
    this.mood('worried', 2);
    this.owlSound('hop', 0.3);
    this.play({
      name: 'wobble', dur: 2,
      tick: (f, k) => {
        // it starts, loses its balance, teeters, flails a wing and steadies itself
        const e = env(k, 0.1, 0.3), w = Math.sin(k * Math.PI * 5) * (1 - k);
        f.rot.z = w * 0.35 * e; f.off.x = w * 0.08 * e; f.rot.x = Math.sin(k * Math.PI * 3) * 0.08 * e;
        f.hold.wingL = Math.max(0, w) * 1.4 * e; f.hold.wingR = Math.max(0, -w) * 1.4 * e; f.hold.roll = -w * 0.3 * e;
        if (k > 0.55) this.mood('dizzy', 1);
      },
    });
  }
  /** the trick itself; `amp` < 1 for a half-hearted try */
  trickMove(id: TrickId, amp: number) {
    const o = this.owl, D = this.dims, b = this.base, fx = this.sc.fx;
    const good = amp >= 1;
    switch (id) {
      case 'sit':
        if (good) this.mood('proud', 2);
        this.clipFor('sit', 2, (f, k) => {
          // down onto its fluffy bottom with a little bounce, wings tidied, chest out
          const e = env(k, 0.18, 0.22) * amp, land = k > 0.18 ? Math.sin(Math.min(1, (k - 0.18) / 0.15) * Math.PI) * 0.03 : 0;
          f.scl.set(1 + 0.08 * e, 1 - 0.13 * e - land, 1 + 0.08 * e); f.hold.sy = -0.06 * e; f.hold.pitch = -0.08 * e; f.hold.tuft = 0.2 * e;
          if (k > 0.2 && k < 0.22 && good) fx.burst('dust', b.x, b.y, b.z + 0.1, 3);
        });
        break;
      case 'wave':
        o.play('wave');
        this.clipFor('wave', 1.5 * Math.max(0.6, amp));
        if (good) fx.burst('sparkle', b.x + D.w * 0.6, b.y + D.h * 0.95, b.z + D.d * 0.4, 5);
        break;
      case 'hop':
        o.play('hop');
        this.clipFor('hop', 1.2, (f, k) => { f.off.y = Math.max(0, Math.sin(M.clamp(k / 0.55, 0, 1) * Math.PI)) * 0.42 * amp; f.hold.wingL = f.hold.wingR = Math.sin(M.clamp(k / 0.55, 0, 1) * Math.PI) * 0.9 * amp; if (k > 0.55 && k < 0.57 && good) fx.burst('dust', b.x, b.y, b.z, 4); });
        break;
      case 'spin': {
        const twirl = good && this.act('twirl', null);
        this.owlSound('flap', 0.3);
        this.clipFor('spin', 1.4, (f, k) => {
          if (twirl) return;
          // right round on its toes, a little hop to start and the wings out for balance
          f.rot.y = ease(M.clamp(k / 0.8, 0, 1)) * Math.PI * 2 * amp;
          f.off.y = Math.sin(M.clamp(k / 0.8, 0, 1) * Math.PI) * 0.12 * amp;
          f.hold.wingL = f.hold.wingR = Math.sin(M.clamp(k / 0.8, 0, 1) * Math.PI) * 0.8 * amp;
        });
        break;
      }
      case 'bow': this.bow(amp); break;
      case 'highfive': {
        const known = good && this.act('highfive', null);
        this.clipFor('highfive', 1.9, (f, k) => {
          if (k > 0.42 && k < 0.44 && good) {
            const p = this.at(1.0, 1.4, 0.55);
            fx.burst('sparkle', p.x, p.y, p.z, 10); fx.burst('reward', p.x, p.y - 0.2, p.z, 6); this.say('pop_sparkle', 0.45); this.flash(0xfff0c0, 3);
          }
          if (known) return;
          // a wing up and forward to meet your hand, a lean in, a slap, and a proud little bounce
          const up = M.smoothstep(k, 0, 0.35) * (1 - M.smoothstep(k, 0.62, 0.9)) * amp;
          const slap = k > 0.42 ? Math.exp(-(k - 0.42) * 18) : 0;
          f.hold.wingR = 1.75 * up; f.hold.fwd = 1.05 * up; f.hold.roll = -0.15 * up; f.rot.x = 0.08 * up + slap * 0.06; f.rot.z = 0.06 * up;
          f.off.z = 0.1 * up;
        });
        break;
      }
      case 'roll': {
        const known = good && this.act('roll', null);
        this.clipFor('roll', 2.6, (f, k) => {
          if (known) return;
          // flops over on its side and plays dead (eyes shut), then rolls right over and pops back up
          const flop = ease(M.clamp(k / 0.2, 0, 1)), over = ease(M.clamp((k - 0.5) / 0.35, 0, 1));
          f.rot.z = -(flop * Math.PI * 0.5 + over * Math.PI * 1.5) * amp;
          if (k > 0.2 && k < 0.5) { this.mood('calm', 0.4); f.hold.wingL = 0.15; f.hold.jaw = 0.2; }
          f.off.y = Math.sin(over * Math.PI) * 0.16;
          if (k > 0.86 && k < 0.88) { if (good) { this.mood('joy', 1.4); fx.burst('dust', b.x, b.y, b.z, 5); } }
        });
        break;
      }
      case 'loop': this.flight(good ? 4 : 2.6, good ? 0.85 : 0.4); break;
    }
    if (good) this.gaze(2.5);
  }

  // ---------------------------------------------------------------- treats

  /** Toss a treat (a little glossy berry) from the bottom of the screen into your owl's beak; it gobbles it up. */
  treat(onEaten?: () => void) {
    this.petEnd();
    const cam = this.sc.camera, D = this.dims;
    const berry = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ color: 0x7a1830, roughness: 0.22, metalness: 0, emissive: 0x200408 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.075, 20, 14), skin);
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.07, 6).rotateZ(0.9).translate(0.03, 0.075, 0), new THREE.MeshStandardMaterial({ color: 0x3f6a2c, roughness: 0.6 }));
    berry.add(body, leaf);
    this.group.add(berry);
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1), fwd = cam.getWorldDirection(new THREE.Vector3());
    const from = cam.position.clone().addScaledVector(fwd, 0.9).addScaledVector(right, 0.25).addScaledVector(up, -0.42);
    const beak = (): THREE.Vector3 => this.face().add(new THREE.Vector3(0, -D.h * 0.07, D.d * 0.22));
    this.mood('excited', 1.2);
    this.say('whoosh_soft', 0.25, 1.3);
    let eaten = false;
    this.play({
      name: 'treat', dur: 2.1,
      tick: (f, k) => {
        const u = M.clamp(k / 0.3, 0, 1), to = beak();
        f.look = berry.position.clone();
        if (!eaten) {
          berry.position.lerpVectors(from, to, u);
          berry.position.y += Math.sin(u * Math.PI) * 0.35;
          berry.rotation.set(u * 9, u * 5, 0);
          // it leans out and opens its beak for it
          f.hold.jaw = 0.9 * M.smoothstep(u, 0.4, 0.9); f.rot.x = 0.12 * M.smoothstep(u, 0.5, 1); f.hold.pitch = -0.1 * u;
          if (u >= 1) {
            eaten = true; berry.visible = false;
            this.act('peck');
            this.say('eat_crunch', 0.5); setTimeout(() => this.say('eat_gulp', 0.4), 380);
            this.sc.fx.burst('crumbs', to.x, to.y, to.z, 5, 0x8a2a3a);
            onEaten?.();
          }
        } else {
          // chomp, chomp, gulp: then a happy wriggle
          const c = (k - 0.3) / 0.7;
          f.hold.jaw = Math.max(0, Math.sin(c * Math.PI * 6)) * 0.5 * (1 - c);
          f.scl.set(1 + Math.sin(c * Math.PI * 6) * 0.015, 1, 1);
          if (c > 0.55) { this.mood('love', 1.4); f.rot.z = Math.sin(this.time * 14) * 0.05 * (1 - c); f.hold.lid = 0.45; }
          if (c > 0.55 && c < 0.58) { this.sc.fx.burst('hearts', to.x, to.y + 0.1, to.z, 2); }
        }
      },
      end: () => { this.group.remove(berry); body.geometry.dispose(); leaf.geometry.dispose(); skin.dispose(); (leaf.material as THREE.Material).dispose(); },
    });
  }

  // ---------------------------------------------------------------- the shy blush

  private stepBlush(dt: number) {
    this.blushT -= dt;
    const want = this.blushT > 0 ? M.smoothstep(this.blushT, 0, 0.6) : 0;
    const cam = this.sc.camera, head = this.face(), r = (() => { try { return this.owl.faceRadius(); } catch { return 0.3; } })();
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), toCam = cam.position.clone().sub(head).normalize();
    this.blush.forEach((s, i) => {
      const m = s.material as THREE.SpriteMaterial;
      m.opacity += (want * 0.55 - m.opacity) * Math.min(1, dt * 5);
      s.visible = m.opacity > 0.01;
      s.position.copy(head).addScaledVector(right, (i ? 1 : -1) * r * 0.62).add(new THREE.Vector3(0, -r * 0.42, 0)).addScaledVector(toCam, r * 0.5);
      s.scale.setScalar(r * 0.75);
    });
  }
}
