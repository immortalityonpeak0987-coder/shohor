import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { CONFIG } from '../config';
import { isMajorRoad, ROAD_WIDTH_MAP } from '../map/roads';
import type { TileRoad } from '../map/types';
import type { PhysicsWorld } from '../world/physics';
import { buildCarModel, CAR_SPECS, createFleetMaterials, type CarType } from './carModels';

interface TrafficLane {
  readonly ax: number; readonly az: number;
  readonly ux: number; readonly uz: number;
  readonly nx: number; readonly nz: number;
  readonly len: number;
  readonly laneOffset: number;
}

interface TrafficCar {
  readonly mesh: THREE.Group;
  readonly body: RAPIER.RigidBody;
  readonly halfH: number;
  readonly halfL: number;
  laneIdx: number;
  dist: number;
  dir: number;
  speed: number;
  maxSpeed: number;
  x: number;
  z: number;
  yaw: number;
}

// Authentic Kolkata traffic mix: Alto + SUV + Thar + Mercedes + Ambassador taxis right up front
const FLEET_ORDER: readonly CarType[] = [
  'suv', 'mercedes', 'thar', 'alto', 'taxi', 'mercedes', 'suv', 'alto', 'thar', 'taxi',
];

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Solid multi-model Kolkata traffic system (Taxi, Alto, SUV, Thar, Mercedes).
 * Every car owns a kinematic Rapier cuboid collider matching its archetype dimensions.
 */
export class TrafficSystem {
  private readonly lanes: TrafficLane[] = [];
  private readonly cars: TrafficCar[] = [];
  private readonly quat = new THREE.Quaternion();
  private readonly yAxis = new THREE.Vector3(0, 1, 0);

  constructor(
    scene: THREE.Scene,
    physics: PhysicsWorld,
    roads: readonly TileRoad[],
    spawnX: number,
    spawnZ: number,
    maxCars = 24,
  ) {
    const m = CONFIG.map;
    for (const r of roads) {
      if (!isMajorRoad(r.type)) continue;
      const hw = (ROAD_WIDTH_MAP[r.type] ?? m.defaultRoadWidth) * 0.5;
      if (hw < 3.4) continue;
      const laneOffset = hw * 0.52;
      for (let i = 0; i < r.pts.length - 1; i += 1) {
        const [ax, az] = r.pts[i]; const [bx, bz] = r.pts[i + 1];
        const dx = bx - ax; const dz = bz - az; const len = Math.hypot(dx, dz);
        if (len < 22) continue;
        this.lanes.push({ ax, az, ux: dx / len, uz: dz / len, nx: -dz / len, nz: dx / len, len, laneOffset });
      }
    }

    // Prioritize lanes closest to Park Street spawn so all 5 car types appear right away
    this.lanes.sort((a, b) => ((a.ax - spawnX) ** 2 + (a.az - spawnZ) ** 2) - ((b.ax - spawnX) ** 2 + (b.az - spawnZ) ** 2));
    const pool = Math.min(this.lanes.length, 24);
    const count = pool > 0 ? Math.min(maxCars, pool * 2) : 0;
    const mats = createFleetMaterials();
    const roadY = m.roadY;

    for (let i = 0; i < count; i += 1) {
      const type = FLEET_ORDER[i % FLEET_ORDER.length];
      const spec = CAR_SPECS[type];
      const color = spec.colors[Math.floor(hash(i * 17.3) * spec.colors.length) % spec.colors.length];
      const mesh = buildCarModel(type, color, mats);
      scene.add(mesh);

      const laneIdx = i % pool;
      const lane = this.lanes[laneIdx];
      const dir = i % 2 === 0 ? 1 : -1;
      const dist = 6 + hash(i * 9.7) * Math.max(4, lane.len - 12);
      const side = dir > 0 ? -lane.laneOffset : lane.laneOffset;
      const x = lane.ax + lane.ux * dist + lane.nx * side;
      const z = lane.az + lane.uz * dist + lane.nz * side;
      const yaw = Math.atan2(lane.ux * dir, lane.uz * dir);
      this.quat.setFromAxisAngle(this.yAxis, yaw);

      const body = physics.world.createRigidBody(
        RAPIER.RigidBodyDesc.kinematicPositionBased()
          .setTranslation(x, roadY + spec.halfH, z)
          .setRotation({ x: this.quat.x, y: this.quat.y, z: this.quat.z, w: this.quat.w }),
      );
      physics.world.createCollider(
        RAPIER.ColliderDesc.cuboid(spec.halfW, spec.halfH, spec.halfL).setFriction(0.6),
        body,
      );

      mesh.position.set(x, roadY, z);
      mesh.rotation.y = yaw;
      this.cars.push({
        mesh, body, halfH: spec.halfH, halfL: spec.halfL, laneIdx, dist, dir,
        speed: 5.5 + hash(i * 13.3) * 4.5,
        maxSpeed: 5.5 + hash(i * 13.3) * 4.5,
        x, z, yaw,
      });
    }
  }

  public fixedUpdate(dt: number, playerX: number, playerZ: number): void {
    const roadY = CONFIG.map.roadY;
    for (let i = 0; i < this.cars.length; i += 1) {
      const c = this.cars[i];
      const l = this.lanes[c.laneIdx];
      const fx = l.ux * c.dir; const fz = l.uz * c.dir;
      let targetSpeed = c.maxSpeed;

      // Stop cleanly if player/taxi is ahead in lane
      const dxp = playerX - c.x; const dzp = playerZ - c.z;
      const fDot = dxp * fx + dzp * fz;
      const lDot = Math.abs(dxp * -fz + dzp * fx);
      if (fDot > 0 && fDot < c.halfL + 8.5 && lDot < 2.3) targetSpeed = 0;

      // Stop cleanly if another traffic car is ahead in same lane
      for (let j = 0; j < this.cars.length; j += 1) {
        if (i === j) continue;
        const o = this.cars[j];
        const dx = o.x - c.x; const dz = o.z - c.z;
        const fd = dx * fx + dz * fz;
        if (fd > 0 && fd < c.halfL + o.halfL + 5.0 && Math.abs(dx * -fz + dz * fx) < 2.1) {
          targetSpeed = 0; break;
        }
      }

      c.speed += (targetSpeed - c.speed) * (1 - Math.exp(-5.5 * dt));
      c.dist += c.dir * c.speed * dt;
      if (c.dist < 3) { c.dist = 3; c.dir = 1; }
      else if (c.dist > l.len - 3) { c.dist = l.len - 3; c.dir = -1; }

      const side = c.dir > 0 ? -l.laneOffset : l.laneOffset;
      c.x = l.ax + l.ux * c.dist + l.nx * side;
      c.z = l.az + l.uz * c.dist + l.nz * side;
      c.yaw = Math.atan2(l.ux * c.dir, l.uz * c.dir);
      this.quat.setFromAxisAngle(this.yAxis, c.yaw);

      c.body.setNextKinematicTranslation({ x: c.x, y: roadY + c.halfH, z: c.z });
      c.body.setNextKinematicRotation({ x: this.quat.x, y: this.quat.y, z: this.quat.z, w: this.quat.w });
    }
  }

  public syncRender(): void {
    const roadY = CONFIG.map.roadY;
    for (let i = 0; i < this.cars.length; i += 1) {
      const c = this.cars[i];
      c.mesh.position.set(c.x, roadY, c.z);
      c.mesh.rotation.y = c.yaw;
    }
  }

  public dispose(): void {
    for (const c of this.cars) c.mesh.removeFromParent();
  }
}
