// [cine18] Play a cinematic by name on the live scene: the bars slide in at once, the set is built and loaded, a dip to
// black, then it takes the screen (the stage underneath is kept, not disposed) and gives it back at the end.
import { save } from '../../game/store.ts';
import type { Scene, Stage } from '../scene.ts';
import { Director, type CineScript, type EndHow } from './director.ts';
import { disposeProps } from './props.ts';
import { buyScene, giftScene, levelScene, questScene, unlockScene, wakeScene, type SceneOpts } from './scenes.ts';
import { CineSet, type Light } from './set.ts';

export type CineName = 'gift' | 'wake' | 'levelup' | 'quest' | 'buy' | 'unlock';
export const CINES: CineName[] = ['gift', 'wake', 'levelup', 'quest', 'buy', 'unlock'];
const SCRIPTS = { gift: giftScene, wake: wakeScene, levelup: levelScene, quest: questScene, buy: buyScene, unlock: unlockScene };

export function lightNow(): Light {
  const h = new Date().getHours() + new Date().getMinutes() / 60;
  return h < 6 || h >= 20 ? 'night' : h < 8.5 ? 'dawn' : 'day';
}

export async function playCine(sc: Scene | null, name: CineName, o: SceneOpts & { light?: Light; /** straight on from another cinematic: start dipped to black with the bars already in */ chain?: boolean } = {}): Promise<{ how: EndHow; action: string | null }> {
  const dir = new Director(null, { dip: o.chain });
  if (!sc) { dir.cancel(); return dir.finished; }
  let set: CineSet | null = null, prev: Stage | null = null, swapped = false;
  const restore = () => {
    // give the screen back (unless something else took it meanwhile)
    if (swapped) { if (sc.stage === set) { sc.stage = prev; prev?.resize?.(innerWidth, innerHeight); } swapped = false; }
    set?.dispose(); disposeProps();
  };
  try {
    set = new CineSet(sc.renderer, name === 'buy' ? 'workshop' : 'room', o.light ?? (name === 'wake' ? 'dawn' : lightNow()), { look: save.value.look, tier: sc.tier, skip: [o.reward?.id ?? '', ...(o.extra ?? []).map((r) => r.id)] });
    await set.ready;
    const script = await SCRIPTS[name](set, dir, o);
    if (dir.done) { restore(); return dir.finished; }
    dir.dip(true);
    await new Promise((r) => setTimeout(r, 220));
    prev = sc.stage;
    sc.stage = set; swapped = true;
    set.resize(innerWidth, innerHeight);
    const end = script.end;
    script.end = (how, action) => { try { end?.(how, action); } finally { restore(); } };
    set.director = dir;
    dir.load(script);
    dir.tick(0);
    setTimeout(() => dir.dip(false), 60);
  } catch (e) {
    console.warn('cinematic failed', name, e);
    restore();
    dir.cancel();
  }
  return dir.finished;
}

/**
 * A cinematic that plays on the live world (the departure at bedtime, the arrival at dawn) under the shared director:
 * the same letterbox bars, typed captions and tap-to-skip as the 3D scenes. `start(onDone)` begins it and returns its
 * cancel; a tap cancels it (it puts everything where it ends up) and the director finishes. Resolves when it is over.
 */
export function worldCine(sc: Scene | null, start: (onDone: () => void) => () => void, captions: [number, string][], maxDur = 16): Promise<{ how: EndHow; action: string | null }> {
  const dir = new Director(null);
  if (!sc) { dir.cancel(); return dir.finished; }
  let cancel: (() => void) | null = null;
  const tick = (dt: number) => dir.tick(dt);
  const script: CineScript = {
    dur: maxDur, captions,
    frame() { /* the world cinematic moves its own camera */ },
    skip() { const c = cancel; cancel = null; try { c?.(); } catch { /* */ } script.dur = 0; },
    end(how) { sc.tickers.delete(tick); if (how === 'cancel') { const c = cancel; cancel = null; try { c?.(); } catch { /* */ } } },
  };
  dir.load(script);
  sc.tickers.add(tick);
  try { cancel = start(() => { cancel = null; script.dur = 0; }); } catch (e) { console.warn('world cinematic failed', e); script.dur = 0; }
  // a world that is not stepping (hidden tab, a stage up) must not leave the overlay up for ever
  setTimeout(() => { if (!dir.done) { script.skip!(); dir.tick(0); if (!dir.done) dir.cancel(); } }, (maxDur + 4) * 1000);
  return dir.finished;
}
