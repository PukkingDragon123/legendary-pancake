// [cine18] The things the cinematics show, all real 3D: the gift box (printed wrapping paper over four side walls that
// fall open like petals, a satin ribbon round it and a big bow on the lid), the night's score plaque, the level
// medallion, the quest scroll and its wax seal, a ring of runes, a pillar of light, an expanding ring of light, and the
// reward itself: furniture, outfits, plumage and skins (the shop's display models), trinkets (their pixel art built up
// into little 3D models), acorns, moon gems and XP stars.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { inkMaterial } from '../../gfx/ink.ts';
import { TRINKET } from '../../game/catalog.ts';
import type { OwlActor } from '../../owl/actor.ts';
import { canvasText, fontAt, fontReady } from '../../ui/font.ts';
import { M, acornHeap, contactShadow, gem, sack } from '../stages/lodgekit.ts';
import { displayModel, type DisplayItem } from '../stages/lodge.ts';
import { halo, lightShaft } from './set.ts';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const owned: THREE.Material[] = [];
const own = <T extends THREE.Material>(m: T): T => { owned.push(m); return m; };
const geos: THREE.BufferGeometry[] = [];
const g_ = <T extends THREE.BufferGeometry>(g: T): T => { geos.push(g); return g; };
/** Free what the props made (the set calls this when a cinematic ends). */
export function disposeProps() { for (const m of owned.splice(0)) { (m as THREE.MeshStandardMaterial).map?.dispose(); m.dispose(); } for (const g of geos.splice(0)) g.dispose(); }

function canvasTex(c: HTMLCanvasElement, nearest = false): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (nearest) t.magFilter = THREE.NearestFilter;
  return t;
}
const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, cast = true) => { const m = new THREE.Mesh(g_(geo), mat); m.castShadow = cast; m.receiveShadow = true; return m; };

// ------------------------------------------------------------------ the gift box

export type GiftTone = 'common' | 'uncommon' | 'rare' | 'legendary' | 'kraft';
const PAPER: Record<GiftTone, { base: string; dark: string; print: string; ribbon: number; glow: number }> = {
  common: { base: '#6f9e4c', dark: '#557c38', print: '#f3e6c4', ribbon: 0xf4e7c8, glow: 0xffe2a0 },
  uncommon: { base: '#2f8f7a', dark: '#22705f', print: '#ffe08a', ribbon: 0xe9b43c, glow: 0x9ff0d0 },
  rare: { base: '#3a6fc4', dark: '#2a5398', print: '#dfe9ff', ribbon: 0xf2f4fa, glow: 0x9fd0ff },
  legendary: { base: '#e7b23e', dark: '#c48c22', print: '#fff3c0', ribbon: 0xc8303a, glow: 0xffc860 },
  kraft: { base: '#c69a66', dark: '#a87d4c', print: '#a3423f', ribbon: 0xc0383e, glow: 0xffd890 },
};
export const giftGlow = (t: GiftTone) => PAPER[t].glow;

function paperTex(t: GiftTone): THREE.Texture {
  const P = PAPER[t], c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = P.base; g.fillRect(0, 0, 128, 128);
  // paper fibre
  for (let i = 0; i < 900; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'; g.fillRect(Math.random() * 128, Math.random() * 128, 2, 1); }
  // diagonal stripes in a darker shade, little stars and dots printed over them
  g.fillStyle = P.dark;
  for (let k = -128; k < 256; k += 32) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 12, 0); g.lineTo(k + 12 - 128, 128); g.lineTo(k - 128, 128); g.fill(); }
  g.fillStyle = P.print;
  const star = (x: number, y: number, r: number) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.fill(); };
  for (let i = 0; i < 8; i++) star(10 + ((i * 37) % 118), 12 + ((i * 53) % 110), 5);
  for (let i = 0; i < 14; i++) { g.beginPath(); g.arc((i * 29 + 17) % 128, (i * 41 + 31) % 128, 1.8, 0, Math.PI * 2); g.fill(); }
  const tx = canvasTex(c);
  tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
  return tx;
}

export interface GiftBox {
  group: THREE.Group;
  /** the four side walls, each pivoted at its bottom edge (rotation.x on its pivot opens it) */
  walls: THREE.Object3D[];
  lid: THREE.Group;
  bow: THREE.Group;
  /** a point at the middle of the open top */
  mouth: THREE.Vector3;
  /** 0 closed .. 1 the walls lie flat */
  open(k: number): void;
  size: number;
}

/** A gift box `s` wide (sits on y = 0). */
export function giftBox(s: number, tone: GiftTone): GiftBox {
  const P = PAPER[tone];
  const paper = own(new THREE.MeshStandardMaterial({ map: paperTex(tone), roughness: 0.55, envMapIntensity: 0.8 }));
  const inside = own(new THREE.MeshStandardMaterial({ color: 0xe9dcc0, roughness: 0.9 }));
  const satin = own(new THREE.MeshPhysicalMaterial({ color: P.ribbon, roughness: 0.32, sheen: 1, sheenColor: new THREE.Color(0xffffff), sheenRoughness: 0.4, envMapIntensity: 1.1 }));
  const g = new THREE.Group();
  const H = s * 0.78, T = s * 0.045, rw = s * 0.16;
  const base = mesh(new RoundedBoxGeometry(s, T, s, 2, T * 0.4), inside);
  base.position.y = T / 2;
  g.add(base);
  const walls: THREE.Object3D[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const pivot = new THREE.Group();
    pivot.rotation.y = a;
    const hinge = new THREE.Group();
    hinge.position.set(0, T * 0.5, s / 2);
    pivot.add(hinge);
    const w = mesh(new RoundedBoxGeometry(s + (i % 2 ? -T * 2 : 0), H, T, 2, T * 0.45), paper);
    w.position.set(0, H / 2, -T / 2);
    // the paper is printed on the outside, plain card inside
    const card = mesh(new THREE.PlaneGeometry(s * 0.96 + (i % 2 ? -T * 2 : 0), H * 0.96), inside, false);
    card.position.set(0, H / 2, -T - 0.0015);
    card.rotation.y = Math.PI;
    const band = mesh(new THREE.BoxGeometry(rw, H * 1.002, 0.006), satin, false);
    band.position.set(0, H / 2, 0.004);
    hinge.add(w, card, band);
    g.add(pivot);
    walls.push(hinge);
  }
  // the lid: a shallow box with the ribbon crossing it and a big bow
  const lid = new THREE.Group();
  const LH = s * 0.2, LS = s * 1.08;
  const top = mesh(new RoundedBoxGeometry(LS, LH, LS, 3, s * 0.03), paper);
  lid.add(top);
  const b1 = mesh(new THREE.BoxGeometry(rw, LH * 1.04, LS * 1.01), satin, false), b2 = mesh(new THREE.BoxGeometry(LS * 1.01, LH * 1.04, rw), satin, false);
  lid.add(b1, b2);
  const bow = new THREE.Group();
  const loopGeo = new THREE.TorusGeometry(s * 0.16, s * 0.045, 10, 24);
  loopGeo.scale(1, 0.62, 0.42);
  for (const sx of [-1, 1]) {
    const l = mesh(loopGeo.clone(), satin);
    l.position.set(sx * s * 0.15, s * 0.08, 0);
    l.rotation.set(0, sx * 0.25, sx * -0.45);
    bow.add(l);
    const tail = mesh(new THREE.BoxGeometry(rw * 0.8, 0.008, s * 0.32), satin);
    tail.position.set(sx * s * 0.08, 0.004, s * 0.18);
    tail.rotation.set(0.15, sx * 0.5, 0);
    bow.add(tail);
  }
  loopGeo.dispose();
  const knot = mesh(new THREE.SphereGeometry(s * 0.07, 14, 10), satin);
  knot.scale.set(1, 0.8, 0.9);
  knot.position.y = s * 0.05;
  bow.add(knot);
  bow.position.y = LH / 2;
  lid.add(bow);
  lid.position.y = H + T * 0.5 + LH / 2 - s * 0.04;
  g.add(lid);
  g.add(contactShadow(s * 1.7, s * 1.7, 0.55));
  const box: GiftBox = {
    group: g, walls, lid, bow, mouth: V(0, H, 0), size: s,
    open(k: number) { for (const w of walls) w.rotation.x = k * Math.PI * 0.52; },
  };
  return box;
}

// ------------------------------------------------------------------ light

/** A pillar of light rising from a point (`len` tall). */
export function lightPillar(len: number, r0: number, r1: number, color: number): THREE.Mesh {
  const m = lightShaft(len, r0, r1, color);
  m.rotation.x = Math.PI; // brightest at the base, fading upward
  return m;
}
export function setPillar(m: THREE.Mesh, k: number) { (m.material as THREE.ShaderMaterial).uniforms.uK.value = k; m.visible = k > 0.002; }

let ringT: THREE.Texture | null = null;
function ringTex(): THREE.Texture {
  if (ringT) return ringT;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(64, 64, 34, 64, 64, 63);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.55, 'rgba(255,255,255,1)'); gr.addColorStop(0.7, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  ringT = canvasTex(c);
  return ringT;
}
/** A flat ring of light on the floor that expands and fades (a shockwave). Call `k(0..1)`. */
export function shockRing(color: number, r: number): { mesh: THREE.Mesh; k(k: number): void } {
  const mat = inkMaterial(own(new THREE.MeshBasicMaterial({ map: ringTex(), color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })), 'none');
  const m = new THREE.Mesh(g_(new THREE.PlaneGeometry(1, 1)), mat);
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 6;
  return { mesh: m, k(k: number) { m.visible = k > 0 && k < 1; m.scale.setScalar(0.05 + r * 2 * Math.pow(k, 0.6)); mat.opacity = Math.pow(1 - k, 1.5); } };
}
/** A soft glow card (always facing the camera). */
export function glowCard(color: number, size: number): THREE.Sprite {
  const s = new THREE.Sprite(inkMaterial(own(new THREE.SpriteMaterial({ map: halo(), color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 })), 'none'));
  s.scale.setScalar(size);
  s.renderOrder = 7;
  return s;
}

let runeT: THREE.Texture | null = null;
/** A ring of glowing runes drawn on the floor (level up). */
export function runeRing(r: number, color: number): THREE.Mesh {
  if (!runeT) {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d')!;
    g.translate(256, 256);
    g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineCap = 'round';
    g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 240, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 196, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 150, 0, Math.PI * 2); g.stroke();
    // runes between the outer circles
    for (let i = 0; i < 24; i++) {
      g.save(); g.rotate((i / 24) * Math.PI * 2); g.translate(0, -218); g.lineWidth = 3.5;
      const k = (i * 7) % 5; g.beginPath();
      if (k === 0) { g.moveTo(-8, -10); g.lineTo(0, 10); g.lineTo(8, -10); }
      else if (k === 1) { g.moveTo(0, -11); g.lineTo(0, 11); g.moveTo(-7, -4); g.lineTo(7, 4); }
      else if (k === 2) { g.arc(0, 0, 8, 0.4, Math.PI * 1.7); }
      else if (k === 3) { g.moveTo(-8, 10); g.lineTo(-8, -10); g.lineTo(8, 0); g.lineTo(-8, 0); }
      else { g.moveTo(-8, -8); g.lineTo(8, 8); g.moveTo(8, -8); g.lineTo(-8, 8); }
      g.stroke(); g.restore();
    }
    // a star of lines in the middle ring
    g.lineWidth = 2;
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, b = ((i + 3) / 8) * Math.PI * 2; g.beginPath(); g.moveTo(Math.cos(a) * 150, Math.sin(a) * 150); g.lineTo(Math.cos(b) * 150, Math.sin(b) * 150); g.stroke(); }
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.beginPath(); g.arc(Math.cos(a) * 196, Math.sin(a) * 196, 5, 0, Math.PI * 2); g.fill(); }
    runeT = canvasTex(c);
  }
  const mat = inkMaterial(own(new THREE.MeshBasicMaterial({ map: runeT, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 })), 'none');
  const m = new THREE.Mesh(g_(new THREE.PlaneGeometry(r * 2, r * 2)), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.012;
  m.renderOrder = 4;
  return m;
}

// ------------------------------------------------------------------ painted faces (plaque, medallion, scroll)

/** The largest size up to `size` at which `text` fits in `w` px (bold, the game's face). */
function fitSize(g: CanvasRenderingContext2D, text: string, w: number, size: number): number {
  let sz = size;
  for (; sz > 12; sz -= 1) { g.font = fontAt(sz, { weight: 800 }); if (g.measureText(text).width <= w) break; }
  return sz;
}

async function faceCanvas(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void): Promise<THREE.Texture> {
  await Promise.race([fontReady(), new Promise((r) => setTimeout(r, 1500))]);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d')!);
  return canvasTex(c);
}

/** A carved oak plaque with the night's score burnt in: "86", the hours asleep, how it went. */
export async function scorePlaque(score: number, line1: string, line2: string): Promise<THREE.Group> {
  const g = new THREE.Group();
  const W = 0.72, H = 0.46, D = 0.05;
  const face = await faceCanvas(512, 328, (x) => {
    const gr = x.createLinearGradient(0, 0, 0, 328);
    gr.addColorStop(0, '#d7a565'); gr.addColorStop(1, '#b98545');
    x.fillStyle = gr; x.fillRect(0, 0, 512, 328);
    for (let i = 0; i < 60; i++) { x.strokeStyle = `rgba(110,62,24,${0.08 + Math.random() * 0.12})`; x.lineWidth = 1 + Math.random() * 2; x.beginPath(); const y = Math.random() * 328; x.moveTo(0, y); x.bezierCurveTo(170, y + (Math.random() - 0.5) * 24, 340, y + (Math.random() - 0.5) * 24, 512, y + (Math.random() - 0.5) * 10); x.stroke(); }
    x.strokeStyle = 'rgba(80,40,14,0.55)'; x.lineWidth = 6; x.strokeRect(22, 22, 468, 284);
    canvasText(x, 'LAST NIGHT', 256, 70, '#5a2f12', { size: 30, align: 'center', shadow: 'rgba(255,230,180,0.5)' });
    canvasText(x, String(score), 256, 178, '#4a230b', { size: 120, align: 'center', shadow: 'rgba(255,230,180,0.6)' });
    canvasText(x, line1, 256, 246, '#5a2f12', { size: fitSize(x, line1, 440, 32), align: 'center', shadow: 'rgba(255,230,180,0.5)' });
    canvasText(x, line2, 256, 286, '#6e3d1a', { size: fitSize(x, line2, 440, 26), align: 'center', shadow: 'rgba(255,230,180,0.5)' });
  });
  const faceMat = own(new THREE.MeshStandardMaterial({ map: face, roughness: 0.72 }));
  const board = mesh(new RoundedBoxGeometry(W, H, D, 3, 0.018), own(new THREE.MeshStandardMaterial({ color: 0x8a5a2c, roughness: 0.75 })));
  const front = mesh(new THREE.PlaneGeometry(W * 0.94, H * 0.92), faceMat, false);
  front.position.z = D / 2 + 0.001;
  // brass corner studs
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const st = mesh(new THREE.SphereGeometry(0.014, 10, 8), M.brass()); st.position.set(sx * (W / 2 - 0.03), sy * (H / 2 - 0.03), D / 2 + 0.004); g.add(st); }
  g.add(board, front);
  return g;
}

/** A gold star (an XP star or one of the night's stars). */
export function goldStar(r: number): THREE.Mesh {
  const sh = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, rr = i % 2 ? r * 0.46 : r; if (i) sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else sh.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  const geo = new THREE.ExtrudeGeometry(sh, { depth: r * 0.28, bevelEnabled: true, bevelThickness: r * 0.12, bevelSize: r * 0.1, bevelSegments: 2 });
  geo.center();
  const m = mesh(geo, own(new THREE.MeshStandardMaterial({ color: 0xffc94a, emissive: 0xffa020, emissiveIntensity: 0.55, metalness: 0.7, roughness: 0.28, envMapIntensity: 1.4 })));
  return m;
}

/** The level medallion: a struck brass coin with the new level on its face. */
export async function medallion(level: number): Promise<THREE.Group> {
  const g = new THREE.Group();
  const R = 0.26;
  const face = await faceCanvas(256, 256, (x) => {
    const gr = x.createRadialGradient(110, 100, 10, 128, 128, 128);
    gr.addColorStop(0, '#ffe7a0'); gr.addColorStop(0.6, '#e2ad48'); gr.addColorStop(1, '#a8741e');
    x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
    x.strokeStyle = 'rgba(110,64,10,0.7)'; x.lineWidth = 6; x.beginPath(); x.arc(128, 128, 112, 0, Math.PI * 2); x.stroke();
    x.lineWidth = 2; x.beginPath(); x.arc(128, 128, 100, 0, Math.PI * 2); x.stroke();
    for (let i = 0; i < 36; i++) { const a = (i / 36) * Math.PI * 2; x.beginPath(); x.arc(128 + Math.cos(a) * 106, 128 + Math.sin(a) * 106, 2, 0, Math.PI * 2); x.fillStyle = 'rgba(110,64,10,0.6)'; x.fill(); }
    canvasText(x, 'LEVEL', 128, 70, '#6e420c', { size: 26, align: 'center', shadow: 'rgba(255,240,190,0.8)' });
    canvasText(x, String(level), 128, 150, '#5a3206', { size: level > 9 ? 92 : 110, align: 'center', shadow: 'rgba(255,240,190,0.9)' });
  });
  const brass = M.brass();
  const coin = mesh(new THREE.CylinderGeometry(R, R, 0.05, 48), brass);
  coin.rotation.x = Math.PI / 2;
  const rim = mesh(new THREE.TorusGeometry(R, 0.022, 10, 48), brass);
  const fmat = own(new THREE.MeshStandardMaterial({ map: face, metalness: 0.75, roughness: 0.3, envMapIntensity: 1.3 }));
  for (const sz of [1, -1]) { const f = mesh(new THREE.CircleGeometry(R * 0.97, 48), fmat, false); f.position.z = sz * 0.026; if (sz < 0) f.rotation.y = Math.PI; g.add(f); }
  g.add(coin, rim);
  return g;
}

/** The quest scroll: parchment with the quest's title, its two rolled ends; `unroll(k)` opens it downward. */
export async function questScroll(title: string, sub: string): Promise<{ group: THREE.Group; unroll(k: number): void; seal: THREE.Group; sealAt: THREE.Vector3 }> {
  const g = new THREE.Group();
  const W = 0.62, H = 0.74;
  const face = await faceCanvas(384, 456, (x) => {
    x.fillStyle = '#efdcae'; x.fillRect(0, 0, 384, 456);
    for (let i = 0; i < 1400; i++) { x.fillStyle = `rgba(${120 + Math.random() * 60},${80 + Math.random() * 40},30,${Math.random() * 0.06})`; x.fillRect(Math.random() * 384, Math.random() * 456, 3, 2); }
    const v = x.createRadialGradient(192, 228, 120, 192, 228, 300); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(120,70,20,0.35)'); x.fillStyle = v; x.fillRect(0, 0, 384, 456);
    canvasText(x, 'QUEST COMPLETE', 192, 56, '#7a3a14', { size: 28, align: 'center' });
    x.strokeStyle = 'rgba(122,58,20,0.5)'; x.lineWidth = 2; x.beginPath(); x.moveTo(60, 84); x.lineTo(324, 84); x.stroke();
    // the title, wrapped over up to three lines
    const words = title.split(' '); const lines: string[] = []; let cur = '';
    x.font = fontAt(34, { weight: 800 });
    for (const w of words) { const n = cur ? cur + ' ' + w : w; if (x.measureText(n).width > 300 && cur) { lines.push(cur); cur = w; } else cur = n; }
    if (cur) lines.push(cur);
    const shown = lines.slice(0, 3);
    shown.forEach((l, i) => canvasText(x, l, 192, 136 + i * 44, '#3e2410', { size: fitSize(x, l, 320, 34), align: 'center' }));
    // the rewards as a ticked list (or three ticked lines when there are none)
    const parts = sub ? sub.split(/\s*·\s*/).filter(Boolean).slice(0, 3) : [];
    const y0 = shown.length > 2 ? 268 : 238;
    const rows = parts.length ? parts.length : 3;
    let wMax = 0;
    for (const t of parts) { x.font = fontAt(26, { weight: 800 }); wMax = Math.max(wMax, x.measureText(t).width); }
    const xx = parts.length ? Math.max(40, 192 - (Math.min(260, wMax) + 30) / 2) : 120;
    for (let i = 0; i < rows; i++) {
      const y = y0 + i * 40;
      x.strokeStyle = '#6e4a24'; x.lineWidth = 2; x.strokeRect(xx, y - 14, 20, 20);
      x.strokeStyle = '#2f7a3a'; x.lineWidth = 4; x.beginPath(); x.moveTo(xx + 3, y - 3); x.lineTo(xx + 9, y + 4); x.lineTo(xx + 22, y - 14); x.stroke();
      if (parts[i]) canvasText(x, parts[i], xx + 32, y + 4, '#5a3a1c', { size: fitSize(x, parts[i], 380 - xx - 52, 26) });
      else { x.fillStyle = 'rgba(110,74,36,0.35)'; x.fillRect(xx + 30, y - 6, 110 - i * 18, 5); }
    }
  });
  face.wrapS = THREE.ClampToEdgeWrapping;
  const pm = own(new THREE.MeshStandardMaterial({ map: face, roughness: 0.92, side: THREE.DoubleSide }));
  // a gently curled sheet (bowed back a little)
  const geo = new THREE.PlaneGeometry(W, H, 12, 12);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i); pos.setZ(i, -Math.pow(x / (W / 2), 2) * 0.03); }
  geo.computeVertexNormals();
  geo.translate(0, -H / 2, 0);
  const sheet = mesh(geo, pm);
  const rollMat = own(new THREE.MeshStandardMaterial({ color: 0xdcc390, roughness: 0.9 }));
  const rollGeo = new THREE.CylinderGeometry(0.035, 0.035, W * 1.04, 20);
  rollGeo.rotateZ(Math.PI / 2);
  const topRoll = mesh(rollGeo, rollMat), botRoll = mesh(rollGeo.clone(), rollMat);
  const knob = new THREE.CylinderGeometry(0.02, 0.02, W * 1.16, 10); knob.rotateZ(Math.PI / 2);
  const wood = own(new THREE.MeshStandardMaterial({ color: 0x6a3a1c, roughness: 0.5 }));
  topRoll.add(mesh(knob, wood)); botRoll.add(mesh(knob.clone(), wood));
  g.add(sheet, topRoll, botRoll);
  // the wax seal (stamped on at the end)
  const seal = new THREE.Group();
  const wax = own(new THREE.MeshPhysicalMaterial({ color: 0xa8141e, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.3 }));
  const blob = new THREE.CylinderGeometry(0.075, 0.08, 0.02, 20);
  const bp = blob.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < bp.count; i++) { const a = Math.atan2(bp.getZ(i), bp.getX(i)), k = 1 + Math.sin(a * 7) * 0.06 + Math.sin(a * 3 + 1) * 0.04; bp.setX(i, bp.getX(i) * k); bp.setZ(i, bp.getZ(i) * k); }
  blob.computeVertexNormals();
  const sb = mesh(blob, wax);
  sb.rotation.x = Math.PI / 2;
  const emb = mesh(new THREE.TorusGeometry(0.045, 0.008, 6, 24), wax);
  emb.position.z = 0.012;
  const acorn = mesh(new THREE.SphereGeometry(0.022, 12, 10), wax);
  acorn.scale.set(0.8, 1, 0.4); acorn.position.z = 0.012;
  seal.add(sb, emb, acorn);
  const sealAt = V(0.19, -H + 0.11, 0.012);
  seal.position.copy(sealAt);
  seal.visible = false;
  g.add(seal);
  return {
    group: g, seal, sealAt,
    unroll(k: number) {
      k = Math.max(0.02, Math.min(1, k));
      sheet.scale.y = k;
      botRoll.position.y = -H * k;
      botRoll.rotation.x = -k * 12;
    },
  };
}

// ------------------------------------------------------------------ rewards

/** A trinket's pixel art built up into a little 3D model: every pixel a bevelled block, the outline set back. */
export function trinketModel(id: string, size: number): THREE.Group | null {
  const t = TRINKET[id];
  if (!t) return null;
  const n = t.art.length, cell = size / n;
  const parts: THREE.BufferGeometry[] = [];
  const col = new THREE.Color();
  t.art.forEach((row, y) => row.split('').forEach((ch, x) => {
    const hex = t.pal[ch];
    if (ch === '.' || !hex) return;
    const outline = ch === 'k' || ch === 'K';
    const d = cell * (outline ? 1.6 : 2.4);
    const b = new RoundedBoxGeometry(cell * 1.02, cell * 1.02, d, 1, cell * 0.12).toNonIndexed();
    b.translate((x - n / 2 + 0.5) * cell, (n - y - 0.5) * cell, 0);
    col.set(hex);
    const c = new Float32Array(b.attributes.position.count * 3);
    for (let i = 0; i < c.length; i += 3) { c[i] = col.r; c[i + 1] = col.g; c[i + 2] = col.b; }
    b.setAttribute('color', new THREE.BufferAttribute(c, 3));
    b.deleteAttribute('uv');
    parts.push(b);
  }));
  if (!parts.length) return null;
  const geo = mergeGeometries(parts)!;
  for (const p of parts) p.dispose();
  const m = mesh(geo, own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.1, envMapIntensity: 1.2, emissive: 0x332211, emissiveIntensity: 0.2 })));
  const g = new THREE.Group();
  g.add(m);
  return g;
}

export type RevealKind = DisplayItem['kind'] | 'palette' | 'trinket' | 'coins' | 'gems' | 'xp' | 'frame' | 'sack';
export interface Reveal { kind: RevealKind; id: string; n?: number }
export interface RevealModel { obj: THREE.Object3D; owl: OwlActor | null; animate?: (t: number, dt: number) => void; height: number; /** half its width across the floor */ radius: number }

/** The model for a reward, fitted to about `size` (feet at y = 0). */
export async function revealModel(r: Reveal, size: number): Promise<RevealModel> {
  const wrap = (o: THREE.Object3D, owl: OwlActor | null = null): RevealModel => {
    o.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(o);
    const anim = o.userData.animate as ((t: number, dt: number) => void) | undefined;
    return { obj: o, owl, animate: anim, height: Math.max(0.05, b.max.y - Math.min(0, b.min.y)), radius: Math.max(0.05, b.max.x - b.min.x, b.max.z - b.min.z) / 2 };
  };
  if (r.kind === 'coins' || r.kind === 'sack') {
    const g = new THREE.Group();
    if (r.kind === 'sack' || (r.n ?? 0) >= 40) { const s = sack(size * 0.9, size * 0.42, 3, 46); g.add(s); }
    else g.add(acornHeap(Math.min(60, 14 + Math.round((r.n ?? 30) / 6)), size * 0.42, size * 0.55, size * 0.11, 4));
    return wrap(g);
  }
  if (r.kind === 'gems') {
    const g = new THREE.Group();
    const cols = [0x8a63ff, 0x4f9cf0, 0xb07cff, 0x6a7dff, 0x3fc7c0]; // deep enough to stay coloured in the light
    const n = Math.min(7, 2 + Math.round((r.n ?? 10) / 15));
    for (let i = 0; i < n; i++) {
      const gm = gem(size * (i === 0 ? 0.42 : 0.24), cols[i % cols.length]);
      const a = (i / Math.max(1, n - 1)) * Math.PI * 2;
      gm.position.set(i === 0 ? 0 : Math.cos(a) * size * 0.3, i === 0 ? size * 0.3 : size * 0.1, i === 0 ? 0 : Math.sin(a) * size * 0.3);
      gm.rotation.set(i === 0 ? 0.15 : Math.random(), Math.random() * 6, i === 0 ? 0.1 : Math.random());
      // every gem rests on the floor (none floats)
      gm.updateMatrixWorld(true);
      gm.position.y -= new THREE.Box3().setFromObject(gm).min.y;
      g.add(gm);
    }
    return wrap(g);
  }
  if (r.kind === 'xp') { const g = new THREE.Group(); const s = goldStar(size * 0.42); s.position.y = size * 0.45; g.add(s); return wrap(g); }
  if (r.kind === 'trinket') {
    const m = trinketModel(r.id, size * 0.8);
    if (m) { const g = new THREE.Group(); m.position.y = 0; g.add(m); return wrap(g); }
  }
  const d: DisplayItem = r.kind === 'palette' ? { kind: 'species', id: r.id } : r.kind === 'frame' ? { kind: 'item', id: 'frame:' + r.id } : { kind: r.kind as DisplayItem['kind'], id: r.id };
  const got = await displayModel(d, size, size);
  if (got) return wrap(got.obj, got.owl);
  const g = new THREE.Group();
  const s = goldStar(size * 0.4); s.position.y = size * 0.45; g.add(s);
  return wrap(g);
}

/** Make a reward glow from within at its reveal (emissive lift on its materials, `k` 0..1). */
export function glowUp(o: THREE.Object3D, color: number, k: number) {
  o.traverse((n) => {
    const m = n as THREE.Mesh;
    if (!m.isMesh) return;
    for (const mat of (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshStandardMaterial[]) {
      if (!mat || !('emissive' in mat) || !mat.emissive) continue;
      if (mat.userData.cineE === undefined) { mat.userData.cineE = mat.emissive.getHex(); mat.userData.cineEI = mat.emissiveIntensity; }
      if (k <= 0) { mat.emissive.setHex(mat.userData.cineE as number); mat.emissiveIntensity = mat.userData.cineEI as number; continue; }
      mat.emissive.setHex(color);
      mat.emissiveIntensity = k * 0.6;
    }
  });
}
