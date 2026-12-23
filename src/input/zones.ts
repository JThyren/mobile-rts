// Skärmens tumzoner. Box-ytan nere till vänster, joystickytan nere till höger,
// resten av skärmen är karta (direkta tryck).

import { settings } from '../settings';

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export type Zone = 'pad' | 'joy' | 'map';

export function padRect(): Rect {
  const w = window.innerWidth;
  const h = window.innerHeight;
  return { x0: 0, y0: h * (1 - settings.zoneHeight), x1: w * settings.padWidth, y1: h };
}

export function joyRect(): Rect {
  const w = window.innerWidth;
  const h = window.innerHeight;
  // Korshår + panorera: högra delen av skärmen i hela höjden, som Google Maps-panoreringen.
  if (settings.controlScheme === 'crosspan') return { x0: w * (1 - Math.max(0.05, settings.thumbPanZone)), y0: 0, x1: w, y1: h };
  return { x0: w * (1 - settings.joyZoneWidth), y0: h * (1 - settings.zoneHeight), x1: w, y1: h };
}

export function inRect(r: Rect, x: number, y: number): boolean {
  return x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;
}

/** Räknas ett finger som sattes ner här som vänster tumme? */
export function leftThumbAt(x: number): boolean {
  const cross = settings.controlScheme === 'crosshair' || settings.controlScheme === 'crosspan';
  return x < window.innerWidth * (cross ? settings.padWidth : settings.leftThumbZone);
}

/** Vänster tumme som vilar stilla på skärmen (håll = kö). */
export interface LeftHold {
  id: number;
  x: number;
  y: number;
}

export function zoneAt(x: number, y: number): Zone {
  if (inRect(padRect(), x, y)) return 'pad';
  if (inRect(joyRect(), x, y)) return 'joy';
  return 'map';
}

/** Gräns för vad som räknas som ett "snabbt tryck". */
export const tapMaxSeconds = (): number => settings.tapMaxTime;
export const TAP_MAX_MOVE_PX = 12;
