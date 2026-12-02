// Level-up pieces: a turning moonlit rune circle that draws itself in, in the calm palette (lilac, mist, lamp-gold).
// [icons10] Drawn smoothly at the screen's own resolution with soft glowing strokes (it was hard pixels).
import { useEffect, useRef } from 'preact/hooks';
import { clockNow } from './pxanim.tsx';
import { calmRGB } from '../px/calm.js';

const GLYPHS = [['#.#', '.#.', '#.#'], ['##.', '#..', '##.'], ['.#.', '##.', '.#.'], ['#..', '##.', '#..'], ['###', '.#.', '.#.'], ['#.#', '###', '...'], ['.#.', '###', '.#.'], ['##.', '.#.', '##.'], ['#.#', '#.#', '.#.'], ['###', '#.#', '...'], ['.##', '.#.', '##.'], ['#..', '.#.', '..#']];

/** A magic circle `n` units across (`scale` CSS px each) that draws itself in over `drawMs`. */
export function RuneCircle(p: { n?: number; drawMs?: number; scale?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const N = p.n ?? 120, S = p.scale ?? 3;
  useEffect(() => {
    const cv = ref.current!;
    const dpr = Math.min(3, Math.max(1, (typeof devicePixelRatio === 'number' && devicePixelRatio) || 1)), K = S * dpr;
    cv.width = cv.height = Math.round(N * K);
    const g = cv.getContext('2d')!;
    const t0 = clockNow(), c = N / 2;
    let raf = 0, last = 0;
    const css = (col: number[], a = 1) => `rgba(${col[0]},${col[1]},${col[2]},${a})`;
    const [VIO, CY, WH, DIM, GOLD] = [[180, 169, 201], [174, 200, 204], [244, 238, 221], [110, 82, 102], [241, 211, 154]].map(calmRGB);
    const pen = (col: number[], w: number, glow = 4) => { g.strokeStyle = css(col); g.lineWidth = w; g.shadowColor = css(col, 0.8); g.shadowBlur = glow * K * 0.5; };
    const ring = (r: number, upto: number, rot: number, col: number[], w = 0.9, dash = 0) => {
      if (upto <= 0) return;
      pen(col, w);
      g.setLineDash(dash ? [dash, dash] : []);
      g.beginPath(); g.arc(c, c, r, rot, rot + Math.PI * 2 * Math.min(1, upto)); g.stroke();
      g.setLineDash([]);
    };
    const frame = (now0: number) => {
      raf = requestAnimationFrame(frame);
      if (now0 - last < 30) return;
      last = now0;
      const t = (clockNow() - t0) / 1000, k = Math.min(1, (t * 1000) / (p.drawMs ?? 900));
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, cv.width, cv.height);
      g.setTransform(K, 0, 0, K, 0, 0);
      g.lineCap = 'round'; g.lineJoin = 'round';
      const R = c - 2;
      ring(R, k, -Math.PI / 2, VIO, 1.1);
      ring(R - 2, k, -Math.PI / 2 + t * 0.5, DIM, 0.7, 2.2);
      ring(R - 14, k * 1.4 - 0.3, Math.PI / 2 - t * 0.3, CY, 0.7, 1.6);
      ring(R - 16, k * 1.4 - 0.3, Math.PI / 2, VIO, 1);
      // lit arcs chasing round the outer ring
      for (let j = 0; j < 3; j++) { const a0 = t * 1.6 + (j * Math.PI * 2) / 3; pen(WH, 1.4, 6); g.beginPath(); g.arc(c, c, R, a0, a0 + 0.3); g.stroke(); }
      // runes between the rings, appearing in turn: each glyph's marks joined into little strokes
      const G = GLYPHS.length;
      for (let i = 0; i < G; i++) {
        if (i / G > k) continue;
        const a = (i / G) * Math.PI * 2 - Math.PI / 2 + t * 0.25, r = R - 8;
        const gx = c + Math.cos(a) * r - 1.5, gy = c + Math.sin(a) * r - 1.5;
        const on = (x: number, y: number) => GLYPHS[i][y]?.[x] === '#';
        pen(Math.floor(t * 6) % G === i ? WH : CY, 0.55, 3);
        g.beginPath();
        for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) {
          if (!on(x, y)) continue;
          const px = gx + x + 0.5, py = gy + y + 0.5;
          let joined = false;
          for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) if (on(x + dx, y + dy)) { g.moveTo(px, py); g.lineTo(px + dx, py + dy); joined = true; }
          if (!joined) { g.moveTo(px - 0.01, py); g.lineTo(px + 0.01, py); }
        }
        g.stroke();
      }
      // two counter-rotating triangles (a six-point star)
      if (k > 0.5) {
        const up = Math.min(1, (k - 0.5) * 2.2), r = R - 18;
        for (const [rot, col] of [[t * 0.4, GOLD], [-t * 0.4 + Math.PI, VIO]] as [number, number[]][]) {
          const pts = [0, 1, 2].map((i) => [c + Math.cos(rot + (i * Math.PI * 2) / 3 - Math.PI / 2) * r, c + Math.sin(rot + (i * Math.PI * 2) / 3 - Math.PI / 2) * r]);
          pen(col, 0.8);
          g.beginPath();
          for (let i = 0; i < 3; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % 3]; g.moveTo(x0, y0); g.lineTo(x0 + (x1 - x0) * up, y0 + (y1 - y0) * up); }
          g.stroke();
        }
      }
      // twinkles: soft four-point glints
      g.shadowBlur = 0;
      for (let i = 0; i < 8; i++) {
        const a = i * 2.39996 + t * 0.7, r = (R - 4) * (0.3 + ((i * 0.37 + t * 0.2) % 0.7));
        if ((Math.floor(t * 8) + i) % 4 !== 0) continue;
        const x = c + Math.cos(a) * r, y = c + Math.sin(a) * r, gl = g.createRadialGradient(x, y, 0, x, y, 2.4);
        gl.addColorStop(0, css(WH, 1)); gl.addColorStop(0.4, css(CY, 0.5)); gl.addColorStop(1, css(CY, 0));
        g.fillStyle = gl;
        g.beginPath(); g.moveTo(x, y - 2.4); g.quadraticCurveTo(x, y, x + 2.4, y); g.quadraticCurveTo(x, y, x, y + 2.4); g.quadraticCurveTo(x, y, x - 2.4, y); g.quadraticCurveTo(x, y, x, y - 2.4); g.fill();
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [N, S]);
  return <canvas ref={ref} class="lvup-circle" style={{ width: `${N * S}px`, height: `${N * S}px` }} aria-hidden="true" />;
}
