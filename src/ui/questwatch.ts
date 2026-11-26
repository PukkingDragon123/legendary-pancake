// Glue between the app and the quests: opening places counts (the shop, the globe, the clock, the book), each new day
// you visit counts, and whenever a quest becomes ready to claim a toast says so (one place for every quest's toast).
import { effect } from '@preact/signals';
import { dayKey, save } from '../game/store.ts';
import { QUEST_BY_ID, readyIds, track } from '../game/quests.ts';
import { IcoSparkle } from './icons.tsx';
import { toast } from './kit.tsx';
import { panel } from './state.ts';

const PANEL_EV = { shop: 'shop', map: 'globe', clock: 'clock', book: 'book' } as const;
let installed = false;

export function installQuestWatch() {
  if (installed) return;
  installed = true;
  let last: string | null = panel.value;
  panel.subscribe((p) => {
    if (p === last) return;
    last = p;
    const ev = p ? PANEL_EV[p as keyof typeof PANEL_EV] : undefined;
    if (ev) queueMicrotask(() => track(ev));
  });
  // a visit on a new day (for "Visit Pip on 5 different days")
  const seen = 'hoot-hollow:questDay';
  const today = dayKey();
  let had = '';
  try { had = localStorage.getItem(seen) ?? ''; } catch { /* storage blocked */ }
  if (had !== today) { try { localStorage.setItem(seen, today); } catch { /* */ } track('login'); }
  // toast each quest the moment it becomes ready (not the ones already waiting at start-up, nor on a new day)
  let prev = new Set(readyIds(save.value));
  let prevDay = dayKey();
  effect(() => {
    const s = save.value;
    let now: string[];
    try { now = readyIds(s); } catch { return; }
    const d = dayKey();
    if (d !== prevDay) { prevDay = d; prev = new Set(now); return; }
    const fresh = s.onboarded ? now.filter((id) => !prev.has(id)) : [];
    prev = new Set(now);
    fresh.slice(0, 2).forEach((id, i) => setTimeout(() => toast(`Quest done: ${QUEST_BY_ID[id]?.title ?? ''}`, IcoSparkle, 3400), 300 + i * 900));
  });
}
