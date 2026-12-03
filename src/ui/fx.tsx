// Moments: in-app dialogs, rewards that fly into the HUD counters, the level-up ceremony, and the
// daily quest board. These are what make actions feel like they land.
import { Letters } from './text3d.tsx'; // [font6] per-letter 3D text motion
import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { sound } from '../audio/sound.ts';
import { AREAS, ZONE_LEVEL, ZONE_NAME } from '../game/catalog.ts';
import { level, save } from '../game/store.ts';
import { Px } from './icons.tsx';
import { iconSrc } from './chrome/iconset.ts';
import { haptic, tap } from './kit.tsx';
import { sceneRef } from './state.ts';
import { owlIconAsync } from './portraits.ts';
import { RuneCircle } from './chrome/lvup.tsx';
import { openPanel } from './chrome/hud.tsx';
import { MagicBar } from './chrome/magicbar.tsx';
import { uiBurstAt } from './chrome/uifx.ts';
import { PxBurst } from './pxfx.tsx';
import { fxMoment } from './fx/moment.ts'; // [fx10]
import { playCine } from '../world/cine/play.ts'; // [cine18]

// ------------------------------------------------------------------ dialogs

interface Ask { title: string; body?: ComponentChildren; art?: string; ok: string; cancel?: string; tone?: 'honey' | 'berry' | 'night' | ''; resolve: (v: boolean) => void }
const asking = signal<Ask | null>(null);
/** A pixel dialog (the artifact frame and many webviews refuse window.confirm). */
export function ask(o: Omit<Ask, 'resolve'>): Promise<boolean> {
  return new Promise((resolve) => { tap('ui_open', 0.5); asking.value = { ...o, resolve }; });
}
export function Dialogs() {
  const a = asking.value;
  if (!a) return null;
  const done = (v: boolean) => { tap(v ? 'ui_confirm' : 'ui_back', 0.5); asking.value = null; a.resolve(v); };
  return (
    <div class="modal-back" onClick={() => done(false)}>
      <div class="modal card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        {a.art && <img class="modal-art px" src={a.art} alt="" />}
        <h2 class="center">{a.title}</h2>
        {a.body && <div class="center muted">{a.body}</div>}
        <div class="row" style="gap:6px;margin-top:4px">
          {a.cancel !== '' && <button class="btn soft grow" onClick={() => done(false)}>{a.cancel ?? 'Not now'}</button>}
          <button class={'btn pillow grow ' + (a.tone ?? 'honey')} onClick={() => done(true)}>{a.ok}</button>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ flying rewards

interface Flyer { id: number; icon: string; x: number; y: number; tx: number; ty: number; delay: number; spin: number; lift: number }
const flyers = signal<Flyer[]>([]);
let fid = 0;
// [shop] which icon flies and which HUD chip it lands in: acorns ('coin', legacy 'acorn') fly into [data-chip="coin"],
// moon gems ('gem', legacy 'moonstone') into [data-chip="gem"]. [ui26] the inked 3D icons (never sprite pixels), each
// on its own smooth arc: a pop up out of where it was earned, a turn in the air, then a swoop into the counter.
const FLY: Record<string, { icon: string; chip: string; gem?: boolean }> = {
  coin: { icon: 'owlcoin', chip: 'coin' }, acorn: { icon: 'owlcoin', chip: 'coin' },
  gem: { icon: 'moongem', chip: 'gem', gem: true }, moonstone: { icon: 'moongem', chip: 'gem', gem: true },
  star: { icon: 'star', chip: 'star' },
};
/** Icons arc from a screen point into the matching HUD counter, which bumps (and ticks) as each one lands. */
export function flyReward(kind: 'coin' | 'gem' | 'star' | 'acorn' | 'moonstone', count: number, from?: { x: number; y: number }) {
  const fly = FLY[kind] ?? FLY.coin;
  const target = document.querySelector(`[data-chip="${fly.chip}"]`) as HTMLElement | null;
  const r = target?.getBoundingClientRect();
  const has = !!r && r.width > 0;
  const tx = has ? r!.left + r!.width / 2 : kind === 'star' ? 70 : innerWidth - 60, ty = has ? r!.top + r!.height / 2 : 40;
  const f = from ?? { x: innerWidth / 2, y: innerHeight * 0.55 };
  const n = Math.min(12, Math.max(3, Math.round(count / 10)));
  const list: Flyer[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.6;
    list.push({ id: ++fid, icon: fly.icon, x: f.x + Math.cos(a) * (18 + Math.random() * 40), y: f.y + Math.sin(a) * (10 + Math.random() * 26), tx, ty, delay: i * 65, spin: (Math.random() - 0.5) * 300, lift: 50 + Math.random() * 60 });
  }
  flyers.value = [...flyers.value, ...list];
  list.forEach((fl, i) => setTimeout(() => {
    sound.play(fly.gem ? 'reward_gem' : 'reward_coin', { volume: 0.3, rate: 1 + i * 0.035, gap: 40 });
    if (i % 2 === 0) sound.play('tick_brass', { volume: 0.18, rate: 1.4 + i * 0.04, gap: 30 });
    target?.classList.remove('bump'); void target?.offsetWidth; target?.classList.add('bump');
    haptic(4);
  }, fl.delay + FLY_MS - 40));
  setTimeout(() => { flyers.value = flyers.value.filter((x) => !list.includes(x)); }, n * 65 + FLY_MS + 200);
}
const FLY_MS = 900;
/** one icon on its arc (Web Animations: a quadratic path sampled into keyframes, eased, turning as it goes) */
function FlyerImg(p: { f: Flyer; size: number }) {
  const { f } = p;
  const k = Math.min(4, Math.max(1, Math.round(devicePixelRatio || 1)));
  const src = iconSrc(f.icon, Math.round(p.size * k), k);
  useEffect(() => {
    const el = document.getElementById('fly' + f.id);
    if (!el || !el.animate) return;
    const cx = (f.x + f.tx) / 2 + (f.x < f.tx ? -60 : 60), cy = Math.min(f.y, f.ty) - f.lift - 40;
    const kf: Keyframe[] = [];
    const N = 14;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      // hold a beat where it popped out, then travel
      const u = t < 0.22 ? 0 : (t - 0.22) / 0.78, e = u * u * (3 - 2 * u);
      const pop = t < 0.22 ? Math.sin((t / 0.22) * Math.PI * 0.5) : 1;
      const x = (1 - e) * (1 - e) * f.x + 2 * (1 - e) * e * cx + e * e * f.tx - f.x;
      const y = (1 - e) * (1 - e) * f.y + 2 * (1 - e) * e * cy + e * e * f.ty - f.y - (t < 0.22 ? 26 * pop : 26 * (1 - e));
      const s = t < 0.22 ? 0.3 + 0.95 * pop : 1.25 - 0.6 * e;
      kf.push({ transform: `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${(f.spin * t).toFixed(1)}deg) scale(${s.toFixed(3)})`, opacity: t === 0 ? 0 : t > 0.97 ? 0.4 : 1, offset: t });
    }
    const a = el.animate(kf, { duration: FLY_MS, delay: f.delay, easing: 'linear', fill: 'both' });
    return () => a.cancel();
  }, []);
  return src ? <img id={'fly' + f.id} class="flyer" src={src} width={p.size} height={p.size} alt="" style={{ left: `${f.x - p.size / 2}px`, top: `${f.y - p.size / 2}px` }} /> : null;
}
export function Flyers() {
  return (
    <div class="flyers" aria-hidden="true">
      {flyers.value.map((f) => <FlyerImg key={f.id} f={f} size={f.icon === 'star' ? 34 : 38} />)}
    </div>
  );
}

// ------------------------------------------------------------------ level-up ceremony

export const ceremony = signal<{ level: number } | null>(null);
// [chrome] the ceremony: a rune circle draws itself in while the magic bar overflows, then a breath of
// golden light and a ring of light round the rune medallion with the new level, Pip, and what just opened up.
export function Ceremony() {
  const c = ceremony.value;
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (!c) return;
    setStep(0);
    sound.play('tp_shimmer', { volume: 0.45 });
    const ts = [
      setTimeout(() => {
        setStep(1);
        sound.play('reward_levelup', { volume: 0.7 });
        const x = innerWidth / 2, y = innerHeight * 0.4;
        // [fx10] light, golden motes and gold-leaf flakes round the medal (once it is in place), golden motes round Pip
        requestAnimationFrame(() => fxMoment('levelup', document.querySelector('.lvup-medal') ?? { x, y }));
        sceneRef.current?.owl.play('dance');
      }, 1150),
      setTimeout(() => setStep(2), 2000),
    ];
    return () => ts.forEach(clearTimeout);
  }, [c?.level]);
  if (!c) return null;
  const zone = (Object.entries(ZONE_LEVEL) as [keyof typeof ZONE_LEVEL, number][]).find(([, l]) => l === c.level);
  const area = AREAS.find((a) => a.level === c.level);
  return (
    <div class={'lvup' + (step === 0 ? ' pre' : '')} onClick={() => step > 1 && (ceremony.value = null)}>
      <div class="lvup-stack">
        {step > 0 && <PxBurst class="lvup-rays" size={Math.min(900, Math.max(innerWidth, innerHeight) * 1.1)} scale={3} color="#d3cce0" glow="#f1d39a" rays={14} alpha={0.32} />}
        <RuneCircle n={120} drawMs={1000} />
        <div class="lvup-medal"><Px name="medal" size={144} /><b style="margin-top:-14px">{c.level}</b></div>
        <div class="lvup-title"><Letters text={`Level ${c.level}!`} mode="type" /></div>
        {step === 0 && <div class="lvup-bar spill"><MagicBar level={c.level - 1} into={62} need={100} overflow w={56} big /></div>}
        {step > 0 && <CeremonyOwl />}
      </div>
      {step > 1 && (
        <div class="lvup-card" onClick={(e) => e.stopPropagation()}>
          <h3>Your owl is growing up!</h3>
          {zone && <div class="lvup-unlock"><Px name="treehouse" size={40} /><span>New room unlocked: <b>{ZONE_NAME[zone[0]]}</b></span></div>}
          {area && <div class="lvup-unlock"><Px name="map" size={40} /><span>New place to explore: <b>{area.name}</b></span></div>}
          {!zone && !area && <div class="lvup-unlock"><Px name="sparkle" size={40} /><span>Rarer treasures turn up on adventures now.</span></div>}
          <div class="row" style="gap:6px">
            {zone && <button class="btn soft grow" onClick={() => { ceremony.value = null; openPanel('decorate'); }}>Go see</button>}
            {area && !zone && <button class="btn soft grow" onClick={() => { ceremony.value = null; openPanel('map'); }}>Open map</button>}
            <button class="btn pillow honey grow" onClick={(e) => { tap(); uiBurstAt(e.currentTarget as Element, 'stars', 8); ceremony.value = null; }}>Hooray!</button>
          </div>
        </div>
      )}
    </div>
  );
}
/** The owl at the ceremony: a smooth render of the 3D model [polish] (no pixel re-sampling, no 2D owl drawing). */
function CeremonyOwl() {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let live = true;
    void owlIconAsync(save.value.look, 'full').then((u) => { if (live && u) setUrl(u); }).catch(() => { /* no WebGL */ });
    return () => { live = false; };
  }, []);
  return <div class="lvup-owl">{url && <img src={url} alt="" />}</div>;
}
let lastLevel = level.value.level;
/** Call once at boot: shows the ceremony whenever the level goes up. */
export function watchLevel() {
  level.subscribe((l) => { if (l.level > lastLevel) void levelCine(l.level); lastLevel = l.level; });
}
/** [cine18] the level-up cinematic (3D: runes, a beam of light, Pip spins up, the level medallion); its end card says
 * what opened up and offers to go and see it. */
export async function levelCine(lv: number) {
  const zone = (Object.entries(ZONE_LEVEL) as [keyof typeof ZONE_LEVEL, number][]).find(([, x]) => x === lv);
  const area = AREAS.find((a) => a.level === lv);
  const sub = zone ? `New room unlocked: ${ZONE_NAME[zone[0]]}` : area ? `New place to explore: ${area.name}` : 'Rarer treasures turn up on adventures now.';
  const actions = [...(zone ? [{ label: 'Go see', tone: 'green' as const, id: 'room' }] : area ? [{ label: 'Open map', tone: 'green' as const, id: 'map' }] : []), { label: 'Hooray!', tone: 'gold' as const, id: 'ok' }];
  const r = await playCine(sceneRef.current, 'levelup', { level: lv, title: 'Your owl is growing up!', card: { kicker: `Level ${lv}`, tone: '#ffd36b', title: 'Your owl is growing up!', sub, actions } });
  if (r.how === 'cancel' && !sceneRef.current) { ceremony.value = { level: lv }; return; }
  if (r.action === 'room') openPanel('decorate');
  if (r.action === 'map') openPanel('map');
}

// the quest board lives in questboard.tsx

// dev and screenshot hooks
if (typeof window !== 'undefined') (window as unknown as { hhFx: unknown }).hhFx = { ask, ceremony, flyReward };
