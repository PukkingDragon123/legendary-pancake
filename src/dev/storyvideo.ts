// The 1-minute storyboard video "ฝันดี" (dev-storyvideo.html), v2: the game's own 3D world under cards in the game's UI
// materials (parchment, walnut, leather, brass) and its 3D icons, with lots of the game's owls animated on top
// Timings follow the Thai script (บทพูด_Script.txt) section by section; the voice is recorded over it.
//   backgrounds  3D plates of the world filmed by dev-storyscene.html (public/_story/plates/*.png), with slow, smooth
//                camera moves (eased push-ins and pans), and the game's own screens (public/_story/shots/*.jpg)
//   owls         sprite loops of the game's owls filmed by dev-owlstudio.html (public/_story/owls/<clip>/fNNN.webp),
//                drawn "on twos" like a cartoon, with squash and stretch, motion lines, pops, sparkles, zzz and notes
//   transitions  the game's own feathers, stars, page, sunrise, fireflies and curtain (src/ui/chrome/transition.ts),
//                a cartoon cloud bank and a whip pan; no blueprint
//   type         Nunito (the game's face) for Latin; Thai in Mitr (titles), IBM Plex Sans Thai Looped (text) and
//                Mali (hand-written notes); the files are in deliverables/presentation/fonts
// window.seek(t) (0..60 s) draws one frame and resolves once its pictures are in; window.__sfx lists the sound cues.
// ?t=12 shows one moment; &name=... adds the presenter's name to the title.
import { loadTextures, TEX_URL } from '../ui/real/tex.ts';
import { previewTransition, clearTransition, type TransitionKind } from '../ui/chrome/transition.ts';
import { installIconSet, iconSrc } from '../ui/chrome/iconset.ts';

const q = new URLSearchParams(location.search);
const W = 1920, H = 1080, T_END = 60;
const S = '/_story/', FONTS = '/deliverables/presentation/fonts/';

// ------------------------------------------------------------------ timing
const SEC: [number, number, string, string][] = [
  [0, 8, '01', 'แนะนำ'], [8, 19, '02', 'ที่มาของปัญหา'], [19, 32, '03', 'นวัตกรรม · วิธีใช้'], [32, 38, '04', 'หลักการวิจัย'],
  [38, 48, '05', 'ช่วยสุขภาพจิตอย่างไร'], [48, 57, '06', 'การเชื่อมโยง'], [57, 60, '07', 'แหล่งอ้างอิง'],
];
type Cut = { at: number; kind: TransitionKind | 'clouds' | 'whip'; ci: number; co: number };
const CUTS: Cut[] = [
  { at: 2.6, kind: 'stars', ci: 0.55, co: 0.6 },
  { at: 8, kind: 'feathers', ci: 0.6, co: 0.65 },
  { at: 13.5, kind: 'whip', ci: 0.22, co: 0.28 },
  { at: 19, kind: 'iris', ci: 0.5, co: 0.55 },
  { at: 32, kind: 'page', ci: 0.5, co: 0.5 },
  { at: 38, kind: 'sunrise', ci: 0.55, co: 0.6 },
  { at: 48, kind: 'fireflies', ci: 0.55, co: 0.6 },
  { at: 57, kind: 'curtain', ci: 0.45, co: 0.5 },
];
const SCENES: [number, string][] = [[0, 's1a'], [2.6, 's1b'], [8, 's2a'], [13.5, 's2b'], [19, 's3a'], [25.6, 's3b'], [32, 's4'], [38, 's5'], [48, 's6'], [57, 's7']];

// ------------------------------------------------------------------ easing
const cl = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const k = (t: number, a: number, d = 0.5) => cl((t - a) / d);
const eo = (x: number) => 1 - Math.pow(1 - cl(x), 3);
const eio = (x: number) => { x = cl(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
/** a springy 0 -> 1 with one overshoot and a settle */
const spring = (x: number) => { x = cl(x); return 1 - Math.exp(-6.5 * x) * Math.cos(11 * x); };
const bounceOut = (x: number) => { x = cl(x); const n = 7.5625, d = 2.75; if (x < 1 / d) return n * x * x; if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75; if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375; return n * (x -= 2.625 / d) * x + 0.984375; };
const rnd = (i: number, s = 1) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };

// ------------------------------------------------------------------ sound cues (rendered into the soundtrack by the script)
const SFX: [number, string, number][] = [];
const cue = (t: number, id: string, vol = 0.6) => SFX.push([t, id, vol]);

// ------------------------------------------------------------------ the page
const CSS = `
@font-face { font-family: 'SV Display'; src: url(${FONTS}fuzzy-bubbles-latin-700-normal.woff2) format('woff2'); font-weight: 600 1000; unicode-range: U+0000-00FF, U+2000-206F, U+20AC; }
@font-face { font-family: 'SV Display'; src: url(${FONTS}itim-thai-400-normal.woff2) format('woff2'); font-weight: 600 1000; unicode-range: U+0E01-0E5B, U+200C-200D, U+25CC; }
@font-face { font-family: 'SV Text'; src: url(${FONTS}fuzzy-bubbles-latin-700-normal.woff2) format('woff2'); font-weight: 400 1000; unicode-range: U+0000-00FF, U+2000-206F, U+20AC; }
@font-face { font-family: 'SV Text'; src: url(${FONTS}itim-thai-400-normal.woff2) format('woff2'); font-weight: 400 1000; unicode-range: U+0E01-0E5B, U+200C-200D, U+25CC; }
@font-face { font-family: 'SV Hand'; src: url(${FONTS}fuzzy-bubbles-latin-700-normal.woff2) format('woff2'); font-weight: 400 1000; unicode-range: U+0000-00FF, U+2000-206F; }
@font-face { font-family: 'SV Hand'; src: url(${FONTS}itim-thai-400-normal.woff2) format('woff2'); font-weight: 400 1000; unicode-range: U+0E01-0E5B, U+200C-200D, U+25CC; }
@font-face { font-family: 'SV Game'; src: url(${FONTS}fuzzy-bubbles-latin-700-normal.woff2) format('woff2'); font-weight: 200 1000; }
:root { --cream: #fff6e2; --paper: #f6ead0; --ink: #2b1a10; --ink2: #6a4a30; --gold: #f4c04a; --rust: #c2492b; --moss: #5f8f3a; --night: #18224a; --sky: #8fc4ff; }
#v { position: relative; width: ${W}px; height: ${H}px; overflow: hidden; font-family: 'SV Text', sans-serif; color: var(--ink); background: #10163a; }
#v * { box-sizing: border-box; }
.plate { position: absolute; left: 0; top: 0; width: 2112px; height: 1188px; transform-origin: 0 0; display: none; }
.bgfill { position: absolute; inset: 0; display: none; }
.sc { position: absolute; inset: 0; display: none; }
.a { position: absolute; will-change: transform, opacity; }
.card { background: url(${TEX_URL.paper}) 0 0/480px, var(--paper); border: 5px solid var(--ink); border-radius: 26px; box-shadow: 0 10px 0 rgba(20,10,4,0.35); padding: 28px 36px; }
.card.cream { background: #fff8ea; }
.card.kraft { background: url(${TEX_URL.kraft}) 0 0/480px, #d8b583; }
.card.night { background: #22305e; color: var(--cream); }
.kick { font-family: 'SV Display'; font-weight: 600; font-size: 28px; color: var(--rust); letter-spacing: 0.01em; }
.hd { font-family: 'SV Display'; font-weight: 700; font-size: 54px; line-height: 1.18; }
.tx { font-size: 29px; line-height: 1.5; font-weight: 500; }
.src { font-size: 19px; color: var(--ink2); margin-top: 10px; font-weight: 500; }
.hand { font-family: 'SV Hand'; font-weight: 700; }
.chip { display: flex; align-items: center; gap: 18px; font-family: 'SV Display'; font-weight: 600; font-size: 31px; background: #fff8ea; border: 4px solid var(--ink); border-radius: 999px; padding: 12px 30px 12px 14px; box-shadow: 0 7px 0 rgba(20,10,4,0.3); white-space: nowrap; }
.chip .ic { width: 64px; height: 64px; border-radius: 50%; border: 4px solid var(--ink); display: grid; place-items: center; flex: none; }
.sticker { background: #fff; border: 5px solid var(--ink); border-radius: 22px; box-shadow: 0 8px 0 rgba(20,10,4,0.3); overflow: hidden; }
.sticker img { display: block; width: 100%; height: 100%; object-fit: cover; }
.bub { background: #fff; border: 4px solid var(--ink); border-radius: 30px; padding: 14px 26px; font-family: 'SV Hand'; font-weight: 700; font-size: 34px; box-shadow: 0 6px 0 rgba(20,10,4,0.25); white-space: nowrap; }
.bub::after { content: ''; position: absolute; width: 30px; height: 30px; background: #fff; border-right: 4px solid var(--ink); border-bottom: 4px solid var(--ink); bottom: -17px; left: var(--tail, 40px); transform: rotate(45deg); }
.num { font-family: 'SV Display'; font-weight: 800; }
.title { font-family: 'SV Display'; font-weight: 700; color: var(--cream); -webkit-text-stroke: 14px var(--ink); paint-order: stroke fill; text-shadow: 0 12px 0 rgba(20,10,4,0.55); }
.gl { display: inline-block; transform-origin: 50% 100%; }
.pill { display: grid; place-items: center; border: 4px solid var(--ink); border-radius: 999px; font-family: 'SV Display'; font-weight: 700; box-shadow: 0 7px 0 rgba(20,10,4,0.3); }
#chipSec { left: 44px; top: 34px; display: flex; align-items: center; gap: 16px; padding: 8px 30px 8px 8px; background: #fff8ea; border: 4px solid var(--ink); border-radius: 999px; box-shadow: 0 6px 0 rgba(20,10,4,0.35); font-family: 'SV Display'; font-weight: 600; font-size: 30px; z-index: 6; transform-origin: 0 50%; }
#chipSec b { display: grid; place-items: center; width: 54px; height: 54px; border-radius: 50%; background: var(--gold); border: 4px solid var(--ink); font-family: 'SV Display'; font-weight: 800; font-size: 25px; }
#moons { left: 50%; bottom: 26px; display: flex; gap: 18px; transform: translateX(-50%); z-index: 6; }
#moons i { width: 22px; height: 22px; border-radius: 50%; border: 3px solid var(--ink); background: rgba(255,246,226,0.55); display: block; }
#moons i.on { background: var(--gold); }
#moons i { border-radius: 48% 52% 46% 54%; }
#moons i.now { background: var(--gold); transform: scale(1.35); box-shadow: 0 0 0 4px rgba(244,192,74,0.45); }
canvas.layer { position: absolute; left: 0; top: 0; width: ${W}px; height: ${H}px; pointer-events: none; }
.refs p { margin: 0 0 12px; padding-left: 30px; text-indent: -30px; font-size: 21px; line-height: 1.42; font-weight: 500; }
.refs i { color: #7a3a14; }
.map { display: grid; grid-template-columns: 1fr 70px 1fr; align-items: center; row-gap: 14px; }
.map > div { font-size: 27px; font-weight: 600; }
.down { display: flex; gap: 18px; align-items: center; font-family: 'SV Display'; font-weight: 600; font-size: 36px; }
/* the game's own materials: parchment cards with a crisp edge, a gilt bead and a real soft shadow; walnut frames with
   brass; brass plaques for numbers and steps */
.card, .chip, .pill, .bub, .sticker { isolation: isolate; background: none !important; border: none !important; box-shadow: none !important; overflow: visible; }
.card::before, .chip::before, .pill::before, .bub::before, .sticker::before { content: ''; position: absolute; inset: 0; z-index: -1; border-radius: inherit;
  background: var(--fill, url(${TEX_URL.paper}) 0 0/420px, #f4e6c8); border: 3px solid #5a3a1c;
  box-shadow: inset 0 0 0 3px rgba(255,248,230,0.55), inset 0 0 0 6px rgba(196,150,62,0.55), inset 0 -10px 24px rgba(120,80,30,0.12), 0 14px 30px rgba(10,6,2,0.42), 0 3px 6px rgba(10,6,2,0.3); }
.card { border-radius: 10px; }
.card.cream { --fill: url(${TEX_URL.paper}) 0 0/420px, #fbf1dc; }
.card.kraft { --fill: url(${TEX_URL.kraft}) 0 0/480px, #d8b583; }
.card.night { --fill: url(${TEX_URL.leather}) 0 0/420px, #2a2234; }
.chip { --fill: url(${TEX_URL.paper}) 0 0/420px, #fbf1dc; border-radius: 12px; }
.pill { border-radius: 12px; --fill: linear-gradient(180deg, #f7dc8c 0%, #e2b24c 48%, #c48f2c 52%, #e9c062 100%); }
.pill::before { border-color: #6a4614; box-shadow: inset 0 2px 0 rgba(255,250,220,0.7), inset 0 -3px 0 rgba(90,56,10,0.35), 0 10px 22px rgba(10,6,2,0.4); }
.bub { --fill: #fffaf0; border-radius: 18px; }
.bub::after { background: #fffaf0; border-color: #5a3a1c; }
.sticker { border-radius: 8px; padding: 18px; --fill: url(${TEX_URL.walnut}) 0 0/420px, #4a2c18; }
.sticker::before { border: 3px solid #2a170a; box-shadow: inset 0 0 0 2px rgba(255,220,150,0.25), inset 0 0 0 8px rgba(0,0,0,0.12), inset 0 0 0 11px rgba(214,170,80,0.8), 0 16px 34px rgba(10,6,2,0.5); }
.sticker img { border-radius: 2px; box-shadow: 0 0 0 2px #2a170a; }
.tape { display: none; }
.ic { background: none !important; border: none !important; }
.ic img, img.gi { display: block; }
.title { font-family: 'SV Display'; font-weight: 700; color: #f8d77e; -webkit-text-stroke: 7px #3a2414; paint-order: stroke fill; text-shadow: 0 2px 0 #fff1c0, 0 5px 0 #7a5418, 0 14px 22px rgba(10,6,2,0.55); letter-spacing: 0.01em; }
#v { font-synthesis: none; }
#chipSec { background: none; border: none; box-shadow: none; isolation: isolate; }
#chipSec::before { content: ''; position: absolute; inset: 0; z-index: -1; border: 3px solid #2a170a; border-radius: 12px; background: url(${TEX_URL.walnut}) 0 0/380px, #4a2c18; box-shadow: inset 0 0 0 4px rgba(214,170,80,0.75), 0 10px 22px rgba(10,6,2,0.45); }
#chipSec { color: #fbe9c0; }
#chipSec b { border-radius: 50%; background: linear-gradient(180deg, #f7dc8c, #c48f2c); border: 3px solid #6a4614; color: #3a2414; }
#moons i { border-color: #6a4614 !important; }
.paperbg { position: absolute; inset: 0; background-size: cover; display: none; }
.card:not(.a), .chip:not(.a), .pill:not(.a), .sticker:not(.a) { position: relative; }
`;

// small inked icons, drawn as SVG (stroke = ink)
const ICON: Record<string, string> = {
  phone: '<rect x="20" y="8" width="24" height="48" rx="5" fill="#2b3b6e" stroke="#2b1a10" stroke-width="4"/><rect x="25" y="15" width="14" height="30" rx="2" fill="#9fd4ff"/>',
  clock: '<circle cx="32" cy="34" r="22" fill="#fff6e2" stroke="#2b1a10" stroke-width="4"/><path d="M32 34V20M32 34l10 6" stroke="#2b1a10" stroke-width="4" stroke-linecap="round"/><path d="M14 14l8-6M50 14l-8-6" stroke="#2b1a10" stroke-width="4" stroke-linecap="round"/>',
  zzz: '<text x="10" y="44" font-family="SV Display" font-weight="800" font-size="34" fill="#5a7cff" stroke="#2b1a10" stroke-width="2">Z</text><text x="34" y="28" font-family="SV Display" font-weight="800" font-size="22" fill="#5a7cff" stroke="#2b1a10" stroke-width="1.5">z</text>',
  mic: '<rect x="22" y="8" width="20" height="32" rx="10" fill="#c2492b" stroke="#2b1a10" stroke-width="4"/><path d="M14 30c0 10 8 18 18 18s18-8 18-18M32 48v8" fill="none" stroke="#2b1a10" stroke-width="4" stroke-linecap="round"/>',
  alarm: '<circle cx="32" cy="36" r="20" fill="#f4c04a" stroke="#2b1a10" stroke-width="4"/><path d="M32 36V24M32 36l8 4" stroke="#2b1a10" stroke-width="4" stroke-linecap="round"/><circle cx="14" cy="14" r="7" fill="#f4c04a" stroke="#2b1a10" stroke-width="4"/><circle cx="50" cy="14" r="7" fill="#f4c04a" stroke="#2b1a10" stroke-width="4"/>',
  breath: '<path d="M10 30c10-14 34-14 44 0M14 40c8-8 28-8 36 0" fill="none" stroke="#5f8f3a" stroke-width="5" stroke-linecap="round"/><circle cx="32" cy="22" r="5" fill="#f4c04a" stroke="#2b1a10" stroke-width="3"/>',
  lock: '<rect x="14" y="28" width="36" height="28" rx="6" fill="#f4c04a" stroke="#2b1a10" stroke-width="4"/><path d="M22 28v-8a10 10 0 0120 0v8" fill="none" stroke="#2b1a10" stroke-width="4"/><circle cx="32" cy="42" r="4" fill="#2b1a10"/>',
  bell: '<path d="M18 44V30a14 14 0 0128 0v14l4 6H14z" fill="#f4c04a" stroke="#2b1a10" stroke-width="4" stroke-linejoin="round"/><circle cx="32" cy="54" r="5" fill="#2b1a10"/>',
  book: '<path d="M8 14h20a6 6 0 016 6v34a6 6 0 00-6-6H8zM56 14H36a6 6 0 00-6 6v34a6 6 0 016-6h20z" fill="#fff6e2" stroke="#2b1a10" stroke-width="4" stroke-linejoin="round"/><path d="M40 26h10M40 34h10" stroke="#c2492b" stroke-width="4"/>',
  heart: '<path d="M32 54S8 40 8 24a12 12 0 0124-4 12 12 0 0124 4c0 16-24 30-24 30z" fill="#e2536b" stroke="#2b1a10" stroke-width="4" stroke-linejoin="round"/>',
  shield: '<path d="M32 6l22 8v16c0 14-10 22-22 28C20 52 10 44 10 30V14z" fill="#5f8f3a" stroke="#2b1a10" stroke-width="4" stroke-linejoin="round"/><path d="M22 32l8 8 14-16" fill="none" stroke="#fff6e2" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>',
  chart: '<path d="M10 54h46" stroke="#2b1a10" stroke-width="4" stroke-linecap="round"/><rect x="14" y="30" width="9" height="22" fill="#5a7cff" stroke="#2b1a10" stroke-width="3"/><rect x="28" y="18" width="9" height="34" fill="#f4c04a" stroke="#2b1a10" stroke-width="3"/><rect x="42" y="36" width="9" height="16" fill="#c2492b" stroke="#2b1a10" stroke-width="3"/>',
  moon: '<path d="M40 8a24 24 0 1016 40A20 20 0 0140 8z" fill="#f4c04a" stroke="#2b1a10" stroke-width="4" stroke-linejoin="round"/>',
  star: '<path d="M32 6l7 16 17 2-13 11 4 17-15-9-15 9 4-17L8 24l17-2z" fill="#f4c04a" stroke="#2b1a10" stroke-width="4" stroke-linejoin="round"/>',
  down: '<path d="M32 8v40M16 34l16 16 16-16" fill="none" stroke="#c2492b" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>',
  arrow: '<path d="M8 32h40M34 18l14 14-14 14" fill="none" stroke="#2b1a10" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>',
};
const GI: Record<string, string> = { phone: 'phone_off', clock: 'clock', zzz: 'zzz', mic: 'mic', alarm: 'alarm', breath: 'wind', lock: 'lock', bell: 'bell', book: 'book', heart: 'heart', shield: 'shield', chart: 'stats', moon: 'moon', star: 'star', down: 'arrow_down', arrow: 'arrow_right' };
const gsrc = (n: string, px: number) => iconSrc(GI[n] ?? n, px * 2, 1) ?? '';
const ic0 = (n: string, px = 64, bg = '#fff6e2') => `<span class="ic" style="width:${px + 10}px;height:${px + 10}px;background:${bg}"><svg width="${px - 8}" height="${px - 8}" viewBox="0 0 64 64">${ICON[n]}</svg></span>`;
const svg0 = (n: string, px = 64) => `<svg width="${px}" height="${px}" viewBox="0 0 64 64" style="display:block">${ICON[n]}</svg>`;
const ic = (n: string, px = 64, _bg = '') => `<span class="ic" style="width:${px + 6}px;height:${px + 6}px;display:grid;place-items:center"><img class="gi" src="${gsrc(n, px)}" style="width:${px + 6}px;height:${px + 6}px"></span>`;
const svg = (n: string, px = 64) => `<img class="gi" src="${gsrc(n, px)}" style="width:${px}px;height:${px}px">`;
void ic0; void svg0;
/** split into grapheme clusters (Thai vowels and tone marks stay on their consonant) */
const glyphs = (s: string, cls = 'gl') => [...new Intl.Segmenter('th', { granularity: 'grapheme' }).segment(s)].map((g, i) => g.segment === ' ' ? ' ' : `<span class="${cls}" data-i="${i}">${g.segment}</span>`).join('');

// ------------------------------------------------------------------ owl sprites
const CLIPS = ['fly_pip', 'fly_barn', 'fly_snowy', 'fly_eagle', 'fly_greatgrey', 'fly_sawwhet', 'dance_pip', 'dance_barn', 'dance_snowy', 'dance_burrowing', 'dance_sawwhet', 'dance_horned',
  'sleep_pip', 'sleep_barn', 'sleep_snowy', 'sleep_burrowing', 'yawn_pip', 'yawn_barn', 'yawn_snowy', 'wave_pip', 'wave_sawwhet', 'wave_greatgrey', 'hop_pip', 'hop_burrowing', 'stretch_pip', 'phone_pip', 'spin_horned', 'present_pip'];
const COUNT: Record<string, number> = {};
const IMG: Record<string, HTMLImageElement[]> = {};
async function loadClips() {
  await Promise.all(CLIPS.map(async (c) => {
    const info = await fetch(`${S}owls/${c}/info.json`).then((r) => r.json()).catch(() => ({ frames: 1 }));
    COUNT[c] = info.frames;
    IMG[c] = await Promise.all(Array.from({ length: info.frames }, (_, i) => new Promise<HTMLImageElement>((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(im); im.src = `${S}owls/${c}/f${String(i).padStart(3, '0')}.webp`; })));
  }));
}
interface OwlOpt { fps?: number; once?: number; flip?: boolean; rot?: number; sx?: number; sy?: number; alpha?: number; shadow?: boolean }
/** draw an owl clip centred at (x, y), `h` px square; looping at `fps` (15 = "on twos"), or once from time `once` */
function owl(g: CanvasRenderingContext2D, clip: string, t: number, x: number, y: number, h: number, o: OwlOpt = {}) {
  const fr = IMG[clip]; if (!fr?.length) return;
  const n = fr.length, fps = o.fps ?? 15;
  const i = o.once !== undefined ? Math.min(n - 1, Math.max(0, Math.floor((t - o.once) * fps))) : Math.floor(Math.max(0, t) * fps) % n;
  const im = fr[i]; if (!im.complete || !im.naturalWidth) return;
  g.save();
  g.globalAlpha = o.alpha ?? 1;
  if (o.shadow) { g.fillStyle = 'rgba(20,10,4,0.28)'; g.beginPath(); g.ellipse(x, y + h * 0.36, h * 0.22 * (o.sx ?? 1), h * 0.045, 0, 0, Math.PI * 2); g.fill(); }
  const bx = 0, br = 0;
  g.translate(x + bx, y + h * 0.36); g.rotate((o.rot ?? 0) + br); g.scale((o.flip ? -1 : 1) * (o.sx ?? 1), o.sy ?? 1);
  g.drawImage(im, -h / 2, -h * 0.86, h, h);
  g.restore();
}

// ------------------------------------------------------------------ cartoon effects
function star4(g: CanvasRenderingContext2D, x: number, y: number, r: number, col = '#fff3c4', rot = 0) {
  g.save(); g.translate(x, y); g.rotate(rot);
  g.fillStyle = col; g.shadowColor = 'rgba(255,230,160,0.9)'; g.shadowBlur = r * 0.9;
  g.beginPath();
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, rr = i % 2 ? r * 0.32 : r; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  g.closePath(); g.fill(); g.restore();
}
/** a pop: a ring, spokes and three stars bursting out, over ~0.55 s */
function pop(g: CanvasRenderingContext2D, x: number, y: number, dt: number, r = 70, col = '#f4c04a') {
  if (dt < 0 || dt > 0.6) return;
  const p = dt / 0.6, e = eo(p);
  g.save(); g.globalAlpha = 1 - p;
  g.strokeStyle = '#fff6e2'; g.lineWidth = 8 * (1 - p) + 1; g.beginPath(); g.arc(x, y, r * (0.4 + e), 0, Math.PI * 2); g.stroke();
  g.strokeStyle = col; g.lineWidth = 7 * (1 - p) + 1; g.lineCap = 'round';
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.3; g.beginPath(); g.moveTo(x + Math.cos(a) * r * (0.6 + e * 0.6), y + Math.sin(a) * r * (0.6 + e * 0.6)); g.lineTo(x + Math.cos(a) * r * (0.9 + e * 0.9), y + Math.sin(a) * r * (0.9 + e * 0.9)); g.stroke(); }
  g.restore();
  for (let i = 0; i < 3; i++) { const a = rnd(i + x, y) * 6.28; star4(g, x + Math.cos(a) * r * (0.5 + e * 1.3), y + Math.sin(a) * r * (0.5 + e * 1.3), 12 * (1 - p) + 2, '#fff3c4', p * 3); }
}
/** twinkling sparkles round a point */
function sparkles(g: CanvasRenderingContext2D, x: number, y: number, rw: number, rh: number, t: number, n = 6, seed = 1, size = 16) {
  for (let i = 0; i < n; i++) {
    const ph = t * (1.6 + rnd(i, seed)) + rnd(i, seed + 3) * 6.28, s = Math.max(0, Math.sin(ph));
    if (s < 0.05) continue;
    star4(g, x + (rnd(i, seed + 1) - 0.5) * 2 * rw, y + (rnd(i, seed + 2) - 0.5) * 2 * rh, size * s, '#fff3c4', ph * 0.3);
  }
}
/** motion lines trailing behind something moving along (dx, dy) */
function speed(g: CanvasRenderingContext2D, x: number, y: number, dx: number, dy: number, len: number, t: number, w = 5, col = 'rgba(255,246,226,0.85)') {
  const L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
  g.save(); g.strokeStyle = col; g.lineCap = 'round'; g.lineWidth = w;
  for (let i = 0; i < 4; i++) {
    const off = (i - 1.5) * 18, jit = ((t * 7 + i * 0.37) % 1), l = len * (0.5 + 0.5 * rnd(i, 9)) * (0.7 + 0.3 * jit);
    const sx = x - ux * (40 + i * 10) + nx * off, sy = y - uy * (40 + i * 10) + ny * off;
    g.globalAlpha = 0.9 - jit * 0.5;
    g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx - ux * l, sy - uy * l); g.stroke();
  }
  g.restore();
}
/** letters drifting up and fading (zzz, notes, hearts) */
function drift(g: CanvasRenderingContext2D, x: number, y: number, t: number, kind: 'z' | 'note' | 'heart', every = 0.9, size = 44) {
  for (let i = 0; i < 4; i++) {
    const life = ((t + i * every) % (every * 4)) / (every * 4);
    if (t + i * every < every * 4 * 0 + 0.0) continue;
    const yy = y - life * 170, xx = x + Math.sin(life * 6 + i) * 26 + life * 40, s = size * (0.6 + life * 0.6);
    g.save(); g.globalAlpha = Math.min(1, life * 5) * (1 - life);
    g.translate(xx, yy); g.rotate(Math.sin(life * 4 + i) * 0.25);
    g.lineWidth = 5; g.strokeStyle = '#2b1a10'; g.lineJoin = 'round';
    if (kind === 'z') { g.font = `800 ${s}px "SV Display"`; g.fillStyle = '#cfe0ff'; g.strokeText('Z', 0, 0); g.fillText('Z', 0, 0); }
    else if (kind === 'note') { g.font = `800 ${s}px "SV Display"`; g.fillStyle = i % 2 ? '#f4c04a' : '#9fe0a0'; g.strokeText(i % 2 ? '♪' : '♫', 0, 0); g.fillText(i % 2 ? '♪' : '♫', 0, 0); }
    else { heart(g, 0, 0, s * 0.5); }
    g.restore();
  }
}
function heart(g: CanvasRenderingContext2D, x: number, y: number, r: number, col = '#e2536b') {
  g.save(); g.translate(x, y); g.fillStyle = col; g.strokeStyle = '#2b1a10'; g.lineWidth = Math.max(2, r * 0.18);
  g.beginPath(); g.moveTo(0, r * 0.9); g.bezierCurveTo(-r * 1.3, 0, -r * 0.9, -r * 1.1, 0, -r * 0.4); g.bezierCurveTo(r * 0.9, -r * 1.1, r * 1.3, 0, 0, r * 0.9);
  g.fill(); g.stroke(); g.restore();
}
/** a hand-drawn arrow that draws itself (p 0..1) along a gentle curve */
function handArrow(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, p: number, bend = -40, col = '#fff6e2', w = 7) {
  if (p <= 0) return;
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2 + bend, N = 30, n = Math.max(2, Math.round(N * cl(p)));
  const pt = (s: number) => [(1 - s) * (1 - s) * x0 + 2 * (1 - s) * s * mx + s * s * x1, (1 - s) * (1 - s) * y0 + 2 * (1 - s) * s * my + s * s * y1];
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  col = '#e3b552';
  for (const [c, lw] of [['#4a2e10', w + 3], [col, w]] as [string, number][]) {
    g.strokeStyle = c; g.lineWidth = lw; g.beginPath();
    for (let i = 0; i < n; i++) { const [x, y] = pt(i / N); if (i) g.lineTo(x, y); else g.moveTo(x, y); }
    g.stroke();
    if (p >= 1) { const [ax, ay] = pt(1), [bx, by] = pt(0.92), a = Math.atan2(ay - by, ax - bx); g.beginPath(); g.moveTo(ax - Math.cos(a - 0.5) * 26, ay - Math.sin(a - 0.5) * 26); g.lineTo(ax, ay); g.lineTo(ax - Math.cos(a + 0.5) * 26, ay - Math.sin(a + 0.5) * 26); g.stroke(); }
  }
  g.restore();
}
/** a soft cartoon cloud bank covering the screen from below (p 0..1 in; out: continues upward) */
function clouds(g: CanvasRenderingContext2D, phase: 'in' | 'out', p: number) {
  const base = phase === 'in' ? H + 260 - eio(p) * (H + 520) : -260 - eio(p) * 900;
  const rows = 6;
  for (let r = 0; r < rows; r++) {
    const y = base + r * 190, col = ['#f3f0ff', '#e4e4fb', '#d6dbf7', '#c9d2f2', '#bccaec', '#b0c1e6'][r];
    g.fillStyle = col; g.strokeStyle = '#2b1a10'; g.lineWidth = 6;
    g.beginPath();
    for (let i = -1; i < 12; i++) { const x = i * 190 + (r % 2) * 95, rr = 130 + rnd(i, r) * 60; g.moveTo(x + rr, y); g.arc(x, y, rr, 0, Math.PI * 2); }
    g.stroke(); g.fill();
    g.fillRect(-20, y, W + 40, 400);
  }
  if (phase === 'in' ? p > 0.5 : p < 0.5) sparkles(g, W / 2, H / 2, 800, 400, p * 6, 10, 7, 22);
}

// ------------------------------------------------------------------ watercolour paper
/** a watercolour wash on cold-press paper: soft blooms of pigment with darker pooled edges, then the paper's tooth */
function wash(base: string, cols: string[], seed: number): string {
  const c = document.createElement('canvas'); c.width = 1280; c.height = 720;
  const g = c.getContext('2d')!;
  g.fillStyle = base; g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 110; i++) {
    const x = rnd(i, seed) * c.width, y = rnd(i, seed + 1) * c.height, r = 60 + rnd(i, seed + 2) * 320, col = cols[i % cols.length];
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, col + '22'); gr.addColorStop(0.75, col + '18'); gr.addColorStop(0.92, col + '30'); gr.addColorStop(1, col + '00');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  const im = g.getImageData(0, 0, c.width, c.height), d = im.data;
  for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 14; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(im, 0, 0);
  return c.toDataURL('image/jpeg', 0.9);
}
/** the paper's grain, laid over the whole picture (multiply): fibres and a little speckle */
function grain(): string {
  const c = document.createElement('canvas'); c.width = 960; c.height = 540;
  const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, 960, 540);
  const im = g.getImageData(0, 0, 960, 540), d = im.data;
  for (let i = 0; i < d.length; i += 4) { const n = 255 - Math.random() * 34 * Math.random(); d[i] = n; d[i + 1] = n - 2; d[i + 2] = n - 6; }
  g.putImageData(im, 0, 0);
  g.strokeStyle = 'rgba(150,120,80,0.10)'; g.lineWidth = 1;
  for (let i = 0; i < 900; i++) { const x = Math.random() * 960, y = Math.random() * 540, a = Math.random() * 6.28, l = 4 + Math.random() * 14; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  return c.toDataURL('image/png');
}

// ------------------------------------------------------------------ boot
async function boot() {
  await loadTextures();
  await installIconSet();
  const NAME = (q.get('name') ?? '').replace(/[<>&"]/g, '');
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const PL = ['title', 'hook', 'tired', 'asleep', 'breathe', 'morning', 'together', 'dawn'];
  const sticker = (id: string, x: number, y: number, w: number, h: number, src: string, pos = '50% 50%', rot = 0) =>
    `<div class="a sticker" id="${id}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;--r:${rot}deg"><img src="${src}" style="object-position:${pos}"></div>`;
  // the 1-in-8 row: seven rested owls and one under a raincloud
  const row8 = ['dance_pip', 'dance_barn', 'wave_sawwhet', 'dance_burrowing', 'dance_horned', 'wave_greatgrey', 'dance_snowy', 'sleep_barn'];

  document.getElementById('ui')!.innerHTML = `<div id="v">
  ${PL.map((p) => `<img class="plate" id="pl_${p}" src="${S}plates/${p}.png" alt="">`).join('')}
  <div class="bgfill" id="bgNight" style="background-size:cover"></div>
  <div class="bgfill" id="bgKraft" style="background-size:cover"></div>
  <div class="bgfill" id="bgWood" style="background-size:cover"></div>
  <div class="bgfill" id="shade" style="background:linear-gradient(90deg, rgba(12,10,30,0.78) 0%, rgba(12,10,30,0.45) 45%, rgba(12,10,30,0) 70%)"></div>
  <canvas class="layer" id="cvBack" width="${W}" height="${H}"></canvas>

  <section class="sc" id="s1a">
    <div class="a bub" id="clk" style="left:120px;top:140px;font-family:'SV Display';font-weight:800;font-size:76px;padding:10px 34px;--tail:60px">01:00</div>
    <div class="a card cream" id="a1" style="left:100px;top:742px;width:900px">
      <div class="kick">01:00 น. · ยังไม่ได้นอน</div>
      <div class="hd" style="margin-top:2px">เวลานอนที่หายไปกับหน้าจอ</div>
    </div>
  </section>

  <section class="sc" id="s1b">
    <div class="a" id="tiWrap" style="left:0;right:0;top:118px;text-align:center">
      <div class="title" id="ti" style="font-size:230px;line-height:1.05">${glyphs('ฝันดี')}</div>
    </div>
    <div class="a pill" id="tiRib" style="left:${W / 2 - 560}px;top:432px;width:1120px;height:96px;--fill:#f4c04a;font-size:40px">นวัตกรรมเพื่อสุขภาพจิต · เกมสร้างนิสัยการนอนที่ดี</div>
    <div class="a hand" id="tiHH" style="left:${W / 2 + 330}px;top:88px;font-size:46px;color:var(--cream);transform-origin:0 50%;text-shadow:0 2px 0 #3a2414, 0 6px 16px rgba(0,0,0,0.6)">Hoot Hollow</div>
    ${NAME ? `<div class="a pill" id="tiName" style="left:${W / 2 - 360}px;top:930px;width:720px;height:78px;--fill:#fbf1dc;font-size:32px;font-weight:600">ผู้นำเสนอ: ${NAME}</div>` : ''}
  </section>

  <section class="sc" id="s2a">
    <div class="a card" id="pa1" style="left:90px;top:150px;width:900px">
      <div class="kick">ปัญหาที่ต้องการแก้</div>
      <div class="hd" style="margin-top:4px">วัยรุ่นนอนไม่พอ<br>จากการใช้หน้าจอก่อนนอน</div>
      <div class="tx" style="margin-top:10px">ส่งผลต่ออารมณ์ ความเครียด และสุขภาพจิต</div>
    </div>
    <div class="a card cream" id="pa2" style="left:90px;top:552px;width:900px;padding:24px 36px">
      <div style="display:flex;align-items:center;gap:26px"><div class="num" style="font-size:132px;line-height:1;color:var(--rust)"><span id="paN">0</span><span style="font-size:80px">%</span></div>
      <div class="tx" style="font-weight:600;line-height:1.35">ของนักเรียนมัธยมปลาย<br>นอนน้อยกว่าที่แนะนำ</div></div>
      <div style="position:relative;height:40px;margin-top:18px;border:4px solid var(--ink);border-radius:999px;background:#e9dcbc;overflow:hidden">
        <div id="paBar" style="position:absolute;left:0;top:0;bottom:0;width:0;background:repeating-linear-gradient(-45deg,#c2492b 0 18px,#d6623f 18px 36px)"></div>
      </div>
      <div class="src">Wheaton et al. (2018), MMWR · นักเรียนในสหรัฐอเมริกา ปี 2015</div>
    </div>
    <div class="a bub" id="paBub" style="left:1230px;top:170px;--tail:150px">อีกคลิปเดียว…</div>
  </section>

  <section class="sc" id="s2b">
    <div class="a card" id="pb1" style="left:90px;top:150px;width:860px">
      <div class="kick">เห็นปัญหาได้อย่างไร</div>
      <div class="hd" style="font-size:50px;margin-top:2px">สังเกตจากตนเองและเพื่อนร่วมชั้น</div>
      ${[['phone', 'เล่นโซเชียลต่อเนื่องจนดึก'], ['clock', 'เข้านอนช้า นอนไม่ถึง 8 ชั่วโมง'], ['zzz', 'ตื่นมาอ่อนเพลีย หงุดหงิด สมาธิลดลง']].map(([i, s], n) => `<div class="a-in" id="pb1${n}" style="display:flex;gap:18px;align-items:center;margin-top:14px;font-size:30px;font-weight:600">${svg(i, 60)}<span>${s}</span></div>`).join('')}
    </div>
    <div class="a card cream" id="pb2" style="left:90px;top:640px;width:1100px;height:330px;padding:22px 34px">
      <div style="display:flex;align-items:baseline;gap:20px"><div class="num" style="font-size:64px;color:var(--rust)">1 ใน 8</div><div class="tx" style="font-weight:600">คนทั่วโลก มีภาวะทางสุขภาพจิต</div></div>
      <div class="src" style="position:absolute;left:34px;bottom:18px">World Health Organization (2022)</div>
    </div>
  </section>

  <section class="sc" id="s3a">
    <div class="a" id="inT" style="left:0;right:0;top:120px;text-align:center"><span class="title" style="font-size:96px;-webkit-text-stroke:6px var(--ink)">ฝันดี</span>
      <span class="pill" style="display:inline-grid;vertical-align:28px;margin-left:24px;height:70px;padding:0 34px;--fill:#fbf1dc;font-size:34px;font-weight:600">เกมติดตามการนอนบนมือถือ · ใช้ 4 ขั้นตอน</span></div>
    ${[['shots/cuckoo.jpg', '50% 40%', 'ตั้งเวลานอนและเวลาตื่น', 'alarm', ''], ['plates/breathe.png', '50% 55%', 'ทำกิจกรรมผ่อนคลาย<br>ฝึกหายใจกับนกฮูกของคุณ', 'breath', ''], ['plates/asleep.png', '50% 50%', 'กด Go to sleep<br>ล็อกมือถือจนถึงเวลาตื่น', 'lock', 'lock'], ['plates/morning.png', '50% 50%', 'ตื่นมาดูคะแนน<br>และสถิติการนอน', 'chart', 'score']]
      .map(([src, pos, lab, i, extra], n) => `<div class="a" id="sp${n}" style="left:${70 + n * 460}px;top:290px;width:400px">
        <div class="sticker" style="position:relative;width:400px;height:300px"><img src="${S}${src}" style="object-position:${pos}"></div>
        <i class="tape" style="left:${n % 2 ? 230 : 40}px;top:-14px;transform:rotate(${n % 2 ? 6 : -7}deg)"></i>
        ${extra === 'lock' ? `<svg width="120" height="160" viewBox="0 0 120 160" style="position:absolute;right:-20px;top:150px;transform:rotate(8deg)"><rect x="20" y="10" width="70" height="130" rx="12" fill="#2b3b6e" stroke="#3a2616" stroke-width="6"/><rect x="30" y="24" width="50" height="96" rx="4" fill="#9fd4ff"/><g transform="translate(55,96)"><path d="M-15 -6v-12a15 15 0 0130 0v12" fill="none" stroke="#3a2616" stroke-width="8"/><rect x="-26" y="-8" width="52" height="40" rx="8" fill="#f4c04a" stroke="#3a2616" stroke-width="6"/><circle cx="0" cy="10" r="5" fill="#3a2616"/></g></svg>` : ''}
        ${extra === 'score' ? `<div class="pill" style="position:absolute;right:-24px;top:170px;width:150px;height:150px;border-radius:50%;--fill:#f4c04a;transform:rotate(-8deg);font-size:26px;line-height:1.05;text-align:center"><span><span class="num" style="font-size:58px">92</span><br>คะแนน</span></div>` : ''}
        <div class="pill" style="position:absolute;left:-18px;top:-26px;width:78px;height:78px;border-radius:50%;--fill:#f4c04a;font-size:40px">${n + 1}</div>
        <div class="card cream" style="margin-top:24px;padding:16px 20px;display:flex;gap:14px;align-items:center;min-height:128px">${svg(i, 54)}<div style="font-family:'SV Display';font-weight:700;font-size:28px;line-height:1.3">${lab}</div></div>
      </div>`).join('')}
  </section>

  <section class="sc" id="s3b">
    <div class="a" id="tab" style="left:90px;top:150px;width:1000px;height:610px">
      <div class="sticker" style="position:relative;width:1000px;height:610px;padding:16px">
        <div style="position:relative;width:100%;height:100%;overflow:hidden;border-radius:3px">
        ${['plates/asleep.png', 'plates/breathe.png', 'shots/earth.jpg', 'shots/sack.jpg', 'plates/morning.png'].map((s, i) => `<img id="tb${i}" src="${S}${s}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:${i ? 0 : 1}">`).join('')}
        </div>
      </div>
      <i class="tape" style="left:60px;top:-16px;transform:rotate(-8deg)"></i><i class="tape" style="right:60px;top:-14px;transform:rotate(7deg)"></i>
    </div>
    <div class="a hand" id="tabCap" style="left:90px;top:800px;width:1000px;font-size:40px;color:#fff3d6;text-shadow:0 2px 0 #3a2414, 0 6px 16px rgba(0,0,0,0.6);text-align:center"></div>
    <div class="a kick" id="ftK" style="left:1170px;top:150px;color:var(--gold);font-size:34px">ฟังก์ชันหลัก</div>
    ${[['mic', 'ติดตามการนอนด้วยไมโครโฟน', '#ffd9cf'], ['alarm', 'นาฬิกาปลุกช่วงหลับตื้น', '#fff0c2'], ['breath', 'ฝึกหายใจ 5 จังหวะ', '#dff0cf'], ['lock', 'บล็อกโซเชียลช่วงเข้านอน', '#dce6ff']]
      .map(([i, s, bg], n) => `<div class="a chip" id="ft${n}" style="left:1150px;top:${220 + n * 122}px">${ic(i, 60, bg)}<span>${s}</span></div>`).join('')}
    ${[['bell', 'เตือนเวลาเข้านอน'], ['book', 'สมุดสถิติการนอน']].map(([i, s], n) => `<div class="a chip" id="fx${n}" style="left:${1150 + n * 330}px;top:720px;font-size:25px;padding:8px 22px 8px 10px">${ic(i, 44)}<span>${s}</span></div>`).join('')}
    
  </section>

  <section class="sc" id="s4">
    <div class="a card cream" id="th1" style="left:80px;top:140px;width:860px;height:300px;padding-left:300px">
      <div class="kick">หลักการ 1</div><div class="hd" style="font-size:66px">CBT-I</div>
      <div class="tx" style="font-size:27px">การบำบัดความคิดและพฤติกรรม<br>สำหรับปัญหานอนไม่หลับ</div>
      <div class="src">Trauer et al. (2015), Annals of Internal Medicine</div>
    </div>
    <div class="a card cream" id="th2" style="left:980px;top:140px;width:860px;height:300px;padding-left:300px">
      <div class="kick">หลักการ 2</div><div class="hd" style="font-size:66px">Gamification</div>
      <div class="tx" style="font-size:27px">ใช้องค์ประกอบของเกม<br>สร้างแรงจูงใจให้ทำต่อเนื่อง</div>
      <div class="src">Deterding et al. (2011), MindTrek '11</div>
    </div>
    <div class="a card" id="th3" style="left:80px;top:484px;width:1760px;height:500px;padding:26px 50px">
      <div class="kick" style="margin-bottom:12px">หลักการ → ฟังก์ชันในเกม</div>
      <div class="map">
        ${[['ตารางนอนสม่ำเสมอ (CBT-I)', 'alarm', 'ตั้งเวลานอน–ตื่น และแจ้งเตือนทุกคืน'], ['ไม่ใช้หน้าจอบนเตียง (CBT-I)', 'lock', 'ล็อกมือถือ และบล็อกโซเชียลช่วงเข้านอน'], ['ผ่อนคลายก่อนนอน (CBT-I)', 'breath', 'ฝึกหายใจ 4-7-8 กับนกฮูกของคุณ'], ['รางวัลและความต่อเนื่อง (Gamification)', 'star', 'ของขวัญทุกเช้า สตรีค และเลเวลของนกฮูก']]
          .map(([a, i, b], n) => `<div id="mp${n}a">${a}</div><div id="mp${n}i">${svg('arrow', 52)}</div><div id="mp${n}b" style="display:flex;gap:14px;align-items:center">${svg(i, 52)}<span>${b}</span></div>`).join('')}
      </div>
    </div>
  </section>

  <section class="sc" id="s5">
    ${[['lock', 'ล็อกมือถือ', '#fff8ea'], ['clock', 'นอนเป็นเวลา', '#fff8ea'], ['moon', 'นอนนานขึ้น', '#fff8ea'], ['heart', 'สุขภาพจิตดีขึ้น', '#ffd9cf']]
      .map(([i, s, bg], n) => `<div class="a chip" id="nd${n}" style="left:${70 + n * 470}px;top:140px;--fill:${bg};font-size:33px">${ic(i, 60)}<span>${s}</span></div>`).join('')}
    <div class="a card cream" id="ev1" style="left:960px;top:330px;width:880px;padding:28px 44px">
      <div class="kick">เมื่อการนอนดีขึ้น สุขภาพจิตก็ดีขึ้น</div>
      ${['ความเครียด', 'ความวิตกกังวล', 'อาการซึมเศร้า'].map((s, n) => `<div class="down" id="dn${n}" style="margin-top:14px"><span id="da${n}">${svg('down', 58)}</span>${s}<span style="margin-left:auto;color:var(--rust)">ลดลง</span></div>`).join('')}
    </div>
    <div class="a card night" id="ev2" style="left:960px;top:720px;width:880px;height:250px;display:flex;gap:30px;align-items:center;padding:26px 44px">
      <div class="num" style="font-size:140px;line-height:1;color:var(--gold)"><span id="evN">0</span></div>
      <div><div style="font-family:'SV Display';font-weight:600;font-size:33px;line-height:1.3">งานวิจัยแบบทดลองสุ่ม (RCT)<br>ยืนยันผล</div><div style="font-size:19px;opacity:.85;margin-top:8px">Scott et al. (2021), Sleep Medicine Reviews · meta-analysis</div></div>
    </div>
  </section>

  <section class="sc" id="s6">
    <div class="a hand" id="lnT" style="left:90px;top:132px;font-size:40px;color:var(--cream);text-shadow:0 2px 0 #3a2414, 0 6px 16px rgba(0,0,0,0.6)">วงจรการดูแลสุขภาพจิต — ฝันดีอยู่ใน 2 ขั้นแรก</div>
    ${['ป้องกัน', 'ตรวจพบเร็ว', 'รักษา', 'ฟื้นฟู', 'ดูแลระยะยาว'].map((s, n) => `<div class="a pill" id="pl${n}" style="left:${80 + n * 356}px;top:212px;width:330px;height:96px;font-size:36px;--fill:#ddd5c4;color:#7a6e5c">${s}</div>`).join('')}
    <div class="a card cream" id="lk0" style="left:80px;top:370px;width:840px;height:280px">
      <div style="display:flex;gap:16px;align-items:center">${svg('shield', 70)}<div class="hd" style="font-size:50px">การป้องกัน <span style="font-size:26px;color:var(--ink2)">Prevention</span></div></div>
      <div class="tx" style="margin-top:10px">สร้างนิสัยการนอนที่ดีทุกคืน ป้องกันความเครียดสะสม ก่อนเกิดปัญหา</div>
    </div>
    <div class="a card cream" id="lk1" style="left:80px;top:690px;width:840px;height:300px">
      <div style="display:flex;gap:16px;align-items:center">${svg('chart', 70)}<div class="hd" style="font-size:50px">การตรวจพบเร็ว <span style="font-size:26px;color:var(--ink2)">Early Detection</span></div></div>
      <div class="tx" style="margin-top:10px;width:480px;font-size:27px">คะแนนและสถิติการนอนรายสัปดาห์ เห็นสัญญาณเตือนได้เร็ว</div>
    </div>
  </section>

  <section class="sc" id="s7">
    <div class="a card kraft" id="rf" style="left:70px;top:140px;width:1180px;padding:36px 48px 26px">
      <div class="hd" style="font-size:46px;margin-bottom:14px">แหล่งอ้างอิง</div>
      <div class="refs">
        <p>Scott, A. J., Webb, T. L., Martyn-St James, M., Rowse, G., &amp; Weich, S. (2021). Improving sleep quality leads to better mental health: A meta-analysis of randomised controlled trials. <i>Sleep Medicine Reviews, 60</i>, 101556.</p>
        <p>Trauer, J. M., Qian, M. Y., Doyle, J. S., Rajaratnam, S. M. W., &amp; Cunnington, D. (2015). Cognitive behavioral therapy for chronic insomnia: A systematic review and meta-analysis. <i>Annals of Internal Medicine, 163</i>(3), 191–204.</p>
        <p>Deterding, S., Dixon, D., Khaled, R., &amp; Nacke, L. (2011). From game design elements to gamefulness: Defining “gamification”. <i>Proceedings of MindTrek '11</i>, 9–15.</p>
        <p>Wheaton, A. G., Jones, S. E., Cooper, A. C., &amp; Croft, J. B. (2018). Short sleep duration among middle school and high school students — United States, 2015. <i>MMWR, 67</i>(3), 85–90.</p>
        <p>World Health Organization. (2022). <i>World mental health report: Transforming mental health for all.</i></p>
      </div>
    </div>
    <div class="a" id="edT" style="left:1290px;top:640px;width:560px;text-align:center"><span class="title" style="font-size:120px;-webkit-text-stroke:6px var(--ink)">ฝันดี</span></div>
    <div class="a hand" id="edTy" style="left:1290px;top:800px;width:560px;text-align:center;font-size:44px;color:var(--cream);text-shadow:0 2px 0 #3a2414, 0 6px 16px rgba(0,0,0,0.6)">ขอบคุณครับ/ค่ะ</div>
  </section>

  <canvas class="layer" id="cvFront" width="${W}" height="${H}"></canvas>
  <div class="a" id="chipSec"><b id="sgN">01</b><span id="sgT">แนะนำ</span></div>
  <div class="a" id="moons">${SEC.map(() => '<i></i>').join('')}</div>
  <div class="a" id="grain" style="inset:0;z-index:7;pointer-events:none;mix-blend-mode:multiply;opacity:0.5;background-size:960px 540px"></div>
  <canvas class="layer" id="cvTop" width="${W}" height="${H}" style="z-index:8"></canvas>
  <svg width="0" height="0" style="position:absolute"><defs><filter id="brush" x="-5%" y="-10%" width="110%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.045 0.09" numOctaves="3" seed="12" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="6" result="d"/><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="1" seed="4" result="g"/><feColorMatrix in="g" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -0.45 1.18" result="speck"/><feComposite in="d" in2="speck" operator="in"/></filter>${[3, 11, 23].map((seed, i) => `<filter id="rough${i}" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.028" numOctaves="2" seed="${seed}"/><feDisplacementMap in="SourceGraphic" scale="7"/></filter>`).join('')}</defs></svg>
  <div class="a" id="fade" style="inset:0;background:#05060f;z-index:9;opacity:0"></div>
</div>`;

  const $ = (id: string) => document.getElementById(id) as HTMLElement | null;
  $('bgNight')!.style.background = `linear-gradient(rgba(14,18,44,0.55), rgba(14,18,44,0.7)), url(${S}plates/title.png) center/cover`;
  $('bgNight')!.style.filter = 'blur(14px) saturate(0.9)'; $('bgNight')!.style.transform = 'scale(1.06)';
  $('bgKraft')!.style.background = `url(${TEX_URL.paper}) 0 0/520px, #efe0c0`;
  $('bgWood')!.style.background = `radial-gradient(120% 90% at 50% 40%, rgba(0,0,0,0) 50%, rgba(10,6,2,0.5) 100%), url(${TEX_URL.walnut}) 0 0/520px, #4a2c18`;
  $('grain')!.style.display = 'none';
  const back = ($('cvBack') as HTMLCanvasElement).getContext('2d')!;
  const front = ($('cvFront') as HTMLCanvasElement).getContext('2d')!;
  const top = ($('cvTop') as HTMLCanvasElement).getContext('2d')!;
  /** a springy pop-in with squash and stretch (and a little rotation `rot` that settles) */
  const boil = (_id: string, _t: number) => 0;
  const popIn = (id: string, t: number, a: number, d = 0.6, rot = 0) => {
    const e = $(id); if (!e) return;
    const p = k(t, a, d);
    if (p <= 0) { e.style.opacity = '0'; e.style.transform = 'scale(0.2)'; return; }
    const s = spring(p), sq = Math.sin(p * Math.PI * 2.2) * (1 - p) * 0.16;
    e.style.opacity = String(cl(p * 4));
    e.style.transform = `rotate(${rot * (1 - eo(p)) + boil(id, t)}deg) scale(${s * (1 + sq)}, ${s * (1 - sq)})`;
  };
  /** slide in from below with a bounce */
  const rise = (id: string, t: number, a: number, d = 0.6) => {
    const e = $(id); if (!e) return;
    const p = k(t, a, d);
    e.style.opacity = String(cl(p * 3));
    const sq = Math.sin(p * Math.PI * 2) * (1 - p) * 0.06;
    e.style.transform = `translateY(${(1 - spring(p)) * 90}px) rotate(${boil(id, t) * 0.6}deg) scale(${1 + sq}, ${1 - sq})`;
  };
  const letters = (root: string, t: number, a: number, gap = 0.09) => {
    document.querySelectorAll<HTMLElement>(`#${root} .gl`).forEach((el, i) => {
      const p = k(t, a + i * gap, 0.7);
      const y = -260 * (1 - bounceOut(p)), land = k(t, a + i * gap + 0.25, 0.35), sq = Math.sin(land * Math.PI) * 0.18;
      el.style.opacity = String(cl(p * 5));
      const wob = 0, lift = 0;
      el.style.transform = `translateY(${y + lift}px) rotate(${wob}deg) scale(${1 + sq}, ${1 - sq})`;
    });
  };
  /** Ken Burns: show plate `id` scaled `z` (1 = fills the frame), its centre of interest at (fx, fy) of the plate */
  const plate = (id: string, z: number, fx: number, fy: number, extra = '') => {
    const e = $('pl_' + id)!; e.style.display = 'block';
    const s = (W / 2112) * z, px = fx * 2112 * s, py = fy * 1188 * s;
    const x = cl(W / 2 - px, W - 2112 * s, 0), y = cl(H / 2 - py, H - 1188 * s, 0);
    e.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
    e.style.filter = extra;
  };

  async function seek(t: number) {
    let cur = SCENES[0][1];
    for (const [a, id] of SCENES) if (t >= a) cur = id;
    for (const [, id] of SCENES) $(id)!.style.display = id === cur ? 'block' : 'none';
    document.querySelectorAll<HTMLElement>('.plate, .bgfill').forEach((e) => { e.style.display = 'none'; });
    for (const c of [back, front, top]) c.clearRect(0, 0, W, H);
    const L = (x: number) => x; void L;

    // ---------------------------------------------------------------- 01a hook: 1 am, Pip in bed with his phone
    if (cur === 's1a') {
      const p = eio(t / 2.6);
      plate('hook', 1.0 + p * 0.08, 0.5 + p * 0.03, 0.46);
      $('shade')!.style.display = 'block';
      popIn('clk', t, 0.25, 0.6, -8);
      $('clk')!.style.transform += ` rotate(${Math.sin(t * 9) * 3 * cl(t - 0.8)}deg)`;
      rise('a1', t, 0.55, 0.7);
      // likes and messages popping out of the phone
      const px = 1180, py = 430;
      [[0.5, -160, -150], [0.95, 120, -190], [1.4, -40, -260], [1.85, 190, -80]].forEach(([a, dx, dy], i) => {
        const pp = k(t, a, 0.5); if (pp <= 0) return;
        const s = spring(pp), x = px + dx * eo(pp), y = py + dy * eo(pp) - (t - a) * 18;
        front.save(); front.translate(x, y); front.scale(s, s);
        front.fillStyle = '#fff'; front.strokeStyle = '#2b1a10'; front.lineWidth = 5;
        front.beginPath(); front.arc(0, 0, 40, 0, Math.PI * 2); front.fill(); front.stroke();
        if (i % 2 === 0) heart(front, 0, 2, 18);
        else { front.fillStyle = '#5a7cff'; for (let d = -1; d <= 1; d++) { front.beginPath(); front.arc(d * 13, 0, 6, 0, Math.PI * 2); front.fill(); } }
        front.restore();
        pop(front, px + dx, py + dy, t - a - 0.05, 50, '#9fd4ff');
      });
    }

    // ---------------------------------------------------------------- 01b title: the hollow oak under the stars
    if (cur === 's1b') {
      const p = eio((t - 2.6) / 5.4);
      plate('title', 1.12 - p * 0.08, 0.5, 0.42 + p * 0.04);
      letters('ti', t, 3.0, 0.12);
      popIn('tiRib', t, 3.75, 0.6);
      popIn('tiHH', t, 4.3, 0.5, -10);
      popIn('tiName', t, 4.7, 0.5);
      for (let i = 0; i < 3; i++) pop(front, W / 2 - 220 + i * 220, 330, t - 3.35 - i * 0.12, 90);
      sparkles(front, W / 2, 230, 420, 140, t, 10, 3, 22);
      // owls flying over the oak: a barn owl, a snowy owl far off, an eagle-owl, and Pip swooping in front
      const fly = (clip: string, t0: number, dur: number, x0: number, y0: number, x1: number, y1: number, h: number, flip: boolean, arc = -80) => {
        const u = (t - t0) / dur; if (u < 0 || u > 1) return;
        const x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u + Math.sin(u * Math.PI) * arc + Math.sin(t * 5) * 8;
        speed(back, x, y, (x1 - x0) * (flip ? 1 : 1), (y1 - y0), 120, t, 5);
        owl(back, clip, t, x, y, h, { flip, rot: (y1 - y0) / (x1 - x0) * 0.4 });
      };
      fly('fly_snowy', 2.8, 4.8, W + 100, 640, -150, 560, 190, true, -60);
      fly('fly_barn', 3.2, 4.0, -200, 760, W + 200, 600, 300, false, -140);
      fly('fly_eagle', 4.4, 3.8, W + 220, 900, -260, 700, 330, true, -120);
      // Pip swoops in, lands bottom right and waves
      if (t > 4.9) {
        const u = k(t, 4.9, 1.2);
        if (u < 1) { const x = 2100 - u * 560, y = 1000 - Math.sin(u * Math.PI * 0.9) * 260 - u * 100; speed(front, x, y, -560, -80, 160, t, 6); owl(front, 'fly_pip', t, x, y, 340, { flip: true, rot: -0.15 }); }
        else { const lt = t - 6.1; const sq = Math.sin(cl(lt / 0.3) * Math.PI) * 0.18 * (1 - cl(lt / 0.5)); owl(front, 'wave_pip', t, 1540, 880, 360, { once: 6.15, shadow: true, sx: 1 + sq, sy: 1 - sq }); pop(front, 1540, 960, lt, 80, '#fff6e2'); }
      }
    }

    // ---------------------------------------------------------------- 02a the problem: 72.7 %
    if (cur === 's2a') {
      const p = eio((t - 8) / 5.5);
      plate('hook', 1.18 - p * 0.06, 0.58, 0.44);
      $('shade')!.style.display = 'block';
      rise('pa1', t, 8.45, 0.6); rise('pa2', t, 9.1, 0.6);
      const c = eo(k(t, 9.5, 1.5));
      $('paN')!.textContent = (72.7 * c).toFixed(1); ($('paBar') as HTMLElement).style.width = `${72.7 * c}%`;
      if (t > 11.0) pop(front, 640, 820, t - 11.0, 60, '#c2492b');
      popIn('paBub', t, 10.4, 0.5, 6);
      handArrow(front, 1000, 640, 1210, 300, k(t, 11.2, 0.6), -120, '#fff6e2', 6);
    }

    // ---------------------------------------------------------------- 02b seen in ourselves and friends; 1 in 8
    if (cur === 's2b') {
      const p = eio((t - 13.5) / 5.5);
      plate('tired', 1.04 + p * 0.06, 0.62, 0.5);
      $('shade')!.style.display = 'block';
      rise('pb1', t, 13.8, 0.6);
      for (let i = 0; i < 3; i++) { const e = $('pb1' + i)!; const q2 = k(t, 14.4 + i * 0.5, 0.45); e.style.opacity = String(q2); e.style.transform = `translateX(${(1 - eo(q2)) * -40}px)`; }
      rise('pb2', t, 15.4, 0.6);
      // eight owls in a row, the last one under a raincloud
      row8.forEach((clip, i) => {
        const a = 15.9 + i * 0.12, pp = k(t, a, 0.55); if (pp <= 0) return;
        const s = spring(pp), x = 210 + i * 128, y = 885;
        const last = i === 7;
        owl(front, clip, last ? t : 0.0, x, y - (last ? 0 : Math.abs(Math.sin(t * 6 + i)) * 10), 150 * s, { alpha: last ? 0.95 : 1, fps: last ? 6 : 0.0001 });
        if (last && pp > 0.6) {
          const cx = x, cy = y - 110 + Math.sin(t * 3) * 4;
          front.save(); front.fillStyle = '#8f9bb8'; front.strokeStyle = '#2b1a10'; front.lineWidth = 5; front.beginPath();
          for (const [ox, r] of [[-30, 26], [0, 34], [30, 24]]) { front.moveTo(cx + ox + r, cy); front.arc(cx + ox, cy, r, 0, Math.PI * 2); }
          front.stroke(); front.fill(); front.restore();
          for (let d = 0; d < 5; d++) { const ry = ((t * 260 + d * 37) % 70); front.strokeStyle = '#5a7cff'; front.lineWidth = 4; front.beginPath(); front.moveTo(cx - 34 + d * 17, cy + 26 + ry); front.lineTo(cx - 38 + d * 17, cy + 40 + ry); front.stroke(); }
        }
        pop(front, x, y, t - a, 50, '#f4c04a');
      });
      // the tired friends in the clearing: zzz over the sleepy ones
      drift(back, 1500, 520, t, 'z', 0.8, 48);
      drift(back, 1180, 560, t + 0.4, 'z', 1.0, 36);
    }

    // ---------------------------------------------------------------- 03a the innovation: four steps
    if (cur === 's3a') {
      $('bgNight')!.style.display = 'block';
      sparkles(back, W / 2, 420, 950, 420, t, 26, 11, 9);
      popIn('inT', t, 19.25, 0.55);
      const at = [19.7, 20.5, 21.3, 22.1];
      // ink doodles on the night: a moon and stars that boil gently
      for (let i = 0; i < 9; i++) star4(back, 120 + rnd(i, 21) * 1680, 230 + (i % 2) * 40 + rnd(i, 22) * 30, 10 + rnd(i, 23) * 10, '#fff3d6', t * 0.3 + i);
      for (const [clip, t0, y0, h, fl] of [['fly_barn', 19.2, 980, 200, false], ['fly_snowy', 19.6, 860, 160, true], ['fly_greatgrey', 23.2, 990, 180, false]] as [string, number, number, number, boolean][]) {
        const u = k(t, t0, 3.4); if (u <= 0 || u >= 1) continue;
        const x = fl ? W + 200 - u * 2400 : -200 + u * 2400, y = y0 - Math.sin(u * Math.PI) * 120;
        speed(back, x, y, fl ? -1 : 1, 0, 110, t); owl(back, clip, t, x, y, h, { flip: fl });
      }
      at.forEach((a, i) => popIn('sp' + i, t, a, 0.6, i % 2 ? 4 : -4));
      at.slice(1).forEach((a, i) => handArrow(front, 70 + i * 460 + 410, 420, 70 + (i + 1) * 460 - 12, 420, k(t, a - 0.35, 0.35), -50));
      // Pip hops from step to step under the cards
      const step = at.reduce((s, a, i) => (t >= a ? i : s), 0), hopT = t - at[step];
      const fromX = 270 + Math.max(0, step - 1) * 460, toX = 270 + step * 460, u = cl(hopT / 0.5);
      const x = step === 0 ? 270 : fromX + (toX - fromX) * eio(u), y = 990 - Math.sin(u * Math.PI) * (step ? 120 : 0);
      if (t > 19.6) { owl(front, step === 3 ? 'present_pip' : 'hop_pip', t, x, y, 220, { once: step === 3 ? at[3] + 0.3 : at[step] - 0.05, shadow: true }); if (u < 1 && step) speed(front, x, y, toX - fromX, 0, 70, t, 4); }
      if (t > 24.4) sparkles(front, x, y - 90, 120, 60, t, 6, 5, 16);
    }

    // ---------------------------------------------------------------- 03b the features, on the game's real screens
    if (cur === 's3b') {
      $('bgNight')!.style.display = 'block';
      sparkles(back, W / 2, 500, 950, 480, t, 22, 12, 9);
      rise('tab', t, 25.7, 0.6); popIn('tabCap', t, 26.0, 0.5, -3);
      const shots = [25.6, 27.0, 28.4, 29.7, 30.9];
      const caps = ['ไมโครโฟนฟังเสียงการนอนทั้งคืน', 'ฝึกหายใจช้า ๆ กับนกฮูกของคุณ', 'ระหว่างคุณหลับ นกฮูกบินไปผจญภัยรอบโลก', 'เช้ามา นกฮูกของคุณนำของขวัญกลับมาให้', 'ตื่นตามเวลา สดชื่นทั้งวัน'];
      let ci = 0;
      shots.forEach((a, i) => { const e = $('tb' + i)!; e.style.opacity = String(i === 0 ? 1 : eo(k(t, a, 0.4))); if (t >= a) ci = i; });
      $('tabCap')!.textContent = caps[ci];
      popIn('ftK', t, 26.0, 0.4);
      [26.4, 27.6, 28.8, 30.0].forEach((a, i) => popIn('ft' + i, t, a, 0.55, i % 2 ? 3 : -3));
      popIn('fx0', t, 30.6, 0.45); popIn('fx1', t, 30.8, 0.45);
      
      // Pip flies off on his night's adventure, a saw-whet owl and a great grey owl along
      const u = k(t, 28.6, 3.2);
      if (u > 0 && u < 1) { const x = -200 + u * 2400, y = 120 + Math.sin(u * 5) * 30; speed(front, x, y, 1, 0, 150, t); owl(front, 'fly_pip', t, x, y, 220); }
      const u2 = k(t, 29.0, 3.0);
      if (u2 > 0 && u2 < 1) { const x = -260 + u2 * 2400, y = 60 + Math.sin(u2 * 6 + 1) * 24; speed(back, x, y, 1, 0, 110, t); owl(back, 'fly_sawwhet', t, x, y, 150); owl(back, 'fly_greatgrey', t + 0.3, x - 230, y + 50, 170); }
    }

    // ---------------------------------------------------------------- 04 the principles
    if (cur === 's4') {
      $('bgKraft')!.style.display = 'block';
      popIn('th1', t, 32.35, 0.6, -2); popIn('th2', t, 32.8, 0.6, 2); rise('th3', t, 33.4, 0.6);
      for (let i = 0; i < 4; i++) { for (const [s, d] of [['a', 0], ['i', 0.15], ['b', 0.25]] as [string, number][]) { const e = $(`mp${i}${s}`)!; const q2 = k(t, 33.9 + i * 0.45 + d, 0.4); e.style.opacity = String(q2); e.style.transform = `translateX(${(1 - eo(q2)) * -30}px)`; } }
      if (t > 32.5) owl(front, 'spin_horned', t, 230, 300, 250, { once: 33.0, shadow: true });
      if (t > 32.9) owl(front, 'present_pip', t, 1130, 300, 250, { once: 33.3, shadow: true });
      pop(front, 230, 300, t - 32.55, 90); pop(front, 1130, 300, t - 32.95, 90);
      if (t > 35.5) sparkles(front, 1130, 230, 110, 70, t, 6, 4, 16);
      if (t > 34.6 && t < 36.4) { const e = Math.sin(k(t, 34.6, 0.3) * Math.PI); star4(front, 1400, 920, 26 * e, '#f4c04a', t); }
    }

    // ---------------------------------------------------------------- 05 how it helps the mind
    if (cur === 's5') {
      const p = eio((t - 38) / 10);
      plate('dawn', 1.06 + p * 0.07, 0.48, 0.5);
      [38.5, 39.3, 40.1, 40.9].forEach((a, i) => popIn('nd' + i, t, a, 0.55, i % 2 ? 3 : -3));
      [38.9, 39.7, 40.5].forEach((a, i) => handArrow(front, 70 + i * 470 + 405, 186, 70 + (i + 1) * 470 - 8, 186, k(t, a, 0.35), -46));
      if (t > 41.0) { pop(front, 1820, 186, t - 41.05, 100, '#e2536b'); drift(front, 1800, 160, t - 41, 'heart', 0.6, 46); }
      rise('ev1', t, 41.8, 0.6);
      for (let i = 0; i < 3; i++) { const e = $('dn' + i)!; const q2 = k(t, 42.3 + i * 0.4, 0.4); e.style.opacity = String(q2); $('da' + i)!.style.transform = `translateY(${Math.abs(Math.sin((t - 42.3 - i * 0.4) * 4)) * -10 * cl(1 - (t - 43.8 - i * 0.4) / 2)}px)`; }
      rise('ev2', t, 43.8, 0.6); $('evN')!.textContent = String(Math.round(65 * eo(k(t, 44.0, 1.3))));
      if (t > 45.3) pop(front, 1060, 845, t - 45.35, 90);
      // Pip wakes up rested: a big stretch, then hops for joy
      if (t > 40.6) {
        const lt = t - 40.6;
        if (t < 44.6) owl(front, 'stretch_pip', t, 470, 760, 460, { once: 41.0, shadow: true });
        else { owl(front, 'hop_pip', (t - 44.6) % 1.0 + 44.6, 470, 760, 460, { once: 44.6, shadow: true }); }
        pop(front, 470, 690, lt, 120, '#fff6e2');
        if (t > 44.6) sparkles(front, 470, 600, 220, 120, t, 8, 6, 20);
      }
      if (t > 41.5) owl(front, 'dance_burrowing', t, 760, 830, 250, { shadow: true });
      if (t > 41.5) drift(front, 770, 700, t, 'note', 0.7, 40);
    }

    // ---------------------------------------------------------------- 06 Prevention and Early Detection
    if (cur === 's6') {
      const p = eio((t - 48) / 9);
      plate('together', 1.05 + p * 0.06, 0.55, 0.52, 'brightness(0.8) saturate(1.05)');
      $('shade')!.style.display = 'block';
      popIn('lnT', t, 48.3, 0.5, -3);
      for (let i = 0; i < 5; i++) popIn('pl' + i, t, 48.6 + i * 0.14, 0.45);
      for (const [i, a] of [[0, 49.8], [1, 50.4]]) { const q2 = k(t, a, 0.3); const e = $('pl' + i)!; if (q2 > 0) { e.style.setProperty('--fill', '#f4c04a'); e.style.color = '#2b1a10'; e.style.transform += ` scale(${1 + Math.sin(q2 * Math.PI) * 0.12})`; } else { e.style.setProperty('--fill', '#ddd5c4'); e.style.color = '#7a6e5c'; } pop(front, 80 + i * 356 + 165, 260, t - a, 110); if (t > a) sparkles(front, 80 + i * 356 + 165, 260, 170, 60, t, 4, i + 8, 14); }
      rise('lk0', t, 50.9, 0.6); rise('lk1', t, 51.8, 0.6);
      // the week's sleep scores: a dip, and a warning bubble
      if (t > 52.3) {
        const vals = [86, 90, 84, 88, 70, 58, 62], bx = 610, by = 972;
        front.save();
        vals.forEach((v, i) => { const g2 = eo(k(t, 52.4 + i * 0.1, 0.4)), h = v * 1.9 * g2; front.fillStyle = v < 72 ? '#c2492b' : '#5a7cff'; front.strokeStyle = '#2b1a10'; front.lineWidth = 4; front.beginPath(); front.roundRect(bx + i * 40, by - h, 28, h, 6); front.fill(); front.stroke(); });
        front.restore();
        if (t > 53.6) { const s = spring(k(t, 53.6, 0.5)); front.save(); front.translate(880, 700); front.scale(s, s); front.fillStyle = '#f4c04a'; front.strokeStyle = '#2b1a10'; front.lineWidth = 5; front.beginPath(); front.arc(0, 0, 34, 0, Math.PI * 2); front.fill(); front.stroke(); front.fillStyle = '#2b1a10'; front.font = '800 46px "SV Display"'; front.textAlign = 'center'; front.fillText('!', 0, 16); front.restore(); }
      }
      // a dance party in the clearing
      const party: [string, number, number, number][] = [['dance_barn', 1110, 860, 250], ['dance_snowy', 1330, 880, 270], ['dance_pip', 1560, 850, 300], ['dance_sawwhet', 1780, 880, 240], ['hop_burrowing', 1010, 640, 0]];
      party.forEach(([clip, x, y, h], i) => {
        if (!h) return;
        const a = 51.2 + i * 0.25; if (t < a) return;
        const s = spring(k(t, a, 0.5));
        owl(front, clip, t + i * 0.3, x, y - Math.abs(Math.sin((t + i) * 4.7)) * 14, h * s, { shadow: true, flip: i % 2 === 1 });
        pop(front, x, y - 40, t - a, 70);
      });
      if (t > 51.6) { drift(front, 1340, 700, t, 'note', 0.7, 42); drift(front, 1700, 690, t + 0.5, 'note', 0.8, 38); }
    }

    // ---------------------------------------------------------------- 07 references and thanks
    if (cur === 's7') {
      $('bgWood')!.style.display = 'block';
      rise('rf', t, 57.25, 0.5);
      popIn('edT', t, 57.7, 0.6, -6); popIn('edTy', t, 58.1, 0.5, 4);
      owl(front, 'wave_pip', t, 1570, 420, 400, { once: 57.5, shadow: true });
      pop(front, 1570, 420, t - 57.5, 120);
      sparkles(front, 1570, 700, 260, 90, t, 8, 9, 18);
      const u = k(t, 57.3, 2.6);
      if (u > 0 && u < 1) { const x = W + 150 - u * 2300, y = 90 + Math.sin(u * 6) * 20; owl(back, 'fly_barn', t, x, y, 150, { flip: true }); }
    }

    // ---------------------------------------------------------------- transitions
    let topDrawn = false, gameDrawn = false;
    for (const c of CUTS) {
      if (t < c.at - c.ci || t >= c.at + c.co) continue;
      const phase = t < c.at ? 'in' : 'out', pp = t < c.at ? (t - (c.at - c.ci)) / c.ci : (t - c.at) / c.co;
      if (c.kind === 'clouds') { clouds(top, phase, pp); topDrawn = true; }
      else if (c.kind === 'whip') {
        const a = phase === 'in' ? eio(pp) : 1 - eio(pp);
        top.save(); top.fillStyle = `rgba(255,246,226,${a * 0.85})`; top.fillRect(0, 0, W, H);
        top.strokeStyle = `rgba(43,26,16,${a * 0.5})`; top.lineCap = 'round';
        for (let i = 0; i < 26; i++) { const y = rnd(i, 4) * H, x = ((rnd(i, 5) * W + (phase === 'in' ? pp : 1 + pp) * 2600) % (W + 600)) - 300, l = 200 + rnd(i, 6) * 500; top.lineWidth = 3 + rnd(i, 7) * 8; top.beginPath(); top.moveTo(x, y); top.lineTo(x - l, y); top.stroke(); }
        top.restore(); topDrawn = true;
        $('v')!.style.filter = `blur(${a * 6}px)`;
      } else { previewTransition(c.kind, phase, cl(pp, 0, 0.999), t, {}); gameDrawn = true; }
    }
    if (!gameDrawn) clearTransition();
    if (!topDrawn || !CUTS.some((c) => c.kind === 'whip' && t >= c.at - c.ci && t < c.at + c.co)) $('v')!.style.filter = '';

    // ---------------------------------------------------------------- the section chip and the moons
    const s = SEC.find((x) => t >= x[0] && t < x[1]) ?? SEC[SEC.length - 1];
    $('sgN')!.textContent = s[2]; $('sgT')!.textContent = s[3];
    const since = t - s[0], sp = k(t, s[0] + 0.25, 0.55);
    const chip = $('chipSec')!;
    chip.style.opacity = t < 2.8 ? '0' : '1';
    const sq = Math.sin(sp * Math.PI * 2) * (1 - sp) * 0.2;
    chip.style.transform = `scale(${spring(sp) * (1 + sq)}, ${spring(sp) * (1 - sq)}) rotate(${Math.sin(since * 7) * 2 * Math.exp(-since * 2)}deg)`;
    const si = SEC.indexOf(s);
    document.querySelectorAll<HTMLElement>('#moons i').forEach((m, i) => { m.className = i < si ? 'on' : i === si ? 'now' : ''; });
    $('moons')!.style.opacity = t < 2.8 ? '0' : '1';
    $('fade')!.style.opacity = String(Math.max(1 - eo(t / 0.6), eio((t - 59.2) / 0.8)));

    // wait for this frame's pictures
    await Promise.all([...document.querySelectorAll<HTMLImageElement>('.plate, #v img')].filter((im) => im.offsetParent !== null || (im.classList.contains('plate') && im.style.display === 'block')).map((im) => im.decode().catch(() => 0)));
  }
  (window as unknown as { seek: (t: number) => Promise<void> }).seek = seek;
  (window as unknown as { __sfx: unknown }).__sfx = SFX;
  await loadClips();
  await document.fonts.load('700 40px "SV Display"', 'ฝันดี Ab'); await document.fonts.load('600 30px "SV Text"', 'ฝันดี Ab'); await document.fonts.load('700 30px "SV Hand"', 'ฝันดี Ab');
  await document.fonts.ready;
  await Promise.all([...document.images].map((im) => im.decode().catch(() => 0)));
  await seek(+(q.get('t') ?? 0));
  (window as unknown as { __ready: boolean }).__ready = true;
}

// the soundtrack's cues (music and ambience are laid under these by the render script)
cue(0.25, 'pop_puff_1', 0.5); cue(0.5, 'notify_message', 0.35); cue(0.95, 'notify_soft', 0.3); cue(1.4, 'notify_message', 0.3); cue(1.85, 'notify_soft', 0.25);
cue(2.1, 'star_shimmer_1', 0.45); cue(3.0, 'whoosh_soft_1', 0.4); cue(3.3, 'pop_sparkle_1', 0.5); cue(3.55, 'pop_sparkle_2', 0.45); cue(3.75, 'reward_streak', 0.4);
cue(3.3, 'wings_flutter_1', 0.35); cue(4.5, 'owl_tawny_3', 0.3); cue(5.0, 'whoosh_2', 0.4); cue(6.1, 'pet_land', 0.5); cue(6.2, 'pet_happy_1', 0.45);
cue(7.4, 'feather_ruffle_3', 0.5); cue(8.45, 'paper_flip_1', 0.4); cue(9.1, 'paper_flip_2', 0.35); cue(9.5, 'timer_start', 0.25); cue(11.0, 'pop_puff_2', 0.45); cue(10.4, 'pop_sparkle_1', 0.4);
cue(13.3, 'whoosh_1', 0.5); cue(13.8, 'paper_flip_1', 0.35); cue(14.4, 'tick_wood_1', 0.4); cue(14.9, 'tick_wood_2', 0.4); cue(15.4, 'yawn', 0.45);
for (let i = 0; i < 8; i++) cue(15.9 + i * 0.12, i === 7 ? 'pop_puff_1' : 'tick_brass_1', i === 7 ? 0.5 : 0.25);
cue(18.4, 'chime_sweep_1', 0.4); cue(19.5, 'pop_sparkle_2', 0.45);
for (const [i, a] of [19.7, 20.5, 21.3, 22.1].entries()) { cue(a, 'pop_sparkle_1', 0.4); cue(a - 0.05, i % 2 ? 'hop_wood_1' : 'hop_wood_2', 0.45); }
cue(24.3, 'reward_coin_2', 0.35); cue(25.3, 'whoosh_soft_2', 0.35); cue(25.7, 'place_wood_2', 0.4);
for (const a of [26.4, 27.6, 28.8, 30.0]) cue(a, 'pop_puff_2', 0.4);
cue(28.6, 'owl_wing_1', 0.45);  cue(30.6, 'tick_paper_1', 0.35); cue(30.8, 'tick_paper_2', 0.35);
cue(31.5, 'page_turn_2', 0.55); cue(32.35, 'pop_puff_1', 0.4); cue(32.8, 'pop_puff_2', 0.4); cue(33.0, 'owl_kewick_1', 0.3); cue(33.3, 'reward_unlock', 0.25);
for (let i = 0; i < 4; i++) cue(33.9 + i * 0.45, 'pencil', 0.25);
cue(37.45, 'chime_sweep_2', 0.4); cue(38.5, 'pop_sparkle_1', 0.35); cue(39.3, 'pop_sparkle_2', 0.35); cue(40.1, 'pop_sparkle_1', 0.35); cue(40.9, 'reward_streak', 0.45);
cue(41.0, 'yawn', 0.35); cue(41.0, 'bird_song_2', 0.3); cue(41.8, 'paper_flip_1', 0.3);
for (let i = 0; i < 3; i++) cue(42.3 + i * 0.4, 'tick_brass_2', 0.35);
cue(43.8, 'coins_pour_1', 0.35); cue(45.3, 'reward_xp', 0.4); cue(44.6, 'pet_jump', 0.4);
cue(47.45, 'sparkle_fizz', 0.4); cue(48.6, 'tick_wood_1', 0.3); cue(49.8, 'reward_coin_3', 0.4); cue(50.4, 'reward_coin_3', 0.4);
cue(50.9, 'paper_flip_2', 0.3); cue(51.2, 'pet_happy_2', 0.35); cue(51.8, 'paper_flip_1', 0.3); cue(53.6, 'ui_error', 0.3);
cue(56.55, 'whoosh_cloth_1', 0.55); cue(57.25, 'paper_flip_1', 0.3); cue(57.5, 'owl_tawny_4', 0.4); cue(57.7, 'pop_sparkle_1', 0.4); cue(58.1, 'reward_quest', 0.35);
void boot();
