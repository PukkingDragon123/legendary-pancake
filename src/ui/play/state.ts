// [play27] Play mode's switches: whether it is open and which tab, and who may open it.
import { effect, signal } from '@preact/signals';
import { phase } from '../../game/night.ts';
import { save } from '../../game/store.ts';
import { breathing, panel, sceneRef, tab } from '../state.ts';

export type PlayTab = 'pet' | 'magic' | 'emote' | 'train';
/** Play mode is open (the close-up on your owl, the control strip) */
export const playOn = signal(false);
export const playTab = signal<PlayTab>('pet');

/** Play needs your owl at home by day, nothing else open, and the tour finished. */
export function canPlay(): boolean {
  const s = save.peek();
  const sc = sceneRef.current;
  return !!sc && s.onboarded && phase.peek() === 'day' && !panel.peek() && tab.peek() === 'home' && sc.view === 'home' && !sc.director && !breathing.peek() && (s.tutorial?.done ?? true) && !sc.stage && sc.owl.node.visible;
}
/** Open Play mode (on a tab). Returns false when it can't open now. */
export function enterPlay(tab?: PlayTab): boolean {
  if (playOn.peek()) { if (tab) playTab.value = tab; return true; }
  if (!canPlay()) return false;
  if (tab) playTab.value = tab;
  playOn.value = true;
  return true;
}
export function exitPlay() { playOn.value = false; }

// anything else taking over the screen (a panel, a breathing session, another tab) closes Play
effect(() => {
  const away = !!panel.value || !!breathing.value || tab.value !== 'home';
  if (away && playOn.peek()) playOn.value = false;
});
