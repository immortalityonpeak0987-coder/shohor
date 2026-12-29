# AGENTS.md — Shohor

## Stack
- Vite + TypeScript (`strict: true`, `noUnusedLocals`, `noUnusedParameters`)
- `three`
- `@dimforge/rapier3d-compat`
- No React, no extra runtime libraries, no external assets.

## Project Layout
- `src/config.ts` — All tunable constants (world, lighting, physics, player, camera, level geometry)
- `src/core/` — `renderer.ts` (WebGLRenderer, scene, resize, DPR cap), `input.ts` (keyboard, pointer lock, wheel), `loop.ts` (fixed 60 Hz accumulator loop)
- `src/world/` — `physics.ts` (Rapier world & helpers), `level.ts` (200x200 m ground + grid, lights + shadows, 10 obstacle boxes, ramp, staircase)
- `src/player/` — `controller.ts` (capsule + front marker, Rapier kinematic character controller, interpolation)
- `src/camera/` — `thirdPerson.ts` (orbit yaw/pitch, zoom, smooth follow, raycast wall-clip prevention)
- `src/ui/` — `hud.ts` (minimal HUD: FPS, position, controls help)
- `src/main.ts` — App bootstrap and `window.__game.observe()`

## Engineering Rules
- Keep every source file under 200 lines.
- Put all tunable numbers in `src/config.ts`.
- Run physics at a fixed 60 Hz step with interpolated rendering.
- Avoid object allocations inside the frame loop (reuse scratch objects/primitives).
- Handle window resize and cap pixel ratio at `2`.
- Keep `window.__game.observe()` returning player position, speed, grounded, and FPS.
- Task 1 scope only: no cars, NPCs, maps, or menus.
