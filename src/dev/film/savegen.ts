// [film21] A lived-in save for filming the app (dev-filmsave.html?now=<ms>): onboarded, the tour done, every floor of
// the oak open and furnished, two weeks of tracked nights (one restless night for the early-warning dip), a streak, a
// few owls and outfits owned. The capture script (scripts/story/film/capture.cjs) reads window.__save and puts it in
// localStorage before the game boots. Nothing here runs in the game.
import { freshSave, type Save } from '../../game/store.ts';
import { openBox, seedHome } from '../../game/home.ts';
import { demoNight } from '../../sleep/simulate.ts';

const q = new URLSearchParams(location.search);
const now = +(q.get('now') ?? Date.now());
const DAY = 864e5;
const s: Save = freshSave();
s.onboarded = true;
s.tutorial = { step: 0, stage: 'point', done: true, ticks: [] };
s.profile = { ...s.profile, interviewed: true, sleepHours: 8, phone: 'nightly', relax: ['reading', 'breathing', 'rain'], goals: ['sleep_better', 'steady_routine', 'wake_refreshed'] } as Save['profile'];
s.coins = 1840; s.gems = 64; s.xp = 2650; s.streak = 12; s.bestStreak = 12;
s.settings.hour12 = false;
s.owned.species = ['tawny', 'barn', 'snowy', 'burrowing', 'sawwhet'];
s.owned.palettes = [...s.owned.species];
s.home.unlocked = ['f1', 'f2', 'f3'];
seedHome(s);
for (const id of [...s.home.boxes]) openBox(s, id);
s.home.boxes = [];
// two weeks of nights ending last night; the fourth night back is short and restless (the dip)
const nights = [];
for (let i = 13; i >= 0; i--) {
  const dip = i === 3;
  const n = demoNight({ now: now - i * DAY, seed: 40 + i, snorer: i % 5 === 0, restless: dip ? 0.95 : 0.12 + (i % 3) * 0.04,
    ...(dip ? { start: undefined } : {}) });
  n.simulated = false;
  nights.push(n);
}
// the dip night: to bed late (01:40) instead of 23:00
{
  const d = new Date(now - 3 * DAY); d.setHours(6, 50, 0, 0); if (d.getTime() > now - 3 * DAY) d.setDate(d.getDate() - 1);
  const end = d.getTime(), start = end - (5 * 60 + 10) * 60_000;
  const n = demoNight({ start, end, seed: 77, restless: 0.9 }); n.simulated = false;
  nights[13 - 3] = n;
}
s.nights = nights;
s.lastNightKey = undefined;
s.daily = { day: '', gift: false, pets: 0 };
(window as unknown as { __save: string }).__save = JSON.stringify(s);
document.body.textContent = `save ready: ${nights.length} nights, scores ${nights.map((n) => n.report?.score).join(' ')}`;
