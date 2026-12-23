// Direkt styrsystem:
// - ett finger som drar i högra delen av skärmen = panorera (som Google Maps, för höger tumme)
// - två fingrar = panorera. Varje finger flyttar kartan med sin egen rörelse:
//   en tumme kan vila som "ankare" medan den andra styr (full fart), eller båda röra sig åt samma håll
// - ett finger som drar = box-select direkt på skärmen (eller flytta spökbyggnaden)
// - ett finger som hålls stilla vid skärmens kant = kantscroll (som i AoE2)
// - håll ett finger stilla (soldater markerade) = anfall-gå dit, eller anfall om det är en fiende
// - dubbeltryck och dra direkt = boxen tar bara villagers (när inget är markerat)
// - snabbt tryck = markera enhet / order / placera byggnad (via Controller.directTap)
// - snabbt tryck med vänster tumme = avmarkera (Controller.leftTap)
// - vänster tumme hålls stilla och höger trycker = köad order (som shift)
// - ett tryck när kartan glider bromsar bara

import * as THREE from 'three';
import { settings, edgeScheme, twoFingerPan, panShiftX, panSignX, panSignZ } from '../settings';
import type { CameraRig } from '../render/cameraRig';
import type { Controller } from '../game/controller';
import { TAP_MAX_MOVE_PX, tapMaxSeconds, type Rect, leftThumbAt, type LeftHold } from './zones';
import { HoldFx } from '../ui/holdFx';

type Mode = 'idle' | 'single' | 'box' | 'ghostDrag' | 'pan' | 'edge' | 'held' | 'consumed';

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
  /** Längsta avståndet från där fingret sattes ner. */
  moved: number;
  /** Långt tryck har redan gett anfall-gå (höger tumme medan vänster hålls). */
  fired?: boolean;
}

/** Så långt får vänster tumme glida medan den hålls (kö) och höger tumme trycker. */
const HOLDER_SLOP_PX = 30;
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
  mode: Mode = 'idle';
  /** Tryckdiagnos: vad senaste beröringen tolkades som (visas i infofältet om inställningen är på). */
  lastGesture = '';
  private wasGliding = false;
  /** Vänster tumme som sattes ner först och vilar (håll = kö). */
  private holder: number | null = null;
  private readonly tmp = new THREE.Vector3();
  private readonly tmp2 = new THREE.Vector3();
  private readonly el: HTMLDivElement;
  private readonly arrow: HTMLDivElement;
  private readonly holdFx: HoldFx;
  /** Kantscrollens uppstart 0..1. */
  private edgeRamp = 0;
  /** Panoreringen startades av ett finger i panoreringsytan till höger (egen förstärkning). */
  private thumbPan = false;

  constructor(layer: HTMLElement, private readonly rig: CameraRig, private readonly ctrl: Controller) {
    this.el = document.createElement('div');
    this.el.className = 'box-select';
    this.arrow = document.createElement('div');
    this.arrow.className = 'edge-arrow';
    this.arrow.textContent = '➤';
    layer.append(this.el, this.arrow);
    this.holdFx = new HoldFx(layer);
  }

  reset(): void {
    this.fingers.clear();
    this.holder = null;
    this.mode = 'idle';
    this.el.style.display = 'none';
    this.arrow.style.display = 'none';
    this.holdFx.hide();
  }

  down(e: PointerEvent): void {
    const x = e.clientX;
    const y = e.clientY;
    const t = e.timeStamp;
    const f: Finger = {
      x, y, startX: x, startY: y, t,
      panX: x, panY: y, restX: x, restY: y, restT: t, engaged: false,
      hist: [{ t, x, y }],
      moved: 0,
    };
    this.fingers.set(e.pointerId, f);
    if (this.fingers.size === 1) {
      this.wasGliding = this.rig.speed() > BRAKE_SPEED;
      this.rig.stopGlide();
      this.mode = 'single';
      this.holder = leftThumbAt(x) ? e.pointerId : null;
      this.ctrl.queueUsed = false;
      return;
    }
    // Vänster tumme hade börjat dra (box, spökbyggnad, kantscroll): då är det inget håll.
    if (this.mode !== 'single' && this.mode !== 'pan' && this.mode !== 'consumed') this.holder = null;
    // Ett finger till sätts ner: kartan slutar glida (t.ex. styrtummen tas om medan ankaret vilar).
    this.rig.stopGlide();
    if (!twoFingerPan()) {
      // Kantscroll och Joystick med fri box: två fingrar panorerar inte. Det första fingrets box/drag avbryts.
      this.mode = 'consumed';
      this.el.style.display = 'none';
      this.lastGesture = 'två fingrar (ingen panorering i det här styrsystemet)';
      return;
    }
    if (this.mode !== 'pan') {
      // Det som första fingret höll på med avbryts; alla fingrar börjar panorera härifrån.
      this.mode = 'pan';
      this.ctrl.stopFollow(); // man tar över kameran själv
      for (const o of this.fingers.values()) this.resetPanTracking(o, t);
    }
  }

  move(e: PointerEvent): void {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    f.x = e.clientX;
    f.y = e.clientY;
    f.moved = Math.max(f.moved, Math.hypot(f.x - f.startX, f.y - f.startY));
    if (e.pointerId === this.holder) {
      // Har den vilande tummen gett köade ordrar blir det ingen box av den.
      if (this.ctrl.queueUsed) return;
      // Dras den tydligt är den inget håll längre (den panorerar eller ritar en box).
      if (f.moved > (this.mode === 'single' ? TAP_MAX_MOVE_PX : HOLDER_SLOP_PX)) this.holder = null;
    }

    switch (this.mode) {
      case 'single':
        if (Math.hypot(f.x - f.startX, f.y - f.startY) > TAP_MAX_MOVE_PX) {
          if (inThumbPanZone(f.startX)) {
            // Höger tumme i panoreringsytan: kartan följer fingret (från där det sattes ner).
            this.mode = 'pan';
            this.thumbPan = true;
            this.ctrl.stopFollow();
            f.panX = f.restX = f.startX;
            f.panY = f.restY = f.startY;
            f.restT = e.timeStamp;
            f.engaged = true;
            f.hist = [{ t: e.timeStamp, x: f.x, y: f.y }];
            this.panWith(f, e.timeStamp);
            this.lastGesture = 'panorering med höger tumme';
            break;
          }
          this.mode = this.ctrl.ghost ? 'ghostDrag' : 'box';
          if (this.mode === 'ghostDrag') this.ctrl.moveGhostToScreen(f.x, f.y - settings.ghostOffset);
          else this.ctrl.beginBox(f.startX, f.startY, f.t);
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
    const wasHolder = e.pointerId === this.holder;
    if (wasHolder) this.holder = null;
    else if (this.holder !== null && !cancelled && !f.fired && f.moved <= TAP_MAX_MOVE_PX && (e.timeStamp - f.t) / 1000 <= tapMaxSeconds()) {
      // Vänster tumme hålls och höger tumme trycker: ordern läggs i kön (ctrl.queueHeld).
      this.mode = 'consumed';
      this.ctrl.directTap(f.x, f.y, e.timeStamp);
      this.lastGesture = `håll vänster + tryck → ${this.ctrl.lastTap}`;
      return;
    }

    switch (this.mode) {
      case 'single': {
        const ms = Math.round(e.timeStamp - f.t);
        const quick = ms / 1000 <= tapMaxSeconds();
        // Vänster tumme som gett köade ordrar: lyftet är inget tryck.
        if (wasHolder && this.ctrl.queueUsed) {
          this.mode = 'idle';
          break;
        }
        if (!cancelled && quick) this.ctrl.noteBoxTap(f.x, f.y, f.t, e.timeStamp);
        if (!cancelled && quick && leftThumbAt(f.startX) && this.ctrl.leftTap(f.x, f.y, e.timeStamp)) {
          this.lastGesture = `tryck ${ms} ms → ${this.ctrl.lastTap}`;
        } else if (!cancelled && quick && !this.wasGliding) {
          this.ctrl.directTap(f.x, f.y, e.timeStamp);
          this.lastGesture = `tryck ${ms} ms → ${this.ctrl.lastTap}`;
        } else {
          this.lastGesture = cancelled
            ? `tryck avbrutet av systemet (${e.type}) – ingen order`
            : this.wasGliding
              ? 'tryck bromsade bara kartan'
              : `för långt tryck: ${ms} ms > ${Math.round(tapMaxSeconds() * 1000)} ms – ingen order`;
        }
        this.mode = 'idle';
        break;
      }
      case 'box':
        if (!cancelled && rect) this.ctrl.selectRect(rect);
        this.lastGesture = cancelled ? `box avbruten (${e.type})` : `box → ${this.ctrl.selection.size} markerade`;
        this.mode = 'idle';
        break;
      case 'ghostDrag':
      case 'edge':
      case 'held':
        if (this.mode === 'edge') this.lastGesture = 'kantscroll';
        if (this.mode === 'held') this.lastGesture = 'håll → anfall-gå/anfall';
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
    if ((this.mode as Mode) !== 'pan') this.thumbPan = false;
  }

  /** Vänster tumme vilar på skärmen (håll = kö), eller null. */
  leftHold(): LeftHold | null {
    const f = this.holder === null ? undefined : this.fingers.get(this.holder);
    return f ? { id: this.holder!, x: f.x, y: f.y } : null;
  }

  /** Boxen i skärmkoordinater, eller null. */
  currentRect(): Rect | null {
    if (this.mode !== 'box' || this.fingers.size !== 1) return null;
    const f = this.fingers.values().next().value!;
    // Förstärkt box: hörnet flyttas en fast faktor längre än fingret (linjärt, ingen acceleration),
    // inom skärmen. 1 = hörnet följer fingret exakt.
    const g = settings.directBoxGain;
    const ex = Math.min(window.innerWidth, Math.max(0, f.startX + (f.x - f.startX) * g));
    const ey = Math.min(window.innerHeight, Math.max(0, f.startY + (f.y - f.startY) * g));
    return {
      x0: Math.min(f.startX, ex),
      y0: Math.min(f.startY, ey),
      x1: Math.max(f.startX, ex),
      y1: Math.max(f.startY, ey),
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

  /**
   * Varje bildruta: kantscroll. Ett finger som står still sänder inga händelser,
   * så kanten kontrolleras här och inte i move().
   */
  frame(dt: number, now: number): void {
    const f = this.fingers.size === 1 ? this.fingers.values().next().value! : null;
    if (f && edgeScheme() && this.mode === 'single' && now - f.t >= settings.edgeDelay * 1000 && this.edgeDepth(f) > 0) {
      this.mode = 'edge';
      this.edgeRamp = 0;
    }
    // Vilar vänster tumme (kö) gäller ett långt tryck med höger tumme: köad anfall-gå.
    const right = this.holder !== null && this.fingers.size === 2 ? [...this.fingers].find(([id]) => id !== this.holder)![1] : null;
    this.updateHold(right ?? f, now, !!right);
    const scrolling = f && (this.mode === 'edge' || (this.mode === 'ghostDrag' && settings.edgeGhost));
    const depth = scrolling ? this.edgeDepth(f) : 0;
    if (!f || !scrolling || depth <= 0) {
      this.edgeRamp = 0;
      this.arrow.style.display = 'none';
      return;
    }
    this.ctrl.stopFollow();
    this.edgeRamp = settings.edgeRamp <= 0 ? 1 : Math.min(1, this.edgeRamp + dt / settings.edgeRamp);
    const dir = this.edgeDir(f);
    // Skärmriktning → markriktning vid skärmens mitt.
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;
    const a = this.rig.screenToGround(cx, cy, this.tmp);
    const b = this.rig.screenToGround(cx + dir.x * 100, cy + dir.y * 100, this.tmp2);
    if (!a || !b) return;
    const wx = b.x - a.x;
    const wz = b.z - a.z;
    const len = Math.hypot(wx, wz) || 1;
    // Mjuk uppstart (ease-in) och fortare ju närmare kanten.
    const ramp = this.edgeRamp * this.edgeRamp * (3 - 2 * this.edgeRamp);
    const speed = settings.edgeSpeed * ramp * (0.5 + 0.5 * depth);
    this.rig.panBy((wx / len) * speed * dt, (wz / len) * speed * dt);
    if (this.mode === 'ghostDrag') this.ctrl.moveGhostToScreen(f.x, f.y - settings.ghostOffset);

    // Pil vid fingret, en bit in mot mitten, som visar åt vilket håll kameran åker.
    const ang = Math.atan2(dir.y, dir.x);
    this.arrow.style.display = 'block';
    this.arrow.style.left = `${f.x - dir.x * 46}px`;
    this.arrow.style.top = `${f.y - dir.y * 46}px`;
    this.arrow.style.opacity = `${0.35 + 0.6 * ramp}`;
    this.arrow.style.transform = `translate(-50%, -50%) rotate(${ang}rad)`;
  }

  /**
   * Långt tryck: animationen (HoldFx) visas vid fingret, och när den är klar ges anfall-gå
   * (eller anfall på en fiende). Rör sig fingret innan dess blir det en box som vanligt.
   * I kantzonen vinner kantscrollen.
   */
  private updateHold(f: Finger | null, now: number, second: boolean): void {
    const possible =
      f && (second ? !f.fired && f.moved <= TAP_MAX_MOVE_PX : this.mode === 'single' && !(this.holder !== null && settings.leftHoldQueue)) && settings.holdAttack && this.ctrl.canHoldOrder() && !(edgeScheme() && this.edgeDepth(f) > 0);
    if (!f || !possible) {
      this.holdFx.hide();
      return;
    }
    const total = settings.holdAttackTime * 1000;
    const elapsed = now - f.t;
    if (elapsed >= total) {
      const kind = this.ctrl.directHold(f.x, f.y);
      if (kind) {
        if (second) f.fired = true;
        else this.mode = 'held';
        this.holdFx.done(f.x, f.y, kind);
      } else {
        this.holdFx.hide();
      }
      return;
    }
    // Animationen visas först efter en kort stund, så att vanliga tryck inte blinkar till.
    const showAfter = Math.min(110, total / 3);
    if (elapsed < showAfter) {
      this.holdFx.hide();
      return;
    }
    this.holdFx.show(f.x, f.y, (elapsed - showAfter) / (total - showAfter), this.ctrl.holdKindAt(f.x, f.y));
  }

  /** Hur djupt in i kantzonen fingret är: 0 = utanför, 1 = längst ut vid kanten. */
  private edgeDepth(f: Finger): number {
    const w = settings.edgeWidth;
    const d = Math.min(f.x, f.y, window.innerWidth - f.x, window.innerHeight - f.y);
    return d >= w ? 0 : Math.min(1, (w - d) / w);
  }

  /** Scrollriktning i skärmkoordinater (enhetsvektor). */
  private edgeDir(f: Finger): { x: number; y: number } {
    const W = window.innerWidth;
    const H = window.innerHeight;
    if (settings.edgeDir === 'axis') {
      // Som AoE2: rakt åt kantens håll – nere = rakt ner, vänster = rakt åt vänster, aldrig snett.
      // Bara i hörnen (inom edgeCorner från den andra kanten) blir det diagonalt.
      const w = settings.edgeWidth;
      const c = Math.max(w, settings.edgeCorner);
      const left = f.x < w;
      const right = f.x > W - w;
      const top = f.y < w;
      const bottom = f.y > H - w;
      let x = left ? -1 : right ? 1 : 0;
      let y = top ? -1 : bottom ? 1 : 0;
      if (top || bottom) {
        if (f.x < c) x = -1;
        else if (f.x > W - c) x = 1;
      }
      if (left || right) {
        if (f.y < c) y = -1;
        else if (f.y > H - c) y = 1;
      }
      const l = Math.hypot(x, y) || 1;
      return { x: x / l, y: y / l };
    }
    const x = f.x - W / 2;
    const y = f.y - H / 2;
    const l = Math.hypot(x, y) || 1;
    return { x: x / l, y: y / l };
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
    const shift = panShiftX(f.panX);
    const a = this.rig.screenToGround(f.panX + shift, f.panY, this.tmp);
    const b = this.rig.screenToGround(f.x + shift, f.y, this.tmp2);
    f.panX = f.x;
    f.panY = f.y;
    if (!a || !b) return;
    const gain = (this.thumbPan ? settings.thumbPanGain : settings.panGain) * weight;
    this.rig.panBy((a.x - b.x) * gain * panSignX(), (a.z - b.z) * gain * panSignZ());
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
      const shift = panShiftX(last.x);
      const a = this.rig.screenToGround(last.x + shift, last.y, this.tmp);
      const b = this.rig.screenToGround(last.x + shift + vx * 0.1, last.y + vy * 0.1, this.tmp2);
      if (!a || !b) continue;
      sx += ((a.x - b.x) / 0.1) * (this.thumbPan ? settings.thumbPanGain : settings.panGain);
      sz += ((a.z - b.z) / 0.1) * (this.thumbPan ? settings.thumbPanGain : settings.panGain);
      sumPx += Math.hypot(vx, vy);
      n++;
    }
    if (n === 0 || sumPx / n < settings.glideMinSpeed) return null;
    let x = (sx / n) * settings.glideStrength * panSignX();
    let z = (sz / n) * settings.glideStrength * panSignZ();
    const speed = Math.hypot(x, z);
    if (speed > settings.glideMaxSpeed) {
      x *= settings.glideMaxSpeed / speed;
      z *= settings.glideMaxSpeed / speed;
    }
    return { x, z };
  }
}

/** Startade fingret i panoreringsytan (högra delen av skärmen, bara styrsystemet Två fingrar)? */
export function inThumbPanZone(x: number): boolean {
  return settings.controlScheme === 'direct' && settings.thumbPanZone > 0 && x >= window.innerWidth * (1 - settings.thumbPanZone);
}
