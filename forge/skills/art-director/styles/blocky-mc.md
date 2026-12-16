# Minecraft-Faithful Blocky (blocky-mc)
Keywords: minecraft vanilla style, blockbench java block model, bedrock entity, 16x16 texture, 16x resource pack, 1 texel per unit, box uv, per-face uv, vanilla mob proportions, cuboid model, low element count, top-left light, hue-shifted ramp, selective outline item, tiling block texture, 3x3 tiling test, no mixels, ore block, item display transforms, cullface, mcmodels prop, voxel furniture pack, faithful 16x, jappa style
One-line look: few cuboids, every texel = 1/16 block, 4–16-colour hue-shifted textures; geometry carries shape, texture carries detail.

## DNA (measurable)
| axis | value | measured on |
|---|---|---|
| texel density | exactly 16 px/block (1 texel = 1 BB unit) on ≥95 % of faces | Grafisch hovercraft 960/984 faces @16.0; VoxelBear 77 % @16.0 |
| block-model elements | median 2, p90 8, max 22 | 348 vanilla block models (26.4 jar) |
| planes / rotated / sub-1px | 37 % planes · 25 % rotated · 9 % sub-1px dims | same |
| rotation angles | ±45 (205), ±22.5 (71), rare −67.5/−90; 1 axis | same |
| mob cubes | 6–20 (player 6 + 6 overlay layers) | vanilla rigs |
| block texture | 16², 4–10 colours (stone 4, planks 7, ore 9–10) | vanilla |
| block value span | base V 15–36 pts (stone 41–56, planks 40–76) → quiet tiling; ore specks jump ≥40 | vanilla |
| item texture | 16², 6–16 colours, coverage 23–66 %, value span ≥50 (iron 21–100) | 18 vanilla items |
| item outline | 1 px, darkest hue-shifted tone of own material (gold h20 s98 v46), black only on handles/eyes | vanilla |
| orphans (8-neighbour) | 3–8 % of opaque px, all deliberate glints/specks | vanilla items mean 6.5 % |
| entity texture | 64² (64×32 legacy); 128² big mobs; modern mobs 15–20 colours | warden 18, camel 19, breeze 15 |
| engine face shade | top 100 %, N/S 80 %, E/W 60 %, bottom 50 % → never bake opposing AO | Java renderer |

## How the pros make it (numbered, concrete)
1. Format: Java Block/Item for props, Bedrock or Modded Entity for mobs; grid 1 unit; north = front; centre on X/Z.
2. Geometry = silhouette only. Round things (barrel, cake, pumpkin, log) = ONE cuboid; slopes = ONE element rotated 22.5/45°, never stair-steps; rows of rotated cubes forming a curve are off-style.
3. Thin/complex parts (leaves, chains, bars, fins, whiskers) = plane (2 faces) + fully transparent pixels, not many tiny cubes.
4. No mixels: no element <1 unit except a justified 0.5 accent (≤10 % of elements); inflate only for outer layers (hat 0.5, jacket/sleeves/pants 0.25) or z-fight fixes (0.01).
5. UVs: blocks/items per-face + Auto UV (zero stretch); entities box UV with integer sizes. Box layout for W×H×D at (u,v): east [u,v+D] D×H · north [u+D,v+D] W×H · west [u+D+W,v+D] · south [u+2D+W,v+D] · up [u+D,v] W×D · down [u+D+W,v]; footprint (2D+2W)×(D+H).
6. Texture order: midtone per part (bucket, "cube" fill) → 1 shadow + 1 highlight → tiling check on a 3×3 wall while only 2–3 shades exist → add shades to 4–6 per ramp → material marks → remove banding/pillow → glints last.
7. Light: items from top-left; entities top + front faces brighter than bottom + back, per face AND between faces.
8. Item orientation: tools/weapons 45°, tip top-right, grip bottom-left; fish head bottom-left; food 3/4 from top-left. Fill the 16² diagonal.
9. Handheld display (vanilla `item/handheld`): 3rd-person R[0,-90,55] T[0,4,0.5] S0.85 · 1st-person R[0,-90,25] T[1.13,3.2,1.13] S0.68.
10. Vanilla proportions (px): player head 8³, body 8×12×4, arms 4×12×4 (slim 3), legs 4×12×4 = 32 tall · creeper body 8×12×4, legs 4×6×4 · pig body 10×16×8, head 8³, legs 4×6×4 · cow body 12×18×10, head 8×8×6, legs 4×12×4. The player is bulky: size doors/chairs/tools to that body.
11. Biome-tinted parts (leaves, grass) are painted greyscale, 4 tones, tinted in-engine.
12. Java 26.x parses multi-axis free rotation `{"x","y","z","origin"}`, but the vanilla look stays single-axis 22.5° steps; free angles = HD style.

## Recipes (16× unless noted)
- ore: stone base 4 greys V41–56 S0 + 5–6 ore colours in 3–5 clusters of 2–4 px; each cluster: dark rim px bottom-right, 1-px glint top-left; ore V ≥ stone V+40.
- gem: ~10 colours; outline = darkest tone, hue-shifted (diamond h171 v37 → body h184 v60); flat facets; 1–2 px white glint; cool gem may take a warm highlight (amethyst glint h57 s16).
- metal: 8 colours; 2-tone outline (gold h20 s98 v46 + h31 v70); hue +8…+17°/step toward yellow; top step S≤12 V100; iron = pure greys V21→100.
- wood: planks 7 colours h36–37 S48–57 V40–76; 4 boards × 4 px; seams 1 px dark; grain dashes 2–4 px; log top = rings, sides = vertical bark streaks.
- leather: h20–30 S45–60, 3–4 tones; stitches = 1-px dashes every 2 px; matte, no white glint.
- scales/fish: 6–15 colours; countershade: dark saturated back, light desaturated belly (cod V42→84, S60→19); eye 1 px dark; fins 1–2 px lighter, desaturated.
- cloth/wool: 3–4 tones, soft shadows, no highlights, no noise; folds = 1-px darker dashes radiating from pinch points.
- foliage: greyscale 4 tones V41–74, alpha holes 30–35 % of the 16², clusters 2–3 px.
- skin: 3–4 tones h20–30; shadow shifts to h10–15 with S+10; no outline inside faces.
- eyes/faces: on an 8-px face eyes are 1×2 or 2×2 px; pupil 1 px; whites off-white (V≤90); mouth ≤1 px tall; zero anti-aliasing.

## Bad / AI-generic tells → fix
- Smooth gradients, airbrush, photo-noise on 16² → posterise to ≤16 colours, re-place clusters by hand (cluster ≥2 px).
- Per-pixel random noise "texture" → value variation only in deliberate 2–4 px clusters; orphans 3–8 %.
- Stair-stepped slopes / sphere made of 20 cubes → one cuboid or one rotated element + alpha cut-out.
- Mixed texel sizes (32× face beside 16× face) → re-UV everything to 16 px/block.
- Black outline everywhere, pillow or pancake shading → coloured selective outline, light from top-left, follow form.
- Stretched/squashed UVs → Auto UV, integer element sizes.
- Over-saturated highlights (S>60 at V>90) → top step S≤20.
- Generic symmetric "fantasy prop" → one asymmetry, chipped edges, a story mark (nail, crack, patch).

## Brutal checklist (yes/no on a render)
- [ ] ≥95 % of faces at 16 px/block (no stretched or doubled texels)?
- [ ] Element count ≤8 for a block prop, ≤20 for a mob, none <1 unit without reason?
- [ ] Black-fill silhouette readable at 32 px tall?
- [ ] Every ramp 3–6 tones, hue shifted ≥6°/step, top step S≤20?
- [ ] 3×3 tiling wall shows no repeating artefact (blocks)?
- [ ] Item readable at 1× on the #8b8b8b slot grey and on #1a1a1e?
- [ ] Light direction identical on every face and every asset of the set?
- [ ] Orphan pixels 3–8 %, each a deliberate glint/speck?
- [ ] Proportions match the vanilla player/mob scale?
- [ ] Placed beside vanilla mobs, does it look native (not imported)?

## Reference artists & models (verified via Sketchfab API)
- Grafisch — https://sketchfab.com/Grafisch — strict 16 px/block on vehicles/buildings; flat fields + 1-px bevel lines; Retro Garage https://sketchfab.com/3d-models/retro-garage-498a9905fe914df28a8d07ce1dea9637
- VoxelBear — https://sketchfab.com/3d-models/wardrobe-minecraft-room-a8018a6a1945498cbf94f7e400c7598d — 16 px/block, 10–24-colour textures, warm wood ramps (S drops 85→75 as V rises)
- VoxelBear — https://sketchfab.com/3d-models/magick-farm-garden-stuff-minecraft-pack-61fcd27e9ef14ef6977d92fc5ce4308e — 16² food/crop textures, 3–24 colours
- ShizuArt — https://sketchfab.com/3d-models/small-workbenches-vol2-5d52b7dcb7244c97a323507a458d3aa9 — animated Java station props, set consistency
- workshop_six — https://sketchfab.com/3d-models/big-medieval-doors-gates-b48e2f7720254cb6bd79990de5b5d3e1 — modular 2×3 / 3×5 Java props
- swuei — https://sketchfab.com/3d-models/quest-board-remake-16x-660c5a0c6c984275b00e1e8aedf2867c — vanilla-density medieval prop
- bunnua — https://sketchfab.com/3d-models/bmo-059e096c170d4cccae581932ac65b29c — vanilla-style character in 60 faces
- Company0fWolves collection — https://sketchfab.com/Company0fWolves/collections/blockbench-854493205a42413ea560b46e1237ef1d — curated range to compare against

## Sources
https://www.blockbench.net/wiki/guides/minecraft-style-guide · https://www.blockbench.net/wiki/guides/blockbench-overview-tips · Minecraft Java 26.4 client jar (assets/minecraft/models + textures, measured with Pillow) · https://minecraft.wiki/w/Tutorial:Models · Sketchfab API v3 downloads of the models above (texel density from glTF/OBJ UVs)
