// [cine18] The game's 3D moments as the screens call them: buying from Barnaby (he hands it over in his workshop),
// trying a new cosmetic on (your owl spins and the new look arrives in a whirl of light, and keeps it if you like), and
// seeing new furniture drop into the room. Each returns what the player chose on the end card.
import { edit, save } from '../game/store.ts';
import { progress } from '../game/quests.ts';
import { PIECE } from '../owl/outfits.ts';
import type { OwlLook } from '../owl/model.ts';
import { playCine } from '../world/cine/play.ts';
import type { CardAction } from '../world/cine/director.ts';
import type { Reveal } from '../world/cine/props.ts';
import { sceneRef } from './state.ts';

export type FindKind = 'item' | 'piece' | 'palette' | 'species' | 'skin' | 'trinket' | 'finish' | 'frame';
/** things your owl can wear */
export const isWearable = (k: string) => k === 'piece' || k === 'palette' || k === 'species' || k === 'skin';

/** Your owl's look with a new thing on (null when it is not something to wear). */
export function lookWith(kind: string, id: string, base: OwlLook = save.value.look): OwlLook | null {
  const look: OwlLook = { ...base, outfit: { ...base.outfit } };
  if (kind === 'piece') { const p = PIECE[id]; if (!p) return null; look.outfit[p.slot] = id; return look; }
  if (kind === 'species') { look.species = id; look.palette = id; if (look.skin !== 'meowl') look.skin = 'owl'; return look; }
  if (kind === 'skin') { look.skin = id; return look; }
  if (kind === 'palette') { look.palette = id; return look; }
  return null;
}

/**
 * Try a new cosmetic on in 3D. "Keep it on" puts it on for real; "Not now" leaves your owl as it was.
 * Resolves true when it was kept.
 */
export async function tryOn(kind: string, id: string, name: string): Promise<boolean> {
  const look = lookWith(kind, id);
  const sc = sceneRef.current;
  if (!look || !sc) return false;
  const r = await playCine(sc, 'unlock', {
    newLook: look, chain: true,
    card: { kicker: 'Looking good!', tone: '#ffd36b', title: name, actions: [{ label: 'Keep it on', tone: 'green', id: 'keep' }, { label: 'Not now', tone: 'cream', id: 'off' }] },
  });
  if (r.action !== 'keep') return false;
  edit((x) => { const l = lookWith(kind, id, x.look); if (l) x.look = l; });
  progress('dress');
  return true;
}

/** New furniture drops into the room beside your owl. Resolves true when the player wants to place it now. */
export async function showInRoom(id: string, name: string): Promise<boolean> {
  const sc = sceneRef.current;
  if (!sc) return false;
  const r = await playCine(sc, 'unlock', {
    reward: { kind: 'item', id }, chain: true,
    card: { kicker: 'New for your home', tone: '#ffd36b', title: name, actions: [{ label: 'Find it a spot', tone: 'green', id: 'place' }, { label: 'Later', tone: 'cream', id: 'later' }] },
  });
  return r.action === 'place';
}

/**
 * Buying from Barnaby: in his workshop he presents a parcel on the bench, it opens and the thing rises out and floats
 * down in front of the bench. Resolves with the card's choice ('use': place it / try it on, 'ok') or null without a
 * scene.
 */
export async function buyMoment(kind: string, id: string, name: string, sub: string): Promise<string | null> {
  const sc = sceneRef.current;
  if (!sc) return null;
  const reward: Reveal = { kind: kind as Reveal['kind'], id };
  const use: CardAction | null = kind === 'item' ? { label: 'Place it', tone: 'green', id: 'use' } : isWearable(kind) ? { label: 'Try it on', tone: 'green', id: 'use' } : null;
  const r = await playCine(sc, 'buy', { reward, card: { kicker: 'Yours!', tone: '#ffd36b', title: name, sub, actions: [...(use ? [use] : []), { label: 'Lovely!', tone: 'gold', id: 'ok' }] } });
  return r.how === 'cancel' ? null : r.action ?? 'ok';
}
