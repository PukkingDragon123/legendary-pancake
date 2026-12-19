# Painterly 3D, Fortiche-like technique (painterly)
Keywords: painterly, painterly 3D, painted 3D, 3D illustration, illustrative 3D, NPR, non-photorealistic, brushstroke texture, square brush, oil paint texture, painted lighting, painted albedo, diffuse only painterly, unlit painted, 2.5D texturing, projection painting, matte painting projection, chiseled planes, planar forms, gritty painterly, stylized realism, concept art in 3D, graphic novel 3D, handpaint arcane style, painterly character bust, Kuwahara, brushstroke tools
One-line look: believable mid-poly forms with chiseled planes, wrapped in a 2k painted albedo where light, shadow, lines and wear are visible square-brush strokes; looks like a concept painting that turns. Technique only: never reuse any show's characters, costumes or props.

## DNA (measurable)
| axis | value |
|---|---|
| tris | characters 20–50k mid-poly (Diamond City 48.9k, Hino 41.9k, Metal Bat portrait 28k); painterly head ~5k (Miki Bencz); props 2–15k. Mid-poly preserves "painterly quality" (80.lv Arcane env recreation) |
| textures | 2k standard ("works in any engine" — Bencz); 4k only for hero face; face/hands texel density 2–3× body |
| maps | diffuse + alpha only (Bencz) or painted albedo + flat roughness 0.7–1, specular 0; optional detail normal for cliffs/stone. Fortiche: textures and highlights painted, no procedural shading (RedShark) |
| value structure | 1 painted key (top-front, 30–45° to one side); per form 4 planes: light · halftone · core shadow · reflected light; terminator band 2–6 px @2k, harder than realism |
| saturation | terminator band +15–25% sat vs lit side (red-orange on skin); shadows −20–40% sat; neon accents ≤5% area |
| palette | 2 temperature families (warm key / cool fill) + 1 accent; 5–7 colors per material |
| hue-shift rule | lights +10–20° toward yellow; core shadow +20–40° toward teal/violet; reflected light warm (orange) inside cool shadows |
| strokes | square/flat alpha ("Shape Square Squeeze", rake for accents); fill layer + black mask, paint the mask at ~55% brush opacity, low flow (80.lv Ekko breakdown); big bold strokes first (avoids mud), small strokes only for smooth gradients; strokes wrap cross-contour; stroke edges stay visible on plane changes; smooth blends only on focal zone |
| lines | painted, freehand, slightly shaky (Fortiche bg artists): 1–3 px @2k, tapered both ends; for eyelids, creases, seams, scratches; no uniform ink outline |
| AO | painted contact shadows only, cool and soft; no visible baked-AO multiply |
| lighting at render | unlit/emission-free (Background shader) or hybrid: skin unlit, metals slightly lit; 1–2 rim lights (yellow + blue in the 80.lv Link study); specular off for NPR |
| silhouette | soft volumes cut by sharp planar edges (HPolish-style); asymmetric; tapered limbs ≥30%; readable at 64 px |
| detail distribution | face/hands 100%, torso 60%, legs/feet 30%; detail softens away from frame center; surfaces characters touch get full detail (Fortiche bgs) |
| motion | FX hand-drawn at 12 fps over 24 fps character/camera (RedShark); smear frames on fast actions |

## How the pros make it
1. Pick one "painting" target (own concept or user sketch). Match its camera: set FOV + angle, put it as background, model over it (Bencz).
2. Block silhouette and proportion first; sculpt only primary forms + major folds; flatten planes (HPolish/Flatten/planar brush) on brows, cheekbones, knuckles, armor. Small creases are painted, not sculpted (80.lv Link study).
3. Retopo mid-poly; edge loops on deformation; unique UVs, face density 2–3×.
4. Bake AO, curvature, position, normal → base light: Painter "Simple Diffuse" generator + Stylized filter, or `blender/scripts/bake_maps.py` light map (a lit bake of the review rig).
5. Paint (Photoshop / 3D-Coat / Substance / Blender texture paint): fill material bases → block the biggest value shapes (squint) → add values slowly → mid forms → details last. Use the final-feel brush from minute one (wrong brush = blurry for hours — Bencz). Square alpha, opacity down, flow low; redo rather than over-blend.
6. Color pass: complementary hues in shadows, warm bounce, saturated terminator; hue-jitter brush (Color Dynamics, apply-per-tip off, small H/S/B jitter) for subtle shifts.
7. Lines & accents: freehand shaky lines, scars, freckles, stitches, painted spec glints (1–4 px) on wet/metal.
8. Unify: one global filter/sharpen pass (Painter stylized filter or Kuwahara-like node, intensity low) — strokes must survive.
9. Hair: big clumps (CurveTube/ribbons), each clump own color; painted strand strokes on top; 1–2 bent alpha cards with inverted faces for silhouette wisps (Bencz).
10. Environments: build simple 3D set, project matte paint onto it; painted diffuse replaces base color; decals for color accents; cel-ish foliage silhouettes from square + pointed leaf alphas (80.lv env).
11. Present: unlit + rim; Sketchfab sharpness + vignette; make a thumbnail shot that sells the painting (Bencz). Blender: Shader-to-RGB toon is EEVEE-only (no GPU here) → bake light into albedo instead.

## Shape & color recipes
- Skin: peach mid → red-orange terminator (most saturated) → mauve/teal core shadow → warm bounce under jaw; blush on nose, ears, knuckles; 1-px dark line in eyelid crease, tapered.
- Hair: dark cool base → 2–3 lighter clump planes → 1 sharp painted sheen band per clump, broken; tips lighter/warmer.
- Metal: high contrast, low sat; painted streak reflections along form (long strokes), rust/oxide in cavities, chipped bright edges only where key hits.
- Leather: dark warm; scuffed lighter edges with dry-brush; creases as painted lines + small highlight lip.
- Cloth: 2–4 big folds; flat-ish planes with crisp shadow shapes; pattern hand-painted, distorted by folds.
- Stone/brick: blocky chiseled forms; painterly treatment over photo-source detail; sharpen near focal, soften away (80.lv env).
- Glass/neon: emissive core + painted halo strokes outward; saturated only here.
- Foliage: cel-shaded silhouettes; square/pointed leaf alphas; no uniform round clumps.

## Bad / AI-generic tells → fix
- Airbrushed smooth gradients (smart-material look) → square brush, discrete value planes.
- Procedural grunge tiled everywhere → painted marks that follow form and story.
- Strokes all same size/direction → big-to-small hierarchy; cross-contour direction per form.
- Photoreal specular blobs from scene lights → specular 0, paint the glints.
- Plastic anime-glossy face, big glossy eyes, symmetric smile → planar face, asymmetric expression, painted eye wetness 1–2 px.
- Rainbow neon / too many hues → 2 temperature families + 1 accent.
- Copying a known show character's design, hair, or costume → original design; borrow technique only.
- Black outlines everywhere → painted tapered lines only where form turns or overlaps.
- Detail equal head to toe → focal falloff 100/60/30.

## Brutal checklist (yes/no on a render)
- [ ] Individual strokes visible at 100% zoom on ≥50% of surface, yet form reads at 25%?
- [ ] One light direction, identical on every part?
- [ ] Terminator band more saturated than lit side?
- [ ] Shadows cooler (hue shifted ≥20°) than lights?
- [ ] Planar facets visible on brow/cheek/knuckle/armor?
- [ ] Face carries ≥2× the detail of feet?
- [ ] No tiling noise or smart-material grunge visible?
- [ ] Lines taper and vary in weight?
- [ ] Still correct with scene lighting OFF?
- [ ] Rim/value contrast separates silhouette from background?
- [ ] Design is original (nothing from a show's cast)?

## Reference artists & models (verified via Sketchfab API; study technique, never copy designs)
- cordero (Miki Bencz) — Phoenix https://sketchfab.com/3d-models/phoenix-84c54063857f4b01a31cec401140f111 · Ghost https://sketchfab.com/3d-models/ghost-f0f3466e0d984e4ca06b7aa36032baf3 — painted light, diffuse + alpha only.
- KenyBigny — Diamond City https://sketchfab.com/3d-models/diamond-city-e9345012f5284609a77c8b05532abeb5 — 48.9k tris, hand painting pushed toward the series' look; staff pick.
- violaine — Metal Bat portrait https://sketchfab.com/3d-models/metal-bat-opm-but-make-it-arcane-4673327bc1e14e518e1f1d6bcde0c64b — 100% Blender, square-stroke skin.
- nicolekeane — Matilda https://sketchfab.com/3d-models/matilda-7ddedfb652bd4ea091bc3de27f98fc02 — 56.8k tris, ONE texture, simple shapes + painterly palette (Maya/ZBrush/Mari/PS).
- tsabszy — 3d Illustration Study https://sketchfab.com/3d-models/3d-illustration-study-02a8f77f1608402bac73f02af3af0852 — illustration-to-3D, painterly hair.
- olmopotums — The Noble Craftsman https://sketchfab.com/3d-models/the-noble-craftsman-0e8ff87ffaa24731b2474badebca870d — painterly at 7k tris.

## Sources
https://redsharknews.com/why-netflixs-arcane-looks-so-good-how-fortiche-ramped-up-the-animation-pipeline · https://80.lv/articles/arcane-artists-show-how-they-combine-traditional-art-3d-for-backgrounds · https://80.lv/articles/recreating-a-painterly-arcane-environment-in-unreal-engine · https://80.lv/articles/how-to-make-a-reimagination-of-zelda-s-link-with-the-iconic-arcane-style · https://80.lv/articles/learn-how-to-recreate-arcane-s-ekko-with-substance-3d-blender · https://80.lv/articles/how-to-make-3d-models-look-like-2d-paintings/ · https://80.lv/articles/2d-sketch-in-3d-painting-techniques/ · https://80.lv/articles/learn-how-to-create-painterly-style-lighting-in-blender/ · https://awn.com/animationworld/unveiling-arcane-conversation-pascal-charrue-and-alexis-wanneroy · https://studio.blender.org/tools/addons/brushstroke_tools
