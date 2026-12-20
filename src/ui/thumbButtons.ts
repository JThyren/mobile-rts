// Tumknappar vid vänster kant:
// - Kö (som shift i AoE2): håll med vänster tumme, så läggs ordrar i kö (gå hit, sen hit, sen hit).
// - Avmarkera: stor knapp som syns medan något är markerat.

import { settings } from '../settings';
import type { Controller } from '../game/controller';

export class ThumbButtons {
  private readonly queue: HTMLButtonElement;
  private readonly deselect: HTMLButtonElement;
  private queuePointer: number | null = null;

  constructor(host: HTMLElement, private readonly ctrl: Controller) {
    this.queue = document.createElement('button');
    this.queue.className = 'thumb-btn queue-btn';
    this.queue.innerHTML = '<span class="icon">⤵︎</span><span class="label">Kö</span>';
    this.deselect = document.createElement('button');
    this.deselect.className = 'thumb-btn deselect-btn';
    this.deselect.innerHTML = '<span class="icon">⊘</span><span class="label">Avmarkera</span>';
    host.append(this.queue, this.deselect);

    // Kö: gäller så länge tummen är kvar (pekaren fångas, så den släpps även utanför knappen).
    this.queue.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.queue.setPointerCapture(e.pointerId);
      this.queuePointer = e.pointerId;
      this.ctrl.queueHeld = true;
      navigator.vibrate?.(8);
    });
    const release = (e: PointerEvent) => {
      if (e.pointerId !== this.queuePointer) return;
      this.queuePointer = null;
      this.ctrl.queueHeld = false;
    };
    this.queue.addEventListener('pointerup', release);
    this.queue.addEventListener('pointercancel', release);
    this.queue.addEventListener('lostpointercapture', release);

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
    // Kö-knappen behövs bara när det finns enheter att ge ordrar till.
    const showQueue = settings.queueButton && this.ctrl.selection.size > 0;
    place(this.queue, showQueue, settings.queueButtonSize, settings.queueButtonY * h);
    this.queue.classList.toggle('held', this.ctrl.queueHeld);
    if (!showQueue && this.ctrl.queueHeld && this.queuePointer === null) this.ctrl.queueHeld = false;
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
