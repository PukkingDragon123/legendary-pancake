// The 1-minute storyboard video "ฝันดี" (dev-storyvideo.html), built from the game's own parts. Under everything run
// full-screen 3D shots of the game's world with Pip and the other owl characters (rendered first by
// dev-storyscene.html into public/_story/bg/fNNNNN.jpg, one per frame); over them sit the game's type (Alegreya,
// Alegreya Sans; Thai falls back to Trirong and IBM Plex Sans Thai Looped), the realistic material kit (gilt paper
// cards, ribbons, brass plaques, enamel buttons, wax seals, slots), the HUD's carved sign on hemp ropes and its magic bar,
// the brass alarm clock and the 3D icons; the game's real 3D transitions play between the sections. Every frame is a
// function of the clock: window.seek(t) (0..60 s) draws it and resolves once the 3D frame under it has loaded.
// ?t=12 shows one moment; &name=... puts the presenter's name on the title card.
import { loadTextures, TEX_URL } from '../ui/real/tex.ts';
import { installRealSkin } from '../ui/real/skin.ts';
import { nineCSS, sealArt } from '../ui/real/kit.ts';
import { installIconSet, iconSrc } from '../ui/chrome/iconset.ts';
import { board, hempRope, alarmClock, alarmHands, ALARM } from '../ui/chrome/objects.ts';
import { preview3D, hide3D, type Kind3D } from '../ui/chrome/trans3d.ts';
import '../ui/style.css';

const q = new URLSearchParams(location.search);
const W = 1920, H = 1080, T_END = 60, FPS = 30;
const S = '/_story/';

// ------------------------------------------------------------------ timeline
/** the storyboard's sections: [start, end, number, title] */
const SEC: [number, number, string, string][] = [
  [0, 8, '01', 'แนะนำตัว'], [8, 19, '02', 'ที่มาของปัญหา'], [19, 32, '03', 'นวัตกรรม · วิธีใช้'], [32, 38, '04', 'หลักการวิจัย'],
  [38, 48, '05', 'ช่วยจิตใจอย่างไร'], [48, 57, '06', 'การเชื่อมโยง'], [57, 60, '07', 'แหล่งอ้างอิง'],
];
/** the 3D shots under the cut (dev-storyscene.html): [start, shot id] */
export const SHOTS: [number, string][] = [[0, 'hook'], [2.6, 'title'], [8, 'late'], [13.5, 'tired'], [19, 'lock'], [25.5, 'flight'], [32, 'asleep'], [38, 'morning'], [48, 'together'], [57, 'dawn']];
/** the cuts, each played with one of the game's own 3D transitions: [time of the swap, kind, cover s, uncover s, opts] */
type Cut = [number, Kind3D, number, number, { x?: number; y?: number; rev?: boolean }?];
const CUTS: Cut[] = [
  [0, 'stars', 0, 1.0],
  [2.6, 'curtain', 0.5, 0.55],
  [8, 'page', 0.55, 0.55],
  [13.5, 'blinds', 0.5, 0.5],
  [19, 'dream', 0.8, 0.9],
  [25.5, 'clouds', 0.6, 0.7],
  [32, 'fireflies', 0.6, 0.7, { x: W / 2, y: H / 2 }],
  [38, 'sunrise', 0.6, 0.9, { x: W / 2 }],
  [48, 'acorns', 0.7, 0.75],
  [57, 'page', 0.5, 0.5, { rev: true }],
];
/** the overlay for each stretch (swapped at the cuts, under cover) */
const SCENES: [number, string][] = [[0, 's1a'], [2.6, 's1b'], [8, 's2a'], [13.5, 's2b'], [19, 's3'], [32, 's4'], [38, 's5'], [48, 's6'], [57, 's7']];

// ------------------------------------------------------------------ easing
const cl = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const eo = (x: number) => 1 - Math.pow(1 - cl(x), 3);
const back = (x: number) => { x = cl(x); const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const k = (t: number, a: number, d = 0.6) => cl((t - a) / d);

// ------------------------------------------------------------------ assets
const icon = (n: string, px = 96) => iconSrc(n, px, 1) ?? '';
const loadImg = (src: string) => new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
/** the brass alarm clock with its hands at h:m, `k` px per unit */
function alarmAt(h: number, m: number, kk: number, ring = 0): Promise<string> {
  return loadImg(alarmClock(kk, 1, ring)).then((im) => {
    const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
    const g = c.getContext('2d')!; g.drawImage(im, 0, 0);
    alarmHands(g, c.width / ALARM.W, 1, new Date(2026, 0, 1, h, m, 8));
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
#v { position: relative; width: ${W}px; height: ${H}px; overflow: hidden; font-family: var(--T); color: var(--cream); background: #10163a; }
#v * { box-sizing: border-box; }
#bg3d { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
#vig { position: absolute; inset: 0; background: radial-gradient(130% 100% at 50% 45%, rgba(0,0,0,0) 55%, rgba(8,10,30,0.55) 100%); }
.a { position: absolute; }
.sc { position: absolute; inset: 0; display: none; }
.disp { font-family: var(--D); font-weight: 700; }
.sh { text-shadow: 0 2px 0 rgba(16,20,46,0.9), 0 4px 14px rgba(0,0,0,0.5); }
.paper { background: url(${TEX_URL.paper}) 0 0/420px, #f3e6c6; background-clip: padding-box; color: var(--ink); }
.kraft { background: url(${TEX_URL.kraft}) 0 0/420px, #d8b583; background-clip: padding-box; color: var(--ink); }
.btn { display: grid; place-items: center; font-family: var(--D); font-weight: 700; color: #fff; text-shadow: 0 2px 0 rgba(0,0,0,0.35); }
.rope { position: absolute; width: 8px; background: url(${u.rope}) 0 0/8px auto repeat-y; }
.step { display: flex; gap: 18px; align-items: center; font-size: 34px; font-weight: 500; line-height: 1.25; margin: 0 0 14px; color: var(--ink); }
.step img { width: 64px; height: 64px; flex: none; }
.step b { font-family: var(--D); color: #8a4a1c; font-size: 36px; width: 30px; text-align: center; flex: none; }
.chip { display: flex; align-items: center; gap: 14px; height: 84px; padding: 0 28px 0 16px; font-size: 30px; font-weight: 600; color: var(--cream); text-shadow: 0 2px 0 rgba(0,0,0,0.4); white-space: nowrap; }
.chip img { width: 58px; height: 58px; }
.refs p { margin: 0 0 12px; padding-left: 30px; text-indent: -30px; font-size: 21px; line-height: 1.42; color: #3a2414; font-family: 'Hoot Text', 'Story Thai T', sans-serif; }
.refs i { color: #7a3a14; }
`;

const NINES = ['walnut', 'paper_card_gilt', 'paper_card', 'paper_card_kraft', 'sticky_note', 'plaque', 'ribbon_gold', 'ribbon_red', 'ribbon_blue', 'ribbon_green', 'button_gold', 'button_disabled', 'slot_gold', 'slot_gold_active', 'tab_green', 'tab_blue', 'tab_active', 'bar_track', 'bar_fill_gold', 'wood_dark'];

async function boot() {
  await loadTextures();
  installRealSkin();
  await installIconSet();
  const NAME = (q.get('name') ?? '').replace(/[<>&"]/g, '');
  const u: Record<string, string> = {
    rope: hempRope(),
    sign: board(460, 96, 2, 1, { hooks: [70, 390], seed: 4 }),
    title: board(820, 230, 2, 1, { brackets: true, seed: 7 }),
    time: board(330, 86, 2, 1, { hooks: [50, 280], seed: 9 }),
    seal: sealArt(60, [168, 38, 44], 3, true), seal2: sealArt(60, [40, 90, 60], 5, true),
    alarm: await alarmAt(1, 0, 6), alarmR1: await alarmAt(1, 0, 6, 1), alarmR2: await alarmAt(1, 0, 6, 2),
  };
  const st = document.createElement('style');
  st.textContent = CSS(u) + NINES.map((n) => `.f-${n}{${nineCSS(n)}}`).join('\n');
  document.head.appendChild(st);

  document.getElementById('ui')!.innerHTML = `<div id="v">
  <img id="bg3d" alt="">
  <div id="vig"></div>

  <section class="sc" id="s1a">
    <div class="a" id="hkSign" style="left:${W - 420}px;top:-10px;width:340px;height:300px">
      <i class="rope" style="left:46px;top:0;height:40px"></i><i class="rope" style="left:276px;top:0;height:40px"></i>
      <img src="${u.time}" style="position:absolute;left:-5px;top:30px;width:340px;height:96px">
      <div class="disp sh" style="position:absolute;left:0;right:0;top:46px;text-align:center;font-size:44px">ตีหนึ่งแล้ว…</div>
      <img id="hkClock" src="${u.alarm}" style="position:absolute;left:90px;top:132px;width:160px">
    </div>
    <div class="a f-ribbon_red btn" id="hkTxt" style="left:${W / 2 - 520}px;top:880px;width:1040px;height:124px;font-size:60px">“อีกคลิปเดียว… แล้วจะนอน”</div>
  </section>

  <section class="sc" id="s1b">
    <div class="a" id="tiSign" style="left:${W / 2 - 415}px;top:20px;width:830px;height:330px">
      <i class="rope" style="left:150px;top:-60px;height:110px"></i><i class="rope" style="left:672px;top:-60px;height:110px"></i>
      <img src="${u.title}" style="position:absolute;left:-5px;top:40px;width:840px;height:240px">
      <div class="disp sh" style="position:absolute;left:0;right:0;top:62px;text-align:center;font-size:168px;line-height:190px">ฝันดี</div>
    </div>
    <div class="a f-ribbon_gold btn" id="tiRib" style="left:${W / 2 - 470}px;top:318px;width:940px;height:92px;font-size:42px;color:#3a2414;text-shadow:0 1px 0 rgba(255,240,200,.6)">เกมนกฮูกชวนนอน · นวัตกรรมเพื่อสุขภาพจิต</div>
    ${NAME ? `<div class="a f-plaque btn" id="tiName" style="left:${W / 2 - 330}px;top:930px;width:660px;height:72px;font-size:32px;color:#fff4dc">ผู้นำเสนอ: ${NAME}</div>` : ''}
  </section>

  <section class="sc" id="s2a">
    <div class="a f-paper_card_gilt paper" id="paCard" style="left:1250px;top:170px;width:600px;padding:40px 44px">
      <div style="font-size:30px;font-weight:600;color:#8a4a1c">ปัญหาที่อยากแก้</div>
      <div class="disp" style="font-size:62px;line-height:1.18;margin:10px 0 14px">นอนดึก นอนไม่พอ เพราะมือถือ</div>
      <div style="font-size:31px;line-height:1.45">กระทบอารมณ์ ความเครียด และสุขภาพจิต</div>
    </div>
    <div class="a f-sticky_note paper" id="paStat" style="left:1310px;top:640px;width:500px;padding:30px 36px;background:none;transform:rotate(-2deg)">
      <img class="a" src="${icon('pushpin', 80)}" style="left:200px;top:-48px;width:80px">
      <div class="disp" style="font-size:104px;line-height:1;color:#8a2a1c"><span id="paN">0</span> ใน 10</div>
      <div style="font-size:31px;font-weight:600;margin-top:8px">นักเรียน ม.ปลาย นอนไม่พอ</div>
      <div style="font-size:21px;opacity:.75;margin-top:6px">CDC · Wheaton et al., 2018</div>
    </div>
  </section>

  <section class="sc" id="s2b">
    <div class="a f-paper_card_gilt paper" id="pbCard" style="left:70px;top:170px;width:600px;padding:40px 44px">
      <div style="font-size:30px;font-weight:600;color:#8a4a1c">เห็นปัญหาได้อย่างไร</div>
      <div class="disp" style="font-size:56px;line-height:1.18;margin:10px 0 14px;white-space:nowrap">จากตัวเองและเพื่อน&nbsp;ๆ</div>
      <div style="font-size:31px;line-height:1.45">ไถโซเชียลจนดึก ตื่นมาเหนื่อย หงุดหงิด หลับในห้องเรียน</div>
    </div>
    <div class="a f-plaque btn" id="pbStat" style="left:100px;top:650px;width:540px;height:250px;display:block;padding:34px 30px;text-align:center">
      <div class="disp" style="font-size:100px;line-height:1">1 ใน <span id="pbN">0</span></div>
      <div style="font-family:var(--T);font-size:30px;font-weight:600;margin-top:8px">คนทั่วโลก มีภาวะทางสุขภาพจิต</div>
      <div style="font-family:var(--T);font-size:20px;font-weight:400;opacity:.8;margin-top:4px">World Health Organization, 2022</div>
    </div>
  </section>

  <section class="sc" id="s3">
    <div class="a f-paper_card_gilt paper" id="inCard" style="left:60px;top:150px;width:640px;padding:36px 42px 22px">
      <div style="font-size:28px;font-weight:600;color:#8a4a1c">ชื่อนวัตกรรม</div>
      <div class="disp" style="font-size:96px;line-height:1.05;margin:0 0 2px">ฝันดี</div>
      <div style="font-size:26px;margin-bottom:24px;opacity:.85">เกมติดตามการนอน มีนกฮูก Pip เป็นเพื่อน</div>
      <div class="disp" style="font-size:32px;color:#8a4a1c;margin-bottom:14px">วิธีใช้</div>
      <div class="step" id="st1"><b>1</b><img src="${icon('alarm', 128)}"><span>ตั้งเวลานอน–ตื่น</span></div>
      <div class="step" id="st2"><b>2</b><img src="${icon('candle', 128)}"><span>ผ่อนคลายก่อนนอน</span></div>
      <div class="step" id="st3"><b>3</b><img src="${icon('phone_off', 128)}"><span>เก็บมือถือเข้ากล่อง ล็อกไว้</span></div>
      <div class="step" id="st4"><b>4</b><img src="${icon('satchel', 128)}"><span>Pip บินไปผจญภัย ตื่นมารับของขวัญ</span></div>
    </div>
    <div class="a" style="left:60px;top:900px;display:flex;gap:16px">
      ${[['mic', 'ฟังการนอนด้วยไมค์', 'tab_green'], ['lantern', 'ฝึกหายใจ 4-7-8', 'tab_blue'], ['phone_off', 'บล็อกโซเชียล', 'tab_green'], ['alarm', 'ปลุกอัจฉริยะ', 'tab_blue'], ['satchel', 'ของขวัญทุกเช้า', 'tab_active']]
        .map(([ic, tx, f], i) => `<div class="chip f-${f}" id="fn${i}"><img src="${icon(ic, 116)}">${tx}</div>`).join('')}
    </div>
  </section>

  <section class="sc" id="s4">
    <div class="a f-paper_card_gilt paper" id="caA" style="left:60px;top:170px;width:560px;height:520px;padding:44px 46px">
      <div style="font-size:24px;font-weight:600;letter-spacing:.08em;color:#8a4a1c">หลักการ · THEORY 01</div>
      <div class="disp" style="font-size:100px;line-height:1.05;margin:8px 0 10px">CBT-I</div>
      <div style="font-size:32px;line-height:1.45">การบำบัดความคิดและพฤติกรรม เพื่อแก้ปัญหานอนไม่หลับ</div>
      <div style="margin-top:26px;font-size:23px;opacity:.8"><b>Trauer et al. (2015)</b><br>Annals of Internal Medicine</div>
      <img class="a" id="seA" src="${u.seal}" style="right:34px;top:30px;width:130px">
    </div>
    <div class="a f-paper_card_gilt paper" id="caB" style="left:1300px;top:170px;width:560px;height:520px;padding:44px 46px">
      <div style="font-size:24px;font-weight:600;letter-spacing:.08em;color:#8a4a1c">แนวคิด · THEORY 02</div>
      <div class="disp" style="font-size:76px;line-height:1.15;margin:8px 0 10px">Gamification</div>
      <div style="font-size:32px;line-height:1.45">ใช้กลไกเกม (รางวัล ระดับ สตรีค) สร้างแรงจูงใจทุกคืน</div>
      <div style="margin-top:26px;font-size:23px;opacity:.8"><b>Deterding et al. (2011)</b><br>MindTrek '11</div>
      <img class="a" id="seB" src="${u.seal2}" style="right:34px;top:30px;width:130px">
    </div>
    <div class="a f-ribbon_green btn" id="caRib" style="left:${W / 2 - 700}px;top:860px;width:1400px;height:116px;font-family:var(--T);font-weight:600;font-size:38px">เกี่ยวข้องอย่างไร: เปลี่ยนขั้นตอน CBT-I เป็นภารกิจในเกมทุกคืน</div>
  </section>

  <section class="sc" id="s5">
    ${[['phone_off', 'วางมือถือ'], ['clock', 'นอนตรงเวลา'], ['moon', 'หลับลึกขึ้น'], ['heart', 'อารมณ์ดีขึ้น']]
      .map(([ic, tx], i) => `<div class="a f-${i === 3 ? 'slot_gold_active' : 'slot_gold'} paper" id="nd${i}" style="left:${150 + i * 420}px;top:140px;width:360px;height:210px;text-align:center;padding-top:18px"><img src="${icon(ic, 220)}" style="width:110px;height:110px"><div class="disp" style="font-size:40px;line-height:1.2;margin-top:4px">${tx}</div></div>`).join('')}
    ${[0, 1, 2].map((i) => `<img class="a" id="ar${i}" src="${icon('arrow_right', 110)}" style="left:${508 + i * 420}px;top:210px;width:66px">`).join('')}
    <div class="a f-wood_dark" id="evBox" style="left:150px;top:800px;width:1620px;height:200px;padding:20px 50px;display:flex;gap:46px;align-items:center;background:url(${TEX_URL.walnut}) 0 0/420px;background-clip:padding-box">
      <div style="flex:none;width:260px;text-align:center"><div class="disp" style="font-size:120px;line-height:1;color:var(--gold)"><span id="evN">0</span></div><div style="font-size:22px">งานวิจัยแบบทดลอง (RCT)</div></div>
      <div><div style="font-family:var(--D);font-weight:700;font-size:46px;line-height:1.3">นอนดีขึ้น → ซึมเศร้า วิตกกังวล และความเครียด <span style="color:var(--gold)">ลดลงได้จริง</span></div>
      <div style="font-size:22px;opacity:.8;margin-top:6px">Scott et al. (2021) · Sleep Medicine Reviews · meta-analysis</div></div>
    </div>
  </section>

  <section class="sc" id="s6">
    ${['Prevention', 'Early Detection', 'Treatment', 'Recovery', 'Long-term Support'].map((n, i) => `<div class="a btn" id="pl${i}" style="left:${[90, 420, 820, 1150, 1480][i]}px;top:140px;width:${[300, 370, 300, 300, 350][i]}px;height:100px;font-size:34px"><div class="f-button_disabled" style="position:absolute;inset:0"></div><div class="f-button_gold" id="plOn${i}" style="position:absolute;inset:0;opacity:0"></div><span style="position:relative">${n}</span></div>`).join('')}
    ${[['Prevention', 'สร้างนิสัยการนอนที่ดีทุกคืน ป้องกันความเครียดสะสมก่อนเกิดปัญหา', 'shield'], ['Early Detection', 'สมุดของ Pip แสดงคะแนนการนอนรายสัปดาห์ เห็นสัญญาณเตือนได้เร็ว', 'stats']]
      .map(([h, b, ic], i) => `<div class="a f-paper_card_gilt paper" id="lk${i}" style="left:${i ? 1300 : 60}px;top:600px;width:560px;padding:30px 36px"><div style="display:flex;align-items:center;gap:14px"><img src="${icon(ic, 140)}" style="width:76px"><div class="disp" style="font-size:48px;line-height:1.1;color:#7a3a14;white-space:nowrap">${h}</div><img src="${icon('check', 100)}" style="width:52px;margin-left:auto"></div><div style="font-size:29px;line-height:1.45;margin-top:12px">${b}</div></div>`).join('')}
  </section>

  <section class="sc" id="s7">
    <div class="a f-paper_card_kraft kraft" style="left:60px;top:130px;width:1160px;height:880px;padding:44px 52px">
      <div class="disp" style="font-size:50px;margin-bottom:16px">แหล่งอ้างอิง</div>
      <div class="refs">
        <p>Scott, A. J., Webb, T. L., et al. (2021). Improving sleep quality leads to better mental health: A meta-analysis of randomised controlled trials. <i>Sleep Medicine Reviews, 60</i>, 101556.</p>
        <p>Trauer, J. M., Qian, M. Y., et al. (2015). Cognitive behavioral therapy for chronic insomnia: A systematic review and meta-analysis. <i>Annals of Internal Medicine, 163</i>(3), 191–204.</p>
        <p>Deterding, S., Dixon, D., Khaled, R., &amp; Nacke, L. (2011). From game design elements to gamefulness: Defining “gamification”. <i>Proceedings of MindTrek '11</i>, 9–15.</p>
        <p>Wheaton, A. G., Jones, S. E., et al. (2018). Short sleep duration among middle school and high school students — United States, 2015. <i>MMWR, 67</i>(3), 85–90.</p>
        <p>World Health Organization. (2022). <i>World mental health report: Transforming mental health for all.</i></p>
      </div>
      <div style="font-size:17px;opacity:.75;margin-top:10px;color:#3a2414">ฉาก 3D ตัวละครนกฮูก ฉากเปลี่ยน ไอคอน และเสียงจากเกม (เสียง CC0 / สาธารณสมบัติ)</div>
    </div>
    <div class="a f-ribbon_red btn" id="edRib" style="left:1330px;top:820px;width:540px;height:124px;font-size:74px">ฝันดี</div>
  </section>

  <div class="a" id="sign" style="left:60px;top:-10px;width:470px;height:150px;z-index:5">
    <i class="rope" style="left:66px;top:0;height:46px"></i><i class="rope" style="left:386px;top:0;height:46px"></i>
    <img src="${u.sign}" style="position:absolute;left:-5px;top:36px;width:470px;height:106px">
    <div class="disp sh" style="position:absolute;left:0;right:0;top:56px;height:70px;display:flex;align-items:center;justify-content:center;gap:16px;font-size:38px"><span id="sgN" style="color:var(--gold)">01</span><span id="sgT">แนะนำตัว</span></div>
  </div>
  <div class="a f-bar_track" id="bar" style="left:90px;right:90px;bottom:34px;height:22px;z-index:5"><div class="f-bar_fill_gold" id="barF" style="position:absolute;left:0;top:0;bottom:0;width:0"></div></div>
</div>`;

  const $ = (id: string) => document.getElementById(id) as HTMLElement;
  const rise = (id: string, t: number, a: number, d = 0.6, dist = 50) => { const e = $(id); if (!e) return; const p = eo(k(t, a, d)); e.style.opacity = String(p); e.style.transform = `translateY(${(1 - p) * dist}px)`; };
  const drop = (id: string, t: number, a: number, d = 0.55, rot = 0) => { const e = $(id); const p = k(t, a, d); e.style.opacity = String(cl(p * 3)); e.style.transform = `translateY(${(1 - back(p)) * -160}px) rotate(${rot}deg)`; };
  const pop = (id: string, t: number, a: number, d = 0.45) => { const e = $(id); const p = k(t, a, d); e.style.opacity = String(cl(p * 2)); e.style.transform = `scale(${0.55 + 0.45 * back(p)})`; };
  const bg = $('bg3d') as HTMLImageElement;

  async function seek(t: number) {
    // the 3D frame under it all (rendered by dev-storyscene.html)
    const fi = Math.min(T_END * FPS - 1, Math.round(t * FPS));
    const src = `${S}bg/f${String(fi).padStart(5, '0')}.jpg`;
    if (!bg.src.endsWith(src)) { bg.src = src; try { await bg.decode(); } catch { /* not rendered yet */ } }
    // which overlay, swapped under the transitions' cover
    let cur = SCENES[0][1];
    for (const [a, id] of SCENES) if (t >= a) cur = id;
    for (const [, id] of SCENES) $(id).style.display = id === cur ? 'block' : 'none';
    // the 3D transition over it, if one is playing
    let drawn = false;
    for (const [c, kind, ci, co, o] of CUTS) {
      if (t >= c - ci && t < c + co) { const T = t < c ? (t - (c - ci)) / ci : 1 + (t - c) / co; preview3D(kind, Math.min(1.999, T), o ?? {}, t); drawn = true; break; }
    }
    if (!drawn) hide3D();
    // the hanging sign and the magic bar
    const s = SEC.find((x) => t >= x[0] && t < x[1]) ?? SEC[SEC.length - 1];
    $('sgN').textContent = s[2]; $('sgT').textContent = s[3];
    const since = t - s[0];
    $('sign').style.transform = `translateY(${t < 2.6 ? -200 : (1 - eo(k(t, 2.7, 0.7))) * -200}px) rotate(${Math.sin(since * 7) * 4 * Math.exp(-since * 2.2) + Math.sin(t * 1.3) * 0.6}deg)`;
    $('sign').style.transformOrigin = '50% 0';
    $('bar').style.opacity = t < 2.6 ? '0' : '1';
    $('barF').style.width = `${(t / T_END) * 100}%`;

    // 01 hook
    { const ring = t > 1.8 && t < 2.6; const f = ring ? 1 + (Math.floor(t * 22) % 2) : 0;
      ($('hkClock') as HTMLImageElement).src = f === 0 ? u.alarm : f === 1 ? u.alarmR1 : u.alarmR2;
      $('hkClock').style.transform = `rotate(${ring ? Math.sin(t * 90) * 4 : 0}deg)`;
      const p = k(t, 0.4, 0.7); $('hkSign').style.transform = `translateY(${(1 - back(p)) * -320}px) rotate(${Math.sin(Math.max(0, t - 0.9) * 6) * 3 * Math.exp(-Math.max(0, t - 0.9) * 2)}deg)`; $('hkSign').style.transformOrigin = '50% 0';
      pop('hkTxt', t, 1.0, 0.5); }
    // 01 title
    { const p = k(t, 2.9, 0.8); $('tiSign').style.transform = `translateY(${(1 - back(p)) * -420}px) rotate(${Math.sin(Math.max(0, t - 3.3) * 5) * 3 * Math.exp(-Math.max(0, t - 3.3) * 1.6)}deg)`; $('tiSign').style.transformOrigin = '50% 0';
      pop('tiRib', t, 3.5, 0.5);
      if ($('tiName')) rise('tiName', t, 4.4); }
    // 02 problem
    rise('paCard', t, 8.6, 0.6); drop('paStat', t, 9.6, 0.5, -2);
    $('paN').textContent = String(Math.round(7 * eo(k(t, 9.8, 1.0))));
    rise('pbCard', t, 14.0, 0.6); pop('pbStat', t, 15.3, 0.5);
    $('pbN').textContent = String(Math.round(8 * eo(k(t, 15.4, 0.9))));
    // 03 the innovation: the steps light up as the 3D shows them
    rise('inCard', t, 19.4, 0.7, 70);
    [20.6, 21.6, 22.6, 26.0].forEach((a, i) => { rise('st' + (i + 1), t, a, 0.45, 30); const e = $('st' + (i + 1)); const on = t >= a && (i === 3 || t < [21.6, 22.6, 26.0][i]); e.style.filter = on ? 'none' : 'saturate(.4) opacity(.6)'; });
    for (let i = 0; i < 5; i++) { const e = $('fn' + i); const p = k(t, 27.0 + i * 0.6, 0.45); e.style.opacity = String(cl(p * 2)); e.style.transform = `translateY(${(1 - back(p)) * 140}px)`; }
    // 04 principle
    drop('caA', t, 32.6, 0.55, -1.5); drop('caB', t, 33.3, 0.55, 1.5);
    for (const [id, a] of [['seA', 33.2], ['seB', 33.9]] as [string, number][]) { const p = k(t, a, 0.18); const e = $(id); e.style.opacity = String(p > 0 ? 1 : 0); e.style.transform = `scale(${2.4 - 1.4 * eo(p)}) rotate(${-12 + 10 * p}deg)`; }
    pop('caRib', t, 34.8, 0.5);
    // 05 solves
    [39.0, 40.2, 41.4, 42.6].forEach((a, i) => pop('nd' + i, t, a, 0.5));
    [39.8, 41.0, 42.2].forEach((a, i) => { const e = $('ar' + i); const p = eo(k(t, a, 0.4)); e.style.opacity = String(p); e.style.transform = `translateX(${(1 - p) * -40}px)`; });
    { const g = cl((t - 43) / 0.5); $('nd3').style.filter = `drop-shadow(0 0 ${30 * g * (0.8 + 0.2 * Math.sin(t * 5))}px rgba(255,210,110,${0.8 * g}))`; }
    rise('evBox', t, 43.6, 0.6, 80); $('evN').textContent = String(Math.round(65 * eo(k(t, 43.8, 1.4))));
    // 06 link
    for (let i = 0; i < 5; i++) rise('pl' + i, t, 48.6 + i * 0.12, 0.45, 30);
    for (const [i, a] of [[0, 49.8], [1, 50.5]]) { const p = k(t, a, 0.3); $('plOn' + i).style.opacity = String(p); $('pl' + i).style.transform = p > 0 ? `scale(${1 + 0.12 * Math.sin(p * Math.PI)})` : ''; }
    drop('lk0', t, 50.9, 0.6, -0.8); drop('lk1', t, 52.3, 0.6, 0.8);
    // 07 refs
    pop('edRib', t, 58.0, 0.5);
  }
  (window as unknown as { seek: (t: number) => Promise<void> }).seek = seek;
  await document.fonts.ready;
  await Promise.all([...document.images].filter((im) => im.src).map((im) => im.decode().catch(() => 0)));
  // warm every transition once so no frame waits on a build
  for (const [, kind] of CUTS) { try { preview3D(kind, 0.5, {}, 0); } catch { /* */ } }
  await seek(+(q.get('t') ?? 0));
  (window as unknown as { __ready: boolean }).__ready = true;
}
void boot();
