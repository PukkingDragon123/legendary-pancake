// [play27] A rune as gold leaf inlaid in wood: the shape's clean drawing (src/game/gesture.ts shapePath) as a gilt line with
// a dark engraved groove under it and a pale catch-light along its top edge.
import { shapePath, type Shape } from '../../game/gesture.ts';

const cache = new Map<Shape, string>();
function pathOf(s: Shape): string {
  let d = cache.get(s);
  if (d) return d;
  const pts = shapePath(s);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  const k = 76 / Math.max(x1 - x0, y1 - y0), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  d = pts.map((p, i) => `${i ? 'L' : 'M'}${(50 + (p.x - cx) * k).toFixed(1)} ${(50 + (p.y - cy) * k).toFixed(1)}`).join('');
  cache.set(s, d);
  return d;
}

let uid = 0;
export function Rune(p: { shape: Shape; size?: number; dim?: boolean; class?: string }) {
  const id = `rg${uid++ % 1000}`;
  const d = pathOf(p.shape), s = p.size ?? 40;
  return (
    <svg class={'pl-rune' + (p.dim ? ' dim' : '') + (p.class ? ' ' + p.class : '')} width={s} height={s} viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#fff2c0" />
          <stop offset="0.35" stop-color="#e8b84c" />
          <stop offset="0.7" stop-color="#b47a26" />
          <stop offset="1" stop-color="#7a4a14" />
        </linearGradient>
      </defs>
      <path d={d} fill="none" stroke="#1a0e08" stroke-opacity="0.75" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" transform="translate(0 1.6)" />
      <path d={d} fill="none" stroke={`url(#${id})`} stroke-width="7" stroke-linecap="round" stroke-linejoin="round" />
      <path d={d} fill="none" stroke="#fff8e0" stroke-opacity="0.55" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" transform="translate(-0.8 -1.2)" />
    </svg>
  );
}
