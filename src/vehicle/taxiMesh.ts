import * as THREE from 'three';
import { CONFIG } from '../config';

export interface WheelVisual {
  readonly pivot: THREE.Group;
  readonly spin: THREE.Group;
}

export interface TaxiVisual {
  readonly root: THREE.Group;
  readonly wheels: readonly WheelVisual[];
}

export function createTaxiMesh(): TaxiVisual {
  const t = CONFIG.taxi;
  const root = new THREE.Group();

  const yellowMat = new THREE.MeshStandardMaterial({ color: t.bodyColor, roughness: 0.35, metalness: 0.15 });
  const trimMat = new THREE.MeshStandardMaterial({ color: t.trimColor, roughness: 0.65, metalness: 0.2 });
  const windowMat = new THREE.MeshStandardMaterial({ color: t.windowColor, roughness: 0.15, metalness: 0.5 });
  const headMat = new THREE.MeshStandardMaterial({
    color: t.headlightColor,
    emissive: t.headlightColor,
    emissiveIntensity: 0.8,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: t.taillightColor,
    emissive: t.taillightColor,
    emissiveIntensity: 0.6,
  });

  // Lower body shell (+Z is front)
  const lower = new THREE.Mesh(new THREE.BoxGeometry(t.bodyWidth, 0.54, t.bodyLength), yellowMat);
  lower.position.set(0, 0.14, 0);
  lower.castShadow = true;
  lower.receiveShadow = true;
  root.add(lower);

  // Rounded Ambassador-style hood bulge
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.14, 1.1), yellowMat);
  hood.position.set(0, 0.44, 1.25);
  hood.castShadow = true;
  root.add(hood);

  // Rear boot contour
  const boot = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.1, 0.72), yellowMat);
  boot.position.set(0, 0.42, -1.52);
  boot.castShadow = true;
  root.add(boot);

  // Classic waist trim strip & bumpers
  const trim = new THREE.Mesh(new THREE.BoxGeometry(t.bodyWidth + 0.03, 0.08, t.bodyLength - 0.1), trimMat);
  trim.position.set(0, 0.16, 0);
  root.add(trim);

  const bumperGeo = new THREE.BoxGeometry(t.bodyWidth + 0.08, 0.14, 0.16);
  const frontBumper = new THREE.Mesh(bumperGeo, trimMat);
  frontBumper.position.set(0, -0.05, t.bodyLength * 0.5 + 0.02);
  frontBumper.castShadow = true;
  root.add(frontBumper);

  const rearBumper = new THREE.Mesh(bumperGeo, trimMat);
  rearBumper.position.set(0, -0.05, -(t.bodyLength * 0.5 + 0.02));
  rearBumper.castShadow = true;
  root.add(rearBumper);

  // Tall cabin & slightly rounded roof cap
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.56, 2.04), yellowMat);
  cabin.position.set(0, 0.66, -0.14);
  cabin.castShadow = true;
  cabin.receiveShadow = true;
  root.add(cabin);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.1, 1.82), yellowMat);
  roof.position.set(0, 0.96, -0.14);
  roof.castShadow = true;
  root.add(roof);

  // Unbranded roof light box
  const roofSign = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.18), trimMat);
  roofSign.position.set(0, 1.05, 0.18);
  root.add(roofSign);

  // Black windows (windshield, rear, side strips)
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.36, 0.05), windowMat);
  frontGlass.position.set(0, 0.69, 0.87);
  root.add(frontGlass);

  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.34, 0.05), windowMat);
  rearGlass.position.set(0, 0.69, -1.15);
  root.add(rearGlass);

  const sideGlassGeo = new THREE.BoxGeometry(1.49, 0.34, 1.56);
  const sideGlass = new THREE.Mesh(sideGlassGeo, windowMat);
  sideGlass.position.set(0, 0.69, -0.14);
  root.add(sideGlass);

  // Pillar divider to suggest front/rear doors
  const bPillar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.38, 0.1), yellowMat);
  bPillar.position.set(0, 0.69, -0.12);
  root.add(bPillar);

  // Classic front grille & round headlights
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.24, 0.06), trimMat);
  grille.position.set(0, 0.17, t.bodyLength * 0.5 + 0.01);
  root.add(grille);

  const headGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12);
  headGeo.rotateX(Math.PI / 2);
  for (const sx of [-0.58, 0.58]) {
    const hl = new THREE.Mesh(headGeo, headMat);
    hl.position.set(sx, 0.22, t.bodyLength * 0.5 + 0.01);
    root.add(hl);
  }

  // Taillights
  const tailGeo = new THREE.BoxGeometry(0.18, 0.22, 0.06);
  for (const sx of [-0.62, 0.62]) {
    const tl = new THREE.Mesh(tailGeo, tailMat);
    tl.position.set(sx, 0.2, -(t.bodyLength * 0.5 + 0.01));
    root.add(tl);
  }

  // 4 wheels (FL, FR, RL, RR matching physics wheel indices)
  const tireMat = new THREE.MeshStandardMaterial({ color: t.tireColor, roughness: 0.85, metalness: 0.05 });
  const hubMat = new THREE.MeshStandardMaterial({ color: t.hubColor, roughness: 0.3, metalness: 0.7 });
  const tireGeo = new THREE.CylinderGeometry(t.wheelRadius, t.wheelRadius, t.wheelWidth, 16);
  tireGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(t.wheelRadius * 0.48, t.wheelRadius * 0.48, t.wheelWidth + 0.02, 12);
  hubGeo.rotateZ(Math.PI / 2);

  const coords: readonly [number, number][] = [
    [t.wheelTrackX, t.wheelFrontZ],
    [-t.wheelTrackX, t.wheelFrontZ],
    [t.wheelTrackX, t.wheelRearZ],
    [-t.wheelTrackX, t.wheelRearZ],
  ];

  const wheels: WheelVisual[] = coords.map(([x, z]) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, t.wheelAttachY - t.suspensionRestLength, z);
    const spin = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    const hub = new THREE.Mesh(hubGeo, hubMat);
    spin.add(tire, hub);
    pivot.add(spin);
    root.add(pivot);
    return { pivot, spin };
  });

  return { root, wheels };
}
