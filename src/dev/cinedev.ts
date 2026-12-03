// [cine18] Dev page for the 3D cinematics (dev-cine.html): plays one by name without the boot clock or the intro.
//   ?scene=gift|wake|levelup|quest|buy|unlock   which one (default gift)
//   &light=day|dawn|night                        the set's light (default: each scene's own)
//   &reward=item:moonlamp|piece:wizard|palette:snowy|trinket:<id>|coins:120|gems:30|xp:1   the reward shown
//   &tone=common|uncommon|rare|legendary|kraft   the gift paper
//   &world=1                                     run on the real world Scene (to check it comes back cleanly afterwards)
//   &hour=9                                      the world's hour (world=1)
//   &grab=1                                      quick mode for frame grabs: nothing runs on its own; call
//                                                `await cine.seek(t)` to step the cinematic to t seconds (fixed 30 fps
//                                                steps) and draw that one frame, then screenshot
//   &tier=high|medium|low
//   ?flow=morning                                the whole morning (arrival, wake, a gift per find, try-on / place, the haul)
//                                                on a demo night, as the game runs it (add &world=1 for the arrival)
// window.cine also has: tap() (the overlay's skip tap), choose(id) (an end-card button), state() (t, done, holding, card).
import * as THREE from 'three';
import { h, render } from 'preact';
import '../ui/style.css';
import '../ui/sleep.css'; // the shared hh-btn-* buttons (the morning flow uses them)
import { installArtPx } from '../gfx/artpx.ts';
import { loadTextures } from '../ui/real/tex.ts';
import { installRealSkin } from '../ui/real/skin.ts';
import { installIconSet } from '../ui/chrome/iconset.ts';
import { fontReady } from '../ui/font.ts';
import { installText3D } from '../ui/text3d.tsx';
import { CineView } from '../ui/cineview.tsx';
import { Post } from '../world/post.ts';
import type { Scene, Stage } from '../world/scene.ts';
import { setMaxAnisotropy, smoothMaterials } from '../gfx/surface.ts';
import { save } from '../game/store.ts';
import { current, chooseCine, skipCine, cineUI } from '../world/cine/director.ts';
import { CINES, playCine, type CineName } from '../world/cine/play.ts';
import { sceneRef } from '../ui/state.ts';
import { Morning } from '../ui/morning.tsx';
import { demoTonight } from '../game/night.ts';
import { lootTable } from '../game/catalog.ts';
import { edit } from '../game/store.ts';
import type { Reveal } from '../world/cine/props.ts';
import type { SceneOpts } from '../world/cine/scenes.ts';
import type { Light } from '../world/cine/set.ts';
import type { GiftTone } from '../world/cine/props.ts';

const q = new URLSearchParams(location.search);
const name = (CINES.includes(q.get('scene') as CineName) ? q.get('scene') : 'gift') as CineName;
const grab = q.has('grab');
const useWorld = q.has('world');
const tier = (q.get('tier') as 'high' | 'medium' | 'low' | null) ?? 'high';
const bar = document.getElementById('bar')!;

function parseReward(s: string | null): Reveal | undefined {
  if (!s) return undefined;
  const [kind, id] = s.split(':');
  if (kind === 'coins') return { kind: 'coins', id: 'acorns', n: +id || 120 };
  if (kind === 'gems') return { kind: 'gems', id: 'gems', n: +id || 30 };
  if (kind === 'sack') return { kind: 'sack', id: 'acorns', n: +id || 500 };
  if (kind === 'xp') return { kind: 'xp', id: 'xp' };
  return { kind: kind as Reveal['kind'], id };
}

/** Each scene as the game calls it (the same captions, cards and rewards). */
function optsFor(n: CineName): SceneOpts & { light?: Light } {
  const reward = parseReward(q.get('reward'));
  const tone = (q.get('tone') as GiftTone | null) ?? undefined;
  switch (n) {
    case 'gift': return { tone: tone ?? 'rare', reward: reward ?? { kind: 'item', id: 'moonlamp' }, card: { kicker: 'Rare', tone: '#a8d0ff', title: 'Moon Lamp', actions: [{ label: 'Lovely!', tone: 'gold' }] } };
    case 'wake': return { score: 86, stars: 3, line1: '7h 42m asleep', line2: 'A wonderful night', card: { kicker: 'Good morning!', tone: '#ffd36b', title: 'A wonderful night', sub: '7h 42m asleep · score 86', actions: [{ label: 'See what your owl found', tone: 'gold' }] } };
    case 'levelup': return { level: 5, title: 'Your owl is growing up!', card: { kicker: 'Level 5', tone: '#ffd36b', title: 'Your owl is growing up!', sub: 'New room unlocked: the Loft', actions: [{ label: 'Go see', tone: 'green', id: 'room' }, { label: 'Hooray!', tone: 'gold', id: 'ok' }] } };
    case 'quest': return { title: 'Three cozy nights', line1: '+60 acorns · +2 moon gems · +40 XP', reward: reward ?? { kind: 'coins', id: 'acorns', n: 60 }, extra: [{ kind: 'gems', id: 'gems', n: 20 }], card: { kicker: 'Quest complete', tone: '#ffd36b', title: 'Three cozy nights', sub: '+60 acorns · +2 moon gems · +40 XP', rewards: [{ icon: 'owlcoin', n: 60, label: 'acorns' }, { icon: 'moongem', n: 2, label: 'moon gems' }, { icon: 'star', n: 40, label: 'XP' }], actions: [{ label: 'Hooray!', tone: 'gold' }] } };
    case 'buy': return { reward: reward ?? { kind: 'item', id: 'armchair' }, card: { kicker: 'Yours!', tone: '#ffd36b', title: 'Armchair', sub: 'Thank you kindly!', actions: [{ label: 'Place it', tone: 'green', id: 'place' }, { label: 'Lovely!', tone: 'gold', id: 'ok' }] } };
    case 'unlock': {
      const r = reward ?? { kind: 'piece', id: 'wizard' };
      const look = r.kind === 'piece' ? { ...save.value.look, outfit: { ...save.value.look.outfit, head: r.id } } : undefined;
      return { reward: r, newLook: look as SceneOpts['newLook'], card: { kicker: 'New!', tone: '#ffd36b', title: r.kind === 'piece' ? 'Wizard Hat' : 'Armchair', actions: [{ label: 'Lovely!', tone: 'gold' }] } };
    }
  }
}

interface Driver { sc: Scene; step(dt: number, draw: boolean): void; time: number }

async function liteDriver(canvas: HTMLCanvasElement): Promise<Driver> {
  const r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false });
  r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  r.setSize(innerWidth, innerHeight, false);
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.NoToneMapping;
  setMaxAnisotropy(r);
  const post = new Post(r, tier);
  post.resize(innerWidth, innerHeight);
  const sc = { renderer: r, tier, stage: null as Stage | null, post, tickers: new Set<(dt: number, t: number) => void>(), view: 'home', setView(v: string) { sc.view = v; } };
  addEventListener('resize', () => { r.setSize(innerWidth, innerHeight, false); post.resize(innerWidth, innerHeight); sc.stage?.resize?.(innerWidth, innerHeight); });
  let casterT = 0;
  const d: Driver = {
    sc: sc as unknown as Scene, time: 0,
    step(dt, draw) {
      d.time += dt;
      const st = sc.stage;
      if (!st) { for (const f of sc.tickers) f(dt, d.time); if (draw) { r.setRenderTarget(null); r.setClearColor(0x1a120c); r.clear(); } return; }
      if ((casterT -= dt) <= 0) { casterT = 2; smoothMaterials(st.scene); }
      st.update(dt, d.time);
      if (draw) post.render(st.scene, st.camera, d.time, st.look ?? {});
    },
  };
  return d;
}

async function worldDriver(canvas: HTMLCanvasElement): Promise<Driver> {
  const { Scene } = await import('../world/scene.ts');
  const sc = new Scene(canvas, save.value.look, tier);
  sc.setFurniture({ g_back: 'nestbed', g_left: 'moonlamp', g_right: 'bookshelf', g_mid: 'roundrug', w_back: 'cuckoo', g_frontL: 'fernpot' });
  if (q.get('hour')) sc.setHour(+q.get('hour')!);
  sc.snapCamera();
  for (let i = 0; i < 40; i++) sc.step(1 / 30, false);
  addEventListener('resize', () => sc.resize());
  const d: Driver = { sc, time: 0, step(dt, draw) { d.time += dt; sc.step(dt, draw); } };
  return d;
}

const frames = () => new Promise<void>((res) => requestAnimationFrame(() => requestAnimationFrame(() => res())));

// count texture loads in flight (TextureLoader goes through the default manager)
let pending = 0;
{
  const mgr = THREE.DefaultLoadingManager, a = mgr.itemStart.bind(mgr), b = mgr.itemEnd.bind(mgr), c = mgr.itemError.bind(mgr);
  mgr.itemStart = (u) => { pending++; a(u); };
  mgr.itemEnd = (u) => { pending = Math.max(0, pending - 1); b(u); };
  mgr.itemError = (u) => { pending = Math.max(0, pending - 1); c(u); };
}

async function main() {
  installArtPx();
  await loadTextures();
  installRealSkin();
  await Promise.race([installIconSet(), new Promise((r) => setTimeout(r, 2500))]);
  await fontReady();
  installText3D();
  const canvas = document.getElementById('world') as HTMLCanvasElement;
  const drv = useWorld ? await worldDriver(canvas) : await liteDriver(canvas);
  const W = window as unknown as Record<string, unknown>;
  if (q.get('flow') === 'morning') {
    // a demo night with three finds: furniture, something to wear, a rare piece of furniture
    sceneRef.current = drv.sc;
    edit((x) => { x.onboarded = true; });
    demoTonight();
    const t = lootTable('woods');
    const item = t.find((e) => e.kind === 'item')!, piece = t.find((e) => e.kind === 'piece') ?? t[1], item2 = t.filter((e) => e.kind === 'item')[3] ?? t[2];
    edit((x) => { if (x.pending) { x.pending.adventure.finds = [{ ...item, rarity: 'common' }, { ...piece, rarity: 'rare' }, { ...item2, rarity: 'legendary' }]; x.pending.adventure.gems = 2; } });
    render(h('div', { class: 'layer' }, h(Morning, {}), h(CineView, {})), document.getElementById('ui')!);
    W.drv = drv;
    W.flow = { state: () => ({ step: document.querySelector('.mr')?.className ?? '', t: current?.t ?? -1, card: cineUI.value?.card?.title ?? null, actions: cineUI.value?.card?.actions.map((a) => a.id ?? a.label) ?? [] }), choose: (id: string) => chooseCine(id), tap: () => skipCine() };
    let last = performance.now();
    const loop = (now: number) => { requestAnimationFrame(loop); const dt = Math.min(0.1, (now - last) / 1000); last = now; drv.step(dt, true); };
    requestAnimationFrame(loop);
    return;
  }
  render(h('div', { class: 'layer' }, h(CineView, {})), document.getElementById('ui')!);
  let result: { how: string; action: string | null } | null = null;
  const o = optsFor(name);
  const light = q.get('light') as Light | null;
  if (light) o.light = light;
  const t0 = performance.now();
  const play = () => { result = null; return playCine(drv.sc, name, o).then((r) => { result = r; console.log('[cine] finished', name, r.how, r.action); }); };
  void play();
  // the set loads (models, textures); wait for the director to take the screen and the textures to arrive
  await new Promise<void>((res) => { const id = setInterval(() => { if ((current?.s && drv.sc.stage) || result) { clearInterval(id); res(); } }, 50); });
  await new Promise<void>((res) => { let n = 0; const id = setInterval(() => { if (pending > 0) n = 0; else if (++n > 5) { clearInterval(id); res(); } }, 100); });
  console.log('[cine] ready', name, Math.round(performance.now() - t0), 'ms');
  let last = performance.now();
  const cine = {
    ready: true,
    name,
    /** step to t seconds into the cinematic (fixed 30 fps steps, drawing only the last) */
    async seek(t: number) {
      const dir = current;
      let guard = 0;
      while (dir && !dir.done && !dir.holding && dir.t < t - 1e-4 && guard++ < 2000) drv.step(1 / 30, false);
      drv.step(1 / 30, true);
      await frames();
      return cine.state();
    },
    /** run n frames drawing each (for checks after the end) */
    async run(n: number) { for (let i = 0; i < n; i++) drv.step(1 / 30, i === n - 1); await frames(); return cine.state(); },
    tap() { skipCine(); drv.step(1 / 30, true); return cine.state(); },
    choose(id: string) { chooseCine(id); drv.step(1 / 30, true); return cine.state(); },
    replay() { void play(); },
    state() { const d = current; return { t: d?.t ?? -1, done: d?.done ?? true, holding: d?.holding ?? false, card: cineUI.value?.card?.title ?? null, result, stage: !!drv.sc.stage && drv.sc.stage !== null }; },
  };
  W.cine = cine;
  W.drv = drv;
  if (grab) return;
  const loop = (now: number) => {
    requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    drv.step(dt, true);
    const s = cine.state();
    bar.textContent = `${name}  t=${s.t.toFixed(2)}${s.holding ? ' (card)' : ''}${s.result ? ' done' : ''}`;
  };
  requestAnimationFrame(loop);
}

void main();
