// [globe26] The place's clock: a brass pocket watch, open-faced, showing the time there now. The case (bow, crown,
// a polished band and a milled bezel round a domed enamel dial: cream by day, midnight blue by night) is painted
// once by the realistic material kit (src/ui/real/paint.ts: lit heights, brass, enamel, a cast shadow and the ink
// outline every object in the game wears) and cached; the printing on the dial, the hands and the glass are a crisp
// SVG over it, so they stay sharp at any size and move live: Breguet hands in blued steel (gilt at night), a
// small seconds dial at six that ticks, the place's name printed under twelve, and a crystal that catches the light.
// [globe] OWNED BY THE GLOBE BUILDER.
import { useEffect, useState } from 'preact/hooks';
import { tzOffsetMinutes } from '../../game/postcards.ts';
import { globeClock } from '../../world/globe/stage.ts';
import { BRASS_OLD, GOLD, Real, cached, circle, clamp, deviceK, enamel, hex, metal, pillow, ring, rim, box, bevel, segment, dome } from '../real/paint.ts';
import { aroundCircle } from '../real/orn.ts';

/** the art's frame: the case is D across, with T above it for the bow and crown, and M of margin for the shadow */
const D = 100, T = 15, M = 6;

/** the watch case and its blank dial (fixed art, D x D+T units plus an M margin) */
function caseArt(night: boolean): string {
  return cached(`watch26:${night ? 'n' : 'd'}`, () => {
    const r = new Real(D, D + T, deviceK(3), M);
    const cx = D / 2, cy = T + D / 2, R = D / 2;
    const brass = metal(BRASS_OLD, { polish: 0.72 }), gilt = metal(GOLD, { polish: 0.88 });
    // the bow: a round wire ring through the pendant
    r.part(ring(cx, 6.2, 3.6, 6.6), (x, y) => 1.2 + 1.6 * Math.sqrt(clamp(1 - ((Math.hypot(x - cx, y - 6.2) - 5.1) / 1.5) ** 2)), gilt, { line: 0.8 });
    // the pendant and the knurled crown
    r.part(box(cx - 3, 10, 6, 9, 1.2), bevel(2.4, 1.4, 1), brass, { line: 0.8 });
    r.part(box(cx - 5.4, 9.4, 10.8, 5.6, 2), bevel(2.8, 1.6, 1.6), gilt, { line: 0.8 });
    for (let i = -4; i <= 4; i++) r.part(segment(cx + i * 1.12, 9.9, cx + i * 1.12, 14.4, 0.3), -0.7, gilt, { add: true });
    // the case band: a rounded edge
    r.part(circle(cx, cy, R), (_x, _y, ins) => 1.5 + 4.2 * Math.sqrt(clamp(ins / 5.5)), brass, { line: true });
    // the bezel: a polished, raised ring with a milled outer edge
    r.part(ring(cx, cy, R * 0.79, R - 2.2), rim(3.2, R * 0.21 - 2.2, 4.6), gilt, { line: 0.7 });
    aroundCircle(cx, cy, R - 3.1, 72, (x, y) => r.part(circle(x, y, 0.62), dome(x, y, 0.62, 0.62, 0.7, 6.6), gilt));
    // the enamel dial, gently domed, and the small seconds dial sunk into it
    const dial = enamel(night ? hex('#1a2350') : hex('#f4ecd2'), { gloss: 0.6 });
    r.part(circle(cx, cy, R * 0.79), pillow(1.2, R * 0.35, 3.2), dial, { line: 0.8 });
    r.part(circle(cx, cy + R * 0.38, R * 0.17), (x, y) => -0.5 + 0 * x * y, dial, { add: true });
    return r.url({ shadow: { dy: 3, blur: 5, a: 0.5 }, contact: { dy: 1, blur: 1.5, a: 0.4 } });
  });
}

const rad = (deg: number) => (deg * Math.PI) / 180;
const at = (cx: number, cy: number, r: number, deg: number) => [cx + Math.sin(rad(deg)) * r, cy - Math.cos(rad(deg)) * r] as const;

/** Breguet ("pomme") hand pointing up from (cx, cy): a fine shaft, a hollow moon near the tip, a lance point. */
function breguet(cx: number, cy: number, len: number, moonAt: number, moonR: number, w: number): string {
  const y = (v: number) => cy - v, tail = len * 0.16;
  const mo = moonAt, tipBase = mo + moonR * 0.9;
  return [
    `M${cx - w * 0.5} ${y(-tail)} L${cx + w * 0.5} ${y(-tail)} L${cx + w * 0.42} ${y(mo - moonR * 0.9)} L${cx - w * 0.42} ${y(mo - moonR * 0.9)} Z`,
    // the moon: a ring (even-odd)
    `M${cx + moonR} ${y(mo)} A${moonR} ${moonR} 0 1 0 ${cx - moonR} ${y(mo)} A${moonR} ${moonR} 0 1 0 ${cx + moonR} ${y(mo)} Z`,
    `M${cx + moonR * 0.55} ${y(mo)} A${moonR * 0.55} ${moonR * 0.55} 0 1 1 ${cx - moonR * 0.55} ${y(mo)} A${moonR * 0.55} ${moonR * 0.55} 0 1 1 ${cx + moonR * 0.55} ${y(mo)} Z`,
    `M${cx - w * 0.55} ${y(tipBase)} L${cx} ${y(len)} L${cx + w * 0.55} ${y(tipBase)} Z`,
  ].join(' ');
}

/** The local time at a place, ticking (milliseconds; follows the globe's preview clock in the dev pages). */
export function usePlaceTime(tz: string): { ms: number; h: number; m: number; s: number } {
  const [now, setNow] = useState(() => Date.now() + globeClock.offset);
  useEffect(() => { const t = setInterval(() => setNow(Date.now() + globeClock.offset), 1000); return () => clearInterval(t); }, []);
  const local = now + tzOffsetMinutes(tz, now) * 60000;
  const d = new Date(local);
  return { ms: now, h: d.getUTCHours(), m: d.getUTCMinutes(), s: d.getUTCSeconds() };
}

/** A brass pocket watch at `size` CSS px across the case, showing the time at `tz`. */
export function PocketWatch(p: { tz: string; night: boolean; label?: string; size?: number; class?: string }) {
  const t = usePlaceTime(p.tz);
  // the seconds hand counts on from where it started, so it never sweeps backwards at the top of the minute
  const [s0] = useState(() => ({ at: t.ms, s: t.s }));
  const secs = s0.s + Math.round((t.ms - s0.at) / 1000);
  const size = p.size ?? 120, k = size / D;
  const W = D + 2 * M, H = D + T + 2 * M;
  const cx = M + D / 2, cy = M + T + D / 2, R = D / 2;
  const night = p.night;
  const ink = night ? '#f0dca6' : '#2a1d14', hand = night ? '#ecc864' : '#1c2c66', red = night ? '#f08a6a' : '#a8262c';
  const hourDeg = ((t.h % 12) + t.m / 60) * 30, minDeg = (t.m + t.s / 60) * 6;
  const sub = { x: cx, y: cy + R * 0.38, r: R * 0.17 };
  const label = (p.label ?? '').toUpperCase().slice(0, 14);
  const gid = `w${night ? 'n' : 'd'}`;
  return (
    <span class={'pw' + (night ? ' night' : '') + (p.class ? ' ' + p.class : '')} style={{ width: `${W * k}px`, height: `${H * k}px` }} aria-hidden="true">
      <img src={caseArt(night)} alt="" draggable={false} />
      <svg viewBox={`0 0 ${W} ${H}`} width={W * k} height={H * k}>
        <defs>
          <radialGradient id={`${gid}g`} cx="0.32" cy="0.22" r="0.85">
            <stop offset="0" stop-color="#fff" stop-opacity={night ? 0.26 : 0.5} />
            <stop offset="0.38" stop-color="#fff" stop-opacity="0.05" />
            <stop offset="0.7" stop-color="#fff" stop-opacity="0" />
            <stop offset="1" stop-color="#000" stop-opacity="0.16" />
          </radialGradient>
          <radialGradient id={`${gid}e`} cx="0.5" cy="0.5" r="0.5">
            <stop offset="0.86" stop-color="#2a1608" stop-opacity="0" />
            <stop offset="1" stop-color="#2a1608" stop-opacity={night ? 0.5 : 0.32} />
          </radialGradient>
        </defs>
        {/* the minute track: sixty strokes, every fifth longer */}
        <g stroke={ink} stroke-linecap="round">
          {Array.from({ length: 60 }, (_, i) => {
            const big = i % 5 === 0, [x0, y0] = at(cx, cy, R * 0.755, i * 6), [x1, y1] = at(cx, cy, big ? R * 0.665 : R * 0.705, i * 6);
            return <line x1={x0} y1={y0} x2={x1} y2={y1} stroke-width={big ? 1.25 : 0.45} />;
          })}
          <circle cx={cx} cy={cy} r={R * 0.757} fill="none" stroke-width="0.4" />
        </g>
        {/* the numerals (no six: the seconds dial sits there) */}
        <g fill={ink} font-family="'Fuzzy Bubbles','Itim',system-ui,sans-serif" font-weight="700" font-size={R * 0.17} text-anchor="middle" dominant-baseline="central">
          {Array.from({ length: 12 }, (_, i) => i + 1).filter((n) => n !== 6).map((n) => { const [x, y] = at(cx, cy, R * 0.535, n * 30); return <text x={x} y={y + 0.4}>{n}</text>; })}
        </g>
        {label && <text x={cx} y={cy - R * 0.31} fill={ink} font-family="'Fuzzy Bubbles','Itim',system-ui,sans-serif" font-weight="700" font-size={R * 0.075} letter-spacing="0.9" text-anchor="middle" opacity="0.82">{label}</text>}
        {/* the small seconds dial */}
        <g stroke={ink} stroke-linecap="round">
          <circle cx={sub.x} cy={sub.y} r={sub.r} fill="none" stroke-width="0.45" />
          {Array.from({ length: 12 }, (_, i) => { const [x0, y0] = at(sub.x, sub.y, sub.r, i * 30), [x1, y1] = at(sub.x, sub.y, sub.r * (i % 3 === 0 ? 0.68 : 0.8), i * 30); return <line x1={x0} y1={y0} x2={x1} y2={y1} stroke-width={i % 3 === 0 ? 0.8 : 0.4} />; })}
        </g>
        <g class="pw-s" style={{ transform: `rotate(${secs * 6}deg)`, transformOrigin: `${sub.x}px ${sub.y}px` }}>
          <line x1={sub.x} y1={sub.y + sub.r * 0.28} x2={sub.x} y2={sub.y - sub.r * 0.9} stroke={red} stroke-width="0.55" stroke-linecap="round" />
          <circle cx={sub.x} cy={sub.y} r="1.1" fill={red} />
        </g>
        {/* the hands, with a soft shadow on the dial under them */}
        <g style={{ filter: 'drop-shadow(0.6px 1.1px 0.7px rgba(20,10,4,.45))' }}>
          <path class="pw-h" d={breguet(cx, cy, R * 0.46, R * 0.3, R * 0.068, 2.1)} fill={hand} fill-rule="evenodd" style={{ transform: `rotate(${hourDeg}deg)`, transformOrigin: `${cx}px ${cy}px` }} />
          <path class="pw-m" d={breguet(cx, cy, R * 0.68, R * 0.5, R * 0.058, 1.5)} fill={hand} fill-rule="evenodd" style={{ transform: `rotate(${minDeg}deg)`, transformOrigin: `${cx}px ${cy}px` }} />
          <circle cx={cx} cy={cy} r="2.6" fill={hand} />
          <circle cx={cx} cy={cy} r="1.3" fill={night ? '#fff2c0' : '#c9a04a'} />
        </g>
        {/* the crystal: a dark rim where the bezel shades the dial, a broad sheen and a sharp glint */}
        <circle cx={cx} cy={cy} r={R * 0.79} fill={`url(#${gid}e)`} />
        <circle cx={cx} cy={cy} r={R * 0.79} fill={`url(#${gid}g)`} />
        <path d={`M${at(cx, cy, R * 0.7, -62).join(' ')} A${R * 0.7} ${R * 0.7} 0 0 1 ${at(cx, cy, R * 0.7, -14).join(' ')}`} fill="none" stroke="#fff" stroke-opacity={night ? 0.45 : 0.75} stroke-width="1.6" stroke-linecap="round" />
        <path d={`M${at(cx, cy, R * 0.64, 140).join(' ')} A${R * 0.64} ${R * 0.64} 0 0 1 ${at(cx, cy, R * 0.64, 168).join(' ')}`} fill="none" stroke="#fff" stroke-opacity={night ? 0.18 : 0.3} stroke-width="0.9" stroke-linecap="round" />
      </svg>
    </span>
  );
}
