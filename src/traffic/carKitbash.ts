import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { FleetMaterials } from './carModels';

export interface KitbashDims {
  readonly bodyW: number;
  readonly halfL: number;
  readonly waistY: number;
  readonly cabinZ: number;
  readonly cabinL: number;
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
  if (!mat) { mat = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.08 }); plateMats.set(color, mat); }
  return mat;
}

export function addRounded(
  root: THREE.Group, w: number, h: number, l: number, r: number,
  mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0,
): THREE.Mesh {
  const seg = Math.max(2, Math.min(3, Math.round(r * 25)));
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, l, seg, r), mat);
  mesh.position.set(x, y, z);
  if (rx || ry || rz) mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  root.add(mesh);
  return mesh;
}

/** Creates a smooth curved automotive side-profile extruded along X (+X 2D -> +Z front). */
export function buildProfileShell(
  pts: (s: THREE.Shape) => void,
  width: number,
  bevelSize = 0.06,
  bevelThick = 0.09,
  bevelSegs = 3,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  pts(shape);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevelThick * 2,
    bevelEnabled: true,
    bevelThickness: bevelThick,
    bevelSize,
    bevelSegments: bevelSegs,
    curveSegments: 8,
  });
  geo.translate(0, 0, -(width - bevelThick * 2) * 0.5);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Smooth rounded automotive kitbash details — zero sharp 90-degree brick edges or floating parts. */
export function applyCarKitbash(
  root: THREE.Group, d: KitbashDims, paint: THREE.Material, m: FleetMaterials,
): void {
  const hw = d.bodyW * 0.5;
  const frontGlassZ = d.cabinZ + d.cabinL * 0.44;
  const rearGlassZ = d.cabinZ - d.cabinL * 0.44;

  // 1. Rounded side wing mirrors, recessed door handles, chrome waist trim & sleek arch flares
  for (const sx of [-1, 1]) {
    addRounded(root, 0.14, 0.032, 0.04, 0.012, m.trim, sx * (hw + 0.05), d.waistY + 0.12, frontGlassZ - 0.18);
    addRounded(root, 0.13, 0.09, 0.08, 0.03, paint, sx * (hw + 0.13), d.waistY + 0.15, frontGlassZ - 0.21);
    addRounded(root, 0.03, 0.032, d.halfL * 1.72, 0.012, m.chrome, sx * (hw + 0.008), d.waistY - 0.04, 0);
    for (const dz of [d.cabinZ + 0.22, d.cabinZ - 0.44]) {
      addRounded(root, 0.045, 0.03, 0.18, 0.012, m.chrome, sx * (hw + 0.012), d.waistY + 0.05, dz);
    }
    // Smooth curved arch eyebrow above each wheel
    const archGeo = new THREE.TorusGeometry(d.wheelR + 0.055, 0.045, 8, 16, Math.PI);
    archGeo.rotateY(Math.PI / 2);
    for (const wz of [d.rz, d.fz]) {
      const arch = new THREE.Mesh(archGeo, m.trim);
      arch.position.set(sx * (hw - 0.03), d.wheelR, wz);
      root.add(arch);
    }
  }

  // 2. Aerodynamic shark-fin antenna centered on roof
  addRounded(root, 0.05, 0.1, 0.16, 0.02, m.trim, 0, d.roofY + 0.04, rearGlassZ + 0.3);

  // 3. Contoured rounded bumpers, plates, beveled headlights & amber indicators
  const pMat = getPlateMat(d.plateColor);
  for (const s of [-1, 1]) {
    const bz = s * (d.halfL + 0.03);
    addRounded(root, d.bodyW + 0.08, 0.14, 0.2, 0.05, m.chrome, 0, d.bmpY, bz);
    for (const ox of [-d.bodyW * 0.27, d.bodyW * 0.27]) {
      addRounded(root, 0.08, 0.17, 0.12, 0.03, m.trim, ox, d.bmpY + 0.02, bz + s * 0.05);
    }
    addRounded(root, 0.44, 0.12, 0.03, 0.01, pMat, 0, d.bmpY + 0.03, bz + s * 0.1);
    for (const sx of [-d.bodyW * 0.33, d.bodyW * 0.33]) {
      const lz = s * (d.halfL - 0.01);
      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), s > 0 ? m.head : m.tail);
      lens.scale.set(1.25, 0.68, 0.45);
      lens.position.set(sx, d.lightY, lz);
      root.add(lens);
      const ind = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 6), m.amber);
      ind.scale.set(1.1, 0.65, 0.45);
      ind.position.set(sx * 1.24, d.lightY - 0.06, lz - s * 0.02);
      root.add(ind);
    }
  }
}
