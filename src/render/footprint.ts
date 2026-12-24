// Höjden som byggnader ställs på: den högsta marken under dem.

import { heightAt, type GameMap } from '../sim/testMap';

export function footprintHeight(map: GameMap, tx: number, tz: number, s: number): number {
  let h = 0;
  for (const [x, z] of [[tx, tz], [tx + s, tz], [tx, tz + s], [tx + s, tz + s], [tx + s / 2, tz + s / 2]]) h = Math.max(h, heightAt(map, x, z));
  return h;
}
