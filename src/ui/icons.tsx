// [icons10] Every icon is a detailed 3D model baked with the game's black ink outline into the interface atlas
// (public/img/ui3d.webp, src/dev/iconbake.ts; see src/ui/chrome/iconset.ts), registered over the old sprite names. `Px`
// keeps its old name and props and draws an icon smoothly at exactly the asked size. There is no pixel-art path any
// more: a name the atlas doesn't hold (or the moment before the atlas is in) is a neutral blank of the same size.
import type { JSX } from 'preact';
import { SPRITES } from './px/sprites.js';
import { iconFit } from './chrome/iconset.ts';
import './px/hollow.js';
import './px/currency.js';
import './icons.css';

type P = { size?: number; class?: string; style?: string };

const dpr = () => Math.min(4, Math.max(1, Math.round((typeof devicePixelRatio === 'number' ? devicePixelRatio : 1) || 1)));
const warned = new Set<string>();

/** An icon from the 3D atlas at `size` CSS px, drawn at the screen's own resolution. */
export function Px(p: { name: string; size?: number; class?: string; style?: string; alt?: string }) {
  const sp = (SPRITES as Record<string, { i3d?: unknown }>)[p.name];
  const want = p.size ?? 30;
  const f = sp?.i3d ? iconFit(p.name, want, dpr()) : null;
  if (f) return <img class={'px ico ' + (p.class ?? '')} style={p.style} src={f.src} width={f.css} height={f.css} alt={p.alt ?? ''} draggable={false} />;
  if (!sp?.i3d && import.meta.env.DEV && !warned.has(p.name)) { warned.add(p.name); console.warn('[px-miss] ' + p.name); }
  return <span class={'px ico blank ' + (p.class ?? '')} role={p.alt ? 'img' : undefined} aria-label={p.alt || undefined} style={`display:inline-block;width:${want}px;height:${want}px;${p.style ?? ''}`} />;
}

const mk = (name: string) => (p: P): JSX.Element => <Px name={name} size={p.size} class={p.class} style={p.style} />;

/** Kept for compatibility: the icons need no shared SVG defs. */
export function IconDefs() { return null; }

export const IcoHouse = mk('treehouse');
export const IcoClock = mk('alarm');
export const IcoJar = mk('jar');
export const IcoJournal = mk('book');
export const IcoSatchel = mk('satchel');
export const IcoAcorn = mk('acorn');
export const IcoStone = mk('moonstone');
export const IcoCandle = mk('candle');
export const IcoStar = mk('star');
export const IcoBrush = mk('brush');
export const IcoHanger = mk('hanger');
export const IcoMap = mk('map');
export const IcoGear = mk('gear');
export const IcoMic = mk('mic');
export const IcoBell = mk('bell');
export const IcoMoon = mk('moon');
export const IcoSun = mk('sun');
export const IcoRain = mk('rain');
export const IcoWaves = mk('waves');
export const IcoWind = mk('wind');
export const IcoFire = mk('campfire');
export const IcoLeaf = mk('leaf');
export const IcoStream = mk('drop');
export const IcoMute = mk('speaker_off');
export const IcoNote = mk('music');
export const IcoShield = mk('shield');
export const IcoPhoneOff = mk('phone_off');
export const IcoPlay = mk('play');
export const IcoPause = mk('pause');
export const IcoCheck = mk('check');
export const IcoClose = mk('cross');
export const IcoBack = mk('arrow_left');
export const IcoPlus = mk('plus');
export const IcoMinus = mk('minus');
export const IcoLock = mk('lock');
export const IcoSparkle = mk('sparkle');
export const IcoPaw = mk('heart');
export const IcoBed = mk('nest');
export const IcoInfo = mk('info');
export const IcoRefresh = mk('rotate_right');
export const IcoBreath = mk('lantern');
export const IcoOwl = mk('owl');
export const IcoZzz = mk('zzz');
export const IcoHeart = mk('heart');
export const IcoCalendar = mk('calendar');

export const SOUNDSCAPE_ICON: Record<string, (p: P) => JSX.Element> = {
  none: IcoMute, amb_rain: IcoRain, amb_waves: IcoWaves, amb_brown: IcoWind, amb_forest_night: IcoLeaf, amb_fire: IcoFire, amb_stream: IcoStream, music_lullaby: IcoNote,
};
