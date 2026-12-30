import * as THREE from 'three';
import { CONFIG } from '../config';
import type { PhysicsWorld } from '../world/physics';
import { mergeBufferGeometries } from './merge';
import type { TileBuilding } from './types';

function ringToPath(ring: readonly [number, number][]): THREE.Path | null {
  if (ring.length < 3) return null;
  const path = new THREE.Path();
  path.moveTo(ring[0][0], -ring[0][1]);
  for (let i = 1; i < ring.length; i += 1) {
    path.lineTo(ring[i][0], -ring[i][1]);
  }
  path.closePath();
  return path;
}

export function buildBuildings(
  scene: THREE.Scene,
  physics: PhysicsWorld,
  buildings: readonly TileBuilding[],
): void {
  const palette = CONFIG.map.buildingColors;
  const buckets: THREE.BufferGeometry[][] = palette.map(() => []);
  const colliderVerts: number[] = [];

  for (let i = 0; i < buildings.length; i += 1) {
    const b = buildings[i];
    if (b.outer.length < 3 || b.height <= 0.5) continue;

    const shape = new THREE.Shape();
    shape.moveTo(b.outer[0][0], -b.outer[0][1]);
    for (let k = 1; k < b.outer.length; k += 1) {
      shape.lineTo(b.outer[k][0], -b.outer[k][1]);
    }
    shape.closePath();

    for (const hole of b.holes) {
      const p = ringToPath(hole);
      if (p) shape.holes.push(p);
    }

    let geo: THREE.ExtrudeGeometry;
    try {
      geo = new THREE.ExtrudeGeometry(shape, { depth: b.height, bevelEnabled: false });
    } catch {
      continue;
    }
    geo.rotateX(-Math.PI / 2);

    // Collect wall+roof triangles for a single merged static trimesh collider
    const nonIdx = geo.index ? geo.toNonIndexed() : geo;
    const pos = nonIdx.attributes.position.array as Float32Array;
    for (let v = 0; v < pos.length; v += 1) {
      colliderVerts.push(pos[v]);
    }
    if (nonIdx !== geo) nonIdx.dispose();

    const bucketIdx = i % palette.length;
    buckets[bucketIdx].push(geo);
  }

  for (let bIdx = 0; bIdx < buckets.length; bIdx += 1) {
    const merged = mergeBufferGeometries(buckets[bIdx]);
    if (!merged) continue;
    const mat = new THREE.MeshStandardMaterial({
      color: palette[bIdx],
      roughness: 0.85,
      metalness: 0.02,
    });
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  if (colliderVerts.length >= 9) {
    const verts = new Float32Array(colliderVerts);
    const triCount = verts.length / 3;
    const indices = new Uint32Array(triCount);
    for (let k = 0; k < triCount; k += 1) indices[k] = k;

    const body = physics.world.createRigidBody(physics.rapier.RigidBodyDesc.fixed());
    const colDesc = physics.rapier.ColliderDesc.trimesh(verts, indices).setFriction(0.7);
    physics.world.createCollider(colDesc, body);
  }
}
