// Box-select med vänster tumme: tummen drar på box-ytan, boxen ritas vid korshåret.

import * as THREE from 'three';
import { settings } from '../settings';
import type { CameraRig } from '../render/cameraRig';
import { tapMaxSeconds, type LeftHold, type Rect } from './zones';

export type BoxResult = { type: 'tap'; downAt: number } | { type: 'box'; rect: Rect } | { type: 'none' };

export class BoxSelect {
  private pointerId: number | null = null;
  private startX = 0;
  private startY = 0;
  private curX = 0;
  private curY = 0;
  private startTime = 0;
  private maxMove = 0;
  /** onStart har anropats för den här boxen. */
  private began = false;
  private anchor = new THREE.Vector3();
  private readonly el: HTMLDivElement;

  constructor(layer: HTMLElement, private readonly rig: CameraRig, private readonly onStart: (x: number, y: number, downAt: number) => void) {
    this.el = document.createElement('div');
    this.el.className = 'box-select';
    layer.appendChild(this.el);
  }

  get active(): boolean {
    return this.pointerId !== null;
  }

  down(e: PointerEvent): void {
    this.pointerId = e.pointerId;
    this.startX = this.curX = e.clientX;
    this.startY = this.curY = e.clientY;
    this.startTime = e.timeStamp;
    this.maxMove = 0;
    this.began = false;
    this.rig.crosshairGroundPoint(this.anchor);
  }

  move(e: PointerEvent): void {
    if (e.pointerId !== this.pointerId) return;
    this.curX = e.clientX;
    this.curY = e.clientY;
    this.maxMove = Math.max(this.maxMove, Math.hypot(this.curX - this.startX, this.curY - this.startY));
    if (!this.began && this.maxMove >= settings.padBoxMin) {
      this.began = true;
      this.onStart(this.startX, this.startY, this.startTime);
    }
  }

  up(e: PointerEvent): BoxResult {
    if (e.pointerId !== this.pointerId) return { type: 'none' };
    const rect = this.currentRect();
    this.pointerId = null;
    this.el.style.display = 'none';
    if (e.type !== 'pointerup') return { type: 'none' };
    const dt = (e.timeStamp - this.startTime) / 1000;
    // Kortare drag än padBoxMin = ett tryck (inte en box), så att tryck och box inte stör varandra.
    if (this.maxMove < settings.padBoxMin) return dt <= tapMaxSeconds() ? { type: 'tap', downAt: this.startTime } : { type: 'none' };
    return rect ? { type: 'box', rect } : { type: 'none' };
  }

  /** Tummen ligger still på box-ytan (ingen box påbörjad): kan bli ett långt tryck = anfall-gå. */
  holdCandidate(): { id: number; x: number; y: number; t: number } | null {
    if (this.pointerId === null || this.maxMove >= settings.padBoxMin) return null;
    return { id: this.pointerId, x: this.startX, y: this.startY, t: this.startTime };
  }

  /** Vänster tumme vilar på box-ytan (håll = kö), eller null. */
  leftHold(): LeftHold | null {
    if (this.pointerId === null || this.maxMove >= settings.padBoxMin) return null;
    return { id: this.pointerId, x: this.curX, y: this.curY };
  }

  /** Boxen i skärmkoordinater just nu (räknas om varje bildruta eftersom kameran kan röra sig). */
  currentRect(): Rect | null {
    if (this.pointerId === null || this.maxMove < settings.padBoxMin) return null;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const cx = w / 2;
    const cy = h / 2;
    const dx = (this.curX - this.startX) * settings.boxGain;
    const dy = (this.curY - this.startY) * settings.boxGain;
    if (settings.boxMode === 'centered') {
      return { x0: cx - Math.abs(dx), y0: cy - Math.abs(dy), x1: cx + Math.abs(dx), y1: cy + Math.abs(dy) };
    }
    let ax = cx;
    let ay = cy;
    if (settings.boxWorldAnchor) {
      const p = this.anchor.clone().project(this.rig.camera);
      ax = ((p.x + 1) / 2) * w;
      ay = ((1 - p.y) / 2) * h;
    }
    const bx = cx + dx;
    const by = cy + dy;
    return { x0: Math.min(ax, bx), y0: Math.min(ay, by), x1: Math.max(ax, bx), y1: Math.max(ay, by) };
  }

  /** Ritar boxen. Anropas varje bildruta. */
  draw(): Rect | null {
    const r = this.currentRect();
    if (!r) {
      this.el.style.display = 'none';
      return null;
    }
    this.el.style.display = 'block';
    this.el.style.left = `${r.x0}px`;
    this.el.style.top = `${r.y0}px`;
    this.el.style.width = `${r.x1 - r.x0}px`;
    this.el.style.height = `${r.y1 - r.y0}px`;
    return r;
  }
}
