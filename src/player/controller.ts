import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { InputManager, MoveAxes } from '../core/input';
import type { PhysicsWorld } from '../world/physics';

export interface Vec3State {
  x: number;
  y: number;
  z: number;
}

export class PlayerController {
  public readonly mesh: THREE.Group;
  public readonly collider: RAPIER.Collider;

  private readonly bodyMat: THREE.MeshStandardMaterial;
  private readonly markerMat: THREE.MeshStandardMaterial;
  private readonly body: RAPIER.RigidBody;
  private readonly controller: RAPIER.KinematicCharacterController;
  private readonly inputAxes: MoveAxes = { x: 0, z: 0 };
  private readonly desiredMove = { x: 0, y: 0, z: 0 };
  private readonly nextPos = { x: 0, y: 0, z: 0 };

  private readonly prevPos: Vec3State;
  private readonly currPos: Vec3State;
  private readonly interpPos: Vec3State;
  private boundX: number;
  private boundZ: number;
  private velX = 0; private velY = 0; private velZ = 0;
  private prevYaw = 0; private currYaw = 0;
  private grounded = false; private speed = 0;

  constructor(scene: THREE.Scene, physics: PhysicsWorld) {
    const p = CONFIG.player;

    this.mesh = new THREE.Group();
    const visualR = p.radius - 0.008;
    const visorR = p.radius - 0.002;
    this.bodyMat = new THREE.MeshStandardMaterial({ color: p.bodyColor, roughness: 0.55, metalness: 0.05 });
    const bodyMesh = new THREE.Mesh(new THREE.CapsuleGeometry(visualR, p.halfHeight * 2, 8, 16), this.bodyMat);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    this.mesh.add(bodyMesh);

    // Curved visor strip facing -Z (theta=PI), strictly inside collider radius (0.348 < 0.35 m)
    this.markerMat = new THREE.MeshStandardMaterial({ color: p.markerColor, roughness: 0.4, metalness: 0.2 });
    const visorGeo = new THREE.CylinderGeometry(visorR, visorR, 0.12, 16, 1, true, Math.PI - 0.72, 1.44);
    const marker = new THREE.Mesh(visorGeo, this.markerMat);
    marker.position.set(0, p.halfHeight * 0.62, 0);
    this.mesh.add(marker);

    this.prevPos = { x: p.spawn.x, y: p.spawn.y, z: p.spawn.z };
    this.currPos = { x: p.spawn.x, y: p.spawn.y, z: p.spawn.z };
    this.interpPos = { x: p.spawn.x, y: p.spawn.y, z: p.spawn.z };
    this.boundX = CONFIG.world.halfSize - p.worldBoundMargin;
    this.boundZ = CONFIG.world.halfSize - p.worldBoundMargin;
    this.mesh.position.set(p.spawn.x, p.spawn.y, p.spawn.z);
    scene.add(this.mesh);

    const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(p.spawn.x, p.spawn.y, p.spawn.z);
    this.body = physics.world.createRigidBody(bodyDesc);
    this.collider = physics.world.createCollider(RAPIER.ColliderDesc.capsule(p.halfHeight, p.radius), this.body);

    const ctrl = physics.world.createCharacterController(p.skinOffset);
    ctrl.setMaxSlopeClimbAngle(THREE.MathUtils.degToRad(p.maxSlopeClimbDeg));
    ctrl.setMinSlopeSlideAngle(THREE.MathUtils.degToRad(p.minSlopeSlideDeg));
    ctrl.enableAutostep(p.autoStepMaxHeight, p.autoStepMinWidth, true);
    ctrl.enableSnapToGround(p.snapToGround);
    ctrl.setApplyImpulsesToDynamicBodies(false);
    this.controller = ctrl;
  }

  public getInterpolatedPosition(): Readonly<Vec3State> { return this.interpPos; }
  public getPosition(): Readonly<Vec3State> { return this.currPos; }
  public getSpeed(): number { return this.speed; }
  public isGrounded(): boolean { return this.grounded; }
  public setOpacity(alpha: number): void {
    const isTransparent = alpha < 0.999;
    if (this.bodyMat.transparent !== isTransparent) {
      this.bodyMat.transparent = isTransparent;
      this.markerMat.transparent = isTransparent;
      this.bodyMat.needsUpdate = true;
      this.markerMat.needsUpdate = true;
    }
    this.bodyMat.opacity = alpha; this.markerMat.opacity = alpha;
  }
  public setActive(active: boolean): void {
    this.mesh.visible = active; this.collider.setEnabled(active); this.body.setEnabled(active);
  }
  public setBounds(halfWidth: number, halfDepth: number): void {
    const m = CONFIG.player.worldBoundMargin;
    this.boundX = Math.max(10, halfWidth - m);
    this.boundZ = Math.max(10, halfDepth - m);
  }
  public teleport(x: number, y: number, z: number): void {
    this.prevPos.x = x; this.prevPos.y = y; this.prevPos.z = z;
    this.currPos.x = x; this.currPos.y = y; this.currPos.z = z;
    this.interpPos.x = x; this.interpPos.y = y; this.interpPos.z = z;
    this.velX = 0; this.velY = 0; this.velZ = 0; this.speed = 0;
    this.body.setTranslation({ x, y, z }, true);
    this.body.setNextKinematicTranslation({ x, y, z });
    this.mesh.position.set(x, y, z);
  }

  public fixedUpdate(dt: number, input: InputManager, cameraYaw: number): void {
    const p = CONFIG.player;
    this.prevPos.x = this.currPos.x; this.prevPos.y = this.currPos.y; this.prevPos.z = this.currPos.z;
    this.prevYaw = this.currYaw;
    input.getMoveAxes(this.inputAxes);
    const maxSpeed = input.isRunning() ? p.runSpeed : p.walkSpeed;
    // Camera-relative basis matching Three.js Y-up right-handed coordinates
    const sinY = Math.sin(cameraYaw); const cosY = Math.cos(cameraYaw);
    const targetVx = (cosY * this.inputAxes.x - sinY * this.inputAxes.z) * maxSpeed;
    const targetVz = (-sinY * this.inputAxes.x - cosY * this.inputAxes.z) * maxSpeed;
    const blend = Math.min(1, (this.grounded ? p.groundAccel : p.airAccel) * dt);
    this.velX += (targetVx - this.velX) * blend;
    this.velZ += (targetVz - this.velZ) * blend;

    const jumpPressed = input.consumeJump();
    if (jumpPressed && this.grounded) {
      this.velY = p.jumpSpeed;
      this.grounded = false;
      this.controller.disableSnapToGround();
    } else if (this.grounded && this.velY <= 0) {
      this.velY = p.groundedStickVel;
      this.controller.enableSnapToGround(p.snapToGround);
    } else {
      this.velY += CONFIG.physics.gravity * dt;
      if (this.velY > 0) {
        this.controller.disableSnapToGround();
      } else {
        this.controller.enableSnapToGround(p.snapToGround);
      }
    }

    this.desiredMove.x = this.velX * dt;
    this.desiredMove.y = this.velY * dt;
    this.desiredMove.z = this.velZ * dt;

    this.controller.computeColliderMovement(this.collider, this.desiredMove);
    const moved = this.controller.computedMovement();
    this.grounded = this.controller.computedGrounded();

    if (this.grounded && this.velY < 0) {
      this.velY = 0;
    }

    let nx = this.currPos.x + moved.x;
    let ny = this.currPos.y + moved.y;
    let nz = this.currPos.z + moved.z;
    if (nx < -this.boundX) nx = -this.boundX;
    if (nx > this.boundX) nx = this.boundX;
    if (nz < -this.boundZ) nz = -this.boundZ;
    if (nz > this.boundZ) nz = this.boundZ;
    if (ny < p.radius + p.halfHeight) { ny = p.radius + p.halfHeight; this.grounded = true; if (this.velY < 0) this.velY = 0; }
    this.nextPos.x = nx; this.nextPos.y = ny; this.nextPos.z = nz;
    this.body.setNextKinematicTranslation(this.nextPos);
    this.speed = Math.hypot(moved.x, moved.z) / dt;
    this.currPos.x = nx; this.currPos.y = ny; this.currPos.z = nz;

    if (this.inputAxes.x !== 0 || this.inputAxes.z !== 0) {
      const targetYaw = Math.atan2(-targetVx, -targetVz);
      const diff = normalizeAngle(targetYaw - this.currYaw);
      this.currYaw += diff * Math.min(1, p.turnSpeed * dt);
    }
  }

  public syncRender(alpha: number): void {
    const ix = this.prevPos.x + (this.currPos.x - this.prevPos.x) * alpha;
    const iy = this.prevPos.y + (this.currPos.y - this.prevPos.y) * alpha;
    const iz = this.prevPos.z + (this.currPos.z - this.prevPos.z) * alpha;
    this.interpPos.x = ix;
    this.interpPos.y = iy;
    this.interpPos.z = iz;
    this.mesh.position.set(ix, iy, iz);
    this.mesh.rotation.y = this.prevYaw + normalizeAngle(this.currYaw - this.prevYaw) * alpha;
  }
}

function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
