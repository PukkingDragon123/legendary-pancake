// The view through the office's round window: a small soft painting of the forest outside, lit
// for the real time of day (or a previewed hour), with weather the interview can call up: rain, the
// sea, wind-blown leaves, a stream. Painted into a tiny canvas used as a texture.
import * as THREE from 'three';

export type Weather = 'clear' | 'rain' | 'sea' | 'wind' | 'stream' | 'snow';

interface Key { h: number; top: string; hor: string; sun: string; light: string; li: number; night: number }
const KEYS: Key[] = [
  { h: 0, top: '#151b25', hor: '#2c3a4a', sun: '#f4eedd', light: '#9fb3c4', li: 0.35, night: 1 },
  { h: 4.8, top: '#1b222d', hor: '#3a4a5c', sun: '#f4eedd', light: '#9fb3c4', li: 0.35, night: 1 },
  { h: 6.0, top: '#46596a', hor: '#d9aca4', sun: '#f1d39a', light: '#e8c4a8', li: 0.9, night: 0.4 },
  { h: 7.2, top: '#86a9b0', hor: '#efe0c0', sun: '#f6e8c4', light: '#f1e2c8', li: 1.5, night: 0 },
  { h: 12, top: '#9dbdc2', hor: '#d3e0dc', sun: '#fbf6e9', light: '#f6f1e4', li: 1.8, night: 0 },
  { h: 17, top: '#8aaab0', hor: '#ead7b4', sun: '#f6e2b8', light: '#f1d8b0', li: 1.6, night: 0 },
  { h: 18.9, top: '#46596a', hor: '#c0866a', sun: '#dcb072', light: '#e0a888', li: 0.9, night: 0.35 },
  { h: 20.3, top: '#1b222d', hor: '#3a4a5c', sun: '#f4eedd', light: '#9fb3c4', li: 0.4, night: 1 },
  { h: 24, top: '#151b25', hor: '#2c3a4a', sun: '#f4eedd', light: '#9fb3c4', li: 0.35, night: 1 },
];
const c3 = (h: string) => new THREE.Color(h);
function keyAt(h: number) {
  h = ((h % 24) + 24) % 24;
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1].h <= h) i++;
  const a = KEYS[i], b = KEYS[i + 1], t = (h - a.h) / (b.h - a.h);
  const L = (x: string, y: string) => c3(x).lerp(c3(y), t);
  return { top: L(a.top, b.top), hor: L(a.hor, b.hor), sun: L(a.sun, b.sun), light: L(a.light, b.light), li: a.li + (b.li - a.li) * t, night: a.night + (b.night - a.night) * t };
}
export const nowHour = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };

const N = 48;
/** [ui26] the canvas is painted at S px (smooth), in N-unit coordinates */
const S = 256;
const hash = (x: number, y: number, s = 0) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 982451653)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export class SkyView {
  readonly tex: THREE.CanvasTexture;
  private cv: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  /** displayed hour eases toward the wanted one, so a preview of sunrise actually rises */
  hour = nowHour();
  want: number | null = null;
  weather: Weather = 'clear';
  /** 0..1 how much it is raining etc. (fades in) */
  private amt = 0;
  private t = 0;
  private acc = 0;
  private drops: { x: number; y: number; v: number }[] = [];
  light = new THREE.Color(1, 1, 1);
  lightI = 1;
  night = 0;

  constructor() {
    this.cv = document.createElement('canvas');
    this.cv.width = this.cv.height = S;
    this.g = this.cv.getContext('2d')!;
    this.tex = new THREE.CanvasTexture(this.cv);
    this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter;
    this.tex.colorSpace = THREE.SRGBColorSpace;
    for (let i = 0; i < 40; i++) this.drops.push({ x: hash(i, 1) * N, y: hash(i, 2) * N, v: 40 + hash(i, 3) * 30 });
    this.draw();
  }

  set(hour: number | null, weather: Weather = this.weather) {
    this.want = hour;
    if (weather !== this.weather) { this.weather = weather; this.amt = 0; }
  }

  update(dt: number) {
    this.t += dt;
    const target = this.want ?? nowHour();
    // ease along the shortest way round the clock
    let d = target - this.hour;
    if (d > 12) d -= 24; else if (d < -12) d += 24;
    this.hour = (this.hour + d * Math.min(1, dt * 1.6) + 24) % 24;
    this.amt = Math.min(1, this.amt + dt * 1.2);
    this.acc += dt;
    if (this.acc > 1 / 12) { this.acc = 0; this.draw(); }
  }

  private draw() {
    // [ui26] painted smoothly: a 256px canvas drawn in the old 48-unit coordinates, soft gradients and round shapes
    const g = this.g, k = keyAt(this.hour);
    g.setTransform(S / N, 0, 0, S / N, 0, 0);
    this.light.copy(k.light); this.lightI = k.li * (this.weather === 'rain' ? 0.6 : 1); this.night = k.night;
    const sky = g.createLinearGradient(0, 0, 0, N);
    sky.addColorStop(0, '#' + k.top.getHexString()); sky.addColorStop(0.75, '#' + k.hor.getHexString()); sky.addColorStop(1, '#' + k.hor.getHexString());
    g.fillStyle = sky; g.fillRect(0, 0, N, N);
    const night = k.night;
    const dot = (x: number, y: number, r: number) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
    if (night > 0.3) for (let i = 0; i < 30; i++) {
      const x = hash(i, 7) * N, y = hash(i, 8) * N * 0.6;
      const tw = 0.6 + 0.4 * Math.sin(this.t * (1.5 + hash(i, 4) * 2) + i);
      g.fillStyle = `rgba(255,246,216,${(night * (0.4 + hash(i, 9) * 0.5) * tw).toFixed(2)})`; dot(x, y, 0.22 + hash(i, 5) * 0.25);
    }
    // sun or moon: rises from behind the trees, with a soft halo
    const h = this.hour, day = h > 5.6 && h < 19.6;
    const p = day ? (h - 5.6) / 14 : ((h + 24 - 19.6) % 24) / 10;
    const sx = 6 + p * 36, sy = 36 - Math.sin(Math.min(1, Math.max(0, p)) * Math.PI) * 28;
    if (this.weather !== 'rain') {
      const sun = '#' + k.sun.getHexString();
      const halo = g.createRadialGradient(sx, sy, 1, sx, sy, day ? 9 : 7);
      halo.addColorStop(0, day ? 'rgba(255,244,214,.55)' : 'rgba(255,244,214,.3)'); halo.addColorStop(1, 'rgba(255,244,214,0)');
      g.fillStyle = halo; dot(sx, sy, day ? 9 : 7);
      g.fillStyle = sun;
      if (day) dot(sx, sy, 3.6);
      else { g.save(); g.beginPath(); g.arc(sx, sy, 3.4, 0, Math.PI * 2); g.arc(sx + 1.6, sy - 1, 3, 0, Math.PI * 2, true); g.clip('evenodd'); dot(sx, sy, 3.4); g.restore(); }
    }
    // clouds: soft rounded puffs (heavy and grey in the rain)
    const cl = this.weather === 'rain' ? 1 : 0.4;
    for (let i = 0; i < 4; i++) {
      if (cl < 1 && i > 1) continue;
      const cx = ((hash(i, 11) * N + this.t * (1.5 + i * 0.4)) % (N + 20)) - 10, cy = 6 + i * 6 + hash(i, 12) * 4;
      g.fillStyle = this.weather === 'rain' ? `rgba(97,127,140,${(0.8 * this.amt).toFixed(2)})` : night > 0.5 ? 'rgba(70,89,106,.55)' : 'rgba(244,238,221,.8)';
      g.beginPath(); g.ellipse(cx + 5, cy + 1.2, 5.5, 1.8, 0, 0, Math.PI * 2); g.ellipse(cx + 4, cy - 0.2, 2.6, 2.1, 0, 0, Math.PI * 2); g.ellipse(cx + 6.6, cy, 2.2, 1.7, 0, 0, Math.PI * 2); g.fill();
    }
    if (this.weather === 'rain') { g.fillStyle = `rgba(39,49,63,${(0.35 * this.amt).toFixed(2)})`; g.fillRect(0, 0, N, N); }
    const base = night > 0.5 ? 0.35 : 1;
    if (this.weather === 'sea') {
      const sea = g.createLinearGradient(0, 30, 0, N);
      sea.addColorStop(0, '#d3e0dc'); sea.addColorStop(0.08, '#7b98a2'); sea.addColorStop(0.35, '#617f8c'); sea.addColorStop(1, '#3e5262');
      g.fillStyle = sea; g.fillRect(0, 30, N, N - 30);
      g.strokeStyle = 'rgba(238,243,240,.8)'; g.lineWidth = 0.35; g.lineCap = 'round';
      for (let i = 0; i < 10; i++) { const x = ((i * 9 + this.t * (6 + (i % 3) * 3)) % (N + 6)) - 3, y = 32.5 + (i % 5) * 3; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 1.5, y - 0.5, x + 3, y); g.stroke(); }
      g.globalAlpha = night > 0.5 ? 0.55 : 0; g.fillStyle = '#1b222d'; g.fillRect(0, 30, N, 18); g.globalAlpha = 1;
    } else {
      // distant canopy: two soft rolling layers
      const sh = (c: number[], m: number) => `rgb(${c.map((v) => Math.round(v * base * m)).join(',')})`;
      const dim = night > 0.5 ? 0.55 : 1;
      const layer = (off: number, amp: number, col: number[], ph: number) => {
        g.beginPath(); g.moveTo(0, N);
        for (let x = 0; x <= N; x += 0.5) g.lineTo(x, N - off - (Math.sin(x * 0.3 + ph) * 2 + Math.sin(x * 0.71 + 2 + ph) * 2 + Math.sin(x * 1.3 + ph) * amp));
        g.lineTo(N, N); g.closePath();
        const gr = g.createLinearGradient(0, N - off - 6, 0, N);
        gr.addColorStop(0, sh(col, dim * 1.2)); gr.addColorStop(0.35, sh(col, dim)); gr.addColorStop(1, sh(col, dim * 0.72));
        g.fillStyle = gr; g.fill();
      };
      layer(15, 1.2, [110, 138, 92], 0.8);
      layer(11, 1.6, [85, 115, 67], 0);
      if (this.weather === 'stream') {
        g.strokeStyle = '#86a9b0'; g.lineWidth = 2.2; g.beginPath();
        for (let x = 0; x <= N; x += 0.5) { const y = 43 + Math.sin(x * 0.25) * 1.5; if (x === 0) g.moveTo(x, y); else g.lineTo(x, y); }
        g.stroke();
        g.fillStyle = 'rgba(238,243,240,.85)';
        for (let x = 0; x < N; x += 6) { const xx = (x + this.t * 8) % N; dot(xx, 43 + Math.sin(xx * 0.25) * 1.5 - 0.4, 0.35); }
      }
    }
    if (this.weather === 'rain') {
      g.strokeStyle = `rgba(211,224,220,${(0.7 * this.amt).toFixed(2)})`; g.lineWidth = 0.22; g.lineCap = 'round';
      for (const d of this.drops) { const y = (d.y + this.t * d.v) % (N + 6) - 3, x = (d.x - y * 0.25 + N) % N; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 0.6, y + 2.6); g.stroke(); }
    } else if (this.weather === 'wind' || this.weather === 'snow') {
      for (let i = 0; i < 12; i++) {
        const x = (hash(i, 21) * N + this.t * (14 + i)) % (N + 4) - 2, y = (hash(i, 22) * N + Math.sin(this.t * 2 + i) * 4 + (this.weather === 'snow' ? this.t * 6 : 0)) % N;
        g.fillStyle = this.weather === 'snow' ? '#f5f7f2' : ['#86a06a', '#dcb072', '#c0866a'][i % 3];
        if (this.weather === 'snow') dot(x, y, 0.55); else { g.beginPath(); g.ellipse(x, y, 1, 0.45, Math.sin(this.t * 3 + i), 0, Math.PI * 2); g.fill(); }
      }
    }
    this.tex.needsUpdate = true;
  }

  dispose() { this.tex.dispose(); }
}
