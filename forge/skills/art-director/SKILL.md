---
name: art-director
description: Art direction and quality gate for all game art. Use before making or judging any 2D, 3D, pixel, UI or Blockbench asset: choosing, mixing or inventing a style, studying references, shape language, removing the AI look, and the brutal 10-axis critic.
---

# Art Director

## 1. Load ONLY the locked style file
| user says | id | rules |
|---|---|---|
| hand painted, stylized, WoW-like, diffuse-only, cozy 3D | handpainted | [styles/handpainted.md](styles/handpainted.md) |
| Arcane, painterly, brushy, NPR, illustrated 3D | painterly | [styles/painterly.md](styles/painterly.md) |
| low poly + pixel textures, PS1, PSX, lo-fi, retro 3D | lowpoly-pixeltex | [styles/lowpoly-pixeltex.md](styles/lowpoly-pixeltex.md) |
| Minecraft, blocky, vanilla, 16x | blocky-mc | [styles/blocky-mc.md](styles/blocky-mc.md) |
| Blockbench, HD blocky, boss, anime bbmodel | blockbench-hd | [styles/blockbench-hd.md](styles/blockbench-hd.md) |
| realistic, PBR, photoreal, scan | realistic | [styles/realistic.md](styles/realistic.md) |
| pixel items, icons, ores, gems, fish, pixel UI, 9-slice | pixel-items-ui | [styles/pixel-items-ui.md](styles/pixel-items-ui.md) |
| creature sheet, flat bold colour, monster design 2D | flat-creature | [styles/flat-creature.md](styles/flat-creature.md) |
| flat colour 3D, gradient textures, cute flat, Firewatch-like | flat-color | [styles/flat-creature.md](styles/flat-creature.md) shape/colour + lowpoly budgets from [styles/lowpoly-pixeltex.md](styles/lowpoly-pixeltex.md) |
| creature anatomy, real/extinct/fantasy animals | creatures | codex refs for skeleton + mass; rules from the locked style |
| anything new or mixed | custom-<name> | §3, from [styles/_template.md](styles/_template.md) |
Tool skill: mesh/texture/render → `blender` · cubes/.bbmodel → `blockbench` · 2D/pixel/UI/painting → `pixel-art`.

## 2. Style options (nothing locked yet)
1. `codex.py search "<subject>" --style <id> --n 30` for 3 plausible ids; pick 8 strongest per id → `codex.py sheet opts.jpg --uids …` (one labeled sheet, rows = options).
2. Per option: pitch (1 line) · 3 keywords · DNA numbers from the style file · what *their* asset becomes.
3. If cheap (<2 min), add a style tile per option: the same small subject (one barrel / one icon / one head) through the real pipeline.
4. AskUserQuestion with previews → lock in `LOCKS.md`.

## 3. Invent a style (the codex brain)
Pick 2–3 parent styles from the codex, then set each axis explicitly; a style is a set of numbers, not adjectives:
geometry (cubes / low-poly / sub-d) · shape language (round:square:triangle %, taper, S/C curves) · proportion (heads tall, exaggeration ×) · surface (painted diffuse / PBR / pixel / flat) · light (painted-in / toon ramp / PBR) · palette (count, saturation range, hue-shift °/step, accent) · edge (none / painted highlight px / ink / outline) · detail (focal %, rest %) · motion (springs ζ, squash %, on twos).
Write `styles/custom-<name>.md` from the template → 3 tiles → critic → user picks → lock. Name it from what it is, never a fantasy-brand name.

## 4. Reference study (per asset or family, before making)
- ≥3 anchors + the benchmark; user uploads first. `codex.py study <uid>` gives tools, texture size, tris.
- Write 5 bullets: silhouette idea · shape ratio · ramp/palette · where detail lives · quirks that make it human. Make from those bullets, not from defaults.
- Measure when possible: `style_dna.py build refs/ dna.json` then `check` the work at the same scale/background.
- Study, never copy: change subject, silhouette and palette; no tracing, no recolours, no kit-bashing others' meshes.

## 5. Organic shapes, no AI look
- Shapes: big/medium/small 60/30/10 · S and C curves · taper every limb, plank, blade · nothing perfectly straight on wood, stone, cloth, flesh · silhouette readable black-on-white at 64 px · one deliberate asymmetry per asset.
- Banned tells: perfect symmetry · uniform line weight · sticker outlines · airbrushed gradients · gloss blobs everywhere · centred front-facing pose · equal detail everywhere · rainbow/stock palette · clean noise-free surfaces · same proportions across a cast · big shiny eyes + blush + smile on every creature.
- Human habits: line weight follows light · one focal area, rest simplified · limited palette + one accent · visible hand texture (strokes, clusters) · wear where hands and weather hit · ±5–10 % variation on repeats · 2–6° tilts and sag.
- Names/ideas: write the obvious idea and ban it; collide two unrelated sources; add one strange rule. Names come from the world (invented phonemes, function, local nicknames), never cute compounds or stock names.

## 6. Gate (nothing reaches the user before this)
1. Render: gameplay distance + close-up, same framing/background as the refs (`blender/scripts/turntable.py` or `pixel_tools.py preview`).
2. `contact.py gate.jpg refs… work… --label` → spawn `forge:critic` with gate.jpg, style id, asset intent. Rubric: [critic.md](critic.md).
3. Pass: total ≥8.5 and no axis ≤6. Heroes/character sets also pass `lineup.py` (critic can't pick yours from the refs).
4. Fail → fix the top 3 fixes, re-gate. 3 fails → change the source (better base mesh, user art, licensed pack) and log a LESSONS line.
5. Report as `score 8.7 · weakest: <axis> · vs ref #n`. Never round up.

## 7. Best source per job (honest)
1 user's own assets/uploads → 2 licensed bases (Quaternius, Kenney, Poly Haven CC0; Sketchfab CC0/CC-BY with credit) restyled to the lock → 3 Blender/Blockbench/Aseprite driven by MCP or scripts → 4 pure-code generation.
Code-only pixel icons reach ~7/10, scripted stylized characters ~6–7/10; to hit 9+, model in the real app (MCP) from a strong base and paint, then gate.

## Scripts (`${CLAUDE_SKILL_DIR}/scripts/`)
`contact.py OUT.jpg SRC… [--cols 10 --cell 100 --label]` · `lineup.py OUT.jpg KEY.json --anchors D --cands D` / `--score KEY.json "3,7"` · `style_dna.py build REFDIR DNA.json | check DNA.json IMG…`
