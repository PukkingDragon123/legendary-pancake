// The 1-minute storyboard video "ฝันดี" (dev-storyvideo.html): the game's own interface carrying clear infographics,
// with the game's 3D world in some places. The opening and the title are full-screen 3D; elsewhere the 3D footage
// plays small inside walnut frames, and the sections are built from the game's realistic material kit (walnut and oak
// panels, gilt paper cards, slots, brass plaques, enamel buttons, the magic bar), its hanging sign, its 3D icons and
// its type (Alegreya, Alegreya Sans; Thai in Trirong and IBM Plex Sans Thai Looped). Each section has one easy
// infographic: a gauge, a ring chart, a step flow, a feature grid, a mapping table, a cause chain, the continuum of
// care. The game's 3D transitions play at the cuts.
// The 3D frames come from dev-storyscene.html (public/_story/bg/fNNNNN.jpg, one per frame). window.seek(t) (0..60 s)
// draws a frame and resolves once the 3D under it has loaded. ?t=12 shows one moment; &name=... adds the presenter.
import { loadTextures, TEX_URL } from '../ui/real/tex.ts';
import { installRealSkin } from '../ui/real/skin.ts';
import { nineCSS } from '../ui/real/kit.ts';
import { installIconSet, iconSrc } from '../ui/chrome/iconset.ts';
import { board, hempRope } from '../ui/chrome/objects.ts';
import { preview3D, hide3D, type Kind3D } from '../ui/chrome/trans3d.ts';
import '../ui/style.css';

const q = new URLSearchParams(location.search);
const W = 1920, H = 1080, T_END = 60, FPS = 30;
const S = '/_story/';

/** the storyboard's sections: [start, end, number, title] */
const SEC: [number, number, string, string][] = [
  [0, 8, '01', 'แนะนำ'], [8, 19, '02', 'ที่มาของปัญหา'], [19, 32, '03', 'นวัตกรรม · วิธีใช้'], [32, 38, '04', 'หลักการวิจัย'],
  [38, 48, '05', 'ช่วยสุขภาพจิตอย่างไร'], [48, 57, '06', 'การเชื่อมโยง'], [57, 60, '07', 'แหล่งอ้างอิง'],
];
/** the game's own 3D transitions at the cuts: [time of the swap, kind, cover s, uncover s, opts] */
type Cut = [number, Kind3D, number, number, { x?: number; y?: number; rev?: boolean }?];
const CUTS: Cut[] = [
  [2.6, 'curtain', 0.5, 0.55],
  [8, 'page', 0.55, 0.55],
  [13.5, 'blinds', 0.5, 0.5],
  [19, 'mosaic', 0.5, 0.55],
  [32, 'blueprint', 0.6, 0.6],
  [38, 'clock', 0.55, 0.55, { x: W / 2, y: H / 2 }],
  [48, 'page', 0.5, 0.5],
  [57, 'curtain', 0.5, 0.5],
];
const SCENES: [number, string][] = [[0, 's1a'], [2.6, 's1b'], [8, 's2a'], [13.5, 's2b'], [19, 's3'], [32, 's4'], [38, 's5'], [48, 's6'], [57, 's7']];
/** sections where the 3D fills the screen (elsewhere it plays in frames, if at all) */
const FULL3D = new Set(['s1a', 's1b']);

const cl = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const eo = (x: number) => 1 - Math.pow(1 - cl(x), 3);
const k = (t: number, a: number, d = 0.6) => cl((t - a) / d);
const icon = (n: string, px = 96) => iconSrc(n, px, 1) ?? '';

const CSS = (u: Record<string, string>) => `
@font-face { font-family: 'Story Thai D'; src: url(${S}fonts/trirong-thai-600-normal.woff2) format('woff2'); font-weight: 400 600; unicode-range: U+0E01-0E5B, U+200C-200D, U+25CC; }
@font-face { font-family: 'Story Thai D'; src: url(${S}fonts/trirong-thai-700-normal.woff2) format('woff2'); font-weight: 700 900; unicode-range: U+0E01-0E5B, U+200C-200D, U+25CC; }
@font-face { font-family: 'Story Thai T'; src: url(${S}fonts/ibm-plex-sans-thai-looped-thai-400-normal.woff2) format('woff2'); font-weight: 400; unicode-range: U+0E01-0E5B, U+200C-200D, U+25CC; }
@font-face { font-family: 'Story Thai T'; src: url(${S}fonts/ibm-plex-sans-thai-looped-thai-500-normal.woff2) format('woff2'); font-weight: 500; unicode-range: U+0E01-0E5B, U+200C-200D, U+25CC; }
@font-face { font-family: 'Story Thai T'; src: url(${S}fonts/ibm-plex-sans-thai-looped-thai-600-normal.woff2) format('woff2'); font-weight: 600 900; unicode-range: U+0E01-0E5B, U+200C-200D, U+25CC; }
:root { --D: 'Hoot Display', 'Story Thai D', serif; --T: 'Hoot Text', 'Story Thai T', sans-serif; --cream: #fff4dc; --ink: #3a2414; --ink2: #6a4a30; --gold: #f2c14e; --rust: #9a3a1c; }
#v { position: relative; width: ${W}px; height: ${H}px; overflow: hidden; font-family: var(--T); color: var(--cream);
  background: radial-gradient(120% 90% at 50% 0%, #2f3c80 0%, #1b2552 45%, #10163a 100%); }
#v * { box-sizing: border-box; }
#bg3d { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: none; }
.wall { position: absolute; inset: 0; background: url(${TEX_URL.walnut}) 0 0/420px, #3a2416; }
.wall::after { content: ''; position: absolute; inset: 0; background: radial-gradient(120% 100% at 50% 40%, rgba(0,0,0,0) 50%, rgba(10,6,4,0.55) 100%); }
.a { position: absolute; }
.sc { position: absolute; inset: 0; display: none; }
.disp { font-family: var(--D); font-weight: 700; }
.sh { text-shadow: 0 2px 0 rgba(16,20,46,0.9), 0 4px 14px rgba(0,0,0,0.45); }
.paper { background: url(${TEX_URL.paper}) 0 0/420px, #f3e6c6; background-clip: padding-box; color: var(--ink); }
.kraft { background: url(${TEX_URL.kraft}) 0 0/420px, #d8b583; background-clip: padding-box; color: var(--ink); }
.btn { display: grid; place-items: center; font-family: var(--D); font-weight: 700; color: #fff; text-shadow: 0 2px 0 rgba(0,0,0,0.35); }
.rope { position: absolute; width: 8px; background: url(${u.rope}) 0 0/8px auto repeat-y; }
.kick { font-size: 26px; font-weight: 600; color: var(--rust); letter-spacing: 0.02em; }
.hd { font-family: var(--D); font-weight: 700; font-size: 52px; line-height: 1.15; color: var(--ink); }
.tx { font-size: 28px; line-height: 1.5; color: var(--ink); }
.src { font-size: 19px; color: var(--ink2); margin-top: 8px; }
.frame { position: absolute; padding: 26px; }
.frame .in { position: absolute; inset: 26px; overflow: hidden; background: #000; }
.frame img.foot { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.frame .cap { position: absolute; left: 26px; right: 26px; bottom: 26px; padding: 10px 16px; font-size: 20px; color: #f3ead6; background: linear-gradient(0deg, rgba(0,0,0,0.65), rgba(0,0,0,0)); }
.ic { display: flex; gap: 18px; align-items: center; font-size: 28px; line-height: 1.35; color: var(--ink); margin-top: 14px; }
.ic img { width: 58px; height: 58px; flex: none; }
.slot { position: absolute; text-align: center; color: var(--ink); }
.slot img { width: 92px; height: 92px; margin-top: 18px; }
.slot .n { position: absolute; left: 16px; top: 10px; font-family: var(--D); font-weight: 700; font-size: 30px; color: var(--rust); }
.slot .l { font-size: 25px; font-weight: 600; line-height: 1.3; margin: 6px 14px 0; }
.arw { position: absolute; width: 54px; height: 54px; }
.svtile { display: flex !important; justify-content: flex-start !important; white-space: nowrap; gap: 14px; align-items: center; height: 92px; padding: 0 18px; font-size: 24px; font-weight: 600; color: var(--ink); }
.svtile img { width: 56px; height: 56px; flex: none; }
.svmap { display: grid; grid-template-columns: 430px 70px 1fr; align-items: center; gap: 0; }
.svmap > div { padding: 14px 0; border-top: 1px solid rgba(58,36,20,0.18); font-size: 27px; color: var(--ink); }
.svmap .svk { font-weight: 600; }
.svmap img { width: 44px; height: 44px; }
.svdown { display: flex; gap: 14px; align-items: center; font-size: 30px; font-weight: 600; color: var(--ink); }
.svdown img { width: 54px; height: 54px; }
.refs p { margin: 0 0 12px; padding-left: 30px; text-indent: -30px; font-size: 21px; line-height: 1.42; color: #3a2414; }
.refs i { color: #7a3a14; }
`;

const NINES = ['walnut', 'oak_panel', 'ebony', 'paper_card_gilt', 'paper_card', 'paper_card_kraft', 'plaque', 'ribbon_gold', 'slot_gold', 'slot_gold_active', 'button_gold', 'button_disabled', 'bar_track', 'bar_fill_gold', 'wood_dark', 'tab_active', 'chip_oak'];

async function boot() {
  await loadTextures();
  installRealSkin();
  await installIconSet();
  const NAME = (q.get('name') ?? '').replace(/[<>&"]/g, '');
  const u: Record<string, string> = {
    rope: hempRope(),
    sign: board(470, 96, 2, 1, { hooks: [70, 400], seed: 4 }),
    title: board(820, 230, 2, 1, { brackets: true, seed: 7 }),
  };
  const st = document.createElement('style');
  st.textContent = CSS(u) + NINES.map((n) => `.f-${n}{${nineCSS(n)}}`).join('\n');
  document.head.appendChild(st);
  const foot = (id: string, x: number, y: number, w: number, h: number, cap: string, frame = 'walnut') =>
    `<div class="frame f-${frame}" id="${id}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px"><div class="in"><img class="foot" alt=""></div>${cap ? `<div class="cap">${cap}</div>` : ''}</div>`;
  const arrow = (id: string, x: number, y: number, dir = 'arrow_right') => `<img class="arw" id="${id}" src="${icon(dir, 108)}" style="left:${x}px;top:${y}px">`;
  // the ring chart: 1 of 8 segments lit
  const ring = (() => {
    const R = 120, C = 2 * Math.PI * R, seg = C / 8, gap = 6;
    return `<svg width="300" height="300" viewBox="-150 -150 300 300">${Array.from({ length: 8 }, (_, i) => `<circle r="${R}" fill="none" stroke="${i === 0 ? '#c0452a' : '#d9c7a0'}" stroke-width="44" stroke-dasharray="${seg - gap} ${C - seg + gap}" stroke-dashoffset="${-i * seg}" transform="rotate(-90)" class="rs" data-i="${i}"/>`).join('')}<text x="0" y="16" text-anchor="middle" font-family="'Hoot Display','Story Thai D',serif" font-weight="700" font-size="58" fill="#3a2414">1 ใน 8</text></svg>`;
  })();

  document.getElementById('ui')!.innerHTML = `<div id="v">
  <img id="bg3d" alt="">

  <section class="sc" id="s1a">
    <div class="a f-paper_card_gilt paper" id="a1" style="left:90px;top:760px;width:820px;padding:30px 40px">
      <div class="kick">01:00 น.</div>
      <div class="hd" style="font-size:54px;margin-top:4px">เวลานอนที่หายไปกับหน้าจอ</div>
    </div>
  </section>

  <section class="sc" id="s1b">
    <div class="a" id="tiSign" style="left:${W / 2 - 415}px;top:20px;width:830px;height:330px">
      <i class="rope" style="left:150px;top:-60px;height:110px"></i><i class="rope" style="left:672px;top:-60px;height:110px"></i>
      <img src="${u.title}" style="position:absolute;left:-5px;top:40px;width:840px;height:240px">
      <div class="disp sh" style="position:absolute;left:0;right:0;top:62px;text-align:center;font-size:168px;line-height:190px">ฝันดี</div>
    </div>
    <div class="a f-ribbon_gold btn" id="tiRib" style="left:${W / 2 - 520}px;top:318px;width:1040px;height:92px;font-family:var(--T);font-weight:600;font-size:38px;color:#3a2414;text-shadow:0 1px 0 rgba(255,240,200,.6)">นวัตกรรมเพื่อสุขภาพจิต · เกมสร้างนิสัยการนอนที่ดี</div>
    ${NAME ? `<div class="a f-plaque btn" id="tiName" style="left:${W / 2 - 330}px;top:930px;width:660px;height:72px;font-family:var(--T);font-weight:600;font-size:30px;color:#fff4dc">ผู้นำเสนอ: ${NAME}</div>` : ''}
  </section>

  <section class="sc" id="s2a">
    <div class="wall"></div>
    ${foot('fa', 80, 170, 820, 560, 'เล่นมือถือบนเตียงจนดึก')}
    <div class="a f-paper_card_gilt paper" id="pa1" style="left:960px;top:170px;width:880px;padding:40px 46px">
      <div class="kick">ปัญหาที่ต้องการแก้</div>
      <div class="hd" style="margin-top:6px">วัยรุ่นนอนไม่พอ จากการใช้หน้าจอก่อนนอน</div>
      <div class="tx" style="margin-top:12px">ส่งผลต่ออารมณ์ ความเครียด และสุขภาพจิต</div>
    </div>
    <div class="a f-paper_card paper" id="pa2" style="left:960px;top:520px;width:880px;padding:34px 46px 30px">
      <div style="display:flex;align-items:baseline;gap:22px"><div class="disp" style="font-size:118px;line-height:1;color:var(--rust)"><span id="paN">0</span>%</div><div class="tx" style="font-weight:600">ของนักเรียนมัธยมปลาย<br>นอนน้อยกว่าที่แนะนำ</div></div>
      <div class="f-bar_track" style="position:relative;height:34px;margin-top:22px"><div class="f-bar_fill_gold" id="paBar" style="position:absolute;left:0;top:0;bottom:0;width:0"></div></div>
      <div style="display:flex;justify-content:space-between;font-size:19px;color:var(--ink2);margin-top:6px"><span>0%</span><span>50%</span><span>100%</span></div>
      <div class="src">Wheaton et al. (2018), MMWR · นักเรียนในสหรัฐอเมริกา ปี 2015</div>
    </div>
  </section>

  <section class="sc" id="s2b">
    <div class="wall"></div>
    <div class="a f-paper_card_gilt paper" id="pb1" style="left:80px;top:170px;width:820px;padding:40px 46px 34px">
      <div class="kick">เห็นปัญหาได้อย่างไร</div>
      <div class="hd" style="margin-top:6px">สังเกตจากตนเองและเพื่อนร่วมชั้น</div>
      <div class="ic" id="pb1a"><img src="${icon('phone_off', 116)}"><span>ใช้โซเชียลมีเดียต่อเนื่องจนดึก</span></div>
      <div class="ic" id="pb1b"><img src="${icon('hourglass', 116)}"><span>เข้านอนช้า นอนไม่ถึง 8 ชั่วโมง</span></div>
      <div class="ic" id="pb1c"><img src="${icon('zzz', 116)}"><span>ตื่นมาอ่อนเพลีย หงุดหงิด สมาธิลดลง</span></div>
    </div>
    ${foot('fb', 960, 170, 880, 470, 'เช้าวันต่อมา: เพื่อน ๆ ที่นอนไม่พอ', 'oak_panel')}
    <div class="a f-paper_card paper" id="pb2" style="left:960px;top:680px;width:880px;height:330px;padding:24px 40px;display:flex;gap:34px;align-items:center">
      <div id="ring" style="flex:none;width:280px;height:280px">${ring.replace('width="300" height="300"', 'width="280" height="280"')}</div>
      <div><div class="hd" style="font-size:44px">1 ใน 8 คน</div><div class="tx" style="margin-top:6px">ทั่วโลกมีภาวะทางสุขภาพจิต</div><div class="src">World Health Organization (2022)</div></div>
    </div>
  </section>

  <section class="sc" id="s3">
    <div class="a f-paper_card_gilt paper" id="in1" style="left:80px;top:160px;width:1760px;height:330px;padding:28px 40px">
      <div style="display:flex;align-items:baseline;gap:26px"><div class="disp" style="font-size:72px;line-height:1">ฝันดี</div><div class="tx" style="font-weight:600">เกมติดตามการนอนบนมือถือ · วิธีใช้ 4 ขั้นตอน</div></div>
      ${[['alarm', 'ตั้งเวลานอน–ตื่น'], ['lantern', 'ผ่อนคลาย ฝึกหายใจ'], ['phone_off', 'กด Go to sleep ล็อกมือถือ'], ['stats', 'เช้า: ดูผลการนอน']]
        .map(([ic, tx], i) => `<div class="slot f-${i === 2 ? 'slot_gold_active' : 'slot_gold'}" id="sp${i}" style="left:${40 + i * 430}px;top:108px;width:350px;height:196px"><span class="n">${i + 1}</span><img src="${icon(ic, 184)}" style="width:84px;height:84px;margin-top:14px"><div class="l">${tx}</div></div>`).join('')}
      ${[0, 1, 2].map((i) => arrow('sa' + i, 40 + i * 430 + 362, 178)).join('')}
    </div>
    ${foot('fc', 80, 530, 900, 500, '<span id="fcCap">ล็อกมือถือไว้ในกล่องจนถึงเวลาตื่น</span>')}
    <div class="a f-walnut" id="in2" style="left:1020px;top:530px;width:820px;height:500px;padding:30px">
      <div class="paper" style="position:absolute;inset:30px;padding:24px 30px">
        <div class="kick" style="margin-bottom:10px">ฟังก์ชันหลัก</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px 16px">
          ${[['mic', 'ฟังการนอนด้วยไมค์'], ['alarm', 'ปลุกช่วงหลับตื้น'], ['lantern', 'ฝึกหายใจ 5 แบบ'], ['phone_off', 'บล็อกโซเชียล'], ['bell', 'เตือนเวลาเข้านอน'], ['book', 'สมุดสถิติการนอน']]
            .map(([ic, tx], i) => `<div class="svtile f-chip_oak" id="ft${i}" style="color:#fff4dc;text-shadow:0 1px 0 rgba(0,0,0,.4)"><img src="${icon(ic, 112)}">${tx}</div>`).join('')}
        </div>
      </div>
    </div>
  </section>

  <section class="sc" id="s4">
    <div class="wall"></div>
    <div class="a f-paper_card_gilt paper" id="th1" style="left:80px;top:160px;width:860px;height:300px;padding:34px 44px">
      <div class="kick">หลักการ 1</div><div class="hd">CBT-I</div>
      <div class="tx" style="margin-top:6px">การบำบัดความคิดและพฤติกรรมสำหรับปัญหานอนไม่หลับ</div>
      <div class="src">Trauer et al. (2015), Annals of Internal Medicine</div>
    </div>
    <div class="a f-paper_card_gilt paper" id="th2" style="left:980px;top:160px;width:860px;height:300px;padding:34px 44px">
      <div class="kick">หลักการ 2</div><div class="hd">Gamification</div>
      <div class="tx" style="margin-top:6px">ใช้องค์ประกอบของเกมสร้างแรงจูงใจให้ทำต่อเนื่อง</div>
      <div class="src">Deterding et al. (2011), MindTrek '11</div>
    </div>
    <div class="a f-paper_card paper" id="th3" style="left:80px;top:500px;width:1760px;height:510px;padding:30px 50px">
      <div class="kick" style="margin-bottom:8px">เกี่ยวข้องกับนวัตกรรมอย่างไร: หลักการ → ฟังก์ชันในเกม</div>
      <div class="svmap">
        ${[['ตารางนอนสม่ำเสมอ (CBT-I)', 'calendar', 'ตั้งเวลานอน–ตื่น และแจ้งเตือนทุกคืน'], ['ไม่ใช้หน้าจอบนเตียง (CBT-I)', 'phone_off', 'ล็อกมือถือ และบล็อกโซเชียลช่วงเข้านอน'], ['การผ่อนคลายก่อนนอน (CBT-I)', 'lantern', 'ฝึกหายใจ 4-7-8 และกิจวัตรก่อนนอน'], ['รางวัลและความต่อเนื่อง (Gamification)', 'star', 'ของขวัญทุกเช้า สตรีค และระดับของ Pip']]
          .map(([a, ic, b], i) => `<div class="svk" id="mp${i}a">${a}</div><div id="mp${i}i"><img src="${icon('arrow_right', 88)}"></div><div id="mp${i}b" style="display:flex;gap:14px;align-items:center"><img src="${icon(ic, 88)}">${b}</div>`).join('')}
      </div>
    </div>
  </section>

  <section class="sc" id="s5">
    ${[['phone_off', 'ล็อกมือถือ'], ['clock', 'นอนเป็นเวลา'], ['moon', 'นอนนานขึ้น'], ['heart', 'สุขภาพจิตดีขึ้น']]
      .map(([ic, tx], i) => `<div class="slot f-${i === 3 ? 'slot_gold_active' : 'slot_gold'}" id="nd${i}" style="left:${80 + i * 450}px;top:160px;width:360px;height:210px"><img src="${icon(ic, 184)}"><div class="l" style="font-family:var(--D);font-size:34px">${tx}</div></div>`).join('')}
    ${[0, 1, 2].map((i) => arrow('ar' + i, 80 + i * 450 + 378, 238)).join('')}
    ${foot('fe', 80, 420, 880, 600, 'ตื่นมาสดชื่นหลังนอนครบ')}
    <div class="a f-paper_card_gilt paper" id="ev1" style="left:1000px;top:420px;width:840px;height:300px;padding:30px 44px">
      <div class="kick">ผลต่อสุขภาพจิตเมื่อการนอนดีขึ้น</div>
      <div style="display:flex;flex-direction:column;gap:12px;margin-top:14px">
        ${['ความเครียด', 'ความวิตกกังวล', 'อาการซึมเศร้า'].map((n, i) => `<div class="svdown" id="dn${i}"><img src="${icon('arrow_down', 108)}">${n} <span style="color:var(--rust);margin-left:auto">ลดลง</span></div>`).join('')}
      </div>
    </div>
    <div class="a f-plaque" id="ev2" style="left:1000px;top:750px;width:840px;height:270px;padding:30px 44px;display:flex;gap:34px;align-items:center;color:#fff4dc">
      <div class="disp" style="font-size:130px;line-height:1"><span id="evN">0</span></div>
      <div><div style="font-size:30px;font-weight:600;line-height:1.35">งานวิจัยแบบทดลองสุ่ม (RCT) ยืนยันผล</div><div style="font-size:19px;opacity:.85;margin-top:8px">Scott et al. (2021), Sleep Medicine Reviews · meta-analysis</div></div>
    </div>
  </section>

  <section class="sc" id="s6">
    <div class="a" style="left:150px;top:268px;width:1620px;height:10px;border-radius:5px;background:rgba(255,244,220,0.25)" id="ln"></div>
    ${['Prevention', 'Early Detection', 'Treatment', 'Recovery', 'Long-term Support'].map((n, i) => `<div class="a btn" id="pl${i}" style="left:${100 + i * 350}px;top:220px;width:320px;height:104px;font-size:32px"><div class="f-button_disabled" style="position:absolute;inset:0"></div><div class="f-button_gold" id="plOn${i}" style="position:absolute;inset:0;opacity:0"></div><span style="position:relative">${n}</span></div>`).join('')}
    <div class="a disp sh" id="lnT" style="left:100px;top:150px;font-size:34px">วงจรการดูแลสุขภาพจิต · นวัตกรรมนี้อยู่ใน 2 ขั้นแรก</div>
    <div class="a f-paper_card_gilt paper" id="lk0" style="left:100px;top:380px;width:820px;height:290px;padding:30px 40px"><div style="display:flex;gap:16px;align-items:center"><img src="${icon('shield', 132)}" style="width:66px"><div class="hd" style="font-size:46px">Prevention</div></div><div class="tx" style="margin-top:12px">สร้างนิสัยการนอนที่ดีทุกคืน ป้องกันความเครียดสะสมก่อนเกิดปัญหา</div></div>
    <div class="a f-paper_card_gilt paper" id="lk1" style="left:100px;top:700px;width:820px;height:310px;padding:30px 40px"><div style="display:flex;gap:16px;align-items:center"><img src="${icon('stats', 132)}" style="width:66px"><div class="hd" style="font-size:46px">Early Detection</div></div><div class="tx" style="margin-top:12px">คะแนนและสถิติการนอนรายสัปดาห์ ช่วยให้เห็นสัญญาณเตือนได้เร็ว เมื่อการนอนเริ่มแย่ลง</div></div>
    ${foot('ff', 960, 380, 880, 630, 'นอนพอ ใจดี: Pip และเพื่อน ๆ')}
  </section>

  <section class="sc" id="s7">
    <div class="wall"></div>
    <div class="a f-paper_card_kraft kraft" style="left:80px;top:170px;width:1180px;padding:42px 52px 30px">
      <div class="disp" style="font-size:48px;margin-bottom:16px">แหล่งอ้างอิง</div>
      <div class="refs">
        <p>Scott, A. J., Webb, T. L., Martyn-St James, M., Rowse, G., &amp; Weich, S. (2021). Improving sleep quality leads to better mental health: A meta-analysis of randomised controlled trials. <i>Sleep Medicine Reviews, 60</i>, 101556.</p>
        <p>Trauer, J. M., Qian, M. Y., Doyle, J. S., Rajaratnam, S. M. W., &amp; Cunnington, D. (2015). Cognitive behavioral therapy for chronic insomnia: A systematic review and meta-analysis. <i>Annals of Internal Medicine, 163</i>(3), 191–204.</p>
        <p>Deterding, S., Dixon, D., Khaled, R., &amp; Nacke, L. (2011). From game design elements to gamefulness: Defining “gamification”. <i>Proceedings of MindTrek '11</i>, 9–15.</p>
        <p>Wheaton, A. G., Jones, S. E., Cooper, A. C., &amp; Croft, J. B. (2018). Short sleep duration among middle school and high school students — United States, 2015. <i>MMWR, 67</i>(3), 85–90.</p>
        <p>World Health Organization. (2022). <i>World mental health report: Transforming mental health for all.</i></p>
      </div>
    </div>
    ${foot('fg', 1300, 150, 540, 520, '')}
    <div class="a f-ribbon_gold btn" id="edRib" style="left:1300px;top:720px;width:540px;height:110px;font-size:64px;color:#3a2414;text-shadow:0 1px 0 rgba(255,240,200,.6)">ฝันดี</div>
    <div class="a" style="left:1300px;top:850px;width:540px;text-align:center;font-size:28px;color:#f3ead6">ขอบคุณครับ/ค่ะ</div>
  </section>

  <div class="a" id="sign" style="left:60px;top:-10px;width:470px;height:150px;z-index:5">
    <i class="rope" style="left:66px;top:0;height:46px"></i><i class="rope" style="left:396px;top:0;height:46px"></i>
    <img src="${u.sign}" style="position:absolute;left:-5px;top:36px;width:480px;height:106px">
    <div class="disp sh" style="position:absolute;left:0;right:0;top:56px;height:70px;display:flex;align-items:center;justify-content:center;gap:16px;font-size:36px"><span id="sgN" style="color:var(--gold)">01</span><span id="sgT">แนะนำ</span></div>
  </div>
  <div class="a f-bar_track" id="bar" style="left:90px;right:90px;bottom:28px;height:20px;z-index:5"><div class="f-bar_fill_gold" id="barF" style="position:absolute;left:0;top:0;bottom:0;width:0"></div></div>
</div>`;

  const $ = (id: string) => document.getElementById(id) as HTMLElement | null;
  /** a quiet entrance: fade in, settle 24 px */
  const show = (id: string, t: number, a: number, d = 0.55) => { const e = $(id); if (!e) return; const p = eo(k(t, a, d)); e.style.opacity = String(p); e.style.transform = `translateY(${(1 - p) * 24}px)`; };
  const bg = $('bg3d') as HTMLImageElement;
  const foots = [...document.querySelectorAll<HTMLImageElement>('img.foot')];

  async function seek(t: number) {
    let cur = SCENES[0][1];
    for (const [a, id] of SCENES) if (t >= a) cur = id;
    for (const [, id] of SCENES) $(id)!.style.display = id === cur ? 'block' : 'none';
    // the 3D frame: full screen in the opening and the title, in the walnut frames elsewhere
    const fi = Math.min(T_END * FPS - 1, Math.round(t * FPS));
    const src = `${S}bg/f${String(fi).padStart(5, '0')}.jpg`;
    const full = FULL3D.has(cur);
    bg.style.display = full ? 'block' : 'none';
    const want = full ? [bg] : foots.filter((im) => im.closest('section')?.id === cur);
    await Promise.all(want.map(async (im) => { if (!im.src.endsWith(src)) { im.src = src; try { await im.decode(); } catch { throw new Error('3D frame missing: ' + src); } } }));
    // the game's 3D transition, if one is playing
    let drawn = false;
    for (const [c, kind, ci, co, o] of CUTS) if (t >= c - ci && t < c + co) { preview3D(kind, Math.min(1.999, t < c ? (t - (c - ci)) / ci : 1 + (t - c) / co), o ?? {}, t); drawn = true; break; }
    if (!drawn) hide3D();
    // the hanging sign and the magic bar
    const s = SEC.find((x) => t >= x[0] && t < x[1]) ?? SEC[SEC.length - 1];
    $('sgN')!.textContent = s[2]; $('sgT')!.textContent = s[3];
    const since = t - s[0];
    $('sign')!.style.transform = `translateY(${t < 2.6 ? -200 : (1 - eo(k(t, 2.7, 0.7))) * -200}px) rotate(${Math.sin(since * 6) * 1.6 * Math.exp(-since * 2.5)}deg)`;
    $('sign')!.style.transformOrigin = '50% 0';
    $('bar')!.style.opacity = t < 2.6 ? '0' : '1';
    $('barF')!.style.width = `${(t / T_END) * 100}%`;
    $('v')!.style.filter = `brightness(${Math.min(eo(t / 0.8), 1 - cl((t - 59.3) / 0.7))})`;

    // 01
    show('a1', t, 0.6, 0.7);
    { const p = k(t, 2.9, 0.8); $('tiSign')!.style.transform = `translateY(${(1 - eo(p)) * -420}px)`; } show('tiRib', t, 3.5); show('tiName', t, 4.3);
    // 02 problem: the gauge fills to 72.7%
    show('fa', t, 8.3); show('pa1', t, 8.6); show('pa2', t, 9.4);
    { const p = eo(k(t, 9.8, 1.4)); $('paN')!.textContent = (72.7 * p).toFixed(1); $('paBar')!.style.width = `${72.7 * p}%`; }
    // 02 seen: three signs, the ring with one in eight lit
    show('pb1', t, 13.8); show('pb1a', t, 14.4); show('pb1b', t, 14.9); show('pb1c', t, 15.4); show('fb', t, 14.0); show('pb2', t, 15.6);
    document.querySelectorAll<SVGCircleElement>('#ring .rs').forEach((c) => { const i = +c.dataset.i!; c.style.opacity = String(eo(k(t, 15.9 + i * 0.07, 0.3))); });
    // 03 innovation: the four steps light in turn; the 3D shows the lock, then the night; the feature grid
    show('in1', t, 19.3);
    [20.0, 21.0, 22.0, 23.0].forEach((a, i) => { show('sp' + i, t, a, 0.45); }); [20.5, 21.5, 22.5].forEach((a, i) => show('sa' + i, t, a, 0.4));
    show('fc', t, 19.6); if ($('fcCap')) $('fcCap')!.textContent = t < 25.5 ? 'ล็อกมือถือไว้ในกล่องจนถึงเวลาตื่น' : 'ระหว่างหลับ Pip บินไปผจญภัยและเก็บของขวัญ';
    show('in2', t, 24.6); for (let i = 0; i < 6; i++) show('ft' + i, t, 25.2 + i * 0.45, 0.4);
    // 04 principles and how they map onto the game
    show('th1', t, 32.4); show('th2', t, 32.9); show('th3', t, 33.6);
    for (let i = 0; i < 4; i++) { show(`mp${i}a`, t, 34.0 + i * 0.5, 0.4); show(`mp${i}i`, t, 34.2 + i * 0.5, 0.4); show(`mp${i}b`, t, 34.3 + i * 0.5, 0.4); }
    // 05 how it helps: the chain, the morning, three measures down, the evidence
    [38.5, 39.3, 40.1, 40.9].forEach((a, i) => show('nd' + i, t, a, 0.45)); [38.9, 39.7, 40.5].forEach((a, i) => show('ar' + i, t, a, 0.4));
    show('fe', t, 41.3); show('ev1', t, 41.8); for (let i = 0; i < 3; i++) show('dn' + i, t, 42.3 + i * 0.4, 0.4);
    show('ev2', t, 43.8); $('evN')!.textContent = String(Math.round(65 * eo(k(t, 44.0, 1.2))));
    // 06 the continuum of care, the first two lit
    show('lnT', t, 48.3); show('ln', t, 48.4); for (let i = 0; i < 5; i++) show('pl' + i, t, 48.6 + i * 0.15, 0.4);
    for (const [i, a] of [[0, 49.8], [1, 50.4]]) { const p = k(t, a, 0.3); $('plOn' + i)!.style.opacity = String(p); }
    show('lk0', t, 50.9); show('lk1', t, 51.8); show('ff', t, 51.2);
    // 07
    show('fg', t, 57.6); show('edRib', t, 58.0);
  }
  (window as unknown as { seek: (t: number) => Promise<void> }).seek = seek;
  await document.fonts.ready;
  await Promise.all([...document.images].filter((im) => im.src).map((im) => im.decode().catch(() => 0)));
  for (const [, kind] of CUTS) { try { preview3D(kind, 0.5, {}, 0); } catch { /* */ } }
  await seek(+(q.get('t') ?? 0));
  (window as unknown as { __ready: boolean }).__ready = true;
}
void boot();
