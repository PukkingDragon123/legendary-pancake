// The 1-minute storyboard video "ฝันดี" (dev-storyvideo.html): a plain, factual presentation over the game's own 3D
// footage. Under everything run full-screen shots of the game's world (rendered first by dev-storyscene.html into
// public/_story/bg/fNNNNN.jpg, one per frame); over them a dark gradient on the left carries the text in the game's
// type (Alegreya, Alegreya Sans; Thai in Trirong and IBM Plex Sans Thai Looped), with exact figures and their sources.
// Motion is quiet: fades, short dips to dark between sections, and the game's own page turn and curtain at two cuts.
// window.seek(t) (0..60 s) draws a frame and resolves once the 3D frame under it has loaded. ?t=12 shows one moment;
// &name=... puts the presenter's name on the title.
import { iconSrc, installIconSet } from '../ui/chrome/iconset.ts';
import { preview3D, hide3D, type Kind3D } from '../ui/chrome/trans3d.ts';
import '../ui/style.css';

const q = new URLSearchParams(location.search);
const W = 1920, H = 1080, T_END = 60, FPS = 30;
const S = '/_story/';

/** the storyboard's sections: [start, end, number, title] */
const SEC: [number, number, string, string][] = [
  [0, 8, '01', 'แนะนำ'], [8, 19, '02', 'ที่มาและความสำคัญของปัญหา'], [19, 32, '03', 'นวัตกรรม วิธีใช้ และฟังก์ชัน'], [32, 38, '04', 'หลักการวิจัยที่เกี่ยวข้อง'],
  [38, 48, '05', 'ช่วยสุขภาพจิตได้อย่างไร'], [48, 57, '06', 'การเชื่อมโยงกับการดูแลสุขภาพจิต'], [57, 60, '07', 'แหล่งอ้างอิง'],
];
/** the game's own 3D transitions, kept for two cuts only: [time of the swap, kind, cover s, uncover s] */
const CUTS: [number, Kind3D, number, number][] = [[2.6, 'curtain', 0.5, 0.55], [57, 'page', 0.5, 0.5]];
/** short dips to dark at the other cuts */
const DIPS = [8, 13.5, 19, 25.5, 32, 38, 48];
const SCENES: [number, string][] = [[0, 's1a'], [2.6, 's1b'], [8, 's2a'], [13.5, 's2b'], [19, 's3'], [32, 's4'], [38, 's5'], [48, 's6'], [57, 's7']];

const cl = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const eo = (x: number) => 1 - Math.pow(1 - cl(x), 3);
const k = (t: number, a: number, d = 0.6) => cl((t - a) / d);
const icon = (n: string, px = 96) => iconSrc(n, px, 1) ?? '';

const CSS = `
@font-face { font-family: 'Story Thai D'; src: url(${S}fonts/trirong-thai-600-normal.woff2) format('woff2'); font-weight: 400 600; unicode-range: U+0E01-0E5B, U+200C-200D, U+25CC; }
@font-face { font-family: 'Story Thai D'; src: url(${S}fonts/trirong-thai-700-normal.woff2) format('woff2'); font-weight: 700 900; unicode-range: U+0E01-0E5B, U+200C-200D, U+25CC; }
@font-face { font-family: 'Story Thai T'; src: url(${S}fonts/ibm-plex-sans-thai-looped-thai-400-normal.woff2) format('woff2'); font-weight: 400; unicode-range: U+0E01-0E5B, U+200C-200D, U+25CC; }
@font-face { font-family: 'Story Thai T'; src: url(${S}fonts/ibm-plex-sans-thai-looped-thai-500-normal.woff2) format('woff2'); font-weight: 500; unicode-range: U+0E01-0E5B, U+200C-200D, U+25CC; }
@font-face { font-family: 'Story Thai T'; src: url(${S}fonts/ibm-plex-sans-thai-looped-thai-600-normal.woff2) format('woff2'); font-weight: 600 900; unicode-range: U+0E01-0E5B, U+200C-200D, U+25CC; }
:root { --D: 'Hoot Display', 'Story Thai D', serif; --T: 'Hoot Text', 'Story Thai T', sans-serif; --ink: #f1ece2; --mute: #b9b3a6; --acc: #d9b26a; --line: rgba(241,236,226,0.22); }
#v { position: relative; width: ${W}px; height: ${H}px; overflow: hidden; font-family: var(--T); color: var(--ink); background: #0b0d16; }
#v * { box-sizing: border-box; }
#bg3d { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
#shade { position: absolute; inset: 0; background: linear-gradient(90deg, rgba(9,10,18,0.92) 0%, rgba(9,10,18,0.84) 34%, rgba(9,10,18,0.35) 58%, rgba(9,10,18,0.05) 75%); }
#shadeB { position: absolute; left: 0; right: 0; bottom: 0; height: 260px; background: linear-gradient(0deg, rgba(9,10,18,0.75), rgba(9,10,18,0)); }
#dip { position: absolute; inset: 0; background: #07080e; opacity: 0; }
.a { position: absolute; }
.sc { position: absolute; inset: 0; display: none; }
.col { position: absolute; left: 120px; top: 190px; width: 780px; }
.kick { font-size: 26px; font-weight: 600; color: var(--acc); letter-spacing: 0.04em; }
.h { font-family: var(--D); font-weight: 700; font-size: 64px; line-height: 1.2; margin: 14px 0 0; }
.p { font-size: 31px; line-height: 1.6; color: #dcd6ca; margin-top: 18px; }
.rule { height: 2px; background: var(--acc); width: 72px; margin-top: 26px; }
.num { font-family: var(--D); font-weight: 700; font-size: 128px; line-height: 1; color: var(--ink); }
.src { font-size: 21px; color: var(--mute); margin-top: 10px; }
.li { display: flex; gap: 22px; align-items: baseline; font-size: 31px; line-height: 1.45; margin-top: 16px; color: #e4dfd4; }
.li b { font-family: var(--D); font-weight: 700; color: var(--acc); font-size: 30px; width: 34px; flex: none; }
.feat { display: grid; grid-template-columns: 1fr 1fr; gap: 14px 34px; margin-top: 20px; }
.feat div { display: flex; gap: 14px; align-items: center; font-size: 26px; color: #dcd6ca; }
.feat img { width: 40px; height: 40px; opacity: 0.95; }
.term { display: grid; grid-template-columns: 330px 1fr; gap: 24px; align-items: baseline; padding: 14px 0; border-top: 1px solid var(--line); font-size: 27px; }
.term .t { font-family: var(--D); font-weight: 700; font-size: 34px; }
.refs p { margin: 0 0 14px; padding-left: 28px; text-indent: -28px; font-size: 21px; line-height: 1.5; color: #d8d2c6; }
.refs i { color: var(--ink); }
`;

async function boot() {
  await installIconSet();
  const NAME = (q.get('name') ?? '').replace(/[<>&"]/g, '');
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  document.getElementById('ui')!.innerHTML = `<div id="v">
  <img id="bg3d" alt="">
  <div id="shade"></div><div id="shadeB"></div>

  <section class="sc" id="s1a">
    <div class="col" style="top:640px">
      <div class="kick" id="a1">01:00 น.</div>
      <div class="h" id="a2" style="font-size:58px">เวลานอนที่หายไปกับหน้าจอ</div>
    </div>
  </section>

  <section class="sc" id="s1b">
    <div class="col" style="top:330px">
      <div class="kick" id="b1">นวัตกรรมเพื่อสุขภาพจิต</div>
      <div class="h" id="b2" style="font-size:150px;line-height:1.1;margin-top:6px">ฝันดี</div>
      <div class="p" id="b3" style="font-size:34px">เกมที่ช่วยวัยรุ่นสร้างนิสัยการนอนที่ดี<br>ผ่านการติดตามการนอนและกิจวัตรก่อนนอน</div>
      ${NAME ? `<div class="p" id="b4" style="font-size:26px;color:var(--mute);margin-top:34px">ผู้นำเสนอ · ${NAME}</div>` : ''}
    </div>
  </section>

  <section class="sc" id="s2a">
    <div class="col">
      <div class="kick" id="c1">ปัญหาที่ต้องการแก้</div>
      <div class="h" id="c2">วัยรุ่นนอนไม่พอ<br>จากการใช้หน้าจอก่อนนอน</div>
      <div class="rule" id="c3"></div>
      <div id="c4" style="margin-top:34px"><div class="num">72.7%</div>
        <div class="p" style="margin-top:10px">ของนักเรียนมัธยมปลายนอนน้อยกว่าที่แนะนำในคืนวันเรียน</div>
        <div class="src">Wheaton et al. (2018), MMWR · ข้อมูลนักเรียนในสหรัฐอเมริกา ปี 2015</div></div>
    </div>
  </section>

  <section class="sc" id="s2b">
    <div class="col">
      <div class="kick" id="d1">เห็นปัญหาได้อย่างไร</div>
      <div class="h" id="d2">สังเกตจากตนเองและเพื่อนร่วมชั้น</div>
      <div id="d3" style="margin-top:12px">
        <div class="li"><b>—</b><span>ใช้โซเชียลมีเดียต่อเนื่องจนดึก</span></div>
        <div class="li"><b>—</b><span>ตื่นมาอ่อนเพลีย หงุดหงิด สมาธิลดลง</span></div>
        <div class="li"><b>—</b><span>เกิดซ้ำจนกลายเป็นนิสัย</span></div>
      </div>
      <div id="d4" style="margin-top:40px"><div class="num" style="font-size:96px">1 ใน 8</div>
        <div class="p" style="margin-top:10px">ของประชากรโลกมีภาวะทางสุขภาพจิต</div>
        <div class="src">World Health Organization (2022)</div></div>
    </div>
  </section>

  <section class="sc" id="s3">
    <div class="col" style="top:170px">
      <div class="kick" id="e1">ชื่อนวัตกรรม</div>
      <div class="h" id="e2" style="font-size:84px">ฝันดี</div>
      <div class="p" id="e3" style="margin-top:6px;font-size:28px">เกมติดตามการนอนบนมือถือ มีนกฮูกชื่อ Pip เป็นตัวละครหลัก</div>
      <div id="e4" style="margin-top:22px">
        <div class="kick" style="font-size:24px">วิธีใช้</div>
        <div class="li" id="s1"><b>1</b><span>ตั้งเวลาเข้านอนและเวลาตื่น</span></div>
        <div class="li" id="s2"><b>2</b><span>ทำกิจกรรมผ่อนคลายก่อนนอน</span></div>
        <div class="li" id="s3x"><b>3</b><span>กด Go to sleep แล้วล็อกมือถือไว้จนถึงเวลาตื่น</span></div>
        <div class="li" id="s4x"><b>4</b><span>ตอนเช้าดูผลการนอนและรับรางวัลในเกม</span></div>
      </div>
      <div id="e5" style="margin-top:30px">
        <div class="kick" style="font-size:24px">ฟังก์ชัน</div>
        <div class="feat">
          ${[['mic', 'ติดตามการนอนด้วยไมโครโฟน'], ['alarm', 'นาฬิกาปลุกช่วงหลับตื้น'], ['lantern', 'ฝึกหายใจ 5 รูปแบบ'], ['phone_off', 'บล็อกโซเชียลช่วงเข้านอน'], ['bell', 'แจ้งเตือนเวลาเข้านอน'], ['book', 'สมุดสถิติการนอน']]
            .map(([ic, tx]) => `<div><img src="${icon(ic, 80)}">${tx}</div>`).join('')}
        </div>
      </div>
    </div>
  </section>

  <section class="sc" id="s4">
    <div class="col">
      <div class="kick" id="f1">หลักการ / ทฤษฎีที่ใช้</div>
      <div id="f2" style="margin-top:20px">
        <div class="h" style="font-size:54px">CBT-I</div>
        <div class="p" style="margin-top:8px">การบำบัดความคิดและพฤติกรรมสำหรับปัญหานอนไม่หลับ: ตารางนอนสม่ำเสมอ สุขอนามัยการนอน และการผ่อนคลาย</div>
        <div class="src">Trauer et al. (2015), Annals of Internal Medicine</div>
      </div>
      <div id="f3" style="margin-top:34px">
        <div class="h" style="font-size:54px">Gamification</div>
        <div class="p" style="margin-top:8px">การใช้องค์ประกอบของเกม เช่น รางวัล ระดับ และความต่อเนื่อง เพื่อสร้างแรงจูงใจ</div>
        <div class="src">Deterding et al. (2011), MindTrek '11</div>
      </div>
      <div class="p" id="f4" style="margin-top:34px;color:var(--ink)"><span style="color:var(--acc)">ความเกี่ยวข้อง:</span> นำขั้นตอนของ CBT-I มาเป็นกิจกรรมประจำคืนในเกม</div>
    </div>
  </section>

  <section class="sc" id="s5">
    <div class="col">
      <div class="kick" id="g1">นวัตกรรมนี้ช่วยได้อย่างไร</div>
      <div class="h" id="g2">นอนเป็นเวลา → นอนได้นานขึ้น → สุขภาพจิตดีขึ้น</div>
      <div id="g3" style="margin-top:18px">
        <div class="li"><b>1</b><span>ลดการใช้มือถือก่อนนอนด้วยการล็อกเครื่อง</span></div>
        <div class="li"><b>2</b><span>สร้างเวลาเข้านอนที่สม่ำเสมอด้วยกิจวัตรและการแจ้งเตือน</span></div>
        <div class="li"><b>3</b><span>การนอนที่ดีขึ้นช่วยลดความเครียด ความวิตกกังวล และอาการซึมเศร้า</span></div>
      </div>
      <div class="rule" id="g4"></div>
      <div id="g5" style="margin-top:28px"><div class="num" style="font-size:96px">65</div>
        <div class="p" style="margin-top:8px">งานวิจัยแบบทดลองสุ่ม (RCT) พบว่าการปรับปรุงการนอนช่วยให้สุขภาพจิตดีขึ้น</div>
        <div class="src">Scott et al. (2021), Sleep Medicine Reviews · meta-analysis</div></div>
    </div>
  </section>

  <section class="sc" id="s6">
    <div class="col" style="width:900px">
      <div class="kick" id="h1">เชื่อมโยงกับการดูแลสุขภาพจิต</div>
      <div class="h" id="h2" style="margin-bottom:24px">Prevention และ Early Detection</div>
      ${[['Prevention', 'สร้างนิสัยการนอนที่ดีตั้งแต่ก่อนเกิดปัญหา ลดความเครียดสะสม', true], ['Early Detection', 'คะแนนและสถิติการนอนรายสัปดาห์ช่วยให้เห็นสัญญาณเตือนได้เร็ว', true], ['Treatment', '', false], ['Recovery', '', false], ['Long-term Support', '', false]]
        .map(([n, d, on], i) => `<div class="term" id="tm${i}" style="${on ? '' : 'opacity:.35'}"><span class="t" style="color:${on ? 'var(--acc)' : 'var(--ink)'}">${n}</span><span style="color:#dcd6ca;line-height:1.45">${d}</span></div>`).join('')}
    </div>
  </section>

  <section class="sc" id="s7">
    <div class="col" style="width:1180px;top:170px">
      <div class="kick">แหล่งอ้างอิง</div>
      <div class="refs" style="margin-top:22px">
        <p>Scott, A. J., Webb, T. L., Martyn-St James, M., Rowse, G., &amp; Weich, S. (2021). Improving sleep quality leads to better mental health: A meta-analysis of randomised controlled trials. <i>Sleep Medicine Reviews, 60</i>, 101556.</p>
        <p>Trauer, J. M., Qian, M. Y., Doyle, J. S., Rajaratnam, S. M. W., &amp; Cunnington, D. (2015). Cognitive behavioral therapy for chronic insomnia: A systematic review and meta-analysis. <i>Annals of Internal Medicine, 163</i>(3), 191–204.</p>
        <p>Deterding, S., Dixon, D., Khaled, R., &amp; Nacke, L. (2011). From game design elements to gamefulness: Defining “gamification”. <i>Proceedings of MindTrek '11</i>, 9–15.</p>
        <p>Wheaton, A. G., Jones, S. E., Cooper, A. C., &amp; Croft, J. B. (2018). Short sleep duration among middle school and high school students — United States, 2015. <i>MMWR, 67</i>(3), 85–90.</p>
        <p>World Health Organization. (2022). <i>World mental health report: Transforming mental health for all.</i></p>
      </div>
    </div>
  </section>

  <div class="a" id="tag" style="left:120px;top:84px;display:flex;gap:18px;align-items:center;font-size:23px;color:var(--mute);letter-spacing:.04em"><span id="tgN" style="color:var(--acc);font-weight:600">01</span><span style="width:40px;height:1px;background:var(--line)"></span><span id="tgT"></span></div>
  <div class="a" id="mark" style="right:110px;top:76px;font-family:var(--D);font-weight:700;font-size:34px;color:var(--ink);opacity:.9">ฝันดี</div>
  <div class="a" style="left:120px;right:110px;bottom:58px;height:2px;background:var(--line)"><div id="prog" style="height:2px;background:var(--acc);width:0"></div></div>
  <div id="dip"></div>
</div>`;

  const $ = (id: string) => document.getElementById(id) as HTMLElement | null;
  /** a quiet entrance: fade in and settle 14 px */
  const show = (id: string, t: number, a: number, d = 0.7) => { const e = $(id); if (!e) return; const p = eo(k(t, a, d)); e.style.opacity = String(p); e.style.transform = `translateY(${(1 - p) * 14}px)`; };
  const bg = $('bg3d') as HTMLImageElement;

  async function seek(t: number) {
    const fi = Math.min(T_END * FPS - 1, Math.round(t * FPS));
    const src = `${S}bg/f${String(fi).padStart(5, '0')}.jpg`;
    if (!bg.src.endsWith(src)) { bg.src = src; try { await bg.decode(); } catch { /* not rendered yet */ } }
    let cur = SCENES[0][1];
    for (const [a, id] of SCENES) if (t >= a) cur = id;
    for (const [, id] of SCENES) $(id)!.style.display = id === cur ? 'block' : 'none';
    // a deeper shade where the text column is long or the footage behind it is busy
    const deep = cur === 's3' || cur === 's5' || cur === 's6' || cur === 's7';
    $('shade')!.style.background = deep ? 'linear-gradient(90deg, rgba(9,10,18,0.95) 0%, rgba(9,10,18,0.9) 44%, rgba(9,10,18,0.5) 62%, rgba(9,10,18,0.08) 80%)' : '';
    let drawn = false;
    for (const [c, kind, ci, co] of CUTS) if (t >= c - ci && t < c + co) { preview3D(kind, Math.min(1.999, t < c ? (t - (c - ci)) / ci : 1 + (t - c) / co), {}, t); drawn = true; }
    if (!drawn) hide3D();
    // dips to dark at the other cuts (0.25 s down, 0.35 s up), and a fade in from black and out at the end
    let dip = Math.max(1 - cl(t / 0.8), cl((t - 59.2) / 0.8));
    for (const c of DIPS) dip = Math.max(dip, t < c ? cl(1 - (c - t) / 0.25) : cl(1 - (t - c) / 0.35));
    $('dip')!.style.opacity = String(dip);
    // section label, wordmark and progress
    const s = SEC.find((x) => t >= x[0] && t < x[1]) ?? SEC[SEC.length - 1];
    $('tgN')!.textContent = s[2]; $('tgT')!.textContent = s[3];
    $('tag')!.style.opacity = String(eo(k(t, s[0] + 0.2, 0.6)));
    $('mark')!.style.opacity = t < 2.6 ? '0' : String(0.9 * eo(k(t, 3.2, 0.8)));
    $('prog')!.style.width = `${(t / T_END) * 100}%`;
    // the text, section by section
    show('a1', t, 0.7); show('a2', t, 1.0);
    show('b1', t, 3.1); show('b2', t, 3.3, 0.9); show('b3', t, 3.9); show('b4', t, 4.5);
    show('c1', t, 8.4); show('c2', t, 8.6); show('c3', t, 9.2); show('c4', t, 9.6);
    show('d1', t, 13.9); show('d2', t, 14.1); show('d3', t, 14.7); show('d4', t, 15.6);
    show('e1', t, 19.4); show('e2', t, 19.6); show('e3', t, 20.0); show('e4', t, 20.5);
    ['s1', 's2', 's3x', 's4x'].forEach((id, i) => { const on = [20.6, 21.6, 22.6, 26.0][i], off = [21.6, 22.6, 26.0, 99][i]; const e = $(id)!; e.style.opacity = t < on ? '0.45' : t < off ? '1' : '0.7'; });
    show('e5', t, 26.4);
    show('f1', t, 32.4); show('f2', t, 32.7); show('f3', t, 33.8); show('f4', t, 35.0);
    show('g1', t, 38.4); show('g2', t, 38.7); show('g3', t, 39.6); show('g4', t, 42.8); show('g5', t, 43.2);
    show('h1', t, 48.4); show('h2', t, 48.7); for (let i = 0; i < 5; i++) show('tm' + i, t, 49.4 + i * 0.35);
    for (let i = 2; i < 5; i++) { const e = $('tm' + i)!; e.style.opacity = String(0.35 * eo(k(t, 49.4 + i * 0.35, 0.7))); }
  }
  (window as unknown as { seek: (t: number) => Promise<void> }).seek = seek;
  await document.fonts.ready;
  await Promise.all([...document.images].filter((im) => im.src).map((im) => im.decode().catch(() => 0)));
  for (const [, kind] of CUTS) { try { preview3D(kind, 0.5, {}, 0); } catch { /* */ } }
  await seek(+(q.get('t') ?? 0));
  (window as unknown as { __ready: boolean }).__ready = true;
}
void boot();
