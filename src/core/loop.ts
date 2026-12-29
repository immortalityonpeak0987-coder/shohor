import { CONFIG } from '../config';

export interface LoopCallbacks {
  readonly onFixedUpdate: (fixedDt: number) => void;
  readonly onRender: (alpha: number, frameDt: number, fps: number) => void;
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

  constructor(callbacks: LoopCallbacks) {
    this.callbacks = callbacks;
  }

  public getFps(): number {
    return this.currentFps;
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

    const fixedDt = CONFIG.physics.fixedDt;
    this.accumulator += frameDt;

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
    this.callbacks.onRender(alpha, frameDt, this.currentFps);
  };
}
