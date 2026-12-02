// Pip's tour of the Hollow: a step-by-step guide shown on the first visit home after the interview. Each step points at
// a real part of the screen (a CSS selector, or Pip himself) with a soft spotlight and a short line from Pip (Sleep,
// Clock and Book point only at their shelf buttons, never inside their screens, so redesigns there can't break it). Some
// steps wait for you to open a place (the Sleep lamp, the Build blueprint...): once it is open the step says what to do
// inside, and the tour moves on when you close it. Nothing ever blocks: every step has Next, the tour has Skip, and
// clicks go straight through to the game. Progress is saved; Settings can replay it.
//
// This file is the pure state machine (tested in tutorial.test.ts); src/ui/tutorial.tsx draws it.
import type { QuestEv } from './quests.ts';

export type TutPanel = 'sleep' | 'clock' | 'book' | 'build' | 'wardrobe' | 'shop' | 'map' | 'quests';
export interface TutStep {
  id: string;
  /** what to point at: a CSS selector (every match, as one box), 'pip' (Pip on screen), 'zoom' (the middle of the scene) or '' (nothing) */
  target: string;
  /** Pip's line while pointing */
  say: string;
  /** a panel the step invites you to open; when it opens the step goes 'inside' */
  opens?: TutPanel;
  /** Pip's line once that panel is open */
  inside?: string;
  /** what to point at inside the panel (optional) */
  insideTarget?: string;
  /** little to-dos inside the panel, ticked by tracked events */
  todo?: { ev: QuestEv; label: string }[];
  /** an event that finishes this step by itself (e.g. tapping Pip) */
  doneOn?: QuestEv;
}

export const TOUR: TutStep[] = [
  { id: 'home', target: 'zoom', say: 'Welcome home! This is my hollow oak. *Pinch* or scroll to zoom in and out, and drag to look around.' },
  { id: 'pip', target: 'pip', say: "That's me! Tap me to say hello, or rub my head. I *love* head scratches.", doneOn: 'tapPip' },
  { id: 'sleep', target: '.hh-mobj.sleep', say: 'The *lamp* is Sleep. Tap it at bedtime and we do our little ritual together.', opens: 'sleep',
    inside: 'This is where we wind down and say *goodnight*. Close it when you are ready to move on.' },
  { id: 'clock', target: '.hh-mobj.clock', say: 'The *cuckoo clock* sets your alarm and bedtime for each day of the week.', opens: 'clock',
    inside: 'Set when you wake, and I ring _gently_ when you are sleeping lightly. Close it to carry on.' },
  { id: 'book', target: '.hh-mobj.book', say: 'My *journal* keeps every night: scores, sleep stages and your dream notes.', opens: 'book',
    inside: 'After each night, your report lands here. Close the book when you are done looking.' },
  { id: 'build', target: '.hh-tag[aria-label^="Build"]', say: 'Moving boxes everywhere! Tap *Build* and let us unpack.', opens: 'build',
    inside: 'Tap a *moving box* to unpack it, then pick something and put it in the room.', insideTarget: '',
    todo: [{ ev: 'unbox', label: 'Unpack a box' }, { ev: 'place', label: 'Place an item' }] },
  { id: 'dress', target: '.hh-tag[aria-label^="Dress"]', say: 'Fancy a new look? *Dress up* has hats, scarves, coats and frames.', opens: 'wardrobe',
    inside: 'Tap anything to try it on. Close the wardrobe to keep the look.', todo: [{ ev: 'dress', label: 'Try something on' }] },
  { id: 'shop', target: '.hh-tag[aria-label^="Shop"]', say: 'Barnaby the beaver runs the *Lodge Store*. New deals every day!', opens: 'shop',
    inside: 'Grab the free gift on the counter, browse the deals, or make a wish at the Lucky Barrel.' },
  { id: 'map', target: '.hh-tag[aria-label^="Map"]', say: 'Every night I fly somewhere real. The *globe* shows where.', opens: 'map',
    inside: 'Tap a pin to see a place and its souvenir, and pick where I explore tonight.' },
  { id: 'quests', target: '.hh-tag[aria-label^="Quests"]', say: 'Quests! Little goals every day and week, and a big story to finish.', opens: 'quests',
    inside: 'When a quest is done, tap its reward to *claim* it. New daily quests every morning.' },
  { id: 'rewards', target: '[data-chip]', say: 'Acorns and moon gems land up here. Sleep well, finish quests, and spend them on lovely things.' },
  { id: 'done', target: '', say: "That's the tour! Here's a little welcome gift. _Sleep well tonight..._" },
];

export interface TutState {
  /** index into TOUR */
  step: number;
  /** pointing at the thing, or inside the panel it opened */
  stage: 'point' | 'inside';
  done: boolean;
  skipped?: boolean;
  /** events seen during the current step (for its to-dos) */
  ticks?: QuestEv[];
}
export const freshTut = (): TutState => ({ step: 0, stage: 'point', done: false, ticks: [] });

export type TutEvent =
  | { type: 'next' }
  | { type: 'skip' }
  | { type: 'restart' }
  | { type: 'panel'; panel: string | null }
  | { type: 'act'; ev: QuestEv };

const advance = (s: TutState): TutState => (s.step + 1 >= TOUR.length ? { ...s, step: TOUR.length - 1, stage: 'point', done: true, ticks: [] } : { ...s, step: s.step + 1, stage: 'point', ticks: [] });

/** The tour's state after an event (pure). */
export function tutReduce(s: TutState, e: TutEvent): TutState {
  if (e.type === 'restart') return freshTut();
  if (s.done) return s;
  if (e.type === 'skip') return { ...s, done: true, skipped: true, stage: 'point' };
  const st = TOUR[Math.min(s.step, TOUR.length - 1)];
  if (e.type === 'next') return advance(s);
  if (e.type === 'panel') {
    if (s.stage === 'point' && st.opens && e.panel === st.opens) return { ...s, stage: 'inside' };
    // build mode also opens as 'decorate'
    if (s.stage === 'point' && st.opens === 'build' && e.panel === 'decorate') return { ...s, stage: 'inside' };
    if (s.stage === 'inside' && e.panel !== st.opens && !(st.opens === 'build' && e.panel === 'decorate')) return advance(s);
    return s;
  }
  if (e.type === 'act') {
    if (st.doneOn === e.ev && s.stage === 'point') return advance(s);
    if (st.todo?.some((t) => t.ev === e.ev) && !(s.ticks ?? []).includes(e.ev)) return { ...s, ticks: [...(s.ticks ?? []), e.ev] };
  }
  return s;
}

/** The step to show, or null when the tour is over. */
export const tutStep = (s: TutState | undefined): TutStep | null => (!s || s.done ? null : TOUR[Math.min(s.step, TOUR.length - 1)]);
/** Steps finished so far, for the "3 of 12" counter. */
export const tutProgress = (s: TutState) => ({ at: Math.min(s.step, TOUR.length - 1) + 1, of: TOUR.length });
/** The welcome gift at the end of the tour (not on a skip). */
export const TOUR_GIFT = { coins: 100, gems: 10 };
