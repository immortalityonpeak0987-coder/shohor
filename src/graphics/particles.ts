import * as THREE from 'three';

export type ParticleMode = 'ambient' | 'rain' | 'debris' | 'off';

const MAX_PARTICLES = 1600;
const BOX_XZ = 58;
const BOX_HALF_XZ = BOX_XZ * 0.5;
const BOX_Y = 22;

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export class ParticleSystem {
  public readonly points: THREE.Points;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.PointsMaterial;
  private readonly spriteTex: THREE.CanvasTexture;
  private readonly positions: Float32Array;
  private readonly speeds: Float32Array;
  private activeCount: number;
  private mode: ParticleMode = 'ambient';
  private windX = 0.6;
  private windZ = 0.25;

  constructor(scene: THREE.Scene, initialCount: number) {
    this.positions = new Float32Array(MAX_PARTICLES * 3);
    this.speeds = new Float32Array(MAX_PARTICLES);
    this.activeCount = Math.min(MAX_PARTICLES, Math.max(0, initialCount));

    for (let i = 0; i < MAX_PARTICLES; i += 1) {
      this.positions[i * 3] = (hash(i * 3.1) - 0.5) * BOX_XZ;
      this.positions[i * 3 + 1] = hash(i * 5.7) * BOX_Y;
      this.positions[i * 3 + 2] = (hash(i * 7.3) - 0.5) * BOX_XZ;
      this.speeds[i] = 0.65 + hash(i * 11.9) * 0.7;
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setDrawRange(0, this.activeCount);

    const sCanvas = document.createElement('canvas');
    sCanvas.width = 32;
    sCanvas.height = 32;
    const sCtx = sCanvas.getContext('2d');
    if (sCtx) {
      const grad = sCtx.createRadialGradient(16, 16, 1, 16, 16, 15);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.5, 'rgba(255,255,255,0.45)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      sCtx.fillStyle = grad;
      sCtx.fillRect(0, 0, 32, 32);
    }
    this.spriteTex = new THREE.CanvasTexture(sCanvas);

    this.material = new THREE.PointsMaterial({
      color: 0xfff0d4,
      map: this.spriteTex,
      size: 0.16,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      sizeAttenuation: true,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.setMode('ambient');
  }

  public setCount(count: number): void {
    this.activeCount = Math.min(MAX_PARTICLES, Math.max(0, count));
    this.geometry.setDrawRange(0, this.activeCount);
  }

  public setMode(mode: ParticleMode): void {
    this.mode = mode;
    this.points.visible = mode !== 'off';
    if (mode === 'rain') {
      this.material.color.setHex(0xd8e2ec);
      this.material.size = 0.14;
      this.material.opacity = 0.56;
      this.windX = 1.8;
      this.windZ = 0.9;
    } else if (mode === 'debris') {
      this.material.color.setHex(0xc99c6b);
      this.material.size = 0.18;
      this.material.opacity = 0.36;
      this.windX = 2.6;
      this.windZ = 1.0;
    } else {
      // Warm golden-hour sunlit floating motes (no white snow look)
      this.material.color.setHex(0xffd088);
      this.material.size = 0.14;
      this.material.opacity = 0.24;
      this.windX = 0.55;
      this.windZ = 0.22;
    }
  }

  public update(dt: number, cx: number, cz: number): void {
    const pos = this.positions;
    const count = this.activeCount;
    const fallY = this.mode === 'rain' ? -18 : this.mode === 'debris' ? -0.6 : -0.18;
    const wx = this.windX;
    const wz = this.windZ;

    for (let i = 0; i < count; i += 1) {
      const idx = i * 3;
      const sp = this.speeds[i];
      let x = pos[idx] + wx * sp * dt;
      let y = pos[idx + 1] + fallY * sp * dt;
      let z = pos[idx + 2] + wz * sp * dt;

      if (x - cx > BOX_HALF_XZ) x -= BOX_XZ;
      else if (x - cx < -BOX_HALF_XZ) x += BOX_XZ;
      if (z - cz > BOX_HALF_XZ) z -= BOX_XZ;
      else if (z - cz < -BOX_HALF_XZ) z += BOX_XZ;
      if (y < 0.2) y += this.mode === 'debris' ? 4.5 : BOX_Y;
      else if (y > BOX_Y) y = 0.4;

      pos[idx] = x;
      pos[idx + 1] = y;
      pos[idx + 2] = z;
    }
    (this.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  public dispose(): void {
    this.points.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
    this.spriteTex.dispose();
  }
}
