// The game's side of a transition (see trans3d.ts):
//
//   shots     a still of the screen as it is (the world canvas, then the interface drawn over it from the live DOM),
//             taken right after the world draws a frame and uploaded once; the transitions turn it over as a page,
//             refract it, blur it, grade it to night...
//   the game  the live world leaned on while a transition plays: its real camera pushes in or pulls back, its real
//             depth of field racks out, its light falls to night; and the interface layer fades. All of it is applied
//             round the world's own draw and put back straight after, so the game itself never sees a change.
import type * as THREE from 'three';
import type { Scene } from '../../../world/scene.ts';
import type { Look } from '../../../world/post.ts';
import { sceneRef } from '../../state.ts';

// ------------------------------------------------------------------ the live game

/** what a transition asks of the live game this frame (all neutral at 0, ui at 1) */
export interface GameFx {
  /** the camera pushes forward (0 = where it is, 1 = most of the way to what it looks at) */
  push: number;
  /** the lens zooms in (fraction of the field of view taken off) */
  zoom: number;
  /** the depth of field racks out (0 = the view's own, 1 = everything soft) */
  blur: number;
  /** the light falls to night (darker, cooler, less colour) */
  night: number;
  /** the interface layer's opacity (1 = as it is) */
  ui: number;
}
export const neutral = (f: GameFx) => { f.push = 0; f.zoom = 0; f.blur = 0; f.night = 0; f.ui = 1; return f; };
export const gfx: GameFx = neutral({} as GameFx);
let on = false;
/** start / stop leaning on the game (off resets everything) */
export function gameOn(v: boolean) { on = v; if (!v) { neutral(gfx); uiStyle(1); } hook(); }

let uiNow = 1;
function uiStyle(o: number) {
  if (Math.abs(o - uiNow) < 0.004 && (o === 1) === (uiNow === 1)) return;
  uiNow = o;
  const ui = typeof document !== 'undefined' ? document.getElementById('ui') : null;
  if (!ui) return;
  ui.style.opacity = o >= 0.999 ? '' : o.toFixed(3);
}
/** push this frame's interface opacity (the world side is applied in its own draw) */
export function gameFrame() { if (on) uiStyle(gfx.ui); }

/** a stage's look with this frame's changes (one scratch object, cleared when the look changes) */
const scratch: Record<string, unknown> = {};
let scratchOf: unknown = null;
let hooked: Scene | null = null;
/** the time (performance.now) of the world's last draw onto its canvas */
let drewAt = -1e9;
type Grab = (src: HTMLCanvasElement) => void;
let pending: Grab | null = null;

function hook() {
  const sc = sceneRef.current;
  if (!sc || hooked === sc || !sc.post) return;
  hooked = sc;
  const post = sc.post;
  const orig = post.render.bind(post);
  const cam = { x: 0, y: 0, z: 0, fov: 0 };
  const keep = { exposure: 1, saturation: 1, warm: 0, blur: 0, focus: 0, focusRange: 1, cold: 0 };
  post.render = (scene: THREE.Scene, camera: THREE.Camera, time: number, look?: Look | null) => {
    const f = gfx, live = on && (f.push > 0.001 || f.zoom > 0.001 || f.blur > 0.001 || f.night > 0.001);
    const pc = camera as THREE.PerspectiveCamera;
    let moved = false;
    const g = post.grade;
    if (live) {
      keep.exposure = g.exposure; keep.saturation = g.saturation; keep.warm = g.warm; keep.blur = g.blur; keep.focus = g.focus; keep.focusRange = g.focusRange; keep.cold = g.cold;
      // the camera: a dolly forward along the view (world: towards what it looks at) and a zoom
      if (pc.isPerspectiveCamera && (f.push > 0.001 || f.zoom > 0.001)) {
        cam.x = pc.position.x; cam.y = pc.position.y; cam.z = pc.position.z; cam.fov = pc.fov;
        const d = (look ? 2.5 : Math.max(2, g.focus)) * 0.62 * f.push;
        const e = pc.matrixWorld.elements; // the view's forward is -z of the camera's world matrix
        pc.position.x -= e[8] * d; pc.position.y -= e[9] * d; pc.position.z -= e[10] * d;
        pc.fov = cam.fov * (1 - 0.45 * f.zoom);
        pc.updateProjectionMatrix(); pc.updateMatrixWorld();
        moved = true;
      }
      const n = f.night, b = f.blur;
      if (look) {
        if (scratchOf !== look) { for (const k in scratch) delete scratch[k]; scratchOf = look; }
        Object.assign(scratch, look);
        scratch.exposure = ((look.exposure as number | undefined) ?? 1) * (1 - 0.62 * n);
        scratch.saturation = ((look.saturation as number | undefined) ?? 1.18) * (1 - 0.55 * n);
        scratch.warm = ((look.warm as number | undefined) ?? 0.05) - 0.3 * n;
        if (b > 0.001) { scratch.blur = Math.max((look.blur as number | undefined) ?? 0.3, b); scratch.focus = 0.35 + (1 - b) * 3; scratch.focusRange = 0.25; }
        look = scratch as Look;
      } else {
        g.exposure *= 1 - 0.62 * n; g.saturation *= 1 - 0.55 * n; g.warm -= 0.3 * n; g.cold = Math.max(g.cold, 0.25 * n);
        if (b > 0.001) { g.blur = Math.max(g.blur, b); g.focus = g.focus * (1 - b) + 0.35 * b; g.focusRange = g.focusRange * (1 - b) + 0.25 * b; }
      }
    }
    try { orig(scene, camera, time, look); } finally {
      if (moved) { pc.position.set(cam.x, cam.y, cam.z); pc.fov = cam.fov; pc.updateProjectionMatrix(); pc.updateMatrixWorld(); }
      if (live) Object.assign(g, keep);
    }
    drewAt = performance.now();
    // a shot wanted: the canvas still holds this frame (it is cleared only once the page is composited)
    if (pending) { const p = pending; pending = null; try { p(sc.renderer.domElement); } catch (e) { console.warn('transition shot failed', e); } }
  };
}

// ------------------------------------------------------------------ shots

/** a still of the screen: a canvas (the world, the interface over it) and its texture on the overlay */
export interface Shot { canvas: HTMLCanvasElement; ready: boolean; w: number; h: number; ver: number }
export function shot(): Shot { return { canvas: document.createElement('canvas'), ready: false, w: 0, h: 0, ver: 0 }; }

/**
 * Take a still into `s` (canvas pixels per CSS pixel: `k`). With the live world it is taken in the world's next draw
 * (or now, drawing a frame, if the world has not drawn lately); with no world, from the #world canvas as it is.
 * `done` runs once it is in.
 */
export function take(s: Shot, k: number, done?: () => void, budget = 45) {
  s.ready = false;
  hook();
  const W = Math.max(2, Math.round(innerWidth * k)), H = Math.max(2, Math.round(innerHeight * k));
  const fill = (src: HTMLCanvasElement | null) => {
    if (s.canvas.width !== W || s.canvas.height !== H) { s.canvas.width = W; s.canvas.height = H; }
    s.w = W; s.h = H;
    const g = s.canvas.getContext('2d', { alpha: false })!;
    g.fillStyle = '#1a1a22'; g.fillRect(0, 0, W, H);
    if (src && src.width > 0) {
      try { g.imageSmoothingQuality = 'medium'; g.drawImage(src, 0, 0, W, H); } catch { /* */ }
    }
    try { drawDom(g, k, budget); } catch (e) { console.warn('transition: interface shot failed', e); }
    s.ready = true; s.ver++;
    done?.();
  };
  const sc = sceneRef.current;
  if (sc && hooked === sc) {
    pending = fill;
    // the world is paused or not drawing (a background tab, a stage that holds still): draw one frame now
    if (performance.now() - drewAt > 120) { try { sc.step(0); } catch { /* */ } if (pending === fill) { pending = null; fill(sc.renderer.domElement); } }
    return;
  }
  fill(document.getElementById('world') as HTMLCanvasElement | null);
}

// ------------------------------------------------------------------ the interface, drawn from the live DOM

const imgs = new Map<string, HTMLImageElement>();
const URLS = /url\((['"]?)(.*?)\1\)/g;
function img(url: string): HTMLImageElement | null {
  let im = imgs.get(url);
  if (!im) {
    if (imgs.size > 400) imgs.clear();
    im = new Image(); im.decoding = 'async'; im.src = url; imgs.set(url, im);
  }
  return im.complete && im.naturalWidth > 0 ? im : null;
}
const urlsOf = (v: string): string[] => { const out: string[] = []; if (v && v !== 'none') for (const m of v.matchAll(URLS)) out.push(m[2]); return out; };
/** decode the interface's images ahead of a shot (they are drawn only once decoded) */
export function preloadDom() {
  const ui = typeof document !== 'undefined' ? document.getElementById('ui') : null;
  if (!ui) return;
  for (const e of ui.querySelectorAll('*')) {
    const cs = getComputedStyle(e);
    if (cs.display === 'none') continue;
    for (const u of urlsOf(cs.backgroundImage)) img(u);
    for (const u of urlsOf(cs.borderImageSource)) img(u);
    if (cs.position !== 'static') for (const ps of ['::before', '::after']) for (const u of urlsOf(getComputedStyle(e, ps).backgroundImage)) img(u);
  }
}

/** split a CSS list at its top-level commas */
function layers(v: string): string[] {
  const out: string[] = []; let d = 0, s = 0;
  for (let i = 0; i < v.length; i++) { const c = v[i]; if (c === '(') d++; else if (c === ')') d--; else if (c === ',' && !d) { out.push(v.slice(s, i).trim()); s = i + 1; } }
  out.push(v.slice(s).trim());
  return out;
}
const px = (v: string, of: number) => (v.endsWith('%') ? (parseFloat(v) / 100) * of : parseFloat(v) || 0);
const COLOR = /(rgba?\([^)]*\)|#[0-9a-f]{3,8}|transparent)(\s+[-\d.]+%)?/gi;
function gradient(g: CanvasRenderingContext2D, v: string, w: number, h: number): CanvasGradient | null {
  const lin = v.startsWith('linear-gradient('), rad = v.startsWith('radial-gradient(');
  if (!lin && !rad) return null;
  const body = v.slice(v.indexOf('(') + 1, -1);
  let gr: CanvasGradient;
  if (lin) {
    let ang = 180; const m = /^\s*(-?[\d.]+)deg/.exec(body); if (m) ang = +m[1];
    else if (/^\s*to right/.test(body)) ang = 90; else if (/^\s*to left/.test(body)) ang = 270; else if (/^\s*to top/.test(body)) ang = 0;
    const a = (ang * Math.PI) / 180, dx = Math.sin(a), dy = -Math.cos(a), L = Math.abs(w * dx) + Math.abs(h * dy);
    gr = g.createLinearGradient(w / 2 - (dx * L) / 2, h / 2 - (dy * L) / 2, w / 2 + (dx * L) / 2, h / 2 + (dy * L) / 2);
  } else gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2);
  const stops = [...body.matchAll(COLOR)];
  if (!stops.length) return null;
  stops.forEach((m, i) => { const at = m[2] ? Math.min(1, Math.max(0, parseFloat(m[2]) / 100)) : i / Math.max(1, stops.length - 1); try { gr.addColorStop(at, m[1]); } catch { /* */ } });
  return gr;
}
function box(g: CanvasRenderingContext2D, w: number, h: number, r: number) { g.beginPath(); if (r > 0.5 && g.roundRect) g.roundRect(0, 0, w, h, Math.min(r, w / 2, h / 2)); else g.rect(0, 0, w, h); }

/** one element's own paint: backgrounds, border image, border, image or canvas (in its own box, origin top left) */
function paintBox(g: CanvasRenderingContext2D, e: Element, cs: CSSStyleDeclaration, w: number, h: number) {
  const r = px(cs.borderTopLeftRadius, w);
  const bc = cs.backgroundColor;
  if (bc && bc !== 'rgba(0, 0, 0, 0)' && bc !== 'transparent') { g.fillStyle = bc; box(g, w, h, r); g.fill(); }
  const bi = cs.backgroundImage;
  if (bi && bi !== 'none') {
    const L = layers(bi), S = layers(cs.backgroundSize), P = layers(cs.backgroundPosition), R = layers(cs.backgroundRepeat);
    g.save(); box(g, w, h, r); g.clip();
    for (let i = L.length - 1; i >= 0; i--) {
      const v = L[i];
      if (v.startsWith('url(')) {
        const u = urlsOf(v)[0], im = u ? img(u) : null;
        if (!im) continue;
        const iw = im.naturalWidth, ih = im.naturalHeight;
        const sz = (S[i] ?? S[0] ?? 'auto').split(' ');
        let dw = iw, dh = ih;
        if (sz[0] === 'cover' || sz[0] === 'contain') { const k = (sz[0] === 'cover' ? Math.max : Math.min)(w / iw, h / ih); dw = iw * k; dh = ih * k; }
        else {
          const a = sz[0], b = sz[1] ?? 'auto';
          dw = a === 'auto' ? NaN : px(a, w); dh = b === 'auto' ? NaN : px(b, h);
          if (isNaN(dw) && isNaN(dh)) { dw = iw; dh = ih; } else if (isNaN(dw)) dw = (dh * iw) / ih; else if (isNaN(dh)) dh = (dw * ih) / iw;
        }
        const pos = (P[i] ?? P[0] ?? '0% 0%').split(' ');
        const ox = pos[0]?.endsWith('%') ? (parseFloat(pos[0]) / 100) * (w - dw) : px(pos[0] ?? '0', w);
        const oy = pos[1]?.endsWith('%') ? (parseFloat(pos[1]) / 100) * (h - dh) : px(pos[1] ?? '0', h);
        const rep = R[i] ?? R[0] ?? 'repeat';
        if (dw < 1 || dh < 1) continue;
        if (rep.includes('no-repeat') || (dw >= w - 0.5 && dh >= h - 0.5)) g.drawImage(im, ox, oy, dw, dh);
        else {
          const pat = g.createPattern(im, 'repeat');
          if (pat) { pat.setTransform(new DOMMatrix([dw / iw, 0, 0, dh / ih, ox, oy])); g.fillStyle = pat; g.fillRect(0, 0, w, h); }
        }
      } else {
        const gr = gradient(g, v, w, h);
        if (gr) { g.fillStyle = gr; g.fillRect(0, 0, w, h); }
      }
    }
    g.restore();
  }
  // a nine-slice border image (stretched)
  const bs = cs.borderImageSource;
  if (bs && bs !== 'none') {
    const u = urlsOf(bs)[0], im = u ? img(u) : null;
    if (im) {
      const iw = im.naturalWidth, ih = im.naturalHeight;
      const sl = cs.borderImageSlice.replace('fill', '').trim().split(/\s+/), fill = cs.borderImageSlice.includes('fill');
      const sv = (i: number, of: number) => { const v = sl[i] ?? sl[i % 2] ?? sl[0]; return v.endsWith('%') ? (parseFloat(v) / 100) * of : parseFloat(v) || 0; };
      const st = sv(0, ih), sr = sv(1, iw), sb = sv(2, ih), sL = sv(3, iw);
      const bw = cs.borderImageWidth.split(/\s+/);
      const bwv = (i: number, slice: number, side: string) => { const v = bw[i] ?? bw[i % 2] ?? bw[0] ?? '1'; if (v === 'auto') return slice; if (v.endsWith('px')) return parseFloat(v); if (v.endsWith('%')) return px(v, i % 2 ? w : h); return (parseFloat(v) || 1) * (parseFloat(side) || 0); };
      let wt = bwv(0, st, cs.borderTopWidth), wr = bwv(1, sr, cs.borderRightWidth), wb = bwv(2, sb, cs.borderBottomWidth), wl = bwv(3, sL, cs.borderLeftWidth);
      const f = Math.min(1, w / Math.max(1, wl + wr), h / Math.max(1, wt + wb)); wt *= f; wr *= f; wb *= f; wl *= f;
      const xs = [0, sL, iw - sr, iw], ys = [0, st, ih - sb, ih], X = [0, wl, w - wr, w], Y = [0, wt, h - wb, h];
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
        if (i === 1 && j === 1 && !fill) continue;
        const sw = xs[i + 1] - xs[i], sh = ys[j + 1] - ys[j], dw = X[i + 1] - X[i], dh = Y[j + 1] - Y[j];
        if (sw > 0.5 && sh > 0.5 && dw > 0.5 && dh > 0.5) g.drawImage(im, xs[i], ys[j], sw, sh, X[i], Y[j], dw, dh);
      }
    }
  } else {
    const bw = parseFloat(cs.borderTopWidth);
    if (bw > 0.4 && cs.borderTopStyle !== 'none' && cs.borderTopColor !== 'rgba(0, 0, 0, 0)') { g.strokeStyle = cs.borderTopColor; g.lineWidth = bw; g.save(); g.translate(bw / 2, bw / 2); box(g, w - bw, h - bw, r - bw / 2); g.stroke(); g.restore(); }
  }
  if (e instanceof HTMLImageElement) { if (e.complete && e.naturalWidth) { g.save(); box(g, w, h, r); g.clip(); fit(g, e, e.naturalWidth, e.naturalHeight, w, h, cs.objectFit); g.restore(); } }
  else if (e instanceof HTMLCanvasElement) { if (e.width && e.height) try { fit(g, e, e.width, e.height, w, h, cs.objectFit); } catch { /* */ } }
}
function fit(g: CanvasRenderingContext2D, src: CanvasImageSource, iw: number, ih: number, w: number, h: number, mode: string) {
  if (mode === 'contain' || mode === 'cover') { const k = (mode === 'cover' ? Math.max : Math.min)(w / iw, h / ih); g.drawImage(src, (w - iw * k) / 2, (h - ih * k) / 2, iw * k, ih * k); }
  else g.drawImage(src, 0, 0, w, h);
}

const range = typeof document !== 'undefined' ? document.createRange() : null;
const SHADOW = /(rgba?\([^)]*\)|#[0-9a-f]+)\s+(-?[\d.]+)px\s+(-?[\d.]+)px(?:\s+([\d.]+)px)?/i;
function paintText(g: CanvasRenderingContext2D, n: Text, cs: CSSStyleDeclaration, k: number) {
  let t = n.textContent ?? '';
  if (!t.trim() || !range) return;
  range.selectNodeContents(n);
  const rs = range.getClientRects();
  if (!rs.length) return;
  if (cs.textTransform === 'uppercase') t = t.toUpperCase();
  g.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  g.fillStyle = cs.color;
  try { (g as unknown as { letterSpacing: string }).letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing; } catch { /* */ }
  const sh = cs.textShadow && cs.textShadow !== 'none' ? SHADOW.exec(cs.textShadow) : null;
  if (sh) { g.shadowColor = sh[1]; g.shadowOffsetX = +sh[2] * k; g.shadowOffsetY = +sh[3] * k; g.shadowBlur = (+(sh[4] ?? 0)) * k; }
  const m = g.measureText('Hg'), asc = m.fontBoundingBoxAscent ?? parseFloat(cs.fontSize) * 0.8, desc = m.fontBoundingBoxDescent ?? parseFloat(cs.fontSize) * 0.2;
  const words = t.trim().split(/\s+/);
  let wi = 0;
  for (let i = 0; i < rs.length && wi < words.length; i++) {
    const r = rs[i];
    let line = words[wi++];
    if (rs.length === 1) line = t.trim().replace(/\s+/g, ' ');
    else while (wi < words.length && g.measureText(line + ' ' + words[wi]).width <= r.width + 2) line += ' ' + words[wi++];
    const y = r.top + (r.height - (asc + desc)) / 2 + asc;
    g.fillText(line, r.left, y);
  }
  g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetX = 0; g.shadowOffsetY = 0;
}

/** a pseudo-element's box in its element's box (absolutely placed ones with art only) */
const pseudoCs = new WeakMap<Element, [CSSStyleDeclaration, CSSStyleDeclaration]>();
function pseudo(el: Element, which: '::before' | '::after') {
  let pair = pseudoCs.get(el);
  if (!pair) { pair = [getComputedStyle(el, '::before'), getComputedStyle(el, '::after')]; pseudoCs.set(el, pair); }
  const cs = pair[which === '::before' ? 0 : 1];
  if (cs.content === 'none' || cs.display === 'none' || cs.position !== 'absolute') return null;
  if (cs.backgroundImage === 'none' && (cs.backgroundColor === 'rgba(0, 0, 0, 0)' || !cs.backgroundColor)) return null;
  const x = parseFloat(cs.left), y = parseFloat(cs.top), w = parseFloat(cs.width), h = parseFloat(cs.height);
  if (!(w > 0.5 && h > 0.5) || isNaN(x) || isNaN(y)) return null;
  return { cs, x, y, w, h };
}
/**
 * Draw the interface (#ui) over the canvas: k canvas pixels per CSS pixel. It gives up after `budget` ms (a slow device
 * would rather lose a corner of the interface than stall): the old place's still is taken as a transition starts, so
 * it gets a short budget, the new place's while the screen is covered, so it gets a long one.
 */
function drawDom(g: CanvasRenderingContext2D, k: number, budget: number) {
  const ui = document.getElementById('ui');
  if (!ui) return;
  const t0 = performance.now();
  g.save(); g.scale(k, k);
  const walk = (el: Element, op: number) => {
    for (const c of el.children) {
      if (performance.now() - t0 > budget) return;
      const cs = getComputedStyle(c);
      if (cs.display === 'none') continue;
      const o = op * (parseFloat(cs.opacity) || 0);
      if (o < 0.02) continue;
      const vis = cs.visibility !== 'hidden';
      const r = c.getBoundingClientRect();
      if (vis && r.width > 0.5 && r.height > 0.5 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight) {
        const he = c as HTMLElement;
        let w = r.width, h = r.height, a = 0, sx = 1;
        const tf = cs.transform;
        if (tf && tf.startsWith('matrix(') && he.offsetWidth) {
          const m = tf.slice(7, -1).split(',').map(Number);
          a = Math.atan2(m[1], m[0]); sx = Math.sign(m[0] * m[3] - m[1] * m[2]) || 1;
          const ow = he.offsetWidth, oh = he.offsetHeight, ca = Math.abs(Math.cos(a)), sa = Math.abs(Math.sin(a));
          const s = r.width / Math.max(1, ow * ca + oh * sa);
          w = ow * s; h = oh * s;
        }
        g.save();
        g.globalAlpha = o;
        g.translate(r.left + r.width / 2, r.top + r.height / 2);
        if (a) g.rotate(a);
        if (sx < 0) g.scale(-1, 1);
        g.translate(-w / 2, -h / 2);
        if (cs.filter && cs.filter !== 'none') g.filter = cs.filter;
        // a positioned element's ::before / ::after art (the game's boards draw their wood this way)
        const pb = cs.position !== 'static' ? pseudo(c, '::before') : null, pa = cs.position !== 'static' ? pseudo(c, '::after') : null;
        if (pb) { g.save(); g.translate(pb.x, pb.y); paintBox(g, c, pb.cs, pb.w, pb.h); g.restore(); }
        paintBox(g, c, cs, w, h);
        if (pa) { g.save(); g.translate(pa.x, pa.y); paintBox(g, c, pa.cs, pa.w, pa.h); g.restore(); }
        g.restore();
      }
      // what overflows a clipping box (a rolling counter's digit strip, a scroller) stays inside it
      const ins = cs.clipPath.startsWith('inset(') ? cs.clipPath.slice(6, -1).split(/\s+/).map((v) => parseFloat(v) || 0) : null;
      const clip = !!ins || cs.overflowX !== 'visible' || cs.overflowY !== 'visible';
      if (clip) {
        const [t, rt, b, l] = ins ? [ins[0], ins[1] ?? ins[0], ins[2] ?? ins[0], ins[3] ?? ins[1] ?? ins[0]] : [0, 0, 0, 0];
        g.save(); g.beginPath(); g.rect(r.left + l, r.top + t, r.width - l - rt, r.height - t - b); g.clip();
      }
      if (vis) for (const n of c.childNodes) if (n.nodeType === 3) { g.save(); g.globalAlpha = o; paintText(g, n as Text, cs, k); g.restore(); }
      if (c.tagName !== 'IMG' && c.tagName !== 'CANVAS' && c.tagName.toLowerCase() !== 'svg') walk(c, o);
      if (clip) g.restore();
    }
  };
  walk(ui, 1);
  g.restore();
  if (import.meta.env.DEV) (window as unknown as { __domMs?: number }).__domMs = performance.now() - t0;
}
