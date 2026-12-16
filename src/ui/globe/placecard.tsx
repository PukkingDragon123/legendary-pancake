// [postcard] [globe26] The place card: it slides in once the camera has flown down to a place, in the bedtime place
// picker (ui/globepick.tsx, "Fly here tonight") and on the Wide World map (globe.tsx, "Explore tonight"). One
// handmade object for both: a walnut frame with brass corner brackets round a sheet of real paper with deckled,
// letterpress edges; a stitched leather spine across the top carries the country in gilt; the place's photograph is
// a print pinned to the page with a brass pin and cancelled by an inked postmark; a wax seal in the place's colour
// sits by its name. Under it: a brass pocket watch showing the time there now (watch.tsx), how far it is, the
// postcard you unlock, the treasures your owl can bring home laid out on a velvet tray (3D renders with the game's
// ink outline, each with a paper label tied on with string, the souvenir itself turning in a showcase), and five
// true facts. The action bar is walnut: "Planet" (or "Earth") flies back up.
import { useEffect, useRef, useState } from 'preact/hooks';
import { sound } from '../../audio/sound.ts';
import { type Area, RARITY_COLOR, RARITY_NAME } from '../../game/catalog.ts';
import { PLACE_INFO } from '../../game/places.ts';
import { distanceKm, flightHours, fmtHours, placeLoot, postcardDate, souvenirNote, tzDiffText, tzOffsetMinutes, type LootLine } from '../../game/postcards.ts';
import { track } from '../../game/quests.ts';
import { areaOpen, edit, level, save } from '../../game/store.ts';
import { homeGuess, isNightAt, localTime } from '../../world/globe/earth.ts';
import { globeClock } from '../../world/globe/stage.ts';
import { SouvenirView } from '../../world/globe/souvenirview.ts';
import { hex } from '../real/paint.ts';
import { nineCSS, sealArt } from '../real/kit.ts';
import { b9, cabinetFrame, thinFrame, thumbtack } from '../chrome/surfaces.ts';
import { uiBurstAt } from '../chrome/uifx.ts';
import { Px } from '../icons.tsx';
import { tap, toast } from '../kit.tsx';
import { findArt, findName } from '../morning.tsx';
import { stampArt } from './art.ts';
import { PLACE_PHOTOS } from './photos.ts';
import { loadSheet, photoStamp, thumbsReady } from './placephoto.ts';
import { photoBg, Postcard } from './postcard.tsx';
import { nightsAt, travelOf } from './travel.ts';
import { PocketWatch, usePlaceTime } from './watch.tsx';
import './placecard.css';

const home = homeGuess();
const dk = () => Math.min(3, Math.max(1, Math.round(globalThis.devicePixelRatio || 1)));

let cssDone = false;
function injectCSS() {
  if (cssDone) return;
  cssDone = true;
  const el = document.createElement('style');
  el.textContent = `
.pk .pk-frame{${b9(cabinetFrame('walnut', 14))};background:none}
.pk .pk-page{${nineCSS('paper_card')}}
.pk .pk-tray{${b9(thinFrame('walnut', 9))};background:radial-gradient(120% 70% at 50% 0%,rgba(255,236,200,.13),transparent 60%),var(--tx-velvet-blue) 0 0/260px,#22345e;background-clip:padding-box}
.pk .pk-pin{background-image:url("${thumbtack()}")}
`;
  document.head.appendChild(el);
}

/** what still stands between the player and a place ('' when it is open) */
export function requirement(a: Area): string {
  const s = save.value, L = level.value.level;
  const parts: string[] = [];
  if (L < a.level) parts.push(`reach level ${a.level}`);
  if ((a.streak ?? 0) > s.bestStreak) parts.push(`sleep ${a.streak} good nights in a row`);
  return parts.length ? parts.join(' and ') : '';
}

// ------------------------------------------------------------------ the inked postmark

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
/** A round rubber-stamp postmark: the place round the rim, the date across the middle, four wavy cancel lines. */
function Postmark(p: { a: Area; when: number; id: string }) {
  const d = new Date(p.when);
  const rimText = `${p.a.stamp} · ${p.a.country.toUpperCase()} ·`;
  const fs = Math.min(9.2, 150 / Math.max(10, rimText.length));
  return (
    <svg class="pk-postmark" viewBox="0 0 150 72" aria-hidden="true">
      <defs>
        <path id={`${p.id}r`} d="M36 36 m-25 0 a25 25 0 1 1 50 0 a25 25 0 1 1 -50 0" />
        <filter id={`${p.id}f`} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="1.3" numOctaves="2" seed={p.a.level * 7 + 3} result="n" />
          <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.2 1.75" result="m" />
          <feComposite in="SourceGraphic" in2="m" operator="in" />
        </filter>
      </defs>
      <g filter={`url(#${p.id}f)`} fill="none" stroke="currentColor">
        <circle cx="36" cy="36" r="33" stroke-width="2" />
        <circle cx="36" cy="36" r="20" stroke-width="1.1" />
        <text fill="currentColor" stroke="none" font-size={fs} font-weight="700" letter-spacing="0.6" font-family="'Fuzzy Bubbles','Itim',sans-serif">
          <textPath href={`#${p.id}r`} startOffset="0">{rimText}</textPath>
        </text>
        <text x="36" y="34" fill="currentColor" stroke="none" font-size="10.5" font-weight="700" text-anchor="middle" font-family="'Fuzzy Bubbles','Itim',sans-serif">{d.getDate()} {MONTHS[d.getMonth()]}</text>
        <text x="36" y="45" fill="currentColor" stroke="none" font-size="8.5" font-weight="700" text-anchor="middle" font-family="'Fuzzy Bubbles','Itim',sans-serif">{d.getFullYear()}</text>
        {[0, 1, 2, 3].map((i) => <path d={`M72 ${17 + i * 12.5} q8 -6 16 0 t16 0 t16 0 t16 0 t13 0`} stroke-width="2" />)}
      </g>
    </svg>
  );
}

// ------------------------------------------------------------------ the place right now

function NowPanel(p: { a: Area }) {
  const a = p.a, t = usePlaceTime(a.tz);
  const night = isNightAt(a.lat, a.lon, t.ms);
  const diff = tzOffsetMinutes(a.tz, t.ms) + new Date(t.ms).getTimezoneOffset();
  const km = distanceKm(home, a);
  const nights = nightsAt(save.value, a.id);
  const short = a.title.replace(/^The /, '');
  return (
    <div class={'pk-now' + (night ? ' night' : '')}>
      <PocketWatch tz={a.tz} night={night} label={short} size={118} class="pk-watch" />
      <div class="pk-nowtx">
        <small>Time in {short}</small>
        <b class="pk-clock">{localTime(a.tz, save.value.settings.hour12, t.ms)}</b>
        <span class="pk-dn"><Px name={night ? 'moon' : 'sun'} size={18} />{night ? 'Night there' : 'Daytime there'}</span>
        <span class="pk-diff">{tzDiffText(diff)}</span>
      </div>
      <dl class="pk-ledger">
        <div><dt>From home</dt><dd>{km < 50 ? 'Right here' : `${Math.round(km).toLocaleString()} km`}<small>{km < 50 ? 'next door' : `about ${fmtHours(flightHours(km))} by plane`}</small></dd></div>
        <div><dt>Your owl’s flight</dt><dd>5 minutes<small>{nights ? `${nights} ${nights === 1 ? 'night' : 'nights'} here so far` : 'breathing all the way'}</small></dd></div>
      </dl>
    </div>
  );
}

// ------------------------------------------------------------------ the treasures, on a velvet tray

/** One treasure in its velvet well, its paper label tied on with string. Icons are 3D renders with the ink outline:
 * each asks for its picture a moment after the last, so a full tray never stalls a frame. */
function Treasure(p: { e: LootLine; delay: number; big?: boolean; on?: boolean; onPick?: () => void }) {
  const [armed, setArmed] = useState(p.delay <= 0);
  useEffect(() => { if (armed) return undefined; const t = setTimeout(() => setArmed(true), p.delay); return () => clearTimeout(t); }, []);
  const e = p.e, url = armed ? findArt(e) : '';
  const name = findName(e);
  const wear = e.kind === 'piece' || e.kind === 'palette';
  const note = e.owned ? (e.canDrop ? (e.group === 'souvenir' ? 'Yours · spares turn up' : 'Yours · can come again') : 'Yours · won’t come again') : e.group === 'souvenir' ? 'Only found here' : 'Not found yet';
  const Tag = p.onPick ? 'button' : 'div';
  return (
    <Tag class={'pk-tr' + (p.big ? ' big' : '') + (e.owned ? ' owned' : '') + (e.canDrop ? '' : ' done') + (p.on ? ' on' : '')} style={{ '--rc': RARITY_COLOR[e.rarity] } as Record<string, string>}
      title={`${name} · ${RARITY_NAME[e.rarity]} · ${note}`} onClick={p.onPick} aria-pressed={p.onPick ? !!p.on : undefined}>
      <span class="pk-well">{url ? <img src={url} alt="" draggable={false} /> : <Px name={wear ? 'hanger' : e.group === 'souvenir' ? 'satchel' : 'treehouse'} size={p.big ? 40 : 28} class="ph" />}</span>
      <svg class="pk-string" viewBox="0 0 40 30" preserveAspectRatio="none" aria-hidden="true"><path d="M20 0 C 22 10, 12 14, 16 30" /></svg>
      <span class="pk-lbl">
        <i class="pk-hole" />
        <b>{name}</b>
        <small class="rar">{RARITY_NAME[e.rarity]}</small>
        {p.big && <em>{note}</em>}
        {e.owned && <i class="pk-found">Found</i>}
      </span>
    </Tag>
  );
}

/** The souvenir showcase: the real model turning under a glass, on a walnut plinth (drag to turn it). */
function Showcase(p: { id: string; found: boolean; name: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<SouvenirView | null>(null);
  useEffect(() => {
    if (!canvas.current) return undefined;
    try { view.current = new SouvenirView(canvas.current); } catch (e) { console.warn('souvenir view', e); }
    return () => { view.current?.dispose(); view.current = null; };
  }, []);
  useEffect(() => { void view.current?.show(p.id, p.found); }, [p.id, p.found]);
  return (
    <div class="pk-show">
      <canvas ref={canvas} aria-label={`${p.name}, turning. Drag to turn it.`} />
      <i class="glass" />
      <i class="plinth" />
    </div>
  );
}

function Treasures(p: { a: Area }) {
  const s = save.value;
  const l = placeLoot(s, p.a.id);
  const [all, setAll] = useState(false);
  const [pick, setPick] = useState(0);
  useEffect(() => { setAll(false); setPick(0); }, [p.a.id]);
  const FEW = 6;
  const homeL = all ? l.home : l.home.slice(0, FEW);
  const cur = l.souvenirs[Math.min(pick, l.souvenirs.length - 1)];
  return (
    <section class="pk-sec pk-lootsec">
      <h3><span>Treasures from {p.a.title.replace(/^The /, '')}</span><small>{l.owned} of {l.total} found</small></h3>
      <p class="pk-lede">Each night here your owl packs one to three gifts into the satchel, more on great nights. The rarer ones turn up after better sleep.</p>
      <div class="pk-tray">
        {cur && (
          <>
            <h4>Souvenir{l.souvenirs.length > 1 ? 's' : ''}<small>{souvenirNote(l)}</small></h4>
            <Showcase id={cur.id} found={cur.owned} name={findName(cur)} />
            <div class="pk-trs big">{l.souvenirs.map((e, i) => <Treasure key={e.id} e={e} big delay={i * 60} on={i === pick && l.souvenirs.length > 1} onPick={l.souvenirs.length > 1 ? () => { tap('ui_tab', 0.35); setPick(i); } : undefined} />)}</div>
          </>
        )}
        {l.wear.length > 0 && (
          <>
            <h4>Outfits &amp; coats<small>each comes once</small></h4>
            <div class="pk-trs">{l.wear.map((e, i) => <Treasure key={e.kind + e.id} e={e} delay={150 + i * 90} />)}</div>
          </>
        )}
        {l.home.length > 0 && (
          <>
            <h4>For the house<small>{l.home.length} pieces</small></h4>
            <div class="pk-trs">{homeL.map((e, i) => <Treasure key={e.id} e={e} delay={300 + i * 70} />)}</div>
            {l.home.length > FEW && <button class="pk-more" onClick={() => { tap('paper_flip', 0.3); setAll(!all); }}>{all ? 'Show fewer' : `Show all ${l.home.length}`}</button>}
          </>
        )}
      </div>
      <ul class="pk-legend" aria-label="Rarities">{(['common', 'uncommon', 'rare', 'legendary'] as const).map((r) => <li style={{ '--rc': RARITY_COLOR[r] } as Record<string, string>}>{RARITY_NAME[r]}</li>)}</ul>
    </section>
  );
}

// ------------------------------------------------------------------ the card

export function PlaceCard(p: { a: Area; shown: boolean; onBack: () => void; onGo?: () => void; onStep: (d: number) => void; mode?: 'pick' | 'map' }) {
  injectCSS();
  const a = p.a, s = save.value, mode = p.mode ?? 'pick';
  const info = PLACE_INFO[a.id];
  const photos = PLACE_PHOTOS[a.id] ?? [];
  const open = areaOpen(a.id);
  const card = postcardDate(s, a.id);
  const log = travelOf(s).nights[a.id];
  const isTonight = s.area === a.id;
  const body = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const goBtn = useRef<HTMLButtonElement>(null);
  const [ph, setPh] = useState(0);
  void thumbsReady.value;

  useEffect(() => { loadSheet(a.id); setPh(0); body.current?.scrollTo({ top: 0 }); strip.current?.scrollTo({ left: 0 }); if (mode === 'map') track('visit'); }, [a.id]);
  const onStrip = () => { const el = strip.current; if (el) setPh(Math.round(el.scrollLeft / Math.max(1, el.clientWidth))); };
  const toPhoto = (i: number) => { const el = strip.current; if (el) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' }); };

  const L = level.value.level;
  const req = requirement(a);
  const k = dk();
  const stState = log ? 'visited' : open ? 'open' : 'locked';
  const stamp = photoStamp(a, { date: log?.first, state: stState, seed: 7 }, 2 * k) ?? stampArt(a, { date: log?.first, state: stState, seed: 7 }, 2 * k);
  const continent = a.country !== a.continent ? a.continent : '';

  /** map mode: make this tonight's destination */
  const explore = () => {
    if (!open || isTonight) return;
    edit((x) => { x.area = a.id; });
    track('explore');
    tap('ui_confirm');
    sound.play('reward_unlock', { volume: 0.3 });
    sound.play('wings_flutter', { volume: 0.5 });
    uiBurstAt(goBtn.current, 'stars', 12);
    toast(`Tonight your owl flies to ${a.name}`);
  };

  return (
    <section class={'pk' + (p.shown ? ' in' : '') + ' pk-' + mode} role="dialog" aria-label={a.title} style={{ '--place': a.color } as Record<string, string>}>
      <div class="pk-frame">
        <div class="pk-page">
          {/* the leather spine: the country in gilt, the brass arrows to the next place */}
          <header class="pk-spine">
            <button class="pk-nav" aria-label="Previous place" onClick={() => p.onStep(-1)}><Px name="arrow_left" size={18} /></button>
            <span class="pk-country"><b>{a.country}</b>{continent && <small>{continent}</small>}</span>
            <button class="pk-nav" aria-label="Next place" onClick={() => p.onStep(1)}><Px name="arrow_right" size={18} /></button>
          </header>

          <div class="pk-body" ref={body}>
            {/* the photograph: a print pinned to the page, swiped sideways, cancelled by a postmark */}
            <div class="pk-hero">
              <figure class="pk-print">
                <div class="pk-strip" ref={strip} onScroll={onStrip}>
                  {photos.map((x, i) => <div class="pk-shot" style={photoBg(a.id, i)} role="img" aria-label={x.caption} />)}
                </div>
                <figcaption>{photos[ph]?.caption ?? a.title}</figcaption>
                {photos.length > 1 && <div class="pk-dots">{photos.map((_, i) => <button class={i === ph ? 'on' : ''} aria-label={`Photo ${i + 1}`} onClick={() => toPhoto(i)} />)}</div>}
              </figure>
              <i class="pk-pin" />
              <Postmark a={a} when={card ?? Date.now() + globeClock.offset} id={`pm-${a.id}`} />
            </div>

            <div class="pk-title">
              <img class="pk-seal" src={sealArt(34, hex(a.color), a.level + 1)} alt="" draggable={false} />
              <div>
                <h2 class="t3d-ink">{a.title}</h2>
                <p class="pk-blurb">{a.blurb}</p>
              </div>
              <img class={'pk-pstamp ' + stState} src={stamp} alt={log ? 'Passport stamp' : ''} title={log ? `Stamped ${new Date(log.first).toLocaleDateString([], { day: 'numeric', month: 'short' })}` : 'Sleep here once to earn this stamp'} draggable={false} />
            </div>

            <NowPanel a={a} />

            {/* the postcard you unlock */}
            <section class="pk-sec pk-card">
              <h3><span>{card ? 'Your postcard' : 'The postcard you unlock'}</span>{card ? <small class="ok"><Px name="check" size={14} /> Collected</small> : <small>first night here</small>}</h3>
              <Postcard a={a} date={card} />
              <p class="pk-cap">{card ? `Your owl mailed it home on ${new Date(card).toLocaleDateString([], { day: 'numeric', month: 'long' })}. Tap it to read the back. It’s in your passport.` : `Sleep one night here (an hour or more) and your owl mails this postcard home for your passport.`}</p>
            </section>

            <Treasures a={a} />

            {/* five true things */}
            <section class="pk-sec pk-facts">
              <h3><span>Did you know?</span></h3>
              <ol>{info?.facts.map((f) => <li>{f}</li>)}</ol>
              <p class="pk-lang"><b>You would hear:</b> {info?.lang}</p>
            </section>

            <p class="pk-credit">Photos: {photos.map((x) => `${x.author} (${x.licence})`).join(' · ')}, via Flickr.{mode === 'map' ? ' Satellite: NASA Blue Marble.' : ''}</p>
          </div>

          {/* what to do */}
          <footer class="pk-act">
            <button class="pk-planet" onClick={p.onBack} aria-label="Back to the planet"><Px name="arrow_left" size={20} /><span>{mode === 'map' ? 'Earth' : 'Planet'}</span></button>
            {open ? (
              mode === 'pick' ? (
                <button class="pk-go btn pillow night" onClick={p.onGo}>
                  <Px name="moon" size={30} class="pk-moon" />
                  <span class="t"><b>Fly here tonight</b><small>a five-minute breathing flight</small></span>
                </button>
              ) : (
                <button ref={goBtn} class={'pk-go btn pillow' + (isTonight ? ' honey' : ' night')} onClick={explore} aria-disabled={isTonight}>
                  <Px name="moon" size={30} class="pk-moon" />
                  <span class="t">{isTonight ? <><b>Tonight’s destination</b><small>your owl flies here when you sleep</small></> : <><b>Explore tonight</b><small>your owl flies here while you sleep</small></>}</span>
                </button>
              )
            ) : (
              <div class="pk-lock">
                <Px name="lock" size={24} />
                <div>
                  <b>Opens at level {a.level}{a.streak ? ` · ${a.streak}-night streak` : ''}</b>
                  <small>To fly here, {req || 'keep sleeping well'}.</small>
                  <i class="pk-bar"><i style={{ width: `${Math.min(100, (L / a.level) * 100)}%` }} /></i>
                </div>
              </div>
            )}
          </footer>
        </div>
      </div>
    </section>
  );
}
