// Bedtime: your owl's bedroom as one full 3D scene (a Stage, see world/scene.ts), and the sleep menu's controls are
// the things in it. The alarm clock on the bedside table shows tonight's wake time with its red hand; the record player
// plays the falling-asleep sound; the phone lies lit on the table (sleep tracking); the brass lamp's acorn pull chain
// says goodnight. Tap one and the camera glides over to it; the sleep screen (ui/sleepflow.tsx) lays its readable
// labels and controls next to it in the part of the screen the camera leaves free.
//
// The light: the warm lamp and the candle against the cool moonlight falling through the arched window (the glazing
// bars cast their shadows on the floor, dust drifts in the beam), soft contact shadows for an ambient-occlusion feel,
// bloom on the flame and the shade. Outside the window is the real world: the live forest and sky of the game's own
// scene at this hour, rendered through the glass as a portal with true parallax (fx.ts WindowView).
// The owl's phone goes to bed here too: an oak box with a felt lining, a padlock, a key; then the trail backpack.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { sceneSound, sound } from '../../audio/sound.ts';
import { alarmClockModel, type AlarmClockModel } from '../../gfx/alarmclock.ts';
import { celKnobs } from '../../gfx/cel.ts';
import { OwlActor, type OwlFx } from '../../owl/actor.ts';
import type { OwlLook } from '../../owl/model.ts';
import { at, Batch, bbox, cyl } from '../../onboard/kit.ts';
import { PhoneScreen } from '../../ui/phone/phone.tsx';
import { candle as candleProp, cup as cupProp } from '../../ui/tableprops3d.ts';
import { Fx } from '../fx.ts';
import { HOUSE } from '../layout.ts';
import type { Look } from '../post.ts';
import type { Scene, Stage } from '../scene.ts';
import { Beam, contact, Flame, skyTexture, Steam, WindowView } from './fx.ts';
import { buildBed, buildCabinet, buildLamp, buildPhone, buildPrint, buildRoom, buildShelf, buildTable, GLASS_Z, Mats, paintLabel, R, roomMats, WIN_TOP, windowShape, type Lamp, type Player, type RoomMats } from './props.ts';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const smooth = (x: number) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };

/** the things you can tap */
export type Hot = 'clock' | 'phone' | 'sound' | 'lamp';
/** where the camera can be */
export type Spot = 'room' | 'clock' | 'phone' | 'sound' | 'lock' | 'pack' | 'dark';
/** the part of the screen the interface leaves free, as fractions (y down) */
export interface Free { x0: number; y0: number; x1: number; y1: number }

const OWL_H = 0.6;
const T = R.table;
/** the table top's items, in the table's frame (x right, z towards the room) */
const ON = { lamp: V(-0.19, 0, -0.09), candle: V(0.05, 0, -0.13), clock: V(0.19, 0, 0.1), phone: V(0.01, 0, 0.09), cup: V(-0.17, 0, 0.1), box: V(0.0, 0, 0.055) };
const top = (p: THREE.Vector3) => V(T.x + p.x, T.h, T.z + p.z);
const OWL_AT = V(-1.08, R.bed.top + 0.015, -1.2);

/** label colours of the record for each sound */
const LABEL: Record<string, string> = { none: '#5a5a5a', amb_rain: '#3a5a8a', amb_waves: '#2a6a7a', amb_brown: '#7a6a5a', amb_forest_night: '#2f5a3a', amb_fire: '#9a3a2a', amb_stream: '#3a7a8a', music_lullaby: '#8a5a9a' };

interface Shot { target: THREE.Vector3; yaw: number; pitch: number; fit: [number, number] }

/** Moon / sun light by the world's hour. */
function windowLight(night: number, hour: number) {
  const golden = Math.max(THREE.MathUtils.smoothstep(hour, 16.5, 18.2) * (1 - THREE.MathUtils.smoothstep(hour, 18.8, 19.8)), THREE.MathUtils.smoothstep(hour, 5.4, 6.4) * (1 - THREE.MathUtils.smoothstep(hour, 7.2, 8.4)));
  const moon = new THREE.Color(0.55, 0.68, 1.0), sun = new THREE.Color(1, 0.9, 0.76).lerp(new THREE.Color(1, 0.62, 0.36), golden);
  return { col: sun.lerp(moon, night), k: THREE.MathUtils.lerp(1, 0.55, night) };
}

export class Bedroom implements Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(45, 1, 0.04, 30);
  readonly look: Look = { exposure: 1, contrast: 1.04, saturation: 1.0, vibrance: 0.08, warm: 0.05, split: 0.22, vignette: 0.36, grain: 0.022, bloom: 0.8, bloomThreshold: 0.9, focus: 3, focusRange: 1.6, blur: 0.32, outline: 0, cold: 0 };
  readonly ready: Promise<void>;
  /** a tap on one of the controls */
  onTap: ((h: Hot) => void) | null = null;
  /** the pointer is over a control (desktop hover) */
  onHover: ((h: Hot | null) => void) | null = null;
  owl: OwlActor;
  private M: Mats;
  private m: RoomMats;
  private fx = new Fx(500);
  private time = 0;
  private hi: boolean;
  private gone = false;
  // the parts
  private lamp!: Lamp;
  private player!: Player;
  private clock: AlarmClockModel | null = null;
  private clockGroup = new THREE.Group();
  private phone!: { group: THREE.Group; screen: THREE.MeshBasicMaterial };
  private phoneScreen: PhoneScreen;
  private steam: Steam | null = null;
  private flame: Flame | null = null;
  private flamePos = V();
  private beam: Beam;
  private win: WindowView;
  private winMat: THREE.MeshBasicMaterial;
  // the lights
  private hemi: THREE.HemisphereLight;
  private moon: THREE.SpotLight;
  private skyFill: THREE.SpotLight;
  private lampSpot: THREE.SpotLight;
  private lampGlow: THREE.PointLight;
  private candle: THREE.PointLight;
  private fill: THREE.PointLight;
  private lampK = 1;
  private lampWant = 1;
  private pmrem: THREE.PMREMGenerator | null = null;
  // the record
  private spin = 0;
  private spinWant = 0;
  private armK = 0;
  private soundId = 'none';
  // the phone's bed
  private box = new THREE.Group();
  private lid = new THREE.Group();
  private lock = new THREE.Group();
  private shackle = new THREE.Group();
  private key = new THREE.Group();
  // the camera
  private spot: Spot = 'room';
  private free: Free = { x0: 0, y0: 0, x1: 1, y1: 1 };
  private cur = { target: V(), yaw: 0, pitch: 0, dist: 3, ax: 0, ay: 0 };
  private vel = { target: V(), yaw: 0, pitch: 0, dist: 0, ax: 0, ay: 0 };
  private snapNext = true;
  private hits = new Map<Hot, THREE.Box3>();
  private down: { x: number; y: number } | null = null;
  private hover: Hot | null = null;
  private tweens: ((dt: number) => boolean)[] = [];
  private night: number;
  private hour: number;

  constructor(private sc: Scene, o: { look: OwlLook; drink: 'coffee' | 'tea'; wakeMin: number | null; sound: string; hour12: boolean }) {
    this.hi = sc.tier === 'high';
    this.night = sc.sky.night; this.hour = sc.sky.hour;
    const s = this.scene;
    s.background = new THREE.Color(0x0a0806);
    this.M = new Mats(this.hi);
    this.m = roomMats(this.M);
    const k = celKnobs(s);
    k.keyBands = 0.25; k.lampBands = 0.2; k.fill = 0.5; k.rim = 0.6; k.spotKey = 1; k.tint.setRGB(0.3, 0.34, 0.5);
    try {
      this.pmrem = new THREE.PMREMGenerator(sc.renderer);
      const env = this.pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      s.environment = env;
      s.environmentIntensity = 0.1;
      this.M.keep(env);
    } catch { /* plain lights only */ }
    s.add(this.fx.group);
    this.fx.setLight(new THREE.Color(1, 0.86, 0.7));

    // ---- the room and its furniture
    const room = buildRoom(this.M, this.m);
    s.add(room);
    room.traverse((x) => { const me = x as THREE.Mesh; if (me.isMesh && Math.abs(me.position.z - R.z0) < 0.01 && !me.userData.blob) me.castShadow = true; });
    const bed = buildBed(this.m); s.add(bed);
    const table = buildTable(this.m); table.position.set(T.x, 0, T.z); s.add(table);
    this.lamp = buildLamp(this.m); this.lamp.group.position.copy(top(ON.lamp)); this.lamp.group.rotation.y = (5 * Math.PI) / 4; s.add(this.lamp.group); // the chain hangs on the bed side
    this.player = buildCabinet(this.m, this.M); this.player.group.position.set(R.cab.x, 0, R.cab.z); s.add(this.player.group);
    const shelf = buildShelf(this.m); shelf.position.set(R.shelf.x, 0, R.shelf.z); s.add(shelf);
    s.add(buildPrint(this.m, this.M));
    // a couple of books and a little brass lantern-less tealight on the sill
    // the phone, lit, lying on the table
    this.phoneScreen = new PhoneScreen(o.wakeMin === null ? '07:00' : `${Math.floor(o.wakeMin / 60)}:${String(o.wakeMin % 60).padStart(2, '0')}`, o.hour12);
    try { this.phoneScreen.draw(30); } catch { /* fonts not ready: a plain screen */ }
    this.phone = buildPhone(this.m, this.M, this.phoneScreen.canvas);
    this.phone.group.position.copy(top(ON.phone)); this.phone.group.rotation.y = 0.18;
    s.add(this.phone.group);
    this.buildPhoneBed();

    // ---- the window onto the real world
    const W = R.win;
    const rect = { cx: W.cx, y0: W.y0, y1: WIN_TOP, w: W.w, z: GLASS_Z };
    const port = typeof sc.renderView === 'function' ? sc : null;
    const d = new THREE.Vector3(-0.66, 0, 1).normalize();
    const res: [number, number] = sc.tier === 'high' ? [576, 800] : sc.tier === 'medium' ? [448, 620] : [352, 484];
    this.win = new WindowView(port, rect, { x: HOUSE.x + d.x * (HOUSE.r + 0.7), y: 6.4, z: HOUSE.z + d.z * (HOUSE.r + 0.7), dir: d, scale: 1.5 }, res, sc.tier === 'high' ? 1 : sc.tier === 'medium' ? 2 : 3);
    this.winMat = this.M.keep(new THREE.MeshBasicMaterial({ map: this.win.rt ? this.win.rt.texture : this.M.keep(skyTexture(this.night)), toneMapped: true }));
    if (this.win.rt) {
      // the world beyond the old glass is a touch out of focus: a small rotated-disc blur
      const texel = new THREE.Vector2(1.7 / res[0], 1.7 / res[1]);
      this.winMat.onBeforeCompile = (sh) => {
        sh.uniforms.uTexel = { value: texel };
        sh.fragmentShader = 'uniform vec2 uTexel;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
          vec4 acc = texture2D(map, vMapUv) * 2.0;
          for (int i = 0; i < 6; i++) { float a = float(i) * 1.0472 + 0.4; acc += texture2D(map, vMapUv + vec2(cos(a), sin(a)) * uTexel); }
          diffuseColor *= acc / 8.0;`);
      };
      this.winMat.customProgramCacheKey = () => 'bd-window-blur';
    }
    const gg = new THREE.ShapeGeometry(windowShape(), 32);
    { const p = gg.attributes.position as THREE.BufferAttribute, uv = gg.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - (W.cx - W.w / 2)) / W.w, (p.getY(i) - W.y0) / (WIN_TOP - W.y0)); }
    const glass = new THREE.Mesh(gg, this.winMat);
    glass.position.z = GLASS_Z;
    s.add(glass);
    // a faint reflection on the glass (the lamp and the room catch in it)
    const sheen = new THREE.Mesh(gg, this.M.phys({ color: 0xffffff, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.08, depthWrite: false, envMapIntensity: 2 }));
    sheen.position.z = GLASS_Z + 0.004;
    s.add(sheen);

    // ---- the light
    this.hemi = new THREE.HemisphereLight(0x8d9ec0, 0x3a2618, 0.2);
    s.add(this.hemi);
    this.moon = new THREE.SpotLight(0xa8bcff, 4, 0, 0.36, 0.5, 0);
    this.moon.position.set(W.cx + 1.4, 3.9, GLASS_Z - 2.6);
    this.moon.target.position.set(W.cx - 0.45, 0, -0.15);
    this.moon.castShadow = true;
    const ms = this.hi ? 2048 : 1024;
    this.moon.shadow.mapSize.set(ms, ms);
    this.moon.shadow.camera.near = 1; this.moon.shadow.camera.far = 9;
    this.moon.shadow.bias = -0.0005; this.moon.shadow.normalBias = 0.02; this.moon.shadow.radius = 3;
    s.add(this.moon, this.moon.target);
    this.skyFill = new THREE.SpotLight(0x9fb4e8, 0.6, 7, 1.2, 1, 1.4);
    this.skyFill.position.set(W.cx, 1.7, R.z0 - 0.1);
    this.skyFill.target.position.set(W.cx - 0.4, 0.4, 1.2);
    s.add(this.skyFill, this.skyFill.target);
    const bulb = this.lamp.group.localToWorld(this.lamp.bulb.clone());
    this.lampSpot = new THREE.SpotLight(0xffc27a, 3, 4, 1.2, 0.85, 2);
    this.lampSpot.position.copy(bulb).add(V(0, -0.04, 0));
    this.lampSpot.target.position.copy(bulb).add(V(0.1, -1, 0.15));
    this.lampSpot.castShadow = true;
    this.lampSpot.shadow.mapSize.set(this.hi ? 1024 : 512, this.hi ? 1024 : 512);
    this.lampSpot.shadow.camera.near = 0.05; this.lampSpot.shadow.camera.far = 4;
    this.lampSpot.shadow.bias = -0.001; this.lampSpot.shadow.normalBias = 0.01; this.lampSpot.shadow.radius = 4;
    s.add(this.lampSpot, this.lampSpot.target);
    this.lampGlow = new THREE.PointLight(0xffb868, 1, 4.5, 2);
    this.lampGlow.position.copy(bulb).add(V(0, 0.08, 0));
    s.add(this.lampGlow);
    this.candle = new THREE.PointLight(0xff9a48, 0.5, 3, 2);
    s.add(this.candle);
    this.fill = new THREE.PointLight(0xffd2a0, 0.35, 8, 1.2);
    this.fill.position.set(0.2, 1.9, 2.6);
    s.add(this.fill);
    this.beam = new Beam(this.hi ? 160 : 70);
    this.beam.aim(V(W.cx + 0.15, 1.65, R.z0 - 0.1), V(W.cx - 0.5, 0.0, -0.1));
    s.add(this.beam.group);

    // ---- the owl, sitting up on the bed beside the table
    this.owl = new OwlActor(o.look, { fx: (kk, p, n) => this.owlFx(kk, p, n), sound: (id) => sceneSound('owl_' + id) });
    this.owl.node.scale.setScalar(OWL_H / Math.max(0.2, this.owl.height));
    this.owl.node.position.copy(OWL_AT);
    this.owl.node.rotation.y = 0.32;
    this.owl.pose = 'stand';
    this.owl.setMood('sleepy');
    s.add(this.owl.node);
    const osh = contact(0.42, 0.36, 0.45); osh.position.copy(OWL_AT).add(V(0, 0.004, 0)); s.add(osh);

    this.layoutHits();
    this.setSound(o.sound);
    this.ready = this.load(o.drink, o.wakeMin);
  }

  // ---------------------------------------------------------------- building

  private async load(drink: 'coffee' | 'tea', wake: number | null) {
    const fit = (obj: THREE.Object3D, size: number, axis: 'y' | 'xz') => {
      obj.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(obj), sz = b.getSize(V()), c = b.getCenter(V());
      const k = size / (axis === 'y' ? sz.y : Math.max(sz.x, sz.z));
      const g = new THREE.Group();
      obj.scale.multiplyScalar(k);
      obj.position.set(-c.x * k, -b.min.y * k, -c.z * k);
      g.add(obj);
      g.userData.shared = true;
      return g;
    };
    const shadows = (o: THREE.Object3D) => o.traverse((x) => { const me = x as THREE.Mesh; if (me.isMesh) { me.castShadow = true; me.receiveShadow = true; } });
    const [clock, cnd, cp] = await Promise.all([
      alarmClockModel({ shadows: true }).catch((e) => { console.warn('bedroom clock failed', e); return null; }),
      candleProp(false).catch((e) => { console.warn('bedroom candle failed', e); return null; }),
      cupProp(drink).catch((e) => { console.warn('bedroom cup failed', e); return null; }),
    ]);
    if (this.gone) return;
    if (clock) {
      this.clock = clock;
      const g = fit(clock.root, 0.15, 'y');
      this.clockGroup.add(g);
      this.clockGroup.position.copy(top(ON.clock));
      this.clockGroup.rotation.y = -0.28;
      shadows(g);
      // the domed glass must neither shade the dial nor go dark: a thin clear coat that only catches highlights
      const glassMat = this.M.keep(new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.12, depthWrite: false, envMapIntensity: 2.2, clearcoat: 1 }));
      for (const o of clock.glass) { const me = o as THREE.Mesh; me.castShadow = false; me.receiveShadow = false; me.material = glassMat; }
      const sh = contact(0.16, 0.12, 0.6); sh.position.y = 0.002; this.clockGroup.add(sh);
      this.scene.add(this.clockGroup);
      this.setTimes(wake);
    }
    if (cnd) {
      // the model's own flame is a still mesh: hide it and light a living one in its place
      let fl: THREE.Mesh | null = null;
      cnd.traverse((x) => { const me = x as THREE.Mesh; if (me.isMesh && /flame/i.test((me.material as THREE.Material).name)) fl = me; });
      const g = fit(cnd, 0.2, 'y');
      g.position.copy(top(ON.candle));
      g.rotation.y = -0.6;
      shadows(g);
      this.scene.add(g);
      g.updateMatrixWorld(true);
      const flameMesh = fl as THREE.Mesh | null;
      let base = g.localToWorld(V(0, 0.19, 0)), fh = 0.04;
      if (flameMesh) {
        const fb = new THREE.Box3().setFromObject(flameMesh);
        base = V((fb.min.x + fb.max.x) / 2, fb.min.y, (fb.min.z + fb.max.z) / 2);
        fh = Math.max(0.025, (fb.max.y - fb.min.y) * 1.15);
        flameMesh.visible = false;
        flameMesh.castShadow = false;
      }
      this.flame = new Flame(fh);
      this.flame.group.position.copy(base);
      this.scene.add(this.flame.group);
      this.flamePos.copy(base).add(V(0, fh * 0.55, 0));
      this.candle.position.copy(this.flamePos);
      const sh = contact(0.14, 0.14, 0.55); sh.position.copy(top(ON.candle)).add(V(0, 0.002, 0)); this.scene.add(sh);
    }
    if (cp) {
      const g = fit(cp, 0.15, 'xz');
      g.position.copy(top(ON.cup));
      g.rotation.y = 0.5;
      shadows(g);
      this.scene.add(g);
      g.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(g);
      this.steam = new Steam(0.03);
      // over the cup's bowl (the handle sticks out to one side: the bowl is the taller part's middle)
      let bowl: THREE.Box3 | null = null;
      g.traverse((x) => { const me = x as THREE.Mesh; if (me.isMesh && /cup/i.test(me.name)) bowl = new THREE.Box3().setFromObject(me); });
      const bb = (bowl as THREE.Box3 | null) ?? b;
      this.steam.group.position.set((bb.min.x + bb.max.x) / 2, b.max.y - 0.004, (bb.min.z + bb.max.z) / 2);
      this.scene.add(this.steam.group);
      const sh = contact(0.2, 0.2, 0.5); sh.position.copy(top(ON.cup)).add(V(0, 0.002, 0)); this.scene.add(sh);
    }
    this.layoutHits();
    // prewarm: compile every material and fill the window once before the first visible frame
    try { this.sc.renderer.compile(this.scene, this.camera); } catch { /* compiled on first draw */ }
    this.applyCamera(0, true);
    this.win.update(this.camera.position, true);
  }

  /** The oak "phone bed": a felt-lined box with a hinged lid, a brass hasp, a padlock and its key (hidden until bedtime). */
  private buildPhoneBed() {
    const m = this.m, M = this.M;
    const felt = M.std({ map: M.photo('felt', '#2c5a40'), roughness: 1 });
    const oak = M.std({ map: M.photo('oak'), color: 0xffffff, roughness: 0.5 });
    const bx = new Batch(), bw = 0.12, bh = 0.05, bd = 0.2;
    bx.add(oak, at(bbox(bw, 0.012, bd, { r: 0.003, k: 2 }), 0, 0, 0));
    bx.add(oak, at(bbox(0.012, bh, bd, { r: 0.003, k: 2 }), -bw / 2 + 0.006, 0, 0)); bx.add(oak, at(bbox(0.012, bh, bd, { r: 0.003, k: 2 }), bw / 2 - 0.006, 0, 0));
    bx.add(oak, at(bbox(bw, bh, 0.012, { r: 0.003, k: 2 }), 0, 0, -bd / 2 + 0.006)); bx.add(oak, at(bbox(bw, bh, 0.012, { r: 0.003, k: 2 }), 0, 0, bd / 2 - 0.006));
    bx.add(felt, at(bbox(bw - 0.026, 0.004, bd - 0.026), 0, 0.012, 0));
    bx.add(m.brass, at(bbox(0.016, 0.02, 0.004, { r: 0.002 }), 0, bh - 0.026, bd / 2 + 0.002));
    bx.add(m.brass, at(new THREE.TorusGeometry(0.007, 0.002, 8, 16), 0, bh - 0.02, bd / 2 + 0.006));
    this.box.add(bx.build('phonebox'));
    const lb = new Batch();
    lb.add(oak, at(bbox(bw + 0.004, 0.012, bd + 0.004, { r: 0.004, k: 2 }), 0, 0, bd / 2));
    lb.add(m.brass, at(bbox(0.016, 0.004, 0.028, { r: 0.002 }), 0, 0.01, bd - 0.004));
    lb.add(m.brass, at(bbox(0.016, 0.03, 0.004, { r: 0.002 }), 0, -0.02, bd + 0.009));
    this.lid.add(lb.build('lid'));
    this.lid.position.set(0, bh, -bd / 2);
    this.lid.rotation.x = -1.9;
    this.box.add(this.lid);
    const brass = m.brass, chrome = m.chrome, black = m.black;
    this.lock.add(new THREE.Mesh(bbox(0.03, 0.026, 0.012, { r: 0.005, center: true }), brass));
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.002, 10).rotateX(Math.PI / 2), black); hole.position.set(0, -0.003, 0.0065); this.lock.add(hole);
    const sh = new THREE.Mesh(new THREE.TorusGeometry(0.01, 0.0027, 10, 24, Math.PI), chrome); sh.position.y = 0.013;
    const legL = new THREE.Mesh(cyl(0.0027, 0.01, 8), chrome); legL.position.set(-0.01, 0.003, 0);
    const legR = new THREE.Mesh(cyl(0.0027, 0.017, 8), chrome); legR.position.set(0.01, -0.004, 0);
    this.shackle.add(sh, legL, legR);
    this.shackle.position.y = 0.012;
    this.lock.add(this.shackle);
    const kb = new Batch();
    kb.add(brass, at(new THREE.TorusGeometry(0.007, 0.002, 8, 18), 0, 0, 0.022, Math.PI / 2));
    kb.add(brass, at(cyl(0.0015, 0.016, 8).rotateX(Math.PI / 2), 0, 0, 0));
    this.key.add(kb.build('key'));
    this.key.position.set(0, -0.003, 0.005);
    this.key.visible = false;
    this.lock.add(this.key);
    this.lock.visible = false;
    this.box.add(this.lock);
    this.box.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh) { me.castShadow = true; me.receiveShadow = true; } });
    this.box.position.copy(top(ON.box));
    this.box.rotation.y = 0.12;
    this.box.visible = false;
    this.scene.add(this.box);
  }

  private owlFx(k: OwlFx, p: THREE.Vector3, n = 3) {
    const kind = ({ feather: 'feathers', zzz: 'zzz', heart: 'hearts', note: 'notes', sparkle: 'sparkle', dust: 'dust', tear: 'dots' } as const)[k];
    this.fx.burst(kind, p.x, p.y, p.z, n);
  }

  /** the tap areas, generous for fingers */
  private layoutHits() {
    const box = (c: THREE.Vector3, s: THREE.Vector3) => new THREE.Box3().setFromCenterAndSize(c, s);
    const cl = top(ON.clock);
    this.hits.set('clock', box(cl.clone().add(V(0, 0.08, 0)), V(0.24, 0.22, 0.22)));
    this.hits.set('phone', box(top(ON.phone).add(V(0, 0.02, 0)), V(0.15, 0.08, 0.22)));
    const pl = V(R.cab.x, R.cab.h + 0.08, R.cab.z);
    this.hits.set('sound', box(pl, V(0.6, 0.26, 0.5)));
    const lp = this.lamp.group.localToWorld(V(0, 0.3, 0));
    this.hits.set('lamp', box(lp, V(0.4, 0.5, 0.4)));
  }

  // ---------------------------------------------------------------- what the sleep screen sets

  /** Hands at the time now, the red alarm hand at the wake time (null: no alarm). */
  setTimes(wakeMin: number | null) {
    const d = new Date();
    this.clock?.set(d.getHours() * 60 + d.getMinutes(), wakeMin ?? undefined);
  }
  /** The record plays (any sound) or stops (silence); the label takes the sound's colour. */
  setSound(id: string) {
    if (id === this.soundId && this.spinWant === (id === 'none' ? 0 : 1)) return;
    this.soundId = id;
    this.spinWant = id === 'none' ? 0 : 1;
    paintLabel(this.M, this.player.label, LABEL[id] ?? '#7a4a3a');
  }
  /** Is the phone listening tonight (its screen glows a little brighter)? */
  /** The wind-down's "dim the lights": the lamp turned low (until the chain puts it out). */
  setDim(on: boolean) { if (this.lampWant > 0) this.lampWant = on ? 0.42 : 1; }
  setTracking(on: boolean) { this.phone.screen.color.setScalar(on ? 0.8 : 0.45); }
  /** Where the camera looks; `free` is the part of the screen left clear for it. */
  go(spot: Spot, free?: Free) {
    this.spot = spot;
    if (free) this.free = free;
  }
  setFree(free: Free) { this.free = free; }
  /** Screen position (CSS px) of a control's label point, and whether it is in view. */
  anchor(h: Hot | 'owl'): { x: number; y: number; on: boolean } {
    let p: THREE.Vector3;
    if (h === 'owl') p = this.owl.node.position.clone().add(V(0, OWL_H * 1.05, 0));
    else if (h === 'lamp') p = this.lamp.pull.getWorldPosition(V()).add(V(0, -0.03, 0));
    else if (h === 'clock') p = top(ON.clock).add(V(0, -0.015, T.d / 2 - ON.clock.z + 0.01));
    else if (h === 'phone') p = top(ON.phone).add(V(0, 0.01, 0.02));
    else p = V(R.cab.x - 0.04, R.cab.h + 0.12, R.cab.z);
    const q = p.project(this.camera);
    return { x: (q.x * 0.5 + 0.5) * innerWidth, y: (-q.y * 0.5 + 0.5) * innerHeight, on: q.z < 1 && Math.abs(q.x) < 1.05 && Math.abs(q.y) < 1.05 };
  }

  // ---------------------------------------------------------------- the camera

  private shotOf(spot: Spot): Shot {
    const portrait = this.camera.aspect < 0.85;
    switch (spot) {
      case 'room': return portrait ? { target: V(-0.33, 1.02, -1.2), yaw: 0.05, pitch: 0.12, fit: [2.05, 1.6] } : { target: V(-0.25, 1.05, -1.05), yaw: 0.06, pitch: 0.12, fit: [3.3, 2.1] };
      case 'dark': return portrait ? { target: V(-0.55, 0.9, -1.25), yaw: 0.1, pitch: 0.12, fit: [1.6, 1.3] } : { target: V(-0.45, 0.95, -1.15), yaw: 0.12, pitch: 0.12, fit: [2.6, 1.6] };
      case 'clock': return { target: top(ON.clock).add(V(-0.02, 0.075, 0)), yaw: -0.22, pitch: 0.24, fit: [0.42, 0.3] };
      case 'phone': return { target: top(ON.phone).add(V(0, 0.02, 0)), yaw: 0.16, pitch: 0.82, fit: [0.34, 0.26] };
      case 'sound': return { target: V(R.cab.x - 0.02, R.cab.h + 0.06, R.cab.z + 0.02), yaw: -0.2, pitch: 0.5, fit: [0.6, 0.4] };
      case 'lock': return { target: top(ON.box).add(V(0, 0.05, 0)), yaw: 0.14, pitch: 0.48, fit: [0.5, 0.34] };
      case 'pack': return { target: OWL_AT.clone().add(V(0.15, 0.34, 0)), yaw: 0.2, pitch: 0.12, fit: [1.2, 0.95] };
    }
  }

  private applyCamera(dt: number, snap = false) {
    const cam = this.camera, s = this.shotOf(this.spot), f = this.free;
    const fw = Math.max(0.2, f.x1 - f.x0), fh = Math.max(0.2, f.y1 - f.y0);
    const ax = f.x0 + f.x1 - 1, ay = 1 - (f.y0 + f.y1);
    const vf = (cam.fov * Math.PI) / 360, hf = Math.atan(Math.tan(vf) * cam.aspect);
    const dist = Math.max(s.fit[1] / fh / 2 / Math.tan(vf), s.fit[0] / fw / 2 / Math.tan(hf));
    const c = this.cur, v = this.vel;
    if (snap || this.snapNext) {
      this.snapNext = false;
      c.target.copy(s.target); c.yaw = s.yaw; c.pitch = s.pitch; c.dist = dist; c.ax = ax; c.ay = ay;
      v.target.set(0, 0, 0); v.yaw = v.pitch = v.dist = v.ax = v.ay = 0;
    } else {
      // a critically damped glide: eases in and out, never overshoots
      const K = 9, D = 2 * Math.sqrt(K), h = Math.min(dt, 1 / 30);
      const step = (x: number, want: number, vv: number): [number, number] => { const a = (want - x) * K - vv * D; vv += a * h; return [x + vv * h, vv]; };
      [c.yaw, v.yaw] = step(c.yaw, s.yaw, v.yaw);
      [c.pitch, v.pitch] = step(c.pitch, s.pitch, v.pitch);
      [c.dist, v.dist] = step(c.dist, dist, v.dist);
      [c.ax, v.ax] = step(c.ax, ax, v.ax);
      [c.ay, v.ay] = step(c.ay, ay, v.ay);
      for (const k of ['x', 'y', 'z'] as const) { const [x, vv] = step(c.target[k], s.target[k], v.target[k]); c.target[k] = x; v.target[k] = vv; }
    }
    // breathing: a slow idle drift, a touch of push-in and float
    const t = this.time, close = c.dist < 1.2 ? 0.35 : 1;
    const yaw = c.yaw + (Math.sin(t * 0.19) * 0.016 + Math.sin(t * 0.41 + 1) * 0.005) * close;
    const pitch = c.pitch + (Math.sin(t * 0.23 + 2) * 0.008 + Math.sin(t * 0.6) * 0.002) * close;
    const dd = c.dist * (1 + Math.sin(t * 0.13) * 0.012 * close);
    const cp = Math.cos(pitch);
    cam.position.set(c.target.x + Math.sin(yaw) * cp * dd, c.target.y + Math.sin(pitch) * dd + Math.sin(t * 0.5) * 0.003 * close, c.target.z + Math.cos(yaw) * cp * dd);
    cam.position.x = THREE.MathUtils.clamp(cam.position.x, R.x0 + 0.15, R.x1 - 0.15);
    cam.position.y = THREE.MathUtils.clamp(cam.position.y, 0.2, R.H - 0.15);
    cam.position.z = Math.min(cam.position.z, R.z1 - 0.15);
    cam.up.set(0, 1, 0);
    cam.lookAt(c.target);
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
    cam.projectionMatrix.elements[8] = -c.ax;
    cam.projectionMatrix.elements[9] = -c.ay;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    // depth of field on what the camera looks at
    const fd = cam.position.distanceTo(c.target);
    this.look.focus = fd;
    this.look.focusRange = Math.max(0.35, fd * 0.55);
    this.look.blur = fd < 1.2 ? 0.5 : 0.34;
    this.look.focusAt = [c.ax * 0.5 + 0.5, c.ay * 0.5 + 0.5];
  }

  resize(w: number, h: number) {
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 0.85 ? 50 : 40;
    this.camera.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------- input

  pointer(type: 'down' | 'move' | 'up', x: number, y: number, ray: THREE.Ray): boolean {
    if (type === 'down') { this.down = { x, y }; return true; }
    const hit = this.pick(ray);
    if (type === 'move') {
      if (hit !== this.hover) { this.hover = hit; this.onHover?.(hit); this.sc.renderer.domElement.style.cursor = hit ? 'pointer' : ''; }
      return true;
    }
    const d = this.down; this.down = null;
    if (d && Math.hypot(x - d.x, y - d.y) < 14 && hit) this.onTap?.(hit);
    return true;
  }
  private pick(ray: THREE.Ray): Hot | null {
    let best: Hot | null = null, bd = Infinity;
    const p = V();
    for (const [h, b] of this.hits) if (ray.intersectBox(b, p)) { const d = p.distanceTo(ray.origin); if (d < bd) { bd = d; best = h; } }
    return best;
  }

  // ---------------------------------------------------------------- the moments

  private wait(sec: number) { return new Promise<void>((r) => setTimeout(r, sec * 1000)); }
  private tween(sec: number, f: (k: number) => void): Promise<void> {
    return new Promise((res) => { let t = 0; this.tweens.push((dt) => { t += dt; const k = Math.min(1, t / sec); f(k); if (k >= 1) { res(); return true; } return false; }); });
  }

  /** A little tug on the lamp's chain (a press that isn't the goodnight). */
  nudgeChain() { this.chainV += 1.6; }
  private chainA = 0;
  private chainV = 0;
  private chainPull = 0;

  /** Pull the chain: click, the lamp goes out; the candle and the moon are left. */
  async pullLamp() {
    sound.play('ui_toggle', { volume: 0.5, rate: 0.8 });
    await this.tween(0.18, (k) => { this.chainPull = Math.sin(k * Math.PI) * 0.035; });
    sound.play('clock_tick', { volume: 0.5 });
    this.chainV += 2.4;
    this.lampWant = 0;
    this.owl.setMood('sleepy');
    this.owl.play('yawn');
    this.go('dark');
    await this.wait(1.5);
  }

  /** The phone goes to bed: its box appears, it slides in face down, the lid shuts, the padlock clicks. */
  async playLock() {
    const owl = this.owl;
    this.go('lock');
    const ph = this.phone.group, home = ph.position.clone(), r0 = ph.rotation.clone();
    this.lid.rotation.x = -1.9; this.lock.visible = false; this.key.visible = false; this.shackle.position.y = 0.012; this.key.rotation.z = 0;
    this.box.visible = true;
    this.box.scale.setScalar(0.001);
    const bw = this.box.getWorldPosition(V());
    this.fx.burst('puffs', bw.x, bw.y + 0.04, bw.z, 5);
    sound.play('pop_puff', { volume: 0.35 });
    // the phone lifts off the table first, then the box blooms underneath it
    await this.tween(0.45, (k) => { const e = smooth(k); ph.position.set(home.x, home.y + e * 0.12, home.z + e * 0.02); ph.rotation.set(r0.x, r0.y, r0.z + Math.PI * e * 0.5); this.box.scale.setScalar(Math.max(0.001, smooth(k * 1.4))); });
    owl.lookAt = bw.clone();
    owl.setMood('determined', 3);
    owl.play('peck');
    sound.play('ui_drag', { volume: 0.35 });
    const inBox = this.box.localToWorld(V(0, 0.018, 0));
    const from = ph.position.clone();
    await this.tween(0.6, (k) => {
      const e = smooth(k);
      ph.position.lerpVectors(from, inBox, e);
      ph.position.y += Math.sin(k * Math.PI) * 0.03;
      ph.rotation.set(r0.x, THREE.MathUtils.lerp(r0.y, this.box.rotation.y, e), r0.z + Math.PI * (0.5 + 0.5 * e));
      this.phone.screen.color.setScalar(0.75 * (1 - e));
    });
    sound.play('place_soft', { volume: 0.45 });
    await this.wait(0.15);
    sound.play('drawer_close', { volume: 0.4, rate: 1.3 });
    await this.tween(0.35, (k) => { this.lid.rotation.x = -1.9 * (1 - k * k); });
    const lp = V(0, 0.022, 0.112);
    this.lock.visible = true;
    sound.play('whoosh_soft', { volume: 0.25, rate: 1.4 });
    await this.tween(0.45, (k) => { const e = 1 - (1 - k) ** 3; this.lock.position.lerpVectors(lp.clone().add(V(0, 0.2, 0.04)), lp, e); this.lock.rotation.z = Math.sin(k * 9) * 0.25 * (1 - k); });
    sound.play('place_metal', { volume: 0.5 });
    await this.wait(0.25);
    this.key.visible = true;
    await this.tween(0.25, (k) => { this.key.position.z = 0.026 - 0.021 * k; });
    owl.play('peck');
    await this.wait(0.22);
    sound.play('clock_wind', { volume: 0.5 });
    await this.tween(0.4, (k) => { this.key.rotation.z = (-Math.PI / 2) * smooth(k); });
    await this.tween(0.12, (k) => { this.shackle.position.y = 0.012 * (1 - k); });
    sound.play('stamp', { volume: 0.35, rate: 1.6 });
    setTimeout(() => sound.play('sparkle', { volume: 0.45 }), 120);
    const lw = this.lock.getWorldPosition(V());
    this.fx.burst('glints', lw.x, lw.y, lw.z, 3);
    this.fx.burst('motes', lw.x, lw.y, lw.z, 6);
    owl.lookAt = null;
    owl.setMood('proud', 2.5);
    await this.wait(0.3);
    owl.play('nod');
    await this.wait(0.8);
  }

  /** Ready for the trip: a spin, a puff of feathers, and the trail backpack is on. */
  async playPack(trip: OwlLook) {
    const owl = this.owl;
    this.go('pack');
    await this.wait(0.5);
    owl.setMood('excited', 3);
    owl.play('spin');
    sound.play('whoosh_cloth', { volume: 0.45 });
    await this.wait(0.55);
    owl.rebuild(trip);
    owl.node.scale.setScalar(OWL_H / Math.max(0.2, owl.height));
    const p = owl.node.position;
    this.fx.burst('puffs', p.x, p.y + OWL_H * 0.5, p.z, 7);
    this.fx.burst('motes', p.x, p.y + OWL_H * 0.6, p.z, 8);
    sound.play('tp_shimmer', { volume: 0.35 });
    sound.play('fabric', { volume: 0.4 });
    await this.wait(0.5);
    owl.play('flap');
    owl.setMood('determined', 2.5);
    await this.wait(1.0);
  }

  // ---------------------------------------------------------------- frame

  update(dt: number) {
    if (this.gone) return;
    dt = Math.min(dt, 0.1);
    this.time += dt;
    const t = this.time;
    for (let i = this.tweens.length - 1; i >= 0; i--) if (this.tweens[i](dt)) this.tweens.splice(i, 1);
    this.stepLight(dt, t);
    // the lamp chain swings on its pivot (a pendulum, nudged by pulls)
    this.chainV += (-this.chainA * 40 - this.chainV * 1.6) * dt;
    this.chainA += this.chainV * dt;
    this.lamp.chain.rotation.set(this.chainA * 0.5, 0, this.chainA + Math.sin(t * 0.8) * 0.015);
    this.lamp.chain.position.y = 0.345 - this.chainPull;
    // the record turns at 33 rpm when a sound is on, and the arm swings across
    this.spin += (this.spinWant - this.spin) * Math.min(1, dt * 1.5);
    this.player.platter.rotation.y -= this.spin * dt * (33.3 / 60) * Math.PI * 2;
    this.armK += (this.spinWant - this.armK) * Math.min(1, dt * 2.2);
    this.player.arm.rotation.y = -0.58 * smooth(this.armK);
    this.owl.dark = 0.35 + this.night * 0.4;
    this.owl.update(dt);
    this.fx.update(dt, t);
    this.applyCamera(dt);
    this.win.update(this.camera.position);
  }

  private stepLight(dt: number, t: number) {
    // follow the world's hour slowly (it can change while the screen is open)
    this.night += (this.sc.sky.night - this.night) * Math.min(1, dt * 0.5);
    this.hour = this.sc.sky.hour;
    const night = this.night, day = 1 - night;
    this.lampK += (this.lampWant - this.lampK) * Math.min(1, dt * (this.lampWant < this.lampK ? 7 : 3));
    const L = this.lampK;
    const n1 = Math.sin(t * 9.1) * 0.5 + Math.sin(t * 23.7) * 0.3 + Math.sin(t * 3.3) * 0.2;
    const flick = 0.85 + n1 * 0.12 + (Math.random() - 0.5) * 0.04;
    // window light: the moon (or the sun by day), its beam and the cool sky fill
    const wl = windowLight(night, this.hour);
    this.moon.color.copy(wl.col);
    this.moon.intensity = THREE.MathUtils.lerp(6, 3.2, night) * (1 + (1 - L) * 0.25 * night);
    this.skyFill.color.copy(wl.col).lerp(new THREE.Color(0x9fb4e8), night * 0.5);
    this.skyFill.intensity = THREE.MathUtils.lerp(2.2, 0.5, night);
    this.hemi.intensity = THREE.MathUtils.lerp(0.4, 0.035, night);
    this.beam.update(t, wl.col, THREE.MathUtils.lerp(0.06, 0.075, night) * (1 + (1 - L) * 0.4), this.sc.renderer.getPixelRatio() * innerHeight * 0.0042);
    // the lamp: a warm cone down on the table, a soft glow round the room, the shade lit from inside
    this.lampSpot.intensity = 2.6 * L;
    this.lampGlow.intensity = (0.7 + night * 0.25) * L;
    (this.m.shade.emissive as THREE.Color).setRGB(1, 0.7, 0.38);
    this.m.shade.emissiveIntensity = 0.55 * L;
    this.lamp.glow.visible = L > 0.01;
    this.m.shadeGlow.color.setRGB(2.6 * L, 1.9 * L, 1.1 * L);
    this.fill.intensity = (0.03 + day * 0.25) * (0.4 + L * 0.6);
    // the candle
    this.candle.intensity = 0.5 * flick * (1 + (1 - L) * 0.6);
    this.candle.position.copy(this.flamePos).add(V(Math.sin(t * 7.3) * 0.004, 0, Math.cos(t * 5.1) * 0.004));
    this.flame?.update(t, flick);
    if (this.steam) {
      const lc = new THREE.Color(0.9, 0.82, 0.72).multiplyScalar(0.45 + L * 0.4 + day * 0.25);
      this.steam.update(t, lc);
    }
    // the window: the world outside a touch brighter at night (the grade in the room is lower than the world's)
    this.winMat.color.setScalar(THREE.MathUtils.lerp(1.0, 1.6, night));
    // the grade: deeper and cooler once the lamp is out
    this.look.exposure = THREE.MathUtils.lerp(1.0, 1.0, night) * (1 + (1 - L) * 0.3);
    this.look.warm = 0.06 - (1 - L) * 0.04;
    this.look.vignette = 0.34 + (1 - L) * 0.12;
  }

  dispose() {
    if (this.gone) return;
    this.gone = true;
    this.sc.renderer.domElement.style.cursor = '';
    this.steam?.dispose(); this.flame?.dispose(); this.beam.dispose(); this.win.dispose();
    this.owl.dispose();
    this.fx.dispose();
    this.pmrem?.dispose();
    const skip = new Set<THREE.Object3D>();
    this.scene.traverse((o) => { if (o.userData.shared) o.traverse((c) => skip.add(c)); });
    this.scene.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh && !skip.has(me)) { me.geometry?.dispose(); if (me.userData.blob) (me.material as THREE.Material).dispose(); } });
    this.M.dispose();
    this.scene.clear();
  }
}
