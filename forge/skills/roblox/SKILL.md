---
name: roblox
description: Roblox game building: Luau systems, Studio via the official Roblox Studio MCP, avatars on the original Roblox rig with the user's face pack, physics-based animation, Open Cloud uploads, art import. Use for any Roblox request.
---

# Roblox

## Hard rules (user's)
- **Never build R6 or any custom humanoid rig.** Characters use Roblox's original avatar rig as Roblox ships it. Faces come only from the user's face pack (upload once via Open Cloud; ids live in a `FaceIds` ModuleScript; never invent ids).
- **Physics-based animation**, not canned keyframes alone: springs (critically damped ζ 0.5–1), `IKControl` for feet/hands/look-at, `AlignPosition/AlignOrientation`, `LinearVelocity`, BallSocket ragdoll from Motor6D on death/knockback, secondary motion on accessories.
- **No prototypes.** Full menu flow, saves, sounds, multi-client tested.

## Control
1. Roblox Studio built-in MCP (Studio → Assistant → Manage MCP Servers): run code in edit/play, read the tree, playtest, screenshots.
2. Rojo + `--!strict` Luau in the repo (source of truth), selene lint.
3. Open Cloud API (key in env, never in files) for asset/face uploads and publishing — publishing only with the user's OK.

## Architecture
Services/controllers · server-authoritative, validated RemoteEvents (rate-limit, type-check) · session-locked data (ProfileStore pattern) · StreamingEnabled · object pooling · no `require(id)`/`getfenv`/`loadstring` from Creator Store models (scan before use).

## Art into Roblox
MeshPart ≤20k tris, 1 texture per part (bake in Blender) · Blockbench models export per part (blockbench skill) · lighting per locked style (stylized: Future + Atmosphere + subtle Bloom; blocky/OG: Voxel/Compatibility, no post) · test at player camera distance.

## Verify
Studio MCP playtest solo + 2 clients, MicroProfiler frame time, player-camera screenshots into one sheet → art-director gate for visuals, GATE table for systems.
