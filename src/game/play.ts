// [play27] Playing with your owl: the bond between you, the tricks it learns, and the emotes it knows. Pure rules and
// the save's `play` record (cleaned on load by cleanPlay); the Play mode (src/ui/play/) drives them.
//
//   Bond     affection points from petting, spells, emotes, training and treats (at most BOND_DAY a day). Six levels,
//            each with a title ("New friends" .. "Kindred spirits"); levels unlock emotes and the harder tricks.
//   Tricks   eight, each with a rune you can draw to give the command. A try succeeds with a chance that grows with
//            practice; failures are clumsy (the wrong trick, a half-hearted start, a wobble) and still teach a little.
//            Mastery is 0..3 stars from practice points; three stars puts the trick in the emote picker.
//   Rested   a good night's sleep last night (score >= 70, ended within REST_HOURS) makes your owl learn 1.5x faster,
//            and gives it more training energy.
//   Energy   a few tries a day (more when rested); it refills each new day and after each tracked night.
import type { Shape } from './gesture.ts';

export type TrickId = 'sit' | 'wave' | 'hop' | 'spin' | 'bow' | 'highfive' | 'roll' | 'loop';
export interface TrickDef {
  id: TrickId;
  name: string;
  /** the rune you draw to give the command */
  rune: Shape;
  /** 1 easy .. 3 hard */
  diff: 1 | 2 | 3;
  /** the bond level needed before your owl will try it */
  bond: number;
  /** a line for its card */
  line: string;
}
export const TRICKS: TrickDef[] = [
  { id: 'sit', name: 'Sit', rune: 'check', diff: 1, bond: 0, line: 'Settles down on its fluffy bottom' },
  { id: 'wave', name: 'Wave', rune: 'zigzag', diff: 1, bond: 0, line: 'Waves a wing at you' },
  { id: 'hop', name: 'Hop', rune: 'triangle', diff: 1, bond: 0, line: 'A neat little jump on the spot' },
  { id: 'spin', name: 'Spin', rune: 'circle', diff: 2, bond: 1, line: 'Twirls right round on its toes' },
  { id: 'bow', name: 'Bow', rune: 'heart', diff: 2, bond: 1, line: 'A deep, polite bow' },
  { id: 'highfive', name: 'High five', rune: 'star', diff: 2, bond: 2, line: 'Raises a wing to meet your hand' },
  { id: 'roll', name: 'Roll over', rune: 'spiral', diff: 3, bond: 2, line: 'Flops over and rolls back up' },
  { id: 'loop', name: 'Loop the loop', rune: 'infinity', diff: 3, bond: 3, line: 'A figure-eight flight round the room' },
];
export const TRICK: Record<TrickId, TrickDef> = Object.fromEntries(TRICKS.map((t) => [t.id, t])) as Record<TrickId, TrickDef>;

export type EmoteId = 'happy' | 'dance' | 'sleepy' | 'wave' | 'love' | 'surprised' | 'proud' | 'shy' | 'cheer' | 'bow';
export interface EmoteDef { id: EmoteId; name: string; icon: string; bond: number }
/** The emote picker: an owl animation and a touch of light each. A mastered trick of the same name unlocks it early. */
export const EMOTES: EmoteDef[] = [
  { id: 'happy', name: 'Happy', icon: 'sun', bond: 0 },
  { id: 'dance', name: 'Dance', icon: 'music', bond: 0 },
  { id: 'sleepy', name: 'Sleepy', icon: 'zzz', bond: 0 },
  { id: 'wave', name: 'Wave', icon: 'cursor_hand', bond: 0 },
  { id: 'love', name: 'Love', icon: 'heart', bond: 1 },
  { id: 'surprised', name: 'Surprise', icon: 'wd_feather', bond: 1 },
  { id: 'proud', name: 'Proud', icon: 'shield', bond: 2 },
  { id: 'shy', name: 'Shy', icon: 'mood4', bond: 2 },
  { id: 'cheer', name: 'Cheer', icon: 'shop_gift', bond: 3 },
  { id: 'bow', name: 'Bow', icon: 'tophat', bond: 3 },
];

/** The spells: what each magic rune does. */
export type SpellShape = 'circle' | 'star' | 'heart' | 'spiral' | 'zigzag' | 'triangle' | 'infinity';
export const SPELLS: { shape: SpellShape; name: string; line: string }[] = [
  { shape: 'circle', name: 'Orb', line: 'A glowing orb to chase' },
  { shape: 'star', name: 'Starfall', line: 'A shower of gold' },
  { shape: 'heart', name: 'Fondness', line: 'Floating hearts, and a cuddle' },
  { shape: 'spiral', name: 'Whirl', line: 'A dizzy wobble' },
  { shape: 'zigzag', name: 'Spark', line: 'A crackle of light' },
  { shape: 'triangle', name: 'Lift', line: 'Floats in a ring of light' },
  { shape: 'infinity', name: 'Flight', line: 'A figure-eight loop' },
];

// ------------------------------------------------------------------ the save

export interface TrickProgress { xp: number; tries: number; wins: number }
export interface PlaySave {
  /** affection points */
  bond: number;
  /** the day the daily bond cap counts for, and how much was earned that day */
  bondDay: string;
  bondToday: number;
  tricks: Partial<Record<TrickId, TrickProgress>>;
  /** training energy used since the day / the night it was reset for */
  energy: { day: string; night: string; used: number };
  /** lifetime counts */
  pets: number;
  spells: number;
  /** spells cast at least once (their tokens lose the "new" glint) */
  cast: SpellShape[];
}
export const freshPlay = (): PlaySave => ({ bond: 0, bondDay: '', bondToday: 0, tricks: {}, energy: { day: '', night: '', used: 0 }, pets: 0, spells: 0, cast: [] });

const num = (v: unknown, lo: number, hi: number, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
const str = (v: unknown, re: RegExp) => (typeof v === 'string' && re.test(v) ? v : '');
/** The play record from a stored save (missing on saves from before Play mode): anything malformed is dropped. */
export function cleanPlay(u: unknown): PlaySave {
  const f = freshPlay();
  if (!u || typeof u !== 'object') return f;
  const o = u as Partial<Record<keyof PlaySave, unknown>>;
  const tricks: PlaySave['tricks'] = {};
  if (o.tricks && typeof o.tricks === 'object') {
    for (const [id, v] of Object.entries(o.tricks as Record<string, unknown>)) {
      if (!(id in TRICK) || !v || typeof v !== 'object') continue;
      const t = v as Partial<TrickProgress>;
      const tries = Math.round(num(t.tries, 0, 1e6));
      tricks[id as TrickId] = { xp: num(t.xp, 0, 1e4), tries, wins: Math.min(tries, Math.round(num(t.wins, 0, 1e6))) };
    }
  }
  const e = (o.energy && typeof o.energy === 'object' ? o.energy : {}) as Partial<PlaySave['energy']>;
  const spells = SPELLS.map((s) => s.shape);
  return {
    bond: num(o.bond, 0, 1e6),
    bondDay: str(o.bondDay, /^\d{4}-\d{2}-\d{2}$/),
    bondToday: num(o.bondToday, 0, BOND_DAY),
    tricks,
    energy: { day: str(e.day, /^\d{4}-\d{2}-\d{2}$/), night: typeof e.night === 'string' ? e.night.slice(0, 64) : '', used: Math.round(num(e.used, 0, 99)) },
    pets: Math.round(num(o.pets, 0, 1e9)),
    spells: Math.round(num(o.spells, 0, 1e9)),
    cast: Array.isArray(o.cast) ? [...new Set(o.cast.filter((s): s is SpellShape => spells.includes(s as SpellShape)))] : [],
  };
}

// ------------------------------------------------------------------ bond

/** the most bond a day can bring */
export const BOND_DAY = 45;
/** bond for each kind of moment */
export const BOND = { pet: 1, spell: 2, emote: 0.5, try: 1, win: 1, treat: 1.5 } as const;
export const BOND_LEVELS: { at: number; title: string }[] = [
  { at: 0, title: 'New friends' },
  { at: 15, title: 'Getting cosy' },
  { at: 45, title: 'Good pals' },
  { at: 100, title: 'Close friends' },
  { at: 180, title: 'Best friends' },
  { at: 300, title: 'Kindred spirits' },
];
export interface BondInfo { level: number; title: string; into: number; need: number; next: string | null }
export function bondInfo(points: number): BondInfo {
  let level = 0;
  for (let i = 0; i < BOND_LEVELS.length; i++) if (points >= BOND_LEVELS[i].at) level = i;
  const cur = BOND_LEVELS[level], nx = BOND_LEVELS[level + 1];
  return { level, title: cur.title, into: points - cur.at, need: nx ? nx.at - cur.at : 0, next: nx?.title ?? null };
}
/** Add bond (pure): capped at BOND_DAY a day. Returns the new record and how much was really added. */
export function addBond(p: PlaySave, n: number, day: string): { p: PlaySave; got: number } {
  const today = p.bondDay === day ? p.bondToday : 0;
  const got = Math.max(0, Math.min(n, BOND_DAY - today));
  return { p: { ...p, bond: Math.round((p.bond + got) * 10) / 10, bondDay: day, bondToday: Math.round((today + got) * 10) / 10 }, got };
}

// ------------------------------------------------------------------ rest and energy

/** how long a night keeps your owl rested, after it ends */
export const REST_HOURS = 20;
/** the sleep score that counts as a good night */
export const REST_SCORE = 70;
/** how much faster a rested owl learns */
export const REST_BOOST = 1.5;
interface NightLike { id: string; end?: number; report?: { score: number } }
/** The last tracked night (the one that refills energy), if any. */
export function lastNight(nights: readonly NightLike[]): NightLike | null {
  let best: NightLike | null = null;
  for (const n of nights) if (n.report && n.end && (!best || n.end > (best.end ?? 0))) best = n;
  return best;
}
/** Did your owl sleep well last night? (a good score, and the night ended in the last REST_HOURS) */
export function restedOf(nights: readonly NightLike[], now: number): boolean {
  const n = lastNight(nights);
  return !!n && n.report!.score >= REST_SCORE && now - n.end! < REST_HOURS * 3600_000 && now >= n.end! - 60_000;
}
export const energyMax = (rested: boolean) => (rested ? 14 : 10);
/** Training energy left (pure): a new day or a newly tracked night refills it. */
export function energyLeft(p: PlaySave, day: string, night: string, rested: boolean): number {
  const fresh = p.energy.day !== day || p.energy.night !== night;
  return Math.max(0, energyMax(rested) - (fresh ? 0 : p.energy.used));
}
function useEnergy(p: PlaySave, day: string, night: string): PlaySave {
  const fresh = p.energy.day !== day || p.energy.night !== night;
  return { ...p, energy: { day, night, used: (fresh ? 0 : p.energy.used) + 1 } };
}

// ------------------------------------------------------------------ tricks

/** practice points for 1, 2 and 3 stars (harder tricks need more) */
export function starXp(t: TrickDef): [number, number, number] { const k = 0.75 + t.diff * 0.25; return [4 * k, 10 * k, 20 * k]; }
export function starsOf(t: TrickDef, xp: number): 0 | 1 | 2 | 3 { const s = starXp(t); return xp >= s[2] ? 3 : xp >= s[1] ? 2 : xp >= s[0] ? 1 : 0; }
export const progressOf = (p: PlaySave, id: TrickId): TrickProgress => p.tricks[id] ?? { xp: 0, tries: 0, wins: 0 };
/** May your owl try this trick yet? (the bond it needs) */
export const trickOpen = (p: PlaySave, id: TrickId) => bondInfo(p.bond).level >= TRICK[id].bond;

export interface TryCtx { day: string; night: string; rested: boolean; /** a treat was given just before (focus) */ treat?: boolean }
/** The chance a try succeeds (0..1). */
export function chanceOf(p: PlaySave, id: TrickId, c: Partial<Pick<TryCtx, 'rested' | 'treat'>> = {}): number {
  const t = TRICK[id], xp = progressOf(p, id).xp;
  let ch = 0.16 + 0.8 * (1 - Math.exp(-xp / (5 * (0.75 + t.diff * 0.25)))) - (t.diff - 1) * 0.05;
  if (c.rested) ch += 0.05;
  if (c.treat) ch += 0.08;
  if (starsOf(t, xp) === 3) ch = Math.max(ch, 0.95);
  return Math.max(0.08, Math.min(0.97, ch));
}

export type Outcome = 'success' | 'wrong' | 'partial' | 'wobble';
export interface TryResult {
  p: PlaySave;
  outcome: Outcome;
  /** for 'wrong': the trick it did instead */
  did?: TrickId;
  /** practice points gained */
  xp: number;
  stars: [number, number];
  /** false when there was no energy left (nothing changed) */
  ok: boolean;
}
/** points for a success and a failure, before the rested boost */
export const XP = { win: 2, miss: 0.6, treat: 1 } as const;

/** One training try (pure). `rand` gives 0..1 (the dice). */
export function attempt(p: PlaySave, id: TrickId, c: TryCtx, rand: () => number = Math.random): TryResult {
  const t = TRICK[id], prog = progressOf(p, id), s0 = starsOf(t, prog.xp);
  if (energyLeft(p, c.day, c.night, c.rested) <= 0 || !trickOpen(p, id)) return { p, outcome: 'wobble', xp: 0, stars: [s0, s0], ok: false };
  const win = rand() < chanceOf(p, id, c);
  const boost = c.rested ? REST_BOOST : 1;
  const xp = (win ? XP.win : XP.miss) * boost;
  let outcome: Outcome = 'success', did: TrickId | undefined;
  if (!win) {
    // early on it mostly gets it wrong or topples over; later it nearly has it
    const r = rand(), early = prog.xp < starXp(t)[0];
    if (r < (early ? 0.45 : 0.3)) {
      outcome = 'wrong';
      const others = TRICKS.filter((x) => x.id !== id && x.diff <= Math.max(1, t.diff));
      did = others[Math.floor(rand() * others.length) % others.length].id;
    } else outcome = r < (early ? 0.75 : 0.8) ? 'partial' : 'wobble';
  }
  const np: TrickProgress = { xp: Math.round((prog.xp + xp) * 100) / 100, tries: prog.tries + 1, wins: prog.wins + (win ? 1 : 0) };
  let out: PlaySave = { ...p, tricks: { ...p.tricks, [id]: np } };
  out = useEnergy(out, c.day, c.night);
  out = addBond(out, BOND.try + (win ? BOND.win : 0), c.day).p;
  return { p: out, outcome, did, xp, stars: [s0, starsOf(t, np.xp)], ok: true };
}

/** A treat after a try (pure): bond, and a little extra practice when it rewards a success. */
export function treat(p: PlaySave, id: TrickId | null, rewarded: boolean, c: Pick<TryCtx, 'day' | 'rested'>): { p: PlaySave; xp: number } {
  let out = addBond(p, BOND.treat, c.day).p;
  let xp = 0;
  if (id && rewarded) {
    const prog = progressOf(out, id);
    xp = XP.treat * (c.rested ? REST_BOOST : 1);
    out = { ...out, tricks: { ...out.tricks, [id]: { ...prog, xp: Math.round((prog.xp + xp) * 100) / 100 } } };
  }
  return { p: out, xp };
}

/** The emotes your owl knows: by bond level, plus those a mastered trick of the same name unlocks. */
export function emotesOpen(p: PlaySave): Set<EmoteId> {
  const lv = bondInfo(p.bond).level, out = new Set<EmoteId>();
  for (const e of EMOTES) if (lv >= e.bond) out.add(e.id);
  for (const t of TRICKS) if (starsOf(t, progressOf(p, t.id).xp) === 3 && EMOTES.some((e) => e.id === t.id)) out.add(t.id as EmoteId);
  return out;
}
/** Mastered tricks (three stars) with no emote of their own: they join the picker as extra tokens. */
export function masteredTricks(p: PlaySave): TrickId[] {
  return TRICKS.filter((t) => starsOf(t, progressOf(p, t.id).xp) === 3 && !EMOTES.some((e) => e.id === t.id)).map((t) => t.id);
}
