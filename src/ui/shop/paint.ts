// Painted art for the lodge store's UI: the series posters on the Lucky Barrel's wish board
// (Frostlight: an evening of first snow over a pine wood, a gingerbread cottage with lamplit windows,
// garlands and baubles; Starfall: a dusky plum sky of falling stars over cloud banks and a little
// observatory), the night sky of the wish cinematic, big 3D portraits of the featured owls, finish
// swatches, and prize thumbnails with a fallback. Pixel art only: stepped bands, pixel discs and
// stepped halo rings, never a smooth gradient or a soft glow.
import * as THREE from 'three';
import { FINISH } from '../../assets/registry.ts';
import { rng, strSeed } from '../../gfx/noise.ts';
import { buildOwl, owlReady, type OwlLook } from '../../owl/model.ts';
import { PIECE, piecesReady } from '../../owl/outfits.ts';
import { SPECIAL_SKIN } from '../../owl/skins.ts';
import { SPECIES_BY_ID } from '../../owl/species.ts';
import type { RewardKind, Series } from '../../game/series.ts';
import { ITEMS } from '../../assets/registry.ts';
import { iconVersion, itemIcon, owlFull, pieceIcon } from '../portraits.ts';
import { frameWithSky } from '../chrome/frameart.ts';
import { iconCanvas } from '../chrome/iconset.ts';
import { plainAlpha } from '../../gfx/ink.ts';

// ------------------------------------------------------------------ a pixel canvas

type RGB = [number, number, number];
const hx = (s: string): RGB => { const n = parseInt(s.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const bay = (x: number, y: number) => BAYER[((y & 3) * 4) + (x & 3)];

// the palette (src/gfx/palette.ts) as CSS hex
const K = {
  ink: '#2e2b24', ink2: '#4b463a', paper: '#f4eedd', oat: '#eae0c8', linen: '#dccfb0',
  woodPale: '#d8bf98', woodLight: '#bf9d74', wood: '#9c7a56', woodDark: '#6f553d', woodDeep: '#4a392b', bark: '#5b4a3c', barkDark: '#3d3229',
  sageLight: '#c4cfa3', sage: '#a7b788', moss: '#86a06a', fern: '#66844f', leaf: '#557343', pine: '#3f5a3b', forest: '#2c4030',
  mist: '#d3e0dc', sky: '#aec8cc', lake: '#86a9b0', dusk: '#617f8c', slate: '#46596a', night: '#27313f', deepNight: '#1b222d',
  lamp: '#f1d39a', honey: '#dcb072', ochre: '#c59a52', terracotta: '#c0866a', clay: '#a66c55',
  rose: '#d9aca4', blush: '#e8b4ae', berry: '#9e5f66', plum: '#6e5266', plumDeep: '#3f3144', plumNight: '#2a2130',
  lilac: '#b4a9c9', lavender: '#d3cce0', frost: '#dfe9ea', snow: '#f5f7f2', ice: '#bcd6dc', brass: '#c8a764', brassDark: '#8e7440',
};

class Pix {
  d: Uint8ClampedArray<ArrayBuffer>;
  constructor(public w: number, public h: number) { this.d = new Uint8ClampedArray(new ArrayBuffer(w * h * 4)); }
  set(x: number, y: number, c: RGB | string, a = 1) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const k = typeof c === 'string' ? hx(c) : c, i = (y * this.w + x) * 4;
    if (a >= 1) { this.d[i] = k[0]; this.d[i + 1] = k[1]; this.d[i + 2] = k[2]; this.d[i + 3] = 255; return; }
    for (let j = 0; j < 3; j++) this.d[i + j] = this.d[i + j] * (1 - a) + k[j] * a;
    this.d[i + 3] = 255;
  }
  rect(x: number, y: number, w: number, h: number, c: RGB | string, a = 1) { for (let j = Math.floor(y); j < y + h; j++) for (let i = Math.floor(x); i < x + w; i++) this.set(i, j, c, a); }
  /** vertical bands between colour stops, ordered-dithered at each step */
  grad(y0: number, y1: number, stops: string[]) {
    const cs = stops.map(hx), n = cs.length - 1;
    for (let y = Math.floor(y0); y < y1; y++) for (let x = 0; x < this.w; x++) {
      const t = Math.max(0, Math.min(0.9999, (y - y0) / (y1 - y0))) * n, i = Math.floor(t), f = t - i;
      this.set(x, y, f > bay(x, y) ? cs[Math.min(n, i + 1)] : cs[i]);
    }
  }
  /** a stepped pixel disc */
  circle(cx: number, cy: number, r: number, c: RGB | string, a = 1) { for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) this.set(x, y, c, a); }
  /** a pixel halo: two hard rings at fixed alpha and a checkerboard fringe, never a smooth falloff */
  halo(cx: number, cy: number, r: number, c: string, a = 0.3) {
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / r;
      if (d > 1) continue;
      if (d < 0.45) this.set(x, y, c, a);
      else if (d < 0.75) this.set(x, y, c, a * 0.55);
      else if ((x + y) % 2 === 0) this.set(x, y, c, a * 0.4);
    }
  }
  /** a pine tree: stacked tiers with snow on each ledge; baubles and a star optional */
  pine(cx: number, base: number, h: number, col: string, dark: string, snow: string, o: { baubles?: string[]; seed?: number; star?: boolean } = {}) {
    const tiers = Math.max(2, Math.round(h / 7)), r = rng(o.seed ?? 1);
    this.rect(cx - Math.max(1, h / 18), base - h * 0.12, Math.max(2, h / 9), h * 0.12 + 1, K.barkDark);
    for (let k = 0; k < tiers; k++) {
      const top = base - h + (k * h * 0.8) / tiers, bot = top + (h * 1.05) / tiers + h * 0.12, half = ((k + 1.4) / (tiers + 0.4)) * h * 0.34;
      for (let y = Math.floor(top); y < bot; y++) {
        const w = ((y - top) / (bot - top)) * half;
        for (let x = Math.floor(cx - w); x <= cx + w; x++) {
          const edge = y >= bot - 1.5 && r() < 0.8;
          this.set(x, y, edge ? snow : x < cx - w * 0.15 ? col : (x + y) % 5 === 0 ? col : dark);
        }
        if (y < top + 2) this.set(cx, y, snow);
      }
      if (o.baubles) for (let i = 0; i < 2 + k; i++) { const bx = cx + (r() - 0.5) * half * 1.6, by = bot - 2 - r() * 3; const c = o.baubles[Math.floor(r() * o.baubles.length)]; this.set(bx, by, c); this.set(bx + 1, by, c); this.set(bx, by + 1, c); this.set(bx + 1, by + 1, c); this.set(bx, by, K.snow, 0.5); }
    }
    if (o.star) { const y = base - h - 2; this.halo(cx, y, 6, K.lamp, 0.35); this.set(cx, y - 1, K.paper); this.set(cx - 1, y, K.honey); this.set(cx, y, '#fffaee'); this.set(cx + 1, y, K.honey); this.set(cx, y + 1, K.honey); }
  }
  url(): string {
    const c = document.createElement('canvas'); c.width = this.w; c.height = this.h;
    c.getContext('2d')!.putImageData(new ImageData(this.d, this.w, this.h), 0, 0);
    return c.toDataURL('image/png');
  }
}

// ------------------------------------------------------------------ series posters

/** The calm-palette colours a series is shown in (light, mid, dark, accent). */
export function seriesColors(s: Series): [string, string, string, string] {
  if (s.motif === 'stars') return [K.paper, K.lavender, K.plumDeep, K.lamp];
  return [K.snow, K.sky, '#27404c', K.berry];
}

const posterCache = new Map<string, string>();
/** [ui26] A series poster, painted smoothly at device resolution (soft sky, glowing moon, twinkling stars, layered
 * ridges or a starfall), never in upscaled art pixels. `w` x `h` is the poster's CSS size. */
export function posterArt(s: Series, w: number, h: number): string {
  const key = `${s.id}:${w}x${h}`;
  let u = posterCache.get(key);
  if (!u) { u = smoothPoster(s.motif === 'stars' ? 'stars' : 'snow', w, h, strSeed(s.id)); posterCache.set(key, u); }
  return u;
}
function smoothPoster(motif: 'snow' | 'stars', w: number, h: number, seed: number): string {
  if (typeof document === 'undefined') return '';
  const k = Math.min(3, Math.max(2, Math.round((typeof devicePixelRatio === 'number' && devicePixelRatio) || 2)));
  const c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  const g = c.getContext('2d')!;
  g.scale(k, k);
  const r = rng(seed + (motif === 'stars' ? 11 : 7));
  const sky = g.createLinearGradient(0, 0, 0, h);
  if (motif === 'stars') { sky.addColorStop(0, '#120e22'); sky.addColorStop(0.45, '#3a2748'); sky.addColorStop(0.8, '#7a5a7e'); sky.addColorStop(1, '#c2a6bc'); }
  else { sky.addColorStop(0, '#0e1624'); sky.addColorStop(0.5, '#27384c'); sky.addColorStop(0.85, '#5d7b88'); sky.addColorStop(1, '#9fbcc2'); }
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  // stars: soft points, a few four-point glints
  for (let i = 0; i < w * h * 0.004; i++) {
    const x = r() * w, y = r() * h * 0.7, rad = 0.4 + r() * 0.9, a = 0.35 + r() * 0.6;
    g.fillStyle = `rgba(255,248,226,${a})`; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 7; i++) {
    const x = r() * w, y = r() * h * 0.55, L = 3 + r() * 4;
    const gl = g.createRadialGradient(x, y, 0, x, y, L * 1.4); gl.addColorStop(0, 'rgba(255,240,200,.7)'); gl.addColorStop(1, 'rgba(255,240,200,0)');
    g.fillStyle = gl; g.beginPath(); g.arc(x, y, L * 1.4, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,252,236,.95)';
    g.beginPath(); g.moveTo(x - L, y); g.quadraticCurveTo(x, y - 0.5, x + L, y); g.quadraticCurveTo(x, y + 0.5, x - L, y); g.fill();
    g.beginPath(); g.moveTo(x, y - L); g.quadraticCurveTo(x + 0.5, y, x, y + L); g.quadraticCurveTo(x - 0.5, y, x, y - L); g.fill();
  }
  // the moon with a soft halo (a crescent for the starfall)
  const mx = motif === 'stars' ? w * 0.18 : w * 0.82, my = h * 0.2, mr = Math.max(6, h * 0.1);
  const halo = g.createRadialGradient(mx, my, mr * 0.6, mx, my, mr * 3.2); halo.addColorStop(0, 'rgba(255,236,190,.38)'); halo.addColorStop(1, 'rgba(255,236,190,0)');
  g.fillStyle = halo; g.beginPath(); g.arc(mx, my, mr * 3.2, 0, Math.PI * 2); g.fill();
  const face = g.createRadialGradient(mx - mr * 0.3, my - mr * 0.3, mr * 0.1, mx, my, mr); face.addColorStop(0, '#fffaf0'); face.addColorStop(1, motif === 'stars' ? '#f1d39a' : '#dfe9ea');
  g.save();
  if (motif === 'stars') { g.beginPath(); g.arc(mx, my, mr, 0, Math.PI * 2); g.arc(mx + mr * 0.45, my - mr * 0.3, mr * 0.88, 0, Math.PI * 2, true); g.clip('evenodd'); }
  g.fillStyle = face; g.beginPath(); g.arc(mx, my, mr, 0, Math.PI * 2); g.fill();
  // [trans27] the game's own lunar globe over the painted disc, clipped inside its ink line
  const MS = (mr / 0.45), mic = iconCanvas('moon_full', Math.round(MS * Math.abs(g.getTransform().a || 1)));
  if (mic) { g.beginPath(); g.arc(mx, my, mr, 0, Math.PI * 2); g.clip(); g.drawImage(mic, mx - MS / 2, my - MS / 2, MS, MS); }
  g.restore();
  if (motif === 'stars') {
    // falling stars: tapering, glowing tails
    for (let i = 0; i < 4; i++) {
      const x = w * (0.35 + r() * 0.55), y = h * (0.12 + r() * 0.4), len = w * (0.12 + r() * 0.1), a = 0.5;
      const tx = x - Math.cos(a) * len, ty = y - Math.sin(a) * len;
      const tail = g.createLinearGradient(tx, ty, x, y); tail.addColorStop(0, 'rgba(255,230,180,0)'); tail.addColorStop(1, 'rgba(255,246,220,.95)');
      g.strokeStyle = tail; g.lineWidth = 1.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(tx, ty); g.lineTo(x, y); g.stroke();
      const hd = g.createRadialGradient(x, y, 0, x, y, 4); hd.addColorStop(0, 'rgba(255,255,255,1)'); hd.addColorStop(1, 'rgba(255,230,170,0)');
      g.fillStyle = hd; g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill();
    }
  }
  // layered ridges (snowcapped for frostlight), softened by mist
  const ridge = (base: number, amp: number, freq: number, ph: number, col: string, cap?: string) => {
    g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w; x += 2) g.lineTo(x, base - Math.abs(Math.sin(x * freq + ph)) * amp - Math.sin(x * freq * 2.3 + ph) * amp * 0.25);
    g.lineTo(w, h); g.closePath(); g.fillStyle = col; g.fill();
    if (cap) { g.save(); g.clip(); const cg = g.createLinearGradient(0, base - amp * 1.25, 0, base - amp * 0.55); cg.addColorStop(0, cap); cg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = cg; g.fillRect(0, 0, w, h); g.restore(); }
  };
  if (motif === 'snow') {
    ridge(h * 0.7, h * 0.3, 0.035, seed % 5, '#465a6c', 'rgba(240,246,248,.9)');
    ridge(h * 0.82, h * 0.18, 0.05, 1.7, '#2c3a4a', 'rgba(220,232,236,.7)');
  } else {
    ridge(h * 0.86, h * 0.14, 0.04, 0.6, '#3a2a44');
    ridge(h * 0.94, h * 0.1, 0.06, 2.1, '#221a2c');
  }
  const mist = g.createLinearGradient(0, h * 0.6, 0, h); mist.addColorStop(0, 'rgba(255,255,255,0)'); mist.addColorStop(1, motif === 'stars' ? 'rgba(60,40,70,.35)' : 'rgba(200,220,226,.22)');
  g.fillStyle = mist; g.fillRect(0, 0, w, h);
  return c.toDataURL('image/png');
}

// ------------------------------------------------------------------ big 3D portraits

let R: THREE.WebGLRenderer | null = null, scene: THREE.Scene, cam: THREE.OrthographicCamera;
const bigCache = new Map<string, string>();
/** A large render of an owl look (the featured 5-star), lit like a shop window. */
export function bigOwl(look: OwlLook, size = 384): string {
  void iconVersion.value; // re-render the caller when the picture lands
  const key = JSON.stringify(look) + size;
  const hit = bigCache.get(key);
  if (hit !== undefined) return hit;
  if (!bigPending.has(key)) {
    bigPending.add(key);
    // the hand-painted owl and its outfit load as GLBs: shoot only once they are in
    void Promise.all([owlReady(look), piecesReady(look)]).catch(() => undefined).then(() => shootBig(look, size)).then((url) => { bigCache.set(key, url); bigPending.delete(key); iconVersion.value++; });
  }
  return '';
}
const bigPending = new Set<string>();
async function shootBig(look: OwlLook, size: number): Promise<string> {
  let url = '';
  try {
    if (!R) {
      const c = document.createElement('canvas');
      R = plainAlpha(new THREE.WebGLRenderer({ canvas: c, alpha: true, antialias: true, preserveDrawingBuffer: true }));
      R.setClearColor(0, 0); R.outputColorSpace = THREE.SRGBColorSpace;
      scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xf4ecd8, 0x5b4a3c, 1.5));
      const k = new THREE.DirectionalLight(0xf6e2b4, 2.0); k.position.set(-3, 6, 7); scene.add(k);
      const rim = new THREE.DirectionalLight(0xaec8cc, 1.2); rim.position.set(5, 3, -4); scene.add(rim);
      cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
    }
    const o = buildOwl(look);
    await o.ready;
    R.setSize(size, size, false);
    const root = o.rig.root;
    scene.add(root);
    root.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(root), c = b.getCenter(new THREE.Vector3());
    const yaw = 0.42, pitch = 0.12, dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    cam.position.copy(c).addScaledVector(dir, 50); cam.lookAt(c); cam.updateMatrixWorld();
    const half = Math.max(b.max.x - b.min.x, b.max.y - b.min.y) * 0.56;
    cam.left = -half; cam.right = half; cam.top = half; cam.bottom = -half; cam.updateProjectionMatrix();
    R.render(scene, cam);
    url = R.domElement.toDataURL('image/png');
    scene.remove(root); o.dispose();
  } catch (e) { console.warn('big owl render failed', e); }
  return url;
}

// ------------------------------------------------------------------ swatches and thumbnails

const swatches = new Map<string, string>();
/** A wallpaper / flooring sample tile. */
export function finishSwatch(id: string, n = 48): string {
  const f = FINISH[id];
  if (!f) return '';
  let u = swatches.get(id);
  if (u) return u;
  const p = new Pix(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let c = 0x888888; try { c = f.paint(x, n - 1 - y); } catch { /* */ } p.set(x, y, [(c >> 16) & 255, (c >> 8) & 255, c & 255]); }
  u = p.url();
  swatches.set(id, u);
  return u;
}

/** Thumbnail for anything the store sells or a wish gives; '' when its model has not arrived. */
export function prizeArt(kind: RewardKind | 'species', id: string, look: OwlLook): string {
  if (kind === 'item') return ITEMS[id] ? itemIcon(id) : '';
  if (kind === 'piece') return PIECE[id] ? pieceIcon(id, PIECE[id].slot, { ...look, outfit: {} }) : '';
  if (kind === 'skin') return SPECIAL_SKIN[id] ? owlFull({ skin: id as OwlLook['skin'], species: 'snowy', palette: 'snowy', outfit: {} }) : '';
  if (kind === 'species') return SPECIES_BY_ID[id] ? owlFull({ skin: 'owl', species: id, palette: id, outfit: {} }) : '';
  if (kind === 'finish') return finishSwatch(id);
  if (kind === 'frame') return frameWithSky(id, 72); // [ui5] a portrait frame with its little sky
  return '';
}
/** The look used to show a featured 5-star skin big on the wish board. */
export const skinLook = (id: string): OwlLook => ({ skin: id as OwlLook['skin'], species: 'snowy', palette: 'snowy', outfit: {} });
