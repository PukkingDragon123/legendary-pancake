# Hand-painted stylized 3D (handpainted)
Keywords: hand-painted, handpainted lowpoly, handpainted-lowpoly, stylized, stylised, diffuse only, unlit, shadeless, flat lit, painted texture, handpaintedtexture, 3dcoat, gradient top light, WoW style, Blizzard style, stylized prop, stylized diorama, cozy diorama, chunky stylized, toon outline, mobile game art, DAE Howest game art, stylized food, stylized weapon, fantasy prop, staff pick stylized, painted AO, edge highlight
One-line look: chunky, slightly exaggerated low/mid-poly forms whose light, AO, bevel glints and material read are painted into ONE diffuse map; reads like an illustrator painted a toy.

## DNA (measurable)
| axis | value (source: Sketchfab API on seeds unless noted) |
|---|---|
| tris: prop | 300–6.4k (hand-painted prop median in Stylized Goodness sample = 6.4k; Zandalari glaive 2.9k; Fishing Set 5 props 5.9k) |
| tris: character/creature | 2.5k–8k game-ready (rudolfs Monster 2.5k, Sorceress 4.75k, Forest Stag 5.3k, Noble Craftsman 7k, Ringtail 7.5k); sculpted showpieces 12–54k |
| tris: vehicle / hero prop | 3.9k plane w/o outline (WW1 Plane), 13.2k food cart (SuperSushi = quality bar) |
| tris: diorama | 15–80k (sample median 17.7k; Littlest Tokyo ~80k w/o outline). Sketchfab faceCount includes inverted-hull outlines: WW1 Plane 3.85k real → 7.7k listed |
| textures | 1–3 per asset, 1 material where possible. 512² small prop · 1–2k character · 2k hero (SuperSushi) · 4k PSD atlas for a whole diorama (Glen Fox) |
| texel density | one value per scene ±10% (Glen: "keep mesh density and texel density consistent"); house target 400–600 px/m props/env, ×1.5–2 on faces/hands; paint at 2× then downsample |
| maps | classic: diffuse only + Shadeless. Hybrid (SuperSushi): painted albedo + metal(R)/rough(G) + normal + emissive @2k. Glen: a few material presets by ID (constant smoothness/metal), never painted roughness |
| value range | lighting lives in albedo: top faces +15–25% V, bottoms −25–40% V (top-down gradient). Darkest cavity 10–20% V, never #000; pure-white glints <2% area |
| saturation | peaks in midtones/terminator (60–85%); lights desaturate toward cream; shadows −10–20% sat but hue-shifted |
| palette | 3 hue families + 1 accent ≤10% area; 4–6 value steps per hue (5–8-step ramps) |
| hue-shift rule | per step darker: +6–10° toward blue/violet; per step lighter: −4–8° toward yellow. AO on warm materials = red-brown, on cool = indigo |
| edge highlight | painted, 2–6 px @1k (≈ real bevel width), brightest on top-facing edges, broken every 10–30 px, none on bottom edges, never perfectly straight |
| AO | baked AO multiplied 30–60% + hand-painted contact shadows; no reliance on viewer SSAO |
| lighting | baked/painted; viewer = Shadeless or one soft key. Optional outline: inverted hull, thickness ∝ element size, none on small props (Glen) |
| silhouette | reads as black fill at 64 px; hands/feet/weapon heads/rims 1.3–2× real; every limb/plank tapers ≥30% |
| shape language | organic: boards bowed 2–5°, stones lumpy, C/S curves, no straight line >15% of silhouette; big/med/small 60/30/10; bevel visible edges (2 smooth verts = cost of 1 split vert) |
| detail distribution | focal zone (face, weapon head, sign) ≈20% area holds ≈60% detail; skip rivets/tiny bolts (Glen); leave breathing space around focal points |

## How the pros make it
1. Refs: 15–30 images: 1 concept + 3 painted-texture anchors from §Reference. Squint test the concept for 3 value groups.
2. Blockout grey meshes of major masses; iterate in the target viewer, not just the DCC (Glen iterates Max↔Sketchfab).
3. Poly-model; sculpt only complex organics (ZBrush/Blender), retopo to budget. Bevel all visible hard edges; push exaggeration.
4. UVs: unique where painted detail matters; mirror symmetric parts; straighten planks/trims; uniform texel density; atlas small props.
5. Bake helpers: AO, world-space normal (green = top light), position Z (top-down gradient), curvature/edge, thickness (Thais Del Rey WoW diorama).
6. Procedural base: B/W comp = gradient × top-light × AO + curvature edges → colorize with gradient maps (Thais), or Painter "Baked Lighting Stylized" filter + Light generator (vsquad guide). In this repo: `blender/scripts/bake_maps.py` → `paint_composite.py`.
7. Paint (Thais' 10 steps): flat color → top light + base values (warm light, cool shadow) → gradients inside faces, painted AO (hard-ish brush, not airbrush) → details (crack values follow light) → bevel highlights (avoid straight lines) → silhouette fixes via lattice/multi-cut keeping UVs → color variation (moss, rust, dust; hue-jitter brush) → adjustment layers + bounce light → polish.
8. Material read with paint, not shaders: metal = high contrast + painted sky/ground reflection; glass = glancing reflections; plastic = soft spec + bloom (Glen).
9. Present: Shadeless/unlit (Air Express, Wandering Island spotlights) or 1 soft key; sharpen 0.2–0.3; vignette; Blender view transform Standard (AgX dulls painted color).

## Shape & color recipes (base → shadow → light)
- Stone: slabs in 1:2:4 size mix, chunky chipped corners; blue-grey/violet base; tops +20% V warmer; cracks dark violet with 1 px light lip on the lower edge; moss yellow-green only on top faces.
- Wood: bowed planks, split ends, knots; orange-brown base; long grain strokes along length 1–2 steps darker; end grain lighter + rings; pale-yellow edge glint 2–4 px; nails as 2-px dots, not geometry.
- Metal/iron: dark navy → blue-grey → near-white band on the curvature crest; sky-blue reflection on top faces, brown ground bounce under; rust orange in cavities only.
- Gold: red-brown shadow → orange → yellow → cream glint; never grey shadows; 1 sharp streak per form.
- Cloth/leather: 2–3 big folds max; saturated midtone, cooler shadow; stitch line 1 px along hems; leather gets bright scuffs on edges.
- Foliage: clumps (alpha cards or blobs) each with its own top-down gradient; blue-green core → yellow-green tips; 3 value clusters, no single-leaf noise.
- Skin: warm base; red-orange terminator; redder nose/ears/knuckles/cheeks; mauve shadow; eyes painted with 1 highlight dot at 10–11 o'clock.
- Food: saturated warm base, painted white spec blob off-center, warmer/redder rims (fake SSS); juicy edges (SuperSushi fish).
- Water/glass/crystal: 2-tone body + painted reflection streak + emissive core; alpha only where silhouette needs it.

## Bad / AI-generic tells → fix
- Uniform grunge/noise on every surface → big painted value shapes; noise ≤10% and only inside shapes.
- Grey/black shadows and black AO → hue-shifted shadow ramp (§DNA hue rule).
- 1-px uniform edge line on every edge → vary 2–6 px, break it, top-facing edges only.
- Straight untapered cylinders/boxes → bow, taper, chip, lattice S-curve.
- Scene-light PBR sheen fighting painted light → Shadeless or specular 0 + roughness 1.
- Muddy brown midtones / 8+ unrelated hues → 3 families + 1 accent; saturate midtones.
- Pillowy blobs with no planes → add chiseled planes on tops and corners.
- Equal detail everywhere / tiny bolts → focal hierarchy 60/20 rule; delete sub-4-px detail.
- Outline on everything → none on small props, scale thickness with size.
- Generic fantasy dressing (random runes, spikes, glowing gems) → function-driven design from refs.
- Blurry low-density part next to crisp part → re-UV to scene texel density.

## Brutal checklist (yes/no on a render)
- [ ] Silhouette identifiable as solid black at 64 px?
- [ ] Every part has top lighter than bottom (gradient visible in Shadeless)?
- [ ] Shadow hue differs ≥15° from its base color (eyedropper)?
- [ ] No pixel at pure #000; pure white <2% of area?
- [ ] Edge highlights vary in width and break; absent on bottom edges?
- [ ] No straight silhouette edge longer than 15% of the object?
- [ ] ≤3 hue families + 1 accent?
- [ ] Focal zone clearly carries most detail; squint shows 3 value groups?
- [ ] Texel density consistent (no blurry neighbour)?
- [ ] Material identity readable with lighting OFF (wood vs metal vs cloth)?
- [ ] Tris and texture size inside DNA budget (outline excluded)?

## Reference artists & models (verified via Sketchfab API)
- pasco295 — SuperSushi! https://sketchfab.com/3d-models/supersushi-lowpoly-stylized-food-cart-9a1da5e235914ab8892360fec1df02af — quality bar: 13.2k tris, 1 material, 2k painted albedo + MR/normal/emissive, staff pick, 1.5k likes.
- AntijnvanderGun — Stylized WW1 Plane https://sketchfab.com/3d-models/stylized-ww1-plane-c4edeb0e410f46e8a4db320879f0a1db — 3.85k tris + outline; chunky vehicle exaggeration. Fallen Forest Guardian https://sketchfab.com/3d-models/fallen-forest-guardian-deccadeec9c445d9a4271de596fffb6f — 5.8k tris creature.
- glenatron (Glen Fox) — Littlest Tokyo https://sketchfab.com/3d-models/littlest-tokyo-94b24a60dc1b48248de50bf087c0f042 (composition, material presets) · Zelda Mastersword https://sketchfab.com/3d-models/zelda-mastersword-6fcbdf4ff3d14a6ba486314e69beb92c (flat-lit diffuse-only, 3 maps) · Painterly Cottage https://sketchfab.com/3d-models/painterly-cottage-0772aec70d584c60a27000af5f6c1ef4 (4.6k verts, 3D-Coat).
- rudolfs — Sorceress https://sketchfab.com/3d-models/sorceress-b4fcc5cda7124489beada46851676d15 (4.75k tris, Blender) · Monster https://sketchfab.com/3d-models/monster-bb37d9f7239a40bfaa78fb6075fc271f (2.5k tris creature).
- liemnguyenart — Forest Stag https://sketchfab.com/3d-models/forest-stag-dcf963ad79df48b589f706de918e7485 — 5.3k tris WoW-style mount, 2 textures.
- olmopotums — The Noble Craftsman https://sketchfab.com/3d-models/the-noble-craftsman-0e8ff87ffaa24731b2474badebca870d — 7k tris, painted in 3D-Coat + Photoshop.
- maanunoo — Draw Your Weapons https://sketchfab.com/3d-models/draw-your-weapons-5ef1e9ecfb7b4a908efd70dda7bf566f — diffuse-only scene, emotion through paint.
- Grizzlewood — The Chemist https://sketchfab.com/3d-models/the-chemist-0b99567cd7174864a94d2b084f982b45 — unlit diffuse character.

## Sources
https://80.lv/articles/tips-on-creating-stylized-3d-content/ · https://80.lv/articles/002mrs-crafting-a-wow-diorama-textures-painting-lighting · https://80.lv/articles/001agt-hand-painted-texture-guide-from-vsquad/ · https://sketchfab.com/blogs/community/art-spotlight-air-express · https://sketchfab.com/blogs/community/art-spotlight-the-wandering-island · https://sketchfab.com/blogs/community/art-spotlight-terminusoid · https://sketchfab.com/blogs/community/art-spotlight-orc · https://polycount.com/discussion/comment/2491364 · https://api.sketchfab.com/v3/collections/6d8a903866694b99a561c9e57eedc1e4/models
