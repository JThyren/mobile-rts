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
  /** Fingrets senaste lägen (för glidningens hastighet). */
  hist: { t: number; x: number; y: number }[];
}

/** Glidhastighet över denna gräns räknas som "kartan rör sig" – trycket bromsar då bara. */
const BRAKE_SPEED = 1.5;
/** Glidningens hastighet mäts över fingrets senaste rörelse under så här lång tid (ms). */
const FLICK_WINDOW_MS = 100;
/** Kortaste tid hastigheten delas med (s) – ett enstaka ryck ger då ingen hastighetstopp. */
const FLICK_MIN_SPAN_S = 0.05;
/** Stod fingret still så här länge (ms) innan det lyftes blir det ingen glidning. */
const FLICK_STALE_MS = 60;
/** Ett finger som hållit sig inom darrningsradien så här länge (ms) blir ett ankare. */
const ANCHOR_REST_MS = 200;

export class DirectTouch {
  private fingers = new Map<number, Finger>();
  private mode: Mode = 'idle';
  private wasGliding = false;
  private readonly tmp = new THREE.Vector3();
  private readonly tmp2 = new THREE.Vector3();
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
      hist: [{ t, x, y }],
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
    // Glidningen räknas ut medan fingret fortfarande finns med (rör sig båda fingrarna delar de på farten).
    const glide = this.mode === 'pan' && e.type === 'pointerup' ? this.flickVelocity(e.timeStamp) : null;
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
        if (glide) this.rig.setGlide(glide.x, glide.z);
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
    f.panX = f.restX = f.x;
    f.panY = f.restY = f.y;
    f.restT = now;
    f.engaged = false;
    f.hist = [{ t: now, x: f.x, y: f.y }];
  }

  /** Fingret rör sig just nu (och är alltså inte ett ankare). */
  private isDriving(f: Finger, now: number): boolean {
    return f.engaged && now - f.restT <= ANCHOR_REST_MS;
  }

  /** Flyttar kartan med ett fingers egen rörelse. */
  private panWith(f: Finger, now: number): void {
    f.hist.push({ t: now, x: f.x, y: f.y });
    if (f.hist.length > 20) f.hist.shift();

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
    const gain = settings.panGain * weight;
    this.rig.panBy((a.x - b.x) * gain, (a.z - b.z) * gain);
  }

  /**
   * Kamerans glidhastighet (rutor/s) när ett finger lyfts, eller null om det inte var en snärt.
   * Mäts över fingrarnas senaste ~0,1 s så att ett litet ryck när tummen rullar av skärmen
   * inte ger en hastighetstopp. Lugna rörelser under "minsta snärt" glider inte alls.
   */
  private flickVelocity(now: number): { x: number; z: number } | null {
    if (!settings.panInertia) return null;
    let sx = 0;
    let sz = 0;
    let sumPx = 0;
    let n = 0;
    for (const f of this.fingers.values()) {
      if (!this.isDriving(f, now)) continue;
      const h = f.hist;
      const last = h[h.length - 1];
      if (now - last.t > FLICK_STALE_MS) continue;
      let i = h.length - 1;
      while (i > 0 && last.t - h[i - 1].t <= FLICK_WINDOW_MS) i--;
      if (i === h.length - 1 && i > 0) i--;
      const old = h[i];
      const span = Math.max(FLICK_MIN_SPAN_S, (last.t - old.t) / 1000);
      const vx = (last.x - old.x) / span;
      const vy = (last.y - old.y) / span;
      // Skärmhastighet → markhastighet vid fingret (samma kamera), med panoreringens förstärkning.
      const a = this.rig.screenToGround(last.x, last.y, this.tmp);
      const b = this.rig.screenToGround(last.x + vx * 0.1, last.y + vy * 0.1, this.tmp2);
      if (!a || !b) continue;
      sx += ((a.x - b.x) / 0.1) * settings.panGain;
      sz += ((a.z - b.z) / 0.1) * settings.panGain;
      sumPx += Math.hypot(vx, vy);
      n++;
    }
    if (n === 0 || sumPx / n < settings.glideMinSpeed) return null;
    let x = (sx / n) * settings.glideStrength;
    let z = (sz / n) * settings.glideStrength;
    const speed = Math.hypot(x, z);
    if (speed > settings.glideMaxSpeed) {
      x *= settings.glideMaxSpeed / speed;
      z *= settings.glideMaxSpeed / speed;
    }
    return { x, z };
  }
}
