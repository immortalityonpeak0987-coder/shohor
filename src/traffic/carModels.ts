import * as THREE from 'three';
import { mergeBufferGeometries } from '../map/merge';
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
    const tire = new THREE.TorusGeometry(r * 0.74, r * 0.26, 12, 24); tire.rotateY(Math.PI / 2);
    const rim = new THREE.CylinderGeometry(r * 0.54, r * 0.54, w * 0.82, 20); rim.rotateZ(Math.PI / 2);
    const cap = new THREE.CylinderGeometry(r * 0.22, r * 0.24, w * 0.96, 14); cap.rotateZ(Math.PI / 2);
    entry = { tire, rim, cap }; wheelGeoCache.set(key, entry);
  }
  return entry;
}

export interface FleetMaterials {
  readonly glass: THREE.MeshPhysicalMaterial;
  readonly chrome: THREE.MeshPhysicalMaterial;
  readonly alloy: THREE.MeshPhysicalMaterial;
  readonly trim: THREE.MeshPhysicalMaterial;
  readonly tire: THREE.MeshStandardMaterial;
  readonly head: THREE.MeshStandardMaterial;
  readonly tail: THREE.MeshStandardMaterial;
  readonly amber: THREE.MeshStandardMaterial;
  readonly sign: THREE.MeshPhysicalMaterial;
}

export function createFleetMaterials(): FleetMaterials {
  return {
    glass: new THREE.MeshPhysicalMaterial({
      color: 0x1b2e3d, roughness: 0.04, metalness: 0.12,
      transparent: true, opacity: 0.36, depthWrite: false, side: THREE.DoubleSide,
      clearcoat: 1.0, clearcoatRoughness: 0.02, envMapIntensity: 1.75,
    }),
    chrome: new THREE.MeshPhysicalMaterial({ color: 0xe2e8f0, roughness: 0.14, metalness: 0.95, clearcoat: 1.0, clearcoatRoughness: 0.04, envMapIntensity: 1.55 }),
    alloy: new THREE.MeshPhysicalMaterial({ color: 0xbac3cc, roughness: 0.24, metalness: 0.84, clearcoat: 1.0, clearcoatRoughness: 0.08, envMapIntensity: 1.35 }),
    trim: new THREE.MeshPhysicalMaterial({ color: 0x1c1f24, roughness: 0.52, metalness: 0.12, clearcoat: 0.5, clearcoatRoughness: 0.26 }),
    tire: new THREE.MeshStandardMaterial({ color: 0x161719, roughness: 0.92 }),
    head: new THREE.MeshStandardMaterial({ color: 0xfff8dc, emissive: 0xffe4a8, emissiveIntensity: 1.85 }),
    tail: new THREE.MeshStandardMaterial({ color: 0xd62828, emissive: 0xff2e2e, emissiveIntensity: 1.65 }),
    amber: new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xff9f1c, emissiveIntensity: 1.15 }),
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

/** Merges static child meshes sharing the same material to slash draw calls 6x. */
function compactCarByMaterial(root: THREE.Group): void {
  root.updateMatrixWorld(true);
  const buckets = new Map<THREE.Material, { geos: THREE.BufferGeometry[]; cast: boolean; order: number }>();
  const remove: THREE.Mesh[] = [];
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || Array.isArray(obj.material)) return;
    const g = obj.geometry.clone(); g.applyMatrix4(obj.matrixWorld);
    const mat = obj.material;
    let b = buckets.get(mat);
    if (!b) { b = { geos: [], cast: false, order: obj.renderOrder }; buckets.set(mat, b); }
    b.geos.push(g); b.cast = b.cast || obj.castShadow; b.order = Math.max(b.order, obj.renderOrder);
    remove.push(obj);
  });
  for (const m of remove) m.removeFromParent();
  for (const [mat, b] of buckets) {
    const merged = mergeBufferGeometries(b.geos);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = b.cast; mesh.receiveShadow = true; mesh.renderOrder = b.order;
    root.add(mesh);
  }
}

/** Lower-body sculpted clearcoat cars with open pillar cabin, rear glass & seated RHD drivers (+Z forward). */
export function buildCarModel(type: CarType, colorHex: number, m: FleetMaterials, seedIdx = 0): THREE.Group {
  const root = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({
    color: colorHex, roughness: 0.16, metalness: type === 'mercedes' ? 0.56 : 0.24,
    clearcoat: 1.0, clearcoatRoughness: 0.035, reflectivity: 1.0, envMapIntensity: 1.9,
  });

  if (type === 'alto') {
    const body = new THREE.Mesh(buildProfileShell((s) => {
      s.moveTo(-1.56, 0.24); s.lineTo(1.56, 0.24); s.quadraticCurveTo(1.66, 0.48, 1.54, 0.66);
      s.quadraticCurveTo(1.18, 0.78, 0.64, 0.8); s.lineTo(-1.5, 0.8); s.quadraticCurveTo(-1.6, 0.56, -1.56, 0.24); s.closePath();
    }, 1.48, 0.04, 0.06), paint);
    body.castShadow = true; body.receiveShadow = true; root.add(body);
    for (const sx of [-0.52, 0.52]) addRounded(root, 0.05, 0.045, 1.24, 0.02, m.trim, sx, 1.38, -0.5);
    applyCarKitbash(root, {
      bodyW: 1.48, halfL: 1.62, waistY: 0.74, bmpY: 0.29, lightY: 0.54, wheelR: 0.29, fz: 1.1, rz: -1.08, plateColor: 0xf4f4f0,
      cabin: { baseY: 0.8, roofY: 1.32, roofW: 1.26, fBaseZ: 0.58, fRoofZ: 0.14, rBaseZ: -1.46, rRoofZ: -1.16, bPillarZ: -0.38, driverZ: -0.05 },
    }, paint, m, seedIdx);
    addWheels(root, m, 0.72, 1.1, -1.08, 0.29, 0.18);
  } else if (type === 'suv') {
    const body = new THREE.Mesh(buildProfileShell((s) => {
      s.moveTo(-2.14, 0.34); s.lineTo(2.12, 0.34); s.quadraticCurveTo(2.22, 0.62, 2.1, 0.88);
      s.quadraticCurveTo(1.7, 0.98, 1.0, 0.98); s.lineTo(-2.08, 0.98); s.quadraticCurveTo(-2.2, 0.68, -2.14, 0.34); s.closePath();
    }, 1.82, 0.05, 0.08), paint);
    body.castShadow = true; body.receiveShadow = true; root.add(body);
    addRounded(root, 0.86, 0.18, 1.48, 0.07, m.trim, 0, 1.66, -0.66);
    for (const sx of [-0.66, 0.66]) addRounded(root, 0.055, 0.06, 1.98, 0.02, m.chrome, sx, 1.62, -0.68);
    addRounded(root, 1.48, 0.06, 0.24, 0.025, paint, 0, 1.59, -1.84, -0.1);
    addRounded(root, 0.98, 0.22, 0.08, 0.02, m.trim, 0, 0.72, 2.18);
    applyCarKitbash(root, {
      bodyW: 1.82, halfL: 2.2, waistY: 0.94, bmpY: 0.36, lightY: 0.78, wheelR: 0.39, fz: 1.36, rz: -1.36, plateColor: 0xf4f4f0,
      cabin: { baseY: 0.98, roofY: 1.56, roofW: 1.56, fBaseZ: 0.94, fRoofZ: 0.42, rBaseZ: -2.04, rRoofZ: -1.78, bPillarZ: -0.14, cPillarZ: -1.06, driverZ: 0.16 },
    }, paint, m, seedIdx);
    addWheels(root, m, 0.88, 1.36, -1.36, 0.39, 0.26);
  } else if (type === 'thar') {
    const body = new THREE.Mesh(buildProfileShell((s) => {
      s.moveTo(-1.92, 0.4); s.lineTo(1.88, 0.4); s.quadraticCurveTo(1.98, 0.68, 1.9, 0.96);
      s.lineTo(0.68, 0.98); s.lineTo(-1.88, 0.98); s.quadraticCurveTo(-1.98, 0.7, -1.92, 0.4); s.closePath();
    }, 1.74, 0.04, 0.07), paint);
    body.castShadow = true; body.receiveShadow = true; root.add(body);
    addRounded(root, 0.92, 0.3, 0.08, 0.02, m.trim, 0, 0.82, 1.96);
    for (let i = -3; i <= 3; i += 1) addRounded(root, 0.04, 0.22, 0.09, 0.01, paint, i * 0.11, 0.82, 1.97);
    const sg = getWheelGeos(0.39, 0.26);
    const spare = new THREE.Group(); spare.position.set(0, 0.96, -2.06); spare.rotation.y = Math.PI / 2;
    spare.add(new THREE.Mesh(sg.tire, m.tire), new THREE.Mesh(sg.rim, m.alloy), new THREE.Mesh(sg.cap, m.chrome));
    root.add(spare);
    applyCarKitbash(root, {
      bodyW: 1.74, halfL: 1.96, waistY: 0.96, bmpY: 0.42, lightY: 0.84, wheelR: 0.41, fz: 1.3, rz: -1.25, plateColor: 0xf4f4f0,
      cabin: { baseY: 0.98, roofY: 1.62, roofW: 1.54, fBaseZ: 0.64, fRoofZ: 0.42, rBaseZ: -1.84, rRoofZ: -1.72, bPillarZ: -0.45, driverZ: -0.05, roofMat: m.trim },
    }, paint, m, seedIdx);
    addWheels(root, m, 0.86, 1.3, -1.25, 0.41, 0.28);
  } else if (type === 'mercedes') {
    const body = new THREE.Mesh(buildProfileShell((s) => {
      s.moveTo(-2.26, 0.26); s.lineTo(2.22, 0.26); s.quadraticCurveTo(2.36, 0.48, 2.24, 0.68);
      s.quadraticCurveTo(1.72, 0.78, 0.88, 0.78); s.lineTo(-1.74, 0.78);
      s.quadraticCurveTo(-2.14, 0.76, -2.28, 0.56); s.closePath();
    }, 1.8, 0.05, 0.08), paint);
    body.castShadow = true; body.receiveShadow = true; root.add(body);
    addRounded(root, 1.0, 0.2, 0.08, 0.02, m.trim, 0, 0.56, 2.3);
    for (const sy of [0.51, 0.58]) addRounded(root, 0.96, 0.025, 0.09, 0.01, m.chrome, 0, sy, 2.31);
    for (const sx of [-0.52, 0.52]) addRounded(root, 0.22, 0.07, 0.1, 0.025, m.chrome, sx, 0.3, -2.32);
    applyCarKitbash(root, {
      bodyW: 1.8, halfL: 2.32, waistY: 0.74, bmpY: 0.32, lightY: 0.58, wheelR: 0.34, fz: 1.46, rz: -1.42, plateColor: 0xf4f4f0,
      cabin: { baseY: 0.78, roofY: 1.28, roofW: 1.44, fBaseZ: 0.82, fRoofZ: 0.18, rBaseZ: -1.62, rRoofZ: -0.98, bPillarZ: -0.32, driverZ: 0.04 },
    }, paint, m, seedIdx);
    addWheels(root, m, 0.86, 1.46, -1.42, 0.34, 0.24);
  } else {
    const body = new THREE.Mesh(buildProfileShell((s) => {
      s.moveTo(-1.88, 0.26); s.lineTo(1.86, 0.26); s.quadraticCurveTo(1.98, 0.54, 1.88, 0.72);
      s.quadraticCurveTo(1.5, 0.82, 0.92, 0.8); s.lineTo(-1.46, 0.8);
      s.quadraticCurveTo(-1.82, 0.76, -1.9, 0.56); s.closePath();
    }, 1.66, 0.05, 0.08), paint);
    body.castShadow = true; body.receiveShadow = true; root.add(body);
    addRounded(root, 0.46, 0.14, 0.18, 0.04, m.sign, 0, 1.47, -0.2);
    addRounded(root, 0.88, 0.24, 0.08, 0.02, m.trim, 0, 0.56, 1.94);
    for (const sy of [0.5, 0.58]) addRounded(root, 0.84, 0.025, 0.09, 0.01, m.chrome, 0, sy, 1.95);
    applyCarKitbash(root, {
      bodyW: 1.66, halfL: 1.96, waistY: 0.76, bmpY: 0.31, lightY: 0.62, wheelR: 0.33, fz: 1.26, rz: -1.24, plateColor: 0xf2bf26,
      cabin: { baseY: 0.8, roofY: 1.36, roofW: 1.38, fBaseZ: 0.86, fRoofZ: 0.24, rBaseZ: -1.42, rRoofZ: -0.96, bPillarZ: -0.24, driverZ: 0.08 },
    }, paint, m, seedIdx);
    addWheels(root, m, 0.78, 1.26, -1.24, 0.33, 0.21);
  }
  compactCarByMaterial(root);
  return root;
}