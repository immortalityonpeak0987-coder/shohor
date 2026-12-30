import * as THREE from 'three';
import { createHumanMaterials, type HumanMaterials } from './humanTextures';

export interface LimbRig {
  readonly upper: THREE.Group;
  readonly lower: THREE.Group;
  readonly end: THREE.Group;
}

export interface HumanRig {
  readonly root: THREE.Group;
  readonly hips: THREE.Group;
  readonly spine: THREE.Group;
  readonly head: THREE.Group;
  readonly leftArm: LimbRig;
  readonly rightArm: LimbRig;
  readonly leftLeg: LimbRig;
  readonly rightLeg: LimbRig;
  readonly materials: HumanMaterials;
}

function addMesh(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, castShadow = true): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = castShadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function buildArm(side: number, mats: HumanMaterials): LimbRig {
  const upper = new THREE.Group();
  upper.position.set(side * 0.215, 0.36, 0);
  // Rolled shirt sleeve + deltoid
  addMesh(upper, new THREE.SphereGeometry(0.062, 10, 8), mats.shirt, 0, 0, 0);
  addMesh(upper, new THREE.CylinderGeometry(0.056, 0.05, 0.17, 10), mats.shirt, 0, -0.09, 0);
  addMesh(upper, new THREE.CylinderGeometry(0.044, 0.039, 0.14, 10), mats.skin, 0, -0.22, 0);

  const lower = new THREE.Group();
  lower.position.set(0, -0.285, 0);
  addMesh(lower, new THREE.SphereGeometry(0.039, 8, 8), mats.skin);
  addMesh(lower, new THREE.CylinderGeometry(0.039, 0.03, 0.25, 10), mats.skin, 0, -0.125, 0);
  upper.add(lower);

  const end = new THREE.Group();
  end.position.set(0, -0.26, 0);
  // Palm + thumb + 4 individually modeled fingers (skip shadow pass on tiny fingers)
  addMesh(end, new THREE.BoxGeometry(0.066, 0.082, 0.028), mats.skin, 0, -0.042, 0, false);
  const thumb = addMesh(end, new THREE.CapsuleGeometry(0.009, 0.032, 4, 6), mats.skin, -side * 0.038, -0.032, -0.015, false);
  thumb.rotation.z = side * 0.5;
  for (let f = 0; f < 4; f += 1) {
    const fx = -0.024 + f * 0.016;
    const len = f === 1 || f === 2 ? 0.046 : 0.038;
    addMesh(end, new THREE.CapsuleGeometry(0.0075, len, 4, 6), mats.skin, fx, -0.096 - len * 0.15, -0.006, false);
  }
  lower.add(end);
  return { upper, lower, end };
}

function buildLeg(side: number, mats: HumanMaterials): LimbRig {
  const upper = new THREE.Group();
  upper.position.set(side * 0.098, -0.02, 0);
  addMesh(upper, new THREE.SphereGeometry(0.082, 10, 8), mats.trousers, 0, -0.02, 0);
  addMesh(upper, new THREE.CylinderGeometry(0.082, 0.064, 0.42, 10), mats.trousers, 0, -0.22, 0);

  const lower = new THREE.Group();
  lower.position.set(0, -0.43, 0);
  addMesh(lower, new THREE.SphereGeometry(0.062, 8, 8), mats.trousers);
  addMesh(lower, new THREE.CylinderGeometry(0.06, 0.048, 0.39, 10), mats.trousers, 0, -0.2, 0);
  upper.add(lower);

  const end = new THREE.Group();
  end.position.set(0, -0.41, 0);
  // Contoured shoe with light rubber sole (-Z is front!)
  addMesh(end, new THREE.BoxGeometry(0.092, 0.028, 0.23), mats.sole, 0, -0.026, -0.048);
  addMesh(end, new THREE.BoxGeometry(0.088, 0.052, 0.18), mats.shoe, 0, 0.01, -0.032);
  addMesh(end, new THREE.SphereGeometry(0.044, 8, 6), mats.shoe, 0, 0.005, -0.12).scale.set(1, 0.65, 1.15);
  lower.add(end);
  return { upper, lower, end };
}

/** Articulated 1.78 m adult male Kolkata character facing local -Z (feet at y = -0.90 m). */
export function createHumanModel(): HumanRig {
  const mats = createHumanMaterials();
  const root = new THREE.Group();

  // Hips positioned at y = -0.02 so feet sit squarely at y = -0.90 inside 1.80 m capsule
  const hips = new THREE.Group();
  hips.position.set(0, -0.02, 0);
  root.add(hips);
  addMesh(hips, new THREE.BoxGeometry(0.295, 0.12, 0.195), mats.trousers, 0, 0.02, 0);
  addMesh(hips, new THREE.BoxGeometry(0.292, 0.034, 0.194), mats.belt, 0, 0.075, 0, false);

  // Torso / collared shirt
  const spine = new THREE.Group();
  spine.position.set(0, 0.085, 0);
  hips.add(spine);
  addMesh(spine, new THREE.CylinderGeometry(0.185, 0.155, 0.42, 12), mats.shirt, 0, 0.21, 0).scale.set(1, 1, 0.66);
  // Shirt collar
  addMesh(spine, new THREE.CylinderGeometry(0.078, 0.095, 0.05, 10), mats.shirt, 0, 0.43, 0);

  // Neck & sculpted head facing -Z
  const head = new THREE.Group();
  head.position.set(0, 0.46, 0);
  spine.add(head);
  addMesh(head, new THREE.CylinderGeometry(0.052, 0.058, 0.11, 10), mats.skin, 0, 0.025, 0);
  // Cranium + tapered jaw
  const cranium = addMesh(head, new THREE.SphereGeometry(0.11, 14, 12), mats.skin, 0, 0.165, -0.005);
  cranium.scale.set(0.92, 1.08, 0.98);
  const jaw = addMesh(head, new THREE.SphereGeometry(0.078, 12, 10), mats.skin, 0, 0.105, -0.03);
  jaw.scale.set(0.92, 0.95, 0.92);

  // Ears
  for (const sx of [-1, 1]) {
    addMesh(head, new THREE.SphereGeometry(0.022, 6, 6), mats.skin, sx * 0.098, 0.155, 0.005, false).scale.set(0.55, 1.2, 0.8);
  }
  // Nose bridge & tip (-Z forward)
  const nose = addMesh(head, new THREE.ConeGeometry(0.016, 0.048, 6), mats.skin, 0, 0.145, -0.108, false);
  nose.rotation.x = -0.35;
  // Lips
  addMesh(head, new THREE.BoxGeometry(0.046, 0.014, 0.016), mats.lip, 0, 0.104, -0.101, false);
  // Eyes & eyebrows
  for (const sx of [-0.034, 0.034]) {
    addMesh(head, new THREE.SphereGeometry(0.014, 8, 6), mats.sclera, sx, 0.172, -0.095, false);
    addMesh(head, new THREE.SphereGeometry(0.008, 6, 6), mats.iris, sx, 0.172, -0.105, false);
    addMesh(head, new THREE.BoxGeometry(0.032, 0.008, 0.012), mats.hair, sx, 0.194, -0.098, false);
  }
  // Layered dark hair cap + side/nape volume
  const hairTop = addMesh(head, new THREE.SphereGeometry(0.114, 14, 10), mats.hair, 0, 0.185, 0.01);
  hairTop.scale.set(0.95, 0.98, 1.0);
  const hairBack = addMesh(head, new THREE.SphereGeometry(0.096, 10, 8), mats.hair, 0, 0.145, 0.038);
  hairBack.scale.set(0.94, 0.95, 0.85);

  const leftArm = buildArm(1, mats);
  const rightArm = buildArm(-1, mats);
  const leftLeg = buildLeg(1, mats);
  const rightLeg = buildLeg(-1, mats);
  spine.add(leftArm.upper, rightArm.upper);
  hips.add(leftLeg.upper, rightLeg.upper);

  return { root, hips, spine, head, leftArm, rightArm, leftLeg, rightLeg, materials: mats };
}
