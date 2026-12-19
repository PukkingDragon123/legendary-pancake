---
name: blender
description: Blender asset work for game art: modeling stylized/organic meshes, UVs, baking, hand-painted texturing, review renders (gate sheets), and export to web/Godot/Unreal/Unity/Roblox. Use when a 3D mesh or texture is made, fixed, studied or exported.
---

# Blender

## Control (cheapest that works)
1. **Live app + MCP** (user's PC, best for modeling and look-dev): `mcp-for-blender` — its `look`/screenshot lets you see the viewport. Setup in `forge/references/toolchain.md`.
2. **Headless** (batch, cloud or PC): `blender -b file.blend -P script.py -- args` or `python script.py args` with `pip install bpy` (Python 3.13). All scripts below run both ways.
Never drive Blender by screenshots-and-clicks when a script can do it.

## Scripts (`${CLAUDE_SKILL_DIR}/scripts/`, tested)
| script | does |
|---|---|
| `turntable.py MODEL OUT.jpg [--size 256 --samples 24]` | THE gate sheet: 3/4, front, side, back, flat/unlit read, values, silhouette, wire + tris/mats/tex stats (needs Pillow) |
| `bake_maps.py MODEL MAPS/ [--size 1024 --strokes s.png]` | matid, ao, curv, up, height, noise, light, strokes (makes UVs if missing) |
| `strokes.py W H OUT.png [--angle 80 --n 1400]` | tapered brush-stroke texture for the bake |
| `paint_composite.py MAPS/ PAL.json OUT.png` | hand-painted albedo from the maps + hue-shifted ramps per material id (needs opencv) |
| `apply_paint.py MODEL TEX.png OUT.(blend/glb)` | one diffuse-only material on everything (hand-painted finish) |
| `export.py MODEL OUT web/godot/unreal/unity/roblox` | apply transforms, budget warnings, write file |
| `bl_common.py` | load/bounds/camera/three-point rig helpers for your own scripts |

## Hand-painted pipeline (handpainted / stylized)
1. Refs + DNA from the locked style file (tri budget, texel density, ramps).
2. Blockout 60/30/10 masses → organic shaping: proportional edit, lattice S/C curves, taper, bevel 2–5 %, nothing straight on wood/stone/cloth. Silhouette check (turntable cell 7) before detailing.
3. UVs by hand where it matters (straight planks straight, hero faces big), consistent texel density.
4. `bake_maps.py` → `paint_composite.py` with 5–8-step hue-shifted ramps (shadows cool/purple, lights warm/yellow) → hand-paint the focal details (edge wear, chips, grain direction) in Blender texture paint / Ucupaint or in code.
5. `apply_paint.py` → `turntable.py` → art-director gate. Painted look must read in the *flat* cell (lighting off).

## Rules
- Budgets come from the style file; report tris and texture size in every result line.
- One material per asset when the style says so; trim sheets + tileables for kits.
- Physics/secondary motion for anything that moves (cloth, hair, tails, chains): springs/rigid-body/cloth sims, baked to keys for export.
- Study downloadable refs (`codex search --dl`): import, `turntable.py` them, measure tris/texel density; never ship their mesh.
Deep notes: [workflow.md](workflow.md) (bpy snippets for the 10 most-used ops).
