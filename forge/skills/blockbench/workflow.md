# Blockbench workflow — building and editing .bbmodel
Tools first: `scripts/bb_analyze.py` (learn a model), `scripts/bb_build.py` (spec → model), `scripts/bb_to_blend.py` + `blender/scripts/turntable.py` (gate renders). Raw JSON edits below when no tool fits. Always keep the user's .bbmodel untouched; write to a new file.

## 1. Format essentials (Blockbench 5.x, `format_version` "5.0")
- JSON. Top keys: `meta{format_version, model_format, box_uv}`, `name`, `model_identifier`, `resolution{width,height}`, `elements[]`, `groups[]`, `outliner[]`, `textures[]`, `animations[]`, `display{}` (Java item transforms).
- `model_format`: `free` (Generic), `java_block`, `bedrock`, `bedrock_block`, `modded_entity`, `optifine_entity`, `skin`.
- Space: 16 units = 1 block = 1 m in glTF/OBJ; +Y up; north (−Z) = front; centre models on X/Z.
- Cube: `from`/`to` = min/max corners (units) · `origin` = pivot · `rotation` [x,y,z]° (Generic: any; Java vanilla look: one axis, 22.5° steps) · `inflate` grows every side, UV unchanged · `box_uv`, `uv_offset[u,v]`, `mirror_uv` · `faces{north,east,south,west,up,down}` each `{uv:[u1,v1,u2,v2], texture:<index into textures[]>, rotation:0|90|180|270}` · `type:"cube"`, `uuid`. A missing face or `texture:null` is not rendered. A plane = one size of 0 with 2 faces.
- UV units: per-texture `uv_width/uv_height` (since 4.9); texture px = uv × width/uv_width. u1>u2 mirrors.
- Groups (= bones): flat list `{name, origin, rotation, uuid}`; hierarchy lives only in `outliner`: `{uuid, isOpen, children:[cube-uuid | nested {uuid, children}]}`. Inline legacy group objects (with `name`) still load.
- UUIDs: lowercase 8-4-4-4-12 hex (`str(uuid.uuid4())`); every outliner/animator reference must match or the node is dropped.
- Textures: `{name, id, width, height, uv_width, uv_height, render_mode: default|emissive|additive|layered, render_sides: auto|front|double, internal:true, uuid, source:"data:image/png;base64,…"}` (or `relative_path`).
- Animations: `{uuid, name, loop: once|loop|hold, override, length(s), snapping(fps), animators{<group-uuid>:{name, type:"bone", keyframes:[{channel: rotation|position|scale, time, interpolation: linear|catmullrom|bezier|step, uuid, color:-1, data_points:[{x,y,z}]}]}}}`; values = numbers or Molang strings, degrees.
- 5.0 fixed an axis inversion: a file saved as <5.0 gets position X and rotation X/Y negated on load. Always write "5.0".

## 2. Minimal valid skeleton (Generic model, 2 cubes, head bone, looping idle)
Replace every `<…>` with a fresh uuid4; texture 32² (body box footprint 28×12 at 0,0; head 24×11 at 0,12).
```json
{"meta":{"format_version":"5.0","model_format":"free","box_uv":false},
 "name":"blob","model_identifier":"","resolution":{"width":32,"height":32},
 "elements":[
  {"name":"body","type":"cube","uuid":"<C1>","box_uv":false,"from":[-4,0,-3],"to":[4,6,3],"origin":[0,0,0],"rotation":[0,0,0],"inflate":0,
   "faces":{"north":{"uv":[6,6,14,12],"texture":0},"east":{"uv":[0,6,6,12],"texture":0},"south":{"uv":[20,6,28,12],"texture":0},
            "west":{"uv":[14,6,20,12],"texture":0},"up":{"uv":[14,6,6,0],"texture":0},"down":{"uv":[22,0,14,6],"texture":0}}},
  {"name":"head","type":"cube","uuid":"<C2>","box_uv":false,"from":[-3,6,-3],"to":[3,11,3],"origin":[0,6,0],"rotation":[0,0,0],"inflate":0,
   "faces":{"north":{"uv":[6,18,12,23],"texture":0},"east":{"uv":[0,18,6,23],"texture":0},"south":{"uv":[18,18,24,23],"texture":0},
            "west":{"uv":[12,18,18,23],"texture":0},"up":{"uv":[12,18,6,12],"texture":0},"down":{"uv":[18,12,12,18],"texture":0}}}],
 "groups":[{"name":"root","origin":[0,0,0],"rotation":[0,0,0],"uuid":"<G1>"},{"name":"head","origin":[0,6,0],"rotation":[0,0,0],"uuid":"<G2>"}],
 "outliner":[{"uuid":"<G1>","isOpen":true,"children":["<C1>",{"uuid":"<G2>","isOpen":true,"children":["<C2>"]}]}],
 "textures":[{"name":"blob.png","id":"0","width":32,"height":32,"uv_width":32,"uv_height":32,"render_mode":"default",
   "render_sides":"auto","internal":true,"uuid":"<T1>","source":"data:image/png;base64,<PNG>"}],
 "animations":[{"uuid":"<A1>","name":"idle","loop":"loop","override":false,"length":2,"snapping":24,
   "animators":{"<G2>":{"name":"head","type":"bone","keyframes":[{"channel":"rotation","time":0,"interpolation":"linear",
     "uuid":"<K1>","color":-1,"data_points":[{"x":"math.sin(q.anim_time*180)*4","y":"0","z":"0"}]}]}}}]}
```

## 3. Box vs per-face UV
- Box UV (entities, skins, vanilla mobs): integer sizes only; layout for W×H×D at (u,v): east [u,v+D] · north [u+D,v+D] · west [u+D+W,v+D] · south [u+2D+W,v+D] (all ×H tall) · up [u+D,v] · down [u+D+W,v] (W×D); footprint (2D+2W)×(D+H). `mirror_uv` swaps east/west for left limbs.
- Per-face UV (blocks, items, HD, props): any size, per-face rotation for grain direction, reuse one UV island on identical faces to save space. Default for everything except vanilla-compatible entities.

## 4. Texel density (the #1 quality rule)
- Density = texture px per unit × 16 = px/block. Tiers: 16 (vanilla), 32 (HD), 64, 128 (painted). One tier per model.
- Per face: (|u2−u1| × width/uv_width) ÷ face size in units = tier/16 (±5 %). Flat single-colour faces exempt.
- Texture size = smallest power of two that holds the packed islands (Sketchfab emissive needs power of two). Pixel textures: 0-px gutters OK with nearest filtering; 1-px gutters if the engine mipmaps.
- Never scale the model to fit an engine afterwards non-uniformly; scale the whole root uniformly.

## 5. Build order
1. Analyse the user's .bbmodel → STYLECARD (density, cube vocabulary, heads tall, inflate layers, rotation steps, ramps, timing).
2. Root group at [0,0,0]; bones = groups with pivots on joint centres; parent proximal → distal; snake_case unique names; build right side, mirror.
3. Silhouette in as few cubes as the style allows (blocky-mc ≤20 mob cubes; HD per style file); turntable check from 4 sides + top.
4. UV islands: largest faces first, same density everywhere, identical faces share islands.
5. Paint (section 6) → animate (section 7) → export (section 8) → gate render.

## 6. Texture painting order
1. Flats: one midtone per part (bucket fill per cube).
2. Silhouette/tiling check (3×3 wall for blocks) with 2–3 shades only.
3. Contact AO: −1 step 1–2 px where cubes meet or overlap; −2 in deep crevices.
4. Form light: top +1, front 0, sides −1, bottom/back −2 (entity faces: top + front brightest).
5. Material: grain, scales, bands, cracks in 2–4-px clusters, never per-pixel noise.
6. Edges: 1-px highlight on top/lit edges, 1-px shadow on bottom edges (fake bevel).
7. Emissive: duplicate texture → render_mode emissive → partially erase (opacity 1–247) only the glow pixels (≤10 %); export as emission map.
8. Clean-up: colour count per style file, orphans, hue-shift check, binary alpha (0/255).

## 7. Animation timing (boss/creature numbers measured on Blockbench glTF exports)
- Snapping 24 fps (glTF export bakes at 24). Loop period of every sine must divide the clip length (`sin(t*180)` → 2 s).
- Lengths: idle 2–3 s · humanoid walk 1.0–1.2 s, big quadruped walk 2–3 s · run = 0.5× walk · jump start/end 0.5–0.62 s · attack 1.0–1.5 s · AOE 2.25 s · death 1.5 s (loop `hold`) · spawn 1.0 s.
- Attack: anticipation 25–35 %, strike 10–15 % (2–4 frames), recovery 50–60 % with 10–20 % overshoot then settle.
- Walk: legs 180° apart, arms opposite legs, body bob at 2× step frequency (lowest at contact), head counter-rotates 30–50 % of body.
- Idle: chest scale Y 1.00→1.02–1.04; blink 0.1–0.15 s every 2.5–5 s; ears/tail lag 0.1 s.
- Physics chains (tail, hair, cape, tentacle) link i: `rot = A*(1+0.3*i)*math.sin((q.anim_time - 0.08*i)*360/T)`; lag 0.04–0.1 s per link.
- Molang works only in linear/step keyframes; one keyframe with an expression drives the whole channel; glTF/FBX bake expressions to keys; Bedrock and GeckoLib keep them.
- Organic motion: catmullrom/bezier, never all-linear; no two limbs on identical curves; nothing reaches a pose on the same frame as its parent.

## 8. Export
- glTF/glb → Godot, Blender render, Sketchfab, web; keeps hierarchy, animations, embedded textures; set nearest filtering.
- FBX → Unity/Unreal (Blockbench writes ASCII FBX; Blender can't import it — use glTF or DAE for Blender). OBJ = geometry only, no hierarchy/animation.
- Blender import: Base Color interpolation Closest, Roughness 1, Alpha Clip (Blend if translucent). Unity: extract materials, Cutout, Filter Point, RGBA32.
- Sketchfab: File > Export > Upload to Sketchfab; emission map exported with Flip Y; texture filter nearest.
- Minecraft: Java block/item JSON + `display`; Bedrock `.geo.json` + `.animation.json` (snake_case ids, dots allowed, no colons/dashes); Java entities via GeckoLib or Model Engine.
- Roblox: FBX/glTF per part, ≤20,000 tris per mesh, ≤4 bone influences per vertex, root bone at 0,0,0 with frozen transforms, one animation per FBX. MeshPart textures filter bilinear → upscale the texture with nearest ×8–×16 (≤1024²) before upload. Characters: the original Roblox rig + the user's face pack, never an R6/custom humanoid rig.

Sources: https://www.blockbench.net/wiki/docs/bbmodel · https://github.com/JannisX11/blockbench (js/formats/bbmodel.js, js/outliner/types/cube.js, group.js, js/animations/keyframe.js) · https://www.blockbench.net/wiki/guides/export-formats · https://www.blockbench.net/wiki/guides/animation-expressions · https://create.roblox.com/docs/art/modeling/specifications · https://devforum.roblox.com/t/mesh-texture-pixel-art/2303754
