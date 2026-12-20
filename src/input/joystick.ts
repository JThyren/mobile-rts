// Kamerajoystick för höger tumme. Får sina beröringar från inmatningsroutern
// (bara sådana som börjar i joystickzonen). Ett snabbt tryck utan dragning = onTap.

import { settings } from '../settings';
import type { MoveInput } from '../render/cameraRig';
import { joyRect, TAP_MAX_MOVE_PX, tapMaxSeconds } from './zones';

export class Joystick {
  private pointerId: number | null = null;
  private originX = 0;
  private originY = 0;
  private curX = 0;
  private curY = 0;
  private startX = 0;
  private startY = 0;
  private startTime = 0;
  private maxMove = 0;
  private readonly base: HTMLDivElement;
  private readonly knob: HTMLDivElement;

  constructor(layer: HTMLElement, private readonly onTap: (x: number, y: number, t: number) => void) {
    this.base = document.createElement('div');
    this.base.className = 'joy-base';
    this.knob = document.createElement('div');
    this.knob.className = 'joy-knob';
    this.base.appendChild(this.knob);
    layer.appendChild(this.base);
    this.refresh();
  }

  get active(): boolean {
    return this.pointerId !== null;
  }

  private fixedCenter(): [number, number] {
    const r = joyRect();
    const rad = settings.joyRadius;
    return [r.x1 - rad - 48, r.y1 - rad - 36];
  }

  down(e: PointerEvent): void {
    this.pointerId = e.pointerId;
    if (settings.joyPlacement === 'floating') {
      this.originX = e.clientX;
      this.originY = e.clientY;
    } else {
      [this.originX, this.originY] = this.fixedCenter();
    }
    this.curX = this.startX = e.clientX;
    this.curY = this.startY = e.clientY;
    this.startTime = e.timeStamp;
    this.maxMove = 0;
    this.refresh();
  }

  move(e: PointerEvent): void {
    if (e.pointerId !== this.pointerId) return;
    this.curX = e.clientX;
    this.curY = e.clientY;
    const moved = Math.hypot(this.curX - this.startX, this.curY - this.startY);
    if (moved > TAP_MAX_MOVE_PX && this.maxMove <= TAP_MAX_MOVE_PX && settings.joyHaptics) navigator.vibrate?.(8);
    this.maxMove = Math.max(this.maxMove, moved);
    this.refresh();
  }

  up(e: PointerEvent): void {
    if (e.pointerId !== this.pointerId) return;
    this.pointerId = null;
    const dt = (e.timeStamp - this.startTime) / 1000;
    if (e.type === 'pointerup' && dt <= tapMaxSeconds() && this.maxMove <= TAP_MAX_MOVE_PX && settings.joyTapOrder) {
      this.onTap(e.clientX, e.clientY, e.timeStamp);
    }
    this.refresh();
  }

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

  /** Ritar joysticken. */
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
