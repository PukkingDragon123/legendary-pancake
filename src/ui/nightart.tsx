// [polish] The night screens' pictures in the game's realistic look: tonight's moon painted smooth at device resolution
// (limb darkening, soft maria, a few craters, the real phase, a faint earthshine and a halo), the owl in a brass locket
// (a render of the real 3D model), and the microphone's live level as a soft waveform. No pixel art.
import { useEffect, useRef } from 'preact/hooks';
import { save } from '../game/store.ts';
import { useOwlIcon, type OwlShot } from './portraits.ts';
import { moonPhase } from './px/sleepprops.ts';

const DPR = () => Math.min(3, Math.max(1, (typeof devicePixelRatio === 'number' && devicePixelRatio) || 1));
const rnd = (i: number, s: number) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };

/** Paint the moon (phase 0 new, 0.5 full) into a `size` x `size` CSS px square. */
export function paintMoon(c: HTMLCanvasElement, size: number, phase: number) {
  const k = DPR(), S = Math.round(size * k);
  c.width = S; c.height = S;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, S, S);
  const cx = S / 2, cy = S / 2, r = S * 0.3;
  // the halo
  const halo = g.createRadialGradient(cx, cy, r * 0.8, cx, cy, S / 2);
  halo.addColorStop(0, 'rgba(244,232,198,0.32)'); halo.addColorStop(0.45, 'rgba(214,214,236,0.1)'); halo.addColorStop(1, 'rgba(200,210,240,0)');
  g.fillStyle = halo; g.fillRect(0, 0, S, S);
  // the unlit disc, faintly lit by the earth
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2);
  const dark = g.createRadialGradient(cx - r * 0.2, cy - r * 0.25, r * 0.1, cx, cy, r);
  dark.addColorStop(0, '#36405a'); dark.addColorStop(1, '#1b2132');
  g.fillStyle = dark; g.fill();
  // the lit part: the bright limb on one side, the terminator ellipse on the other
  const lit = phase < 0.5 ? 1 : -1, q = Math.cos(phase * Math.PI * 2);
  g.save();
  g.beginPath();
  for (let i = 0; i <= 48; i++) { const a = -Math.PI / 2 + (Math.PI * i) / 48; g.lineTo(cx + lit * r * Math.cos(a), cy + r * Math.sin(a)); }
  for (let i = 48; i >= 0; i--) { const a = -Math.PI / 2 + (Math.PI * i) / 48; g.lineTo(cx + lit * q * r * Math.cos(a), cy + r * Math.sin(a)); }
  g.closePath();
  g.clip();
  const body = g.createRadialGradient(cx - r * 0.25, cy - r * 0.3, r * 0.05, cx, cy, r * 1.02);
  body.addColorStop(0, '#fffaf0'); body.addColorStop(0.6, '#efe7d4'); body.addColorStop(1, '#c9bea6');
  g.fillStyle = body; g.fillRect(cx - r, cy - r, r * 2, r * 2);
  // maria: soft grey seas, roughly where the real ones are
  for (const [mx, my, mr, a] of [[-0.28, -0.22, 0.3, 0.2], [0.08, -0.34, 0.22, 0.18], [0.22, 0.02, 0.26, 0.17], [-0.06, 0.24, 0.2, 0.14], [-0.4, 0.16, 0.16, 0.13], [0.34, -0.3, 0.12, 0.12]] as const) {
    const gx = cx + mx * r, gy = cy + my * r, gr = mr * r;
    const m = g.createRadialGradient(gx, gy, 0, gx, gy, gr);
    m.addColorStop(0, `rgba(120,118,112,${a})`); m.addColorStop(0.7, `rgba(120,118,112,${a * 0.7})`); m.addColorStop(1, 'rgba(120,118,112,0)');
    g.fillStyle = m; g.beginPath(); g.arc(gx, gy, gr, 0, Math.PI * 2); g.fill();
  }
  // a few small craters: a dark bowl with a bright rim on the sunward side
  for (let i = 0; i < 9; i++) {
    const a = rnd(i, 1) * Math.PI * 2, d = Math.sqrt(rnd(i, 2)) * r * 0.82, cr = r * (0.035 + rnd(i, 3) * 0.05);
    const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
    g.fillStyle = 'rgba(110,104,96,0.22)'; g.beginPath(); g.arc(x, y, cr, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(255,252,240,0.28)'; g.lineWidth = Math.max(0.6, cr * 0.25); g.beginPath(); g.arc(x, y, cr, Math.PI * 0.6, Math.PI * 1.4); g.stroke();
  }
  g.restore();
  // a soft terminator: a little shade just inside the shadow line
  g.save();
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip();
  const edge = g.createRadialGradient(cx, cy, r * 0.86, cx, cy, r);
  edge.addColorStop(0, 'rgba(20,24,40,0)'); edge.addColorStop(1, 'rgba(20,24,40,0.28)');
  g.fillStyle = edge; g.fillRect(cx - r, cy - r, r * 2, r * 2);
  g.restore();
}

/** Tonight's moon, glowing softly. */
export function NightMoon(p: { size: number; class?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const ph = Math.round(moonPhase() * 200) / 200;
  useEffect(() => { if (ref.current) paintMoon(ref.current, p.size, ph); }, [p.size, ph]);
  return <canvas ref={ref} class={'n-moon ' + (p.class ?? '')} style={{ width: `${p.size}px`, height: `${p.size}px` }} role="img" aria-label="Tonight's moon" />;
}

/** The player's owl (a render of the 3D model) behind glass in a round brass locket. */
export function OwlLocket(p: { size: number; shot?: OwlShot; class?: string }) {
  const url = useOwlIcon(save.value.look, p.shot ?? 'face');
  return (
    <span class={'owl-locket ' + (p.class ?? '')} style={{ width: `${p.size}px`, height: `${p.size}px` }} aria-hidden="true">
      <span>{url && <img src={url} alt="" draggable={false} />}</span>
    </span>
  );
}

/** The microphone's recent level as soft mirrored bars (newest on the right). */
export function MicWave(p: { trace: number[]; class?: string }) {
  const N = 28, t = p.trace.slice(-N);
  const bars = Array.from({ length: N }, (_, i) => t[i - (N - t.length)] ?? 0);
  return (
    <svg class={'n-wave ' + (p.class ?? '')} viewBox={`0 0 ${N * 4} 24`} preserveAspectRatio="none" aria-hidden="true">
      {bars.map((v, i) => { const h = 2 + Math.min(20, v * 0.9); return <rect x={i * 4 + 0.6} y={12 - h / 2} width="2.4" height={h} rx="1.2" opacity={0.35 + 0.65 * (i / N)} />; })}
    </svg>
  );
}
