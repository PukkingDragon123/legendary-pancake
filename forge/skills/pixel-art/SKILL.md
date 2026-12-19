---
name: pixel-art
description: 2D game art: pixel item icons (ores, gems, fish, food, weapons), pixel and medieval UI kits (9-slice wood, parchment, iron, gold buttons, books), sprites, tiles, and 2D painting/creature sheets in Aseprite, LibreSprite, Krita or code. Use for any 2D raster asset.
---

# Pixel art & 2D

## Control
1. **Aseprite + aseprite-mcp** (best; ramps, dithering, outline, lint, Lua) or `aseprite -b … --script s.lua` batch. Free: LibreSprite + libresprite-mcp. Krita for painterly 2D (Python scripting). Setup: `forge/references/toolchain.md`.
2. **Code** (any machine): Pillow + numpy scripts below. Native resolution only; never downscale AI/painted images into "pixel art".

## Scripts (`${CLAUDE_SKILL_DIR}/scripts/`)
| script | does |
|---|---|
| `organic_icon.py SPEC.json OUT.png` | organic items (ore, rock, nugget, food, creature parts): wobbly blobs, height-field light, crystal cells |
| `lit_icon.py` (library) | hard/cut items (cut gems, ingots, blades, tools): facets with real normals |
| `pixel_polish.py IN RAMPS.json OUT` | finishing: rim light, inner shadow, placed flecks — every pixel from the ramps |
| `pixel_tools.py outline/quantize/cleanup/preview/downsample` | selective outline, palette lock, orphan cleanup, integer-scale preview |
| `art-director/scripts/style_dna.py` | measure the user's sheets; check new icons match |

## Loop
1. Anchors: the user's uploads (ore/gem 5×5 sheet, fish set, medieval UI kits) via `codex add`. Measure them: colours per icon, ramp length, outline colour, cluster size, highlight share.
2. Design the **family on one sheet** (ore → nugget → ingot → gem; fish species set; all button states) so ramps, light and outline match.
3. Silhouette (1-bit, readable at 1×) → flats → ramps (hue-shift: shadows toward blue/purple, lights toward yellow/cream; 5–9 steps per material) → light top-left → selective outline (dark hue of the local colour, not black) → hand AA on curves only → polish flecks.
4. Preview at 1× and 3× on the game background → art-director gate. Critic checks: banding, pillow shading, jaggies, orphan pixels, noise, mixed pixel sizes.

## UI kits
9-slice: corners hand-drawn, edges tile without seams, centre plain/subtle · states: normal / hover (+1 value step) / pressed (1 px down, inner shadow) / disabled (desaturate −40 %) · text: outlined pixel font, integer scale only · wood grain follows the frame direction · iron plates with 2-px rivets + rim light · parchment with warm vignette and torn but readable edges · gold = 5-step ramp from brown-red to cream, one specular pixel per bevel.
Deep notes: [workflow.md](workflow.md) and the style file `pixel-items-ui.md`.
