// Korshårslägena: håll tummen stilla på box-ytan (eller panoreringsytan i Korshår + panorera) = anfall-gå
// till korshåret (anfall om en fiende står under korshåret). Samma som "håll på marken" i direkt-läget,
// med samma hålltid och animation, men animationen ritas vid korshåret – det är dit ordern går.

import { settings } from '../settings';
import type { Controller } from '../game/controller';
import { HoldFx } from '../ui/holdFx';

export interface HoldCandidate {
  id: number;
  x: number;
  y: number;
  t: number;
}

export class CrossHold {
  private readonly fx: HoldFx;
  /** Pekare vars långa tryck redan gett en order: när tummen lyfts blir det inget vanligt tryck. */
  private readonly fired = new Set<number>();
  /** När varje stilla tumme först sågs (performance.now()). */
  private readonly since = new Map<number, number>();

  constructor(layer: HTMLElement, private readonly ctrl: Controller) {
    this.fx = new HoldFx(layer);
  }

  /** Varje bildruta: tummar som ligger still (högst en per yta). */
  frame(now: number, candidates: (HoldCandidate | null)[]): void {
    const possible = settings.crossHoldAttack && this.ctrl.canHoldOrder();
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;
    // Tiden räknas från första bildrutan tummen sågs ligga still (inte händelsens tidsstämpel, som
    // inte alltid har samma nollpunkt som performance.now()).
    const live = new Set<number>();
    let best: HoldCandidate | null = null;
    for (const c of candidates) {
      if (!c) continue;
      live.add(c.id);
      if (!this.since.has(c.id)) this.since.set(c.id, now);
      const t = this.since.get(c.id)!;
      if (!this.fired.has(c.id) && (!best || t < best.t)) best = { ...c, t };
    }
    for (const id of this.since.keys()) if (!live.has(id)) this.since.delete(id);
    if (!best || !possible) {
      this.fx.hide();
      return;
    }
    const total = settings.holdAttackTime * 1000;
    const elapsed = now - best.t;
    if (elapsed >= total) {
      this.fired.add(best.id);
      const kind = this.ctrl.directHold(cx, cy);
      if (kind) {
        this.fx.done(cx, cy, kind);
        navigator.vibrate?.(14);
      } else this.fx.hide();
      return;
    }
    // Animationen visas först efter en kort stund, så att vanliga tryck inte blinkar till.
    const showAfter = Math.min(110, total / 3);
    if (elapsed < showAfter) {
      this.fx.hide();
      return;
    }
    this.fx.show(cx, cy, (elapsed - showAfter) / (total - showAfter), this.ctrl.holdKindAt(cx, cy));
  }

  /** Tummen lyftes: true om den redan gett en order genom att hållas (trycket ska då inte räknas). */
  release(id: number): boolean {
    return this.fired.delete(id);
  }

  reset(): void {
    this.fired.clear();
    this.since.clear();
    this.fx.hide();
  }
}
