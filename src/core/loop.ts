import { CONFIG } from '../config';

export interface LoopCallbacks {
  readonly onFixedUpdate: (fixedDt: number) => void;
  readonly onRender: (alpha: number, frameDt: number, fps: number, scaledDt: number) => void;
}

export class GameLoop {
  private readonly callbacks: LoopCallbacks;
  private rafId = 0;
  private running = false;
  private lastTime = 0;
  private accumulator = 0;
  private fpsAccumTime = 0;
  private fpsFrames = 0;
  private currentFps = 60;
  private timeScale = 1;
  private targetTimeScale = 1;

  constructor(callbacks: LoopCallbacks) {
    this.callbacks = callbacks;
  }

  public getFps(): number {
    return this.currentFps;
  }

  public getTimeScale(): number {
    return this.timeScale;
  }

  public setTimeScale(target: number): void {
    this.targetTimeScale = Math.min(1.5, Math.max(0.1, target));
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now() * 0.001;
    this.rafId = requestAnimationFrame(this.tick);
  }

  public stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }

  private readonly tick = (nowMs: number): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.tick);

    const now = nowMs * 0.001;
    let frameDt = now - this.lastTime;
    this.lastTime = now;

    if (frameDt < 0) frameDt = 0;
    if (frameDt > CONFIG.physics.maxFrameDt) {
      frameDt = CONFIG.physics.maxFrameDt;
    }

    this.fpsAccumTime += frameDt;
    this.fpsFrames += 1;
    if (this.fpsAccumTime >= 0.25) {
      this.currentFps = this.fpsFrames / this.fpsAccumTime;
      this.fpsAccumTime = 0;
      this.fpsFrames = 0;
    }

    // Smoothly ramp simulation time scale (keeps real-time FPS & camera orbit responsive)
    this.timeScale += (this.targetTimeScale - this.timeScale) * (1 - Math.exp(-9 * frameDt));
    const scaledDt = frameDt * this.timeScale;
    const fixedDt = CONFIG.physics.fixedDt;
    this.accumulator += scaledDt;

    let steps = 0;
    while (this.accumulator >= fixedDt && steps < CONFIG.physics.maxSubSteps) {
      this.callbacks.onFixedUpdate(fixedDt);
      this.accumulator -= fixedDt;
      steps += 1;
    }

    if (steps === CONFIG.physics.maxSubSteps) {
      this.accumulator = 0;
    }

    const alpha = this.accumulator / fixedDt;
    this.callbacks.onRender(alpha, frameDt, this.currentFps, scaledDt);
  };
}
