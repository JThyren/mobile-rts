// Direkt styrsystem:
// - två fingrar = panorera. Varje finger flyttar kartan med sin egen rörelse:
//   en tumme kan vila som "ankare" medan den andra styr (full fart), eller båda röra sig åt samma håll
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
  // --- panorering, per finger ---
  /** Där kartan senast flyttades till för det här fingret. */
  panX: number;
  panY: number;
  /** Viloläge: fingret räknas som stillastående så länge det håller sig inom darrningsradien härifrån. */
  restX: number;
  restY: number;
  restT: number;
  /** Fingret rör sig (styr) – annars är det ett ankare vars darrningar ignoreras. */
  engaged: boolean;
  /** Utjämnad hastighet i px/s (för acceleration). */
  speed: number;
  lastX: number;
  lastY: number;
  lastT: number;
}

/** Glidhastighet över denna gräns räknas som "kartan rör sig" – trycket bromsar då bara. */
const BRAKE_SPEED = 1.5;
/** Acceleration: under denna fingerhastighet (px/s) gäller bara grundförstärkningen. */
const ACCEL_START_PX_S = 150;
/** Acceleration: förstärkningen blir högst så här många gånger grundförstärkningen. */
const ACCEL_MAX_FACTOR = 5;
/** Ett finger som hållit sig inom darrningsradien så här länge (ms) blir ett ankare. */
const ANCHOR_REST_MS = 200;

export class DirectTouch {
  private fingers = new Map<number, Finger>();
  private mode: Mode = 'idle';
  private wasGliding = false;
  private readonly tmp = new THREE.Vector3();
  private readonly tmp2 = new THREE.Vector3();
  private samples: { t: number; dx: number; dz: number }[] = [];
  private readonly el: HTMLDivElement;

  constructor(layer: HTMLElement, private readonly rig: CameraRig, private readonly ctrl: Controller) {
    this.el = document.createElement('div');
    this.el.className = 'box-select';
    layer.appendChild(this.el);
  }

  reset(): void {
    this.fingers.clear();
    this.mode = 'idle';
    this.el.style.display = 'none';
  }

  down(e: PointerEvent): void {
    const x = e.clientX;
    const y = e.clientY;
    const t = e.timeStamp;
    const f: Finger = {
      x, y, startX: x, startY: y, t,
      panX: x, panY: y, restX: x, restY: y, restT: t, engaged: false,
      speed: 0, lastX: x, lastY: y, lastT: t,
    };
    this.fingers.set(e.pointerId, f);
    if (this.fingers.size === 1) {
      this.wasGliding = this.rig.speed() > BRAKE_SPEED;
      this.rig.stopGlide();
      this.mode = 'single';
      return;
    }
    // Ett finger till sätts ner: kartan slutar glida (t.ex. styrtummen tas om medan ankaret vilar).
    this.rig.stopGlide();
    if (this.mode !== 'pan') {
      // Det som första fingret höll på med avbryts; alla fingrar börjar panorera härifrån.
      this.mode = 'pan';
      this.samples = [];
      for (const o of this.fingers.values()) this.resetPanTracking(o, t);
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
      case 'pan':
        this.panWith(f, e.timeStamp);
        break;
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
        // Panoreringen slutar när första fingret lyfts. Lyftes styrtummen i rörelse glider kartan vidare.
        if (!cancelled) this.startGlide(e.timeStamp);
        // Finger som är kvar (ankaret) ignoreras tills det lyfts – eller tills ett finger till sätts ner.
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

  private resetPanTracking(f: Finger, now: number): void {
    f.panX = f.restX = f.lastX = f.x;
    f.panY = f.restY = f.lastY = f.y;
    f.restT = f.lastT = now;
    f.engaged = false;
    f.speed = 0;
  }

  /** Fingret rör sig just nu (och är alltså inte ett ankare). */
  private isDriving(f: Finger, now: number): boolean {
    return f.engaged && now - f.restT <= ANCHOR_REST_MS;
  }

  /** Flyttar kartan med ett fingers egen rörelse. */
  private panWith(f: Finger, now: number): void {
    const dt = Math.max(1, now - f.lastT) / 1000;
    const step = Math.hypot(f.x - f.lastX, f.y - f.lastY);
    f.speed += (step / dt - f.speed) * Math.min(1, dt / 0.05);
    f.lastX = f.x;
    f.lastY = f.y;
    f.lastT = now;

    // Ankare eller styrfinger? Små darrningar inom radien räknas inte som rörelse.
    if (Math.hypot(f.x - f.restX, f.y - f.restY) > settings.panAnchorSlop) {
      f.restX = f.x;
      f.restY = f.y;
      f.restT = now;
      f.engaged = true;
    } else if (now - f.restT > ANCHOR_REST_MS) {
      // Fingret har vilat: det är ett ankare och darrningen sväljs.
      f.engaged = false;
      f.panX = f.x;
      f.panY = f.y;
    }
    if (!f.engaged) return;

    // Rör sig flera fingrar samtidigt delar de på rörelsen (= mittpunkten, som förut).
    // Styr ett finger ensamt (andra vilar) får det full fart.
    let driving = 1;
    for (const o of this.fingers.values()) if (o !== f && this.isDriving(o, now)) driving++;
    const weight = 1 / driving;

    // Markpunkterna under fingrets förra och nuvarande läge (samma kamera) = rörelsen 1:1.
    const a = this.rig.screenToGround(f.panX, f.panY, this.tmp);
    const b = this.rig.screenToGround(f.x, f.y, this.tmp2);
    f.panX = f.x;
    f.panY = f.y;
    if (!a || !b) return;
    const gain = this.panGain(f.speed) * weight;
    const dx = (a.x - b.x) * gain;
    const dz = (a.z - b.z) * gain;
    this.rig.panBy(dx, dz);
    this.samples.push({ t: now, dx, dz });
    if (this.samples.length > 24) this.samples.shift();
  }

  /**
   * Hur mycket längre kameran rör sig än fingret.
   * - none: 1:1, kartan följer fingret exakt
   * - linear: fast förstärkning
   * - accel: förstärkningen växer med fingrets hastighet (som en muspekare)
   */
  private panGain(fingerSpeed: number): number {
    switch (settings.panGainMode) {
      case 'none':
        return 1;
      case 'linear':
        return settings.panGain;
      default: {
        const extra = Math.max(0, fingerSpeed - ACCEL_START_PX_S) / 1000;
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
