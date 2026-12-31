import * as THREE from 'three';
import type { FleetMaterials } from './carModels';

export interface KitbashDims {
  readonly bodyW: number;
  readonly halfL: number;
  readonly waistY: number;
  readonly cabinW: number;
  readonly cabinH: number;
  readonly cabinL: number;
  readonly cabinY: number;
  readonly cabinZ: number;
  readonly roofY: number;
  readonly bmpY: number;
  readonly lightY: number;
  readonly wheelR: number;
  readonly fz: number;
  readonly rz: number;
  readonly plateColor: number;
}

const plateMats = new Map<number, THREE.MeshStandardMaterial>();
function getPlateMat(color: number): THREE.MeshStandardMaterial {
  let mat = plateMats.get(color);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.08 });
    plateMats.set(color, mat);
  }
  return mat;
}

function addBox(
  root: THREE.Group, w: number, h: number, l: number,
  mat: THREE.Material, x: number, y: number, z: number, rx = 0, rz = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), mat);
  mesh.position.set(x, y, z);
  if (rx !== 0 || rz !== 0) mesh.rotation.set(rx, 0, rz);
  root.add(mesh);
  return mesh;
}

/** Applies shared realistic automotive kitbash parts to any traffic car model. */
export function applyCarKitbash(
  root: THREE.Group,
  d: KitbashDims,
  paint: THREE.Material,
  m: FleetMaterials,
): void {
  const hw = d.bodyW * 0.5;
  const cw = d.cabinW * 0.5;
  const cl = d.cabinL * 0.5;

  // 1. Wing mirrors on stalks, door handles, side waist trim & mudflaps
  for (const sx of [-1, 1]) {
    addBox(root, 0.14, 0.025, 0.03, m.trim, sx * (hw + 0.06), d.waistY + 0.14, d.cabinZ + cl - 0.18);
    addBox(root, 0.12, 0.085, 0.07, paint, sx * (hw + 0.14), d.waistY + 0.16, d.cabinZ + cl - 0.2);
    addBox(root, 0.025, 0.04, d.halfL * 1.88, m.chrome, sx * (hw + 0.01), d.waistY - 0.03, 0);
    for (const dz of [d.cabinZ + 0.28, d.cabinZ - 0.42]) {
      addBox(root, 0.045, 0.032, 0.17, m.chrome, sx * (hw + 0.018), d.waistY + 0.06, dz);
    }
    // Wheel-arch flares & mudflaps
    for (const wz of [d.rz, d.fz]) {
      addBox(root, 0.09, 0.16, d.wheelR * 2.15, m.trim, sx * (hw + 0.025), d.wheelR + 0.17, wz);
      addBox(root, 0.2, 0.14, 0.03, m.trim, sx * (hw - 0.09), d.wheelR * 0.45, wz - d.wheelR - 0.04);
    }
    // A, B, C window pillars framing real separate panes
    addBox(root, 0.055, d.cabinH * 0.96, 0.075, paint, sx * (cw + 0.008), d.cabinY, d.cabinZ + cl - 0.04, -0.2);
    addBox(root, 0.055, d.cabinH * 0.94, 0.085, m.trim, sx * (cw + 0.008), d.cabinY, d.cabinZ - 0.02);
    addBox(root, 0.065, d.cabinH * 0.96, 0.11, paint, sx * (cw + 0.008), d.cabinY, d.cabinZ - cl + 0.06, 0.18);
    // Roof drip rail trim
    addBox(root, 0.03, 0.025, d.cabinL * 0.96, m.chrome, sx * cw, d.roofY + 0.01, d.cabinZ);
  }

  // 2. Windshield wipers
  for (const wx of [-0.24, 0.2]) {
    addBox(root, 0.34, 0.018, 0.025, m.trim, wx, d.waistY + 0.14, d.cabinZ + cl + 0.06, 0, 0.16);
  }

  // 3. Rooftop shark-fin / radio antenna
  addBox(root, 0.04, 0.11, 0.14, m.trim, 0, d.roofY + 0.07, d.cabinZ - cl + 0.28);

  // 4. Bumpers with rubber overriders, license plates & amber corner indicators
  const pMat = getPlateMat(d.plateColor);
  for (const s of [-1, 1]) {
    const bz = s * (d.halfL + 0.02);
    addBox(root, d.bodyW + 0.09, 0.13, 0.14, m.chrome, 0, d.bmpY, bz);
    for (const ox of [-d.bodyW * 0.28, d.bodyW * 0.28]) {
      addBox(root, 0.07, 0.16, 0.11, m.trim, ox, d.bmpY + 0.02, bz + s * 0.04);
    }
    addBox(root, 0.42, 0.12, 0.03, pMat, 0, d.bmpY + 0.04, bz + s * 0.075);
    for (const sx of [-d.bodyW * 0.34, d.bodyW * 0.34]) {
      addBox(root, 0.26, 0.12, 0.06, s > 0 ? m.head : m.tail, sx, d.lightY, s * d.halfL);
      addBox(root, 0.11, 0.07, 0.06, m.amber, sx * 1.18, d.lightY - 0.04, s * d.halfL);
    }
  }
}
