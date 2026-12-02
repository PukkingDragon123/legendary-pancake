// Owl studio (dev-owlstudio.html): one of the game's owls on a transparent background, lit like the world (a warm key
// from the upper left, a cool sky fill, a rim light behind), filmed frame by frame for the storyboard video's owl
// sprites and the presentation's cut-outs. A script calls window.setup(spec), then window.frame(dt) for each frame;
// frame() returns the picture as a PNG data URL. Nothing here runs in the game.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { OwlActor, type OwlAction, type OwlMood, type OwlPose } from '../owl/actor.ts';
import type { OwlLook } from '../owl/model.ts';

const q = new URLSearchParams(location.search);
const S = +(q.get('size') ?? 640);
const canvas = document.getElementById('c') as HTMLCanvasElement;
const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
r.setPixelRatio(1);
r.setSize(S, S, false);
r.setClearColor(0x000000, 0);
r.outputColorSpace = THREE.SRGBColorSpace;
r.toneMapping = THREE.ACESFilmicToneMapping;
r.toneMappingExposure = 0.95;
const scene = new THREE.Scene();
const pm = new THREE.PMREMGenerator(r);
scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.05;
const key = new THREE.DirectionalLight(0xffe0b4, 1.25); key.position.set(-5, 8, 7);
const fill = new THREE.HemisphereLight(0xcfe4ff, 0x6a5a3a, 0.5);
const rim = new THREE.DirectionalLight(0xfff1d8, 0.9); rim.position.set(4, 5, -6);
scene.add(key, fill, rim);
const cam = new THREE.PerspectiveCamera(26, 1, 0.05, 100);

export interface Spec {
  species?: string; skin?: string; outfit?: OwlLook['outfit'];
  pose?: OwlPose; mood?: OwlMood; action?: OwlAction; actionAt?: number;
  /** owl's turn (rad), camera height angle (rad), extra margin round the owl (1 = tight) */
  yaw?: number; pitch?: number; margin?: number; lift?: number; night?: boolean;
  /** hold a glowing phone up to the face */
  phone?: boolean;
}
/** a phone held up in front of the owl's face at night, its screen lighting the face a cold blue */
const phone = new THREE.Group();
{
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.15, 0.009), new THREE.MeshStandardMaterial({ color: 0x14110f, roughness: 0.25, metalness: 0.3 }));
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const g = c.getContext('2d')!; const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#9fd4ff'); gr.addColorStop(1, '#5a7cff'); g.fillStyle = gr; g.fillRect(0, 0, 64, 128);
  g.fillStyle = 'rgba(255,255,255,.85)'; for (let i = 0; i < 5; i++) g.fillRect(8, 14 + i * 22, 48, 14);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.066, 0.138), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  scr.position.z = -0.0055; scr.rotation.y = Math.PI;
  const glow = new THREE.PointLight(0x8fc4ff, 0, 3, 1.6); glow.position.z = -0.12;
  phone.add(body, scr, glow); phone.visible = false; phone.userData.glow = glow;
  scene.add(phone);
}
let actor: OwlActor | null = null;
let lookKey = '';
let spec: Spec = {};
const fit = { c: new THREE.Vector3(0, 0.8, 0), h: 1.8 };

async function setup(s: Spec) {
  spec = s;
  const look: OwlLook = { skin: s.skin ?? 'owl', species: s.species ?? 'tawny', palette: s.species ?? 'tawny', outfit: s.outfit ?? {} };
  const k = JSON.stringify(look);
  if (!actor || k !== lookKey) {
    if (actor) { scene.remove(actor.node); actor.model.dispose(); }
    actor = new OwlActor(look, { emote: () => undefined, fx: () => undefined, sound: () => undefined });
    lookKey = k;
    scene.add(actor.node);
    await actor.ready;
    // the painted textures stream in after the model: wait until every map has its picture
    const node = actor.node;
    for (let i = 0; i < 60; i++) {
      let pending = 0;
      node.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        for (const t of [m?.map, m?.normalMap, m?.roughnessMap]) {
          const im = t?.image as { width?: number; complete?: boolean } | undefined;
          if (t && (!im || !im.width || im.complete === false)) pending++;
        }
      });
      if (!pending && i >= 16) break;
      await new Promise((res) => setTimeout(res, 250));
    }
    // the outfit pieces and talons carry a packed roughness / metalness map tuned for the world's light and grade;
    // under the studio's plain key they read pale, so here they are matte, and the nightcap is tinted back to its navy
    node.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (!m || !m.isMeshStandardMaterial || !m.roughnessMap || /eye/.test(o.name)) return;
      m.roughnessMap = null; m.metalnessMap = null; m.roughness = 0.82; m.metalness = 0; m.needsUpdate = true;
      if (o.name === "nightcap_cap") m.color.setRGB(0.13, 0.17, 0.5);
    });
    r.render(scene, cam);
  }
  const a = actor;
  a.still = true;
  a.pose = s.pose ?? 'stand';
  a.action = 'none';
  a.setMood(s.mood ?? 'neutral');
  a.node.rotation.y = s.yaw ?? -0.32;
  a.node.position.set(0, 0, 0);
  a.settle();
  // frame the owl at rest, with room for wings and hops
  for (let i = 0; i < 20; i++) a.update(1 / 30);
  const box = new THREE.Box3().setFromObject(a.node);
  const size = box.getSize(new THREE.Vector3());
  fit.c.copy(box.getCenter(new THREE.Vector3()));
  fit.c.y += (s.lift ?? 0) * size.y;
  fit.h = Math.max(size.y, size.x * 0.9) * (s.margin ?? 1.35);
  const pitch = s.pitch ?? 0.12;
  const dist = fit.h / 2 / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
  cam.position.set(fit.c.x, fit.c.y + Math.sin(pitch) * dist, fit.c.z + Math.cos(pitch) * dist);
  cam.lookAt(fit.c);
  key.intensity = s.night ? 0.8 : 1.25; key.color.set(s.night ? 0xb8c8ff : 0xffe0b4);
  fill.intensity = s.night ? 0.35 : 0.5;
  phone.visible = !!s.phone;
  a.lookAt = null;
  if (s.phone) {
    const h = size.y, fwd = new THREE.Vector3(Math.sin(a.node.rotation.y), 0, Math.cos(a.node.rotation.y));
    const side = new THREE.Vector3(fwd.z, 0, -fwd.x);
    phone.position.copy(a.node.position).addScaledVector(fwd, h * 0.5).addScaledVector(side, -h * 0.12).add(new THREE.Vector3(0, h * 0.4, 0));
    phone.scale.setScalar(h / 0.9 * 1.6);
    phone.lookAt(a.node.position.clone().add(new THREE.Vector3(0, h * 0.75, 0)));
    phone.rotateX(-0.35);
    (phone.userData.glow as THREE.PointLight).intensity = 2.6;
    a.lookAt = phone.position.clone();
  }
  if (s.action) { a.play(s.action); for (let t = 0; t < (s.actionAt ?? 0); t += 1 / 60) a.update(1 / 60); }
  r.render(scene, cam);
  return { h: size.y, w: size.x };
}

// The owl's fur shells, wings and hats blend softly, so a plain transparent clear would leave them see-through.
// Each frame is drawn twice, over black and over white, and the true colour and coverage are pulled from the pair
// (difference matting: over black = c·a, over white = c·a + (1 − a)).
const out = document.createElement('canvas'); out.width = out.height = S;
const og = out.getContext('2d', { willReadFrequently: true })!;
function grab(bg: number): Uint8ClampedArray {
  r.setClearColor(bg, 1);
  r.render(scene, cam);
  og.clearRect(0, 0, S, S);
  og.drawImage(canvas, 0, 0);
  return og.getImageData(0, 0, S, S).data;
}
function frame(dt: number, act?: OwlAction, fmt = 'webp'): string {
  if (!actor) return '';
  if (act) actor.play(act);
  // small sub-steps keep the springs as smooth as in the game at any frame rate
  const n = Math.max(1, Math.ceil(dt / (1 / 60)));
  for (let i = 0; i < n; i++) actor.update(dt / n);
  if (fmt === 'none') return '';
  const A = grab(0x000000), B = grab(0xffffff);
  const img = og.createImageData(S, S), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const diff = (B[i] - A[i] + B[i + 1] - A[i + 1] + B[i + 2] - A[i + 2]) / 3;
    const a = Math.max(0, Math.min(255, 255 - diff));
    if (a < 2) { d[i + 3] = 0; continue; }
    const k = 255 / a;
    d[i] = A[i] * k; d[i + 1] = A[i + 1] * k; d[i + 2] = A[i + 2] * k; d[i + 3] = a;
  }
  og.putImageData(img, 0, 0);
  return fmt === 'png' ? out.toDataURL('image/png') : out.toDataURL('image/webp', 0.92);
}

const w = window as unknown as Record<string, unknown>;
w.setup = setup;
w.frame = frame;
w.mood = (m: OwlMood, hold = 0) => actor?.setMood(m, hold);
w.__ready = true;
void spec;
