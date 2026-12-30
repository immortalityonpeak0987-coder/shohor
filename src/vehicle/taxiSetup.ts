import RAPIER from '@dimforge/rapier3d-compat';
import { CONFIG } from '../config';
import type { PhysicsWorld } from '../world/physics';

export interface TaxiRig {
  readonly body: RAPIER.RigidBody;
  readonly chassisCollider: RAPIER.Collider;
  readonly vehicle: RAPIER.DynamicRayCastVehicleController;
  readonly filterPredicate: (col: RAPIER.Collider) => boolean;
}

export function createTaxiRig(
  physics: PhysicsWorld,
  pos: { x: number; y: number; z: number },
  quat: { x: number; y: number; z: number; w: number },
): TaxiRig {
  const t = CONFIG.taxi;

  const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
    .setTranslation(pos.x, pos.y, pos.z)
    .setRotation(quat)
    .setLinearDamping(t.linearDamping)
    .setAngularDamping(t.angularDamping)
    .setCanSleep(false);
  const body = physics.world.createRigidBody(bodyDesc);

  const lowerDesc = RAPIER.ColliderDesc.cuboid(
    t.lowerHalfExtents.x,
    t.lowerHalfExtents.y,
    t.lowerHalfExtents.z,
  )
    .setTranslation(0, t.lowerOffsetY, 0)
    .setMass(t.lowerMass)
    .setFriction(0.6);
  const chassisCollider = physics.world.createCollider(lowerDesc, body);
  const lowerHandle = chassisCollider.handle;

  const cabinDesc = RAPIER.ColliderDesc.cuboid(
    t.cabinHalfExtents.x,
    t.cabinHalfExtents.y,
    t.cabinHalfExtents.z,
  )
    .setTranslation(0, t.cabinOffsetY, t.cabinOffsetZ)
    .setMass(t.cabinMass)
    .setFriction(0.4);
  const cabinHandle = physics.world.createCollider(cabinDesc, body).handle;

  const filterPredicate = (col: RAPIER.Collider): boolean =>
    col.handle !== lowerHandle && col.handle !== cabinHandle;

  const vehicle = physics.world.createVehicleController(body);
  vehicle.indexUpAxis = 1;
  vehicle.setIndexForwardAxis = 2;

  const wheelPositions: readonly [number, number][] = [
    [t.wheelTrackX, t.wheelFrontZ],
    [-t.wheelTrackX, t.wheelFrontZ],
    [t.wheelTrackX, t.wheelRearZ],
    [-t.wheelTrackX, t.wheelRearZ],
  ];

  for (let i = 0; i < 4; i += 1) {
    const [wx, wz] = wheelPositions[i];
    vehicle.addWheel(
      { x: wx, y: t.wheelAttachY, z: wz },
      { x: 0, y: -1, z: 0 },
      { x: -1, y: 0, z: 0 },
      t.suspensionRestLength,
      t.wheelRadius,
    );
    vehicle.setWheelMaxSuspensionTravel(i, t.maxSuspensionTravel);
    vehicle.setWheelSuspensionStiffness(i, t.suspensionStiffness);
    vehicle.setWheelSuspensionCompression(i, t.suspensionCompression);
    vehicle.setWheelSuspensionRelaxation(i, t.suspensionRelaxation);
    vehicle.setWheelMaxSuspensionForce(i, t.maxSuspensionForce);
    vehicle.setWheelFrictionSlip(i, t.frictionSlip);
    vehicle.setWheelSideFrictionStiffness(i, t.sideFrictionStiffness);
  }

  return { body, chassisCollider, vehicle, filterPredicate };
}
