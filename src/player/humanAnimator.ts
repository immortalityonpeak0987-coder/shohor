import type { HumanRig } from './humanModel';

export class HumanAnimator {
  private readonly rig: HumanRig;
  private phase = 0;
  private breathPhase = 0;
  private landTimer = 0;
  private wasGrounded = true;
  private moveBlend = 0;
  private runBlend = 0;
  private airBlend = 0;
  private smoothTurn = 0;

  constructor(rig: HumanRig) {
    this.rig = rig;
  }

  public update(dt: number, speed: number, grounded: boolean, turnRate: number): void {
    const r = this.rig;
    if (grounded && !this.wasGrounded) this.landTimer = 0.22;
    this.wasGrounded = grounded;
    if (this.landTimer > 0) this.landTimer = Math.max(0, this.landTimer - dt);

    const targetMove = Math.min(1, speed / 2.0);
    const targetRun = Math.max(0, Math.min(1, (speed - 2.2) / 3.8));
    const targetAir = grounded ? 0 : 1;
    const smooth = 1 - Math.exp(-12 * dt);

    this.moveBlend += (targetMove - this.moveBlend) * smooth;
    this.runBlend += (targetRun - this.runBlend) * smooth;
    this.airBlend += (targetAir - this.airBlend) * smooth;
    this.smoothTurn += (turnRate - this.smoothTurn) * (1 - Math.exp(-8 * dt));

    const freq = 6.2 + this.runBlend * 4.4;
    this.phase += dt * freq * Math.max(0.25, this.moveBlend);
    this.breathPhase += dt * 1.9;

    const s = Math.sin(this.phase);
    const c = Math.cos(this.phase);
    const stride = (0.5 + this.runBlend * 0.42) * this.moveBlend;
    const armSwing = (0.42 + this.runBlend * 0.55) * this.moveBlend;
    const landDip = this.landTimer > 0 ? Math.sin((this.landTimer / 0.22) * Math.PI) * 0.08 : 0;
    const bob = Math.abs(c) * (0.025 + this.runBlend * 0.05) * this.moveBlend;
    const breath = Math.sin(this.breathPhase) * 0.014 * (1 - this.moveBlend * 0.6);

    // Hips height & sway (feet sit flush at -0.90 in idle)
    r.hips.position.y = -0.02 + bob - landDip;
    r.hips.rotation.y = -s * 0.1 * this.moveBlend;
    r.hips.rotation.z = -Math.max(-0.18, Math.min(0.18, this.smoothTurn * 0.04));

    // Spine lean + counter-twist + breathing
    r.spine.rotation.x = -(0.06 + this.runBlend * 0.22) * this.moveBlend + breath - landDip * 1.2;
    r.spine.rotation.y = s * 0.14 * this.moveBlend;
    r.head.rotation.x = (0.04 + this.runBlend * 0.14) * this.moveBlend - breath * 0.5;
    r.head.rotation.y = Math.sin(this.breathPhase * 0.5) * 0.08 * (1 - this.moveBlend);

    // Legs (walk/run blended into jump tuck)
    const lSwing = s * stride;
    const rSwing = -s * stride;
    const lKnee = Math.max(0, -c) * (0.55 + this.runBlend * 0.65) * this.moveBlend + landDip * 3.5;
    const rKnee = Math.max(0, c) * (0.55 + this.runBlend * 0.65) * this.moveBlend + landDip * 3.5;

    const airLegL = 0.55 * this.airBlend;
    const airLegR = -0.25 * this.airBlend;
    const airKneeL = -0.85 * this.airBlend;
    const airKneeR = -0.45 * this.airBlend;

    r.leftLeg.upper.rotation.x = lSwing * (1 - this.airBlend) + airLegL;
    r.rightLeg.upper.rotation.x = rSwing * (1 - this.airBlend) + airLegR;
    r.leftLeg.lower.rotation.x = -lKnee * (1 - this.airBlend) + airKneeL;
    r.rightLeg.lower.rotation.x = -rKnee * (1 - this.airBlend) + airKneeR;
    r.leftLeg.end.rotation.x = lKnee * 0.35 * (1 - this.airBlend);
    r.rightLeg.end.rotation.x = rKnee * 0.35 * (1 - this.airBlend);

    // Arms (natural swing + bent elbow during run + slight raise in air)
    const elbowBase = 0.16 + this.runBlend * 1.15;
    const lArmX = -s * armSwing + 0.04;
    const rArmX = s * armSwing + 0.04;
    r.leftArm.upper.rotation.x = lArmX * (1 - this.airBlend) + 0.45 * this.airBlend;
    r.rightArm.upper.rotation.x = rArmX * (1 - this.airBlend) + 0.45 * this.airBlend;
    r.leftArm.upper.rotation.z = 0.08 + 0.22 * this.airBlend;
    r.rightArm.upper.rotation.z = -(0.08 + 0.22 * this.airBlend);
    r.leftArm.lower.rotation.x = elbowBase + Math.max(0, -s) * 0.25 * this.moveBlend;
    r.rightArm.lower.rotation.x = elbowBase + Math.max(0, s) * 0.25 * this.moveBlend;
  }

  public applySeatedDrive(steerAngle: number): void {
    const r = this.rig;
    // Taxi faces +Z while human faces -Z, seated low enough that head clears roof cleanly
    r.root.rotation.y = Math.PI;
    r.root.scale.setScalar(0.86);
    r.hips.position.y = -0.09;
    r.hips.rotation.set(0, 0, 0);
    r.spine.rotation.set(0.14, 0, 0);
    r.head.rotation.set(-0.08, -steerAngle * 0.22, 0);

    // Thighs forward toward pedals, knees bent cleanly
    r.leftLeg.upper.rotation.set(1.38, 0, 0);
    r.rightLeg.upper.rotation.set(1.38, 0, 0);
    r.leftLeg.lower.rotation.set(-1.35, 0, 0);
    r.rightLeg.lower.rotation.set(-1.35, 0, 0);
    r.leftLeg.end.rotation.set(-0.15, 0, 0);
    r.rightLeg.end.rotation.set(-0.15, 0, 0);

    // Hands gripping steering wheel rim with live steering follow
    r.leftArm.upper.rotation.set(1.05 + steerAngle * 0.25, 0, 0.16);
    r.rightArm.upper.rotation.set(1.05 - steerAngle * 0.25, 0, -0.16);
    r.leftArm.lower.rotation.set(0.65, 0, 0);
    r.rightArm.lower.rotation.set(0.65, 0, 0);
  }
}
