// The 3D shots of the storyboard video "ฝันดี" (dev-storyscene.html): the game's own world (the oak, the forest, the
// sky, the rooms, the bedside phone box, the night flight) with Pip and other owl characters, staged and filmed shot by
// shot. A script calls window.shot(id) to set a shot up, then window.frame(dt) for each frame and screenshots the page.
// Everything runs on a virtual clock: setTimeout here fires by the frames' time, not the wall's, so the staged
// sequences (the phone going to bed, the padlock) keep their timing however slowly the frames are drawn.
// The cut that lays these under the titles is src/dev/storyvideo.ts.
import * as THREE from 'three';
import { Scene, type CamShot } from '../world/scene.ts';
import { bindHome } from '../build/home-sync.ts';
import { edit, freshSave, save } from '../game/store.ts';
import { openBox, seedHome } from '../game/home.ts';
import { Bedside } from '../world/bedside.ts';
import { startNightFlight } from '../world/nightflight.ts';
import { OwlActor, type OwlAction, type OwlMood, type OwlPose } from '../owl/actor.ts';
import { preloadOwls, type OwlLook } from '../owl/model.ts';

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
// a lived-in hollow: every moving box unpacked
edit((x) => { const f = freshSave(); x.home = f.home; x.inventory = f.inventory; x.furniture = {}; seedHome(x); for (const id of [...x.home.boxes]) openBox(x, id); x.onboarded = true; x.tutorial = { done: true, step: 99, gift: true }; });
// the other owls' models, loaded before any shot needs them
await preloadOwls(['barn', 'snowy', 'burrowing', 'sawwhet'].map((sp) => ({ skin: 'owl', species: sp, palette: sp, outfit: {} })));
const canvas = document.getElementById('world') as HTMLCanvasElement;
const sc = new Scene(canvas, save.value.look, (q.get('q') as 'high' | 'medium' | 'low') ?? 'medium');
bindHome(sc);
for (let i = 0; i < 40; i++) sc.step(1 / 30, false);
sc.snapCamera();
// the hollow's wooden sign reads the innovation's name, ฝันดี (its lettering is part of the signs' texture)
{
  const thai = new FontFace('Story Thai D', 'url(/_story/fonts/trirong-thai-700-normal.woff2)', { weight: '700' });
  await thai.load().then((f) => document.fonts.add(f)).catch(() => 0);
  sc.scene.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    const img = m?.map?.image as HTMLCanvasElement | undefined;
    if (!img || !(img instanceof HTMLCanvasElement) || img.width !== 320 || img.height !== 192 || img.dataset.fandee) return;
    const g = img.getContext('2d')!;
    // the board's face, repainted plain (grain lines, a groove) and lettered in cream with a dark edge
    const gr = g.createLinearGradient(0, 4, 0, 52); gr.addColorStop(0, '#c08a52'); gr.addColorStop(1, '#9c6a38');
    g.fillStyle = gr; g.fillRect(4, 4, 184, 46);
    g.fillStyle = 'rgba(80,44,20,0.25)'; for (let y = 8; y < 50; y += 5) g.fillRect(4, y, 184, 1);
    g.font = '700 34px "Story Thai D"'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 5; g.strokeStyle = '#3a2210'; g.strokeText('ฝันดี', 96, 30);
    g.fillStyle = '#fbefd2'; g.fillText('ฝันดี', 96, 30);
    img.dataset.fandee = '1';
    m!.map!.needsUpdate = true;
  });
}
const bs = new Bedside(sc);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const look = (from: THREE.Vector3, at: THREE.Vector3, fov = 34): CamShot => {
  const d = from.clone().sub(at), L = Math.max(0.01, d.length());
  return { yaw: Math.atan2(d.x, d.z), pitch: Math.asin(THREE.MathUtils.clamp(d.y / L, -0.985, 0.985)), dist: L, target: at.clone(), fov, snap: true };
};
const ease = (x: number) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

// ------------------------------------------------------------------ the other owl characters
const friends: OwlActor[] = [];
function friend(species: string, at: THREE.Vector3, yaw: number, mood: OwlMood, pose: OwlPose = 'stand'): OwlActor {
  const look: OwlLook = { skin: 'owl', species, palette: species, outfit: {} };
  const a = new OwlActor(look, { fx: (k, p, n) => sc.fx.burst(k as never, p.x, p.y, p.z, n ?? 2) });
  a.node.scale.copy(sc.owl.node.scale);
  a.node.position.copy(at); a.node.rotation.y = yaw;
  a.pose = pose; a.setMood(mood, 999);
  sc.scene.add(a.node);
  a.settle();
  friends.push(a);
  return a;
}
function clearFriends() { for (const a of friends) { sc.scene.remove(a.node); a.dispose(); } friends.length = 0; }
sc.tickers.add((dt) => { for (const a of friends) a.update(dt); });

// ------------------------------------------------------------------ the shots
type Beat = [number, () => void];
interface Shot { setup: () => void; cam?: (t: number) => CamShot | null; beats?: Beat[]; every?: (t: number, dt: number) => void }
let cur: Shot | null = null, st = 0, beatI = 0;
const pip = () => sc.owl;
const pipH = () => sc.owl.height * sc.owl.node.scale.y;
/** Pip's phone, held up in front of his face at night: a slim black slab whose screen glows and lights his face cold blue */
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
/** the phone up in front of Pip, screen to his face */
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
function hideBedside() { const b = bs as unknown as { root: THREE.Group; box: THREE.Group }; b.root.visible = false; b.box.visible = true; }
function reset(hour: number) {
  const fl = (window as unknown as { __flight?: { stop: () => void } | null }); if (fl.__flight) { try { fl.__flight.stop(); } catch { /* */ } fl.__flight = null; }
  sc.sky.starBoost = 0; (sc.sky as unknown as { moonOverride: unknown }).moonOverride = null;
  sc.director = null; sc.shiftX = 0; sc.shift = 0; sc.blurOverride = null;
  clearFriends(); hideBedside(); phoneOut(false);
  sc.weather.hold = { kind: 'clear', intensity: 0.1, source: 'seasonal', temp: 14 }; sc.weather.snap();
  sc.setStage(null); sc.setLook(save.value.look);
  sc.setView('home'); sc.setHour(hour);
  const o = pip(); o.still = false; o.lookAt = null; o.pose = 'stand'; o.node.visible = true; o.setMood('neutral');
}
const bedCam = (t: number, dist: number, side: number, up: number, fov = 32) => {
  const p = pip().node.position, h = pipH(), at = p.clone().add(V(0, h * 0.6, 0));
  const inside = sc.spot('inside'), d = inside.clone().sub(p).setY(0).normalize();
  const a = side + t * 0.02, dir = V(d.x * Math.cos(a) - d.z * Math.sin(a), 0, d.x * Math.sin(a) + d.z * Math.cos(a));
  return look(at.clone().addScaledVector(dir, h * dist).add(V(0, h * up, 0)), at, fov);
};
/** Pip on his bed faces into the room (towards the camera's side) */
function turnToCam(side: number) { const p = pip().node.position, d = sc.spot('inside').sub(p); pip().node.rotation.y = Math.atan2(d.x, d.z) + side * 0.6; }
const oakAt = () => sc.spot('porch').clone().add(V(0, 3.2, -2.2));

const SHOTS: Record<string, Shot> = {
  // 01 hook: one in the morning, Pip in bed, his face lit by the phone
  hook: {
    setup: () => { reset(1.0); sc.placeOwl('bed'); pip().pose = 'stand'; pip().setMood('sleepy', 99); turnToCam(0.55); phoneOut(true); },
    cam: (t) => bedCam(t, 3.6 - t * 0.35, 0.55, 0.35, 30),
    beats: [[1.6, () => pip().play('yawn')]],
  },
  // 01 title: the hollow oak under the stars, Pip waving from the balcony
  title: {
    setup: () => { reset(22.6); sc.placeOwl('balcony'); pip().setMood('calm', 99); },
    cam: (t) => { const c = oakAt(), a = -0.35 + t * 0.05, d = 26 - t * 0.6; return look(c.clone().add(V(Math.sin(a) * d, 4 + t * 0.25, Math.cos(a) * d)), c.clone().add(V(0, 1.2, 0)), 34); },
  },
  // 02 problem: still awake, scrolling; a yawn, then worried
  late: {
    setup: () => { reset(1.6); sc.placeOwl('bed'); pip().pose = 'stand'; pip().setMood('worried', 99); turnToCam(-0.5); phoneOut(true); },
    cam: (t) => bedCam(t, 2.6 - t * 0.12, -0.5, 0.15, 28),
    beats: [[2.2, () => { pip().play('yawn'); pip().setMood('sleepy', 99); }], [4.0, () => pip().setMood('sad', 99)]],
  },
  // 02 seen: the morning after, Pip and his friends by the log, worn out
  tired: {
    setup: () => {
      reset(9.2); sc.placeOwl('log'); pip().setMood('sleepy', 99); pip().node.rotation.y = -0.15;
      const p = sc.spot('log');
      friend('barn', p.clone().add(V(-1.15, 0, 0.25)), 0.25, 'sad');
      friend('snowy', p.clone().add(V(1.2, 0, 0.2)), -0.2, 'sleepy');
      friend('burrowing', p.clone().add(V(2.3, -0.05, 0.6)), -0.35, 'asleep', 'sleep');
    },
    cam: (t) => { const p = sc.spot('log').add(V(0.6, 0.55, 0)); return look(p.clone().add(V(-1.6 + t * 0.35, 1.0, 6.2 - t * 0.15)), p, 30); },
    every: () => { pip().node.rotation.y = -0.15; },
    beats: [[0.6, () => friends[0]?.play('yawn')], [1.8, () => pip().play('yawn')], [3.0, () => friends[1]?.play('yawn')], [4.2, () => friends[0]?.play('shiver')]],
  },
  // 03 how it works: Pip on his bed puts the phone to bed and padlocks it (the game's own bedtime set)
  lock: {
    setup: () => { reset(22.4); sc.placeOwl('bed'); pip().pose = 'stand'; pip().setMood('sleepy'); sc.shiftX = 0.22; },
    beats: [[0.2, () => { void bs.playLock(); sc.shiftX = 0.22; }]],
  },
  // 03 the night's adventure: Pip flies over the real Hollow
  flight: {
    setup: () => { reset(23.2); sc.shiftX = 0.0; const f = startNightFlight(sc, save.value.look, save.value.look); (window as unknown as { __flight: unknown }).__flight = f; },
    every: (t) => { const f = (window as unknown as { __flight?: { setBreath: (l: number) => void } }).__flight; f?.setBreath(0.5 + 0.5 * Math.sin(t * 1.4)); },
  },
  // 04 the theory: Pip fast asleep, the zzz drifting up
  asleep: {
    setup: () => { reset(2.4); sc.placeOwl('bed'); pip().pose = 'sleep'; pip().setMood('asleep', 99); },
    cam: (t) => bedCam(t, 3.4 - t * 0.2, 0.25, 0.7, 30),
  },
  // 05 morning: Pip wakes rested and happy, stretches and dances
  morning: {
    setup: () => { reset(7.6); sc.placeOwl('bed'); pip().pose = 'sleep'; pip().setMood('asleep', 99); },
    cam: (t) => bedCam(t, 4.6 - t * 0.1, -0.2, 0.55, 32),
    beats: [[1.0, () => { pip().pose = 'stand'; pip().setMood('calm', 99); }], [2.2, () => pip().play('stretch')], [6.0, () => pip().setMood('happy', 99)]],
  },
  // 06 together: a bright day in the clearing, Pip and his friends rested and happy
  together: {
    setup: () => {
      reset(11.5); sc.placeOwl('log'); pip().setMood('calm', 99); pip().node.rotation.y = 0.1;
      const p = sc.spot('log');
      friend('barn', p.clone().add(V(-1.15, 0, 0.25)), 0.3, 'calm');
      friend('snowy', p.clone().add(V(1.2, 0, 0.2)), -0.25, 'calm');
      friend('burrowing', p.clone().add(V(2.3, -0.05, 0.6)), -0.35, 'neutral');
      friend('sawwhet', p.clone().add(V(-2.2, -0.05, 0.7)), 0.45, 'calm');
    },
    cam: (t) => { const p = sc.spot('log').add(V(0.3, 0.6, 0.2)); return look(p.clone().add(V(1.2 - t * 0.28, 1.6, 7.4 - t * 0.12)), p, 32); },
    every: () => { pip().node.rotation.y = 0.1; },
  },
  // 07 dawn over the oak
  dawn: {
    setup: () => { reset(6.4); sc.placeOwl('porch'); pip().setMood('calm', 99); },
    cam: (t) => { const c = oakAt(), a = -0.3 + t * 0.03, d = 25 - t * 0.5; return look(c.clone().add(V(Math.sin(a) * d, 4.2, Math.cos(a) * d)), c.clone().add(V(0, 1.4, 0)), 34); },
  },
};

const w = window as unknown as Record<string, unknown>;
w.sc = sc;
w.shot = (id: string) => {
  cur = SHOTS[id]; st = 0; beatI = 0;
  cur.setup();
  if (cur.cam) sc.director = () => cur!.cam!(st);
  // settle the springs, the camera and the sky before the first frame
  for (let i = 0; i < 14; i++) sc.step(1 / 30, false);
  // and draw a few frames nobody sees, so every material is compiled and showing on the first real one
  for (let i = 0; i < 6; i++) sc.step(1 / 30, true);
  return true;
};
w.frame = (dt: number, draw = true) => {
  vt += dt; st += dt; runTimers();
  const beats = cur?.beats ?? [];
  while (beatI < beats.length && beats[beatI][0] <= st) { beats[beatI][1](); beatI++; }
  cur?.every?.(st, dt);
  sc.step(dt, draw);
};
w.spots = () => Object.fromEntries((['porch', 'bed', 'inside', 'log', 'balcony', 'launch'] as const).map((k) => [k, sc.spot(k).toArray().map((v) => +v.toFixed(2))]));
w.__ready = true;
void ({} as OwlAction);
w.dbg = () => ({ place: sc.owlPlace, pos: sc.owl.node.position.toArray().map((v) => +v.toFixed(2)), vis: sc.owl.node.visible, pose: sc.owl.pose, dir: !!sc.director, cam: sc.camera.position.toArray().map((v) => +v.toFixed(2)), view: sc.view });
