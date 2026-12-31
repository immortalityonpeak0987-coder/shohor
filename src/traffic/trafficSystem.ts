import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { TileRoad } from '../map/types';
import type { PhysicsWorld } from '../world/physics';
import { buildCarModel, CAR_SPECS, createFleetMaterials, type CarType } from './carModels';
import { buildRoadGraph, pickNextEdge, type DirectedEdge, type RoadGraph } from './roadGraph';

interface TrafficCar {
  readonly mesh: THREE.Group;
  readonly body: RAPIER.RigidBody;
  readonly halfH: number;
  readonly halfL: number;
  edge: DirectedEdge;
  dist: number;
  speed: number;
  maxSpeed: number;
  x: number;
  z: number;
  yaw: number;
  seed: number;
  suspBounce: number;
  bodyPitch: number;
  bodyRoll: number;
}

const FLEET_ORDER: readonly CarType[] = [
  'suv', 'mercedes', 'thar', 'alto', 'taxi', 'mercedes', 'suv', 'alto', 'thar', 'taxi',
];

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * City-wide connected road-graph Kolkata traffic system (no single-segment looping!).
 * Cars traverse intersections across the entire map in left-hand lanes with solid Rapier colliders.
 */
export class TrafficSystem {
  private readonly graph: RoadGraph;
  private readonly cars: TrafficCar[] = [];
  private readonly quat = new THREE.Quaternion();
  private readonly yAxis = new THREE.Vector3(0, 1, 0);

  constructor(
    scene: THREE.Scene,
    physics: PhysicsWorld,
    roads: readonly TileRoad[],
    spawnX: number,
    spawnZ: number,
    maxCars = 32,
  ) {
    this.graph = buildRoadGraph(roads);
    if (this.graph.edges.length === 0) return;

    // Sort a view of edges so first cars populate near Park Street, rest spread across the entire city!
    const sorted = [...this.graph.edges].sort(
      (a, b) => ((a.ax - spawnX) ** 2 + (a.az - spawnZ) ** 2) - ((b.ax - spawnX) ** 2 + (b.az - spawnZ) ** 2),
    );
    const mats = createFleetMaterials();
    const roadY = CONFIG.map.roadY;

    for (let i = 0; i < maxCars; i += 1) {
      const type = FLEET_ORDER[i % FLEET_ORDER.length];
      const spec = CAR_SPECS[type];
      const color = spec.colors[Math.floor(hash(i * 17.3) * spec.colors.length) % spec.colors.length];
      const mesh = buildCarModel(type, color, mats, i);
      scene.add(mesh);

      // First 12 cars spawn near Park Street; remaining 20 spread across whole tile
      const edgeIdx = i < 12 ? (i * 2) % Math.min(36, sorted.length) : Math.floor(hash(i * 29.1) * sorted.length) % sorted.length;
      const edge = sorted[edgeIdx];
      const dist = hash(i * 9.7) * edge.len;
      const x = edge.ax + edge.ux * dist - edge.nx * edge.laneOffset;
      const z = edge.az + edge.uz * dist - edge.nz * edge.laneOffset;
      const yaw = Math.atan2(edge.ux, edge.uz);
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
      const maxSpeed = 6.0 + hash(i * 13.3) * 5.0;
      this.cars.push({ mesh, body, halfH: spec.halfH, halfL: spec.halfL, edge, dist, speed: maxSpeed, maxSpeed, x, z, yaw, seed: i * 1.73, suspBounce: 0, bodyPitch: 0, bodyRoll: 0 });
    }
  }

  public fixedUpdate(dt: number, playerX: number, playerZ: number): void {
    const roadY = CONFIG.map.roadY;
    for (let i = 0; i < this.cars.length; i += 1) {
      const c = this.cars[i];
      const e = c.edge;
      let targetSpeed = c.maxSpeed;

      // Brake smoothly for player/taxi ahead
      const dxp = playerX - c.x; const dzp = playerZ - c.z;
      const fDot = dxp * e.ux + dzp * e.uz;
      if (fDot > 0 && fDot < c.halfL + 8.5 && Math.abs(dxp * -e.uz + dzp * e.ux) < 2.3) targetSpeed = 0;

      // Brake smoothly for another AI car ahead
      for (let j = 0; j < this.cars.length; j += 1) {
        if (i === j) continue;
        const o = this.cars[j];
        const dx = o.x - c.x; const dz = o.z - c.z;
        const fd = dx * e.ux + dz * e.uz;
        if (fd > 0 && fd < c.halfL + o.halfL + 5.2 && Math.abs(dx * -e.uz + dz * e.ux) < 2.1) {
          targetSpeed = 0; break;
        }
      }

      const prevSpeed = c.speed;
      c.speed += (targetSpeed - c.speed) * (1 - Math.exp(-5.5 * dt));
      const accel = (c.speed - prevSpeed) / Math.max(dt, 0.001);
      c.dist += c.speed * dt;
      while (c.dist >= c.edge.len) {
        c.dist -= c.edge.len;
        c.seed += 1.618;
        c.edge = pickNextEdge(this.graph, c.edge, hash(c.seed * 31.7));
      }

      const ne = c.edge;
      const goalX = ne.ax + ne.ux * c.dist - ne.nx * ne.laneOffset;
      const goalZ = ne.az + ne.uz * c.dist - ne.nz * ne.laneOffset;
      const goalYaw = Math.atan2(ne.ux, ne.uz);

      // Smoothly blend position & heading across intersections
      const posBlend = 1 - Math.exp(-10 * dt);
      c.x += (goalX - c.x) * posBlend;
      c.z += (goalZ - c.z) * posBlend;
      let diff = goalYaw - c.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      c.yaw += diff * (1 - Math.exp(-8 * dt));

      // Lightweight dynamic suspension squat/dive, corner roll & subtle road ripple
      const tiltBlend = 1 - Math.exp(-9 * dt);
      c.bodyPitch += (THREE.MathUtils.clamp(-accel * 0.007, -0.04, 0.04) - c.bodyPitch) * tiltBlend;
      c.bodyRoll += (THREE.MathUtils.clamp(diff * c.speed * 0.008, -0.05, 0.05) - c.bodyRoll) * tiltBlend;
      c.suspBounce = Math.sin(c.dist * 1.15 + i * 2.3) * 0.014 * Math.min(1, c.speed / 6);

      this.quat.setFromAxisAngle(this.yAxis, c.yaw);
      c.body.setNextKinematicTranslation({ x: c.x, y: roadY + c.halfH, z: c.z });
      c.body.setNextKinematicRotation({ x: this.quat.x, y: this.quat.y, z: this.quat.z, w: this.quat.w });
    }
  }

  public syncRender(): void {
    const roadY = CONFIG.map.roadY;
    for (let i = 0; i < this.cars.length; i += 1) {
      const c = this.cars[i];
      c.mesh.position.set(c.x, roadY + c.suspBounce, c.z);
      c.mesh.rotation.order = 'YXZ';
      c.mesh.rotation.set(c.bodyPitch, c.yaw, c.bodyRoll);
    }
  }

  public dispose(): void {
    for (const c of this.cars) c.mesh.removeFromParent();
  }
}
