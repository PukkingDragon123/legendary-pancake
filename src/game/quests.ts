// Quests: daily, weekly and story goals tied to the real things you do in the game. Progress is counted by
// `track(event, n)` calls from wherever the thing happens (sleeping, breathing, decorating, the shop, the globe...),
// and some story quests simply read the save (best streak, level, souvenirs, rooms open). Every quest pays a reward
// (acorns, moon gems, XP and sometimes furniture, an outfit piece or a portrait frame) when you claim it on the board.
//
// Daily: four a day (the night's sleep is always one; three rotate). Weekly: three a week (Monday to Sunday).
// Story: about two dozen milestones in five chapters, claimed once each.
import { dayKey, edit, grant, save, type Save } from './store.ts';
import { levelOf, SOUVENIR_PLACE } from './catalog.ts';

/** The things that count towards quests. */
export type QuestEv =
  | 'sleep' | 'sleep7' | 'early' | 'goal'
  | 'breathe' | 'breatheMin'
  | 'pet' | 'tapPip' | 'catch' | 'hop'
  | 'dress' | 'coat' | 'frame'
  | 'decorate' | 'place' | 'unbox' | 'finish'
  | 'buy' | 'wish' | 'gift' | 'shop'
  | 'globe' | 'visit' | 'explore'
  | 'note' | 'mood' | 'book' | 'clock'
  | 'claim' | 'login' | 'tour'
  | 'spell' | 'train' | 'learn'; // [play27] Play mode: a spell cast, a training try, a trick's first star
/** @deprecated older name for QuestEv */
export type QuestKind = QuestEv;

/** Story quests that read the save instead of counting events. */
export type QuestStat = 'streak' | 'level' | 'souvenirs' | 'trinkets' | 'stamps' | 'placed' | 'floors' | 'nights' | 'breathMin' | 'pieces' | 'frames' | 'items';

export interface Reward { coins?: number; gems?: number; xp?: number; item?: string; piece?: string; frame?: string }
export type Tier = 'daily' | 'weekly' | 'story';
export interface QuestDef {
  id: string;
  tier: Tier;
  title: string;
  /** a short line of how (shown under the title) */
  hint?: string;
  goal: number;
  ev?: QuestEv;
  stat?: QuestStat;
  sprite: string;
  reward: Reward;
  /** story chapter, 1..5 */
  chapter?: number;
}

const D = (id: string, ev: QuestEv, goal: number, title: string, sprite: string, coins: number, xp: number, hint?: string, gems = 0): QuestDef =>
  ({ id: 'd_' + id, tier: 'daily', ev, goal, title, sprite, hint, reward: { coins, xp, ...(gems ? { gems } : {}) } });
const W = (id: string, ev: QuestEv, goal: number, title: string, sprite: string, reward: Reward, hint?: string): QuestDef =>
  ({ id: 'w_' + id, tier: 'weekly', ev, goal, title, sprite, hint, reward });
const S = (id: string, chapter: number, k: { ev?: QuestEv; stat?: QuestStat }, goal: number, title: string, sprite: string, reward: Reward, hint?: string): QuestDef =>
  ({ id: 's_' + id, tier: 'story', chapter, ...k, goal, title, sprite, hint, reward });

/** The daily quest that is always on the list. */
export const DAILY_FIXED = 'd_sleep';
export const DAILY: QuestDef[] = [
  D('sleep', 'sleep', 1, 'Track a night with your owl', 'nest', 50, 25, 'Tap Sleep at bedtime, then lights out'),
  D('early', 'early', 1, 'Go to bed on time', 'candle', 40, 20, 'Start sleep before your bedtime'),
  D('sleep7', 'sleep7', 1, 'Sleep 7 hours or more', 'zzz', 60, 30, 'A long, restful night'),
  D('breathe', 'breathe', 1, 'Breathe with your owl once', 'jar', 30, 15, 'Sleep > Breathe'),
  D('breathe5', 'breatheMin', 5, 'Breathe for 5 minutes', 'wind', 35, 18, 'Any rhythm, one go or several'),
  D('pet', 'pet', 3, 'Give your owl 3 head scratches', 'heart', 15, 8, 'Rub your owl gently with a finger'),
  D('poke', 'tapPip', 5, 'Say hello to your owl 5 times', 'sparkle', 15, 8, 'Tap your owl'),
  D('catch', 'catch', 3, 'Catch 3 fireflies', 'lantern', 25, 12, 'Tap the glowing fireflies'),
  D('hop', 'hop', 5, 'Walk your owl around the room', 'treehouse', 15, 8, 'Tap the floor and your owl hops there'),
  D('dress', 'dress', 1, 'Try on a new look', 'hanger', 15, 8, 'Dress up'),
  D('decorate', 'decorate', 1, 'Rearrange the tree house', 'brush', 20, 10, 'Build: move or place a piece'),
  D('place', 'place', 2, 'Place 2 things in a room', 'bp_decor', 25, 12, 'Build: pick from your storage'),
  D('note', 'note', 1, 'Write in the dream journal', 'pen', 20, 10, 'In the morning report'),
  D('mood', 'mood', 1, 'Tell your owl how you slept', 'book', 15, 8, 'In the morning report or the Book'),
  D('shop', 'shop', 1, 'Pop in on Barnaby', 'tool_shop', 15, 6, 'Open the Shop'),
  D('gift', 'gift', 1, "Collect Barnaby's free gift", 'satchel', 20, 8, 'The parcel on the counter'),
  D('globe', 'visit', 2, 'Look at 2 places on the globe', 'map', 20, 10, 'Map: tap a pin'),
  D('clock', 'clock', 1, 'Check your alarm clock', 'alarm', 15, 6, 'Tap Clock'),
  D('spell', 'spell', 2, 'Draw 2 magic runes for your owl', 'sparkle', 20, 10, 'Tap your owl, then Magic'), // [play27]
  D('train', 'train', 3, 'Practise tricks with your owl 3 times', 'medal', 20, 10, 'Tap your owl, then Train'),
];

export const WEEKLY: QuestDef[] = [
  W('sleep5', 'sleep', 5, 'Track 5 nights this week', 'nest', { coins: 250, gems: 15, xp: 120 }),
  W('early3', 'early', 3, 'Keep your bedtime 3 nights', 'candle', { coins: 200, gems: 10, xp: 100 }),
  W('goal4', 'goal', 4, 'Meet your sleep goal 4 times', 'star', { coins: 220, gems: 12, xp: 110 }),
  W('long3', 'sleep7', 3, 'Sleep 7+ hours, 3 nights', 'zzz', { coins: 200, gems: 10, xp: 100 }),
  W('breathe15', 'breatheMin', 15, 'Breathe for 15 minutes', 'wind', { coins: 150, gems: 8, xp: 80 }),
  W('breathe4', 'breathe', 4, 'Breathe with your owl 4 times', 'jar', { coins: 140, gems: 6, xp: 70 }),
  W('decor8', 'decorate', 8, 'Decorate 8 times', 'brush', { coins: 160, xp: 70 }),
  W('dress5', 'dress', 5, 'Try 5 different looks', 'tophat', { coins: 140, xp: 60 }),
  W('wish3', 'wish', 3, 'Make 3 wishes at the Lucky Barrel', 'sparkle', { coins: 150, gems: 10, xp: 60 }),
  W('buy2', 'buy', 2, 'Buy 2 things from Barnaby', 'tool_shop', { coins: 120, gems: 8, xp: 60 }),
  W('visit6', 'visit', 6, 'Visit 6 places on the globe', 'map', { coins: 150, xp: 70 }),
  W('days5', 'login', 5, 'Visit your owl on 5 different days', 'heart', { coins: 200, gems: 15, xp: 90 }),
  W('claim8', 'claim', 8, 'Claim 8 daily quests', 'clipboard', { coins: 180, gems: 12, xp: 80 }),
  W('fireflies15', 'catch', 15, 'Catch 15 fireflies', 'lantern', { coins: 120, xp: 60 }),
  W('pets15', 'pet', 15, 'Give your owl 15 head scratches', 'heart', { coins: 100, xp: 50 }),
  W('train12', 'train', 12, 'Train with your owl 12 times', 'medal', { coins: 160, gems: 8, xp: 70 }), // [play27]
];

export const STORY: QuestDef[] = [
  // 1. Settling in
  S('tour', 1, { ev: 'tour' }, 1, "Finish your owl's tour of the Hollow", 'treehouse', { coins: 150, gems: 10, xp: 60 }, 'Settings > Replay the tour'),
  S('unbox1', 1, { ev: 'unbox' }, 1, 'Unpack your first moving box', 'bp_box', { coins: 80, xp: 40 }, 'Build: tap a box'),
  S('place3', 1, { ev: 'place' }, 3, 'Place 3 pieces of furniture', 'bp_chair', { coins: 100, xp: 50 }),
  S('night1', 1, { stat: 'nights' }, 1, 'Track your first night', 'moon', { coins: 120, gems: 10, xp: 60 }),
  S('dress1', 1, { ev: 'dress' }, 1, 'Dress your owl up for the first time', 'tophat', { coins: 60, xp: 30 }),
  S('breathe1', 1, { ev: 'breathe' }, 1, 'Your first breathing session', 'jar', { coins: 60, xp: 30 }),
  S('trick1', 1, { ev: 'learn' }, 1, 'Teach your owl its first trick', 'medal', { coins: 100, gems: 5, xp: 50 }, 'Tap your owl, then Train'), // [play27]
  // 2. Sleeping well
  S('streak3', 2, { stat: 'streak' }, 3, 'Sleep well 3 nights in a row', 'calendar', { coins: 200, gems: 15, xp: 100, item: 'candles' }),
  S('early5', 2, { ev: 'early' }, 5, 'Go to bed on time 5 times', 'candle', { coins: 200, gems: 10, xp: 100 }),
  S('long5', 2, { ev: 'sleep7' }, 5, 'Five nights of 7+ hours', 'zzz', { coins: 220, gems: 12, xp: 110 }),
  S('streak7', 2, { stat: 'streak' }, 7, 'A whole week of good sleep', 'star', { coins: 400, gems: 30, xp: 200, frame: 'moss' }),
  S('breath30', 2, { stat: 'breathMin' }, 30, 'Breathe for 30 minutes in all', 'wind', { coins: 200, gems: 10, xp: 100 }),
  S('nights10', 2, { stat: 'nights' }, 10, 'Track 10 nights', 'nights', { coins: 300, gems: 20, xp: 150 }),
  // 3. Home maker
  S('unbox5', 3, { ev: 'unbox' }, 5, 'Unpack 5 moving boxes', 'bp_box', { coins: 200, xp: 90 }),
  S('placed15', 3, { stat: 'placed' }, 15, 'Have 15 things in your rooms', 'bp_decor', { coins: 250, gems: 15, xp: 120 }),
  S('finish1', 3, { ev: 'finish' }, 1, 'New wallpaper or floor', 'bp_wallpaper', { coins: 120, xp: 60 }),
  S('floor2', 3, { stat: 'floors' }, 2, 'Open the second floor', 'door_in', { coins: 300, gems: 20, xp: 150 }),
  S('level5', 3, { stat: 'level' }, 5, 'Reach level 5', 'star', { coins: 300, gems: 25, xp: 0 }),
  // 4. Explorer
  S('visit5', 4, { ev: 'visit' }, 5, 'Look at 5 places on the globe', 'map', { coins: 120, xp: 60 }),
  S('explore1', 4, { ev: 'explore' }, 1, 'Send your owl somewhere new', 'tool_map', { coins: 120, gems: 5, xp: 60 }, 'Map: pick a place, then Explore tonight'),
  S('stamps3', 4, { stat: 'stamps' }, 3, 'Collect 3 passport stamps', 'seals', { coins: 300, gems: 20, xp: 150, frame: 'mushroom' }),
  S('souv1', 4, { stat: 'souvenirs' }, 1, 'Bring home a souvenir', 'satchel', { coins: 150, gems: 10, xp: 80 }),
  S('souv5', 4, { stat: 'souvenirs' }, 5, 'Collect 5 souvenirs', 'things', { coins: 400, gems: 30, xp: 200 }),
  S('trinkets8', 4, { stat: 'trinkets' }, 8, 'Find 8 different trinkets', 'magnifier', { coins: 300, gems: 20, xp: 150 }),
  // 5. Collector
  S('pieces8', 5, { stat: 'pieces' }, 8, 'Own 8 outfit pieces', 'wd_hanger', { coins: 250, gems: 15, xp: 120 }),
  S('frames4', 5, { stat: 'frames' }, 4, 'Own 4 portrait frames', 'wd_frame', { coins: 250, gems: 20, xp: 120 }),
  S('wish10', 5, { ev: 'wish' }, 10, 'Make 10 wishes', 'sparkle', { coins: 300, gems: 30, xp: 150 }),
  S('buy5', 5, { ev: 'buy' }, 5, 'Buy 5 things from Barnaby', 'coin_sack', { coins: 250, gems: 15, xp: 120 }),
  S('streak14', 5, { stat: 'streak' }, 14, 'Two weeks of good sleep', 'shield', { coins: 800, gems: 60, xp: 400, frame: 'laurel' }),
  S('level10', 5, { stat: 'level' }, 10, 'Reach level 10', 'seals', { coins: 600, gems: 50, xp: 0 }),
];

export const CHAPTERS = ['', 'Settling in', 'Sleeping well', 'Home maker', 'Explorer', 'Collector'];
export const ALL_QUESTS: QuestDef[] = [...DAILY, ...WEEKLY, ...STORY];
export const QUEST_BY_ID: Record<string, QuestDef> = Object.fromEntries(ALL_QUESTS.map((q) => [q.id, q]));

// ------------------------------------------------------------------ state

export type Counts = Partial<Record<QuestEv, number>>;
export interface QuestSave {
  v: 2;
  day: string; daily: string[]; dayN: Counts; dayDone: string[];
  week: string; weekly: string[]; weekN: Counts; weekDone: string[];
  life: Counts; done: string[];
}
type WithQuests = Save & { quests?: QuestSave | { day: string; list: unknown[] } };

/** The Monday (as a day key) of the week `day` is in. */
export function weekKey(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  const t = new Date(y, m - 1, d, 12);
  t.setDate(t.getDate() - ((t.getDay() + 6) % 7));
  return dayKey(t.getTime());
}
const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h; };
/** `n` distinct picks from `pool`, stable for `seed`. */
function pickN(pool: QuestDef[], n: number, seed: string): string[] {
  const a = pool.map((q) => q.id), out: string[] = [];
  let h = hash(seed);
  while (out.length < n && a.length) { h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; out.push(a.splice(h % a.length, 1)[0]); }
  return out;
}
/** Today's four daily quest ids (the night's sleep first). */
export const dailyFor = (day: string) => [DAILY_FIXED, ...pickN(DAILY.filter((q) => q.id !== DAILY_FIXED), 3, 'd:' + day)];
/** This week's three weekly quest ids. */
export const weeklyFor = (week: string) => pickN(WEEKLY, 3, 'w:' + week);

/** The quest state for `day`, rolled over to a new day / week as needed (pure: returns a new object when it changes). */
export function rolled(q: QuestSave | undefined | { day: string; list: unknown[] }, day: string): QuestSave {
  const week = weekKey(day);
  const base: QuestSave = q && (q as QuestSave).v === 2 ? (q as QuestSave)
    : { v: 2, day: '', daily: [], dayN: {}, dayDone: [], week: '', weekly: [], weekN: {}, weekDone: [], life: {}, done: [] };
  let out = base;
  if (out.day !== day) out = { ...out, day, daily: dailyFor(day), dayN: {}, dayDone: [] };
  if (out.week !== week) out = { ...out, week, weekly: weeklyFor(week), weekN: {}, weekDone: [] };
  return out;
}

/** Count an event into a quest state (pure). */
export function counted(q: QuestSave, ev: QuestEv, n = 1): QuestSave {
  const add = (c: Counts) => ({ ...c, [ev]: (c[ev] ?? 0) + n });
  return { ...q, dayN: add(q.dayN), weekN: add(q.weekN), life: add(q.life) };
}

/** A save-derived number for a stat quest. */
export function statOf(s: Save, st: QuestStat): number {
  switch (st) {
    case 'streak': return Math.max(s.bestStreak ?? 0, s.streak ?? 0);
    case 'level': return levelOf(s.xp).level;
    case 'souvenirs': return s.owned.items.filter((id) => SOUVENIR_PLACE[id]).length;
    case 'trinkets': return Object.values(s.collection).filter((n) => n > 0).length;
    case 'stamps': return Object.keys((s as Save & { travel?: { nights?: Record<string, unknown> } }).travel?.nights ?? {}).length;
    case 'placed': return Object.values(s.home.floors).reduce((t, r) => t + (r?.items.length ?? 0), 0);
    case 'floors': return s.home.unlocked.length;
    case 'nights': return s.nights.filter((n) => !n.simulated && n.report).length;
    case 'breathMin': return s.breath.minutes;
    case 'pieces': return s.owned.pieces.length;
    case 'frames': return (s.owned.frames ?? []).length;
    case 'items': return s.owned.items.length;
  }
}

export interface QuestView { def: QuestDef; prog: number; goal: number; ready: boolean; claimed: boolean }
/** Progress of one quest in a given save and quest state. */
export function viewOf(s: Save, q: QuestSave, def: QuestDef): QuestView {
  const counts = def.tier === 'daily' ? q.dayN : def.tier === 'weekly' ? q.weekN : q.life;
  const raw = def.stat ? statOf(s, def.stat) : counts[def.ev!] ?? 0;
  const claimed = def.tier === 'daily' ? q.dayDone.includes(def.id) : def.tier === 'weekly' ? q.weekDone.includes(def.id) : q.done.includes(def.id);
  const prog = Math.min(def.goal, raw);
  return { def, prog, goal: def.goal, ready: !claimed && prog >= def.goal, claimed };
}
/** Every quest on the board for this save on `day`: today's, this week's and the whole story. */
export function boardOf(s: Save, day = dayKey()): { daily: QuestView[]; weekly: QuestView[]; story: QuestView[] } {
  const q = rolled((s as WithQuests).quests, day);
  return {
    daily: q.daily.map((id) => QUEST_BY_ID[id]).filter(Boolean).map((d) => viewOf(s, q, d)),
    weekly: q.weekly.map((id) => QUEST_BY_ID[id]).filter(Boolean).map((d) => viewOf(s, q, d)),
    story: STORY.map((d) => viewOf(s, q, d)),
  };
}
/** Ids of every quest that is complete and waiting to be claimed. */
export function readyIds(s: Save, day = dayKey()): string[] {
  const b = boardOf(s, day);
  return [...b.daily, ...b.weekly, ...b.story].filter((v) => v.ready).map((v) => v.def.id);
}

/** Pay a reward into a save (pure on the given copy). */
export function payReward(x: Save, r: Reward) {
  x.coins += r.coins ?? 0;
  x.gems += r.gems ?? 0;
  x.xp += r.xp ?? 0;
  if (r.item) grant(x, { kind: 'item', id: r.item });
  if (r.piece) grant(x, { kind: 'piece', id: r.piece });
  if (r.frame) grant(x, { kind: 'frame', id: r.frame });
}

/** Claim a quest in a save copy (pure on `x`). Returns its def when it was ready. */
export function claimIn(x: Save, id: string, day = dayKey()): QuestDef | null {
  const def = QUEST_BY_ID[id];
  if (!def) return null;
  let q = rolled((x as WithQuests).quests, day);
  if ((def.tier === 'daily' && !q.daily.includes(id)) || (def.tier === 'weekly' && !q.weekly.includes(id))) return null;
  if (!viewOf(x, q, def).ready) return null;
  if (def.tier === 'daily') q = { ...q, dayDone: [...q.dayDone, id] };
  else if (def.tier === 'weekly') q = { ...q, weekDone: [...q.weekDone, id] };
  else q = { ...q, done: [...q.done, id] };
  if (def.tier === 'daily') q = counted(q, 'claim');
  (x as WithQuests).quests = q;
  payReward(x, def.reward);
  return def;
}

// ------------------------------------------------------------------ the live save

type Listener = (ev: QuestEv, n: number) => void;
const listeners = new Set<Listener>();
/** Hear every tracked event (the tutorial listens for the actions it asks for). */
export function onTrack(f: Listener): () => void { listeners.add(f); return () => listeners.delete(f); }

/** Count something the player did. Returns true if a quest just became ready to claim. */
export function track(ev: QuestEv, n = 1): boolean {
  if (!(n > 0)) return false;
  try { return trackNow(ev, n); } catch { return false; } // never let a quest counter break the action itself
}
function trackNow(ev: QuestEv, n: number): boolean {
  const day = dayKey();
  const before = new Set(readyIds(save.value, day));
  edit((x) => { (x as WithQuests).quests = counted(rolled((x as WithQuests).quests, day), ev, n); });
  for (const f of listeners) { try { f(ev, n); } catch { /* a listener's problem */ } }
  return readyIds(save.value, day).some((id) => !before.has(id));
}
/** @deprecated older name for track */
export const progress = (kind: QuestEv, n = 1) => track(kind, n);

/** Claim one quest from the board. Returns its def, or null if it isn't ready. */
export function claim(id: string): QuestDef | null {
  let got: QuestDef | null = null;
  const day = dayKey();
  if (!QUEST_BY_ID[id] || !readyIds(save.value, day).includes(id)) return null;
  edit((x) => { got = claimIn(x, id, day); });
  return got;
}
/** Claim everything that is ready; returns the total paid. */
export function claimAll(): { n: number; reward: Required<Pick<Reward, 'coins' | 'gems' | 'xp'>> } {
  const day = dayKey(), ids = readyIds(save.value, day);
  const tot = { coins: 0, gems: 0, xp: 0 };
  let n = 0;
  if (!ids.length) return { n, reward: tot };
  edit((x) => {
    for (const id of ids) {
      const d = claimIn(x, id, day);
      if (d) { n++; tot.coins += d.reward.coins ?? 0; tot.gems += d.reward.gems ?? 0; tot.xp += d.reward.xp ?? 0; }
    }
  });
  return { n, reward: tot };
}

export const questDef = (id: string) => QUEST_BY_ID[id];
/** Today's daily quests (for the HUD's little counters). */
export function todaysQuests(): QuestView[] { return boardOf(save.value).daily; }
/** How many quests are ready to claim (the badge on the Quests tool). */
export const claimable = () => { try { return readyIds(save.value).length; } catch { return 0; } };
