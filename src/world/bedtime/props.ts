// The bedroom's furniture and fittings, built in code at real size (metres) on real photographic materials (the UI's
// material tiles, src/ui/real/tex.ts): the plaster walls with a walnut wainscot, oak floorboards, the arched window in
// the oak's thick wall with its glazing bars and linen curtains, the bed (walnut frame, linen, an indigo quilt, a knitted
// throw), the bedside table with its brass lamp and pull chain, the record cabinet and its record player, bookshelves.
// The real-model props (candle, cup, alarm clock) come in through gfx/glb.ts in room.ts.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { at, Batch, bbox, cyl, lathe } from '../../onboard/kit.ts';
import { texCanvas, type TexName } from '../../ui/real/tex.ts';
import { aoStrip, contact } from './fx.ts';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** The plan of the room (metres). The camera looks down -z at the back wall and its window. */
export const R = {
  x0: -2.3, x1: 2.3, z0: -1.7, z1: 4.4, H: 2.75,
  /** the window: centre x, sill height, where the arch springs, width, the wall's depth */
  win: { cx: 0.1, y0: 0.84, ys: 1.8, w: 1.08, depth: 0.34 },
  bed: { x: -1.42, z: -0.69, w: 1.2, l: 1.86, top: 0.53 },
  table: { x: -0.44, z: -1.4, w: 0.66, d: 0.44, h: 0.58 },
  cab: { x: 0.27, z: -1.49, w: 0.62, d: 0.38, h: 0.5 },
  shelf: { x: 1.62, z: -1.53, w: 0.54, d: 0.3, h: 1.86 },
};
export const WIN_TOP = R.win.ys + R.win.w / 2;
/** where the glass is (the far face of the wall) */
export const GLASS_Z = R.z0 - R.win.depth + 0.05;

/** Materials, their textures and the geometry made for this room, for disposal. */
export class Mats {
  readonly trash: { dispose(): void }[] = [];
  readonly hi: boolean;
  constructor(hi: boolean) { this.hi = hi; }
  keep<T extends { dispose(): void }>(x: T): T { this.trash.push(x); return x; }
  canvasTex(c: HTMLCanvasElement, srgb = true) {
    const t = this.keep(new THREE.CanvasTexture(c));
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  }
  photo(n: TexName, tint?: string): THREE.Texture | null {
    const c = texCanvas(n, tint);
    return c ? this.canvasTex(c) : null;
  }
  std(o: THREE.MeshStandardMaterialParameters) { return this.keep(new THREE.MeshStandardMaterial({ roughness: 0.6, ...o })); }
  phys(o: THREE.MeshPhysicalMaterialParameters) { return this.keep(new THREE.MeshPhysicalMaterial({ roughness: 0.6, ...o })); }
  dispose() { for (const d of this.trash) { try { d.dispose(); } catch { /* */ } } this.trash.length = 0; }
}

// ------------------------------------------------------------------ painted textures

function cv(w: number, h: number) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
const rnd = (s: number) => { let x = Math.sin(s * 127.1) * 43758.5453; return x - Math.floor(x); };

/** Oak floorboards: the photo tile cut into planks of varied tone with butt joints and dark seams. 1 tile = 1.2 m. */
function floorCanvas(): HTMLCanvasElement {
  const N = 1024, c = cv(N, N), g = c.getContext('2d')!, oak = texCanvas('oak');
  const PW = 128;
  for (let i = 0; i < N / PW; i++) {
    let y = -Math.floor(rnd(i + 1) * 600);
    let j = 0;
    while (y < N) {
      const len = 520 + Math.floor(rnd(i * 7 + j * 13 + 3) * 600);
      g.save();
      g.beginPath(); g.rect(i * PW, y, PW, len); g.clip();
      if (oak) { g.drawImage(oak, (i * 173 + j * 91) % 300 - 300, y - ((j * 211) % 400), 1024, 1024); }
      else { g.fillStyle = '#9a6a3a'; g.fillRect(i * PW, y, PW, len); }
      const tone = rnd(i * 31 + j * 17 + 5);
      g.fillStyle = tone < 0.5 ? `rgba(60,30,10,${(0.5 - tone) * 0.5})` : `rgba(255,230,190,${(tone - 0.5) * 0.18})`;
      g.fillRect(i * PW, y, PW, len);
      g.restore();
      g.fillStyle = 'rgba(25,12,4,0.85)'; g.fillRect(i * PW, y, PW, 3); // butt joint
      y += len; j++;
    }
    g.fillStyle = 'rgba(25,12,4,0.9)'; g.fillRect(i * PW, 0, 3, N);
    g.fillStyle = 'rgba(255,230,190,0.12)'; g.fillRect(i * PW + 3, 0, 2, N);
  }
  // wear: a soft polish down the middle of the boards
  const gr = g.createLinearGradient(0, 0, N, 0);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(255,240,210,0.04)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, N, N);
  return c;
}

/** Warm limewash plaster with soft mottling and trowel marks. 1 tile = 1.6 m. */
function plasterCanvas(): HTMLCanvasElement {
  const N = 512, c = cv(N, N), g = c.getContext('2d')!;
  g.fillStyle = '#e4d6bd'; g.fillRect(0, 0, N, N);
  const paper = texCanvas('paper');
  if (paper) { g.globalAlpha = 0.22; g.globalCompositeOperation = 'multiply'; g.drawImage(paper, 0, 0, N, N); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
  for (let i = 0; i < 260; i++) {
    const x = rnd(i) * N, y = rnd(i + 99) * N, r = 20 + rnd(i + 7) * 70, l = rnd(i + 3) < 0.5;
    for (const [ox, oy] of [[0, 0], [N, 0], [-N, 0], [0, N], [0, -N]]) {
      const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      gr.addColorStop(0, l ? 'rgba(255,248,232,0.05)' : 'rgba(120,90,60,0.035)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  }
  return c;
}

/** A cable-knit wool throw: braided cables between moss-stitch columns. */
function knitCanvas(col: string): HTMLCanvasElement {
  const W = 256, H = 256, c = cv(W, H), g = c.getContext('2d')!;
  g.fillStyle = col; g.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += 8) for (let y = 0; y < H; y += 10) {
    const col8 = Math.floor(x / 64), inCable = (x % 64) >= 16 && (x % 64) < 48;
    const k = inCable ? Math.sin(((y + (x % 64 < 32 ? 0 : 20)) / 40) * Math.PI) * 0.5 + 0.5 : rnd(x * 3 + y) * 0.6;
    g.fillStyle = `rgba(255,240,210,${0.06 + k * 0.12})`;
    g.beginPath(); g.ellipse(x + 4, y + 5, 3.4, 4.6, inCable ? (k - 0.5) * 0.9 : 0.4 * (col8 % 2 ? 1 : -1), 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(40,20,5,0.22)'; g.fillRect(x, y + 9, 8, 1);
  }
  for (let x = 0; x < W; x += 64) { g.fillStyle = 'rgba(40,20,5,0.3)'; g.fillRect(x + 15, 0, 2, H); g.fillRect(x + 48, 0, 2, H); }
  return c;
}

/** The oval wool rug: a muted field, a border of small diamonds, guard stripes. */
function rugCanvas(): HTMLCanvasElement {
  const W = 768, H = 512, c = cv(W, H), g = c.getContext('2d')!;
  const felt = texCanvas('felt', '#8a5a48');
  if (felt) for (let x = 0; x < W; x += 512) for (let y = 0; y < H; y += 512) g.drawImage(felt, x, y);
  else { g.fillStyle = '#8a5a48'; g.fillRect(0, 0, W, H); }
  const ring = (k: number, col: string, wd: number) => { g.strokeStyle = col; g.lineWidth = wd; g.beginPath(); g.ellipse(W / 2, H / 2, (W / 2) * k, (H / 2) * k, 0, 0, Math.PI * 2); g.stroke(); };
  g.globalCompositeOperation = 'multiply';
  ring(0.93, '#3a2a3a', 26); ring(0.82, '#c9b48e', 6); ring(0.66, '#5a3a40', 3);
  g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2, x = W / 2 + Math.cos(a) * W / 2 * 0.875, y = H / 2 + Math.sin(a) * H / 2 * 0.875;
    g.save(); g.translate(x, y); g.rotate(a + Math.PI / 4); g.fillStyle = i % 2 ? 'rgba(214,190,140,0.55)' : 'rgba(120,150,150,0.5)'; g.fillRect(-6, -6, 12, 12); g.restore();
  }
  // a medallion
  g.fillStyle = 'rgba(60,40,60,0.35)'; g.beginPath(); g.ellipse(W / 2, H / 2, 90, 60, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(214,190,140,0.45)'; g.lineWidth = 4; g.beginPath(); g.ellipse(W / 2, H / 2, 70, 46, 0, 0, Math.PI * 2); g.stroke();
  return c;
}

/** Vinyl: fine grooves round a coloured label. */
function recordCanvas(label: string): HTMLCanvasElement {
  const N = 512, c = cv(N, N), g = c.getContext('2d')!;
  g.fillStyle = '#0c0b0c'; g.fillRect(0, 0, N, N);
  for (let r = 92; r < 250; r += 1.5) { g.strokeStyle = `rgba(255,255,255,${0.02 + rnd(r) * 0.05})`; g.lineWidth = 0.7; g.beginPath(); g.arc(N / 2, N / 2, r, 0, Math.PI * 2); g.stroke(); }
  for (const r of [140, 185, 220]) { g.strokeStyle = 'rgba(0,0,0,0.9)'; g.lineWidth = 2.5; g.beginPath(); g.arc(N / 2, N / 2, r, 0, Math.PI * 2); g.stroke(); }
  g.fillStyle = label; g.beginPath(); g.arc(N / 2, N / 2, 76, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(255,240,210,0.75)'; g.font = '600 15px serif'; g.textAlign = 'center'; g.fillText('SIDE A', N / 2, N / 2 - 30);
  g.strokeStyle = 'rgba(255,240,210,0.5)'; g.lineWidth = 1.5; g.beginPath(); g.arc(N / 2, N / 2, 62, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#d8d8d8'; g.beginPath(); g.arc(N / 2, N / 2, 5, 0, Math.PI * 2); g.fill();
  return c;
}

/** A record sleeve: painted colour fields with a band of title type. */
function sleeveCanvas(a: string, b: string, seed: number): HTMLCanvasElement {
  const N = 256, c = cv(N, N), g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, N, N); gr.addColorStop(0, a); gr.addColorStop(1, b);
  g.fillStyle = gr; g.fillRect(0, 0, N, N);
  for (let i = 0; i < 5; i++) { g.fillStyle = `rgba(255,245,225,${0.08 + rnd(seed + i) * 0.12})`; g.beginPath(); g.arc(rnd(seed * 3 + i) * N, rnd(seed * 5 + i) * N, 20 + rnd(seed + i * 7) * 70, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = 'rgba(250,240,220,0.85)'; g.fillRect(18, N - 58, N - 36, 3);
  g.font = '700 20px serif'; g.fillText(['NOCTURNES', 'RAIN STUDIES', 'LULLABIES'][seed % 3], 20, N - 26);
  const paper = texCanvas('paper');
  if (paper) { g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.4; g.drawImage(paper, 0, 0, N, N); }
  return c;
}

/** An old night-sky print: a mezzotint moon over hills, toned like aged paper. */
function printCanvas(): HTMLCanvasElement {
  const w = 384, h = 288, c = cv(w, h), g = c.getContext('2d')!;
  const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#1b2540'); sky.addColorStop(0.65, '#3a4a6a'); sky.addColorStop(1, '#5b6578');
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  const halo = g.createRadialGradient(270, 82, 8, 270, 82, 120); halo.addColorStop(0, 'rgba(250,236,200,0.55)'); halo.addColorStop(1, 'rgba(250,236,200,0)');
  g.fillStyle = halo; g.fillRect(0, 0, w, h);
  g.fillStyle = '#f4e6c4'; g.beginPath(); g.arc(270, 82, 30, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(150,130,100,0.25)'; for (const [x, y, r] of [[262, 74, 7], [281, 90, 5], [268, 96, 4]]) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
  for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(250,240,220,${0.25 + rnd(i * 3.1) * 0.6})`; g.fillRect(rnd(i * 1.7) * w, rnd(i * 2.3) * h * 0.55, 1.4, 1.4); }
  const hill = (y0: number, amp: number, col: string, seed: number) => {
    g.fillStyle = col; g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w; x += 8) g.lineTo(x, y0 - Math.sin(x * 0.012 + seed) * amp - Math.sin(x * 0.031 + seed * 2) * amp * 0.35);
    g.lineTo(w, h); g.fill();
  };
  hill(200, 22, '#263042', 1); hill(232, 16, '#171d2a', 4);
  for (let i = 0; i < 9; i++) { const x = 30 + i * 13 + rnd(i) * 6, y = 222 - Math.sin(x * 0.012 + 4) * 16; g.fillStyle = '#10141e'; g.beginPath(); g.moveTo(x, y - 26 - rnd(i * 5) * 12); g.lineTo(x + 7, y + 4); g.lineTo(x - 7, y + 4); g.fill(); }
  const paper = texCanvas('paper');
  if (paper) { g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.35; g.drawImage(paper, 0, 0, w, h); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
  const tone = g.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, w * 0.7); tone.addColorStop(0, 'rgba(120,90,40,0)'); tone.addColorStop(1, 'rgba(120,90,40,0.35)');
  g.fillStyle = tone; g.fillRect(0, 0, w, h);
  return c;
}

/** The framed print over the bed, with a cream mount. */
export function buildPrint(m: RoomMats, M: Mats): THREE.Group {
  const g = new THREE.Group(), fw = 0.56, fh = 0.44, bar = 0.035;
  const b = new Batch();
  const o = { r: 0.006, k: 2, center: true };
  b.add(m.walnut, at(bbox(fw, bar, 0.03, o), 0, fh / 2 - bar / 2, 0));
  b.add(m.walnut, at(bbox(fw, bar, 0.03, o), 0, -fh / 2 + bar / 2, 0));
  b.add(m.walnut, at(bbox(bar, fh - bar * 2, 0.03, { ...o, along: 'y' }), -fw / 2 + bar / 2, 0, 0));
  b.add(m.walnut, at(bbox(bar, fh - bar * 2, 0.03, { ...o, along: 'y' }), fw / 2 - bar / 2, 0, 0));
  // a thin gilt slip inside the moulding
  const slip = { r: 0.002, k: 4, center: true };
  b.add(m.brass, at(bbox(fw - bar * 2 + 0.01, 0.008, 0.012, slip), 0, fh / 2 - bar, 0.006));
  b.add(m.brass, at(bbox(fw - bar * 2 + 0.01, 0.008, 0.012, slip), 0, -fh / 2 + bar, 0.006));
  b.add(m.brass, at(bbox(0.008, fh - bar * 2, 0.012, { ...slip, along: 'y' }), -fw / 2 + bar, 0, 0.006));
  b.add(m.brass, at(bbox(0.008, fh - bar * 2, 0.012, { ...slip, along: 'y' }), fw / 2 - bar, 0, 0.006));
  g.add(b.build('frame'));
  const mount = new THREE.Mesh(new THREE.PlaneGeometry(fw - bar * 2, fh - bar * 2), M.std({ color: 0xe9dfc8, roughness: 0.95 }));
  mount.position.z = -0.004;
  const art = new THREE.Mesh(new THREE.PlaneGeometry(fw - bar * 2 - 0.08, fh - bar * 2 - 0.08), M.std({ map: M.canvasTex(printCanvas()), roughness: 0.6 }));
  art.position.z = -0.002;
  g.add(mount, art);
  g.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh) me.receiveShadow = true; });
  (g.children[0] as THREE.Mesh).castShadow = true;
  const sh = contact(fw + 0.12, fh + 0.12, 0.35); sh.rotation.set(Math.PI / 2, 0, 0); sh.position.set(0.015, -0.025, -0.013); g.add(sh);
  g.position.set(-1.12, 1.68, R.z0 + 0.018);
  return g;
}

// ------------------------------------------------------------------ the shared materials

export interface RoomMats {
  walnut: THREE.MeshStandardMaterial; walnutDark: THREE.MeshStandardMaterial; oakFloor: THREE.MeshStandardMaterial; plaster: THREE.MeshStandardMaterial;
  linen: THREE.MeshStandardMaterial; sheet: THREE.MeshStandardMaterial; quilt: THREE.MeshStandardMaterial; knit: THREE.MeshStandardMaterial;
  curtain: THREE.MeshStandardMaterial; brass: THREE.MeshStandardMaterial; chrome: THREE.MeshStandardMaterial; alu: THREE.MeshStandardMaterial;
  rug: THREE.MeshStandardMaterial; shade: THREE.MeshStandardMaterial; shadeGlow: THREE.MeshBasicMaterial; black: THREE.MeshStandardMaterial;
  books: THREE.MeshStandardMaterial; pages: THREE.MeshStandardMaterial; frame: THREE.MeshStandardMaterial; terracotta: THREE.MeshStandardMaterial; leaf: THREE.MeshStandardMaterial;
}
export function roomMats(M: Mats): RoomMats {
  const floor = M.canvasTex(floorCanvas()); floor.repeat.set(1, 1);
  return {
    walnut: M.std({ map: M.photo('walnut'), color: M.photo('walnut') ? 0xffffff : 0x6a3a1e, roughness: 0.42 }),
    walnutDark: M.std({ map: M.photo('walnut', '#7a5a48'), color: 0xffffff, roughness: 0.5 }),
    oakFloor: M.std({ map: floor, roughness: 0.5 }),
    plaster: M.std({ map: M.canvasTex(plasterCanvas()), roughness: 0.95 }),
    linen: M.std({ map: M.photo('linen', '#f1e9dc'), roughness: 0.92 }),
    sheet: M.std({ map: M.photo('linen', '#f6f0e6'), roughness: 0.9 }),
    quilt: M.std({ map: M.photo('velvet', '#4a5a7c'), roughness: 0.85 }),
    knit: M.std({ map: M.canvasTex(knitCanvas('#b8893e')), roughness: 1 }),
    curtain: M.std({ map: M.photo('linen', '#c7b393'), roughness: 0.95, side: THREE.DoubleSide }),
    brass: M.std({ color: 0xc9a05a, metalness: 1, roughness: 0.3, map: M.photo('brushed', '#d8b070') }),
    chrome: M.std({ color: 0xdfe3e6, metalness: 1, roughness: 0.18 }),
    alu: M.std({ color: 0xbfc4c8, metalness: 0.9, roughness: 0.35, map: M.photo('brushed', '#c8ccd0') }),
    rug: M.std({ map: M.canvasTex(rugCanvas()), roughness: 1 }),
    shade: M.std({ map: M.photo('linen', '#efe0c0'), roughness: 0.95, side: THREE.DoubleSide, emissive: new THREE.Color(0xffb060), emissiveIntensity: 0 }),
    shadeGlow: M.keep(new THREE.MeshBasicMaterial({ color: 0xffd9a0, side: THREE.BackSide, toneMapped: false })),
    black: M.std({ color: 0x141213, roughness: 0.35 }),
    books: M.std({ map: M.photo('bookcloth', '#ffffff'), vertexColors: true, roughness: 0.8 }),
    pages: M.std({ color: 0xe9dfc8, roughness: 0.95 }),
    frame: M.std({ map: M.photo('walnut', '#5a4030'), color: 0xffffff, roughness: 0.45 }),
    terracotta: M.std({ color: 0xa8603e, roughness: 0.85 }),
    leaf: M.std({ color: 0x3c5a34, roughness: 0.6, side: THREE.DoubleSide }),
  };
}

// ------------------------------------------------------------------ the room

function archShape(cx: number, y0: number, ys: number, w: number, inset = 0): THREE.Path {
  const p = new THREE.Path(), r = w / 2 - inset;
  p.moveTo(cx - r, y0 + inset);
  p.lineTo(cx + r, y0 + inset);
  p.lineTo(cx + r, ys);
  p.absarc(cx, ys, r, 0, Math.PI, false);
  p.lineTo(cx - r, y0 + inset);
  return p;
}
export function windowShape(inset = 0): THREE.Shape {
  const W = R.win, s = new THREE.Shape(), r = W.w / 2 - inset;
  s.moveTo(W.cx - r, W.y0 + inset); s.lineTo(W.cx + r, W.y0 + inset); s.lineTo(W.cx + r, W.ys); s.absarc(W.cx, W.ys, r, 0, Math.PI, false); s.lineTo(W.cx - r, W.y0 + inset);
  return s;
}

/** Walls (plaster over a walnut wainscot), floorboards, ceiling and beams, the window with its curtains. */
export function buildRoom(M: Mats, m: RoomMats): THREE.Group {
  const g = new THREE.Group();
  const W = R.win;
  const plasterK = 1 / 1.6, floorK = 1 / 1.2;
  // floor
  const fw = R.x1 - R.x0, fd = R.z1 - R.z0;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(fw, fd).rotateX(-Math.PI / 2), m.oakFloor);
  floor.position.set((R.x0 + R.x1) / 2, 0, (R.z0 + R.z1) / 2);
  { const uv = floor.geometry.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * fw * floorK, uv.getY(i) * fd * floorK); }
  floor.receiveShadow = true;
  g.add(floor);
  const planeUV = (geo: THREE.BufferGeometry, k: number, ax: 'xy' | 'zy') => {
    const p = geo.attributes.position as THREE.BufferAttribute, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { uv[i * 2] = (ax === 'xy' ? p.getX(i) : p.getZ(i)) * k; uv[i * 2 + 1] = p.getY(i) * k; }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return geo;
  };
  // the back wall, with the window cut through it
  const back = new THREE.Shape();
  back.moveTo(R.x0, 0); back.lineTo(R.x1, 0); back.lineTo(R.x1, R.H); back.lineTo(R.x0, R.H); back.lineTo(R.x0, 0);
  back.holes.push(archShape(W.cx, W.y0, W.ys, W.w));
  const bw = new THREE.Mesh(planeUV(new THREE.ShapeGeometry(back, 24), plasterK, 'xy'), m.plaster);
  bw.position.z = R.z0; bw.receiveShadow = true;
  g.add(bw);
  // the depth of the wall round the window (the oak is thick)
  const rev = new THREE.ExtrudeGeometry(windowShape(), { depth: W.depth, bevelEnabled: false, curveSegments: 24 });
  rev.translate(0, 0, R.z0 - W.depth);
  const hidden = M.keep(new THREE.MeshBasicMaterial({ visible: false }));
  const revMat = M.std({ map: (m.plaster.map as THREE.Texture), roughness: 0.95, side: THREE.BackSide });
  const reveal = new THREE.Mesh(planeUV(rev, plasterK, 'xy'), [hidden, revMat]);
  reveal.receiveShadow = true;
  g.add(reveal);
  // side walls, front wall and ceiling (the room closes round the camera)
  const side = (x: number, dir: 1 | -1) => {
    const geo = planeUV(new THREE.PlaneGeometry(fd, R.H).rotateY(dir * Math.PI / 2).translate(x, R.H / 2, (R.z0 + R.z1) / 2), plasterK, 'zy');
    const w = new THREE.Mesh(geo, m.plaster); w.receiveShadow = true; g.add(w);
  };
  side(R.x0, 1); side(R.x1, -1);
  const front = new THREE.Mesh(new THREE.PlaneGeometry(fw, R.H).rotateY(Math.PI).translate(0, R.H / 2, R.z1), m.plaster); g.add(front);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(fw, fd).rotateX(Math.PI / 2).translate(0, R.H, (R.z0 + R.z1) / 2), m.plaster); g.add(ceil);
  // beams
  const bb = new Batch();
  for (let z = R.z0 + 0.5; z < R.z1; z += 1.3) bb.add(m.walnutDark, at(bbox(fw, 0.16, 0.14, { r: 0.01, k: 1.6 }), 0, R.H - 0.16, z));
  bb.add(m.walnutDark, at(bbox(fw, 0.12, 0.1, { r: 0.01, k: 1.6 }), 0, R.H - 0.12, R.z0 + 0.05));
  // the wainscot: walnut boards, raised panels, a dado rail and a skirting board on the back and side walls
  const WH = 0.8;
  const panelsAlong = (x0: number, x1: number, place: (u: number, len: number, geo: THREE.BufferGeometry) => THREE.BufferGeometry) => {
    const len = x1 - x0, n = Math.max(1, Math.round(len / 0.62)), pw = len / n;
    bb.add(m.walnut, place(x0 + len / 2, len, bbox(len, WH, 0.018, { r: 0.002, k: 1.7, along: 'y' })));
    for (let i = 0; i < n; i++) bb.add(m.walnut, place(x0 + pw * (i + 0.5), pw - 0.1, bbox(pw - 0.12, WH - 0.26, 0.016, { r: 0.008, k: 1.7, along: 'y' }).translate(0, 0.13, 0.014)));
    bb.add(m.walnut, place(x0 + len / 2, len, bbox(len, 0.05, 0.05, { r: 0.01, k: 1.7 }).translate(0, WH - 0.04, 0.012)));
    bb.add(m.walnutDark, place(x0 + len / 2, len, bbox(len, 0.12, 0.034, { r: 0.006, k: 1.7 }).translate(0, 0, 0.01)));
  };
  panelsAlong(R.x0, R.x1, (u, _l, geo) => geo.translate(u, 0, R.z0 + 0.009));
  panelsAlong(R.z0, R.z1, (u, _l, geo) => geo.rotateY(Math.PI / 2).translate(R.x0 + 0.009, 0, u));
  panelsAlong(R.z0, R.z1, (u, _l, geo) => geo.rotateY(-Math.PI / 2).translate(R.x1 - 0.009, 0, u));
  // the window: a walnut frame on the glass, glazing bars, a deep sill
  const fz = GLASS_Z + 0.01;
  const ring = windowShape(); ring.holes.push(archShape(W.cx, W.y0, W.ys, W.w, 0.05));
  const fr = new THREE.ExtrudeGeometry(ring, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2, curveSegments: 28 });
  fr.translate(0, 0, fz);
  const wb = new Batch();
  wb.add(m.walnut, planeUV(fr, 1.5, 'xy'));
  const bar = (x: number, y: number, w: number, h: number) => wb.add(m.walnut, at(bbox(w, h, 0.04, { r: 0.006, k: 1.5 }), x, y, fz + 0.04));
  bar(W.cx, W.y0, 0.04, WIN_TOP - W.y0 - 0.02);
  bar(W.cx, W.ys - 0.02, W.w - 0.06, 0.045);
  bar(W.cx, W.y0 + (W.ys - W.y0) / 2 - 0.015, W.w - 0.06, 0.03);
  for (const s of [-1, 1]) bar(W.cx + s * W.w / 4, W.y0, 0.028, W.ys - W.y0);
  // arch spokes
  for (const a of [Math.PI / 4, (3 * Math.PI) / 4]) {
    const L = W.w / 2 - 0.04, sp = bbox(0.026, L, 0.036, { r: 0.006, k: 1.5 });
    sp.rotateZ(a - Math.PI / 2); sp.translate(W.cx, W.ys, fz + 0.045);
    wb.add(m.walnut, sp);
  }
  // the sill, out into the room
  wb.add(m.walnut, at(bbox(W.w + 0.22, 0.045, W.depth + 0.14, { r: 0.008, k: 1.7 }), W.cx, W.y0 - 0.045, R.z0 - W.depth / 2 + 0.07));
  wb.add(m.walnut, at(bbox(W.w + 0.12, 0.06, 0.03, { r: 0.006, k: 1.7 }), W.cx, W.y0 - 0.1, R.z0 + 0.12));
  g.add(wb.build('window'));
  // linen curtains on a brass rod, tied back
  const rodY = WIN_TOP + 0.16;
  const rb = new Batch();
  // one curtain, drawn to the right (the bed's headboard is on the left)
  const rx0 = W.cx - W.w / 2 - 0.12, rx1 = W.cx + W.w / 2 + 0.62;
  rb.add(m.brass, at(cyl(0.012, rx1 - rx0, 12).rotateZ(Math.PI / 2), rx1, rodY, R.z0 + 0.09));
  for (const x of [rx0, rx1]) {
    rb.add(m.brass, at(new THREE.SphereGeometry(0.028, 14, 10), x, rodY, R.z0 + 0.09));
    rb.add(m.brass, at(cyl(0.008, 0.09, 8).rotateX(Math.PI / 2), x + (x < W.cx ? 0.08 : -0.08), rodY, R.z0 + 0.045));
  }
  g.add(curtain(m, W.cx + W.w / 2 + 0.3, 1, rodY));
  g.add(rb.build('rod'));
  g.add(bb.build('wood'));
  // soft occlusion where the walls meet the floor and each other
  const strips: [number, number, number, number, number][] = [
    [(R.x0 + R.x1) / 2, R.z0 + 0.04, fw, 0, 0.32], [R.x0 + 0.04, (R.z0 + R.z1) / 2, fd, Math.PI / 2, 0.32], [R.x1 - 0.04, (R.z0 + R.z1) / 2, fd, -Math.PI / 2, 0.32],
  ];
  for (const [x, z, len, ry, w] of strips) {
    const s = aoStrip(len, w, 0.5); s.geometry.rotateX(-Math.PI / 2).translate(0, 0, w / 2); s.rotation.y = ry; s.position.set(x, 0.002, z);
    M.keep((s.material as THREE.MeshBasicMaterial).map!); g.add(s);
  }
  for (const x of [R.x0, R.x1]) {
    const s = aoStrip(R.H, 0.4, 0.35); s.geometry.rotateZ(x < 0 ? Math.PI / 2 : -Math.PI / 2).translate(x < 0 ? 0.2 : -0.2, 0, 0); s.position.set(x, R.H / 2, R.z0 + 0.003);
    M.keep((s.material as THREE.MeshBasicMaterial).map!); g.add(s);
  }
  const top = aoStrip(fw, 0.5, 0.4); top.geometry.translate(0, -0.25, 0); top.position.set(0, R.H, R.z0 + 0.003); M.keep((top.material as THREE.MeshBasicMaterial).map!); g.add(top);
  // the rug
  const rug = new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), m.rug);
  rug.scale.set(1.05, 1, 0.72); rug.position.set(0.25, 0.008, -0.35); rug.receiveShadow = true;
  const rugEdge = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.008, 64, 1, true), m.rug);
  rugEdge.scale.copy(rug.scale); rugEdge.position.set(0.25, 0.004, -0.35);
  g.add(rug, rugEdge);
  g.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh && !me.userData.blob) me.receiveShadow = true; });
  return g;
}

/** A linen curtain hanging in soft folds from the rod, gathered by a tie-back and pooling a little on the floor. */
function curtain(m: RoomMats, x: number, side: 1 | -1, top: number): THREE.Mesh {
  const NU = 40, NV = 24, Wd = 0.48, Hh = top - 0.01;
  const geo = new THREE.PlaneGeometry(1, 1, NU, NV);
  const p = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5, v = 0.5 - p.getY(i); // u across (0 = window side), v down
    // straight, heavy folds, the window-side edge drawn a little aside towards the hem
    const width = Wd * (1 - 0.18 * v * v);
    const deep = 0.6 + 0.4 * v;
    const folds = (Math.sin(u * Math.PI * 7 + 0.4) * 0.03 + Math.sin(u * Math.PI * 15 + 1.3) * 0.006) * deep;
    const px = x + side * (Wd / 2 - width * (1 - u));
    const y = top - v * Hh;
    const z = R.z0 + 0.1 + folds + Math.max(0, v - 0.97) * 0.5;
    p.setXYZ(i, px, y, z);
    uv.setXY(i, u * 2.2, (1 - v) * 4.5);
  }
  geo.computeVertexNormals();
  const me = new THREE.Mesh(geo, m.curtain);
  me.castShadow = true; me.receiveShadow = true;
  return me;
}

// ------------------------------------------------------------------ the bed

/** Fabric draped over a box: a cross-section (flat top, a rounded edge, a fall down each side) swept along z, with
 * quilting puffs on top and loose folds in the fall. Origin at the centre of the top; z from 0 to `len`. */
function drape(w: number, len: number, fall: number, o: { puff?: number; quilt?: number; r?: number; seed?: number; uvK?: number } = {}): THREE.BufferGeometry {
  const r = o.r ?? 0.05, seed = o.seed ?? 1;
  // the profile: from the left hem up and over to the right hem
  const prof: [number, number, number][] = []; // x, y, arc length
  const push = (x: number, y: number) => { const l = prof.length ? prof[prof.length - 1] : null; prof.push([x, y, l ? l[2] + Math.hypot(x - l[0], y - l[1]) : 0]); };
  const half = w / 2;
  for (let i = 0; i <= 6; i++) push(-half - r - 0.004 * i, -fall + (fall - r) * (i / 6));
  for (let i = 1; i <= 8; i++) { const a = Math.PI - (i / 8) * (Math.PI / 2); push(-half + Math.cos(a) * r, -r + Math.sin(a) * r); }
  for (let i = 1; i <= 16; i++) push(-half + (w * i) / 16, 0);
  for (let i = 1; i <= 8; i++) { const a = Math.PI / 2 - (i / 8) * (Math.PI / 2); push(half + Math.cos(a) * r, -r + Math.sin(a) * r); }
  for (let i = 1; i <= 6; i++) push(half + r + 0.004 * i, -r - (fall - r) * (i / 6));
  const NZ = 40, nP = prof.length, total = prof[nP - 1][2];
  const pos = new Float32Array(nP * (NZ + 1) * 3), uv = new Float32Array(nP * (NZ + 1) * 2), idx: number[] = [];
  const k = o.uvK ?? 3;
  for (let j = 0; j <= NZ; j++) {
    const z = (j / NZ) * len;
    for (let i = 0; i < nP; i++) {
      let [x, y] = prof[i];
      const s = prof[i][2];
      if (Math.abs(x) <= half + 0.001 && y > -0.001) {
        const q = o.quilt ?? 0;
        if (q) y += (o.puff ?? 0.012) * (0.55 + 0.45 * Math.cos((x / q) * Math.PI * 2)) * (0.55 + 0.45 * Math.cos((z / q) * Math.PI * 2));
        else y += (o.puff ?? 0.012) * Math.sin(Math.PI * (x + half) / w) * (0.6 + 0.4 * Math.sin(z * 3 + seed));
      }
      if (y < -r) {
        const dn = (-r - y) / (fall - r);
        x += Math.sign(x) * (Math.sin(z * 11 + seed * 3) * 0.012 + Math.sin(z * 23 + seed) * 0.005) * dn;
        y += Math.sin(z * 9 + seed) * 0.01 * dn;
      }
      const v = (j * nP + i);
      pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z;
      uv[v * 2] = (s - total / 2) * k; uv[v * 2 + 1] = z * k;
      if (j < NZ && i < nP - 1) { const a = v, b = v + 1, c = v + nP, d = v + nP + 1; idx.push(a, c, b, b, c, d); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A plump pillow: a squashed, slightly pinched sphere. */
function pillow(w: number, h: number, d: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(0.5, 40, 24);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i) * 2, y = p.getY(i) * 2, z = p.getZ(i) * 2;
    // square it off a little in plan and pinch the corners thin
    const sq = Math.pow(Math.abs(x) ** 4 + Math.abs(z) ** 4, 0.25) || 1, r = Math.hypot(x, z) || 1;
    const k = THREE.MathUtils.lerp(1, r / sq, 0.65);
    x *= k; z *= k;
    y *= 1 - 0.55 * Math.max(Math.abs(x), Math.abs(z)) ** 3;
    p.setXYZ(i, x * w / 2, y * h / 2, z * d / 2);
  }
  g.computeVertexNormals();
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 2);
  return g;
}

/** The bed: a walnut frame with an arched headboard, a linen-dressed mattress, the indigo quilt turned down over a
 * white sheet, two pillows, and a mustard cable-knit throw across the foot. */
export function buildBed(m: RoomMats): THREE.Group {
  const B = R.bed, g = new THREE.Group();
  const zH = R.z0 + 0.05, zF = zH + B.l;
  const b = new Batch();
  // headboard: an arched panel with a moulded edge
  const hs = new THREE.Shape(), hw = B.w / 2 + 0.06, hh = 1.18;
  hs.moveTo(-hw, 0.18); hs.lineTo(hw, 0.18); hs.lineTo(hw, hh - 0.2); hs.quadraticCurveTo(hw, hh - 0.05, hw - 0.18, hh - 0.04); hs.quadraticCurveTo(0, hh + 0.08, -hw + 0.18, hh - 0.04); hs.quadraticCurveTo(-hw, hh - 0.05, -hw, hh - 0.2); hs.lineTo(-hw, 0.18);
  const hg = new THREE.ExtrudeGeometry(hs, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 3, curveSegments: 20 });
  { const p = hg.attributes.position as THREE.BufferAttribute, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) * 1.7; uv[i * 2 + 1] = p.getY(i) * 1.7; } hg.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
  b.add(m.walnut, at(hg, B.x, 0, zH - 0.025));
  // a carved crescent moon on the headboard
  const moon = new THREE.Shape(); moon.absarc(0, 0, 0.09, 0, Math.PI * 2, false); const bite = new THREE.Path(); bite.absarc(0.045, 0.02, 0.08, 0, Math.PI * 2, true); moon.holes.push(bite);
  b.add(m.brass, at(new THREE.ExtrudeGeometry(moon, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2, curveSegments: 24 }), B.x, hh - 0.2, zH + 0.04));
  // posts, rails, footboard, legs
  for (const s of [-1, 1]) {
    b.add(m.walnut, at(lathe([[0.04, 0], [0.035, 0.05], [0.03, 0.3], [0.038, 0.33], [0.03, 0.36], [0.03, hh - 0.08], [0.045, hh - 0.05], [0.04, hh], [0.02, hh + 0.04], [0.001, hh + 0.05]], 16, { k: 2 }), B.x + s * (hw + 0.02), 0, zH));
    b.add(m.walnut, at(lathe([[0.04, 0], [0.035, 0.05], [0.03, 0.3], [0.038, 0.33], [0.03, 0.36], [0.03, 0.66], [0.045, 0.69], [0.04, 0.72], [0.02, 0.75], [0.001, 0.76]], 16, { k: 2 }), B.x + s * (hw + 0.02), 0, zF));
    b.add(m.walnut, at(bbox(0.04, 0.16, B.l, { r: 0.008, k: 1.7 }), B.x + s * (B.w / 2 + 0.02), 0.16, (zH + zF) / 2));
  }
  b.add(m.walnut, at(bbox(B.w + 0.12, 0.42, 0.045, { r: 0.012, k: 1.7 }), B.x, 0.24, zF));
  b.add(m.walnut, at(bbox(B.w + 0.12, 0.05, 0.06, { r: 0.012, k: 1.7 }), B.x, 0.66, zF));
  g.add(b.build('bedframe'));
  // the mattress, a fitted sheet
  const mat = new THREE.Mesh(new RoundedBoxGeometry(B.w, 0.2, B.l - 0.06, 4, 0.05), m.sheet);
  { const uv = mat.geometry.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 6); }
  mat.position.set(B.x, B.top - 0.1, (zH + zF) / 2);
  g.add(mat);
  // the quilt, turned down two thirds of the way up, over a fold of white sheet
  const qz = zH + 0.52;
  const quilt = new THREE.Mesh(drape(B.w + 0.02, zF - qz + 0.03, 0.3, { quilt: 0.2, puff: 0.022, r: 0.06, seed: 2, uvK: 3 }), m.quilt);
  quilt.position.set(B.x, B.top + 0.03, qz);
  const fold = new THREE.Mesh(drape(B.w + 0.04, 0.16, 0.2, { puff: 0.01, r: 0.07, seed: 5, uvK: 4 }), m.sheet);
  fold.position.set(B.x, B.top + 0.055, qz - 0.06);
  // the throw across the foot
  const thr = new THREE.Mesh(drape(B.w + 0.06, 0.5, 0.36, { puff: 0.012, r: 0.07, seed: 7, uvK: 2.4 }), m.knit);
  thr.position.set(B.x, B.top + 0.075, zF - 0.62);
  thr.rotation.y = 0.04;
  g.add(quilt, fold, thr);
  // pillows leaning on the headboard
  for (const [dx, ry, rz] of [[-0.27, 0.06, 0.04], [0.27, -0.08, -0.05]] as const) {
    const p = new THREE.Mesh(pillow(0.52, 0.17, 0.34), m.linen);
    p.position.set(B.x + dx, B.top + 0.1, zH + 0.22);
    p.rotation.set(-0.5, ry, rz);
    g.add(p);
  }
  g.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh) { me.castShadow = true; me.receiveShadow = true; } });
  const sh = contact(B.w + 0.5, B.l + 0.4, 0.6); sh.position.set(B.x, 0.012, (zH + zF) / 2); g.add(sh);
  return g;
}

// ------------------------------------------------------------------ the bedside table and its lamp

export interface Lamp { group: THREE.Group; chain: THREE.Group; pull: THREE.Object3D; bulb: THREE.Vector3; glow: THREE.Mesh }
/** The bedside table: a walnut top with a rounded edge, a drawer with a brass knob, tapered legs, a lower shelf with
 * books. Origin at the floor under the centre; the top is at R.table.h. */
export function buildTable(m: RoomMats): THREE.Group {
  const T = R.table, g = new THREE.Group(), b = new Batch();
  b.add(m.walnut, at(bbox(T.w, 0.032, T.d, { r: 0.012, k: 1.7 }), 0, T.h - 0.032, 0));
  b.add(m.walnut, at(bbox(T.w - 0.06, 0.13, T.d - 0.06, { r: 0.004, k: 1.7 }), 0, T.h - 0.162, 0));
  b.add(m.walnutDark, at(bbox(T.w - 0.12, 0.1, 0.012, { r: 0.006, k: 1.7 }), 0, T.h - 0.148, T.d / 2 - 0.026));
  b.add(m.brass, at(new THREE.SphereGeometry(0.016, 14, 10), 0, T.h - 0.098, T.d / 2 - 0.012));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(m.walnut, at(cyl(0.02, T.h - 0.16, 12, { r2: 0.014 }).rotateX(Math.PI).translate(0, T.h - 0.16, 0), sx * (T.w / 2 - 0.05), 0, sz * (T.d / 2 - 0.05)));
  b.add(m.walnut, at(bbox(T.w - 0.08, 0.022, T.d - 0.08, { r: 0.006, k: 1.7 }), 0, 0.12, 0));
  g.add(b.build('table'));
  const bk = books([[0.03, 0.2, 0.15], [0.028, 0.24, 0.17], [0.035, 0.22, 0.16], [0.025, 0.2, 0.14], [0.032, 0.23, 0.16]], 7, m);
  bk.rotation.z = 0; bk.position.set(-0.12, 0.142, 0); g.add(bk);
  const lying = books([[0.04, 0.24, 0.17], [0.03, 0.22, 0.16]], 3, m, true); lying.position.set(0.16, 0.142, 0); g.add(lying);
  g.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh) { me.castShadow = true; me.receiveShadow = true; } });
  const sh = contact(T.w + 0.35, T.d + 0.35, 0.55); sh.position.y = 0.011; g.add(sh);
  return g;
}

/** The brass bedside lamp: a turned baluster base, a linen drum shade glowing from inside, a brass ball chain ending in
 * an acorn pull. Origin at its foot. */
export function buildLamp(m: RoomMats): Lamp {
  const g = new THREE.Group(), b = new Batch();
  b.add(m.brass, lathe([[0.085, 0], [0.085, 0.012], [0.07, 0.022], [0.03, 0.04], [0.022, 0.07], [0.05, 0.13], [0.056, 0.17], [0.04, 0.22], [0.016, 0.25], [0.012, 0.3], [0.018, 0.31], [0.016, 0.33]], 28));
  b.add(m.black, at(cyl(0.017, 0.03, 16), 0, 0.33, 0));
  // the harp
  b.add(m.brass, at(new THREE.TorusGeometry(0.1, 0.0035, 8, 24, Math.PI), 0, 0.31, 0, 0, 0, 0));
  g.add(b.build('lamp'));
  const shadeGeo = new THREE.CylinderGeometry(0.115, 0.165, 0.2, 40, 1, true);
  { const p = shadeGeo.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)); const k = 1 + Math.sin(a * 40) * 0.012; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } shadeGeo.computeVertexNormals(); }
  const shade = new THREE.Mesh(shadeGeo, m.shade); shade.position.y = 0.42; shade.castShadow = true;
  const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.162, 0.198, 40, 1, true), m.shadeGlow); glow.position.y = 0.42;
  const rims = new Batch();
  rims.add(m.brass, at(new THREE.TorusGeometry(0.115, 0.003, 6, 40).rotateX(Math.PI / 2), 0, 0.52, 0));
  rims.add(m.brass, at(new THREE.TorusGeometry(0.165, 0.003, 6, 40).rotateX(Math.PI / 2), 0, 0.32, 0));
  rims.add(m.brass, at(new THREE.SphereGeometry(0.016, 12, 8), 0, 0.54, 0));
  g.add(shade, glow, rims.build('rims'));
  // the ball chain from the socket, hanging below the shade, and its brass acorn
  const chain = new THREE.Group();
  chain.position.set(0.05, 0.345, 0.05);
  const cb = new Batch();
  for (let i = 0; i < 22; i++) cb.add(m.brass, at(new THREE.SphereGeometry(0.0028, 6, 4), 0, -i * 0.0075, 0));
  const pull = new THREE.Group();
  const ab = new Batch();
  ab.add(m.brass, lathe([[0.001, 0], [0.012, 0.006], [0.016, 0.018], [0.015, 0.028], [0.017, 0.03], [0.0015, 0.04]], 18).rotateX(Math.PI).translate(0, 0.04, 0));
  ab.add(m.walnutDark, at(new THREE.SphereGeometry(0.019, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.034, 0));
  pull.add(ab.build('acorn'));
  pull.position.y = -22 * 0.0075 - 0.04;
  chain.add(cb.build('chain'), pull);
  g.add(chain);
  g.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh && me !== glow) { me.castShadow = true; me.receiveShadow = true; } });
  const sh = contact(0.26, 0.26, 0.5); sh.position.y = 0.002; g.add(sh);
  return { group: g, chain, pull, bulb: V(0, 0.38, 0), glow };
}

/** Books from [thickness, height, depth] rows, standing side by side (or lying in a stack), in cloth colours. */
export function books(rows: [number, number, number][], seed: number, m: RoomMats, lying = false): THREE.Group {
  const cols = ['#6b2f2a', '#2f4a3a', '#2c3a5a', '#8a6a3a', '#4a2f4a', '#7a5a2a', '#3a4a4a', '#8a3a2a', '#2a3a2a', '#5a4a6a'];
  const covers: THREE.BufferGeometry[] = [], pages: THREE.BufferGeometry[] = [];
  let x = 0;
  rows.forEach(([t, h, d], i) => {
    const c = new THREE.Color(cols[Math.floor(rnd(seed * 13 + i) * cols.length)]);
    const cv = bbox(t, h, d, { r: 0.003, k: 4, along: 'y' });
    const n = (cv.attributes.position as THREE.BufferAttribute).count, col = new Float32Array(n * 3);
    for (let j = 0; j < n; j++) { col[j * 3] = c.r; col[j * 3 + 1] = c.g; col[j * 3 + 2] = c.b; }
    cv.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const pg = bbox(t - 0.006, h - 0.012, d - 0.004, { r: 0.001 }).translate(0, 0.006, 0.004);
    const tilt = lying ? 0 : (rnd(seed + i * 3) - 0.5) * 0.04;
    const mm = new THREE.Matrix4();
    if (lying) mm.makeTranslation(-h / 2 + (rnd(i + seed) - 0.5) * 0.03, x + t / 2, (rnd(i * 5 + seed) - 0.5) * 0.02).multiply(new THREE.Matrix4().makeRotationZ(-Math.PI / 2));
    else mm.makeTranslation(x + t / 2, 0, (rnd(i * 7 + seed) - 0.5) * 0.02).multiply(new THREE.Matrix4().makeRotationZ(tilt));
    cv.applyMatrix4(mm); pg.applyMatrix4(mm);
    covers.push(cv); pages.push(pg);
    x += lying ? t : t + 0.002;
  });
  const g = new THREE.Group();
  const cm = mergeGeometries(covers.map((q) => (q.index ? q.toNonIndexed() : q)), false); covers.forEach((q) => q.dispose());
  const pm = mergeGeometries(pages.map((q) => { const n = q.index ? q.toNonIndexed() : q; n.deleteAttribute('uv'); return n; }), false); pages.forEach((q) => q.dispose());
  if (cm) g.add(new THREE.Mesh(cm, m.books));
  if (pm) g.add(new THREE.Mesh(pm, m.pages));
  if (!lying) g.position.x = -x / 2;
  g.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh) { me.castShadow = true; me.receiveShadow = true; } });
  const w = new THREE.Group(); w.add(g);
  return w;
}

/** The bookshelf in the corner, full of books, with a little plant on top. */
export function buildShelf(m: RoomMats): THREE.Group {
  const S = R.shelf, g = new THREE.Group(), b = new Batch();
  for (const s of [-1, 1]) b.add(m.walnut, at(bbox(0.03, S.h, S.d, { r: 0.006, k: 1.7 }), s * (S.w / 2 - 0.015), 0, 0));
  b.add(m.walnut, at(bbox(S.w, 0.03, S.d + 0.02, { r: 0.008, k: 1.7 }), 0, S.h, 0.01));
  b.add(m.walnutDark, at(bbox(S.w - 0.06, S.h, 0.012, { k: 1.7 }), 0, 0, -S.d / 2 + 0.006));
  const levels = [0.08, 0.5, 0.92, 1.34];
  for (const y of levels) b.add(m.walnut, at(bbox(S.w - 0.04, 0.024, S.d - 0.01, { r: 0.004, k: 1.7 }), 0, y, 0.005));
  b.add(m.walnut, at(bbox(S.w - 0.04, 0.08, 0.02, { r: 0.004, k: 1.7 }), 0, 0, S.d / 2 - 0.01));
  g.add(b.build('shelf'));
  levels.forEach((y, li) => {
    const rows: [number, number, number][] = [];
    let w = 0;
    for (let i = 0; w < S.w - 0.2; i++) { const t = 0.022 + rnd(li * 31 + i) * 0.026; rows.push([t, 0.2 + rnd(li * 17 + i * 3) * 0.14, 0.15 + rnd(i + li) * 0.06]); w += t + 0.002; }
    if (li === 2) rows.length = Math.max(4, rows.length - 6);
    const bk = books(rows, 11 + li * 5, m); bk.position.set(li === 2 ? -0.12 : 0, y + 0.024, 0.02); g.add(bk);
    if (li === 2) { const lie = books([[0.04, 0.24, 0.17], [0.03, 0.22, 0.16], [0.035, 0.2, 0.15]], 23, m, true); lie.position.set(0.18, y + 0.024, 0.02); g.add(lie); }
  });
  // a trailing pothos on top
  const pot = new THREE.Mesh(lathe([[0.001, 0], [0.06, 0], [0.07, 0.012], [0.075, 0.1], [0.082, 0.11], [0.08, 0.125], [0.07, 0.125], [0.065, 0.11], [0.001, 0.11]], 24), m.terracotta);
  pot.position.set(0.12, S.h + 0.03, 0.02);
  g.add(pot);
  const lb = new Batch();
  for (let i = 0; i < 26; i++) {
    const a = rnd(i * 3) * Math.PI * 2, r = 0.03 + rnd(i * 5) * 0.08, hang = i > 14;
    const leaf = new THREE.PlaneGeometry(0.05, 0.065).translate(0, 0.03, 0);
    const y = hang ? S.h + 0.12 - (i - 14) * 0.055 : S.h + 0.15 + rnd(i) * 0.08;
    const x = hang ? 0.12 + 0.07 + rnd(i * 2) * 0.03 : 0.12 + Math.cos(a) * r;
    const z = hang ? 0.14 + rnd(i * 7) * 0.04 : 0.02 + Math.sin(a) * r;
    lb.add(m.leaf, at(leaf, x, y, z, -0.6 + rnd(i) * 1.2, a, (rnd(i * 9) - 0.5) * 1.2));
  }
  g.add(lb.build('leaves'));
  g.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh) { me.castShadow = true; me.receiveShadow = true; } });
  const sh = contact(S.w + 0.3, S.d + 0.3, 0.55); sh.position.y = 0.011; g.add(sh);
  return g;
}

// ------------------------------------------------------------------ the record cabinet and the record player

export interface Player { group: THREE.Group; platter: THREE.Group; arm: THREE.Group; label: THREE.MeshStandardMaterial; top: number }
export function buildCabinet(m: RoomMats, M: Mats): Player {
  const C = R.cab, g = new THREE.Group(), b = new Batch();
  b.add(m.walnut, at(bbox(C.w, C.h - 0.12, C.d, { r: 0.01, k: 1.7 }), 0, 0.12, 0));
  b.add(m.walnut, at(bbox(C.w + 0.02, 0.03, C.d + 0.02, { r: 0.01, k: 1.7 }), 0, C.h - 0.03, 0));
  for (const s of [-1, 1]) {
    b.add(m.walnutDark, at(bbox(C.w / 2 - 0.04, C.h - 0.2, 0.012, { r: 0.005, k: 1.7, along: 'y' }), s * (C.w / 4), 0.15, C.d / 2));
    b.add(m.brass, at(cyl(0.006, 0.07, 10), s * 0.04, 0.27, C.d / 2 + 0.014));
    for (const sz of [-1, 1]) b.add(m.walnut, at(cyl(0.018, 0.12, 12, { r2: 0.012 }).rotateX(Math.PI).translate(0, 0.12, 0), s * (C.w / 2 - 0.05), 0, sz * (C.d / 2 - 0.05)));
  }
  g.add(b.build('cabinet'));
  // the player: a walnut plinth, an aluminium platter, the record, a chrome tonearm on its pivot
  const P = new THREE.Group(), top = C.h, pb = new Batch();
  pb.add(m.walnut, at(bbox(0.46, 0.07, 0.36, { r: 0.012, k: 1.7 }), 0, 0, 0));
  pb.add(m.black, at(bbox(0.43, 0.006, 0.33, { r: 0.002 }), 0, 0.07, 0));
  for (const [x, z] of [[-0.2, -0.15], [0.2, -0.15], [-0.2, 0.15], [0.2, 0.15]]) pb.add(m.black, at(cyl(0.018, 0.014, 12), x, -0.012, z));
  pb.add(m.alu, at(cyl(0.012, 0.012, 16), 0.17, 0.076, 0.12));
  pb.add(m.alu, at(cyl(0.012, 0.012, 16), 0.13, 0.076, 0.12));
  P.add(pb.build('plinth'));
  const platter = new THREE.Group();
  platter.position.set(-0.04, 0.076, 0);
  const plat = new THREE.Mesh(cyl(0.142, 0.018, 64), m.alu);
  const labelMat = M.std({ map: M.canvasTex(recordCanvas('#9a3a2a')), roughness: 0.32, metalness: 0.1 });
  const rec = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.003, 64), [m.black, labelMat, m.black]);
  rec.position.y = 0.0195;
  const spindle = new THREE.Mesh(cyl(0.004, 0.02, 8), m.chrome); spindle.position.y = 0.018;
  platter.add(plat, rec, spindle);
  P.add(platter);
  const arm = new THREE.Group();
  arm.position.set(0.16, 0.076, -0.11);
  const ab = new Batch();
  ab.add(m.chrome, cyl(0.016, 0.03, 16));
  ab.add(m.chrome, at(cyl(0.0035, 0.24, 8).rotateX(Math.PI / 2), 0, 0.034, 0));
  ab.add(m.black, at(bbox(0.018, 0.01, 0.03, { r: 0.002 }), 0, 0.028, 0.245));
  ab.add(m.chrome, at(cyl(0.012, 0.03, 12).rotateX(Math.PI / 2), 0, 0.034, -0.035));
  arm.add(ab.build('arm'));
  P.add(arm);
  P.position.set(0, top, -0.01);
  P.rotation.y = -0.08;
  g.add(P);
  // sleeves leaning on the cabinet
  const sleeves: [string, string, number][] = [['#2c3a5a', '#7a8aa8', 0], ['#8a4a2a', '#d8a860', 1], ['#2f4a3a', '#8aa878', 2]];
  sleeves.forEach(([a, c, i]) => {
    const sm = M.std({ map: M.canvasTex(sleeveCanvas(a, c, i + 1)), roughness: 0.7 });
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.31, 0.004), [m.pages, m.pages, m.pages, m.pages, sm, m.pages]);
    s.position.set(C.w / 2 + 0.2 + i * 0.02, 0.152, 0.1 - i * 0.025);
    s.rotation.set(0, 0.32 - i * 0.06, 0.16 + i * 0.03);
    s.castShadow = true; s.receiveShadow = true;
    g.add(s);
  });
  g.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh && !me.userData.blob) { me.castShadow = true; me.receiveShadow = true; } });
  const sh = contact(C.w + 0.35, C.d + 0.35, 0.55); sh.position.y = 0.011; g.add(sh);
  return { group: g, platter, arm, label: labelMat, top };
}
/** recolour the record's label for the chosen sound */
export function paintLabel(M: Mats, mat: THREE.MeshStandardMaterial, col: string) {
  const old = mat.map;
  mat.map = M.canvasTex(recordCanvas(col));
  mat.needsUpdate = true;
  old?.dispose();
}

// ------------------------------------------------------------------ the phone and its little bed

/** A modern phone (generic, no brand): satin band, black glass, its lock screen lit. Lies flat, screen up. */
export function buildPhone(m: RoomMats, M: Mats, screen: HTMLCanvasElement): { group: THREE.Group; screen: THREE.MeshBasicMaterial } {
  const g = new THREE.Group();
  const w = 0.072, h = 0.152, d = 0.0082;
  const band = new THREE.Mesh(new RoundedBoxGeometry(w, d, h, 4, 0.0038), M.std({ color: 0x3a3e46, metalness: 0.9, roughness: 0.32 }));
  band.position.y = d / 2;
  const glass = new THREE.Mesh(new RoundedBoxGeometry(w - 0.0016, 0.0012, h - 0.0016, 4, 0.0005), M.phys({ color: 0x050608, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03 }));
  glass.position.y = d;
  const tex = M.canvasTex(screen); tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  const scr = M.keep(new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, color: new THREE.Color(0.75, 0.75, 0.75), transparent: true }));
  const sm = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.006, h - 0.008).rotateX(-Math.PI / 2), scr);
  sm.position.y = d + 0.0008;
  g.add(band, glass, sm);
  band.castShadow = true; band.receiveShadow = true;
  const sh = contact(0.11, 0.19, 0.5); sh.position.y = 0.001; g.add(sh);
  return { group: g, screen: scr };
}
