import { describe, expect, it } from 'vitest';
import { freshTut, TOUR, tutProgress, tutReduce, tutStep, type TutEvent, type TutState } from './tutorial.ts';

const run = (s: TutState, ...es: TutEvent[]) => es.reduce(tutReduce, s);
const at = (id: string): TutState => ({ ...freshTut(), step: TOUR.findIndex((t) => t.id === id) });

describe("the owl's tour", () => {
  it('covers every part of the game it promises', () => {
    const ids = TOUR.map((t) => t.id);
    for (const id of ['home', 'pip', 'sleep', 'clock', 'book', 'build', 'dress', 'shop', 'map', 'quests', 'rewards', 'done']) expect(ids).toContain(id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of TOUR) expect(t.say.length, t.id).toBeLessThan(140); // short lines
  });
  it('Next walks through every step and then finishes', () => {
    let s = freshTut();
    for (let i = 0; i < TOUR.length - 1; i++) { s = tutReduce(s, { type: 'next' }); expect(s.step).toBe(i + 1); expect(s.done).toBe(false); }
    s = tutReduce(s, { type: 'next' });
    expect(s.done).toBe(true);
    expect(s.skipped).toBeFalsy();
    expect(tutStep(s)).toBeNull();
    expect(tutReduce(s, { type: 'next' })).toBe(s); // finished stays finished
  });
  it('Skip ends the tour at once, and restart begins again', () => {
    const s = run(at('book'), { type: 'skip' });
    expect(s.done).toBe(true);
    expect(s.skipped).toBe(true);
    const r = tutReduce(s, { type: 'restart' });
    expect(r).toEqual(freshTut());
    expect(tutStep(r)?.id).toBe('home');
  });
  it('opening the pointed-at panel goes inside; closing it moves on', () => {
    let s = at('sleep');
    s = tutReduce(s, { type: 'panel', panel: 'shop' }); // the wrong panel: nothing happens
    expect(s.stage).toBe('point');
    s = tutReduce(s, { type: 'panel', panel: null });
    expect(s.stage).toBe('point');
    expect(tutStep(s)?.id).toBe('sleep');
    s = tutReduce(s, { type: 'panel', panel: 'sleep' });
    expect(s.stage).toBe('inside');
    s = tutReduce(s, { type: 'panel', panel: 'sleep' }); // re-renders with the same panel
    expect(s.stage).toBe('inside');
    s = tutReduce(s, { type: 'panel', panel: null });
    expect(tutStep(s)?.id).toBe('clock');
    expect(s.stage).toBe('point');
  });
  it('build mode counts as build either way, and ticks its to-dos', () => {
    let s = run(at('build'), { type: 'panel', panel: 'decorate' });
    expect(s.stage).toBe('inside');
    s = run(s, { type: 'act', ev: 'unbox' }, { type: 'act', ev: 'unbox' }, { type: 'act', ev: 'place' }, { type: 'act', ev: 'pet' });
    expect(s.ticks).toEqual(['unbox', 'place']);
    s = tutReduce(s, { type: 'panel', panel: null });
    expect(tutStep(s)?.id).toBe('dress');
    expect(s.ticks).toEqual([]);
  });
  it('tapping the owl finishes the owl step by itself', () => {
    const s = run(at('pip'), { type: 'act', ev: 'catch' });
    expect(tutStep(s)?.id).toBe('pip');
    expect(tutStep(tutReduce(s, { type: 'act', ev: 'tapPip' }))?.id).toBe('sleep');
  });
  it('reports where it is', () => {
    expect(tutProgress(freshTut())).toEqual({ at: 1, of: TOUR.length });
    expect(tutProgress(at('done')).at).toBe(TOUR.length);
  });
});
