import * as THREE from 'three';
import type { PhysicsWorld } from '../world/physics';
import type { TileBuilding } from './types';

function hash(n: number): number {
  const s = Math.sin(n * 97.3 + 43.1) * 43758.5453;
  return s - Math.floor(s);
}

function addInst(
  scene: THREE.Scene,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  matrices: THREE.Matrix4[],
  castShadow = false,
): void {
  if (matrices.length === 0) { geo.dispose(); return; }
  const mesh = new THREE.InstancedMesh(geo, mat, matrices.length);
  for (let i = 0; i < matrices.length; i += 1) mesh.setMatrixAt(i, matrices[i]);
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  scene.add(mesh);
}

/**
 * Adds modular kitbashed Kolkata architectural details via InstancedMesh:
 * rooftop penthouse towers, AC units, antennas, metal railing posts,
 * heritage lamp collars/arms, and facade AC condensers.
 */
export function buildKitbashDetails(
  scene: THREE.Scene,
  physics: PhysicsWorld,
  buildings: readonly TileBuilding[],
): void {
  const dummy = new THREE.Object3D();
  const push = (arr: THREE.Matrix4[], x: number, y: number, z: number, ry = 0, sx = 1, sy = 1, sz = 1): void => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, ry, 0);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    arr.push(dummy.matrix.clone());
  };

  const penthouseMats: THREE.Matrix4[] = [];
  const capMats: THREE.Matrix4[] = [];
  const acUnitMats: THREE.Matrix4[] = [];
  const mastMats: THREE.Matrix4[] = [];
  const dishMats: THREE.Matrix4[] = [];
  const facadeAcMats: THREE.Matrix4[] = [];
  const signBoardMats: THREE.Matrix4[] = [];
  const towerBody = physics.world.createRigidBody(physics.rapier.RigidBodyDesc.fixed());

  for (let i = 0; i < buildings.length; i += 1) {
    const b = buildings[i];
    if (b.outer.length < 3 || b.height < 5.5) continue;

    let cx = 0; let cz = 0;
    let minX = Infinity; let maxX = -Infinity; let minZ = Infinity; let maxZ = -Infinity;
    for (const [x, z] of b.outer) {
      cx += x; cz += z;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    cx /= b.outer.length; cz /= b.outer.length;
    const spanX = maxX - minX; const spanZ = maxZ - minZ;

    // 1. Rooftop stairwell / lift penthouse tower (breaks boxy skyline silhouette)
    if (b.height >= 7.5 && spanX >= 8 && spanZ >= 8 && hash(i * 13.7) < 0.62) {
      const tw = 2.6 + hash(i * 5.3) * 1.8;
      const th = 2.3 + hash(i * 7.9) * 1.4;
      const td = 2.6 + hash(i * 11.1) * 1.6;
      const ox = (hash(i * 2.3) - 0.5) * Math.min(spanX * 0.28, 3.0);
      const oz = (hash(i * 3.7) - 0.5) * Math.min(spanZ * 0.28, 3.0);
      const ry = Math.atan2(b.outer[1][0] - b.outer[0][0], b.outer[1][1] - b.outer[0][1]);
      push(penthouseMats, cx + ox, b.height + th * 0.5, cz + oz, ry, tw, th, td);
      push(capMats, cx + ox, b.height + th + 0.12, cz + oz, ry, tw + 0.35, 0.22, td + 0.35);

      // Solid collider on rooftop penthouse tower
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry);
      physics.world.createCollider(
        physics.rapier.ColliderDesc.cuboid(tw * 0.5, th * 0.5, td * 0.5)
          .setTranslation(cx + ox, b.height + th * 0.5, cz + oz)
          .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }),
        towerBody,
      );
    }

    // 2. Rooftop AC chiller boxes
    const acCount = b.height >= 9 ? 2 : 1;
    for (let k = 0; k < acCount; k += 1) {
      if (hash(i * 17.1 + k * 9.3) > 0.55) continue;
      const ax = cx + (hash(i * 4.1 + k) - 0.5) * Math.min(spanX * 0.45, 5.0);
      const az = cz + (hash(i * 6.7 + k) - 0.5) * Math.min(spanZ * 0.45, 5.0);
      push(acUnitMats, ax, b.height + 0.45, az, hash(i + k) * Math.PI, 1.0, 0.8, 0.7);
    }

    // 3. Rooftop comms mast / dish antenna (iconic Kolkata skyline clutter)
    if (b.height >= 9.0 && hash(i * 29.3) < 0.34) {
      const mx = cx + (hash(i * 8.1) - 0.5) * 2.4;
      const mz = cz + (hash(i * 10.3) - 0.5) * 2.4;
      const mh = 3.2 + hash(i * 12.7) * 3.8;
      push(mastMats, mx, b.height + mh * 0.5, mz, 0, 1, mh, 1);
      push(dishMats, mx + 0.25, b.height + mh * 0.65, mz, hash(i * 15.9) * Math.PI * 2);
    }

    // 4. Exterior wall-mounted AC condensers & unbranded shop fascia signboards
    const [ex0, ez0] = b.outer[0];
    const [ex1, ez1] = b.outer[1];
    const eLen = Math.hypot(ex1 - ex0, ez1 - ez0);
    if (eLen >= 5.0) {
      const yaw = Math.atan2(ex1 - ex0, ez1 - ez0);
      if (b.height >= 6.4 && hash(i * 21.7) < 0.52) {
        const t = 0.25 + hash(i * 3.9) * 0.5;
        const fy = 4.6 + Math.floor(hash(i * 19.3) * Math.min(3, Math.floor((b.height - 4) / 3.2))) * 3.2;
        push(facadeAcMats, ex0 + (ex1 - ex0) * t, fy, ez0 + (ez1 - ez0) * t, yaw);
      }
      if (hash(i * 31.1) < 0.32) {
        const mx = (ex0 + ex1) * 0.5;
        const mz = (ez0 + ez1) * 0.5;
        push(signBoardMats, mx, 3.65, mz, yaw, 0.24, 0.65, Math.min(eLen * 0.45, 4.2));
      }
    }
  }

  addInst(scene, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xbfb39e, roughness: 0.9 }), penthouseMats, true);
  addInst(scene, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x7c766d, roughness: 0.88 }), capMats);
  addInst(scene, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xcbd2d9, roughness: 0.62, metalness: 0.25 }), acUnitMats);
  addInst(scene, new THREE.CylinderGeometry(0.06, 0.11, 1, 6), new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.5, metalness: 0.7 }), mastMats);
  addInst(scene, new THREE.SphereGeometry(0.45, 8, 6, 0, Math.PI), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4, metalness: 0.35, side: THREE.DoubleSide }), dishMats);
  addInst(scene, new THREE.BoxGeometry(0.42, 0.52, 0.78), new THREE.MeshStandardMaterial({ color: 0xd8d5cc, roughness: 0.65, metalness: 0.2 }), facadeAcMats);
  addInst(scene, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x3b4856, roughness: 0.75, metalness: 0.15 }), signBoardMats);
}
