import { describe, expect, it } from 'vitest';
import { ALL_QUESTS, boardOf, claimIn, counted, DAILY, DAILY_FIXED, dailyFor, QUEST_BY_ID, readyIds, rolled, statOf, STORY, viewOf, WEEKLY, weekKey, weeklyFor, type QuestSave } from './quests.ts';
import { freshSave, type Save } from './store.ts';
import { FRAME_BY_ID, ITEM_BY_ID } from './catalog.ts';
import { PIECES } from '../owl/outfits.ts';

const withQ = (s: Save, q: QuestSave) => Object.assign(s, { quests: q }) as Save;

describe('quest catalogue', () => {
  it('has lots of quests in all three tiers, with unique ids', () => {
    expect(ALL_QUESTS.length).toBeGreaterThanOrEqual(40);
    expect(DAILY.length).toBeGreaterThanOrEqual(12);
    expect(WEEKLY.length).toBeGreaterThanOrEqual(10);
    expect(STORY.length).toBeGreaterThanOrEqual(20);
    expect(new Set(ALL_QUESTS.map((q) => q.id)).size).toBe(ALL_QUESTS.length);
  });
  it('every quest counts an event or reads a stat, has a goal and pays something', () => {
    for (const q of ALL_QUESTS) {
      expect(!!q.ev !== !!q.stat, q.id).toBe(true);
      expect(q.goal, q.id).toBeGreaterThan(0);
      const r = q.reward;
      expect((r.coins ?? 0) + (r.gems ?? 0) + (r.xp ?? 0), q.id).toBeGreaterThan(0);
      if (q.stat) expect(q.tier, q.id).toBe('story');
    }
  });
  it('item, piece and frame rewards exist', () => {
    for (const q of ALL_QUESTS) {
      if (q.reward.item) expect(ITEM_BY_ID[q.reward.item], q.id).toBeTruthy();
      if (q.reward.frame) expect(FRAME_BY_ID[q.reward.frame], q.id).toBeTruthy();
      if (q.reward.piece) expect(PIECES.some((p) => p.id === q.reward.piece), q.id).toBe(true);
    }
  });
});

describe('rotation', () => {
  it('four daily quests (sleep first), stable per day, varied across days', () => {
    const a = dailyFor('2026-11-26');
    expect(a).toHaveLength(4);
    expect(a[0]).toBe(DAILY_FIXED);
    expect(new Set(a).size).toBe(4);
    expect(dailyFor('2026-11-26')).toEqual(a);
    const sets = new Set(Array.from({ length: 14 }, (_, i) => dailyFor(`2026-12-${String(i + 1).padStart(2, '0')}`).join()));
    expect(sets.size).toBeGreaterThan(8);
  });
  it('weeks start on Monday and give three distinct weekly quests', () => {
    expect(weekKey('2026-11-26')).toBe('2026-11-23'); // a Thursday
    expect(weekKey('2026-11-23')).toBe('2026-11-23');
    expect(weekKey('2026-11-29')).toBe('2026-11-23'); // Sunday
    expect(weekKey('2026-11-30')).toBe('2026-11-30');
    const w = weeklyFor('2026-11-23');
    expect(new Set(w).size).toBe(3);
    for (const id of w) expect(QUEST_BY_ID[id].tier).toBe('weekly');
  });
  it('a new day resets daily counts but keeps the week; a new week resets weekly counts; life counts stay', () => {
    let q = rolled(undefined, '2026-11-26');
    q = counted(q, 'sleep', 1);
    expect(q.dayN.sleep).toBe(1);
    const next = rolled(q, '2026-11-27');
    expect(next.dayN.sleep).toBeUndefined();
    expect(next.weekN.sleep).toBe(1);
    expect(next.life.sleep).toBe(1);
    const nw = rolled(next, '2026-11-30');
    expect(nw.weekN.sleep).toBeUndefined();
    expect(nw.life.sleep).toBe(1);
    expect(rolled(nw, '2026-11-30')).toBe(nw); // nothing changed, same object
  });
  it('old-format saves start over cleanly', () => {
    const q = rolled({ day: '2026-11-26', list: [{ kind: 'pet', prog: 2, claimed: false }] }, '2026-11-26');
    expect(q.v).toBe(2);
    expect(q.daily).toHaveLength(4);
  });
});

describe('progress and claiming', () => {
  const day = '2026-11-26';
  it('counts events toward the right quests and claims pay once', () => {
    const s = freshSave();
    let q = rolled(undefined, day);
    expect(viewOf(s, q, QUEST_BY_ID.d_sleep).ready).toBe(false);
    q = counted(q, 'sleep');
    withQ(s, q);
    expect(readyIds(s, day)).toContain('d_sleep');
    const coins = s.coins, xp = s.xp;
    const got = claimIn(s, 'd_sleep', day);
    expect(got?.id).toBe('d_sleep');
    expect(s.coins).toBe(coins + QUEST_BY_ID.d_sleep.reward.coins!);
    expect(s.xp).toBe(xp + QUEST_BY_ID.d_sleep.reward.xp!);
    expect(claimIn(s, 'd_sleep', day)).toBeNull();
    expect(readyIds(s, day)).not.toContain('d_sleep');
    // claiming a daily counts toward "claim N daily quests"
    expect((s as Save & { quests: QuestSave }).quests.weekN.claim).toBe(1);
  });
  it("won't claim what isn't finished, or quests not on today's board", () => {
    const s = freshSave();
    withQ(s, rolled(undefined, day));
    expect(claimIn(s, 'd_sleep', day)).toBeNull();
    const off = DAILY.find((d) => !dailyFor(day).includes(d.id))!;
    withQ(s, counted(rolled(undefined, day), off.ev!, 99));
    expect(claimIn(s, off.id, day)).toBeNull();
  });
  it('progress is capped at the goal', () => {
    const s = freshSave();
    const q = counted(rolled(undefined, day), 'pet', 50);
    expect(viewOf(s, q, QUEST_BY_ID.d_pet).prog).toBe(3);
  });
  it('story stats read the save', () => {
    const s = freshSave();
    expect(statOf(s, 'floors')).toBe(1);
    s.bestStreak = 7;
    expect(statOf(s, 'streak')).toBe(7);
    const q = rolled(undefined, day);
    expect(viewOf(s, q, QUEST_BY_ID.s_streak3).ready).toBe(true);
    expect(viewOf(s, q, QUEST_BY_ID.s_streak7).ready).toBe(true);
    expect(viewOf(s, q, QUEST_BY_ID.s_streak14).ready).toBe(false);
    s.owned.items.push('sv_tartanrug');
    expect(statOf(s, 'souvenirs')).toBe(1);
  });
  it('story rewards can grant a frame', () => {
    const s = freshSave();
    s.bestStreak = 7;
    withQ(s, rolled(undefined, day));
    expect(s.owned.frames).not.toContain('moss');
    claimIn(s, 's_streak7', day);
    expect(s.owned.frames).toContain('moss');
  });
  it('the board lists today, this week and the whole story', () => {
    const b = boardOf(freshSave(), day);
    expect(b.daily).toHaveLength(4);
    expect(b.weekly).toHaveLength(3);
    expect(b.story).toHaveLength(STORY.length);
  });
});
