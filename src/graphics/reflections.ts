import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import type { GraphicsSettings } from './settings';

interface PuddleEntry {
  readonly mesh: Reflector;
  readonly x: number;
  readonly z: number;
}

export class PlanarReflections {
  private readonly puddles: PuddleEntry[] = [];
  private readonly savedVis: boolean[] = [];
  private readonly geometries: THREE.BufferGeometry[] = [];
  private enabled: boolean;
  private readonly maxDistSq = 65 * 65;

  constructor(
    scene: THREE.Scene,
    spawnX: number,
    spawnZ: number,
    spawnYaw: number,
    settings: GraphicsSettings,
  ) {
    this.enabled = settings.enableReflections;
    const fx = Math.sin(spawnYaw);
    const fz = Math.cos(spawnYaw);
    const rx = fz;
    const rz = -fx;

    // 3 curated wet-road puddle patches along Park Street ahead of spawn
    const defs = [
      { fwd: 9, side: -1.8, sx: 2.3, sz: 4.2, rot: 0.15 },
      { fwd: 27, side: 1.6, sx: 2.6, sz: 4.8, rot: -0.22 },
      { fwd: 49, side: -1.2, sx: 2.4, sz: 4.4, rot: 0.1 },
    ];

    for (const d of defs) {
      const geo = new THREE.CircleGeometry(1, 20);
      geo.scale(d.sx, d.sz, 1);
      this.geometries.push(geo);

      const x = spawnX + fx * d.fwd + rx * d.side;
      const z = spawnZ + fz * d.fwd + rz * d.side;
      const reflector = new Reflector(geo, {
        clipBias: 0.004,
        textureWidth: settings.reflectionSize,
        textureHeight: settings.reflectionSize,
        color: 0x74828f,
        multisample: 0,
      });
      reflector.rotation.x = -Math.PI / 2;
      reflector.rotation.z = -spawnYaw + d.rot;
      reflector.position.set(x, 0.039, z);
      reflector.visible = this.enabled;

      // Prevent recursive reflector-into-reflector renders
      const origBefore = reflector.onBeforeRender;
      reflector.onBeforeRender = (renderer, scn, cam, g, mat, grp) => {
        for (let i = 0; i < this.puddles.length; i += 1) {
          this.savedVis[i] = this.puddles[i].mesh.visible;
          if (this.puddles[i].mesh !== reflector) this.puddles[i].mesh.visible = false;
        }
        origBefore.call(reflector, renderer, scn, cam, g, mat, grp);
        for (let i = 0; i < this.puddles.length; i += 1) {
          this.puddles[i].mesh.visible = this.savedVis[i];
        }
      };

      scene.add(reflector);
      this.puddles.push({ mesh: reflector, x, z });
    }
  }

  public applySettings(settings: GraphicsSettings): void {
    this.enabled = settings.enableReflections;
    for (let i = 0; i < this.puddles.length; i += 1) {
      const p = this.puddles[i];
      p.mesh.visible = this.enabled;
      const rt = p.mesh.getRenderTarget();
      if (rt.width !== settings.reflectionSize || rt.height !== settings.reflectionSize) {
        rt.setSize(settings.reflectionSize, settings.reflectionSize);
      }
    }
  }

  public update(camX: number, camZ: number): void {
    if (!this.enabled) {
      for (let i = 0; i < this.puddles.length; i += 1) this.puddles[i].mesh.visible = false;
      return;
    }
    for (let i = 0; i < this.puddles.length; i += 1) {
      const p = this.puddles[i];
      const dx = p.x - camX;
      const dz = p.z - camZ;
      p.mesh.visible = dx * dx + dz * dz <= this.maxDistSq;
    }
  }

  public dispose(): void {
    for (let i = 0; i < this.puddles.length; i += 1) {
      this.puddles[i].mesh.removeFromParent();
      this.puddles[i].mesh.dispose();
    }
    for (let i = 0; i < this.geometries.length; i += 1) {
      this.geometries[i].dispose();
    }
  }
}
