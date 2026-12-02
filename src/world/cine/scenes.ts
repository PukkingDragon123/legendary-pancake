// [cine18] The scripts of the big moments, each a short camera-directed scene on a CineSet:
//   gift     a present wobbles, the bow pops off, the lid flies, light bursts out, the walls fall open and the reward
//            rises spinning into a pillar of light; Pip reacts
//   wake     dawn in Pip's room: sunlight sweeps across the floor, Pip wakes, yawns and stretches; last night's score
//            plaque springs up with its stars
//   levelup  the room darkens, a ring of runes draws itself round Pip, a beam of light lifts him and he spins; the level
//            medallion bursts into being
//   quest    a quest scroll unrolls, the wax seal stamps it, it rolls up into sparkles and the reward pops out
//   buy      in Barnaby's workshop: he presents a parcel on the bench, it opens, the thing floats over to Pip
//   unlock   a new outfit appears on Pip in a whirl of light, or new furniture drops into the room beside him
// Positions are in the set's units (Pip is PIP_H tall, the camera looks along -z).
import * as THREE from 'three';
import type { OwlLook } from '../../owl/model.ts';
import { SPR } from '../fx.ts';
import { EASE, applyPose, pose, shotAt, span, type CardSpec, type CineScript, type Director, type Pose, type Shot } from './director.ts';
import { giftBox, giftGlow, glowCard, glowUp, goldStar, lightPillar, medallion, questScroll, revealModel, runeRing, scorePlaque, setPillar, shockRing, type GiftTone, type Reveal, type RevealModel } from './props.ts';
import { PIP_H, type CineSet } from './set.ts';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const lerp = THREE.MathUtils.lerp;

export interface SceneOpts {
  reward?: Reveal;
  /** more rewards shown together (quest: acorns and gems) */
  extra?: Reveal[];
  tone?: GiftTone;
  card?: CardSpec | null;
  caption?: string;
  level?: number;
  score?: number;
  stars?: number;
  line1?: string;
  line2?: string;
  title?: string;
  /** the look Pip gets in the unlock scene */
  newLook?: OwlLook;
  name?: string;
}

/** Camera with a soft handheld breath and the director's shake. */
function film(set: CineSet, dir: Director, p: Pose, clock: number) {
  const b = Math.sin(clock * 0.7) * 0.006, c = Math.sin(clock * 0.53 + 1) * 0.005;
  const q: Pose = { ...p, pos: p.pos.clone().add(V(b, c, 0)) };
  applyPose(set.camera, q, dir.shakeK, clock);
}
/** Depth of field on a point: focus at its distance, a narrow sharp band. */
function focusOn(set: CineSet, at: THREE.Vector3, range = 0.5, blur = 0.6) {
  set.look.focus = set.camera.position.distanceTo(at);
  set.look.focusRange = range;
  set.look.blur = blur;
}
/** Squash-and-stretch on a node with a base scale: k > 0 stretches tall, k < 0 squashes. */
function squash(o: THREE.Object3D, base: number, k: number) { o.scale.set(base * (1 - k * 0.45), base * (1 + k), base * (1 - k * 0.45)); }
/** A spring value: kick it, it rings down. */
class Ring { v = 0; vel = 0; kick(x: number) { this.vel += x; } step(dt: number) { const a = -this.v * 260 - this.vel * 14; this.vel += a * dt; this.v += this.vel * dt; return this.v; } }

function sparkRing(set: CineSet, at: THREE.Vector3, col: number, n: number, speed = 1) {
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + Math.random() * 0.3, s = (0.5 + Math.random() * 0.9) * speed;
    set.fx.emit({ x: at.x, y: at.y, z: at.z, vx: Math.cos(a) * s, vy: 0.4 + Math.random() * 1.2 * speed, vz: Math.sin(a) * s * 0.7, life: 0.9 + Math.random() * 0.7, frame: SPR.spark1, frames: 3, fps: 10, color: k % 3 ? col : 0xffffff, size: 0.03 + Math.random() * 0.04, add: true, gravity: 1.2, drag: 1.6 });
  }
}
function confetti(set: CineSet, at: THREE.Vector3, n: number) {
  const cols = [0xf6d36b, 0xe86a6a, 0x7fc8e8, 0x9fd67a, 0xf4ece0, 0xc8a0f0];
  for (let k = 0; k < n; k++) {
    const a = Math.random() * Math.PI * 2, s = 0.4 + Math.random() * 0.9;
    set.fx.emit({ x: at.x, y: at.y, z: at.z, vx: Math.cos(a) * s, vy: 1.4 + Math.random() * 1.6, vz: Math.sin(a) * s, life: 2 + Math.random(), frame: SPR.paper, color: cols[k % cols.length], size: 0.035 + Math.random() * 0.02, gravity: 2.2, drag: 1.4, flutter: 0.6, land: true, floor: 0.01 });
  }
}
/** Magic sparks spiralling up round a point. */
function swirl(set: CineSet, at: THREE.Vector3, col: number, n: number, r = 0.35) {
  for (let k = 0; k < n; k++) {
    const a = Math.random() * Math.PI * 2;
    set.fx.emit({ x: at.x + Math.cos(a) * r, y: at.y + Math.random() * 0.2, z: at.z + Math.sin(a) * r, vy: 0.5 + Math.random() * 0.6, life: 1.2 + Math.random() * 0.6, frame: SPR.spark1, frames: 3, fps: 8, color: k % 2 ? col : 0xfff4d8, size: 0.025 + Math.random() * 0.03, add: true, tx: at.x, ty: at.y + 0.6, tz: at.z, swirl: 3.2, pull: 0.4, fadeOut: 0.5 });
  }
}

/** Put a reward model on the set, centred on x/z, with its own light and animation. */
function addReward(set: CineSet, m: RevealModel, at: THREE.Vector3) {
  const holder = new THREE.Group();
  holder.add(m.obj);
  holder.position.copy(at);
  holder.scale.setScalar(0.001);
  set.scene.add(holder);
  m.obj.traverse((n) => { const me = n as THREE.Mesh; if (me.isMesh) { me.castShadow = true; me.frustumCulled = false; } });
  set.tickers.add((dt, t) => { m.owl?.update(dt); m.animate?.(t, dt); });
  return holder;
}

const RARITY_TONE: Record<string, string> = { common: '#cfe0a8', uncommon: '#9ff0d0', rare: '#a8d0ff', legendary: '#ffd36b', kraft: '#f1d39a' };
const REVEAL_SFX: Record<string, string> = { common: 'reveal_common', uncommon: 'reveal_common', rare: 'reveal_rare', legendary: 'reveal_epic', kraft: 'reveal_common' };

// ------------------------------------------------------------------ gift

export async function giftScene(set: CineSet, dir: Director, o: SceneOpts): Promise<CineScript> {
  const tone = o.tone ?? 'common', col = giftGlow(tone);
  const pip = set.pip!;
  const P = V(0.46, 0, 0.06);
  pip.node.position.copy(P);
  pip.node.rotation.y = -0.55;
  const B = V(-0.2, 0, 0.3);
  const box = giftBox(0.36, tone);
  box.group.position.copy(B);
  set.scene.add(box.group);
  pip.lookAt = B.clone().add(V(0, 0.2, 0));
  pip.setMood('curious', 3);
  const r = await revealModel(o.reward ?? { kind: 'coins', id: 'acorns', n: 30 }, 0.4);
  const mouth = B.clone().add(V(0, box.mouth.y * 0.6, 0));
  const item = addReward(set, r, mouth.clone().add(V(0, -0.25, 0)));
  item.visible = false;
  const pillar = lightPillar(2.6, 0.12, 0.42, col);
  pillar.position.copy(B).add(V(0, 0.1, 0));
  setPillar(pillar, 0);
  set.scene.add(pillar);
  const back = glowCard(col, 1.5);
  set.scene.add(back);
  const ring = shockRing(col, 1.3);
  ring.mesh.position.copy(B).add(V(0, 0.02, 0));
  set.scene.add(ring.mesh);
  set.glow.color.setHex(col);
  set.glow.position.copy(B).add(V(0, 0.5, 0.2));
  const baseScale = pip.node.scale.x;
  const hemi0 = set.hemi.intensity, key0 = set.key.intensity;
  set.key.target.position.copy(B);

  const wob = new Ring(), pipS = new Ring();
  let lidT = -1, bowT = -1, clock = 0, spin = 0, spinV = 0, openK = 0;
  const lid0 = box.lid.position.clone();
  const rise = r.height;
  const hover = () => B.clone().add(V(0, box.mouth.y * 0.35 + 0.1, 0));
  const S: Shot[] = [
    { t: 0, dur: 1.6, a: pose([0.05, 0.95, 2.5], [0.08, 0.3, 0], 34), b: pose([-0.1, 0.52, 1.36], [-0.12, 0.28, 0.2], 32) },
    { t: 1.6, dur: 0.75, a: pose([-0.32, 0.36, 1.02], [-0.18, 0.27, 0.28], 30), b: pose([-0.3, 0.34, 0.96], [-0.18, 0.28, 0.28], 30) },
    { t: 2.35, dur: 1.5, a: pose([-0.12, 0.42, 1.3], [-0.2, 0.42, 0.28], 36), b: pose([0.05, 0.3, 1.12], [-0.2, 0.62, 0.28], 34), ease: EASE.out },
    { t: 3.85, dur: 1.5, a: pose([0.05, 0.3, 1.12], [-0.2, 0.62, 0.28], 34), b: pose([-0.75, 0.55, 0.95], [-0.2, 0.6, 0.28], 32), via: V(-0.5, 0.35, 1.35) },
    { t: 5.35, dur: 2.2, a: pose([0.2, 0.62, 1.55], [0.1, 0.42, 0.15], 34), b: pose([0.16, 0.6, 1.42], [0.1, 0.44, 0.15], 33) },
  ];
  const evs: [number, () => void][] = [
    [0.35, () => { wob.kick(9); dir.sfx('wood_knock', { volume: 0.4, rate: 1.4 }); }],
    [0.85, () => { wob.kick(-12); dir.sfx('wood_knock', { volume: 0.45, rate: 1.2 }); pip.react('surprised', undefined, 1); }],
    [1.25, () => { wob.kick(16); dir.sfx('box_tape', { volume: 0.5 }); pipS.kick(-6); pip.play('hop'); }],
    [1.75, () => { bowT = 0; dir.sfx('whoosh_cloth', { volume: 0.6 }); dir.sfx('fabric', { volume: 0.4 }); const p = B.clone().add(V(0, 0.4, 0)); sparkRing(set, p, 0xfff0c8, 10, 0.6); pip.setMood('excited', 3); }],
    [2.35, () => {
      lidT = 0; dir.sfx('box_open', { volume: 0.7 }); dir.sfx('pop_sparkle', { volume: 0.6 });
      dir.flash('#' + col.toString(16).padStart(6, '0'), 0.75); dir.shake(0.55);
      const p = mouth.clone().add(V(0, 0.1, 0));
      sparkRing(set, p, col, 40, 1.3); confetti(set, p, 36); set.fx.burst('stars', p.x, p.y, p.z, 10);
      ring.k(0.001);
      item.visible = true;
      pipS.kick(-8); pip.react('surprised', 'bang', 1.2);
    }],
    [2.75, () => { dir.sfx(REVEAL_SFX[tone], { volume: 0.65 }); dir.sfx('chime_sweep', { volume: 0.35 }); }],
    [3.5, () => { const p = hover().add(V(0, rise * 0.5, 0)); set.fx.burst('stars', p.x, p.y, p.z, 8, col); dir.sfx('star_shimmer', { volume: 0.4 }); }],
    [5.4, () => { pip.lookAt = hover().add(V(0, rise * 0.5, 0)); pip.play('dance'); pip.setMood('joy', 3); dir.sfx('pet_happy', { volume: 0.55 }); const h = pip.headWorld; set.fx.burst('hearts', h.x, h.y + 0.05, h.z, 4); }],
  ];
  if (o.caption) evs.push([0.2, () => dir.caption(o.caption!)]);
  return {
    dur: 7.4,
    events: evs,
    card: () => o.card ?? null,
    frame(t, dt) {
      clock += dt;
      // the box: wobble, squash before the lid goes
      const w = wob.step(dt);
      box.group.rotation.z = w * 0.06;
      box.group.rotation.x = w * 0.025;
      const pre = span(t, 2.0, 2.35) * (t < 2.35 ? 1 : 0), post = t >= 2.35 ? Math.max(0, 1 - (t - 2.35) * 4) : 0;
      squash(box.group, 1, -pre * 0.22 + post * 0.18 * Math.sin((t - 2.35) * 30));
      if (bowT >= 0) {
        bowT += dt;
        const k = Math.min(1, bowT / 0.7);
        box.bow.position.y = 0.036 + EASE.out(k) * 0.55;
        box.bow.rotation.y = k * 9; box.bow.rotation.z = k * 1.5;
        box.bow.scale.setScalar(Math.max(0.001, 1 - EASE.in(k)));
      }
      if (lidT >= 0) {
        lidT += dt;
        const k = lidT;
        box.lid.position.set(lid0.x + k * 0.9, lid0.y + k * 2.4 - k * k * 2.6, lid0.z - k * 0.2);
        box.lid.rotation.set(-k * 3, 0, -k * 5);
        box.lid.visible = k < 1.2;
        openK = Math.min(1, openK + dt * 2.2);
        box.open(EASE.back(openK));
        ring.k(Math.min(1, lidT / 0.9));
      }
      // the reward rises out of the light, spinning, then floats
      if (t >= 2.35) {
        const k = span(t, 2.35, 3.6);
        const to = hover();
        item.position.lerpVectors(mouth.clone().add(V(0, -0.2, 0)), to, EASE.out(k));
        item.position.y += Math.sin(clock * 1.8) * 0.015 * k;
        const sc = EASE.spring(span(t, 2.4, 3.3));
        item.scale.setScalar(Math.max(0.001, sc));
        spinV = t < 3.6 ? 14 * (1 - k) + 1.2 : lerp(spinV, 0.9, Math.min(1, dt * 2));
        spin += spinV * dt;
        item.rotation.y = spin;
        glowUp(r.obj, col, Math.max(0, 1 - span(t, 2.6, 4.2)) * 0.9);
        // light: the room dims, the reveal glows; then back to cosy
        const burst = span(t, 2.35, 2.6) * (1 - span(t, 5.3, 6.8) * 0.6);
        set.glow.intensity = burst * 6 + Math.sin(clock * 5) * 0.3 * burst;
        set.hemi.intensity = lerp(hemi0, hemi0 * 0.4, burst);
        set.key.intensity = lerp(key0, key0 * 0.45, burst);
        setPillar(pillar, burst * (1.05 + Math.sin(clock * 3) * 0.1));
        back.position.copy(item.position).add(V(0, rise * 0.5, -0.12));
        (back.material as THREE.SpriteMaterial).opacity = burst * 0.55;
        set.look.bloom = 0.62 + burst * 0.75;
        if (Math.random() < dt * 30 * burst) set.fx.emit({ x: B.x + (Math.random() - 0.5) * 0.3, y: B.y + 0.15, z: B.z + (Math.random() - 0.5) * 0.3, vy: 0.6 + Math.random() * 0.9, life: 1.3, frame: SPR.spark1, frames: 3, fps: 8, color: Math.random() < 0.5 ? col : 0xfff4d8, size: 0.02 + Math.random() * 0.025, add: true, flutter: 0.25, fadeOut: 0.5 });
      }
      // Pip
      squash(pip.node, baseScale, pipS.step(dt) * 0.02);
      // camera and focus
      const p = shotAt(S, t);
      film(set, dir, p, clock);
      focusOn(set, t < 2.35 ? B.clone().add(V(0, 0.25, 0)) : t < 5.35 ? item.position.clone().add(V(0, rise * 0.4, 0)) : P.clone().lerp(item.position, 0.5), t < 5.35 ? 0.35 : 0.6, 0.62);
    },
  };
}

// ------------------------------------------------------------------ wake

export async function wakeScene(set: CineSet, dir: Director, o: SceneOpts): Promise<CineScript> {
  const pip = set.pip!;
  const P = V(0.05, 0, 0.02);
  pip.node.position.copy(P);
  pip.node.rotation.y = 0.35;
  pip.pose = 'sleep';
  pip.setMood('asleep');
  const baseScale = pip.node.scale.x;
  const plaque = await scorePlaque(o.score ?? 80, o.line1 ?? '', o.line2 ?? '');
  const PL = V(-0.42, 0, 0.38);
  const stand = new THREE.Group();
  stand.add(plaque);
  plaque.position.y = 0.3;
  plaque.rotation.x = -0.12;
  // a little easel behind the plaque
  const leg = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.62, 0.03), new THREE.MeshStandardMaterial({ color: 0x6a4224, roughness: 0.8 }));
  leg.position.set(0, 0.28, -0.08); leg.rotation.x = 0.25; leg.castShadow = true;
  stand.add(leg);
  stand.position.copy(PL);
  stand.rotation.y = 0.3;
  stand.scale.setScalar(0.001);
  set.scene.add(stand);
  const stars: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) { const s = goldStar(0.055); s.visible = false; set.scene.add(s); stars.push(s); }
  const nStars = Math.max(1, Math.min(3, o.stars ?? 2));
  const sun0 = 2.6;
  set.sun.intensity = 0;
  const shaftU = (set.shaft!.material as THREE.ShaderMaterial).uniforms;
  const hemi0 = set.hemi.intensity;
  const pipS = new Ring();
  let clock = 0;
  const S: Shot[] = [
    { t: 0, dur: 2.4, a: pose([-1.05, 0.42, 1.25], [0.15, 0.4, -0.2], 34), b: pose([-0.62, 0.4, 1.1], [0.05, 0.33, 0], 32) },
    { t: 2.4, dur: 2.0, a: pose([0.3, 0.38, 0.95], [0.05, 0.32, 0.02], 30), b: pose([0.28, 0.36, 0.88], [0.05, 0.34, 0.02], 29) },
    { t: 4.4, dur: 2.9, a: pose([-0.05, 0.62, 1.75], [-0.15, 0.36, 0.15], 34), b: pose([-0.12, 0.58, 1.58], [-0.18, 0.38, 0.2], 33) },
  ];
  const evs: [number, () => void][] = [
    [0.3, () => { dir.sfx('bird_song', { volume: 0.35 }); set.fx.burst('zzz', P.x + 0.1, P.y + PIP_H, P.z, 3); }],
    [1.0, () => dir.sfx('chime_sweep', { volume: 0.3 })],
    [2.3, () => { pip.pose = 'stand'; pip.setMood('sleepy', 1.5); pipS.kick(-5); }],
    [2.6, () => { pip.play('yawn'); dir.sfx('yawn', { volume: 0.5 }); }],
    [3.5, () => { pip.play('stretch'); pipS.kick(7); dir.sfx('feather_ruffle', { volume: 0.45 }); const h = pip.headWorld; set.fx.burst('feathers', h.x, h.y - 0.1, h.z, 4, 0xd9bf93); }],
    [4.4, () => { pip.lookAt = PL.clone().add(V(0, 0.35, 0)); pip.setMood('happy', 4); dir.sfx('pop_sparkle', { volume: 0.55 }); const p = PL.clone().add(V(0, 0.3, 0)); sparkRing(set, p, 0xffe2a0, 24, 0.8); set.fx.burst('puffs', p.x, p.y - 0.2, p.z, 6); }],
    ...stars.slice(0, nStars).map((s, i): [number, () => void] => [5.1 + i * 0.35, () => { s.visible = true; s.userData.t = 0; dir.sfx('star_shimmer', { volume: 0.4 + i * 0.1 }); const p = s.position; set.fx.burst('stars', p.x, p.y, p.z, 5); }]),
    [6.3, () => { pip.play('hop'); pip.lookAt = set.camera.position.clone(); dir.sfx('pet_happy', { volume: 0.5 }); }],
  ];
  if (o.caption) evs.push([0.2, () => dir.caption(o.caption!)]);
  return {
    dur: 7.3,
    events: evs,
    card: () => o.card ?? null,
    frame(t, dt) {
      clock += dt;
      // the sun comes up: the light sweeps from the wall across the floor to Pip
      const k = EASE.inOut(span(t, 0, 3.0));
      set.aimShaft(V(lerp(-1.6, 0.0, k), 0, lerp(-0.6, 0.15, k)));
      set.sun.intensity = sun0 * EASE.inOut(span(t, 0.2, 2.6));
      shaftU.uK.value = EASE.inOut(span(t, 0.1, 2.2));
      set.hemi.intensity = lerp(hemi0 * 0.35, hemi0, EASE.inOut(span(t, 0.3, 3.2)));
      set.look.exposure = lerp(0.78, 1.04, EASE.inOut(span(t, 0, 3)));
      squash(pip.node, baseScale, pipS.step(dt) * 0.02 + (t > 3.5 && t < 5 ? Math.sin(span(t, 3.5, 4.8) * Math.PI) * 0.08 : 0));
      // the plaque springs up
      stand.scale.setScalar(Math.max(0.001, EASE.spring(span(t, 4.4, 5.3))));
      stars.forEach((s, i) => {
        const a = (i - (nStars - 1) / 2) * 0.17;
        s.position.set(PL.x + a, 0.76 + Math.sin(clock * 2 + i) * 0.012, PL.z + 0.05);
        if (s.visible) { s.userData.t = (s.userData.t as number) + dt; s.scale.setScalar(Math.max(0.001, EASE.spring(Math.min(1, (s.userData.t as number) / 0.5)))); s.rotation.y = Math.sin(clock * 1.5 + i) * 0.4; }
      });
      film(set, dir, shotAt(S, t), clock);
      focusOn(set, t < 4.4 ? P.clone().add(V(0, 0.3, 0)) : PL.clone().lerp(P, 0.35).add(V(0, 0.35, 0)), t < 4.4 ? 0.4 : 0.7, 0.55);
    },
  };
}

// ------------------------------------------------------------------ level up

export async function levelScene(set: CineSet, dir: Director, o: SceneOpts): Promise<CineScript> {
  const pip = set.pip!;
  const P = V(0, 0, 0.1);
  pip.node.position.copy(P);
  pip.node.rotation.y = 0;
  pip.setMood('curious', 2);
  const baseScale = pip.node.scale.x;
  const gold = 0xffc860;
  const rune = runeRing(0.62, gold), rune2 = runeRing(0.36, 0xfff0c0);
  rune.position.set(P.x, 0.014, P.z); rune2.position.set(P.x, 0.016, P.z);
  set.scene.add(rune, rune2);
  const beam = lightPillar(2.7, 0.5, 0.28, 0xffe2a0);
  beam.rotation.x = 0; // from the ceiling down
  beam.position.set(P.x, 2.7, P.z);
  setPillar(beam, 0);
  set.scene.add(beam);
  const med = await medallion(o.level ?? 2);
  const M0 = V(P.x, PIP_H + 0.5, P.z + 0.05);
  med.position.copy(M0);
  med.scale.setScalar(0.001);
  set.scene.add(med);
  const back = glowCard(gold, 1.4);
  set.scene.add(back);
  const ring = shockRing(gold, 1.6);
  ring.mesh.position.set(P.x, 0.02, P.z);
  set.scene.add(ring.mesh);
  set.glow.color.setHex(gold);
  set.glow.position.set(P.x, 1.1, P.z + 0.4);
  set.key.target.position.copy(P);
  const hemi0 = set.hemi.intensity, key0 = set.key.intensity, sun0 = set.sun.intensity, shaft0 = (set.shaft!.material as THREE.ShaderMaterial).uniforms.uK.value as number;
  const pipS = new Ring();
  let clock = 0, swT = 0;
  const S: Shot[] = [
    { t: 0, dur: 1.6, a: pose([0, 1.5, 2.2], [0, 0.2, 0.1], 36), b: pose([0.5, 1.0, 1.7], [0, 0.25, 0.1], 34) },
    { t: 1.6, dur: 1.1, a: pose([0.1, 0.22, 1.05], [0, 0.5, 0.1], 36), b: pose([-0.1, 0.2, 0.95], [0, 0.62, 0.1], 38), ease: EASE.out },
    { t: 2.7, dur: 2.9, a: pose([0, 0.75, 1.9], [0, 0.66, 0.1], 36), b: pose([0, 0.72, 1.62], [0, 0.7, 0.1], 35) },
  ];
  const lift = (t: number) => (t < 1.6 ? 0 : t < 2.7 ? EASE.inOut(span(t, 1.6, 2.6)) * 0.22 : 0.22 * (1 - EASE.inOut(span(t, 3.2, 3.8))));
  const evs: [number, () => void][] = [
    [0.1, () => { dir.sfx('tp_shimmer', { volume: 0.5 }); }],
    [0.8, () => { dir.sfx('chime_sweep', { volume: 0.4 }); pip.setMood('surprised', 1.5); }],
    [1.6, () => { dir.sfx('whoosh', { volume: 0.5 }); pip.pose = 'fly'; pip.setMood('excited', 3); }],
    [2.7, () => {
      dir.sfx('reward_levelup', { volume: 0.75 }); dir.flash('#ffe6a0', 0.9); dir.shake(0.6);
      ring.k(0.001);
      const p = M0.clone();
      sparkRing(set, p, gold, 50, 1.4); confetti(set, p, 40); set.fx.burst('stars', p.x, p.y, p.z, 12);
      dir.big(`Level ${o.level ?? 2}!`, o.title);
    }],
    [3.8, () => { pip.pose = 'stand'; pipS.kick(-9); dir.sfx('pet_land', { volume: 0.5 }); set.fx.burst('dust', P.x, 0.02, P.z, 6); }],
    [4.1, () => { pip.play('dance'); dir.sfx('pet_happy', { volume: 0.55 }); }],
  ];
  return {
    dur: 5.6,
    events: evs,
    card: () => o.card ?? null,
    frame(t, dt) {
      clock += dt;
      // the room goes dark and the runes draw in, then the light comes back warm
      const dark = EASE.inOut(span(t, 0, 1.2)) * (1 - 0.65 * EASE.inOut(span(t, 3.4, 5)));
      set.hemi.intensity = lerp(hemi0, hemi0 * 0.18, dark);
      set.key.intensity = lerp(key0, key0 * 0.25, dark);
      set.sun.intensity = lerp(sun0, sun0 * 0.2, dark);
      (set.shaft!.material as THREE.ShaderMaterial).uniforms.uK.value = lerp(shaft0, 0.05, dark);
      set.look.exposure = lerp(1.04, 0.92, dark);
      const rk = EASE.out(span(t, 0.2, 1.4));
      (rune.material as THREE.MeshBasicMaterial).opacity = rk * (0.85 + Math.sin(clock * 4) * 0.1);
      (rune2.material as THREE.MeshBasicMaterial).opacity = EASE.out(span(t, 0.6, 1.6)) * 0.8;
      rune.rotation.z = clock * 0.4; rune2.rotation.z = -clock * 0.7;
      rune.scale.setScalar(0.6 + rk * 0.4);
      setPillar(beam, EASE.out(span(t, 1.3, 1.8)) * (1 - span(t, 4.2, 5.4) * 0.7) * 1.3);
      set.glow.intensity = (span(t, 1.4, 2.0) * 3 + (t > 2.7 ? Math.max(0, 6 - (t - 2.7) * 3) : 0)) * (1 - span(t, 4.5, 5.6) * 0.6);
      set.look.bloom = 0.62 + span(t, 1.4, 2.7) * 0.6 * (1 - span(t, 4, 5.4) * 0.5);
      // Pip floats up in the beam, spins once and comes down
      const n = pip.node;
      n.position.set(P.x, lift(t) + Math.sin(clock * 3) * 0.01 * (t > 1.6 && t < 3.8 ? 1 : 0), P.z);
      n.rotation.y = EASE.inOut(span(t, 1.8, 2.75)) * Math.PI * 2;
      squash(n, baseScale, pipS.step(dt) * 0.02 + (t > 1.6 && t < 2.0 ? Math.sin(span(t, 1.6, 2.0) * Math.PI) * 0.1 : 0));
      if (t > 1.0 && t < 3.8 && (swT -= dt) <= 0) { swT = 0.05; swirl(set, P.clone(), gold, 3, 0.4); }
      // the medallion
      const mk = EASE.spring(span(t, 2.7, 3.5));
      med.scale.setScalar(Math.max(0.001, mk));
      med.position.copy(M0).add(V(0, Math.sin(clock * 1.6) * 0.02, 0));
      med.rotation.y = t < 3.6 ? (1 - span(t, 2.7, 3.6)) * Math.PI * 4 : Math.sin(clock * 0.9) * 0.35;
      back.position.copy(med.position).add(V(0, 0, -0.1));
      (back.material as THREE.SpriteMaterial).opacity = mk * 0.5;
      ring.k(t >= 2.7 ? Math.min(1, (t - 2.7) / 1.0) : 0);
      film(set, dir, shotAt(S, t), clock);
      focusOn(set, t < 2.7 ? P.clone().add(V(0, 0.35 + lift(t), 0)) : V(P.x, 0.65, P.z), 0.6, 0.55);
    },
  };
}

// ------------------------------------------------------------------ quest

export async function questScene(set: CineSet, dir: Director, o: SceneOpts): Promise<CineScript> {
  const pip = set.pip!;
  const P = V(0.48, 0, 0.0);
  pip.node.position.copy(P);
  pip.node.rotation.y = -0.6;
  pip.setMood('curious', 2);
  const baseScale = pip.node.scale.x;
  const sc = await questScroll(o.title ?? 'Quest', o.line1 ?? '');
  const SC = V(-0.18, 0.98, 0.12);
  sc.group.position.copy(SC);
  sc.group.rotation.y = 0.12;
  sc.unroll(0.02);
  set.scene.add(sc.group);
  pip.lookAt = SC.clone().add(V(0, -0.3, 0));
  const rewards: { h: THREE.Group; m: RevealModel; at: THREE.Vector3 }[] = [];
  const list = [o.reward, ...(o.extra ?? [])].filter(Boolean) as Reveal[];
  const spread = list.length;
  for (let i = 0; i < list.length; i++) {
    const m = await revealModel(list[i], spread > 1 ? 0.3 : 0.38);
    const at = V(-0.2 + (i - (spread - 1) / 2) * 0.34, 0, 0.32 + (i % 2) * 0.06);
    const h = addReward(set, m, at);
    rewards.push({ h, m, at });
  }
  const gold = 0xffd27a;
  set.glow.color.setHex(gold);
  set.glow.position.set(-0.2, 0.7, 0.6);
  set.key.target.position.set(-0.1, 0.3, 0.2);
  const pipS = new Ring();
  const ring = shockRing(gold, 1.1);
  ring.mesh.position.set(-0.2, 0.02, 0.3);
  set.scene.add(ring.mesh);
  let clock = 0;
  const S: Shot[] = [
    { t: 0, dur: 1.6, a: pose([0.1, 0.75, 1.9], [-0.1, 0.65, 0.1], 32), b: pose([-0.12, 0.72, 1.3], [-0.16, 0.66, 0.12], 32) },
    { t: 1.6, dur: 0.9, a: pose([0.12, 0.42, 0.95], [0.0, 0.42, 0.12], 30), b: pose([0.1, 0.42, 0.88], [0.0, 0.42, 0.12], 29) },
    { t: 2.5, dur: 3.2, a: pose([0.12, 0.7, 1.7], [0.05, 0.25, 0.15], 34), b: pose([0.04, 0.66, 1.56], [0.05, 0.27, 0.15], 33) },
  ];
  const evs: [number, () => void][] = [
    [0.2, () => { dir.sfx('paper_rustle', { volume: 0.55 }); }],
    [0.45, () => { dir.sfx('page_turn', { volume: 0.45 }); }],
    [1.4, () => { sc.seal.visible = true; dir.sfx('whoosh_soft', { volume: 0.4 }); }],
    [1.75, () => { dir.sfx('stamp', { volume: 0.75 }); dir.shake(0.45); const p = sc.group.localToWorld(sc.sealAt.clone()); set.fx.burst('dust', p.x, p.y, p.z + 0.03, 5, 0xf0e0c0); sparkRing(set, p, 0xffd0a0, 12, 0.5); pip.react('surprised', undefined, 0.8); }],
    [2.5, () => {
      dir.sfx('reward_quest', { volume: 0.7 }); dir.sfx('pop_sparkle', { volume: 0.5 }); dir.flash('#ffe6b0', 0.7);
      const p = sc.group.position.clone().add(V(0, -0.3, 0));
      sparkRing(set, p, gold, 30, 1); set.fx.burst('stars', p.x, p.y, p.z, 10);
      ring.k(0.001);
      for (const r of rewards) { const q = r.at.clone().add(V(0, 0.2, 0)); sparkRing(set, q, gold, 14, 0.8); }
      if (list.some((x) => x.kind === 'coins')) { set.fx.burst('coins', -0.2, 0.3, 0.3, 12); dir.sfx('coins_pour', { volume: 0.5 }); }
    }],
    [3.1, () => { pip.lookAt = rewards[0]?.at.clone().add(V(0, 0.2, 0)) ?? null; pip.play('dance'); pip.setMood('joy', 3); dir.sfx('pet_happy', { volume: 0.5 }); const h = pip.headWorld; set.fx.burst('hearts', h.x, h.y, h.z, 3); }],
  ];
  if (o.caption) evs.push([0.2, () => dir.caption(o.caption!)]);
  return {
    dur: 5.6,
    events: evs,
    card: () => o.card ?? null,
    frame(t, dt) {
      clock += dt;
      sc.unroll(EASE.out(span(t, 0.2, 1.2)));
      sc.group.position.y = SC.y + Math.sin(clock * 1.4) * 0.012 + EASE.in(span(t, 2.2, 2.55)) * 0.35;
      // the seal drops, squashes as it stamps
      const sk = span(t, 1.4, 1.75);
      sc.seal.position.copy(sc.sealAt).add(V(0, 0, (1 - EASE.in(sk)) * 0.3));
      const sq = t > 1.75 ? Math.max(0, 1 - (t - 1.75) * 5) : 0;
      sc.seal.scale.set(1 + sq * 0.25, 1 + sq * 0.25, 1 - sq * 0.5);
      // the scroll rolls up and vanishes in sparkles
      const gone = span(t, 2.2, 2.55);
      sc.group.scale.setScalar(Math.max(0.001, 1 - EASE.in(gone)));
      sc.group.visible = gone < 1;
      ring.k(t >= 2.5 ? Math.min(1, (t - 2.5) / 0.9) : 0);
      rewards.forEach((r, i) => {
        const k = span(t, 2.5 + i * 0.12, 3.3 + i * 0.12);
        r.h.scale.setScalar(Math.max(0.001, EASE.spring(k)));
        r.h.position.copy(r.at).add(V(0, Math.sin(k * Math.PI) * 0.25, 0));
        r.h.rotation.y = (1 - EASE.out(k)) * 6 + Math.sin(clock * 0.8 + i) * 0.3;
        glowUp(r.m.obj, gold, Math.max(0, 1 - span(t, 2.6, 4)) * 0.8);
      });
      set.glow.intensity = t > 2.5 ? Math.max(0, 5 - (t - 2.5) * 2.5) + 0.6 : 0;
      set.look.bloom = 0.62 + (t > 2.5 ? Math.max(0, 0.6 - (t - 2.5) * 0.4) : 0);
      squash(pip.node, baseScale, pipS.step(dt) * 0.02);
      film(set, dir, shotAt(S, t), clock);
      focusOn(set, t < 2.5 ? (t < 1.6 ? SC.clone().add(V(0, -0.3, 0)) : sc.group.localToWorld(sc.sealAt.clone())) : V(0.05, 0.25, 0.15), t < 2.5 ? 0.35 : 0.7, 0.55);
    },
  };
}

// ------------------------------------------------------------------ buy (Barnaby's workshop)

export async function buyScene(set: CineSet, dir: Director, o: SceneOpts): Promise<CineScript> {
  const pip = set.pip!, bv = set.beaver!;
  const bn = bv.node;
  bn.updateMatrixWorld(true);
  const benchAt = (x: number, z: number) => bn.localToWorld(V(x, 0.5, z));
  // Pip perches on the end of the bench
  const P = benchAt(0.48, 0.36);
  pip.node.position.copy(P);
  pip.node.rotation.y = -0.9;
  pip.setMood('excited', 3);
  const baseScale = pip.node.scale.x;
  const B = benchAt(-0.22, 0.36);
  const box = giftBox(0.3, 'kraft');
  box.group.position.copy(B);
  set.scene.add(box.group);
  const r = await revealModel(o.reward ?? { kind: 'sack', id: 'acorns' }, 0.34);
  const item = addReward(set, r, B.clone());
  item.visible = false;
  const col = 0xffd890;
  const pillar = lightPillar(1.8, 0.1, 0.35, col);
  pillar.position.copy(B).add(V(0, 0.08, 0));
  setPillar(pillar, 0);
  set.scene.add(pillar);
  const lid0 = box.lid.position.clone();
  set.glow.color.setHex(col);
  set.glow.position.copy(B).add(V(0, 0.45, 0.35));
  set.key.position.set(0.8, 3, 2.4);
  set.key.target.position.copy(B);
  bv.lookAt = set.camera.position.clone();
  const pipS = new Ring();
  let clock = 0, lidT = -1, openK = 0, spin = 0;
  const hover = B.clone().add(V(0, 0.32, 0));
  const pipHands = P.clone().add(V(-0.18, 0.12, 0.08));
  const S: Shot[] = [
    { t: 0, dur: 1.5, a: pose([0.6, 1.25, 2.6], [0, 0.85, -0.3], 36), b: pose([0.35, 1.05, 2.0], [0, 0.85, -0.3], 34) },
    { t: 1.5, dur: 1.3, a: pose([-0.05, 0.85, 1.2], [-0.15, 0.72, 0.1], 32), b: pose([-0.02, 0.86, 1.1], [-0.18, 0.82, 0.1], 32) },
    { t: 2.8, dur: 1.4, a: pose([0.45, 0.95, 1.35], [0.0, 0.85, 0.05], 32), b: pose([0.62, 0.9, 1.25], [0.2, 0.8, 0.05], 32) },
    { t: 4.2, dur: 2.0, a: pose([0.25, 1.15, 2.2], [0.05, 0.85, -0.25], 36), b: pose([0.2, 1.12, 2.05], [0.05, 0.86, -0.25], 35) },
  ];
  const evs: [number, () => void][] = [
    [0.1, () => { bv.play('wave'); dir.sfx('shop_bell', { volume: 0.45 }); }],
    [1.2, () => { bv.play('present'); bv.lookAt = B.clone(); dir.sfx('wood_knock', { volume: 0.4 }); }],
    [1.9, () => {
      lidT = 0; dir.sfx('box_open', { volume: 0.65 }); dir.sfx('pop_sparkle', { volume: 0.5 }); dir.flash('#ffe6b0', 0.6); dir.shake(0.35);
      item.visible = true; const p = B.clone().add(V(0, 0.25, 0)); sparkRing(set, p, col, 30, 1); confetti(set, p, 24);
      pip.react('surprised', 'bang', 1);
    }],
    [2.3, () => dir.sfx(REVEAL_SFX.rare, { volume: 0.55 })],
    [3.0, () => { dir.sfx('whoosh_soft', { volume: 0.5 }); bv.lookAt = P.clone(); }],
    [3.9, () => { pip.play('dance'); pip.setMood('joy', 3); dir.sfx('pet_happy', { volume: 0.55 }); const h = pip.headWorld; set.fx.burst('hearts', h.x, h.y, h.z, 4); }],
    [4.3, () => { bv.play('hop'); bv.lookAt = set.camera.position.clone(); const h = bv.headWorld(); set.fx.burst('hearts', h.x, h.y + 0.1, h.z, 3); dir.sfx('till', { volume: 0.4 }); }],
  ];
  if (o.caption) evs.push([0.2, () => dir.caption(o.caption!)]);
  return {
    dur: 6.0,
    events: evs,
    card: () => o.card ?? null,
    frame(t, dt) {
      clock += dt;
      if (lidT >= 0) {
        lidT += dt;
        const k = lidT;
        box.lid.position.set(lid0.x - k * 0.5, lid0.y + k * 1.6 - k * k * 2.2, lid0.z + k * 0.3);
        box.lid.rotation.set(k * 2, 0, k * 4);
        box.lid.visible = k < 1;
        box.bow.visible = k < 0.3;
        openK = Math.min(1, openK + dt * 2.4);
        box.open(EASE.back(openK));
      }
      if (t >= 1.9) {
        const up = EASE.out(span(t, 1.9, 2.8));
        const over = EASE.inOut(span(t, 3.0, 3.8));
        const a = B.clone().lerp(hover, up);
        item.position.copy(a.lerp(pipHands, over)).add(V(0, Math.sin(over * Math.PI) * 0.25 + Math.sin(clock * 1.8) * 0.01, 0));
        item.scale.setScalar(Math.max(0.001, EASE.spring(span(t, 1.95, 2.8)) * (1 - over * 0.25)));
        spin += (t < 3 ? 8 * (1 - up) + 1 : 1) * dt;
        item.rotation.y = spin;
        const burst = span(t, 1.9, 2.1) * (1 - span(t, 3.2, 4.5) * 0.7);
        setPillar(pillar, burst * (1 - over));
        set.glow.intensity = burst * 4.5;
        set.look.bloom = 0.62 + burst * 0.5;
        glowUp(r.obj, col, Math.max(0, 1 - span(t, 2.2, 3.6)) * 0.8);
        if (over > 0 && over < 1 && Math.random() < dt * 30) set.fx.emit({ x: item.position.x, y: item.position.y + 0.1, z: item.position.z, vy: -0.1, life: 0.8, frame: SPR.spark1, frames: 3, fps: 8, color: col, size: 0.025, add: true, fadeOut: 0.4 });
      }
      squash(pip.node, baseScale, pipS.step(dt) * 0.02);
      film(set, dir, shotAt(S, t), clock);
      focusOn(set, t < 1.5 ? bv.headWorld() : t < 3.0 ? item.position.clone().add(V(0, 0.15, 0)) : t < 4.2 ? P.clone().add(V(-0.1, 0.25, 0)) : B.clone().lerp(P, 0.5).add(V(0, 0.2, -0.2)), t < 4.2 ? 0.4 : 0.8, 0.55);
    },
  };
}

// ------------------------------------------------------------------ unlock

export async function unlockScene(set: CineSet, dir: Director, o: SceneOpts): Promise<CineScript> {
  const pip = set.pip!;
  const wear = !!o.newLook;
  const P = wear ? V(0, 0, 0.12) : V(0.42, 0, 0.12);
  pip.node.position.copy(P);
  pip.node.rotation.y = wear ? 0 : -0.5;
  const baseScale = pip.node.scale.x;
  const col = 0xffe0a0;
  const beam = lightPillar(2.7, 0.45, 0.3, col);
  beam.rotation.x = 0;
  const F = V(-0.32, 0, 0.0);
  beam.position.set(wear ? P.x : F.x, 2.7, wear ? P.z : F.z);
  setPillar(beam, 0);
  set.scene.add(beam);
  const ring = shockRing(col, 1.2);
  ring.mesh.position.set(beam.position.x, 0.02, beam.position.z);
  set.scene.add(ring.mesh);
  let m: RevealModel | null = null, holder: THREE.Group | null = null;
  if (!wear && o.reward) { m = await revealModel(o.reward, 0.6); holder = addReward(set, m, F.clone()); holder.visible = false; holder.scale.setScalar(1); }
  set.glow.color.setHex(col);
  set.glow.position.set(beam.position.x, 0.9, beam.position.z + 0.4);
  set.key.target.position.copy(wear ? P : F);
  pip.lookAt = wear ? null : F.clone().add(V(0, 0.3, 0));
  const pipS = new Ring();
  const hemi0 = set.hemi.intensity;
  let clock = 0, swT = 0, landed = false;
  const C = wear ? P : F.clone().lerp(P, 0.35);
  const S: Shot[] = wear ? [
    { t: 0, dur: 1.7, a: pose([0.5, 0.6, 1.6], [0, 0.32, 0.1], 32), b: pose([0.2, 0.5, 1.3], [0, 0.32, 0.1], 31) },
    { t: 1.7, dur: 3.6, a: pose([-0.1, 0.42, 1.12], [0, 0.32, 0.1], 31), b: pose([-0.55, 0.45, 1.0], [0, 0.33, 0.1], 31), via: V(-0.2, 0.42, 1.25) },
  ] : [
    { t: 0, dur: 1.4, a: pose([0.2, 1.3, 2.2], [-0.2, 0.8, 0], 34), b: pose([0.15, 1.1, 2.0], [-0.25, 0.55, 0], 34) },
    { t: 1.4, dur: 1.0, a: pose([-0.05, 0.3, 1.25], [-0.3, 0.3, 0], 32), b: pose([0.0, 0.3, 1.2], [-0.3, 0.3, 0], 32) },
    { t: 2.4, dur: 2.9, a: pose([0.25, 0.75, 1.9], [C.x, 0.32, C.z], 34), b: pose([0.18, 0.7, 1.75], [C.x, 0.32, C.z], 33) },
  ];
  const evs: [number, () => void][] = wear ? [
    [0.2, () => { dir.sfx('tp_shimmer', { volume: 0.5 }); pip.setMood('curious', 2); }],
    [0.6, () => pip.play('spin')],
    [1.6, () => {
      dir.flash('#fff2d0', 0.95); dir.sfx('reward_unlock', { volume: 0.7 }); dir.sfx('pop_sparkle', { volume: 0.5 }); dir.shake(0.3);
      if (o.newLook) pip.rebuild(o.newLook);
      void pip.ready.then(() => pip.node.traverse((n) => { const mm = n as THREE.Mesh; if (mm.isMesh) mm.castShadow = true; }));
      ring.k(0.001); sparkRing(set, P.clone().add(V(0, 0.3, 0)), col, 40, 1); confetti(set, P.clone().add(V(0, 0.4, 0)), 26);
    }],
    [2.2, () => { pip.play('present'); pip.setMood('proud', 3); dir.sfx('pet_happy', { volume: 0.5 }); }],
    [3.9, () => { pip.play('dance'); }],
  ] : [
    [0.2, () => dir.sfx('tp_shimmer', { volume: 0.45 })],
    [1.4, () => { if (holder) holder.visible = true; dir.sfx('whoosh', { volume: 0.5 }); }],
    [1.85, () => { landed = true; dir.sfx('place_land', { volume: 0.6 }); dir.sfx('place_wood', { volume: 0.5 }); dir.shake(0.4); set.fx.burst('dust', F.x, 0.02, F.z, 10); set.fx.burst('puffs', F.x, 0.1, F.z, 6); ring.k(0.001); sparkRing(set, F.clone().add(V(0, 0.2, 0)), col, 24, 0.8); }],
    [2.4, () => { pip.play('hop'); pip.setMood('joy', 3); dir.sfx('reward_unlock', { volume: 0.55 }); }],
    [3.4, () => { pip.play('dance'); const h = pip.headWorld; set.fx.burst('hearts', h.x, h.y, h.z, 3); }],
  ];
  if (o.caption) evs.push([0.2, () => dir.caption(o.caption!)]);
  return {
    dur: 5.3,
    events: evs,
    card: () => o.card ?? null,
    frame(t, dt) {
      clock += dt;
      const bk = wear ? EASE.out(span(t, 0.1, 0.6)) * (1 - span(t, 2.2, 3.6) * 0.8) : EASE.out(span(t, 0.2, 0.8)) * (1 - span(t, 2.0, 3.4) * 0.8);
      setPillar(beam, bk * 1.2);
      set.hemi.intensity = lerp(hemi0, hemi0 * 0.4, bk);
      set.glow.intensity = bk * 3 + (wear && t > 1.6 ? Math.max(0, 4 - (t - 1.6) * 3) : 0);
      set.look.bloom = 0.62 + bk * 0.4;
      ring.k(ring.mesh.visible || t > 1.6 ? Math.min(1, Math.max(0, (t - (wear ? 1.6 : 1.85)) / 0.9)) : 0);
      if (wear) {
        // Pip spins in a whirl of light; the new look arrives at the peak
        if (t < 1.9 && (swT -= dt) <= 0) { swT = 0.04; swirl(set, P.clone(), col, 4, 0.32); }
        pip.node.rotation.y = EASE.inOut(span(t, 0.6, 1.7)) * Math.PI * 4;
        pip.node.position.y = Math.sin(span(t, 0.6, 1.8) * Math.PI) * 0.12;
        squash(pip.node, baseScale, pipS.step(dt) * 0.02 + Math.sin(span(t, 1.55, 2.0) * Math.PI) * 0.1);
        if (t > 1.6 && t < 1.65) pipS.kick(-7);
      } else if (holder) {
        // the furniture drops into its place and squashes on landing
        const k = span(t, 1.4, 1.85);
        holder.position.set(F.x, (1 - EASE.in(k)) * 1.6, F.z);
        const sq = landed ? Math.max(0, 1 - (t - 1.85) * 4) * Math.sin((t - 1.85) * 22) * 0.12 : (k > 0 ? 0.1 : 0);
        squash(holder, 1, sq);
        holder.rotation.y = 0.5 + (1 - EASE.out(k)) * 2;
        if (m) glowUp(m.obj, col, Math.max(0, 1 - span(t, 1.9, 3.4)) * 0.7);
        squash(pip.node, baseScale, pipS.step(dt) * 0.02);
      }
      film(set, dir, shotAt(S, t), clock);
      focusOn(set, C.clone().add(V(0, 0.3, 0)), 0.6, 0.55);
    },
  };
}
