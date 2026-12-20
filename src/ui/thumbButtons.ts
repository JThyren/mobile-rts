// Tumknapp vid vänster kant: stor Avmarkera-knapp som syns medan något är markerat.
// (Kö-knappen som shift i AoE2 är borttagen – den var i vägen för vänster tumme.)

import { settings } from '../settings';
import type { Controller } from '../game/controller';

export class ThumbButtons {
  private readonly deselect: HTMLButtonElement;

  constructor(host: HTMLElement, private readonly ctrl: Controller) {
    this.deselect = document.createElement('button');
    this.deselect.className = 'thumb-btn deselect-btn';
    this.deselect.innerHTML = '<span class="icon">⊘</span><span class="label">Avmarkera</span>';
    host.append(this.deselect);

    // Avmarkera på pointerdown: direkt, och missas inte om tummen glider lite.
    this.deselect.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (this.ctrl.ghost) this.ctrl.cancelGhost();
      else if (this.ctrl.peekBuilding !== null) this.ctrl.closePanel();
      else this.ctrl.deselect();
      navigator.vibrate?.(8);
    });
  }

  update(): void {
    const h = window.innerHeight;
    const hasSel = this.ctrl.selection.size > 0 || this.ctrl.structure() !== undefined;
    place(this.deselect, settings.deselectButton && hasSel, settings.deselectSize, settings.deselectY * h);
  }
}

function place(el: HTMLElement, show: boolean, size: number, centerY: number): void {
  el.style.display = show ? 'flex' : 'none';
  if (!show) return;
  el.style.width = el.style.height = `${size}px`;
  el.style.top = `${centerY - size / 2}px`;
  el.style.fontSize = `${Math.round(size * 0.36)}px`;
}
