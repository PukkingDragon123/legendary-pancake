// The Sleep button's screen: bedtime as one journey.
//   1. Your owl's bedroom, one full 3D scene (world/bedtime/room.ts): your owl sits up in bed by the window, the real
//      Hollow outside the glass, a candle and a steaming cup on the bedside table beside the aqua alarm clock. Over it
//      lies the bedtime ritual on paper and walnut: tonight's ticket, the wind-down index card (personalised from the
//      interview), three cards on falling asleep earlier, the tray of sounds and the alarm, and the microphone note.
//      The room answers the ritual (the lamp goes low when the lights are dimmed) and its things are shortcuts: the
//      clock opens the Clock, the phone puts itself to bed, the record player finds the sounds, the lamp dims.
//   2. Hold to sleep: the lamp's acorn chain is pulled, the lamp clicks off (the candle and the moon are left); an oak
//      box appears and your phone goes to bed in it, padlocked (the night lock is real: it holds until the alarm).
//   3. Your owl packs: a spin, a puff, and the trail backpack is on.
//   4. The real Earth comes up: choose tonight's place (ui/globepick.tsx).
//   5. The flight (world/nightflight.ts): your owl waits on the lookout at the very top of the tree house while you
//      choose: "Breathe with your owl" (it circles high over the moonlit woods while you breathe for five minutes, a
//      quiet question drifting in now and then) or "Just fly" (half a minute out toward the moon, no prompts). Then it
//      takes off; when it has flown, the night begins.
// Without WebGL the same ritual sits on a night-blue backdrop.
import type { JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { sound } from '../audio/sound.ts';
import { BreathSession, PATTERN, type Phase } from '../breathe/session.ts';
import { AREA } from '../game/catalog.ts';
import { blockStatus, demoTonight, setPhoneLock, setRoutine, startNight, syncReminders, tonight } from '../game/night.ts';
import { DAY_NAME, setNight, toHHMM, toMin } from '../game/routine.ts';
import { dayKey, edit, save, type Profile } from '../game/store.ts';
import { Bedroom, type Free, type Hot } from '../world/bedtime/room.ts';
import { startNightFlight, type FlightMode, type NightFlight } from '../world/nightflight.ts';
import { FLY, LAUNCH, lastFlight } from '../world/flightpath.ts';
import type { OwlLook } from '../owl/model.ts';
import { BreathePicker } from './breathe.tsx';
import { transition } from './chrome/transition.ts';
import { Px } from './icons.tsx';
import { fmtDur, fmtHM, haptic, Tags, tap, toast, Toggle } from './kit.tsx';
import { PhoneLockSheet } from './phone/phone.tsx';
import { GOLD, Real, box, cached, deviceK, enamel, matte, metal, polygon, tubeX, wood } from './real/paint.ts';
import { ALARMS, SOUNDSCAPES, SoundTiles } from './sleep.tsx';
import { HoldButton, injectSleepFrames, Paper, PencilTick, sparkleAt } from './sleepkit.tsx';
import { bubble, panel, sceneRef } from './state.ts';
import { fxMoment } from './fx/moment.ts';
import './sleepflow.css';
import { GlobePick } from './globepick.tsx';

type Step = 'room' | 'lock' | 'pack' | 'globe' | 'flight' | 'arrive';

const FLIGHT_MIN = 5;
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const isWide = () => innerWidth >= 900 && innerWidth / innerHeight > 1.1;
const tripLook = (l: OwlLook): OwlLook => ({ ...l, outfit: { ...(l.outfit ?? {}), back: 'backpack' } });
/** where the ritual lies over the room: a column on the right on wide screens, the lower part on phones (sleepflow.css matches) */
const colW = () => Math.min(500, innerWidth * 0.42);
const TRAY_TOP = 0.46;

/** quiet questions for the flight: one at a time, to think about, not to answer */
const REFLECT: { q: string; sub: string }[] = [
  { q: 'What went well today?', sub: 'Even a small thing counts. Let it come to you.' },
  { q: 'Who made you smile today?', sub: 'Picture their face for a moment.' },
  { q: 'What are you grateful for tonight?', sub: 'A warm drink, a kind word, a quiet minute.' },
  { q: 'Is anything still on your mind?', sub: 'Put it in your owl’s backpack. It will carry it until morning.' },
  { q: 'What did you do today that took courage?', sub: 'Give yourself a little credit for it.' },
  { q: 'What would make tomorrow gentle?', sub: 'One small, kind thing is enough.' },
  { q: 'Notice your shoulders, your jaw, your hands.', sub: 'Let each one soften as you breathe out.' },
  { q: 'What did you learn today?', sub: 'About the world, or about yourself.' },
];

/** The part of the screen the camera has for the room, around the ritual. */
function freeFor(mode: 'room' | 'film', wide: boolean): Free {
  if (mode === 'film') return { x0: 0, y0: 0.1, x1: 1, y1: 0.74 };
  return wide ? { x0: 0, y0: 0.1, x1: 1 - (colW() + 12) / innerWidth, y1: 0.97 } : { x0: 0, y0: 0.115, x1: 1, y1: TRAY_TOP - 0.005 };
}

// ------------------------------------------------------------------ the wind-down, personalised

type StepId = 'breathe' | 'phone' | 'coffee' | 'lights' | 'jot' | 'read' | 'cool';
interface RitualStep { id: StepId; title: string; sub: string; sprite: string }
const has = (list: string[], ...words: string[]) => list.some((g) => words.some((w) => g.toLowerCase().includes(w)));

/** a time in big digits with a small AM/PM, so two fit side by side */
const hm2 = (t: string) => { const [a, b] = t.split(/\s+/); return <><span>{a}</span>{b ? <small class="ampm">{b}</small> : null}</>; };
/** a breathing rhythm such as (4-7-8) never splits across lines at its hyphens */
const keepRhythm = (t: string) => t.split(/(\S*\d-\d\S*)/).map((x, i) => (i % 2 ? <span style="white-space:nowrap">{x}</span> : x));

export function windDownSteps(p: Profile): RitualStep[] {
  const slow = p.latency === 'slow' || p.latency === 'long';
  const out: RitualStep[] = [
    { id: 'breathe', title: slow ? 'Breathe with your owl (4-7-8)' : 'A few slow breaths with your owl', sub: slow ? 'Long, slow exhales tell your body it is safe to rest' : 'Three minutes, in the moonlit clearing', sprite: 'lantern' },
  ];
  if (p.phone !== 'never') out.push({ id: 'phone', title: 'Put the phone to bed', sub: p.phone === 'nightly' ? 'Face-down, out of reach. Your owl keeps watch.' : 'Face-down on the nightstand', sprite: 'phone_off' });
  if (p.caffeine === 'late') out.push({ id: 'coffee', title: 'No more coffee today', sub: 'Caffeine lingers for hours. Chamomile instead?', sprite: 'hourglass' });
  out.push({ id: 'lights', title: 'Dim the lights', sub: 'Low, warm light for the last hour', sprite: 'candle' });
  if (has(p.goals, 'stress', 'calm', 'worry', 'mind', 'anx') || has(p.relax, 'journal', 'writ')) out.push({ id: 'jot', title: "Jot down tomorrow's to-do", sub: 'Out of your head, onto paper', sprite: 'pen' });
  if (has(p.relax, 'read', 'book')) out.push({ id: 'read', title: 'Read a few pages', sub: 'Paper, not a screen', sprite: 'book' });
  if (out.length < 4) out.push({ id: 'cool', title: 'Cool, dark, quiet room', sub: 'About 18°C (65°F) is just right', sprite: 'wind' });
  return out.slice(0, 5);
}

interface Tip { id: string; title: string; body: string; sprite: string }
const TIPS: Record<string, Tip> = {
  wake: { id: 'wake', title: 'Same wake time, every day', body: 'Your body clock sets itself by when you get up. Keep it within an hour, weekends too.', sprite: 'alarm' },
  light: { id: 'light', title: 'Morning light', body: 'Ten minutes of daylight soon after waking makes you sleepy earlier in the evening.', sprite: 'sun' },
  winddown: { id: 'winddown', title: 'A wind-down hour', body: 'Dim lamps, slow tasks, no work. Give your brain a runway to land on.', sprite: 'candle' },
  cool: { id: 'cool', title: 'Cool, dark and quiet', body: 'A cool room, blackout curtains and soft sounds help you drop off sooner.', sprite: 'wind' },
  caffeine: { id: 'caffeine', title: 'Caffeine curfew', body: 'Stop coffee, tea and cola about 8 hours before bed. It stays with you longer than you think.', sprite: 'hourglass' },
  screens: { id: 'screens', title: 'Screens out of bed', body: 'Scrolling keeps your mind busy. Charge the phone across the room.', sprite: 'phone_off' },
  shift: { id: 'shift', title: 'Move bedtime in small steps', body: 'Go to bed 15 minutes earlier every few nights instead of all at once.', sprite: 'clock' },
  getup: { id: 'getup', title: "Can't drop off? Get up", body: 'After about 20 minutes awake, do something calm in dim light, then try again.', sprite: 'lantern' },
  move: { id: 'move', title: 'Move in the daytime', body: 'Exercise deepens sleep. Finish hard workouts a few hours before bed.', sprite: 'bolt' },
};
export function tipsFor(p: Profile): Tip[] {
  const order: string[] = [];
  if (p.chronotype === 'owl') order.push('light', 'shift');
  if (p.caffeine === 'late') order.push('caffeine');
  if (p.phone === 'nightly') order.push('screens');
  if (p.latency === 'long' || p.latency === 'slow') order.push('getup');
  order.push('wake', 'light', 'winddown', 'cool', 'move');
  return [...new Set(order)].slice(0, 3).map((k) => TIPS[k]);
}

const ritualKey = () => 'hoot-hollow:ritual:' + dayKey(Date.now() - 5 * 3600_000);
const loadDone = (): StepId[] => { try { return JSON.parse(localStorage.getItem(ritualKey()) ?? '[]'); } catch { return []; } };
const saveDone = (d: StepId[]) => { try { localStorage.setItem(ritualKey(), JSON.stringify(d)); } catch { /* storage blocked */ } };

// ------------------------------------------------------------------ the screen

export function SleepScreen() {
  injectSleepFrames();
  const sc = sceneRef.current;
  const s = save.value, sp = s.sleep, h12 = s.settings.hour12;
  const plan = tonight();
  const area = AREA[s.area];
  const steps = useMemo(() => windDownSteps(s.profile), [s.profile]);
  const tips = useMemo(() => tipsFor(s.profile), [s.profile]);
  const [done, setDone] = useState<StepId[]>(loadDone);
  const [tipAt, setTipAt] = useState(0);
  const [flip, setFlip] = useState(-1);
  const [picker, setPicker] = useState(false);
  const [lock, setLock] = useState(false);
  const [step, setStep] = useState<Step>('room');
  const [cap, setCap] = useState<{ text: string; sub?: string; id: number } | null>(null);
  const [wide, setWide] = useState(isWide());
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [flat, setFlat] = useState(!sc);
  /** the bedroom is rebuilt when we come back to it (a stage is disposed when another one takes the screen) */
  const [roomKey, setRoomKey] = useState(0);
  const room = useRef<Bedroom | null>(null);
  const tray = useRef<HTMLDivElement>(null);
  const stepRef = useRef<Step>('room');
  stepRef.current = step;
  const caption = (text: string, sub?: string) => setCap({ text, sub, id: Date.now() });
  const alarmMin = sp.alarmOn && plan.on ? toMin(plan.wake) : null;
  const isDone = (id: StepId) => done.includes(id);
  const dim = isDone('lights');

  // your owl's speech bubbles belong to the world: none over the bedroom
  useEffect(() => { bubble.value = null; return bubble.subscribe((b) => { if (b) bubble.value = null; }); }, []);
  useEffect(() => { const f = () => setWide(isWide()); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
  // a breathing session finished today ticks the breathing step
  useEffect(() => { if (s.breath.lastDay === dayKey() && !done.includes('breathe') && steps.some((x) => x.id === 'breathe')) { const d = [...done, 'breathe' as StepId]; setDone(d); saveDone(d); } }, []);

  const toggle = (id: StepId, el?: Element | null) => {
    const on = !isDone(id);
    const d = on ? [...done, id] : done.filter((x) => x !== id);
    setDone(d); saveDone(d);
    if (on) {
      sound.play('pencil', { volume: 0.55 });
      setTimeout(() => sound.play('sparkle', { volume: 0.3 }), 220);
      sparkleAt(el ?? null, 7);
      if (d.length === steps.length) setTimeout(() => { sound.play('reward_quest', { volume: 0.4 }); toast('Wind-down complete. Your owl is proud of you!', undefined, 2600); }, 500);
    } else sound.play('paper_flip', { volume: 0.3 });
  };
  const stepEl = (id: StepId) => document.querySelector(`.sf-index li[data-id="${id}"] .box`);
  const openClock = () => { tap('ui_open', 0.5); panel.value = 'clock'; };
  const set = (f: (x: typeof sp) => void) => { edit((x) => f(x.sleep)); syncReminders(); };
  const startBreath = () => { tap('ui_open', 0.5); setPicker(true); };
  const putPhoneToBed = () => { if (isDone('phone')) toggle('phone', stepEl('phone')); else { tap('ui_open', 0.5); setLock(true); } };
  const smart = sp.smartMin && sp.alarmOn && plan.on ? fmtHM(toHHMM(toMin(plan.wake) - sp.smartMin), h12) : '';

  // ---- the bedroom, a stage of its own; the window looks out on the live world. Its things are shortcuts into the ritual.
  const onHot = useRef<(h: Hot) => void>(() => {});
  onHot.current = (h) => {
    if (busy || stepRef.current !== 'room' || lock || picker) return;
    if (h === 'clock') openClock();
    else if (h === 'phone') { if (s.profile.phone !== 'never') putPhoneToBed(); }
    else if (h === 'sound') { tap('ui_tap', 0.4); tray.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    else if (h === 'lamp') { tap('ui_toggle', 0.4); room.current?.nudgeChain(); if (steps.some((x) => x.id === 'lights')) toggle('lights', stepEl('lights')); }
  };
  useEffect(() => {
    if (!sc) { setFlat(true); setReady(true); return undefined; }
    let st: Bedroom | null = null;
    try {
      st = new Bedroom(sc, { look: save.value.look, drink: save.value.profile.caffeine === 'late' ? 'coffee' : 'tea', wakeMin: alarmMin, sound: sp.soundscape, hour12: h12 });
    } catch (e) { console.warn('bedroom failed', e); setFlat(true); setReady(true); return undefined; }
    const bed = st;
    sc.post.enabled = true;
    sc.setStage(bed);
    room.current = bed;
    setFlat(false);
    bed.onTap = (h) => onHot.current(h);
    bed.setTracking(sp.mic);
    bed.setDim(dim);
    bed.go('room', freeFor('room', isWide()));
    let alive = true;
    void bed.ready.then(() => { if (alive) setReady(true); });
    if (import.meta.env.DEV) (window as unknown as { hhBed: unknown }).hhBed = { room: bed, bed: () => goToBed(), step: (x: Step) => setStep(x) };
    return () => {
      alive = false;
      if (sc.stage === bed) sc.setStage(null); else bed.dispose();
      room.current = null;
    };
  }, [roomKey]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && stepRef.current === 'room' && !lock && !picker) close(); };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [lock, picker, busy]);

  // ---- the room follows the ritual and the plan
  useEffect(() => { room.current?.setTimes(alarmMin); }, [alarmMin, ready]);
  useEffect(() => { room.current?.setSound(sp.soundscape); }, [sp.soundscape, ready]);
  useEffect(() => { room.current?.setTracking(sp.mic); }, [sp.mic, ready]);
  useEffect(() => { if (step === 'room') room.current?.setDim(dim); }, [dim, ready, step]);
  useEffect(() => { if (step === 'room') room.current?.go('room', freeFor('room', wide)); }, [wide, step, roomKey]);

  function close() {
    if (busy) return;
    tap('ui_close', 0.5);
    panel.value = null;
  }

  // ---- 2..4: lights out, the lock, packing, the globe
  async function goToBed() {
    const bed = room.current;
    if (busy) return;
    setBusy(true);
    sound.unlock();
    haptic(14);
    sound.play('bowl', { volume: 0.4 });
    if (!sc || !bed) { await startTheNight(); return; }
    fxMoment('bedtime');
    setStep('lock');
    bed.setFree(freeFor('film', wide));
    caption('Lights out…', 'Your owl pulls the little acorn chain.');
    await bed.pullLamp();
    caption('Your owl tucks your phone into bed…', 'No more scrolling tonight.');
    await bed.playLock();
    lockedRef.current = true;
    const wakeTxt = plan.on ? fmtHM(plan.wake, h12) : 'morning';
    caption(`Locked until ${wakeTxt}.`, blockStatus.value ? 'The bedtime blocker is on guard too.' : 'Your owl keeps the key.');
    await wait(1500);
    setStep('pack');
    caption('Packing for the trip…', 'Snacks, a map, and one emergency acorn.');
    await bed.playPack(tripLook(save.value.look));
    caption('Where shall we fly tonight?');
    await wait(900);
    await transition('clouds', () => { setStep('globe'); setCap(null); });
  }

  const started = useRef(false);
  /** the phone was put to bed and padlocked on the way */
  const lockedRef = useRef(false);
  async function startTheNight() {
    if (started.current) return;
    started.current = true;
    setStep('arrive');
    const sc2 = sceneRef.current;
    try { sc2?.placeOwl('away'); } catch { /* */ }
    await startNight({ alarm: true });
    // the padlock was real: the night screen stays locked (and the blocker blocks) until the alarm
    if (lockedRef.current) setPhoneLock(true);
    panel.value = null;
  }

  const onIntoFlight = () => { void transition('dream', () => { setStep('flight'); }); };

  // ---------------------------------------------------------------- render

  if (step === 'globe') return <GlobePick onBack={() => { void transition('clouds', () => { setReady(false); setStep('room'); setBusy(false); setCap(null); setRoomKey((k) => k + 1); }); }} onGo={onIntoFlight} />;
  if (step === 'flight' || step === 'arrive') return <Flight onArrive={() => { void startTheNight(); }} arriving={step === 'arrive'} />;

  const inRoom = step === 'room';
  return (
    <div class={'bd bd-3d sf' + (inRoom ? '' : ' cine') + (ready ? ' ready' : '') + (flat ? ' flat' : '') + (wide ? ' wide' : '')} role="dialog" aria-label="Bedtime">
      <div class="bd-veil" aria-hidden="true"><Px name="moon" size={56} class="bd-veil-moon" /></div>
      {inRoom && <>
        <header class="bd-top">
          <button class="bd-back" aria-label="Back to the hollow" onClick={close}><Px name="arrow_left" size={30} /></button>
          <div class="bd-title hh-wood-sm">
            <span class="bd-kicker">{DAY_NAME[plan.day]} night</span>
            <h1>Bedtime</h1>
          </div>
        </header>

        <section class="sf-panel" aria-label="Tonight's ritual">
          <div class="sf-edge" aria-hidden="true" />
          <div class="sf-scroll">
            <div class="sf-grid">
              {/* tonight's plan, a ticket */}
              <button class="sf-ticket" onClick={openClock} aria-label="Tonight's plan: tap to adjust on the Clock">
                <Paper kind="postcard" opts={{ edge: 0.3, edgeW: 6 }} class="tk-body">
                  <div class="tk-head"><span class="tk-kicker">Tonight · {DAY_NAME[plan.day]}</span><span class="tk-stamp">{plan.on ? 'PLANNED' : 'FREE NIGHT'}</span></div>
                  <div class="tk-times">
                    <div><small>Bed</small><b>{hm2(fmtHM(plan.bed, h12))}</b></div>
                    <span class="tk-arrow"><Px name="zzz" size={30} /></span>
                    <div><small>Wake</small><b class="wake">{plan.on ? hm2(fmtHM(plan.wake, h12)) : 'sleep in'}</b></div>
                  </div>
                  <p class="tk-line">{fmtDur(plan.min * 60_000)} of sleep{smart ? <> · smart wake from {smart}</> : null}</p>
                  <p class="tk-line area"><Px name="map" size={30} />Your owl explores <b>{area?.name ?? 'the woods'}</b></p>
                  <span class="tk-hint">Tap to adjust</span>
                </Paper>
                <span class="tk-stub"><Px name="owl" size={30} /></span>
              </button>
              {!plan.on && <button class="sf-plan-it hh-btn-cream" onClick={() => { tap('stamp', 0.5); setRoutine(setNight(s.routine, plan.day, { on: true })); }}>Set an alarm for tonight</button>}

              {/* the wind-down card */}
              <div class="sf-cards">
                <span class="sf-under u1" /><span class="sf-under u2" />
                <Paper kind="notebook" opts={{ rules: 8, ruleTop: 18, margin: 14, edge: 0.15 }} class="sf-index">
                  <h3>Wind-down</h3>
                  <ul>
                    {steps.map((st) => (
                      <li class={isDone(st.id) ? 'done' : ''} data-id={st.id} key={st.id}>
                        <button class="sf-step" onClick={(e) => { if (st.id === 'breathe' && !isDone('breathe')) { startBreath(); return; } if (st.id === 'phone') { putPhoneToBed(); return; } toggle(st.id, (e.currentTarget as Element).querySelector('.box')); }}>
                          <span class="box"><PencilTick on={isDone(st.id)} /></span>
                          <span class="txt"><b>{keepRhythm(st.title)}</b><small>{st.sub}</small></span>
                          <Px name={st.sprite} size={30} />
                        </button>
                      </li>
                    ))}
                  </ul>
                  <p class="sf-count">{done.filter((d) => steps.some((x) => x.id === d)).length} of {steps.length} done</p>
                </Paper>
                <img class="sf-pencil" src={pencilURL()} alt="" />
              </div>

              {/* three cards: how to fall asleep earlier */}
              <div class="sf-tips" onClick={() => { tap('paper_flip', 0.45); setFlip(tipAt); setTimeout(() => setFlip(-1), 520); setTipAt((i) => (i + 1) % tips.length); }} role="button" aria-label="How to fall asleep earlier: tap for the next tip">
                <h4 class="sf-label">How to fall asleep earlier</h4>
                <div class="tip-stack">
                  {tips.map((t, i) => {
                    const pos = (i - tipAt + tips.length) % tips.length;
                    return (
                      <Paper kind="cream" opts={{ edge: 0.25, edgeW: 6, seed: 40 + i }} class={'tip pos' + pos + (flip === i ? ' flip' : '')} style={{ zIndex: 10 - pos }}>
                        <span class="tip-n">{i + 1}/{tips.length}</span>
                        <span class="tip-ico"><Px name={t.sprite} size={52} /></span>
                        <b>{t.title}</b>
                        <p>{t.body}</p>
                      </Paper>
                    );
                  })}
                </div>
              </div>

              {/* the sound tray */}
              <div class="sf-tray hh-wood-dark" ref={tray}>
                <div class="tray-head"><Px name="music" size={30} /><b>Falling-asleep sounds</b></div>
                <SoundTiles value={sp.soundscape} options={SOUNDSCAPES} onPick={(v) => set((x) => { x.soundscape = v; })} preview={(v) => { if (v === 'none') return 0; sound.preview(v, 5); return 5000; }} />
                {sp.soundscape !== 'none' && <div class="tray-row"><span>Fade after</span><Tags value={sp.soundscapeMin} onChange={(v) => set((x) => { x.soundscapeMin = v; })} options={[{ v: 15, label: '15m' }, { v: 30, label: '30m' }, { v: 60, label: '1h' }, { v: 0, label: 'All night' }]} /></div>}
                <div class="tray-head"><Px name="bell" size={30} /><b class="grow">Alarm</b><Toggle on={sp.alarmOn} onChange={(v) => set((x) => { x.alarmOn = v; })} label="Alarm" /></div>
                {sp.alarmOn && <>
                  <SoundTiles value={sp.alarmSound} options={ALARMS} onPick={(v) => set((x) => { x.alarmSound = v; })} preview={(v) => { sound.preview(v, 4, 'alarm'); return 4000; }} />
                  <div class="tray-row"><span>Smart wake</span><Tags value={sp.smartMin} onChange={(v) => set((x) => { x.smartMin = v; })} options={[{ v: 0, label: 'Exact' }, { v: 10, label: '10m' }, { v: 20, label: '20m' }, { v: 30, label: '30m' }]} /></div>
                </>}
              </div>

              {/* the microphone note */}
              <Paper kind="sticky" opts={{ sticky: 1, seed: 3 }} class="sf-mic">
                <div class="mic-row"><Px name="mic" size={40} /><span class="grow"><b>Your owl listens while you sleep</b><small>{import.meta.env.MODE === 'artifact' ? 'Here the night is tracked by time; the mic works in the full app.' : 'Snores, sleep talk and tossing. It all stays on this phone.'}</small></span><Toggle on={sp.mic} onChange={(v) => set((x) => { x.mic = v; })} label="Sleep tracking" /></div>
                {blockStatus.value && <p class="mic-block"><Px name="shield" size={30} />{blockStatus.value.blocking ? 'The bedtime blocker is on' : 'The bedtime blocker will switch on'}</p>}
              </Paper>
              {s.nights.length < 2 && <button class="sf-demo" onClick={() => { tap(); demoTonight(); panel.value = null; toast('A pretend night, so you can see the morning.'); }}>Try a pretend night first</button>}
            </div>
            <div class="sf-spacer" />
          </div>
          <div class="sf-foot">
            <HoldButton ms={1500} label="Hold to go to sleep" class="sf-sleep hh-btn-night" onDone={() => { if (!busy) void goToBed(); }}>
              <Px name="candle" size={40} /><span>Hold to sleep</span>
            </HoldButton>
            <p>Your owl flies off to {area?.name ?? 'the woods'}</p>
          </div>
        </section>
      </>}

      {cap && !inRoom && <div class="bd-cap" key={cap.id}><b>{cap.text}</b>{cap.sub && <small>{cap.sub}</small>}</div>}
      {!inRoom && <><i class="bd-bar t" /><i class="bd-bar b" /></>}
      {lock && <PhoneLockSheet wake={plan.wake} hour12={h12} onClose={() => { tap('ui_close', 0.4); setLock(false); }} onDone={() => { setLock(false); if (!isDone('phone')) toggle('phone', stepEl('phone')); }} />}
      {picker && <div class="sf-modal" onClick={(e) => { if (e.target === e.currentTarget) { tap('ui_close', 0.4); setPicker(false); } }}>
        <BreathePicker embedded preset={s.profile.latency === 'slow' || s.profile.latency === 'long' ? 'sleep' : undefined} onClose={() => setPicker(false)} onBegin={() => { const d = done.includes('breathe') ? done : [...done, 'breathe' as StepId]; setDone(d); saveDone(d); }} />
      </div>}
    </div>
  );
}

/** a yellow pencil: lacquered hexagonal barrel, brass ferrule, pink eraser, sharpened cedar tip (132 x 24 CSS px) */
function pencilURL() {
  return cached('pencil7', () => {
    const r = new Real(132, 24, deviceK(3), 0);
    r.part(box(16, 4, 92, 15, 1), (x, y) => tubeX(11.5, 7.5, 1)(x, y, 0) + (Math.abs(y - 11.5) < 2.6 ? 0.6 : 0), enamel('#f0b828', { gloss: 0.8 }));
    r.part(box(106, 3.5, 12, 16, 1.5), tubeX(11.5, 8, 1), metal(GOLD, { along: 'y', polish: 0.6 }));
    for (const x of [108.5, 112, 115.5]) r.carve(box(x, 3.5, 0.8, 16), 0.5, 0.4);
    r.part(box(117, 4, 13, 15, 5), tubeX(11.5, 7.5, 1), matte('#e88a8a', { spec: 0.12 }));
    r.part(polygon([[17, 4], [17, 19], [2.5, 11.5]]), (x, y) => tubeX(11.5, 7.5 * (x - 2) / 15, 1)(x, y, 0), wood('honey', { along: 'x', scale: 4 }));
    r.part(polygon([[7, 9.2], [7, 13.8], [2, 11.5]]), 1.6, matte('#3a3a40', { spec: 0.6, shin: 40 }));
    return r.url({ shadow: { dy: 2, blur: 3, a: 0.4 } });
  });
}

// ------------------------------------------------------------------ the flight from the top of the tree house

type FlyStage = 'choose' | 'launch' | 'breathe' | 'fly' | 'away';

/**
 * [flight27] The flight. Your owl waits on the lookout at the very top of the tree house while you choose how to fly:
 * "Breathe with your owl" (the slow-breathing flight, a few minutes, with a quiet question now and then) or "Just fly"
 * (about twenty-five seconds over the moonlit woods with no prompts, then the night begins). The last choice is offered
 * first. Then it takes off.
 */
function Flight(p: { onArrive: () => void; arriving: boolean }) {
  const sc = sceneRef.current;
  const s = save.value;
  const a = AREA[s.area];
  const slow = s.profile.latency === 'slow' || s.profile.latency === 'long';
  const pattern = PATTERN[slow ? 'sleep' : 'settle'] ?? PATTERN.settle;
  const remembered = s.breath.flight != null;
  const first = useMemo(() => lastFlight(save.value.breath), []);
  const [stage, setStage] = useState<FlyStage>('choose');
  const [phase, setPhase] = useState<Phase>(pattern.phases[0]);
  const [count, setCount] = useState(0);
  const [left, setLeft] = useState(FLIGHT_MIN * 60);
  const [q, setQ] = useState(0);
  const [done, setDone] = useState(false);
  const [wide, setWide] = useState(isWide());
  const ring = useRef<HTMLDivElement>(null);
  const think = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLElement>(null);
  const world = useRef<NightFlight | null>(null);
  const handed = useRef(false);

  useEffect(() => { const f = () => setWide(isWide()); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
  // the world: your owl up on its lookout at the very top of the tree house, under the stars
  useEffect(() => {
    let st: NightFlight | null = null;
    if (sc) {
      sc.post.enabled = true;
      try { st = startNightFlight(sc, tripLook(save.value.look), save.value.look); } catch (e) { console.warn('flight failed', e); }
      world.current = st;
    }
    sound.preload(['breath_in', 'breath_out', 'breath_hold']);
    if (import.meta.env.DEV) (window as unknown as { hhFlight: unknown }).hhFlight = { world: () => world.current, choose: (m: FlightMode) => choose(m), stage: () => stageRef.current };
    return () => { sound.music(null); try { st?.stop(); } catch { /* scene busy */ } };
  }, []);
  const stageRef = useRef<FlyStage>('choose');
  stageRef.current = stage;

  /** to the night screen, under a soft transition (the camera is far up in the sky) */
  const handOff = () => {
    if (handed.current) return;
    handed.current = true;
    void transition('dream', () => { p.onArrive(); });
  };

  function choose(m: FlightMode) {
    if (stageRef.current !== 'choose') return;
    tap('ui_confirm', 0.5);
    haptic(10);
    edit((x) => { x.breath.flight = m; });
    setStage('launch');
    const w = world.current;
    if (m === 'breathe') sound.music('music_breath');
    if (!w) { setStage(m === 'breathe' ? 'breathe' : 'away'); if (m === 'fly') setTimeout(handOff, 2600); return; }
    w.launch(m);
    if (m === 'fly') w.onAway = () => { setStage('away'); setTimeout(handOff, 2600); };
    // the prompts wait until your owl is up and away from the tree house
    setTimeout(() => { if (stageRef.current === 'launch') setStage(m); }, (LAUNCH.push + (m === 'breathe' ? LAUNCH.climb - 0.6 : 1.4)) * 1000);
  }

  // "Just fly": nothing to read, nothing to do; a safety net hands over if the world could not say
  useEffect(() => {
    if (stage !== 'fly') return undefined;
    const safety = setTimeout(handOff, (FLY.away + 6) * 1000);
    return () => clearTimeout(safety);
  }, [stage]);

  // "Breathe with your owl": the breathing session, its halo round your owl, the quiet questions
  useEffect(() => {
    if (stage !== 'breathe') return undefined;
    const session = new BreathSession(pattern, FLIGHT_MIN);
    session.onPhase = (ph) => {
      setPhase(ph);
      sound.play(ph.kind === 'in' ? 'breath_in' : ph.kind === 'out' ? 'breath_out' : 'breath_hold', { volume: 0.32 });
      if (ph.kind === 'in') haptic(6);
    };
    let raf = 0, last = performance.now(), lastLeft = -1, lastCount = -1, finished = false, hx = innerWidth / 2, hy = innerHeight / 2;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const b = session.step(dt);
      world.current?.setBreath(b.lung);
      if (ring.current) {
        ring.current.style.setProperty('--lung', b.lung.toFixed(3));
        // the halo breathes round your owl, following it gently
        const o = world.current?.owlScreen();
        if (o && Number.isFinite(o.x)) {
          // round your owl, but never so low that the cue under the ring runs into the question card
          const below = (innerWidth <= 600 ? 115 : 150) * (0.62 + b.lung * 0.5) + 70;
          const floor = (think.current?.getBoundingClientRect().top ?? innerHeight * 0.8) - below;
          hx += (o.x - hx) * Math.min(1, dt * 3); hy += (Math.min(o.y + 30, floor) - hy) * Math.min(1, dt * 3);
          ring.current.style.left = `${Math.round(hx)}px`; ring.current.style.top = `${Math.round(hy)}px`;
        }
      }
      const rem = Math.max(0, Math.ceil(b.total - b.elapsed));
      if (rem !== lastLeft) { lastLeft = rem; setLeft(rem); }
      if (bar.current) bar.current.style.setProperty('--p', String(Math.min(1, b.elapsed / b.total)));
      if (b.left !== lastCount) { lastCount = b.left; setCount(b.left); }
      if (b.done && !finished) { finished = true; setDone(true); sound.play('chime_sweep', { volume: 0.5 }); edit((x) => { x.breath.sessions += 1; x.breath.minutes += FLIGHT_MIN; x.breath.lastDay = dayKey(); }); }
    };
    raf = requestAnimationFrame(loop);
    const qt = setInterval(() => setQ((n) => n + 1), 36000);
    return () => { cancelAnimationFrame(raf); clearInterval(qt); };
  }, [stage]);

  // if you have dozed off by the time it lands, the night starts by itself
  useEffect(() => { if (!done) return undefined; const id = setTimeout(handOff, 9000); return () => clearTimeout(id); }, [done]);
  const r = REFLECT[q % REFLECT.length];
  const mm = Math.floor(left / 60), ss = String(left % 60).padStart(2, '0');
  const where = a?.name ?? 'the woods';
  const breatheSub = slow ? '4-7-8 breathing, about five minutes' : 'Slow breathing, about five minutes';
  const route = (eta: JSX.Element | string) => (
    <header class="bd-route">
      <div class="bd-route-in">
        <span class="from"><Px name="treehouse" size={30} />Home</span>
        <span class="track" ref={bar}><i class="fill" /><i class="owl" /></span>
        <span class="to"><Px name="map" size={30} />{a?.title ?? 'The woods'}</span>
      </div>
      <span class="eta">{eta}</span>
    </header>
  );
  return (
    <div class={'bd bd-fly fl-' + stage + (done ? ' done' : '') + (wide ? ' wide' : '')} role="dialog" aria-label="The flight">
      {stage === 'choose' && <section class="fl-pick" aria-label="How shall we fly tonight?">
        <div class="fl-head hh-wood-sm">
          <span class="bd-kicker">From the top of the tree house</span>
          <h2>How shall we fly tonight?</h2>
        </div>
        <div class="fl-opts">
          {([
            { m: 'breathe' as const, icon: 'wind', title: 'Breathe with your owl', sub: keepRhythm(breatheSub) },
            { m: 'fly' as const, icon: 'wd_feather', title: 'Just fly', sub: 'A short flight over the moonlit woods, about half a minute' },
          ]).map((o) => (
            <Paper as="button" kind="cream" opts={{ edge: 0.25, edgeW: 6, seed: o.m === 'fly' ? 12 : 11 }} class={'fl-opt' + (o.m === first ? ' sel' : '')} onClick={() => choose(o.m)} label={o.title}>
              {remembered && o.m === first && <span class="fl-last">Last time</span>}
              <span class="fl-ico"><Px name={o.icon} size={52} /></span>
              <b>{o.title}</b>
              <small>{o.sub}</small>
            </Paper>
          ))}
        </div>
      </section>}

      {(stage === 'launch' || stage === 'fly') && <div class="bd-cap fl-cap" key={stage}><b>{stage === 'launch' ? 'Up and away…' : `Off to ${where}`}</b>{stage === 'fly' && <small>Over the moonlit woods. Nothing to do but watch.</small>}</div>}
      {stage === 'away' && <div class="bd-arrive fl-bye">
        <span class="bd-kicker">Goodnight</span>
        <h1>Sleep well</h1>
        <p>Your owl flies on to {a?.title ?? 'the woods'}, and will be home with treasures by morning.</p>
      </div>}

      {stage === 'breathe' && route(done ? 'Arriving' : <><b class="num">{mm}:{ss}</b> to {where}</>)}
      {stage === 'breathe' && !done && <div class="bd-breath" ref={ring} aria-live="polite">
        <span class="ring" /><span class="ring r2" />
        <span class="cue"><b>{phase.label}</b><span class="num">{count}</span></span>
      </div>}
      {stage === 'breathe' && !done && <div class="bd-think" key={q} ref={think}>
        <b>{r.q}</b>
        <small>{r.sub}</small>
      </div>}
      {stage === 'breathe' && done && <div class="bd-arrive">
        <span class="bd-kicker">You’ve arrived</span>
        <h1>{a?.title ?? 'The woods'}</h1>
        <p>Your owl will explore while you sleep, and be home with treasures by morning. The night starts in a moment.</p>
        <button class="bd-go btn pillow night" onClick={() => { tap('ui_confirm', 0.5); handOff(); }} disabled={p.arriving}>
          <Px name="moon" size={34} class="bd-go-moon" />
          <span class="bd-go-txt"><b>Goodnight</b><small>Start the night</small></span>
        </button>
      </div>}

      {stage !== 'away' && !(stage === 'breathe' && done) && <button class="bd-skip" onClick={() => { tap('ui_tap', 0.4); handOff(); }}>Skip to sleep</button>}
      <i class="bd-bar t" /><i class="bd-bar b" />
    </div>
  );
}
