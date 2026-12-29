# Shohor

Task 1 foundation for **Shohor**, an original browser open-world game set in Kolkata.

## Stack
- Vite + TypeScript (strict)
- Three.js
- Rapier 3D (`@dimforge/rapier3d-compat`)

## Run & Build
```bash
npm install
npm run dev       # Start local dev server (http://localhost:5173)
npm run typecheck # Run strict TypeScript type check
npm run build     # Type check and build production bundle to dist/
npm run preview   # Preview production build
```

## Controls
- **Click canvas**: Lock mouse pointer for camera orbit
- **Mouse move**: Orbit camera
- **Scroll wheel**: Zoom camera in/out
- **WASD / Arrow keys**: Move relative to camera
- **Shift**: Run (`6 m/s`; default walk is `2 m/s`)
- **Space**: Jump
- **Esc**: Release pointer lock

## Debug Hook
`window.__game.observe()` returns `{ position: { x, y, z }, speed, grounded, fps }`.
