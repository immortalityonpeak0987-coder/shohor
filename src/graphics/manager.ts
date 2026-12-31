import type * as THREE from 'three';
import { PerfMonitor, type PerfSnapshot } from './perfMonitor';
import {
  detectHardwareCaps,
  resolvePresetSettings,
  type EnvironmentPreset,
  type GraphicsPreset,
  type GraphicsSettings,
  type HardwareCaps,
} from './settings';

export type PresetListener = (settings: GraphicsSettings) => void;

export class GraphicsEngine {
  public readonly monitor = new PerfMonitor();
  private readonly caps: HardwareCaps;
  private readonly listeners: PresetListener[] = [];
  private settings: GraphicsSettings;
  private envPreset: EnvironmentPreset = 'golden_hour';

  constructor(renderer: THREE.WebGLRenderer, initialPreset: GraphicsPreset = 'ultra') {
    this.caps = detectHardwareCaps(renderer.getContext(), renderer.capabilities.getMaxAnisotropy());
    this.settings = resolvePresetSettings(initialPreset, this.caps);
  }

  public getSettings(): GraphicsSettings {
    return this.settings;
  }

  public getHardwareCaps(): HardwareCaps {
    return this.caps;
  }

  public getEnvironmentPreset(): EnvironmentPreset {
    return this.envPreset;
  }

  public setEnvironmentPreset(preset: EnvironmentPreset): void {
    this.envPreset = preset;
  }

  public onPresetChange(listener: PresetListener): void {
    this.listeners.push(listener);
  }

  public setPreset(preset: GraphicsPreset): GraphicsSettings {
    this.settings = resolvePresetSettings(preset, this.caps);
    for (let i = 0; i < this.listeners.length; i += 1) {
      this.listeners[i](this.settings);
    }
    return this.settings;
  }

  public getPerfSnapshot(): Readonly<PerfSnapshot> {
    return this.monitor.getSnapshot();
  }
}
