// Stenarnas bana genom luften (katapult och blida). Används både för stenen och för gnistorna efter en glödande sten.

import { heightAt, type GameMap } from '../sim/testMap';
import type { Projectile } from '../sim/world';

/** Höjden där blidans slunga släpper stenen. */
const TREBUCHET_TOP = 2.2;
const LOW = 0.75;

/** Stenens höjd i världen när den är vid (x, z). */
export function stoneHeight(map: GameMap, p: Projectile, x: number, z: number): number {
  const done = Math.hypot(x - p.fromX, z - p.fromZ);
  const all = Math.max(0.01, done + Math.hypot((p.tx ?? x) - x, (p.tz ?? z) - z));
  const f = done / all;
  const treb = p.shooter === 'trebuchet';
  // Blidans båge är låg nog att stenen stannar i bild även på långt håll.
  const arc = Math.sin(f * Math.PI) * (treb ? Math.min(3.6, all * 0.28) : Math.min(3.2, all * 0.4));
  return heightAt(map, x, z) + (treb ? TREBUCHET_TOP : LOW) * (1 - f) + (treb ? 0.35 : LOW) * f + arc;
}
