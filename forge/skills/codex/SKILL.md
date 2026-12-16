---
name: codex
description: The reference vault and search engine (5,000+ curated Sketchfab refs tagged by style, subject, tools, poly count, plus the user's own uploads and taste log). Use whenever art needs references, style keywords, a style comparison sheet, or to record what the user picked or rejected.
---

# Codex

`C="python3 ${CLAUDE_SKILL_DIR}/scripts/codex.py"` — stdlib only (Pillow for sheets). Data: `data/models.jsonl`, styles + keywords + seeds: `styles.json`, taste: `data/taste.jsonl`.

| need | command |
|---|---|
| what styles exist + keywords | `$C styles` |
| refs for an asset | `$C search "stylized sword" --style handpainted --max-faces 8000 --n 20` |
| look at them (one image) | `$C sheet out.jpg "food cart" --style handpainted --n 18` or `--uids a,b,c` → `out.jpg` + `out.jpg.txt` key |
| how one was made | `$C study <uid>` (tools, texture size, tris, artist notes) |
| vault thin on a subject | `$C live "blockbench dragon boss" --n 48 --add blockbench-hd` |
| user upload / Pinterest / ArtStation link | `$C add <path-or-url> --style pixel-items-ui --note "user ore sheet: 8-step ramps, navy outline"` |
| downloadable to study the mesh | `$C search "<q>" --dl` (CC licence shown; credit in CREDITS.md) |
| user picked / rejected | `$C taste <uid> --pick` · `$C taste <uid> --reject "too glossy"` · `$C taste <uid> --score 6 "flat values"` |
| what they like so far | `$C taste` |
| refresh all seeds | `$C sync` (≈10 min; adds new models from the user's collections) |

Search ranks name > style/subject > tags > author > description, boosted by likes, staff picks and user-added refs. Filters: `--style --subject --max-faces --dl --tool blender`.
Subjects: character, creature, weapon, prop, food, building, environment, vehicle, foliage.

Rules
- One sheet per decision (≤24 cells). Never open single full-size thumbnails unless studying one hero ref.
- User uploads always get `add`ed with a note; they outrank every Sketchfab ref.
- Refs are for study. Ship only originals or CC0/CC-BY downloads with credit (never NC in commercial games, never ND).
- New seed (collection/user the user loves) → add to `styles.json` `seeds` and `$C sync --only <sid>`.
