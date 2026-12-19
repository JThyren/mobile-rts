// Kamerajoystick för höger tumme. Lyssnar på hela inmatningslagret men tar bara
// beröringar som börjar i joystickzonen (höger del av skärmen).

import { settings } from '../settings';
import type { MoveInput } from '../render/cameraRig';

export class Joystick {
  private pointerId: number | null = null;
  private originX = 0;
  private originY = 0;
  private curX = 0;
  private curY = 0;
  private readonly base: HTMLDivElement;
  private readonly knob: HTMLDivElement;

  constructor(private readonly layer: HTMLElement) {
    this.base = document.createElement('div');
    this.base.className = 'joy-base';
    this.knob = document.createElement('div');
    this.knob.className = 'joy-knob';
    this.base.appendChild(this.knob);
    layer.appendChild(this.base);

    layer.addEventListener('pointerdown', this.onDown);
    layer.addEventListener('pointermove', this.onMove);
    layer.addEventListener('pointerup', this.onUp);
    layer.addEventListener('pointercancel', this.onUp);
    this.refresh();
  }

  get active(): boolean {
    return this.pointerId !== null;
  }

  /** Höger zons vänstra kant, i pixlar. */
  zoneLeft(): number {
    return window.innerWidth * (1 - settings.joyZoneWidth);
  }

  private fixedCenter(): [number, number] {
    const r = settings.joyRadius;
    return [window.innerWidth - r - 48, window.innerHeight - r - 40];
  }

  private onDown = (e: PointerEvent) => {
    if (this.pointerId !== null) return;
    if (e.clientX < this.zoneLeft()) return; // vänster zon hör till box-select (M1)
    this.pointerId = e.pointerId;
    this.layer.setPointerCapture(e.pointerId);
    if (settings.joyPlacement === 'floating') {
      this.originX = e.clientX;
      this.originY = e.clientY;
    } else {
      [this.originX, this.originY] = this.fixedCenter();
    }
    this.curX = e.clientX;
    this.curY = e.clientY;
    if (settings.joyHaptics) navigator.vibrate?.(8);
    this.refresh();
  };

  private onMove = (e: PointerEvent) => {
    if (e.pointerId !== this.pointerId) return;
    this.curX = e.clientX;
    this.curY = e.clientY;
    this.refresh();
  };

  private onUp = (e: PointerEvent) => {
    if (e.pointerId !== this.pointerId) return;
    this.pointerId = null;
    this.refresh();
  };

  /** Aktuell styrning, med dödzon och normalisering. */
  read(): MoveInput {
    if (this.pointerId === null) return { dirX: 0, dirY: 0, magnitude: 0 };
    const dx = this.curX - this.originX;
    const dy = this.curY - this.originY;
    const len = Math.hypot(dx, dy);
    const m = Math.min(1, len / settings.joyRadius);
    const dz = settings.joyDeadzone;
    if (m <= dz || len === 0) return { dirX: 0, dirY: 0, magnitude: 0 };
    return { dirX: dx / len, dirY: dy / len, magnitude: (m - dz) / (1 - dz) };
  }

  /** Ritar joysticken. Anropas när läget eller inställningar ändras. */
  refresh(): void {
    const r = settings.joyRadius;
    const showIdle = settings.joyPlacement === 'fixed';
    const visible = this.pointerId !== null || showIdle;
    const [cx, cy] = this.pointerId !== null ? [this.originX, this.originY] : this.fixedCenter();
    this.base.style.display = visible ? 'block' : 'none';
    this.base.style.width = this.base.style.height = `${r * 2}px`;
    this.base.style.left = `${cx - r}px`;
    this.base.style.top = `${cy - r}px`;
    this.base.classList.toggle('active', this.pointerId !== null);

    let kx = 0;
    let ky = 0;
    if (this.pointerId !== null) {
      const dx = this.curX - this.originX;
      const dy = this.curY - this.originY;
      const len = Math.hypot(dx, dy);
      const f = len > r ? r / len : 1;
      kx = dx * f;
      ky = dy * f;
    }
    this.knob.style.transform = `translate(${kx}px, ${ky}px)`;
  }
}
