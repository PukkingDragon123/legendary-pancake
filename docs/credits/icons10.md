# icons10: every icon a 3D model with the game's black ink outline

The interface icons (`public/img/ui3d.webp`, baked by `src/dev/iconbake.ts`, index in `src/ui/px/icons3d.ts`) are all
rendered from 3D models and finished with a solid warm near-black outline (the same ink as the 3D world), plus finer
ink where one part passes in front of another. The last pixel-art icons are gone: `Px` draws only the atlas (a neutral
blank for an unknown name), the calendar stickers, the level-up medal and the clock screen's no-WebGL cuckoo clock use
the atlas too, and the alarm clock's sprite wears the same outline. Nothing new was borrowed for this pass:

| What | Used for | Source | Licence |
|---|---|---|---|
| The game's own tawny owl toy `public/models/owls/tawny.glb` and its knitted nightcap | the `owl` icon and the owl asleep in its nest (`owl_nest`) | the game's own (credited in [`owl4.md`](owl4.md)) | own |
| The game's own furniture models (armchair, round table, bookshelf, fern pot, rocking horse) | the Build categories and the `chair` icon | the game's own (credited in [`furnA.md`](furnA.md), [`furnB.md`](furnB.md)) | CC0 1.0 or own |
| Poly Haven photo textures prepared in `art/tex7` | wood, leather and cloth grain on the models | credited in [`tex7.md`](tex7.md) | CC0 1.0 |
| The worn aqua twin-bell alarm clock (Poly Haven "Alarm Clock 01") | the `alarm` icon and the bedside clock | credited in [`alarm2.md`](alarm2.md) | CC0 1.0 |

Made in code for this pass (`src/dev/iconbake.ts`): a forged claw hammer, the five mood medallions, gold, amethyst and
sapphire rarity stars, a kraft-paper parcel with a question-mark tag, a wrapped gift box, the floor plan seen from above
and tilted, a plain cloud, a cratered lunar globe, the level-up medal with its laurel ring and ribbon tails, and the nest;
the map, calendar page, clipboard sheet and patchwork quilt are now drawn smoothly instead of texel by texel.
