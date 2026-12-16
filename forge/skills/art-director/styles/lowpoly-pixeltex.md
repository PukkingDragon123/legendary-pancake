# Low-poly with pixel textures (lowpoly-pixeltex)
Keywords: low-fi, lowfi, low poly pixel art, pixel texture, pixeltexture, pixel-texture, pixelart3d, pixel art 3D, aseprite texture, DB32 palette, 32x32 texture, 64x64 texture, nearest filtering, PSX, PS1 style, psx-graphics, retro 3D, 256fes, low-res texture, chunky low poly, VR low poly, boomer shooter props, retro props, low poly creature, pixel prop, blender aseprite
One-line look: chunky meshes of a few hundred tris wrapped in tiny hand-placed pixel textures (32–256 px) with a fixed palette, one texel size everywhere and nearest filtering; every pixel is a decision, geometry only carries silhouette.

## DNA (measurable)
| axis | value (Sketchfab API on seed bevanmckechnie + top-72 per tag) |
|---|---|
| tris: tiny prop | 40–250 (Retro Computer 80 faces, walkie-talkie 92, barrel 92, box pallet 178, Isopod "124 tris") |
| tris: prop/weapon | 250–1k (Laser Pistol 624, Skull 620, Burger 1k) |
| tris: character/boss | 700–4.5k (Stalker Robot 690, Reception Security 1.4k, Spider Tank 2.6k, Gold Leader 3.7k, Mad Scientist 4.4k) |
| tris: room kit / level | 1–3k room (Chaotic Office 1k, Pixel Bathroom 2.6k); 30k full level (Pixel Canals). Tag medians: pixeltexture 808, lowfi 1,024, psx 4,092. Sketchfab faceCount can be 2× the stated tris (Isopod 124 → 248 listed) |
| texture size | 32² (Isopod) · 64² · 128² · 256² (bathroom: two 256² + two 64²); power of two; one sheet per asset or per kit |
| texel density | ONE pixels-per-metre per game, ±10% (bevan re-made his burger only because its TD was lower than other items). House default 32 px/m; 16 px/m = Minecraft-like; 64 px/m = hero/VR hand items |
| maps | albedo only (+ binary alpha); no normal/rough/metal; optional vertex-color tint; emissive only for screens/lights |
| palette | fixed and indexed: DB32 (32 colors, Isopod), 4 colors per texture (bathroom), or ≤16 per asset; no color outside the palette |
| value/ramps | 3–5 steps per material; full value range used; darkest step reserved for 1-px separations |
| hue-shift rule | each ramp step darker: +15–30° toward blue/purple; lighter: toward yellow; never darken by adding black |
| edge treatment | 1-px light line on top/light-facing edges, 1-px dark line on bottom/occluded edges and material borders |
| AO | painted in pixels: 1–2 px darker band at contacts and inner corners; no baked smooth AO |
| lighting | painted light from top-left in the texture; viewer: unlit or soft lambert; no specular |
| filtering | nearest (Blender `interpolation='Closest'` → glTF NEAREST); no bilinear; on Sketchfab append `?imagecompression=0` to view uncompressed (256fes artist note) |
| AA / gradients / dither | none / none / ≤5% area, ordered pattern only, only on large surfaces |
| UV rules | snap UVs to pixel grid; straighten rectangular islands so pixel rows run parallel to mesh edges; mirror/overlap symmetric parts; integer-pixel island sizes |
| silhouette | readable at 32 px; few large planes; exaggerated chunky proportions (heads/hands/barrels 1.3–2×); organic via vertex nudges, not extra loops |
| shape language | tapered, bowed, slightly lopsided; avoid perfect primitives; one deliberate dent/asymmetry per asset |
| detail distribution | detail lives in pixels: eyes, logos, rivets = 1–4 px clusters; geometry only where it changes the silhouette |

## How the pros make it
1. Model in Blender (or Blockbench for box-built props — Company0fWolves' walkie-talkie is Blockbench) at real scale, 1 unit = 1 m.
2. Unwrap; mark seams on hard edges; straighten quads (Follow Active Quads / Pixel Unwrapper "Unwrap Grid").
3. Scale all islands to the game PPM, then snap verts to the pixel grid (Pixel Unwrapper or code: `round(uv*res)/res`, see blender/workflow.md §8).
4. Export UV layout PNG at final size; paint in Aseprite with an indexed palette (bevan: Blender + Aseprite); Shading Ink shifts colors by palette index so ramps never break.
5. Save PNG → Blender reloads (Image > Reload, or a timer) for live feedback on the mesh (SeafoamBoy workflow).
6. Material: image `Closest`, Background shader for unlit or Principled with Specular 0; export GLB.
7. Check in viewer at gameplay distance; re-pixel any face where texels look stretched or a different size.

## Shape & color recipes (pixels per step at 32 px/m)
- Metal: navy-grey → steel → light → 1-px white glint on top edge; rivets = 1 light + 1 dark pixel; stripes for hazard paint.
- Wood: 3 browns; grain = 1-px darker lines every 2–3 px along length; end grain darker with 1 ring; plank gaps darkest step.
- Stone/concrete: 3 greys hue-shifted (blue shadow, warm light); 2–3-px irregular cracks; no per-pixel noise.
- Cloth/fabric: 2–3 tones; folds as 1-px dark lines, hems lighter; patterns at 2-px scale.
- Skin/creature: 3 tones + 1-px blush; eyes 2×2 with a 1-px highlight; chitin/shell plates outlined in darkest step (Isopod).
- Screens/lights: 2-tone emissive; scanline every 2 px; 1-px bezel highlight.
- Food: saturated, 1-px spec dot, crumbs as single contrasting pixels; sauces as 2-px drips.
- Plants: cards with binary alpha; 2-tone leaf clusters, 1-px dark outline only on the shadow side.

## Bad / AI-generic tells → fix
- Bilinear-blurred pixels → Closest + no mip blur; re-export.
- Mixed pixel sizes between parts → re-scale islands to one PPM.
- Photo/PBR texture pixelated by filter → hand-place pixels with palette.
- Anti-aliased edges, soft gradients, glow halos → hard pixel clusters, ramps by index.
- 50+ colors from palette drift → re-index to DB32/≤16.
- Pillow shading (dark rim around every shape) → light from one direction, dark only on occluded side.
- Random noise dithering → flat clusters; dither only big gradients.
- Smooth-shaded 2k-tri mesh with pixel paint → cut tris, flat or angle-based shading.
- Diagonal pixel rows crawling across straight edges → straighten UV islands.

## Brutal checklist (yes/no on a render)
- [ ] Pixel size identical on every surface (±10%)?
- [ ] Pixels crisp at 100% and 400% zoom?
- [ ] Unique colors in texture ≤ palette size (count them in code)?
- [ ] Pixel rows parallel to edges on rectangular faces?
- [ ] One light direction in all pixel shading?
- [ ] Tris inside DNA budget?
- [ ] Silhouette readable at 32 px?
- [ ] Zero AA, gradient or blur pixels?
- [ ] Each material identifiable in ≤4 tones?
- [ ] Alpha strictly 0 or 1?

## Reference artists & models (verified via Sketchfab API)
- bevanmckechnie — Low-Fi Isopod https://sketchfab.com/3d-models/low-fi-isopod-015611d10a1a42efaac3f0b2256a7088 (32² texture, 124 tris, DB32) · Retro Computer https://sketchfab.com/3d-models/low-fi-retro-computer-0688b803e3d741798bbd261c14b209b1 (80 faces, efficient texture use) · Chaotic Office https://sketchfab.com/3d-models/low-fi-chaotic-office-4a1a88ce11544f92a355bfbf7a6df6f6 (1k tris room kit) · Mad Scientist https://sketchfab.com/3d-models/low-fi-mad-scientist-cd937435930f4ca1a623e3a51fa595a9 (4.4k boss) · Spider Tank https://sketchfab.com/3d-models/low-fi-spider-tank-abf32efaed454264b220d62b22b6a22c (2.6k, animated) · Skull https://sketchfab.com/3d-models/low-fi-skull-167f7dee1b224ff2aa1558c9fd7065f5 (organic form in 620 faces).
- MaxDeaconVR — Creepy Pixel-Art Bathroom https://sketchfab.com/3d-models/creepy-pixel-art-bathroom-c85ebe8fec8c46daa7d68628edcbc2a8 — 4-color 256² textures; staff pick.
- seafoam — Pixel Canals https://sketchfab.com/3d-models/pixel-canals-low-poly-game-level-0e7cd01efb484aff817e3b03425cc080 — full level, 3.6k likes, staff pick.
- Company0fWolves — PSX Walkie-Talkie https://sketchfab.com/3d-models/psx-style-horror-walkie-talkie-554bd3876a76416cb5c345fd5748355a — 92 tris, built in Blockbench.
- YriAsk — Emerald Herald 256fes https://sketchfab.com/3d-models/the-emerald-herald-256fes-f8861bb2c2f1427d9e9c49fa3dac9eea — a whole character in 256 tris + 256² (constraint study; fan art, do not copy design).

## Sources
https://api.sketchfab.com/v3/models?user=bevanmckechnie · https://80.lv/articles/mastering-the-charm-of-low-poly-and-pixel-art-styles/ · https://github.com/noio/Pixel-Unwrapper · https://lospec.com/blender-toolkit · https://sketchfab.com/blogs/community/pixel-art · https://80.lv/articles/tutorial-easy-3d-pixel-art-texture-in-blender/ · https://lospec.com/palette-list/dawnbringer-32
