import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { createPuddleShapeMaskTexture } from './puddleMask';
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
  private readonly masks: THREE.Texture[] = [];
  private enabled: boolean;
  private readonly maxDistSq = 70 * 70;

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

    // 2 organic masked rainwater puddles along Park Street ahead of spawn
    const defs = [
      { fwd: 9.5, side: -1.6, sx: 6.2, sz: 10.5, rot: 0.18 },
      { fwd: 27, side: 1.4, sx: 5.8, sz: 9.8, rot: -0.22 },
    ];

    for (let idx = 0; idx < defs.length; idx += 1) {
      const d = defs[idx];
      const geo = new THREE.PlaneGeometry(d.sx, d.sz);
      this.geometries.push(geo);

      const x = spawnX + fx * d.fwd + rx * d.side;
      const z = spawnZ + fz * d.fwd + rz * d.side;
      const mask = createPuddleShapeMaskTexture(128, idx + 1);
      this.masks.push(mask);

      const reflector = new Reflector(geo, {
        clipBias: 0.004,
        textureWidth: settings.reflectionSize,
        textureHeight: settings.reflectionSize,
        color: 0xb8b2aa,
        multisample: 0,
      });

      // Soft organic puddle shoreline mask on the planar Reflector shader
      const mat = reflector.material as THREE.ShaderMaterial;
      mat.transparent = true;
      mat.depthWrite = false;
      mat.polygonOffset = true;
      mat.polygonOffsetFactor = -3;
      mat.polygonOffsetUnits = -3;
      mat.uniforms.uPuddleMask = { value: mask };
      mat.vertexShader = /* glsl */ `
        uniform mat4 textureMatrix;
        varying vec4 vUvRefl;
        varying vec2 vMaskUv;
        void main() {
          vMaskUv = uv;
          vUvRefl = textureMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `;
      mat.fragmentShader = /* glsl */ `
        uniform vec3 color;
        uniform sampler2D tDiffuse;
        uniform sampler2D uPuddleMask;
        varying vec4 vUvRefl;
        varying vec2 vMaskUv;
        void main() {
          float mask = texture2D(uPuddleMask, vMaskUv).r;
          if (mask < 0.02) discard;
          vec4 base = texture2DProj(tDiffuse, vUvRefl);
          vec3 col = mix(base.rgb * color, base.rgb * 1.08, 0.35);
          gl_FragColor = vec4(col, mask * 0.72);
        }
      `;
      mat.needsUpdate = true;

      reflector.rotation.x = -Math.PI / 2;
      reflector.rotation.z = -spawnYaw + d.rot;
      reflector.position.set(x, 0.072, z);
      reflector.renderOrder = 1;
      reflector.visible = this.enabled;

      const origBefore = reflector.onBeforeRender;
      reflector.onBeforeRender = (renderer, scn, cam, g, m, grp) => {
        for (let i = 0; i < this.puddles.length; i += 1) {
          this.savedVis[i] = this.puddles[i].mesh.visible;
          if (this.puddles[i].mesh !== reflector) this.puddles[i].mesh.visible = false;
        }
        origBefore.call(reflector, renderer, scn, cam, g, m, grp);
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
    for (let i = 0; i < this.geometries.length; i += 1) this.geometries[i].dispose();
    for (let i = 0; i < this.masks.length; i += 1) this.masks[i].dispose();
  }
}
