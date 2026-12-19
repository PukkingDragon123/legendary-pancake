---
name: blockbench
description: Blockbench and blocky models (.bbmodel): Minecraft-style and HD Blockbench characters, bosses, creatures, weapons, anime models, their textures and animations; learning from the user's .bbmodel; export to Roblox/engines. Use whenever cubes, voxels or a .bbmodel are involved.
---

# Blockbench

## Control (cheapest that works)
1. **Blockbench app + MCP** (PC): blockbench-mcp-plugin (live edit, paint, animate, render). Companion plugin `blockbench-mcp@blockbench-mcp-project` adds modeling/texturing/animation skills. Setup: `forge/references/toolchain.md`.
2. **Headless MCP** `bbmodel` server (no app; render needs a GPU).
3. **Scripts** (any machine): `.bbmodel` is JSON — build/patch it in Python, preview with Blender CPU render.

## Scripts (`${CLAUDE_SKILL_DIR}/scripts/`)
| script | does |
|---|---|
| `bb_analyze.py MODEL.bbmodel OUT/` | learn a model: proportions, cube vocabulary, texel density, ramps, timing → spec.json + textures |
| `bb_build.py TEMPLATE.bbmodel SPEC.json OUT.bbmodel` | cuboid SPEC → model with ramp/pattern/edge materials + decals (template = user's .bbmodel) |
| `bb_to_blend.py MODEL.bbmodel OUT.blend` | cubes, inflate, bone + element rotations, per-face UV + rotation, textures → Blender (tested) |
| then `blender/scripts/turntable.py OUT.blend gate.jpg` | gate sheet for any .bbmodel, no GPU needed |

## Loop
1. User's .bbmodel first: `bb_analyze.py` → write `STYLECARD.md` (heads tall, cube count per part, texel density, inflate layers, rotation steps, ramp lengths, palette, face pixel layout, hair build, timing). Their anime model is the template for all characters.
2. Codex refs for the subject (`--style blockbench-hd` or `blocky-mc`) → 5 bullets.
3. Build: one texel density everywhere (16 px/block MC, 32 HD — from the style file); silhouette in cubes first, then texture.
4. Texture by hand-rules: hue-shifted ramps, light from top-left, AO under overlaps, 1–2 px highlight edges, no noise fill, no pillow shading.
5. Animate: breathing idle, blink, secondary motion (ears, tails, cloth) on springy overshoot curves, contralateral walk; physics-like timing, never linear.
6. `bb_to_blend.py` → `turntable.py` → art-director gate (match STYLECARD within ±10 %).

## Export
Roblox: OBJ/FBX per part via Blockbench or `blender/scripts/export.py … roblox`; characters keep Roblox's original rig (roblox skill) — never a custom humanoid rig. Engines: glTF with nearest filtering. Always keep the .bbmodel.
Deep notes: [workflow.md](workflow.md) (format, UVs, animation, texel rules).
