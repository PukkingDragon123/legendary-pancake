# forge — game art + game dev brain for Claude Code

7 skills, 2 agents, a 5,000-ref style codex and tested Blender/Blockbench/pixel pipelines. ~1k tokens always-on; each skill loads only when used.

## Install (pick one)
```bash
/plugin install forge --marketplace PukkingDragon123/legendary-pancake
```
```bash
claude plugin marketplace add PukkingDragon123/legendary-pancake
claude plugin install forge@pancake-forge --scope user
```
Cloned this repo? Open Claude Code in it and accept the trust prompt: `.claude/settings.json` offers the plugin. Dev mode: `claude --plugin-dir ./forge`.

Then: `pip install -r forge/requirements.txt` (Pillow, numpy, OpenCV; optional `bpy` = headless Blender).
Turn off the older `art-forge`, `game-forge` and `gamekit-tools` skills so they don't double-load.

## Apps + MCP (god-tier setup, all free except Aseprite)
Full commands, versions and caveats: [skills/forge/references/toolchain.md](skills/forge/references/toolchain.md).
```bash
claude mcp add blender --scope user -- uvx mcp-for-blender
claude plugin marketplace add jasonjgardner/blockbench-mcp-project
claude plugin install blockbench-mcp@blockbench-mcp-project --scope user
```
Blender: also install the Blender add-on from mcp-for-blender. Blockbench: File › Plugins › Load from URL `https://jasonjgardner.github.io/blockbench-mcp-plugin/mcp.js`. Pixel: Aseprite + diivi/aseprite-mcp (free: LibreSprite + `uvx libresprite-mcp`). Roblox: Studio › Assistant › Manage MCP Servers.

Extra skills worth having (Anthropic's: skill-creator to test/improve forge, frontend-design for game UI, webapp-testing for web-game screenshots):
```bash
claude plugin marketplace add anthropics/skills
claude plugin install example-skills@anthropic-agent-skills
```
No community art skill reaches this bar; forge stays the core.

## Use
| say | gets |
|---|---|
| `/forge:forge style hand-painted food cart like the sushi cart` | 3 style options on one sheet → you pick → locked in `LOCKS.md` |
| `/forge:forge make <asset>` | refs → make → brutal critic score → fix → show with score |
| `/forge:forge rate art/` | critic only: 10-axis score, AI tells, top 3 fixes |
| `/forge:forge invent-style` | fuse 2–3 codex styles into your own locked style |
| `/forge:codex` … `search "blockbench boss" --style blockbench-hd` | references, sheets, taste log |
Plain language works too; the skills trigger on any game/art request.

## What's inside
| path | what |
|---|---|
| `skills/forge/` | the brain: how you prompt and judge (`me.md`), options → pick → lock loop, credit rules, build + toolchain refs |
| `skills/art-director/` | style picker, invent-a-style, reference study, anti-AI rules, gate, `critic.md` rubric, `styles/*.md` (DNA tables per style) |
| `skills/codex/` | `codex.py` search engine + `data/models.jsonl` (5,079 refs: your collections + seed artists) + taste log |
| `skills/blender/` | `turntable.py` gate sheet, `bake_maps.py`, `paint_composite.py`, `apply_paint.py`, `export.py` |
| `skills/blockbench/` | `bb_analyze.py`, `bb_build.py`, `bb_to_blend.py` (render any .bbmodel without a GPU) |
| `skills/pixel-art/` | organic/lit icon generators, polish, outline, quantize, preview |
| `skills/roblox/` | original-rig + face-pack rules, physics animation, Studio MCP |
| `agents/critic.md`, `agents/scout.md` | brutal fresh-eyes critic · cheap reference scout |
| `hooks/` | SessionStart: prints LOCKS.md + last lessons (only when they exist) |

## Still to give Claude
Your anime `.bbmodel`, Roblox face pack, pixel sheets (ores/gems, fish, 2 UI kits), creature sheet and Pinterest boards. Each gets `codex add`ed as a top anchor. The Sketchfab API key goes in the env var `SKETCHFAB_API_TOKEN` (never in files); in Claude cloud sessions Sketchfab is already connected.
