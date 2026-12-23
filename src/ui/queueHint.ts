// "⇧ Kö" ovanför vänster tumme medan den hålls på skärmen: ordrar med höger tumme läggs i kön (som shift i AoE2).

import type { LeftHold } from '../input/zones';

/** Visas först efter en stund, så att ett vanligt tryck eller en box inte blinkar till. */
const SHOW_AFTER_MS = 180;

export class QueueHint {
  private readonly el: HTMLDivElement;
  private id: number | null = null;
  private since = 0;
  visible = false;

  constructor(layer: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'queue-hint';
    this.el.textContent = '⇧ Kö';
    layer.append(this.el);
  }

  update(hold: LeftHold | null, now: number): void {
    if (hold && hold.id !== this.id) this.since = now;
    this.id = hold?.id ?? null;
    const show = !!hold && now - this.since >= SHOW_AFTER_MS;
    if (show && !this.visible) navigator.vibrate?.(8);
    this.visible = show;
    this.el.style.display = show ? 'block' : 'none';
    if (!hold || !show) return;
    this.el.style.left = `${Math.max(40, hold.x)}px`;
    this.el.style.top = `${Math.max(40, hold.y - 48)}px`;
  }
}
