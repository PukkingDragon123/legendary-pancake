// [cine18] The scripts of the big moments, each a short camera-directed scene on a CineSet:
//   gift     a present wobbles, the bow unties, the lid pops off and tumbles away, light bursts out, the walls fall
//            open and the reward rises spinning out of the light, then settles on the opened box; your owl reacts
//   wake     dawn in your owl's room: sunlight sweeps across the floor to the nest, your owl wakes, yawns and
//            stretches; last night's score plaque springs up on its easel with its stars
//   levelup  the room darkens, a ring of runes draws itself round your owl, a beam of light lifts it and it spins;
//            the level medallion bursts into being
//   quest    a quest scroll unrolls, the wax seal stamps it, it rolls up into sparkles and the rewards pop out
//   buy      in Barnaby's workshop: he presents a parcel on the bench, it opens, the thing rises and floats over
//            to your owl's end of the bench
//   unlock   a new outfit appears on your owl in a whirl of light, or new furniture drops into the room beside it
// Every shot is framed for the screen it plays on (frameOn/frameAll: the subject fills the same share of the picture
// between the letterbox bars on a tall phone and a wide desktop). Positions are in the set's units (the owl is PIP_H
// tall, the camera looks along -z). Lights flare at a reveal and settle back; nothing is left blown out.
import * as THREE from 'three';
import type { OwlLook } from '../../owl/model.ts';
import type { OwlActor } from '../../owl/actor.ts';
import { SPR } from '../fx.ts';
import { EASE, applyPose, frameAll, frameOn, shotAt, span, type CardSpec, type CineScript, type Director, type Pose, type Shot } from './director.ts';
import { giftBox, giftGlow, glowCard, glowUp, goldStar, lightPillar, medallion, questScroll, revealModel, runeRing, scorePlaque, setPillar, shockRing, type GiftTone, type Reveal, type RevealModel } from './props.ts';
import { PIP_H, type CineSet } from './set.ts';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Y = (y: number) => new THREE.Vector3(0, y, 0);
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
  /** the look the owl gets in the unlock scene */
  newLook?: OwlLook;
  name?: string;
}

/** Camera with a soft handheld breath and the director's shake. */
function film(set: CineSet, dir: Director, p0: Pose, clock: number) {
  const p = keepInside(set, p0);
  const d = p.pos.distanceTo(p.at);
  const b = Math.sin(clock * 0.7) * 0.004 * d, c = Math.sin(clock * 0.53 + 1) * 0.003 * d;
  const q: Pose = { ...p, pos: p.pos.clone().add(V(b, c, 0)) };
  applyPose(set.camera, q, dir.shakeK, clock);
}
/** Whether a camera position is inside the set's walls (a wide shot on a tall screen may want to back out of them). */
function inRoom(set: CineSet, v: THREE.Vector3): boolean {
  if (set.kind === 'room') return Math.hypot(v.x, v.z - 0.15) < 2.0 && v.y < 2.55;
  return Math.abs(v.x) < 2.8 && v.z < 4.9 && v.z > -1.9 && v.y < 2.85;
}
/** Keep the camera inside the set: dolly in toward the subject and widen the lens to match (the subject keeps its size). */
function keepInside(set: CineSet, p: Pose): Pose {
  if (inRoom(set, p.pos) || !inRoom(set, p.at)) return p;
  let lo = 0, hi = 1;
  const v = new THREE.Vector3();
  for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (inRoom(set, v.lerpVectors(p.at, p.pos, m))) lo = m; else hi = m; }
  const k = Math.max(0.15, lo);
  const fov = Math.min(80, (2 * Math.atan(Math.tan((p.fov * Math.PI) / 360) / k) * 180) / Math.PI);
  return { ...p, pos: v.lerpVectors(p.at, p.pos, k).clone(), fov };
}
/** Depth of field on a point: focus at its distance, a sharp band round it that grows with the distance. */
function focusOn(set: CineSet, at: THREE.Vector3, range = 0.5, blur = 0.42) {
  const d = set.camera.position.distanceTo(at);
  set.look.focus = d;
  set.look.focusRange = Math.max(range, d * 0.35);
  set.look.blur = blur;
}
/** Squash-and-stretch on a node with a base scale: k > 0 stretches tall, k < 0 squashes. */
function squash(o: THREE.Object3D, base: number, k: number) { o.scale.set(base * (1 - k * 0.45), base * (1 + k), base * (1 - k * 0.45)); }
/** A spring value: kick it, it rings down. */
class Ring {
  v = 0; vel = 0;
  kick(x: number) { this.vel += x; }
  /** semi-implicit steps of at most 1/120 s: stable however slow the frame */
  step(dt: number) {
    const n = Math.max(1, Math.ceil(Math.min(dt, 0.25) * 120)), h = Math.min(dt, 0.25) / n;
    for (let i = 0; i < n; i++) { this.vel += (-this.v * 260 - this.vel * 14) * h; this.v += this.vel * h; }
    return this.v;
  }
}
/** The points that bound a thing standing at `at`: its feet across the floor (radius r) and its top. */
const body = (at: THREE.Vector3, h: number, r: number) => [at.clone().add(V(r, 0, 0)), at.clone().add(V(-r, 0, 0)), at.clone().add(V(0, 0, r)), at.clone().add(V(0, 0, -r)), at.clone().add(Y(h))];
/** the owl's own bounds */
const OWL_R = 0.17;
/** The yaw that turns a node at `from` to face `to` (models face +z). */
const yawTo = (from: THREE.Vector3, to: THREE.Vector3) => Math.atan2(to.x - from.x, to.z - from.z);

function sparkRing(set: CineSet, at: THREE.Vector3, col: number, n: number, speed = 1) {
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + Math.random() * 0.3, s = (0.5 + Math.random() * 0.9) * speed;
    set.fx.emit({ x: at.x, y: at.y, z: at.z, vx: Math.cos(a) * s, vy: 0.4 + Math.random() * 1.2 * speed, vz: Math.sin(a) * s * 0.7, life: 0.9 + Math.random() * 0.7, frame: SPR.spark1, frames: 3, fps: 10, color: k % 3 ? col : 0xffffff, size: 0.022 + Math.random() * 0.03, add: true, gravity: 1.2, drag: 1.6 });
  }
}
function confetti(set: CineSet, at: THREE.Vector3, n: number) {
  const cols = [0xf6d36b, 0xe86a6a, 0x7fc8e8, 0x9fd67a, 0xf4ece0, 0xc8a0f0];
  for (let k = 0; k < n; k++) {
    const a = Math.random() * Math.PI * 2, s = 0.35 + Math.random() * 0.8;
    set.fx.emit({ x: at.x, y: at.y, z: at.z, vx: Math.cos(a) * s, vy: 1.3 + Math.random() * 1.4, vz: Math.sin(a) * s, life: 2.4 + Math.random(), frame: SPR.paper, color: cols[k % cols.length], size: 0.03 + Math.random() * 0.018, gravity: 2.2, drag: 1.4, flutter: 0.6, land: true, floor: 0.01 });
  }
}
/** Magic sparks spiralling up round a point. */
function swirl(set: CineSet, at: THREE.Vector3, col: number, n: number, r = 0.35) {
  for (let k = 0; k < n; k++) {
    const a = Math.random() * Math.PI * 2;
    set.fx.emit({ x: at.x + Math.cos(a) * r, y: at.y + Math.random() * 0.2, z: at.z + Math.sin(a) * r, vy: 0.5 + Math.random() * 0.6, life: 1.2 + Math.random() * 0.6, frame: SPR.spark1, frames: 3, fps: 8, color: k % 2 ? col : 0xfff4d8, size: 0.02 + Math.random() * 0.025, add: true, tx: at.x, ty: at.y + 0.6, tz: at.z, swirl: 3.2, pull: 0.4, fadeOut: 0.5 });
  }
}
/** A soft rising sparkle from a point (the light still in a reward). */
function glint(set: CineSet, at: THREE.Vector3, col: number, r: number) {
  set.fx.emit({ x: at.x + (Math.random() - 0.5) * r, y: at.y + Math.random() * r * 0.6, z: at.z + (Math.random() - 0.5) * r, vy: 0.12 + Math.random() * 0.15, life: 1.2, frame: SPR.spark1, frames: 3, fps: 8, color: Math.random() < 0.5 ? col : 0xfff4d8, size: 0.014 + Math.random() * 0.016, add: true, flutter: 0.15, fadeIn: 0.2, fadeOut: 0.5 });
}

/** Put a reward model on the set, centred on x/z, with its own light and animation. */
function addReward(set: CineSet, m: RevealModel, at: THREE.Vector3) {
  const holder = new THREE.Group();
  holder.add(m.obj);
  holder.position.copy(at);
  holder.scale.setScalar(0.001);
  set.scene.add(holder);
  m.obj.traverse((n) => { const me = n as THREE.Mesh; if (me.isMesh) { me.castShadow = true; me.frustumCulled = false; } });
  set.tickers.add((dt, t) => { if (m.owl) for (let r = Math.min(dt, 0.25); r > 1e-5; r -= 1 / 45) m.owl.update(Math.min(1 / 45, r)); m.animate?.(t, dt); });
  return holder;
}
/** A glow card that stays just behind a subject as seen from the camera (a halo that never covers it). */
function haloBehind(set: CineSet, card: THREE.Sprite, at: THREE.Vector3, back = 0.25) {
  const d = at.clone().sub(set.camera.position).normalize();
  card.position.copy(at).addScaledVector(d, back);
}
/** The top of an owl (hat and all), in world units above its feet. */
function owlTop(pip: OwlActor): number {
  const b = new THREE.Box3();
  pip.node.updateMatrixWorld(true);
  pip.model.rig.root.traverseVisible((n) => { const m = n as THREE.Mesh; if (m.isMesh && !(m.material as THREE.Material).transparent) b.expandByObject(m); });
  return b.isEmpty() ? PIP_H : THREE.MathUtils.clamp(b.max.y - pip.node.position.y, PIP_H * 0.8, PIP_H * 1.6);
}

const REVEAL_SFX: Record<string, string> = { common: 'reveal_common', uncommon: 'reveal_common', rare: 'reveal_rare', legendary: 'reveal_epic', kraft: 'reveal_common' };

// ------------------------------------------------------------------ gift

export async function giftScene(set: CineSet, dir: Director, o: SceneOpts): Promise<CineScript> {
  const tone = o.tone ?? 'common', col = giftGlow(tone);
  const pip = set.pip!;
  const ph = owlTop(pip); // the owl's height, hat and all
  const B = V(-0.06, 0, 0.34);
  const P = V(0.34, 0, -0.1);
  pip.node.position.copy(P);
  pip.node.rotation.y = yawTo(P, V(-0.1, 0, 1.4));
  const box = giftBox(0.36, tone);
  box.group.position.copy(B);
  box.group.rotation.y = 0.18;
  set.scene.add(box.group);
  pip.lookAt = B.clone().add(Y(0.25));
  pip.setMood('curious', 3);
  // [fix25] something to wear is not modelled by a second display owl: a star of light rises from the box and flies
  // to your own owl, who is wearing it when the light clears
  const wear = o.newLook ?? null;
  let r: RevealModel;
  if (wear) { const g0 = new THREE.Group(), st = goldStar(0.17); st.position.y = 0.2; g0.add(st); r = { obj: g0, owl: null, height: 0.4, radius: 0.18 }; }
  else r = await revealModel(o.reward ?? { kind: 'coins', id: 'acorns', n: 30 }, 0.5);
  const rise = r.height;
  const floorY = 0.02; // the opened box's base
  const apex = B.clone().add(Y(0.4));
  const item = addReward(set, r, B.clone().add(Y(0.08)));
  item.visible = false;
  const pillar = lightPillar(2.2, 0.1, 0.34, col);
  pillar.position.copy(B).add(Y(0.03));
  setPillar(pillar, 0);
  set.scene.add(pillar);
  const back = glowCard(col, 0.9);
  set.scene.add(back);
  const ring = shockRing(col, 1.1);
  ring.mesh.position.copy(B).add(Y(0.02));
  set.scene.add(ring.mesh);
  set.glow.color.setHex(col);
  set.glow.distance = 3;
  const baseScale = pip.node.scale.x;
  const hemi0 = set.hemi.intensity, key0 = set.key.intensity;
  set.key.target.position.copy(B);

  const wob = new Ring(), pipS = new Ring();
  let lidT = -1, bowT = -1, clock = 0, spin = 0, openK = 0, landed = false, glT = 0;
  // the lid: thrown up and back, two flips, lands flat on the floor behind the box and rocks to a stop
  const lid0 = box.lid.position.clone(), LH = box.size * 0.2;
  const lv = V(-0.3, 1.55, -0.85), g = 4.6;
  const lidLand = (lv.y + Math.sqrt(lv.y * lv.y + 2 * g * (lid0.y - LH / 2))) / g;
  // the subjects of the shots
  const boxC = B.clone().add(Y(0.2)), pipC = P.clone().add(Y(PIP_H * 0.5));
  const S: Shot[] = [
    { t: 0, dur: 1.75, a: () => frameAll([...body(B, 0.42, 0.2), ...body(P, ph, OWL_R)], 0.08, 0.16, 0.32, { fill: 0.7 }), b: () => frameAll([...body(B, 0.42, 0.2), ...body(P, ph, OWL_R)], 0.08, 0.1, 0.26, { fill: 0.82 }) },
    { t: 1.75, dur: 0.6, a: () => frameOn(boxC, 0.3, -0.28, 0.2, { fill: 0.74 }), b: () => frameOn(boxC, 0.3, -0.3, 0.19, { fill: 0.8 }) },
    { t: 2.35, dur: 2.1, a: () => frameOn(B.clone().add(Y(0.42)), 0.52, 0.2, 0.06, { fill: 0.76, fov: 36 }), b: () => frameOn(B.clone().add(Y(0.4)), 0.5, 0.48, 0.14, { fill: 0.8, fov: 36 }), ease: EASE.inOut },
    { t: 4.45, dur: 3.0, a: () => frameAll([...body(B, rise + 0.04, Math.max(r.radius, 0.2)), ...body(P, ph, OWL_R)], 0.06, 0.3, 0.2, { fill: 0.84, card: true }), b: () => frameAll([...body(B, rise + 0.04, Math.max(r.radius, 0.2)), ...body(P, ph, OWL_R)], 0.06, 0.18, 0.18, { fill: 0.9, card: true }) },
  ];
  const evs: [number, () => void][] = [
    [0.35, () => { wob.kick(9); dir.sfx('wood_knock', { volume: 0.4, rate: 1.4 }); }],
    [0.85, () => { wob.kick(-12); dir.sfx('wood_knock', { volume: 0.45, rate: 1.2 }); pip.react('surprised', undefined, 1); }],
    [1.3, () => { wob.kick(16); dir.sfx('box_tape', { volume: 0.5 }); pipS.kick(-6); pip.play('hop'); }],
    [1.8, () => { bowT = 0; dir.sfx('whoosh_cloth', { volume: 0.6 }); dir.sfx('fabric', { volume: 0.4 }); const p = B.clone().add(Y(0.42)); sparkRing(set, p, 0xfff0c8, 10, 0.5); pip.setMood('excited', 3); }],
    [2.35, () => {
      lidT = 0; dir.sfx('box_open', { volume: 0.7 }); dir.sfx('pop_sparkle', { volume: 0.6 });
      dir.flash('#' + col.toString(16).padStart(6, '0'), 0.55); dir.shake(0.45);
      const p = B.clone().add(Y(0.3));
      sparkRing(set, p, col, 34, 1.1); confetti(set, p, 34); set.fx.burst('stars', p.x, p.y, p.z, 8);
      ring.k(0.001);
      item.visible = true;
      pipS.kick(-8); pip.react('surprised', 'bang', 1.2);
    }],
    [2.75, () => { dir.sfx(REVEAL_SFX[tone], { volume: 0.65 }); dir.sfx('chime_sweep', { volume: 0.35 }); pip.play('hop'); pip.setMood('joy', 3); }],
    [3.2, () => { dir.sfx('place_wood', { volume: 0.35, rate: 1.3 }); set.fx.burst('dust', B.x - 0.45, 0.02, B.z - 0.75, 4); }],
    [3.5, () => { const p = apex.clone().add(Y(rise * 0.5)); set.fx.burst('stars', p.x, p.y, p.z, 6, col); dir.sfx('star_shimmer', { volume: 0.4 }); }],
    ...(wear ? [
      [4.95, () => {
        landed = true; item.visible = false;
        dir.flash('#fff2d0', 0.7); dir.sfx('reward_unlock', { volume: 0.65 }); dir.sfx('pop_sparkle', { volume: 0.5 }); dir.shake(0.25);
        pip.rebuild(wear);
        void pip.ready.then(() => { pip.node.traverse((n) => { const mm = n as THREE.Mesh; if (mm.isMesh) mm.castShadow = true; }); });
        sparkRing(set, P.clone().add(Y(0.3)), col, 30, 0.9); confetti(set, P.clone().add(Y(0.4)), 20);
      }],
      [5.3, () => { pip.lookAt = set.camera.position.clone(); pip.play('ruffle'); pip.setMood('proud', 3); dir.sfx('pet_happy', { volume: 0.55 }); }],
    ] as [number, () => void][] : [
      [4.95, () => { landed = true; dir.sfx('place_land', { volume: 0.45 }); set.fx.burst('dust', B.x, 0.03, B.z, 5); }],
      [5.3, () => { pip.lookAt = B.clone().add(Y(rise * 0.6)); pip.play('ruffle'); pip.setMood('joy', 3); dir.sfx('pet_happy', { volume: 0.55 }); const h = pip.headWorld; set.fx.burst('hearts', h.x, h.y + 0.05, h.z, 3); }],
    ] as [number, () => void][]),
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
      const pre = t < 2.35 ? span(t, 2.0, 2.35) : 0, post = t >= 2.35 ? Math.max(0, 1 - (t - 2.35) * 4) : 0;
      squash(box.group, 1, -pre * 0.2 + post * 0.16 * Math.sin((t - 2.35) * 30));
      if (bowT >= 0) {
        bowT += dt;
        const k = Math.min(1, bowT / 0.55);
        box.bow.position.y = LH / 2 + EASE.out(k) * 0.18;
        box.bow.rotation.y = EASE.out(k) * 4; box.bow.rotation.z = k * 0.6;
        box.bow.scale.setScalar(Math.max(0.001, 1 - EASE.in(k)));
        box.bow.visible = k < 1;
      }
      if (lidT >= 0) {
        lidT += dt;
        const lt = Math.min(lidT, lidLand), k = lt / lidLand;
        box.lid.position.set(lid0.x + lv.x * lt, Math.max(LH / 2, lid0.y + lv.y * lt - 0.5 * g * lt * lt), lid0.z + lv.z * lt);
        const after = lidT - lidLand;
        const rock = after > 0 ? Math.exp(-after * 6) * Math.sin(after * 26) * 0.12 : 0;
        box.lid.rotation.set(-k * Math.PI * 2 + rock, k * 1.2, rock * 0.6);
        openK = Math.min(1, openK + dt * 2.2);
        box.open(EASE.back(openK));
        ring.k(Math.min(1, lidT / 0.9));
      }
      // the reward rises out of the light spinning, hangs a moment, then settles on the opened box
      if (t >= 2.35) {
        const up = EASE.out(span(t, 2.35, 3.4)), down = EASE.inOut(span(t, 4.3, 4.95));
        const y = lerp(lerp(0.08, apex.y, up), floorY, down) + Math.sin(clock * 1.8) * 0.012 * up * (1 - down);
        item.position.set(B.x, y, B.z);
        if (wear) {
          // the light flies from the box to the owl, shrinking into it
          const fly = EASE.inOut(span(t, 4.3, 4.95)), to = P.clone().add(Y(ph * 0.6));
          item.position.set(lerp(B.x, to.x, fly), lerp(lerp(0.08, apex.y, up), to.y, fly) + Math.sin(fly * Math.PI) * 0.18, lerp(B.z, to.z, fly));
        }
        const sq = landed ? Math.exp(-(t - 4.95) * 7) * Math.sin((t - 4.95) * 24) * 0.1 : 0;
        const sc = Math.max(0.001, EASE.spring(span(t, 2.4, 3.3)) * (wear ? 1 - 0.8 * span(t, 4.3, 4.95) : 1));
        item.scale.set(sc * (1 - sq * 0.45), sc * (1 + sq), sc * (1 - sq * 0.45));
        const spinV = t < 3.4 ? 12 * (1 - up) + 1 : landed ? 0.35 : 0.9;
        spin += spinV * dt;
        item.rotation.y = spin;
        glowUp(r.obj, col, Math.max(0, 1 - span(t, 2.5, 3.9)) * 0.35);
        // light: a flare at the pop that settles into a warm key on the reward
        const flare = Math.max(0, 1 - (t - 2.35) / 0.9);
        const hold = span(t, 2.35, 2.5) * (1 - 0.65 * span(t, 4.0, 5.6));
        set.glow.position.copy(item.position).add(V(0.15, rise * 0.7 + 0.25, 0.4));
        set.glow.intensity = flare * 3.5 + hold * 1.6;
        set.hemi.intensity = lerp(hemi0, hemi0 * 0.6, hold);
        set.key.intensity = lerp(key0, key0 * 0.65, hold);
        setPillar(pillar, hold * 0.7 * (1 - span(t, 4.3, 5.2)) + flare * 0.3);
        haloBehind(set, back, item.position.clone().add(Y(rise * 0.5)), 0.3);
        (back.material as THREE.SpriteMaterial).opacity = hold * 0.32 + flare * 0.2;
        set.look.bloom = 0.5 + flare * 0.35 + hold * 0.1;
        if ((glT -= dt) <= 0 && hold > 0.2) { glT = 0.08; glint(set, item.position.clone().add(Y(rise * 0.3)), col, Math.max(0.2, rise * 0.8)); }
      }
      squash(pip.node, baseScale, pipS.step(dt) * 0.02);
      film(set, dir, shotAt(S, t), clock);
      focusOn(set, t < 2.35 ? (t < 1.75 ? boxC.clone().lerp(pipC, 0.4) : boxC) : t < 4.45 ? item.position.clone().add(Y(rise * 0.5)) : boxC.clone().lerp(pipC, 0.5), 0.35);
    },
  };
}

// ------------------------------------------------------------------ wake

export async function wakeScene(set: CineSet, dir: Director, o: SceneOpts): Promise<CineScript> {
  const pip = set.pip!;
  const ph = owlTop(pip); // the owl's height, hat and all
  const P = V(0.32, 0, -0.12);
  // the twig nest the owl sleeps in
  const nest = await set.prop({ id: 'nestbed', h: 0.24, at: [P.x, 0, P.z], ry: 0.3 });
  const sit = nest ? (nest.userData.size as THREE.Vector3).y * 0.42 : 0;
  pip.node.position.copy(P).add(Y(sit));
  pip.node.rotation.y = yawTo(P, V(-0.2, 0, 1.6));
  pip.pose = 'sleep';
  pip.setMood('asleep');
  const baseScale = pip.node.scale.x;
  const plaque = await scorePlaque(o.score ?? 80, o.line1 ?? '', o.line2 ?? '');
  const PL = V(-0.5, 0, 0.34);
  const stand = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x6a4224, roughness: 0.8 });
  wood.userData.cineOwn = true;
  // a little easel: two front legs, a back leg and a ledge the plaque rests on
  const legGeo = new THREE.BoxGeometry(0.026, 0.62, 0.026);
  for (const sx of [-1, 1]) { const l = new THREE.Mesh(legGeo, wood); l.position.set(sx * 0.2, 0.3, 0.02); l.rotation.set(-0.12, 0, sx * -0.08); l.castShadow = true; stand.add(l); }
  const bl = new THREE.Mesh(legGeo, wood); bl.position.set(0, 0.29, -0.1); bl.rotation.x = 0.3; bl.castShadow = true; stand.add(bl);
  const ledge = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.022, 0.06), wood); ledge.position.set(0, 0.13, 0.05); ledge.castShadow = true; stand.add(ledge);
  stand.add(plaque);
  plaque.position.set(0, 0.36, 0.035);
  plaque.rotation.x = -0.12;
  stand.position.copy(PL);
  stand.rotation.y = yawTo(PL, V(0.1, 0, 1.8));
  stand.scale.setScalar(0.001);
  set.scene.add(stand);
  const top = PL.clone().add(Y(0.7));
  const stars: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) { const s = goldStar(0.05); s.visible = false; set.scene.add(s); stars.push(s); }
  const nStars = Math.max(1, Math.min(3, o.stars ?? 2));
  const sun0 = 2.6;
  set.sun.intensity = 0;
  const shaftU = (set.shaft!.material as THREE.ShaderMaterial).uniforms;
  const hemi0 = set.hemi.intensity;
  const pipS = new Ring();
  let clock = 0;
  const PE = P.clone().add(V(0.08, 0, 0.24));
  const pipC = () => pip.node.position.clone().add(Y(PIP_H * 0.45));
  const S: Shot[] = [
    { t: 0, dur: 2.5, a: () => frameOn(P.clone().add(Y(0.4)), 0.95, -0.42, 0.2, { fill: 0.74 }), b: () => frameOn(P.clone().add(Y(0.36)), 0.8, -0.32, 0.16, { fill: 0.8 }) },
    { t: 2.5, dur: 1.9, a: () => frameOn(pipC(), 0.4, 0.28, 0.1, { fill: 0.76 }), b: () => frameOn(pipC(), 0.4, 0.22, 0.12, { fill: 0.8 }) },
    { t: 4.4, dur: 3.0, a: () => frameAll([...body(PL, 0.7, 0.4), top, ...body(PE, ph, OWL_R)], 0.06, 0.12, 0.2, { fill: 0.8, card: true }), b: () => frameAll([...body(PL, 0.7, 0.4), top, ...body(PE, ph, OWL_R)], 0.06, 0.04, 0.18, { fill: 0.84, card: true }) },
  ];
  const evs: [number, () => void][] = [
    [0.3, () => { dir.sfx('bird_song', { volume: 0.35 }); const h = pip.headWorld; set.fx.burst('zzz', h.x + 0.05, h.y, h.z, 3); }],
    [1.0, () => dir.sfx('chime_sweep', { volume: 0.3 })],
    [2.3, () => { pip.pose = 'stand'; pip.setMood('sleepy', 1.5); pipS.kick(-5); }],
    [2.6, () => { pip.play('yawn'); dir.sfx('yawn', { volume: 0.5 }); }],
    [3.5, () => { pip.play('ruffle'); pipS.kick(9); dir.sfx('feather_ruffle', { volume: 0.45 }); const h = pip.headWorld; set.fx.burst('feathers', h.x, h.y - 0.1, h.z, 3, 0xd9bf93); }],
    [4.4, () => { pip.lookAt = PL.clone().add(Y(0.4)); pip.setMood('happy', 4); dir.sfx('pop_sparkle', { volume: 0.55 }); const p = PL.clone().add(Y(0.36)); sparkRing(set, p, 0xffe2a0, 20, 0.7); }],
    ...stars.slice(0, nStars).map((s, i): [number, () => void] => [5.1 + i * 0.35, () => { s.visible = true; s.userData.t = 0; dir.sfx('star_shimmer', { volume: 0.4 + i * 0.1 }); const p = s.position; set.fx.burst('stars', p.x, p.y, p.z, 4); }]),
    [6.3, () => { pip.play('hop'); pip.lookAt = set.camera.position.clone(); dir.sfx('pet_happy', { volume: 0.5 }); }],
  ];
  if (o.caption) evs.push([0.2, () => dir.caption(o.caption!)]);
  const right = new THREE.Vector3();
  return {
    dur: 7.3,
    events: evs,
    card: () => o.card ?? null,
    frame(t, dt) {
      clock += dt;
      // the sun comes up: the light sweeps from the wall across the floor to the nest
      const k = EASE.inOut(span(t, 0, 3.0));
      set.aimShaft(V(lerp(-1.5, P.x - 0.05, k), 0, lerp(-0.7, P.z + 0.1, k)));
      set.sun.intensity = sun0 * EASE.inOut(span(t, 0.2, 2.6));
      shaftU.uK.value = EASE.inOut(span(t, 0.1, 2.2));
      set.hemi.intensity = lerp(hemi0 * 0.4, hemi0, EASE.inOut(span(t, 0.3, 3.2)));
      set.look.exposure = lerp(0.82, 1.0, EASE.inOut(span(t, 0, 3)));
      squash(pip.node, baseScale, pipS.step(dt) * 0.02 + (t > 3.5 && t < 5 ? Math.sin(span(t, 3.5, 4.8) * Math.PI) * 0.06 : 0));
      // the owl hops out of the nest onto the rug in front of it when it wakes
      if (t > 4.4) { const h = span(t, 4.4, 4.9); pip.node.position.set(P.x + 0.08 * h, sit * (1 - h) + Math.sin(h * Math.PI) * 0.12, P.z + 0.24 * h); }
      // the plaque springs up
      stand.scale.setScalar(Math.max(0.001, EASE.spring(span(t, 4.4, 5.3))));
      right.set(1, 0, 0).applyAxisAngle(Y(1).normalize(), stand.rotation.y);
      stars.forEach((s, i) => {
        const a = (i - (nStars - 1) / 2) * 0.15;
        s.position.copy(top).addScaledVector(right, a).add(Y(Math.sin(clock * 2 + i) * 0.01 + (i === 1 && nStars === 3 ? 0.04 : 0)));
        if (s.visible) { s.userData.t = (s.userData.t as number) + dt; s.scale.setScalar(Math.max(0.001, EASE.spring(Math.min(1, (s.userData.t as number) / 0.5)))); s.rotation.y = stand.rotation.y + Math.sin(clock * 1.5 + i) * 0.4; }
      });
      film(set, dir, shotAt(S, t), clock);
      focusOn(set, t < 4.4 ? pipC() : PL.clone().lerp(P, 0.45).add(Y(0.35)), 0.4);
    },
  };
}

// ------------------------------------------------------------------ level up

export async function levelScene(set: CineSet, dir: Director, o: SceneOpts): Promise<CineScript> {
  const pip = set.pip!;
  const ph = owlTop(pip); // the owl's height, hat and all
  const P = V(0, 0, 0.1);
  pip.node.position.copy(P);
  pip.node.rotation.y = 0;
  pip.setMood('curious', 2);
  const baseScale = pip.node.scale.x;
  const gold = 0xffc860;
  const rune = runeRing(0.62, gold), rune2 = runeRing(0.36, 0xfff0c0);
  rune.position.set(P.x, 0.014, P.z); rune2.position.set(P.x, 0.016, P.z);
  set.scene.add(rune, rune2);
  const beam = lightPillar(2.7, 0.42, 0.26, 0xffe2a0);
  beam.rotation.x = 0; // from the ceiling down
  beam.position.set(P.x, 2.7, P.z);
  setPillar(beam, 0);
  set.scene.add(beam);
  const med = await medallion(o.level ?? 2);
  const M0 = V(P.x, PIP_H + 0.42, P.z + 0.05);
  med.position.copy(M0);
  med.scale.setScalar(0.001);
  set.scene.add(med);
  const back = glowCard(gold, 1.0);
  set.scene.add(back);
  const ring = shockRing(gold, 1.4);
  ring.mesh.position.set(P.x, 0.02, P.z);
  set.scene.add(ring.mesh);
  set.glow.color.setHex(gold);
  set.glow.distance = 3;
  set.glow.position.set(P.x + 0.2, 1.0, P.z + 0.6);
  set.key.target.position.copy(P);
  const hemi0 = set.hemi.intensity, key0 = set.key.intensity, sun0 = set.sun.intensity, shaft0 = (set.shaft!.material as THREE.ShaderMaterial).uniforms.uK.value as number;
  const pipS = new Ring();
  let clock = 0, swT = 0;
  const lift = (t: number) => (t < 1.6 ? 0 : t < 2.7 ? EASE.inOut(span(t, 1.6, 2.6)) * 0.2 : 0.2 * (1 - EASE.inOut(span(t, 3.2, 3.8))));
  let now = 0;
  const S: Shot[] = [
    { t: 0, dur: 1.6, a: () => frameOn(P.clone().add(Y(0.2)), 0.72, 0.05, 0.62, { fill: 0.78 }), b: () => frameOn(P.clone().add(Y(0.22)), 0.7, -0.05, 0.5, { fill: 0.82 }) },
    { t: 1.6, dur: 1.1, a: () => frameOn(P.clone().add(Y(0.3 + lift(now))), 0.46, 0.38, 0.0, { fill: 0.72, fov: 36 }), b: () => frameOn(P.clone().add(Y(0.3 + lift(now))), 0.46, 0.02, 0.06, { fill: 0.74, fov: 36 }) },
    { t: 2.7, dur: 2.9, a: () => frameAll([...body(P, ph, OWL_R), M0.clone().add(Y(0.28)), M0.clone().add(V(0.28, 0, 0)), M0.clone().add(V(-0.28, 0, 0))], 0.06, 0, 0.12, { fill: 0.76, card: true }), b: () => frameAll([...body(P, ph, OWL_R), M0.clone().add(Y(0.28)), M0.clone().add(V(0.28, 0, 0)), M0.clone().add(V(-0.28, 0, 0))], 0.06, 0, 0.1, { fill: 0.82, card: true }) },
  ];
  const evs: [number, () => void][] = [
    [0.1, () => { dir.sfx('tp_shimmer', { volume: 0.5 }); }],
    [0.8, () => { dir.sfx('chime_sweep', { volume: 0.4 }); pip.setMood('surprised', 1.5); }],
    [1.6, () => { dir.sfx('whoosh', { volume: 0.5 }); pip.setMood('excited', 3); }],
    [2.7, () => {
      dir.sfx('reward_levelup', { volume: 0.75 }); dir.flash('#ffe6a0', 0.7); dir.shake(0.5);
      ring.k(0.001);
      const p = M0.clone();
      sparkRing(set, p, gold, 44, 1.2); confetti(set, p, 36); set.fx.burst('stars', p.x, p.y, p.z, 10);
    }],
    [3.8, () => { pipS.kick(-9); dir.sfx('pet_land', { volume: 0.5 }); set.fx.burst('dust', P.x, 0.02, P.z, 6); }],
    [4.1, () => { pip.play('hop'); pip.setMood('joy', 3); dir.sfx('pet_happy', { volume: 0.55 }); const h = pip.headWorld; set.fx.burst('hearts', h.x, h.y + 0.05, h.z, 3); }],
    [4.9, () => { pip.play('nod'); }],
  ];
  return {
    dur: 5.6,
    events: evs,
    card: () => o.card ?? null,
    frame(t, dt) {
      clock += dt; now = t;
      // the room goes dark and the runes draw in, then the light comes back warm
      const dark = EASE.inOut(span(t, 0, 1.2)) * (1 - 0.75 * EASE.inOut(span(t, 3.4, 5)));
      set.hemi.intensity = lerp(hemi0, hemi0 * 0.3, dark);
      set.key.intensity = lerp(key0, key0 * 0.4, dark);
      set.sun.intensity = lerp(sun0, sun0 * 0.25, dark);
      (set.shaft!.material as THREE.ShaderMaterial).uniforms.uK.value = lerp(shaft0, 0.08, dark);
      set.look.exposure = lerp(1.0, 0.94, dark);
      const rk = EASE.out(span(t, 0.2, 1.4));
      (rune.material as THREE.MeshBasicMaterial).opacity = rk * (0.75 + Math.sin(clock * 4) * 0.1) * (1 - span(t, 4.4, 5.6) * 0.5);
      (rune2.material as THREE.MeshBasicMaterial).opacity = EASE.out(span(t, 0.6, 1.6)) * 0.7 * (1 - span(t, 4.4, 5.6) * 0.5);
      rune.rotation.z = clock * 0.4; rune2.rotation.z = -clock * 0.7;
      rune.scale.setScalar(0.6 + rk * 0.4);
      setPillar(beam, EASE.out(span(t, 1.3, 1.8)) * (1 - span(t, 3.6, 4.8) * 0.85) * 0.8);
      const flare = t > 2.7 ? Math.max(0, 1 - (t - 2.7) / 0.9) : 0;
      set.glow.intensity = span(t, 1.4, 2.0) * 1.2 * (1 - span(t, 4.5, 5.6) * 0.5) + flare * 3;
      set.look.bloom = 0.5 + span(t, 1.4, 2.7) * 0.25 * (1 - span(t, 3.6, 5) * 0.7) + flare * 0.25;
      // the owl floats up in the beam, spins once and comes down
      const n = pip.node;
      n.position.set(P.x, lift(t) + Math.sin(clock * 3) * 0.01 * (t > 1.6 && t < 3.8 ? 1 : 0), P.z);
      n.rotation.y = EASE.inOut(span(t, 1.8, 2.75)) * Math.PI * 2;
      squash(n, baseScale, pipS.step(dt) * 0.02 + (t > 1.6 && t < 2.0 ? Math.sin(span(t, 1.6, 2.0) * Math.PI) * 0.08 : 0));
      if (t > 1.0 && t < 3.8 && (swT -= dt) <= 0) { swT = 0.06; swirl(set, P.clone(), gold, 3, 0.4); }
      // the medallion
      const mk = EASE.spring(span(t, 2.7, 3.5));
      med.scale.setScalar(Math.max(0.001, mk));
      med.position.copy(M0).add(Y(Math.sin(clock * 1.6) * 0.015));
      med.rotation.y = t < 3.6 ? (1 - span(t, 2.7, 3.6)) * Math.PI * 4 : Math.sin(clock * 0.9) * 0.3;
      haloBehind(set, back, med.position, 0.2);
      (back.material as THREE.SpriteMaterial).opacity = mk * 0.3 + flare * 0.2;
      ring.k(t >= 2.7 ? Math.min(1, (t - 2.7) / 1.0) : 0);
      film(set, dir, shotAt(S, t), clock);
      focusOn(set, t < 2.7 ? P.clone().add(Y(0.3 + lift(t))) : V(P.x, 0.6, P.z), 0.5);
    },
  };
}

// ------------------------------------------------------------------ quest

export async function questScene(set: CineSet, dir: Director, o: SceneOpts): Promise<CineScript> {
  const pip = set.pip!;
  const ph = owlTop(pip); // the owl's height, hat and all
  const P = V(0.4, 0, -0.04);
  pip.node.position.copy(P);
  pip.node.rotation.y = yawTo(P, V(-0.2, 0, 1.2));
  pip.setMood('curious', 2);
  const baseScale = pip.node.scale.x;
  const sc = await questScroll(o.title ?? 'Quest', o.line1 ?? '');
  const SC = V(-0.12, 1.02, 0.18);
  sc.group.position.copy(SC);
  sc.group.rotation.y = 0.1;
  sc.unroll(0.02);
  set.scene.add(sc.group);
  pip.lookAt = SC.clone().add(Y(-0.3));
  const rewards: { h: THREE.Group; m: RevealModel; at: THREE.Vector3 }[] = [];
  const list = [o.reward, ...(o.extra ?? [])].filter(Boolean) as Reveal[];
  const spread = list.length;
  for (let i = 0; i < list.length; i++) {
    const m = await revealModel(list[i], spread > 1 ? 0.4 : 0.48);
    const at = V(-0.14 + (i - (spread - 1) / 2) * 0.4, 0, 0.32 + (i % 2) * 0.06);
    const h = addReward(set, m, at);
    rewards.push({ h, m, at });
  }
  const gold = 0xffd27a;
  set.glow.color.setHex(gold);
  set.glow.distance = 3;
  set.glow.position.set(-0.1, 0.8, 0.8);
  set.key.target.position.set(-0.1, 0.3, 0.2);
  const pipS = new Ring();
  const ring = shockRing(gold, 1.0);
  ring.mesh.position.set(-0.12, 0.02, 0.36);
  set.scene.add(ring.mesh);
  let clock = 0;
  const seal = () => sc.group.localToWorld(sc.sealAt.clone());
  const pts = () => [...rewards.flatMap((r) => body(r.at, r.m.height, r.m.radius)), ...body(P, ph, OWL_R)];
  const S: Shot[] = [
    { t: 0, dur: 1.5, a: () => frameOn(SC.clone().add(Y(-0.38)), 0.48, -0.02, 0.04, { fill: 0.76 }), b: () => frameOn(SC.clone().add(Y(-0.38)), 0.48, -0.1, 0.04, { fill: 0.82 }) },
    { t: 1.5, dur: 0.95, a: () => frameOn(SC.clone().add(Y(-0.5)), 0.3, 0.3, 0.08, { fill: 0.8 }), b: () => frameOn(SC.clone().add(Y(-0.52)), 0.3, 0.24, 0.08, { fill: 0.84 }) },
    { t: 2.45, dur: 3.2, a: () => frameAll(pts(), 0.08, 0.14, 0.3, { fill: 0.78, card: true }), b: () => frameAll(pts(), 0.08, 0.06, 0.26, { fill: 0.82, card: true }) },
  ];
  const evs: [number, () => void][] = [
    [0.2, () => { dir.sfx('paper_rustle', { volume: 0.55 }); }],
    [0.45, () => { dir.sfx('page_turn', { volume: 0.45 }); }],
    [1.4, () => { sc.seal.visible = true; dir.sfx('whoosh_soft', { volume: 0.4 }); }],
    [1.75, () => { dir.sfx('stamp', { volume: 0.75 }); dir.shake(0.4); const p = seal(); sparkRing(set, p.clone().add(V(0, 0, 0.04)), 0xffd0a0, 10, 0.35); pip.react('surprised', undefined, 0.8); }],
    [2.45, () => {
      dir.sfx('reward_quest', { volume: 0.7 }); dir.sfx('pop_sparkle', { volume: 0.5 }); dir.flash('#ffe6b0', 0.5);
      ring.k(0.001);
      for (const r of rewards) { const q = r.at.clone().add(Y(0.2)); sparkRing(set, q, gold, 14, 0.7); }
      const c = rewards[0]?.at ?? V(-0.12, 0, 0.34);
      set.fx.burst('stars', c.x, 0.5, c.z, 8);
      if (list.some((x) => x.kind === 'coins')) { set.fx.burst('coins', c.x, 0.3, c.z, 10); dir.sfx('coins_pour', { volume: 0.5 }); }
    }],
    [3.1, () => { pip.lookAt = rewards[0]?.at.clone().add(Y(0.2)) ?? null; pip.play('hop'); pip.setMood('joy', 3); dir.sfx('pet_happy', { volume: 0.5 }); const h = pip.headWorld; set.fx.burst('hearts', h.x, h.y, h.z, 3); }],
    [3.9, () => { pip.play('ruffle'); }],
  ];
  if (o.caption) evs.push([0.2, () => dir.caption(o.caption!)]);
  return {
    dur: 5.6,
    events: evs,
    card: () => o.card ?? null,
    frame(t, dt) {
      clock += dt;
      sc.unroll(EASE.out(span(t, 0.2, 1.2)));
      sc.group.position.y = SC.y + Math.sin(clock * 1.4) * 0.01 + EASE.in(span(t, 2.15, 2.5)) * 0.3;
      // the seal drops, squashes as it stamps
      const sk = span(t, 1.4, 1.75);
      sc.seal.position.copy(sc.sealAt).add(V(0, 0, (1 - EASE.in(sk)) * 0.3));
      const sq = t > 1.75 ? Math.max(0, 1 - (t - 1.75) * 5) : 0;
      sc.seal.scale.set(1 + sq * 0.25, 1 + sq * 0.25, 1 - sq * 0.5);
      // the scroll rolls up and vanishes in sparkles
      const gone = span(t, 2.15, 2.5);
      sc.group.scale.setScalar(Math.max(0.001, 1 - EASE.in(gone)));
      sc.group.visible = gone < 1;
      if (t > 2.15 && t < 2.5) set.fx.emit({ x: SC.x + (Math.random() - 0.5) * 0.5, y: sc.group.position.y - Math.random() * 0.5, z: SC.z, vy: 0.4, life: 0.8, frame: SPR.spark1, frames: 3, fps: 10, color: gold, size: 0.025, add: true, fadeOut: 0.4 });
      ring.k(t >= 2.45 ? Math.min(1, (t - 2.45) / 0.9) : 0);
      rewards.forEach((r, i) => {
        const k = span(t, 2.45 + i * 0.12, 3.25 + i * 0.12);
        r.h.scale.setScalar(Math.max(0.001, EASE.spring(k)));
        r.h.position.copy(r.at).add(Y(Math.sin(k * Math.PI) * 0.22));
        r.h.rotation.y = (1 - EASE.out(k)) * 6 + Math.sin(clock * 0.8 + i) * 0.25;
        glowUp(r.m.obj, gold, Math.max(0, 1 - span(t, 2.6, 3.8)) * 0.35);
      });
      const flare = t > 2.45 ? Math.max(0, 1 - (t - 2.45) / 0.9) : 0;
      set.glow.intensity = flare * 3 + (t > 2.45 ? 0.8 : 0);
      set.look.bloom = 0.5 + flare * 0.3;
      squash(pip.node, baseScale, pipS.step(dt) * 0.02);
      film(set, dir, shotAt(S, t), clock);
      focusOn(set, t < 2.45 ? (t < 1.5 ? SC.clone().add(Y(-0.38)) : seal()) : V(0.1, 0.25, 0.2), 0.45);
    },
  };
}

// ------------------------------------------------------------------ buy (Barnaby's workshop)

export async function buyScene(set: CineSet, dir: Director, o: SceneOpts): Promise<CineScript> {
  const pip = set.pip!, bv = set.beaver!;
  const ph = owlTop(pip); // the owl's height, hat and all
  const bn = bv.node;
  bn.updateMatrixWorld(true);
  const benchAt = (x: number, z: number) => bn.localToWorld(V(x, 0.5, z));
  // the owl perches on the end of the bench
  const P = benchAt(0.5, 0.36);
  pip.node.position.copy(P);
  pip.node.rotation.y = yawTo(P, V(-0.3, P.y, 2));
  pip.setMood('excited', 3);
  const baseScale = pip.node.scale.x;
  const B = benchAt(-0.24, 0.38);
  const box = giftBox(0.28, 'kraft');
  box.group.position.copy(B);
  box.group.rotation.y = 0.1;
  set.scene.add(box.group);
  const r = await revealModel(o.reward ?? { kind: 'sack', id: 'acorns' }, 0.66);
  const rise = r.height;
  const item = addReward(set, r, B.clone());
  item.visible = false;
  const col = 0xffd890;
  const pillar = lightPillar(1.6, 0.09, 0.3, col);
  pillar.position.copy(B).add(Y(0.03));
  setPillar(pillar, 0);
  set.scene.add(pillar);
  const back = glowCard(col, 0.7);
  set.scene.add(back);
  const lid0 = box.lid.position.clone(), LH = box.size * 0.2;
  set.glow.color.setHex(col);
  set.glow.distance = 3;
  set.key.position.set(0.8, 3, 2.4);
  set.key.target.position.copy(B);
  bv.lookAt = V(0, 1.2, 2.5);
  const pipS = new Ring();
  let clock = 0, lidT = -1, openK = 0, spin = 0, glT = 0, landed = false;
  const hover = B.clone().add(Y(0.34));
  const D = benchAt(0.05, 0.86).setY(0.01); // where the thing ends up: on the floor in front of the bench, big and clear
  const head = () => bv.headWorld();
  const lv = V(-0.5, 1.1, 0.15), g = 4.6;
  const lidLand = (lv.y + Math.sqrt(lv.y * lv.y + 2 * g * (lid0.y - LH / 2))) / g;
  const S: Shot[] = [
    { t: 0, dur: 1.5, a: () => frameAll([head(), B, P, P.clone().add(Y(ph)), benchAt(-0.6, 0.3)], 0.2, 0.14, 0.14, { fill: 0.74 }), b: () => frameAll([head(), B, P, P.clone().add(Y(ph)), benchAt(-0.6, 0.3)], 0.2, 0.08, 0.12, { fill: 0.8 }) },
    { t: 1.5, dur: 1.5, a: () => frameOn(B.clone().add(Y(0.26)), 0.34, -0.18, 0.16, { fill: 0.78 }), b: () => frameOn(B.clone().add(Y(0.3)), 0.36, -0.1, 0.14, { fill: 0.78 }) },
    { t: 3.0, dur: 1.3, a: () => frameAll([...body(D, rise, r.radius), ...body(P, ph, OWL_R)], 0.08, 0.32, 0.14, { fill: 0.78 }), b: () => frameAll([...body(D, rise, r.radius), ...body(P, ph, OWL_R)], 0.08, 0.24, 0.14, { fill: 0.8 }) },
    { t: 4.3, dur: 2.0, a: () => frameAll([head(), B, ...body(D, rise, r.radius), ...body(P, ph, OWL_R)], 0.08, 0.1, 0.12, { fill: 0.78, card: true }), b: () => frameAll([head(), B, ...body(D, rise, r.radius), ...body(P, ph, OWL_R)], 0.08, 0.04, 0.12, { fill: 0.82, card: true }) },
  ];
  const evs: [number, () => void][] = [
    [0.1, () => { bv.play('wave'); dir.sfx('shop_bell', { volume: 0.45 }); }],
    [1.2, () => { bv.play('present'); bv.lookAt = B.clone(); dir.sfx('wood_knock', { volume: 0.4 }); }],
    [1.9, () => {
      lidT = 0; dir.sfx('box_open', { volume: 0.65 }); dir.sfx('pop_sparkle', { volume: 0.5 }); dir.flash('#ffe6b0', 0.45); dir.shake(0.3);
      item.visible = true; const p = B.clone().add(Y(0.25)); sparkRing(set, p, col, 26, 0.9); confetti(set, p, 22);
      pip.react('surprised', 'bang', 1);
    }],
    [2.3, () => dir.sfx(REVEAL_SFX.rare, { volume: 0.55 })],
    [3.0, () => { dir.sfx('whoosh_soft', { volume: 0.5 }); bv.lookAt = P.clone(); pip.lookAt = hover.clone(); }],
    [3.75, () => { landed = true; dir.sfx('place_wood', { volume: 0.5 }); set.fx.burst('dust', D.x, 0.02, D.z, 4); }],
    [3.9, () => { pip.lookAt = D.clone().add(Y(rise * 0.5)); pip.play('hop'); pip.setMood('joy', 3); dir.sfx('pet_happy', { volume: 0.55 }); const h = pip.headWorld; set.fx.burst('hearts', h.x, h.y, h.z, 3); }],
    [4.4, () => { bv.play('hop'); bv.lookAt = V(0, 1.2, 2.5); const h = bv.headWorld(); set.fx.burst('hearts', h.x, h.y + 0.1, h.z, 3); dir.sfx('till', { volume: 0.4 }); }],
  ];
  if (o.caption) evs.push([0.2, () => dir.caption(o.caption!)]);
  return {
    dur: 6.2,
    events: evs,
    card: () => o.card ?? null,
    frame(t, dt) {
      clock += dt;
      if (lidT >= 0) {
        lidT += dt;
        const lt = Math.min(lidT, lidLand), k = lt / lidLand;
        // off the back of the bench? no: it lands on the bench top beside the box
        box.lid.position.set(lid0.x + lv.x * lt, Math.max(LH / 2, lid0.y + lv.y * lt - 0.5 * g * lt * lt), lid0.z + lv.z * lt);
        box.lid.rotation.set(0, k * 1.4, k * Math.PI * 2);
        box.bow.visible = lidT < 0.25;
        openK = Math.min(1, openK + dt * 2.4);
        box.open(EASE.back(openK));
      }
      if (t >= 1.9) {
        const up = EASE.out(span(t, 1.9, 2.8));
        const over = EASE.inOut(span(t, 3.0, 3.75));
        const a = B.clone().lerp(hover, up);
        const pos = a.lerp(D, over).add(Y(Math.sin(over * Math.PI) * 0.18 + Math.sin(clock * 1.8) * 0.008 * (1 - over)));
        item.position.copy(pos);
        const sq = landed ? Math.exp(-(t - 3.75) * 7) * Math.sin((t - 3.75) * 24) * 0.1 : 0;
        const sc = Math.max(0.001, EASE.spring(span(t, 1.95, 2.8)) * lerp(0.5, 1, over));
        item.scale.set(sc * (1 - sq * 0.45), sc * (1 + sq), sc * (1 - sq * 0.45));
        spin += (t < 3 ? 8 * (1 - up) + 1 : landed ? 0.3 : 1) * dt;
        item.rotation.y = spin;
        const flare = Math.max(0, 1 - (t - 1.9) / 0.8);
        const hold = span(t, 1.9, 2.05) * (1 - span(t, 3.0, 4.2) * 0.7);
        setPillar(pillar, hold * 0.6 * (1 - over));
        set.glow.position.copy(item.position).add(V(0.1, rise + 0.25, 0.4));
        set.glow.intensity = flare * 2.5 + hold * 1.4;
        set.look.bloom = 0.5 + flare * 0.3;
        haloBehind(set, back, item.position.clone().add(Y(rise * 0.5)), 0.25);
        (back.material as THREE.SpriteMaterial).opacity = hold * 0.3;
        glowUp(r.obj, col, Math.max(0, 1 - span(t, 2.1, 3.3)) * 0.3);
        if ((glT -= dt) <= 0 && over > 0 && over < 1) { glT = 0.04; glint(set, item.position.clone().add(Y(rise * 0.4)), col, 0.15); }
      }
      squash(pip.node, baseScale, pipS.step(dt) * 0.02);
      film(set, dir, shotAt(S, t), clock);
      focusOn(set, t < 1.5 ? head().lerp(P, 0.5) : t < 3.0 ? item.position.clone().add(Y(0.15)) : t < 4.3 ? D.clone().lerp(P, 0.5).add(Y(0.2)) : B.clone().lerp(P, 0.5).add(Y(0.2)), 0.4);
    },
  };
}

// ------------------------------------------------------------------ unlock

export async function unlockScene(set: CineSet, dir: Director, o: SceneOpts): Promise<CineScript> {
  const pip = set.pip!;
  const ph = owlTop(pip); // the owl's height, hat and all
  const wear = !!o.newLook;
  const P = wear ? V(0, 0, 0.12) : V(0.44, 0, 0.1);
  pip.node.position.copy(P);
  const F = V(-0.28, 0, 0.12);
  pip.node.rotation.y = wear ? 0 : yawTo(P, V(-0.3, 0, 1.4));
  const baseScale = pip.node.scale.x;
  const col = 0xffe0a0;
  const beam = lightPillar(2.7, 0.4, 0.28, col);
  beam.rotation.x = 0;
  beam.position.set(wear ? P.x : F.x, 2.7, wear ? P.z : F.z);
  setPillar(beam, 0);
  set.scene.add(beam);
  const ring = shockRing(col, 1.1);
  ring.mesh.position.set(beam.position.x, 0.02, beam.position.z);
  set.scene.add(ring.mesh);
  let m: RevealModel | null = null, holder: THREE.Group | null = null;
  if (!wear && o.reward) { m = await revealModel(o.reward, 0.56); holder = addReward(set, m, F.clone()); holder.visible = false; holder.scale.setScalar(1); }
  const fh = m?.height ?? 0.5, fr = m?.radius ?? 0.25;
  set.glow.color.setHex(col);
  set.glow.distance = 3;
  set.glow.position.set(beam.position.x + 0.2, 0.9, beam.position.z + 0.5);
  set.key.target.position.copy(wear ? P : F);
  pip.lookAt = wear ? null : F.clone().add(Y(0.3));
  const pipS = new Ring();
  const hemi0 = set.hemi.intensity;
  let clock = 0, swT = 0, landed = false, top = owlTop(pip);
  const pipBox = () => body(P, top, OWL_R + 0.04);
  const S: Shot[] = wear ? [
    { t: 0, dur: 1.7, a: () => frameAll(pipBox(), 0.08, 0.32, 0.14, { fill: 0.72 }), b: () => frameAll(pipBox(), 0.08, 0.14, 0.12, { fill: 0.78 }) },
    { t: 1.7, dur: 3.6, a: () => frameAll(pipBox(), 0.08, -0.12, 0.1, { fill: 0.84, card: true }), b: () => frameAll(pipBox(), 0.08, -0.42, 0.12, { fill: 0.88, card: true }) },
  ] : [
    { t: 0, dur: 1.4, a: () => frameAll([...body(F, fh, fr), ...body(P, ph, OWL_R)], 0.08, 0.1, 0.34, { fill: 0.74 }), b: () => frameAll([...body(F, fh, fr), ...body(P, ph, OWL_R)], 0.08, 0.06, 0.3, { fill: 0.8 }) },
    { t: 1.4, dur: 1.0, a: () => frameOn(F.clone().add(Y(fh * 0.5)), fh * 0.6 + 0.1, -0.12, 0.08, { fill: 0.76 }), b: () => frameOn(F.clone().add(Y(fh * 0.5)), fh * 0.6 + 0.1, -0.06, 0.08, { fill: 0.78 }) },
    { t: 2.4, dur: 2.9, a: () => frameAll([...body(F, fh, fr), ...body(P, ph, OWL_R)], 0.08, 0.14, 0.2, { fill: 0.8, card: true }), b: () => frameAll([...body(F, fh, fr), ...body(P, ph, OWL_R)], 0.08, 0.06, 0.18, { fill: 0.84, card: true }) },
  ];
  const evs: [number, () => void][] = wear ? [
    [0.2, () => { dir.sfx('tp_shimmer', { volume: 0.5 }); pip.setMood('curious', 2); }],
    [1.6, () => {
      dir.flash('#fff2d0', 0.75); dir.sfx('reward_unlock', { volume: 0.7 }); dir.sfx('pop_sparkle', { volume: 0.5 }); dir.shake(0.3);
      if (o.newLook) pip.rebuild(o.newLook);
      void pip.ready.then(() => { pip.node.traverse((n) => { const mm = n as THREE.Mesh; if (mm.isMesh) mm.castShadow = true; }); top = owlTop(pip); });
      ring.k(0.001); sparkRing(set, P.clone().add(Y(0.3)), col, 36, 0.9); confetti(set, P.clone().add(Y(0.4)), 24);
    }],
    [2.2, () => { pip.play('ruffle'); pip.setMood('proud', 3); dir.sfx('pet_happy', { volume: 0.5 }); }],
    [3.5, () => { pip.play('hop'); pip.setMood('joy', 2); }],
    [4.3, () => { pip.play('nod'); }],
  ] : [
    [0.2, () => dir.sfx('tp_shimmer', { volume: 0.45 })],
    [1.4, () => { if (holder) holder.visible = true; dir.sfx('whoosh', { volume: 0.5 }); }],
    [1.85, () => { landed = true; dir.sfx('place_land', { volume: 0.6 }); dir.sfx('place_wood', { volume: 0.5 }); dir.shake(0.35); set.fx.burst('dust', F.x, 0.02, F.z, 8); set.fx.burst('puffs', F.x, 0.1, F.z, 5); ring.k(0.001); sparkRing(set, F.clone().add(Y(0.2)), col, 22, 0.7); }],
    [2.4, () => { pip.play('hop'); pip.setMood('joy', 3); dir.sfx('reward_unlock', { volume: 0.55 }); }],
    [3.4, () => { pip.play('ruffle'); const h = pip.headWorld; set.fx.burst('hearts', h.x, h.y, h.z, 3); }],
  ];
  if (o.caption) evs.push([0.2, () => dir.caption(o.caption!)]);
  return {
    dur: 5.3,
    events: evs,
    card: () => o.card ?? null,
    frame(t, dt) {
      clock += dt;
      const bk = wear ? EASE.out(span(t, 0.1, 0.6)) * (1 - span(t, 2.0, 3.4) * 0.9) : EASE.out(span(t, 0.2, 0.8)) * (1 - span(t, 2.0, 3.4) * 0.9);
      setPillar(beam, bk * 0.75);
      set.hemi.intensity = lerp(hemi0, hemi0 * 0.55, bk);
      const flare = wear && t > 1.6 ? Math.max(0, 1 - (t - 1.6) / 0.8) : 0;
      set.glow.intensity = bk * 1.4 + flare * 2.5;
      set.look.bloom = 0.5 + bk * 0.15 + flare * 0.25;
      ring.k(t > (wear ? 1.6 : 1.85) ? Math.min(1, (t - (wear ? 1.6 : 1.85)) / 0.9) : 0);
      if (wear) {
        // the owl spins in a whirl of light; the new look arrives at the peak
        if (t < 1.9 && (swT -= dt) <= 0) { swT = 0.05; swirl(set, P.clone(), col, 3, 0.32); }
        pip.node.rotation.y = EASE.inOut(span(t, 0.6, 1.7)) * Math.PI * 4;
        pip.node.position.y = Math.sin(span(t, 0.6, 1.8) * Math.PI) * 0.1;
        squash(pip.node, baseScale, pipS.step(dt) * 0.02 + Math.sin(span(t, 1.55, 2.0) * Math.PI) * 0.08);
        if (t > 1.6 && t < 1.65) pipS.kick(-7);
      } else if (holder) {
        // the furniture drops into its place and squashes on landing
        const k = span(t, 1.4, 1.85);
        holder.position.set(F.x, (1 - EASE.in(k)) * 1.6, F.z);
        const sq = landed ? Math.max(0, 1 - (t - 1.85) * 4) * Math.sin((t - 1.85) * 22) * 0.1 : (k > 0 ? 0.08 : 0);
        squash(holder, 1, sq);
        holder.rotation.y = 0.4 + (1 - EASE.out(k)) * 2;
        if (m) glowUp(m.obj, col, Math.max(0, 1 - span(t, 1.9, 3.2)) * 0.3);
        squash(pip.node, baseScale, pipS.step(dt) * 0.02);
      }
      film(set, dir, shotAt(S, t), clock);
      focusOn(set, wear ? P.clone().add(Y(top * 0.55)) : F.clone().lerp(P, 0.4).add(Y(0.3)), 0.5);
    },
  };
}
