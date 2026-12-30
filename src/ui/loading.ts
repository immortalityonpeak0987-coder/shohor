export class LoadingScreen {
  private readonly el: HTMLDivElement;
  private readonly statusEl: HTMLDivElement;

  constructor() {
    this.el = document.createElement('div');
    this.el.style.cssText = [
      'position:fixed',
      'inset:0',
      'z-index:100',
      'display:flex',
      'flex-direction:column',
      'align-items:center',
      'justify-content:center',
      'gap:8px',
      'background:#0f172a',
      'color:#f8fafc',
      'font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace',
      'transition:opacity 250ms ease',
    ].join(';');

    const title = document.createElement('div');
    title.style.cssText = 'font-size:28px;font-weight:700;letter-spacing:0.12em;color:#f4b400;';
    title.textContent = 'SHOHOR';

    this.statusEl = document.createElement('div');
    this.statusEl.style.cssText = 'font-size:13px;color:#cbd5e1;';
    this.statusEl.textContent = 'Loading Park Street tile & physics...';

    this.el.append(title, this.statusEl);
    document.body.appendChild(this.el);
  }

  public setError(msg: string): void {
    this.statusEl.style.color = '#fca5a5';
    this.statusEl.textContent = msg;
  }

  public hide(): void {
    this.el.style.opacity = '0';
    this.el.style.pointerEvents = 'none';
    window.setTimeout(() => this.el.remove(), 260);
  }
}
