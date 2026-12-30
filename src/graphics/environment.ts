import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import type { EnvironmentPreset } from './settings';

export interface EnvPresetParams {
  readonly elevation: number;
  readonly azimuth: number;
  readonly turbidity: number;
  readonly rayleigh: number;
  readonly mieCoefficient: number;
  readonly mieDirectionalG: number;
  readonly sunColor: number;
  readonly sunIntensity: number;
  readonly hemiSky: number;
  readonly hemiGround: number;
  readonly hemiIntensity: number;
  readonly envIntensity: number;
  readonly fogColor: number;
  readonly exposure: number;
}

export const ENV_PRESETS: Record<EnvironmentPreset, EnvPresetParams> = {
  daylight: {
    elevation: 44, azimuth: 142, turbidity: 6.5, rayleigh: 1.6, mieCoefficient: 0.004, mieDirectionalG: 0.78,
    sunColor: 0xfff3dc, sunIntensity: 2.3, hemiSky: 0xdff2ff, hemiGround: 0xa48c72, hemiIntensity: 0.85,
    envIntensity: 0.72, fogColor: 0xc2d8e4, exposure: 0.72,
  },
  afternoon: {
    elevation: 28, azimuth: 215, turbidity: 8.5, rayleigh: 2.1, mieCoefficient: 0.006, mieDirectionalG: 0.82,
    sunColor: 0xffe0b2, sunIntensity: 2.1, hemiSky: 0xe6e8f0, hemiGround: 0x9b7e60, hemiIntensity: 0.78,
    envIntensity: 0.68, fogColor: 0xd9cdb8, exposure: 0.75,
  },
  golden_hour: {
    elevation: 10, azimuth: 252, turbidity: 10, rayleigh: 3.2, mieCoefficient: 0.008, mieDirectionalG: 0.86,
    sunColor: 0xffb36b, sunIntensity: 2.2, hemiSky: 0xffd1a8, hemiGround: 0x6e4e3a, hemiIntensity: 0.62,
    envIntensity: 0.62, fogColor: 0xdba984, exposure: 0.82,
  },
  overcast: {
    elevation: 50, azimuth: 150, turbidity: 16, rayleigh: 0.7, mieCoefficient: 0.025, mieDirectionalG: 0.65,
    sunColor: 0xd8dee6, sunIntensity: 1.0, hemiSky: 0xbac4ce, hemiGround: 0x73706a, hemiIntensity: 1.15,
    envIntensity: 0.75, fogColor: 0xb0b8bf, exposure: 0.76,
  },
  evening: {
    elevation: 4, azimuth: 260, turbidity: 11, rayleigh: 3.8, mieCoefficient: 0.009, mieDirectionalG: 0.88,
    sunColor: 0xff8c52, sunIntensity: 1.1, hemiSky: 0x6b7aa1, hemiGround: 0x3b2f2f, hemiIntensity: 0.55,
    envIntensity: 0.5, fogColor: 0x686e82, exposure: 0.9,
  },
  night: {
    elevation: -6, azimuth: 270, turbidity: 4, rayleigh: 0.4, mieCoefficient: 0.002, mieDirectionalG: 0.7,
    sunColor: 0x8ea8d8, sunIntensity: 0.45, hemiSky: 0x22304a, hemiGround: 0x16141a, hemiIntensity: 0.48,
    envIntensity: 0.35, fogColor: 0x141b28, exposure: 1.05,
  },
};

export class EnvironmentManager {
  public readonly sky: Sky;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly pmrem: THREE.PMREMGenerator;
  private readonly cache = new Map<EnvironmentPreset, THREE.WebGLRenderTarget>();
  private readonly sunDir = new THREE.Vector3();
  private currentPreset: EnvironmentPreset = 'daylight';

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
    this.renderer = renderer;
    this.scene = scene;
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.pmrem.compileEquirectangularShader();

    this.sky = new Sky();
    this.sky.scale.setScalar(1200);
    scene.add(this.sky);
  }

  public getCurrentPreset(): EnvironmentPreset {
    return this.currentPreset;
  }

  public getSunDirection(): Readonly<THREE.Vector3> {
    return this.sunDir;
  }

  public applyPreset(preset: EnvironmentPreset): EnvPresetParams {
    this.currentPreset = preset;
    const p = ENV_PRESETS[preset];

    const u = this.sky.material.uniforms;
    u.turbidity.value = p.turbidity;
    u.rayleigh.value = p.rayleigh;
    u.mieCoefficient.value = p.mieCoefficient;
    u.mieDirectionalG.value = p.mieDirectionalG;

    const phi = THREE.MathUtils.degToRad(90 - Math.max(1, p.elevation));
    const theta = THREE.MathUtils.degToRad(p.azimuth);
    this.sunDir.setFromSphericalCoords(1, phi, theta);
    u.sunPosition.value.copy(this.sunDir);

    let envRT = this.cache.get(preset);
    if (!envRT) {
      // Bake procedural Sky into a cached PMREM environment map (no external HDRI URL needed)
      const envScene = new THREE.Scene();
      const skyClone = new Sky();
      skyClone.scale.setScalar(40);
      const cu = skyClone.material.uniforms;
      cu.turbidity.value = p.turbidity;
      cu.rayleigh.value = p.rayleigh;
      cu.mieCoefficient.value = p.mieCoefficient;
      cu.mieDirectionalG.value = p.mieDirectionalG;
      cu.sunPosition.value.copy(this.sunDir);
      envScene.add(skyClone);
      envRT = this.pmrem.fromScene(envScene, 0.04);
      skyClone.geometry.dispose();
      skyClone.material.dispose();
      this.cache.set(preset, envRT);
    }

    this.scene.environment = envRT.texture;
    this.scene.environmentIntensity = p.envIntensity;
    this.scene.background = new THREE.Color(p.fogColor);
    if (this.scene.fog) this.scene.fog.color.setHex(p.fogColor);
    this.renderer.toneMappingExposure = p.exposure;
    return p;
  }

  public dispose(): void {
    for (const rt of this.cache.values()) rt.dispose();
    this.cache.clear();
    this.pmrem.dispose();
    this.sky.geometry.dispose();
    this.sky.material.dispose();
    this.sky.removeFromParent();
  }
}
