import * as THREE from 'three';
import { CONFIG } from '../config';
import type { MaterialLibrary } from '../graphics/materials';
import type { CrashableParts } from './crashRig';
import { createSuspensionRig, type SuspensionRig } from './suspensionRig';
import { createTaxiInterior } from './taxiInterior';
import { createTaxiTextures } from './taxiTextures';

export interface WheelVisual {
  readonly pivot: THREE.Group;
  readonly spin: THREE.Group;
}

export interface TaxiVisual {
  readonly root: THREE.Group;
  readonly wheels: readonly WheelVisual[];
  readonly steeringWheel: THREE.Group;
  readonly driverSeat: THREE.Group;
  readonly suspension: SuspensionRig;
  readonly crashParts: CrashableParts;
}

/** Sculpted Ambassador Mark IV Kolkata yellow taxi with mechanical coilover suspension rig. */
export function createTaxiMesh(mats: MaterialLibrary): TaxiVisual {
  const t = CONFIG.taxi;
  const root = new THREE.Group();
  const suspension = createSuspensionRig();
  const body = suspension.bodyTilt;
  root.add(suspension.group, body);
  const tex = createTaxiTextures(t.bodyColor);

  const paintMat = new THREE.MeshPhysicalMaterial({
    map: tex.paintMap, roughnessMap: tex.paintRough, roughness: 1.0,
    metalness: 0.16, clearcoat: 1.0, clearcoatRoughness: 0.05,
    reflectivity: 1.0, envMapIntensity: 1.35,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x16222c, roughness: 0.05, metalness: 0.08,
    clearcoat: 1.0, clearcoatRoughness: 0.03, ior: 1.52,
    transparent: true, opacity: 0.44, envMapIntensity: 1.7,
    depthWrite: false,
  });
  const chromeMat = new THREE.MeshPhysicalMaterial({ color: 0xe2e8f0, roughness: 0.14, metalness: 0.95, clearcoat: 1.0, clearcoatRoughness: 0.04, envMapIntensity: 1.55 });
  const rubberMat = mats.taxiTrim;
  const headLensMat = new THREE.MeshPhysicalMaterial({ color: 0xfffbe6, emissive: 0xfff2bd, emissiveIntensity: 0.95, roughness: 0.06, metalness: 0.1, clearcoat: 1.0, clearcoatRoughness: 0.02 });
  const amberMat = new THREE.MeshPhysicalMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.65, roughness: 0.2, clearcoat: 1.0, clearcoatRoughness: 0.06 });
  const tailMat = mats.taxiTaillight;
  const signMat = new THREE.MeshPhysicalMaterial({ map: tex.roofSign, emissiveMap: tex.roofSign, emissive: 0xfff3c4, emissiveIntensity: 0.45, roughness: 0.25, clearcoat: 0.95, clearcoatRoughness: 0.08 });
  const plateMat = new THREE.MeshPhysicalMaterial({ map: tex.plate, roughness: 0.38, clearcoat: 0.75, clearcoatRoughness: 0.15 });

  // Smooth sculpted lower body side profile (+Z is front)
  const lowerShape = new THREE.Shape();
  lowerShape.moveTo(-1.98, -0.02);
  lowerShape.lineTo(1.94, -0.02);
  lowerShape.quadraticCurveTo(2.04, 0.22, 1.98, 0.39);
  lowerShape.quadraticCurveTo(1.62, 0.48, 0.96, 0.46);
  lowerShape.lineTo(-0.98, 0.46);
  lowerShape.quadraticCurveTo(-1.55, 0.47, -1.94, 0.37);
  lowerShape.quadraticCurveTo(-2.03, 0.18, -1.98, -0.02);
  const bodyGeo = new THREE.ExtrudeGeometry(lowerShape, {
    depth: 1.52, bevelEnabled: true, bevelThickness: 0.09, bevelSize: 0.06, bevelSegments: 1,
  });
  bodyGeo.translate(0, 0, -0.76);
  bodyGeo.rotateY(-Math.PI / 2); // Shape +X maps to world +Z forward
  const lower = new THREE.Mesh(bodyGeo, paintMat);
  lower.castShadow = true; lower.receiveShadow = true;
  body.add(lower);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.12, 1.05), paintMat);
  hood.position.set(0, 0.48, 1.32); hood.rotation.x = 0.06; hood.castShadow = true; body.add(hood);
  const boot = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.1, 0.72), paintMat);
  boot.position.set(0, 0.44, -1.52); boot.rotation.x = -0.08; boot.castShadow = true; body.add(boot);

  const roofShape = new THREE.Shape();
  roofShape.moveTo(-1.14, 0.89);
  roofShape.quadraticCurveTo(-0.98, 1.03, -0.58, 1.05);
  roofShape.lineTo(0.45, 1.05);
  roofShape.quadraticCurveTo(0.76, 1.03, 0.86, 0.89);
  roofShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: 1.32, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.04, bevelSegments: 2,
  });
  roofGeo.translate(0, 0, -0.66); roofGeo.rotateY(-Math.PI / 2);
  const roof = new THREE.Mesh(roofGeo, paintMat);
  roof.castShadow = true; roof.receiveShadow = true; body.add(roof);

  const mirrorLeft = new THREE.Group(); const mirrorRight = new THREE.Group();
  body.add(mirrorLeft, mirrorRight);
  const addPillar = (x: number, y: number, z: number, h: number, rx: number): void => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.065, h, 0.085), paintMat);
    p.position.set(x, y, z); p.rotation.x = rx; p.castShadow = true; body.add(p);
  };
  for (const sx of [-0.67, 0.67]) {
    addPillar(sx, 0.72, 0.84, 0.52, -0.44);
    addPillar(sx, 0.71, -0.1, 0.5, 0);
    addPillar(sx, 0.71, -1.1, 0.52, 0.36);
    const waist = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 3.84), chromeMat);
    waist.position.set(sx * 1.24, 0.31, -0.02); body.add(waist);
    for (const dz of [0.16, -0.62]) {
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, 0.16), chromeMat);
      handle.position.set(sx * 1.26, 0.39, dz); body.add(handle);
    }
    const mg = sx > 0 ? mirrorLeft : mirrorRight; mg.position.set(sx * 1.23, 0.52, 0.72);
    const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, 0.03), chromeMat);
    const mirrorCap = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.06), chromeMat);
    mirrorCap.position.set(sx * 0.13, 0.02, -0.01); mg.add(mirrorArm, mirrorCap);
  }

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.44, 0.03), glassMat);
  windshield.position.set(0, 0.72, 0.83); windshield.rotation.x = -0.42; body.add(windshield);
  const rearWin = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.42, 0.03), glassMat);
  rearWin.position.set(0, 0.72, -1.09); rearWin.rotation.x = 0.34; body.add(rearWin);
  for (const sx of [-0.675, 0.675]) {
    const sWin = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.38, 1.66), glassMat);
    sWin.position.set(sx, 0.71, -0.1); body.add(sWin);
  }
  for (const wx of [-0.28, 0.24]) {
    const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.018, 0.02), rubberMat);
    wiper.position.set(wx, 0.53, 0.94); wiper.rotation.z = 0.14; body.add(wiper);
  }

  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.26, 0.05), rubberMat);
  grille.position.set(0, 0.22, 2.04); body.add(grille);
  for (let i = 0; i < 4; i += 1) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.02, 0.06), chromeMat);
    slat.position.set(0, 0.13 + i * 0.06, 2.045); body.add(slat);
  }
  const bumperGeo = new THREE.BoxGeometry(1.76, 0.11, 0.14);
  const frontBumper = new THREE.Group(); const rearBumper = new THREE.Group(); body.add(frontBumper, rearBumper);
  for (const bz of [2.09, -2.06]) {
    const bg = bz > 0 ? frontBumper : rearBumper;
    const bmp = new THREE.Mesh(bumperGeo, chromeMat);
    bmp.position.set(0, -0.02, bz); bmp.castShadow = true; bg.add(bmp);
    for (const ox of [-0.48, 0.48]) {
      const ov = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.15, 0.1), rubberMat);
      ov.position.set(ox, 0.01, bz + Math.sign(bz) * 0.04); bg.add(ov);
    }
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.12), plateMat);
    pl.position.set(0, 0.04, bz + Math.sign(bz) * 0.075);
    if (bz < 0) pl.rotation.y = Math.PI;
    bg.add(pl);
  }

  const headLights: THREE.Mesh[] = []; const tailLights: THREE.Mesh[] = [];
  const bezelGeo = new THREE.TorusGeometry(0.115, 0.02, 8, 16);
  const lensGeo = new THREE.SphereGeometry(0.105, 12, 8);
  for (const sx of [-0.58, 0.58]) {
    const bz = new THREE.Mesh(bezelGeo, chromeMat); bz.position.set(sx, 0.27, 2.04); body.add(bz);
    const hl = new THREE.Mesh(lensGeo, headLensMat); hl.scale.set(1, 1, 0.4); hl.position.set(sx, 0.27, 2.04); body.add(hl); headLights.push(hl);
    const ind = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.05), amberMat); ind.position.set(sx * 1.06, 0.11, 2.04); body.add(ind);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.06), tailMat); tl.position.set(sx * 1.08, 0.23, -2.01); body.add(tl); tailLights.push(tl);
    const rind = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.06), amberMat); rind.position.set(sx * 1.08, 0.09, -2.01); body.add(rind);
  }

  const signBase = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.2), rubberMat);
  signBase.position.set(0, 1.07, 0.16); body.add(signBase);
  const signBox = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.14, 0.16), signMat);
  signBox.position.set(0, 1.15, 0.16); signBox.castShadow = true; body.add(signBox);

  const interior = createTaxiInterior(tex.dashGauges);
  body.add(interior.group);
  const driverSeat = new THREE.Group();
  driverSeat.position.set(-0.34, 0.22, 0.0);
  body.add(driverSeat);

  // 4 treaded wheels with spoked rims & chrome hubcaps
  const tireMat = new THREE.MeshStandardMaterial({ color: t.tireColor, roughness: 0.9, metalness: 0.03, normalMap: tex.tireNormal, normalScale: new THREE.Vector2(0.8, 0.8) });
  const tireGeo = new THREE.CylinderGeometry(t.wheelRadius, t.wheelRadius, t.wheelWidth, 16);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(t.wheelRadius * 0.62, t.wheelRadius * 0.62, t.wheelWidth + 0.01, 16);
  rimGeo.rotateZ(Math.PI / 2);
  const capGeo = new THREE.CylinderGeometry(t.wheelRadius * 0.34, t.wheelRadius * 0.36, t.wheelWidth + 0.045, 14);
  capGeo.rotateZ(Math.PI / 2);

  const coords: readonly [number, number][] = [
    [t.wheelTrackX, t.wheelFrontZ], [-t.wheelTrackX, t.wheelFrontZ],
    [t.wheelTrackX, t.wheelRearZ], [-t.wheelTrackX, t.wheelRearZ],
  ];
  const wheels: WheelVisual[] = coords.map(([x, z]) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, t.wheelAttachY - t.suspensionRestLength, z);
    const spin = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, tireMat); tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, mats.taxiHub);
    const cap = new THREE.Mesh(capGeo, chromeMat);
    spin.add(tire, rim, cap);
    pivot.add(spin); root.add(pivot);
    return { pivot, spin };
  });

  const crashParts: CrashableParts = { root, hood, boot, frontBumper, rearBumper, headLights, tailLights, mirrorLeft, mirrorRight };
  return { root, wheels, steeringWheel: interior.steeringWheel, driverSeat, suspension, crashParts };
}
