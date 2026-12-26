// Höjden som byggnader ställs på: den högsta marken under dem.

import { tilesOf, type Footprint } from '../sim/gates';
import { heightAt, type GameMap } from '../sim/testMap';

/** Som footprintHeight, men också för portar (fyra rutor i rad). */
export function structureHeight(map: GameMap, r: Footprint): number {
  return r.gateAxis ? Math.max(...tilesOf(r).map((t) => footprintHeight(map, t.x, t.z, 1))) : footprintHeight(map, r.tx, r.tz, r.size);
}

export function footprintHeight(map: GameMap, tx: number, tz: number, s: number): number {
  let h = 0;
  for (const [x, z] of [[tx, tz], [tx + s, tz], [tx, tz + s], [tx + s, tz + s], [tx + s / 2, tz + s / 2]]) h = Math.max(h, heightAt(map, x, z));
  return h;
}
