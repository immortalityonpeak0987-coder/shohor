import * as THREE from 'three';
import { CONFIG } from '../config';
import { isMajorRoad, ROAD_WIDTH_MAP } from '../map/roads';
import type { TileRoad } from '../map/types';

interface TrafficLane {
  readonly ax: number; readonly az: number;
  readonly ux: number; readonly uz: number;
  readonly nx: number; readonly nz: number;
  readonly len: number;
  readonly laneOffset: number;
}

interface TrafficCar {
  laneIdx: number;
  dist: number;
  dir: number;
  speed: number;
  maxSpeed: number;
  x: number;
  z: number;
}

// Kolkata traffic palette: plenty of iconic yellow taxis + everyday Indian cars
const CAR_COLORS = [
  0xf2b000, 0xf2b000, 0xf2b000, 0xf2b000,
  0xeaeef2, 0x9aa4ae, 0x9e322f, 0x2e4d6b, 0x2f353b, 0x4b7568,
];

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Lightweight instanced left-hand Kolkata traffic path system following OSM roads.
 * Zero allocations inside update(), 4 draw calls total.
 */
export class TrafficSystem {
  private readonly lanes: TrafficLane[] = [];
  private readonly cars: TrafficCar[] = [];
  private readonly bodyMesh: THREE.InstancedMesh;
  private readonly cabinMesh: THREE.InstancedMesh;
  private readonly wheelMesh: THREE.InstancedMesh;
  private readonly lightMesh: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();
  private readonly count: number;

  constructor(
    scene: THREE.Scene,
    roads: readonly TileRoad[],
    spawnX: number,
    spawnZ: number,
    maxCars = 26,
  ) {
    const m = CONFIG.map;
    for (const r of roads) {
      if (!isMajorRoad(r.type)) continue;
      const hw = (ROAD_WIDTH_MAP[r.type] ?? m.defaultRoadWidth) * 0.5;
      if (hw < 3.4) continue;
      const laneOffset = hw * 0.52;
      for (let i = 0; i < r.pts.length - 1; i += 1) {
        const [ax, az] = r.pts[i];
        const [bx, bz] = r.pts[i + 1];
        const dx = bx - ax; const dz = bz - az;
        const len = Math.hypot(dx, dz);
        if (len < 18) continue;
        this.lanes.push({ ax, az, ux: dx / len, uz: dz / len, nx: -dz / len, nz: dx / len, len, laneOffset });
      }
    }

    // Sort lanes by proximity to spawn so Park Street feels lively right away!
    this.lanes.sort((a, b) => {
      const da = (a.ax - spawnX) ** 2 + (a.az - spawnZ) ** 2;
      const db = (b.ax - spawnX) ** 2 + (b.az - spawnZ) ** 2;
      return da - db;
    });

    const pool = Math.min(this.lanes.length, 28);
    this.count = pool > 0 ? Math.min(maxCars, pool * 2) : 0;

    for (let i = 0; i < this.count; i += 1) {
      const laneIdx = i % pool;
      const lane = this.lanes[laneIdx];
      const dist = 10 + hash(i * 9.7) * Math.max(4, lane.len - 20);
      const maxSpeed = 6.5 + hash(i * 13.3) * 4.5;
      this.cars.push({ laneIdx, dist, dir: i % 2 === 0 ? 1 : -1, speed: maxSpeed, maxSpeed, x: 0, z: 0 });
    }

    const bodyMat = new THREE.MeshPhysicalMaterial({
      roughness: 0.28, metalness: 0.14, clearcoat: 1.0, clearcoatRoughness: 0.08, envMapIntensity: 1.2,
    });
    const cabinMat = new THREE.MeshPhysicalMaterial({
      color: 0x1a242e, roughness: 0.1, metalness: 0.2, clearcoat: 1.0, clearcoatRoughness: 0.05,
    });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.9 });
    const lightMat = new THREE.MeshStandardMaterial({ color: 0xd62828, emissive: 0xd62828, emissiveIntensity: 0.7 });

    const n = Math.max(1, this.count);
    this.bodyMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.68, 0.56, 3.92), bodyMat, n);
    this.cabinMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.44, 0.48, 1.92), cabinMat, n);
    const wGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 10); wGeo.rotateZ(Math.PI / 2);
    this.wheelMesh = new THREE.InstancedMesh(wGeo, tireMat, n * 4);
    this.lightMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.38, 0.14, 0.08), lightMat, n);

    this.bodyMesh.count = this.count; this.bodyMesh.castShadow = true; this.bodyMesh.receiveShadow = true;
    this.cabinMesh.count = this.count; this.cabinMesh.castShadow = true;
    this.wheelMesh.count = this.count * 4;
    this.lightMesh.count = this.count;
    this.bodyMesh.frustumCulled = this.cabinMesh.frustumCulled = this.wheelMesh.frustumCulled = this.lightMesh.frustumCulled = false;

    const col = new THREE.Color();
    for (let i = 0; i < this.count; i += 1) {
      col.setHex(CAR_COLORS[i % CAR_COLORS.length]);
      this.bodyMesh.setColorAt(i, col);
    }
    if (this.count > 0 && this.bodyMesh.instanceColor) this.bodyMesh.instanceColor.needsUpdate = true;

    scene.add(this.bodyMesh, this.cabinMesh, this.wheelMesh, this.lightMesh);
    this.update(0, spawnX, spawnZ);
  }

  public update(dt: number, playerX: number, playerZ: number): void {
    const d = this.dummy;
    const roadY = CONFIG.map.roadY;

    for (let i = 0; i < this.count; i += 1) {
      const c = this.cars[i];
      const l = this.lanes[c.laneIdx];
      // Left-hand traffic lane offset (India!)
      const side = c.dir > 0 ? -l.laneOffset : l.laneOffset;
      const fx = l.ux * c.dir; const fz = l.uz * c.dir;
      const px = l.ax + l.ux * c.dist + l.nx * side;
      const pz = l.az + l.uz * c.dist + l.nz * side;

      // Brake smoothly if player/taxi is directly ahead
      let targetSpeed = c.maxSpeed;
      const dxp = playerX - px; const dzp = playerZ - pz;
      const forwardDot = dxp * fx + dzp * fz;
      const lateralDot = Math.abs(dxp * -fz + dzp * fx);
      if (forwardDot > 0 && forwardDot < 10.5 && lateralDot < 2.4) {
        targetSpeed = 0;
      }
      c.speed += (targetSpeed - c.speed) * (1 - Math.exp(-5 * Math.max(dt, 0.016)));
      c.dist += c.dir * c.speed * dt;
      if (c.dist < 3) { c.dist = 3; c.dir = 1; }
      else if (c.dist > l.len - 3) { c.dist = l.len - 3; c.dir = -1; }

      c.x = l.ax + l.ux * c.dist + l.nx * (c.dir > 0 ? -l.laneOffset : l.laneOffset);
      c.z = l.az + l.uz * c.dist + l.nz * (c.dir > 0 ? -l.laneOffset : l.laneOffset);
      const yaw = Math.atan2(fx, fz);

      d.scale.set(1, 1, 1);
      d.position.set(c.x, roadY + 0.56, c.z); d.rotation.set(0, yaw, 0); d.updateMatrix();
      this.bodyMesh.setMatrixAt(i, d.matrix);
      d.position.set(c.x - fx * 0.14, roadY + 1.06, c.z - fz * 0.14); d.updateMatrix();
      this.cabinMesh.setMatrixAt(i, d.matrix);
      d.position.set(c.x - fx * 1.95, roadY + 0.58, c.z - fz * 1.95); d.updateMatrix();
      this.lightMesh.setMatrixAt(i, d.matrix);

      const cosY = Math.cos(yaw); const sinY = Math.sin(yaw);
      let wi = i * 4;
      for (const sx of [-0.78, 0.78]) {
        for (const sz of [-1.24, 1.24]) {
          d.position.set(c.x + cosY * sx + sinY * sz, roadY + 0.32, c.z - sinY * sx + cosY * sz);
          d.rotation.set(0, yaw, 0); d.updateMatrix();
          this.wheelMesh.setMatrixAt(wi, d.matrix);
          wi += 1;
        }
      }
    }
    this.bodyMesh.instanceMatrix.needsUpdate = true;
    this.cabinMesh.instanceMatrix.needsUpdate = true;
    this.wheelMesh.instanceMatrix.needsUpdate = true;
    this.lightMesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    for (const m of [this.bodyMesh, this.cabinMesh, this.wheelMesh, this.lightMesh]) {
      m.removeFromParent(); m.geometry.dispose();
    }
  }
}
