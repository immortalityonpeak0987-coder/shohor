import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { COLOR_GRADING_PRESETS, ColorGradingShader } from './colorGrading';
import type { EnvironmentPreset, GraphicsSettings } from './settings';

export class PostProcessingManager {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly gtaoPass: GTAOPass;
  private readonly bloomPass: UnrealBloomPass;
  private readonly bokehPass: BokehPass;
  private readonly gradePass: ShaderPass;
  private readonly outputPass: OutputPass;
  private enabled = true;
  private dofCinematic = false;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    settings: GraphicsSettings,
  ) {
    this.renderer = renderer;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const rt = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      samples: 0,
    });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.setPixelRatio(Math.min(window.devicePixelRatio, settings.maxPixelRatio));
    this.composer.setSize(w, h);

    this.composer.addPass(new RenderPass(scene, camera));

    this.gtaoPass = new GTAOPass(scene, camera, Math.floor(w * 0.5), Math.floor(h * 0.5));
    this.gtaoPass.output = GTAOPass.OUTPUT.Default;
    this.gtaoPass.updateGtaoMaterial({ radius: 0.85, distanceExponent: 1.6, thickness: 1.8, scale: 1.15, samples: 16 });
    this.gtaoPass.blendIntensity = 0.72;
    this.gtaoPass.enabled = settings.enableAoPass;
    this.composer.addPass(this.gtaoPass);

    // Controlled sunset bloom halation (triggers strictly on sun core, lamps & lights — zero washout)
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(Math.floor(w * 0.5), Math.floor(h * 0.5)), 0.13, 0.42, 1.35);
    this.bloomPass.enabled = settings.postProcessing;
    this.composer.addPass(this.bloomPass);

    this.bokehPass = new BokehPass(scene, camera, {
      focus: 6.5,
      aperture: 0.00014,
      maxblur: 0.0038,
    });
    this.bokehPass.enabled = settings.postProcessing && settings.enableDof;
    this.composer.addPass(this.bokehPass);

    this.gradePass = new ShaderPass(ColorGradingShader);
    this.composer.addPass(this.gradePass);

    // Single tone-mapping + sRGB output pass (avoids double tone mapping)
    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    this.enabled = settings.postProcessing;
    this.applyColorPreset('daylight');
  }

  public applySettings(settings: GraphicsSettings): void {
    this.enabled = settings.postProcessing;
    this.gtaoPass.enabled = settings.postProcessing && settings.enableAoPass;
    this.bloomPass.enabled = settings.postProcessing;
    this.bokehPass.enabled = settings.postProcessing && (this.dofCinematic || settings.enableDof);
    this.composer.setPixelRatio(Math.min(window.devicePixelRatio, settings.maxPixelRatio));
    this.composer.setSize(window.innerWidth, window.innerHeight);
  }

  public setAoEnabled(on: boolean): void {
    this.gtaoPass.enabled = this.enabled && on;
  }

  public setDofFocus(distance: number): void {
    const u = this.bokehPass.uniforms as Record<string, { value: number }>;
    if (u.focus) u.focus.value = distance;
  }

  public setCinematicDof(on: boolean, focus = 10, aperture = 0.00018, maxblur = 0.0045): void {
    this.dofCinematic = on;
    this.bokehPass.enabled = this.enabled && on;
    const u = this.bokehPass.uniforms as Record<string, { value: number }>;
    if (u.focus) u.focus.value = focus;
    if (u.aperture) u.aperture.value = aperture;
    if (u.maxblur) u.maxblur.value = maxblur;
  }

  public applyColorPreset(preset: EnvironmentPreset): void {
    const p = COLOR_GRADING_PRESETS[preset];
    const u = this.gradePass.uniforms;
    u.uContrast.value = p.contrast;
    u.uSaturation.value = p.saturation;
    u.uWarmth.value = p.warmth;
    u.uTint.value = p.tint;
    u.uLift.value = p.lift;
    u.uGain.value = p.gain;
    u.uVignette.value = p.vignette;
  }

  public resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.composer.setSize(w, h);
    this.gtaoPass.setSize(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
    this.bloomPass.setSize(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
  }

  public render(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    if (this.enabled) {
      this.composer.render();
    } else {
      this.renderer.render(scene, camera);
    }
  }

  public dispose(): void {
    this.gtaoPass.dispose();
    this.bloomPass.dispose();
    this.bokehPass.dispose();
    this.outputPass.dispose();
    this.composer.dispose();
  }
}
