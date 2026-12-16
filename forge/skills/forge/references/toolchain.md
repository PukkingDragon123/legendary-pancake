# Toolchain: Claude Code driving game-art apps (verified 2026-12-16)
Stars/pushed dates are from ecosyste.ms or the Gitea API, and the Sketchfab calls were tested live. Verdicts: **USE** / **OPT** (optional) / **SKIP**.
Token rule: every MCP server loads tool schemas into context. For batch jobs, prefer one Bash call (`blender -b`, `aseprite -b`, Pillow) over many MCP calls. Use MCP when you need *live* viewport feedback. Add servers with `--scope project` and toggle them with `/mcp`.

## Blender
- **MCP for Blender** (formerly blender-mcp). github.com/ahujasid/mcp-for-blender, 39.3k★, pushed 2026-12-15. PyPI `mcp-for-blender` 2.6.6, GPL-3 since 2.4.0, Blender ≥3.0.
  Install: `uvx mcp-for-blender install-addon`, enable "Interface: MCP for Blender", then in the N-panel click Start MCP Server. Register with `claude mcp add blender -e DISABLE_TELEMETRY=true -- uvx mcp-for-blender`. The old `uvx blender-mcp` still works.
  Can: `execute_blender_code`, `look` (viewport/camera/multi-angle/anim-strip screenshots, which drive the critique loop), `get_scene_info`, `search_assets`/`import_asset` (Poly Haven, Sketchfab, Poly Pizza), `generate_3d` (Rodin/Hunyuan/Tripo/Meshy, your own keys).
  Can't: authenticate the socket (localhost:9876, no auth). Large ops time out, and Poly Haven downloads freeze the UI. It had 4 CVEs in 2026 (10661, 10662, 10688 code-inject, 66004 path traversal), so stay on @latest and set `BLENDER_MCP_SAFE_MODE=1`. Gen-3D tools conflict with the "no generic AI art" rule, so don't use them. **USE (primary).**
- **Blender Lab MCP** (official Blender project). projects.blender.org/lab/blender_mcp, v1.0.3 2026-09-11, Blender ≥5.1, GPL-3.
  Install: add-on per blender.org/lab/mcp-server, then `git clone https://projects.blender.org/lab/blender_mcp.git ~/blender_mcp`, then `claude mcp add blender-lab -- uv --directory ~/blender_mcp/mcp run blender-mcp`.
  Can: execute code live or in a background process (`*_for_cli`), blend-file/object summaries, missing-file reports, window/area screenshots, `render_viewport_to_path`, and `search_api_docs`/`search_manual_docs` (bundled bpy API and manual, which cuts hallucinated bpy).
  Can't: asset libraries or generation. **OPT.** It's the best bpy-docs oracle. Run one bridge per Blender instance.
- **Headless CLI:** `blender -b --factory-startup file.blend -P script.py -- --arg v` (script args go after `--`). Other forms: `--python-expr "..."` and `-o //out_#### -f 1` (render a frame). **USE** for turntables, bakes, glb export and thumbnails. It's deterministic and cheap.
- **`pip install bpy`:** bpy 5.3.1 on PyPI needs exactly Python 3.13. A dry run resolves in this Linux container (Py 3.13.18). It has no UI or add-on prefs. Cycles CPU is safe; test Eevee/Workbench, since they need a GPU/EGL context. **USE in container** for glb I/O, UV, bake and render.
- **Free add-ons:**
  - **Ucupaint** (github.com/ucupumar/ucupaint, 2.4k★, pushed 2026-12-08, v3.0 2026-10-23): layer-based hand-painted texturing and baking for Eevee/Cycles. Install from Get Extensions, search "Ucupaint". **USE.**
  - **Paint System** (extensions.blender.org/add-ons/paint-system, Blender 4.2+): simpler paint layers. **OPT.**
  - **QRemeshify** (github.com/ksami/QRemeshify, 1.3k★, last push 2024-10, Blender 4.2+, QuadWild/Bi-MDF): free quad retopo guided by seams, sharps and face sets. Linux/mac are "under testing". **USE** for retopo.
  - Built-ins cover the rest: Voxel/QuadriFlow remesh, Texture Paint, Bake, Grease Pencil. Exoside Quad Remesher is paid. **SKIP** unless you already own it.

## Blockbench
- **blockbench-mcp-plugin** (github.com/jasonjgardner/blockbench-mcp-plugin, 659★, pushed 2026-11-07, GPL-3).
  Install: in the desktop app, File>Plugins>Load Plugin from URL `https://jasonjgardner.github.io/blockbench-mcp-plugin/mcp.js`, then `claude mcp add blockbench --transport http http://localhost:3000/bb-mcp`.
  **Headless (no app):** `claude mcp add bbmodel --transport stdio -- npx -y github:jasonjgardner/blockbench-mcp-plugin --root /abs/models`. Tools: `bbmodel_create`/`edit` (cubes, free meshes, UVs, textures, PBR, animations, keyframes), `validate`, `render`, `contact_sheet`, Bedrock/Java/modded-entity export.
  Can't: authenticate (loopback only, and `risky_eval` runs arbitrary JS; disable it in settings). Headless render needs Node ≥23.6 plus a GPU, takes PNG textures only, and can't show particles. Blockbench doesn't reload files changed on disk, so reopen after headless edits. The plugin is banned from the official plugin store (AI rule). **USE.**
- **blockbench-mcp-project** (companion Claude Code plugin, 31★, pushed 2026-09-26, Apache-2): 12 skills including `blockbench-use` (orchestrator), modeling, texturing, pbr-materials, animation, flipbook-textures, albedo-to-normal and new-model (Blender+FFmpeg), plus a reviewer agent.
  Install: `claude plugin marketplace add jasonjgardner/blockbench-mcp-project`, then `claude plugin install blockbench-mcp@blockbench-mcp-project --scope user`. It also registers Babylon.js servers at 24–29 tools each, so disable the unused ones. **USE** the skills and the Blockbench server.
- There's no official Blockbench CLI. `.bbmodel` is JSON. Docs: blockbench.net/wiki/docs/bbmodel (sparse). The true spec is `js/formats/bbmodel.js` in github.com/JannisX11/blockbench (6.4k★). In v5.0, groups live in `groups` and the hierarchy in `outliner`; in v4.9+, UV size is per texture (`uv_width`/`uv_height`). Plugin API: blockbench.net/wiki/docs/plugin.

## Pixel / 2D painting
- **Aseprite** (github.com/aseprite/aseprite, 41.6k★, active). It's paid on Steam/itch; the source is available and can be compiled free for personal use. Best pixel tool. **USE.**
  Sheets: `aseprite -b in.aseprite --scale 4 --trim --sheet out.png --sheet-type packed --data out.json --format json-array`. Per tag: `--split-tags` or `--save-as out-{tag}.gif`. Lua: `aseprite -b in.aseprite --script-param k=v --script s.lua` (params must come before `--script`; the script reads `app.params`; pass a file, or `app.activeSprite` is nil).
- **diivi/aseprite-mcp** (1.16k★, pushed 2026-12-12, MIT, Py 3.13 + uv): 123 tools covering pixels/shapes, palette ramps/quantize, dithering, outlines, HSL, tween animation, tilemaps, slices, `view_sprite`, onion renders, lint/color stats and `run_lua_script`.
  Install: `git clone https://github.com/diivi/aseprite-mcp`, set `ASEPRITE_PATH` in `.env`, then `claude mcp add aseprite -- uv --directory /abs/aseprite-mcp run -m aseprite_mcp`. Each run has a 60 s timeout. The tool list is large, so scope it per project. **USE.** (willibrandon/pixel-mcp: Go, 166★, stale since 2025-10, **SKIP.**)
- **LibreSprite** (github.com/LibreSprite/LibreSprite, 9k★, active; free GPL-2 fork of old Aseprite; JS scripting) with **LibreSprite-MCP** (Snehil-Shah, 52★, 2026-10). Install: `claude mcp add libresprite -- uvx libresprite-mcp`, then put the release `mcp.js` in the LibreSprite scripts folder. **OPT** (free path, thinner API).
- **Pixelorama** (Orama-Interactive, 11.4k★, MIT, free, active): good hand-editing tool, but it has no CLI and no MCP. **OPT** (human only).
- **Krita** (free): Python scripting is in-app only. CLI: `krita in.kra --export --export-filename out.png`. Its MCPs are tiny (kritapilot 4★). **OPT** for the user's own painting; **SKIP** the MCP.
- **GIMP 3** (free): `gimp-console-3.0 -i --batch-interpreter=python-fu-eval -b "<py>" --quit` (split statements across several `-b`). libreearth/gimp-mcp (120★) is stale since 2025-03. **SKIP.** Pillow/ImageMagick cover batch work.
- Free, zero-install pixel path for Claude: **Pillow + numpy** scripts give exact pixels, locked palettes, outlines, sheets and contact sheets. **USE (core).**

## Engines
- **Roblox Studio built-in MCP** (official). To enable: Assistant > ⋯ > Manage MCP Servers > "Enable Studio as MCP server". Tools: script read/edit/grep, Luau in Edit/Client/Server, mesh/material/avatar/animation gen, asset search/insert, playtest with screenshots/video, input sim, docs/skills. **USE.**
  - Windows: `claude mcp add roblox-studio -- cmd.exe /c %LOCALAPPDATA%\Roblox\mcp.bat`
  - macOS: `claude mcp add roblox-studio -- /Applications/RobloxStudio.app/Contents/MacOS/StudioMCP`
  - Roblox/studio-rust-mcp-server and boshyxd are archived (**SKIP**). Chrrxs/robloxstudio-mcp (426★, 2026-12-13) adds runtime debug and profilers: `claude mcp add robloxstudio -- npx -y @chrrxs/robloxstudio-mcp@latest --auto-install-plugin --compact`. **OPT.**
- **Godot:** Coding-Solo/godot-mcp (7.1k★, last push 2026-04). `claude mcp add godot -- npx @coding-solo/godot-mcp` (set `GODOT_PATH`). Launch/run/debug, scenes, nodes, sprites. **OPT.**
- **Unreal:** official Unreal MCP (UE 5.8+, experimental; Edit>Plugins "All Toolsets"). `claude mcp add --transport http unreal http://127.0.0.1:8000/mcp`. Calls run serially on the game thread. Community: ChiR24/Unreal_mcp (1.1k★). **OPT.**
- **Unity:** official Claude Code plugin Unity-Technologies/unity-agent-plugin (742★, 29 skills incl. sprites, atlases, tilemaps, pixel-perfect). Install: `claude plugin marketplace add Unity-Technologies/unity-agent-plugin`, then `claude plugin install unity@unity-agent-plugin` (needs Unity CLI and `unity pipeline install`). Community: CoplayDev/unity-mcp (16.6k★). **OPT.**

## Container helpers (Linux, headless)
- Pillow 13 + numpy 2.5 are preinstalled. **USE (critical).** ImageMagick 6.9 (`convert`) is preinstalled. Nearest-neighbor upscale: `convert in.png -filter point -resize 800% out.png`; contact sheets: `montage`. **USE.**
- `pip install bpy` (5.3.1). **USE.** trimesh 5.2.5: glb load, face counts, bounds, watertight checks. **USE.**
- xatlas 0.0.11 (mworchel/xatlas-python, 214★): auto UV unwrap. **OPT** (bpy Smart UV is the alternative). pygltflib 1.16.5: low-level glTF edits, such as embedding textures and setting `magFilter/minFilter=9728` (NEAREST) so pixel textures stay crisp. **USE.**
- glTF-Transform CLI (`npx @gltf-transform/cli inspect|optimize`, 2.1k★): **OPT.** Open3D (14.3k★, heavy point-cloud library): **SKIP.** rsvg-convert is not installed (`apt-get install librsvg2-bin`), and it's only needed for SVG UI mockups. **OPT.**

## Claude skills
- **anthropics/skills** (207k★, pushed 2026-12-04). Install: `claude plugin marketplace add anthropics/skills`, then `claude plugin install example-skills@anthropic-agent-skills`. For a single skill: `npx skills add https://github.com/anthropics/skills --skill <name>`.
  The bundle includes algorithmic-art (p5.js generative), canvas-design (PNG/PDF composition), frontend-design (game UI/HUD), theme-factory, skill-creator (build + eval our skill), slack-gif-creator, web-artifacts-builder, mcp-builder and webapp-testing (Playwright screenshots of web games).
  **USE** skill-creator, frontend-design and webapp-testing. **OPT** algorithmic-art and canvas-design (not game-art specific).
- **USE:** blockbench-mcp-project skills (above) and the Unity plugin if on Unity.
- **OPT:** kitao/pyxel-skill (Pyxel author, 16★, retro only); omer-metin/skills-for-antigravity `pixel-art` (213★, palettes/dithering/subpixel; read and borrow rules); Jeffallan/claude-skills `game-developer` (12.7k★, engine code, not art).
- **SKIP:** sickn33/agentic-awesome-skills `game-art` (generic, from a 3,000-skill dump; bloat) and SpriteCook/skills (tied to an AI-generation service, which violates the no-generic-AI-art rule).
- Verdict: no community skill reaches a stylized/hand-painted quality bar, so the forge skill stays the core. Eval it with skill-creator.

## Sketchfab Data API v3 (tested live via proxy)
Base `https://api.sketchfab.com/v3`, header `Authorization: Token <key>` (or OAuth2). Search and model reads are public; download needs a token. Swagger: docs.sketchfab.com/data-api/v3/swagger.json.
- `GET /search?type=models` params: `q`, `user`, `tags` (slug), `categories`, `date` (1|7|31), `downloadable`, `animated`, `staffpicked`, `sound`, `rigged`, `min_face_count`/`max_face_count`, `pbr_type` (true|false|metalness|specular), `license`, `file_format`, `collection`, `sort_by`, `archives_max_face_count`, `archives_texture_max_resolution`, `count`, `cursor`.
  - `categories` slugs: characters-creatures, weapons-military, food-drink, nature-plants, architecture, animals-pets, cars-vehicles, places-travel, furniture-home, etc.
  - `license` values: by, by-sa, by-nd, by-nc, by-nc-sa, by-nc-nd, cc0, ed, st.
  - `sort_by` values: ±likeCount, ±viewCount, ±publishedAt, ±processedAt; the default is relevance.
  - **`count` is capped at 24 per page** (50 and 100 both return 24). Follow `next` (cursor) to page.
- Other search types: `type=users` (`q`, `username`, `skills`, `sort_by`); `username=AntijnvanderGun` returns uid ece5fe69…. `type=collections` (`q`, `user`, `sort_by`).
- `GET /models?user=<username>&sort_by=-likeCount` (also `tags`, `categories`, `downloadable`, `staffpicked`, `max_face_count`, `liked_by`).
- `GET /collections/{uid}` returns name and modelCount ("Stylized Goodness" = 1048 models). `GET /collections/{uid}/models?sort_by=&cursor=`. `GET /users/{uid}`.
- `GET /models/{uid}` returns tags, faceCount/vertexCount, license, description, isDownloadable, and `thumbnails.images` at 64/256/720/1024/**1920 px**. That's enough for a reference vault without downloading.
- `GET /models/{uid}/download` returns `{gltf, glb, usdz, source}` each with `{url, size, expires:300}`. Fetch within 5 min. It works only when `isDownloadable`; otherwise it returns 403 "You do not have permission" (e.g. SuperSushi, which is Editorial). Honor CC-BY attribution; `ed`/`st` assets are not reusable.
- Rate limits: no official numbers and no `X-RateLimit-*` headers observed. Throttle to ≤1 req/s and cache JSON locally.

## Recommended setup (Windows / macOS, in order)
```
# 0 prereqs: Git, Node 22 LTS, Claude Code, uv
#   Win: powershell -c "irm https://astral.sh/uv/install.ps1 | iex"   Mac: curl -LsSf https://astral.sh/uv/install.sh | sh
# 1 Blender 5.x
#   Win: winget install BlenderFoundation.Blender   Mac: brew install --cask blender
uvx mcp-for-blender install-addon            # then enable add-on, N-panel > Start MCP Server
claude mcp add blender --scope user -e DISABLE_TELEMETRY=true -e BLENDER_MCP_SAFE_MODE=1 -- uvx mcp-for-blender
#   Blender > Preferences > Get Extensions: Ucupaint (+ Paint System); QRemeshify zip > Install from Disk
# 2 Blockbench desktop (blockbench.net), then File>Plugins>Load from URL: https://jasonjgardner.github.io/blockbench-mcp-plugin/mcp.js
claude plugin marketplace add jasonjgardner/blockbench-mcp-project
claude plugin install blockbench-mcp@blockbench-mcp-project --scope user   # MCP + 12 skills
# 3 Pixel: Aseprite (Steam/itch) + MCP. Free alternative: LibreSprite + `claude mcp add libresprite -- uvx libresprite-mcp`
git clone https://github.com/diivi/aseprite-mcp            # set ASEPRITE_PATH in aseprite-mcp/.env
claude mcp add aseprite --scope user -- uv --directory <ABS>/aseprite-mcp run -m aseprite_mcp
# 4 Roblox Studio: Assistant > ... > Manage MCP Servers > Enable Studio as MCP server
claude mcp add roblox-studio --scope user -- cmd.exe /c %LOCALAPPDATA%\Roblox\mcp.bat                   # Windows
claude mcp add roblox-studio --scope user -- /Applications/RobloxStudio.app/Contents/MacOS/StudioMCP   # macOS
# 5 Skills + Python helpers
claude plugin marketplace add anthropics/skills && claude plugin install example-skills@anthropic-agent-skills
pip install pillow numpy trimesh pygltflib xatlas   # + `pip install bpy` only on Python 3.13
claude mcp list                                     # all should show Connected (apps must be open)
```

## Sources
github.com/ahujasid/mcp-for-blender · projects.blender.org/lab/blender_mcp · blender.org/lab/mcp-server · nvd.nist.gov/vuln/detail/CVE-2026-10688 · nvd.nist.gov/vuln/detail/CVE-2026-66004 · docs.blender.org/manual/en/latest/advanced/command_line/arguments.html · pypi.org/project/bpy
github.com/ucupumar/ucupaint · extensions.blender.org/add-ons/ucupaint · extensions.blender.org/add-ons/paint-system · github.com/ksami/QRemeshify · github.com/jasonjgardner/blockbench-mcp-plugin · github.com/jasonjgardner/blockbench-mcp-project · blockbench.net/wiki/docs/bbmodel · blockbench.net/wiki/docs/plugin · github.com/JannisX11/blockbench
aseprite.org/docs/cli · aseprite.org/api · github.com/diivi/aseprite-mcp · github.com/willibrandon/pixel-mcp · github.com/LibreSprite/LibreSprite · github.com/Snehil-Shah/LibreSprite-MCP · github.com/Orama-Interactive/Pixelorama · docs.krita.org/en/user_manual/python_scripting.html · github.com/jowinjohnchemban/kritapilot · github.com/libreearth/gimp-mcp · create.roblox.com/docs/studio/mcp · github.com/Roblox/studio-rust-mcp-server · github.com/Chrrxs/robloxstudio-mcp · github.com/Coding-Solo/godot-mcp · dev.epicgames.com/documentation/en-us/unreal-engine/unreal-mcp-in-unreal-editor · github.com/ChiR24/Unreal_mcp · docs.unity.com/en-us/ai/unity-plugin/claude-code · github.com/CoplayDev/unity-mcp
github.com/anthropics/skills · github.com/kitao/pyxel-skill · github.com/omer-metin/skills-for-antigravity · github.com/Jeffallan/claude-skills · snyk.io/articles/top-claude-skills-3d-modeling-game-dev-shader-programming
github.com/mikedh/trimesh · github.com/mworchel/xatlas-python · gitlab.com/dodgyville/pygltflib · github.com/donmccurdy/glTF-Transform · github.com/isl-org/Open3D · docs.sketchfab.com/data-api/v3/index.html · sketchfab.com/developers/download-api/downloading-models · api.sketchfab.com/v3/licenses · api.sketchfab.com/v3/categories
