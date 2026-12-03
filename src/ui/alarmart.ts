// [alarm2] The alarm clock as the interface draws it: the real worn aqua twin-bell clock (src/gfx/alarmclock.ts), baked
// to sprites by src/dev/alarmbake.ts (public/img/alarmclock.webp, src/ui/px/alarmclock.ts). Its own black spade hands
// tell the real time, its red hand points at the wake time; tonight's sleep can be laid round the dial as a soft ink band,
// AM/PM is printed under the centre like a maker's line, a glass glint sits over it all, and ringing rocks it from foot to
// foot. Everything is in the sprites' px; `k` is device px per sprite px.
import { ALARM_SPRITES as A } from './px/alarmclock.ts';

type Sprite = [number, number, number, number, number, number];
const BODY = A.sprites.body as Sprite;
/** room round the clock for the rocking and the ground shadow */
const SIDE = 26, TOP = 14, FOOT = 20;
/** the drawing's box (sprite px), the dial's centre in it and the dial's radius (the minute hand's reach) */
export const CLOCK = { W: BODY[2] + SIDE * 2, H: BODY[3] + TOP + FOOT, cx: SIDE + BODY[4], cy: TOP + BODY[5], dial: A.dial };
const GROUND = TOP + A.ground - 8;
/** the feet, as fractions of the body's width (the clock rocks on them) */
const FEET = [0.2, 0.74];

let img: HTMLImageElement | null = null, failed = false;
const waiting = new Set<() => void>();
/** the sprites, once loaded (`ready` is called when they arrive) */
function atlas(ready?: () => void): HTMLImageElement | null {
  if (img?.complete && img.naturalWidth) return img;
  if (ready && !failed) waiting.add(ready);
  if (!img && typeof Image !== 'undefined') {
    img = new Image();
    img.decoding = 'async';
    img.onload = () => { const w = [...waiting]; waiting.clear(); w.forEach((f) => f()); };
    img.onerror = () => { failed = true; waiting.clear(); };
    img.src = `${import.meta.env.BASE_URL}${A.atlas}`;
  }
  return null;
}
/** start loading the sprites early */
export const preloadAlarmArt = () => { atlas(); };

/** [icons10] the black ink round the clock's silhouette, like every 3D icon in the game (sprite px) */
const INK = 11;
let inked: HTMLCanvasElement | null = null;
/** the clock's body with its ink outline, made once */
function inkedBody(im: HTMLImageElement): HTMLCanvasElement {
  if (inked) return inked;
  const w = BODY[2] + INK * 2, h = BODY[3] + INK * 2;
  const sil = document.createElement('canvas');
  sil.width = w; sil.height = h;
  const sg = sil.getContext('2d')!;
  sg.drawImage(im, BODY[0], BODY[1], BODY[2], BODY[3], INK, INK, BODY[2], BODY[3]);
  sg.globalCompositeOperation = 'source-in';
  sg.fillStyle = '#120a10'; sg.fillRect(0, 0, w, h);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const cg = c.getContext('2d')!;
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; cg.drawImage(sil, Math.cos(a) * INK * 0.85, Math.sin(a) * INK * 0.85); }
  cg.drawImage(im, BODY[0], BODY[1], BODY[2], BODY[3], INK, INK, BODY[2], BODY[3]);
  inked = c;
  return c;
}
const angOf = (min: number) => ((((min % 720) + 720) % 720) / 720) * Math.PI * 2;

export interface ClockState {
  now: Date;
  /** the wake time (minutes past midnight): the red alarm hand */
  wake?: number;
  /** bedtime: with `wake`, tonight's sleep is laid round the dial */
  bed?: number;
  /** seconds, while it rings (rocks from foot to foot) */
  ring?: number;
  /** a grip on the alarm hand's tip (when it can be dragged) */
  knob?: boolean;
  /** print AM/PM of the wake time under the centre */
  ampm?: boolean;
  /** shift right by this many sprite px (to centre it in a wider box) */
  x?: number;
}

/** Paint the clock into `g` (cleared first) at `k` device px per sprite px; false until its sprites are in. */
export function paintAlarm(g: CanvasRenderingContext2D, k: number, o: ClockState, ready?: () => void): boolean {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, g.canvas.width, g.canvas.height);
  const im = atlas(ready);
  if (!im) return false;
  g.setTransform(k, 0, 0, k, (o.x ?? 0) * k, 0);
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  const { cx, cy, dial } = CLOCK, bw = BODY[2];
  // the soft shadow it stands in
  const sx = SIDE + bw * 0.47, sh = g.createRadialGradient(sx, GROUND, 0, sx, GROUND, bw * 0.46);
  sh.addColorStop(0, 'rgba(14,10,24,.42)'); sh.addColorStop(0.6, 'rgba(14,10,24,.16)'); sh.addColorStop(1, 'rgba(14,10,24,0)');
  g.save(); g.translate(sx, GROUND); g.scale(1, 0.07); g.translate(-sx, -GROUND);
  g.fillStyle = sh; g.beginPath(); g.arc(sx, GROUND, bw * 0.46, 0, Math.PI * 2); g.fill();
  g.restore();
  g.save();
  // ringing: it hops from one foot to the other
  if (o.ring !== undefined) {
    const side = Math.floor(o.ring * 14) % 2, a = (side ? 1 : -1) * 0.04, fx = SIDE + bw * FEET[side ? 0 : 1];
    g.translate(fx, GROUND); g.rotate(a); g.translate(-fx, -GROUND - 2);
  }
  const ob = inkedBody(im);
  g.drawImage(ob, SIDE - INK, TOP - INK);
  // tonight's sleep, a band of ink just inside the numerals
  if (o.bed !== undefined && o.wake !== undefined) {
    const span = Math.min(720, ((o.wake - o.bed + 1440) % 1440) || 1440);
    const a0 = angOf(o.bed) - Math.PI / 2, a1 = a0 + (span / 720) * Math.PI * 2, rr = dial * 0.62;
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(40, 62, 128, 0.26)'; g.lineWidth = 13;
    g.beginPath(); g.arc(cx, cy, rr, a0, a1); g.stroke();
    g.fillStyle = 'rgba(40, 62, 128, 0.5)';
    for (let i = 1; i < 6; i++) { const a = a0 + (a1 - a0) * (i / 6); g.beginPath(); g.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 2.6, 0, Math.PI * 2); g.fill(); }
  }
  if (o.ampm && o.wake !== undefined) {
    g.fillStyle = 'rgba(36, 28, 22, 0.78)';
    g.font = `600 ${Math.round(dial * 0.1)}px 'Fuzzy Bubbles', 'Itim', sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(o.wake >= 720 ? 'P M' : 'A M', cx, cy + dial * 0.4);
  }
  // the hands, lifted off the dial by their shadows: the alarm hand lowest, then the hour and the minute hand
  const d = o.now, hand = (s: Sprite, a: number) => {
    g.save(); g.translate(cx, cy); g.rotate(a);
    g.drawImage(im, s[0], s[1], s[2], s[3], -s[4], -s[5], s[2], s[3]);
    g.restore();
  };
  g.save();
  g.shadowColor = 'rgba(30, 20, 12, 0.38)'; g.shadowBlur = 5 * k; g.shadowOffsetX = 2.5 * k; g.shadowOffsetY = 4 * k;
  if (o.wake !== undefined) hand(A.sprites.alarm as Sprite, angOf(o.wake));
  hand(A.sprites.hour as Sprite, angOf(d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60));
  hand(A.sprites.minute as Sprite, ((d.getMinutes() * 60 + d.getSeconds()) / 3600) * Math.PI * 2);
  g.restore();
  // the centre nut
  const nut = g.createRadialGradient(cx - 2, cy - 2, 0, cx, cy, 8);
  nut.addColorStop(0, '#f4f2ee'); nut.addColorStop(0.55, '#9a9690'); nut.addColorStop(1, '#3c3a36');
  g.fillStyle = nut; g.beginPath(); g.arc(cx, cy, 7.5, 0, Math.PI * 2); g.fill();
  // a grip on the alarm hand's tip, to drag it round
  if (o.knob && o.wake !== undefined) {
    const a = angOf(o.wake), r = (A.sprites.alarm[5] as number) * 0.86, kx = cx + Math.sin(a) * r, ky = cy - Math.cos(a) * r;
    const kg = g.createRadialGradient(kx - 4, ky - 4, 0, kx, ky, 15);
    kg.addColorStop(0, '#ff9a86'); kg.addColorStop(0.5, '#c8402e'); kg.addColorStop(1, '#5e1810');
    g.save();
    g.shadowColor = 'rgba(30, 20, 12, 0.45)'; g.shadowBlur = 4 * k; g.shadowOffsetY = 3 * k;
    g.fillStyle = kg; g.beginPath(); g.arc(kx, ky, 13, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  // the domed glass: a soft sweep of light at the top left
  g.save();
  g.beginPath(); g.arc(cx, cy, dial * 1.07, 0, Math.PI * 2); g.clip();
  const gl = g.createLinearGradient(cx - dial, cy - dial, cx + dial * 0.15, cy + dial * 0.15);
  gl.addColorStop(0, 'rgba(255,255,255,.3)'); gl.addColorStop(0.42, 'rgba(255,255,255,.07)'); gl.addColorStop(0.43, 'rgba(255,255,255,0)');
  g.fillStyle = gl; g.fillRect(cx - dial * 1.1, cy - dial * 1.1, dial * 2.2, dial * 2.2);
  g.restore();
  g.restore();
  return true;
}
