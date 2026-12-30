import type { Vec3State } from '../player/controller';

export class Hud {
  private readonly root: HTMLDivElement;
  private readonly attributionEl: HTMLDivElement;
  private readonly statsEl: HTMLDivElement;
  private readonly promptEl: HTMLDivElement;
  private readonly lockHintEl: HTMLDivElement;
  private readonly helpEl: HTMLDivElement;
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

    this.promptEl = document.createElement('div');
    this.promptEl.style.cssText = 'margin-top:4px;color:#4ade80;font-size:12px;font-weight:bold;';
    this.promptEl.textContent = '';

    this.lockHintEl = document.createElement('div');
    this.lockHintEl.style.cssText = 'margin-top:6px;color:#fcd34d;font-size:11px;';
    this.lockHintEl.textContent = 'Click canvas to lock mouse';

    this.helpEl = document.createElement('div');
    this.helpEl.style.cssText =
      'margin-top:6px;padding-top:6px;border-top:1px solid rgba(255,255,255,0.18);color:#cbd5e1;font-size:11px;';
    this.helpEl.textContent = 'WASD Move · Shift Run · Space Jump · E Taxi · Scroll Zoom';

    this.root.appendChild(this.statsEl);
    this.root.appendChild(this.promptEl);
    this.root.appendChild(this.lockHintEl);
    this.root.appendChild(this.helpEl);
    document.body.appendChild(this.root);

    this.attributionEl = document.createElement('div');
    this.attributionEl.style.cssText = [
      'position:fixed',
      'right:10px',
      'bottom:8px',
      'padding:3px 7px',
      'background:rgba(15,23,42,0.62)',
      'color:#e2e8f0',
      'font-size:11px',
      'border-radius:4px',
      'pointer-events:none',
      'user-select:none',
    ].join(';');
    this.attributionEl.textContent = '© OpenStreetMap contributors';
    document.body.appendChild(this.attributionEl);
  }

  public update(
    frameDt: number,
    fps: number,
    pos: Readonly<Vec3State>,
    pointerLocked: boolean,
    mode: 'walk' | 'drive',
    taxiSpeedKmh: number,
    promptText: string,
    gfxText = '',
  ): void {
    this.lockHintEl.textContent = pointerLocked
      ? 'Mouse locked (Esc to unlock)'
      : 'Click canvas to lock mouse';
    this.promptEl.textContent = promptText;
    this.helpEl.textContent =
      mode === 'drive'
        ? 'W/S Gas/Brake · A/D Steer · Space Handbrake · R Reset · E Exit'
        : 'WASD Move · Shift Run · Space Jump · E Taxi · Scroll Zoom';

    this.updateAccum += frameDt;
    if (this.updateAccum < 0.1) return;
    this.updateAccum = 0;

    const base =
      mode === 'drive'
        ? `FPS: ${fps.toFixed(0)}\nSPEED: ${taxiSpeedKmh.toFixed(1)} km/h\nPOS: ${pos.x.toFixed(2)}, ${pos.y.toFixed(2)}, ${pos.z.toFixed(2)}`
        : `FPS: ${fps.toFixed(0)}\nPOS: ${pos.x.toFixed(2)}, ${pos.y.toFixed(2)}, ${pos.z.toFixed(2)}`;
    this.statsEl.textContent = gfxText ? `${base}\n${gfxText}` : base;
  }

  public dispose(): void {
    this.root.remove();
    this.attributionEl.remove();
  }
}
