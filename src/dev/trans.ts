// Dev page for the transitions (dev-trans.html): a stand-in game screen (a world picture on the #world canvas and an
// interface in #ui, both read by the transitions' stills exactly as in the game) with transitions frozen or played
// over it. The old place is the oak's living room, the new one the shop.
//   ?kind=page&T=0.6       one still at clock T (0..2; 1 = covered): before 1 the old place is under it, after it the new
//   &rev=1 &x=..&y=..       played the other way round / centred on a point (CSS px)
//   ?play=page              play it for real, over and over (the places swap in the middle)
//   &bgA=..&bgB=..          world pictures (URLs) for the old and the new place (default: painted stand-ins)
// window.hhDev.frame(kind, T) sets the screen for T and draws that frame (a promise); window.hhTrans (trans3d.ts) has
// preview / bench / benchAll for screenshots and timing.
import { grab3D, preview3D, type Kind3D } from '../ui/chrome/trans3d.ts';
import { preloadDom } from '../ui/chrome/trans/grab.ts';
import { transition } from '../ui/chrome/transition.ts';
import { loadTextures, texAbs } from '../ui/real/tex.ts';

const q = new URLSearchParams(location.search);
document.body.style.cssText = 'margin:0;overflow:hidden;background:#111;font-family:Georgia,serif';
const world = document.getElementById('world') as HTMLCanvasElement;
Object.assign(world.style, { position: 'fixed', left: '0', top: '0', width: '100vw', height: '100vh' });
const ui = document.getElementById('ui')!;
Object.assign(ui.style, { position: 'fixed', inset: '0', zIndex: '2', pointerEvents: 'none' });

const load = (u: string | null) => new Promise<HTMLImageElement | null>((res) => { if (!u) { res(null); return; } const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = u; });

/** a painted stand-in world: a warm room (old) or a bright log shop (new) */
function paintWorld(g: CanvasRenderingContext2D, w: number, h: number, place: 'A' | 'B') {
  const sky = g.createLinearGradient(0, 0, 0, h);
  if (place === 'A') { sky.addColorStop(0, '#3a2414'); sky.addColorStop(0.6, '#6a4222'); sky.addColorStop(1, '#2a180c'); }
  else { sky.addColorStop(0, '#8a5a2a'); sky.addColorStop(0.5, '#c88a48'); sky.addColorStop(1, '#5a3a1a'); }
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(${place === 'A' ? '30,16,6' : '90,50,20'},0.35)`; g.fillRect(0, (i / 14) * h, w, 3); }
  g.fillStyle = place === 'A' ? '#ffd890' : '#fff0c8';
  g.beginPath(); g.arc(w * 0.75, h * 0.3, Math.min(w, h) * 0.05, 0, 7); g.fill();
  g.fillStyle = place === 'A' ? '#5a3a6a' : '#3a6a3a'; g.fillRect(w * 0.3, h * 0.45, w * 0.4, h * 0.3);
  g.fillStyle = '#e8d8b8'; g.beginPath(); g.ellipse(w * 0.5, h * 0.62, w * 0.09, h * 0.08, 0, 0, 7); g.fill();
}
let imgA: HTMLImageElement | null = null, imgB: HTMLImageElement | null = null;
function setWorld(place: 'A' | 'B') {
  const w = innerWidth, h = innerHeight;
  if (world.width !== w || world.height !== h) { world.width = w; world.height = h; }
  const g = world.getContext('2d')!;
  const im = place === 'A' ? imgA : imgB;
  if (im) { const k = Math.max(w / im.naturalWidth, h / im.naturalHeight); g.drawImage(im, (w - im.naturalWidth * k) / 2, (h - im.naturalHeight * k) / 2, im.naturalWidth * k, im.naturalHeight * k); }
  else paintWorld(g, w, h, place);
}

/** the interface: carved walnut plaques, brass-edged buttons, paper cards, as the game's HUD is built */
function setUi(place: 'A' | 'B') {
  const wal = `url('${texAbs('walnut')}')`, pap = `url('${texAbs('paper')}')`, lea = `url('${texAbs('leather')}')`;
  const plaque = `background:${wal} center/256px;border:2px solid #c89a4a;border-radius:10px;box-shadow:0 3px 6px rgba(0,0,0,.4);color:#f6e6c4;text-shadow:0 1px 2px rgba(0,0,0,.8)`;
  const card = `background:${pap} center/220px;border:1px solid #8a6a40;border-radius:6px;color:#3a2a18`;
  const narrow = innerWidth < 600;
  ui.innerHTML = place === 'A' ? `
    <div style="position:absolute;left:12px;top:12px;padding:8px 16px;font-size:22px;${plaque}"><b>Pip</b> <span style="font-size:15px;opacity:.85">Fledgling</span></div>
    <div style="position:absolute;right:12px;top:12px;padding:6px 14px;font-size:16px;${plaque}">275 acorns</div>
    ${['Build', 'Shop', 'Dress up', 'Quests', 'Map', 'Settings'].map((t, i) => `<div style="position:absolute;right:10px;top:${90 + i * 58}px;padding:4px 10px;font-size:15px;${card};transform:rotate(${(i % 2 ? 2 : -2)}deg)">${t}</div>`).join('')}
    <div style="position:absolute;left:12px;right:${narrow ? 12 : innerWidth * 0.45}px;bottom:${narrow ? 96 : 24}px;padding:10px 14px;font-size:17px;${card}"><b>Bedtime 11:00 PM</b><br><span style="font-size:13px">Wake 7:00 AM · Scottish Highlands</span>
      <span style="position:absolute;right:10px;top:12px;padding:6px 14px;border-radius:8px;background:${lea} center/128px;color:#fff;border:2px solid #d8a040">Plan</span></div>
    ${narrow ? `<div style="position:absolute;left:0;right:0;bottom:0;height:70px;${plaque};border-radius:0;display:flex;justify-content:space-around;align-items:center;font-size:16px"><span>Sleep</span><span>Clock</span><span>Book</span></div>` : ''}`
    : `
    <div style="position:absolute;left:12px;top:12px;padding:6px 16px;font-size:18px;${card}">&larr; Leave</div>
    <div style="position:absolute;right:12px;top:12px;padding:6px 14px;font-size:16px;${plaque}">275 acorns</div>
    <div style="position:absolute;left:${narrow ? 20 : innerWidth * 0.3}px;top:${innerHeight * 0.18}px;font-size:22px;color:#fff6e0;text-shadow:0 2px 3px #000">Barnaby<br><b>Welcome, friend!</b></div>
    ${['Silver Bell', 'Eagle-Owl', 'Grand Armoire'].map((t, i) => `<div style="position:absolute;left:${(narrow ? 16 : innerWidth * 0.25) + i * (narrow ? 122 : 220)}px;top:${innerHeight * 0.6}px;width:${narrow ? 108 : 190}px;padding:10px 6px;text-align:center;font-size:15px;${card};transform:rotate(${(i - 1) * 3}deg)">${t}<br><b style="color:#7a3a1a">${120 + i * 180}</b></div>`).join('')}
    <div style="position:absolute;left:0;right:0;bottom:0;height:64px;${plaque};border-radius:0;display:flex;justify-content:space-around;align-items:center;font-size:15px"><span>Deals</span><span>Handmade</span><span>Stash</span><span>Frames</span></div>`;
}
function setPlace(place: 'A' | 'B') { setWorld(place); setUi(place); }
const frameWait = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
const o = { rev: q.has('rev'), x: q.has('x') ? +q.get('x')! : undefined, y: q.has('y') ? +q.get('y')! : undefined };

/** set the screen for clock T (the old place before 1, the new one after) with both stills taken, and draw the frame */
async function frame(kind: Kind3D, T: number, time = 1.3) {
  setPlace('A'); await frameWait(); grab3D('old');
  setPlace('B'); await frameWait(); grab3D('new');
  setPlace(T < 1 ? 'A' : 'B');
  preview3D(kind, T, o, time);
  await frameWait();
}
const W = window as unknown as { __ready?: number; hhDev?: unknown };
W.hhDev = { frame, setPlace };

async function main() {
  await Promise.race([loadTextures(), new Promise((r) => setTimeout(r, 4000))]);
  [imgA, imgB] = await Promise.all([load(q.get('bgA')), load(q.get('bgB'))]);
  setPlace('B'); preloadDom(); setPlace('A'); preloadDom();
  await new Promise((r) => setTimeout(r, 300));
  if (q.get('play')) {
    const k = q.get('play') as Kind3D;
    let at: 'A' | 'B' = 'A';
    setPlace(at);
    const loop = async () => { await transition(k, () => { at = at === 'A' ? 'B' : 'A'; setPlace(at); }, { reverse: o.rev, x: o.x, y: o.y }); setTimeout(loop, 900); };
    void loop();
  } else if (q.get('kind')) await frame(q.get('kind') as Kind3D, +(q.get('T') ?? 0.55));
  else setPlace('A');
  W.__ready = 1;
}
void main();
