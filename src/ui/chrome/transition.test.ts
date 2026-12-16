// [trans27] Every change of place plays one of the twenty transitions, each half unhurried but never slow.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Panel } from '../state.ts';

// the module reaches the game's night clock, which listens on window: a bare stand-in is enough here
const g = globalThis as unknown as { window?: unknown };
g.window ??= Object.assign(globalThis, { addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; } });
let T: typeof import('./transition.ts');
beforeAll(async () => { T = await import('./transition.ts'); });
const panelTransition = (a: Panel, b: Panel) => T.panelTransition(a, b);
const transitionTiming = (k: Parameters<typeof T.transitionTiming>[0]) => T.transitionTiming(k);

const PANELS: Panel[] = [null, 'sleep', 'clock', 'book', 'build', 'shop', 'wardrobe', 'map', 'quests', 'settings', 'breathe', 'profile'] as Panel[];

describe('transitions', () => {
  it('has twenty kinds, each half 0.5 to 1.0 s', () => {
    expect(T.TRANSITION_KINDS.length).toBe(20);
    for (const k of T.TRANSITION_KINDS) {
      const [a, b] = transitionTiming(k);
      expect(a).toBeGreaterThanOrEqual(0.5); expect(a).toBeLessThanOrEqual(1.0);
      expect(b).toBeGreaterThanOrEqual(0.5); expect(b).toBeLessThanOrEqual(1.0);
    }
  });
  it('plays one of them for every change of place, and none for no change', () => {
    for (const from of PANELS) for (const to of PANELS) {
      const t = panelTransition(from, to);
      if (from === to) { expect(t).toBeNull(); continue; }
      expect(t).not.toBeNull();
      expect(T.TRANSITION_KINDS).toContain(t![0]);
    }
  });
  it('gives the places their own: the moon to sleep, a page to the book, shutters to the shop, clouds to the map', () => {
    expect(panelTransition(null, 'sleep' as Panel)![0]).toBe('moon');
    expect(panelTransition(null, 'book' as Panel)![0]).toBe('page');
    expect(panelTransition(null, 'shop' as Panel)![0]).toBe('shutters');
    expect(panelTransition(null, 'map' as Panel)![0]).toBe('clouds');
    expect(panelTransition('clock' as Panel, null)![1].reverse).toBe(true);
  });
});
