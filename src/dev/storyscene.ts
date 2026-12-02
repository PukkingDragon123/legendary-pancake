// The 3D plates of the storyboard video "ฝันดี" (dev-storyscene.html): the game's own world (the hollow oak, the
// clearing, the sky, Pip's rooms) with Pip and his owl friends, staged and filmed shot by shot. A script calls
// window.shot(id) to set a shot up, then window.frame(dt) for each frame (or once for a still) and screenshots the
// page. Everything runs on a virtual clock: setTimeout here fires by the frames' time, not the wall's.
// The cut that lays these under the titles, owls and effects is src/dev/storyvideo.ts.
import * as THREE from 'three';
import { Scene, type CamShot } from '../world/scene.ts';
import { bindHome } from '../build/home-sync.ts';
import { edit, freshSave, save } from '../game/store.ts';
import { openBox, seedHome } from '../game/home.ts';
import { OwlActor, type OwlMood, type OwlPose } from '../owl/actor.ts';
import { preloadOwls, type OwlLook } from '../owl/model.ts';
import { HOUSE } from '../world/layout.ts';

// ------------------------------------------------------------------ the virtual clock
let vt = 0, tid = 1;
const timers = new Map<number, { at: number; f: () => void }>();
(window as unknown as { setTimeout: unknown }).setTimeout = (f: () => void, ms = 0) => { const id = tid++; timers.set(id, { at: vt + ms / 1000, f }); return id; };
(window as unknown as { clearTimeout: unknown }).clearTimeout = (id: number) => { timers.delete(id); };
function runTimers() {
  for (let guard = 0; guard < 50; guard++) {
    let next: [number, { at: number; f: () => void }] | null = null;
    for (const e of timers) if (e[1].at <= vt && (!next || e[1].at < next[1].at)) next = e;
    if (!next) return;
    timers.delete(next[0]);
    try { next[1].f(); } catch (e) { console.warn(e); }
  }
}

// ------------------------------------------------------------------ the world
const q = new URLSearchParams(location.search);
// a lived-in hollow: every moving box unpacked (?open=1: every floor open too, no padlocks) [film21]
const q0 = new URLSearchParams(location.search);
edit((x) => { const f = freshSave(); x.home = f.home; if (q0.get('open')) x.home.unlocked = ['f1', 'f2', 'f3']; x.inventory = f.inventory; x.furniture = {}; seedHome(x); for (const id of [...x.home.boxes]) openBox(x, id); x.onboarded = true; });
await preloadOwls(['barn', 'snowy', 'burrowing', 'sawwhet', 'greatgrey'].map((sp) => ({ skin: 'owl', species: sp, palette: sp, outfit: {} })));
const canvas = document.getElementById('world') as HTMLCanvasElement;
const sc = new Scene(canvas, save.value.look, (q.get('q') as 'high' | 'medium' | 'low') ?? 'high');
bindHome(sc);
for (let i = 0; i < 40; i++) sc.step(1 / 30, false);
sc.snapCamera();
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const look = (from: THREE.Vector3, at: THREE.Vector3, fov = 34): CamShot => {
  const d = from.clone().sub(at), L = Math.max(0.01, d.length());
  return { yaw: Math.atan2(d.x, d.z), pitch: Math.asin(THREE.MathUtils.clamp(d.y / L, -0.985, 0.985)), dist: L, target: at.clone(), fov, snap: true };
};

// ------------------------------------------------------------------ the other owl characters
const friends: OwlActor[] = [];
function friend(species: string, at: THREE.Vector3, yaw: number, mood: OwlMood, pose: OwlPose = 'stand'): OwlActor {
  const lk: OwlLook = { skin: 'owl', species, palette: species, outfit: {} };
  const a = new OwlActor(lk, { fx: (k, p, n) => sc.fx.burst(k as never, p.x, p.y, p.z, n ?? 2) });
  a.node.scale.copy(sc.owl.node.scale);
  a.node.position.copy(at); a.node.rotation.y = yaw;
  a.pose = pose; a.setMood(mood, 999); a.still = true;
  sc.scene.add(a.node);
  a.settle();
  friends.push(a);
  return a;
}
function clearFriends() { for (const a of friends) { sc.scene.remove(a.node); a.dispose(); } friends.length = 0; }
sc.tickers.add((dt) => { for (const a of friends) a.update(dt); });

// ------------------------------------------------------------------ Pip's phone at night
const phone = new THREE.Group();
{
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.15, 0.009), new THREE.MeshStandardMaterial({ color: 0x14110f, roughness: 0.2, metalness: 0.2 }));
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const g = c.getContext('2d')!; const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#9fd4ff'); gr.addColorStop(1, '#5a7cff'); g.fillStyle = gr; g.fillRect(0, 0, 64, 128);
  g.fillStyle = 'rgba(255,255,255,.85)'; for (let i = 0; i < 5; i++) g.fillRect(8, 14 + i * 22, 48, 14);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.066, 0.138), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  scr.position.z = -0.0055; scr.rotation.y = Math.PI;
  const glow = new THREE.PointLight(0x8fc4ff, 0, 3, 1.6); glow.position.z = -0.12;
  phone.add(body, scr, glow); phone.visible = false; phone.userData.glow = glow;
  sc.scene.add(phone);
}
const pip = () => sc.owl;
const pipH = () => sc.owl.height * sc.owl.node.scale.y;
function phoneOut(on = true) {
  phone.visible = on;
  const o = pip(), h = pipH(), p = o.node.position;
  const fwd = V(Math.sin(o.node.rotation.y), 0, Math.cos(o.node.rotation.y));
  phone.position.copy(p).addScaledVector(fwd, h * 0.42).add(V(0, h * 0.62, 0));
  phone.scale.setScalar(h / 0.9 * 1.6);
  phone.lookAt(p.clone().add(V(0, h * 0.75, 0)));
  phone.rotateX(-0.35);
  (phone.userData.glow as THREE.PointLight).intensity = on ? 2.2 : 0;
  o.lookAt = on ? phone.position.clone() : null;
}

// ------------------------------------------------------------------ the shots
type Beat = [number, () => void];
interface Shot { setup: () => void; cam?: (t: number) => CamShot | null; beats?: Beat[]; every?: (t: number, dt: number) => void }
let cur: Shot | null = null, st = 0, beatI = 0;
function reset(hour: number) {
  sc.director = null; sc.shift = 0;
  clearFriends(); phoneOut(false);
  sc.weather.hold = { kind: 'clear', intensity: 0.1, source: 'seasonal', temp: 14 } as never; (sc.weather as unknown as { snap?: () => void }).snap?.();
  sc.setStage(null); sc.setLook(save.value.look);
  sc.setView('home'); sc.setHour(hour);
  const o = pip(); o.still = true; o.lookAt = null; o.pose = 'stand'; o.node.visible = true; o.setMood('neutral');
}
const bedCam = (t: number, dist: number, side: number, up: number, fov = 32) => {
  const p = pip().node.position, h = pipH(), at = p.clone().add(V(0, h * 0.6, 0));
  const inside = sc.spot('inside'), d = inside.clone().sub(p).setY(0).normalize();
  const a = side + t * 0.02, dir = V(d.x * Math.cos(a) - d.z * Math.sin(a), 0, d.x * Math.sin(a) + d.z * Math.cos(a));
  return look(at.clone().addScaledVector(dir, h * dist).add(V(0, h * up, 0)), at, fov);
};
function turnToCam(side: number) { const p = pip().node.position, d = sc.spot('inside').sub(p); pip().node.rotation.y = Math.atan2(d.x, d.z) + side * 0.6; }
const oakAt = () => V(HOUSE.x + 0.8, 7.2, HOUSE.z);
const oakCam = (t: number, a0: number, d0: number, y: number) => { const c = oakAt(), a = a0 + t * 0.03, d = d0 - t * 0.5; return look(c.clone().add(V(Math.sin(a) * d, y - 7.2, Math.cos(a) * d)), c, 40); };

const SHOTS: Record<string, Shot> = {
  // one in the morning: Pip in bed, his face lit by the phone
  hook: {
    setup: () => { reset(1.0); sc.placeOwl('bed'); pip().pose = 'stand'; pip().setMood('sleepy', 99); turnToCam(0.55); phoneOut(true); },
    cam: (t) => bedCam(t, 3.4 - t * 0.3, 0.55, 0.35, 30),
    beats: [[1.4, () => pip().play('yawn')]],
  },
  // the same moment a little wider, Pip turned to show his face lit by the screen (two turns to choose from)
  hookL: {
    setup: () => { reset(1.0); sc.placeOwl('bed'); pip().pose = 'stand'; pip().setMood('sleepy', 99); turnToCam(0.3); pip().node.rotation.y -= 1.1; phoneOut(true); },
    cam: (t) => bedCam(t, 4.8 - t * 0.2, 0.3, 0.45, 32),
  },
  hookR: {
    setup: () => { reset(1.0); sc.placeOwl('bed'); pip().pose = 'stand'; pip().setMood('sleepy', 99); turnToCam(0.3); pip().node.rotation.y += 1.1; phoneOut(true); },
    cam: (t) => bedCam(t, 4.8 - t * 0.2, 0.3, 0.45, 32),
  },
  // the hollow oak under the stars
  title: {
    setup: () => { reset(22.6); sc.placeOwl('balcony'); pip().setMood('calm', 99); },
    cam: (t) => oakCam(t, 0.28, 33, 6.5),
  },
  // the morning after: Pip and his friends by the log, worn out
  tired: {
    setup: () => {
      reset(9.0); sc.placeOwl('log'); pip().setMood('sleepy', 99); pip().node.rotation.y = -0.15;
      const p = sc.spot('log');
      friend('barn', p.clone().add(V(-1.15, 0, 0.25)), 0.25, 'sad');
      friend('snowy', p.clone().add(V(1.2, 0, 0.2)), -0.2, 'sleepy');
      friend('burrowing', p.clone().add(V(2.3, -0.05, 0.6)), -0.35, 'asleep', 'sleep');
    },
    cam: (t) => { const p = sc.spot('log').add(V(0.6, 0.55, 0)); return look(p.clone().add(V(-1.6 + t * 0.3, 1.0, 6.4 - t * 0.12)), p, 30); },
    every: () => { pip().node.rotation.y = -0.15; },
    beats: [[0.4, () => friends[0]?.play('yawn')], [1.4, () => pip().play('yawn')], [2.6, () => friends[1]?.play('yawn')]],
  },
  // Pip fast asleep in his bed
  asleep: {
    setup: () => { reset(2.4); sc.placeOwl('bed'); pip().pose = 'sleep'; pip().setMood('asleep', 99); },
    cam: (t) => bedCam(t, 3.4 - t * 0.2, 0.25, 0.7, 30),
  },
  // breathing on the mossy log under the moon
  breathe: {
    setup: () => { reset(22.2); sc.setView('breathe'); sc.placeOwl('log'); pip().pose = 'breathe'; pip().setMood('calm', 99); },
    every: (t) => { pip().breath = 0.5 + 0.5 * Math.sin(t * 1.2); },
  },
  // morning: Pip wakes rested and happy
  morning: {
    setup: () => { reset(7.6); sc.placeOwl('bed'); pip().pose = 'stand'; pip().setMood('happy', 99); turnToCam(-0.2); },
    cam: (t) => bedCam(t, 4.2 - t * 0.1, -0.2, 0.55, 32),
    beats: [[0.6, () => pip().play('stretch')]],
  },
  // a bright day in the clearing, Pip and his friends rested and happy
  together: {
    setup: () => {
      reset(11.0); sc.placeOwl('log'); pip().setMood('happy', 99); pip().node.rotation.y = 0.1;
      const p = sc.spot('log');
      friend('barn', p.clone().add(V(-1.15, 0, 0.25)), 0.3, 'happy');
      friend('snowy', p.clone().add(V(1.2, 0, 0.2)), -0.25, 'joy');
      friend('burrowing', p.clone().add(V(2.3, -0.05, 0.6)), -0.35, 'happy');
      friend('sawwhet', p.clone().add(V(-2.2, -0.05, 0.7)), 0.45, 'calm');
    },
    cam: (t) => { const p = sc.spot('log').add(V(0.3, 0.6, 0.2)); return look(p.clone().add(V(1.0 - t * 0.25, 1.5, 7.6 - t * 0.12)), p, 32); },
    every: () => { pip().node.rotation.y = 0.1; },
    beats: [[0.3, () => friends[1]?.play('dance')], [0.8, () => pip().play('wave')]],
  },
  // [film21] the morning after a late night: your owl up in bed, worn out and grumpy, in a flat grey light
  tiredam: {
    setup: () => { reset(7.1); sc.weather.hold = { kind: 'cloudy', intensity: 0.7, source: 'seasonal', temp: 12 } as never; sc.placeOwl('bed'); pip().pose = 'stand'; pip().setMood('grumpy', 99); turnToCam(0.25); },
    cam: (t) => bedCam(t, 3.0 - t * 0.1, 0.25, 0.45, 30),
  },
  // [film21] blue hour: the oak from the meadow, low and wide
  bluehour: {
    setup: () => { reset(19.4); sc.placeOwl('balcony'); pip().setMood('calm', 99); },
    cam: (t) => oakCam(t, 0.05, 30, 4.2),
  },
  // dawn over the oak
  dawn: {
    setup: () => { reset(6.4); sc.placeOwl('porch'); pip().setMood('calm', 99); },
    cam: (t) => oakCam(t, -0.25, 33, 5.5),
  },
  // the living room on a sunny afternoon
  home: {
    setup: () => { reset(15.5); sc.placeOwl('inside'); pip().setMood('happy', 99); },
  },
};

const w = window as unknown as Record<string, unknown>;
w.sc = sc;
w.shot = (id: string) => {
  cur = SHOTS[id]; st = 0; beatI = 0;
  cur.setup();
  sc.director = cur.cam ? () => cur!.cam!(st) : null;
  for (let i = 0; i < 14; i++) sc.step(1 / 30, false);
  for (let i = 0; i < 4; i++) sc.step(1 / 30, true);
  return true;
};
w.frame = (dt: number, draw = true) => {
  vt += dt; st += dt; runTimers();
  const beats = cur?.beats ?? [];
  while (beatI < beats.length && beats[beatI][0] <= st) { beats[beatI][1](); beatI++; }
  cur?.every?.(st, dt);
  sc.step(dt, draw);
};
w.__ready = true;
