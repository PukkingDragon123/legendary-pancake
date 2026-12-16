import { describe, expect, it } from 'vitest';
import { isDrawing, recognise, shapePath, SHAPES, type Pt, type Shape } from './gesture.ts';

/** a small seeded random generator, so every run draws the same strokes */
function rng(seed: number) { let s = seed >>> 0; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0; return (s >>> 8) / 16777216; }; }

/** A hand-drawn stroke: the shape drawn a little unevenly (its own construction, not the recogniser's templates),
 * wobbled, turned, scaled and moved, with uneven pointer sampling like a finger on glass. */
function drawn(shape: Shape, r: () => number, o: { rot: number; scale: number; rev?: boolean; mirror?: boolean }): Pt[] {
  const j = (a: number) => (r() - 0.5) * 2 * a;
  const pts: Pt[] = [];
  const line = (v: Pt[], per = 14) => { for (let i = 0; i < v.length - 1; i++) for (let k = 0; k < per; k++) { const t = k / per; pts.push({ x: v[i].x + (v[i + 1].x - v[i].x) * t, y: v[i].y + (v[i + 1].y - v[i].y) * t }); } pts.push(v[v.length - 1]); };
  switch (shape) {
    case 'circle': { const a0 = r() * 6.28, ax = 1 + j(0.12), ay = 1 + j(0.12); for (let i = 0; i <= 60; i++) { const t = a0 + (i / 60) * Math.PI * 2.05; pts.push({ x: Math.cos(t) * ax, y: Math.sin(t) * ay }); } break; }
    case 'star': { const k0 = Math.floor(r() * 5); line(Array.from({ length: 6 }, (_, i) => { const a = -Math.PI / 2 + ((i + k0) * 4 * Math.PI) / 5; const rr = 1 + j(0.1); return { x: Math.cos(a) * rr, y: Math.sin(a) * rr }; })); break; }
    case 'heart': {
      // two round lobes and a point: from the dip at the top, round the left lobe, down to the point, up the right lobe
      const lobe = (cx: number, from: number, to: number) => { for (let i = 0; i <= 20; i++) { const t = from + ((to - from) * i) / 20; pts.push({ x: cx + Math.cos(t) * 0.5, y: -0.25 + Math.sin(t) * 0.5 }); } };
      lobe(-0.48, -0.2, -Math.PI - 0.6);
      line([{ x: -0.85, y: 0.1 }, { x: 0, y: 1.05 + j(0.05) }, { x: 0.85, y: 0.1 }], 10);
      lobe(0.48, 0.6, -Math.PI + 0.2);
      break;
    }
    case 'spiral': { const turns = 1.8 + r() * 0.7, T = turns * Math.PI * 2; for (let i = 0; i <= 90; i++) { const t = (i / 90) * T, rr = 0.1 + (t / T) * 0.9; pts.push({ x: Math.cos(t) * rr * (1 + j(0.03)), y: Math.sin(t) * rr }); } break; }
    case 'zigzag': { const n = 4 + Math.floor(r() * 2); line(Array.from({ length: n + 1 }, (_, i) => ({ x: i / n * 2 - 1 + j(0.05), y: (i % 2 ? 0.4 : -0.4) + j(0.08) }))); break; }
    case 'triangle': line([{ x: j(0.1), y: -1 }, { x: 0.9 + j(0.1), y: 0.6 + j(0.1) }, { x: -0.9 + j(0.1), y: 0.6 + j(0.1) }, { x: j(0.05), y: -1 + j(0.05) }]); break;
    case 'infinity': { const w = 1 + j(0.1); for (let i = 0; i <= 80; i++) { const t = (i / 80) * Math.PI * 2, d = 1 + Math.sin(t) ** 2; pts.push({ x: (w * Math.cos(t)) / d, y: (Math.sin(t) * Math.cos(t)) / d }); } break; }
    case 'check': line([{ x: -0.55, y: 0 }, { x: -0.05 + j(0.05), y: 0.5 + j(0.05) }, { x: 0.8 + j(0.1), y: -0.9 + j(0.1) }]); break;
  }
  let out = pts.map((p) => ({ x: (o.mirror ? -p.x : p.x) + j(0.015), y: p.y + j(0.015) }));
  if (o.rev) out = out.reverse();
  const c = Math.cos(o.rot), s = Math.sin(o.rot), ox = 200 + r() * 100, oy = 300 + r() * 100;
  // uneven sampling: drop some points, as a fast finger skips
  return out.filter(() => r() > 0.25).map((p) => ({ x: ox + (p.x * c - p.y * s) * o.scale, y: oy + (p.x * s + p.y * c) * o.scale }));
}

describe('magic ink recogniser', () => {
  it('reads every shape, turned, scaled, mirrored and drawn both ways', () => {
    const r = rng(7);
    const misses: string[] = [];
    let total = 0;
    for (const shape of SHAPES) {
      for (let k = 0; k < 12; k++) {
        const rot = ((r() - 0.5) * 2 * 35 * Math.PI) / 180, scale = 40 + r() * 160;
        const pts = drawn(shape, r, { rot, scale, rev: k % 2 === 1, mirror: k % 4 >= 2 });
        const m = recognise(pts);
        total++;
        if (m.shape !== shape) misses.push(`${shape} #${k}: ${m.shape ?? 'none'} (best ${m.best} ${m.score.toFixed(3)})`);
      }
    }
    // a hand-drawn stroke is sometimes too sloppy, but nearly all of them must read right
    expect(misses.length, misses.join('\n')).toBeLessThanOrEqual(Math.floor(total * 0.04));
  });

  it('reads the clean rune of each shape at any size and position', () => {
    for (const shape of SHAPES) {
      for (const k of [30, 120, 600]) {
        const pts = shapePath(shape).map((p) => ({ x: 50 + p.x * k, y: 80 + p.y * k }));
        expect(recognise(pts).shape, `${shape} at ${k}`).toBe(shape);
      }
    }
  });

  it('only picks from the allowed shapes', () => {
    const pts = shapePath('check').map((p) => ({ x: p.x * 100, y: p.y * 100 }));
    expect(recognise(pts, ['circle', 'star']).shape).not.toBe('check');
    expect(recognise(pts, ['check']).shape).toBe('check');
  });

  it('shrugs at a scribble', () => {
    const r = rng(42);
    let read = 0;
    for (let k = 0; k < 30; k++) {
      // a random scrawl: a jittery walk that doubles back on itself
      let x = 200, y = 300, a = r() * 6.28;
      const pts: Pt[] = [{ x, y }];
      for (let i = 0; i < 70; i++) { a += (r() - 0.5) * 2.6; x += Math.cos(a) * 9; y += Math.sin(a) * 9; pts.push({ x, y }); }
      if (recognise(pts).shape) read++;
    }
    expect(read).toBeLessThanOrEqual(6);
  });

  it('ignores taps and twitches', () => {
    expect(isDrawing([{ x: 0, y: 0 }, { x: 2, y: 1 }])).toBe(false);
    expect(recognise([{ x: 0, y: 0 }, { x: 3, y: 1 }, { x: 5, y: 2 }]).shape).toBeNull();
  });
});
