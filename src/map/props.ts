import * as THREE from 'three';
import { CONFIG } from '../config';
import { isMajorRoad, ROAD_WIDTH_MAP } from './roads';
import type { TileBuilding, TileData, TileRoad } from './types';

interface SegBounds {
  readonly ax: number; readonly az: number;
  readonly bx: number; readonly bz: number;
  readonly minDist: number;
}

interface BldBounds {
  readonly minX: number; readonly maxX: number;
  readonly minZ: number; readonly maxZ: number;
  readonly outer: readonly [number, number][];
}

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function pointInRing(px: number, pz: number, ring: readonly [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0]; const zi = ring[i][1];
    const xj = ring[j][0]; const zj = ring[j][1];
    const intersect = (zi > pz) !== (zj > pz) && px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function distToSegSq(px: number, pz: number, s: SegBounds): number {
  const dx = s.bx - s.ax; const dz = s.bz - s.az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-4) return (px - s.ax) ** 2 + (pz - s.az) ** 2;
  const t = Math.max(0, Math.min(1, ((px - s.ax) * dx + (pz - s.az) * dz) / lenSq));
  const cx = s.ax + t * dx; const cz = s.az + t * dz;
  return (px - cx) ** 2 + (pz - cz) ** 2;
}

function buildSpatialIndex(roads: readonly TileRoad[], buildings: readonly TileBuilding[]): {
  segs: SegBounds[]; blds: BldBounds[];
} {
  const segs: SegBounds[] = [];
  for (const r of roads) {
    if (r.type === 'footway' || r.type === 'path' || r.type === 'cycleway' || r.type === 'steps') continue;
    const hw = (ROAD_WIDTH_MAP[r.type] ?? CONFIG.map.defaultRoadWidth) * 0.5;
    const minDist = hw + CONFIG.map.curbWidth + 0.45;
    for (let i = 0; i < r.pts.length - 1; i += 1) {
      segs.push({ ax: r.pts[i][0], az: r.pts[i][1], bx: r.pts[i + 1][0], bz: r.pts[i + 1][1], minDist });
    }
  }
  const blds: BldBounds[] = [];
  for (const b of buildings) {
    if (b.outer.length < 3) continue;
    let minX = Infinity; let maxX = -Infinity; let minZ = Infinity; let maxZ = -Infinity;
    for (const [x, z] of b.outer) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    blds.push({ minX, maxX, minZ, maxZ, outer: b.outer });
  }
  return { segs, blds };
}

function isClear(px: number, pz: number, segs: SegBounds[], blds: BldBounds[], extraPad = 0): boolean {
  for (let i = 0; i < segs.length; i += 1) {
    const s = segs[i];
    const req = s.minDist + extraPad;
    if (distToSegSq(px, pz, s) < req * req) return false;
  }
  for (let i = 0; i < blds.length; i += 1) {
    const b = blds[i];
    if (px < b.minX - 0.5 || px > b.maxX + 0.5 || pz < b.minZ - 0.5 || pz > b.maxZ + 0.5) continue;
    if (pointInRing(px, pz, b.outer)) return false;
  }
  return true;
}

function addInstanced(
  scene: THREE.Scene, geo: THREE.BufferGeometry, mat: THREE.Material,
  matrices: THREE.Matrix4[], castShadow = false,
): void {
  if (matrices.length === 0) { geo.dispose(); return; }
  const mesh = new THREE.InstancedMesh(geo, mat, matrices.length);
  for (let i = 0; i < matrices.length; i += 1) mesh.setMatrixAt(i, matrices[i]);
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  scene.add(mesh);
}

export function buildStreetProps(scene: THREE.Scene, tile: TileData): void {
  const m = CONFIG.map;
  const { segs, blds } = buildSpatialIndex(tile.roads, tile.buildings);
  const dummy = new THREE.Object3D();

  const lampMats: THREE.Matrix4[] = []; const globeMats: THREE.Matrix4[] = [];
  const trunkMats: THREE.Matrix4[] = []; const crownMats: THREE.Matrix4[] = [];
  const benchMats: THREE.Matrix4[] = []; const planterMats: THREE.Matrix4[] = [];
  const awningMats: THREE.Matrix4[][] = m.awningColors.map(() => []);

  const pushMatrix = (arr: THREE.Matrix4[], x: number, y: number, z: number, ry = 0, sx = 1, sy = 1, sz = 1): void => {
    dummy.position.set(x, y, z); dummy.rotation.set(0, ry, 0); dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix(); arr.push(dummy.matrix.clone());
  };

  let seed = 1;
  for (const r of tile.roads) {
    if (!isMajorRoad(r.type)) continue;
    const hw = (ROAD_WIDTH_MAP[r.type] ?? m.defaultRoadWidth) * 0.5;
    const swOff = hw + m.curbWidth + m.sidewalkWidth * 0.72;
    let lampAccum = 6; let treeAccum = 14; let benchAccum = 22;

    for (let i = 0; i < r.pts.length - 1; i += 1) {
      const [ax, az] = r.pts[i]; const [bx, bz] = r.pts[i + 1];
      const dx = bx - ax; const dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (len < 6) continue;
      const ux = dx / len; const uz = dz / len;
      const nx = -uz; const nz = ux;
      const yaw = Math.atan2(ux, uz);

      for (let d = 2; d < len - 2; d += 2) {
        lampAccum += 2; treeAccum += 2; benchAccum += 2;
        const side = seed % 2 === 0 ? 1 : -1;
        const px = ax + ux * d + nx * (swOff * side);
        const pz = az + uz * d + nz * (swOff * side);

        if (lampAccum >= m.lampSpacing) {
          lampAccum = 0; seed += 1;
          if (isClear(px, pz, segs, blds)) {
            pushMatrix(lampMats, px, 2.75, pz, yaw);
            pushMatrix(globeMats, px - nx * side * 0.45, 5.45, pz - nz * side * 0.45);
          }
        } else if (treeAccum >= m.treeSpacing) {
          treeAccum = 0; seed += 1;
          if (isClear(px, pz, segs, blds, 0.25)) {
            const sc = 0.85 + hash(seed * 4.3) * 0.45;
            pushMatrix(trunkMats, px, 1.8 * sc, pz, hash(seed) * 6, sc, sc, sc);
            pushMatrix(crownMats, px, 4.1 * sc, pz, hash(seed * 2.1) * 6, sc * 1.1, sc * 0.9, sc * 1.1);
            pushMatrix(planterMats, px, 0.2, pz, yaw);
          }
        } else if (benchAccum >= m.benchSpacing && r.type !== 'tertiary') {
          benchAccum = 0; seed += 1;
          if (isClear(px, pz, segs, blds, 0.2)) {
            pushMatrix(benchMats, px, 0.28, pz, yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2));
          }
        }
      }
    }
  }

  // Trees scattered safely inside parks
  for (let pIdx = 0; pIdx < tile.parks.length; pIdx += 1) {
    const ring = tile.parks[pIdx];
    let minX = Infinity; let maxX = -Infinity; let minZ = Infinity; let maxZ = -Infinity;
    for (const [x, z] of ring) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    const count = Math.min(22, Math.max(4, Math.floor(((maxX - minX) * (maxZ - minZ)) / 900)));
    for (let k = 0; k < count; k += 1) {
      const tx = minX + hash(pIdx * 31 + k * 7.3) * (maxX - minX);
      const tz = minZ + hash(pIdx * 19 + k * 11.1) * (maxZ - minZ);
      if (pointInRing(tx, tz, ring) && isClear(tx, tz, segs, blds, 1.0)) {
        const sc = 0.9 + hash(pIdx * 13 + k * 5.5) * 0.55;
        pushMatrix(trunkMats, tx, 1.9 * sc, tz, 0, sc, sc, sc);
        pushMatrix(crownMats, tx, 4.3 * sc, tz, hash(k) * 6, sc * 1.25, sc * 0.95, sc * 1.25);
      }
    }
  }

  // Unbranded Kolkata storefront awnings on ground-floor street-facing edges
  for (let i = 0; i < tile.buildings.length; i += 1) {
    const b = tile.buildings[i];
    if (b.outer.length < 3 || b.height < 4.5 || hash(i * 17.3) > 0.35) continue;
    const [ax, az] = b.outer[0]; const [bx, bz] = b.outer[1];
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 4.5) continue;
    const mx = (ax + bx) * 0.5; const mz = (az + bz) * 0.5;
    const yaw = Math.atan2(bx - ax, bz - az);
    const awIdx = Math.floor(hash(i * 9.7) * awningMats.length) % awningMats.length;
    pushMatrix(awningMats[awIdx], mx, 3.05, mz, yaw, 0.9, 1, Math.min(len * 0.55, 5.5));
  }

  addInstanced(scene, new THREE.CylinderGeometry(0.08, 0.12, 5.5, 6), new THREE.MeshStandardMaterial({ color: 0x2a3137, roughness: 0.6, metalness: 0.5 }), lampMats, false);
  addInstanced(scene, new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffd97d, emissiveIntensity: 0.5 }), globeMats);
  addInstanced(scene, new THREE.CylinderGeometry(0.18, 0.28, 3.6, 7), new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.95 }), trunkMats, false);
  addInstanced(scene, new THREE.DodecahedronGeometry(2.1, 1), new THREE.MeshStandardMaterial({ color: 0x3f6e34, roughness: 0.92 }), crownMats, true);
  addInstanced(scene, new THREE.BoxGeometry(1.15, 0.38, 1.15), new THREE.MeshStandardMaterial({ color: 0x8f8a80, roughness: 0.9 }), planterMats);
  addInstanced(scene, new THREE.BoxGeometry(1.5, 0.45, 0.5), new THREE.MeshStandardMaterial({ color: 0x6b4f3a, roughness: 0.85 }), benchMats);
  for (let i = 0; i < m.awningColors.length; i += 1) {
    addInstanced(scene, new THREE.BoxGeometry(1.1, 0.12, 1.0), new THREE.MeshStandardMaterial({ color: m.awningColors[i], roughness: 0.8 }), awningMats[i]);
  }
}
