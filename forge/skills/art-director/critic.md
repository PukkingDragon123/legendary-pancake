# Brutal critic rubric

Judge against the references on the sheet and the locked style file, never against "good for AI". Default stance: it is not good enough yet; prove otherwise.

## Axes (1–10 each, weight)
| axis | weight | 10 looks like | ≤6 looks like |
|---|---|---|---|
| read | 1.5 | silhouette + purpose clear at 64 px, black-on-white | blob, needs colour to read |
| shape | 1.5 | 60/30/10 masses, S/C curves, taper, organic | geometric, even sizes, straight edges |
| proportion & appeal | 1.0 | deliberate exaggeration, personality | default proportions, no attitude |
| value | 1.0 | grayscale reads in 3 values, focal = max contrast | muddy or flat midtones |
| colour | 1.0 | limited palette, hue-shifted ramps, one accent | stock/rainbow, ramps only darken |
| surface craft | 1.5 | style-true texture work (strokes / clusters / PBR breakup) | airbrushed, noisy, procedural look |
| detail hierarchy | 1.0 | one focal zone, rest restful | everything equally busy |
| style fidelity | 1.5 | sits in the refs row unnoticed | visibly a different style or tier |
| human touch | 1.0 | motivated asymmetry, wear with story | perfect symmetry, AI tells |
| technical | 0.5 | budget, texel density, clean pixels/topology/UVs | over budget, stretched, orphan pixels |
total = weighted mean, 1 decimal. **Cap:** any axis ≤6 → total ≤7.0. Any AI tell found → human touch ≤5.

## Calibration
10 best codex staff pick · 9 SuperSushi bar · 8 strong pro · 7 asset-store generic · 5–6 typical AI · ≤4 broken. Unsure → lower.

## Output (exactly this, ≤15 lines)
```
SCORE 7.4  (read 8 shape 6 prop 7 value 7 colour 8 surface 6 detail 7 style 7 human 6 tech 9)
VERDICT: FAIL — <one sentence why, vs which ref #>
AI TELLS: <where, or "none found">
FIX 1: <candidate #, exact problem, measurable fix>   (biggest score gain first)
FIX 2: …
FIX 3: …
KEEP: <what already works, ≤1 line>
```
