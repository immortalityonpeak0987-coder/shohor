import * as THREE from 'three';
import { CONFIG } from '../config';
import type { MaterialLibrary } from '../graphics/materials';
import type { PhysicsWorld } from '../world/physics';
import { mergeBufferGeometries } from './merge';
import type { TileBuilding } from './types';

function hash(n: number): number {
  const s = Math.sin(n * 91.7 + 41.3) * 43758.5453;
  return s - Math.floor(s);
}

function ringToPath(ring: readonly [number, number][]): THREE.Path | null {
  if (ring.length < 3) return null;
  const path = new THREE.Path();
  path.moveTo(ring[0][0], -ring[0][1]);
  for (let i = 1; i < ring.length; i += 1) path.lineTo(ring[i][0], -ring[i][1]);
  path.closePath();
  return path;
}

function splitWallAndRoof(
  geo: THREE.BufferGeometry,
  wallOut: THREE.BufferGeometry[],
  roofOut: THREE.BufferGeometry[],
  colliderVerts: number[],
): void {
  const src = geo.index ? geo.toNonIndexed() : geo;
  if (!src.attributes.normal) src.computeVertexNormals();
  const pos = src.attributes.position.array as Float32Array;
  const norm = src.attributes.normal.array as Float32Array;

  for (let i = 0; i < pos.length; i += 1) colliderVerts.push(pos[i]);

  const wPos: number[] = []; const wNorm: number[] = []; const wUv: number[] = [];
  const rPos: number[] = []; const rNorm: number[] = []; const rUv: number[] = [];
  const tw = CONFIG.map.facadeTileWidth;
  const th = CONFIG.map.facadeTileHeight;

  for (let i = 0; i < pos.length; i += 9) {
    const ny = norm[i + 1];
    if (ny > 0.65) {
      // Roof cap facing +Y
      for (let v = 0; v < 3; v += 1) {
        const vi = i + v * 3;
        rPos.push(pos[vi], pos[vi + 1], pos[vi + 2]);
        rNorm.push(norm[vi], norm[vi + 1], norm[vi + 2]);
        rUv.push(pos[vi] / 10, pos[vi + 2] / 10);
      }
    } else if (ny > -0.65) {
      // Vertical facade wall: world-space tangent UV so windows align per floor
      const nx = norm[i];
      const nz = norm[i + 2];
      const horizX = Math.abs(nx) < Math.abs(nz) ? 1 : 0;
      for (let v = 0; v < 3; v += 1) {
        const vi = i + v * 3;
        const uCoord = horizX ? pos[vi] : pos[vi + 2];
        wPos.push(pos[vi], pos[vi + 1], pos[vi + 2]);
        wNorm.push(nx, ny, nz);
        wUv.push(uCoord / tw, pos[vi + 1] / th);
      }
    }
  }

  if (wPos.length > 0) {
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(wPos), 3));
    wg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(wNorm), 3));
    wg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(wUv), 2));
    wallOut.push(wg);
  }
  if (rPos.length > 0) {
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(rPos), 3));
    rg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(rNorm), 3));
    rg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(rUv), 2));
    roofOut.push(rg);
  }
  if (src !== geo) src.dispose();
  geo.dispose();
}

export function buildBuildings(
  scene: THREE.Scene,
  physics: PhysicsWorld,
  buildings: readonly TileBuilding[],
  mats: MaterialLibrary,
): void {
  const m = CONFIG.map;
  const palette = m.buildingPalette;
  const wallBuckets: THREE.BufferGeometry[][] = palette.map(() => []);
  const roofGeoms: THREE.BufferGeometry[] = [];
  const corniceGeoms: THREE.BufferGeometry[] = [];
  const colliderVerts: number[] = [];
  const tankMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  for (let i = 0; i < buildings.length; i += 1) {
    const b = buildings[i];
    if (b.outer.length < 3 || b.height <= 0.5) continue;

    const shape = new THREE.Shape();
    shape.moveTo(b.outer[0][0], -b.outer[0][1]);
    let cx = b.outer[0][0]; let cz = b.outer[0][1];
    for (let k = 1; k < b.outer.length; k += 1) {
      shape.lineTo(b.outer[k][0], -b.outer[k][1]);
      cx += b.outer[k][0]; cz += b.outer[k][1];
    }
    shape.closePath();
    cx /= b.outer.length; cz /= b.outer.length;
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

    const bIdx = Math.floor(hash(i * 11.3 + b.height) * palette.length) % palette.length;
    splitWallAndRoof(geo, wallBuckets[bIdx], roofGeoms, colliderVerts);

    // Real 3D projecting roof cornice + white Art-Deco floor balcony bands (zero extra draw calls!)
    if (b.height >= 6.0 && b.outer.length <= 16) {
      const bandGeo = new THREE.ExtrudeGeometry(shape, {
        depth: m.corniceHeight, bevelEnabled: true, bevelThickness: 0.06, bevelSize: m.corniceOverhang, bevelSegments: 1,
      });
      bandGeo.rotateX(-Math.PI / 2);
      const topBand = bandGeo.clone();
      topBand.translate(0, b.height - m.corniceHeight * 0.4, 0);
      corniceGeoms.push(topBand);
      const floors = Math.min(6, Math.floor((b.height - 2.2) / 3.2));
      for (let fl = 1; fl <= floors; fl += 1) {
        const ledge = bandGeo.clone();
        ledge.translate(0, fl * 3.2 - 0.1, 0);
        corniceGeoms.push(ledge);
      }
      bandGeo.dispose();
    }

    // Rooftop water tank (classic Kolkata skyline silhouette)
    if (b.height >= 8.0 && hash(i * 23.7) < m.roofTankChance) {
      dummy.position.set(cx + (hash(i * 3.1) - 0.5) * 1.6, b.height + 0.55, cz + (hash(i * 5.9) - 0.5) * 1.6);
      dummy.rotation.set(0, hash(i * 7.3) * Math.PI, 0);
      const sc = 0.75 + hash(i * 13.1) * 0.65;
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      tankMatrices.push(dummy.matrix.clone());
    }
  }

  for (let bIdx = 0; bIdx < wallBuckets.length; bIdx += 1) {
    const merged = mergeBufferGeometries(wallBuckets[bIdx]);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mats.facadeMaterials[bIdx]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  const roofMerged = mergeBufferGeometries(roofGeoms);
  if (roofMerged) {
    const mesh = new THREE.Mesh(roofMerged, mats.roof);
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
  const corniceMerged = mergeBufferGeometries(corniceGeoms);
  if (corniceMerged) {
    const mesh = new THREE.Mesh(corniceMerged, mats.cornice);
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
  if (tankMatrices.length > 0) {
    const tankGeo = new THREE.CylinderGeometry(0.65, 0.65, 1.1, 8);
    const tankMat = new THREE.MeshStandardMaterial({ color: m.tankColor, roughness: 0.65, metalness: 0.25 });
    const tanks = new THREE.InstancedMesh(tankGeo, tankMat, tankMatrices.length);
    for (let i = 0; i < tankMatrices.length; i += 1) tanks.setMatrixAt(i, tankMatrices[i]);
    tanks.instanceMatrix.needsUpdate = true;
    tanks.castShadow = false;
    tanks.receiveShadow = true;
    scene.add(tanks);
  }

  if (colliderVerts.length >= 9) {
    const verts = new Float32Array(colliderVerts);
    const triCount = verts.length / 3;
    const indices = new Uint32Array(triCount);
    for (let k = 0; k < triCount; k += 1) indices[k] = k;
    const body = physics.world.createRigidBody(physics.rapier.RigidBodyDesc.fixed());
    physics.world.createCollider(physics.rapier.ColliderDesc.trimesh(verts, indices).setFriction(0.7), body);
  }
}
