// The places' real photographs (see photos.ts): each place's sheet loads on demand (the place view's prints and
// the globe's satellite close-up share it); a small atlas of every place's first photo (places.webp) gives the
// passport its postage stamps: a crop of the photo printed in one ink on cream, perforated, with a cancellation
// ring and the date once Pip has slept there.
// [globe] OWNED BY THE GLOBE BUILDER.
import { signal } from '@preact/signals';
import type { Area } from '../../game/catalog.ts';
import { css, hash, mix, mul, type C } from './pix.ts';
import { inkWear, perforate, stampLabel } from './art.ts';
import { sheetUrl, THUMBS } from './photos.ts';
import { CAP, textWidthPx } from '../font.ts';

/** place ids whose photo sheet has loaded */
export const sheetsReady = signal<Record<string, true>>({});
const loading = new Set<string>();
/** Start loading a place's sheet (the prints show once it is in). */
export function loadSheet(id: string) {
  if (loading.has(id)) return;
  loading.add(id);
  const im = new Image();
  im.decoding = 'async';
  im.onload = () => { sheetsReady.value = { ...sheetsReady.value, [id]: true }; };
  im.onerror = () => loading.delete(id);
  im.src = sheetUrl(id);
}

export const thumbsReady = signal(false);
let thumbImg: HTMLImageElement | null = null;
let thumbLoading = false;
export function loadThumbs() {
  if (thumbLoading) return;
  thumbLoading = true;
  const im = new Image();
  im.onload = () => { thumbImg = im; thumbsReady.value = true; };
  im.onerror = () => { thumbLoading = false; };
  im.src = `${import.meta.env.BASE_URL}${THUMBS.src}`;
}
/** CSS for a place's thumbnail (its first photo) shown w x h CSS px (3:2) */
export function thumbStyle(id: string, w: number): Record<string, string> {
  const i = Math.max(0, THUMBS.order.indexOf(id)), k = w / THUMBS.tw;
  return {
    backgroundImage: `url(${import.meta.env.BASE_URL}${THUMBS.src})`,
    backgroundSize: `${THUMBS.cols * THUMBS.tw * k}px ${4 * THUMBS.th * k}px`,
    backgroundPosition: `${-(i % THUMBS.cols) * THUMBS.tw * k}px ${-Math.floor(i / THUMBS.cols) * THUMBS.th * k}px`,
    width: `${w}px`, height: `${Math.round(THUMBS.th * k)}px`,
  };
}

const cache = new Map<string, string>();

/** A postage stamp for the passport (null until the thumbnails are in). [fix25] Drawn smooth at device resolution:
 * the photo printed in one ink on cream (a soft duotone, not a dithered pixel grid), perforated edges, a hairline
 * frame, the name in the game's face, and once your owl has slept there an inked cancellation with the date. */
export function photoStamp(a: Area, o: { state: 'visited' | 'open' | 'locked'; date?: number; seed: number }, scale: number): string | null {
  const key = `s9:${a.id}:${o.state}:${o.date ?? 0}:${scale}:${o.seed}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const i = THUMBS.order.indexOf(a.id);
  if (!thumbImg || i < 0) return null;
  const W = 54, H = 38;
  const inkC = o.state === 'visited' ? mix(parseInt(a.color.slice(1), 16), 0x3d3229, 0.25) : 0x8a8478;
  const fs = 5.5 / CAP, name = a.stamp, lines = textWidthPx(name, fs) <= W - 8 ? [name] : textWidthPx(name.replace(/ /g, ''), fs) <= W - 8 ? [name.replace(/ /g, '')] : name.split(' ');
  const paperC: C = o.state === 'locked' ? 0xe2dccb : 0xf1e9d6;
  const cv = document.createElement('canvas');
  cv.width = Math.round(W * scale); cv.height = Math.round(H * scale);
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  g.scale(scale, scale); g.lineCap = 'round'; g.lineJoin = 'round';
  const pg = g.createLinearGradient(0, 0, W, H); pg.addColorStop(0, css(mix(paperC, 0xffffff, 0.35))); pg.addColorStop(1, css(mul(paperC, 0.96)));
  g.fillStyle = pg; g.fillRect(0, 0, W, H);
  perforate(g, W, H, 2, 0.62);
  // the photo, centre crop, as a duotone print
  const cw = W - 8, ch = H - 13 - (lines.length - 1) * 7, Z = Math.min(THUMBS.tw / cw, THUMBS.th / ch) * 0.86;
  const tx = (i % THUMBS.cols) * THUMBS.tw, ty = Math.floor(i / THUMBS.cols) * THUMBS.th;
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(thumbImg, tx + (THUMBS.tw - cw * Z) / 2, ty + (THUMBS.th - ch * Z) / 2, cw * Z, ch * Z, 4, 4, cw, ch);
  const px0 = Math.round(4 * scale), py0 = Math.round(4 * scale), pw = Math.round(cw * scale), ph = Math.round(ch * scale);
  const im = g.getImageData(px0, py0, pw, ph), d = im.data;
  const ink = [(inkC >> 16) & 255, (inkC >> 8) & 255, inkC & 255], pap = [(paperC >> 16) & 255, (paperC >> 8) & 255, paperC & 255];
  const fade = o.state === 'locked' ? 0.7 : o.state === 'open' ? 0.35 : 0;
  for (let k = 0; k < d.length; k += 4) {
    const l = (d[k] * 0.3 + d[k + 1] * 0.59 + d[k + 2] * 0.11) / 255;
    let t = Math.max(0, Math.min(1, (0.78 - l) / 0.56));
    t = t * t * (3 - 2 * t) * (1 - fade);
    for (let c = 0; c < 3; c++) d[k + c] = pap[c] + (ink[c] - pap[c]) * t;
  }
  g.putImageData(im, px0, py0);
  g.strokeStyle = css(mul(inkC, 0.9)); g.lineWidth = 0.45; g.strokeRect(3.6, 3.6, cw + 0.8, ch + 0.8);
  const cap = css(o.state === 'locked' ? 0xb9b2a4 : inkC);
  lines.forEach((t, j) => stampLabel(g, scale, { text: t, cx: W / 2, base: H - 2.5 - (lines.length - 1 - j) * 7, color: cap, maxW: W - 6 }));
  if (o.state === 'visited') {
    // the cancellation: an inked ring off to one side with the date, two wavy lines
    const cx = W - 9 - hash(o.seed, 1) * 3, cy = 9 + hash(o.seed, 2) * 3, mk = 'rgba(74,68,88,.86)';
    g.strokeStyle = mk; g.lineWidth = 0.7; g.beginPath(); g.arc(cx, cy, 7.5, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 0.45; g.beginPath(); g.arc(cx, cy, 6.1, 0, Math.PI * 2); g.stroke();
    if (o.date) stampLabel(g, scale, { text: `${new Date(o.date).getDate()}`, cx, base: cy + 3, color: mk, maxW: 9 });
    g.lineWidth = 0.6; g.beginPath();
    for (let k = 0; k < 2; k++) { const y0 = cy - 4 + k * 4; g.moveTo(cx - 22, y0 + Math.sin((cx - 22) * 0.6) * 1.2); for (let x = cx - 21.5; x <= cx - 8.5; x += 0.5) g.lineTo(x, y0 + Math.sin(x * 0.6) * 1.2); }
    g.stroke();
    g.save(); g.beginPath(); g.rect(cx - 23, cy - 9, 32, 18); g.clip(); inkWear(g, W, H, o.seed + 77, 1.4); g.restore();
  }
  const url = cv.toDataURL();
  cache.set(key, url);
  return url;
}
