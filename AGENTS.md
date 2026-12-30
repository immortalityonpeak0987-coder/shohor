# AGENTS.md — Shohor

## Stack
- Vite + TypeScript (`strict: true`, `noUnusedLocals`, `noUnusedParameters`)
- `three`
- `@dimforge/rapier3d-compat`
- No React, no extra runtime libraries, no external assets.

## Project Layout
- `src/config.ts` — All tunable constants (world, lighting, physics, player, camera, level geometry)
- `src/core/` — `renderer.ts` (WebGLRenderer, scene, resize, DPR cap), `input.ts` (keyboard, pointer lock, wheel), `loop.ts` (fixed 60 Hz accumulator loop)
- `src/world/` — `physics.ts` (Rapier world & helpers), `level.ts` (hemisphere + shadow-following directional light)
- `src/map/` — `types.ts`, `merge.ts`, `roads.ts`, `buildings.ts`, `loadTile.ts` (Park Street OSM tile loader, merged geometry, building colliders)
- `src/player/` — `controller.ts` (capsule + inner curved visor, Rapier kinematic character controller, interpolation)
- `src/camera/` — `thirdPerson.ts` (orbit yaw/pitch, zoom, smooth follow, raycast wall-clip prevention)
- `src/vehicle/` — `taxiMesh.ts` (procedural yellow taxi primitives), `taxiSetup.ts`, `taxi.ts` (Rapier `DynamicRayCastVehicleController`, controls, enter/exit)
- `src/ui/` — `hud.ts` (minimal HUD: FPS, speed km/h, position, enter/exit prompt, controls help, OSM attribution)
- `src/main.ts` — App bootstrap, walk/drive mode switching, and `window.__game.observe()`

## Engineering Rules
- Keep every source file under 200 lines.
- Put all tunable numbers in `src/config.ts`.
- Run physics at a fixed 60 Hz step with interpolated rendering.
- Avoid object allocations inside the frame loop (reuse scratch objects/primitives).
- Handle window resize and cap pixel ratio at `2`.
- Keep `window.__game.observe()` returning mode, position, speed, taxiSpeed, grounded, and FPS.
- Task 3 scope only: Park Street tile only; no other areas, traffic, NPCs, or missions.
