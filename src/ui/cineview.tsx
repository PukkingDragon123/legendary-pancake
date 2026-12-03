// [cine18] The cinematic overlay: letterbox bars that slide in, the caption (typed on like every spoken line), a light
// flash, a dip to black while a set loads, a big title that stamps into the frame (a level, a score), "Tap to skip", and
// the end card (a rarity ribbon, the name, the buttons) in the lower bar. State comes from the director (cineUI).
import { useEffect, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { cardPx, cardWide, chooseCine, cineUI, skipCine } from '../world/cine/director.ts';
import { TalkText } from './talkview.tsx';
import { Px } from './icons.tsx';
import { tap } from './kit.tsx';
import { injectSleepFrames } from './sleepkit.tsx';
import { CountUp } from './text3d.tsx';
import './cineview.css';

export function CineView() {
  injectSleepFrames();
  const u = cineUI.value;
  const [inK, setIn] = useState(false);
  const [flash, setFlash] = useState<{ color: string; k: number; id: number } | null>(null);
  useEffect(() => { if (!u) { setIn(false); return; } const id = requestAnimationFrame(() => setIn(true)); return () => cancelAnimationFrame(id); }, [u?.id]);
  // the rest of the interface steps out of the way while a cinematic has the screen
  const on = !!u;
  useEffect(() => { try { document.documentElement.classList.toggle('hh-cine', on); } catch { /* no DOM */ } }, [on]);
  useEffect(() => {
    if (!u?.flash) return;
    setFlash(u.flash);
    const id = setTimeout(() => setFlash(null), 60);
    return () => clearTimeout(id);
  }, [u?.flash?.id]);
  if (!u) return null;
  const small = innerWidth < 600;
  return (
    <div class={'cv' + (inK || u.dip ? ' in' : '') + (u.card ? ' carded' : '')} onPointerDown={(e) => { if ((e.target as HTMLElement).closest('.cv-card button')) return; if (!u.card) { tap('ui_tap', 0.25); skipCine(); } }}>
      <div class={'cv-flash' + (flash ? ' on' : '')} style={{ '--fc': flash?.color ?? '#fff', '--fk': String(flash?.k ?? 0) } as JSX.CSSProperties} />
      <div class={'cv-dip' + (u.dip ? ' on' : '')} />
      {u.bars && <div class="cv-bar top" />}
      {u.bars && <div class="cv-bar bot" style={u.card ? { height: `${cardPx()}px` } : undefined} />}
      {u.big && <div class="cv-big" key={u.big.id}><b>{u.big.text}</b>{u.big.sub && <small>{u.big.sub}</small>}</div>}
      {u.caption && !u.card && <div class="cv-cap hh-cap"><TalkText text={u.caption} id={u.capId} opts={{ size: small ? 22 : 26, maxWidth: Math.min(innerWidth - 24, 620), anchor: 'bottom', voice: 'narrator', scrim: 0.3, tag: false }} /></div>}
      {u.skip && !u.card && <span class="cv-skip">Tap to skip <Px name="arrow_right" size={22} /></span>}
      {u.card && (
        <div class={'cv-card' + (cardWide() ? ' wide' : '')} style={{ height: `${cardPx()}px` }}>
          <div class="cv-text">
            {u.card.kicker && <span class="cv-kicker" style={{ '--rc': u.card.tone ?? '#f1d39a' } as JSX.CSSProperties}>{u.card.kicker}</span>}
            <h2 class="cv-title">{u.card.title}</h2>
            {u.card.sub && !u.card.rewards?.length && <p class="cv-sub">{u.card.sub}</p>}
            {!!u.card.rewards?.length && (
              <div class="cv-rw" role="list" aria-label={u.card.sub ?? 'Rewards'}>
                {u.card.rewards.map((r, i) => (
                  <span class="cv-rw-chip" role="listitem" style={{ '--d': `${0.25 + i * 0.18}s` } as JSX.CSSProperties} aria-label={`+${r.n} ${r.label}`}>
                    <Px name={r.icon} size={small ? 30 : 34} />
                    <b>+<CountUp value={r.n} from={0} tick delay={450 + i * 180} /></b>
                    <small>{r.label}</small>
                  </span>
                ))}
              </div>
            )}
          </div>
          <div class="cv-actions">
            {u.card.actions.map((a) => (
              <button class={'hh-btn-' + (a.tone ?? 'gold')} onClick={(e) => { e.stopPropagation(); tap('ui_confirm', 0.5); chooseCine(a.id ?? a.label); }}>
                {a.icon && <Px name={a.icon} size={30} />}{a.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
