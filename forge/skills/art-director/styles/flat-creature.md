# Flat Bold-Colour Creature Sheets (flat-creature)
Keywords: creature design sheet, monster concept sheet, flat colour, cel shading, bold palette, character turnaround, model sheet, orthographic views, silhouette thumbnails, shape language, creature callouts, expression sheet, colour swatches, size chart, animal mashup, countershading, warning colouration, organic shapes, S curve C curve, taper, game monster design, mob concept, readable silhouette
One-line look: a creature told by its silhouette, 3–5 flat local colours + one accent, one hard cel shadow per colour, shown in a consistent turnaround with callouts, scale and swatches.

## DNA (measurable)
| axis | value |
|---|---|
| local colours | 3–5 + 1 accent; accent ≤10 % of area, on the focal point (eyes, mouth, weak spot) |
| area split | dominant 60 % · secondary 30 % · accent 10 % |
| sheet palette | ≤12 swatches including shadows; listed with hex, ordered by area |
| cel shadow | 1 per colour: hue −10…−20° (toward blue/violet), S +5…+15, V −15…−25; hard edge, no gradient |
| highlight | optional, ≤5 % area, only on wet/hard parts (eyes, claws, shell) |
| value groups | 3 (light / mid / dark), ≥25 V pts apart; reads in greyscale |
| line | none, or dark local-hue line (V15–30), never flat #000; outer weight 1.5–2× inner (2048-px sheet: outer 6–8 px, inner 3–4 px) |
| silhouette | readable black at 64 px tall; 1 dominant + 1–2 secondary masses; ≥3 hooks (horn, ear, tail, fin) visible in side AND front |
| shape mix | friendly round 60 : square 30 : triangle 10 · menace triangle ≥50 · tank square ≥50 |
| head : body | cute 1:1–1:2 · neutral 1:3 · imposing ≤1:5 |
| views | front, 3/4 front, side, back (+3/4 back; top for flyers/quadrupeds); one scale, one ground line |
| extras | size chart vs 1.8 m human or player silhouette · 2–4 callouts · 3–6 expressions/poses · swatches |

## How the pros make it (numbered, concrete)
1. Brief in 3 lines: role (prey / predator / boss / pet / pest), habitat, how it moves + 3 personality words. Saint11: "the silhouette is the prologue".
2. 20–30 black thumbnails, 64 px tall, no interior detail; vary mass placement, leg count, head size, tail shape; pick 3 → show user → lock 1.
3. Anatomy from 2–3 real animals (≈60/30/10 mashup) so joints, weight and gait are believable; mass sits over the legs; breathing/eating/attack parts must physically work.
4. Organic shape pass: S and C curves, taper on every limb/tail/horn (tip ≤40 % of base width), overlapping forms, straight-against-curve contrast; no perfect circles, no mirror-perfect sides — add one asymmetry (chipped horn, scar, uneven ear).
5. Danger reads (Saint11): long limbs, pointed edges, complicated sharp shapes, many legs → threat; soft round masses, big low eyes → safe. Use deliberately.
6. Value plan in greyscale first; then hue block: dominant body, secondary markings, accent on focus. Prey = camouflage/countershading; dangerous = warning contrast (yellow/red/black or complementary pair).
7. One light (top-left), one hard cel shadow shape per colour following form; projected shadows hard, self-shadows soft only if the whole sheet uses that rule.
8. Markings follow anatomy: stripes wrap round the form, spots cluster on the back and fade toward the belly, patterns stop at joints.
9. Turnaround: draw side first (most information), carry horizontal guides (eye, shoulder, hip, knee, ground) across all views; build the 3/4 from front + side; overlay views to check heights match ±2 %.
10. Sheet layout 16:9 or A-landscape, neutral background (#f2f0ea or #2b2b30), views row on top, callouts + expressions below, swatches + scale on the right; labels small and plain.
11. Hand-off: sheet midtones = pixel/3D ramp midtones; the cel shadow = ramp step −1; keep the swatch file as the palette source.

## Recipes (flat style)
- ore/crystal growths: flat facets in 2 tones (lit/unlit) + 1 glint shape; clusters of 3/5/7, size ratio 1 : 0.6 : 0.3, leaning outward.
- gem (eyes, cores): accent hue, 2 tones + white glint; a darker ring separates it from the body.
- metal (armour, claws, implants): 3 flat tones, one hard reflection band, light colder than shadow.
- wood (bark, stick creatures): long tapered plank shapes; grain = 2–3 sparse lines following the curvature; knots at joints.
- leather/hide: matte, 2 tones, wrinkle groups of 3 short lines at joints only.
- scales/fish: scale pattern on 20–30 % of the body (along the shadow edge), not tiled everywhere; fins with 3–5 rays; pale belly.
- cloth (gear, tribal wraps): 2 tones, folds only at compression points.
- foliage/moss/fur: scalloped clumps, 2 tones; fur as 3–5 big tufts in the silhouette, never strand texture; flowers/accents ≤5 %.
- skin: 2 tones + blush accent on nose/ears/knuckles; shadow toward red-violet.
- eyes/faces: big + low on the head = young/cute; small, high, close-set = menace; pupil shape (round / slit / none) signals species; 1 glint per eye; mouth line sets mood.

## Bad / AI-generic tells → fix
- Symmetric chibi with huge sparkly eyes, generic "cute dragon / slime / wolf with glowing runes" → start from role + real-animal mashup + thumbnails.
- Soft airbrush gradients, rim-light glow, painterly fur on a "flat" sheet → flat fills + one hard cel shadow.
- Rainbow palette, every colour saturated → 60/30/10, one accent, 3 value groups.
- Geometric primitives (perfect spheres, cylinders, triangles) → organic S/C curves, taper, overlap.
- Views that disagree (head bigger in side view, markings move) → shared guides, overlay check.
- Same weight black outline everywhere → coloured line, outer heavier than inner, or no line.
- Names like Shadowfang / Emberclaw / Voidwraith → name from biology, habitat, sound or the user's lore; or leave unnamed.

## Brutal checklist (yes/no on the sheet)
- [ ] Black silhouette readable and distinct from the rest of the roster at 64 px?
- [ ] Role (threat level, diet, movement) guessable from shape alone?
- [ ] ≤5 local colours + 1 accent; 60/30/10 split; greyscale shows 3 clear value groups?
- [ ] Exactly one cel shadow per colour, consistent light direction?
- [ ] Every limb/horn/tail tapers; at least one asymmetry; no perfect primitives?
- [ ] All views share height guides within ±2 %; markings identical across views?
- [ ] Scale chart, 2–4 callouts, swatches with hex present?
- [ ] Anatomy works (can it stand, eat, attack, move as briefed)?
- [ ] Converts cleanly to the target medium (pixel ramp midtones / Blockbench cubes)?
- [ ] Nothing in it would be the first idea a generic generator produces?

## Reference artists & models (verified)
- Pedro Medeiros (Saint11) — https://saint11.art/blog/pixel-art-tutorials/ — "Character Design 1": silhouette first, danger shapes, strong silhouette elements
- hayden8or — https://sketchfab.com/3d-models/trash-goblin-12de11a6e9394768bcd26b17d2137b04 — flat-colour, flat-shaded creature from an illustration (by Gaziter)
- dawkinsia — https://sketchfab.com/3d-models/little-creatures-b08eda634e2141efbe14c51c5196dd26 — 6-creature family with shared proportions
- juju — https://sketchfab.com/3d-models/mushroom-golem-8f2d9b29e6a240a686800452be785abd — concept-to-model fidelity (concept by Catell-Ruz)
- robindao — https://sketchfab.com/3d-models/mukmuk-the-deep-sea-murloc-8ca608db423b4909910fb05ab5c6ee92 — fish-creature anatomy and fin design
- buddysystemgames — https://sketchfab.com/3d-models/bald-pasty-bear-creature-02ac5b402f764c2385ce63fc7409c81b — two-animal mashup (bear × slug) with a working walk
- NopesCreations — https://sketchfab.com/3d-models/prowlers-f47cf250cf724f43b63d6a99a7f9398c · https://sketchfab.com/3d-models/vulris-8fb01dd0cd0f4913bef8812ef4cfbed8 — creature families in Blockbench
- Met_Sammer monsters collection — https://sketchfab.com/Met_Sammer/collections/monsters-556a033b9dd44743a9a398c5a22d6322 — curated monster shape language

## Sources
https://saint11.art/blog/pixel-art-tutorials/ · https://www.blockbench.net/wiki/guides/minecraft-style-guide (proportion → personality) · https://www.slynyrd.com/blog/2018/1/10/pixelblog-1-color-palettes · https://rocketbrush.com/blog/shape-language-in-game-character-design-how-to-make-characters-readable-and-consistent · https://www.creativebloq.com/art/digital-art/how-shape-can-make-or-break-your-character-art · Sketchfab API v3 (model metadata above)
