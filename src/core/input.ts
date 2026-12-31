export interface MoveAxes {
  x: number;
  z: number;
}

export interface LookDelta {
  dx: number;
  dy: number;
}

export class InputManager {
  private readonly keys = new Set<string>();
  private readonly domElement: HTMLElement;
  private lookDx = 0;
  private lookDy = 0;
  private wheelDelta = 0;
  private jumpQueued = false;
  private interactQueued = false;
  private resetQueued = false;
  private cycleEnvQueued = false;
  private cycleParticlesQueued = false;
  private slowMoQueued = false;
  private pointerLocked = false;

  constructor(domElement: HTMLElement) {
    this.domElement = domElement;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('mousemove', this.onMouseMove);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    domElement.addEventListener('click', this.onClick);
    domElement.addEventListener('wheel', this.onWheel, { passive: false });
  }

  public isPointerLocked(): boolean {
    return this.pointerLocked;
  }

  public isRunning(): boolean {
    return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
  }

  public isKeyHeld(code: string): boolean {
    return this.keys.has(code);
  }

  public consumeJump(): boolean {
    if (this.jumpQueued) {
      this.jumpQueued = false;
      return true;
    }
    return false;
  }

  public consumeInteract(): boolean {
    if (this.interactQueued) {
      this.interactQueued = false;
      return true;
    }
    return false;
  }

  public consumeReset(): boolean {
    if (this.resetQueued) {
      this.resetQueued = false;
      return true;
    }
    return false;
  }

  public consumeCycleEnv(): boolean {
    if (this.cycleEnvQueued) { this.cycleEnvQueued = false; return true; }
    return false;
  }

  public consumeCycleParticles(): boolean {
    if (this.cycleParticlesQueued) { this.cycleParticlesQueued = false; return true; }
    return false;
  }

  public consumeSlowMo(): boolean {
    if (this.slowMoQueued) { this.slowMoQueued = false; return true; }
    return false;
  }

  public getMoveAxes(out: MoveAxes): void {
    let x = 0;
    let z = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) z += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) z -= 1;
    const lenSq = x * x + z * z;
    if (lenSq > 1) {
      const inv = 1 / Math.sqrt(lenSq);
      x *= inv;
      z *= inv;
    }
    out.x = x;
    out.z = z;
  }

  public consumeLookDelta(out: LookDelta): void {
    out.dx = this.lookDx;
    out.dy = this.lookDy;
    this.lookDx = 0;
    this.lookDy = 0;
  }

  public consumeWheelDelta(): number {
    const d = this.wheelDelta;
    this.wheelDelta = 0;
    return d;
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.domElement.removeEventListener('click', this.onClick);
    this.domElement.removeEventListener('wheel', this.onWheel);
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (
      e.code === 'Space' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      e.preventDefault();
    }
    if (e.code === 'Space' && !e.repeat) {
      this.jumpQueued = true;
    }
    if (e.code === 'KeyE' && !e.repeat) {
      this.interactQueued = true;
    }
    if (e.code === 'KeyR' && !e.repeat) {
      this.resetQueued = true;
    }
    if (e.code === 'KeyC' && !e.repeat) this.cycleEnvQueued = true;
    if (e.code === 'KeyP' && !e.repeat) this.cycleParticlesQueued = true;
    if (e.code === 'KeyT' && !e.repeat) this.slowMoQueued = true;
    this.keys.add(e.code);
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private readonly onBlur = (): void => {
    this.keys.clear();
    this.jumpQueued = false;
    this.interactQueued = false;
    this.resetQueued = false;
    this.cycleEnvQueued = false;
    this.cycleParticlesQueued = false;
    this.slowMoQueued = false;
  };

  private readonly onMouseMove = (e: MouseEvent): void => {
    if (!this.pointerLocked) return;
    this.lookDx += e.movementX;
    this.lookDy += e.movementY;
  };

  private readonly onPointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.domElement;
  };

  private readonly onClick = (): void => {
    if (!this.pointerLocked && this.domElement.requestPointerLock) {
      const req = this.domElement.requestPointerLock() as unknown as Promise<void> | undefined;
      if (req && typeof req.catch === 'function') {
        req.catch(() => {
          // Pointer lock may be rejected by embedded frames or user gesture policy
        });
      }
    }
  };

  private readonly onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.wheelDelta += Math.sign(e.deltaY);
  };
}
