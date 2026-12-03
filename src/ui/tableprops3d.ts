// [polish] The bedtime table's props as renders of real 3D models, to stand beside the real alarm clock: a brass
// chamberstick with its candle (Poly Haven "Brass Candleholders", CC0), a china cup of coffee (or chamomile tea) on its
// saucer (Poly Haven "Tea Set 01", CC0; the drink is a glossy disc set in the cup), and a modern phone built here from
// rounded aluminium, black glass and a live lock screen (generic: no brand). Credits in docs/credits/polish.md.
// Each prop is rendered once per state and size by one small offscreen renderer, at the device's pixel density, and
// cached as a data URL; `useTableProp` answers '' until its picture is ready (callers show their painted stand-in).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { useEffect, useState } from 'preact/hooks';
import { instanceGLB } from '../gfx/glb.ts';
import { PhoneScreen, SH, SW } from './phone/phone.tsx';

export const CANDLE_GLB = 'items/bedside_candle.glb';
export const CUP_GLB = 'items/bedside_cup.glb';
export type TableProp = 'candle' | 'coffee' | 'tea' | 'phone' | 'phone_bed';

const DPR = () => Math.min(3, Math.max(1, (typeof devicePixelRatio === 'number' && devicePixelRatio) || 1));
let R: THREE.WebGLRenderer | null = null, scene: THREE.Scene, cam: THREE.OrthographicCamera;

function setup() {
  const c = document.createElement('canvas');
  R = new THREE.WebGLRenderer({ canvas: c, alpha: true, antialias: true, preserveDrawingBuffer: true });
  R.setClearColor(0x000000, 0);
  R.outputColorSpace = THREE.SRGBColorSpace;
  R.toneMapping = THREE.ACESFilmicToneMapping;
  R.toneMappingExposure = 1.0;
  scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(R);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.45;
  pm.dispose();
  // a warm bedside key from the left, a cool night fill, a soft rim from behind
  scene.add(new THREE.HemisphereLight(0xc8d4ff, 0x4a3524, 0.9));
  const key = new THREE.DirectionalLight(0xffd9a8, 2.6);
  key.position.set(-4, 5, 6);
  const rim = new THREE.DirectionalLight(0xb8c8ff, 1.2);
  rim.position.set(4, 3, -5);
  scene.add(key, rim);
  cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 100);
}

/** Render `obj` into a `w` x `h` CSS px picture, standing on the bottom edge, seen a little from above. */
function shoot(obj: THREE.Object3D, w: number, h: number, pitch: number, yaw: number): string {
  if (!R) setup();
  const k = DPR(), W = Math.round(w * k), H = Math.round(h * k);
  R!.setSize(W, H, false);
  scene.add(obj);
  obj.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(obj), c = b.getCenter(new THREE.Vector3());
  const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  cam.position.copy(c).addScaledVector(dir, 10);
  cam.lookAt(c);
  cam.updateMatrixWorld();
  const pb = new THREE.Box3();
  for (let i = 0; i < 8; i++) pb.expandByPoint(new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(cam.matrixWorldInverse));
  const bw = pb.max.x - pb.min.x, bh = pb.max.y - pb.min.y, asp = w / h;
  // fit with a small margin; stand the prop on the bottom edge
  const half = Math.max(bw / 2 / asp, bh / 2) * 1.07, hw = half * asp, mx = (pb.max.x + pb.min.x) / 2;
  const bottom = pb.min.y - half * 0.04;
  cam.left = mx - hw; cam.right = mx + hw; cam.bottom = bottom; cam.top = bottom + half * 2;
  cam.updateProjectionMatrix();
  // render over black and over white and recover the coverage from the difference: a clean straight alpha whatever
  // the materials and the canvas's blending do with it
  const r = R!, gl = r.getContext(), A = new Uint8Array(W * H * 4), B = new Uint8Array(W * H * 4);
  r.setClearColor(0x000000, 1); r.render(scene, cam); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, A);
  r.setClearColor(0xffffff, 1); r.render(scene, cam); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, B);
  r.setClearColor(0x000000, 0);
  scene.remove(obj);
  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  const g = out.getContext('2d')!, img = g.createImageData(W, H), d = img.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = ((H - 1 - y) * W + x) * 4, o = (y * W + x) * 4;
    const a = 1 - (B[i] - A[i] + B[i + 1] - A[i + 1] + B[i + 2] - A[i + 2]) / 765;
    if (a <= 0.004) continue;
    d[o] = Math.min(255, A[i] / a); d[o + 1] = Math.min(255, A[i + 1] / a); d[o + 2] = Math.min(255, A[i + 2] / a); d[o + 3] = Math.round(a * 255);
  }
  g.putImageData(img, 0, 0);
  // the clean black outline every 3D object in the game wears: the silhouette stamped round the picture's edge
  const sil = document.createElement('canvas');
  sil.width = W; sil.height = H;
  const sg = sil.getContext('2d')!;
  sg.drawImage(out, 0, 0);
  sg.globalCompositeOperation = 'source-in';
  sg.fillStyle = '#000'; sg.fillRect(0, 0, W, H);
  const fin = document.createElement('canvas');
  fin.width = W; fin.height = H;
  const fg = fin.getContext('2d')!, ow = 1.4 * k;
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; fg.drawImage(sil, Math.cos(a) * ow, Math.sin(a) * ow); }
  fg.drawImage(out, 0, 0);
  return fin.toDataURL('image/png');
}

/** [merge25] the brass chamberstick, also stood beside the owl's bed in the 3D bedtime room (world/bedside.ts);
 * `light` adds its small warm point light (the offscreen renders only: a new light in the world recompiles its shaders) */
export async function candle(light = true): Promise<THREE.Object3D> {
  const { root } = await instanceGLB(CANDLE_GLB, { shadows: false });
  root.traverse((n) => {
    const m = n as THREE.Mesh;
    if (!m.isMesh) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    // the flame glows by itself
    if (/flame/i.test(mat.name)) { const f = mat.clone(); f.emissive = new THREE.Color(0xffc070); f.emissiveMap = f.map; f.emissiveIntensity = 2.2; f.transparent = true; f.depthWrite = false; m.material = f; }
  });
  const g = new THREE.Group();
  g.add(root);
  if (!light) return g;
  const glow = new THREE.PointLight(0xffb060, 1.2, 1.5, 2);
  const b = new THREE.Box3().setFromObject(root);
  glow.position.set((b.min.x + b.max.x) / 2, b.max.y - 0.02, (b.min.z + b.max.z) / 2 + 0.05);
  g.add(glow);
  return g;
}

/** [merge25] the china cup on its saucer (also in the 3D bedtime room) */
export async function cup(drink: 'coffee' | 'tea'): Promise<THREE.Object3D> {
  const { root } = await instanceGLB(CUP_GLB, { shadows: false });
  root.updateMatrixWorld(true);
  const body = root.getObjectByName('tea_set_01_cup_small_01');
  const g = new THREE.Group();
  g.add(root);
  if (body) {
    // the drink: a glossy disc a little below the rim (the handle sticks out along -z, so the bowl is centred on +x/-x)
    const b = new THREE.Box3().setFromObject(body), r = (b.max.x - b.min.x) / 2;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(r * 0.84, 48), new THREE.MeshPhysicalMaterial({
      color: drink === 'coffee' ? 0x2a170c : 0xb8702a, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.08,
    }));
    disc.rotation.x = -Math.PI / 2;
    disc.position.set((b.min.x + b.max.x) / 2, b.max.y - (b.max.y - b.min.y) * 0.17, b.max.z - r);
    g.add(disc);
  }
  g.rotation.y = -Math.PI / 2; // the handle to the right, where a right hand finds it
  return g;
}

/** A generic modern phone: a satin aluminium band, a black glass front with a thin bezel, its lock screen lit (or off). */
function phone(lit: boolean): THREE.Object3D {
  const g = new THREE.Group();
  const w = 0.072, h = 0.152, d = 0.0082;
  const band = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 6, 0.0085), new THREE.MeshStandardMaterial({ color: 0x4a4e57, metalness: 0.9, roughness: 0.32 }));
  g.add(band);
  const glass = new THREE.Mesh(new RoundedBoxGeometry(w - 0.0016, h - 0.0016, 0.0012, 6, 0.0078), new THREE.MeshPhysicalMaterial({ color: 0x050608, roughness: 0.06, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03 }));
  glass.position.z = d / 2 - 0.0002;
  g.add(glass);
  if (lit) {
    const scr = new PhoneScreen('07:00', false);
    scr.draw(2.2); // the lock screen with notifications stacking in
    const tex = new THREE.CanvasTexture(scr.canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const sw = w - 0.0062, sh = sw * (SH / SW);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(sw, Math.min(sh, h - 0.006)), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, color: 0xd8d8d8 }));
    screen.position.z = d / 2 + 0.0006;
    g.add(screen);
  }
  // side buttons
  const btn = new THREE.MeshStandardMaterial({ color: 0x5a5e68, metalness: 0.9, roughness: 0.3 });
  for (const [y, l] of [[0.03, 0.022], [0.0, 0.014]] as const) { const m = new THREE.Mesh(new RoundedBoxGeometry(0.0016, l, 0.0034, 2, 0.0007), btn); m.position.set(w / 2 + 0.0004, y, 0); g.add(m); }
  // stand it on the table, leaning back a little against nothing in particular
  const holder = new THREE.Group();
  g.rotation.x = -0.16;
  g.position.y = h / 2;
  holder.add(g);
  return holder;
}

const cache = new Map<string, Promise<string>>();
/** The prop's picture (`w` x `h` CSS px), rendered once per state, size and screen density. */
export function tablePropURL(kind: TableProp, w: number, h: number): Promise<string> {
  const key = `${kind}:${w}x${h}@${DPR()}`;
  let p = cache.get(key);
  if (!p) {
    p = (async () => {
      const obj = kind === 'candle' ? await candle() : kind === 'coffee' || kind === 'tea' ? await cup(kind) : phone(kind === 'phone');
      return kind === 'candle' ? shoot(obj, w, h, 0.2, 0.35) : kind.startsWith('phone') ? shoot(obj, w, h, 0.12, -0.38) : shoot(obj, w, h, 0.42, -0.5);
    })().catch((e) => { console.warn('table prop render failed', kind, e); return ''; });
    cache.set(key, p);
  }
  return p;
}

/** Preact hook: the prop's picture once rendered ('' until then, or when WebGL is missing). */
export function useTableProp(kind: TableProp, w: number, h: number): string {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let live = true;
    void tablePropURL(kind, w, h).then((u) => { if (live) setUrl(u); });
    return () => { live = false; };
  }, [kind, w, h]);
  return url;
}
