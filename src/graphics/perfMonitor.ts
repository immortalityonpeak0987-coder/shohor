import type * as THREE from 'three';

export interface PerfSnapshot {
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
  frameMs: number;
  maxFrameMs: number;
}

export class PerfMonitor {
  private readonly snapshot: PerfSnapshot = {
    calls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
    frameMs: 16.67,
    maxFrameMs: 16.67,
  };
  private accumMs = 0;
  private maxMs = 0;
  private frames = 0;

  public sample(renderer: THREE.WebGLRenderer, frameDt: number): void {
    const ms = frameDt * 1000;
    this.accumMs += ms;
    if (ms > this.maxMs) this.maxMs = ms;
    this.frames += 1;

    if (this.accumMs >= 250 || this.frames === 1) {
      const info = renderer.info;
      this.snapshot.calls = info.render.calls;
      this.snapshot.triangles = info.render.triangles;
      this.snapshot.geometries = info.memory.geometries;
      this.snapshot.textures = info.memory.textures;
      this.snapshot.frameMs = this.accumMs / this.frames;
      this.snapshot.maxFrameMs = this.maxMs;
      if (this.accumMs >= 250) {
        this.accumMs = 0;
        this.maxMs = 0;
        this.frames = 0;
      }
    }
  }

  public getSnapshot(): Readonly<PerfSnapshot> {
    return this.snapshot;
  }
}
