// Dev page for the presentation captures (dev-deck.html): writes a lived-in save (two weeks of tracked
// nights with one rough patch, a school-night routine, a player a few levels in) and then opens the game.
//   /dev-deck.html            seed and go to /?q=high
//   ?go=0                     seed only (window.__seeded = 1)
//   ?to=<path and query>      where to go afterwards
import { flush, freshSave, save } from '../game/store.ts';
import { demoNight } from '../sleep/index.ts';
import type { SleepSession } from '../sleep/types.ts';

const q = new URLSearchParams(location.search);

function nights(): SleepSession[] {
  // 15 nights ending this morning: mostly good, with a rough stretch five to seven nights ago (late
  // nights on the phone) that the weekly book shows as an early warning
  const out: SleepSession[] = [];
  const restless = [0.12, 0.18, 0.1, 0.22, 0.15, 0.62, 0.75, 0.55, 0.2, 0.3, 0.14, 0.25, 0.35, 0.2, 0.28];
  const lateMin = [0, 10, 0, 15, 5, 85, 110, 70, 20, 30, 0, 15, 40, 10, 25];
  for (let i = 0; i < restless.length; i++) {
    const d = new Date();
    d.setHours(6, 2 + ((i * 7) % 9), 0, 0);
    if (d.getTime() > Date.now()) d.setDate(d.getDate() - 1);
    d.setDate(d.getDate() - i);
    const end = d.getTime();
    const start = end - (8 * 60 + 4 - lateMin[i] + ((i * 13) % 11)) * 60_000;
    const n = demoNight({ start, end, seed: 400 + i * 17, restless: restless[i], snorer: i % 4 === 1 });
    n.simulated = false;
    n.wakeTarget = end;
    out.push(n);
  }
  return out.sort((a, b) => a.start - b.start);
}

function seed() {
  const f = freshSave();
  const today = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
  const s = {
    ...f,
    onboarded: true,
    tutorial: { step: 0, stage: 'point' as const, done: true, ticks: [] },
    profile: { you: '', goals: ['Fall asleep faster', 'Less stress'], sleepHours: 6, latency: 'slow' as const, phone: 'nightly' as const, chronotype: 'owl' as const, caffeine: 'late' as const, relax: ['reading'], interviewed: true },
    // school nights: bed 22:00, up at 06:00; Friday and Saturday a little later
    routine: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ on: true, bed: d === 5 || d === 6 ? '23:00' : '22:00', wake: d === 0 || d === 6 ? '08:00' : '06:00' })),
    sleep: { ...f.sleep, goalMin: 480, wake: '06:00', smartMin: 30, soundscape: 'amb_rain', alarmSound: 'alarm_musicbox' },
    coins: 1325, gems: 185, xp: 1720, streak: 6, bestStreak: 9,
    nights: nights(),
    settings: { ...f.settings, hour12: false, music: 0, sfx: 0, ambience: 0 },
    daily: { day: today, gift: true, pets: 0 },
    seen: { zones: ['loft', 'garden'], areas: ['woods', 'grotto', 'lake'] },
    area: 'woods',
  };
  s.lastNightKey = today;
  save.value = s;
  flush();
}

seed();
(window as unknown as { __seeded: number }).__seeded = 1;
if (q.get('go') !== '0') location.href = q.get('to') ?? '/?q=high';
