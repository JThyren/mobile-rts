// A* på rutnätet (8 riktningar, inga genvägar genom hörn) + utjämning med siktlinje.

export interface Grid {
  size: number;
  /** 0 = fri, 1 = blockerad, GATE_OPEN + ägare = öppen port (bara ägarens enheter går igenom). */
  blocked: Uint8Array;
  /** Vems rutnät det är: ägarens öppna portar går att passera. Saknas = portar blockerar alla. */
  owner?: number;
}

/** Värdet för en öppen port i rutnätet är GATE_OPEN + ägaren. */
export const GATE_OPEN = 2;

export interface Point {
  x: number;
  z: number;
}

const SQRT2 = Math.SQRT2;
const DIRS: [number, number, number][] = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, SQRT2], [1, -1, SQRT2], [-1, 1, SQRT2], [-1, -1, SQRT2],
];

export function isBlocked(grid: Grid, tx: number, tz: number): boolean {
  if (tx < 0 || tz < 0 || tx >= grid.size || tz >= grid.size) return true;
  const v = grid.blocked[tz * grid.size + tx];
  if (v === 0) return false;
  if (v === 1) return true;
  return grid.owner !== v - GATE_OPEN;
}

/** Närmaste fria ruta (bredden först). */
export function nearestFreeTile(grid: Grid, tx: number, tz: number, maxRadius = 20): Point | null {
  if (!isBlocked(grid, tx, tz)) return { x: tx, z: tz };
  for (let r = 1; r <= maxRadius; r++) {
    let best: Point | null = null;
    let bestD = Infinity;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const x = tx + dx;
        const z = tz + dz;
        if (isBlocked(grid, x, z)) continue;
        const d = dx * dx + dz * dz;
        if (d < bestD) {
          bestD = d;
          best = { x, z };
        }
      }
    }
    if (best) return best;
  }
  return null;
}

/** Returnerar vägpunkter (utan startpunkten) eller null om ingen väg finns. */
export function findPath(grid: Grid, sx: number, sz: number, gx: number, gz: number): Point[] | null {
  const size = grid.size;
  let start = { x: Math.floor(sx), z: Math.floor(sz) };
  if (isBlocked(grid, start.x, start.z)) {
    const s = nearestFreeTile(grid, start.x, start.z, 4);
    if (!s) return null;
    start = s;
  }
  let goal = { x: Math.floor(gx), z: Math.floor(gz) };
  let exactGoal = true;
  if (isBlocked(grid, goal.x, goal.z)) {
    const g = nearestFreeTile(grid, goal.x, goal.z);
    if (!g) return null;
    goal = g;
    exactGoal = false;
  }
  const startIdx = start.z * size + start.x;
  const goalIdx = search(grid, start, [goal]);
  if (goalIdx < 0) return null;
  const came = lastCame;

  const tiles: Point[] = [];
  for (let i = goalIdx; i !== -1 && i !== startIdx; i = came[i]) {
    const x = i % size;
    tiles.push({ x: x + 0.5, z: (i - x) / size + 0.5 });
  }
  tiles.reverse();
  if (exactGoal && tiles.length > 0) tiles[tiles.length - 1] = { x: gx, z: gz };
  if (exactGoal && tiles.length === 0) tiles.push({ x: gx, z: gz });
  if (!exactGoal && tiles.length === 0) tiles.push({ x: goal.x + 0.5, z: goal.z + 0.5 });

  return smoothPath(grid, { x: sx, z: sz }, tiles);
}

/**
 * Väg till den närmaste (räknat längs vägen) av flera fria målrutor, t.ex. rutorna runt en byggnad.
 * Mål som inte går att nå (en ficka bakom en mur) hoppas över i stället för att hela vägen misslyckas.
 * Vägen slutar i målrutans mitt. Null om inget mål går att nå.
 */
export function findPathToAny(grid: Grid, sx: number, sz: number, goals: Point[]): Point[] | null {
  const size = grid.size;
  const free = goals.filter((g) => !isBlocked(grid, g.x, g.z));
  if (free.length === 0) return null;
  let start = { x: Math.floor(sx), z: Math.floor(sz) };
  if (isBlocked(grid, start.x, start.z)) {
    const s = nearestFreeTile(grid, start.x, start.z, 4);
    if (!s) return null;
    start = s;
  }
  const startIdx = start.z * size + start.x;
  const goalIdx = search(grid, start, free);
  if (goalIdx < 0) return null;
  const tiles: Point[] = [];
  for (let i = goalIdx; i !== -1 && i !== startIdx; i = lastCame[i]) {
    const x = i % size;
    tiles.push({ x: x + 0.5, z: (i - x) / size + 0.5 });
  }
  tiles.reverse();
  if (tiles.length === 0) {
    const x = goalIdx % size;
    tiles.push({ x: x + 0.5, z: (goalIdx - x) / size + 0.5 });
  }
  return smoothPath(grid, { x: sx, z: sz }, tiles);
}

/** Föregångarna från senaste sökningen (läses direkt efter search). */
let lastCame = new Int32Array(0);

/** A* från start till närmaste av målen (fria rutor). Returnerar målets index, eller -1. */
function search(grid: Grid, start: Point, goals: Point[]): number {
  const size = grid.size;
  const startIdx = start.z * size + start.x;
  const goalSet = new Set(goals.map((g) => g.z * size + g.x));
  const g = new Float32Array(size * size).fill(Infinity);
  const came = new Int32Array(size * size).fill(-1);
  lastCame = came;
  const closed = new Uint8Array(size * size);
  const heap = new MinHeap();
  // Avstånd till närmaste mål (diagonalt avstånd) – underskattar aldrig.
  const h = (x: number, z: number) => {
    let best = Infinity;
    for (const goal of goals) {
      const dx = Math.abs(x - goal.x);
      const dz = Math.abs(z - goal.z);
      const d = dx + dz + (SQRT2 - 2) * Math.min(dx, dz);
      if (d < best) best = d;
    }
    return best;
  };
  g[startIdx] = 0;
  heap.push(startIdx, h(start.x, start.z));
  if (goalSet.has(startIdx)) return startIdx;
  while (heap.size > 0) {
    const cur = heap.pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    if (goalSet.has(cur)) return cur;
    const cx = cur % size;
    const cz = (cur - cx) / size;
    for (const [dx, dz, cost] of DIRS) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (isBlocked(grid, nx, nz)) continue;
      if (dx !== 0 && dz !== 0 && (isBlocked(grid, cx + dx, cz) || isBlocked(grid, cx, cz + dz))) continue;
      const ni = nz * size + nx;
      if (closed[ni]) continue;
      const ng = g[cur] + cost;
      if (ng < g[ni]) {
        g[ni] = ng;
        came[ni] = cur;
        heap.push(ni, ng + h(nx, nz));
      }
    }
  }
  return -1;
}

/** Hoppar över vägpunkter som går att nå i rak linje. */
function smoothPath(grid: Grid, from: Point, pts: Point[]): Point[] {
  const out: Point[] = [];
  let anchor = from;
  let i = 0;
  while (i < pts.length) {
    let j = pts.length - 1;
    while (j > i && !lineOfSight(grid, anchor, pts[j])) j--;
    out.push(pts[j]);
    anchor = pts[j];
    i = j + 1;
  }
  return out;
}

export function lineOfSight(grid: Grid, a: Point, b: Point, clearance = 0.3): boolean {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz);
  if (len < 1e-6) return true;
  const nx = (-dz / len) * clearance;
  const nz = (dx / len) * clearance;
  const steps = Math.ceil(len / 0.2);
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const x = a.x + dx * t;
    const z = a.z + dz * t;
    if (isBlocked(grid, Math.floor(x), Math.floor(z))) return false;
    if (isBlocked(grid, Math.floor(x + nx), Math.floor(z + nz))) return false;
    if (isBlocked(grid, Math.floor(x - nx), Math.floor(z - nz))) return false;
  }
  return true;
}

class MinHeap {
  private items: number[] = [];
  private prios: number[] = [];
  get size(): number {
    return this.items.length;
  }
  push(item: number, prio: number): void {
    const it = this.items;
    const pr = this.prios;
    let i = it.length;
    it.push(item);
    pr.push(prio);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (pr[p] <= prio) break;
      it[i] = it[p];
      pr[i] = pr[p];
      i = p;
    }
    it[i] = item;
    pr[i] = prio;
  }
  pop(): number {
    const it = this.items;
    const pr = this.prios;
    const top = it[0];
    const lastI = it.pop()!;
    const lastP = pr.pop()!;
    const n = it.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        if (l >= n) break;
        const r = l + 1;
        const c = r < n && pr[r] < pr[l] ? r : l;
        if (pr[c] >= lastP) break;
        it[i] = it[c];
        pr[i] = pr[c];
        i = c;
      }
      it[i] = lastI;
      pr[i] = lastP;
    }
    return top;
  }
}
