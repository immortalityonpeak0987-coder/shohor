import * as THREE from 'three';
import { CONFIG } from '../config';

export interface CornerRig {
  readonly side: number; // +1 left, -1 right
  readonly towerX: number;
  readonly towerY: number;
  readonly armHingeX: number;
  readonly armHingeY: number;
  readonly coilGroup: THREE.Group;
  readonly armGroup: THREE.Group;
  readonly knuckle: THREE.Group;
  readonly restCoilLen: number;
}

export interface SuspensionRig {
  readonly group: THREE.Group;
  readonly corners: readonly CornerRig[];
  readonly bodyTilt: THREE.Group;
}

function createHelixCoilGeo(radius: number, turns: number, height: number): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  const steps = turns * 10;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const a = t * turns * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, -t * height, Math.sin(a) * radius));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), steps, 0.015, 6, false);
}

/** Mechanical 4-corner coilover suspension rig (springs, dampers, A-arms, knuckles, axle). */
export function createSuspensionRig(): SuspensionRig {
  const t = CONFIG.taxi;
  const group = new THREE.Group();
  const bodyTilt = new THREE.Group();

  const steelMat = new THREE.MeshStandardMaterial({ color: 0x262a30, roughness: 0.55, metalness: 0.72 });
  const chromeMat = new THREE.MeshPhysicalMaterial({ color: 0xdce3ea, roughness: 0.14, metalness: 0.94, clearcoat: 1.0, clearcoatRoughness: 0.04 });
  const springMat = new THREE.MeshPhysicalMaterial({ color: 0xd93829, roughness: 0.28, metalness: 0.22, clearcoat: 0.95, clearcoatRoughness: 0.1 });

  const restLen = t.suspensionRestLength;
  const restCoilLen = 0.44;
  const coilGeo = createHelixCoilGeo(0.055, 5, restCoilLen);
  const damperGeo = new THREE.CylinderGeometry(0.022, 0.022, restCoilLen, 8);
  damperGeo.translate(0, -restCoilLen * 0.5, 0);
  const sleeveGeo = new THREE.CylinderGeometry(0.036, 0.036, restCoilLen * 0.46, 8);
  sleeveGeo.translate(0, -restCoilLen * 0.23, 0);
  const armLenBase = Math.max(0.2, t.wheelTrackX - 0.34);
  const armGeo = new THREE.BoxGeometry(armLenBase, 0.036, 0.13);
  armGeo.translate(armLenBase * 0.5, 0, 0);
  const knuckGeo = new THREE.BoxGeometry(0.075, 0.18, 0.1);

  const coords: readonly [number, number][] = [
    [t.wheelTrackX, t.wheelFrontZ], [-t.wheelTrackX, t.wheelFrontZ],
    [t.wheelTrackX, t.wheelRearZ], [-t.wheelTrackX, t.wheelRearZ],
  ];

  // Crossmembers / stabilizer sway bar connecting left & right inner mounts
  const swayGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.88, 8);
  swayGeo.rotateZ(Math.PI / 2);
  for (const cz of [t.wheelFrontZ, t.wheelRearZ]) {
    const bar = new THREE.Mesh(swayGeo, steelMat);
    bar.position.set(0, -0.09, cz);
    group.add(bar);
  }

  const corners: CornerRig[] = coords.map(([wx, wz]) => {
    const side = Math.sign(wx);
    const towerX = side * (t.wheelTrackX - 0.14);
    const towerY = 0.26;
    const armHingeX = side * 0.34;
    const armHingeY = -0.14;

    const coilGroup = new THREE.Group();
    coilGroup.position.set(towerX, towerY, wz);
    coilGroup.add(new THREE.Mesh(coilGeo, springMat), new THREE.Mesh(damperGeo, chromeMat), new THREE.Mesh(sleeveGeo, steelMat));
    group.add(coilGroup);

    const armGroup = new THREE.Group();
    armGroup.position.set(armHingeX, armHingeY, wz);
    const armMesh = new THREE.Mesh(armGeo, steelMat);
    if (side < 0) armMesh.rotation.y = Math.PI;
    armGroup.add(armMesh);
    group.add(armGroup);

    const knuckle = new THREE.Group();
    knuckle.position.set(wx - side * 0.08, t.wheelAttachY - restLen, wz);
    knuckle.add(new THREE.Mesh(knuckGeo, steelMat));
    group.add(knuckle);

    return { side, towerX, towerY, armHingeX, armHingeY, coilGroup, armGroup, knuckle, restCoilLen };
  });

  return { group, corners, bodyTilt };
}

/** Updates coilover compression, A-arm angle, and hub knuckle position every frame (zero allocations). */
export function updateSuspensionRig(
  rig: SuspensionRig,
  wheelIndex: number,
  suspLen: number,
  steerRad: number,
): void {
  const t = CONFIG.taxi;
  const c = rig.corners[wheelIndex];
  const hubY = t.wheelAttachY - suspLen;
  const hubX = c.side * (t.wheelTrackX - 0.08);

  c.knuckle.position.y = hubY;
  c.knuckle.rotation.y = steerRad;

  const dx = hubX - c.towerX;
  const dy = c.towerY - hubY;
  const dist = Math.max(0.16, Math.hypot(dx, dy));
  c.coilGroup.scale.y = dist / c.restCoilLen;
  c.coilGroup.rotation.z = Math.atan2(dx, dy);

  const adx = Math.abs(hubX - c.armHingeX);
  const ady = hubY - c.armHingeY;
  c.armGroup.rotation.z = c.side * Math.atan2(ady, adx);
}
