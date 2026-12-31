import * as THREE from 'three';

export interface CrashableParts {
  readonly root: THREE.Group;
  readonly hood: THREE.Mesh;
  readonly boot: THREE.Mesh;
  readonly frontBumper: THREE.Group;
  readonly rearBumper: THREE.Group;
  readonly headLights: readonly THREE.Mesh[];
  readonly tailLights: readonly THREE.Mesh[];
  readonly mirrorLeft: THREE.Group;
  readonly mirrorRight: THREE.Group;
}

interface CrashParticle {
  readonly mesh: THREE.Mesh;
  vx: number; vy: number; vz: number;
  life: number; maxLife: number;
  isSmoke: boolean;
}

/** Pooled crash sparks, hood smoke, progressive panel crumple, bumper sag & light crack. */
export class CrashRig {
  public readonly fxGroup = new THREE.Group();
  private readonly parts: CrashableParts;
  private readonly pool: CrashParticle[] = [];
  private readonly sparkGeo = new THREE.BoxGeometry(0.05, 0.05, 0.22);
  private readonly smokeGeo = new THREE.SphereGeometry(0.18, 7, 6);
  private readonly sparkMat = new THREE.MeshBasicMaterial({ color: 0xffd26a });
  private readonly smokeMat = new THREE.MeshBasicMaterial({ color: 0x3b3d42, transparent: true, opacity: 0.42, depthWrite: false });
  private readonly baseHoodY: number; private readonly baseHoodRotX: number;
  private readonly baseBootY: number; private readonly baseBootRotX: number;
  private readonly headMats: THREE.MeshPhysicalMaterial[] = [];
  private damage = 0; private frontDmg = 0; private rearDmg = 0;
  private smokeAccum = 0; private sparkIdx = 0; private smokeIdx = 0;

  constructor(scene: THREE.Scene, parts: CrashableParts) {
    this.parts = parts;
    this.baseHoodY = parts.hood.position.y; this.baseHoodRotX = parts.hood.rotation.x;
    this.baseBootY = parts.boot.position.y; this.baseBootRotX = parts.boot.rotation.x;
    for (const h of parts.headLights) if (h.material instanceof THREE.MeshPhysicalMaterial) this.headMats.push(h.material);
    scene.add(this.fxGroup);

    // 18 pooled sparks + 14 pooled dark smoke puffs (zero runtime allocations!)
    for (let i = 0; i < 18; i += 1) {
      const m = new THREE.Mesh(this.sparkGeo, this.sparkMat); m.visible = false;
      this.fxGroup.add(m); this.pool.push({ mesh: m, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.35, isSmoke: false });
    }
    for (let i = 0; i < 14; i += 1) {
      const m = new THREE.Mesh(this.smokeGeo, this.smokeMat); m.visible = false;
      this.fxGroup.add(m); this.pool.push({ mesh: m, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1.4, isSmoke: true });
    }
  }

  public getDamage(): number { return this.damage; }

  /** Applies crash impact in taxi world/local coords; returns camera shake impulse [0..1]. */
  public triggerImpact(wx: number, wy: number, wz: number, localHitZ: number, deltaSpeed: number): number {
    if (deltaSpeed < 2.2) return 0;
    const sev = Math.min(1, (deltaSpeed - 1.8) / 14);
    this.damage = Math.min(1, this.damage + sev * 0.42);
    if (localHitZ >= 0) this.frontDmg = Math.min(1, this.frontDmg + sev * 0.55);
    else this.rearDmg = Math.min(1, this.rearDmg + sev * 0.55);

    // Progressive panel deformation: hood/boot pop ajar, bumpers bend & sag, mirrors fold
    const p = this.parts;
    p.hood.position.y = this.baseHoodY + this.frontDmg * 0.08;
    p.hood.rotation.x = this.baseHoodRotX - this.frontDmg * 0.24;
    p.frontBumper.position.z = -this.frontDmg * 0.14;
    p.frontBumper.position.y = -this.frontDmg * 0.07;
    p.frontBumper.rotation.z = this.frontDmg * 0.09;

    p.boot.position.y = this.baseBootY + this.rearDmg * 0.07;
    p.boot.rotation.x = this.baseBootRotX + this.rearDmg * 0.22;
    p.rearBumper.position.z = this.rearDmg * 0.12;
    p.rearBumper.position.y = -this.rearDmg * 0.06;
    p.rearBumper.rotation.z = -this.rearDmg * 0.08;

    p.mirrorLeft.rotation.y = this.damage * 0.55;
    p.mirrorRight.rotation.y = -this.damage * 0.55;
    for (const hm of this.headMats) hm.emissiveIntensity = Math.max(0.08, 0.95 * (1 - this.frontDmg * 0.85));

    // Burst pooled sparks right from impact point
    const count = Math.min(14, Math.max(4, Math.round(sev * 14)));
    for (let i = 0; i < count; i += 1) {
      const sp = this.pool[this.sparkIdx % 18]; this.sparkIdx += 1;
      sp.life = 0.28 + ((i * 37) % 10) * 0.025; sp.maxLife = sp.life;
      const a = (i / count) * Math.PI * 2 + deltaSpeed;
      const spd = 2.8 + sev * 5.2 + (i % 3) * 1.1;
      sp.vx = Math.cos(a) * spd; sp.vy = 2.2 + sev * 3.8 + (i % 4) * 0.5; sp.vz = Math.sin(a) * spd;
      sp.mesh.position.set(wx, wy + 0.35, wz);
      sp.mesh.rotation.set(0, -a, 0);
      sp.mesh.visible = true;
    }
    return sev;
  }

  public update(dt: number, hoodWorldX: number, hoodWorldY: number, hoodWorldZ: number): void {
    // Emit engine smoke wisps when front/overall damage > 0.35
    if (this.damage > 0.35 || this.frontDmg > 0.35) {
      this.smokeAccum += dt * (2.5 + this.damage * 6.5);
      while (this.smokeAccum >= 1) {
        this.smokeAccum -= 1;
        const sm = this.pool[18 + (this.smokeIdx % 14)]; this.smokeIdx += 1;
        sm.life = 1.25; sm.maxLife = 1.25;
        sm.vx = (Math.sin(this.smokeIdx * 7.3)) * 0.45;
        sm.vy = 1.35 + (this.smokeIdx % 3) * 0.25;
        sm.vz = (Math.cos(this.smokeIdx * 5.1)) * 0.45;
        sm.mesh.position.set(hoodWorldX, hoodWorldY + 0.3, hoodWorldZ);
        sm.mesh.scale.setScalar(0.55);
        sm.mesh.visible = true;
      }
    }

    for (let i = 0; i < this.pool.length; i += 1) {
      const pt = this.pool[i];
      if (pt.life <= 0) continue;
      pt.life -= dt;
      if (pt.life <= 0) { pt.mesh.visible = false; continue; }
      const m = pt.mesh;
      if (pt.isSmoke) {
        m.position.x += pt.vx * dt; m.position.y += pt.vy * dt; m.position.z += pt.vz * dt;
        const age = 1 - pt.life / pt.maxLife;
        m.scale.setScalar(0.55 + age * 2.1);
      } else {
        pt.vy -= 14 * dt;
        m.position.x += pt.vx * dt; m.position.y += pt.vy * dt; m.position.z += pt.vz * dt;
      }
    }
  }

  public repair(): void {
    this.damage = 0; this.frontDmg = 0; this.rearDmg = 0; this.smokeAccum = 0;
    const p = this.parts;
    p.hood.position.y = this.baseHoodY; p.hood.rotation.x = this.baseHoodRotX;
    p.boot.position.y = this.baseBootY; p.boot.rotation.x = this.baseBootRotX;
    p.frontBumper.position.set(0, 0, 0); p.frontBumper.rotation.set(0, 0, 0);
    p.rearBumper.position.set(0, 0, 0); p.rearBumper.rotation.set(0, 0, 0);
    p.mirrorLeft.rotation.set(0, 0, 0); p.mirrorRight.rotation.set(0, 0, 0);
    for (const hm of this.headMats) hm.emissiveIntensity = 0.95;
    for (const pt of this.pool) { pt.life = 0; pt.mesh.visible = false; }
  }
}
