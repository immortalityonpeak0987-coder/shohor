import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { InputManager, LookDelta } from '../core/input';
import type { Vec3State } from '../player/controller';
import type { PhysicsWorld } from '../world/physics';

export class ThirdPersonCamera {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly lookDelta: LookDelta = { dx: 0, dy: 0 };
  private yaw: number;
  private pitch: number;
  private targetDistance: number;
  private currentDistance: number;
  private currentRaise = 0;
  private currentOpacity = 1;
  private pivotX: number;
  private pivotY: number;
  private pivotZ: number;

  constructor(camera: THREE.PerspectiveCamera, initialTarget: Readonly<Vec3State>) {
    const c = CONFIG.camera;
    this.camera = camera;
    this.yaw = c.defaultYaw;
    this.pitch = c.defaultPitch;
    this.targetDistance = c.defaultDistance;
    this.currentDistance = c.defaultDistance;
    this.pivotX = initialTarget.x;
    this.pivotY = initialTarget.y + c.targetOffsetY;
    this.pivotZ = initialTarget.z;
  }

  public getYaw(): number {
    return this.yaw;
  }

  public update(
    frameDt: number,
    input: InputManager,
    target: Readonly<Vec3State>,
    physics: PhysicsWorld,
    playerCollider: RAPIER.Collider,
    setPlayerOpacity: (alpha: number) => void,
  ): void {
    const c = CONFIG.camera;

    input.consumeLookDelta(this.lookDelta);
    if (this.lookDelta.dx !== 0 || this.lookDelta.dy !== 0) {
      this.yaw -= this.lookDelta.dx * c.sensitivity;
      this.pitch += this.lookDelta.dy * c.sensitivity;
      if (this.pitch < c.minPitch) this.pitch = c.minPitch;
      if (this.pitch > c.maxPitch) this.pitch = c.maxPitch;
    }

    const wheel = input.consumeWheelDelta();
    if (wheel !== 0) {
      this.targetDistance += wheel * c.zoomStep;
      if (this.targetDistance < c.minDistance) this.targetDistance = c.minDistance;
      if (this.targetDistance > c.maxDistance) this.targetDistance = c.maxDistance;
    }

    const lerp = Math.min(1, c.followLerp * frameDt);
    const goalY = target.y + c.targetOffsetY;
    this.pivotX += (target.x - this.pivotX) * lerp;
    this.pivotY += (goalY - this.pivotY) * lerp;
    this.pivotZ += (target.z - this.pivotZ) * lerp;

    const cosP = Math.cos(this.pitch);
    const dirX = Math.sin(this.yaw) * cosP;
    const dirY = Math.sin(this.pitch);
    const dirZ = Math.cos(this.yaw) * cosP;

    const hitDist = physics.castSphereDistance(
      this.pivotX,
      this.pivotY,
      this.pivotZ,
      dirX,
      dirY,
      dirZ,
      c.collisionRadius,
      this.targetDistance,
      playerCollider,
    );

    const desiredDist = hitDist >= 0 ? Math.max(c.minCollisionDistance, hitDist) : this.targetDistance;
    const rate = desiredDist < this.currentDistance ? c.pullInSpeed : c.pullOutSpeed;
    const smooth = 1 - Math.exp(-rate * frameDt);
    this.currentDistance += (desiredDist - this.currentDistance) * smooth;

    const closeT =
      this.currentDistance < c.raiseStartDistance
        ? (c.raiseStartDistance - this.currentDistance) / c.raiseStartDistance
        : 0;
    const targetRaise = closeT * c.maxRaiseHeight;
    this.currentRaise += (targetRaise - this.currentRaise) * (1 - Math.exp(-c.raiseSpeed * frameDt));

    const targetOpacity = this.currentDistance < c.fadeDistance ? c.minPlayerOpacity : 1;
    const nextOpacity =
      this.currentOpacity + (targetOpacity - this.currentOpacity) * (1 - Math.exp(-c.opacitySpeed * frameDt));
    this.currentOpacity = nextOpacity < c.minPlayerOpacity ? c.minPlayerOpacity : nextOpacity;
    setPlayerOpacity(this.currentOpacity);

    const dist = this.currentDistance;
    this.camera.position.set(
      this.pivotX + dirX * dist,
      this.pivotY + dirY * dist + this.currentRaise,
      this.pivotZ + dirZ * dist,
    );
    this.camera.lookAt(this.pivotX, this.pivotY, this.pivotZ);
  }
}
