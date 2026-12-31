import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import type { EnvironmentPreset } from './settings';

export interface EnvPresetParams {
  readonly elevation: number; readonly azimuth: number;
  readonly turbidity: number; readonly rayleigh: number;
  readonly mieCoefficient: number; readonly mieDirectionalG: number;
  readonly sunColor: number; readonly sunIntensity: number;
  readonly hemiSky: number; readonly hemiGround: number; readonly hemiIntensity: number;
  readonly envIntensity: number; readonly fogColor: number; readonly exposure: number;
  readonly cloudOpacity: number;
  readonly zenithHex: number; readonly horizonHex: number; readonly cloudHex: number;
}

export const ENV_PRESETS: Record<EnvironmentPreset, EnvPresetParams> = {
  // Warm humid Kolkata tropical sky (soft sunlit blue + cream clouds + warm golden haze, zero snowy grey)
  daylight: {
    elevation: 36, azimuth: 165, turbidity: 7.5, rayleigh: 1.5, mieCoefficient: 0.008, mieDirectionalG: 0.8,
    sunColor: 0xffe9c2, sunIntensity: 2.25, hemiSky: 0xcbe4f5, hemiGround: 0xa4825c, hemiIntensity: 0.92,
    envIntensity: 0.88, fogColor: 0xd9cdb5, exposure: 0.82, cloudOpacity: 0.56,
    zenithHex: 0x5c8ab5, horizonHex: 0xe6d7be, cloudHex: 0xfff6e5,
  },
  afternoon: {
    elevation: 28, azimuth: 215, turbidity: 8.5, rayleigh: 1.6, mieCoefficient: 0.006, mieDirectionalG: 0.82,
    sunColor: 0xffe0b2, sunIntensity: 2.1, hemiSky: 0xe6e8f0, hemiGround: 0x9b7e60, hemiIntensity: 0.85,
    envIntensity: 0.85, fogColor: 0xd9cdb8, exposure: 0.78, cloudOpacity: 0.55,
    zenithHex: 0x5c7288, horizonHex: 0xe3d4c0, cloudHex: 0xfff2e0,
  },
  golden_hour: {
    elevation: 7.5, azimuth: 204, turbidity: 11, rayleigh: 3.6, mieCoefficient: 0.011, mieDirectionalG: 0.9,
    sunColor: 0xffa65e, sunIntensity: 3.15, hemiSky: 0xaab0cc, hemiGround: 0x624c54, hemiIntensity: 0.88,
    envIntensity: 1.05, fogColor: 0xd49f96, exposure: 0.96, cloudOpacity: 0.68,
    zenithHex: 0x525670, horizonHex: 0xf49d72, cloudHex: 0xffdfc4,
  },
  overcast: {
    elevation: 45, azimuth: 150, turbidity: 16, rayleigh: 0.6, mieCoefficient: 0.025, mieDirectionalG: 0.65,
    sunColor: 0xd8dee6, sunIntensity: 1.0, hemiSky: 0xbac4ce, hemiGround: 0x73706a, hemiIntensity: 1.18,
    envIntensity: 0.85, fogColor: 0xb0b8bf, exposure: 0.8, cloudOpacity: 0.86,
    zenithHex: 0x5c6670, horizonHex: 0xc2c8cd, cloudHex: 0xe4e7ea,
  },
  evening: {
    elevation: 4, azimuth: 260, turbidity: 11, rayleigh: 3.8, mieCoefficient: 0.009, mieDirectionalG: 0.88,
    sunColor: 0xff8c52, sunIntensity: 1.1, hemiSky: 0x6b7aa1, hemiGround: 0x3b2f2f, hemiIntensity: 0.58,
    envIntensity: 0.55, fogColor: 0x686e82, exposure: 0.92, cloudOpacity: 0.5,
    zenithHex: 0x262e42, horizonHex: 0xb87b6a, cloudHex: 0xd9a08a,
  },
  night: {
    elevation: -6, azimuth: 270, turbidity: 4, rayleigh: 0.4, mieCoefficient: 0.002, mieDirectionalG: 0.7,
    sunColor: 0x8ea8d8, sunIntensity: 0.45, hemiSky: 0x22304a, hemiGround: 0x16141a, hemiIntensity: 0.48,
    envIntensity: 0.38, fogColor: 0x141b28, exposure: 1.05, cloudOpacity: 0.2,
    zenithHex: 0x0b101b, horizonHex: 0x1c2536, cloudHex: 0x3a465c,
  },
};

function createCloudDome(): THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> {
  const geo = new THREE.SphereGeometry(540, 32, 20);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uZenith: { value: new THREE.Color(0x4f5c68) },
      uHorizon: { value: new THREE.Color(0xd6cfc6) },
      uCloudColor: { value: new THREE.Color(0xf0ebe3) },
      uSunDir: { value: new THREE.Vector3(-0.4, 0.4, -0.8) },
      uOpacity: { value: 0.82 },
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
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uCloudColor;
      uniform vec3 uSunDir;
      uniform float uOpacity;
      uniform float uTime;
      varying vec3 vDir;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0; float a = 0.52;
        for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.07; a *= 0.5; }
        return v;
      }
      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 baseSky = mix(uHorizon, uZenith, pow(h, 0.52));
        float sunDot = max(dot(normalize(vDir), normalize(uSunDir)), 0.0);
        baseSky += mix(vec3(1.0, 0.78, 0.56), uHorizon * 1.15, 0.45) * pow(sunDot, 4.5) * 0.58;
        baseSky += vec3(1.0, 0.92, 0.76) * pow(sunDot, 48.0) * 1.25 + vec3(2.8, 2.35, 1.75) * smoothstep(0.9965, 0.9992, sunDot);
        if (vDir.y > 0.01) {
          vec2 uv = (vDir.xz / (vDir.y + 0.17)) * 1.18 + vec2(uTime * 0.003, uTime * 0.0012);
          float d1 = fbm(uv); float d2 = fbm(uv * 2.1 + vec2(3.7, -1.9));
          vec3 belly = mix(uZenith * 0.88, vec3(0.56, 0.44, 0.52), 0.35);
          vec3 rim = mix(uCloudColor, vec3(1.0, 0.82, 0.62), pow(sunDot, 2.5) * 0.65);
          baseSky = mix(baseSky, mix(belly, rim, smoothstep(0.24, 0.76, d2)), smoothstep(0.32, 0.78, d1 * 0.7 + d2 * 0.3) * smoothstep(0.01, 0.16, vDir.y) * uOpacity);
        }
        gl_FragColor = vec4(baseSky, 1.0);
      }
    `,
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
  private currentPreset: EnvironmentPreset = 'golden_hour';

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
    this.renderer = renderer;
    this.scene = scene;
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.pmrem.compileEquirectangularShader();
    this.sky = new Sky();
    this.sky.scale.setScalar(1200);
    this.sky.visible = false; // Opaque procedural cloud dome is primary visible sky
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
    const phi = THREE.MathUtils.degToRad(90 - Math.max(1, p.elevation));
    const theta = THREE.MathUtils.degToRad(p.azimuth);
    this.sunDir.setFromSphericalCoords(1, phi, theta);

    const cu = this.clouds.material.uniforms;
    cu.uZenith.value.setHex(p.zenithHex);
    cu.uHorizon.value.setHex(p.horizonHex);
    cu.uCloudColor.value.setHex(p.cloudHex);
    cu.uSunDir.value.copy(this.sunDir);
    cu.uOpacity.value = p.cloudOpacity;

    let envRT = this.cache.get(preset);
    if (!envRT) {
      const envScene = new THREE.Scene();
      const domeClone = createCloudDome();
      domeClone.scale.setScalar(0.06);
      const du = domeClone.material.uniforms;
      du.uZenith.value.copy(cu.uZenith.value);
      du.uHorizon.value.copy(cu.uHorizon.value);
      du.uCloudColor.value.copy(cu.uCloudColor.value);
      du.uSunDir.value.copy(this.sunDir);
      du.uOpacity.value = p.cloudOpacity;
      envScene.add(domeClone);
      envRT = this.pmrem.fromScene(envScene, 0.02);
      domeClone.geometry.dispose();
      domeClone.material.dispose();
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
    this.cache.clear(); this.pmrem.dispose();
    this.sky.geometry.dispose(); this.sky.material.dispose(); this.sky.removeFromParent();
    this.clouds.geometry.dispose(); this.clouds.material.dispose(); this.clouds.removeFromParent();
  }
}
