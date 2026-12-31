import * as THREE from 'three';
import { applyCarKitbash } from './carKitbash';

export type CarType = 'taxi' | 'alto' | 'suv' | 'thar' | 'mercedes';

export interface CarSpec {
  readonly type: CarType;
  readonly halfW: number;
  readonly halfH: number;
  readonly halfL: number;
  readonly colors: readonly number[];
}

export const CAR_SPECS: Record<CarType, CarSpec> = {
  taxi: { type: 'taxi', halfW: 0.84, halfH: 0.65, halfL: 1.98, colors: [0xf2b000] },
  alto: { type: 'alto', halfW: 0.76, halfH: 0.62, halfL: 1.68, colors: [0xe8ecee, 0xc23b38, 0x3b6e9c, 0x9aa4ae] },
  suv: { type: 'suv', halfW: 0.94, halfH: 0.82, halfL: 2.24, colors: [0xe8e4dc, 0x262c34, 0x56626e, 0x7c2e2a] },
  thar: { type: 'thar', halfW: 0.92, halfH: 0.88, halfL: 2.04, colors: [0x1e2228, 0xb8292f, 0x4b5842, 0xc97b32] },
  mercedes: { type: 'mercedes', halfW: 0.92, halfH: 0.62, halfL: 2.38, colors: [0x1a1e24, 0xd8dde2, 0x2b3c4e, 0x484e54] },
};

const wheelGeoCache = new Map<string, THREE.CylinderGeometry>();
function getWheelGeo(r: number, w: number): THREE.CylinderGeometry {
  const key = `${r}_${w}`;
  let g = wheelGeoCache.get(key);
  if (!g) { g = new THREE.CylinderGeometry(r, r, w, 12); g.rotateZ(Math.PI / 2); wheelGeoCache.set(key, g); }
  return g;
}

export interface FleetMaterials {
  readonly glass: THREE.MeshPhysicalMaterial;
  readonly chrome: THREE.MeshStandardMaterial;
  readonly trim: THREE.MeshStandardMaterial;
  readonly tire: THREE.MeshStandardMaterial;
  readonly head: THREE.MeshStandardMaterial;
  readonly tail: THREE.MeshStandardMaterial;
  readonly amber: THREE.MeshStandardMaterial;
  readonly sign: THREE.MeshStandardMaterial;
}

export function createFleetMaterials(): FleetMaterials {
  return {
    glass: new THREE.MeshPhysicalMaterial({ color: 0x16202a, roughness: 0.04, metalness: 0.16, clearcoat: 1.0, clearcoatRoughness: 0.02, envMapIntensity: 1.6 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.16, metalness: 0.94, envMapIntensity: 1.5 }),
    trim: new THREE.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.72, metalness: 0.1 }),
    tire: new THREE.MeshStandardMaterial({ color: 0x171719, roughness: 0.92 }),
    head: new THREE.MeshStandardMaterial({ color: 0xfff7dc, emissive: 0xffeeb3, emissiveIntensity: 0.85 }),
    tail: new THREE.MeshStandardMaterial({ color: 0xd62828, emissive: 0xd62828, emissiveIntensity: 0.75 }),
    amber: new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.65 }),
    sign: new THREE.MeshStandardMaterial({ color: 0xfff1bf, emissive: 0xffe699, emissiveIntensity: 0.35, roughness: 0.35 }),
  };
}

function addWheels(root: THREE.Group, m: FleetMaterials, trackX: number, fz: number, rz: number, r: number, w: number): void {
  const wg = getWheelGeo(r, w);
  const hg = getWheelGeo(r * 0.56, w + 0.025);
  for (const sx of [-trackX, trackX]) {
    for (const sz of [rz, fz]) {
      const tire = new THREE.Mesh(wg, m.tire); tire.position.set(sx, r, sz); root.add(tire);
      const hub = new THREE.Mesh(hg, m.chrome); hub.position.set(sx, r, sz); root.add(hub);
    }
  }
}

/** Builds a detailed kitbashed clearcoat car model (+Z forward, wheels grounded at y=0). */
export function buildCarModel(type: CarType, colorHex: number, m: FleetMaterials): THREE.Group {
  const root = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({
    color: colorHex, roughness: 0.22, metalness: type === 'mercedes' ? 0.46 : 0.16,
    clearcoat: 1.0, clearcoatRoughness: 0.05, reflectivity: 1.0, envMapIntensity: 1.45,
  });
  const box = (w: number, h: number, l: number, mat: THREE.Material, y: number, z = 0, x = 0, cast = true): THREE.Mesh => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), mat);
    mesh.position.set(x, y, z); mesh.castShadow = cast; mesh.receiveShadow = true; root.add(mesh); return mesh;
  };

  if (type === 'alto') {
    box(1.5, 0.48, 3.3, paint, 0.52);
    box(1.36, 0.46, 1.98, paint, 0.96, -0.32);
    box(1.39, 0.32, 2.02, m.glass, 0.96, -0.32, 0, false);
    box(1.32, 0.06, 1.85, paint, 1.2, -0.32);
    for (const sx of [-0.52, 0.52]) box(0.05, 0.06, 1.5, m.trim, 1.26, -0.32, sx, false);
    box(0.84, 0.16, 0.05, m.trim, 0.46, 1.65, 0, false);
    box(0.32, 0.02, 0.03, m.trim, 0.9, -1.33, 0, false); // Rear hatch wiper
    applyCarKitbash(root, { bodyW: 1.5, halfL: 1.66, waistY: 0.64, cabinW: 1.36, cabinH: 0.46, cabinL: 1.98, cabinY: 0.96, cabinZ: -0.32, roofY: 1.23, bmpY: 0.28, lightY: 0.56, wheelR: 0.29, fz: 1.12, rz: -1.1, plateColor: 0xf4f4f0 }, paint, m);
    addWheels(root, m, 0.72, 1.12, -1.1, 0.29, 0.18);
  } else if (type === 'suv') {
    box(1.84, 0.64, 4.4, paint, 0.72);
    box(1.66, 0.56, 2.75, paint, 1.3, -0.35);
    box(1.69, 0.38, 2.79, m.glass, 1.3, -0.35, 0, false);
    box(1.64, 0.07, 2.55, paint, 1.58, -0.36);
    for (const sx of [-0.66, 0.66]) {
      box(0.07, 0.09, 2.1, m.chrome, 1.65, -0.35, sx, false); // Roof rails
      box(0.18, 0.06, 2.15, m.trim, 0.38, -0.05, sx * 1.44, false); // Running board step
    }
    box(0.92, 0.24, 1.35, m.trim, 1.74, -0.45, 0, false); // Roof cargo box
    box(1.52, 0.08, 0.24, paint, 1.62, -1.62, 0, false); // Spoiler
    box(0.96, 0.28, 0.06, m.trim, 0.74, 2.2, 0, false);
    box(0.96, 0.04, 0.07, m.chrome, 0.78, 2.21, 0, false);
    for (const sz of [-2.22, 2.22]) box(1.1, 0.12, 0.08, m.chrome, 0.44, sz, 0, false); // Skid plates
    for (const sx of [-0.55, 0.55]) box(0.14, 0.08, 0.1, m.chrome, 0.36, -2.23, sx, false); // Dual exhaust
    applyCarKitbash(root, { bodyW: 1.84, halfL: 2.22, waistY: 0.9, cabinW: 1.66, cabinH: 0.56, cabinL: 2.75, cabinY: 1.3, cabinZ: -0.35, roofY: 1.62, bmpY: 0.36, lightY: 0.82, wheelR: 0.39, fz: 1.38, rz: -1.36, plateColor: 0xf4f4f0 }, paint, m);
    addWheels(root, m, 0.88, 1.38, -1.36, 0.39, 0.26);
  } else if (type === 'thar') {
    box(1.76, 0.64, 3.9, paint, 0.78);
    box(1.56, 0.62, 2.08, m.trim, 1.38, -0.52);
    box(1.59, 0.4, 2.12, m.glass, 1.38, -0.52, 0, false);
    box(1.48, 0.09, 0.12, m.trim, 1.05, 1.18, 0, false); // Hood vents
    for (const sx of [-0.92, 0.92]) {
      box(0.14, 0.07, 1.85, m.trim, 0.44, -0.05, sx, false); // Rock sliders
      for (const sz of [-1.25, 1.28]) box(0.22, 0.24, 0.88, m.trim, 0.64, sz, sx, false); // Wide flares
    }
    box(0.08, 0.65, 0.08, m.trim, 1.28, 0.48, -0.84, false); // Off-road snorkel
    box(0.9, 0.32, 0.08, m.trim, 0.8, 1.96, 0, false);
    for (let i = -3; i <= 3; i += 1) box(0.05, 0.24, 0.09, paint, 0.8, 1.97, i * 0.11, false);
    box(1.22, 0.09, 0.14, m.chrome, 1.73, 0.44, 0, false); // Roof LED light bar
    const spare = new THREE.Mesh(getWheelGeo(0.4, 0.26), m.tire);
    spare.rotation.y = Math.PI / 2; spare.position.set(0, 0.96, -2.06); root.add(spare);
    const sHub = new THREE.Mesh(getWheelGeo(0.2, 0.29), m.chrome);
    sHub.rotation.y = Math.PI / 2; sHub.position.set(0, 0.96, -2.06); root.add(sHub);
    applyCarKitbash(root, { bodyW: 1.76, halfL: 1.98, waistY: 0.94, cabinW: 1.56, cabinH: 0.62, cabinL: 2.08, cabinY: 1.38, cabinZ: -0.52, roofY: 1.7, bmpY: 0.4, lightY: 0.84, wheelR: 0.42, fz: 1.3, rz: -1.25, plateColor: 0xf4f4f0 }, paint, m);
    addWheels(root, m, 0.86, 1.3, -1.25, 0.42, 0.3);
  } else if (type === 'mercedes') {
    box(1.82, 0.46, 4.68, paint, 0.56);
    box(1.36, 0.08, 1.62, paint, 0.8, 1.35); // Sculpted long hood
    box(1.54, 0.42, 2.38, paint, 0.98, -0.22);
    box(1.57, 0.3, 2.42, m.glass, 0.98, -0.22, 0, false);
    box(1.48, 0.06, 2.1, paint, 1.2, -0.24);
    box(1.12, 0.07, 1.05, m.glass, 1.21, -0.1, 0, false); // Panoramic sunroof
    box(1.0, 0.22, 0.06, m.trim, 0.54, 2.34, 0, false);
    for (const sy of [0.49, 0.56, 0.62]) box(0.96, 0.025, 0.07, m.chrome, sy, 2.35, 0, false);
    box(1.44, 0.06, 0.16, paint, 0.83, -2.28, 0, false); // Ducktail trunk lip
    for (const sx of [-0.52, 0.52]) {
      box(0.22, 0.07, 0.08, m.chrome, 0.32, -2.35, sx, false); // Dual exhaust
      box(0.32, 0.07, 0.06, m.trim, 0.42, 2.33, sx * 1.15, false); // Aero intake vents
    }
    applyCarKitbash(root, { bodyW: 1.82, halfL: 2.36, waistY: 0.68, cabinW: 1.54, cabinH: 0.42, cabinL: 2.38, cabinY: 0.98, cabinZ: -0.22, roofY: 1.23, bmpY: 0.32, lightY: 0.62, wheelR: 0.34, fz: 1.48, rz: -1.42, plateColor: 0xf4f4f0 }, paint, m);
    addWheels(root, m, 0.86, 1.48, -1.42, 0.34, 0.24);
  } else {
    box(1.66, 0.52, 3.92, paint, 0.58);
    box(1.26, 0.1, 1.0, paint, 0.85, 1.28); // Classic rounded hood crown
    box(1.32, 0.08, 0.68, paint, 0.82, -1.52); // Boot bulge
    box(1.42, 0.5, 2.02, paint, 1.04, -0.14);
    box(1.45, 0.34, 2.06, m.glass, 1.04, -0.14, 0, false);
    for (const sx of [-0.52, 0.52]) box(0.04, 0.08, 1.28, m.chrome, 1.33, -0.22, sx, false); // Roof carrier rails
    box(0.46, 0.14, 0.18, m.sign, 1.38, 0.14, 0, false); // TAXI roof sign
    box(0.84, 0.22, 0.05, m.trim, 0.54, 1.96, 0, false);
    for (const sy of [0.49, 0.56]) box(0.82, 0.025, 0.06, m.chrome, sy, 1.97, 0, false);
    applyCarKitbash(root, { bodyW: 1.66, halfL: 1.97, waistY: 0.72, cabinW: 1.42, cabinH: 0.5, cabinL: 2.02, cabinY: 1.04, cabinZ: -0.14, roofY: 1.3, bmpY: 0.32, lightY: 0.64, wheelR: 0.33, fz: 1.28, rz: -1.24, plateColor: 0xf2bf26 }, paint, m);
    addWheels(root, m, 0.78, 1.28, -1.24, 0.33, 0.21);
  }
  return root;
}
