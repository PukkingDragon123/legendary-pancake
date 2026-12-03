// Transitions for the interview. `iris` closes the screen down to a circle around a point (the owl's face), holds while
// `mid` swaps the scene, then opens again: [fix25] a smooth, anti-aliased edge at device resolution with a thin
// lamp-gold rim and a soft shadow falling inward (it was a stepped pixel circle). `cutWipe` is a quick soft fade from
// dark over the 3D view for the camera's hard cuts.
import { P, hex, mixc } from '../gfx/palette.ts';

const DARK = hex(mixc(P.deepNight, P.woodDeep, 0.25));
const RIM = hex(P.lamp);

export function iris(at: () => { x: number; y: number }, mid: () => void | Promise<void>, o: { close?: number; open?: number; hold?: number } = {}): Promise<void> {
  const cv = document.createElement('canvas');
  cv.className = 'ob-iris';
  Object.assign(cv.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', zIndex: '120', pointerEvents: 'auto' });
  document.body.appendChild(cv);
  const B = Math.min(2, Math.max(1, devicePixelRatio || 1)), W = innerWidth, H = innerHeight;
  cv.width = Math.round(W * B); cv.height = Math.round(H * B);
  const g = cv.getContext('2d')!;
  const maxR = Math.hypot(W, H);
  const draw = (cx: number, cy: number, r: number) => {
    g.setTransform(B, 0, 0, B, 0, 0);
    g.clearRect(0, 0, W, H);
    g.fillStyle = DARK;
    g.beginPath(); g.rect(0, 0, W, H); g.arc(cx, cy, Math.max(0, r), 0, Math.PI * 2, true); g.fill('evenodd');
    if (r <= 0.5) return;
    // a soft shadow just inside the edge, then the thin warm rim
    const sh = g.createRadialGradient(cx, cy, Math.max(0, r - 26), cx, cy, r);
    sh.addColorStop(0, 'rgba(10,6,4,0)'); sh.addColorStop(1, 'rgba(10,6,4,0.45)');
    g.fillStyle = sh; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = RIM; g.globalAlpha = 0.85; g.lineWidth = 2;
    g.beginPath(); g.arc(cx, cy, r + 1, 0, Math.PI * 2); g.stroke();
    g.globalAlpha = 1;
  };
  const anim = (ms: number, f: (k: number) => void) => new Promise<void>((res) => {
    const t0 = performance.now();
    const stepf = () => { const k = Math.min(1, (performance.now() - t0) / ms); f(k); if (k < 1) requestAnimationFrame(stepf); else res(); };
    stepf();
  });
  const ease = (k: number) => k * k * (3 - 2 * k);
  return (async () => {
    await anim(o.close ?? 900, (k) => { const p = at(); draw(p.x, p.y, maxR * (1 - ease(k))); });
    await new Promise((r) => setTimeout(r, o.hold ?? 220));
    await mid();
    await new Promise((r) => setTimeout(r, 120));
    await anim(o.open ?? 1000, (k) => draw(W / 2, H * 0.46, maxR * ease(k)));
    cv.remove();
  })();
}

/** A quick soft fade from dark to clear over `host` (the camera's hard cuts). */
export function cutWipe(host: HTMLCanvasElement | null, ms = 300) {
  if (!host) return;
  host.width = 1; host.height = 1;
  const g = host.getContext('2d')!;
  const t0 = performance.now();
  const frame = () => {
    const t = Math.min(1, (performance.now() - t0) / ms);
    g.clearRect(0, 0, 1, 1);
    g.globalAlpha = 1 - t * t * (3 - 2 * t); g.fillStyle = DARK; g.fillRect(0, 0, 1, 1);
    if (t < 1) requestAnimationFrame(frame); else g.clearRect(0, 0, 1, 1);
  };
  frame();
}
