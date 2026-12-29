import type { Vec3State } from '../player/controller';

export class Hud {
  private readonly root: HTMLDivElement;
  private readonly statsEl: HTMLDivElement;
  private readonly lockHintEl: HTMLDivElement;
  private updateAccum = 0;

  constructor() {
    this.root = document.createElement('div');
    this.root.style.cssText = [
      'position:fixed',
      'top:12px',
      'left:12px',
      'padding:10px 12px',
      'background:rgba(15,23,42,0.72)',
      'color:#f1f5f9',
      'font-size:12px',
      'line-height:1.5',
      'border-radius:6px',
      'pointer-events:none',
      'user-select:none',
      'min-width:210px',
    ].join(';');

    this.statsEl = document.createElement('div');
    this.statsEl.textContent = 'FPS: --\nPOS: 0.00, 0.00, 0.00';
    this.statsEl.style.whiteSpace = 'pre';

    this.lockHintEl = document.createElement('div');
    this.lockHintEl.style.cssText = 'margin-top:6px;color:#fcd34d;font-size:11px;';
    this.lockHintEl.textContent = 'Click canvas to lock mouse';

    const helpEl = document.createElement('div');
    helpEl.style.cssText =
      'margin-top:6px;padding-top:6px;border-top:1px solid rgba(255,255,255,0.18);color:#cbd5e1;font-size:11px;';
    helpEl.textContent = 'WASD Move · Shift Run · Space Jump · Scroll Zoom · Esc Unlock';

    this.root.appendChild(this.statsEl);
    this.root.appendChild(this.lockHintEl);
    this.root.appendChild(helpEl);
    document.body.appendChild(this.root);
  }

  public update(
    frameDt: number,
    fps: number,
    pos: Readonly<Vec3State>,
    pointerLocked: boolean,
  ): void {
    this.lockHintEl.textContent = pointerLocked
      ? 'Mouse locked (Esc to unlock)'
      : 'Click canvas to lock mouse';

    this.updateAccum += frameDt;
    if (this.updateAccum < 0.1) return;
    this.updateAccum = 0;

    this.statsEl.textContent =
      `FPS: ${fps.toFixed(0)}\n` +
      `POS: ${pos.x.toFixed(2)}, ${pos.y.toFixed(2)}, ${pos.z.toFixed(2)}`;
  }

  public dispose(): void {
    this.root.remove();
  }
}
