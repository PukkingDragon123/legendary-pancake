// The place view on the Wide World map: the card that rises when the camera has flown down to a place. [globe26] It
// is the same handmade place card as the bedtime picker's (placecard.tsx: the pinned photo, the pocket watch, the
// treasures on their velvet tray with the souvenir turning in its showcase, the postcard, the facts), with the map's
// own action: "Explore tonight" makes it tonight's destination.
// [globe] OWNED BY THE GLOBE BUILDER.
import type { Area } from '../../game/catalog.ts';
import { PlaceCard, requirement } from './placecard.tsx';

export { requirement };

export function PlaceView(p: { a: Area; shown: boolean; side: boolean; onBack: () => void; onStep: (d: number) => void }) {
  return <PlaceCard a={p.a} shown={p.shown} onBack={p.onBack} onStep={p.onStep} mode="map" />;
}
