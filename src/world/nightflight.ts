// [flight27] The bedtime flight, from the very top of the tree house. Your owl, its trail backpack on, stands on a
// gnarled lookout branch that rises out of the top of the oak's crown, under the stars and the moon, while the player
// chooses how to fly. Then it ruffles, looks out toward the moon, opens its wings, crouches and pushes off: a dip on
// spread wings, then a climb with full wingbeats. The camera starts close on it up there (a slow orbit, the woods
// soft and far below), swings round behind its shoulder as it looks out, and is pulled out into a soaring follow shot.
//   - "Just fly": out toward the moon over the endless woods with a gentle S-bend; then the camera lets it go and your
//     owl flies on, climbing, toward the moon (onAway), and the night screen takes over.
//   - "Breathe with your owl": it spirals out into a wide, slow circle round the tree house, rising with full
//     wingbeats on each in-breath and gliding on each out-breath; the camera rides on the inside of the turn, so it
//     always looks out over the forest, never back at the clearing.
// Your owl banks INTO every turn (flightpath.ts bankFor). The woods are dressed for the flight (vista.ts setFlight:
// trees where the home views keep their meadow, the far floor in shade; nightmist.ts: moonlit mist in the hollows;
// a misty horizon), so no camera angle finds bare ground. Drives the camera through scene.director and your owl
// through scene.owl, like the cinematics; stop() hands everything back.
import * as THREE from 'three';
import type { OwlLook } from '../owl/model.ts';
import type { CamShot, Scene } from './scene.ts';
import { HOUSE } from './layout.ts';
import { outerY } from './terrain.ts';
import { SPR } from './fx.ts';
import { houseMat } from './house/kit.ts';
import { NightMist } from './nightmist.ts';
import { bankFor, FLY, flightRoute, flightSpeed, LAUNCH, launchLift, type FlightMode, type Route, type RoutePoint } from './flightpath.ts';

export type { FlightMode };

export interface NightFlight {
  /** 0..1 lung fullness (the breathing flight) */
  setBreath(lung: number): void;
  /** your owl's head on screen (CSS px) */
  owlScreen(): { x: number; y: number };
  /** take off from the top of the tree house (until then your owl waits on its perch) */
  launch(mode: FlightMode): void;
  /** seconds since launch(), -1 while perched */
  since(): number;
  /** "Just fly": called once, when your owl has flown off toward the moon */
  onAway: (() => void) | null;
  stop(): void;
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const sm = THREE.MathUtils.smoothstep;
const UP = V(0, 1, 0);

/** where your owl stands on the lookout branch, on the very top of the oak's crown (world) */
export const PERCH = { x: HOUSE.x + 0.9, y: 32.1, z: HOUSE.z - 0.8 };
/** the moon for the flight: low over the far hills, where the follow shot and the last shot can hold it */
const MOON = V(-0.55, 0.17, -0.72).normalize();
/** your owl sets out toward the moon */
const HEADING = Math.atan2(MOON.x, MOON.z);
/** the moonlight for the flight: high on your owl's front-left, so its face is lit on the perch and the woods are
 * lit from the chase camera's side (the scene's usual night light comes from in front of the house) */
const KEY = V(Math.sin(HEADING + 0.85) * 0.66, 0.75, Math.cos(HEADING + 0.85) * 0.66).normalize();

let mist: NightMist | null = null;

/** A tapered, slightly gnarled branch along a curve, for the oak's bark material (uv in its 8-blocks-a-unit scale). */
function branch(pts: THREE.Vector3[], r0: number, r1: number, seed: number, sides = 10, segs = 36): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const fr = curve.computeFrenetFrames(segs, false);
  const len = curve.getLength();
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  const p = V(), n = V();
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    curve.getPointAt(u, p);
    const r = (r0 + (r1 - r0) * Math.pow(u, 0.8)) * (1 + 0.07 * Math.sin(u * 23 + seed));
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      n.copy(fr.normals[i]).multiplyScalar(Math.cos(a)).addScaledVector(fr.binormals[i], Math.sin(a)).normalize();
      const k = 1 + 0.09 * Math.sin(a * 3 + seed + u * 7) * Math.cos(a * 2 + seed * 0.7);
      pos.push(p.x + n.x * r * k, p.y + n.y * r * k, p.z + n.z * r * k);
      nor.push(n.x, n.y, n.z);
      uv.push((j / sides) * Math.PI * 2 * r0 / 8, (u * len) / 8);
      // bark AO in r (darker underneath), moss in g (on top, low down), lichen in b
      col.push(1.05 + 0.45 * (n.y * 0.5 + 0.5), Math.max(0, 0.25 + n.y * 0.45) * (1 - u * 0.6), 0.55);
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < sides; j++) {
    const a = i * (sides + 1) + j, b = a + sides + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  // a rounded cap at the tip
  const tip = curve.getPointAt(1), tt = curve.getTangentAt(1), ti = pos.length / 3;
  pos.push(tip.x + tt.x * r1 * 1.4, tip.y + tt.y * r1 * 1.4, tip.z + tt.z * r1 * 1.4); nor.push(tt.x, tt.y, tt.z); uv.push(0, len / 8); col.push(1.2, 0.2, 0.55);
  for (let j = 0; j < sides; j++) { const a = segs * (sides + 1) + j; idx.push(a, ti, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** A small part for the lantern: a lathe/cylinder geometry with white vertex colours (the oak's materials read them). */
function part(geo: THREE.BufferGeometry, mat: THREE.Material, at: THREE.Vector3): THREE.Mesh {
  const n = geo.getAttribute('position').count;
  geo.setAttribute('color', new THREE.Float32BufferAttribute(new Array(n * 3).fill(1), 3));
  const m = new THREE.Mesh(geo, mat);
  m.position.copy(at);
  return m;
}

/**
 * The lookout: an old limb climbing out of the top of the crown into a crooked, level perch with an upturned tip, a
 * snapped-off stub and a side twig, and a little brass lantern hanging from the tip (lit by the porch lantern's light,
 * borrowed for the flight). Returns the group and where the lantern's light sits.
 */
function buildPerch(): { group: THREE.Group; glow: THREE.Vector3 } {
  const g = new THREE.Group();
  g.name = 'flight:perch';
  const P = V(PERCH.x, PERCH.y, PERCH.z);
  const f = V(Math.sin(HEADING), 0, Math.cos(HEADING)), r = V(-f.z, 0, f.x); // your owl's forward and right
  const at = (fw: number, rt: number, up: number) => P.clone().addScaledVector(f, fw).addScaledVector(r, rt).add(V(0, up, 0));
  const R = 0.12; // the bar's radius where your owl grips it
  const bark = houseMat('bark');
  const limb = branch([at(-0.8, -0.2, -3.9), at(-0.55, -0.55, -2.4), at(-0.25, -0.95, -1.05), at(-0.04, -1.0, -0.38), at(0, -0.5, -R - 0.03), at(0, 0.25, -R), at(0.05, 0.85, -R + 0.06), at(0.12, 1.15, 0.24)], 0.32, 0.055, 1.3);
  const twig = branch([at(-0.5, -0.62, -2.1), at(-0.1, -0.3, -1.35), at(0.38, -0.02, -0.92), at(0.7, 0.05, -0.72)], 0.085, 0.022, 4.1, 8, 16);
  const stub = branch([at(-0.16, -0.95, -0.62), at(-0.36, -1.3, -0.26), at(-0.44, -1.45, -0.02)], 0.075, 0.035, 2.2, 8, 10);
  for (const geo of [limb, twig, stub]) {
    const m = new THREE.Mesh(geo, bark);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  }
  // the lantern: an iron hook and chain, a brass cap and foot, warm glass
  const brass = houseMat('brass'), iron = houseMat('iron');
  const tip = at(0.1, 1.02, 0.1), top = tip.clone().add(V(0, -0.2, 0)), c = top.clone().add(V(0, -0.2, 0));
  g.add(part(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 5).translate(0, -0.1, 0), iron, tip));
  g.add(part(new THREE.ConeGeometry(0.085, 0.075, 6).translate(0, 0.0375, 0), brass, top.clone().add(V(0, -0.075, 0))));
  g.add(part(new THREE.TorusGeometry(0.018, 0.005, 5, 10), brass, top.clone().add(V(0, 0.012, 0))));
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.054, 0.13, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.55, 0.62), toneMapped: false }));
  glass.position.copy(c);
  glass.name = 'flight:lantern-glass';
  g.add(glass);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
    g.add(part(new THREE.CylinderGeometry(0.006, 0.006, 0.14, 4), brass, c.clone().add(V(Math.sin(a) * 0.062, 0, Math.cos(a) * 0.062))));
  }
  g.add(part(new THREE.CylinderGeometry(0.07, 0.06, 0.03, 6), brass, c.clone().add(V(0, -0.08, 0))));
  return { group: g, glow: c.clone() };
}

export function startNightFlight(scene: Scene, trip: OwlLook, home: OwlLook): NightFlight {
  const owl = scene.owl, sky = scene.sky;
  const prev = { hook: scene.interceptor, still: owl.still, wingMax: owl.wingMax };
  scene.setStage(null);
  scene.setLook(trip);
  scene.setView('sleep');
  scene.blurOverride = 0.42; // up on the perch the woods melt softly away below
  sky.starBoost = 0.85;
  sky.moonOverride = { dir: MOON, size: 0.07 };
  // a clear, still night for the flight (the real weather comes back when it lands)
  scene.weather.hold = { kind: 'clear', intensity: 0, source: 'seasonal', temp: 10 };
  scene.weather.snap();
  scene.setHour(23.2);
  const relight = () => {
    if (sky.sunDir.distanceToSquared(KEY) < 1e-6) return;
    sky.sunDir.copy(KEY);
    sky.sun.position.copy(KEY).multiplyScalar(60);
    scene.vista.setSky(sky);
  };
  // the woods dressed for the flight: no bare ground anywhere, mist in the hollows, a horizon that melts into the night
  scene.vista.setFlight(true);
  relight();
  mist ??= new NightMist();
  scene.scene.add(mist.mesh);
  mist.setLight(sky.fog.color, sky.sun.color);
  scene.fogOverride = { near: 46, far: 330 };
  const perch = buildPerch();
  scene.scene.add(perch.group);
  scene.lendPorchGlow(perch.glow);

  scene.placeOwl('porch'); // out of the house (inside, it is carried by its floor)
  owl.node.visible = true;
  owl.pose = 'stand';
  owl.still = true;
  owl.wingMax = Infinity;
  owl.lookAt = null;
  owl.hold = null;
  owl.setMood('happy');

  const perchAt = V(PERCH.x, PERCH.y, PERCH.z);
  const phone = () => scene.camera.aspect < 0.8;
  const wide = () => scene.camera.aspect > 1.15;
  let t = 0, since = -1, mode: FlightMode = 'breathe', route: Route | null = null;
  let s = 0, v = 0, breath = 0, breathV = 0, roll = 0, pitchB = 0, alt = PERCH.y + 2.5, trailT = 0, awayFired = false;
  let pushed = false, ruffled = false, looked = false;
  /** "Just fly", once the camera lets go: your owl's own course into the moon, and where the camera stopped */
  let free: { yaw: number; x: number; z: number; y: number; cam: THREE.Vector3; fw: THREE.Vector3 } | null = null;
  const moonH = V(MOON.x, 0, MOON.z).normalize(), moonTan = MOON.y / Math.hypot(MOON.x, MOON.z);
  let nextLook = 2.2, lookI = 0, nextRuffle = 7;
  const rp: RoutePoint = { x: PERCH.x, z: PERCH.z, yaw: HEADING, curve: 0 }, ap: RoutePoint = { ...rp };
  const pos = perchAt.clone(), last = perchAt.clone(), vel = V();
  const far = (yaw: number, up = 0.12) => perchAt.clone().add(V(Math.sin(yaw) * 200, 200 * up, Math.cos(yaw) * 200));
  const api: NightFlight = {} as NightFlight;

  /** cruising height: well over the tree tops a little way ahead (the far woods stand on rising ground) */
  const cruiseY = (r: Route, at: number) => {
    let g = -99;
    for (const k of [0, 14, 28, 42]) { r.at(at + k, ap); g = Math.max(g, outerY(ap.x, ap.z)); }
    return Math.max(PERCH.y + 2.5, g + 26);
  };

  const perched = (dt: number) => {
    pos.copy(perchAt);
    owl.node.position.copy(pos);
    owl.node.rotation.set(0, HEADING, 0);
    // it looks about: out to the moon, over the woods to either side, now and then at you
    if ((nextLook -= dt) <= 0) {
      nextLook = 2.6 + Math.random() * 2.4;
      lookI = (lookI + 1) % 4;
      owl.lookAt = lookI === 0 ? far(HEADING) : lookI === 1 ? far(HEADING + 0.9, 0.02) : lookI === 2 ? scene.camera.position.clone() : far(HEADING - 0.8, 0.05);
    }
    if ((nextRuffle -= dt) <= 0) { nextRuffle = 9 + Math.random() * 6; owl.play('ruffle'); }
  };

  const launching = (L: number) => {
    pos.copy(perchAt);
    if (!ruffled && L >= LAUNCH.ruffle) { ruffled = true; owl.play('ruffle'); }
    if (!looked && L >= LAUNCH.look) { looked = true; owl.lookAt = far(HEADING, 0.06); owl.setMood('excited', 3); }
    // the wings open and it crouches, leaning out over the edge
    const k = sm(L, LAUNCH.spread, LAUNCH.push), c = sm(L, LAUNCH.push - 0.45, LAUNCH.push);
    owl.hold = k > 0 ? { wingL: 1.55 * k, wingR: 1.55 * k, fwd: 0.25 * k, lean: 0.18 * k + 0.2 * c, sy: -0.09 * c, pitch: 0.12 * c } : null;
    pos.y -= 0.06 * c;
    owl.node.position.copy(pos);
    owl.node.rotation.set(0, HEADING, 0);
  };

  const flying = (dt: number, u: number) => {
    if (!pushed) {
      pushed = true;
      route = flightRoute(mode, PERCH.x, PERCH.z, HEADING);
      alt = cruiseY(route, 0);
      owl.hold = null;
      owl.lookAt = null;
      owl.pose = 'fly';
      owl.wingbeat = 1;
      owl.flapRate = 1.45;
      owl.setMood(mode === 'fly' ? 'happy' : 'sleepy');
      owl.hooks.sound?.('flap');
      // leaves shaken off the crown and a downy feather or two from the push
      scene.fx.burst('leaves', PERCH.x, PERCH.y - 0.2, PERCH.z, 7);
      owl.hooks.fx?.('feather', perchAt.clone().add(V(0, 0.5, 0)), 3);
    }
    const r = route!;
    v = flightSpeed(mode, u);
    s += v * dt;
    last.copy(pos);
    if (mode === 'fly' && u > FLY.hold) {
      // the camera has let go: your owl turns a little and climbs until, from there, it flies right into the moon
      free ??= { yaw: rp.yaw, x: rp.x, z: rp.z, y: pos.y, cam: camPos.clone(), fw: V(Math.sin(rp.yaw), 0, Math.cos(rp.yaw)) };
      const gx = free.cam.x + moonH.x * 900 - free.x, gz = free.cam.z + moonH.z * 900 - free.z;
      let dy = Math.atan2(gx, gz) - free.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
      const yawRate = THREE.MathUtils.clamp(dy * 0.8, -0.3, 0.3);
      free.yaw += yawRate * dt;
      free.x += Math.sin(free.yaw) * v * dt; free.z += Math.cos(free.yaw) * v * dt;
      const hd = Math.hypot(free.x - free.cam.x, free.z - free.cam.z);
      free.y += (free.cam.y + hd * moonTan * 0.9 - free.y) * Math.min(1, dt * 0.7);
      rp.x = free.x; rp.z = free.z; rp.yaw = free.yaw; rp.curve = yawRate / Math.max(1, v);
      pos.set(free.x, free.y, free.z);
    } else {
      r.at(s, rp);
      alt += (cruiseY(r, s) - alt) * Math.min(1, dt * 0.35);
      let y = PERCH.y + launchLift(u, alt - PERCH.y);
      if (mode === 'breathe') y += breathV * 1.4 * sm(u, LAUNCH.climb, LAUNCH.climb + 4);
      pos.set(rp.x, y, rp.z);
    }
    vel.copy(pos).sub(last).divideScalar(Math.max(dt, 1e-3));
    owl.node.position.copy(pos);
    // nose up as it climbs, down in the dip; leaning into the turns
    const pTarget = THREE.MathUtils.clamp(-Math.atan2(vel.y, Math.max(0.5, Math.hypot(vel.x, vel.z))) * 0.6, -0.4, 0.35);
    pitchB += (pTarget - pitchB) * Math.min(1, dt * 3);
    roll += (bankFor(rp.curve * v, v) - roll) * Math.min(1, dt * 1.6);
    owl.node.rotation.set(-0.04 + pitchB + (mode === 'breathe' ? (0.5 - breathV) * 0.05 : 0), rp.yaw, roll, 'YXZ');
    // the wings: the push, a glide through the dip, the climb, then the cruise
    let wb: number, rate = 1;
    if (u < 0.42) { wb = 1; rate = 1.45; }
    else if (u < LAUNCH.dip - 0.1) { wb = 0.1; }
    else if (u < LAUNCH.climb) { wb = 1; rate = 1.2; }
    else if (mode === 'breathe') { const lungV = (breath - breathV); wb = lungV > 0.01 || breath > 0.92 ? 1 : breath < 0.08 ? 0.7 : 0.08; }
    else wb = Math.sin(u * 0.55 + 0.4) > 0.1 ? 0.95 : 0.12;
    owl.wingbeat += (wb - owl.wingbeat) * Math.min(1, dt * (u < 0.42 ? 12 : 2.5));
    owl.flapRate += (rate - owl.flapRate) * Math.min(1, dt * 3);
    // a faint trail of moonlit motes
    if ((trailT -= dt) <= 0) {
      trailT = 0.12;
      scene.fx.emit({ x: pos.x + (Math.random() - 0.5) * 0.4, y: pos.y + 0.4, z: pos.z + (Math.random() - 0.5) * 0.4, vy: -0.15, life: 1.4, frame: SPR.spark1, frames: 1, color: 0xcfd8ff, size: 0.09, add: true, fadeOut: 0.8 });
    }
    if (mode === 'fly' && !awayFired && u >= FLY.away) { awayFired = true; api.onAway?.(); }
  };

  const tick = (dt: number) => {
    t += dt;
    relight(); // (the weather may re-light the sky)
    breathV += (breath - breathV) * Math.min(1, dt * 4);
    if (since < 0) perched(dt);
    else {
      since += dt;
      const u = since - LAUNCH.push;
      if (u < 0) launching(since); else flying(dt, u);
    }
    mist?.update(t, scene.camera.position);
  };

  // ---------------------------------------------------------------- the camera
  const camPos = V(), camAt = V(), camV = V(), atV = V(), wantPos = V(), wantAt = V(), tmp = V();
  let camInit = false, lastYaw: number | null = null, blur = 0.42;
  const spring = (x: THREE.Vector3, xv: THREE.Vector3, to: THREE.Vector3, w: number, dt: number) => {
    tmp.copy(to).sub(x).multiplyScalar(w * w).addScaledVector(xv, -2 * w);
    xv.addScaledVector(tmp, dt);
    x.addScaledVector(xv, dt);
  };
  /** a camera at angle `a` round the head, `d` away, `e` up (radians) */
  const orbit = (head: THREE.Vector3, a: number, d: number, e: number, out: THREE.Vector3) =>
    out.set(head.x + Math.sin(a) * Math.cos(e) * d, head.y + Math.sin(e) * d, head.z + Math.cos(a) * Math.cos(e) * d);

  const want = () => {
    const head = V(pos.x, pos.y + 0.95, pos.z);
    const ph = phone(), wd = wide(), zoom = ph ? 1.45 : 1;
    // up on the perch: close, a little below its eyes, slowly drifting round from its front-left
    const a0 = HEADING + 0.95 + Math.sin(t * 0.1) * 0.2;
    const perchPos = orbit(head, a0, 3.9 * zoom, -0.02, V());
    // it sits high in the frame on phones (the choice lies below it), to the left on wide screens (the choice is right)
    const right = V().copy(head).sub(perchPos).cross(UP).normalize();
    const perchAim = head.clone().add(V(0, ph ? -1.25 : wd ? -0.15 : -0.6, 0)).addScaledVector(right, wd ? 1.05 : 0);
    if (since < 0) { wantPos.copy(perchPos); wantAt.copy(perchAim); blur = 0.42; return; }
    // the look out: round behind its shoulder, looking past it toward the moon over the woods
    const fw = V(Math.sin(HEADING), 0, Math.cos(HEADING));
    const k = sm(since, 0.35, LAUNCH.push - 0.15);
    const a1 = HEADING + Math.PI - (ph ? 0.2 : 0.45);
    const shoulder = orbit(head, a0 + (a1 - a0) * k, (3.9 + 0.2 * k) * zoom, -0.02 + 0.2 * k, V());
    const lookOut = head.clone().addScaledVector(fw, 3).add(V(0, ph ? -0.25 : 0.1, 0));
    const u = since - LAUNCH.push;
    // (the look ahead comes in only as the camera gets round behind, so your owl never leaves a narrow phone frame)
    if (u < 0) { wantPos.copy(shoulder); wantAt.copy(perchAim).lerp(lookOut, k * k * k); blur = 0.42 - 0.24 * k; return; }
    // the follow shot: pulled out from the shoulder into a soaring chase, on the inside of the turn
    const yaw = rp.yaw, f = V(Math.sin(yaw), 0, Math.cos(yaw)), left = V(f.z, 0, -f.x);
    const p = sm(u, 0.3, 6.5);
    let D: number, H: number, S: number;
    if (mode === 'fly') { D = 6.2; H = 2.1; S = 1.3; }
    else { D = 6.4 + 1.3 * Math.sin(u * 0.031); H = 2.1 + 0.9 * Math.sin(u * 0.023 + 1); S = 2.5 + 1.5 * Math.sin(u * 0.017); }
    D *= ph ? 1.18 : 1;
    const chase = V(pos.x, pos.y, pos.z).addScaledVector(f, -(4 + (D - 4) * p)).addScaledVector(left, 0.9 + (S - 0.9) * p).add(V(0, 1.2 + (H - 1.2) * p, 0));
    // (the breathing flight holds your owl a little higher in the frame: its halo and cue sit above the question card)
    const ahead = V(pos.x, pos.y + 0.6, pos.z).addScaledVector(f, 3 + 3 * p).add(V(0, (mode === 'breathe' ? -1.5 : -0.5) * p, 0));
    // the first moments: the camera stays at the shoulder while your owl drops off the edge, then follows
    const stay = 1 - sm(u, 0.1, 1.5);
    wantPos.copy(chase).lerp(shoulder, stay);
    wantAt.copy(ahead).lerp(lookOut, stay);
    blur = 0.16 - 0.08 * p;
    if (mode === 'fly' && free) {
      // the camera lets it go: it drifts to a stop and looks up after your owl, flying on into the moon
      const h = sm(u, FLY.hold, FLY.hold + 3.5);
      wantPos.copy(free.cam).addScaledVector(free.fw, 4 * h).add(V(0, 0.8 * h, 0));
      const toOwl = V().copy(head).sub(camPos).normalize();
      wantAt.copy(camPos).addScaledVector(toOwl.lerp(MOON, 0.55 * h).normalize(), 20);
      blur = 0.06;
    }
  };

  const director = (dt: number): CamShot => {
    want();
    if (!camInit) { camPos.copy(wantPos); camAt.copy(wantAt); camInit = true; }
    else {
      const dtc = Math.min(dt, 0.05);
      const u = since - LAUNCH.push;
      spring(camPos, camV, wantPos, since < 0 ? 2.2 : u < 0 ? 2.4 : 2.0, dtc);
      spring(camAt, atV, wantAt, since >= 0 && u >= 0 ? 3.0 : 2.4, dtc);
    }
    scene.blurOverride = blur;
    const ph = phone(), close = since < 0 || since < LAUNCH.push + 1;
    const fov = ph ? (close ? 50 : 56) : close ? 38 : 44;
    // look where the shot wants, but focus on your owl: the target is on the line of sight, at its depth
    const dir = camAt.clone().sub(camPos).normalize();
    // the framing guard: however the springs lag, all of your owl stays inside the frame (a narrow phone included);
    // up on the perch the shot is composed round the choice, and left as it is
    if (since >= 0) {
      const toOwl = V(pos.x, pos.y + 0.7, pos.z).sub(camPos);
      const near = toOwl.length();
      toOwl.normalize();
      const rt = V().crossVectors(dir, UP).normalize(), up = V().crossVectors(rt, dir);
      const vf = THREE.MathUtils.degToRad(fov / 2), hf = Math.atan(Math.tan(vf) * scene.camera.aspect);
      const lx = Math.max(hf * 0.15, hf * 0.84 - Math.atan(0.85 / near)), ly = Math.max(vf * 0.15, vf * 0.86 - Math.atan(0.95 / near));
      const fz = Math.max(1e-3, toOwl.dot(dir));
      const ox = Math.atan2(toOwl.dot(rt), fz), oy = Math.atan2(toOwl.dot(up), fz);
      const cx = ox - THREE.MathUtils.clamp(ox, -lx, lx), cy = oy - THREE.MathUtils.clamp(oy, -ly, ly);
      if (cx || cy) {
        dir.applyAxisAngle(up, -cx).applyAxisAngle(rt, cy).normalize();
        camAt.copy(camPos).addScaledVector(dir, Math.max(1, camAt.distanceTo(camPos)));
      }
    }
    const depth = Math.max(1.2, V(pos.x, pos.y + 0.7, pos.z).sub(camPos).dot(dir));
    const target = camPos.clone().addScaledVector(dir, depth);
    const d = camPos.clone().sub(target), dist = d.length();
    // keep the angle continuous as it circles (a jump of 2 pi would spin the camera)
    let yaw = Math.atan2(d.x, d.z);
    if (lastYaw !== null) { while (yaw - lastYaw > Math.PI) yaw -= Math.PI * 2; while (yaw - lastYaw < -Math.PI) yaw += Math.PI * 2; }
    lastYaw = yaw;
    return { snap: true, yaw, pitch: Math.asin(THREE.MathUtils.clamp(d.y / dist, -0.98, 0.98)), dist, target, fov };
  };
  scene.tickers.add(tick);
  scene.director = director;
  scene.interceptor = () => true;

  return Object.assign(api, {
    onAway: null,
    setBreath(l: number) { breath = l; },
    owlScreen() { return scene.screenOf(owl.headWorld); },
    launch(m: FlightMode) { if (since >= 0) return; mode = m; since = 0; nextLook = 1e9; owl.lookAt = null; },
    since() { return since; },
    stop() {
      scene.tickers.delete(tick);
      // hand the camera back with its angle wrapped into one turn, so it doesn't unwind the laps
      const cur = (scene as unknown as { cur?: { yaw: number } }).cur;
      if (cur) cur.yaw = Math.atan2(Math.sin(cur.yaw), Math.cos(cur.yaw));
      if (scene.director === director) scene.director = null; // the camera goes back to the view (never to a stale director)
      scene.interceptor = prev.hook;
      owl.still = prev.still;
      owl.wingMax = prev.wingMax;
      owl.pose = 'stand';
      owl.wingbeat = 1;
      owl.flapRate = 1;
      owl.hold = null;
      owl.lookAt = null;
      owl.node.rotation.set(0, 0, 0);
      scene.weather.hold = null;
      scene.blurOverride = null;
      scene.fogOverride = null;
      scene.vista.setFlight(false);
      mist?.mesh.removeFromParent();
      perch.group.removeFromParent();
      perch.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
      scene.lendPorchGlow(null);
      sky.starBoost = 0;
      sky.moonOverride = null;
      scene.setHour(null);
      scene.setLook(home); // (the view is the app's: the night has usually begun by now)
    },
  });
}
