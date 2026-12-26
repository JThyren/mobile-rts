// Stridslabbet: en liten karta där man ställer upp två arméer, formar terrängen (kullar, trädlinjer,
// byggnader, murar) och trycker Starta. Uppställningen är ren data: världen byggs om från den vid varje
// ändring och vid "Igen", så att samma strid går att köra om och om igen (simuleringen är deterministisk).

import { bestGate, covers, gateTiles, type GateAxis } from './gates';
import type { GameMap, MapObject } from './testMap';
import { UNIT_TYPES, BUILDING_TYPES, type BuildingKind, type UnitKind } from './defs';

/** Kartans storlek i rutor. */
export const BATTLE_MAP_SIZE = 48;
/** Högsta höjden penseln kan bygga (kullarnas höjdbonus gäller redan vid låga skillnader). */
export const BATTLE_MAX_HEIGHT = 4;

/** Enheterna som går att ställa upp, i menyns ordning (fotfolk, skyttar, ryttare, borgens, belägring, munkar, villagers). */
export const BATTLE_UNITS: UnitKind[] = [
  'swordsman', 'longswordsman', 'twoHandedSwordsman', 'champion', 'spearman', 'pikeman', 'halberdier',
  'archer', 'crossbowman', 'skirmisher', 'eliteSkirmisher',
  'scout', 'lightCavalry', 'knight',
  'drabant', 'eliteDrabant', 'petard',
  'ram', 'cappedRam', 'siegeRam', 'mangonel', 'scorpion', 'trebuchet',
  'monk', 'villager',
];

/** Byggnaderna i byggmenyn (murarna målas med fingret, resten placeras med ett tryck). */
export const BATTLE_BUILDINGS: BuildingKind[] = [
  'palisade', 'palisadeGate', 'stoneWall', 'gate', 'tower', 'castle', 'house', 'barracks', 'archery', 'stable', 'blacksmith', 'mill', 'siegeWorkshop', 'monastery', 'university', 'bombardTower',
];

export interface BattleTeam {
  /** Antal per enhetstyp. */
  units: Partial<Record<UnitKind, number>>;
  /** Formationens framkant (mitten), i rutor. Formationen vänds mot det andra lagets punkt. */
  x: number;
  z: number;
  /** Datorn styr laget (anfaller med AI:ns mikro). Av = laget står kvar (blått lag: du styr). */
  ai: boolean;
  /** Smedjans uppgraderingar: 0 = inga, 1 = första nivån, 2 = båda nivåerna. */
  smith: 0 | 1 | 2 | 3;
}

export interface BattleSetup {
  size: number;
  /** Höjd per hörnpunkt, (size+1)² värden. */
  heights: number[];
  /** Rutor med träd (index tz*size+tx). */
  trees: number[];
  buildings: { kind: BuildingKind; tx: number; tz: number; owner: number; gateAxis?: GateAxis }[];
  teams: [BattleTeam, BattleTeam];
}

export function defaultBattleSetup(): BattleSetup {
  const size = BATTLE_MAP_SIZE;
  return {
    size,
    heights: new Array((size + 1) * (size + 1)).fill(0),
    trees: [],
    buildings: [],
    teams: [
      { units: { swordsman: 8, archer: 8 }, x: size * 0.39, z: size / 2, ai: false, smith: 0 },
      { units: { spearman: 8, skirmisher: 8 }, x: size * 0.61, z: size / 2, ai: true, smith: 0 },
    ],
  };
}

/** Läser en sparad uppställning; något som inte stämmer blir standard. */
export function parseBattleSetup(json: string | null): BattleSetup {
  const d = defaultBattleSetup();
  if (!json) return d;
  try {
    const s = JSON.parse(json) as Partial<BattleSetup>;
    if (s.size !== d.size || !Array.isArray(s.heights) || s.heights.length !== d.heights.length) return d;
    const team = (t: Partial<BattleTeam> | undefined, def: BattleTeam): BattleTeam => {
      const units: Partial<Record<UnitKind, number>> = {};
      for (const k of BATTLE_UNITS) {
        const n = Number(t?.units?.[k] ?? 0);
        if (n > 0) units[k] = Math.min(60, Math.floor(n));
      }
      return {
        units,
        x: clampNum(t?.x, 1, d.size - 1, def.x),
        z: clampNum(t?.z, 1, d.size - 1, def.z),
        ai: typeof t?.ai === 'boolean' ? t.ai : def.ai,
        smith: t?.smith === 1 || t?.smith === 2 || t?.smith === 3 ? t.smith : 0,
      };
    };
    return {
      size: d.size,
      heights: s.heights.map((h) => clampNum(h, 0, BATTLE_MAX_HEIGHT, 0)),
      trees: (s.trees ?? []).filter((i) => Number.isInteger(i) && i >= 0 && i < d.size * d.size),
      buildings: (s.buildings ?? []).filter((b) => BATTLE_BUILDINGS.includes(b.kind) && (b.owner === 0 || b.owner === 1)),
      teams: [team(s.teams?.[0], d.teams[0]), team(s.teams?.[1], d.teams[1])],
    };
  } catch {
    return d;
  }
}

function clampNum(v: unknown, min: number, max: number, def: number): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
}

/** Kartan för uppställningen: höjderna och träden (inga stadshus, inga resurser, inga djur). */
export function battleMap(setup: BattleSetup): GameMap {
  const size = setup.size;
  const blocked = new Uint8Array(size * size);
  const objects: MapObject[] = [];
  for (const i of [...new Set(setup.trees)].sort((a, b) => a - b)) {
    const tx = i % size;
    const tz = Math.floor(i / size);
    blocked[i] = 1;
    // Variation efter rutan (deterministiskt, utan slump).
    const h = Math.sin(i * 12.9898) * 43758.5453;
    const r = h - Math.floor(h);
    objects.push({ kind: 'tree', tx, tz, size: 1, owner: -1, scale: 0.85 + r * 0.35, rot: r * Math.PI * 2 });
  }
  return {
    seed: 1,
    size,
    heights: Float32Array.from(setup.heights),
    blocked,
    objects,
    playerStarts: [
      { tx: Math.round(setup.teams[0].x), tz: Math.round(setup.teams[0].z) },
      { tx: Math.round(setup.teams[1].x), tz: Math.round(setup.teams[1].z) },
    ],
    animals: [],
    relics: [],
    bare: true,
  };
}

/** Raden i formationen (0 = längst fram): fotfolk, ryttare, skyttar, belägring, villagers. */
function rowRank(kind: UnitKind): number {
  switch (UNIT_TYPES[kind].class) {
    case 'infantry':
      return 0;
    case 'cavalry':
      return 1;
    case 'archer':
      return 2;
    case 'siege':
      return 3;
    default:
      return 4;
  }
}

/**
 * Platserna för lagets enheter: rader vinkelräta mot riktningen till fienden, fotfolk längst fram.
 * Varje sort börjar på en ny rad (så att den syns som en egen grupp).
 */
export function formation(setup: BattleSetup, owner: number): { kind: UnitKind; x: number; z: number }[] {
  const team = setup.teams[owner];
  const other = setup.teams[1 - owner];
  let fx = other.x - team.x;
  let fz = other.z - team.z;
  const l = Math.hypot(fx, fz);
  if (l < 0.01) {
    fx = owner === 0 ? 1 : -1;
    fz = 0;
  } else {
    fx /= l;
    fz /= l;
  }
  const rx = -fz;
  const rz = fx;
  const kinds = BATTLE_UNITS.filter((k) => (team.units[k] ?? 0) > 0).sort((a, b) => rowRank(a) - rowRank(b));
  const total = kinds.reduce((s, k) => s + (team.units[k] ?? 0), 0);
  const width = Math.max(4, Math.min(14, Math.ceil(Math.sqrt(total * 2))));
  const out: { kind: UnitKind; x: number; z: number }[] = [];
  let depth = 0;
  for (const k of kinds) {
    const n = team.units[k] ?? 0;
    const gap = Math.max(0.8, UNIT_TYPES[k].radius * 2 + 0.25);
    for (let i = 0; i < n; i += width) {
      const inRow = Math.min(width, n - i);
      for (let c = 0; c < inRow; c++) {
        const side = (c - (inRow - 1) / 2) * gap;
        out.push({ kind: k, x: team.x - fx * depth + rx * side, z: team.z - fz * depth + rz * side });
      }
      depth += gap;
    }
  }
  return out;
}

// ---------- Redigering (ren data: anroparen bygger om världen efteråt) ----------

export type HeightTool = 'raise' | 'lower' | 'flatten' | 'smooth';

/**
 * Höjdpenseln runt (x, z) med mjuk kant. amount = hur mycket (per anrop, redan gånger tiden).
 * flatten drar mot level (höjden där draget började), smooth mot grannarnas medel.
 */
export function brushHeight(setup: BattleSetup, x: number, z: number, radius: number, tool: HeightTool, amount: number, level = 0): void {
  const n = setup.size + 1;
  const h = setup.heights;
  const src = tool === 'smooth' ? h.slice() : h;
  const x0 = Math.max(0, Math.floor(x - radius));
  const x1 = Math.min(setup.size, Math.ceil(x + radius));
  const z0 = Math.max(0, Math.floor(z - radius));
  const z1 = Math.min(setup.size, Math.ceil(z + radius));
  for (let vz = z0; vz <= z1; vz++) {
    for (let vx = x0; vx <= x1; vx++) {
      const d = Math.hypot(vx - x, vz - z) / radius;
      if (d >= 1) continue;
      const fall = 1 - d * d * (3 - 2 * d); // mjuk kant
      const i = vz * n + vx;
      let v = h[i];
      if (tool === 'raise') v += amount * fall;
      else if (tool === 'lower') v -= amount * fall;
      else {
        let target = level;
        if (tool === 'smooth') {
          let s = 0;
          let c = 0;
          for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
            const ax = vx + dx;
            const az = vz + dz;
            if (ax < 0 || az < 0 || ax > setup.size || az > setup.size) continue;
            s += src[az * n + ax];
            c++;
          }
          target = s / c;
        }
        v += (target - v) * Math.min(1, amount * 1.5 * fall);
      }
      h[i] = Math.min(BATTLE_MAX_HEIGHT, Math.max(0, v));
    }
  }
}

/** Rutorna inom radien (minst rutan under fingret). */
function tilesIn(setup: BattleSetup, x: number, z: number, radius: number): number[] {
  const out: number[] = [];
  const r = Math.max(0.5, radius);
  for (let tz = Math.floor(z - r); tz <= Math.floor(z + r); tz++) {
    for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) {
      if (tx < 0 || tz < 0 || tx >= setup.size || tz >= setup.size) continue;
      if (Math.hypot(tx + 0.5 - x, tz + 0.5 - z) <= r || (tx === Math.floor(x) && tz === Math.floor(z))) out.push(tz * setup.size + tx);
    }
  }
  return out;
}

/** Byggnaden som står på rutan (index i listan), annars −1. */
export function buildingIndexAt(setup: BattleSetup, tx: number, tz: number): number {
  return setup.buildings.findIndex((b) => covers({ ...b, size: BUILDING_TYPES[b.kind].size }, tx, tz));
}

/** Planterar träd (eller tar bort dem med add = false). Inte där det står byggnader. */
export function paintTrees(setup: BattleSetup, x: number, z: number, radius: number, add: boolean): boolean {
  const set = new Set(setup.trees);
  let changed = false;
  for (const i of tilesIn(setup, x, z, radius)) {
    if (add) {
      if (set.has(i) || buildingIndexAt(setup, i % setup.size, Math.floor(i / setup.size)) >= 0) continue;
      set.add(i);
    } else if (!set.delete(i)) continue;
    changed = true;
  }
  if (changed) setup.trees = [...set];
  return changed;
}

/** Suddar träd och byggnader under penseln. */
export function eraseAt(setup: BattleSetup, x: number, z: number, radius: number): boolean {
  let changed = paintTrees(setup, x, z, radius, false);
  for (const i of tilesIn(setup, x, z, radius)) {
    const b = buildingIndexAt(setup, i % setup.size, Math.floor(i / setup.size));
    if (b >= 0) {
      setup.buildings.splice(b, 1);
      changed = true;
    }
  }
  return changed;
}

/**
 * Lägger en byggnad (gratis och färdig). Får inte gå utanför kartan, över träd eller andra byggnader –
 * utom en port, som ersätter murbitarna den hamnar på och vänds längs muren (som i spelet).
 */
export function placeBattleBuilding(setup: BattleSetup, kind: BuildingKind, tx: number, tz: number, owner: number): boolean {
  const def = BUILDING_TYPES[kind];
  const s = def.size;
  if (tx < 0 || tz < 0 || tx + s > setup.size || tz + s > setup.size) return false;
  const trees = new Set(setup.trees);
  if (def.gate) {
    const at = (x: number, z: number) => setup.buildings[buildingIndexAt(setup, x, z)];
    const isWall = (x: number, z: number) => {
      const b = at(x, z);
      return !!b && b.owner === owner && !!(BUILDING_TYPES[b.kind].wall || BUILDING_TYPES[b.kind].gate);
    };
    const free = (t: { x: number; z: number }) => {
      const b = at(t.x, t.z);
      return t.x >= 0 && t.z >= 0 && t.x < setup.size && t.z < setup.size && !trees.has(t.z * setup.size + t.x) &&
        (!b || (b.owner === owner && !!BUILDING_TYPES[b.kind].wall));
    };
    const g = bestGate(tx, tz, isWall, (tiles) => tiles.every(free));
    if (!g) return false;
    for (const t of gateTiles(g.tx, g.tz, g.axis)) {
      const i = buildingIndexAt(setup, t.x, t.z);
      if (i >= 0) setup.buildings.splice(i, 1);
    }
    setup.buildings.push({ kind, tx: g.tx, tz: g.tz, owner, gateAxis: g.axis });
    return true;
  }
  for (let z = tz; z < tz + s; z++) {
    for (let x = tx; x < tx + s; x++) {
      if (trees.has(z * setup.size + x)) return false;
      if (buildingIndexAt(setup, x, z) >= 0) return false;
    }
  }
  setup.buildings.push({ kind, tx, tz, owner });
  return true;
}

/** Färdiga terränger att börja från (byggnaderna och arméerna behålls). */
export const TERRAIN_PRESETS = {
  flat: 'Slätt',
  hill: 'Kulle i mitten',
  ridge: 'Höjd på ena sidan',
  pass: 'Pass genom skog',
} as const;
export type TerrainPreset = keyof typeof TERRAIN_PRESETS;

export function applyPreset(setup: BattleSetup, preset: TerrainPreset): void {
  const size = setup.size;
  const n = size + 1;
  setup.heights = new Array(n * n).fill(0);
  setup.trees = [];
  const c = size / 2;
  if (preset === 'hill') brushHeight(setup, c, c, 9, 'raise', 2.4);
  if (preset === 'ridge') {
    for (let z = 4; z <= size - 4; z += 2) brushHeight(setup, size * 0.72, z, 7, 'raise', 0.5);
    for (let i = 0; i < 3; i++) brushHeight(setup, size * 0.72, c, 30, 'smooth', 1);
  }
  if (preset === 'pass') {
    for (let x = 0; x < size; x++) {
      for (let z = 0; z < size; z++) {
        const wave = Math.sin(x * 0.45) * 1.2;
        const gap = Math.abs(z + 0.5 - c);
        if (gap > 4 + wave * 0.5 && gap < 11 + wave) setup.trees.push(z * size + x);
      }
    }
    // Arméerna ska inte stå i skogen.
    const keep = (i: number) => setup.teams.every((t) => Math.hypot((i % size) + 0.5 - t.x, Math.floor(i / size) + 0.5 - t.z) > 6);
    setup.trees = setup.trees.filter((i) => keep(i) && buildingIndexAt(setup, i % size, Math.floor(i / size)) < 0);
  }
}
