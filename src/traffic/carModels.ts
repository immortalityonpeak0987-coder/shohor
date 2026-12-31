import * as THREE from 'three';
import { addRounded, applyCarKitbash, buildProfileShell } from './carKitbash';

export type CarType = 'taxi' | 'alto' | 'suv' | 'thar' | 'mercedes';

export interface CarSpec {
  readonly type: CarType; readonly halfW: number; readonly halfH: number; readonly halfL: number;
  readonly colors: readonly number[];
}

export const CAR_SPECS: Record<CarType, CarSpec> = {
  taxi: { type: 'taxi', halfW: 0.84, halfH: 0.65, halfL: 1.98, colors: [0xf2b000] },
  alto: { type: 'alto', halfW: 0.76, halfH: 0.62, halfL: 1.68, colors: [0xe8ecee, 0xc23b38, 0x3b6e9c, 0x9aa4ae] },
  suv: { type: 'suv', halfW: 0.94, halfH: 0.82, halfL: 2.24, colors: [0xdcd6cc, 0x262c34, 0x56626e, 0x823530] },
  thar: { type: 'thar', halfW: 0.92, halfH: 0.88, halfL: 2.04, colors: [0x1e2228, 0xb8292f, 0x4b5842, 0xc97b32] },
  mercedes: { type: 'mercedes', halfW: 0.92, halfH: 0.62, halfL: 2.38, colors: [0x1a1e24, 0xd8dde2, 0x2b3c4e, 0x484e54] },
};

const wheelGeoCache = new Map<string, { tire: THREE.BufferGeometry; rim: THREE.BufferGeometry; cap: THREE.BufferGeometry }>();
function getWheelGeos(r: number, w: number) {
  const key = `${r}_${w}`;
  let entry = wheelGeoCache.get(key);
  if (!entry) {
    // Rounded toroidal shoulder rubber tire + recessed alloy rim + chrome hubcap (24 smooth segs)
    const tire = new THREE.TorusGeometry(r * 0.74, r * 0.26, 12, 24);
    tire.rotateY(Math.PI / 2);
    const rim = new THREE.CylinderGeometry(r * 0.54, r * 0.54, w * 0.82, 20);
    rim.rotateZ(Math.PI / 2);
    const cap = new THREE.CylinderGeometry(r * 0.22, r * 0.24, w * 0.96, 14);
    cap.rotateZ(Math.PI / 2);
    entry = { tire, rim, cap };
    wheelGeoCache.set(key, entry);
  }
  return entry;
}

export interface FleetMaterials {
  readonly glass: THREE.MeshPhysicalMaterial;
  readonly chrome: THREE.MeshStandardMaterial;
  readonly trim: THREE.MeshStandardMaterial;
  readonly tire: THREE.MeshStandardMaterial;
  readonly alloy: THREE.MeshStandardMaterial;
  readonly head: THREE.MeshStandardMaterial;
  readonly tail: THREE.MeshStandardMaterial;
  readonly amber: THREE.MeshStandardMaterial;
  readonly sign: THREE.MeshStandardMaterial;
}

export function createFleetMaterials(): FleetMaterials {
  return {
    glass: new THREE.MeshPhysicalMaterial({ color: 0x16202a, roughness: 0.04, metalness: 0.16, clearcoat: 1.0, clearcoatRoughness: 0.02, envMapIntensity: 1.65 }),
    chrome: new THREE.MeshPhysicalMaterial({ color: 0xe2e8f0, roughness: 0.14, metalness: 0.95, clearcoat: 1.0, clearcoatRoughness: 0.04, envMapIntensity: 1.55 }),
    alloy: new THREE.MeshPhysicalMaterial({ color: 0xbac3cc, roughness: 0.24, metalness: 0.84, clearcoat: 1.0, clearcoatRoughness: 0.08, envMapIntensity: 1.35 }),
    trim: new THREE.MeshPhysicalMaterial({ color: 0x1c1f24, roughness: 0.52, metalness: 0.12, clearcoat: 0.5, clearcoatRoughness: 0.26 }),
    tire: new THREE.MeshStandardMaterial({ color: 0x161719, roughness: 0.92 }),
    head: new THREE.MeshStandardMaterial({ color: 0xfff8dc, emissive: 0xffefb8, emissiveIntensity: 0.9 }),
    tail: new THREE.MeshStandardMaterial({ color: 0xd62828, emissive: 0xd62828, emissiveIntensity: 0.78 }),
    amber: new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.65 }),
    sign: new THREE.MeshPhysicalMaterial({ color: 0xfff2c2, emissive: 0xffe699, emissiveIntensity: 0.38, roughness: 0.25, clearcoat: 0.9, clearcoatRoughness: 0.08 }),
  };
}

function addWheels(root: THREE.Group, m: FleetMaterials, trackX: number, fz: number, rz: number, r: number, w: number): void {
  const g = getWheelGeos(r, w);
  for (const sx of [-trackX, trackX]) {
    for (const sz of [rz, fz]) {
      const wg = new THREE.Group(); wg.position.set(sx, r, sz);
      wg.add(new THREE.Mesh(g.tire, m.tire), new THREE.Mesh(g.rim, m.alloy), new THREE.Mesh(g.cap, m.chrome));
      root.add(wg);
    }
  }
}

function addGreenhouse(root: THREE.Group, pts: (s: THREE.Shape) => void, w: number, mat: THREE.Material): void {
  const geo = buildProfileShell(pts, w, 0.035, 0.05, 2);
  const mesh = new THREE.Mesh(geo, mat);
  root.add(mesh);
}

/** Smooth sculpted beveled car models (+Z forward, grounded at y=0, zero raw brick edges). */
export function buildCarModel(type: CarType, colorHex: number, m: FleetMaterials): THREE.Group {
  const root = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({
    color: colorHex, roughness: 0.22, metalness: type === 'mercedes' ? 0.48 : 0.16,
    clearcoat: 1.0, clearcoatRoughness: 0.05, reflectivity: 1.0, envMapIntensity: 1.45,
  });

  if (type === 'alto') {
    const body = new THREE.Mesh(buildProfileShell((s) => {
      s.moveTo(-1.58, 0.24); s.lineTo(1.56, 0.24); s.quadraticCurveTo(1.66, 0.48, 1.54, 0.66);
      s.quadraticCurveTo(1.18, 0.78, 0.62, 0.8); s.quadraticCurveTo(0.28, 1.24, -0.02, 1.28);
      s.lineTo(-1.02, 1.28); s.quadraticCurveTo(-1.42, 1.24, -1.56, 0.76); s.closePath();
    }, 1.48, 0.05, 0.07), paint);
    body.castShadow = true; body.receiveShadow = true; root.add(body);
    addGreenhouse(root, (s) => { s.moveTo(-1.32, 0.82); s.lineTo(0.56, 0.82); s.lineTo(0.18, 1.18); s.lineTo(-1.05, 1.18); s.closePath(); }, 1.52, m.glass);
    for (const sx of [-0.52, 0.52]) addRounded(root, 0.05, 0.05, 1.32, 0.02, m.trim, sx, 1.35, -0.45);
    applyCarKitbash(root, { bodyW: 1.48, halfL: 1.62, waistY: 0.7, cabinZ: -0.36, cabinL: 1.82, roofY: 1.32, bmpY: 0.29, lightY: 0.54, wheelR: 0.29, fz: 1.1, rz: -1.08, plateColor: 0xf4f4f0 }, paint, m);
    addWheels(root, m, 0.72, 1.1, -1.08, 0.29, 0.18);
  } else if (type === 'suv') {
    const body = new THREE.Mesh(buildProfileShell((s) => {
      s.moveTo(-2.14, 0.34); s.lineTo(2.12, 0.34); s.quadraticCurveTo(2.22, 0.62, 2.1, 0.88);
      s.quadraticCurveTo(1.7, 0.98, 1.0, 0.98); s.quadraticCurveTo(0.58, 1.48, 0.26, 1.56);
      s.lineTo(-1.62, 1.56); s.quadraticCurveTo(-1.98, 1.52, -2.1, 0.96); s.closePath();
    }, 1.82, 0.06, 0.09), paint);
    body.castShadow = true; body.receiveShadow = true; root.add(body);
    addGreenhouse(root, (s) => { s.moveTo(-1.86, 1.02); s.lineTo(0.92, 1.02); s.lineTo(0.42, 1.46); s.lineTo(-1.62, 1.46); s.closePath(); }, 1.86, m.glass);
    // Sleek rounded aerodynamic roof cargo pod + chrome rails + spoiler
    addRounded(root, 0.88, 0.22, 1.55, 0.09, m.trim, 0, 1.74, -0.58);
    for (const sx of [-0.66, 0.66]) addRounded(root, 0.06, 0.07, 1.98, 0.025, m.chrome, sx, 1.66, -0.62);
    addRounded(root, 1.52, 0.07, 0.28, 0.03, paint, 0, 1.62, -1.86, -0.15);
    addRounded(root, 0.98, 0.22, 0.08, 0.02, m.trim, 0, 0.72, 2.18); // Grille
    applyCarKitbash(root, { bodyW: 1.82, halfL: 2.2, waistY: 0.92, cabinZ: -0.52, cabinL: 2.48, roofY: 1.62, bmpY: 0.36, lightY: 0.78, wheelR: 0.39, fz: 1.36, rz: -1.36, plateColor: 0xf4f4f0 }, paint, m);
    addWheels(root, m, 0.88, 1.36, -1.36, 0.39, 0.26);
  } else if (type === 'thar') {
    const body = new THREE.Mesh(buildProfileShell((s) => {
      s.moveTo(-1.92, 0.4); s.lineTo(1.88, 0.4); s.quadraticCurveTo(1.98, 0.68, 1.9, 0.96);
      s.lineTo(0.68, 1.0); s.lineTo(0.42, 1.62); s.lineTo(-1.68, 1.62);
      s.quadraticCurveTo(-1.86, 1.56, -1.9, 0.96); s.closePath();
    }, 1.74, 0.05, 0.08), paint);
    body.castShadow = true; body.receiveShadow = true; root.add(body);
    addGreenhouse(root, (s) => { s.moveTo(-1.72, 1.04); s.lineTo(0.6, 1.04); s.lineTo(0.38, 1.52); s.lineTo(-1.6, 1.52); s.closePath(); }, 1.78, m.glass);
    addRounded(root, 1.68, 0.1, 2.02, 0.04, m.trim, 0, 1.66, -0.64); // Hardtop cap
    addRounded(root, 1.24, 0.08, 0.12, 0.03, m.chrome, 0, 1.74, 0.36); // Roof light bar
    addRounded(root, 0.92, 0.3, 0.08, 0.02, m.trim, 0, 0.82, 1.96); // 7-slot grille base
    for (let i = -3; i <= 3; i += 1) addRounded(root, 0.04, 0.22, 0.09, 0.01, paint, i * 0.11, 0.82, 1.97);
    const sg = getWheelGeos(0.39, 0.26);
    const spare = new THREE.Group(); spare.position.set(0, 0.96, -2.06); spare.rotation.y = Math.PI / 2;
    spare.add(new THREE.Mesh(sg.tire, m.tire), new THREE.Mesh(sg.rim, m.alloy), new THREE.Mesh(sg.cap, m.chrome));
    root.add(spare);
    applyCarKitbash(root, { bodyW: 1.74, halfL: 1.96, waistY: 0.96, cabinZ: -0.58, cabinL: 2.02, roofY: 1.71, bmpY: 0.42, lightY: 0.84, wheelR: 0.41, fz: 1.3, rz: -1.25, plateColor: 0xf4f4f0 }, paint, m);
    addWheels(root, m, 0.86, 1.3, -1.25, 0.41, 0.28);
  } else if (type === 'mercedes') {
    const body = new THREE.Mesh(buildProfileShell((s) => {
      s.moveTo(-2.26, 0.26); s.lineTo(2.22, 0.26); s.quadraticCurveTo(2.36, 0.48, 2.24, 0.68);
      s.quadraticCurveTo(1.72, 0.78, 0.88, 0.78); s.quadraticCurveTo(0.28, 1.24, -0.18, 1.26);
      s.lineTo(-0.88, 1.26); s.quadraticCurveTo(-1.42, 1.18, -1.78, 0.82);
      s.quadraticCurveTo(-2.14, 0.78, -2.28, 0.6); s.closePath();
    }, 1.8, 0.06, 0.09), paint);
    body.castShadow = true; body.receiveShadow = true; root.add(body);
    addGreenhouse(root, (s) => { s.moveTo(-1.54, 0.82); s.lineTo(0.76, 0.82); s.lineTo(0.18, 1.17); s.lineTo(-1.02, 1.17); s.closePath(); }, 1.84, m.glass);
    addRounded(root, 1.0, 0.2, 0.08, 0.02, m.trim, 0, 0.56, 2.3);
    for (const sy of [0.51, 0.58]) addRounded(root, 0.96, 0.025, 0.09, 0.01, m.chrome, 0, sy, 2.31);
    for (const sx of [-0.52, 0.52]) addRounded(root, 0.22, 0.07, 0.1, 0.025, m.chrome, sx, 0.3, -2.32); // Dual exhaust
    applyCarKitbash(root, { bodyW: 1.8, halfL: 2.32, waistY: 0.72, cabinZ: -0.34, cabinL: 2.2, roofY: 1.32, bmpY: 0.32, lightY: 0.58, wheelR: 0.34, fz: 1.46, rz: -1.42, plateColor: 0xf4f4f0 }, paint, m);
    addWheels(root, m, 0.86, 1.46, -1.42, 0.34, 0.24);
  } else {
    // Smooth sculpted classic Kolkata yellow Ambassador saloon
    const body = new THREE.Mesh(buildProfileShell((s) => {
      s.moveTo(-1.88, 0.26); s.lineTo(1.86, 0.26); s.quadraticCurveTo(1.98, 0.54, 1.88, 0.72);
      s.quadraticCurveTo(1.5, 0.82, 0.92, 0.8); s.quadraticCurveTo(0.45, 1.32, 0.1, 1.36);
      s.lineTo(-0.85, 1.36); s.quadraticCurveTo(-1.26, 1.3, -1.5, 0.82);
      s.quadraticCurveTo(-1.82, 0.76, -1.9, 0.56); s.closePath();
    }, 1.66, 0.06, 0.09), paint);
    body.castShadow = true; body.receiveShadow = true; root.add(body);
    addGreenhouse(root, (s) => { s.moveTo(-1.32, 0.84); s.lineTo(0.8, 0.84); s.lineTo(0.32, 1.26); s.lineTo(-0.98, 1.26); s.closePath(); }, 1.7, m.glass);
    addRounded(root, 0.46, 0.14, 0.18, 0.04, m.sign, 0, 1.47, 0.02); // Smooth TAXI sign
    addRounded(root, 0.88, 0.24, 0.08, 0.02, m.trim, 0, 0.56, 1.94);
    for (const sy of [0.5, 0.58]) addRounded(root, 0.84, 0.025, 0.09, 0.01, m.chrome, 0, sy, 1.95);
    applyCarKitbash(root, { bodyW: 1.66, halfL: 1.96, waistY: 0.76, cabinZ: -0.26, cabinL: 2.02, roofY: 1.42, bmpY: 0.31, lightY: 0.62, wheelR: 0.33, fz: 1.26, rz: -1.24, plateColor: 0xf2bf26 }, paint, m);
    addWheels(root, m, 0.78, 1.26, -1.24, 0.33, 0.21);
  }
  return root;
}
