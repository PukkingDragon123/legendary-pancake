// [cine18] The cinematic set: a small 3D stage the director films the big moments on, drawn through the game's own
// post chain (bloom, depth of field, ink, grade; its `look` is driven per shot). Two sets, both built from the real
// models and textures the game already ships:
//   - 'room': a corner of Pip's living room in the hollow oak: curved plank walls, a plank floor, a round window with
//     the sky in it and a shaft of light falling through, the round rug, an armchair, a bookshelf, the fireplace, a fern
//     and the moon lamp; day, dawn or night light;
//   - 'workshop': Barnaby's corner of the lodge: log walls, the shop floor, his workbench (in his own frame, so his
//     tools sit on it), the tool board and the timber rack, hanging lanterns.
// Pip is a real OwlActor in the player's look; Barnaby is the real skinned beaver. The set swallows pointer input (a
// tap skips through the overlay) and ticks the director it is given.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { instanceGLB, modelUrl } from '../../gfx/glb.ts';
import { inkMaterial } from '../../gfx/ink.ts';
import { ITEMS } from '../../assets/registry.ts';
import { OwlActor } from '../../owl/actor.ts';
import type { OwlLook } from '../../owl/model.ts';
import { Fx, SPR } from '../fx.ts';
import type { Look } from '../post.ts';
import type { Stage } from '../scene.ts';
import { Beaver } from '../stages/beaver.ts';
import { M, contactShadow, logGeo, merged, mtx } from '../stages/lodgekit.ts';
import { toolBoard, timberRack, workbench } from '../stages/workshop.ts';
import type { Director } from './director.ts';

export type SetKind = 'room' | 'workshop';
export type Light = 'day' | 'dawn' | 'night';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Pip's height on the set (the lodge's scale: Barnaby is about 1.3 tall) */
export const PIP_H = 0.56;

const texLoader = new THREE.TextureLoader();
const texCache = new Map<string, THREE.Texture>();
function houseTex(name: string, rx: number, ry: number): THREE.Texture {
  const key = name + rx + 'x' + ry;
  let t = texCache.get(key);
  if (!t) {
    t = texLoader.load(modelUrl(`house/tex/${name}.webp`));
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.anisotropy = 8;
    texCache.set(key, t);
  }
  return t;
}

/** A soft radial glow card (halos round lamps, the light behind a reveal). */
let haloTex: THREE.Texture | null = null;
export function halo(): THREE.Texture {
  if (haloTex) return haloTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.14)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  haloTex = new THREE.CanvasTexture(c);
  haloTex.colorSpace = THREE.SRGBColorSpace;
  return haloTex;
}
export function haloSprite(color: number, size: number, opacity = 0.6): THREE.Sprite {
  const s = new THREE.Sprite(inkMaterial(new THREE.SpriteMaterial({ map: halo(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }), 'none'));
  s.scale.setScalar(size);
  return s;
}

/** A shaft of light: an open cone, additive, fading along its length and toward its edges (god rays). */
export function lightShaft(len: number, r0: number, r1: number, color: number): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(r0, r1, len, 24, 1, true);
  geo.translate(0, -len / 2, 0);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uCol: { value: new THREE.Color(color) }, uK: { value: 1 }, uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position,1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `uniform vec3 uCol; uniform float uK; uniform float uTime; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){ float e = abs(dot(normalize(vN), normalize(vV))); e = pow(e, 1.6);
        float along = smoothstep(0.0, 0.12, vUv.y) * pow(vUv.y, 0.7);
        float streak = 0.75 + 0.25 * sin(vUv.x * 40.0 + uTime * 0.3) * sin(vUv.x * 17.0 - uTime * 0.2);
        gl_FragColor = vec4(uCol * uK * e * along * streak * 0.32, 1.0); }`,
  });
  inkMaterial(mat, 'none');
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = 5;
  return m;
}

/** The sky seen through the round window (a painted gradient with the sun or stars). */
function skyCanvas(l: Light): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, 0, 128);
  if (l === 'night') { gr.addColorStop(0, '#0d1a3c'); gr.addColorStop(1, '#2a3d72'); }
  else if (l === 'dawn') { gr.addColorStop(0, '#7fa8e0'); gr.addColorStop(0.55, '#f6c98e'); gr.addColorStop(1, '#ffb47a'); }
  else { gr.addColorStop(0, '#5f9fe6'); gr.addColorStop(1, '#bfe0f6'); }
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  if (l === 'night') { for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,250,230,${0.4 + Math.random() * 0.6})`; g.fillRect(Math.random() * 128, Math.random() * 128, 1.5, 1.5); } }
  // a few leaves of the oak's crown across the bottom of the view
  g.fillStyle = l === 'night' ? '#0b1420' : '#3f7a38';
  for (let i = 0; i < 26; i++) { g.beginPath(); g.ellipse(Math.random() * 128, 110 + Math.random() * 22, 8 + Math.random() * 10, 5 + Math.random() * 5, Math.random() * 3, 0, Math.PI * 2); g.fill(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export interface Prop { id: string; h: number; at: [number, number, number]; ry: number }
const ROOM_PROPS: Prop[] = [
  { id: 'roundrug', h: 0.05, at: [0, 0.004, 0.05], ry: Math.PI },
  { id: 'armchair', h: 0.82, at: [-1.32, 0, -0.95], ry: 0.75 },
  { id: 'bookshelf', h: 1.55, at: [-0.55, 0, -1.72], ry: 0.18 },
  { id: 'fireplace', h: 1.05, at: [1.25, 0, -1.38], ry: -0.62 },
  { id: 'fernpot', h: 0.62, at: [0.42, 0, -1.78], ry: 0 },
  { id: 'moonlamp', h: 0.42, at: [-1.62, 0, 0.05], ry: 1.2 },
];

export class CineSet implements Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(35, 1, 0.04, 80);
  readonly fx = new Fx(1400);
  readonly look: Look = { exposure: 1.0, bloom: 0.5, bloomThreshold: 1.1, focus: 2.5, focusRange: 0.9, blur: 0.4, vignette: 0.28, warm: 0.03, saturation: 1.06, vibrance: 0.16, contrast: 1.06, split: 0.28, grain: 0.014, outline: 1, outlineFar: 14 };
  readonly ready: Promise<void>;
  pip: OwlActor | null = null;
  beaver: Beaver | null = null;
  director: Director | null = null;
  /** extra per-frame work for a script */
  readonly tickers = new Set<(dt: number, t: number) => void>();
  // lights a script can drive
  readonly hemi = new THREE.HemisphereLight(0xfff0d8, 0x4a3424, 0.9);
  readonly key = new THREE.SpotLight(0xffe2b0, 26, 12, 0.55, 0.65, 1.6);
  readonly rim = new THREE.DirectionalLight(0xbfd4ff, 1.1);
  readonly fill = new THREE.PointLight(0xffc888, 3, 6, 1.6);
  /** the sun (or moon) coming in through the window */
  readonly sun = new THREE.DirectionalLight(0xffe6b8, 2.2);
  /** a light for the reveal (raised by scripts at the big moment) */
  readonly glow = new THREE.PointLight(0xffd890, 0, 4, 1.6);
  shaft: THREE.Mesh | null = null;
  window: THREE.Object3D | null = null;
  readonly windowAt = V();
  private lamps: { light: THREE.PointLight; halo: THREE.Sprite; base: number; ph: number }[] = [];
  private pmrem: THREE.PMREMGenerator | null = null;
  private env: THREE.Texture | null = null;
  private disposers: (() => void)[] = [];
  /** furniture models loading (the set is ready when they are in) */
  private propLoads: Promise<unknown>[] = [];
  private time = 0;
  private moteT = 0;
  private dead = false;

  constructor(renderer: THREE.WebGLRenderer, readonly kind: SetKind, readonly light: Light, o: { look?: OwlLook; beaver?: boolean; tier?: 'high' | 'medium' | 'low'; /** room furniture to leave out (the reward itself, so it is not in the room twice) */ skip?: string[] } = {}) {
    const s = this.scene;
    s.background = new THREE.Color(kind === 'workshop' ? 0x1a120c : 0x1c130d);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.env = this.pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    s.environment = this.env;
    (s as unknown as { environmentIntensity: number }).environmentIntensity = 0.28;
    // lights
    this.key.position.set(1.6, 3.2, 2.4);
    this.key.target.position.set(0, 0.3, 0);
    this.key.castShadow = true;
    const sm = o.tier === 'low' ? 512 : 1024;
    this.key.shadow.mapSize.set(sm, sm);
    this.key.shadow.bias = -0.0004; this.key.shadow.normalBias = 0.02;
    this.key.shadow.camera.near = 0.5; this.key.shadow.camera.far = 8;
    this.rim.position.set(-2, 2.4, -2.5);
    this.fill.position.set(-1.2, 1.2, 1.6);
    this.sun.position.set(2.2, 3.4, -2.6);
    this.sun.target.position.set(-0.2, 0, 0.4);
    s.add(this.hemi, this.key, this.key.target, this.rim, this.fill, this.sun, this.sun.target, this.glow, this.fx.group);
    if (kind === 'room') this.buildRoom(o.skip ?? []); else this.buildWorkshop();
    this.setLight(light);
    const waits: Promise<unknown>[] = [...this.propLoads];
    if (o.look) {
      const pip = (this.pip = new OwlActor(o.look, {
        fx: (k, at, n) => { if (k === 'sparkle') this.fx.burst('sparkle', at.x, at.y, at.z, n ?? 4); else if (k === 'heart') this.fx.burst('hearts', at.x, at.y, at.z, n ?? 3); else if (k === 'note') this.fx.burst('notes', at.x, at.y, at.z, n ?? 3); else if (k === 'dust') this.fx.burst('dust', at.x, at.y, at.z, n ?? 4); else if (k === 'zzz') this.fx.burst('zzz', at.x, at.y, at.z, n ?? 3); },
      }));
      pip.node.scale.setScalar(PIP_H / Math.max(0.05, pip.height));
      pip.still = false;
      pip.wingMax = 0.45; // close-ups: wings stay near the body
      s.add(pip.node);
      const shadow = contactShadow(PIP_H * 0.95, PIP_H * 0.8, 0.55);
      pip.node.add(shadow);
      shadow.scale.setScalar(1 / pip.node.scale.x);
      waits.push(pip.ready.then(() => { pip.node.traverse((n) => { const m = n as THREE.Mesh; if (m.isMesh) m.castShadow = true; }); }));
    }
    if (o.beaver || kind === 'workshop') {
      const b = (this.beaver = new Beaver());
      b.node.position.set(0, 0, -0.62);
      b.node.scale.setScalar(1.24);
      b.node.add(workbench());
      s.add(b.node);
      waits.push(b.ready);
    }
    this.ready = Promise.race([Promise.allSettled(waits).then(() => undefined), new Promise<void>((r) => setTimeout(r, 15000))]);
  }

  // ---------------------------------------------------------------- building

  private add<T extends THREE.Object3D>(o: T): T { this.scene.add(o); return o; }
  private mesh(geo: THREE.BufferGeometry, mat: THREE.Material, shadows = true): THREE.Mesh {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = shadows; m.receiveShadow = true;
    this.disposers.push(() => geo.dispose());
    return m;
  }

  private buildRoom(skip: string[]) {
    // the floor: the hollow's own planks
    const floorMat = new THREE.MeshStandardMaterial({ map: houseTex('deck', 4, 4), roughness: 0.78, color: 0xe4d8cc });
    const floor = this.mesh(new THREE.CircleGeometry(3.4, 48), floorMat, false);
    floor.rotation.x = -Math.PI / 2;
    this.add(floor);
    // the curved wall of the hollow: vertical boards on the inside of the trunk
    const R = 2.15, H = 2.7, a0 = -Math.PI * 0.62, a1 = Math.PI * 0.62;
    const wallMat = new THREE.MeshStandardMaterial({ map: houseTex('planks', 15, 2.6), roughness: 0.84, color: 0xe6dcd2, side: THREE.BackSide });
    const wall = this.mesh(new THREE.CylinderGeometry(R, R, H, 128, 1, true) /* all the way round: wide shots never see past its end (from outside, the near side is culled) */, wallMat, false);
    wall.position.set(0, H / 2, 0.15);
    this.add(wall);
    // a dark ceiling with a beam, and a skirting rail round the foot of the wall
    const ceil = this.mesh(new THREE.CircleGeometry(R + 0.05, 48), new THREE.MeshStandardMaterial({ color: 0x3a2618, roughness: 0.9 }), false);
    ceil.rotation.x = Math.PI / 2; ceil.position.set(0, H, 0.15);
    this.add(ceil);
    const rail = this.mesh(new THREE.TorusGeometry(R - 0.03, 0.035, 6, 64, a1 - a0), M.board(), false);
    rail.rotation.set(Math.PI / 2, 0, -Math.PI / 2 + a0 - Math.PI / 2 + Math.PI);
    rail.position.set(0, 0.06, 0.15);
    rail.rotation.set(-Math.PI / 2, 0, Math.PI / 2 + a0);
    this.add(rail);
    // the round window, up and to the right, with its sky and a frame of turned oak
    const wa = 0.48, wy = 1.62, wr = 0.38;
    const wx = Math.sin(wa) * (R - 0.03), wz = 0.15 - Math.cos(wa) * (R - 0.03);
    this.windowAt.set(wx, wy, wz);
    const win = new THREE.Group();
    win.position.copy(this.windowAt);
    win.rotation.y = -wa;
    const pane = new THREE.Mesh(new THREE.CircleGeometry(wr, 40), inkMaterial(new THREE.MeshBasicMaterial({ map: skyCanvas(this.light), color: 0xffffff }), 'sil'));
    pane.position.z = 0.012;
    pane.name = 'pane';
    const frame = this.mesh(new THREE.TorusGeometry(wr + 0.035, 0.05, 10, 40), M.board());
    frame.position.z = 0.03;
    const cross = this.mesh(merged([{ geo: new THREE.BoxGeometry(wr * 2, 0.03, 0.03), m: mtx(0, 0, 0.03) }, { geo: new THREE.BoxGeometry(0.03, wr * 2, 0.03), m: mtx(0, 0, 0.03) }]), M.board());
    const sill = this.mesh(new THREE.BoxGeometry(wr * 2.3, 0.05, 0.16), M.board());
    sill.position.set(0, -wr - 0.05, 0.07);
    win.add(pane, frame, cross, sill);
    this.add(win);
    this.window = win;
    // the shaft of light falling from the window toward the middle of the floor
    const shaft = lightShaft(3.2, wr * 0.8, 0.75, 0xffe2b0);
    this.shaft = shaft;
    this.add(shaft);
    this.aimShaft(V(-0.1, 0, 0.35));
    // furniture: the game's own models, fitted to height
    for (const p of ROOM_PROPS) if (!skip.includes(p.id)) this.propLoads.push(this.prop(p));
    // a hanging lantern in the corner, glowing at night
    this.lamp(V(-1.15, 1.95, -0.9), 0xffb766, 2.2);
  }

  /** Aim the window's light shaft (and the sun) at a point on the floor. */
  aimShaft(to: THREE.Vector3) {
    if (!this.shaft) return;
    const from = this.windowAt.clone();
    const d = to.clone().sub(from), len = d.length();
    this.shaft.position.copy(from);
    this.shaft.quaternion.setFromUnitVectors(V(0, -1, 0), d.normalize());
    this.shaft.scale.set(1, len / 3.2 * 1.08, 1);
    this.sun.position.copy(from).addScaledVector(d, -3);
    this.sun.target.position.copy(to);
  }

  /** Put one of the game's furniture models on the set, fitted to height `h` (null if it has no model). */
  async prop(p: Prop): Promise<THREE.Group | null> {
    const def = ITEMS[p.id];
    if (!def?.model) return null;
    try {
      const { root } = await instanceGLB(def.model);
      if (this.dead) return null;
      const g = new THREE.Group();
      g.add(root);
      root.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(root), s = b.getSize(V()), c = b.getCenter(V());
      const k = p.h / Math.max(0.01, s.y);
      root.scale.multiplyScalar(k);
      root.position.set(-c.x * k, -b.min.y * k, -c.z * k);
      g.position.set(...p.at);
      g.rotation.y = p.ry;
      root.traverse((n) => { const m = n as THREE.Mesh; if (m.isMesh) { m.castShadow = p.id !== 'roundrug'; m.receiveShadow = true; } });
      if (p.id !== 'roundrug') g.add(contactShadow(s.x * k * 1.15, s.z * k * 1.15, 0.45));
      this.add(g);
      if (p.id === 'fireplace') { this.lamp(V(p.at[0] - 0.08, 0.32, p.at[2] + 0.22), 0xff8a3a, 3.2, 0.5); }
      g.userData.size = new THREE.Vector3(s.x * k, s.y * k, s.z * k);
      return g;
    } catch { return null; /* a missing model just leaves the space */ }
  }

  private lamp(at: THREE.Vector3, color: number, base: number, size = 0.7) {
    const light = new THREE.PointLight(color, base, 4.5, 1.7);
    light.position.copy(at);
    const h = haloSprite(color, size, 0.5);
    h.position.copy(at);
    this.add(light); this.add(h);
    this.lamps.push({ light, halo: h, base, ph: Math.random() * 9 });
  }

  private buildWorkshop() {
    const floor = this.mesh(new THREE.PlaneGeometry(9, 9.5), M.floor(), false);
    (M.floor() as THREE.MeshStandardMaterial).map!.repeat.set(1, 1);
    floor.rotation.x = -Math.PI / 2;
    floor.position.z = 1.4;
    this.add(floor);
    // log walls behind and to the left
    const back: { geo: THREE.BufferGeometry; m: THREE.Matrix4 }[] = [];
    for (let row = 0; row < 11; row++) back.push({ geo: logGeo(8, 0.15, row * 7 + 3), m: mtx(0, 0.15 + row * 0.27, -2.05) });
    for (let row = 0; row < 11; row++) back.push({ geo: logGeo(7.4, 0.15, row * 5 + 1), m: mtx(-3.0, 0.15 + row * 0.27, 1.5, Math.PI / 2) });
    for (let row = 0; row < 11; row++) back.push({ geo: logGeo(7.4, 0.15, row * 3 + 2), m: mtx(3.0, 0.15 + row * 0.27, 1.5, Math.PI / 2) });
    // roof beams across, over a dark plank ceiling (wide shots never look out into the dark)
    for (let i = 0; i < 7; i++) back.push({ geo: logGeo(6.4, 0.11, i * 11 + 4), m: mtx(0, 2.92, -1.8 + i * 1.1, 0) });
    const walls = this.mesh(merged(back), M.log(), false);
    this.add(walls);
    const ceilMat = new THREE.MeshStandardMaterial({ map: houseTex('planks', 6, 7), color: 0x5a4030, roughness: 0.9 });
    const ceil = this.mesh(new THREE.PlaneGeometry(6.2, 7.6), ceilMat, false);
    ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 3.04, 1.6);
    this.add(ceil);
    const tb = toolBoard(2.4, 1.2, 0.95);
    tb.group.position.set(0.1, 0, -1.88);
    this.add(tb.group);
    const tr = timberRack(2.6, 4);
    tr.position.set(-2.8, 0, -0.6);
    tr.rotation.y = Math.PI / 2;
    this.add(tr);
    this.lamp(V(-0.9, 2.05, -0.8), 0xffb766, 3.2);
    this.lamp(V(1.15, 2.1, -0.5), 0xffc27a, 2.6);
  }

  // ---------------------------------------------------------------- light

  /** Day, dawn or night: the hemisphere, sun, window and lamps. */
  setLight(l: Light) {
    (this as { light: Light }).light = l;
    const night = l === 'night', dawn = l === 'dawn';
    this.hemi.color.setHex(night ? 0x8a94c8 : dawn ? 0xffd8b0 : 0xfff0d8);
    this.hemi.groundColor.setHex(night ? 0x2a1e1a : 0x4a3424);
    this.hemi.intensity = night ? 0.45 : 0.9;
    this.sun.color.setHex(night ? 0x9fb4ff : dawn ? 0xffc98a : 0xfff0d0);
    this.sun.intensity = night ? 0.5 : dawn ? 2.6 : 2.0;
    this.key.color.setHex(night ? 0xffc890 : 0xffe6c0);
    this.key.intensity = night ? 18 : 24;
    if (this.shaft) { const u = (this.shaft.material as THREE.ShaderMaterial).uniforms; u.uCol.value.setHex(night ? 0x8fa8ff : dawn ? 0xffc48a : 0xffe8c0); u.uK.value = night ? 0.45 : 1; }
    const pane = this.window?.getObjectByName('pane') as THREE.Mesh | undefined;
    if (pane) { const m = pane.material as THREE.MeshBasicMaterial; m.map?.dispose(); m.map = skyCanvas(l); m.color.setScalar(night ? 0.9 : 1.6); m.needsUpdate = true; }
    this.look.exposure = night ? 1.0 : 1.04;
    this.look.warm = night ? 0.02 : dawn ? 0.1 : 0.07;
  }

  // ---------------------------------------------------------------- Stage

  update(dt: number, t: number) {
    this.time += dt;
    this.director?.tick(dt);
    // the owl's springs in short steps: a slow frame on a weak device must not set them ringing
    if (this.pip) for (let r = Math.min(dt, 0.25); r > 1e-5; r -= 1 / 45) this.pip.update(Math.min(1 / 45, r));
    this.beaver?.update(dt);
    for (const f of this.tickers) f(dt, t);
    const night = this.light === 'night' ? 1 : 0;
    for (const l of this.lamps) {
      const f = 0.86 + Math.sin(this.time * 8.3 + l.ph) * 0.06 + Math.sin(this.time * 13.1 + l.ph * 2) * 0.05;
      l.light.intensity = l.base * f * (0.45 + night * 0.75);
      (l.halo.material as THREE.SpriteMaterial).opacity = (0.18 + night * 0.3) * f;
    }
    if (this.shaft) (this.shaft.material as THREE.ShaderMaterial).uniforms.uTime.value = this.time;
    // warm dust drifting in the light
    if ((this.moteT -= dt) <= 0) {
      this.moteT = 0.12;
      const sp = this.shaft && this.kind === 'room' ? this.windowAt.clone().lerp(this.sun.target.position, Math.random()) : V((Math.random() - 0.5) * 3, 0.4 + Math.random() * 1.8, (Math.random() - 0.5) * 2);
      this.fx.emit({ x: sp.x + (Math.random() - 0.5) * 0.4, y: sp.y + (Math.random() - 0.5) * 0.3, z: sp.z + (Math.random() - 0.5) * 0.4, vx: (Math.random() - 0.5) * 0.03, vy: 0.01 + Math.random() * 0.02, life: 5, frame: SPR.mote, color: this.light === 'night' ? 0xc8d4ff : 0xffe6b0, size: 0.012 + Math.random() * 0.012, flutter: 0.1, fadeIn: 1.2, fadeOut: 1.6, add: true });
    }
    this.fx.update(dt, t);
  }
  resize(w: number, h: number) { this.camera.aspect = w / Math.max(1, h); this.camera.updateProjectionMatrix(); }
  pointer(): boolean { return true; }
  dispose() {
    this.dead = true;
    this.pip?.model.dispose();
    this.beaver?.dispose();
    this.fx.dispose();
    for (const d of this.disposers) d();
    this.env?.dispose();
    this.pmrem?.dispose();
    this.scene.traverse((n) => {
      const m = n as THREE.Mesh;
      if (m.isMesh && m.material && (m.material as THREE.Material).userData?.cineOwn) (m.material as THREE.Material).dispose();
    });
  }
}
