// Höger tumme panorerar som Google Maps i styrsystemet "Korshår + panorera med höger tumme".
// Får sina beröringar från inmatningsroutern (bara sådana som börjar i panoreringsytan till höger).
// Dra = kartan följer tummen (förstärkt), snärt = glidning, snabbt tryck = onTap (som joystickytans tryck).

import { settings, panShiftX, panSignX, panSignZ } from '../settings';
import type { CameraRig } from '../render/cameraRig';
import { TAP_MAX_MOVE_PX, tapMaxSeconds } from './zones';
import * as THREE from 'three';

/** Glidfarten mäts över tummens senaste så här många ms. */
const FLICK_WINDOW_MS = 100;
/** Kortaste mätfönstret (s), så att ett enda ryck inte ger en fartstopp. */
const FLICK_MIN_SPAN_S = 0.05;
/** Har tummen stått still så här länge innan den lyftes blir det ingen glidning. */
const FLICK_STALE_MS = 60;
/** Glider kartan fortare än så här (rutor/s) när tummen sätts ner bromsar trycket bara. */
const BRAKE_SPEED = 2;

export class ThumbPan {
  private pointerId: number | null = null;
  private startX = 0;
  private startY = 0;
  private startTime = 0;
  private lastX = 0;
  private lastY = 0;
  private engaged = false;
  private braked = false;
  private hist: { x: number; y: number; t: number }[] = [];
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();

  constructor(
    private readonly rig: CameraRig,
    private readonly onTap: (x: number, y: number, t: number) => void,
    private readonly onPan: () => void,
  ) {}

  get active(): boolean {
    return this.pointerId !== null;
  }

  down(e: PointerEvent): void {
    this.pointerId = e.pointerId;
    this.startX = this.lastX = e.clientX;
    this.startY = this.lastY = e.clientY;
    this.startTime = e.timeStamp;
    this.engaged = false;
    // Ett tryck medan kartan glider bromsar bara (ger ingen order).
    this.braked = this.rig.speed() > BRAKE_SPEED;
    this.rig.stopGlide();
    this.hist = [{ x: e.clientX, y: e.clientY, t: e.timeStamp }];
  }

  move(e: PointerEvent): void {
    if (e.pointerId !== this.pointerId) return;
    if (!this.engaged && Math.hypot(e.clientX - this.startX, e.clientY - this.startY) > TAP_MAX_MOVE_PX) {
      this.engaged = true;
      this.onPan();
    }
    this.hist.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
    if (this.hist.length > 24) this.hist.shift();
    if (this.engaged) {
      // Markpunkterna under tummens förra och nuvarande läge = rörelsen 1:1, sedan förstärkning.
      const sx = panShiftX(this.lastX);
      const a = this.rig.screenToGround(this.lastX + sx, this.lastY, this.a);
      const b = this.rig.screenToGround(e.clientX + sx, e.clientY, this.b);
      if (a && b) this.rig.panBy((a.x - b.x) * settings.thumbPanGain * panSignX(), (a.z - b.z) * settings.thumbPanGain * panSignZ());
    }
    this.lastX = e.clientX;
    this.lastY = e.clientY;
  }

  up(e: PointerEvent): void {
    if (e.pointerId !== this.pointerId) return;
    this.pointerId = null;
    if (e.type !== 'pointerup') return;
    if (this.engaged) {
      const v = this.flickVelocity(e.timeStamp);
      if (v) this.rig.setGlide(v.x, v.z);
      return;
    }
    const dt = (e.timeStamp - this.startTime) / 1000;
    if (!this.braked && dt <= tapMaxSeconds()) this.onTap(e.clientX, e.clientY, e.timeStamp);
  }

  reset(): void {
    this.pointerId = null;
    this.engaged = false;
  }

  /** Tummen ligger still i ytan (inte panorerat, inte bromsat): kan bli ett långt tryck = anfall-gå. */
  holdCandidate(): { id: number; x: number; y: number; t: number } | null {
    if (this.pointerId === null || this.engaged || this.braked) return null;
    return { id: this.pointerId, x: this.startX, y: this.startY, t: this.startTime };
  }

  /** Glidhastighet (rutor/s) när tummen lyfts, eller null om det inte var en snärt. */
  private flickVelocity(now: number): { x: number; z: number } | null {
    if (!settings.panInertia) return null;
    const h = this.hist;
    const last = h[h.length - 1];
    if (!last || h.length < 2 || now - last.t > FLICK_STALE_MS) return null;
    let i = h.length - 1;
    while (i > 0 && last.t - h[i - 1].t <= FLICK_WINDOW_MS) i--;
    if (i === h.length - 1) i--;
    const old = h[i];
    const span = Math.max(FLICK_MIN_SPAN_S, (last.t - old.t) / 1000);
    const vx = (last.x - old.x) / span;
    const vy = (last.y - old.y) / span;
    if (Math.hypot(vx, vy) < settings.glideMinSpeed) return null;
    const sx = panShiftX(last.x);
    const a = this.rig.screenToGround(last.x + sx, last.y, this.a);
    const b = this.rig.screenToGround(last.x + sx + vx * 0.1, last.y + vy * 0.1, this.b);
    if (!a || !b) return null;
    const k = (settings.thumbPanGain / 0.1) * settings.glideStrength;
    let x = (a.x - b.x) * k * panSignX();
    let z = (a.z - b.z) * k * panSignZ();
    const speed = Math.hypot(x, z);
    if (speed > settings.glideMaxSpeed) {
      x *= settings.glideMaxSpeed / speed;
      z *= settings.glideMaxSpeed / speed;
    }
    return { x, z };
  }
}
