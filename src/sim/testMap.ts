// Testkarta för M0/M1. Inte den riktiga kartgeneratorn (den beskrivs i docs/design.md),
// men den följer samma principer: rutnät, frö, rättvisa genom 180°-spegling.
// Ingen Three.js här — simuleringen ska gå att köra utan rendering.

import { createRng, fbm, randInt, randRange, type Rng } from './rng';

/** ruin = ett förstört stadshus (platsen i listan finns kvar, men inget ritas eller spelas där). */
export type ObjectKind = 'tree' | 'gold' | 'stone' | 'berries' | 'townCenter' | 'ruin';

export interface MapObject {
  kind: ObjectKind;
  /** Rutans koordinater (heltal). Byggnader: rutan i övre vänstra hörnet. */
  tx: number;
  tz: number;
  /** Storlek i rutor (byggnader). */
  size: number;
  owner: number; // -1 = ingen (gaia)
  /** Rent visuell variation, påverkar inte spellogiken. */
  scale: number;
  rot: number;
}

export interface GameMap {
  seed: number;
  /** Antal rutor per sida. */
  size: number;
  /** Höjd per hörnpunkt, (size+1)*(size+1) värden. */
  heights: Float32Array;
  /** 1 = rutan är blockerad. size*size värden. */
  blocked: Uint8Array;
  objects: MapObject[];
  playerStarts: { tx: number; tz: number }[];
  /** Djur som ska finnas från start (simuleringen gör enheter av dem). owner -1 = ingen. */
  animals: MapAnimal[];
  /** Reliker (punkter på marken, blockerar inte). Munkar bär dem till klostret. */
  relics: { x: number; z: number }[];
  /** Inga baser (stridslabbet): ingen jordfläck runt startpunkterna. */
  bare?: boolean;
}

export interface MapAnimal {
  kind: 'sheep' | 'deer' | 'boar';
  x: number;
  z: number;
  owner: number;
}

export const MAX_HILL_HEIGHT = 2.2;

export function generateTestMap(seed: number, size = 80): GameMap {
  const rng = createRng(seed);
  const n = size + 1;
  const heights = new Float32Array(n * n);
  const blocked = new Uint8Array(size * size);
  const objects: MapObject[] = [];

  // Spelare i motsatta hörn, med lite slump. Spelare 2 är spelare 1 roterad 180°.
  const p1 = { tx: randInt(rng, 14, 18), tz: size - randInt(rng, 14, 18) };
  const p2 = { tx: size - p1.tx, tz: size - p1.tz };
  const playerStarts = [p1, p2];

  // --- Höjd: mjuka kullar, symmetriska, platt kring baserna ---
  const raw = (x: number, z: number) => {
    const v = fbm(x / 14, z / 14, seed, 3);
    // Bara toppar över tröskeln blir kullar -> låga, knubbiga kullar med platt mark emellan.
    const t = Math.max(0, (v - 0.5) / 0.5);
    return t * t * (3 - 2 * t);
  };
  for (let z = 0; z < n; z++) {
    for (let x = 0; x < n; x++) {
      let h = (raw(x, z) + raw(size - x, size - z)) * 0.5 * MAX_HILL_HEIGHT * 1.6;
      for (const p of playerStarts) {
        const d = Math.hypot(x - p.tx, z - p.tz);
        h *= smooth01((d - 7) / 6); // platt inom ~7 rutor från TC
      }
      heights[z * n + x] = Math.min(h, MAX_HILL_HEIGHT);
    }
  }

  const isFree = (tx: number, tz: number, s = 1) => {
    if (tx < 0 || tz < 0 || tx + s > size || tz + s > size) return false;
    for (let z = tz; z < tz + s; z++) for (let x = tx; x < tx + s; x++) if (blocked[z * size + x]) return false;
    return true;
  };
  const block = (tx: number, tz: number, s = 1) => {
    for (let z = tz; z < tz + s; z++) for (let x = tx; x < tx + s; x++) blocked[z * size + x] = 1;
  };
  const place = (o: MapObject) => {
    block(o.tx, o.tz, o.size);
    objects.push(o);
  };
  const mirror = (o: MapObject): MapObject => ({
    ...o,
    tx: size - o.tx - o.size,
    tz: size - o.tz - o.size,
    owner: o.owner === 0 ? 1 : o.owner,
    rot: o.rot + Math.PI,
  });
  const placeMirrored = (o: MapObject) => {
    const m = mirror(o);
    if (!isFree(o.tx, o.tz, o.size) || !isFree(m.tx, m.tz, m.size)) return false;
    place(o);
    place(m);
    return true;
  };

  // --- Town Centers (4x4) ---
  for (let i = 0; i < 2; i++) {
    const p = playerStarts[i];
    place({ kind: 'townCenter', tx: p.tx - 2, tz: p.tz - 2, size: 4, owner: i, scale: 1, rot: 0 });
  }

  // --- Startresurser per spelare (placeras för spelare 1 och speglas) ---
  const placeCluster = (kind: ObjectKind, count: number, minDist: number, maxDist: number) => {
    for (let attempt = 0; attempt < 200; attempt++) {
      const ang = rng() * Math.PI * 2;
      const dist = randRange(rng, minDist, maxDist);
      const cx = Math.round(p1.tx + Math.cos(ang) * dist);
      const cz = Math.round(p1.tz + Math.sin(ang) * dist);
      const tiles = growClump(rng, cx, cz, count);
      if (!tiles.every(([x, z]) => isFree(x, z) && isFree(size - x - 1, size - z - 1))) continue;
      if (tiles.some(([x, z]) => Math.abs(x - size / 2) + Math.abs(z - size / 2) < 4)) continue;
      for (const [x, z] of tiles) {
        placeMirrored({ kind, tx: x, tz: z, size: 1, owner: -1, scale: randRange(rng, 0.85, 1.15), rot: rng() * Math.PI * 2 });
      }
      return;
    }
  };
  placeCluster('berries', 6, 6, 8);
  placeCluster('gold', 7, 8, 11);
  placeCluster('stone', 5, 10, 13);
  placeCluster('gold', 5, 15, 19);

  // Neutralt guld nära mitten, som spelarna slåss om.
  {
    const c = size / 2;
    const tiles = growClump(rng, Math.round(c + randRange(rng, 3, 6)), Math.round(c - randRange(rng, 3, 6)), 6);
    for (const [x, z] of tiles) {
      placeMirrored({ kind: 'gold', tx: x, tz: z, size: 1, owner: -1, scale: randRange(rng, 0.85, 1.15), rot: rng() * Math.PI * 2 });
    }
  }

  // --- Skog: dungar från brus + en skogskant nära varje bas ---
  for (let tz = 0; tz < size; tz++) {
    for (let tx = 0; tx < size; tx++) {
      const mx = size - tx - 1;
      const mz = size - tz - 1;
      // Symmetrisk skogsmask.
      const f = Math.max(fbm(tx / 9, tz / 9, seed + 77, 3), fbm(mx / 9, mz / 9, seed + 77, 3));
      const distBase = Math.min(...playerStarts.map((p) => Math.hypot(tx - p.tx, tz - p.tz)));
      let threshold = 0.67;
      if (distBase < 9) continue; // fritt runt baserna
      if (distBase < 14) threshold = 0.6; // skogskant nära basen
      const edge = Math.min(tx, tz, size - 1 - tx, size - 1 - tz);
      if (edge < 3) threshold -= 0.15; // tät skog längs kartkanten
      if (f > threshold && tx * size + tz <= mx * size + mz) {
        placeMirrored({ kind: 'tree', tx, tz, size: 1, owner: -1, scale: randRange(rng, 0.8, 1.25), rot: rng() * Math.PI * 2 });
      }
    }
  }

  // Reliker: en i mitten och ett speglat par (utan slump, så att resten av kartan är som förut).
  const relics: { x: number; z: number }[] = [];
  const freeNear = (x: number, z: number): { x: number; z: number } | null => {
    for (let r = 0; r < 8; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      const tx = Math.floor(x) + dx;
      const tz = Math.floor(z) + dz;
      const mx = size - tx - 1;
      const mz = size - tz - 1;
      if (tx < 1 || tz < 1 || tx >= size - 1 || tz >= size - 1 || blocked[tz * size + tx] || blocked[mz * size + mx]) continue;
      return { x: tx + 0.5, z: tz + 0.5 };
    }
    return null;
  };
  const mid = freeNear(size / 2 - 0.5, size / 2 - 0.5);
  if (mid) relics.push(mid);
  const side = freeNear(p1.tx + 14, p1.tz - 8);
  if (side) relics.push(side, { x: size - side.x, z: size - side.z });
  return { seed, size, heights, blocked, objects, playerStarts, animals: [], relics };
}

/** Odlar en klump av rutor från en startruta (som en fyndighet i AoE). */
export function growClump(rng: Rng, cx: number, cz: number, count: number): [number, number][] {
  const tiles: [number, number][] = [[cx, cz]];
  const key = (x: number, z: number) => `${x},${z}`;
  const seen = new Set([key(cx, cz)]);
  while (tiles.length < count) {
    const [bx, bz] = tiles[Math.floor(rng() * tiles.length)];
    const dir = Math.floor(rng() * 4);
    const nx = bx + [1, -1, 0, 0][dir];
    const nz = bz + [0, 0, 1, -1][dir];
    if (seen.has(key(nx, nz))) continue;
    seen.add(key(nx, nz));
    tiles.push([nx, nz]);
  }
  return tiles;
}

export function smooth01(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

/** Höjd i en godtycklig punkt (bilinjär interpolation mellan hörnpunkter). */
export function heightAt(map: GameMap, x: number, z: number): number {
  const n = map.size + 1;
  const cx = Math.min(map.size - 1e-6, Math.max(0, x));
  const cz = Math.min(map.size - 1e-6, Math.max(0, z));
  const x0 = Math.floor(cx);
  const z0 = Math.floor(cz);
  const fx = cx - x0;
  const fz = cz - z0;
  const h00 = map.heights[z0 * n + x0];
  const h10 = map.heights[z0 * n + x0 + 1];
  const h01 = map.heights[(z0 + 1) * n + x0];
  const h11 = map.heights[(z0 + 1) * n + x0 + 1];
  return h00 + (h10 - h00) * fx + (h01 - h00) * fz + (h00 - h10 - h01 + h11) * fx * fz;
}
