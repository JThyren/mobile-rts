// Kartgeneratorn för matcher ("Slätten", AoE2-principen – se docs/design.md, avsnitt 6).
// Samma frö = samma karta. Varje match får ett nytt slumpat frö (väljs utanför simuleringen).
//
// 1. Spelarpositioner: slumpad vinkel runt mitten, spelare 2 är spelare 1 speglad genom mitten (rättvist).
// 2. Höjd: mjuka, låga kullar, platt kring baserna.
// 3. Skog: utspridda dungar från brus (som Arabia – ingen extra skog längs kartkanten), en garanterad skogskant nära varje bas och strögträd.
// 4. Startpaket per spelare på fasta avstånd (som i AoE2): bär, guld, sten, får, hjortar, vildsvin.
//    Resursgrupperna nuddar aldrig skog eller varandra (en fri ruta runt om).
// 5. Neutrala resurser längre ut (guld i mitten, fler får).
// 6. Vägkontroll: allt ska gå att nå från stadshuset, och spelarna ska nå varandra.
// 7. Reliker: en i mitten och speglade par långt från baserna (munkar bär dem till klostret).
// Ingen Three.js och ingen Math.random här.

import { createRng, fbm, randInt, randRange, type Rng } from './rng';
import { LONE_TREE_MAX, RELIC_COUNT } from './defs';
import { growClump, smooth01, MAX_HILL_HEIGHT, type GameMap, type MapAnimal, type MapObject, type ObjectKind } from './testMap';

/** Standardstorlek (rutor per sida), som AoE2:s karta för två spelare. */
/** Andel av den fria marken (utanför baserna och mitten) som blir skogsdungar, före utjämningen. Arabia-likt. */
const FOREST_SHARE = 0.2;
export const MATCH_MAP_SIZE = 120;
/** Så många rutor fri mark ska det minst vara mellan får/hjortar och närmaste skogsdunge (ägarens önskan). */
export const ANIMAL_FOREST_GAP = 3;
/** Från den här storleken läggs fler resurser och djur ut längre från baserna. */
const LARGE_MAP = 104;

export function generateMap(seed: number, size = MATCH_MAP_SIZE, animalForestGap = ANIMAL_FOREST_GAP): GameMap {
  const rng = createRng(seed ^ 0x5bd1e995);
  const n = size + 1;
  const heights = new Float32Array(n * n);
  const blocked = new Uint8Array(size * size);
  const objects: MapObject[] = [];
  const animals: MapAnimal[] = [];
  const c = size / 2;

  // --- 1. Spelarpositioner: slumpad vinkel, motsatt sida för spelare 2 ---
  const ang = rng() * Math.PI * 2;
  const R = size * randRange(rng, 0.31, 0.35);
  const clampT = (v: number) => Math.max(12, Math.min(size - 12, Math.round(v)));
  const p1 = { tx: clampT(c + Math.cos(ang) * R), tz: clampT(c + Math.sin(ang) * R) };
  const p2 = { tx: size - p1.tx, tz: size - p1.tz };
  const playerStarts = [p1, p2];
  const toBase = (x: number, z: number) => Math.min(Math.hypot(x - p1.tx, z - p1.tz), Math.hypot(x - p2.tx, z - p2.tz));

  // --- 2. Höjd ---
  const hs = seed % 100000;
  const raw = (x: number, z: number) => {
    const v = fbm(x / 15, z / 15, hs, 3);
    const t = Math.max(0, (v - 0.52) / 0.48);
    return t * t * (3 - 2 * t);
  };
  for (let z = 0; z < n; z++) {
    for (let x = 0; x < n; x++) {
      let h = (raw(x, z) + raw(size - x, size - z)) * 0.5 * MAX_HILL_HEIGHT * 1.7;
      h *= smooth01((toBase(x, z) - 8) / 6); // platt inom ~8 rutor från stadshuset
      heights[z * n + x] = Math.min(h, MAX_HILL_HEIGHT);
    }
  }

  // --- Hjälpare ---
  const inside = (x: number, z: number) => x >= 0 && z >= 0 && x < size && z < size;
  const isFree = (tx: number, tz: number, s = 1) => {
    if (tx < 0 || tz < 0 || tx + s > size || tz + s > size) return false;
    for (let z = tz; z < tz + s; z++) for (let x = tx; x < tx + s; x++) if (blocked[z * size + x]) return false;
    return true;
  };
  const place = (o: MapObject) => {
    for (let z = o.tz; z < o.tz + o.size; z++) for (let x = o.tx; x < o.tx + o.size; x++) blocked[z * size + x] = 1;
    objects.push(o);
  };
  const mirror = (o: MapObject): MapObject => ({
    ...o, tx: size - o.tx - o.size, tz: size - o.tz - o.size, owner: o.owner === 0 ? 1 : o.owner, rot: o.rot + Math.PI,
  });
  const placeMirrored = (o: MapObject): boolean => {
    const m = mirror(o);
    if (!isFree(o.tx, o.tz, o.size) || !isFree(m.tx, m.tz, m.size)) return false;
    if (m.tx === o.tx && m.tz === o.tz) return false; // mittrutan
    place(o);
    place(m);
    return true;
  };
  const res = (kind: ObjectKind, tx: number, tz: number, sMin = 0.85, sMax = 1.15): MapObject =>
    ({ kind, tx, tz, size: 1, owner: -1, scale: randRange(rng, sMin, sMax), rot: rng() * Math.PI * 2 });

  // --- Stadshusen (4×4) ---
  for (let i = 0; i < 2; i++) {
    const p = playerStarts[i];
    place({ kind: 'townCenter', tx: p.tx - 2, tz: p.tz - 2, size: 4, owner: i, scale: 1, rot: 0 });
  }
  const tcRect = { tx: p1.tx - 2, tz: p1.tz - 2, size: 4 };
  const distTc = (x: number, z: number) => {
    const dx = Math.max(tcRect.tx - x, 0, x - (tcRect.tx + tcRect.size));
    const dz = Math.max(tcRect.tz - z, 0, z - (tcRect.tz + tcRect.size));
    return Math.hypot(dx, dz);
  };

  // --- 3. Skog ---
  // Som Arabia: tydliga dungar med öppen mark emellan. Brus ger en mask, som jämnas ut (så att det blir
  // samlade dungar i stället för tunna slingor) och små rester tas bort. Ingen extra skog vid kartkanten.
  const fs = (seed * 7 + 77) % 100000;
  // Brusvärde per ruta (−1 = ska vara fritt), lite förhöjt nära baserna så att det finns skog inom räckhåll.
  const fv = new Float32Array(size * size).fill(-1);
  const vals: number[] = [];
  for (let tz = 0; tz < size; tz++) {
    for (let tx = 0; tx < size; tx++) {
      const mx = size - tx - 1;
      const mz = size - tz - 1;
      const dBase = Math.min(toBase(tx + 0.5, tz + 0.5), toBase(mx + 0.5, mz + 0.5));
      if (dBase < 10) continue; // fritt runt baserna
      if (Math.hypot(tx + 0.5 - c, tz + 0.5 - c) < 6) continue; // öppen mitt
      const f = Math.max(fbm(tx / 10, tz / 10, fs, 3), fbm(mx / 10, mz / 10, fs, 3)) + (dBase < 17 ? 0.04 : 0);
      fv[tz * size + tx] = f;
      vals.push(f);
    }
  }
  // Tröskeln väljs så att en fast andel av marken blir skog (samma mängd skog på varje karta).
  vals.sort((p, q) => p - q);
  const threshold = vals[Math.floor(vals.length * (1 - FOREST_SHARE))] ?? 1;
  let mask = new Uint8Array(size * size);
  for (let i = 0; i < size * size; i++) if (fv[i] > threshold) mask[i] = 1;
  // Utjämning: en ruta blir skog om de flesta grannarna är skog (två varv).
  for (let pass = 0; pass < 2; pass++) {
    const next = new Uint8Array(size * size);
    for (let tz = 0; tz < size; tz++) {
      for (let tx = 0; tx < size; tx++) {
        let n = 0;
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
          const x = tx + dx;
          const z = tz + dz;
          if (x >= 0 && z >= 0 && x < size && z < size) n += mask[z * size + x];
        }
        const i = tz * size + tx;
        next[i] = mask[i] ? (n >= 4 ? 1 : 0) : n >= 6 ? 1 : 0;
      }
    }
    mask = next;
  }
  // Ta bort småplättar (under 10 rutor) – strögträd läggs för sig.
  const seen = new Uint8Array(size * size);
  for (let i = 0; i < size * size; i++) {
    if (!mask[i] || seen[i]) continue;
    const comp: number[] = [i];
    seen[i] = 1;
    for (let k = 0; k < comp.length; k++) {
      const j = comp[k];
      const x = j % size;
      const z = (j - x) / size;
      for (const [nx, nz] of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]]) {
        if (nx < 0 || nz < 0 || nx >= size || nz >= size) continue;
        const q = nz * size + nx;
        if (mask[q] && !seen[q]) {
          seen[q] = 1;
          comp.push(q);
        }
      }
    }
    if (comp.length < 10) for (const j of comp) mask[j] = 0;
  }
  for (let tz = 0; tz < size; tz++) {
    for (let tx = 0; tx < size; tx++) {
      const mx = size - tx - 1;
      const mz = size - tz - 1;
      if (tx * size + tz > mx * size + mz) continue; // varje par en gång (masken är spegelsymmetrisk)
      if (mask[tz * size + tx] && toBase(tx + 0.5, tz + 0.5) >= 10) placeMirrored(res('tree', tx, tz, 0.8, 1.25));
    }
  }
  const treesNear = (lo: number, hi: number) =>
    objects.filter((o) => o.kind === 'tree' && Math.hypot(o.tx + 0.5 - p1.tx, o.tz + 0.5 - p1.tz) >= lo && Math.hypot(o.tx + 0.5 - p1.tx, o.tz + 0.5 - p1.tz) <= hi).length;
  // Garanterad skogskant nära basen (som AoE2:s "woodline"): en stor dunge 12–15 rutor bort.
  const forestAt = (count: number, dMin: number, dMax: number) => {
    for (let attempt = 0; attempt < 60; attempt++) {
      const a = rng() * Math.PI * 2;
      const d = randRange(rng, dMin, dMax);
      const cx = Math.round(p1.tx + Math.cos(a) * d);
      const cz = Math.round(p1.tz + Math.sin(a) * d);
      if (!inside(cx, cz) || toBase(cx, cz) < 10.5 || Math.hypot(cx - c, cz - c) < 8) continue;
      const tiles = growClump(rng, cx, cz, count).filter(([x, z]) => inside(x, z) && toBase(x + 0.5, z + 0.5) >= 10);
      let placed = 0;
      for (const [x, z] of tiles) if (placeMirrored(res('tree', x, z, 0.8, 1.25))) placed++;
      if (placed > count * 0.6) return;
    }
  };
  if (treesNear(10, 18) < 45) forestAt(55, 12, 15);
  forestAt(30, 20, 28); // reservskog längre bort
  // Strögträd nära stadshuset.
  for (let i = 0, tries = 0; i < 3 && tries < 80; tries++) {
    const a = rng() * Math.PI * 2;
    const d = randRange(rng, 5.5, 8);
    const x = Math.round(p1.tx + Math.cos(a) * d - 0.5);
    const z = Math.round(p1.tz + Math.sin(a) * d - 0.5);
    if (distTc(x + 0.5, z + 0.5) < 3) continue;
    if (placeMirrored(res('tree', x, z, 0.8, 1.2))) i++;
  }

  // --- 4. Startpaket ---
  // Rutor som går att nå från stadshuset (uppdateras efter skogen).
  let reach = flood(blocked, size, p1.tx, p1.tz + 3);
  const reachable = (x: number, z: number) => inside(x, z) && reach[z * size + x] === 1;
  const hasReachableSide = (x: number, z: number) =>
    [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => reachable(x + dx, z + dz));
  const clusterCenters: { x: number; z: number }[] = [];
  const farFromClusters = (x: number, z: number, min: number) => clusterCenters.every((p) => Math.hypot(p.x - x, p.z - z) >= min);

  /** Resurser ska inte nudda varandra: rutorna runt en grupp (även diagonalt) måste vara fria.
   *  Med cutTrees räknas träd där som fria och huggs bort (reservläge om det inte går annars).
   *  Svarar med träden som ska bort, eller null om gruppen inte får plats. */
  const ringClear = (tiles: [number, number][], cutTrees: boolean): MapObject[] | null => {
    const own = new Set<number>();
    for (const [x, z] of tiles) {
      own.add(z * size + x);
      own.add((size - z - 1) * size + (size - x - 1));
    }
    const cut = new Set<MapObject>();
    for (const i of own) {
      const x = i % size;
      const z = (i - x) / size;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        const nz = z + dz;
        if (!inside(nx, nz)) continue;
        const j = nz * size + nx;
        if (own.has(j) || !blocked[j]) continue;
        if (!cutTrees) return null;
        const t = objects.find((o) => o.kind === 'tree' && o.tx === nx && o.tz === nz);
        if (!t) return null;
        cut.add(t);
      }
    }
    return [...cut];
  };
  const removeTrees = (trees: MapObject[]) => {
    for (const t of trees) {
      const idx = objects.indexOf(t);
      if (idx >= 0) objects.splice(idx, 1);
      blocked[t.tz * size + t.tx] = 0;
    }
  };

  const placeCluster = (kind: ObjectKind, count: number, dMin: number, dMax: number, spacing = 5): boolean => {
    for (let attempt = 0; attempt < 300; attempt++) {
      const a = rng() * Math.PI * 2;
      const d = randRange(rng, dMin, dMax);
      const cx = Math.round(p1.tx + Math.cos(a) * d);
      const cz = Math.round(p1.tz + Math.sin(a) * d);
      if (!farFromClusters(cx, cz, spacing)) continue;
      const tiles = growClump(rng, cx, cz, count);
      const ok = tiles.every(([x, z]) =>
        isFree(x, z) && isFree(size - x - 1, size - z - 1) && distTc(x + 0.5, z + 0.5) >= 4 && Math.hypot(x - c, z - c) >= 5);
      if (!ok || !tiles.some(([x, z]) => hasReachableSide(x, z)) || !tiles.some(([x, z]) => hasReachableSide(size - x - 1, size - z - 1))) continue;
      // Först försöken med en fri ring runt gruppen; går det inte huggs träd som nuddar den.
      const cut = ringClear(tiles, attempt >= 200);
      if (!cut) continue;
      removeTrees(cut);
      for (const [x, z] of tiles) placeMirrored(res(kind, x, z));
      clusterCenters.push({ x: cx, z: cz });
      return true;
    }
    return false;
  };
  placeCluster('berries', 6, 7, 9);
  placeCluster('gold', 7, 9, 12);
  placeCluster('stone', 5, 10, 13);
  placeCluster('gold', 4, 17, 23, 7);
  placeCluster('gold', 4, 19, 25, 7);
  placeCluster('stone', 4, 18, 24, 7);
  if (size >= LARGE_MAP) {
    // Stor karta: fler guld- och stenfält ute på kartan att expandera till.
    placeCluster('gold', 5, 28, 36, 8);
    placeCluster('stone', 4, 30, 38, 8);
    placeCluster('gold', 5, 36, 44, 8);
  }

  // Neutralt guld nära mitten, som spelarna slåss om.
  for (let attempt = 0; attempt < 40; attempt++) {
    const a = rng() * Math.PI * 2;
    const tiles = growClump(rng, Math.round(c + Math.cos(a) * 4), Math.round(c + Math.sin(a) * 4), 6);
    if (!tiles.every(([x, z]) => isFree(x, z) && isFree(size - x - 1, size - z - 1))) continue;
    if (!tiles.some(([x, z]) => hasReachableSide(x, z))) continue;
    const cut = ringClear(tiles, attempt >= 25);
    if (!cut) continue;
    removeTrees(cut);
    for (const [x, z] of tiles) placeMirrored(res('gold', x, z));
    break;
  }

  // --- 5. Djur (speglade på samma sätt) ---
  reach = flood(blocked, size, p1.tx, p1.tz + 3);
  const taken: { x: number; z: number }[] = [];
  // Skogsdungar: träd som rör varandra (även diagonalt), fler än LONE_TREE_MAX. Ensamma strögträd räknas inte.
  const treeTile = new Uint8Array(size * size);
  for (const o of objects) if (o.kind === 'tree') treeTile[o.tz * size + o.tx] = 1;
  const grove = new Uint8Array(size * size);
  const visited = new Uint8Array(size * size);
  for (let i = 0; i < treeTile.length; i++) {
    if (!treeTile[i] || visited[i]) continue;
    const group = [i];
    visited[i] = 1;
    for (let k = 0; k < group.length; k++) {
      const x = group[k] % size;
      const z = (group[k] - x) / size;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const j = (z + dz) * size + x + dx;
        if (!inside(x + dx, z + dz) || !treeTile[j] || visited[j]) continue;
        visited[j] = 1;
        group.push(j);
      }
    }
    if (group.length > LONE_TREE_MAX) for (const j of group) grove[j] = 1;
  }
  /** Ligger en skogsdunge närmare än gap rutor (från djuret till trädets ruta)? */
  const nearGrove = (x: number, z: number, gap: number): boolean => {
    const r = Math.ceil(gap);
    const tx = Math.floor(x);
    const tz = Math.floor(z);
    for (let gz = tz - r; gz <= tz + r; gz++) for (let gx = tx - r; gx <= tx + r; gx++) {
      if (!inside(gx, gz) || !grove[gz * size + gx]) continue;
      if (Math.hypot(Math.max(gx - x, 0, x - gx - 1), Math.max(gz - z, 0, z - gz - 1)) < gap) return true;
    }
    return false;
  };
  const animalOk = (x: number, z: number) => {
    const tx = Math.floor(x);
    const tz = Math.floor(z);
    const mx = Math.floor(size - x);
    const mz = Math.floor(size - z);
    return reachable(tx, tz) && inside(mx, mz) && !blocked[mz * size + mx] && distTc(x, z) >= 1.2 &&
      taken.every((p) => Math.hypot(p.x - x, p.z - z) >= 0.9);
  };
  const addAnimal = (kind: MapAnimal['kind'], x: number, z: number, owned: boolean) => {
    animals.push({ kind, x, z, owner: owned ? 0 : -1 });
    animals.push({ kind, x: size - x, z: size - z, owner: owned ? 1 : -1 });
    taken.push({ x, z });
  };
  /** En grupp djur runt en slumpad punkt dMin–dMax från stadshuset. */
  const herd = (kind: MapAnimal['kind'], count: number, dMin: number, dMax: number, owned = false, avoid: { x: number; z: number }[] = []): { x: number; z: number } | null => {
    // Får och hjortar står fritt från skogen. Finns ingen sådan plats minskas avståndet lite i taget.
    const wanted = kind === 'boar' ? 0 : animalForestGap;
    for (let attempt = 0; attempt < (wanted > 0 ? 1200 : 300); attempt++) {
      const gap = wanted * (1 - Math.floor(attempt / 300) / 3);
      const a = rng() * Math.PI * 2;
      const d = randRange(rng, dMin, dMax);
      const cx = p1.tx + Math.cos(a) * d;
      const cz = p1.tz + Math.sin(a) * d;
      if (gap > 0 && nearGrove(cx, cz, gap)) continue;
      if (!inside(Math.floor(cx), Math.floor(cz)) || Math.hypot(cx - c, cz - c) < 6) continue;
      if (avoid.some((p) => Math.hypot(p.x - cx, p.z - cz) < 8)) continue;
      const pts: [number, number][] = [];
      for (let i = 0; i < count && pts.length < count; i++) {
        for (let t = 0; t < 20; t++) {
          const x = cx + randRange(rng, -1.3, 1.3);
          const z = cz + randRange(rng, -1.3, 1.3);
          if (animalOk(x, z) && !(gap > 0 && nearGrove(x, z, gap)) && pts.every(([px, pz]) => Math.hypot(px - x, pz - z) >= 0.9)) {
            pts.push([x, z]);
            break;
          }
        }
      }
      if (pts.length < count) continue;
      for (const [x, z] of pts) addAnimal(kind, x, z, owned);
      return { x: cx, z: cz };
    }
    return null;
  };
  // Fyra får vid stadshuset (redan spelarens), två par längre bort som spejaren ska hitta,
  // och två par till ute på kartan.
  herd('sheep', 4, 4.2, 5.2, true);
  const pairs: { x: number; z: number }[] = [];
  for (let i = 0; i < 2; i++) {
    const p = herd('sheep', 2, 13, 20, false, pairs);
    if (p) pairs.push(p);
  }
  for (let i = 0; i < 2; i++) {
    const p = herd('sheep', 2, 24, 32, false, pairs);
    if (p) pairs.push(p);
  }
  // Hjortflock (3–4) och två vildsvin åt olika håll.
  herd('deer', randInt(rng, 3, 4), 16, 22, false, pairs);
  if (size >= LARGE_MAP) {
    // Stor karta: mer att hitta för spejaren längre ut.
    for (let i = 0; i < 2; i++) {
      const p = herd('sheep', 2, 34, 44, false, pairs);
      if (p) pairs.push(p);
    }
    const d = herd('deer', randInt(rng, 3, 4), 28, 38, false, pairs);
    if (d) pairs.push(d);
  }
  const boars: { x: number; z: number }[] = [];
  for (let i = 0; i < 2; i++) {
    const p = herd('boar', 1, 14, 19, false, boars);
    if (p) boars.push(p);
  }

  // --- 6. Vägkontroll: spelarna måste nå varandra, annars huggs en gata genom skogen ---
  reach = flood(blocked, size, p1.tx, p1.tz + 3);
  const p2Reach = [[0, 3], [3, 0], [0, -3], [-3, 0]].some(([dx, dz]) => reachable(p2.tx + dx, p2.tz + dz));
  if (!p2Reach) {
    const steps = Math.ceil(Math.hypot(p2.tx - p1.tx, p2.tz - p1.tz) * 2);
    for (let i = 0; i <= steps; i++) {
      const x = p1.tx + ((p2.tx - p1.tx) * i) / steps;
      const z = p1.tz + ((p2.tz - p1.tz) * i) / steps;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const tx = Math.floor(x) + dx;
        const tz = Math.floor(z) + dz;
        const idx = objects.findIndex((o) => o.kind === 'tree' && o.tx === tx && o.tz === tz);
        if (idx >= 0) {
          objects.splice(idx, 1);
          blocked[tz * size + tx] = 0;
        }
      }
    }
  }

  // --- 7. Reliker (som i AoE2: fem på en karta för två) ---
  // En mitt på kartan (sin egen spegelbild) och speglade par ute på kartan, långt från baserna.
  // Läggs sist, så att slumpen för resten av kartan är som förut.
  reach = flood(blocked, size, p1.tx, p1.tz + 3);
  const relics: { x: number; z: number }[] = [];
  const free = (tx: number, tz: number) => reachable(tx, tz) && reachable(size - tx - 1, size - tz - 1);
  if (free(c - 1, c - 1) || free(c - 1, c)) relics.push({ x: c, z: c });
  const relicOk = (tx: number, tz: number) => {
    const x = tx + 0.5;
    const z = tz + 0.5;
    if (tx < 5 || tz < 5 || tx >= size - 5 || tz >= size - 5 || !free(tx, tz)) return false;
    if (toBase(x, z) < Math.max(20, size * 0.18)) return false;
    // Inte på en fyndighets grannruta (relikerna ska ligga fritt).
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (inside(tx + dx, tz + dz) && blocked[(tz + dz) * size + tx + dx]) return false;
    return [...relics, ...relics.map((r) => ({ x: size - r.x, z: size - r.z }))].every((r) => Math.hypot(r.x - x, r.z - z) >= 14);
  };
  for (let attempt = 0; attempt < 400 && relics.length < RELIC_COUNT; attempt++) {
    const tx = randInt(rng, 5, size - 6);
    const tz = randInt(rng, 5, size - 6);
    if (!relicOk(tx, tz)) continue;
    // Bara den ena halvan (spegeln ger den andra), och aldrig ett par som ligger för nära sin spegel.
    if (Math.hypot(tx + 0.5 - (size - tx - 0.5), tz + 0.5 - (size - tz - 0.5)) < 14) continue;
    relics.push({ x: tx + 0.5, z: tz + 0.5 }, { x: size - tx - 0.5, z: size - tz - 0.5 });
  }

  return { seed, size, heights, blocked, objects, playerStarts, animals, relics };
}

/** Fria rutor som går att nå från (sx, sz) (fyra riktningar). Startar på närmaste fria ruta. */
export function flood(blocked: Uint8Array, size: number, sx: number, sz: number): Uint8Array {
  const out = new Uint8Array(size * size);
  let start = -1;
  for (let r = 0; r < 8 && start < 0; r++) {
    for (let dz = -r; dz <= r && start < 0; dz++) for (let dx = -r; dx <= r && start < 0; dx++) {
      const x = sx + dx;
      const z = sz + dz;
      if (x >= 0 && z >= 0 && x < size && z < size && !blocked[z * size + x]) start = z * size + x;
    }
  }
  if (start < 0) return out;
  const stack = [start];
  out[start] = 1;
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % size;
    const z = (i - x) / size;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= size || nz >= size) continue;
      const j = nz * size + nx;
      if (out[j] || blocked[j]) continue;
      out[j] = 1;
      stack.push(j);
    }
  }
  return out;
}

export type { Rng };
