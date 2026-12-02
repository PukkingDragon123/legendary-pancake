// The bedside alarm clock. [alarm2] A real worn aqua twin-bell clock (src/ui/alarmart.ts, baked from Poly Haven's
// "Alarm Clock 01"), drawn smooth at device resolution: its own black hands tell the time, tonight's sleep is laid round
// the dial as a soft ink band, AM/PM is printed under the centre, and the red alarm hand (with a grip on its tip) is
// dragged round the dial to set the wake time (snaps to 5 minutes; passing 12 flips AM/PM naturally). Ringing rocks it.
import { useEffect, useRef } from 'preact/hooks';
import { sound } from '../audio/sound.ts';
import { haptic, useTick } from './kit.tsx';
import { reducedMotion } from './chrome/swing.ts';
import { CLOCK, paintAlarm } from './alarmart.ts';

const { W, H, cx: CX, cy: CY } = CLOCK;
const toMin = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const toHHMM = (m: number) => { m = ((m % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

export function WoodClock(p: { wake: string; bedtime: string; onChange?: (hhmm: string) => void; ringing?: boolean; size?: number; hour12: boolean }) {
  useTick(1000);
  const cv = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ on: boolean; last: number }>({ on: false, last: toMin(p.wake) });
  const wake = toMin(p.wake), bed = toMin(p.bedtime);
  // [ui7] css px per unit (cs) and device px per unit (k)
  const cs = (p.size ?? 256) / W, k = cs * Math.min(3, Math.max(1, devicePixelRatio || 1));
  const ring = !!p.ringing && !reducedMotion();

  useEffect(() => {
    const c = cv.current;
    if (!c) return;
    const g = c.getContext('2d')!;
    let raf = 0;
    const draw = (ms: number) => {
      paintAlarm(g, k, { now: new Date(), wake, bed, ring: ring ? ms / 1000 : undefined, knob: !!p.onChange, ampm: true }, () => { raf = requestAnimationFrame(draw); });
      if (ring) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  });

  const setFromPointer = (e: PointerEvent) => {
    const r = cv.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W - CX, y = ((e.clientY - r.top) / r.height) * H - CY;
    let a = Math.atan2(x, -y); if (a < 0) a += Math.PI * 2;
    const m12 = (Math.round(((a / (Math.PI * 2)) * 720) / 5) * 5) % 720;
    const prev = drag.current.last;
    const dist = (c: number) => { const d = Math.abs(c - prev) % 1440; return Math.min(d, 1440 - d); };
    const best = dist(m12) <= dist(m12 + 720) ? m12 : m12 + 720;
    if (best !== prev) {
      drag.current.last = best;
      if (best % 15 === 0) haptic(5);
      sound.play('clock_tick', { volume: 0.35, gap: 30 });
      p.onChange?.(toHHMM(best));
    }
  };
  const label = new Date(2020, 0, 1, Math.floor(wake / 60), wake % 60).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: p.hour12 });
  return (
    <div style={{ display: 'flex', justifyContent: 'center', touchAction: 'none' }}>
      <canvas ref={cv} width={Math.round(W * k)} height={Math.round(H * k)} role="img" aria-label={`Alarm set for ${label}. Drag the red alarm hand to change it.`}
        style={{ width: `${W * cs}px`, height: `${H * cs}px`, maxWidth: '100%', cursor: p.onChange ? 'grab' : 'default' }}
        onPointerDown={(e) => { if (!p.onChange) return; drag.current.on = true; drag.current.last = wake; (e.currentTarget as Element).setPointerCapture(e.pointerId); setFromPointer(e); }}
        onPointerMove={(e) => { if (drag.current.on) setFromPointer(e); }}
        onPointerUp={() => { drag.current.on = false; }}
        onPointerCancel={() => { drag.current.on = false; }} />
    </div>
  );
}
