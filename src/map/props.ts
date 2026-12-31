import * as THREE from 'three';
import { CONFIG } from '../config';
import type { PhysicsWorld } from '../world/physics';
import { isMajorRoad, ROAD_WIDTH_MAP } from './roads';
import type { TileBuilding, TileData, TileRoad } from './types';

interface SegBounds { readonly ax: number; readonly az: number; readonly bx: number; readonly bz: number; readonly minDist: number; }
interface BldBounds { readonly minX: number; readonly maxX: number; readonly minZ: number; readonly maxZ: number; readonly outer: readonly [number, number][]; }

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function pointInRing(px: number, pz: number, ring: readonly [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0]; const zi = ring[i][1]; const xj = ring[j][0]; const zj = ring[j][1];
    if (((zi > pz) !== (zj > pz)) && px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-9) + xi) inside = !inside;
  }
  return inside;
}

function distToSegSq(px: number, pz: number, s: SegBounds): number {
  const dx = s.bx - s.ax; const dz = s.bz - s.az; const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-4) return (px - s.ax) ** 2 + (pz - s.az) ** 2;
  const t = Math.max(0, Math.min(1, ((px - s.ax) * dx + (pz - s.az) * dz) / lenSq));
  return (px - (s.ax + t * dx)) ** 2 + (pz - (s.az + t * dz)) ** 2;
}

function buildSpatialIndex(roads: readonly TileRoad[], buildings: readonly TileBuilding[]): { segs: SegBounds[]; blds: BldBounds[] } {
  const segs: SegBounds[] = [];
  for (const r of roads) {
    if (r.type === 'footway' || r.type === 'path' || r.type === 'cycleway' || r.type === 'steps') continue;
    const minDist = (ROAD_WIDTH_MAP[r.type] ?? CONFIG.map.defaultRoadWidth) * 0.5 + CONFIG.map.curbWidth + 0.45;
    for (let i = 0; i < r.pts.length - 1; i += 1) {
      segs.push({ ax: r.pts[i][0], az: r.pts[i][1], bx: r.pts[i + 1][0], bz: r.pts[i + 1][1], minDist });
    }
  }
  const blds: BldBounds[] = [];
  for (const b of buildings) {
    if (b.outer.length < 3) continue;
    let minX = Infinity; let maxX = -Infinity; let minZ = Infinity; let maxZ = -Infinity;
    for (const [x, z] of b.outer) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (z < minZ) minZ = z; if (z > maxZ) maxZ = z; }
    blds.push({ minX, maxX, minZ, maxZ, outer: b.outer });
  }
  return { segs, blds };
}

function isClear(px: number, pz: number, segs: SegBounds[], blds: BldBounds[], extraPad = 0): boolean {
  for (let i = 0; i < segs.length; i += 1) {
    const req = segs[i].minDist + extraPad;
    if (distToSegSq(px, pz, segs[i]) < req * req) return false;
  }
  for (let i = 0; i < blds.length; i += 1) {
    const b = blds[i];
    if (px < b.minX - 0.5 || px > b.maxX + 0.5 || pz < b.minZ - 0.5 || pz > b.maxZ + 0.5) continue;
    if (pointInRing(px, pz, b.outer)) return false;
  }
  return true;
}

function addInstanced(scene: THREE.Scene, geo: THREE.BufferGeometry, mat: THREE.Material, matrices: THREE.Matrix4[], castShadow = false): void {
  if (matrices.length === 0) { geo.dispose(); return; }
  const mesh = new THREE.InstancedMesh(geo, mat, matrices.length);
  for (let i = 0; i < matrices.length; i += 1) mesh.setMatrixAt(i, matrices[i]);
  mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = castShadow; mesh.receiveShadow = true;
  scene.add(mesh);
}

export function buildStreetProps(scene: THREE.Scene, physics: PhysicsWorld, tile: TileData): void {
  const m = CONFIG.map;
  const { segs, blds } = buildSpatialIndex(tile.roads, tile.buildings);
  const dummy = new THREE.Object3D();
  const qTemp = new THREE.Quaternion();
  const yAxis = new THREE.Vector3(0, 1, 0);
  const propsBody = physics.world.createRigidBody(physics.rapier.RigidBodyDesc.fixed());

  const lampMats: THREE.Matrix4[] = []; const lampBaseMats: THREE.Matrix4[] = []; const lampArmMats: THREE.Matrix4[] = []; const globeMats: THREE.Matrix4[] = [];
  const trunkMats: THREE.Matrix4[] = []; const crownMatsA: THREE.Matrix4[] = []; const crownMatsB: THREE.Matrix4[] = [];
  const benchMats: THREE.Matrix4[] = []; const planterMats: THREE.Matrix4[] = []; const utilBoxMats: THREE.Matrix4[] = []; const bollardMats: THREE.Matrix4[] = [];
  const awningMats: THREE.Matrix4[][] = m.awningColors.map(() => []);
  const push = (arr: THREE.Matrix4[], x: number, y: number, z: number, ry = 0, sx = 1, sy = 1, sz = 1): void => {
    dummy.position.set(x, y, z); dummy.rotation.set(0, ry, 0); dummy.scale.set(sx, sy, sz); dummy.updateMatrix(); arr.push(dummy.matrix.clone());
  };
  const addCylCol = (x: number, y: number, z: number, hh: number, r: number): void => {
    physics.world.createCollider(physics.rapier.ColliderDesc.cylinder(hh, r).setTranslation(x, y, z).setFriction(0.6), propsBody);
  };
  const addBoxCol = (x: number, y: number, z: number, hx: number, hy: number, hz: number, ry = 0): void => {
    qTemp.setFromAxisAngle(yAxis, ry);
    physics.world.createCollider(physics.rapier.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setRotation({ x: qTemp.x, y: qTemp.y, z: qTemp.z, w: qTemp.w }).setFriction(0.7), propsBody);
  };
  const addTree = (x: number, z: number, sc: number, seed: number): void => {
    const h = 5.4 * sc; push(trunkMats, x, h * 0.5, z, hash(seed) * 6, sc * 0.68, h / 3.6, sc * 0.68);
    for (let f = 0; f < 7; f += 1) {
      const ang = (f / 7) * Math.PI * 2 + hash(seed * 3.1) * 0.45;
      dummy.position.set(x + Math.cos(ang) * 1.15 * sc, h + 0.05 * sc, z + Math.sin(ang) * 1.15 * sc);
      dummy.rotation.set(0, Math.atan2(Math.cos(ang), Math.sin(ang)), 0); dummy.rotateX(0.36 + (f % 2) * 0.14);
      dummy.scale.set(sc * 0.42, sc * 0.09, sc * 1.18); dummy.updateMatrix();
      (f % 2 === 0 ? crownMatsA : crownMatsB).push(dummy.matrix.clone());
    }
    addCylCol(x, h * 0.5, z, h * 0.5, 0.2 * sc);
  };

  let seed = 1;
  for (const r of tile.roads) {
    if (!isMajorRoad(r.type)) continue;
    const swOff = (ROAD_WIDTH_MAP[r.type] ?? m.defaultRoadWidth) * 0.5 + m.curbWidth + m.sidewalkWidth * 0.72;
    let lampAccum = 6; let treeAccum = 14; let benchAccum = 22; let utilAccum = 35;

    for (let i = 0; i < r.pts.length - 1; i += 1) {
      const [ax, az] = r.pts[i]; const [bx, bz] = r.pts[i + 1];
      const dx = bx - ax; const dz = bz - az; const len = Math.hypot(dx, dz);
      if (len < 6) continue;
      const ux = dx / len; const uz = dz / len; const nx = -uz; const nz = ux;
      const yaw = Math.atan2(ux, uz);

      for (let d = 2; d < len - 2; d += 2) {
        lampAccum += 2; treeAccum += 2; benchAccum += 2; utilAccum += 2;
        const side = seed % 2 === 0 ? 1 : -1;
        const px = ax + ux * d + nx * (swOff * side);
        const pz = az + uz * d + nz * (swOff * side);

        if (lampAccum >= m.lampSpacing) {
          lampAccum = 0; seed += 1;
          if (isClear(px, pz, segs, blds)) {
            const gx = px - nx * side * 0.55; const gz = pz - nz * side * 0.55;
            push(lampMats, px, 2.75, pz, yaw);
            push(lampBaseMats, px, 0.35, pz, yaw);
            push(lampArmMats, (px + gx) * 0.5, 5.42, (pz + gz) * 0.5, Math.atan2(-nx * side, -nz * side));
            push(globeMats, gx, 5.38, gz);
            addCylCol(px, 2.75, pz, 2.75, 0.16);
          }
        } else if (treeAccum >= m.treeSpacing) {
          treeAccum = 0; seed += 1;
          if (isClear(px, pz, segs, blds, 0.25)) {
            const sc = 0.85 + hash(seed * 4.3) * 0.45;
            addTree(px, pz, sc, seed);
            push(planterMats, px, 0.2, pz, yaw);
            addBoxCol(px, 0.22, pz, 0.58, 0.22, 0.58, yaw);
          }
        } else if (benchAccum >= m.benchSpacing && r.type !== 'tertiary') {
          benchAccum = 0; seed += 1;
          if (isClear(px, pz, segs, blds, 0.2)) {
            const bYaw = yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
            push(benchMats, px, 0.28, pz, bYaw);
            addBoxCol(px, 0.28, pz, 0.75, 0.28, 0.28, bYaw);
          }
        } else if (utilAccum >= 64) {
          utilAccum = 0; seed += 1;
          if (isClear(px, pz, segs, blds, 0.2)) {
            push(utilBoxMats, px, 0.62, pz, yaw);
            push(bollardMats, px + ux * 0.9, 0.42, pz + uz * 0.9);
            addBoxCol(px, 0.62, pz, 0.36, 0.62, 0.26, yaw);
            addCylCol(px + ux * 0.9, 0.42, pz + uz * 0.9, 0.42, 0.11);
          }
        }
      }
    }
  }

  for (let pIdx = 0; pIdx < tile.parks.length; pIdx += 1) {
    const ring = tile.parks[pIdx];
    let minX = Infinity; let maxX = -Infinity; let minZ = Infinity; let maxZ = -Infinity;
    for (const [x, z] of ring) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (z < minZ) minZ = z; if (z > maxZ) maxZ = z; }
    const count = Math.min(22, Math.max(4, Math.floor(((maxX - minX) * (maxZ - minZ)) / 900)));
    for (let k = 0; k < count; k += 1) {
      const tx = minX + hash(pIdx * 31 + k * 7.3) * (maxX - minX);
      const tz = minZ + hash(pIdx * 19 + k * 11.1) * (maxZ - minZ);
      if (pointInRing(tx, tz, ring) && isClear(tx, tz, segs, blds, 1.0)) {
        addTree(tx, tz, 0.9 + hash(pIdx * 13 + k * 5.5) * 0.55, pIdx * 100 + k);
      }
    }
  }

  for (let i = 0; i < tile.buildings.length; i += 1) {
    const b = tile.buildings[i];
    if (b.outer.length < 3 || b.height < 4.5 || hash(i * 17.3) > 0.35) continue;
    const [ax, az] = b.outer[0]; const [bx, bz] = b.outer[1]; const len = Math.hypot(bx - ax, bz - az);
    if (len < 4.5) continue;
    push(awningMats[Math.floor(hash(i * 9.7) * awningMats.length) % awningMats.length], (ax + bx) * 0.5, 3.05, (az + bz) * 0.5, Math.atan2(bx - ax, bz - az), 0.9, 1, Math.min(len * 0.55, 5.5));
  }

  const poleMat = new THREE.MeshStandardMaterial({ color: 0x9aa2aa, roughness: 0.35, metalness: 0.78 });
  addInstanced(scene, new THREE.CylinderGeometry(0.065, 0.105, 5.8, 6), poleMat, lampMats, false);
  addInstanced(scene, new THREE.CylinderGeometry(0.14, 0.18, 0.6, 6), poleMat, lampBaseMats, false);
  addInstanced(scene, new THREE.BoxGeometry(0.07, 0.06, 0.95), poleMat, lampArmMats, false);
  addInstanced(scene, new THREE.BoxGeometry(0.28, 0.08, 0.52), new THREE.MeshStandardMaterial({ color: 0xf4f4f0, emissive: 0xfff0d0, emissiveIntensity: 0.55 }), globeMats);
  addInstanced(scene, new THREE.CylinderGeometry(0.14, 0.24, 3.6, 7), new THREE.MeshStandardMaterial({ color: 0x6b5646, roughness: 0.94 }), trunkMats);
  const frondGeoA = new THREE.ConeGeometry(0.75, 2.25, 4); frondGeoA.rotateX(Math.PI * 0.5);
  const frondGeoB = new THREE.ConeGeometry(0.7, 2.1, 4); frondGeoB.rotateX(Math.PI * 0.5);
  addInstanced(scene, frondGeoA, new THREE.MeshStandardMaterial({ color: 0x354e28, roughness: 0.88, side: THREE.DoubleSide }), crownMatsA, true);
  addInstanced(scene, frondGeoB, new THREE.MeshStandardMaterial({ color: 0x466235, roughness: 0.86, side: THREE.DoubleSide }), crownMatsB, true);
  addInstanced(scene, new THREE.BoxGeometry(1.15, 0.38, 1.15), new THREE.MeshStandardMaterial({ color: 0x8f8a80, roughness: 0.9 }), planterMats);
  addInstanced(scene, new THREE.BoxGeometry(1.5, 0.45, 0.5), new THREE.MeshStandardMaterial({ color: 0x6b4f3a, roughness: 0.85 }), benchMats);
  addInstanced(scene, new THREE.BoxGeometry(0.72, 1.24, 0.52), new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.65, metalness: 0.45 }), utilBoxMats);
  addInstanced(scene, new THREE.CylinderGeometry(0.09, 0.11, 0.84, 6), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.6 }), bollardMats);
  for (let i = 0; i < m.awningColors.length; i += 1) addInstanced(scene, new THREE.BoxGeometry(1.1, 0.12, 1.0), new THREE.MeshStandardMaterial({ color: m.awningColors[i], roughness: 0.8 }), awningMats[i]);
}
