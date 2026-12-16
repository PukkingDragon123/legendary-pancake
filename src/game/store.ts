// The save: one reactive object persisted to localStorage, plus the actions that change it. Every
// change goes through `edit()` so the UI updates and the save is written (debounced).
import { computed, signal } from '@preact/signals';
import type { OwlLook, OutfitSlot } from '../owl/model.ts';
import { PIECES } from '../owl/outfits.ts';
import { migrateSpecies } from '../owl/species.ts'; // [owl3]
import { PALETTE, type Skin } from '../owl/palette.ts';
import type { SleepSession } from '../sleep/types.ts';
import { defaultBlockConfig, type BlockConfig } from './blocker.ts';
import { DEFAULT_FRAME, FRAME_BY_ID, FRAME_V, STARTER_FRAMES } from '../assets/frames.ts';
import { AREAS, ITEM_BY_ID, levelOf, TRINKET, ZONE_LEVEL, type LootEntry } from './catalog.ts';
import type { AdventureResult } from './adventure.ts';
import type { QuestSave } from './quests.ts';
import { cleanFriend, type FriendSnap } from './social.ts';
import { cleanPlay, freshPlay, type PlaySave } from './play.ts'; // [play27]

export interface SleepPrefs {
  goalMin: number;
  wake: string;
  /** repeat days 0=Sun..6=Sat */
  days: number[];
  smartMin: number;
  alarmSound: string;
  alarmOn: boolean;
  reminders: boolean;
  windDownMin: number;
  mic: boolean;
  clips: boolean;
  sensitivity: number;
  soundscape: string;
  soundscapeMin: number;
  soundscapeVol: number;
}

/** Floors of the hollow oak, bottom to top. Only the ground floor is open at the start. */
export type FloorId = 'f1' | 'f2' | 'f3';
/** One piece of furniture standing in a room. Grid units are the house's build grid cells. */
export interface Placed {
  uid: string;
  id: string;
  /** grid cell of the footprint's corner (floor items) or position along the wall (wall items) */
  x: number;
  z: number;
  /** quarter turns 0..3 */
  rot: number;
  /** uid of the item this one stands on (stacked small items) */
  on?: string;
  /** mounted on a wall: height above the floor in px */
  wall?: number;
}
export interface RoomState { wall: string; floor: string; items: Placed[] }
/** What the player told Pip in the interview. */
export interface Profile {
  you: string;
  goals: string[];
  sleepHours: number;
  latency: 'quick' | 'normal' | 'slow' | 'long';
  phone: 'never' | 'sometimes' | 'nightly';
  chronotype: 'lark' | 'between' | 'owl';
  caffeine: 'none' | 'morning' | 'late';
  relax: string[];
  interviewed: boolean;
}
/** One day's page in the Book's diary. */
export interface DiaryEntry { note: string; at: number }
/** The weekly routine: one plan per weekday, 0 = Sunday. */
export interface DayPlan { on: boolean; bed: string; wake: string }
export interface ShopState {
  /** dayKey the daily deals were rolled for */
  day: string;
  bought: string[];
  free: boolean;
  /** gacha pity per series: pulls since the last 5-star / 4-star */
  pity: Record<string, { five: number; four: number; total: number; guaranteed?: boolean }>;
}

/** [profile] A portrait taken in the photo studio (src/world/stages/studio.ts): a small WebP/PNG data URL. */
export interface Photo {
  url: string;
  at: number;
  pose: string;
  mood: string;
  backdrop: string;
  /** shown in the portrait frame (false: the live owl, the photo kept for later) */
  on: boolean;
}

export interface Save {
  v: 2;
  /** the hollow oak: rooms per floor, which floors are open, unopened moving boxes */
  home: { floors: Partial<Record<FloorId, RoomState>>; unlocked: FloorId[]; boxes: string[]; seeded: boolean };
  /** furniture kept in storage (not placed): item id -> count */
  inventory: Record<string, number>;
  profile: Profile;
  routine: DayPlan[];
  shop: ShopState;
  name: string;
  look: OwlLook;
  coins: number;
  gems: number;
  xp: number;
  streak: number;
  bestStreak: number;
  lastNightKey?: string;
  owned: { items: string[]; pieces: string[]; palettes: string[]; skins: string[]; species: string[]; finishes: string[]; /** [ui5] portrait frames */ frames: string[] };
  /** [ui5] the frame round the live owl portrait on the name sign (catalog FRAMES) */
  frame: string;
  /** [ui12] frame defaults version: 2 = the carved wooden frame is the default (older saves on the porthole move to it) */
  frameV?: number;
  /** [profile] the studio portrait in the frame (null / missing: the live owl) */
  photo?: Photo | null;
  /** [profile] friends added from their friend codes: local snapshots (src/game/social.ts) */
  friends?: FriendSnap[];
  /** [profile] this owl's id in friend codes (random, made once) */
  pid?: string;
  /** extra copies of furniture the player owns beyond those placed (inventory counts) */
  furniture: Record<string, string>;
  collection: Record<string, number>;
  area: string;
  sleep: SleepPrefs;
  nights: SleepSession[];
  /** the night in progress */
  active?: { session: SleepSession; area: string; peeks: number[] };
  /** finished night waiting for the morning reveal */
  pending?: { sessionId: string; adventure: AdventureResult };
  /** [flight27] flight: the bedtime flight chosen last ('breathe' with your owl, or 'fly' without prompts) */
  breath: { sessions: number; minutes: number; pattern: string; durationMin: number; haptics: boolean; voice: boolean; lastDay?: string; flight?: 'breathe' | 'fly' };
  plus: { active: boolean; plan?: 'monthly' | 'yearly'; since?: number; lastStipend?: number };
  settings: { music: number; sfx: number; ambience: number; hour12: boolean; quality: 'auto' | 'low' | 'high'; reduceMotion: boolean };
  blocker: BlockConfig;
  onboarded: boolean;
  daily: { day: string; gift: boolean; pets: number };
  seen: { zones: string[]; areas: string[] };
  /** daily, weekly and story quest progress (quests.ts); older saves may hold the old daily-only shape */
  quests?: QuestSave | { day: string; list: unknown[] };
  /** the Book's diary: a free note per calendar day (dayKey), written in the briefing room */
  diary?: Record<string, DiaryEntry>;
  /** [tutor] the guided tour of the hollow after the interview: finished, or the step to resume at (missing: not taken yet) */
  tutorial?: Tutorial;
  /** [postcard] postcards your owl mailed home: place id -> when (the first night spent there; src/game/postcards.ts) */
  postcards?: Record<string, number>;
  /** [play27] Play mode with your owl: bond, tricks, training energy (src/game/play.ts) */
  play?: PlaySave;
}
/** [tutor] the tour's progress; `gift` says its acorns were already given (a replay does not pay twice) */
export interface Tutorial { done: boolean; step: number; gift?: boolean }

const KEY = 'hoot-hollow:save:v1';

export function freshSave(): Save {
  const hour12 = (() => { try { return new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hour12 ?? false; } catch { return false; } })();
  return {
    v: 2, name: '', look: { skin: 'owl', species: 'tawny', palette: 'tawny', outfit: { head: 'nightcap' } },
    home: { floors: {}, unlocked: ['f1'], boxes: [], seeded: false },
    inventory: {},
    profile: { you: '', goals: [], sleepHours: 8, latency: 'normal', phone: 'sometimes', chronotype: 'between', caffeine: 'morning', relax: [], interviewed: false },
    routine: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ on: true, bed: d === 5 || d === 6 ? '23:30' : '23:00', wake: d === 0 || d === 6 ? '08:00' : '07:00' })),
    shop: { day: '', bought: [], free: false, pity: {} },
    coins: 250, gems: 20, xp: 0, streak: 0, bestStreak: 0,
    owned: { items: ['nestbed', 'moonlamp', 'roundrug', 'fernpot', 'candles', 'stool'], pieces: ['nightcap', 'sprout', 'satchel'], palettes: ['tawny'], skins: ['owl'], species: ['tawny'], finishes: ['wall_heartwood', 'floor_planks'], frames: [...STARTER_FRAMES] },
    frame: DEFAULT_FRAME,
    frameV: FRAME_V,
    photo: null, friends: [], pid: newPid(),
    furniture: { g_back: 'nestbed', g_left: 'moonlamp', g_mid: 'roundrug', g_frontL: 'fernpot' },
    collection: {}, area: 'woods',
    sleep: { goalMin: 480, wake: '07:00', days: [1, 2, 3, 4, 5], smartMin: 20, alarmSound: 'alarm_musicbox', alarmOn: true, reminders: true, windDownMin: 30, mic: true, clips: false, sensitivity: 0.5, soundscape: 'amb_rain', soundscapeMin: 30, soundscapeVol: 0.6 },
    nights: [],
    breath: { sessions: 0, minutes: 0, pattern: 'settle', durationMin: 3, haptics: true, voice: true },
    plus: { active: false },
    settings: { music: 0.5, sfx: 0.8, ambience: 0.7, hour12, quality: 'auto', reduceMotion: false },
    blocker: defaultBlockConfig(),
    onboarded: false,
    daily: { day: '', gift: false, pets: 0 },
    seen: { zones: [], areas: ['woods'] },
    play: freshPlay(),
  };
}

function load(): Save {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw) as Save & { acorns?: number; stones?: number };
      const f = freshSave();
      // v1 -> v2: acorns became owl coins, moonstones became moon gems
      if (s.coins === undefined && s.acorns !== undefined) { s.coins = s.acorns; delete s.acorns; }
      if (s.gems === undefined && s.stones !== undefined) { s.gems = s.stones; delete s.stones; }
      s.v = 2;
      s.name = ''; // the owl has no name (older saves called it Pip); the field stays for old saves
      migrateSpecies(s); // [owl3] the owl line is eight species: retired ones move to their nearest relative
      // players from before the tour don't get it pushed on them (Settings can replay it)
      if (s.onboarded && !s.tutorial) s.tutorial = { done: true, step: 99, gift: true };
      // shallow-merge new fields into older saves
      return migrateProfile(migrateFrames({ ...f, ...s, frameV: s.frameV, home: { ...f.home, ...s.home }, profile: { ...f.profile, ...s.profile }, shop: { ...f.shop, ...s.shop }, look: { ...f.look, ...s.look }, sleep: { ...f.sleep, ...s.sleep }, breath: { ...f.breath, ...s.breath }, settings: { ...f.settings, ...s.settings }, plus: { ...f.plus, ...s.plus }, owned: { ...f.owned, ...s.owned }, daily: { ...f.daily, ...s.daily }, seen: { ...f.seen, ...s.seen }, blocker: { ...f.blocker, ...s.blocker }, diary: cleanDiary(s.diary), tutorial: cleanTutorial(s.tutorial), postcards: cleanPostcards(s.postcards, (s as { travel?: unknown }).travel), play: cleanPlay(s.play) }));
    }
  } catch { /* ignore */ }
  return freshSave();
}

/** [tutor] The tour's progress from a stored save: anything malformed reads as "not taken yet". */
export function cleanTutorial(t: unknown): Tutorial | undefined {
  if (!t || typeof t !== 'object') return undefined;
  const o = t as Partial<Tutorial>;
  const step = typeof o.step === 'number' && Number.isFinite(o.step) ? Math.max(0, Math.min(99, Math.floor(o.step))) : 0;
  return { done: o.done === true, step, ...(o.gift === true ? { gift: true } : {}) };
}

/** [postcard] The postcards from a stored save: only place-shaped ids with a sane time survive; places already in
 * the travel log (slept there before postcards existed) get theirs, dated their first night. (No catalog lookups
 * here: the save loads while catalog.ts may still be loading; the UI only ever reads the ids of real places.) */
export function cleanPostcards(p: unknown, travel?: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  const ok = (id: string, t: unknown): t is number => /^[a-z]{2,24}$/.test(id) && typeof t === 'number' && Number.isFinite(t) && t > 0;
  const nights = travel && typeof travel === 'object' ? (travel as { nights?: unknown }).nights : undefined;
  if (nights && typeof nights === 'object') {
    for (const [id, e] of Object.entries(nights as Record<string, unknown>)) {
      const first = e && typeof e === 'object' ? (e as { first?: unknown }).first : undefined;
      if (ok(id, first)) out[id] = first;
    }
  }
  if (p && typeof p === 'object') for (const [id, t] of Object.entries(p as Record<string, unknown>)) if (ok(id, t)) out[id] = t;
  return out;
}

/** The diary from a stored save: only well-formed day pages survive (a bad entry never breaks loading). */
export function cleanDiary(d: unknown): Record<string, DiaryEntry> {
  const out: Record<string, DiaryEntry> = {};
  if (!d || typeof d !== 'object') return out;
  for (const [k, v] of Object.entries(d as Record<string, unknown>)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !v || typeof v !== 'object') continue;
    const e = v as Partial<DiaryEntry>;
    if (typeof e.note === 'string') out[k] = { note: e.note.slice(0, 4000), at: typeof e.at === 'number' ? e.at : 0 };
  }
  return out;
}

/** [ui5] Saves from before portrait frames: the starter frames are always owned, and the chosen frame must exist and be owned. */
export function migrateFrames(s: Save): Save {
  // [ui12] the old default brass porthole gives way to the carved wooden frame (once; the porthole stays owned)
  if ((s.frameV ?? 0) < FRAME_V) { if (s.frame === 'porthole') s.frame = DEFAULT_FRAME; s.frameV = FRAME_V; }
  const have = Array.isArray(s.owned.frames) ? s.owned.frames.filter((id) => FRAME_BY_ID[id]) : [];
  for (const id of STARTER_FRAMES) if (!have.includes(id)) have.push(id);
  s.owned = { ...s.owned, frames: have };
  if (typeof s.frame !== 'string' || !FRAME_BY_ID[s.frame] || !have.includes(s.frame)) s.frame = DEFAULT_FRAME;
  return s;
}

/** [profile] a fresh random id for friend codes */
export function newPid(): string {
  const a = new Uint8Array(6);
  try { crypto.getRandomValues(a); } catch { for (let i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256); }
  return Array.from(a, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 10);
}
/** [profile] The studio photo, the friends list and the friend-code id, checked: anything malformed is dropped. */
export function migrateProfile(s: Save): Save {
  const p = s.photo;
  const okPhoto = !!p && typeof p === 'object' && typeof p.url === 'string' && /^data:image\/(png|webp|jpeg);base64,/.test(p.url) && p.url.length < 600_000;
  s.photo = okPhoto ? { url: p!.url, at: Number(p!.at) || 0, pose: String(p!.pose ?? ''), mood: String(p!.mood ?? ''), backdrop: String(p!.backdrop ?? ''), on: p!.on !== false } : null;
  const seen = new Set<string>();
  s.friends = (Array.isArray(s.friends) ? s.friends : []).map(cleanFriend).filter((f): f is FriendSnap => !!f && !seen.has(f.id) && !!seen.add(f.id)).slice(0, 200);
  if (typeof s.pid !== 'string' || !/^[a-z0-9]{6,16}$/.test(s.pid)) s.pid = newPid();
  return s;
}

export const save = signal<Save>(load());
let timer = 0;
function persist() {
  clearTimeout(timer);
  timer = window.setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(save.value)); } catch { /* storage full or blocked */ } }, 250);
}
/** Change the save. `f` mutates a copy; the copy becomes the new state. */
export function edit(f: (s: Save) => void) {
  const s = structuredClone(save.value);
  f(s);
  save.value = s;
  persist();
}
export function flush() { clearTimeout(timer); try { localStorage.setItem(KEY, JSON.stringify(save.value)); } catch { /* */ } }
export function resetSave() { try { localStorage.removeItem(KEY); } catch { /* storage blocked */ } save.value = freshSave(); }

// ------------------------------------------------------------------ derived

export const level = computed(() => levelOf(save.value.xp));
export const zones = computed(() => ({ loft: level.value.level >= ZONE_LEVEL.loft, garden: level.value.level >= ZONE_LEVEL.garden, deck: level.value.level >= ZONE_LEVEL.deck }));
export const areaOpen = (id: string) => {
  const a = AREAS.find((x) => x.id === id);
  if (!a) return false;
  return level.value.level >= a.level && save.value.bestStreak >= (a.streak ?? 0);
};

export const dayKey = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// ------------------------------------------------------------------ ownership

export function ownsEntry(s: Save, e: Pick<LootEntry, 'kind' | 'id'>): boolean {
  if (e.kind === 'item') return s.owned.items.includes(e.id);
  if (e.kind === 'finish') return s.owned.finishes.includes(e.id);
  if (e.kind === 'skin') return s.owned.skins.includes(e.id);
  if (e.kind === 'species') return s.owned.species.includes(e.id);
  if (e.kind === 'piece') return s.owned.pieces.includes(e.id);
  if (e.kind === 'palette') return s.owned.palettes.includes(e.id);
  if (e.kind === 'frame') return (s.owned.frames ?? []).includes(e.id); // [ui5]
  return (s.collection[e.id] ?? 0) > 0;
}

export function grant(s: Save, e: Pick<LootEntry, 'kind' | 'id'>) {
  if (e.kind === 'item') { if (!s.owned.items.includes(e.id)) s.owned.items.push(e.id); s.inventory[e.id] = (s.inventory[e.id] ?? 0) + 1; }
  if (e.kind === 'piece' && !s.owned.pieces.includes(e.id)) s.owned.pieces.push(e.id);
  if (e.kind === 'palette' && !s.owned.palettes.includes(e.id)) s.owned.palettes.push(e.id);
  if (e.kind === 'trinket') s.collection[e.id] = (s.collection[e.id] ?? 0) + 1;
  if (e.kind === 'finish' && !s.owned.finishes.includes(e.id)) s.owned.finishes.push(e.id);
  if (e.kind === 'skin' && !s.owned.skins.includes(e.id)) s.owned.skins.push(e.id);
  if (e.kind === 'species' && !s.owned.species.includes(e.id)) s.owned.species.push(e.id);
  if (e.kind === 'frame' && FRAME_BY_ID[e.id]) { s.owned.frames ??= []; if (!s.owned.frames.includes(e.id)) s.owned.frames.push(e.id); } // [ui5]
}

export type Buyable = { kind: 'item' | 'piece' | 'palette'; id: string };
export function priceOf(b: Buyable): { coins?: number; gems?: number } {
  if (b.kind === 'item') { const it = ITEM_BY_ID[b.id]; return it?.gems ? { gems: it.gems } : { coins: it?.price ?? 0 }; }
  if (b.kind === 'piece') { const p = PIECES.find((x) => x.id === b.id); return p?.premium ? { gems: p.price } : { coins: p?.price ?? 0 }; }
  const p = PALETTE[b.id];
  return p?.premium ? { gems: p.price } : { coins: p?.price ?? 0 };
}

/** Try to buy something. Returns an error message, or null on success. */
export function buy(b: Buyable): string | null {
  const s = save.value;
  if (ownsEntry(s, b)) return 'Already yours';
  const p = priceOf(b);
  if (p.gems && s.gems < p.gems) return 'Not enough moonstones';
  if (p.coins && s.coins < p.coins) return 'Not enough coins';
  edit((x) => { x.coins -= p.coins ?? 0; x.gems -= p.gems ?? 0; grant(x, b); });
  void import('./quests.ts').then((q) => q.track('buy'));
  return null;
}

export function wear(slot: OutfitSlot, id: string | null) {
  edit((s) => { if (id) s.look.outfit[slot] = id; else delete s.look.outfit[slot]; });
  void import('./quests.ts').then((q) => q.progress('dress'));
}
/** [ui5] Put a frame round the owl portrait (only one you own). Returns false when it isn't yours. */
export function setFrame(id: string): boolean {
  if (!FRAME_BY_ID[id] || !ownsEntry(save.value, { kind: 'frame', id })) return false;
  if (save.value.frame !== id) { edit((s) => { s.frame = id; }); void import('./quests.ts').then((q) => { q.track('dress'); q.track('frame'); }); }
  return true;
}
/** [profile] Keep a studio photo as the portrait (and put it in the frame). */
export function setPhoto(p: Omit<Photo, 'on'> | null, on = true) {
  edit((s) => { s.photo = p ? { ...p, on } : null; });
}
/** [profile] Show the studio photo in the frame, or the live owl. */
export function usePhoto(on: boolean) {
  if (!save.value.photo) return;
  edit((s) => { if (s.photo) s.photo.on = on; });
}
export function setCoat(id: string) { edit((s) => { s.look.palette = id; }); void import('./quests.ts').then((q) => { q.track('dress'); q.track('coat'); }); }

export function placeFurniture(slot: string, item: string | null) {
  edit((s) => { if (item) { for (const [k, v] of Object.entries(s.furniture)) if (v === item) delete s.furniture[k]; s.furniture[slot] = item; } else delete s.furniture[slot]; });
  if (item) void import('./quests.ts').then((q) => q.progress('decorate'));
}

export const trinketName = (id: string) => TRINKET[id]?.name ?? id;
