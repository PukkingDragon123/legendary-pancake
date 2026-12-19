# Detailed Blockbench HD (blockbench-hd)
Keywords: blockbench hd, 32x texture, 64x, hd minecraft model, model engine boss, geckolib, animated blockbench creature, blockbench weapon pack, anime blockbench character, low poly pixel art 3d, per-face uv, inflate layer, alpha plane hair, cross planes fur, emissive texture, bloom eyes, tapered cube chain, secondary motion tail, boss attack animation, pixelart3d, mcmodels boss, cubes and planes only
One-line look: cube-built bosses, weapons, creatures and anime characters at one locked 2×–8× texel density, painted ramps, alpha-plane hair/fins, sparse emissive accents, physics-driven animation.

## DNA (measurable)
| axis | value | measured on |
|---|---|---|
| density tiers (pick ONE per model) | 2× = 32 px/block (crisp pixel-HD) · 4× = 64 · 8× = 128 (painted) | youngwork trident 32.0 on all faces; Iono ~31.6; Gyutaro 128.0 |
| colours per texture | pixel styles (1×–2×) 9–120 (trident 9, Komi 25, drake 103); painted-HD 1–6k | Gyutaro 1130 @1024²; Succubus 5579 @256² |
| texture size | 128²–256² at 1×–2×; 1024² only at 8× | 10 downloaded models |
| tris | weapons 130–900 · creatures 550–2.1k · bosses 1.1k–5.4k · anime chars 550–9k | same |
| bones/nodes | creatures 60–320; tails/necks as 4–6-link chains | Succubus tail1–5, drake 322 nodes |
| clip set (boss) | 16–18 clips: idle×2, walk×2, run, jump start/air/end, spawn, death, attack×2–3, AOE, charge, grab, recoil | Succubus 16, Leathern Drake 18 |
| clip lengths | idle 2–3 s · walk 2–3 s (big quadruped) · run 0.5× walk · jump start/end 0.5–0.62 s · attack 1.5 s · AOE 2.25 s · death 1.5 s · spawn 1.0 s | glTF times |
| export bake | glTF samples at 24 fps (len×24+1 keys) | drake 3.0 s → 73 keys |
| inflate | 0.25–0.5 for armour/cloth layers; 0.01–0.05 z-fight; never >1 | vanilla skin layers |
| emissive share | ≤5–10 % of texels (eyes, runes, cores, cracks) | rule (keeps glow a focal accent) |
| outline/linework (anime cel) | near-black #1a1a1b lines + 4–5 pastel fills | Iono (23 colours) |

## How the pros make it (numbered, concrete)
1. 3–5 silhouette thumbnails → user picks → block-out with a root bone; snake_case unique bone names; pivots on joint centres; parent proximal→distal; build right side, mirror (Flip X renames _right/_left).
2. Lock density before texturing: set texture size = (unwrapped area at chosen px/block), per-face UV, Auto UV on. Every face same density; only flat single-colour faces may differ.
3. Organic forms from cubes: taper chains (each link −1 unit, rotated 8–25° from the previous) for horns, tails, tentacles, fingers; offset layered plates for armour; one cube may break the silhouette per area — never uniform sausage tubes.
4. Alpha planes: 0-thick cube, 2 faces, render_sides "double", binary alpha (0/255); hair strands, fins, wing membrane, fur tufts, flames, slash VFX; cross two planes at 90° for volume; float 0.01 off surfaces.
5. Inflate for outer shells (cloak, armour, hair cap) keeps UV intact; never inflate to fake roundness (mixel).
6. Paint order: flats per part (bucket "cube") → contact AO 1–2 px where cubes meet/overlap → form light top/front, darker bottom/back → material (bands, scales, grain) → 1-px top-edge highlight + 1-px bottom-edge shadow per face (fake bevel, Grafisch-style) → emissive layer → clean-up.
7. Emissive (Blockbench guide): duplicate texture → render mode Emissive → apply it → eraser at opacity 1–247 over the glow pixels (partial erase = glow) → re-apply the main texture; Sketchfab: export emission map with Flip Y; Blender: base colour → Emission; Bedrock: `entity_emissive(_alpha)` material — glow ∝ pixel transparency (partially erase, never to 0 %), texture as .tga.
8. Bosses: 3 read levels — 64-px silhouette with ONE dominant feature (horns/wings/weapon/shell), 2–3 colour zones at mid, runes/scratches only on the focal 20 %.
9. Weapons: read on the diagonal; blade 1–2 thin cubes + 1-px edge highlight on the cutting edge; guard/pommel chunky (2–3× blade thickness); emissive only in runes/gem.
10. Anime chars: either 2× flat cel (pastel fills, dark linework, 1-px cyan/white rim accents) or 8× painted; face = plane(s) on head front, eyes 3–5 px tall at 2× with 1-px catchlight; separate eye/mouth planes or texture frames for expressions; hair = 4–10 layered cubes + alpha-plane bangs, rotated 10–30°.
11. Animation = physics: anticipation 25–35 % of attack, strike 10–15 %, recovery 50–60 %; chains lag 0.04–0.1 s per link with amplitude ×1.2–1.5 toward the tip; settle with 1–2 overshoots; nothing linear except machines.

## Recipes (2× unless noted)
- ore: 3–7 crystal cubes rotated 10–35° out of a rock lump; 5-step ramp per crystal, emissive core 1–2 px, rock 3 greys.
- gem: separate facet cubes or painted facets; 7 slots: deep shadow, shadow refraction (bright spot on the shadow side), shadow, mid, light, light reflection, point glint.
- metal: banded ramp dark-light-dark; light tones colder/desaturated, darks warmer/saturated; 1-px specular on top edges; 1–3-px scratches.
- wood: grain along the long axis, end-grain rings on cut faces; 3–5 tones; darker, redder at joints.
- leather: grip wraps = diagonal 1-px bands every 2–3 px, 2 tones; stitches on seams.
- scales/fish: rows offset half a scale; scale = 2–3 px "U" with a lit top lip; dark saturated back → pale belly.
- cloth: cape = alpha plane with 2–3 sway bones; soft shadows only, no highlights; hem 1 px darker.
- foliage/fur: crossed alpha planes; tips lighter, hue toward yellow (+10–20°); roots AO.
- skin: 3–5 tones; warm shadow h5–15 S+15; lips/knuckles 1 step redder.
- eyes/faces: monsters = emissive eyes, 1–2 px; anime = upper lash dark 1 px, iris 2-tone, catchlight 1 px white.

## Bad / AI-generic tells → fix
- Two densities on one model (blurry 16× limbs on 64× torso) → re-UV to one tier.
- Thousands of colours at 2× / smudged painted look on pixel-HD → quantise to ≤120, hand-place clusters.
- Uniform cube "sausages", perfect symmetry, T-pose-stiff idle → taper chains, one asymmetry, weight shift.
- Spikes-everywhere "dark lord" boss, glowing everything (>15 % emissive) → one dominant feature, glow ≤10 %.
- Bones named bone2/cube → semantic snake_case names.
- Floating parts, z-fighting faces, alpha planes with half-transparent fuzz → snap pivots, inflate 0.01, binary alpha.
- Linear keyframes on organic motion, all parts moving in sync → catmullrom/bezier, phase offsets, overlap.

## Brutal checklist (yes/no on a render)
- [ ] One texel density across all textured faces (±5 %)?
- [ ] Black-fill silhouette has one dominant, nameable feature at 64 px?
- [ ] Taper and asymmetry present on every limb/horn/tail chain?
- [ ] Colours within tier (≤120 pixel-HD) and every ramp hue-shifted?
- [ ] Emissive ≤10 % of texels, placed only on story points?
- [ ] No z-fighting, gaps or floating cubes in turntable?
- [ ] Alpha planes binary and double-sided where seen from both sides?
- [ ] Idle breathes, chains lag the parent, attack has visible anticipation?
- [ ] Clip lengths within the measured ranges?
- [ ] Next to the user's anime .bbmodel, does it share density, ramp and outline rules?

## Reference artists & models (verified via Sketchfab API)
- wackyblocks — https://sketchfab.com/3d-models/mx-r1-dinosaur-battle-robot-39f419922a524743a5ed447b019978e5 — hard-surface HD, 679 likes; weapons: https://sketchfab.com/3d-models/leaf-sword-d582717c51a94f72b1f3cb21e05018ef
- IBarysta — https://sketchfab.com/3d-models/genshin-weapons-vol3-6d0d07b13ebc4868b5d8d2c0a38f05ca — ornate weapon silhouettes in cubes
- ArtsByKev — https://sketchfab.com/3d-models/minecraft-weapon-attack-vfx-blockbench-4ec9286a04cb4eb5965821ecc7e47b12 — 23 attack/VFX clips, slash alpha planes
- SuccubusInSc — https://sketchfab.com/3d-models/succubus-boss-for-model-engine-b08267e80373482887f978748bdd274c — 16-clip boss set, tail chain
- drageondb — https://sketchfab.com/3d-models/leathern-drake-blockbench-021865367838492a9839c64c6f3cb984 — 18 clips, 16 px/block, IK tail locator
- kats43434 — https://sketchfab.com/3d-models/skeleton-drgaon-58f8d253accb4bebacbf65c8a4af4b24 — 17-colour bone ramp, 4.7k tris of thin cubes
- iJUNE — https://sketchfab.com/3d-models/free-demon-slayer-gyutaro-f7bed18372b64985a8df149e2902c669 — 8× painted anime (1024², 128 px/block)
- MauLunaNova — https://sketchfab.com/3d-models/lowpoly-iono-c7aab6dbc7474cabb9647ed06d2a0a99 — 2× flat-cel anime, 23 colours
- okkoinu — https://sketchfab.com/3d-models/the-green-prince-hollow-knight-silksong-7237a775dc854283bf8dfb57513a3a81 — character from cubes + planes only
- NopesCreations — https://sketchfab.com/3d-models/soul-ripper-3180227406aa48c8a97c7da1a474f483 — 7-clip boss; creatures https://sketchfab.com/3d-models/draugrim-30cc2534482645eca0909bd365606cdc
- Met_Sammer monsters — https://sketchfab.com/Met_Sammer/collections/monsters-556a033b9dd44743a9a398c5a22d6322 — shape language for bosses

## Sources
https://www.blockbench.net/wiki/guides/emissive-textures-renders · https://www.blockbench.net/wiki/guides/bedrock-modeling · https://www.blockbench.net/wiki/guides/animation-expressions · https://www.blockbench.net/wiki/guides/blockbench-overview-tips · https://saint11.art/blog/pixel-art-tutorials/ (Gems, Metal) · Sketchfab API v3 glTF downloads of the models above (texel density, colour counts, clip lengths measured)
