import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { FleetMaterials } from './carModels';

export interface CabinDims {
  readonly baseY: number; readonly roofY: number; readonly roofW: number;
  readonly fBaseZ: number; readonly fRoofZ: number; readonly rBaseZ: number; readonly rRoofZ: number;
  readonly bPillarZ: number; readonly cPillarZ?: number; readonly driverZ: number;
  readonly roofMat?: THREE.Material;
}
export interface KitbashDims {
  readonly bodyW: number; readonly halfL: number; readonly waistY: number;
  readonly cabin: CabinDims; readonly bmpY: number; readonly lightY: number;
  readonly wheelR: number; readonly fz: number; readonly rz: number; readonly plateColor: number;
}

const plateMats = new Map<number, THREE.MeshStandardMaterial>();
const shirtMats = new Map<number, THREE.MeshStandardMaterial>();
const SHIRT_HEX = [0x3c6382, 0xc05640, 0xd4a348, 0xe8e2d5, 0x4e7a52, 0x2f353b];
const SKIN_MAT = new THREE.MeshStandardMaterial({ color: 0xb57c56, roughness: 0.78 });
const HAIR_MAT = new THREE.MeshStandardMaterial({ color: 0x1a1512, roughness: 0.72 });
const SEAT_MAT = new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.85 });
const DASH_MAT = new THREE.MeshStandardMaterial({ color: 0x1b1d21, roughness: 0.75 });

function getPlateMat(color: number): THREE.MeshStandardMaterial {
  let mat = plateMats.get(color);
  if (!mat) { mat = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.08 }); plateMats.set(color, mat); }
  return mat;
}
function getShirtMat(idx: number): THREE.MeshStandardMaterial {
  const hex = SHIRT_HEX[idx % SHIRT_HEX.length];
  let mat = shirtMats.get(hex);
  if (!mat) { mat = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.85 }); shirtMats.set(hex, mat); }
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
  mesh.castShadow = false; mesh.receiveShadow = true;
  root.add(mesh);
  return mesh;
}

/** Smooth curved automotive side-profile extruded along X (+X 2D -> +Z front). */
export function buildProfileShell(
  pts: (s: THREE.Shape) => void, width: number, bevelSize = 0.05, bevelThick = 0.08, bevelSegs = 3,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  pts(shape);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevelThick * 2, bevelEnabled: true,
    bevelThickness: bevelThick, bevelSize, bevelSegments: bevelSegs, curveSegments: 8,
  });
  geo.translate(0, 0, -(width - bevelThick * 2) * 0.5);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function addPillar(
  root: THREE.Group, mat: THREE.Material, x0: number, y0: number, z0: number,
  x1: number, y1: number, z1: number, thick = 0.065, depth = 0.07,
): void {
  const dx = x1 - x0; const dy = y1 - y0; const dz = z1 - z0;
  const len = Math.hypot(dx, dy, dz);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(thick, len, depth), mat);
  mesh.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
  const dir = new THREE.Vector3(dx, dy, dz).normalize();
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  mesh.castShadow = true; root.add(mesh);
}

function addSlopedPane(
  root: THREE.Group, mat: THREE.Material, w: number, z0: number, y0: number,
  z1: number, y1: number, thickness = 0.022, isGlass = true,
): THREE.Mesh {
  const dz = z1 - z0; const dy = y1 - y0;
  const len = Math.hypot(dz, dy);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, len, thickness), mat);
  mesh.position.set(0, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
  mesh.rotation.x = Math.atan2(dz, dy);
  if (isGlass) { mesh.renderOrder = 2; mesh.receiveShadow = false; }
  root.add(mesh);
  return mesh;
}

/** Builds open hollow cabin: pillars, curved roof cap, transparent front/rear/side glass & seated RHD driver. */
function buildOpenCabin(
  root: THREE.Group, bodyW: number, c: CabinDims, paint: THREE.Material, m: FleetMaterials, seedIdx: number,
): void {
  const bHW = bodyW * 0.455;
  const rHW = c.roofW * 0.475;
  const roofL = Math.max(0.6, c.fRoofZ - c.rRoofZ);
  const roofCZ = (c.fRoofZ + c.rRoofZ) * 0.5;
  const roofCap = addRounded(root, c.roofW, 0.09, roofL + 0.12, 0.04, c.roofMat ?? paint, 0, c.roofY, roofCZ);
  roofCap.castShadow = true;

  // Slim A, B, (optional C for long SUVs), and Rear pillars framing open windows
  for (const s of [-1, 1]) {
    addPillar(root, paint, s * bHW, c.baseY, c.fBaseZ, s * rHW, c.roofY, c.fRoofZ, 0.075, 0.08);
    addPillar(root, m.trim, s * (bHW - 0.01), c.baseY, c.bPillarZ, s * (rHW - 0.01), c.roofY, c.bPillarZ, 0.06, 0.09);
    if (c.cPillarZ !== undefined) {
      addPillar(root, m.trim, s * (bHW - 0.01), c.baseY, c.cPillarZ, s * (rHW - 0.01), c.roofY, c.cPillarZ, 0.06, 0.09);
    }
    addPillar(root, paint, s * bHW, c.baseY, c.rBaseZ, s * rHW, c.roofY, c.rRoofZ, 0.09, 0.11);

    // Side translucent window glass following the exact pillar trapezoid
    const sideShape = new THREE.Shape();
    sideShape.moveTo(c.rBaseZ + 0.04, c.baseY + 0.02);
    sideShape.lineTo(c.fBaseZ - 0.04, c.baseY + 0.02);
    sideShape.lineTo(c.fRoofZ - 0.03, c.roofY - 0.04);
    sideShape.lineTo(c.rRoofZ + 0.04, c.roofY - 0.04);
    sideShape.closePath();
    const sGeo = new THREE.ShapeGeometry(sideShape);
    sGeo.rotateY(-Math.PI / 2);
    const sMesh = new THREE.Mesh(sGeo, m.glass);
    sMesh.position.x = s * ((bHW + rHW) * 0.5 - 0.015);
    sMesh.renderOrder = 2; root.add(sMesh);
  }

  // Crisp tilted front windshield + rear windshield ("piche kaach") + wipers
  addSlopedPane(root, m.glass, c.roofW * 0.9, c.fBaseZ, c.baseY + 0.01, c.fRoofZ, c.roofY - 0.01, 0.022, true);
  addSlopedPane(root, m.glass, c.roofW * 0.88, c.rBaseZ, c.baseY + 0.01, c.rRoofZ, c.roofY - 0.01, 0.022, true);
  const fTilt = Math.atan2(c.fRoofZ - c.fBaseZ, c.roofY - c.baseY);
  const rTilt = Math.atan2(c.rRoofZ - c.rBaseZ, c.roofY - c.baseY);
  for (const wx of [-0.22, 0.2]) addRounded(root, 0.32, 0.018, 0.022, 0.006, m.trim, wx, c.baseY + 0.09, c.fBaseZ - 0.02, fTilt, 0, 0.14);
  addRounded(root, 0.34, 0.02, 0.022, 0.006, m.trim, 0.04, c.baseY + 0.11, c.rBaseZ + 0.01, rTilt, 0, -0.18);

  // Visible interior: dashboard, seats, headrests, steering wheel & seated RHD human driver (-X side)
  const seatY = c.baseY - 0.06;
  const driverX = -bodyW * 0.2;
  addRounded(root, bodyW * 0.78, 0.16, 0.26, 0.04, DASH_MAT, 0, c.baseY - 0.05, c.fBaseZ - 0.18);
  addRounded(root, bodyW * 0.74, 0.24, 0.16, 0.04, SEAT_MAT, 0, seatY + 0.04, c.rBaseZ + 0.36);
  for (const sx of [driverX, -driverX]) {
    addRounded(root, 0.36, 0.34, 0.12, 0.04, SEAT_MAT, sx, seatY + 0.02, c.driverZ - 0.18, -0.12);
    addRounded(root, 0.2, 0.13, 0.08, 0.03, SEAT_MAT, sx, c.baseY + 0.22, c.driverZ - 0.21);
  }
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.018, 6, 14), DASH_MAT);
  wheel.position.set(driverX, c.baseY + 0.06, c.fBaseZ - 0.33); wheel.rotation.x = -0.35; root.add(wheel);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.3, 8), getShirtMat(seedIdx));
  torso.position.set(driverX, seatY + 0.12, c.driverZ - 0.04); root.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), SKIN_MAT);
  head.position.set(driverX, c.baseY + 0.28, c.driverZ - 0.02); root.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.62), HAIR_MAT);
  hair.position.set(driverX, c.baseY + 0.295, c.driverZ - 0.03); root.add(hair);
  for (const ax of [-0.14, 0.14]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.032, 0.28, 6), SKIN_MAT);
    arm.position.set(driverX + ax, c.baseY + 0.04, c.driverZ + 0.12); arm.rotation.x = 1.15; root.add(arm);
  }
}

/** Adds open greenhouse + visible driver, wing mirrors, handles, arches, bumpers, plates & lights. */
export function applyCarKitbash(
  root: THREE.Group, d: KitbashDims, paint: THREE.Material, m: FleetMaterials, seedIdx = 0,
): void {
  const hw = d.bodyW * 0.5;
  buildOpenCabin(root, d.bodyW, d.cabin, paint, m, seedIdx);

  for (const sx of [-1, 1]) {
    addRounded(root, 0.14, 0.032, 0.04, 0.012, m.trim, sx * (hw + 0.05), d.waistY + 0.1, d.cabin.fBaseZ - 0.18);
    addRounded(root, 0.13, 0.09, 0.08, 0.03, paint, sx * (hw + 0.13), d.waistY + 0.13, d.cabin.fBaseZ - 0.21);
    addRounded(root, 0.03, 0.032, d.halfL * 1.72, 0.012, m.chrome, sx * (hw + 0.008), d.waistY - 0.06, 0);
    for (const dz of [d.cabin.bPillarZ + 0.28, d.cabin.bPillarZ - 0.42]) {
      addRounded(root, 0.045, 0.03, 0.18, 0.012, m.chrome, sx * (hw + 0.012), d.waistY + 0.02, dz);
    }
    const archGeo = new THREE.TorusGeometry(d.wheelR + 0.055, 0.045, 8, 16, Math.PI);
    archGeo.rotateY(Math.PI / 2);
    for (const wz of [d.rz, d.fz]) {
      const arch = new THREE.Mesh(archGeo, m.trim); arch.position.set(sx * (hw - 0.03), d.wheelR, wz); root.add(arch);
    }
  }
  addRounded(root, 0.05, 0.09, 0.15, 0.02, m.trim, 0, d.cabin.roofY + 0.06, d.cabin.rRoofZ + 0.2);

  const pMat = getPlateMat(d.plateColor);
  for (const s of [-1, 1]) {
    const bz = s * (d.halfL + 0.03);
    addRounded(root, d.bodyW + 0.08, 0.14, 0.2, 0.05, m.chrome, 0, d.bmpY, bz);
    for (const ox of [-d.bodyW * 0.27, d.bodyW * 0.27]) addRounded(root, 0.08, 0.17, 0.12, 0.03, m.trim, ox, d.bmpY + 0.02, bz + s * 0.05);
    addRounded(root, 0.44, 0.12, 0.03, 0.01, pMat, 0, d.bmpY + 0.03, bz + s * 0.1);
    for (const sx of [-d.bodyW * 0.33, d.bodyW * 0.33]) {
      const lz = s * (d.halfL - 0.01);
      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), s > 0 ? m.head : m.tail);
      lens.scale.set(1.25, 0.68, 0.45); lens.position.set(sx, d.lightY, lz); root.add(lens);
      const ind = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 6), m.amber);
      ind.scale.set(1.1, 0.65, 0.45); ind.position.set(sx * 1.24, d.lightY - 0.06, lz - s * 0.02); root.add(ind);
    }
  }
}