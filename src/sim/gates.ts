// Portens form (som i AoE2): fyra rutor i rad längs muren, rakt eller diagonalt. De två yttersta är stolpar
// eller torn och de två mittersta är öppningen. (tx, tz) är den andra rutan i raden.

/** Riktningen för en port: längs x, längs z, längs (+x,+z) = d1 eller längs (+x,-z) = d2. */
export type GateAxis = 'x' | 'z' | 'd1' | 'd2';

export interface GateTile {
  x: number;
  z: number;
}

/** En byggnads yta: en fyrkant, eller en port (gateAxis satt). */
export interface Footprint {
  tx: number;
  tz: number;
  size: number;
  gateAxis?: GateAxis;
}

export const GATE_LENGTH = 4;
export const GATE_AXES: readonly GateAxis[] = ['x', 'z', 'd1', 'd2'];
export const GATE_DIR: Record<GateAxis, readonly [number, number]> = { x: [1, 0], z: [0, 1], d1: [1, 1], d2: [1, -1] };

/** Portens fyra rutor, från ena änden till den andra. Ruta 1 och 2 är öppningen. */
export function gateTiles(tx: number, tz: number, axis: GateAxis): GateTile[] {
  const [dx, dz] = GATE_DIR[axis];
  return [-1, 0, 1, 2].map((i) => ({ x: tx + dx * i, z: tz + dz * i }));
}

/** Rutorna i öppningen. */
export const gateOpening = (tx: number, tz: number, axis: GateAxis): GateTile[] => gateTiles(tx, tz, axis).slice(1, 3);

/** Alla rutor en byggnad täcker. */
export function tilesOf(r: Footprint): GateTile[] {
  if (r.gateAxis) return gateTiles(r.tx, r.tz, r.gateAxis);
  const out: GateTile[] = [];
  for (let z = r.tz; z < r.tz + r.size; z++) for (let x = r.tx; x < r.tx + r.size; x++) out.push({ x, z });
  return out;
}

/** Täcker byggnaden rutan? */
export function covers(r: Footprint, x: number, z: number): boolean {
  if (r.gateAxis) return gateTiles(r.tx, r.tz, r.gateAxis).some((t) => t.x === x && t.z === z);
  return x >= r.tx && z >= r.tz && x < r.tx + r.size && z < r.tz + r.size;
}

/** Byggnadens mitt. */
export const midX = (r: Footprint): number => r.tx + r.size / 2 + (r.gateAxis ? GATE_DIR[r.gateAxis][0] / 2 : 0);
export const midZ = (r: Footprint): number => r.tz + r.size / 2 + (r.gateAxis ? GATE_DIR[r.gateAxis][1] / 2 : 0);

/** Rutorna runt byggnaden: intill en sida, och snett intill ett hörn. */
export function tilesAround(r: Footprint): { sides: GateTile[]; corners: GateTile[] } {
  const own = tilesOf(r);
  const seen = new Set(own.map((t) => `${t.x},${t.z}`));
  const ring = (dirs: number[][]): GateTile[] => {
    const out: GateTile[] = [];
    for (const t of own) for (const [dx, dz] of dirs) {
      const key = `${t.x + dx},${t.z + dz}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ x: t.x + dx, z: t.z + dz });
    }
    return out;
  };
  const sides = ring([[1, 0], [-1, 0], [0, 1], [0, -1]]);
  return { sides, corners: ring([[1, 1], [1, -1], [-1, 1], [-1, -1]]) };
}

/** Står enheten så nära öppningen att porten ska öppnas? (Utseende och ljud.) */
export const nearGate = (r: Footprint, u: { x: number; z: number }): boolean => Math.hypot(u.x - midX(r), u.z - midZ(r)) < 2.1;

/**
 * Bästa platsen för en port som ska täcka rutan (tx, tz): den riktning och förskjutning som ligger bäst i muren.
 * Mest räknas att den ersätter murbitar och sluter an mot muren i ändarna; en öppning med en mur tvärs för är sämre.
 * Utan murar i närheten: längs x. axis låser riktningen. Null = den får inte plats åt något håll.
 */
export function bestGate(
  tx: number,
  tz: number,
  isWall: (x: number, z: number) => boolean,
  fits: (tiles: GateTile[]) => boolean,
  axis: GateAxis | null = null,
): { tx: number; tz: number; axis: GateAxis } | null {
  let best: { tx: number; tz: number; axis: GateAxis } | null = null;
  let top = -Infinity;
  for (const a of axis ? [axis] : GATE_AXES) {
    const [dx, dz] = GATE_DIR[a];
    for (const shift of [0, -1, 1, -2]) {
      const at = { tx: tx + dx * shift, tz: tz + dz * shift, axis: a };
      const tiles = gateTiles(at.tx, at.tz, a);
      let score = 0;
      for (const t of tiles) if (isWall(t.x, t.z)) score += 2;
      const ends = [-2, 3].filter((i) => isWall(at.tx + dx * i, at.tz + dz * i)).length;
      score += ends === 2 ? 10 : ends * 3; // sluter den tätt i båda ändar är det rätt, också i ett hål i muren
      if (a === 'x' || a === 'z') for (const t of tiles.slice(1, 3)) for (const s of [-1, 1]) if (isWall(t.x + dz * s, t.z + dx * s)) score -= 3;
      if (score <= top || !fits(tiles)) continue;
      top = score;
      best = at;
    }
  }
  return best;
}
