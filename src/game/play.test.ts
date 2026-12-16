import { describe, expect, it } from 'vitest';
import { addBond, attempt, BOND_DAY, BOND_LEVELS, bondInfo, chanceOf, cleanPlay, emotesOpen, energyLeft, energyMax, freshPlay, masteredTricks, restedOf, SPELLS, starsOf, starXp, treat, TRICK, TRICKS, trickOpen, type PlaySave, type TryCtx } from './play.ts';
import { SHAPES } from './gesture.ts';

const day = '2026-12-16';
const ctx = (o: Partial<TryCtx> = {}): TryCtx => ({ day, night: 'n1', rested: false, ...o });
/** dice that always roll the given numbers in turn */
const dice = (...v: number[]) => { let i = 0; return () => v[i++ % v.length]; };
const withBond = (b: number): PlaySave => ({ ...freshPlay(), bond: b });

describe('play: the save record', () => {
  it('cleans a missing or broken record to a fresh one', () => {
    expect(cleanPlay(undefined)).toEqual(freshPlay());
    expect(cleanPlay('nonsense')).toEqual(freshPlay());
    const c = cleanPlay({ bond: -5, bondDay: 'x', bondToday: 999, tricks: { sit: { xp: 3, tries: 4, wins: 9 }, fly: { xp: 1 }, wave: 'x' }, energy: { day: '2026-12-01', night: 7, used: 400 }, pets: 3.6, cast: ['circle', 'circle', 'nope'] });
    expect(c.bond).toBe(0);
    expect(c.bondDay).toBe('');
    expect(c.bondToday).toBe(BOND_DAY);
    expect(c.tricks).toEqual({ sit: { xp: 3, tries: 4, wins: 4 } });
    expect(c.energy).toEqual({ day: '2026-12-01', night: '', used: 99 });
    expect(c.pets).toBe(4);
    expect(c.cast).toEqual(['circle']);
  });
  it('keeps a good record as it is', () => {
    const p: PlaySave = { ...freshPlay(), bond: 52.5, bondDay: day, bondToday: 10, tricks: { hop: { xp: 7.5, tries: 6, wins: 3 } }, energy: { day, night: 'n1', used: 3 }, pets: 12, spells: 4, cast: ['star', 'heart'] };
    expect(cleanPlay(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });
});

describe('play: bond', () => {
  it('climbs through the titles', () => {
    expect(bondInfo(0)).toMatchObject({ level: 0, title: 'New friends', next: 'Getting cosy' });
    expect(bondInfo(BOND_LEVELS[4].at).title).toBe('Best friends');
    const top = bondInfo(9999);
    expect(top.level).toBe(BOND_LEVELS.length - 1);
    expect(top.next).toBeNull();
    for (const l of BOND_LEVELS) expect(l.title).not.toMatch(/pip|hoot/i);
  });
  it('is capped each day and starts again the next', () => {
    let p = freshPlay();
    for (let i = 0; i < 100; i++) p = addBond(p, 1, day).p;
    expect(p.bond).toBe(BOND_DAY);
    expect(addBond(p, 5, day).got).toBe(0);
    const next = addBond(p, 5, '2026-12-17');
    expect(next.got).toBe(5);
    expect(next.p.bond).toBe(BOND_DAY + 5);
  });
  it('unlocks emotes and harder tricks', () => {
    expect(emotesOpen(withBond(0)).has('love')).toBe(false);
    expect(emotesOpen(withBond(20)).has('love')).toBe(true);
    expect(emotesOpen(withBond(500)).size).toBe(10);
    expect(trickOpen(withBond(0), 'loop')).toBe(false);
    expect(trickOpen(withBond(BOND_LEVELS[TRICK.loop.bond].at), 'loop')).toBe(true);
  });
});

describe('play: rest and energy', () => {
  const now = Date.parse('2026-12-16T09:00:00');
  const night = (score: number, hoursAgo: number) => ({ id: 'n' + score, end: now - hoursAgo * 3600_000, report: { score } });
  it('a good night recently makes a rested owl', () => {
    expect(restedOf([night(85, 2)], now)).toBe(true);
    expect(restedOf([night(55, 2)], now)).toBe(false);
    expect(restedOf([night(85, 30)], now)).toBe(false);
    expect(restedOf([], now)).toBe(false);
    // the latest night counts, not the best
    expect(restedOf([night(90, 26), night(40, 3)], now)).toBe(false);
  });
  it('runs out, and refills on a new day or after a night', () => {
    let p = withBond(500);
    const max = energyMax(false);
    for (let i = 0; i < max; i++) { const r = attempt(p, 'sit', ctx(), dice(0.99, 0.5, 0.5)); expect(r.ok).toBe(true); p = r.p; }
    expect(energyLeft(p, day, 'n1', false)).toBe(0);
    const none = attempt(p, 'sit', ctx());
    expect(none.ok).toBe(false);
    expect(none.p).toBe(p);
    expect(energyLeft(p, '2026-12-17', 'n1', false)).toBe(max);
    expect(energyLeft(p, day, 'n2', false)).toBe(max);
    expect(energyMax(true)).toBeGreaterThan(max);
  });
});

describe('play: training', () => {
  it('every trick has its own rune', () => {
    expect(new Set(TRICKS.map((t) => t.rune)).size).toBe(TRICKS.length);
    for (const t of TRICKS) expect(SHAPES).toContain(t.rune);
    for (const s of SPELLS) expect(SHAPES).toContain(s.shape);
  });
  it('gets better with practice and is sure once mastered', () => {
    const t = TRICK.spin, p0 = withBond(100);
    const c0 = chanceOf(p0, 'spin', {});
    expect(c0).toBeLessThan(0.3);
    const p1: PlaySave = { ...p0, tricks: { spin: { xp: starXp(t)[1], tries: 10, wins: 5 } } };
    expect(chanceOf(p1, 'spin', {})).toBeGreaterThan(c0 + 0.3);
    const p3: PlaySave = { ...p0, tricks: { spin: { xp: starXp(t)[2], tries: 30, wins: 20 } } };
    expect(starsOf(t, starXp(t)[2])).toBe(3);
    expect(chanceOf(p3, 'spin', {})).toBeGreaterThanOrEqual(0.95);
    // a treat and a good night help it focus
    expect(chanceOf(p1, 'spin', { rested: true, treat: true })).toBeGreaterThan(chanceOf(p1, 'spin', {}));
  });
  it('early tries are clumsy: the wrong trick, a half start or a wobble', () => {
    const p = withBond(100);
    const wrong = attempt(p, 'bow', ctx(), dice(0.99, 0.1, 0.0));
    expect(wrong.outcome).toBe('wrong');
    expect(wrong.did).toBeDefined();
    expect(wrong.did).not.toBe('bow');
    expect(attempt(p, 'bow', ctx(), dice(0.99, 0.6)).outcome).toBe('partial');
    expect(attempt(p, 'bow', ctx(), dice(0.99, 0.9)).outcome).toBe('wobble');
    const win = attempt(p, 'bow', ctx(), dice(0.0));
    expect(win.outcome).toBe('success');
    expect(win.p.tricks.bow).toEqual({ xp: 2, tries: 1, wins: 1 });
    expect(win.p.bond).toBeGreaterThan(p.bond);
  });
  it('a rested owl learns 1.5x faster', () => {
    const p = withBond(100);
    expect(attempt(p, 'hop', ctx({ rested: true }), dice(0)).xp).toBeCloseTo(attempt(p, 'hop', ctx(), dice(0)).xp * 1.5);
    expect(attempt(p, 'hop', ctx({ rested: true }), dice(0.99, 0.9)).xp).toBeCloseTo(attempt(p, 'hop', ctx(), dice(0.99, 0.9)).xp * 1.5);
  });
  it('a locked trick is not tried', () => {
    const r = attempt(freshPlay(), 'loop', ctx(), dice(0));
    expect(r.ok).toBe(false);
  });
  it('treats add bond, and practice when they reward a success', () => {
    const p = withBond(10);
    const a = treat(p, 'sit', true, { day, rested: false });
    expect(a.xp).toBeGreaterThan(0);
    expect(a.p.tricks.sit?.xp).toBe(a.xp);
    expect(a.p.bond).toBeGreaterThan(p.bond);
    const b = treat(p, 'sit', false, { day, rested: false });
    expect(b.xp).toBe(0);
    expect(b.p.tricks.sit).toBeUndefined();
  });
  it('practice to mastery, and mastered tricks join the emotes', () => {
    let p = withBond(500);
    let days = 0, guard = 0;
    while (starsOf(TRICK.roll, p.tricks.roll?.xp ?? 0) < 3 && guard++ < 500) {
      const r = attempt(p, 'roll', ctx({ day: `2026-12-${String(1 + (days % 28)).padStart(2, '0')}` }), Math.random);
      if (!r.ok) { days++; continue; }
      p = r.p;
    }
    expect(starsOf(TRICK.roll, p.tricks.roll!.xp)).toBe(3);
    expect(masteredTricks(p)).toContain('roll');
    // a mastered wave unlocks the Wave emote it shares a name with, and adds no extra token
    const w: PlaySave = { ...freshPlay(), tricks: { bow: { xp: starXp(TRICK.bow)[2], tries: 1, wins: 1 } } };
    expect(emotesOpen(w).has('bow')).toBe(true);
    expect(masteredTricks(w)).not.toContain('bow');
  });
});
