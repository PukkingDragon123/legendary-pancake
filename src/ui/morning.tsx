// The morning, in 3D cinematics: your owl flies home at dawn with a bundle (the arrival), wakes in its room as the sun
// sweeps in with last night's score, and each find opens in its own gift cinematic (the box wobbles, the lid pops, the
// furniture or outfit rises in its rarity's light). Then today's haul with the rewards, a streak strip, tomorrow's
// teaser, your owl's travel note and last night's report.
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { sound } from '../audio/sound.ts';
import { AREA, ITEM_BY_ID, RARITY_COLOR as RARITY_RAW, RARITY_NAME, TRINKET, trinketUrl, type Rarity } from '../game/catalog.ts';
import { calm } from './px/calm.js';
// [ui3] rarity colours graded into the calm palette, and their stepped pixel glows
const RARITY_COLOR = Object.fromEntries(Object.entries(RARITY_RAW).map(([k, v]) => [k, calm(v as string)])) as typeof RARITY_RAW;
const rcStyle = (r: Rarity) => ({ '--rc': RARITY_COLOR[r] }) as JSX.CSSProperties;
import { collectAdventure } from '../game/night.ts';
import { dayKey, edit, save } from '../game/store.ts';
import { nightKey, stickerFor } from '../game/routine.ts';
import type { Find } from '../game/adventure.ts';
import { PIECES } from '../owl/outfits.ts';
import { PALETTE } from '../owl/palette.ts';
import { getClip, listClips, type ClipMeta, type SleepSession, type Stage } from '../sleep/index.ts';
import { Px } from './icons.tsx';
import { fmtDur, fmtTime, Sheet, tap, toast } from './kit.tsx';
import { CountUp } from './text3d.tsx';
import { coatIcon, itemIcon, objectIcon, pieceIcon } from './portraits.ts';
import { lines, panel, say, sceneRef } from './state.ts';
import { progress } from '../game/quests.ts';
import { flyReward } from './fx.tsx';
import { voice, type Tts } from './voice.ts';
import { playArrival } from '../world/cinematics.ts';
import { playCine, worldCine } from '../world/cine/play.ts'; // [cine18]
import type { CardAction } from '../world/cine/director.ts';
import { giftBox, type GiftTone, type Reveal } from '../world/cine/props.ts';
import { isWearable, lookWith, showInRoom, tryOn } from './cinemoments.ts';
import { STICKER_ICON } from './px/sleepprops.ts';
/** [polish] the streak strip's marks are the realistic icons, not pixel stickers */
import { injectSleepFrames, Paper } from './sleepkit.tsx';
import { Postcard } from './globe/postcard.tsx'; // [postcard]
import { postcardDate } from '../game/postcards.ts';
import './morning.css';

// ------------------------------------------------------------------ the night report

const STAGE_Y: Record<Stage, number> = { awake: 0, rem: 1, light: 2, deep: 3 };
const STAGE_C: Record<Stage, string> = { awake: '#ceb39d', rem: '#938ca4', light: '#9ab0be', deep: '#516271' };

export function Hypnogram(p: { s: SleepSession; h12: boolean; compact?: boolean }) {
  const st = p.s.stages ?? [];
  if (!st.length) return null;
  const W = 320, H = p.compact ? 64 : 120, top = p.compact ? 5 : 8, rowH = p.compact ? 14 : 24, n = st.length;
  const x = (i: number) => (i / n) * W;
  let d = '';
  st.forEach((s, i) => { const y = top + STAGE_Y[s] * rowH; d += (i ? `L${x(i)} ${y}` : `M0 ${y}`) + `L${x(i + 1)} ${y}`; });
  const start = p.s.start, end = p.s.end ?? start + n * 30000;
  const hours: number[] = [];
  for (let t = Math.ceil(start / 3.6e6) * 3.6e6; t < end; t += 3.6e6) hours.push(t);
  return (
    <svg viewBox={`0 0 ${W} ${H + 18}`} width="100%" aria-label="Sleep stages through the night">
      {(['awake', 'rem', 'light', 'deep'] as Stage[]).map((k) => <g><rect x="0" y={top + STAGE_Y[k] * rowH - rowH * 0.38} width={W} height={rowH * 0.76} fill={STAGE_C[k]} opacity=".14" />{!p.compact && <text x="3" y={top + STAGE_Y[k] * rowH + 4} font-size="9" font-weight="800" fill={STAGE_C[k]} opacity=".9">{k === 'rem' ? 'REM' : k[0].toUpperCase() + k.slice(1)}</text>}</g>)}
      {st.map((s, i) => (i % 2 === 0 ? <rect x={x(i)} y={top + STAGE_Y[s] * rowH - rowH * 0.25} width={Math.max(0.6, x(i + 2) - x(i))} height={rowH * 0.5} fill={STAGE_C[s]} opacity=".55" /> : null))}
      <path d={d} fill="none" stroke="#382d22" stroke-width="2" stroke-linejoin="miter" shape-rendering="crispEdges" />
      {hours.map((t) => { const xx = ((t - start) / (end - start)) * W; return <g><line x1={xx} y1={top - 4} x2={xx} y2={H - 4} stroke="#382d22" stroke-opacity=".15" stroke-dasharray="2 3" /><text x={xx} y={H + 14} font-size="10" font-weight="700" text-anchor="middle" fill="#8f7665">{new Date(t).toLocaleTimeString([], { hour: 'numeric', hour12: p.h12 }).replace(':00', '')}</text></g>; })}
    </svg>
  );
}

const MOODS = ['Groggy', 'Meh', 'Okay', 'Good', 'Wonderful'];

function Clips(p: { id: string }) {
  const [clips, setClips] = useState<ClipMeta[]>([]);
  useEffect(() => { void listClips(p.id).then(setClips).catch(() => setClips([])); }, [p.id]);
  if (!clips.length) return null;
  const play = async (id: string) => { const b = await getClip(id); if (b) { const a = new Audio(URL.createObjectURL(b)); void a.play(); } };
  return (
    <div class="card col"><h3>Night sounds</h3>
      {clips.map((c) => <button class="row" style="text-align:left" onClick={() => { tap(); void play(c.id); }}><Px name="play" size={40} /><span class="grow">{c.kind === 'snore' ? 'Snoring' : 'Sleep talk'} · {fmtTime(c.t, save.value.settings.hour12)}</span><span class="small muted">{Math.round(c.dur ?? 0)}s</span></button>)}
    </div>
  );
}

/** Last night in Pip's journal: score seal, the ink hypnogram, four numbers, notes, your mood. */
export function NightReport(p: { s: SleepSession; onNext?: () => void; onClose?: () => void }) {
  const s = p.s, r = s.report!, h12 = save.value.settings.hour12;
  const qual = { restless: 'A restless night', okay: 'An okay night', good: 'A good night', great: 'A wonderful night' }[r.quality];
  const setMood = (n: number) => { tap('stamp', 0.5); edit((x) => { const ni = x.nights.find((y) => y.id === s.id); if (ni) ni.mood = n; }); progress('mood'); };
  const mood = save.value.nights.find((y) => y.id === s.id)?.mood;
  return (
    <Sheet title={qual} sub={new Date(s.start).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }) + (s.simulated ? ' · demo night' : '')} onClose={p.onClose}>
      <div class="journal-cover"><div class="page col gap-lg">
        <div class="row" style="gap:16px">
          <div class="seal"><div><b><CountUp value={r.score} from={0} /></b><small>SCORE</small></div></div>
          <div class="col" style="gap:2px">
            <div class="num" style="font-size:var(--t2)">{fmtDur(r.asleep)}</div>
            <div class="muted small">asleep · {fmtTime(r.asleepAt, h12)} – {fmtTime(r.wokeAt, h12)}</div>
            <div class="muted small">in bed {fmtDur(r.inBed)}{s.micUsed ? '' : ' · estimated'}</div>
          </div>
        </div>
        <Hypnogram s={s} h12={h12} />
        <div class="stats">
          <div class="stat"><b>{Math.round(r.latencyMin)} min</b><small>to fall asleep</small></div>
          <div class="stat"><b>{Math.round(r.deep * 100)}%</b><small>deep sleep</small></div>
          <div class="stat"><b>{r.awakenings}</b><small>times awake</small></div>
          <div class="stat"><b>{r.snoreMin >= 1 ? `${Math.round(r.snoreMin)} min` : 'none'}</b><small>snoring</small></div>
        </div>
        {r.notes.length > 0 && <div class="col" style="gap:6px">{r.notes.map((n) => <p class="note">“{n}”</p>)}</div>}
        <div><div class="label" style="margin-bottom:8px">How do you feel?</div>
          <div class="moods">{MOODS.map((m, i) => <button class={'mood' + (mood === i ? ' on' : '')} aria-pressed={mood === i} onClick={() => setMood(i)}><Px name={'mood' + i} size={44} /><small>{m}</small></button>)}</div>
        </div>
        <textarea class="field" placeholder="Dreams, thoughts, anything…" value={save.value.nights.find((y) => y.id === s.id)?.note ?? ''} onInput={(e) => { const v = (e.target as HTMLTextAreaElement).value; edit((x) => { const ni = x.nights.find((y) => y.id === s.id); if (ni) ni.note = v; }); if (v.trim().length > 3) progress('note'); }} />
      </div></div>
      {save.value.plus.active && <Clips id={s.id} />}
      {p.onNext && <button class="btn pillow honey big block" onClick={() => { tap('paper_flip', 0.6); p.onNext!(); }}><Px name="satchel" size={40} />See what your owl found</button>}
    </Sheet>
  );
}

// ------------------------------------------------------------------ what Pip found

export function findArt(f: { kind: string; id: string }) {
  const look = save.value.look;
  if (f.kind === 'trinket') return trinketUrl(f.id, 6);
  if (f.kind === 'item') return itemIcon(f.id);
  if (f.kind === 'piece') { const pc = PIECES.find((x) => x.id === f.id); return pc ? pieceIcon(f.id, pc.slot, look) : ''; }
  return coatIcon(f.id, PALETTE[f.id]?.skin ?? 'owl');
}
export function findName(f: { kind: string; id: string }) {
  if (f.kind === 'trinket') return TRINKET[f.id]?.name ?? f.id;
  if (f.kind === 'item') return ITEM_BY_ID[f.id]?.name ?? f.id;
  if (f.kind === 'piece') return PIECES.find((x) => x.id === f.id)?.name ?? f.id;
  return (PALETTE[f.id]?.name ?? f.id) + ' coat';
}
const RANK: Record<Rarity, number> = { common: 0, uncommon: 1, rare: 2, legendary: 3 };
const wearable = (f: Find) => f.kind === 'piece' || f.kind === 'palette' || f.kind === 'skin' || f.kind === 'species';
/** a find's picture: the 3D render, or a sprite while it is not available */
function FindArt(p: { f: Find; size: number }) {
  const u = findArt(p.f);
  return u ? <img src={u} alt="" /> : <Px name={wearable(p.f) ? 'hanger' : 'chair'} size={p.size} />;
}

// ------------------------------------------------------------------ the morning flow

type Step = 'arrive' | 'wake' | 'gifts' | 'haul';
const QUAL: Record<string, string> = { restless: 'A restless night', okay: 'An okay night', good: 'A good night', great: 'A wonderful night' };
/** the gift box's picture (the 3D present of the cinematics, inked like the icons) */
const giftArt = (tone: GiftTone) => objectIcon('gift:' + tone, () => giftBox(0.36, tone).group, 0.55, 0.4);

/**
 * [cine18] The morning, all in 3D: your owl flies home at dawn with its bundle (the arrival, on the world), then in its
 * room the sun sweeps in and it wakes in its nest, last night's score plaque springs up and the card says how many
 * presents came home; each present opens in its own gift cinematic (try a cosmetic on, or see furniture in the room,
 * straight from its card); then today's haul.
 */
export function Morning() {
  injectSleepFrames();
  const pend = save.value.pending;
  const adv = pend?.adventure;
  const night = save.value.nights.find((n) => n.id === pend?.sessionId);
  const finds = useMemo(() => [...(adv?.finds ?? [])].sort((a, b) => RANK[a.rarity] - RANK[b.rarity]), [adv]);
  const [step, setStep] = useState<Step>('arrive');
  const [report, setReport] = useState(false);
  const area = adv ? AREA[adv.area] : undefined;

  const collect = (then?: () => void) => {
    tap('coin_purse', 0.7);
    sound.play('reward_coin', { volume: 0.6 });
    const a = adv;
    if (!a) return;
    collectAdventure();
    flyReward('acorn', a.coins);
    setTimeout(() => flyReward('star', a.xp, { x: innerWidth / 2, y: innerHeight * 0.6 }), 300);
    if (a.gems) setTimeout(() => flyReward('moonstone', a.gems * 10), 600);
    const sc = sceneRef.current;
    if (sc) { sc.owl.play('hop'); sc.owl.setMood('joy', 2); const o = sc.owl.node.position; sc.fx.burst('coins', o.x, o.y + 0.8, o.z + 0.3, 14); }
    toast(`+${a.coins} acorns · +${a.xp} XP${a.gems ? ` · +${a.gems} moon gems` : ''}`);
    setTimeout(() => say(lines.morning()), 1200);
    then?.();
  };

  // 1. the arrival: your owl flies home at dawn with a bundle (on the world, under the shared director)
  useEffect(() => {
    if (step !== 'arrive') return undefined;
    let live = true;
    const fin = () => { if (!live) return; live = false; sound.play('wings_flutter', { volume: 0.4 }); setStep('wake'); };
    const sc = sceneRef.current;
    if (!sc) { const id = setTimeout(fin, 400); return () => clearTimeout(id); }
    void worldCine(sc, (done) => playArrival(sc, { onLanded: () => { sc.owl.setMood('happy', 3); sound.play('owl_hoot', { volume: 0.5 }); sc.owl.react('starry', finds.length ? 'sparkle' : 'notes', 2.4); }, onDone: done }), [[0.3, 'Your owl is flying home with a *bundle*...']], 11)
      .then(() => { if (sc.owlPlace === 'away') sc.placeOwl('porch'); fin(); });
    return () => { live = false; };
  }, [step]);

  // 2. good morning: the sun sweeps into the room, your owl wakes and stretches, last night's score springs up
  useEffect(() => {
    if (step !== 'wake') return undefined;
    let live = true;
    const next = () => { if (live) setStep(finds.length ? 'gifts' : 'haul'); };
    const sc = sceneRef.current, r = night?.report;
    if (!sc || !r) { next(); return () => { live = false; }; }
    const qual = QUAL[r.quality] ?? 'Good morning';
    const n = finds.length;
    void playCine(sc, 'wake', {
      chain: true, light: 'dawn', score: r.score, stars: r.score >= 85 ? 3 : r.score >= 65 ? 2 : 1, line1: `${fmtDur(r.asleep)} asleep`, line2: qual,
      card: {
        kicker: 'Good morning!', tone: '#ffd36b',
        title: n ? (n === 1 ? 'Your owl brought a present!' : `Your owl brought ${n} presents!`) : 'Your owl is home!',
        sub: n ? `From ${area?.name ?? 'the woods'} · ${qual.toLowerCase()}` : 'A short trip this time: sleep 5 hours or more and the sack comes home full.',
        actions: [{ label: n ? (n === 1 ? 'Open it' : 'Open them') : "See today's haul", tone: 'gold', id: 'go' }],
      },
    }).then(next);
    return () => { live = false; };
  }, [step]);

  // 3. each present in its own gift cinematic, straight from one to the next
  useEffect(() => {
    if (step !== 'gifts') return undefined;
    let live = true;
    void (async () => {
      for (let i = 0; i < finds.length && live; i++) {
        const f = finds[i], sc = sceneRef.current;
        if (!sc) break;
        const name = findName(f), last = i === finds.length - 1;
        const wear = isWearable(f.kind), item = f.kind === 'item';
        const actions: CardAction[] = [];
        if (!f.dupe && wear) actions.push({ label: 'Try it on', tone: 'green', id: 'try' });
        if (!f.dupe && item) actions.push({ label: 'Place it', tone: 'green', id: 'place' });
        actions.push({ label: last ? 'See it all' : 'Next gift', tone: 'gold', id: 'next' });
        const r = await playCine(sc, 'gift', {
          chain: true, tone: f.rarity, light: 'dawn', reward: { kind: f.kind as Reveal['kind'], id: f.id }, newLook: wear ? lookWith(f.kind, f.id) ?? undefined : undefined, // [fix25] your own owl wears it
          card: { kicker: f.dupe ? 'Another one!' : RARITY_NAME[f.rarity], tone: RARITY_COLOR[f.rarity], title: name, sub: f.dupe ? 'It waits in your storage.' : item ? 'New furniture for the hollow.' : wear ? 'Something new to wear.' : 'A treasure for the shelf.', actions },
        });
        if (!live || r.how === 'cancel') break;
        if (r.action === 'try') await tryOn(f.kind, f.id, name);
        else if (r.action === 'place' && await showInRoom(f.id, name)) { if (live) collect(() => { panel.value = 'build'; }); return; }
      }
      if (live) { sound.play('reward_quest', { volume: 0.45 }); setStep('haul'); }
    })();
    return () => { live = false; };
  }, [step]);

  if (!pend || !adv || !night) return null;
  return (
    <div class={'mr step-' + step}>
      {step === 'haul' && <div class="mr-sky" />}
      {step === 'haul' && <Haul finds={finds} night={night} onReport={() => setReport(true)} onCollect={collect} />}
      {report && <div class="mr-modal"><NightReport s={night} onClose={() => setReport(false)} /></div>}
    </div>
  );
}

/** Today's haul: the gifts on a shelf, rewards, the streak strip, tomorrow's teaser, last night. */
function Haul(p: { finds: Find[]; night: SleepSession; onReport: () => void; onCollect: (then?: () => void) => void }) {
  const s = save.value, adv = s.pending!.adventure, r = p.night.report!;
  const [tts, setTts] = useState<Tts | null>(null);
  const [reading, setReading] = useState(false);
  useEffect(() => { let on = true; void voice().then((t) => { if (on && t) { setTts(t); t.onState((st) => setReading(st.state === 'speaking' || st.state === 'paused')); } }); return () => { on = false; }; }, []);
  useEffect(() => () => tts?.stop(), [tts]);
  // the last seven mornings
  const strip = useMemo(() => {
    const by = new Map<string, SleepSession>();
    for (const n of s.nights) if (n.report) by.set(nightKey(n), n);
    return Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); const k = dayKey(d.getTime()); return { k, d, n: by.get(k) }; });
  }, [s.nights]);
  const long = r.asleep >= 7 * 3600_000;
  return (
    <div class="mr-haul">
      <div class="mr-sign hh-wood"><h2>Today's haul</h2></div>
      <div class="haul-board hh-wood-dark">
        <div class="haul-shelf">
          {p.finds.map((f) => (
            <div class="haul-item" style={rcStyle(f.rarity)}>
              <span class="art"><FindArt f={f} size={52} /></span>
              <b>{findName(f)}</b>
              <small>{f.dupe ? 'Another one' : RARITY_NAME[f.rarity]}</small>
              <button class="hh-btn-cream" onClick={() => p.onCollect(() => { panel.value = wearable(f) ? 'wardrobe' : 'build'; })}>{wearable(f) ? 'Try it on' : 'Place it'}</button>
            </div>
          ))}
          {!p.finds.length && <p class="haul-none">No presents this time, but plenty of stories.</p>}
        </div>
        {/* [ui26] the rewards on a velvet tray in a walnut frame: each one an inked 3D icon in its own pressed hollow
            over an engraved brass plate, the numbers rolling up with a soft tick */}
        <div class="haul-rewards cr-tray">
          <span class="cr-slot" style="--d:0ms"><span class="cr-well"><Px name="owlcoin" size={56} /></span><b class="cr-num">+<CountUp value={adv.coins} from={0} tick delay={500} ms={1100} /></b><small class="cr-plate">acorns</small></span>
          <span class="cr-slot" style="--d:140ms"><span class="cr-well"><Px name="star" size={52} /></span><b class="cr-num">+<CountUp value={adv.xp} from={0} delay={800} ms={900} /></b><small class="cr-plate">XP</small></span>
          {adv.gems > 0 && <span class="cr-slot" style="--d:280ms"><span class="cr-well"><Px name="moongem" size={56} /></span><b class="cr-num">+<CountUp value={adv.gems} from={0} delay={1100} ms={700} /></b><small class="cr-plate">moon gems</small></span>}
        </div>
        {/* [postcard] the first night at a place mails its postcard home */}
        {adv.postcard && AREA[adv.postcard] && (
          <div class="haul-postcard">
            <Postcard a={AREA[adv.postcard]} date={postcardDate(s, adv.postcard) ?? Date.now()} />
            <div><b>A postcard from {AREA[adv.postcard].name}!</b><small>Your first night there. It’s in your passport now; tap it to read your owl’s note.</small></div>
          </div>
        )}
      </div>

      <div class="haul-row">
        <Paper kind="cream" opts={{ edge: 0.3, seed: 8 }} class="haul-streak">
          <div class="hs-head"><b>{s.streak > 0 ? `${s.streak}-night streak` : 'A fresh start'}</b><span>best {s.bestStreak}</span></div>
          <div class="hs-days">
            {strip.map((x) => (
              <span class={'hs-day' + (x.k === dayKey() ? ' today' : '')}>
                <small>{x.d.toLocaleDateString([], { weekday: 'narrow' })}</small>
                {x.n ? <Px name={STICKER_ICON[stickerFor(x.n.report!.score)]} size={34} /> : <i />}
              </span>
            ))}
          </div>
        </Paper>
        <Paper kind="kraft" opts={{ edge: 0.25, seed: 5 }} class="haul-tease">
          <span class="tease-gift"><img src={giftArt('legendary')} width={84} height={84} alt="" draggable={false} /><b>?</b></span>
          <span class="tease-txt"><b>Tomorrow</b>{long ? 'Sleep 7h+ again and your owl looks somewhere rarer.' : 'A rarer gift if you sleep 7 hours or more.'}</span>
        </Paper>
      </div>

      <button class="haul-report" onClick={() => { tap('paper_flip', 0.5); p.onReport(); }}>
        <Paper kind="notebook" opts={{ rules: 8, ruleTop: 10, margin: 10, seed: 2 }} class="hr-paper">
          <span class="seal hr-seal"><span><b><CountUp value={r.score} from={0} /></b><small>SCORE</small></span></span>
          <span class="hr-txt"><b>{fmtDur(r.asleep)} asleep</b><small>{fmtTime(r.asleepAt, s.settings.hour12)} – {fmtTime(r.wokeAt, s.settings.hour12)}</small><Hypnogram s={p.night} h12={s.settings.hour12} compact /></span>
          <span class="hr-more">Report ›</span>
        </Paper>
      </button>

      {adv.story.length > 0 && <Paper kind="parchment" opts={{ edge: 0.5, deckle: 1, seed: 4 }} class="haul-story">
        {tts && <button class={'read-aloud icon-btn' + (reading ? ' on' : '')} aria-label={reading ? 'Stop reading' : 'Hear your owl tell it'} onClick={() => { tap('ui_tap', 0.4); if (reading) { tts.stop(); return; } tts.speak(adv.story.map((text) => ({ text, voice: 'rounded', rate: 0.92 })), { voice: 'rounded' }).catch(() => setReading(false)); }}><Px name={reading ? 'pause' : 'speaker_on'} size={40} /></button>}
        <b>From your owl's travel journal</b>
        {adv.story.map((l) => <p>{l}</p>)}
      </Paper>}

      <button class="hh-btn-gold haul-go" onClick={() => p.onCollect()}><Px name="owlcoin" size={40} />Collect and start the day</button>
    </div>
  );
}
