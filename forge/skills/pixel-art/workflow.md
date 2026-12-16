# Pixel pipeline — Python/Pillow (+ optional Aseprite CLI)
Tools first: `scripts/pixel_tools.py` (outline --selout · quantize --pal · cleanup · preview · downsample), `organic_icon.py`, `lit_icon.py`, `pixel_polish.py`, `art-director/scripts/style_dna.py`. Snippets below cover gaps.
Hard rules: native resolution (16², 32², 64²) only · never downscale a painting/AI image into "pixel art" · every pixel from the locked palette · alpha 0 or 255 · nearest-neighbour, integer scaling only · keep layers (silhouette, flats, shade, outline, glint) as separate PNGs or Aseprite layers.

## 1. Measure the reference before drawing (numbers to match)
Record per icon: size, coverage %, colour count, value range, tones per hue group (ramp length), hue shift/step, outline colour(s), orphan % (8-neighbour), avg cluster size, light direction (where the brightest cluster sits), glint count, margin.
Calibration (Minecraft 16² items, measured): 6–16 colours · coverage 23–66 % · V span ≥50 · orphans 3–8 % (mean 6.5) · avg 4-connected cluster 2.0 px · outline = darkest hue-shifted tone of the same material, 1–2 tones (gold h20 s98 v46 + h31 v70) · glints top-left. At 32² (targets; confirm on the user's sheet): colours 8–20, orphans ≤5 %, avg cluster ≥2.5 px (MC 32² mob textures: 1.9–2.8).
```python
import colorsys; from collections import Counter; from PIL import Image
HSV=lambda c:[round(t*f) for t,f in zip(colorsys.rgb_to_hsv(*[q/255 for q in c]),(360,100,100))]
def measure(p):
    im=Image.open(p).convert('RGBA'); W,H=im.size; a=im.load()
    op=[(x,y) for y in range(H) for x in range(W) if a[x,y][3]>0]; cnt=Counter(a[x,y][:3] for x,y in op)
    edge=Counter(a[x,y][:3] for x,y in op if any(not(0<=x+dx<W and 0<=y+dy<H) or a[x+dx,y+dy][3]==0 for dx,dy in((1,0),(-1,0),(0,1),(0,-1))))
    orph=sum(1 for x,y in op if not any(0<=x+dx<W and 0<=y+dy<H and a[x+dx,y+dy]==a[x,y] for dx in(-1,0,1) for dy in(-1,0,1) if dx or dy))
    vs=[HSV(c)[2] for c in cnt]
    print(f"{W}x{H} cover={len(op)/(W*H):.2f} colors={len(cnt)} V={min(vs)}-{max(vs)} orphans8={100*orph/len(op):.1f}% semi_alpha={sum(a[x,y][3]<255 for x,y in op)}")
    print(" outline:",[HSV(c) for c,_ in edge.most_common(3)])
    print(" ramps:",sorted((HSV(c) for c in cnt),key=lambda t:(t[1]<12,t[0]//30,t[2])))
```
For a sheet: crop each cell first (grid from the sheet, e.g. 5×5), measure every cell, then report family median ± range.

## 2. Pipeline (in order; preview after every step)
1. **Silhouette** — 1 colour on the canvas, centre of mass at centre ±1 px, 1–2 px margin; nameable at 1× in 0.5 s; tools 45° tip top-right.
2. **Flats** — one midtone per material: S 55–80, V 55–70 (gold/yellow V 80–90).
3. **Ramps (hue shift)** — from each midtone with `ramp()`: lighter step = hue +10° toward 60° (yellow), S −12, V +16; top step extra S −18 (→ S≤30); darker step = hue −10° away from 60°, S +6, V −18 (floor V12). 5 tones default, 3 for small parts, 6–7 for hero metal/gems; ≤20°/step max (Slynyrd). Vanilla gold for comparison: h20/31/39/48/56, V46/70/86/98/100.
```python
def ramp(h,s=70,v=62,n=5,dh=10):
    m=n//2; d=((60-h+180)%360)-180; out=[]
    for k in range(-m,n-m):
        hh=(h+(dh*k if d>0 else -dh*k))%360
        ss=max(8,min(95,s+(-12*k if k>0 else -6*k)-(18 if k==n-m-1 else 0))); vv=max(12,min(100,v+(16*k if k>0 else 18*k)))
        out.append(tuple(round(c*255) for c in colorsys.hsv_to_rgb(hh/360,ss/100,vv/100)))
    return out   # ramp(40) -> h20/30/40/50/60, S82/76/70/58/28, V26/44/62/78/94
```
4. **Light** — top-left 45°: planes facing up-left +1, lit top edge +2 (rim), bottom-right −1/−2, contact/overlap −2; terminator is one clean line following the form; shadow mass bottom-right, never a concentric rim.
5. **Selective outline** — 1 px outside the silhouette (`pixel_tools.py outline --selout`): colour = touching tone −2 steps (≈ V×0.45, S×1.15, hue −10°); darkest on the shadow side, −1 step on the lit top-left; outline must be darker than the object AND every background; drop it where the object touches ground/hand; inner lines = 1 step darker than the section, in the nearer part's colour (Lospec).
6. **Lines & AA** — diagonals of identical segments (1:1, 2:1, 3:1); curves with monotonic segment lengths (5,2,2,1,1 — never 5,2,1,2,1); AA by hand only on interior curves: 1 px of the in-between tone per step, never against transparency (unknown background).
7. **Dithering** — only for (a) gradients ≥8 px wide when the palette is ≤16 colours or (b) a material (stone grit, rust): 50 % checker in a band ≤2 px between adjacent tones, same pattern everywhere; never on 16–32² item shading, never random.
8. **Material + glint** — marks in 2–4-px clusters (grain, scales, bands); glints 1–3 px on top-left convex edges; orphans ≤5 % and each deliberate.
9. **Readability at 1×** — preview 1× + 4× on #1a1a1e, #8b8b8b (slot), #e0d6be (parchment) (`pixel_tools.py preview --scale 4`); black-silhouette test; 1-px blur squint test; any two touching colours must differ by ΔV ≥8 or ΔH ≥20 at 1×.

## 3. Sheet / family consistency
- One palette JSON for the whole sheet (32–64 colours); `quantize --pal` every icon to it.
- Same light, outline rule, margin, orientation and canvas; draw 3 anchors (lightest, darkest, busiest) first, lock, then fill the grid.
- Family stats within: colour count median ±4, mean V ±10, coverage ±15 %; check with `style_dna.py check` against the user's sheet.
- Tiers (copper → iron → gold → gem) = palette swap of one silhouette only when the game reads tiers; otherwise vary silhouette.
- Animated idles as one system: shine (currency, gems) 6–8 frames, bob (floating) 4 frames ±1 px, bounce (ground) 4–6 frames.

## 4. Aseprite CLI (optional)
`aseprite -b in.aseprite --save-as out.png` · `--scale 4` · `--palette pal.png` · `--color-mode indexed` · `--split-layers` / `--split-tags` · `--sheet sheet.png --data sheet.json --sheet-type rows --sheet-columns 5 --trim` · `--script lint.lua --script-param in=x.png`. Batch everything with `-b`; never rely on the UI.

## 5. Anti-patterns (detect → fix)
| problem | detect | fix |
|---|---|---|
| pillow shading | darkest tones on all edges, brightest at centroid | one light direction; shadow mass bottom-right |
| banding | two tone borders parallel 1 px apart for ≥3 px | merge/stagger clusters, vary band width |
| jaggies | unequal segment lengths on a straight/curve | re-segment (identical / monotonic) |
| orphan pixels | 8-neighbour singletons >5 % at 32² | merge into clusters or delete; keep only glints/eyes |
| noise | random value flicker, clusters ~1 px in flat areas | 2–4-px clusters, ≤3 tones per area |
| mixels | 2×2 duplicated blocks (nearest ½ then ×2 == original) | redraw at native size |
| soft edges | semi_alpha > 0 | threshold alpha to 0/255 |
| too many colours | > style max or family median +4 | quantize to the sheet palette |
| eye-burn | S>60 at V>90 | top step S≤20–30 |
| pure #000/#fff | used outside pupils/point glints | hue-shifted dark (V≥10, S≥20), off-white |
| pancake shading | light on one side, shadow on the opposite, ignoring form | follow planes/curvature |
| unnecessary dithering | dither bands >2 px or inconsistent | remove or restrict to material |

Sources: https://www.blockbench.net/wiki/guides/minecraft-style-guide · https://www.slynyrd.com/blog/2018/1/10/pixelblog-1-color-palettes · https://slynyrd.com/blog/2019/12/21/pixelblog-24-items · https://lospec.com/articles/pixel-art-outlines · https://lospec.com/articles/pixel-art-outlines-part-2-using-color · https://saint11.art/blog/pixel-art-tutorials/ · https://michafrar.gumroad.com/l/pixel-logic · https://www.aseprite.org/docs/cli/ · Minecraft 26.4 jar items (Pillow measurements)
