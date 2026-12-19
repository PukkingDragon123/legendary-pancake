# Building a game (load only for `/forge game` or real game builds)

## Before code
- Goal in one line + "finished" described as a screenshot. Pre-mortem: top 3 risks + prevention.
- `STATE.md` (≤150 lines): brief, locked style, decisions, file map, toolchain, checklist. Resume = read only STATE.md + LOCKS.md.
- Checklist = every feature asked + the content bar. Ticked only when seen working in the running build.

## Content bar (unless the user asks smaller)
Title, how-to-play, pause, settings, game over, win, restart · 3+ enemy/obstacle types · 3+ stages or escalating waves · 1 signature mechanic · 2+ pickups/upgrades · sound on every action + music · saved progress. "Basic version" = failure.

## Feel
Platformer: coyote 80–120 ms, jump buffer 100 ms, variable jump, fall gravity 1.5–2× · combat: hit-stop 40–80 ms, trauma² shake, knockback, white flash · UI ease-out 150–250 ms + sound · physics for reactive motion (springs ζ 0.5–1, IK, ragdoll), never linear tweens on living things.

## Audio
2–4 variants + pitch jitter per action · music −16 LUFS (`ffmpeg -af loudnorm=I=-16:TP=-1`) · ducking · menu/game/boss tracks.

## Engines
- Web: canvas/WebGL or three.js, 60 fps, CONFIG block, integer scaling for pixel art.
- Roblox: roblox skill. Godot: headless tests + export. Unreal: UBT + editor Python/official MCP; prefixes SM_/SK_/M_/MI_/T_/BP_. Unity: official Claude Code plugin.

## Outside assets (order)
User uploads → CC0 (Kenney, Quaternius, Poly Haven, ambientCG) → itch.io free → OpenGameArt CC0/CC-BY → Sketchfab CC0/CC-BY (`codex search --dl`) → generated. Record every licence in CREDITS.md. Restyle everything to the lock. Never ripped assets or unclear licences.

## Done = all true (show as a GATE table: item | PASS/FAIL | evidence)
Runs in the real engine · autoplay script plays start → fail → restart → win · zero console errors · frame time on target · art gate passed (score shown) · every requested feature ticked · every action has sound.

## Safety (one batched approval)
Ask before: deleting outside the project, system installs, spending money, publishing, sending messages, account changes. Keys only from env / OS keychain; never in code, logs, STATE.md or commits.
