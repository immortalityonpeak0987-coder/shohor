# Shohor

An original browser open-world game prototype set in **Kolkata** (Park Street tile), featuring third-person exploration and a drivable Kolkata yellow Ambassador-style taxi built with procedural Three.js geometry and Rapier 3D physics.

Live demo: https://immortalityonpeak0987-coder.github.io/shohor/

## Tech Stack
- **Vite** + **TypeScript** (`strict: true`)
- **Three.js** (rendering, shadows, merged OSM tile geometry, procedural taxi)
- **Rapier 3D** (`@dimforge/rapier3d-compat` — kinematic character controller, raycast vehicle controller, trimesh building colliders)
- Zero external runtime libraries or 3D model assets

## Run & Build
```bash
npm install
npm run dev       # Start local dev server
npm run typecheck # Run strict TypeScript check
npm run build     # Type check and build production bundle to dist/
npm run preview   # Preview production build under /shohor/
```

To regenerate the Park Street tile from Overpass API (caches raw response in `data/raw/`):
```bash
python scripts/fetch_osm.py
```

## Controls
### On Foot
- **Click canvas**: Lock mouse pointer for camera orbit (`Esc` to unlock)
- **Mouse move / Scroll**: Orbit camera / zoom in & out
- **WASD / Arrow keys**: Move relative to camera
- **Shift**: Run (`6 m/s`; default walk is `2 m/s`)
- **Space**: Jump
- **E**: Enter taxi when within `3 m`

### Driving
- **W / Up**: Accelerate (0–60 km/h ~7–8 s, top speed ~80 km/h)
- **S / Down**: Brake, then reverse
- **A / D**: Steer (speed-sensitive)
- **Space**: Handbrake
- **R**: Reset upright if flipped
- **E**: Exit taxi when speed is under `5 km/h`

## Debug Hook
`window.__game.observe()` returns `{ mode, position: { x, y, z }, speed, taxiSpeed, grounded, fps }`.

## Attribution
Map data © OpenStreetMap contributors (ODbL).
