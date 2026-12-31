import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { InputManager } from '../core/input';
import type { MaterialLibrary } from '../graphics/materials';
import type { Vec3State } from '../player/controller';
import type { PhysicsWorld } from '../world/physics';
import { CrashRig } from './crashRig';
import { updateSuspensionRig } from './suspensionRig';
import { createTaxiMesh, type TaxiVisual } from './taxiMesh';
import { TireSpray } from './tireSpray';
import { createTaxiRig } from './taxiSetup';

const KMH_TO_MS = 1 / 3.6;
const MS_TO_KMH = 3.6;

export class Taxi {
  public readonly mesh: THREE.Group;
  public readonly chassisCollider: RAPIER.Collider;

  private readonly visual: TaxiVisual;
  private readonly crash: CrashRig;
  private readonly spray: TireSpray;
  private readonly body: RAPIER.RigidBody;
  private readonly vehicle: RAPIER.DynamicRayCastVehicleController;
  private readonly filterPredicate: (col: RAPIER.Collider) => boolean;

  private readonly prevPos: Vec3State; private readonly currPos: Vec3State; private readonly interpPos: Vec3State;
  private readonly prevQuat = new THREE.Quaternion(); private readonly currQuat = new THREE.Quaternion();
  private readonly interpQuat = new THREE.Quaternion(); private readonly fwd = new THREE.Vector3();
  private readonly right = new THREE.Vector3(); private readonly up = new THREE.Vector3();
  private readonly resetQuat = new THREE.Quaternion(); private readonly resetAxis = new THREE.Vector3(0, 1, 0);
  private steerAngle = 0; private speedMs = 0; private prevSpeedMs = 0;
  private prevVx = 0; private prevVz = 0; private bodyPitch = 0; private bodyRoll = 0; private pendingShake = 0;
  private readonly hoodPt = new THREE.Vector3();

  constructor(
    scene: THREE.Scene,
    physics: PhysicsWorld,
    mats: MaterialLibrary,
    spawn?: { x: number; y: number; z: number; yaw: number },
  ) {
    const s = spawn ?? CONFIG.taxi.spawn;
    this.visual = createTaxiMesh(mats);
    this.mesh = this.visual.root;
    this.crash = new CrashRig(scene, this.visual.crashParts);
    this.spray = new TireSpray(scene);
    scene.add(this.mesh);

    this.prevPos = { x: s.x, y: s.y, z: s.z };
    this.currPos = { x: s.x, y: s.y, z: s.z };
    this.interpPos = { x: s.x, y: s.y, z: s.z };
    this.currQuat.setFromAxisAngle(this.resetAxis, s.yaw);
    this.prevQuat.copy(this.currQuat);

    const rig = createTaxiRig(physics, this.currPos, this.currQuat);
    this.body = rig.body;
    this.chassisCollider = rig.chassisCollider;
    this.vehicle = rig.vehicle;
    this.filterPredicate = rig.filterPredicate;
  }

  public getInterpolatedPosition(): Readonly<Vec3State> { return this.interpPos; }
  public getSteerAngle(): number { return this.steerAngle; }
  public getDriverSeat(): THREE.Group { return this.visual.driverSeat; }
  public getCrashDamage(): number { return this.crash.getDamage(); }
  public consumeCrashShake(): number { const s = this.pendingShake; this.pendingShake = 0; return s; }
  public getSpeedKmh(): number { const kmh = Math.abs(this.speedMs) * MS_TO_KMH; return kmh < 0.8 ? 0 : kmh; }
  public getForwardYaw(): number { this.fwd.set(0, 0, 1).applyQuaternion(this.interpQuat); return Math.atan2(-this.fwd.x, -this.fwd.z); }

  public canEnter(playerPos: Readonly<Vec3State>): boolean {
    const dx = playerPos.x - this.currPos.x; const dy = playerPos.y - this.currPos.y; const dz = playerPos.z - this.currPos.z;
    return dx * dx + dy * dy + dz * dz <= CONFIG.taxi.enterDistance * CONFIG.taxi.enterDistance;
  }
  public canExit(): boolean { return this.getSpeedKmh() < CONFIG.taxi.exitMaxSpeedKmh; }

  public computeExitPosition(out: Vec3State, physics: PhysicsWorld): void {
    const t = CONFIG.taxi;
    this.right.set(-1, 0, 0).applyQuaternion(this.currQuat).normalize();
    const ox = this.currPos.x;
    const oy = this.currPos.y + 0.35;
    const oz = this.currPos.z;
    const pRadius = CONFIG.player.radius;

    // Exclude taxi body (lower + cabin colliders share parent rigidBody)
    const rightHit = physics.castSphereDistance(ox, oy, oz, this.right.x, 0, this.right.z, pRadius, t.exitSideOffset, this.chassisCollider);
    if (rightHit < 0) {
      out.x = ox + this.right.x * t.exitSideOffset; out.y = Math.max(CONFIG.player.radius + CONFIG.player.halfHeight, oy); out.z = oz + this.right.z * t.exitSideOffset; return;
    }
    const leftHit = physics.castSphereDistance(ox, oy, oz, -this.right.x, 0, -this.right.z, pRadius, t.exitSideOffset, this.chassisCollider);
    if (leftHit < 0) {
      out.x = ox - this.right.x * t.exitSideOffset; out.y = Math.max(CONFIG.player.radius + CONFIG.player.halfHeight, oy); out.z = oz - this.right.z * t.exitSideOffset; return;
    }
    out.x = ox; out.y = this.currPos.y + 1.95; out.z = oz;
  }

  public fixedUpdate(dt: number, input: InputManager, active: boolean): void {
    const t = CONFIG.taxi;
    this.prevPos.x = this.currPos.x; this.prevPos.y = this.currPos.y; this.prevPos.z = this.currPos.z; this.prevQuat.copy(this.currQuat);

    const maxSpeed = t.maxSpeedKmh * KMH_TO_MS; const maxReverse = t.maxReverseKmh * KMH_TO_MS;
    const forwardSpeed = this.vehicle.currentVehicleSpeed();
    const accel = (forwardSpeed - this.prevSpeedMs) / Math.max(dt, 0.001);
    this.prevSpeedMs = forwardSpeed; this.speedMs = forwardSpeed;
    const lv = this.body.linvel();
    const dvx = lv.x - this.prevVx; const dvz = lv.z - this.prevVz;
    const dv = Math.hypot(dvx, dvz);
    this.prevVx = lv.x; this.prevVz = lv.z;
    if (dv > 2.4) {
      this.fwd.set(0, 0, 1).applyQuaternion(this.currQuat);
      const sideSign = dvx * this.fwd.x + dvz * this.fwd.z <= 0 ? 1 : -1;
      this.hoodPt.set(0, 0.3, sideSign * 1.9).applyQuaternion(this.currQuat).add(this.currPos);
      this.pendingShake = Math.max(this.pendingShake, this.crash.triggerImpact(this.hoodPt.x, this.hoodPt.y, this.hoodPt.z, sideSign, dv));
    }
    const targetPitch = THREE.MathUtils.clamp(-accel * 0.009, -0.055, 0.055);
    const targetRoll = THREE.MathUtils.clamp(forwardSpeed * this.steerAngle * 0.012, -0.065, 0.065);
    const tiltBlend = 1 - Math.exp(-10 * dt);
    this.bodyPitch += (targetPitch - this.bodyPitch) * tiltBlend;
    this.bodyRoll += (targetRoll - this.bodyRoll) * tiltBlend;

    let throttle = 0; let brake = 0; let handbrake = 0; let targetSteer = 0;

    if (active) {
      if (input.consumeReset()) this.tryReset();
      const accelHeld = input.isKeyHeld('KeyW') || input.isKeyHeld('ArrowUp');
      const brakeHeld = input.isKeyHeld('KeyS') || input.isKeyHeld('ArrowDown');
    const leftHeld = input.isKeyHeld('KeyA') || input.isKeyHeld('ArrowLeft'); const rightHeld = input.isKeyHeld('KeyD') || input.isKeyHeld('ArrowRight');
      const handbrakeHeld = input.isKeyHeld('Space');

      if (accelHeld) {
        if (forwardSpeed < -0.5) brake = t.brakeForce;
        else if (forwardSpeed < maxSpeed) throttle = t.engineForce * (1 - 0.45 * Math.max(0, forwardSpeed / maxSpeed));
      } else if (brakeHeld) {
        if (forwardSpeed > 0.5) brake = t.brakeForce;
        else if (forwardSpeed > -maxReverse) throttle = -t.reverseForce;
      }
      if (handbrakeHeld) { handbrake = t.handbrakeForce; throttle = 0; }
      const speedRatio = Math.min(1, Math.abs(forwardSpeed) / maxSpeed);
      const maxSteer = t.maxSteerLowRad + (t.maxSteerHighRad - t.maxSteerLowRad) * speedRatio;
      if (leftHeld) targetSteer += maxSteer;
      if (rightHeld) targetSteer -= maxSteer;
    } else {
      brake = t.brakeForce * 0.45;
    }

    this.steerAngle += (targetSteer - this.steerAngle) * Math.min(1, t.steerSpeed * dt);
    this.vehicle.setWheelSteering(0, this.steerAngle);
    this.vehicle.setWheelSteering(1, this.steerAngle);
    this.vehicle.setWheelEngineForce(0, throttle * 0.4);
    this.vehicle.setWheelEngineForce(1, throttle * 0.4);
    this.vehicle.setWheelEngineForce(2, throttle * 0.6);
    this.vehicle.setWheelEngineForce(3, throttle * 0.6);
    this.vehicle.setWheelBrake(0, brake); this.vehicle.setWheelBrake(1, brake);
    this.vehicle.setWheelBrake(2, brake + handbrake); this.vehicle.setWheelBrake(3, brake + handbrake);

    this.vehicle.updateVehicle(dt, undefined, undefined, this.filterPredicate);
    const p = this.body.translation(); const r = this.body.rotation();
    this.currPos.x = p.x; this.currPos.y = p.y; this.currPos.z = p.z;
    this.currQuat.set(r.x, r.y, r.z, r.w);
    this.hoodPt.set(0, 0.48, 1.35).applyQuaternion(this.currQuat).add(this.currPos);
    this.crash.update(dt, this.hoodPt.x, this.hoodPt.y, this.hoodPt.z);
    this.spray.update(dt, this.currPos.x, this.currPos.y, this.currPos.z, this.currQuat, forwardSpeed, active && input.isKeyHeld('Space'));
  }

  public syncRender(alpha: number): void {
    const ix = this.prevPos.x + (this.currPos.x - this.prevPos.x) * alpha;
    const iy = this.prevPos.y + (this.currPos.y - this.prevPos.y) * alpha;
    const iz = this.prevPos.z + (this.currPos.z - this.prevPos.z) * alpha;
    this.interpPos.x = ix; this.interpPos.y = iy; this.interpPos.z = iz;
    this.interpQuat.copy(this.prevQuat).slerp(this.currQuat, alpha);
    this.mesh.position.set(ix, iy, iz);
    this.mesh.quaternion.copy(this.interpQuat);

    for (let i = 0; i < 4; i += 1) {
      const len = this.vehicle.wheelSuspensionLength(i) ?? CONFIG.taxi.suspensionRestLength;
      const steer = this.vehicle.wheelSteering(i) ?? 0;
      const wv = this.visual.wheels[i];
      wv.pivot.position.y = CONFIG.taxi.wheelAttachY - len;
      wv.pivot.rotation.y = steer;
      wv.spin.rotation.x = this.vehicle.wheelRotation(i) ?? 0;
      updateSuspensionRig(this.visual.suspension, i, len, steer);
    }
    this.visual.suspension.bodyTilt.rotation.set(this.bodyPitch, 0, this.bodyRoll);
    this.visual.steeringWheel.rotation.z = -this.steerAngle * 2.4;
  }

  private tryReset(): void {
    if (this.crash.getDamage() > 0.1) this.crash.repair();
    this.up.set(0, 1, 0).applyQuaternion(this.currQuat);
    if (this.up.y > CONFIG.taxi.resetUpThreshold) return;
    this.fwd.set(0, 0, 1).applyQuaternion(this.currQuat);
    this.resetQuat.setFromAxisAngle(this.resetAxis, Math.atan2(this.fwd.x, this.fwd.z));
    this.body.setTranslation({ x: this.currPos.x, y: this.currPos.y + CONFIG.taxi.resetLiftY, z: this.currPos.z }, true);
    this.body.setRotation({ x: this.resetQuat.x, y: this.resetQuat.y, z: this.resetQuat.z, w: this.resetQuat.w }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true); this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.currQuat.copy(this.resetQuat); this.prevQuat.copy(this.resetQuat);
  }
}
