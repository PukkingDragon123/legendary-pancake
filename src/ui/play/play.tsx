// [play27] Play mode: time with your owl, close up in the living room. Tap your owl at home (or the Play tag on the tool
// rope) and the camera comes down to its eye level, the signs and shelf step aside, and a walnut-and-brass control strip
// rises from the bottom with four tabs:
//   Pet     stroke your owl: the head gets a happy squint, under the chin it melts, the belly is ticklish; rub too
//           hard and it shakes itself out. Its eyes follow your finger.
//   Magic   draw a rune anywhere in glowing gold ink (or tap a token to trace one): circle, star, heart, spiral,
//           zigzag, triangle or infinity each cast a spell; a scribble just gets a curious head tilt.
//   Emotes  a tray of carved tokens: ten emotes (more as your bond grows) and every trick it has mastered.
//   Train   pick a trick, give the command (tap it, or draw its rune) and your owl tries; reward it with a berry.
// Bond, tricks and energy are in save.play (src/game/play.ts); the 3D side is stage.ts, the ink is ink.ts.
import { signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { sound } from '../../audio/sound.ts';
import { phase } from '../../game/night.ts';
import { track } from '../../game/quests.ts';
import { dayKey, edit, save } from '../../game/store.ts';
import { isDrawing, recognise, shapePath, type Pt, type Shape } from '../../game/gesture.ts';
import {
  addBond, attempt, BOND, BOND_DAY, BOND_LEVELS, bondInfo, chanceOf, EMOTES, emotesOpen, energyLeft, energyMax, freshPlay, lastNight, masteredTricks,
  progressOf, restedOf, SPELLS, starsOf, treat as treatRule, TRICK, TRICKS, trickOpen, type EmoteId, type Outcome, type PlaySave, type SpellShape, type TrickId,
} from '../../game/play.ts';
import { Px } from '../icons.tsx';
import { haptic } from '../kit.tsx';
import { sceneRef } from '../state.ts';
import { hudOverride } from '../chrome/hud.tsx';
import { nineCSS, roundButton } from '../real/kit.ts';
import { InkLayer } from './ink.ts';
import { Rune } from './runes.tsx';
import { PlayStage, type Zone } from './stage.ts';
import { exitPlay, playTab, type PlayTab } from './state.ts';
import './play.css';

const SPELL_SHAPES = SPELLS.map((s) => s.shape) as Shape[];
const RUNE_TRICK = Object.fromEntries(TRICKS.map((t) => [t.rune, t.id])) as Partial<Record<Shape, TrickId>>;
const TABS: { id: PlayTab; label: string; icon: string }[] = [
  { id: 'pet', label: 'Pet', icon: 'cursor_hand' },
  { id: 'magic', label: 'Magic', icon: 'sparkle' },
  { id: 'emote', label: 'Emotes', icon: 'star' },
  { id: 'train', label: 'Train', icon: 'medal' },
];
const ZONE_LINE: Record<Zone, string> = { head: 'A head scratch: a happy squint', chin: 'Under the chin: it melts', belly: 'The belly: ticklish!', side: 'Smoothing its wing feathers' };

/** a short line under the bond plaque (what just happened) */
const caption = signal<{ text: string; id: number; tone?: 'gold' | 'soft' } | null>(null);
let cid = 0, ctimer = 0, petTok = 0;
function say(text: string, tone: 'gold' | 'soft' = 'soft', ms = 2400) {
  const id = ++cid;
  caption.value = { text, id, tone };
  clearTimeout(ctimer);
  ctimer = window.setTimeout(() => { if (caption.value?.id === id) caption.value = null; }, ms);
}
const play = (): PlaySave => save.value.play ?? freshPlay();
function gainBond(n: number) { edit((x) => { x.play = addBond(x.play ?? freshPlay(), n, dayKey()).p; }); }
const snd = (id: string, volume = 0.5, rate = 1) => { try { sound.play(id, { volume, rate, gap: 60 }); } catch { /* */ } };

let styled = false;
function installStyles() {
  if (styled || typeof document === 'undefined') return;
  styled = true;
  const st = document.createElement('style');
  st.id = 'hh-play';
  st.textContent = `
.pl-strip{${nineCSS('walnut')};background:var(--tx-walnut-dark) 0 0/360px,#4a3326;background-clip:padding-box}
.pl-tab{${nineCSS('tab')}}
.pl-tab.on{${nineCSS('tab_active')}}
.pl-well{${nineCSS('parchment_dark')}}
.pl-token{${nineCSS('slot_brass')};border-width:7px 5px}
.pl-token.on{${nineCSS('slot_gold_active')};border-width:7px 5px}
.pl-token.locked{${nineCSS('slot_locked')};border-width:7px 5px}
.pl-plaque{${nineCSS('ebony')};background:var(--tx-velvet-red) 0 0/240px,#5a1a22;background-clip:padding-box}
.pl-bar{${nineCSS('bar_track')}}
.pl-bar>i{${nineCSS('bar_fill_red')}}
.pl-energy{${nineCSS('bar_track')}}
.pl-energy>i{${nineCSS('bar_fill_gold')}}
.pl-cap{${nineCSS('label')}}
.pl-cap.gold{${nineCSS('label_kraft')}}
.pl-ribbon{${nineCSS('ribbon_green')}}
.pl-ribbon.off{${nineCSS('ribbon_blue')}}
.pl-card{${nineCSS('paper_card')};background:none;border-width:6px}
.pl-card.sel{${nineCSS('paper_card_gilt')};background:none;border-width:6px}
.pl-card.locked{${nineCSS('paper_card_kraft')};background:none;border-width:6px}
.pl-mastery{${nineCSS('paper_card_gilt')};background:none}
.pl-back{background:url("${roundButton(48, 'brass')}") center/100% 100% no-repeat}
.pl-back:active{background-image:url("${roundButton(48, 'brass', true)}")}
`;
  document.head.appendChild(st);
}

/** a row that scrolls sideways: true while more of it is hidden to the right (its edge then fades, so it reads as one to slide) */
function useMore(dep: unknown) {
  const ref = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const check = () => setMore(el.scrollWidth - el.clientWidth - el.scrollLeft > 6);
    check();
    el.addEventListener('scroll', check, { passive: true });
    addEventListener('resize', check);
    return () => { el.removeEventListener('scroll', check); removeEventListener('resize', check); };
  }, [dep]);
  return [ref, more] as const;
}

// ------------------------------------------------------------------ the bond plaque

function BondPlaque(p: { pulse: number }) {
  const ps = play(), b = bondInfo(ps.bond);
  const pct = b.need ? Math.min(100, (b.into / b.need) * 100) : 100;
  return (
    <div class={'pl-plaque' + (p.pulse ? ' pulse' : '')} key={p.pulse} role="group" aria-label={`Your bond: ${b.title}`}>
      <span class="pl-heart"><Px name="heart" size={34} /></span>
      <span class="pl-bond">
        <b class="pl-title">{b.title}</b>
        <span class="pl-bar"><i style={{ width: `${Math.max(4, pct)}%` }} /></span>
        <small class="pl-next">{b.next ? `Next: ${b.next}` : 'The closest of friends'}</small>
      </span>
    </div>
  );
}

// ------------------------------------------------------------------ tabs

function PetTab() {
  const ps = play();
  const today = ps.bondDay === dayKey() ? ps.bondToday : 0;
  return (
    <div class="pl-well pl-pet">
      <b class="pl-lead">Stroke your owl with a finger</b>
      <ul class="pl-spots">
        <li><Px name="sun" size={22} />Head: a happy squint</li>
        <li><Px name="heart" size={22} />Chin: it melts</li>
        <li><Px name="wd_feather" size={22} />Belly: ticklish</li>
      </ul>
      <small class="pl-muted">Bond today {Math.floor(today)} / {BOND_DAY} · petted {ps.pets === 1 ? 'once' : `${ps.pets} times`}</small>
    </div>
  );
}

function MagicTab(p: { onTrace: (s: Shape) => void }) {
  const ps = play();
  return (
    <div class="pl-well pl-magic">
      <b class="pl-lead">Draw a rune, or tap one to trace it</b>
      <div class="pl-tokens">
        {SPELLS.map((s) => (
          <button key={s.shape} class={'pl-token rune' + (ps.cast.includes(s.shape) ? '' : ' new')} onClick={() => p.onTrace(s.shape)} aria-label={`${s.name}: ${s.line}`}>
            <Rune shape={s.shape} size={36} />
            <span>{s.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function EmoteTab(p: { onEmote: (id: EmoteId | TrickId) => void; busy: boolean }) {
  const ps = play(), open = emotesOpen(ps), extra = masteredTricks(ps);
  const [tray, more] = useMore(extra.length);
  return (
    <div class="pl-well pl-emote">
      <div class={'pl-tokens tray' + (more ? ' more' : '')} ref={tray}>
        {EMOTES.map((e) => {
          const ok = open.has(e.id);
          return (
            <button key={e.id} class={'pl-token' + (ok ? '' : ' locked')} disabled={!ok} onClick={() => p.onEmote(e.id)} aria-label={ok ? e.name : `${e.name}: unlocks at ${BOND_LEVELS[e.bond].title}`}>
              {ok ? <Px name={e.icon} size={34} /> : <Px name="lock" size={26} class="pl-lock" />}
              <span>{ok ? e.name : BOND_LEVELS[e.bond].title}</span>
            </button>
          );
        })}
        {extra.map((id) => (
          <button key={id} class="pl-token rune" onClick={() => p.onEmote(id)} aria-label={TRICK[id].name}>
            <Rune shape={TRICK[id].rune} size={34} />
            <span>{TRICK[id].name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Stars(p: { n: number; size?: number }) {
  return <span class="pl-stars" aria-label={`${p.n} of 3 stars`}>{[0, 1, 2].map((i) => <Px key={i} name="star" size={p.size ?? 16} class={i < p.n ? '' : 'off'} />)}</span>;
}

interface Last { id: TrickId; out: Outcome; fed: boolean }
function TrainTab(p: { sel: TrickId; setSel: (t: TrickId) => void; onCommand: () => void; onTreat: () => void; last: Last | null; busy: boolean; primed: boolean }) {
  const s = save.value, ps = play(), now = Date.now();
  const rested = restedOf(s.nights, now), night = lastNight(s.nights)?.id ?? '';
  const left = energyLeft(ps, dayKey(), night, rested), max = energyMax(rested);
  const t = TRICK[p.sel], open = trickOpen(ps, p.sel), prog = progressOf(ps, p.sel);
  const canTreat = !!p.last && !p.last.fed && !p.busy;
  const [cards, more] = useMore(p.sel);
  useEffect(() => { cards.current?.querySelector('.sel')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); }, [p.sel]);
  return (
    <div class="pl-train">
      <div class={'pl-cards' + (more ? ' more' : '')} ref={cards}>
        {TRICKS.map((x) => {
          const pr = progressOf(ps, x.id), st = starsOf(x, pr.xp), op = trickOpen(ps, x.id);
          return (
            <button key={x.id} class={'pl-card' + (x.id === p.sel ? ' sel' : '') + (op ? '' : ' locked')} onClick={() => p.setSel(x.id)} aria-pressed={x.id === p.sel} aria-label={`${x.name}${op ? `, ${st} stars` : ', locked'}`}>
              <Rune shape={x.rune} size={34} dim={!op} />
              <b>{x.name}</b>
              {op ? <Stars n={st} size={14} /> : <small class="pl-need"><Px name="lock" size={14} />{BOND_LEVELS[x.bond].title}</small>}
            </button>
          );
        })}
      </div>
      <div class="pl-well pl-cmd">
        <div class="pl-cmdinfo">
          <b class="pl-lead">{t.name} <Stars n={starsOf(t, prog.xp)} size={16} /></b>
          <small class="pl-muted">{open ? `${t.line}. Gets it ${Math.round(chanceOf(ps, p.sel, { rested, treat: p.primed }) * 100)}% of the time` : `Your owl trusts you a little more first (${BOND_LEVELS[t.bond].title})`}</small>
          <div class="pl-energyrow">
            <span class="pl-energy" aria-label={`Energy ${left} of ${max}`}><i style={{ width: `${(left / max) * 100}%` }} /></span>
            <small>{left}/{max}</small>
          </div>
        </div>
        <div class="pl-cmdbtns">
          <button class="btn pillow" disabled={!open || left <= 0 || p.busy} onClick={p.onCommand}>{left <= 0 ? 'Resting' : `${t.name}!`}</button>
          <button class="btn pillow honey pl-treat" disabled={!canTreat} onClick={p.onTreat}><Px name="jar" size={22} />Treat</button>
        </div>
        <i class="pl-break" />
        <small class={'pl-ribbon' + (rested ? '' : ' off')}>{rested ? 'Rested: learns 1.5x faster' : 'A rested owl learns 1.5x faster: sleep well tonight'}</small>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ the mastery card

function MasteryCard(p: { id: TrickId; stars: number; onClose: () => void }) {
  const t = TRICK[p.id];
  useEffect(() => { const k = setTimeout(p.onClose, 3600); return () => clearTimeout(k); }, [p.id, p.stars]);
  return (
    <button class="pl-mastery" onClick={p.onClose} aria-label={`${t.name}: ${p.stars} stars`}>
      <span class="pl-mrune"><Rune shape={t.rune} size={64} /></span>
      <b class="pl-mtitle">{p.stars === 3 ? 'Mastered!' : p.stars === 1 ? 'A new trick!' : 'Getting better!'}</b>
      <span class="pl-mname">{t.name}</span>
      <Stars n={p.stars} size={26} />
      <small>{p.stars === 3 ? 'Added to the emote tray' : p.stars === 1 ? 'Your owl knows how to ' + t.name.toLowerCase() : 'Keep practising for the next star'}</small>
    </button>
  );
}

// ------------------------------------------------------------------ Play mode

export function PlayMode() {
  installStyles();
  const sc = sceneRef.current;
  const tab = playTab.value;
  const host = useRef<HTMLDivElement>(null);
  const stageR = useRef<PlayStage | null>(null);
  const inkR = useRef<InkLayer | null>(null);
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState<TrickId>('sit');
  const [last, setLast] = useState<Last | null>(null);
  const [primed, setPrimed] = useState(false);
  const [mastery, setMastery] = useState<{ id: TrickId; stars: number } | null>(null);
  const [pulse, setPulse] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const lastBond = useRef(bondInfo(play().bond).level);
  const tabR = useRef(tab); tabR.current = tab;
  const selR = useRef(sel); selR.current = sel;
  const primedR = useRef(primed); primedR.current = primed;

  // the stage, the ink and the input
  useEffect(() => {
    if (!sc) return undefined;
    const prevHud = hudOverride.peek();
    hudOverride.value = 'none';
    const st = new PlayStage(sc);
    stageR.current = st;
    const ink = new InkLayer(host.current!);
    inkR.current = ink;
    st.enter();
    st.events.idle = () => setBusy(false);
    let petTicks = 0, lastPetTrack = 0, lastZone: Zone | null = null;
    st.onPetTick = (zone) => {
      if (zone !== lastZone) { lastZone = zone; say(ZONE_LINE[zone]); }
      if (++petTicks % 2 === 0) {
        edit((x) => { const p = addBond(x.play ?? freshPlay(), BOND.pet, dayKey()).p; x.play = { ...p, pets: p.pets + 1 }; });
        const now = performance.now();
        if (now - lastPetTrack > 2500) { lastPetTrack = now; track('pet'); }
      }
    };
    st.onShake = () => say('Too much! A playful shake', 'gold');
    // pointer input: drawing (Magic, Train), petting (on your owl), eyes on the finger
    let mode: 'none' | 'ink' | 'pet' = 'none', pid = -1, downAt = 0;
    sc.interceptor = (type, x, y, ray, e) => {
      if (type === 'wheel') return true;
      const pe = e as PointerEvent;
      const stage = stageR.current!;
      if (type === 'down') {
        if (pid !== -1) return true;
        pid = pe.pointerId; downAt = performance.now();
        const t = tabR.current;
        if (t === 'magic' || t === 'train') { mode = 'ink'; ink.begin(x, y); stage.track(ray); }
        else if (stage.petStart(ray, x, y)) mode = 'pet';
        else { mode = 'none'; stage.track(ray); }
        return true;
      }
      if (type === 'move') {
        if (pe.pointerId !== pid && pid !== -1) return true;
        if (mode === 'ink') { ink.add(x, y); stage.track(ray); }
        else if (mode === 'pet') stage.petMove(ray, x, y);
        else if (pe.pointerType === 'mouse') stage.track(ray);
        return true;
      }
      // up
      if (pe.pointerId !== pid) return true;
      pid = -1;
      if (mode === 'pet') stage.petEnd();
      if (mode === 'ink') {
        const pts = ink.end();
        if (!isDrawing(pts)) { ink.clear(); if (performance.now() - downAt < 400 && stage.hit(ray)) { stage.gaze(1.5); sceneRef.current?.owl.setMood('happy', 1); } }
        else readStroke(pts);
      }
      mode = 'none';
      return true;
    };
    const onResize = () => ink.resize();
    addEventListener('resize', onResize);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeR.current(); };
    addEventListener('keydown', onKey);
    (window as unknown as { hhPlay?: unknown }).hhPlay = { stage: st, ink, trace: (s: Shape) => traceR.current(s), emote: (id: EmoteId) => emoteR.current(id), command: () => commandR.current(), treat: () => treatR.current(), select: (t: TrickId) => setSel(t), mastery: (id: TrickId, n: number) => setMastery({ id, stars: n }), petAt: petAt };
    return () => {
      removeEventListener('resize', onResize);
      removeEventListener('keydown', onKey);
      if (sc.interceptor) sc.interceptor = null;
      st.leave(); st.dispose(); ink.dispose();
      stageR.current = null; inkR.current = null;
      hudOverride.value = prevHud;
      caption.value = null;
    };
  }, []);

  // the rune tabs frame your owl a little wider, with the floor in view
  useEffect(() => { const st = stageR.current; if (st) st.wide = tab !== 'pet'; }, [tab]);
  // leave when the night comes (or anything takes over the day)
  useEffect(() => { if (phase.value !== 'day') exitPlay(); }, [phase.value]);
  // the bond plaque glows when a new level is reached
  useEffect(() => save.subscribe((v) => {
    const lv = bondInfo((v.play ?? freshPlay()).bond).level;
    if (lv > lastBond.current) { setPulse((n) => n + 1); say(`New bond: ${BOND_LEVELS[lv].title}!`, 'gold', 3200); snd('reward_unlock', 0.4); }
    lastBond.current = lv;
  }), []);
  // a trick it may not try yet is never the one picked
  useEffect(() => { if (!trickOpen(play(), sel)) setSel('sit'); }, []);

  /** screen point of the floor under your owl (where the ink flies to) */
  const feet = () => { const st = stageR.current, s = sceneRef.current; if (!st || !s) return { x: innerWidth / 2, y: innerHeight / 2 }; const p = s.screenOf(st.ground); return { x: p.x, y: p.y }; };

  function readStroke(pts: Pt[]) {
    const ink = inkR.current!, st = stageR.current!;
    const t = tabR.current;
    if (t === 'train') {
      const m = recognise(pts, TRICKS.map((x) => x.rune));
      const id = m.shape ? RUNE_TRICK[m.shape] : undefined;
      if (!id) { ink.fizzle(); st.curious(); say('Hmm? Draw the rune on a trick card'); snd('paper_rustle', 0.3); return; }
      if (!trickOpen(play(), id)) { ink.fizzle(); st.curious(); say(`${TRICK[id].name} needs a closer bond first`); return; }
      setSel(id);
      const f = feet();
      ink.gather(f.x, f.y, () => { st.rune(pts, 2.6); commandR.current(id); });
      return;
    }
    const m = recognise(pts, SPELL_SHAPES);
    if (!m.shape) { ink.fizzle(); st.curious(); say('Hmm? Try a circle, a star or a heart'); snd('paper_rustle', 0.3); return; }
    cast(m.shape as SpellShape, pts);
  }
  function cast(shape: SpellShape, pts: Pt[]) {
    const ink = inkR.current!, st = stageR.current!, f = feet();
    const sp = SPELLS.find((s) => s.shape === shape)!;
    setBusy(true);
    say(`${sp.name}: ${sp.line.toLowerCase()}`, 'gold');
    snd('sparkle', 0.35, 1.1);
    haptic(12);
    ink.gather(f.x, f.y, () => st.spell(shape, pts));
    edit((x) => { const p = addBond(x.play ?? freshPlay(), BOND.spell, dayKey()).p; x.play = { ...p, spells: p.spells + 1, cast: p.cast.includes(shape) ? p.cast : [...p.cast, shape] }; });
    track('spell');
  }
  /** trace a rune for you: the ink draws it round your owl, then it is cast */
  const traceR = useRef<(s: Shape) => void>(() => undefined);
  traceR.current = (shape: Shape) => {
    const ink = inkR.current, st = stageR.current, s = sceneRef.current;
    if (!ink || !st || !s || ink.drawing) return;
    const c = s.screenOf(st.at(0.55, 0.6)), size = Math.min(innerWidth, innerHeight) * 0.36;
    const path = shapePath(shape), n = path.length;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of path) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
    const k = size / Math.max(x1 - x0, y1 - y0), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const P = (i: number) => ({ x: c.x + (path[i].x - cx) * k, y: c.y + (path[i].y - cy) * k });
    ink.begin(P(0).x, P(0).y);
    const t0 = performance.now(), dur = 700 + n * 2;
    let i = 0;
    const step = () => {
      const u = Math.min(1, (performance.now() - t0) / dur), m = Math.floor(u * (n - 1));
      for (; i <= m; i++) { const p = P(i); ink.add(p.x, p.y); }
      { const q = P(Math.max(0, m)); st.track(s.rayAt(q.x, q.y)); }
      if (u < 1) requestAnimationFrame(step);
      else { const pts = ink.end(); readStrokeAs(shape, pts); }
    };
    requestAnimationFrame(step);
  };
  function readStrokeAs(shape: Shape, pts: Pt[]) {
    if (tabR.current === 'train') { const id = RUNE_TRICK[shape]; if (id) { setSel(id); const f = feet(); inkR.current!.gather(f.x, f.y, () => { stageR.current!.rune(pts, 2.6); commandR.current(id); }); } return; }
    cast(shape as SpellShape, pts);
  }
  /** a stroke over your owl, for screenshots and the dev page: `v` 0 head .. 1 belly */
  function petAt(v: number, ms = 1600) {
    const st = stageR.current, s = sceneRef.current;
    if (!st || !s) return;
    const c = s.screenOf(st.at(0.78 - v * 0.5, 0.8));
    const ray = (x: number, y: number) => s.rayAt(x, y);
    st.petStart(ray(c.x, c.y), c.x, c.y);
    const t0 = performance.now(), tok = ++petTok;
    const step = () => {
      if (tok !== petTok) return;
      const s = (performance.now() - t0) / 1000, x = c.x + Math.sin(s * 7) * 26, y = c.y + Math.cos(s * 3.5) * 6;
      st.petMove(ray(x, y), x, y);
      if (s * 1000 < ms) requestAnimationFrame(step); else st.petEnd();
    };
    requestAnimationFrame(step);
  }

  const emoteR = useRef<(id: EmoteId | TrickId) => void>(() => undefined);
  emoteR.current = (id) => {
    const st = stageR.current;
    if (!st) return;
    st.emote(id);
    setBusy(true);
    snd('tick_wood', 0.4, 1.1);
    haptic(8);
    const e = EMOTES.find((x) => x.id === id);
    say(e ? e.name : TRICK[id as TrickId].name, 'soft', 1600);
    gainBond(BOND.emote);
  };

  const commandR = useRef<(id?: TrickId) => void>(() => undefined);
  commandR.current = (want?: TrickId) => {
    const st = stageR.current;
    if (!st) return;
    const id = want ?? selR.current, s = save.value, ps = play(), now = Date.now();
    const rested = restedOf(s.nights, now), night = lastNight(s.nights)?.id ?? '';
    const r = attempt(ps, id, { day: dayKey(), night, rested, treat: primedR.current });
    if (!r.ok) {
      if (!trickOpen(ps, id)) say(`${TRICK[id].name} needs a closer bond first`);
      else { say('Your owl is tired. Sleep refills its energy', 'soft', 3000); st.emote('sleepy'); }
      return;
    }
    edit((x) => { x.play = r.p; });
    track('train');
    setPrimed(false);
    setBusy(true);
    snd('ui_confirm', 0.35);
    say(`${TRICK[id].name}!`, 'soft', 1200);
    st.trick(id, r.outcome, r.did);
    setLast({ id, out: r.outcome, fed: false });
    const [s0, s1] = r.stars;
    const msg: Record<Outcome, string> = { success: 'Nailed it!', partial: 'Almost... a half-hearted try', wobble: 'Whoa, a wobble!', wrong: `Oops: a ${TRICK[r.did ?? 'hop'].name.toLowerCase()} instead` };
    setTimeout(() => {
      say(msg[r.outcome] + (r.outcome === 'success' ? ' Reward it with a treat' : ''), r.outcome === 'success' ? 'gold' : 'soft', 2600);
      if (r.outcome === 'success') snd('reward_xp', 0.35);
      if (s1 > s0) { setMastery({ id, stars: s1 }); snd(s1 === 3 ? 'reward_levelup' : 'reward_unlock', 0.45); if (s0 === 0) track('learn'); }
    }, r.outcome === 'success' ? 1500 : 1900);
  };
  const treatR = useRef<() => void>(() => undefined);
  treatR.current = () => {
    const st = stageR.current;
    if (!st) return;
    const l = last;
    setBusy(true);
    haptic(10);
    st.treat(() => {
      const s = save.value, rested = restedOf(s.nights, Date.now());
      edit((x) => { x.play = treatRule(x.play ?? freshPlay(), l?.id ?? null, l?.out === 'success', { day: dayKey(), rested }).p; });
      say(l?.out === 'success' ? 'Yum! Good owl. It will try harder' : 'Yum! A little treat for trying', 'gold');
    });
    setPrimed(true);
    if (l) setLast({ ...l, fed: true });
  };

  const setTab = (t: PlayTab) => {
    if (t === tab) return;
    snd('ui_tab', 0.45);
    haptic(6);
    inkR.current?.clear();
    playTab.value = t;
  };
  const close = () => { if (leaving) return; snd('ui_close', 0.45); setLeaving(true); setTimeout(exitPlay, 260); };
  const closeR = useRef(close); closeR.current = close;
  const cap = caption.value;

  return (
    <div class={'pl-root' + (leaving ? ' out' : '')} ref={host}>
      <div class="pl-top">
        <button class="pl-back" onClick={close} aria-label="Back to the room"><Px name="arrow_left" size={26} /></button>
        <BondPlaque pulse={pulse} />
      </div>
      {cap && <div class={'pl-cap' + (cap.tone === 'gold' ? ' gold' : '')} key={cap.id}>{cap.text}</div>}
      {mastery && <MasteryCard id={mastery.id} stars={mastery.stars} onClose={() => setMastery(null)} />}
      <div class="pl-strip" data-fx-shield>
        <div class="pl-tabs" role="tablist">
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} class={'pl-tab' + (tab === t.id ? ' on' : '')} onClick={() => setTab(t.id)}>
              <Px name={t.icon} size={26} />
              <span>{t.label}</span>
            </button>
          ))}
        </div>
        <div class="pl-body">
          {tab === 'pet' && <PetTab />}
          {tab === 'magic' && <MagicTab onTrace={(s) => traceR.current(s)} />}
          {tab === 'emote' && <EmoteTab onEmote={(id) => emoteR.current(id)} busy={busy} />}
          {tab === 'train' && <TrainTab sel={sel} setSel={(t) => { snd('tick_paper', 0.4); setSel(t); }} onCommand={() => commandR.current()} onTreat={() => treatR.current()} last={last} busy={busy} primed={primed} />}
        </div>
      </div>
    </div>
  );
}
