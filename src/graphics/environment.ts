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
  readonly cloudOpacity: number;
}

export const ENV_PRESETS: Record<EnvironmentPreset, EnvPresetParams> = {
  daylight: {
    elevation: 44, azimuth: 142, turbidity: 6.0, rayleigh: 1.8, mieCoefficient: 0.004, mieDirectionalG: 0.78,
    sunColor: 0xfff3dc, sunIntensity: 2.35, hemiSky: 0xdff2ff, hemiGround: 0xa48c72, hemiIntensity: 0.85,
    envIntensity: 0.9, fogColor: 0xc2d8e4, exposure: 0.72, cloudOpacity: 0.42,
  },
  afternoon: {
    elevation: 28, azimuth: 215, turbidity: 8.5, rayleigh: 2.1, mieCoefficient: 0.006, mieDirectionalG: 0.82,
    sunColor: 0xffe0b2, sunIntensity: 2.1, hemiSky: 0xe6e8f0, hemiGround: 0x9b7e60, hemiIntensity: 0.78,
    envIntensity: 0.82, fogColor: 0xd9cdb8, exposure: 0.75, cloudOpacity: 0.36,
  },
  golden_hour: {
    elevation: 10, azimuth: 252, turbidity: 10, rayleigh: 3.2, mieCoefficient: 0.008, mieDirectionalG: 0.86,
    sunColor: 0xffb36b, sunIntensity: 2.2, hemiSky: 0xffd1a8, hemiGround: 0x6e4e3a, hemiIntensity: 0.62,
    envIntensity: 0.72, fogColor: 0xdba984, exposure: 0.82, cloudOpacity: 0.46,
  },
  overcast: {
    elevation: 50, azimuth: 150, turbidity: 16, rayleigh: 0.7, mieCoefficient: 0.025, mieDirectionalG: 0.65,
    sunColor: 0xd8dee6, sunIntensity: 1.0, hemiSky: 0xbac4ce, hemiGround: 0x73706a, hemiIntensity: 1.15,
    envIntensity: 0.85, fogColor: 0xb0b8bf, exposure: 0.76, cloudOpacity: 0.72,
  },
  evening: {
    elevation: 4, azimuth: 260, turbidity: 11, rayleigh: 3.8, mieCoefficient: 0.009, mieDirectionalG: 0.88,
    sunColor: 0xff8c52, sunIntensity: 1.1, hemiSky: 0x6b7aa1, hemiGround: 0x3b2f2f, hemiIntensity: 0.55,
    envIntensity: 0.55, fogColor: 0x686e82, exposure: 0.9, cloudOpacity: 0.38,
  },
  night: {
    elevation: -6, azimuth: 270, turbidity: 4, rayleigh: 0.4, mieCoefficient: 0.002, mieDirectionalG: 0.7,
    sunColor: 0x8ea8d8, sunIntensity: 0.45, hemiSky: 0x22304a, hemiGround: 0x16141a, hemiIntensity: 0.48,
    envIntensity: 0.38, fogColor: 0x141b28, exposure: 1.05, cloudOpacity: 0.16,
  },
};

function createCloudDome(): THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> {
  const geo = new THREE.SphereGeometry(540, 28, 16);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uCloudColor: { value: new THREE.Color(0xffffff) },
      uOpacity: { value: 0.42 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uCloudColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec3 vDir;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0; float a = 0.5;
        for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
        return v;
      }
      void main() {
        if (vDir.y < 0.06) discard;
        vec2 uv = (vDir.xz / (vDir.y + 0.16)) * 1.45 + vec2(uTime * 0.004, uTime * 0.0015);
        float c = smoothstep(0.46, 0.78, fbm(uv));
        float horizon = smoothstep(0.06, 0.34, vDir.y);
        gl_FragColor = vec4(uCloudColor, c * horizon * uOpacity);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
  });
  return new THREE.Mesh(geo, mat);
}

export class EnvironmentManager {
  public readonly sky: Sky;
  public readonly clouds: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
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

    this.clouds = createCloudDome();
    scene.add(this.clouds);
  }

  public getCurrentPreset(): EnvironmentPreset { return this.currentPreset; }
  public getSunDirection(): Readonly<THREE.Vector3> { return this.sunDir; }

  public update(dt: number, cx: number, cz: number): void {
    this.clouds.material.uniforms.uTime.value += dt;
    this.clouds.position.set(cx, 0, cz);
    this.sky.position.set(cx, 0, cz);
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

    this.clouds.material.uniforms.uOpacity.value = p.cloudOpacity;
    this.clouds.material.uniforms.uCloudColor.value.setHex(
      preset === 'golden_hour' ? 0xffe0be : preset === 'evening' ? 0xd9a08a : preset === 'night' ? 0x45536b : 0xfafcff,
    );

    let envRT = this.cache.get(preset);
    if (!envRT) {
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
      const cloudClone = createCloudDome();
      cloudClone.scale.setScalar(0.06);
      cloudClone.material.uniforms.uOpacity.value = p.cloudOpacity;
      cloudClone.material.uniforms.uCloudColor.value.copy(this.clouds.material.uniforms.uCloudColor.value);
      envScene.add(cloudClone);

      envRT = this.pmrem.fromScene(envScene, 0.03);
      skyClone.geometry.dispose(); skyClone.material.dispose();
      cloudClone.geometry.dispose(); cloudClone.material.dispose();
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
    this.sky.geometry.dispose(); this.sky.material.dispose(); this.sky.removeFromParent();
    this.clouds.geometry.dispose(); this.clouds.material.dispose(); this.clouds.removeFromParent();
  }
}
