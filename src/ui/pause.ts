// Paus: ❚❚ bredvid ⚙ stannar matchen (även motståndaren). Kameran, minikartan, markering, infobladet och
// ordrar fungerar som vanligt medan det är pausat – ordrarna utförs när spelet fortsätter.

import { settings } from '../settings';

export class Pause {
  private on = false;
  private readonly button: HTMLButtonElement;
  private readonly sign: HTMLButtonElement;

  constructor(host: HTMLElement) {
    this.button = document.createElement('button');
    this.button.className = 'pause-btn';
    this.sign = document.createElement('button');
    this.sign.className = 'pause-sign';
    this.sign.textContent = '❚❚ Pausat – fortsätt';
    host.append(this.button, this.sign);
    for (const el of [this.button, this.sign]) {
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.toggle();
        navigator.vibrate?.(8);
      });
    }
    this.show();
  }

  get active(): boolean {
    return this.on;
  }

  toggle(): void {
    this.set(!this.on);
  }

  set(on: boolean): void {
    if (on === this.on) return;
    this.on = on;
    this.show();
  }

  /** Stridslabbet har egna knappar för paus. */
  update(available: boolean): void {
    if (!available) this.set(false);
    const hide = !available || !settings.pauseButton;
    if (this.button.hidden !== hide) this.button.hidden = hide;
  }

  private show(): void {
    this.button.textContent = this.on ? '▶' : '❚❚';
    this.button.setAttribute('aria-label', this.on ? 'Fortsätt' : 'Pausa');
    this.button.classList.toggle('on', this.on);
    this.sign.hidden = !this.on;
  }
}
