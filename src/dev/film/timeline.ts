// [film21] The cut of "ฝันดี" (2:30), section by section, in step with the Thai script (deliverables/บทพูด_Script_v3.txt).
//   0:00 intro · 0:10 problem · 0:30 the app, function by function · 1:50 research · 2:00 how it helps
//   2:15 Prevention / Early Detection · 2:25 references and thanks
// Shots are plates (a still of the 3D world, filmed with a slow move) or phone shots (the app's real screens in a
// phone on a dark stage). Each shot names the transition that brings it in. TEXTS is the type, one phrase at a time.
import { text, rule, masked, screenPt, ctx, type PhonePose, type CamPose } from './film.ts';
import { cl, eio, eo, sm, W, BAR, PH } from './util.ts';

type V3 = [number, number, number];
export interface Plate {
  src: string; s0: number; s1: number; c0: [number, number]; c1: [number, number]; ease?: 'linear';
  blur?: (lt: number) => number; exp?: number; tint?: V3; sat?: number; lift?: V3; contrast?: number;
  glow?: (lt: number) => { x: number; y: number; r: number; col: V3 } | null;
  scrim?: V3;
  band?: (lt: number) => { x: number; w: number; a: number; k: number; col: V3 } | null;
}
export interface ScreenState { a: string; b?: string; mix?: number; mode?: number; rip?: [number, number, number]; bright?: number; hi?: [number, number, number, number] }
export interface PhoneShot {
  pose: (lt: number, k: number) => PhonePose; cam: (lt: number, k: number) => CamPose; screen: (lt: number) => ScreenState;
  warm?: number; dim?: number; motes?: number; bgPlate?: string; bgPlateK?: number; hide?: boolean;
  second?: (lt: number, k: number) => { pose: PhonePose; img: string };
}
export interface Shot {
  t0: number; t1: number; kind: 'plate' | 'phone'; tin?: { kind: string; d: number; dir?: number; edge?: number; hold?: boolean };
  plate?: Plate; phone?: PhoneShot; media?: string[];
}
export interface Tx { t0: number; t1: number; fin?: number; fout?: number; draw: (lt: number, a: number, d: number) => void }

const P = 'plates/';
const C = 'cap/s1/';
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** a screen: ours (cap/s1, 1.5x) or the deck's extra captures (p_*: cap/s2, 3x) */
const img = (n: string) => (n.startsWith('p_') ? 'cap/s2/' + n + '.jpg' : n.endsWith('_newclock') ? 'cap/s3/' + n + '.png' : C + n + '.jpg');

// ------------------------------------------------------------------ phone helpers
/** a phone standing in the frame at (x, y), turned ry, with a slow drift; the camera dollies from d0 to d1 */
function stand(o: { x: number; y?: number; ry0: number; ry1: number; rx?: number; rz?: number; rise?: number }) {
  return (lt: number, k: number): PhonePose => {
    const e = eio(k), r = o.rise ? eo(cl(lt / o.rise)) : 1;
    return { x: o.x, y: (o.y ?? 0) + Math.sin(lt * 0.7) * 0.006 - (1 - r) * 0.35, z: 0, rx: (o.rx ?? 0.03) + Math.sin(lt * 0.5) * 0.008, ry: lerp(o.ry0, o.ry1, e), rz: (o.rz ?? 0) + Math.sin(lt * 0.4) * 0.004 };
  };
}
/** camera: from (x0, y0, d0) looking at (tx0, ty0) to (x1, y1, d1) looking at (tx1, ty1) */
function dolly(a: { x: number; y: number; d: number; tx: number; ty: number; fov?: number }, b: { x: number; y: number; d: number; tx: number; ty: number }, ease = eio) {
  return (_lt: number, k: number): CamPose => {
    const e = ease(k);
    return { x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e), z: lerp(a.d, b.d, e), tx: lerp(a.tx, b.tx, e), ty: lerp(a.ty, b.ty, e), tz: 0, fov: a.fov ?? 30 };
  };
}
/** camera: the point (u, v) of the screen sits at fraction f of the frame's width, seen from distance d; it moves from a to b */
function frame(f: number, a: [number, number, number], b: [number, number, number], k0 = 0, k1 = 1) {
  return (_lt: number, k: number): CamPose => {
    const e = eio((k - k0) / (k1 - k0)), d = lerp(a[0], b[0], e), u = lerp(a[1], b[1], e), v = lerp(a[2], b[2], e);
    const X = (u - 0.5) * 0.4621, Y = (0.5 - v) * 1.0;
    const tx = X - (f - 0.5) * 2 * 0.5876 * d;
    return { x: tx + (f < 0.5 ? 0.05 : -0.05), y: Y + 0.03, z: d, tx, ty: Y, tz: 0, fov: 30 };
  };
}
/** the screen over time: [start time, image, how it arrives ('fade' | 'sheet' | 'scroll'), duration] */
function seq(list: [number, string, ('fade' | 'sheet' | 'scroll')?, number?][], taps: [number, number, number][] = [], extra?: (lt: number) => Partial<ScreenState>) {
  return (lt: number): ScreenState => {
    let i = 0;
    while (i + 1 < list.length && lt >= list[i + 1][0]) i++;
    const cur = list[i], prev = list[i - 1];
    let st: ScreenState = { a: img(cur[1]) };
    if (prev) {
      const d = cur[3] ?? 0.7, k = cl((lt - cur[0]) / d);
      if (k < 1) st = { a: img(prev[1]), b: img(cur[1]), mix: cur[2] === 'scroll' ? eio(k) : cur[2] === 'sheet' ? eo(k) : sm(k), mode: cur[2] === 'sheet' ? 1 : cur[2] === 'scroll' ? 2 : 0 };
    }
    for (const [t, u, v] of taps) { const k = (lt - t) / 0.75; if (k >= 0 && k < 1) st.rip = [u, v, k]; }
    return { ...st, ...(extra?.(lt) ?? {}) };
  };
}
const media = (...names: string[]) => names.map(img);

// ------------------------------------------------------------------ shots
const night = { tint: [0.42, 0.58, 1.25] as V3, sat: 0.55, exp: 0.34, contrast: 1.15 };
export const SHOTS: Shot[] = [
  // 0:00 intro: blue hour over the hollow oak, a slow push towards its warm windows
  { t0: 0, t1: 10, kind: 'plate', media: [P + 'title.png'],
    plate: { src: P + 'title.png', s0: 1.08, s1: 1.36, c0: [0.47, 0.52], c1: [0.4, 0.6], exp: 0.78, tint: [0.85, 0.92, 1.14], sat: 0.85, contrast: 1.08, scrim: [0.5, 0.3, 0.6] } },
  // 0:10 problem: one in the morning, a phone's cold glow on your owl's face; the buzzes flicker on it
  { t0: 10, t1: 17.4, kind: 'plate', tin: { kind: 'zoom', d: 1.2 }, media: [P + 'hook.png'],
    plate: { src: P + 'hook.png', s0: 1.12, s1: 1.36, c0: [0.5, 0.42], c1: [0.53, 0.36], ...night,
      glow: (lt) => { const buzz = [1.4, 3.2, 5.0].reduce((s, b) => s + Math.max(0, 1 - Math.abs(lt - b) / 0.35) * (0.6 + 0.4 * Math.sin((lt - b) * 60)), 0); return { x: 0.6, y: 0.68, r: 0.17, col: [0.05 + 0.05 * buzz, 0.12 + 0.1 * buzz, 0.34 + 0.22 * buzz] }; } } },
  // the glow melts into bokeh: 72.7 %
  { t0: 17.4, t1: 23.6, kind: 'plate', tin: { kind: 'rack', d: 1.6 }, media: [P + 'hook.png'],
    plate: { src: P + 'hook.png', s0: 1.4, s1: 1.48, c0: [0.54, 0.36], c1: [0.55, 0.35], ...night, exp: 0.3, blur: () => 5.2,
      glow: () => ({ x: 0.6, y: 0.68, r: 0.2, col: [0.05, 0.12, 0.3] }) } },
  // the grey morning after: worn out and grumpy
  { t0: 23.6, t1: 30, kind: 'plate', tin: { kind: 'leak', d: 1.4 }, media: [P + 'tiredam.png'],
    plate: { src: P + 'tiredam.png', s0: 1.08, s1: 1.22, c0: [0.5, 0.45], c1: [0.5, 0.4], exp: 0.8, sat: 0.32, tint: [0.9, 0.97, 1.1], contrast: 1.02, lift: [0.008, 0.01, 0.014], scrim: [-0.42, 0.25, 0.55] } },

  // 0:30 the app: ฝันดี, a sleep game on your phone (the home screen at bedtime)
  { t0: 30, t1: 37, kind: 'phone', tin: { kind: 'wipe', d: 1.3 }, media: media('p_home'),
    phone: { pose: stand({ x: 0, ry0: -0.42, ry1: -0.22, rise: 2.2 }), cam: frame(0.33, [2.6, 0.5, 0.5], [2.2, 0.5, 0.5]), screen: seq([[0, 'p_home']]), warm: 0.7 } },
  // step 1: set bedtime and wake time (tonight's plan on the bedside table)
  { t0: 37, t1: 45, kind: 'phone', tin: { kind: 'glide', d: 1.2 }, media: media('plan_newclock'),
    phone: { pose: stand({ x: 0, ry0: 0.3, ry1: 0.12 }), cam: frame(0.32, [2.25, 0.5, 0.5], [1.3, 0.47, 0.54]), screen: seq([[0, 'plan_newclock']], [[5.2, 0.45, 0.54]]) } },
  // step 2: a relaxing routine and sleep sounds (the wind-down card, then the sounds)
  { t0: 45, t1: 52, kind: 'phone', tin: { kind: 'rack', d: 1.4 }, media: media('p_sleep2'),
    phone: { pose: stand({ x: 0, ry0: -0.3, ry1: -0.14 }), cam: frame(0.68, [1.2, 0.5, 0.22], [1.15, 0.5, 0.56], 0.25, 0.85),
      screen: seq([[0, 'p_sleep2']], [[1.0, 0.19, 0.175], [4.9, 0.39, 0.57]]) } },
  // step 3: Go to sleep: busy apps sleep until the wake-up time
  { t0: 52, t1: 59, kind: 'phone', tin: { kind: 'zoom', d: 1.2 }, media: media('p_tray', 'p_locksheet'),
    phone: { pose: stand({ x: 0, ry0: 0.26, ry1: 0.1 }), cam: frame(0.32, [1.2, 0.5, 0.86], [2.35, 0.5, 0.5], 0.3, 1),
      screen: seq([[0, 'p_tray'], [1.9, 'p_locksheet', 'sheet', 0.9]], [[0.8, 0.5, 0.925]]), warm: 0.35 } },
  // function 1: sleep tracking with the microphone (the mic card, then what it heard)
  { t0: 59, t1: 66, kind: 'phone', tin: { kind: 'dissolve', d: 1.2 }, media: media('p_tray', 'p_report'),
    phone: { pose: stand({ x: 0, ry0: -0.3, ry1: -0.16 }), cam: frame(0.68, [1.25, 0.5, 0.76], [1.75, 0.5, 0.62], 0.55, 1),
      screen: seq([[0, 'p_tray'], [3.4, 'p_report', 'fade', 1.1]]), warm: 0.3, dim: 0.9 } },
  // function 2: the light-sleep alarm (it rings in light sleep, up to 30 minutes early)
  { t0: 66, t1: 73, kind: 'phone', tin: { kind: 'glide', d: 1.2, dir: -1 }, media: media('alarm_ring_newclock'),
    phone: { pose: stand({ x: 0, ry0: 0.3, ry1: 0.14 }), cam: frame(0.32, [2.35, 0.5, 0.5], [1.55, 0.5, 0.42]), screen: seq([[0, 'alarm_ring_newclock']]), warm: 0.7 } },
  // function 3: breathing with your owl (the rhythms)
  { t0: 73, t1: 80, kind: 'phone', tin: { kind: 'leak', d: 1.4 }, media: media('breathe_pick'),
    phone: { pose: stand({ x: 0, ry0: -0.28, ry1: -0.1 }), cam: frame(0.68, [2.4, 0.5, 0.5], [1.65, 0.5, 0.3]),
      screen: seq([[0, 'breathe_pick']], [[2.6, 0.5, 0.33]]), warm: 0.5 } },
  // function 4: social media blocked at bedtime (the Bedtime Blocker)
  { t0: 80, t1: 87, kind: 'phone', tin: { kind: 'wipe', d: 1.3, dir: -1 }, media: media('p_settings'),
    phone: { pose: stand({ x: 0, ry0: 0.3, ry1: 0.14 }), cam: frame(0.32, [2.4, 0.5, 0.5], [1.65, 0.5, 0.62]), screen: seq([[0, 'p_settings']], [[3.2, 0.5, 0.36]]), warm: 0.35 } },
  // the morning report: last night's sleep score
  { t0: 87, t1: 94, kind: 'phone', tin: { kind: 'zoom', d: 1.2 }, media: media('p_report'),
    phone: { pose: stand({ x: 0, ry0: -0.3, ry1: -0.14 }), cam: frame(0.68, [2.4, 0.5, 0.5], [1.6, 0.42, 0.45]),
      screen: seq([[0, 'p_report']]), warm: 0.85 } },
  // the weekly sleep diary
  { t0: 94, t1: 101, kind: 'phone', tin: { kind: 'glide', d: 1.2 }, media: media('book2', 'book3'),
    phone: { pose: stand({ x: 0, ry0: 0.3, ry1: 0.14 }), cam: frame(0.32, [2.4, 0.5, 0.5], [2.05, 0.5, 0.45]),
      screen: seq([[0, 'book2'], [3.4, 'book3', 'fade', 0.9]], [[2.9, 0.555, 0.925]]), warm: 0.6 } },
  // the reasons to come back: quests, presents every morning, the beaver's shop, the wardrobe, the globe
  { t0: 101, t1: 110, kind: 'phone', tin: { kind: 'rack', d: 1.4 }, media: media('quests', 'p_haul', 'shop', 'wardrobe', 'map'),
    phone: { pose: stand({ x: 0, ry0: -0.3, ry1: -0.06 }), cam: frame(0.68, [2.35, 0.5, 0.5], [2.15, 0.5, 0.5]),
      screen: seq([[0, 'quests'], [1.8, 'p_haul', 'sheet', 0.7], [3.6, 'shop', 'sheet', 0.7], [5.4, 'wardrobe', 'sheet', 0.7], [7.2, 'map', 'sheet', 0.7]]), warm: 0.65 } },

  // 1:50 research: CBT-I + Gamification, two phones joined by a gold +
  { t0: 110, t1: 120, kind: 'phone', tin: { kind: 'dissolve', d: 1.4 }, media: media('p_sleep2', 'quests'),
    phone: { pose: (lt) => ({ x: -0.62, y: 0.06 + Math.sin(lt * 0.6) * 0.005, z: 0, rx: 0.02, ry: 0.32 - lt * 0.008, rz: 0 }), cam: dolly({ x: 0, y: 0, d: 3.5, tx: 0, ty: 0 }, { x: 0, y: 0, d: 3.2, tx: 0, ty: 0 }),
      screen: seq([[0, 'p_sleep2']]), warm: 0.45,
      second: (lt) => ({ pose: { x: 0.62, y: 0.06 + Math.sin(lt * 0.6 + 1) * 0.005, z: 0, rx: 0.02, ry: -0.32 + lt * 0.008, rz: 0 }, img: C + 'quests.jpg' }) } },
  // 2:00 how it helps: sleeping on time and longer, moonlight sweeping across the room
  { t0: 120, t1: 135, kind: 'plate', tin: { kind: 'leak', d: 1.4 }, media: [P + 'asleep.png'],
    plate: { src: P + 'asleep.png', s0: 1.1, s1: 1.3, c0: [0.5, 0.5], c1: [0.5, 0.46], ease: 'linear', ...night, exp: 0.4, scrim: [-0.45, 0.3, 0.45],
      blur: (lt) => (lt > 5.4 ? 3.2 * sm((lt - 5.4) / 1.4) : 0),
      band: (lt) => ({ x: -0.2 + (lt / 15) * 1.5, w: 0.16, a: 0.5, k: 0.35, col: [0.32, 0.42, 0.75] }) } },
  // 2:15 Prevention: sunrise over the oak
  { t0: 135, t1: 145, kind: 'plate', tin: { kind: 'zoom', d: 1.3 }, media: [P + 'dawn.png'],
    plate: { src: P + 'dawn.png', s0: 1.06, s1: 1.2, c0: [0.5, 0.5], c1: [0.47, 0.55], exp: 0.95, tint: [1.08, 1.0, 0.9], sat: 1.0, contrast: 1.04, scrim: [0.5, 0.34, 0.82],
      glow: () => ({ x: 0.92, y: 0.86, r: 0.35, col: [0.22, 0.13, 0.05] }) } },
  // Early Detection: the weekly diary slides in beside it, one restless night glowing amber
  { t0: 140.4, t1: 145, kind: 'phone', tin: { kind: 'split', d: 1.4, edge: 0.5, hold: true }, media: media('book'),
    phone: { pose: stand({ x: 0, ry0: -0.12, ry1: -0.04 }), cam: frame(0.74, [3.0, 0.5, 0.5], [2.8, 0.5, 0.5]),
      screen: seq([[0, 'book']], [], (lt) => ({ hi: [0.59, 0.75, 0.05, sm((lt - 1.6) / 0.8) * (0.8 + 0.2 * Math.sin(lt * 2.4))] })), warm: 0.4 } },
  // 2:25 the end card
  { t0: 145, t1: 150, kind: 'phone', tin: { kind: 'cut', d: 0.01 }, media: media('home'),
    phone: { hide: true, pose: stand({ x: 0, ry0: 0, ry1: 0 }), cam: frame(0.5, [2.4, 0.5, 0.5], [2.3, 0.5, 0.5]), screen: seq([[0, 'home']]), warm: 0.35, motes: 0.6 } },
];

// ------------------------------------------------------------------ type
const TH = (s: string, x: number, y: number, size: number, color = 'ivory', align: CanvasTextAlign = 'left', glow = 0) => text(s, x, y, { size, font: 'thai', color, align, glow });
const LA = (s: string, x: number, y: number, size: number, color = 'gold', align: CanvasTextAlign = 'left', track = 0, glow = 0) => text(s, x, y, { size, font: 'latin', color, align, track, glow });
const Y0 = BAR, YC = BAR + PH / 2;

/** a label in the negative space: a small kicker, a gold rule, the phrase (and an optional second line) */
function label(t0: number, t1: number, o: { x: number; y: number; kicker?: string; text: string; sub?: string; size?: number; align?: CanvasTextAlign; latin?: boolean }): Tx {
  return {
    t0, t1, fin: 1.0, fout: 0.7,
    draw: (lt) => {
      const al = o.align ?? 'left', sz = o.size ?? 64;
      const rx = al === 'right' ? o.x - 220 : o.x;
      if (o.kicker) masked(lt / 0.9, rx, rx + 300, () => TH(o.kicker!, o.x, o.y - sz - 26, 28, 'gold', al));
      rule(rx, o.y - sz - 6, 220, (lt - 0.15) / 0.9, 0.9);
      masked((lt - 0.3) / 1.1, al === 'right' ? o.x - 900 : o.x, al === 'right' ? o.x : o.x + 900, () => (o.latin ? LA(o.text, o.x, o.y + 10, sz, 'gold', al, 1, 18) : TH(o.text, o.x, o.y + 10, sz, 'ivory', al, 10)));
      if (o.sub) masked((lt - 0.7) / 1.1, al === 'right' ? o.x - 900 : o.x, al === 'right' ? o.x : o.x + 900, () => TH(o.sub!, o.x, o.y + 10 + sz * 0.95, Math.round(sz * 0.56), 'dim', al));
    },
  };
}
/** a callout: a soft gold dot on the screen and a fine line out to the label */
function callout(t0: number, t1: number, u: number, v: number, lx: number, ly: number): Tx {
  return {
    t0, t1, fin: 0.6, fout: 0.6,
    draw: (lt) => {
      const [px, py] = screenPt(u, v);
      const c = ctx();
      const k = eo((lt - 0.2) / 0.9);
      c.save();
      c.strokeStyle = 'rgba(226,192,128,0.9)'; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(px, py); c.lineTo(px + (lx - px) * k, py + (ly - py) * k); c.stroke();
      const pr = 1 + 0.25 * Math.sin(lt * 3);
      c.fillStyle = 'rgba(246,231,189,0.95)'; c.beginPath(); c.arc(px, py, 4.5, 0, 7); c.fill();
      c.strokeStyle = 'rgba(226,192,128,0.6)'; c.lineWidth = 1.2; c.beginPath(); c.arc(px, py, 11 * pr, 0, 7); c.stroke();
      c.restore();
    },
  };
}
const LX = 1130, RX = 790; // label columns: phone on the left -> labels right of centre, and the reverse

export const TEXTS: Tx[] = [
  // intro
  { t0: 2.4, t1: 9.4, fin: 1.6, fout: 1.0, draw: (lt) => {
    masked(lt / 2.0, 150, 700, () => TH('ฝันดี', 160, YC + 30, 168, 'gold', 'left', 30));
    rule(166, YC + 78, 320, (lt - 1.0) / 1.4, 0.85);
  } },
  { t0: 5.0, t1: 9.4, fin: 1.2, fout: 1.0, draw: (lt) => {
    masked(lt / 1.6, 150, 900, () => TH('เกมที่ช่วยวัยรุ่นสร้างนิสัยการนอนที่ดี', 168, YC + 150, 42, 'ivory', 'left', 8));
    masked((lt - 0.5) / 1.6, 150, 900, () => TH('เพื่อสุขภาพจิตที่ดีขึ้น', 168, YC + 206, 42, 'ivory', 'left', 8));
  } },
  // the authors
  { t0: 6.4, t1: 9.4, fin: 1.0, fout: 1.0, draw: (lt) => {
    masked(lt / 1.2, 150, 700, () => TH('จัดทำโดย', 168, YC + 276, 24, 'gold'));
    masked((lt - 0.3) / 1.3, 150, 900, () => TH('ด.ช. ดรากร (ปักกิ่ง) ม.3', 168, YC + 316, 28, 'ivory'));
    masked((lt - 0.5) / 1.3, 150, 900, () => TH('ด.ช. ปิยปราชญ์ (กังฟู) ม.3', 168, YC + 352, 28, 'ivory'));
  } },
  // problem
  { t0: 10.9, t1: 16.8, draw: (lt) => {
    masked(lt / 1.2, 140, 600, () => TH('ตีหนึ่ง', 150, YC - 70, 34, 'gold'));
    rule(150, YC - 44, 200, (lt - 0.2) / 1.0, 0.9);
    masked((lt - 0.3) / 1.3, 140, 700, () => LA('01:00', 146, YC + 70, 112, 'ivory', 'left', 2, 16));
    masked((lt - 1.4) / 1.3, 140, 900, () => TH('วัยรุ่นนอนไม่พอ จากหน้าจอก่อนนอน', 150, YC + 140, 38, 'dim'));
  } },
  { t0: 18.0, t1: 23.2, fin: 1.2, draw: (lt) => {
    masked(lt / 1.6, 640, 1280, () => LA('72.7%', W / 2, YC + 40, 190, 'gold', 'center', 0, 30));
    rule(W / 2 - 170, YC + 92, 340, (lt - 0.6) / 1.2, 0.85);
    masked((lt - 0.9) / 1.4, 500, 1420, () => TH('ของนักเรียนมัธยมปลาย นอนน้อยกว่าที่แนะนำ', W / 2, YC + 158, 46, 'ivory', 'center'));
    masked((lt - 1.6) / 1.4, 600, 1320, () => LA('Wheaton et al. (2018), MMWR', W / 2, YC + 216, 22, 'rgba(243,236,223,0.55)', 'center', 1));
  } },
  { t0: 25.0, t1: 29.6, draw: (lt) => {
    masked(lt / 1.2, 1100, 1800, () => TH('ตื่นมา', 1180, YC - 40, 32, 'gold'));
    rule(1180, YC - 14, 220, (lt - 0.2) / 1.0, 0.9);
    masked((lt - 0.4) / 1.4, 1100, 1850, () => TH('อ่อนเพลีย · หงุดหงิด', 1180, YC + 62, 60, 'ivory', 'left', 10));
  } },
  // the app
  label(31.6, 36.6, { x: 1060, y: YC - 10, kicker: 'นวัตกรรม', text: 'ฝันดี', size: 120, sub: 'เกมติดตามการนอนบนมือถือ' }),
  label(38.0, 44.6, { x: LX, y: YC - 20, kicker: 'วิธีใช้ · ขั้นที่ 1', text: 'ตั้งเวลาเข้านอน', sub: 'และเวลาตื่นของทุกวัน' }),
  callout(41.6, 44.6, 0.45, 0.54, LX - 30, YC + 40),
  label(46.0, 51.6, { x: RX, y: YC - 20, kicker: 'วิธีใช้ · ขั้นที่ 2', text: 'กิจกรรมผ่อนคลาย', sub: 'และเสียงช่วยให้หลับ', align: 'right' }),
  label(53.0, 58.6, { x: LX, y: YC - 20, kicker: 'วิธีใช้ · ขั้นที่ 3', text: 'Go to sleep', latin: true, sub: 'ล็อกมือถือไว้จนถึงเวลาตื่น' }),
  callout(53.2, 54.8, 0.5, 0.925, LX - 30, YC + 40),
  label(60.0, 65.6, { x: RX, y: YC - 20, kicker: 'ฟังก์ชันที่ 1', text: 'ติดตามการนอน', sub: 'ด้วยไมโครโฟน · วิเคราะห์บนเครื่อง', align: 'right' }),
  callout(60.6, 62.9, 0.5, 0.72, RX + 40, YC + 40),
  label(67.0, 72.6, { x: LX + 40, y: YC - 20, kicker: 'ฟังก์ชันที่ 2', text: 'นาฬิกาปลุก', sub: 'ปลุกในช่วงหลับตื้น เร็วขึ้นได้ถึง 30 นาที' }),
  label(74.0, 79.6, { x: RX, y: YC - 20, kicker: 'ฟังก์ชันที่ 3', text: 'ฝึกหายใจ', sub: 'หายใจช้า ๆ ไปพร้อมนกฮูกของคุณ', align: 'right' }),
  label(81.0, 86.6, { x: LX, y: YC - 20, kicker: 'ฟังก์ชันที่ 4', text: 'บล็อกโซเชียล', sub: 'ในช่วงเวลาเข้านอน' }),
  callout(82.4, 85.6, 0.5, 0.72, LX - 30, YC + 40),
  label(88.0, 93.6, { x: RX, y: YC - 20, kicker: 'ตอนเช้า', text: 'คะแนนการนอน', sub: 'คะแนน 0–100 ของเมื่อคืน', align: 'right' }),
  callout(88.6, 92.6, 0.25, 0.41, RX + 40, YC + 40),
  label(95.0, 100.6, { x: LX, y: YC - 20, kicker: 'สมุดบันทึกการนอน', text: 'สถิติรายสัปดาห์', sub: 'เห็นแนวโน้มการนอนของตัวเอง' }),
  label(101.8, 109.6, { x: RX, y: YC - 20, kicker: 'แรงจูงใจ', text: 'ภารกิจ · รางวัล', sub: 'ร้านค้า · แต่งตัว · เดินทางรอบโลก', align: 'right' }),
  // research
  { t0: 111.0, t1: 119.4, fin: 1.2, draw: (lt) => {
    const yl = BAR + PH - 120;
    masked(lt / 1.4, 300, 900, () => LA('CBT-I', 560, yl, 64, 'gold', 'center', 1, 16));
    masked((lt - 0.6) / 1.4, 260, 900, () => TH('นอนเป็นเวลา · ผ่อนคลาย · ไม่ใช้จอบนเตียง', 560, yl + 50, 28, 'dim', 'center'));
    masked((lt - 1.8) / 1.4, 1000, 1700, () => LA('Gamification', 1360, yl, 64, 'gold', 'center', 1, 16));
    masked((lt - 2.4) / 1.4, 1000, 1700, () => TH('ภารกิจ · รางวัล · สตรีค', 1360, yl + 50, 28, 'dim', 'center'));
    const k = sm((lt - 1.2) / 1.2);
    if (k > 0) { const c = ctx(); c.save(); c.globalAlpha *= k; rule(W / 2 - 34, YC, 68, 1, 1); rule(W / 2, YC - 34, 68, 1, 1, true); c.restore(); }
    masked((lt - 3.2) / 1.4, 700, 1220, () => TH('หลักการวิจัยที่เกี่ยวข้อง', W / 2, Y0 + 92, 30, 'gold', 'center'));
  } },
  // how it helps: nightly bars, 65, the three words easing away
  { t0: 121.0, t1: 126.6, draw: (lt) => {
    const c = ctx();
    const hrs = [5.6, 6.1, 6.6, 7.0, 7.4, 7.8, 8.1];
    const x0 = 1180, yb = YC + 150, bw = 34, gap = 30;
    for (let i = 0; i < hrs.length; i++) {
      const k = eo((lt - 0.3 - i * 0.32) / 1.1);
      const hgt = (hrs[i] - 4) * 70 * k;
      const gr = c.createLinearGradient(0, yb - hgt, 0, yb);
      gr.addColorStop(0, 'rgba(246,231,189,0.95)'); gr.addColorStop(1, 'rgba(185,141,76,0.55)');
      c.fillStyle = gr; c.fillRect(x0 + i * (bw + gap), yb - hgt, bw, hgt);
    }
    rule(x0 - 20, yb + 14, hrs.length * (bw + gap) + 10, lt / 1.2, 0.7);
    masked((lt - 0.4) / 1.4, x0 - 20, x0 + 600, () => TH('เข้านอนเป็นเวลา · นอนนานขึ้น', x0 - 10, yb + 66, 36, 'ivory'));
  } },
  { t0: 127.0, t1: 134.6, draw: (lt) => {
    masked(lt / 1.4, 1100, 1700, () => LA('65', 1400, YC - 30, 190, 'gold', 'center', 0, 30));
    rule(1290, YC + 10, 220, (lt - 0.5) / 1.2, 0.85);
    masked((lt - 0.7) / 1.3, 1100, 1700, () => TH('งานวิจัยแบบทดลอง', 1400, YC + 66, 42, 'ivory', 'center'));
    const words = ['ความเครียด', 'ความวิตกกังวล', 'อาการซึมเศร้า'];
    words.forEach((wd, i) => {
      const s = 2.4 + i * 1.3, k = lt - s;
      if (k < 0) return;
      const a = Math.min(sm(k / 0.8), 1 - sm((k - 1.6) / 1.4));
      const y = YC + 140 + i * 0 + eo(k / 3) * 34;
      const c = ctx(); c.save(); c.globalAlpha *= a;
      TH(wd, 1400 + (i - 1) * 250, y, 34, 'dim', 'center');
      c.restore();
    });
    masked((lt - 2.0) / 1.2, 1150, 1650, () => TH('ลดลง', 1400, YC + 230, 30, 'gold', 'center'));
  } },
  // Prevention / Early Detection
  { t0: 136.2, t1: 144.6, draw: (lt) => {
    masked(lt / 1.4, 120, 700, () => LA('Prevention', 150, YC + 170, 64, 'gold', 'left', 1, 16));
    rule(150, YC + 194, 240, (lt - 0.3) / 1.1, 0.9);
    masked((lt - 0.6) / 1.4, 120, 900, () => TH('สร้างนิสัยการนอนที่ดี ก่อนเกิดปัญหา', 150, YC + 248, 36, 'ivory'));
  } },
  { t0: 142.0, t1: 144.6, fin: 0.8, draw: (lt) => {
    masked(lt / 1.2, 1100, 1780, () => LA('Early Detection', 1440, Y0 + PH - 78, 46, 'gold', 'center', 1, 14));
    masked((lt - 0.4) / 1.2, 1060, 1820, () => TH('คะแนนรายสัปดาห์ เห็นสัญญาณเตือนได้เร็ว', 1440, Y0 + PH - 34, 28, 'ivory', 'center'));
  } },
  // the end card
  { t0: 145.4, t1: 150, fin: 1.0, fout: 0.8, draw: (lt) => {
    const c = ctx();
    masked(lt / 1.4, 640, 1280, () => TH('ฝันดี', W / 2, Y0 + 180, 104, 'gold', 'center', 24));
    masked((lt - 0.4) / 1.4, 640, 1280, () => TH('ขอบคุณครับ', W / 2, Y0 + 252, 40, 'ivory', 'center'));
    rule(W / 2 - 150, Y0 + 288, 300, (lt - 0.6) / 1.0, 0.8);
    masked((lt - 0.6) / 1.2, 560, 1360, () => TH('จัดทำโดย', W / 2, Y0 + 330, 22, 'gold', 'center'));
    masked((lt - 0.8) / 1.2, 400, 1520, () => TH('ด.ช. ดรากร (ปักกิ่ง) ม.3   ·   ด.ช. ปิยปราชญ์ (กังฟู) ม.3', W / 2, Y0 + 368, 28, 'ivory', 'center'));
    const refs = [
      'Scott, A. J., et al. (2021). Improving sleep quality leads to better mental health: A meta-analysis of RCTs. Sleep Medicine Reviews, 60, 101556.',
      'Trauer, J. M., et al. (2015). Cognitive behavioral therapy for chronic insomnia: A systematic review and meta-analysis. Annals of Internal Medicine, 163(3), 191-204.',
      'Deterding, S., et al. (2011). From game design elements to gamefulness: Defining "gamification". Proceedings of MindTrek \'11, 9-15.',
      'Wheaton, A. G., et al. (2018). Short sleep duration among middle school and high school students, United States, 2015. MMWR, 67(3), 85-90.',
      'World Health Organization. (2022). World mental health report: Transforming mental health for all.',
    ];
    c.save(); c.globalAlpha *= sm((lt - 0.8) / 1.0);
    TH('แหล่งอ้างอิง', W / 2, Y0 + 446, 22, 'gold', 'center');
    refs.forEach((r, i) => text(r, W / 2, Y0 + 488 + i * 32, { size: 19, font: 'latin4', color: 'rgba(243,236,223,0.78)', align: 'center' }));
    c.restore();
  } },
];

// ------------------------------------------------------------------ sound cues: [time, sprite clip, volume]
export const SFX: [number, string, number][] = [
  [2.2, 'owl_tawny_1', 0.12],
  ...[10.6, 11.6, 12.6, 13.6, 14.6, 15.6, 16.6].map((t, i): [number, string, number] => [t, i % 2 ? 'clock_tick_2' : 'clock_tick_1', 0.22]),
  [11.4, 'buzz', 0.32], [13.2, 'buzz', 0.32], [15.0, 'buzz', 0.32],
  [17.0, 'whoosh_soft_1', 0.12],
  [24.6, 'bird_chirp_2', 0.12],
  [29.6, 'whoosh_cloth_1', 0.1],
  [36.6, 'whoosh_soft_2', 0.1],
  [42.6, 'ui_tap_1', 0.22],
  [46.2, 'match_strike', 0.12], [52.9, 'ui_tap_1', 0.22], [53.4, 'chime_sweep_1', 0.12],
  [56.0, 'ui_toggle', 0.18],
  [66.8, 'clock_chime', 0.14],
  [73.8, 'breath_in', 0.22], [76.4, 'breath_out', 0.22], [78.6, 'breath_in', 0.16],
  [81.4, 'tick_brass_1', 0.2],
  [87.6, 'bird_song_1', 0.14], [90.3, 'reward_unlock', 0.1],
  [96.4, 'page_turn_1', 0.2],
  [103.2, 'paper_flip_1', 0.12], [105.4, 'paper_flip_2', 0.12], [107.6, 'globe_spin_1', 0.12],
  [127.2, 'star_shimmer_2', 0.08],
  [135.6, 'bird_thrush_1', 0.13], [138.6, 'bird_song_2', 0.1],
];
