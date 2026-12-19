# Pixel Items & Medieval UI (pixel-items-ui)
Keywords: 32x32 pixel icon, rpg item icon sheet, ore icons, gem icons, raw ore chunk, ingot, freshwater fish pixel, fishing game icons, food icons, weapon icons, inventory icon, medieval pixel ui, wood frame ui, parchment panel, iron plate ui, gold button, book ui, 9-slice, 3-slice, button states, pixel font, inventory slot, hue shifting, selective outline, aseprite, integer scaling
One-line look: crisp 32² icons from a shared hue-shifted palette, top-left light, coloured selective outline, one deliberate glint; UI = hand-drawn 9-slice wood/parchment/iron/gold at integer scale.

## DNA (measurable)
| axis | value | source |
|---|---|---|
| icon canvas | 32² (live area 28–30 px, 1–2 px margin); 16² family = halve all counts | vanilla 16²; Slynyrd items |
| colours per icon | 8–20 at 32² (vanilla 6–16 at 16²; Slynyrd ≤6 at 16²) | measured / Pixelblog 24 |
| sheet palette | 32–64 shared colours; 5–9 steps per ramp, ≤20° hue shift/step | Slynyrd Pixelblog 1 |
| coverage | 35–65 % of canvas opaque | vanilla 23–66 % |
| value span | ≥50 V pts per icon (dark outline → glint) | vanilla gold 46–100, iron 21–100 |
| outline | 1 px, selective: darker than object AND background; dark side darkest | Lospec outlines pt 2 |
| orphans (8-neighbour) | ≤5 % at 32² (vanilla 16²: 3–8 %); only glints, eyes, specks | measured |
| light | top-left 45°, identical on every icon of a sheet | MC style guide |
| UI scale | integer only ×2–×6; design at 480×270 (×4 = 1080p) or 640×360 (×3) | rule |
| 9-slice border | 3–8 px at 1× (MC button 200×20, border 3); corners carry detail, centre plain | MC 26.4 mcmeta; Saint11 |
| bevel | raised: 1 px light top/left, 2 px dark bottom, 1 px right; recessed slot: dark top-left, light bottom-right | MC button/slot pixels |
| slot | icon + 2 px (MC 18² for 16²) → 34–36² for 32² icons | MC inventory |
| panel palette (MC) | 6 colours total: #c6c6c6 face, #ffffff/#555555 2-px bevel, #000 1-px outline, slot #8b8b8b + #373737/#ffffff | inventory.png |
| button states | normal · hover (MC: outline #000→#fff, face +6/255) · pressed (content 1 px down, bevel inverted) · disabled (MC: flat, face #2c2c2c) · focus ring | MC widgets |
| font | cap height 5 px (small) / 7 px (MC 8-px cell); 1-px tracking; shadow +1,+1 at 25 % brightness | MC font |

## How the pros make it (numbered, concrete)
1. Family first: fix grid (e.g. 5×5 of 32² + 2-px gutters), palette, light, outline rule and orientation on ONE sheet; draw 3 anchors (lightest, darkest, busiest) and lock them before the rest.
2. Silhouette in 1 colour; must be nameable at 1× in 0.5 s. Tools/weapons 45° tip top-right; fish horizontal facing left (or 45° head bottom-left); ores/gems centred, 3/4 top view.
3. Flats (one midtone per material) → 1 shadow + 1 light → widen ramps to 4–6 tones → selective outline → hand AA on curves only → material marks → glint (1–3 px) last.
4. Ramps: lighter steps hue toward yellow, darker away from it, 8–15°/step; S peaks at midtone, top step S≤20 (Slynyrd: never high S + high V together).
5. Gems (Saint11): 7 slots — deep shadow, shadow refraction (bright spot on the dark side), shadow, mid, light, light reflection, point glint; facets are solid planes, no gradients.
6. Metal (Saint11): lights colder and less saturated, darks warmer and more saturated; bands dark-light-dark; strong back light; scratches tell history.
7. Idle animation as a system (Slynyrd): currency/gems shine, floating items bob, ground items bounce; 4–8 frames; food never shines.
8. 9-slice (Saint11): sides tile to the corners and to themselves; detail in corners, little on edges/centre; stretch only very low-detail boxes; bars/dividers = 3-slice; randomise edge tiles in code for variety.
9. Text sits on parchment in dark brown (≈h25 s60 v25), never #000; never anti-aliased TTF at fractional size.

## Recipes
- ore (raw chunk): rock lump 3–4 desaturated tones + 3–6 embedded crystals of 2–5 px, each with its own 3-tone ramp + 1-px glint; rock outline dark grey-brown, crystal edges may break the outline.
- gem: 7-slot ramp above; table facet lightest flat plane; 1 point glint + 1 reflection px; cool gems get a warm glint pixel (h50–60 s15).
- metal (ingot/blade): banded ramp, 2-tone outline; edge highlight 1 px along the cutting edge; gold = h20 s95 v45 → h55 s12 v100 (5–7 steps); iron h205–220 S5–12.
- wood (handle/frame/planks): grain along the long axis, 3–4 tones h20–35, knots 2–3 px; darker + redder where boards meet; brass nails 2×2 with 1-px glint.
- leather: h18–30 S45–60; grip wrap = diagonal 1-px bands every 2–3 px; stitches 1-px dashes; soft wide light, no white.
- scales/fish: back dark saturated → belly pale desaturated (S −40, V +35); lateral line 1 px; scales = staggered 2×1 light dashes on the mid-body only; fins 1–2 tones lighter with 1-px rays; eye 2×2 dark + 1-px glint; species read by silhouette + 1 signature mark (trout spots, perch bars, pike snout).
- food: 3/4 top view; one crisp spec on wet/glazed parts only; crumbs as 1–2-px clusters.
- cloth/parchment: parchment h35–45 S15–30 V78–92; burnt edge h25 S40 V55–65, 2–3 px; cloth soft shadows only.
- foliage/herbs: leaf clusters 3–5 px, shadow h150–170, light h70–80; stems 1 px.
- skin/eyes (creature drops, portraits): shadow toward red-magenta (−10°, S+10); eyes = 2×2 iris + 1-px white-ish glint (V≤95).
- UI wood frame: 2 planks per side, grain along the frame, corner joints darker; rivets 2×2 or 3×3 at corners.
- UI iron plate: h200–220 S6–14 V30–75; 1-px bright top bevel, 2-px dark bottom; rivets with top-left glint.
- UI gold button: face h42 S75 V85; dark rim h25 S85 V45; light h55 S25 V100; pressed = face one step darker, label 1 px down.
- UI book: leather cover + gold corner caps; pages h40 S12 V95; page-edge stripes 1 px alternating 2 tones.

## Bad / AI-generic tells → fix
- Soft gradients, blur, mixed pixel sizes, non-integer scaling → native 32², integer scale, hard pixels only.
- Pillow shading (concentric dark rim) → light from top-left, shadow mass bottom-right.
- Black outline on everything, outline lighter than background → selective outline darker than object and BG.
- Banding (parallel staircase rows of ramp tones), jaggies (uneven diagonal segments) → re-segment lines (1-1-1, 2-2-2), break bands.
- Noise texture / random orphan pixels → 2–4-px clusters, orphans ≤5 %.
- Each icon a different light/angle/palette → one sheet, one palette, one light.
- Ornate filigree everywhere on UI, detail in 9-slice centre → corners only; centre calm.
- Generic gem-sword-potion set with no identity → one signature motif per family (shape cut, material, glyph).

## Brutal checklist (yes/no at 1× and 3×)
- [ ] Every icon nameable at 1× in 0.5 s on dark, slot-grey and parchment backgrounds?
- [ ] All icons share palette, light direction, outline rule, orientation and margin?
- [ ] Colours per icon 8–20, ramps hue-shifted, top step S≤20?
- [ ] Outline darker than both the object and every background used?
- [ ] No banding, pillow shading, jaggies; orphans ≤5 % and deliberate?
- [ ] Gems show shadow refraction; metals show banded, cold-light reflections?
- [ ] 9-slice tiles with no seam at 3 sizes (×1, ×3 width, ×7 width)?
- [ ] All button states present and distinguishable in greyscale?
- [ ] Text crisp, integer-scaled, ≥4.5:1 contrast on its panel?
- [ ] Set looks drawn by one artist, side by side with the user's reference sheets?

## Reference artists & models (verified)
- Pedro Medeiros (Saint11) — https://saint11.art/blog/pixel-art-tutorials/ — Gems, Metal, Wood, Outlines, UI 9-Slice, Shading cards
- Raymond Schlitter (Slynyrd) — https://www.slynyrd.com/blog/2018/1/10/pixelblog-1-color-palettes · https://slynyrd.com/blog/2019/12/21/pixelblog-24-items — ramps, item sets, idle systems
- Lospec outline articles — https://lospec.com/articles/pixel-art-outlines · https://lospec.com/articles/pixel-art-outlines-part-2-using-color — line segments, selective outline
- Mojang vanilla GUI/items (Java 26.4 jar) — measured bevels, slot, button states, item ramps
- bevanmckechnie — https://sketchfab.com/3d-models/low-fi-loot-crate-4d4cbb56c8f741f98c033ed037839272 · https://sketchfab.com/3d-models/low-fi-cherry-pie-0424d366174947cb822ce30492493d92 — tiny pixel textures that read as icons in 3D

## Sources
https://www.blockbench.net/wiki/guides/minecraft-style-guide · https://saint11.art/blog/pixel-art-tutorials/ · https://www.slynyrd.com/blog/2018/1/10/pixelblog-1-color-palettes · https://slynyrd.com/blog/2019/12/21/pixelblog-24-items · https://lospec.com/articles/pixel-art-outlines-part-2-using-color · https://michafrar.gumroad.com/l/pixel-logic (chapters: line art, AA, colour, readability, dithering) · Minecraft 26.4 jar textures/gui (Pillow measurements)
