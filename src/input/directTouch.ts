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

export class DirectTouch {
  private fingers = new Map<number, Finger>();
  private mode: Mode = 'idle';
  private wasGliding = false;
  private anchor: THREE.Vector3 | null = null;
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
    this.anchor = null;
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
      this.anchor = this.groundUnderCentroid(new THREE.Vector3());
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
        if (!this.anchor) break;
        const g = this.groundUnderCentroid(this.tmp);
        if (!g) break;
        const dx = this.anchor.x - g.x;
        const dz = this.anchor.z - g.z;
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
        if (!cancelled && rect) this.ctrl.selectRect(rect, true);
        this.mode = 'idle';
        break;
      case 'ghostDrag':
        this.mode = 'idle';
        break;
      case 'pan':
        // Panoreringen slutar när första fingret lyfts (två tummar släpper aldrig exakt samtidigt).
        if (!cancelled) this.startGlide(e.timeStamp);
        this.anchor = null;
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

  private groundUnderCentroid(out: THREE.Vector3): THREE.Vector3 | null {
    let x = 0;
    let y = 0;
    for (const f of this.fingers.values()) {
      x += f.x;
      y += f.y;
    }
    const n = this.fingers.size;
    return this.rig.screenToGround(x / n, y / n, out);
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
