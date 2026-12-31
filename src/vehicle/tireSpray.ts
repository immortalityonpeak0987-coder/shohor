import * as THREE from 'three';

interface SprayPuff {
  readonly mesh: THREE.Mesh;
  vx: number; vy: number; vz: number;
  life: number; maxLife: number;
}

const MAX_SPRAY = 28;

/** Pooled rear/front tire water-spray & road-mist particles kicked up while driving (zero allocs). */
export class TireSpray {
  private readonly group = new THREE.Group();
  private readonly pool: SprayPuff[] = [];
  private readonly geo = new THREE.SphereGeometry(0.11, 6, 5);
  private readonly mat = new THREE.MeshBasicMaterial({
    color: 0xe6d4bc, transparent: true, opacity: 0.26, depthWrite: false,
  });
  private accum = 0;
  private idx = 0;

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    for (let i = 0; i < MAX_SPRAY; i += 1) {
      const m = new THREE.Mesh(this.geo, this.mat);
      m.visible = false;
      this.group.add(m);
      this.pool.push({ mesh: m, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.65 });
    }
  }

  public update(
    dt: number, cx: number, cy: number, cz: number,
    quat: THREE.Quaternion, speedMs: number, isSliding: boolean,
  ): void {
    const absSpd = Math.abs(speedMs);
    if (absSpd > 3.2) {
      const rate = Math.min(28, (absSpd - 2.5) * (isSliding ? 2.4 : 1.15));
      this.accum += dt * rate;
      const rearDir = speedMs >= 0 ? -1 : 1;
      while (this.accum >= 1) {
        this.accum -= 1;
        const p = this.pool[this.idx % MAX_SPRAY];
        const side = (this.idx % 2 === 0 ? 1 : -1) * 0.78;
        this.idx += 1;
        p.life = 0.42 + (this.idx % 4) * 0.08;
        p.maxLife = p.life;
        // Spawn behind rear left/right tire in world space without allocating
        const lx = side; const ly = -0.22; const lz = rearDir * 1.48;
        const m = p.mesh;
        m.position.set(lx, ly, lz).applyQuaternion(quat);
        m.position.x += cx; m.position.y += cy; m.position.z += cz;
        const spread = (Math.sin(this.idx * 5.7) * 0.45);
        p.vx = spread; p.vy = 0.75 + (this.idx % 3) * 0.25 + (isSliding ? 0.4 : 0); p.vz = Math.cos(this.idx * 3.9) * 0.45;
        m.scale.setScalar(isSliding ? 1.15 : 0.7);
        m.visible = true;
      }
    }

    for (let i = 0; i < MAX_SPRAY; i += 1) {
      const p = this.pool[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.mesh.visible = false; continue; }
      const m = p.mesh;
      p.vy -= 1.4 * dt;
      m.position.x += p.vx * dt; m.position.y += p.vy * dt; m.position.z += p.vz * dt;
      const age = 1 - p.life / p.maxLife;
      m.scale.setScalar(0.65 + age * 1.85);
    }
  }
}
