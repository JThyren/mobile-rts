// Direkt styrsystem:
// - två fingrar som drar åt samma håll = panorera (kartan följer fingrarna, glider efteråt)
// - ett finger som drar = box-select direkt på skärmen (eller flytta spökbyggnaden)
// - snabbt tryck = markera enhet / order / placera byggnad (via Controller.directTap)
// - ett tryck när kartan glider bromsar bara

import * as THREE from 'three';
import { settings } from '../settings';
import type { CameraRig } from '../render/cameraRig';
import type { Controller } from '../game/controller';
import { TAP_MAX_MOVE_PX, tapMaxSeconds, type Rect } from './zones';

type Mode = 'idle' | 'single' | 'box' | 'ghostDrag' | 'pan' | 'consumed';

interface Finger {
  x: number;
  y: number;
  startX: number;
  startY: number;
  t: number;
}

/** Glidhastighet över denna gräns räknas som "kartan rör sig" – trycket bromsar då bara. */
const BRAKE_SPEED = 1.5;
/** Acceleration: under denna fingerhastighet (px/s) gäller bara grundförstärkningen. */
const ACCEL_START_PX_S = 150;
/** Acceleration: förstärkningen blir högst så här många gånger grundförstärkningen. */
const ACCEL_MAX_FACTOR = 5;

export class DirectTouch {
  private fingers = new Map<number, Finger>();
  private mode: Mode = 'idle';
  private wasGliding = false;
  /** Fingrarnas mittpunkt vid förra rörelsen (skärmpixlar). */
  private prevCentroid: { x: number; y: number; t: number } | null = null;
  /** Utjämnad fingerhastighet i px/s (för acceleration). */
  private fingerSpeed = 0;
  private readonly tmp2 = new THREE.Vector3();
  private samples: { t: number; dx: number; dz: number }[] = [];
  private readonly el: HTMLDivElement;
  private readonly tmp = new THREE.Vector3();

  constructor(layer: HTMLElement, private readonly rig: CameraRig, private readonly ctrl: Controller) {
    this.el = document.createElement('div');
    this.el.className = 'box-select';
    layer.appendChild(this.el);
  }

  reset(): void {
    this.fingers.clear();
    this.mode = 'idle';
    this.prevCentroid = null;
    this.el.style.display = 'none';
  }

  down(e: PointerEvent): void {
    this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, t: e.timeStamp });
    if (this.fingers.size === 1) {
      this.wasGliding = this.rig.speed() > BRAKE_SPEED;
      this.rig.stopGlide();
      this.mode = 'single';
    } else if (this.fingers.size === 2) {
      // Andra fingret tar över: det som första fingret höll på med avbryts.
      this.mode = 'pan';
      this.samples = [];
      this.fingerSpeed = 0;
      this.prevCentroid = { ...this.centroid(), t: e.timeStamp };
    }
  }

  move(e: PointerEvent): void {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    f.x = e.clientX;
    f.y = e.clientY;

    switch (this.mode) {
      case 'single':
        if (Math.hypot(f.x - f.startX, f.y - f.startY) > TAP_MAX_MOVE_PX) {
          this.mode = this.ctrl.ghost ? 'ghostDrag' : 'box';
          if (this.mode === 'ghostDrag') this.ctrl.moveGhostToScreen(f.x, f.y - settings.ghostOffset);
        }
        break;
      case 'ghostDrag':
        this.ctrl.moveGhostToScreen(f.x, f.y - settings.ghostOffset);
        break;
      case 'pan': {
        const prev = this.prevCentroid;
        if (!prev) break;
        const c = this.centroid();
        const dt = Math.max(1, e.timeStamp - prev.t) / 1000;
        const px = Math.hypot(c.x - prev.x, c.y - prev.y);
        // Markpunkterna under förra och nuvarande mittpunkt (samma kamera) = rörelsen 1:1.
        const a = this.rig.screenToGround(prev.x, prev.y, this.tmp);
        const b = this.rig.screenToGround(c.x, c.y, this.tmp2);
        this.prevCentroid = { x: c.x, y: c.y, t: e.timeStamp };
        if (!a || !b || px === 0) break;
        this.fingerSpeed += (px / dt - this.fingerSpeed) * Math.min(1, dt / 0.05);
        const gain = this.panGain();
        const dx = (a.x - b.x) * gain;
        const dz = (a.z - b.z) * gain;
        this.rig.panBy(dx, dz);
        this.samples.push({ t: e.timeStamp, dx, dz });
        if (this.samples.length > 12) this.samples.shift();
        break;
      }
    }
  }

  up(e: PointerEvent): void {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    const rect = this.currentRect();
    this.fingers.delete(e.pointerId);
    const cancelled = e.type !== 'pointerup';

    switch (this.mode) {
      case 'single': {
        const quick = (e.timeStamp - f.t) / 1000 <= tapMaxSeconds();
        if (!cancelled && quick && !this.wasGliding) this.ctrl.directTap(f.x, f.y, e.timeStamp);
        this.mode = 'idle';
        break;
      }
      case 'box':
        if (!cancelled && rect) this.ctrl.selectRect(rect);
        this.mode = 'idle';
        break;
      case 'ghostDrag':
        this.mode = 'idle';
        break;
      case 'pan':
        // Panoreringen slutar när första fingret lyfts (två tummar släpper aldrig exakt samtidigt).
        if (!cancelled) this.startGlide(e.timeStamp);
        this.prevCentroid = null;
        // Finger som är kvar ignoreras tills det också lyfts.
        this.mode = this.fingers.size === 0 ? 'idle' : 'consumed';
        break;
      case 'consumed':
        if (this.fingers.size === 0) this.mode = 'idle';
        break;
    }
    if (this.fingers.size === 0 && this.mode !== 'idle') this.mode = 'idle';
  }

  /** Boxen i skärmkoordinater, eller null. */
  currentRect(): Rect | null {
    if (this.mode !== 'box' || this.fingers.size !== 1) return null;
    const f = this.fingers.values().next().value!;
    return {
      x0: Math.min(f.startX, f.x),
      y0: Math.min(f.startY, f.y),
      x1: Math.max(f.startX, f.x),
      y1: Math.max(f.startY, f.y),
    };
  }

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

  private centroid(): { x: number; y: number } {
    let x = 0;
    let y = 0;
    for (const f of this.fingers.values()) {
      x += f.x;
      y += f.y;
    }
    const n = Math.max(1, this.fingers.size);
    return { x: x / n, y: y / n };
  }

  /**
   * Hur mycket längre kameran rör sig än fingrarna.
   * - none: 1:1, kartan följer fingrarna exakt
   * - linear: fast förstärkning
   * - accel: förstärkningen växer med fingrarnas hastighet (som en muspekare)
   */
  private panGain(): number {
    switch (settings.panGainMode) {
      case 'none':
        return 1;
      case 'linear':
        return settings.panGain;
      default: {
        const extra = Math.max(0, this.fingerSpeed - ACCEL_START_PX_S) / 1000;
        return settings.panGain * Math.min(ACCEL_MAX_FACTOR, 1 + settings.panAccel * extra);
      }
    }
  }

  private startGlide(now: number): void {
    if (!settings.panInertia || this.samples.length < 2) return;
    const last = this.samples[this.samples.length - 1];
    // Fingrarna stod stilla innan de lyftes: ingen glidning.
    if (now - last.t > 90) return;
    // Medelhastighet under fingrarnas sista ~120 ms i rörelse.
    const recent = this.samples.filter((s) => last.t - s.t <= 120);
    const first = recent[0];
    const span = (last.t - first.t) / 1000 + 1 / 60;
    if (span <= 0) return;
    let dx = 0;
    let dz = 0;
    for (const s of recent) {
      dx += s.dx;
      dz += s.dz;
    }
    this.rig.setGlide(dx / span, dz / span);
  }
}
