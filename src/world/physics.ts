import RAPIER from '@dimforge/rapier3d-compat';
import { CONFIG } from '../config';

export class PhysicsWorld {
  public readonly rapier: typeof RAPIER;
  public readonly world: RAPIER.World;
  private readonly ray: RAPIER.Ray;
  private readonly shapePos = { x: 0, y: 0, z: 0 };
  private readonly shapeRot = { x: 0, y: 0, z: 0, w: 1 };
  private readonly shapeVel = { x: 0, y: 0, z: 0 };
  private sphere: RAPIER.Ball | null = null;
  private sphereRadius = -1;

  private constructor(rapier: typeof RAPIER, world: RAPIER.World) {
    this.rapier = rapier;
    this.world = world;
    this.ray = new rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
  }

  public static async create(): Promise<PhysicsWorld> {
    await RAPIER.init();
    const world = new RAPIER.World({
      x: 0,
      y: CONFIG.physics.gravity,
      z: 0,
    });
    return new PhysicsWorld(RAPIER, world);
  }

  public createStaticBox(
    x: number,
    y: number,
    z: number,
    hx: number,
    hy: number,
    hz: number,
  ): RAPIER.Collider {
    const bodyDesc = this.rapier.RigidBodyDesc.fixed().setTranslation(x, y, z);
    const body = this.world.createRigidBody(bodyDesc);
    const colDesc = this.rapier.ColliderDesc.cuboid(hx, hy, hz).setFriction(0.8);
    return this.world.createCollider(colDesc, body);
  }

  public createStaticConvexHull(
    vertices: Float32Array,
    x: number,
    y: number,
    z: number,
  ): RAPIER.Collider {
    const bodyDesc = this.rapier.RigidBodyDesc.fixed().setTranslation(x, y, z);
    const body = this.world.createRigidBody(bodyDesc);
    const colDesc = this.rapier.ColliderDesc.convexHull(vertices);
    if (!colDesc) {
      throw new Error('Failed to build convex hull collider for ramp');
    }
    colDesc.setFriction(0.8);
    return this.world.createCollider(colDesc, body);
  }

  public castRayDistance(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxDistance: number,
    excludeCollider: RAPIER.Collider,
  ): number {
    this.ray.origin.x = ox;
    this.ray.origin.y = oy;
    this.ray.origin.z = oz;
    this.ray.dir.x = dx;
    this.ray.dir.y = dy;
    this.ray.dir.z = dz;

    const hit = this.world.castRay(
      this.ray,
      maxDistance,
      true,
      undefined,
      undefined,
      excludeCollider,
    );
    return hit ? hit.timeOfImpact : -1;
  }

  public castSphereDistance(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    radius: number,
    maxDistance: number,
    excludeCollider: RAPIER.Collider,
  ): number {
    if (!this.sphere || this.sphereRadius !== radius) {
      this.sphere = new this.rapier.Ball(radius);
      this.sphereRadius = radius;
    }
    this.shapePos.x = ox;
    this.shapePos.y = oy;
    this.shapePos.z = oz;
    this.shapeVel.x = dx;
    this.shapeVel.y = dy;
    this.shapeVel.z = dz;

    const hit = this.world.castShape(
      this.shapePos,
      this.shapeRot,
      this.shapeVel,
      this.sphere,
      0,
      maxDistance,
      true,
      undefined,
      undefined,
      excludeCollider,
      excludeCollider.parent() ?? undefined,
    );
    return hit ? hit.time_of_impact : -1;
  }

  public step(): void {
    this.world.step();
  }

  public dispose(): void {
    this.world.free();
  }
}
