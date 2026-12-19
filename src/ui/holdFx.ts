// Animationen för "håll på marken = anfall-gå". Tummen täcker det som ligger precis under fingret,
// så allt ritas runt eller ovanför fingret. Varianterna väljs i kontrollpanelen (holdStyle).

import { settings } from '../settings';

export type HoldKind = 'attackMove' | 'attack';

export class HoldFx {
  private readonly el: HTMLDivElement;
  private style = '';

  constructor(private readonly layer: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'hold-fx';
    layer.append(this.el);
  }

  /** p = 0..1 hur långt hållet har kommit. kind = vad som händer när det är klart. */
  show(x: number, y: number, p: number, kind: HoldKind): void {
    this.build();
    this.el.style.display = 'block';
    this.el.style.left = `${x}px`;
    this.el.style.top = `${y}px`;
    this.el.style.setProperty('--p', String(Math.max(0, Math.min(1, p))));
    this.el.classList.toggle('target', kind === 'attack');
  }

  hide(): void {
    this.el.style.display = 'none';
  }

  /** Ordern gavs: en kort "klick"-animation på samma plats. */
  done(x: number, y: number, kind: HoldKind): void {
    this.hide();
    const fx = document.createElement('div');
    fx.className = `hold-done hold-done-${settings.holdStyle}${kind === 'attack' ? ' target' : ''}`;
    fx.style.left = `${x}px`;
    fx.style.top = `${y}px`;
    fx.innerHTML = this.inner(settings.holdStyle);
    this.layer.append(fx);
    setTimeout(() => fx.remove(), 500);
  }

  private build(): void {
    const style = settings.holdStyle;
    if (style === this.style) return;
    this.style = style;
    this.el.className = `hold-fx hold-${style}`;
    this.el.innerHTML = this.inner(style);
  }

  private inner(style: string): string {
    switch (style) {
      case 'swords':
        return '<div class="hold-icon">⚔️</div><div class="hold-bar"><div class="hold-fill"></div></div>';
      case 'ring':
        return '<div class="hold-ringfill"></div>';
      default:
        // Sikte: fyra hörn som dras ihop mot fingret.
        return '<i class="c tl"></i><i class="c tr"></i><i class="c bl"></i><i class="c br"></i><div class="hold-icon">⚔️</div>';
    }
  }
}
