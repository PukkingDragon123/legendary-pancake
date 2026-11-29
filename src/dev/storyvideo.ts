// The 1-minute storyboard video (dev-storyvideo.html), built from the game's own parts: its type (Alegreya, Alegreya
// Sans; Thai falls back to Trirong and IBM Plex Sans Thai Looped, which sit with them), the realistic material kit
// (walnut and oak panels, gilt paper cards, enamel buttons, ribbons, brass plaques, wax seals), the HUD's carved sign
// on hemp ropes and its magic bar, the shelf's lamp, cuckoo clock and journal, the brass alarm clock, the 3D icons, and
// the game's real 3D transitions between the sections. Every frame is a pure function of the clock: window.seek(t)
// (0..60 s) draws it, so a script can step through it frame by frame. Pictures, screenshots and Thai fonts are read from
// public/_story/ (not in git). ?t=12 shows one moment; &name=... puts the presenter's name on the title card.
import { loadTextures, TEX_URL } from '../ui/real/tex.ts';
import { installRealSkin } from '../ui/real/skin.ts';
import { nineCSS, sealArt } from '../ui/real/kit.ts';
import { installIconSet, iconSrc } from '../ui/chrome/iconset.ts';
import { ICONS3D } from '../ui/px/icons3d.ts';
import { board, hempRope, alarmClock, alarmHands, ALARM } from '../ui/chrome/objects.ts';
import { preview3D, hide3D, type Kind3D } from '../ui/chrome/trans3d.ts';
import '../ui/style.css';

const q = new URLSearchParams(location.search);
const W = 1920, H = 1080, T_END = 60;
const S = '/_story/';

// ------------------------------------------------------------------ timeline
/** the storyboard's sections: [start, end, number, title] */
const SEC: [number, number, string, string][] = [
  [0, 8, '01', 'แนะนำตัว'], [8, 19, '02', 'ที่มาของปัญหา'], [19, 32, '03', 'นวัตกรรม · วิธีใช้'], [32, 38, '04', 'หลักการวิจัย'],
  [38, 48, '05', 'ช่วยจิตใจอย่างไร'], [48, 57, '06', 'การเชื่อมโยง'], [57, 60, '07', 'แหล่งอ้างอิง'],
];
/** the cuts, each played with one of the game's own 3D transitions: [time of the swap, kind, cover s, uncover s, opts] */
type Cut = [number, Kind3D, number, number, { x?: number; y?: number; rev?: boolean }?];
const CUTS: Cut[] = [
  [0, 'stars', 0, 1.0],
  [2.6, 'curtain', 0.5, 0.55],
  [8, 'page', 0.55, 0.55],
  [13.5, 'blinds', 0.5, 0.5],
  [19, 'dream', 0.8, 0.9],
  [32, 'blueprint', 0.6, 0.6],
  [38, 'clock', 0.55, 0.55, { x: W / 2, y: H / 2 }],
  [48, 'acorns', 0.7, 0.75],
  [57, 'page', 0.5, 0.5, { rev: true }],
  [60.0, 'sunrise', 0.6, 0],
];
/** scene windows: which scene shows at t (swapped at the cuts, under cover) */
const SCENES: [number, string][] = [[0, 's1a'], [2.6, 's1b'], [8, 's2a'], [13.5, 's2b'], [19, 's3'], [32, 's4'], [38, 's5'], [48, 's6'], [57, 's7']];

// ------------------------------------------------------------------ easing
const cl = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const eo = (x: number) => 1 - Math.pow(1 - cl(x), 3);
const eio = (x: number) => { x = cl(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const back = (x: number) => { x = cl(x); const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const k = (t: number, a: number, d = 0.6) => cl((t - a) / d);

// ------------------------------------------------------------------ assets
const icon = (n: string, px = 96) => iconSrc(n, px, 1) ?? '';
let shelfIm: HTMLImageElement;
/** one of the shelf's baked sprites (lamp, cuckoo clock, journal, the shelf) as an image URL */
function shelfSprite(name: string): string {
  const r = ICONS3D.shelf.sprites[name];
  const c = document.createElement('canvas'); c.width = r[2]; c.height = r[3];
  c.getContext('2d')!.drawImage(shelfIm, r[0], r[1], r[2], r[3], 0, 0, r[2], r[3]);
  return c.toDataURL('image/png');
}
const loadImg = (src: string) => new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
/** the brass alarm clock with its hands at h:m, `k` px per unit */
function alarmAt(h: number, m: number, kk: number, ring = 0): Promise<string> {
  return loadImg(alarmClock(kk, 1, ring)).then((im) => {
    const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
    const g = c.getContext('2d')!; g.drawImage(im, 0, 0);
    const d = new Date(2026, 0, 1, h, m, 8);
    alarmHands(g, c.width / ALARM.W, 1, d);
    return c.toDataURL('image/png');
  });
}

// ------------------------------------------------------------------ the page
const CSS = (u: Record<string, string>) => `
@font-face { font-family: 'Story Thai D'; src: url(${S}fonts/trirong-thai-600-normal.woff2) format('woff2'); font-weight: 400 600; unicode-range: U+0E01-0E5B, U+200C-200D, U+25CC; }
@font-face { font-family: 'Story Thai D'; src: url(${S}fonts/trirong-thai-700-normal.woff2) format('woff2'); font-weight: 700 900; unicode-range: U+0E01-0E5B, U+200C-200D, U+25CC; }
@font-face { font-family: 'Story Thai T'; src: url(${S}fonts/ibm-plex-sans-thai-looped-thai-400-normal.woff2) format('woff2'); font-weight: 400; unicode-range: U+0E01-0E5B, U+200C-200D, U+25CC; }
@font-face { font-family: 'Story Thai T'; src: url(${S}fonts/ibm-plex-sans-thai-looped-thai-500-normal.woff2) format('woff2'); font-weight: 500; unicode-range: U+0E01-0E5B, U+200C-200D, U+25CC; }
@font-face { font-family: 'Story Thai T'; src: url(${S}fonts/ibm-plex-sans-thai-looped-thai-600-normal.woff2) format('woff2'); font-weight: 600 900; unicode-range: U+0E01-0E5B, U+200C-200D, U+25CC; }
:root { --D: 'Hoot Display', 'Story Thai D', serif; --T: 'Hoot Text', 'Story Thai T', sans-serif; --cream: #fff4dc; --ink: #3a2414; --gold: #f2c14e; }
#v { position: relative; width: ${W}px; height: ${H}px; overflow: hidden; font-family: var(--T); color: var(--cream);
  background: radial-gradient(120% 90% at 50% 0%, #2f3c80 0%, #1b2552 45%, #10163a 100%); }
#v * { box-sizing: border-box; }
.a { position: absolute; }
.sc { position: absolute; inset: 0; visibility: hidden; }
.fly { position: absolute; border-radius: 50%; background: radial-gradient(circle, rgba(255,226,140,0.95) 0, rgba(255,200,90,0.35) 35%, rgba(255,200,90,0) 70%); }
.disp { font-family: var(--D); font-weight: 700; }
.ink { color: var(--ink); }
.sh { text-shadow: 0 2px 0 rgba(16,20,46,0.9), 0 4px 14px rgba(0,0,0,0.45); }
.wallpaper { position: absolute; inset: 0; background: url(${TEX_URL.walnut}) 0 0/420px, #3a2416; }
.paper { background: url(${TEX_URL.paper}) 0 0/420px, #f3e6c6; background-clip: padding-box; color: var(--ink); }
.kraft { background: url(${TEX_URL.kraft}) 0 0/420px, #d8b583; background-clip: padding-box; color: var(--ink); }
.btn { display: grid; place-items: center; font-family: var(--D); font-weight: 700; color: #fff; text-shadow: 0 2px 0 rgba(0,0,0,0.35); }
.rope { position: absolute; width: 8px; background: url(${u.rope}) 0 0/8px auto repeat-y; }
.photo { position: absolute; overflow: hidden; background: #000; }
.photo img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.tag { font-family: var(--T); font-size: 22px; opacity: 0.8; }
.step { display: flex; gap: 22px; align-items: center; font-size: 38px; font-weight: 500; line-height: 1.25; margin: 0 0 18px; color: var(--ink); }
.step img { width: 74px; height: 74px; flex: none; }
.step b { font-family: var(--D); color: #8a4a1c; font-size: 40px; width: 34px; text-align: center; flex: none; }
.chip { display: flex; align-items: center; gap: 16px; height: 92px; padding: 0 30px 0 18px; font-size: 32px; font-weight: 600; color: var(--cream); text-shadow: 0 2px 0 rgba(0,0,0,0.4); white-space: nowrap; }
.chip img { width: 64px; height: 64px; }
.refs p { margin: 0 0 12px; padding-left: 30px; text-indent: -30px; font-size: 22px; line-height: 1.42; color: #3a2414; font-family: 'Hoot Text', 'Story Thai T', sans-serif; }
.refs i { color: #7a3a14; }
`;

const NINES = ['walnut', 'oak_panel', 'ebony', 'paper_card_gilt', 'paper_card', 'paper_card_kraft', 'sticky_note', 'plaque', 'ribbon_gold', 'ribbon_red', 'ribbon_blue', 'ribbon_green', 'button_gold', 'button_green', 'button_night', 'button_disabled', 'slot_gold', 'slot_gold_active', 'tab_green', 'tab_blue', 'tab_active', 'bar_track', 'bar_fill_gold', 'wood_dark', 'chip'];

async function boot() {
  await loadTextures();
  installRealSkin();
  await installIconSet();
  shelfIm = await loadImg(`/${ICONS3D.shelf.atlas}`);
  const NAME = (q.get('name') ?? '').replace(/[<>&"]/g, '');
  const u: Record<string, string> = {
    rope: hempRope(),
    sign: board(460, 96, 2, 1, { hooks: [70, 390], seed: 4 }),
    title: board(1100, 210, 2, 1, { brackets: true, seed: 7 }),
    lamp: shelfSprite('lamp0'), lampOff: shelfSprite('lamp_off'), shelf: shelfSprite('shelf'),
    clock0: shelfSprite('clock0'), clock1: shelfSprite('clock1'), clock2: shelfSprite('clock2'), clock3: shelfSprite('clock3'),
    book0: shelfSprite('book0'), book2: shelfSprite('book2'), book4: shelfSprite('book4'), book5: shelfSprite('book5'),
    seal: sealArt(60, [168, 38, 44], 3, true), seal2: sealArt(60, [40, 90, 60], 5, true),
    alarm: await alarmAt(0, 47, 9), alarmR1: await alarmAt(0, 49, 9, 1), alarmR2: await alarmAt(0, 49, 9, 2),
  };
  const st = document.createElement('style');
  st.textContent = CSS(u) + NINES.map((n) => `.f-${n}{${nineCSS(n)}}`).join('\n');
  document.head.appendChild(st);
  const sh = ICONS3D.shelf;
  const sp = (n: string) => sh.sprites[n];
  const SK = 3.3; // shelf art px -> video px (the sprites are drawn at sh.res px per art px)
  const at = (n: string, x0: number, y0: number) => { const r = sp(n); return `left:${x0 + r[4] * SK}px;top:${y0 + r[5] * SK}px;width:${(r[2] / sh.res) * SK}px;height:${(r[3] / sh.res) * SK}px`; };
  const SHX = W / 2 - (sh.box[0] * SK) / 2, SHY = 330;

  document.getElementById('ui')!.innerHTML = `<div id="v">
  <div id="flies"></div>

  <section class="sc" id="s1a">
    <img class="a" id="hkClock" src="${u.alarm}" style="left:${W / 2 - 234}px;top:150px;width:468px">
    <div class="a f-ribbon_red btn" id="hkTxt" style="left:${W / 2 - 520}px;top:740px;width:1040px;height:130px;font-size:62px">“อีกคลิปเดียว… แล้วจะนอน”</div>
    <div class="a disp sh" id="hkTime" style="left:0;right:0;top:90px;text-align:center;font-size:44px;opacity:.85">ตีหนึ่งแล้ว…</div>
  </section>

  <section class="sc" id="s1b">
    <div class="a" id="tiSign" style="left:${W / 2 - 555}px;top:40px;width:1110px;height:330px">
      <i class="rope" style="left:180px;top:-60px;height:110px"></i><i class="rope" style="left:922px;top:-60px;height:110px"></i>
      <img src="${u.title}" style="position:absolute;left:-5px;top:40px;width:1120px;height:220px">
      <div class="disp sh" style="position:absolute;left:0;right:0;top:70px;text-align:center;font-size:150px;line-height:150px">Hoot Hollow</div>
    </div>
    <div class="a f-ribbon_gold btn" id="tiRib" style="left:${W / 2 - 470}px;top:330px;width:940px;height:96px;font-size:44px;color:#3a2414;text-shadow:0 1px 0 rgba(255,240,200,.6)">เกมนกฮูกชวนนอน · นวัตกรรมเพื่อสุขภาพจิต</div>
    <div class="a" id="tiShelf" style="left:0;top:0;width:${W}px;height:${H}px">
      <img class="a" src="${u.shelf}" style="${at('shelf', SHX, SHY)}">
      <img class="a" id="tiLamp" src="${u.lamp}" style="${at('lamp0', SHX, SHY)}">
      <img class="a" id="tiClk0" src="${u.clock0}" style="${at('clock0', SHX, SHY)}"><img class="a" id="tiClk3" src="${u.clock3}" style="${at('clock3', SHX, SHY)};opacity:0">
      <img class="a" id="tiBook" src="${u.book0}" style="${at('book0', SHX, SHY)}">
      <div class="a disp" style="left:${SHX + 14.5 * SK}px;top:${SHY + 149.5 * SK}px;width:${88 * SK}px;height:${16 * SK}px;line-height:${16 * SK}px;text-align:center;font-size:40px;color:#3a1f06;text-shadow:0 1px 1px rgba(255,241,189,.75)">Sleep</div>
      <div class="a disp" style="left:${SHX + 127.5 * SK}px;top:${SHY + 149.5 * SK}px;width:${88 * SK}px;height:${16 * SK}px;line-height:${16 * SK}px;text-align:center;font-size:40px;color:#3a1f06;text-shadow:0 1px 1px rgba(255,241,189,.75)">Clock</div>
      <div class="a disp" style="left:${SHX + 241 * SK}px;top:${SHY + 149.5 * SK}px;width:${88 * SK}px;height:${16 * SK}px;line-height:${16 * SK}px;text-align:center;font-size:40px;color:#3a1f06;text-shadow:0 1px 1px rgba(255,241,189,.75)">Book</div>
    </div>
    ${NAME ? `<div class="a f-plaque btn" id="tiName" style="left:${W / 2 - 330}px;top:930px;width:660px;height:72px;font-size:32px;color:#fff4dc">ผู้นำเสนอ: ${NAME}</div>` : ''}
  </section>

  <section class="sc" id="s2a">
    <div class="wallpaper"></div>
    <div class="a f-walnut" id="paFrame" style="left:90px;top:170px;width:1080px;height:760px;padding:34px"><div class="photo" style="inset:34px"><img id="paImg" src="${S}Insomnia_and_Social_Media.jpg"></div></div>
    <div class="a f-paper_card_gilt paper" id="paCard" style="left:1230px;top:190px;width:610px;padding:44px 46px">
      <div style="font-size:30px;font-weight:600;color:#8a4a1c">ปัญหาที่อยากแก้</div>
      <div class="disp" style="font-size:64px;line-height:1.18;margin:10px 0 14px">นอนดึก นอนไม่พอ เพราะมือถือ</div>
      <div style="font-size:32px;line-height:1.45">กระทบอารมณ์ ความเครียด และสุขภาพจิต</div>
    </div>
    <div class="a f-sticky_note paper" id="paStat" style="left:1290px;top:640px;width:500px;padding:30px 36px;background:none;transform:rotate(-2deg)">
      <img class="a" src="${icon('pushpin', 80)}" style="left:200px;top:-48px;width:80px">
      <div class="disp" style="font-size:104px;line-height:1;color:#8a2a1c"><span id="paN">0</span> ใน 10</div>
      <div style="font-size:31px;font-weight:600;margin-top:8px">นักเรียน ม.ปลาย นอนไม่พอ</div>
      <div style="font-size:21px;opacity:.75;margin-top:6px">CDC · Wheaton et al., 2018</div>
    </div>
  </section>

  <section class="sc" id="s2b">
    <div class="wallpaper"></div>
    <div class="a f-oak_panel" id="pbFrame" style="left:750px;top:170px;width:1080px;height:760px;padding:34px"><div class="photo" style="inset:34px"><img id="pbImg" src="${S}Sleeping_students.jpg" style="object-position:50% 40%"></div></div>
    <div class="a f-paper_card_gilt paper" id="pbCard" style="left:80px;top:190px;width:610px;padding:44px 46px">
      <div style="font-size:30px;font-weight:600;color:#8a4a1c">เห็นปัญหาได้อย่างไร</div>
      <div class="disp" style="font-size:56px;line-height:1.18;margin:10px 0 14px;white-space:nowrap">จากตัวเองและเพื่อน&nbsp;ๆ</div>
      <div style="font-size:32px;line-height:1.45">ไถโซเชียลจนดึก ตื่นมาเหนื่อย หงุดหงิด หลับในห้องเรียน</div>
    </div>
    <div class="a f-plaque btn" id="pbStat" style="left:120px;top:660px;width:540px;height:250px;display:block;padding:34px 30px;text-align:center">
      <div class="disp" style="font-size:100px;line-height:1">1 ใน <span id="pbN">0</span></div>
      <div style="font-family:var(--T);font-size:30px;font-weight:600;margin-top:8px">คนทั่วโลก มีภาวะทางสุขภาพจิต</div>
      <div style="font-family:var(--T);font-size:20px;font-weight:400;opacity:.8;margin-top:4px">World Health Organization, 2022</div>
    </div>
    <div class="a tag" style="left:780px;top:944px">ภาพ: “Sleeping students” · Love Krittaya · Public domain</div>
  </section>

  <section class="sc" id="s3">
    <div class="a f-paper_card_gilt paper" id="inCard" style="left:70px;top:160px;width:720px;height:840px;padding:42px 48px">
      <div style="font-size:30px;font-weight:600;color:#8a4a1c">ชื่อนวัตกรรม</div>
      <div class="disp" style="font-size:96px;line-height:1;margin:6px 0 4px">Hoot Hollow</div>
      <div style="font-size:28px;margin-bottom:34px;opacity:.85">แอปติดตามการนอนแบบเกม มีนกฮูก Pip เป็นเพื่อน</div>
      <div class="disp" style="font-size:36px;color:#8a4a1c;margin-bottom:18px">วิธีใช้</div>
      <div class="step" id="st1"><b>1</b><img src="${icon('alarm', 148)}"><span>ตั้งเวลานอน–ตื่น</span></div>
      <div class="step" id="st2"><b>2</b><img src="${icon('candle', 148)}"><span>ผ่อนคลายก่อนนอน</span></div>
      <div class="step" id="st3"><b>3</b><img src="${icon('moon', 148)}"><span>กด “Go to sleep” วางมือถือ</span></div>
      <div class="step" id="st4"><b>4</b><img src="${icon('satchel', 148)}"><span>ตื่นมารับของขวัญจาก Pip</span></div>
    </div>
    <div class="a f-ebony" id="inPhone" style="left:850px;top:110px;width:470px;height:900px;padding:26px">
      <div class="photo" style="inset:26px">${['bed', 'breathe', 'night', 'alarm', 'gift'].map((n, i) => `<img id="sc${i}" src="${S}${n}.png" style="object-position:top">`).join('')}</div>
    </div>
    <div class="a" style="left:1390px;top:180px;display:flex;flex-direction:column;gap:20px;align-items:flex-start">
      <div class="disp sh" id="fnHead" style="font-size:44px;margin-bottom:4px">ฟังก์ชันเด่น</div>
      ${[['mic', 'ฟังการนอนด้วยไมค์', 'tab_green'], ['lantern', 'ฝึกหายใจ 4-7-8', 'tab_blue'], ['phone_off', 'บล็อกโซเชียลตอนดึก', 'tab_green'], ['alarm', 'ปลุกอัจฉริยะ', 'tab_blue'], ['satchel', 'ของขวัญทุกเช้า', 'tab_active']]
        .map(([ic, tx, f], i) => `<div class="chip f-${f}" id="fn${i}"><img src="${icon(ic, 128)}">${tx}</div>`).join('')}
    </div>
  </section>

  <section class="sc" id="s4">
    <div class="wallpaper"></div>
    <div class="a f-paper_card_gilt paper" id="caA" style="left:110px;top:190px;width:800px;height:560px;padding:50px 56px">
      <div style="font-size:26px;font-weight:600;letter-spacing:.08em;color:#8a4a1c">หลักการ · THEORY 01</div>
      <div class="disp" style="font-size:110px;line-height:1.05;margin:8px 0 10px">CBT-I</div>
      <div style="font-size:36px;line-height:1.45">การบำบัดความคิดและพฤติกรรม<br>เพื่อแก้ปัญหานอนไม่หลับ</div>
      <div style="margin-top:34px;font-size:25px;opacity:.8"><b>Trauer et al. (2015)</b> · Annals of Internal Medicine</div>
      <img class="a" id="seA" src="${u.seal}" style="right:40px;top:36px;width:150px">
    </div>
    <div class="a f-paper_card_gilt paper" id="caB" style="left:1010px;top:190px;width:800px;height:560px;padding:50px 56px">
      <div style="font-size:26px;font-weight:600;letter-spacing:.08em;color:#8a4a1c">แนวคิด · THEORY 02</div>
      <div class="disp" style="font-size:100px;line-height:1.05;margin:8px 0 10px">Gamification</div>
      <div style="font-size:36px;line-height:1.45">ใช้กลไกเกม (รางวัล ระดับ สตรีค)<br>สร้างแรงจูงใจทำซ้ำทุกคืน</div>
      <div style="margin-top:34px;font-size:25px;opacity:.8"><b>Deterding et al. (2011)</b> · MindTrek '11</div>
      <img class="a" id="seB" src="${u.seal2}" style="right:40px;top:36px;width:150px">
    </div>
    <div class="a f-ribbon_green btn" id="caRib" style="left:${W / 2 - 700}px;top:820px;width:1400px;height:120px;font-family:var(--T);font-weight:600;font-size:40px">เกี่ยวข้องอย่างไร: เปลี่ยนขั้นตอน CBT-I เป็นภารกิจในเกมทุกคืน</div>
  </section>

  <section class="sc" id="s5">
    ${[['phone_off', 'วางมือถือ<br>ก่อนนอน'], ['clock', 'เข้านอน<br>ตรงเวลา'], ['moon', 'หลับนาน<br>และลึกขึ้น'], ['heart', 'อารมณ์ดีขึ้น<br>เครียดน้อยลง']]
      .map(([ic, tx], i) => `<div class="a f-${i === 3 ? 'slot_gold_active' : 'slot_gold'} paper" id="nd${i}" style="left:${100 + i * 440}px;top:170px;width:400px;height:360px;text-align:center;padding-top:30px"><img src="${icon(ic, 300)}" style="width:150px;height:150px"><div class="disp" style="font-size:44px;line-height:1.2;margin-top:10px">${tx}</div></div>`).join('')}
    ${[0, 1, 2].map((i) => `<img class="a" id="ar${i}" src="${icon('arrow_right', 120)}" style="left:${472 + i * 440}px;top:300px;width:96px">`).join('')}
    <div class="a f-wood_dark" id="evBox" style="left:100px;top:600px;width:1720px;height:340px;padding:40px 60px;display:flex;gap:60px;align-items:center;background:url(${TEX_URL.walnut}) 0 0/420px;background-clip:padding-box">
      <div style="flex:none;width:330px;text-align:center"><div class="disp" style="font-size:180px;line-height:1;color:var(--gold)"><span id="evN">0</span></div><div style="font-size:28px">งานวิจัยแบบทดลอง (RCT)</div></div>
      <div><div style="font-family:var(--D);font-weight:700;font-size:56px;line-height:1.3">นอนดีขึ้น → ซึมเศร้า วิตกกังวล<br>และความเครียด <span style="color:var(--gold)">ลดลงได้จริง</span></div>
      <div style="font-size:26px;opacity:.8;margin-top:12px">Scott et al. (2021) · Sleep Medicine Reviews · meta-analysis</div></div>
    </div>
  </section>

  <section class="sc" id="s6">
    ${['Prevention', 'Early Detection', 'Treatment', 'Recovery', 'Long-term Support'].map((n, i) => `<div class="a btn" id="pl${i}" style="left:${[90, 420, 820, 1150, 1480][i]}px;top:150px;width:${[300, 370, 300, 300, 350][i]}px;height:104px;font-size:36px"><div class="f-button_disabled" style="position:absolute;inset:0"></div><div class="f-button_gold" id="plOn${i}" style="position:absolute;inset:0;opacity:0"></div><span style="position:relative">${n}</span></div>`).join('')}
    ${[['Prevention', 'สร้างนิสัยการนอนที่ดีทุกคืน ป้องกันความเครียดสะสม ก่อนกลายเป็นปัญหาสุขภาพจิต', 'bed', 'walnut'], ['Early Detection', 'สมุดของ Pip แสดงคะแนนการนอนรายสัปดาห์ เห็นสัญญาณเตือนได้เร็ว เมื่อการนอนเริ่มแย่ลง', 'book', 'walnut']]
      .map(([h, b, img, f], i) => `<div class="a f-${f}" id="lk${i}" style="left:${90 + i * 890}px;top:320px;width:850px;height:640px;padding:30px"><div class="paper" style="position:absolute;inset:30px;padding:40px 44px"><img src="${S}${img}.png" style="position:absolute;right:26px;top:26px;width:236px;height:528px;object-fit:cover;object-position:top;border-radius:10px;box-shadow:0 10px 30px rgba(0,0,0,.35)"><div style="width:430px"><img src="${icon('check', 120)}" style="width:84px"><div class="disp" style="font-size:56px;line-height:1.1;margin:8px 0 16px;color:#7a3a14;white-space:nowrap">${h}</div><div style="font-size:32px;line-height:1.5">${b}</div></div></div></div>`).join('')}
  </section>

  <section class="sc" id="s7">
    <div class="wallpaper"></div>
    <div class="a f-paper_card_kraft kraft" style="left:70px;top:130px;width:1220px;height:880px;padding:46px 54px">
      <div class="disp" style="font-size:52px;margin-bottom:18px">แหล่งอ้างอิง</div>
      <div class="refs">
        <p>Scott, A. J., Webb, T. L., et al. (2021). Improving sleep quality leads to better mental health: A meta-analysis of randomised controlled trials. <i>Sleep Medicine Reviews, 60</i>, 101556.</p>
        <p>Trauer, J. M., Qian, M. Y., et al. (2015). Cognitive behavioral therapy for chronic insomnia: A systematic review and meta-analysis. <i>Annals of Internal Medicine, 163</i>(3), 191–204.</p>
        <p>Deterding, S., Dixon, D., Khaled, R., &amp; Nacke, L. (2011). From game design elements to gamefulness: Defining “gamification”. <i>Proceedings of MindTrek '11</i>, 9–15.</p>
        <p>Wheaton, A. G., Jones, S. E., et al. (2018). Short sleep duration among middle school and high school students — United States, 2015. <i>MMWR, 67</i>(3), 85–90.</p>
        <p>World Health Organization. (2022). <i>World mental health report: Transforming mental health for all.</i></p>
      </div>
      <div style="font-size:17px;opacity:.75;margin-top:12px;color:#3a2414">ภาพ: “Insomnia and Social Media” (xusenru, CC0), “Sleeping students” (Love Krittaya, public domain), Wikimedia Commons · ภาพหน้าจอ ฉากเปลี่ยน ไอคอน และเสียงจากเกม Hoot Hollow (เสียง CC0)</div>
    </div>
    <img class="a" id="edBook" src="${u.book0}" style="left:1400px;top:220px;width:${(sp('book5')[2] / sh.res) * 4}px">
    <div class="a f-ribbon_red btn" id="edRib" style="left:1330px;top:740px;width:540px;height:120px;font-size:64px">ขอบคุณ</div>
  </section>

  <div class="a" id="sign" style="left:60px;top:-10px;width:470px;height:150px;z-index:5">
    <i class="rope" style="left:66px;top:0;height:46px"></i><i class="rope" style="left:386px;top:0;height:46px"></i>
    <img src="${u.sign}" style="position:absolute;left:-5px;top:36px;width:470px;height:106px">
    <div class="disp sh" style="position:absolute;left:0;right:0;top:56px;height:70px;display:flex;align-items:center;justify-content:center;gap:16px;font-size:38px"><span id="sgN" style="color:var(--gold)">01</span><span id="sgT">แนะนำตัว</span></div>
  </div>
  <div class="a f-bar_track" id="bar" style="left:90px;right:90px;bottom:34px;height:22px;z-index:5"><div class="f-bar_fill_gold" id="barF" style="position:absolute;left:0;top:0;bottom:0;width:0"></div></div>
</div>`;

  // fireflies (deterministic)
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const flies: [HTMLElement, number, number, number, number, number][] = [];
  for (let i = 0; i < 26; i++) { const d = document.createElement('i'); d.className = 'fly'; const s = 14 + rnd() * 26; d.style.width = d.style.height = s + 'px'; document.getElementById('flies')!.appendChild(d); flies.push([d, rnd() * W, rnd() * H, rnd() * 6.28, 0.3 + rnd() * 0.6, 20 + rnd() * 60]); }

  const $ = (id: string) => document.getElementById(id) as HTMLElement;
  const rise = (id: string, t: number, a: number, d = 0.6, dist = 50) => { const e = $(id); if (!e) return; const p = eo(k(t, a, d)); e.style.opacity = String(p); e.style.transform = `translateY(${(1 - p) * dist}px)`; };
  const drop = (id: string, t: number, a: number, d = 0.55, rot = 0) => { const e = $(id); const p = k(t, a, d); e.style.opacity = String(cl(p * 3)); e.style.transform = `translateY(${(1 - back(p)) * -160}px) rotate(${rot}deg)`; };
  const pop = (id: string, t: number, a: number, d = 0.45) => { const e = $(id); const p = k(t, a, d); e.style.opacity = String(cl(p * 2)); e.style.transform = `scale(${0.55 + 0.45 * back(p)})`; };

  function seek(t: number) {
    // which scene, swapped under the transitions' cover
    let cur = SCENES[0][1];
    for (const [a, id] of SCENES) if (t >= a) cur = id;
    for (const [, id] of SCENES) { $(id).style.visibility = id === cur ? 'visible' : 'hidden'; $(id).style.display = id === cur ? 'block' : 'none'; }
    // the 3D transition over it, if one is playing
    let drawn = false;
    for (const [c, kind, ci, co, o] of CUTS) {
      if (t >= c - ci && t < c + co) {
        const T = t < c ? (t - (c - ci)) / ci : 1 + (t - c) / co;
        preview3D(kind, Math.min(1.999, T), o ?? {}, t);
        drawn = true; break;
      }
    }
    if (!drawn) hide3D();
    // fireflies drift and breathe
    for (const [d, x, y, ph, sp2, r] of flies) {
      d.style.left = `${x + Math.sin(t * sp2 + ph) * r}px`; d.style.top = `${y + Math.cos(t * sp2 * 0.8 + ph) * r * 0.6 - t * 6}px`;
      d.style.opacity = String(0.25 + 0.6 * (0.5 + 0.5 * Math.sin(t * sp2 * 3 + ph)));
    }
    // the hanging sign and the magic bar
    const s = SEC.find((x) => t >= x[0] && t < x[1]) ?? SEC[SEC.length - 1];
    $('sgN').textContent = s[2]; $('sgT').textContent = s[3];
    const since = t - s[0];
    $('sign').style.transform = `translateY(${t < 2.6 ? -200 : (1 - eo(k(t, 2.7, 0.7))) * -200}px) rotate(${Math.sin(since * 7) * 4 * Math.exp(-since * 2.2) + Math.sin(t * 1.3) * 0.6}deg)`;
    $('sign').style.transformOrigin = '50% 0';
    $('bar').style.opacity = t < 2.6 ? '0' : '1';
    $('barF').style.width = `${(t / T_END) * 100}%`;

    // 01 hook
    { const ring = t > 1.9 && t < 2.6; const f = ring ? 1 + (Math.floor(t * 22) % 2) : 0;
      ($('hkClock') as HTMLImageElement).src = f === 0 ? u.alarm : f === 1 ? u.alarmR1 : u.alarmR2;
      $('hkClock').style.transform = `translateY(${(1 - eo(k(t, 0.2, 0.8))) * 80}px) rotate(${ring ? Math.sin(t * 90) * 3 : 0}deg)`;
      $('hkClock').style.opacity = String(eo(k(t, 0.2, 0.6)));
      rise('hkTime', t, 0.5); pop('hkTxt', t, 0.95, 0.5); }
    // 01 title
    { const p = k(t, 2.9, 0.8); $('tiSign').style.transform = `translateY(${(1 - back(p)) * -420}px) rotate(${Math.sin(Math.max(0, t - 3.3) * 5) * 3 * Math.exp(-Math.max(0, t - 3.3) * 1.6)}deg)`; $('tiSign').style.transformOrigin = '50% 0';
      pop('tiRib', t, 3.5, 0.5);
      for (const [id, a] of [['tiLamp', 3.7], ['tiClk0', 3.9], ['tiBook', 4.1]] as [string, number][]) { const e = $(id); const pp = k(t, a, 0.5); e.style.opacity = String(cl(pp * 3)); e.style.transform = `translateY(${(1 - back(pp)) * -260}px)`; }
      const pop2 = t > 4.8 && t < 6.6; $('tiClk3').style.opacity = pop2 ? '1' : '0'; $('tiClk3').style.transform = $('tiClk0').style.transform;
      ($('tiLamp') as HTMLImageElement).src = Math.floor(t * 3) % 7 === 0 && t > 5 ? u.lampOff : u.lamp;
      if ($('tiName')) rise('tiName', t, 4.6); }
    // 02 problem
    $('paImg').style.transform = `scale(${1.12 - 0.07 * cl((t - 8) / 5.5)})`;
    drop('paFrame', t, 8.2, 0.6, -1); rise('paCard', t, 8.7, 0.6); drop('paStat', t, 9.6, 0.5, -2);
    $('paN').textContent = String(Math.round(7 * eo(k(t, 9.8, 1.0))));
    $('pbImg').style.transform = `scale(${1.04 + 0.07 * cl((t - 13.5) / 5.5)})`;
    drop('pbFrame', t, 13.7, 0.6, 1); rise('pbCard', t, 14.1, 0.6); pop('pbStat', t, 15.3, 0.5);
    $('pbN').textContent = String(Math.round(8 * eo(k(t, 15.4, 0.9))));
    // 03 innovation
    rise('inCard', t, 19.3, 0.7, 70);
    [21.0, 22.8, 25.0, 27.6].forEach((a, i) => { rise('st' + (i + 1), t, a, 0.45, 30); const e = $('st' + (i + 1)); const on = t >= a && (i === 3 || t < [22.8, 25.0, 27.6][i]); e.style.filter = on ? 'none' : 'saturate(.4) opacity(.55)'; e.style.transform += on ? ' scale(1.03)' : ''; });
    { const p = eo(k(t, 19.6, 0.8)); $('inPhone').style.opacity = String(p); $('inPhone').style.transform = `translateY(${(1 - p) * 140}px) rotate(${(1 - p) * 5}deg)`; }
    [19.6, 22.8, 25.0, 27.6, 29.6].forEach((a, i) => { const e = $('sc' + i); const p = i === 0 ? 1 : eio(k(t, a, 0.5)); e.style.transform = `translateY(${(1 - p) * 100}%)`; e.style.zIndex = String(i); e.style.visibility = t >= a || i === 0 ? 'visible' : 'hidden'; });
    rise('fnHead', t, 25.6); for (let i = 0; i < 5; i++) { const e = $('fn' + i); const p = k(t, 26.0 + i * 0.7, 0.45); e.style.opacity = String(cl(p * 2)); e.style.transform = `translateX(${(1 - back(p)) * 260}px)`; }
    // 04 principle
    drop('caA', t, 32.5, 0.55, -1.5); drop('caB', t, 33.2, 0.55, 1.5);
    for (const [id, a] of [['seA', 33.1], ['seB', 33.8]] as [string, number][]) { const p = k(t, a, 0.18); const e = $(id); e.style.opacity = String(p > 0 ? 1 : 0); e.style.transform = `scale(${2.4 - 1.4 * eo(p)}) rotate(${-12 + 10 * p}deg)`; }
    pop('caRib', t, 34.6, 0.5);
    // 05 solves
    [38.6, 39.9, 41.2, 42.5].forEach((a, i) => pop('nd' + i, t, a, 0.5));
    [39.5, 40.8, 42.1].forEach((a, i) => { const e = $('ar' + i); const p = eo(k(t, a, 0.4)); e.style.opacity = String(p); e.style.transform = `translateX(${(1 - p) * -40}px)`; });
    { const g = cl((t - 43) / 0.5); $('nd3').style.filter = `drop-shadow(0 0 ${30 * g * (0.8 + 0.2 * Math.sin(t * 5))}px rgba(255,210,110,${0.8 * g}))`; }
    rise('evBox', t, 43.6, 0.6, 80); $('evN').textContent = String(Math.round(65 * eo(k(t, 43.8, 1.4))));
    // 06 link
    for (let i = 0; i < 5; i++) rise('pl' + i, t, 48.6 + i * 0.12, 0.45, 30);
    for (const [i, a] of [[0, 49.8], [1, 50.5]]) { const p = k(t, a, 0.3); $('plOn' + i).style.opacity = String(p); if (p > 0) $('pl' + i).style.transform = `scale(${1 + 0.12 * Math.sin(p * Math.PI)})`; }
    drop('lk0', t, 50.9, 0.6, -0.8); drop('lk1', t, 52.3, 0.6, 0.8);
    // 07 refs
    { const f = t < 57.6 ? 'book0' : t < 57.75 ? 'book2' : t < 57.9 ? 'book4' : 'book5'; ($('edBook') as HTMLImageElement).src = u[f]; }
    pop('edRib', t, 58.0, 0.5);
  }
  (window as unknown as { seek: (t: number) => void; __ready: boolean }).seek = seek;
  await document.fonts.ready;
  await Promise.all([...document.images].map((im) => im.decode().catch(() => 0)));
  // warm every transition once so no frame waits on a build
  for (const [, kind] of CUTS) { try { preview3D(kind, 0.5, {}, 0); } catch { /* */ } }
  seek(+(q.get('t') ?? 0));
  (window as unknown as { __ready: boolean }).__ready = true;
}
void boot();
