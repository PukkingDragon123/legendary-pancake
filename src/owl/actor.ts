// The owl's body language. Every moving part is a damped spring chasing a target, so motion overshoots and settles like
// something soft and alive. Layers stack on top of each other: a mood sets the face and posture, an action plays a short
// clip (hop, dance, yawn...), idle life adds breathing, blinks, glances and head tilts, and the breathing exercise can
// drive the chest directly. The eyes keep to natural expressions (blinks, a happy squint, sleepy lids, wide or narrowed
// ink dots: src/owl/eyes.ts); reactions are body language plus a subtle touch of light in the scene (a few warm motes,
// glints, a musical shimmer: src/world/fx.ts, Fx.cue). [fx10]
//
// [owl27] Fat, fluffy and bouncy: a physics layer under everything.
//   - Every spring is integrated at a fixed 120 Hz (sub-stepped, a frame's time capped at 0.25 s), so a slow frame can
//     never blow a spring up (an old bug made the owl vanish when springs exploded on slow frames).
//   - Secondary motion is driven by the root's acceleration (measured from where `node` moves in the world, plus the
//     actor's own hops): the fat belly sloshes (a soft-body offset in the vertex shaders, src/owl/soft.ts), the head lags
//     and catches up, the body tips and wobbles, the tufts, wing tips and tail flick and settle, and the fluff ruffles
//     and lies down again.
//   - Squash on landing and stretch on take-off, volume-preserving (a squashed owl bulges out), the feet kept planted.
//   - Breathing swells the belly; head turns overshoot a little and settle.
//
// Public API (stable: other features build on it; additions are marked [owl27]):
//   new OwlActor(look, hooks?)        node (add it to a scene), model, height, headWorld, ready, rebuild(look), dispose()
//   update(dt) / settle()             step it each frame / snap every spring to rest (first frame, screenshots)
//   mood, setMood(m, hold?)           OwlMood; react(mood, mark?, hold?); emote(kind, delay?) (EmoteKind)
//   pose                              OwlPose: 'stand' | 'sleep' | 'fly' | 'breathe' | 'sit'
//   act / play(a), action, loop       OwlAction clips; `loop` replays one whenever it ends
//   lookAt                            a world point to look at (null: idle glances)
//   breath, dark, still, wingMax, wingbeat, flapRate, hold (OwlHold), hooks (ActorHooks: fx, sound, emote)
//   poke()                            a tap: a cycle of natural reactions (a huff if you keep poking)
//   [owl27] poke(point, impulse = 1)  press the soft body where touched: `point` in `node`'s local frame (e.g.
//                                     owl.node.worldToLocal(hit.point)); the belly or head dents there and springs back,
//                                     the fluff parts round it, the mass wobbles. No mood change: the caller reacts.
//   [owl27] lookAtScreen(x, y, cam?)  follow a finger: x, y in normalized device coords (-1..1, y up). With the camera the
//                                     head and eyes turn to that point on the glass; without it, x/y are a gaze (right/up).
//                                     lookAtScreen(null) lets go.
//   [owl27] actions                   'wiggle' (a happy waggle), 'cuddle' (leans in and nuzzles), 'bounce' (three little
//                                     hops), 'flip' (a backflip), 'roll' (a forward roly-poly, then dizzy), 'highfive'
//                                     (a raised wing and a slap), 'bow', 'twirl' (a spin on the spot), 'sneeze', 'puff'
//                                     (fluffs up into a ball, then settles)
//   [owl27] ACTION_LEN                each action's length in seconds
import * as THREE from 'three';
import { PX } from '../gfx/box.ts';
import { sceneFx, type Cue } from '../world/fx.ts';

/** a reaction's touch of light (the old emote marks' names) */
export type EmoteKind = Cue;
import { defaultEye, type EyeMode, type EyeState } from './eyes.ts';
import { buildOwl, MM_WORLD, type OwlLook, type OwlModel } from './model.ts';
import { POKES } from './soft.ts';

export type OwlMood = 'neutral' | 'happy' | 'joy' | 'sleepy' | 'asleep' | 'surprised' | 'love' | 'proud' | 'curious' | 'sad' | 'worried' | 'dizzy' | 'calm' | 'excited'
  | 'shy' | 'flustered' | 'determined' | 'grumpy' | 'starry' | 'teary';
export type OwlAction = 'none' | 'hop' | 'dance' | 'ruffle' | 'yawn' | 'spin' | 'wave' | 'nod' | 'peck' | 'present' | 'stretch' | 'flap' | 'shiver'
  | 'wiggle' | 'cuddle' | 'bounce' | 'flip' | 'roll' | 'highfive' | 'bow' | 'twirl' | 'sneeze' | 'puff';
export type OwlPose = 'stand' | 'sleep' | 'fly' | 'breathe' | 'sit';
export type OwlFx = 'feather' | 'zzz' | 'heart' | 'note' | 'sparkle' | 'dust' | 'tear';
export type OwlSound = 'hoot' | 'flap' | 'hop' | 'land' | 'happy' | 'snore' | 'yawn' | 'rustle';

/** [owl27] Each action's length (s). */
export const ACTION_LEN: Record<OwlAction, number> = {
  none: 0, hop: 0.62, dance: 2.6, ruffle: 1.1, yawn: 1.9, spin: 1.7, wave: 1.5, nod: 0.8, peck: 0.9, present: 2.4, stretch: 1.8, flap: 1.2, shiver: 0.8,
  wiggle: 1.3, cuddle: 2.4, bounce: 1.7, flip: 1.3, roll: 1.6, highfive: 1.5, bow: 1.8, twirl: 1.5, sneeze: 1.6, puff: 2.0,
};

/** A damped spring for one channel, integrated by the actor at a fixed rate. `f` is an outside force (per unit mass). */
class Spring {
  v = 0;
  constructor(public x = 0, public target = 0, public k = 120, public d = 14) {}
  step(h: number, f = 0) {
    const a = (this.target - this.x) * this.k - this.v * this.d + f;
    this.v += a * h;
    this.x += this.v * h;
    return this.x;
  }
  kick(v: number) { this.v += v; }
  snap(x: number) { this.x = this.target = x; this.v = 0; }
}

/** eb: the drawn anime brow (+ determined, - worried); blush: embarrassed cheeks */
interface Face { lid: number; low: number; tilt: number; pupil: number; mode: EyeMode; brow: number; browTilt: number; tuft: number; jaw: number; pitch: number; roll: number; tear?: boolean; eb?: number; blush?: number }
const FACES: Record<OwlMood, Face> = {
  neutral: { lid: 0, low: 0, tilt: 0, pupil: 5, mode: 'normal', brow: 0, browTilt: 0, tuft: 0, jaw: 0, pitch: 0, roll: 0 },
  happy: { lid: 0.06, low: 0.32, tilt: -0.1, pupil: 5.5, mode: 'normal', brow: 0.4, browTilt: -0.2, tuft: 0.25, jaw: 0, pitch: -0.04, roll: 0.06 },
  joy: { lid: 0, low: 0, tilt: 0, pupil: 5, mode: 'happy', brow: 0.6, browTilt: -0.2, tuft: 0.4, jaw: 0.5, pitch: -0.1, roll: 0 },
  sleepy: { lid: 0.56, low: 0.08, tilt: -0.15, pupil: 6.5, mode: 'half', brow: -0.2, browTilt: -0.15, tuft: -0.55, jaw: 0, pitch: 0.12, roll: 0.1 },
  asleep: { lid: 1, low: 0, tilt: 0, pupil: 5, mode: 'closed', brow: -0.3, browTilt: 0, tuft: -0.85, jaw: 0, pitch: 0.24, roll: 0.06 },
  surprised: { lid: 0, low: 0, tilt: 0, pupil: 3, mode: 'wide', brow: 1, browTilt: 0, tuft: 0.7, jaw: 0.7, pitch: -0.08, roll: 0 },
  love: { lid: 0.08, low: 0.2, tilt: 0, pupil: 5, mode: 'happy', brow: 0.5, browTilt: -0.3, tuft: 0.3, jaw: 0.15, pitch: -0.05, roll: 0.14 },
  proud: { lid: 0.34, low: 0.3, tilt: 0.05, pupil: 5, mode: 'normal', brow: 0.2, browTilt: 0.2, tuft: 0.45, jaw: 0, pitch: -0.18, roll: 0 },
  curious: { lid: 0.04, low: 0, tilt: 0, pupil: 6.6, mode: 'normal', brow: 0.6, browTilt: 0.5, tuft: 0.35, jaw: 0, pitch: 0, roll: 0.36 },
  sad: { lid: 0.3, low: 0, tilt: -0.75, pupil: 6.8, mode: 'normal', brow: -0.1, browTilt: -0.8, tuft: -0.9, jaw: 0, pitch: 0.16, roll: 0.05 },
  worried: { lid: 0.1, low: 0, tilt: -0.6, pupil: 4, mode: 'normal', brow: 0.4, browTilt: -0.8, tuft: -0.4, jaw: 0, pitch: 0.04, roll: -0.05 },
  dizzy: { lid: 0.12, low: 0, tilt: 0, pupil: 5, mode: 'normal', brow: 0.3, browTilt: 0, tuft: -0.2, jaw: 0.4, pitch: 0, roll: 0.25 },
  calm: { lid: 1, low: 0, tilt: 0, pupil: 5, mode: 'closed', brow: 0.05, browTilt: 0, tuft: -0.15, jaw: 0, pitch: -0.02, roll: 0 },
  excited: { lid: 0, low: 0.15, tilt: 0, pupil: 7, mode: 'normal', brow: 0.8, browTilt: -0.1, tuft: 0.7, jaw: 0.4, pitch: -0.08, roll: 0 },
  // [fx10] natural faces only: no blush marks, drawn brows, sparkly, teary or > < eyes
  shy: { lid: 0, low: 0, tilt: 0, pupil: 5, mode: 'happy', brow: 0.2, browTilt: -0.3, tuft: -0.2, jaw: 0, pitch: 0.1, roll: 0.22 },
  flustered: { lid: 0, low: 0, tilt: 0, pupil: 5, mode: 'happy', brow: 0.5, browTilt: -0.4, tuft: 0.5, jaw: 0.3, pitch: 0.02, roll: -0.12 },
  determined: { lid: 0.22, low: 0.1, tilt: 0.45, pupil: 5.6, mode: 'normal', brow: -0.2, browTilt: 0.6, tuft: 0.6, jaw: 0, pitch: 0.06, roll: 0 },
  grumpy: { lid: 0.42, low: 0, tilt: 0.85, pupil: 4.6, mode: 'normal', brow: -0.4, browTilt: 0.8, tuft: 0.8, jaw: 0, pitch: 0.1, roll: -0.08 },
  starry: { lid: 0, low: 0.22, tilt: 0, pupil: 7, mode: 'normal', brow: 0.7, browTilt: -0.2, tuft: 0.55, jaw: 0.3, pitch: -0.12, roll: 0.05 },
  teary: { lid: 0.08, low: 0.12, tilt: -0.5, pupil: 6.5, mode: 'normal', brow: 0.2, browTilt: -0.6, tuft: -0.3, jaw: 0.15, pitch: 0.06, roll: 0.08 },
};

/** [profile] A held pose for the photo studio: offsets added to what the pose, mood and action ask for. */
export interface OwlHold { wingL?: number; wingR?: number; /** swing the raised wings forward (radians), so they show their face to the front */ fwd?: number; lean?: number; pitch?: number; roll?: number; yaw?: number; tuft?: number; jaw?: number; lx?: number; ly?: number; sy?: number; lid?: number }

export interface ActorHooks {
  fx?(kind: OwlFx, at: THREE.Vector3, n?: number): void;
  sound?(id: OwlSound): void;
  /** route emote marks yourself (by default they pop on the shared emote layer, beside the head on screen) */
  emote?(kind: EmoteKind, actor: OwlActor, delay: number): void;
}

/** [owl27] the physics' fixed step, and the most time one frame may advance it */
const STEP = 1 / 120, MAX_FRAME = 0.25;
const clamp = THREE.MathUtils.clamp;
const ease = (t: number) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

/** [owl27] one dent in the soft body (see poke) */
interface Dent { part: 'body' | 'head'; at: THREE.Vector3; dir: THREE.Vector3; r: number; d: Spring; age: number }

export class OwlActor {
  readonly node = new THREE.Group();
  model: OwlModel;
  mood: OwlMood = 'neutral';
  pose: OwlPose = 'stand';
  action: OwlAction = 'none';
  /** world point to look at (null = idle glances) */
  lookAt: THREE.Vector3 | null = null;
  /** 0..1 lung fullness, driven by the breathing exercise while pose === 'breathe' */
  breath = 0;
  /** 0..1 how dark it is (pupils dilate) */
  dark = 0;
  /** hold still: no idle glances or fidgets (used in menus and screenshots) */
  still = false;
  /** [cine18] how far the wings may open (close-up cinematics keep them near the body) */
  wingMax = Infinity;
  /** in the fly pose: 1 = full wingbeats, 0 = gliding on spread wings (the breathing flight eases between them) */
  wingbeat = 1;
  /** in the fly pose: wingbeat speed multiplier */
  flapRate = 1;
  private flapPh = 0;
  /** [profile] a held studio pose layered on top (null = none) */
  hold: OwlHold | null = null;
  /** [profile] an action replayed whenever it ends (a looping clip in the photo studio) */
  loop: OwlAction = 'none';
  hooks: ActorHooks = {};

  private moodUntil = 0;
  private baseMood: OwlMood = 'neutral';
  private actT = 0;
  private actLen = 0;
  private time = 0;
  private nextBlink = 2;
  private blinkT = -1;
  private nextGlance = 1.5;
  private glance = new THREE.Vector2();
  private nextFidget = 5;
  private zzzT = 0;
  private eye: EyeState = defaultEye();
  private earTwitch = 3;
  private nictT = -1;
  private pokeN = 0;
  private pokes: number[] = [];
  // springs
  private s = {
    sy: new Spring(1, 1, 170, 9), sxz: new Spring(1, 1, 160, 11), lean: new Spring(0, 0, 90, 10), roll0: new Spring(0, 0, 80, 6),
    yaw: new Spring(0, 0, 140, 10.5), pitch: new Spring(0, 0, 110, 11), roll: new Spring(0, 0, 90, 9),
    wingL: new Spring(0, 0, 200, 14), wingR: new Spring(0, 0, 200, 14), fwd: new Spring(0, 0, 120, 14),
    tuftL: new Spring(0, 0, 180, 7), tuftR: new Spring(0, 0, 180, 7), brow: new Spring(0, 0, 160, 15), browTilt: new Spring(0, 0, 160, 15),
    jaw: new Spring(0, 0, 220, 18), tail: new Spring(0, 0, 120, 6), tailY: new Spring(0, 0, 120, 6), lid: new Spring(0, 0, 260, 26), low: new Spring(0, 0, 160, 18),
    tilt: new Spring(0, 0, 160, 18), pupil: new Spring(5, 5, 60, 14), lx: new Spring(0, 0, 260, 24), ly: new Spring(0, 0, 260, 24),
    blush: new Spring(0, 0, 90, 16), eb: new Spring(0, 0, 200, 18),
    // [owl27] the fat: the belly's mass (mm), the head's lag (mm), the fluff's puff
    jx: new Spring(0, 0, 120, 6.5), jy: new Spring(0, 0, 140, 6.5), jz: new Spring(0, 0, 120, 6.5),
    hx: new Spring(0, 0, 170, 9.5), hy: new Spring(0, 0, 200, 10), hz: new Spring(0, 0, 170, 9.5),
    puff: new Spring(0, 0, 60, 9),
  };
  private air = 0;
  private airV = 0;
  /** [owl27] physics time not yet stepped */
  private acc = 0;
  /** [owl27] the root's motion (world), its acceleration in the owl's frame (smoothed, world units / s^2) */
  private lastPos = new THREE.Vector3();
  private lastVel = new THREE.Vector3();
  private tracked = false;
  private rootAcc = new THREE.Vector3();
  /** [owl27] how stirred up the fluff is (decays) */
  private ruff = 0;
  private dents: Dent[] = [];
  private screenLook: { x: number; y: number; cam?: THREE.Camera } | null = null;
  private furBase: [number, number] | null = null;
  /** [owl27] the root's own rotation for flips, rolls and twirls (about the body's centre) */
  private rootRot = new THREE.Euler(0, 0, 0, 'YXZ');
  private launched = 0;
  private airT = 0;
  private sneezed = false;
  private slapped = false;

  constructor(look: OwlLook, hooks: ActorHooks = {}) {
    this.hooks = hooks;
    this.model = buildOwl(look);
    this.node.add(this.model.rig.root);
    this.applyEyes(true);
  }

  get height() { return this.model.height; }
  get headWorld(): THREE.Vector3 { return this.model.rig.bones.head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, this.model.headUp * PX * this.node.scale.y, 0)); }
  /** resolves when the painted toy model is in (and its outfit is on) */
  get ready(): Promise<void> { return this.model.ready; }

  rebuild(look: OwlLook) {
    const old = this.model;
    this.node.remove(old.rig.root);
    old.dispose();
    this.model = buildOwl(look);
    this.node.add(this.model.rig.root);
    this.furBase = null;
    this.dents = [];
    this.applyEyes(true);
  }

  /** Set the resting mood, or a temporary one for `hold` seconds. */
  setMood(m: OwlMood, hold = 0) {
    if (hold > 0) { this.mood = m; this.moodUntil = this.time + hold; }
    else { this.baseMood = m; if (this.time >= this.moodUntil) this.mood = m; }
  }

  play(a: OwlAction) {
    this.action = a;
    this.actT = 0;
    this.actLen = ACTION_LEN[a] ?? 1;
    this.launched = 0;
    this.sneezed = false;
    this.slapped = false;
    const h = this.hooks, s = this.s;
    if (a === 'hop') { s.sy.kick(-2.2); h.sound?.('hop'); }
    if (a === 'ruffle') { h.sound?.('rustle'); h.fx?.('feather', this.chest(), 7); this.ruff = Math.max(this.ruff, 0.8); }
    if (a === 'dance') { this.setMood('joy', 2.6); h.sound?.('happy'); this.emote('notes'); }
    if (a === 'yawn') { this.setMood('sleepy', 2.2); h.sound?.('yawn'); this.emote('zzz', 0.5); }
    if (a === 'spin') { this.setMood('curious', 1.8); this.emote('ask', 0.5); }
    if (a === 'wave' || a === 'flap') h.sound?.('flap');
    if (a === 'present') { this.setMood('proud', 2.4); this.emote('sparkle', 0.3); }
    // [owl27] the new clips' moods and cues
    if (a === 'wiggle') { this.setMood('joy', 1.4); h.sound?.('happy'); }
    if (a === 'cuddle') { this.setMood('love', 2.5); h.sound?.('happy'); this.emote('hearts', 0.4); }
    if (a === 'bounce') { this.setMood('excited', 1.8); }
    if (a === 'flip') { this.setMood('excited', 1.6); s.sy.kick(-2.6); h.sound?.('flap'); }
    if (a === 'roll') { this.setMood('joy', 1.2); s.sy.kick(-1.6); h.sound?.('rustle'); }
    if (a === 'highfive') { this.setMood('excited', 1.6); }
    if (a === 'bow') { this.setMood('proud', 1.9); }
    if (a === 'twirl') { this.setMood('joy', 1.6); h.sound?.('flap'); this.emote('sparkle', 0.5); }
    if (a === 'sneeze') { this.setMood('neutral', 0.1); }
    if (a === 'puff') { this.setMood('proud', 2.0); h.sound?.('rustle'); this.ruff = Math.max(this.ruff, 0.5); }
  }

  /** [owl27] Same as play (a shorter name for the clips). */
  act(a: OwlAction) { this.play(a); }

  /** A reaction's subtle touch of light round the owl's head, in the scene that draws it (see Fx.cue in src/world/fx.ts). */
  emote(kind: EmoteKind, delay = 0) {
    if (this.hooks.emote) { this.hooks.emote(kind, this, delay); return; }
    sceneFx.cue(kind, this.node, this.faceCentre(), this.faceRadius(), delay);
  }
  /** World centre of the face (between the eyes). */
  faceCentre(out = new THREE.Vector3()): THREE.Vector3 {
    const [a, b] = this.model.eyeMeshes;
    if (!a || !b || !a.parent || (a.position.lengthSq() === 0 && b.position.lengthSq() === 0)) return out.copy(this.headWorld).add(new THREE.Vector3(0, -this.model.headUp * PX * 0.5 * this.node.scale.y, 0));
    const p = a.getWorldPosition(new THREE.Vector3());
    return b.getWorldPosition(out).add(p).multiplyScalar(0.5);
  }
  /** World radius of the head (half its width). */
  faceRadius(): number {
    const s = this.model.rig.root.getWorldScale(new THREE.Vector3()).x;
    return (this.model.g.headW / 2) * PX * s;
  }
  /** A reaction in one go: a mood held for `hold` seconds and its touch of light. */
  react(mood: OwlMood, mark?: EmoteKind, hold = 1.8) {
    this.setMood(mood, hold);
    if (mark) this.emote(mark);
  }

  /**
   * With no arguments: a quick, satisfying reaction to being tapped (a cycle of natural reactions, and a huff if you keep
   * poking). [owl27] With a point (in `node`'s local frame) and an impulse (1 = a firm tap, 0.3 = a stroke): the soft
   * body dents there and springs back, the fluff parts round the touch and the mass wobbles; no mood change.
   */
  poke(at?: THREE.Vector3, impulse = 1) {
    if (at) { this.press(at, impulse); return; }
    if (this.pose === 'sleep') { this.setMood('sleepy', 1.4); this.s.sy.kick(-1.5); this.hooks.fx?.('zzz', this.headWorld, 2); this.emote('zzz'); return; }
    this.pokes = this.pokes.filter((t) => this.time - t < 3.6);
    this.pokes.push(this.time);
    if (this.pokes.length >= 6) {
      // poked once too often: a cross little huff, then all forgiven
      this.pokes = [];
      this.setMood('grumpy', 1.9); this.s.sy.kick(1.8); this.s.tuftL.kick(16); this.s.tuftR.kick(16); this.hooks.sound?.('hoot');
      this.emote('anger'); this.emote('steam', 0.12);
      return;
    }
    const h = this.hooks;
    switch (this.pokeN++ % 7) {
      case 0: this.play('hop'); this.setMood('joy', 1.6); this.emote('sparkle'); break;
      case 1: this.setMood('surprised', 1.0); this.s.sy.kick(2.4); this.s.tuftL.kick(14); this.s.tuftR.kick(14); h.sound?.('hoot'); this.emote('bang'); break;
      case 2: this.setMood('shy', 1.9); this.s.roll.kick(3); this.s.sy.kick(-0.8); this.emote('sweat'); break;
      case 3: this.play('spin'); break;
      case 4: this.setMood('love', 1.8); h.fx?.('heart', this.headWorld, 2); h.sound?.('happy'); this.s.sy.kick(-1.2); this.emote('hearts'); break;
      case 5: this.play('dance'); break;
      default: this.setMood('flustered', 1.5); this.play('ruffle'); this.emote('sweat', 0.1); break;
    }
  }

  /** [owl27] Press the soft body at a point of `node`'s local frame (see poke). */
  private press(at: THREE.Vector3, impulse: number) {
    const m = this.model, F = m.frames;
    if (!F) return;
    const k = clamp(impulse, 0, 3);
    this.node.updateWorldMatrix(true, true);
    const w = this.node.localToWorld(at.clone());
    const hb = m.soft.head.uSBox.value, bb = m.soft.body.uSBox.value;
    const inHead = F.head.worldToLocal(w.clone());
    const part: 'body' | 'head' = inHead.y > hb.x + 1.5 ? 'head' : 'body';
    const local = part === 'head' ? inHead : F.body.worldToLocal(w.clone());
    const box = part === 'head' ? hb : bb;
    const centre = new THREE.Vector3(0, (box.x + box.y) / 2, part === 'head' ? 0 : 1);
    const dir = centre.sub(local);
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1);
    dir.normalize();
    // the oldest dent makes way
    let d = this.dents.find((x) => Math.abs(x.d.x) < 0.02 && Math.abs(x.d.v) < 0.2);
    if (!d) {
      if (this.dents.length < POKES) { d = { part, at: new THREE.Vector3(), dir: new THREE.Vector3(), r: 1, d: new Spring(0, 0, 150, 9), age: 0 }; this.dents.push(d); }
      else d = this.dents.reduce((a, b) => (a.age > b.age ? a : b));
    }
    d.part = part; d.at.copy(local); d.dir.copy(dir); d.age = 0;
    d.r = (part === 'head' ? m.g.headW : m.g.bodyW) / 0.56 * 0.2;
    d.d.snap(0); d.d.kick(24 * k);
    // the mass sloshes away from the touch, the fluff stirs, a little squash
    const s = this.s, push = 9 * k;
    if (part === 'body') { s.jx.kick(dir.x * push); s.jy.kick(dir.y * push * 0.6); s.jz.kick(dir.z * push); }
    else { s.hx.kick(dir.x * push * 0.6); s.hz.kick(dir.z * push * 0.6); s.tuftL.kick(-4 * k); s.tuftR.kick(-4 * k); }
    s.sy.kick(-0.7 * k);
    this.ruff = Math.min(1, this.ruff + 0.35 * k);
  }

  /** [owl27] Follow a point on the screen (a finger): x, y in normalized device coords (-1..1, y up). With the camera
   * the head and eyes turn to that point on the glass; without one, x and y are a gaze (right, up). null lets go. */
  lookAtScreen(x: number | null, y = 0, cam?: THREE.Camera) {
    this.screenLook = x === null ? null : { x: clamp(x, -1.5, 1.5), y: clamp(y, -1.5, 1.5), cam };
  }

  private chest() { const g = this.model.g; return this.node.localToWorld(new THREE.Vector3(0, (g.bodyY + g.bodyH * 0.65) * PX, g.chestZ * PX)); }

  /** [owl27] The root's acceleration in the owl's own frame (world units / s^2, per unit of the owl's size). */
  private trackRoot(dt: number) {
    const p = this.node.getWorldPosition(new THREE.Vector3());
    if (!this.tracked || dt <= 1e-4) { this.lastPos.copy(p); this.lastVel.set(0, 0, 0); this.tracked = true; return; }
    const v = p.clone().sub(this.lastPos).divideScalar(dt);
    // a teleport (placed somewhere new) is not a movement
    if (v.lengthSq() > 40 * 40) v.copy(this.lastVel);
    const a = v.clone().sub(this.lastVel).divideScalar(Math.max(dt, 1 / 60));
    if (a.lengthSq() > 80 * 80) a.setLength(80);
    const q = this.node.getWorldQuaternion(new THREE.Quaternion()).invert();
    const sc = Math.max(0.05, this.node.getWorldScale(new THREE.Vector3()).y);
    a.applyQuaternion(q).divideScalar(sc);
    this.rootAcc.lerp(a, 1 - Math.exp(-dt * 30));
    this.lastPos.copy(p);
    this.lastVel.copy(v);
  }

  update(dt: number) {
    dt = Math.max(0, dt);
    this.time += dt;
    const t = this.time, s = this.s, B = this.model.rig.bones;
    if (this.time >= this.moodUntil && this.mood !== this.baseMood) this.mood = this.baseMood;
    let mood = this.mood;
    if (this.pose === 'sleep') mood = this.time < this.moodUntil ? this.mood : 'asleep';
    if (this.pose === 'breathe' && this.time >= this.moodUntil) mood = 'calm';
    const F = FACES[mood];
    this.trackRoot(dt);

    // ---------------- targets from pose + mood
    let sy = 1, sxz = 1, lean = 0, pitch = F.pitch, roll = F.roll, yaw = 0, bodyRoll = 0;
    let wingL = 0, wingR = 0, fwd = 0, tuftL = F.tuft, tuftR = F.tuft, jaw = F.jaw, tail = 0, tailY = 0;
    let brow = F.brow, browTilt = F.browTilt;
    let lid = F.lid, low = F.low, tilt = F.tilt, pupil = F.pupil + this.dark * 1.6, mode = F.mode;
    const blush = F.blush ?? 0, eb = F.eb ?? 0;
    let lx = 0, ly = 0, puff = 0, belly = 0;
    const rot = this.rootRot.set(0, 0, 0);

    // breathing: a slow, visible rise of the chest, the belly swelling with it [owl27]
    const idleBreath = Math.sin(t * (this.pose === 'sleep' ? 1.15 : 1.7)) * 0.5 + 0.5;
    if (this.pose === 'breathe') {
      const b = this.breath;
      sy += b * 0.07; sxz += b * 0.05; pitch -= b * 0.1; wingL = wingR = b * 0.22; tuftL += b * 0.4; tuftR += b * 0.4; tail = b * 0.2; belly = b * 1.5;
    } else if (this.pose === 'sleep') {
      sy += idleBreath * 0.03 - 0.05; sxz += idleBreath * 0.025 + 0.03; pitch = Math.max(pitch, 0.24); tail = -0.1; belly = idleBreath * 0.7;
      if ((this.zzzT -= dt) <= 0) { this.zzzT = 2.6; this.hooks.fx?.('zzz', this.headWorld, 1); }
    } else {
      sy += idleBreath * 0.014; sxz += idleBreath * 0.008; belly = idleBreath * 0.45;
    }
    if (this.pose === 'fly') {
      // a real wingbeat: open wings sweeping from well above the back to below the body, the downstroke quicker
      this.flapPh += dt * 9.5 * this.flapRate * (0.35 + 0.65 * this.wingbeat);
      const ph = this.flapPh, f = Math.sin(ph + 0.35 * Math.sin(ph)) * this.wingbeat;
      wingL = wingR = 1.5 + f * 0.72 + (1 - this.wingbeat) * 0.12; lean = 0.62; pitch -= 0.38; tuftL -= 0.5; tuftR -= 0.5; tail = 0.35;
      // [owl27] each downstroke heaves the fat body up a touch
      sy += f * 0.025; sxz -= f * 0.012;
      if (f > 0.97 && Math.random() < 0.5) this.hooks.sound?.('flap');
    }

    // idle life: glances, curious tilts, fidgets
    if (!this.still && this.pose === 'stand' && this.action === 'none') {
      if ((this.nextGlance -= dt) <= 0) {
        this.nextGlance = 1.4 + Math.random() * 3.2;
        this.glance.set(Math.random() < 0.35 ? 0 : (Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 0.4);
        if (Math.random() < 0.25) s.roll.kick((Math.random() - 0.5) * 4);
      }
      if ((this.nextFidget -= dt) <= 0) {
        this.nextFidget = 6 + Math.random() * 9;
        const r = Math.random();
        this.play(r < 0.26 ? 'ruffle' : r < 0.44 ? 'stretch' : r < 0.6 ? 'nod' : r < 0.74 ? 'flap' : r < 0.86 ? 'hop' : 'wiggle');
        if (this.mood === 'neutral' && Math.random() < 0.3) this.setMood('happy', 2);
      }
      if (!this.screenLook) { yaw += this.glance.x * 0.8; pitch += this.glance.y * 0.5; lx = this.glance.x * 0.7; ly = -this.glance.y; }
    }
    // a world point, or [owl27] a finger on the screen
    let look: THREE.Vector3 | null = this.lookAt;
    const sl = this.screenLook;
    if (sl && this.pose !== 'sleep') {
      if (sl.cam) {
        const head = this.headWorld;
        const ndc = head.clone().project(sl.cam);
        const far = new THREE.Vector3(sl.x, sl.y, ndc.z).unproject(sl.cam);
        const camPos = sl.cam.getWorldPosition(new THREE.Vector3());
        look = camPos.lerp(far, 0.4);
      } else {
        look = null;
        yaw = sl.x * 0.95; pitch += -sl.y * 0.5; lx = clamp(sl.x * 1.1, -1, 1); ly = clamp(sl.y * 1.2, -1, 1);
      }
    }
    if (look && this.pose !== 'sleep') {
      const local = this.node.worldToLocal(look.clone());
      const hp = new THREE.Vector3(0, this.model.g.eyeY * PX, 0);
      const d = local.sub(hp);
      const ay = Math.atan2(d.x, d.z), ap = Math.atan2(-d.y, Math.hypot(d.x, d.z));
      yaw = THREE.MathUtils.clamp(ay, -1.2, 1.2) * 0.8; pitch += THREE.MathUtils.clamp(ap, -0.5, 0.5) * 0.7;
      lx = THREE.MathUtils.clamp(ay * 1.2, -1, 1); ly = THREE.MathUtils.clamp(ap * 1.6, -1, 1);
    }

    // ---------------- action clips
    if (this.loop !== 'none' && this.action === 'none') this.play(this.loop);
    const cy = (this.model.g.bodyY + this.model.g.bodyH * 0.5) * PX; // the body's centre (rig units): flips turn about it
    if (this.action !== 'none') {
      this.actT += dt;
      const p = this.actT / this.actLen, a = this.action;
      const env = Math.sin(Math.min(1, p) * Math.PI);
      const grounded = this.air === 0 && this.airV === 0;
      const launch = (v: number) => { this.airV = v; this.airT = 0; this.launched++; s.sy.kick(2.6 + v * 0.6); this.hooks.sound?.('hop'); };
      if (a === 'hop') {
        if (this.actT < 0.08) { sy -= 0.12; sxz += 0.08; }
        else if (grounded && this.actT < 0.2 && !this.launched) launch(2.1);
        wingL = wingR = env * 0.9;
      } else if (a === 'dance') {
        const beat = t * 7.5;
        roll += Math.sin(beat) * 0.22; yaw += Math.sin(beat * 0.5) * 0.4; sy += Math.abs(Math.sin(beat)) * 0.06;
        wingL = 0.5 + Math.max(0, Math.sin(beat)) * 0.9; wingR = 0.5 + Math.max(0, -Math.sin(beat)) * 0.9;
        lean = Math.sin(beat) * 0.08; bodyRoll = Math.sin(beat) * 0.06;
        if (Math.floor(beat / Math.PI) !== Math.floor((beat - dt * 7.5) / Math.PI)) { this.hooks.fx?.('note', this.headWorld, 1); this.s.sy.kick(-0.8); this.s.jy.kick(-6); }
      } else if (a === 'ruffle') {
        sxz += env * 0.14 + Math.sin(t * 40) * 0.025 * env; sy += env * 0.06; wingL = wingR = env * 0.35 + Math.sin(t * 34) * 0.12 * env;
        tuftL += env * 0.8; tuftR += env * 0.8; lid = Math.max(lid, env * 0.8); puff = env * 0.35;
      } else if (a === 'yawn') {
        jaw = env * 1.3; pitch -= env * 0.3; lid = Math.max(lid, Math.min(1, env * 1.6)); wingL = wingR = env * 0.7; sy += env * 0.06; tuftL -= env * 0.4; tuftR -= env * 0.4; belly += env * 1.2;
      } else if (a === 'spin') {
        // the famous owl head turn: all the way round to peek behind, then back
        yaw += p < 0.42 ? THREE.MathUtils.smoothstep(p, 0, 0.42) * 4.6 : p < 0.6 ? 4.6 : 4.6 - THREE.MathUtils.smoothstep(p, 0.6, 1) * 4.6;
      } else if (a === 'wave') {
        wingR = 1.6 + Math.sin(t * 14) * 0.45 * env; roll -= 0.1 * env; lx = 0.2;
        if (mood === 'neutral') { low = 0.3; brow = 0.4; }
      } else if (a === 'nod') {
        pitch += Math.sin(p * Math.PI * 4) * 0.22 * env;
      } else if (a === 'peck') {
        pitch += Math.max(0, Math.sin(p * Math.PI * 3)) * 0.5; lean += Math.max(0, Math.sin(p * Math.PI * 3)) * 0.15;
      } else if (a === 'present') {
        wingL = wingR = 0.9 * env; lean = -0.08 * env; pitch -= 0.12 * env;
      } else if (a === 'stretch') {
        wingL = wingR = env * 1.9; sy += env * 0.08; sxz -= env * 0.03; pitch -= env * 0.25; lid = Math.max(lid, env * 0.9); jaw = env * 0.6;
      } else if (a === 'flap') {
        wingL = wingR = env * (0.9 + Math.sin(t * 24) * 0.6); sy += env * 0.03;
      } else if (a === 'shiver') {
        roll += Math.sin(t * 50) * 0.05 * env; sxz += Math.sin(t * 45) * 0.03 * env; puff = env * 0.25;
      // ---- [owl27] the new clips
      } else if (a === 'wiggle') {
        // a happy waggle of the whole fat body, tail flicking, head counter-swaying
        // (at ~1.6 Hz, near the body's own sway, so the springs carry it rather than smear it out)
        const w = Math.sin(t * 10) * env;
        bodyRoll += w * 0.15; roll -= w * 0.03; tailY += w * 0.6; sxz += Math.abs(w) * 0.03; low = Math.max(low, 0.4 * env);
        if (Math.abs(w) > 0.95) s.jx.kick(-w * 3);
      } else if (a === 'cuddle') {
        // leans in, squishes up, nuzzles side to side with the wings wrapped forward
        const k = ease(p / 0.25) * (1 - ease((p - 0.8) / 0.2));
        lean += 0.16 * k; sxz += 0.07 * k; sy -= 0.06 * k; pitch += 0.1 * k;
        const nz = Math.sin(p * Math.PI * 3);
        roll += nz * 0.22 * k; bodyRoll += nz * 0.07 * k; yaw += nz * 0.15 * k;
        wingL = wingR = 0.55 * k; fwd = 0.85 * k; low = Math.max(low, 0.5 * k); tuftL -= 0.3 * k; tuftR -= 0.3 * k;
      } else if (a === 'bounce') {
        // three little hops on the spot
        const at = [0.06, 0.62, 1.18];
        if (grounded && this.launched < 3 && this.actT >= at[this.launched]) launch(1.55);
        wingL = wingR = this.air > 0 ? 0.6 : 0.1; low = Math.max(low, 0.3);
      } else if (a === 'flip') {
        // a crouch, a big jump, a backflip about the body's centre, a squashy landing
        if (this.actT < 0.14) { sy -= 0.14 * ease(this.actT / 0.14); sxz += 0.08; }
        else if (grounded && !this.launched) launch(3.7);
        if (this.launched && (this.air > 0 || this.airV > 0)) {
          const T = (2 * 3.7) / 9.8;
          rot.x = -Math.PI * 2 * ease(this.airT / (T * 0.92));
          wingL = wingR = 1.1; tuftL += 0.6; tuftR += 0.6; lid = Math.max(lid, 0.3);
        }
      } else if (a === 'roll') {
        // a forward roly-poly over the head, squashing as it goes over, then a dizzy wobble
        const k = ease(p / 0.75);
        rot.x = Math.PI * 2 * k;
        const over = Math.sin(k * Math.PI);
        sy -= 0.12 * over; sxz += 0.08 * over; wingL = wingR = 0.3 * over; lid = Math.max(lid, 0.5 * over);
        if (p > 0.75 && !this.slapped) { this.slapped = true; this.setMood('dizzy', 1.6); s.roll0.kick(3); s.jx.kick(10); }
      } else if (a === 'highfive') {
        // the right wing up and forward, a little hop into the slap, held a moment
        const up = ease(p / 0.3) * (1 - ease((p - 0.78) / 0.22));
        wingR = 2.45 * up; fwd = 0.75 * up; roll -= 0.12 * up; lean -= 0.05 * up; lx = 0.25 * up;
        if (grounded && !this.launched && p > 0.3) launch(1.3);
        if (!this.slapped && p > 0.42) {
          this.slapped = true; s.wingR.kick(-9); s.roll0.kick(-1.5); this.ruff = Math.min(1, this.ruff + 0.3);
          this.hooks.sound?.('happy'); this.hooks.fx?.('sparkle', this.headWorld, 3); this.emote('sparkle');
        }
      } else if (a === 'bow') {
        // a slow, courtly bow: one wing across the front, the head low, then up with a little bounce
        const k = ease(p / 0.35) * (1 - ease((p - 0.7) / 0.3));
        lean += 0.42 * k; pitch += 0.34 * k; wingR = 0.35 * k; fwd = 0.9 * k; lid = Math.max(lid, 0.45 * k); tuftL -= 0.4 * k; tuftR -= 0.4 * k;
        if (p > 0.92 && !this.slapped) { this.slapped = true; s.sy.kick(1.6); }
      } else if (a === 'twirl') {
        // a spin on the spot, wings out like a dancer, a hop to start it
        if (grounded && !this.launched && this.actT > 0.05) launch(1.4);
        rot.y = Math.PI * 2 * ease(p / 0.85);
        wingL = wingR = 1.0 * env; tuftL += 0.3 * env; tuftR += 0.3 * env; low = Math.max(low, 0.45 * env);
        if (p > 0.85 && !this.slapped) { this.slapped = true; s.roll0.kick(1.6); s.jx.kick(8); }
      } else if (a === 'sneeze') {
        // the wind-up (head back, eyes squeezed, a big breath in), the sneeze (a jolt that ruffles every feather), a shake
        const wind = ease(p / 0.55);
        if (p < 0.58) { pitch -= 0.32 * wind; lid = Math.max(lid, 0.6 * wind); low = Math.max(low, 0.3 * wind); jaw = 0.5 * wind; sy += 0.06 * wind; belly += 1.4 * wind; tuftL += 0.4 * wind; tuftR += 0.4 * wind; }
        else if (!this.sneezed) {
          this.sneezed = true;
          s.pitch.kick(11); s.sy.kick(-3.6); s.jz.kick(-14); s.hz.kick(20); s.tuftL.kick(22); s.tuftR.kick(22); s.wingL.kick(6); s.wingR.kick(6); s.tail.kick(6);
          this.ruff = 1; this.hooks.sound?.('rustle'); this.hooks.fx?.('feather', this.chest(), 5); this.hooks.fx?.('dust', this.headWorld, 3);
          this.setMood('surprised', 0.9);
        } else { lid = Math.max(lid, 0.4 * (1 - p)); roll += Math.sin(t * 38) * 0.08 * (1 - p); }
      } else if (a === 'puff') {
        // fluffs up into a round ball, holds it, then lets it all down with a wobble
        const k = ease(p / 0.3) * (1 - ease((p - 0.72) / 0.28));
        puff = 1 * k; sxz += 0.3 * k; sy += 0.1 * k; tuftL += 0.7 * k; tuftR += 0.7 * k; lid = Math.max(lid, 0.35 * k); low = Math.max(low, 0.35 * k);
        wingL = wingR = 0.12 * k; belly += 0.8 * k;
        if (p > 0.72 && !this.slapped) { this.slapped = true; this.ruff = 1; s.jy.kick(-10); s.sy.kick(-1.4); }
      }
      if (this.actT >= this.actLen) this.action = 'none';
    }

    // [profile] a held studio pose
    const H = this.hold;
    if (H) {
      wingL += H.wingL ?? 0; wingR += H.wingR ?? 0; lean += H.lean ?? 0; pitch += H.pitch ?? 0; roll += H.roll ?? 0; yaw += H.yaw ?? 0;
      tuftL += H.tuft ?? 0; tuftR += H.tuft ?? 0; jaw += H.jaw ?? 0; lx += H.lx ?? 0; ly += H.ly ?? 0; sy += H.sy ?? 0;
      if (H.lid) lid = Math.min(1, Math.max(0, lid + H.lid));
    }

    // cat-ear twitches now and then
    if ((this.earTwitch -= dt) <= 0) { this.earTwitch = 2.5 + Math.random() * 6; (Math.random() < 0.5 ? s.tuftL : s.tuftR).kick(-9 - Math.random() * 6); }

    // blinks: soft, quick, sometimes doubled
    if (mode === 'normal' || mode === 'sparkle' || mode === 'sparkly' || mode === 'teary' || mode === 'half') {
      if ((this.nextBlink -= dt) <= 0) {
        this.nextBlink = 1.8 + Math.random() * 4 + (Math.random() < 0.2 ? -1.5 : 0);
        if (Math.random() < 0.28 && this.model.look.skin !== 'meowl') this.nictT = 0; else this.blinkT = 0;
      }
      if (this.blinkT >= 0) {
        this.blinkT += dt;
        const k = this.blinkT < 0.07 ? this.blinkT / 0.07 : this.blinkT < 0.14 ? 1 : Math.max(0, 1 - (this.blinkT - 0.14) / 0.09);
        lid = Math.max(lid, k);
        if (this.blinkT > 0.23) this.blinkT = -1;
      }
    }

    let nict = 0;
    if (this.nictT >= 0) {
      this.nictT += dt;
      nict = this.nictT < 0.12 ? this.nictT / 0.12 : Math.max(0, 1 - (this.nictT - 0.16) / 0.16);
      if (this.nictT > 0.34) this.nictT = -1;
    }

    // ---------------- springs: targets, then [owl27] fixed-rate integration with the root's acceleration as a force
    s.sy.target = sy; s.sxz.target = sxz; s.lean.target = lean; s.roll0.target = bodyRoll; s.yaw.target = yaw; s.pitch.target = pitch; s.roll.target = roll;
    s.wingL.target = Math.min(wingL, this.wingMax); s.wingR.target = Math.min(wingR, this.wingMax); s.fwd.target = fwd; s.tuftL.target = tuftL; s.tuftR.target = tuftR;
    s.brow.target = brow; s.browTilt.target = browTilt; s.jaw.target = jaw; s.tail.target = tail + Math.sin(t * 2.2) * 0.04; s.tailY.target = tailY;
    s.lid.target = lid; s.low.target = low; s.tilt.target = tilt; s.pupil.target = pupil; s.lx.target = lx; s.ly.target = ly;
    s.blush.target = blush; s.eb.target = eb; s.puff.target = puff;
    this.acc = Math.min(this.acc + dt, MAX_FRAME);
    const A = this.rootAcc;
    while (this.acc >= STEP) {
      this.acc -= STEP;
      // the actor's own hop: a ballistic arc; stretched while rising, squashed on landing
      if (this.airV !== 0 || this.air > 0) {
        this.airV -= 9.8 * STEP;
        this.air += this.airV * STEP;
        this.airT += STEP;
        if (this.air <= 0) {
          const v = -this.airV;
          this.air = 0; this.airV = 0;
          const k = clamp(v / 2.1, 0.4, 1.8);
          s.sy.kick(-2.6 * k); s.jy.kick(-16 * k); s.hy.kick(-12 * k); s.tail.kick(-5 * k); s.wingL.kick(3.5 * k); s.wingR.kick(3.5 * k);
          s.tuftL.kick(-9 * k); s.tuftR.kick(-9 * k);
          this.ruff = Math.min(1, this.ruff + 0.35 * k);
          this.hooks.sound?.('land'); this.hooks.fx?.('dust', this.node.position.clone(), 4);
        } else s.sy.target = sy + clamp(this.airV * 0.035, -0.06, 0.1);
      }
      // the fat lags behind the root: a force against its acceleration (free fall lifts it)
      const ax = A.x, az = A.z, ayy = A.y;
      const fall = this.air > 0 ? 9.8 : 0;
      s.jx.step(STEP, -ax * 11); s.jy.step(STEP, -ayy * 9 + fall * 6); s.jz.step(STEP, -az * 11);
      s.hx.step(STEP, -ax * 7); s.hy.step(STEP, -ayy * 5 + fall * 3); s.hz.step(STEP, -az * 7);
      s.lean.step(STEP, az * 0.35); s.roll0.step(STEP, -ax * 0.3);
      s.tail.step(STEP, ayy * 0.5 + az * 0.4); s.tailY.step(STEP, ax * 0.4);
      s.tuftL.step(STEP, ayy * 1.1 - s.yaw.v * 3); s.tuftR.step(STEP, ayy * 1.1 + s.yaw.v * 3);
      s.wingL.step(STEP, -ayy * 0.5 + fall * 0.8); s.wingR.step(STEP, -ayy * 0.5 + fall * 0.8);
      for (const k of STEPPED) s[k].step(STEP);
      for (const d of this.dents) d.d.step(STEP);
    }
    // blinks should be instant, not springy
    if (this.blinkT >= 0) s.lid.x = lid;
    // a blown-up spring (it should never happen now) is reset rather than allowed to send the owl off to infinity
    for (const k of Object.keys(s) as (keyof typeof s)[]) if (!Number.isFinite(s[k].x) || Math.abs(s[k].x) > 1e3) { s[k].snap(s[k].target); }
    // the fat never strays too far
    s.jx.x = clamp(s.jx.x, -2.4, 2.4); s.jy.x = clamp(s.jy.x, -2.4, 2.4); s.jz.x = clamp(s.jz.x, -2.4, 2.4);
    s.hx.x = clamp(s.hx.x, -2, 2); s.hy.x = clamp(s.hy.x, -2, 2); s.hz.x = clamp(s.hz.x, -2, 2);
    this.ruff = Math.max(0, this.ruff * Math.exp(-dt * 1.6) + Math.min(0.5, A.length() * 0.004) * dt * 4);

    // ---------------- apply to bones
    const body = B.body, head = B.head, g = this.model.g, RV = this.model.rest;
    // volume-preserving squash and stretch: a squashed owl bulges out (and its feet stay planted)
    const qy = clamp(s.sy.x, 0.55, 1.6), qx = s.sxz.x / Math.sqrt(qy);
    body.scale.set(qx, qy, qx);
    const below = (RV.body[1] - (g.bodyY - 0.6)) * PX;
    body.position.set(RV.body[0] * PX, RV.body[1] * PX - below * (1 - qy), RV.body[2] * PX);
    body.rotation.set(s.lean.x, 0, s.roll0.x);
    const neckH = (g.neckY - g.bodyY) * PX;
    head.position.set(
      RV.head[0] * PX + s.hx.x * MM_WORLD,
      RV.head[1] * PX + Math.sin(s.lean.x) * 0.02 + s.hy.x * MM_WORLD,
      RV.head[2] * PX + Math.sin(s.lean.x) * neckH * 0.3 + s.hz.x * MM_WORLD,
    );
    // (the head counter-scales a little, so a squash reads in the body and the face stays round)
    head.scale.set(1 / Math.sqrt(qx), 1 / Math.sqrt(qy), 1 / Math.sqrt(qx));
    head.rotation.set(s.pitch.x, s.yaw.x, s.roll.x, 'YXZ');
    // [profile] the studio's held swing (both wings alike), [owl27] and the clips' hug forward (mirrored)
    const fwdH = this.hold?.fwd ?? 0;
    B.wingL.rotation.set(0, fwdH + s.fwd.x, -s.wingL.x);
    B.wingR.rotation.set(0, fwdH - s.fwd.x, s.wingR.x);
    // the folded wing opens (its 'spread' morph target) as it lifts: fully spread in flight, the hand folding in a
    // touch on each upstroke; a stretch or a flap opens it as far as it rises
    const fly = this.pose === 'fly';
    const open = (w: number) => (fly ? 0.9 + 0.1 * Math.sin(t * 9.5 - 1.2) : THREE.MathUtils.smoothstep(w, 0.08, 1.15));
    const spreadL = open(s.wingL.x), spreadR = open(s.wingR.x);
    for (const m of this.model.spread[0]) if (m.morphTargetInfluences) m.morphTargetInfluences[0] = spreadL;
    for (const m of this.model.spread[1]) if (m.morphTargetInfluences) m.morphTargetInfluences[0] = spreadR;
    // (models with hand joints swing their primaries out instead)
    if (B.handL) B.handL.rotation.set(-THREE.MathUtils.clamp(s.wingL.x / 1.4, 0, 1.2) * 0.85 * (this.model.spread[0].length ? 0 : 1), 0, 0);
    if (B.handR) B.handR.rotation.set(-THREE.MathUtils.clamp(s.wingR.x / 1.4, 0, 1.2) * 0.85 * (this.model.spread[1].length ? 0 : 1), 0, 0);
    // feet tuck back in flight (and in a flip)
    const tuck = this.pose === 'fly' || (this.action === 'flip' && this.air > 0) ? 0.9 : 0;
    B.legL.rotation.x += (tuck - B.legL.rotation.x) * Math.min(1, dt * 8);
    B.legR.rotation.x = B.legL.rotation.x;
    B.tuftL.rotation.set(-Math.max(0, -s.tuftL.x) * 0.25, 0, -s.tuftL.x * 0.32 + Math.max(0, -s.tuftL.x) * 0.55);
    B.tuftR.rotation.set(-Math.max(0, -s.tuftR.x) * 0.25, 0, s.tuftR.x * 0.32 - Math.max(0, -s.tuftR.x) * 0.55);
    B.browL.position.y = RV.browL[1] * PX + s.brow.x * 0.6 * PX;
    B.browR.position.y = RV.browR[1] * PX + s.brow.x * 0.6 * PX;
    B.browL.rotation.z = -s.browTilt.x * 0.35;
    B.browR.rotation.z = s.browTilt.x * 0.35;
    const mo = Math.max(0, s.jaw.x);
    B.jaw.visible = mo > 0.06;
    B.jaw.rotation.x = Math.min(0.75, mo * 0.55);
    B.tail.rotation.set(s.tail.x, s.tailY.x, 0);
    // the root: the hop's height, and a flip, roll or twirl turning about the body's centre
    const root = this.model.rig.root;
    root.rotation.copy(rot);
    const c = new THREE.Vector3(0, cy, 0), rc = c.clone().applyEuler(rot);
    root.position.set(c.x - rc.x, this.air + c.y - rc.y, c.z - rc.z);

    // [owl27] the soft body: the belly's slosh and breath, the dents where it was touched
    const soft = this.model.soft;
    soft.body.uJig.value.set(s.jx.x, s.jy.x, s.jz.x);
    soft.body.uBreathe.value = s.puff.x * 0.6 + belly * 0.9;
    soft.head.uJig.value.set(0, 0, 0);
    soft.head.uBreathe.value = s.puff.x * 0.4;
    for (const part of ['body', 'head'] as const) {
      const u = soft[part];
      let i = 0;
      for (const d of this.dents) {
        if (d.part !== part || i >= POKES) continue;
        u.uPokeA.value[i].set(d.at.x, d.at.y, d.at.z, d.d.x);
        u.uPokeB.value[i].set(d.dir.x, d.dir.y, d.dir.z, d.r);
        i++;
      }
      for (; i < POKES; i++) u.uPokeA.value[i].w = 0;
    }
    for (const d of this.dents) d.age += dt;

    // the down stirs: a breeze through the fluff, a lift with each breath, swept back in flight, ruffled up by a shake,
    // a landing or a touch, and [owl27] standing up when the owl puffs itself up
    const fur = this.model.fur;
    if (fur) {
      if (!this.furBase) this.furBase = [fur.body.uLen.value, fur.head.uLen.value];
      fur.body.uLen.value = this.furBase[0] * (1 + s.puff.x * 1.25);
      fur.head.uLen.value = this.furBase[1] * (1 + s.puff.x * 0.8);
      const ruffle = Math.max(this.action === 'ruffle' || this.action === 'shiver' ? 1 : 0, this.ruff);
      const sw = this.pose === 'fly' ? 0.9 : 0;
      for (const u of fur.tuft ? [fur.body, fur.head, fur.tuft] : [fur.body, fur.head]) {
        const L = u.uLen.value;
        u.uWind.value.set(
          (Math.sin(t * 1.7) * 0.12 + Math.sin(t * 23) * 0.25 * ruffle - s.jx.v * 0.004 - this.rootAcc.x * 0.004) * L,
          (0.06 * idleBreath - 0.04 + 0.2 * ruffle + s.puff.x * 0.25 - s.jy.v * 0.003) * L,
          (Math.cos(t * 1.1) * 0.1 + Math.cos(t * 19) * 0.18 * ruffle - sw - this.rootAcc.z * 0.004) * L,
        );
      }
    }

    this.eye.lid = THREE.MathUtils.clamp(s.lid.x, 0, 1);
    this.eye.low = THREE.MathUtils.clamp(s.low.x, 0, 1);
    this.eye.tilt = THREE.MathUtils.clamp(s.tilt.x, -1, 1);
    this.eye.pupil = THREE.MathUtils.clamp(s.pupil.x, 2.5, 8);
    this.eye.lx = THREE.MathUtils.clamp(s.lx.x, -1, 1);
    this.eye.ly = THREE.MathUtils.clamp(s.ly.x, -1, 1);
    this.eye.mode = mode;
    this.eye.tear = !!F.tear;
    this.eye.nict = nict;
    this.eye.blush = THREE.MathUtils.clamp(s.blush.x, 0, 1);
    this.eye.brow = Math.abs(s.eb.x) < 0.05 ? 0 : THREE.MathUtils.clamp(s.eb.x, -1, 1);
    this.eye.t = t;
    this.applyEyes(false);
  }

  private applyEyes(force: boolean) {
    const [l, r] = this.model.eyes;
    if (force) { l.draw({ ...this.eye, lid: this.eye.lid + 0.0001 }); r.draw({ ...this.eye, lid: this.eye.lid + 0.0001 }); }
    l.draw(this.eye);
    // a subtle asymmetry makes the face feel less mechanical
    r.draw({ ...this.eye, lx: this.eye.lx, lid: Math.min(1, this.eye.lid + (this.eye.mode === 'normal' ? 0.03 : 0)) });
  }

  /** Snap all springs to their targets (for the first frame and screenshots). */
  settle() {
    for (let i = 0; i < 90; i++) this.update(1 / 60);
    // [owl27] and forget the motion that settling measured
    this.tracked = false;
    this.rootAcc.set(0, 0, 0);
  }

  dispose() { this.model.dispose(); }
}

/** [owl27] the springs with no outside force (the rest are stepped with theirs) */
const STEPPED = ['sy', 'sxz', 'yaw', 'pitch', 'roll', 'fwd', 'brow', 'browTilt', 'jaw', 'lid', 'low', 'tilt', 'pupil', 'lx', 'ly', 'blush', 'eb', 'puff'] as const;
