import * as THREE from 'three';
import { CONFIG } from '../config';
import { isMajorRoad, ROAD_WIDTH_MAP } from '../map/roads';
import type { TileRoad } from '../map/types';

interface SidewalkSeg { readonly ax: number; readonly az: number; readonly ux: number; readonly uz: number; readonly nx: number; readonly nz: number; readonly len: number; readonly offset: number; }
interface Pedestrian { segIdx: number; dist: number; dir: number; side: number; speed: number; phase: number; dodgeX: number; dodgeZ: number; scale: number; }

const SHIRT_COLORS = [0xc05640, 0x3b6e8c, 0xd4a348, 0xe8e2d5, 0x4e7a52, 0x7c4d6b, 0xb86d35, 0x3e4c5e, 0xc97b63, 0x6b8e78];
const SKIN_COLORS = [0xb9825a, 0xa8714a, 0xc6936c, 0x9b6642];
const PANTS_COLORS = [0x262c34, 0x343a40, 0x2f3b4c, 0x4a4036];

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Instanced Kolkata sidewalk crowd system (1,000 animated pedestrians in 7 draw calls).
 * Segments sorted by proximity to spawn so Park Street feels bustling immediately.
 */
export class CrowdSystem {
  private readonly segs: SidewalkSeg[] = [];
  private readonly peds: Pedestrian[] = [];
  private readonly meshes: THREE.InstancedMesh[] = [];
  private readonly headMesh: THREE.InstancedMesh;
  private readonly hairMesh: THREE.InstancedMesh;
  private readonly torsoMesh: THREE.InstancedMesh;
  private readonly legLMesh: THREE.InstancedMesh;
  private readonly legRMesh: THREE.InstancedMesh;
  private readonly armLMesh: THREE.InstancedMesh;
  private readonly armRMesh: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();
  private readonly activeDistSq = 145 * 145;
  private readonly count: number;

  constructor(scene: THREE.Scene, roads: readonly TileRoad[], spawnX: number, spawnZ: number, maxCount = 1000) {
    const m = CONFIG.map;
    for (const r of roads) {
      if (!isMajorRoad(r.type) && r.type !== 'residential') continue;
      const hw = (ROAD_WIDTH_MAP[r.type] ?? m.defaultRoadWidth) * 0.5;
      const swW = isMajorRoad(r.type) ? m.sidewalkWidth : m.minorSidewalkWidth;
      const offset = hw + m.curbWidth + swW * 0.45;
      for (let i = 0; i < r.pts.length - 1; i += 1) {
        const [ax, az] = r.pts[i]; const [bx, bz] = r.pts[i + 1];
        const dx = bx - ax; const dz = bz - az; const len = Math.hypot(dx, dz);
        if (len < 10) continue;
        this.segs.push({ ax, az, ux: dx / len, uz: dz / len, nx: -dz / len, nz: dx / len, len, offset });
      }
    }

    // Prioritize Park Street segments around spawn so crowd is immediately visible & lively
    this.segs.sort((a, b) => ((a.ax - spawnX) ** 2 + (a.az - spawnZ) ** 2) - ((b.ax - spawnX) ** 2 + (b.az - spawnZ) ** 2));
    this.count = this.segs.length > 0 ? maxCount : 0;

    for (let i = 0; i < this.count; i += 1) {
      // Bias 55% of crowd into the closest 60 sidewalk segments near Park Street
      const pool = i < this.count * 0.55 ? Math.min(60, this.segs.length) : this.segs.length;
      const segIdx = Math.floor(hash(i * 11.7) * pool) % pool;
      const seg = this.segs[segIdx];
      this.peds.push({
        segIdx,
        dist: hash(i * 5.3) * seg.len,
        dir: i % 2 === 0 ? 1 : -1,
        side: hash(i * 7.9) > 0.5 ? 1 : -1,
        speed: 1.0 + hash(i * 13.1) * 0.75,
        phase: hash(i * 19.3) * Math.PI * 2,
        dodgeX: 0,
        dodgeZ: 0,
        scale: 0.9 + hash(i * 23.7) * 0.16,
      });
    }

    const mk = (geo: THREE.BufferGeometry, mat: THREE.Material, cast = false): THREE.InstancedMesh => {
      const im = new THREE.InstancedMesh(geo, mat, Math.max(1, this.count));
      im.count = this.count; im.castShadow = cast; im.receiveShadow = true; im.frustumCulled = false;
      scene.add(im); this.meshes.push(im); return im;
    };

    const skinMat = new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0.0 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x1b1613, roughness: 0.72 });
    const clothMat = new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0.0 });
    const pantsMat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0.0 });

    this.headMesh = mk(new THREE.SphereGeometry(0.105, 6, 5), skinMat, false);
    this.hairMesh = mk(new THREE.SphereGeometry(0.108, 6, 5, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat, false);
    this.torsoMesh = mk(new THREE.CylinderGeometry(0.165, 0.14, 0.54, 6), clothMat, false);
    this.legLMesh = mk(new THREE.CylinderGeometry(0.065, 0.05, 0.76, 5), pantsMat, false);
    this.legRMesh = mk(new THREE.CylinderGeometry(0.065, 0.05, 0.76, 5), pantsMat, false);
    this.armLMesh = mk(new THREE.CylinderGeometry(0.044, 0.035, 0.52, 5), clothMat, false);
    this.armRMesh = mk(new THREE.CylinderGeometry(0.044, 0.035, 0.52, 5), clothMat, false);

    const col = new THREE.Color();
    for (let i = 0; i < this.count; i += 1) {
      col.setHex(SKIN_COLORS[i % SKIN_COLORS.length]); this.headMesh.setColorAt(i, col);
      col.setHex(SHIRT_COLORS[Math.floor(hash(i * 4.7) * SHIRT_COLORS.length) % SHIRT_COLORS.length]);
      this.torsoMesh.setColorAt(i, col); this.armLMesh.setColorAt(i, col); this.armRMesh.setColorAt(i, col);
      col.setHex(PANTS_COLORS[i % PANTS_COLORS.length]); this.legLMesh.setColorAt(i, col); this.legRMesh.setColorAt(i, col);
    }
    if (this.count > 0) {
      this.headMesh.instanceColor!.needsUpdate = true; this.torsoMesh.instanceColor!.needsUpdate = true;
      this.armLMesh.instanceColor!.needsUpdate = true; this.armRMesh.instanceColor!.needsUpdate = true;
      this.legLMesh.instanceColor!.needsUpdate = true; this.legRMesh.instanceColor!.needsUpdate = true;
    }
    this.update(0, spawnX, spawnZ, spawnX, spawnZ);
  }

  public update(dt: number, focusX: number, focusZ: number, taxiX: number, taxiZ: number): void {
    const d = this.dummy;
    const swY = CONFIG.map.sidewalkY;
    const dodgeRadSq = 3.4 * 3.4;

    for (let i = 0; i < this.count; i += 1) {
      const p = this.peds[i];
      const seg = this.segs[p.segIdx];
      p.dist += p.dir * p.speed * dt;
      if (p.dist < 0.8) { p.dist = 0.8; p.dir = 1; }
      else if (p.dist > seg.len - 0.8) { p.dist = seg.len - 0.8; p.dir = -1; }

      const bx = seg.ax + seg.ux * p.dist + seg.nx * (seg.offset * p.side);
      const bz = seg.az + seg.uz * p.dist + seg.nz * (seg.offset * p.side);
      const fx = bx - focusX; const fz = bz - focusZ;
      if (fx * fx + fz * fz > this.activeDistSq && dt > 0) continue;

      const tx = bx - taxiX; const tz = bz - taxiZ;
      const tSq = tx * tx + tz * tz;
      let goalDX = 0; let goalDZ = 0;
      if (tSq < dodgeRadSq && tSq > 0.01) {
        const tLen = Math.sqrt(tSq);
        const push = (3.4 - tLen) * 0.85;
        goalDX = (tx / tLen) * push; goalDZ = (tz / tLen) * push;
      }
      const blend = 1 - Math.exp(-6 * Math.max(dt, 0.016));
      p.dodgeX += (goalDX - p.dodgeX) * blend; p.dodgeZ += (goalDZ - p.dodgeZ) * blend;

      const x = bx + p.dodgeX; const z = bz + p.dodgeZ;
      const yaw = Math.atan2(seg.ux * p.dir, seg.uz * p.dir);
      const cosY = Math.cos(yaw); const sinY = Math.sin(yaw);
      const sc = p.scale;
      p.phase += dt * (4.8 * p.speed);
      const swing = Math.sin(p.phase) * 0.42;
      const baseY = swY + Math.abs(Math.cos(p.phase)) * 0.028 * sc;

      d.scale.set(sc, sc, sc);
      d.position.set(x, baseY + 1.07 * sc, z); d.rotation.set(0, yaw, 0); d.updateMatrix(); this.torsoMesh.setMatrixAt(i, d.matrix);
      d.position.set(x, baseY + 1.54 * sc, z); d.updateMatrix(); this.headMesh.setMatrixAt(i, d.matrix);
      d.position.set(x, baseY + 1.56 * sc, z); d.updateMatrix(); this.hairMesh.setMatrixAt(i, d.matrix);

      const lx = cosY * 0.088 * sc; const lz = -sinY * 0.088 * sc;
      d.position.set(x + lx, baseY + 0.42 * sc, z + lz); d.rotation.set(swing, yaw, 0); d.updateMatrix(); this.legLMesh.setMatrixAt(i, d.matrix);
      d.position.set(x - lx, baseY + 0.42 * sc, z - lz); d.rotation.set(-swing, yaw, 0); d.updateMatrix(); this.legRMesh.setMatrixAt(i, d.matrix);

      const ax = cosY * 0.21 * sc; const az = -sinY * 0.21 * sc;
      d.position.set(x + ax, baseY + 1.06 * sc, z + az); d.rotation.set(-swing * 0.8, yaw, 0.08); d.updateMatrix(); this.armLMesh.setMatrixAt(i, d.matrix);
      d.position.set(x - ax, baseY + 1.06 * sc, z - az); d.rotation.set(swing * 0.8, yaw, -0.08); d.updateMatrix(); this.armRMesh.setMatrixAt(i, d.matrix);
    }
    for (let i = 0; i < this.meshes.length; i += 1) this.meshes[i].instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    for (const im of this.meshes) { im.removeFromParent(); im.geometry.dispose(); }
  }
}
