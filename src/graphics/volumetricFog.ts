import * as THREE from 'three';
import type { EnvironmentPreset } from './settings';

const FOG_DENSITY: Record<EnvironmentPreset, number> = {
  daylight: 0.0018,
  afternoon: 0.0022,
  golden_hour: 0.0023,
  overcast: 0.0032,
  evening: 0.003,
  night: 0.0034,
};

export class VolumetricFog {
  public readonly mistMesh: THREE.Mesh;
  private readonly geometry: THREE.CylinderGeometry;
  private readonly material: THREE.ShaderMaterial;
  private readonly scene: THREE.Scene;
  private enabled = true;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    scene.fog = new THREE.FogExp2(0xc2d8e4, FOG_DENSITY.daylight);

    // Lightweight height-falloff atmospheric horizon haze band (zero PBR shader patching)
    this.geometry = new THREE.CylinderGeometry(360, 360, 95, 32, 1, true);
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xc2d8e4) },
        uOpacity: { value: 0.24 },
      },
      vertexShader: /* glsl */ `
        varying float vHeight;
        void main() {
          vHeight = (position.y + 47.5) / 95.0;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vHeight;
        void main() {
          float fade = pow(clamp(1.0 - vHeight, 0.0, 1.0), 2.2);
          gl_FragColor = vec4(uColor, fade * uOpacity);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
    });

    this.mistMesh = new THREE.Mesh(this.geometry, this.material);
    this.mistMesh.position.y = 32;
    this.mistMesh.frustumCulled = false;
    scene.add(this.mistMesh);
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.mistMesh.visible = enabled;
  }

  public applyPreset(preset: EnvironmentPreset, colorHex: number): void {
    const density = FOG_DENSITY[preset];
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(colorHex);
      this.scene.fog.density = this.enabled ? density : density * 0.65;
    } else {
      this.scene.fog = new THREE.FogExp2(colorHex, density);
    }
    this.material.uniforms.uColor.value.setHex(colorHex);
    this.material.uniforms.uOpacity.value = preset === 'night' ? 0.18 : preset === 'golden_hour' ? 0.32 : 0.26;
  }

  public follow(x: number, z: number): void {
    this.mistMesh.position.x = x;
    this.mistMesh.position.z = z;
  }

  public dispose(): void {
    this.mistMesh.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}
