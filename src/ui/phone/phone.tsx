// A pretend smartphone (a realistic graphite body [ui7]; generic: no real brand, made-up apps), used to show
// what the bedtime phone lock does. Its screen plays a little film, painted smooth (vector paths and gradients) on a
// 68 x 146 unit screen at six device px per unit [polish]:
// the lock screen with the real time over a moonlit wallpaper, notifications buzzing in from made-up apps, the
// bedtime banner, the home screen where the distracting apps are padlocked one by one, the "Hoot Hollow is keeping
// you asleep" shield, then a calm, dimmed screen until the wake-up time.
//   <FakePhone k={2} wake="07:00" hour12={false} loop />   the phone, k CSS px per art pixel
//   new PhoneScreen(wake, hour12)                             just the screen (a canvas), e.g. as a 3D texture
import { useEffect, useRef, useState } from 'preact/hooks';
import { sound } from '../../audio/sound.ts';
import { crispText } from '../../onboard/tex.ts';
import { fontAt, fontReady } from '../font.ts';
import { Real, bevel, box, deviceK, metal } from '../real/paint.ts';
import { iconCanvas } from '../chrome/iconset.ts';

export const SW = 68, SH = 146;
/** the film's length (seconds) and its beats */
export const FILM = 13.5;
const T = { notif: [0.8, 1.7, 2.6, 3.5], banner: 4.6, sweep: 5.1, home: 5.8, lock0: 6.3, lockStep: 0.32, shield: 9.2, calm: 11.2 };

type RGB = [number, number, number];
const hex = (h: string): RGB => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const css = (c: RGB, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const shade = (c: RGB, k: number): RGB => [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)];
function hash(x: number, y: number, s = 0) { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 982451653)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }

// ------------------------------------------------------------------ the made-up apps and their icons

/** [polish] the screen is painted smooth (vector paths, gradients, anti-aliased) at S2 device px per screen unit */
const S2 = 6;
type G = CanvasRenderingContext2D;
interface App { id: string; name: string; col: string; lock: boolean; glyph: (g: G) => void }
const W = '#fcf8ee';
const rr = (g: G, x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
const disc = (g: G, x: number, y: number, r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
/** a canvas `w` x `h` screen units big, already scaled to S2 */
function layer(w: number, h: number): [HTMLCanvasElement, G] {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * S2); c.height = Math.ceil(h * S2);
  const g = c.getContext('2d')!;
  g.scale(S2, S2);
  g.lineCap = 'round'; g.lineJoin = 'round';
  return [c, g];
}
const glyphs: Record<string, (g: G) => void> = {
  chat: (g) => { g.fillStyle = W; rr(g, 3, 3.4, 9, 6.6, 2.4); g.fill(); g.beginPath(); g.moveTo(4.4, 9.4); g.lineTo(4.2, 12); g.lineTo(7, 9.6); g.fill(); for (const x of [5.4, 7.5, 9.6]) disc(g, x, 6.7, 0.75, '#e8762a'); },
  reel: (g) => { g.fillStyle = W; g.beginPath(); g.moveTo(5.6, 3.9); g.lineTo(11.2, 7.3); g.lineTo(5.6, 10.7); g.closePath(); g.fill(); g.strokeStyle = 'rgba(252,248,238,0.8)'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(3.6, 12.2); g.lineTo(11.4, 12.2); g.stroke(); },
  swirl: (g) => { g.strokeStyle = W; g.lineWidth = 1.1; g.beginPath(); for (let a = 0; a < 15; a += 0.15) { const r = a * 0.33; g.lineTo(7.5 + Math.cos(a) * r, 7.5 + Math.sin(a) * r); } g.stroke(); },
  photo: (g) => { rr(g, 3, 3.4, 9, 8.2, 1.4); g.save(); g.clip(); g.fillStyle = '#f8d06a'; g.fillRect(3, 3.4, 9, 8.2); g.fillStyle = '#3a7a3a'; g.beginPath(); g.moveTo(3, 11.6); g.lineTo(6.4, 7.2); g.lineTo(8.4, 9.3); g.lineTo(9.9, 8); g.lineTo(12, 11.6); g.fill(); g.restore(); disc(g, 9.8, 5.5, 1, W); },
  game: (g) => { g.fillStyle = W; rr(g, 2, 5.2, 11, 5.2, 2.5); g.fill(); g.fillStyle = '#2a6a3a'; g.fillRect(3.9, 7.4, 2.6, 0.85); g.fillRect(4.78, 6.5, 0.85, 2.6); disc(g, 10.2, 7, 0.7, '#c83a3a'); disc(g, 9, 8.4, 0.7, '#e8b83a'); },
  mail: (g) => { g.fillStyle = W; rr(g, 3, 4.4, 9, 6.6, 1.2); g.fill(); g.strokeStyle = '#2a5ab8'; g.lineWidth = 0.85; g.beginPath(); g.moveTo(3.6, 5.1); g.lineTo(7.5, 8.2); g.lineTo(11.4, 5.1); g.stroke(); },
  bag: (g) => { g.strokeStyle = W; g.lineWidth = 1.1; g.beginPath(); g.arc(7.5, 6.3, 2.1, Math.PI, 0); g.stroke(); g.fillStyle = W; rr(g, 3, 6, 9, 6, 1.4); g.fill(); },
  news: (g) => { g.fillStyle = W; rr(g, 3, 3, 9, 9, 1.2); g.fill(); g.fillStyle = '#5a5a6a'; g.fillRect(4.5, 4.6, 6, 1.2); for (const y of [6.8, 8.4, 10]) g.fillRect(4.5, y, 3.4, 0.75); g.fillStyle = '#9a9aac'; g.fillRect(8.6, 6.8, 1.9, 3.95); },
  clock: (g) => { g.strokeStyle = W; g.lineWidth = 1.05; g.beginPath(); g.arc(7.5, 7.5, 4.3, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.moveTo(7.5, 4.9); g.lineTo(7.5, 7.5); g.lineTo(9.5, 8.6); g.stroke(); },
  call: (g) => { g.strokeStyle = W; g.lineWidth = 2.1; g.beginPath(); g.moveTo(4.7, 4.2); g.quadraticCurveTo(4.4, 10, 10.8, 10.4); g.stroke(); disc(g, 4.9, 4.1, 1.45, W); disc(g, 10.9, 10.2, 1.45, W); },
  // [trans27] our own app wears the game's moon (the baked lunar crescent), once the icons are in
  moon: (g) => { const ic = iconCanvas('moon', Math.round(11.5 * g.getTransform().a)); if (ic) { g.drawImage(ic, 1.8, 1.8, 11.5, 11.5); return; } disc(g, 7.2, 7.7, 4.5, '#f8e6a0'); g.globalCompositeOperation = 'destination-out'; disc(g, 9.6, 5.8, 3.7, '#000'); g.globalCompositeOperation = 'source-over'; disc(g, 10.6, 9.6, 0.5, W); disc(g, 11.4, 3.4, 0.45, W); },
  cam: (g) => { g.fillStyle = W; rr(g, 5, 3.8, 3.4, 1.8, 0.7); g.fill(); rr(g, 2, 5, 11, 7, 2); g.fill(); disc(g, 7.5, 8.5, 2.3, '#4a4a5a'); disc(g, 7.5, 8.5, 1, '#c8ccd8'); },
};
export const APPS: App[] = [
  { id: 'natter', name: 'Natter', col: '#e8762a', lock: true, glyph: glyphs.chat },
  { id: 'loopreel', name: 'Loopreel', col: '#c8326e', lock: true, glyph: glyphs.reel },
  { id: 'scrollie', name: 'Scrollie', col: '#8a4ac8', lock: true, glyph: glyphs.swirl },
  { id: 'glimmer', name: 'Glimmer', col: '#3a8ad8', lock: true, glyph: glyphs.photo },
  { id: 'quest', name: 'Questy', col: '#3a9a4a', lock: true, glyph: glyphs.game },
  { id: 'mail', name: 'Mailbox', col: '#2a5ab8', lock: true, glyph: glyphs.mail },
  { id: 'shoppa', name: 'Shoppa', col: '#e0a82a', lock: true, glyph: glyphs.bag },
  { id: 'newsy', name: 'Newsy', col: '#7a7a8e', lock: true, glyph: glyphs.news },
  { id: 'camera', name: 'Camera', col: '#4a4a58', lock: true, glyph: glyphs.cam },
  { id: 'clock', name: 'Clock', col: '#2a2a3c', lock: false, glyph: glyphs.clock },
  { id: 'phone', name: 'Phone', col: '#2aa86a', lock: false, glyph: glyphs.call },
  { id: 'hollow', name: 'ฝันดี', col: '#1d2c62', lock: false, glyph: glyphs.moon },
];
const NOTIFS: { app: string; text: string }[] = [
  { app: 'natter', text: 'Sam: you up??' },
  { app: 'loopreel', text: 'Live: 3am cats' },
  { app: 'scrollie', text: '12 new posts' },
  { app: 'quest', text: 'Energy is full!' },
];

const iconCache = new Map<string, HTMLCanvasElement>();
/** a 15 x 15 app icon: a glossy rounded tile (lit top left, deeper bottom right) and its glyph; `grey` when locked */
function icon(a: App, grey = false): HTMLCanvasElement {
  const key = a.id + (grey ? ':g' : '');
  let c = iconCache.get(key);
  if (c) return c;
  const [cv, g] = layer(15, 15), base = hex(a.col);
  const tile = g.createLinearGradient(0, 0, 15, 15);
  tile.addColorStop(0, css(shade(base, 1.22))); tile.addColorStop(0.55, css(base)); tile.addColorStop(1, css(shade(base, 0.72)));
  rr(g, 0.25, 0.25, 14.5, 14.5, 3.6); g.fillStyle = tile; g.fill();
  const gloss = g.createLinearGradient(0, 0, 0, 8);
  gloss.addColorStop(0, 'rgba(255,255,255,0.22)'); gloss.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gloss; g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.22)'; g.lineWidth = 0.4; g.stroke();
  const [gc, gg] = layer(15, 15);
  a.glyph(gg);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(gc, 0, 0);
  if (grey) {
    const img = g.getImageData(0, 0, cv.width, cv.height), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; d[i] = d[i + 1] = l * 0.55; d[i + 2] = l * 0.62; }
    g.putImageData(img, 0, 0);
  }
  iconCache.set(key, cv);
  return cv;
}
let lockC: HTMLCanvasElement | null = null;
/** a little brass padlock, 7 x 9 */
function padlock() {
  if (lockC) return lockC;
  const [c, g] = layer(7, 9);
  g.strokeStyle = '#cdd1da'; g.lineWidth = 1.1;
  g.beginPath(); g.moveTo(1.4, 4.4); g.lineTo(1.4, 3); g.arc(3.5, 3, 2.1, Math.PI, 0); g.lineTo(5.6, 4.4); g.stroke();
  const br = g.createLinearGradient(0, 4, 0, 9);
  br.addColorStop(0, '#f6d27a'); br.addColorStop(0.6, '#d29c3c'); br.addColorStop(1, '#94641c');
  rr(g, 0.3, 4, 6.4, 4.8, 1.1); g.fillStyle = br; g.fill();
  g.strokeStyle = 'rgba(80,50,10,0.6)'; g.lineWidth = 0.35; g.stroke();
  disc(g, 3.5, 6, 0.75, '#3c2814'); g.fillStyle = '#3c2814'; g.fillRect(3.2, 6, 0.6, 1.7);
  return (lockC = c);
}

// ------------------------------------------------------------------ the wallpaper

let wallC: HTMLCanvasElement | null = null;
/** a moonlit wallpaper: deep blue sky, stars, the moon, layered hills of pines, a lit window far off */
function wallpaper() {
  if (wallC) return wallC;
  const [c, g] = layer(SW, SH);
  const sky = g.createLinearGradient(0, 0, 0, SH);
  sky.addColorStop(0, '#0e1640'); sky.addColorStop(0.55, '#2a2a6e'); sky.addColorStop(1, '#5a3a7a');
  g.fillStyle = sky; g.fillRect(0, 0, SW, SH);
  for (let i = 0; i < 46; i++) { const x = hash(i, 1, 7) * SW, y = hash(i, 2, 7) * SH * 0.62; g.globalAlpha = 0.35 + hash(i, 4, 7) * 0.65; disc(g, x, y, 0.18 + hash(i, 5, 7) * 0.32, hash(i, 3, 7) > 0.7 ? '#fff4c8' : '#c8d2ff'); }
  g.globalAlpha = 1;
  // the moon and its halo
  const halo = g.createRadialGradient(50, 90, 7, 50, 90, 20);
  halo.addColorStop(0, 'rgba(190,190,240,0.42)'); halo.addColorStop(1, 'rgba(190,190,240,0)');
  g.fillStyle = halo; g.fillRect(28, 68, 44, 44);
  // [trans27] the game's own moon (the baked lunar globe), clipped inside its ink line to sit in the painted sky
  const MS = 8.4 / 0.45, mic = iconCanvas('moon_full', Math.round(MS * S2));
  if (mic) { g.save(); disc(g, 50, 90, 8.4, '#000'); g.clip(); g.drawImage(mic, 50 - MS / 2, 90 - MS / 2, MS, MS); g.restore(); }
  else {
    const mb = g.createRadialGradient(48, 88, 1, 50, 90, 8.6);
    mb.addColorStop(0, '#fffaea'); mb.addColorStop(0.7, '#f2e4bc'); mb.addColorStop(1, '#d8c494');
    disc(g, 50, 90, 8.4, '#000'); g.fillStyle = mb; g.fill();
  }
  // hills of pines, back to front
  const hill = (base: number, amp: number, col: string, seed: number) => {
    g.fillStyle = col;
    g.beginPath(); g.moveTo(0, SH);
    for (let x = 0; x <= SW; x += 0.5) g.lineTo(x, base - Math.sin(x * 0.07 + seed) * amp - Math.sin(x * 0.19 + seed * 2) * amp * 0.4);
    g.lineTo(SW, SH); g.closePath(); g.fill();
    for (let i = 0; i < 9; i++) {
      const tx = hash(i, seed, 5) * SW, th = 8 + hash(i, seed, 6) * 9, ty = base - Math.sin(tx * 0.07 + seed) * amp + 2;
      g.beginPath(); g.moveTo(tx, ty - th);
      for (let k = 1; k <= 3; k++) { const yy = ty - th + (th * k) / 3; g.lineTo(tx + 1.2 * k + 0.6, yy); g.lineTo(tx + 0.7 * k, yy - 0.4); }
      g.lineTo(tx + 0.5, ty + 1); g.lineTo(tx - 0.5, ty + 1);
      for (let k = 3; k >= 1; k--) { const yy = ty - th + (th * k) / 3; g.lineTo(tx - 0.7 * k, yy - 0.4); g.lineTo(tx - 1.2 * k - 0.6, yy); }
      g.closePath(); g.fill();
    }
  };
  hill(104, 4, '#2a2a5a', 1);
  hill(118, 5, '#1f2448', 2);
  hill(132, 3, '#141a34', 3);
  // a warm window far off
  const win = g.createRadialGradient(17, 127, 0.2, 17, 127, 3.2);
  win.addColorStop(0, 'rgba(255,210,120,0.55)'); win.addColorStop(1, 'rgba(255,190,100,0)');
  g.fillStyle = win; g.fillRect(13, 123, 8, 8);
  g.fillStyle = '#ffcf78'; rr(g, 16.1, 126, 1.8, 1.8, 0.3); g.fill();
  if (mic) wallC = c; // (painted again once the moon's drawing is in)
  return c;
}

// ------------------------------------------------------------------ the screen

// [text15] the game's face at a phone's sizes (the clock and "Sleeping" extra-bold, app labels and notifications in the
// body weight); sizes are given for a 2x screen and scaled to the screen's real resolution
const F = (px: number, o?: Parameters<typeof fontAt>[1]) => fontAt((px * S2) / 2, o);
const SMALL = F(10), BIG = F(32, { caps: true }), MED = F(20, { caps: true }), APP = F(11.5, { weight: 700 }), LABEL = F(9);
const phoneFonts: Promise<void> = typeof document === 'undefined' ? Promise.resolve() : fontReady();
const step = (t: number, a: number, d: number) => Math.max(0, Math.min(1, (t - a) / d));
const ease = (k: number) => 1 - (1 - k) ** 3;

let scr2: HTMLCanvasElement | null = null;
const scratch = () => { if (!scr2) { scr2 = document.createElement('canvas'); scr2.width = SW * S2; scr2.height = SH * S2; } return scr2; };

/** The phone's screen as a canvas; draw(t) paints the film at time t (seconds). */
export class PhoneScreen {
  readonly canvas = document.createElement('canvas');
  private g: CanvasRenderingContext2D;
  private lockOrder = APPS.map((a, i) => i).filter((i) => APPS[i].lock);
  constructor(public wake = '07:00', public hour12 = false, public now: () => Date = () => new Date()) {
    this.canvas.width = SW * S2; this.canvas.height = SH * S2;
    this.g = this.canvas.getContext('2d')!;
    this.g.setTransform(S2, 0, 0, S2, 0, 0);
  }
  private time(d: Date) { const h = d.getHours(), m = d.getMinutes(); return this.hour12 ? `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')}` : `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`; }
  private wakeTxt() { const [h, m] = this.wake.split(':').map(Number); const d = new Date(); d.setHours(h, m); return this.time(d) + (this.hour12 ? (h < 12 ? ' am' : ' pm') : ''); }
  /** text at the screen's full resolution (x, y in screen units) */
  private text(s: string, x: number, y: number, font: string, c: string, align: CanvasTextAlign = 'left', max = 0) {
    const g = this.g, a = g.globalAlpha;
    if (max) { const m = scratch().getContext('2d')!; m.font = font; while (s.length > 2 && m.measureText(s).width > max * S2) s = s.slice(0, -2) + '…'; }
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (a < 1) { const tmp = scratch(); const tg = tmp.getContext('2d')!; tg.clearRect(0, 0, tmp.width, tmp.height); crispText(tg, s, x * S2, y * S2, font, c, { align }); g.drawImage(tmp, 0, 0); }
    else crispText(g, s, x * S2, y * S2, font, c, { align });
    g.setTransform(S2, 0, 0, S2, 0, 0);
  }
  /** a frosted card (a notification, the banner, the shield) */
  private card(x: number, y: number, w: number, h: number, a = 0.9, tintC: RGB = [238, 236, 246]) {
    const g = this.g, f = g.createLinearGradient(0, y, 0, y + h);
    f.addColorStop(0, css(shade(tintC, 1.05), a)); f.addColorStop(1, css(shade(tintC, 0.9), a));
    rr(g, x, y, w, h, 3.4); g.fillStyle = f; g.fill();
    g.strokeStyle = `rgba(255,255,255,${0.25 * a})`; g.lineWidth = 0.35; g.stroke();
  }
  draw(t: number) {
    const g = this.g, now = this.now();
    g.globalAlpha = 1;
    g.setTransform(S2, 0, 0, S2, 0, 0);
    g.imageSmoothingEnabled = true;
    g.clearRect(0, 0, SW, SH);
    g.drawImage(wallpaper(), 0, 0, SW, SH);
    const calm = t >= T.calm, home = t >= T.home && !calm;
    // the screen wakes up
    const wakeK = step(t, 0, 0.5);
    if (home) { g.fillStyle = 'rgba(8,10,30,0.35)'; g.fillRect(0, 0, SW, SH); }
    // status bar
    if (!calm) {
      this.text(this.time(now), 5, 8, SMALL, '#f4f0ff');
      g.fillStyle = '#f4f0ff';
      for (let i = 0; i < 4; i++) { rr(g, 45.6 + i * 2, 7.2 - i * 1.1, 1.2, 1.4 + i * 1.1, 0.3); g.fill(); }
      g.strokeStyle = '#f4f0ff'; g.lineWidth = 0.45; rr(g, 55, 3.2, 7.6, 4.4, 1.1); g.stroke();
      g.fillStyle = '#6ad86a'; rr(g, 56, 4.1, 4.6, 2.6, 0.6); g.fill();
      g.fillStyle = '#f4f0ff'; rr(g, 62.9, 4.4, 0.9, 2, 0.4); g.fill();
    }
    // the punch-hole camera
    disc(this.g, 34, 4, 2, '#05060a'); disc(this.g, 33.4, 3.4, 0.5, 'rgba(90,110,170,0.6)');
    if (!home && !calm) {
      // the lock screen: the time, the date
      g.globalAlpha = wakeK;
      this.text(this.time(now), SW / 2, 34, BIG, '#fffaf0', 'center');
      this.text(now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }), SW / 2, 44, SMALL, '#e6e0ff', 'center');
      g.globalAlpha = 1;
      // notifications stack in under the clock, newest on top; then the sweep
      const arrived = T.notif.filter((a) => t >= a).length;
      for (let i = 0; i < arrived; i++) {
        const age = t - T.notif[i], slot = arrived - 1 - i;
        if (slot > 2) continue;
        const inK = ease(step(age, 0, 0.3));
        const outK = t > T.sweep ? ease(step(t, T.sweep + (arrived - 1 - i) * 0.12, 0.3)) : 0;
        const y = 54 + slot * 21 - (1 - inK) * 18, x = 3 + outK * 70;
        const a = (slot === 2 ? 0.55 : 0.92) * inK;
        const n = NOTIFS[i], app = APPS.find((q) => q.id === n.app)!;
        this.card(x, y, SW - 6, 19, a);
        g.globalAlpha = inK;
        g.drawImage(icon(app), x + 2, y + 2, 15, 15);
        this.text(app.name, x + 20, y + 8, SMALL, '#1a1830', 'left', 28);
        this.text('now', x + SW - 8, y + 8, SMALL, '#7a7a90', 'right');
        this.text(n.text, x + 20, y + 15.5, SMALL, '#3a3850', 'left', SW - 30);
        g.globalAlpha = 1;
      }
      // the bedtime banner drops in from the top
      if (t >= T.banner) {
        const k = ease(step(t, T.banner, 0.3)), y = 10 - (1 - k) * 24;
        this.card(3, y, SW - 6, 20, 0.95, [42, 52, 110]);
        g.drawImage(icon(APPS[11]), 5, y + 3, 15, 15);
        this.text('Bedtime', 23, y + 9, SMALL, '#ffe8a0');
        this.text(`until ${this.wakeTxt()}`, 23, y + 17, SMALL, '#e0e4ff');
      }
    }
    if (home) {
      // the home screen; the distracting apps get padlocked one by one
      for (let i = 0; i < APPS.length; i++) {
        const a = APPS[i], cx = 6 + (i % 3) * 21, cy = 18 + Math.floor(i / 3) * 24;
        const li = this.lockOrder.indexOf(i), lt = li >= 0 ? T.lock0 + li * T.lockStep : Infinity;
        const locked = t >= lt;
        const pop = ease(step(t, T.home, 0.35));
        g.globalAlpha = pop;
        g.drawImage(icon(a, locked), cx + 1, cy, 15, 15);
        this.text(a.name.split(' ')[0], cx + 8.5, cy + 20, LABEL, locked ? '#8a8aa0' : '#f0f0ff', 'center');
        if (locked) {
          const k = step(t, lt, 0.22), drop = (1 - ease(k)) * -8;
          g.globalAlpha = Math.min(1, k * 2);
          g.drawImage(padlock(), cx + 10, cy + 8 + drop, 7, 9);
        }
        g.globalAlpha = 1;
      }
      // the shield
      if (t >= T.shield) {
        const k = ease(step(t, T.shield, 0.35));
        g.fillStyle = `rgba(6,8,24,${0.55 * k})`; g.fillRect(0, 0, SW, SH);
        const y = 40 + (1 - k) * 20;
        g.globalAlpha = k;
        this.card(4, y, SW - 8, 64, 0.97, [30, 40, 92]);
        // a gilt-edged shield with a padlock
        const sx = SW / 2, sy = y + 5;
        g.beginPath(); g.moveTo(sx - 7, sy); g.lineTo(sx + 7, sy); g.lineTo(sx + 7, sy + 8); g.quadraticCurveTo(sx + 7, sy + 13.5, sx, sy + 16.5); g.quadraticCurveTo(sx - 7, sy + 13.5, sx - 7, sy + 8); g.closePath();
        const sf = g.createLinearGradient(sx - 7, sy, sx + 7, sy + 16);
        sf.addColorStop(0, '#4a6ad0'); sf.addColorStop(1, '#22408e');
        g.fillStyle = sf; g.fill();
        g.strokeStyle = '#d8aa48'; g.lineWidth = 1.1; g.stroke();
        g.drawImage(padlock(), sx - 3.5, sy + 3.6, 7, 9);
        this.text('ฝันดี', SW / 2, y + 30, APP, '#ffe8a0', 'center');
        this.text('is keeping', SW / 2, y + 38, APP, '#f0f0ff', 'center');
        this.text('you asleep', SW / 2, y + 46, APP, '#f0f0ff', 'center');
        this.text(`until ${this.wakeTxt()}`, SW / 2, y + 57, SMALL, '#a8b4f0', 'center');
        g.globalAlpha = 1;
      }
    }
    if (calm) {
      // calm and dim: a sleeping screen until the morning
      const k = step(t, T.calm, 0.8);
      g.fillStyle = `rgba(4,5,16,${0.35 + k * 0.35})`; g.fillRect(0, 0, SW, SH);
      g.globalAlpha = 0.55 + (1 - k) * 0.3;
      this.text(this.time(now), SW / 2, 34, BIG, '#c8c0e8', 'center');
      this.text('Sleeping', SW / 2, 56, MED, '#a8a0d8', 'center');
      this.text(`until ${this.wakeTxt()}`, SW / 2, 66, SMALL, '#8a84c0', 'center');
      // [ui10] a candle on a brass dish, its flame glowing softly
      const fl = 1 + Math.sin(t * 9) * 0.04 + Math.sin(t * 13.7) * 0.03;
      const glow = g.createRadialGradient(33.5, 88, 1, 33.5, 90, 15);
      glow.addColorStop(0, 'rgba(250,200,120,0.4)'); glow.addColorStop(1, 'rgba(250,190,110,0)');
      g.fillStyle = glow; g.fillRect(17, 72, 34, 36);
      const dish = g.createLinearGradient(0, 107, 0, 111);
      dish.addColorStop(0, '#f0cc72'); dish.addColorStop(1, '#8a6420');
      g.fillStyle = dish; g.beginPath(); g.ellipse(33.5, 108.6, 8.5, 1.8, 0, 0, Math.PI * 2); g.fill();
      const wax = g.createLinearGradient(30, 0, 37, 0);
      wax.addColorStop(0, '#d8c09a'); wax.addColorStop(0.35, '#f6ead0'); wax.addColorStop(1, '#bfa27a');
      g.fillStyle = wax; rr(g, 30.2, 93, 6.6, 15.4, 1); g.fill();
      g.strokeStyle = '#2a1a10'; g.lineWidth = 0.4; g.beginPath(); g.moveTo(33.5, 93); g.lineTo(33.5, 91.2); g.stroke();
      const fg = g.createRadialGradient(33.5, 89.6, 0.2, 33.5, 89, 3.4 * fl);
      fg.addColorStop(0, '#fff8d8'); fg.addColorStop(0.45, '#ffd27a'); fg.addColorStop(1, 'rgba(244,150,60,0)');
      g.fillStyle = fg; g.beginPath(); g.moveTo(33.5, 85.2 - fl); g.quadraticCurveTo(36, 89.4, 33.5, 91.4); g.quadraticCurveTo(31, 89.4, 33.5, 85.2 - fl); g.fill();
      const zz = (t * 0.6) % 1;
      g.globalAlpha *= 1 - zz * 0.8;
      this.text('z', 46 + zz * 4, 92 - zz * 8, SMALL, '#c8c0f0');
      this.text('z', 52 + zz * 3, 86 - zz * 6, MED, '#c8c0f0');
      g.globalAlpha = 1;
    }
    // the glass: a faint diagonal glint
    const glint = g.createLinearGradient(SW - 30, 0, SW, 30);
    glint.addColorStop(0, 'rgba(255,255,255,0)'); glint.addColorStop(0.5, 'rgba(255,255,255,0.06)'); glint.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = glint; g.fillRect(SW - 40, 0, 40, 60);
    g.globalAlpha = 1;
  }
}

// ------------------------------------------------------------------ the body

const bodyCache = new Map<string, string>();
/** the phone's body (78 x 158): graphite frame with stepped round corners, rim highlights, the side buttons */
/** [ui7] the phone's body: a satin-graphite aluminium band with polished chamfers, side buttons, a black glass front
 * (80 x 160 art units, painted by the material painter at device resolution) */
function bodyURL(): string {
  let u = bodyCache.get('b7');
  if (u) return u;
  const BW = 78, BH = 158, r = new Real(BW, BH, deviceK(3) * 3, 1);
  const band = metal([90, 96, 108], { polish: 0.7 });
  for (const [y0, h] of [[34, 14], [52, 22], [80, 22]] as const) r.part(box(-0.8, y0, 2, h, 0.8), 1.5, band);
  r.part(box(BW - 1.2, 44, 2, 20, 0.8), 1.5, band);
  r.part(box(0, 0, BW, BH, 11), bevel(3, 2.2), band);
  r.part(box(2.6, 2.6, BW - 5.2, BH - 5.2, 9), 3.4, { alb: () => [8, 9, 12], spec: 1, shin: 90, coat: 1 });
  u = r.url({ shadow: { dy: 2, blur: 3, a: 0.45 } });
  bodyCache.set('b7', u);
  return u;
}

let cssDone = false;
function injectCSS() {
  if (cssDone) return;
  cssDone = true;
  const st = document.createElement('style');
  st.textContent = `
.hh-phone{position:relative;--u:calc(var(--pk) * 1px);width:calc(80 * var(--u));height:calc(160 * var(--u));flex:none;pointer-events:none}
.hh-phone img,.hh-phone canvas{position:absolute;display:block}
.hh-phone .body{left:0;top:0;width:100%;height:100%}
.hh-phone canvas{left:calc(6 * var(--u));top:calc(6 * var(--u));width:calc(${SW} * var(--u));height:calc(${SH} * var(--u))}
.hh-phone.buzz{animation:hh-phone-buzz .24s ease-in-out}
.hh-lock{position:fixed;inset:0;z-index:60;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:12px;background:rgba(6,8,26,.84);animation:hh-lock-in .3s ease-in-out both}
@keyframes hh-lock-in{from{opacity:0}to{opacity:1}}
.hh-lock .hh-phone{animation:hh-lock-up .5s ease-in-out both}
@keyframes hh-lock-up{from{transform:translateY(60px)}to{transform:none}}
.hh-lock-cap{max-width:300px;text-align:center;padding:10px 14px;color:#f4e8cc;font:600 17px var(--font-body, serif);line-height: 1.25}
.hh-lock-cap b{display:block;font-size:var(--t1);color:#ffe08a;margin-bottom:2px}
.hh-lock button{min-width:200px;padding:10px 18px;font:600 17px var(--font-body, serif);cursor:pointer}
@keyframes hh-phone-buzz{0%,100%{transform:none}20%{transform:translateX(calc(-1 * var(--u))) rotate(-1deg)}40%{transform:translateX(var(--u)) rotate(1deg)}60%{transform:translateX(calc(-1 * var(--u)))}80%{transform:translateX(var(--u))}}
@media (prefers-reduced-motion:reduce){.hh-phone.buzz{animation:none}}
`;
  document.head.appendChild(st);
}

/**
 * The phone, playing its film. `k` is CSS px per art pixel. Loops unless `loop` is false (then `onDone` fires at
 * the end and it rests on the calm screen). `sound` plays the buzzes and clunks quietly.
 */
export function FakePhone(p: { k?: number; wake: string; hour12: boolean; loop?: boolean; sound?: boolean; onDone?: () => void; class?: string; style?: string; start?: number; paused?: number | null }) {
  injectCSS();
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null);
  const opts = useRef(p);
  opts.current = p;
  useEffect(() => {
    const c = cv.current, el = box.current;
    if (!c || !el) return undefined;
    const scr = new PhoneScreen(p.wake, p.hour12);
    const g = c.getContext('2d')!;
    let raf = 0, t0 = performance.now() - (p.start ?? 0) * 1000, last = -1, alive = true, ended = false;
    const cues = [...T.notif.map((x) => ({ t: x, id: 'notify_soft', v: 0.25, buzz: true })), { t: T.banner, id: 'notify_reminder', v: 0.3, buzz: true },
      ...APPS.filter((a) => a.lock).map((_, i) => ({ t: T.lock0 + i * T.lockStep, id: 'place_metal', v: 0.18, buzz: false })), { t: T.shield, id: 'sparkle', v: 0.3, buzz: false }, { t: T.calm, id: 'breath_out', v: 0.2, buzz: false }];
    let ready = false;
    void phoneFonts.then(() => { ready = true; });
    const frame = (now: number) => {
      if (!alive) return;
      raf = requestAnimationFrame(frame);
      const o = opts.current;
      let t = o.paused != null ? o.paused : (now - t0) / 1000;
      if (t >= FILM) {
        if (o.loop !== false) { t0 = now; t = 0; last = -1; }
        else { t = FILM - 0.01; if (!ended) { ended = true; o.onDone?.(); } }
      }
      // thirty frames a second: smooth, without repainting faster than the film needs
      const f = Math.floor(t * 30);
      if (f === last && ready) return;
      if (o.paused == null) for (const q of cues) if (q.t > last / 30 && q.t <= t) {
        if (o.sound) try { sound.play(q.id, { volume: q.v, gap: 60 }); } catch { /* */ }
        if (q.buzz) { el.classList.remove('buzz'); void el.offsetWidth; el.classList.add('buzz'); }
      }
      last = f;
      scr.wake = o.wake; scr.hour12 = o.hour12;
      scr.draw(t);
      g.clearRect(0, 0, SW * S2, SH * S2);
      g.drawImage(scr.canvas, 0, 0);
    };
    raf = requestAnimationFrame(frame);
    return () => { alive = false; cancelAnimationFrame(raf); };
  }, []);
  return (
    <div ref={box} class={'hh-phone ' + (p.class ?? '')} style={`--pk:${p.k ?? 2};${p.style ?? ''}`} aria-hidden="true">
      <img class="body" src={bodyURL()} alt="" draggable={false} />
      <canvas ref={cv} width={SW * S2} height={SH * S2} />
    </div>
  );
}

/**
 * The bedtime phone lock, shown full screen: the phone plays its film once (notifications, the lock, the shield,
 * the calm screen); "Goodnight, phone" finishes the wind-down step. Tapping outside closes it.
 */
export function PhoneLockSheet(p: { wake: string; hour12: boolean; onDone: () => void; onClose: () => void }) {
  injectCSS();
  const [end, setEnd] = useState(false);
  const k = Math.max(1.4, Math.min(3.2, (innerHeight - 260) / 160, (innerWidth - 32) / 80)); // the phone as big as the screen allows
  const [h, m] = p.wake.split(':').map(Number);
  const wake = p.hour12 ? ((h + 11) % 12) + 1 + ':' + String(m).padStart(2, '0') + (h < 12 ? ' am' : ' pm') : p.wake;
  return (
    <div class="hh-lock" role="dialog" aria-label="Bedtime phone lock" onClick={(e) => { if (e.target === e.currentTarget) p.onClose(); }}>
      <FakePhone k={k} wake={p.wake} hour12={p.hour12} loop={false} sound onDone={() => setEnd(true)} />
      <div class="hh-lock-cap hh-wood-dark"><b>Bedtime lock</b>Busy apps sleep until {wake}. Calls and your alarm still work.</div>
      <button class={end ? 'hh-btn-night' : 'hh-btn-cream'} onClick={p.onDone}>{end ? 'Goodnight, phone' : 'Lock it now'}</button>
    </div>
  );
}
