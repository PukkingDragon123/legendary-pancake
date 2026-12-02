// [alarm2] The alarm clock's 2D sprites: the real twin-bell clock (src/gfx/alarmclock.ts) rendered face-on in soft studio
// light, supersampled, as its case and dial (no hands, no glass) plus each hand alone pointing at 12, so the interface
// (src/ui/alarmart.ts) turns the hands to any time, rocks the clock when it rings and lays the glass glint on top.
//
//   /dev-alarmbake.html     bake and show;  window.__alarm -> { module, atlas } (src/dev/tools/alarmbake.mjs writes
//                           src/ui/px/alarmclock.ts and public/img/alarmclock.webp)
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { alarmClockModel, ALARM_PIVOT, type HandName } from '../gfx/alarmclock.ts';

/** sprite px per metre, the supersampling, and the view: a touch from the right and above, so the aqua case shows round
 * the bezel (small enough that turning the face-on hands in 2D stays true to within a couple of per cent) */
const PPM = 4400, SS = 3, YAW = 0.24, PITCH = 0.13;
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 10);
cam.position.set(Math.sin(YAW) * Math.cos(PITCH), Math.sin(PITCH), Math.cos(YAW) * Math.cos(PITCH)).multiplyScalar(5);
cam.lookAt(0, 0, 0);
cam.updateMatrixWorld();
/** a point in the camera's plane (metres) */
const onView = (v: THREE.Vector3) => v.clone().applyMatrix4(cam.matrixWorldInverse);

const R = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
R.setPixelRatio(1);
R.setClearColor(0x000000, 0);
R.outputColorSpace = THREE.SRGBColorSpace;
R.toneMapping = THREE.ACESFilmicToneMapping;
R.toneMappingExposure = 0.95;
const scene = new THREE.Scene();
const pm = new THREE.PMREMGenerator(R);
scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.65;
scene.add(new THREE.HemisphereLight(0xfff2e0, 0x5a5060, 0.9));
const key = new THREE.DirectionalLight(0xfff0dc, 2.2);
key.position.set(-2.5, 4, 6);
const rim = new THREE.DirectionalLight(0xdce6ff, 0.9);
rim.position.set(4, 3, -3);
scene.add(key, rim);

type Rect = [number, number, number, number];
interface Shot { c: HTMLCanvasElement; box: Rect }

/** render what is visible face-on, cropped to its pixels; `box` is the crop in the full frame's px */
function shoot(root: THREE.Object3D, frame: THREE.Box3): Shot {
  const w = Math.ceil((frame.max.x - frame.min.x) * PPM), h = Math.ceil((frame.max.y - frame.min.y) * PPM);
  R.setSize(w * SS, h * SS, false);
  cam.left = frame.min.x; cam.right = frame.max.x; cam.top = frame.max.y; cam.bottom = frame.min.y;
  cam.updateProjectionMatrix();
  scene.add(root);
  R.render(scene, cam);
  scene.remove(root);
  const big = R.domElement;
  // halve twice for clean supersampled edges
  let src: HTMLCanvasElement = big;
  const steps = [w * 1.5, w].map(Math.round);
  for (const sw of steps) {
    const c = document.createElement('canvas');
    c.width = sw; c.height = Math.round((h * sw) / w);
    const g = c.getContext('2d')!;
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(src, 0, 0, c.width, c.height);
    src = c;
  }
  const g = src.getContext('2d', { willReadFrequently: true })!, d = g.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 2) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  x0 = Math.max(0, x0 - 2); y0 = Math.max(0, y0 - 2); x1 = Math.min(w - 1, x1 + 2); y1 = Math.min(h - 1, y1 + 2);
  const out = document.createElement('canvas');
  out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
  out.getContext('2d')!.drawImage(src, -x0, -y0);
  return { c: out, box: [x0, y0, out.width, out.height] };
}

async function bake() {
  const m = await alarmClockModel({ shadows: false });
  // the frame: the model's box as the camera sees it
  const box = new THREE.Box3().setFromObject(m.root), frame = new THREE.Box3();
  for (let i = 0; i < 8; i++) frame.expandByPoint(onView(new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z)));
  frame.expandByScalar(0.004);
  // the hands' pivot on the dial (at the minute hand's depth)
  const mz = new THREE.Box3().setFromObject(m.hands.minute).getCenter(new THREE.Vector3()).z;
  const piv = onView(new THREE.Vector3(ALARM_PIVOT.x, ALARM_PIVOT.y, mz));
  // the case and dial
  for (const k of Object.keys(m.hands) as HandName[]) m.hands[k].visible = false;
  for (const g of m.glass) g.visible = false;
  const body = shoot(m.root, frame);
  // each hand alone, pointing at 12
  for (const b of m.body) b.visible = false;
  const hands = {} as Record<HandName, Shot>;
  for (const k of Object.keys(m.hands) as HandName[]) {
    m.set(0, 0);
    for (const j of Object.keys(m.hands) as HandName[]) m.hands[j].visible = j === k;
    hands[k] = shoot(m.root, frame);
  }
  // the pivot in the frame's px
  const px = (piv.x - frame.min.x) * PPM, py = (frame.max.y - piv.y) * PPM;
  // the dial's radius: the minute hand's reach
  const reach = py - hands.minute.box[1];
  // pack: the body, then the hands side by side under it
  const pad = 2, list: [string, Shot][] = [['body', body], ...(Object.entries(hands) as [string, Shot][])];
  const AW = Math.max(body.c.width, list.slice(1).reduce((s, [, h]) => s + h.c.width + pad, 0));
  const AH = body.c.height + pad + Math.max(...list.slice(1).map(([, h]) => h.c.height));
  const atlas = document.createElement('canvas');
  atlas.width = AW; atlas.height = AH;
  const ag = atlas.getContext('2d')!;
  const sprites: Record<string, [number, number, number, number, number, number]> = {};
  let ax = 0;
  for (const [name, s] of list) {
    const at: [number, number] = name === 'body' ? [0, 0] : [ax, body.c.height + pad];
    if (name !== 'body') ax += s.c.width + pad;
    ag.drawImage(s.c, at[0], at[1]);
    // [atlas x, y, w, h, pivot x, pivot y (relative to the sprite)]
    sprites[name] = [at[0], at[1], s.c.width, s.c.height, +(px - s.box[0]).toFixed(1), +(py - s.box[1]).toFixed(1)];
  }
  const json = JSON.stringify({ atlas: 'img/alarmclock.webp', sprites, dial: +reach.toFixed(1), ground: body.box[3] });
  const module = `// GENERATED by src/dev/alarmbake.ts (/dev-alarmbake.html, src/dev/tools/alarmbake.mjs): the alarm clock's 2D sprites in
// public/img/alarmclock.webp. sprites: { body | hour | minute | alarm: [atlas x, y, w, h, pivot x, pivot y] } (px; the
// hands point at 12 and turn about their pivot, which sits on the body's pivot), dial: the dial's radius (the minute
// hand's reach), ground: the body's height (its feet stand on it). Model: Poly Haven "Alarm Clock 01" (CC0).
export const ALARM_SPRITES: { atlas: string; sprites: Record<'body' | 'hour' | 'minute' | 'alarm', [number, number, number, number, number, number]>; dial: number; ground: number } = ${json};
`;
  const out = document.getElementById('out')!;
  atlas.style.cssText = 'max-width:100%;background:#2a3a5a';
  out.append(atlas);
  (window as unknown as { __alarm: { module: string; atlas: string } }).__alarm = { module, atlas: atlas.toDataURL('image/png') };
  document.title = 'alarm baked';
}
void bake().catch((e) => { console.error(e); document.title = 'alarm failed'; });
