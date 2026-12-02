// Pip's tour on screen (the steps and their logic are in game/tutorial.ts): a soft spotlight on the real thing, a
// warm ring round it, and a small paper card with Pip's line, a step counter, Next and Skip. The overlay never takes a
// click (only the card does), so the game underneath works exactly as usual while the tour runs.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { sound } from '../audio/sound.ts';
import { phase } from '../game/night.ts';
import { edit, save } from '../game/store.ts';
import { onTrack, track } from '../game/quests.ts';
import { freshTut, TOUR_GIFT, tutProgress, tutReduce, tutStep, type TutEvent, type TutState } from '../game/tutorial.ts';
import { breathing, panel, sceneRef } from './state.ts';
import { flyReward } from './fx.tsx';
import { tap } from './kit.tsx';
import { owlIconAsync } from './portraits.ts';
import './tutorial.css';

/** Send an event to the tour (saved at once). */
export function tutSend(e: TutEvent) {
  const s = save.value.tutorial;
  if (!s && e.type !== 'restart') return;
  const next = tutReduce(s ?? freshTut(), e);
  if (next === s) return;
  edit((x) => { x.tutorial = next; });
  if (next.done && !s?.done && !next.skipped) {
    // the welcome gift, and the story quest for finishing the tour
    edit((x) => { x.coins += TOUR_GIFT.coins; x.gems += TOUR_GIFT.gems; });
    track('tour');
    flyReward('acorn', TOUR_GIFT.coins);
    setTimeout(() => flyReward('gem', TOUR_GIFT.gems * 5), 200);
    sound.play('reward_quest', { volume: 0.6 });
  }
}
/** Start the tour from the beginning (Settings). */
export function replayTour() { edit((x) => { x.tutorial = freshTut(); }); }

let installed = false;
/** Call once at boot: the tour starts on the first visit home after the interview, and hears panels and actions. */
export function installTutorial() {
  if (installed) return;
  installed = true;
  panel.subscribe((p) => { if (save.value.tutorial && !save.value.tutorial.done) queueMicrotask(() => tutSend({ type: 'panel', panel: p })); });
  onTrack((ev) => { if (save.value.tutorial && !save.value.tutorial.done) tutSend({ type: 'act', ev }); });
  let timer = 0;
  save.subscribe((s) => {
    if (s.onboarded && !s.tutorial && !timer) timer = window.setTimeout(() => { timer = 0; if (save.value.onboarded && !save.value.tutorial) edit((x) => { x.tutorial = freshTut(); }); }, 2600);
  });
}

/** Pip's light markup: *bold*, _italic_ (the rest of talk.ts's markup reads as plain text here). */
function lineOf(t: string): ComponentChildren[] {
  const out: ComponentChildren[] = [];
  const re = /\*([^*]+)\*|_([^_]+)_/g;
  let at = 0, m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    if (m.index > at) out.push(t.slice(at, m.index));
    out.push(m[1] ? <b>{m[1]}</b> : <i>{m[2]}</i>);
    at = m.index + m[0].length;
  }
  if (at < t.length) out.push(t.slice(at));
  return out;
}

interface Box { x: number; y: number; w: number; h: number }
/** Where the step's target is on screen, or null. */
function locate(target: string): Box | null {
  if (!target) return null;
  if (target === 'zoom') return null;
  if (target === 'pip') {
    const sc = sceneRef.current;
    if (!sc || !sc.owl.node.visible) return null;
    const p = sc.screenOf(sc.owl.headWorld);
    if (p.behind) return null;
    return { x: p.x - 54, y: p.y - 40, w: 108, h: 120 };
  }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const el of document.querySelectorAll(target)) {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || r.right < 0 || r.bottom < 0 || r.left > innerWidth || r.top > innerHeight) continue;
    x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top); x1 = Math.max(x1, r.right); y1 = Math.max(y1, r.bottom);
  }
  return x1 > x0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}

function PipFace() {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let live = true;
    void owlIconAsync(save.value.look, 'face').then((u) => { if (live && u) setUrl(u); }).catch(() => { /* no WebGL */ });
    return () => { live = false; };
  }, []);
  return <span class="tut-face">{url ? <img src={url} alt="" draggable={false} /> : null}</span>;
}

export function Tutorial() {
  const s = save.value.tutorial;
  const step = tutStep(s);
  const p = panel.value;
  const [box, setBox] = useState<Box | null>(null);
  const [mini, setMini] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  const [ch, setCh] = useState(150);
  const inside = s?.stage === 'inside';
  const away = !step || !save.value.onboarded || phase.value !== 'day' || !!breathing.value || (!inside && !!p) || (inside && !p);
  const target = step ? (inside ? step.insideTarget ?? '' : step.target) : '';
  useEffect(() => { setMini(false); }, [step?.id, s?.stage]);
  useEffect(() => {
    if (away || !target) { setBox(null); return undefined; }
    let raf = 0, last = 0, prev = '';
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (t - last < 66) return; // ~15 Hz is plenty to follow a swinging tag or Pip
      last = t;
      const b = locate(target);
      const k = b ? `${Math.round(b.x)},${Math.round(b.y)},${Math.round(b.w)},${Math.round(b.h)}` : '';
      if (k !== prev) { prev = k; setBox(b); }
      const c = card.current;
      if (c && Math.abs(c.offsetHeight - ch) > 2) setCh(c.offsetHeight);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [away, target]);
  useEffect(() => { if (!away && step) sound.play('ui_open', { volume: 0.25, gap: 200 }); }, [step?.id, s?.stage, away]);
  if (away || !s || !step) return null;

  const pr = tutProgress(s);
  const last = step.id === 'done';
  const text = inside ? step.inside ?? '' : step.say;
  const W = innerWidth, H = innerHeight;
  const cw = Math.min(360, W - 32);
  // the card sits on the far side of the target; inside a panel it waits small at the top
  const style: Record<string, string> = { width: `${cw}px` };
  if (inside) { style.left = `${(W - cw) / 2}px`; style.top = `calc(env(safe-area-inset-top, 0px) + 64px)`; }
  else if (box) {
    const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
    const side = box.x > W * 0.62 && W < 900; // the tool column on phones: beside it
    if (side) {
      const w = Math.min(cw, box.x - 24);
      style.width = `${w}px`;
      style.left = `${Math.max(16, box.x - 12 - w)}px`;
      style.top = `${Math.max(16, Math.min(H - ch - 16, cy - ch / 2))}px`;
    } else {
      style.left = `${Math.max(16, Math.min(W - cw - 16, cx - cw / 2))}px`;
      if (cy > H * 0.5) style.top = `${Math.max(16, box.y - ch - 18)}px`;
      else style.top = `${Math.min(H - ch - 16, box.y + box.h + 18)}px`;
    }
  } else { style.left = `${(W - cw) / 2}px`; style.top = `${Math.round(H * (step.target === 'zoom' ? 0.6 : 0.42))}px`; }
  const pad = 14;
  const spot = box && !inside ? {
    // clear over the target, a soft edge, then a gentle dusk over the rest (stops past 100% reach beyond the ellipse)
    background: `radial-gradient(ellipse ${Math.round((box.w / 2 + pad) * 1.42)}px ${Math.round((box.h / 2 + pad) * 1.42)}px at ${Math.round(box.x + box.w / 2)}px ${Math.round(box.y + box.h / 2)}px, rgba(16,12,30,0) 0%, rgba(16,12,30,0) 85%, rgba(16,12,30,0.42) 165%)`,
  } : undefined;
  const ring = box && !inside ? { left: `${box.x - pad}px`, top: `${box.y - pad}px`, width: `${box.w + pad * 2}px`, height: `${box.h + pad * 2}px` } : undefined;
  const send = (e: TutEvent) => { tap(e.type === 'skip' ? 'ui_back' : 'ui_confirm', 0.45); tutSend(e); };
  const ticks = s.ticks ?? [];

  if (inside && mini) return (
    <button class="tut-pill" onClick={() => { tap('ui_open', 0.4); setMini(false); }} aria-label="Show your owl's tip"><PipFace /><span>Tip</span></button>
  );
  return (
    <div class="tut" aria-live="polite">
      {spot && <div class="tut-spot" style={spot} />}
      {ring && <div class="tut-ring" style={ring} />}
      <div class={'tut-card' + (inside ? ' in' : '')} ref={card} style={style} role="dialog" aria-label="Your owl's tour">
        <div class="tut-row">
          <PipFace />
          <p class="tut-say">{lineOf(text)}</p>
        </div>
        {inside && step.todo && (
          <ul class="tut-todo">{step.todo.map((t) => <li class={ticks.includes(t.ev) ? 'on' : ''} key={t.ev}><i />{t.label}</li>)}</ul>
        )}
        <div class="tut-foot">
          <span class="tut-n">{pr.at} / {pr.of}</span>
          {!last && <button class="tut-skip" onClick={() => send({ type: 'skip' })}>Skip tour</button>}
          {inside
            ? <button class="btn sm soft" onClick={() => { tap('ui_close', 0.4); setMini(true); }}>Got it</button>
            : <button class="btn sm pillow honey" onClick={() => send({ type: 'next' })}>{last ? 'Thanks, buddy!' : 'Next'}</button>}
        </div>
      </div>
    </div>
  );
}
