import type * as THREE from 'three';
import type { LightingRig } from '../world/level';
import { EnvironmentManager } from './environment';
import { GraphicsEngine } from './manager';
import { MaterialLibrary } from './materials';
import { ParticleSystem, type ParticleMode } from './particles';
import { PostProcessingManager } from './postProcessing';
import { PlanarReflections } from './reflections';
import type { EnvironmentPreset, GraphicsPreset } from './settings';
import { VolumetricFog } from './volumetricFog';

export class GraphicsPipeline {
  public readonly engine: GraphicsEngine;
  public readonly materials: MaterialLibrary;
  public readonly env: EnvironmentManager;
  public readonly post: PostProcessingManager;
  public readonly fog: VolumetricFog;
  public readonly particles: ParticleSystem;
  private reflections: PlanarReflections | null = null;
  private particleMode: ParticleMode = 'ambient';
  private readonly lighting: LightingRig;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private slowAccum = 0;
  private autoReducedAo = false;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    lighting: LightingRig,
    onApplyRenderer: (s: ReturnType<GraphicsEngine['getSettings']>) => void,
    initialPreset: GraphicsPreset = 'ultra',
  ) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.lighting = lighting;

    this.engine = new GraphicsEngine(renderer, initialPreset);
    const s = this.engine.getSettings();
    onApplyRenderer(s);

    this.materials = new MaterialLibrary(s);
    this.fog = new VolumetricFog(scene);
    this.env = new EnvironmentManager(renderer, scene);
    this.post = new PostProcessingManager(renderer, scene, camera, s);
    this.particles = new ParticleSystem(scene, Math.min(360, s.particleCount));

    this.setEnvironmentPreset('golden_hour');
    this.lighting.applyGraphicsSettings(s);
    this.fog.setEnabled(s.volumetricFog);

    this.engine.onPresetChange((next) => {
      this.autoReducedAo = false;
      this.slowAccum = 0;
      onApplyRenderer(next);
      this.lighting.applyGraphicsSettings(next);
      this.post.applySettings(next);
      this.fog.setEnabled(next.volumetricFog);
      this.particles.setCount(this.particleMode === 'off' ? 0 : this.particleMode === 'ambient' ? Math.min(360, next.particleCount) : next.particleCount);
      this.reflections?.applySettings(next);
      this.setEnvironmentPreset(this.engine.getEnvironmentPreset());
    });

    window.addEventListener('resize', this.onResize);
  }

  public initReflections(spawnX: number, spawnZ: number, spawnYaw: number): void {
    this.reflections = new PlanarReflections(this.scene, spawnX, spawnZ, spawnYaw, this.engine.getSettings());
  }

  public setEnvironmentPreset(preset: EnvironmentPreset): void {
    this.engine.setEnvironmentPreset(preset);
    const params = this.env.applyPreset(preset);
    this.lighting.applyEnvironment(params, this.env.getSunDirection());
    this.fog.applyPreset(preset, params.fogColor);
    this.post.applyColorPreset(preset);
    this.renderer.toneMappingExposure = params.exposure;
  }

  public getParticleMode(): ParticleMode { return this.particleMode; }

  public setParticleMode(mode: ParticleMode): void {
    this.particleMode = mode;
    this.particles.setMode(mode);
    const max = this.engine.getSettings().particleCount;
    this.particles.setCount(mode === 'off' ? 0 : mode === 'ambient' ? Math.min(360, max) : max);
  }

  public setCinematicDof(enabled: boolean, focus = 10, aperture = 0.00018, maxblur = 0.0045): void {
    this.post.setCinematicDof(enabled, focus, aperture, maxblur);
  }

  public renderFrame(frameDt: number, focusX: number, focusY: number, focusZ: number): void {
    this.lighting.updateShadowCenter(focusX, focusZ);
    this.env.update(frameDt, focusX, focusZ);
    this.fog.follow(focusX, focusZ);
    this.particles.update(frameDt, focusX, focusZ);
    this.reflections?.update(this.camera.position.x, this.camera.position.z);

    // Keep player/taxi & nearby road razor-sharp while softening distant skyline
    const dx = this.camera.position.x - focusX;
    const dy = this.camera.position.y - focusY;
    const dz = this.camera.position.z - focusZ;
    this.post.setDofFocus(Math.hypot(dx, dy, dz));

    this.renderer.info.autoReset = false;
    this.renderer.info.reset();
    this.post.render(this.scene, this.camera);
    this.engine.monitor.sample(this.renderer, frameDt);

    // Adaptive ULTRA safeguard: disable heavy GTAO if sustained frame time > 34 ms
    const perf = this.engine.getPerfSnapshot();
    if (this.engine.getSettings().preset === 'ultra' && !this.autoReducedAo && perf.frameMs > 34) {
      this.slowAccum += frameDt;
      if (this.slowAccum > 4.0) {
        this.autoReducedAo = true;
        this.post.setAoEnabled(false);
        console.info('[Shohor GFX] Adaptive safeguard disabled GTAO to protect frame rate.');
      }
    } else {
      this.slowAccum = Math.max(0, this.slowAccum - frameDt * 0.5);
    }
  }

  public dispose(): void {
    window.removeEventListener('resize', this.onResize);
    this.reflections?.dispose();
    this.particles.dispose();
    this.fog.dispose();
    this.post.dispose();
    this.env.dispose();
    this.materials.dispose();
  }

  private readonly onResize = (): void => {
    this.post.resize();
  };
}
