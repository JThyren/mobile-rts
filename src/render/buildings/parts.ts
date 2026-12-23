// Byggnadernas delar: väggar (timmer, plank, korsvirke, sten), tak, fönster, dörrar, tyg och redskap.
// Väggar ritas i väggens eget plan: x åt höger längs väggen, y uppåt, z ut mot betraktaren.
// Mått i rutor. En människa är cirka 0,78 hög, så en dörr är 0,65–0,8.

import * as THREE from 'three';
import { heaterShield, roundShield, spear, sword } from '../figures/gear';
import type { Mesher } from '../figures/mesher';
import type { Mason, V3 } from './mason';

const c = (hex: number): THREE.Color => new THREE.Color(hex);
const mul = (a: THREE.Color, k: number): THREE.Color => a.clone().multiplyScalar(k);
export const blend = (a: THREE.Color, b: THREE.Color, t: number): THREE.Color => a.clone().lerp(b, t);

export const P = {
  timber: c(0x6a5240), timberDark: c(0x4a3a2e), plank: c(0x957a5a), plankPale: c(0xb39a74), log: c(0x836a50), logEnd: c(0xcdb285),
  thatch: c(0xb09a68), straw: c(0xdfc47c), plaster: c(0xeaddbf), plasterShade: c(0xd2c09a),
  field: c(0x9f9786), stone: c(0xbcb3a2), ashlar: c(0xeae1ce), quoin: c(0xa39a8c), mortar: c(0x7f7565), slate: c(0x66625f),
  iron: c(0x4b4f54), steel: c(0xaab1b7), gold: c(0xe0b040), rope: c(0xc9ab74),
  earth: c(0xb5a47f), earthDark: c(0x86714f), pave: c(0xb3a88f), grass: c(0x7d9a52), leaf: c(0x5f8a45), leafDark: c(0x48703a),
  dark: c(0x2a2019), amber: c(0xe0a94c), glass: c(0x4a5a62), water: c(0x5b8299), white: c(0xf1e9d8), red: c(0xb23a2e),
  sack: c(0xd9c597), soot: c(0x37302c), glow: c(0xff8a3a), ember: c(0xffc060), clay: c(0xb8623f), hay: c(0xd8bd6c),
};

export interface Team {
  main: THREE.Color;
  /** Taket: lite dovare än fanorna, som målade spån och pannor. */
  roof: THREE.Color;
  light: THREE.Color;
  dark: THREE.Color;
}
export const teamOf = (hex: number): Team => {
  const main = c(hex);
  return { main, roof: blend(main, c(0x5a5560), 0.12), light: blend(main, P.white, 0.85), dark: mul(main, 0.6) };
};

/** Epokens byggsätt (0 = mörka tiden … 3 = imperietiden). */
export interface Look {
  a: number;
  wall: 'logs' | 'frame' | 'stone';
  stone: THREE.Color;
  quoin: THREE.Color;
  /** Sten i socklar och grunder. */
  foot: THREE.Color;
  roof: 'shingle' | 'tile';
}
export const LOOKS: Look[] = [
  { a: 0, wall: 'logs', stone: P.field, quoin: P.field, foot: P.field, roof: 'shingle' },
  { a: 1, wall: 'frame', stone: P.field, quoin: P.field, foot: P.field, roof: 'shingle' },
  { a: 2, wall: 'stone', stone: P.stone, quoin: P.quoin, foot: P.field, roof: 'tile' },
  { a: 3, wall: 'stone', stone: P.ashlar, quoin: c(0xcabfa9), foot: P.stone, roof: 'tile' },
];

// ---------- Väggar ----------

/** Öppning i en vägg: mitten x, underkanten y. arch = rundbåge högst upp (räknas in i höjden). */
export interface Hole {
  x: number;
  y: number;
  w: number;
  h: number;
  arch?: boolean;
}
type Rect = [number, number, number, number];

/** Rektangeln minus öppningarna (som flera mindre rektanglar). */
function minus(r: Rect, holes: Hole[]): Rect[] {
  let out = [r];
  for (const o of holes) {
    const [a, b, d, e] = [o.x - o.w / 2, o.y, o.x + o.w / 2, o.y + o.h];
    out = out.flatMap(([x0, y0, x1, y1]) => {
      if (a >= x1 || d <= x0 || b >= y1 || e <= y0) return [[x0, y0, x1, y1] as Rect];
      const s: Rect[] = [];
      if (a > x0) s.push([x0, y0, a, y1]);
      if (d < x1) s.push([d, y0, x1, y1]);
      const [m0, m1] = [Math.max(a, x0), Math.min(d, x1)];
      if (b > y0) s.push([m0, y0, m1, b]);
      if (e < y1) s.push([m0, e, m1, y1]);
      return s;
    });
  }
  return out.filter(([x0, y0, x1, y1]) => x1 - x0 > 0.012 && y1 - y0 > 0.012);
}

/** Platta i väggen, ljusare upptill (eller mot ena sidan) så att den ser rundad ut. */
function plate(k: Mason, [x0, y0, x1, y1]: Rect, z: number, color: THREE.Color, side = false): void {
  const [lo, hi] = [mul(color, 0.84), mul(color, 1.07)];
  k.poly([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], side ? [hi, lo, lo, hi] : [lo, lo, hi, hi]);
}

/** Bakgrunden (fogar), insidan och murkrönet, ett varv i taget så att väggen kan växa. */
function core(k: Mason, L: number, h: number, back: THREE.Color, holes: Hole[], thick = 0.1): void {
  const n = Math.max(1, Math.round(h / 0.2));
  for (let i = 0; i < n; i++) {
    const [y0, y1] = [(h * i) / n, (h * (i + 1)) / n];
    k.piece(() => {
      for (const [a, b, d, e] of minus([0, y0, L, y1], holes)) {
        k.poly([[a, b, 0], [d, b, 0], [d, e, 0], [a, e, 0]], back);
        k.poly([[d, b, -thick], [a, b, -thick], [a, e, -thick], [d, e, -thick]], back);
      }
      for (const [a, , d] of minus([0, y1 - 0.02, L, y1], holes)) k.poly([[a, y1, 0], [d, y1, 0], [d, y1, -thick], [a, y1, -thick]], back);
    });
  }
}

interface StoneOpts {
  row?: number;
  len?: number;
  color: THREE.Color;
  holes?: Hole[];
  /** Hur mycket stenarna skiljer sig åt. */
  vary?: number;
  /** Kant som smalnar av uppåt (gavlar): vänster och höger gräns på höjden y. */
  edge?: (y: number) => [number, number];
  y?: number;
}
/** Murade stenar i skift på en yta [0..L] × [y..y+h]. */
export function stones(k: Mason, L: number, h: number, o: StoneOpts): void {
  const { row = 0.15, len = 0.27, color, holes = [], vary = 0.13, edge, y = 0 } = o;
  const n = Math.max(1, Math.round(h / row));
  const g = 0.009;
  for (let i = 0; i < n; i++) {
    const [y0, y1] = [y + (h * i) / n + g, y + (h * (i + 1)) / n - g];
    let x = -k.rnd() * len * 0.8;
    while (x < L - 0.02) {
      const w = len * (0.65 + k.rnd() * 0.7);
      const end = x + w > L - 0.05 ? L : x + w;
      const col = k.tint(color, vary);
      const z = 0.012 + (k.rnd() < 0.12 ? 0.014 : 0);
      const cell: Rect = [Math.max(0, x) + g, y0, end - g, y1];
      if (edge) {
        const [l0, r0] = edge(y0);
        const [l1, r1] = edge(y1);
        const cl = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
        const [a, b, d, e] = [cl(cell[0], l0, r0), cl(cell[2], l0, r0), cl(cell[2], l1, r1), cl(cell[0], l1, r1)];
        if (b - a > 0.01 || d - e > 0.01) k.poly([[a, y0, z], [b, y0, z], [d, y1, z], [e, y1, z]], [mul(col, 0.84), mul(col, 0.84), mul(col, 1.07), mul(col, 1.07)]);
      } else for (const r of minus(cell, holes)) plate(k, r, z, col);
      x = end;
    }
  }
}

export function stoneWall(k: Mason, L: number, h: number, color: THREE.Color, holes: Hole[] = [], o: Partial<StoneOpts> = {}): void {
  core(k, L, h, P.mortar, holes);
  stones(k, L, h, { color, holes, ...o });
}

/** Hörnkedja: större huggna stenar växelvis långa och korta vid väggens båda ändar. */
export function quoins(k: Mason, L: number, h: number, color: THREE.Color, y = 0, size = 0.2): void {
  const n = Math.max(1, Math.round(h / size));
  for (let i = 0; i < n; i++) {
    const w = i % 2 ? 0.13 : 0.21;
    const [y0, y1] = [y + (h * i) / n + 0.006, y + (h * (i + 1)) / n - 0.006];
    for (const s of [0, 1]) {
      const col = k.tint(color, 0.09);
      const x0 = s ? L - w : -0.024;
      const x1 = s ? L + 0.024 : w;
      k.piece(() => {
        plate(k, [x0, y0, x1, y1], 0.026, col);
        const xe = s ? x0 : x1;
        k.poly(s ? [[xe, y0, 0], [xe, y0, 0.026], [xe, y1, 0.026], [xe, y1, 0]] : [[xe, y0, 0.026], [xe, y0, 0], [xe, y1, 0], [xe, y1, 0.026]], mul(col, 0.8));
        k.poly([[x0, y1, 0.026], [x1, y1, 0.026], [x1, y1, 0], [x0, y1, 0]], col);
      });
    }
  }
}

/** Plankvägg: stående (eller liggande) brädor med springor emellan. */
export function plankWall(k: Mason, L: number, h: number, color: THREE.Color, holes: Hole[] = [], o: { board?: number; lying?: boolean } = {}): void {
  core(k, L, h, mul(color, 0.42), holes);
  planks(k, L, h, color, holes, o);
}
export function planks(k: Mason, L: number, h: number, color: THREE.Color, holes: Hole[] = [], o: { board?: number; lying?: boolean } = {}): void {
  const { board = 0.13, lying = false } = o;
  const span = lying ? h : L;
  const n = Math.max(1, Math.round(span / board));
  for (let i = 0; i < n; i++) {
    const [a, b] = [(span * i) / n + 0.006, (span * (i + 1)) / n - 0.006];
    const col = k.tint(color, 0.16);
    const z = 0.012 + k.rnd() * 0.012;
    if (lying) for (const r of minus([0, a, L, b], holes)) plate(k, r, z, col);
    else {
      // Stående brädor läggs i två längder, så att väggen växer uppåt under bygget.
      const cut = h * (0.35 + k.rnd() * 0.3);
      for (const [y0, y1] of [[0, cut], [cut + 0.006, h]]) for (const r of minus([a, y0, b, y1], holes)) plate(k, r, z, col, true);
    }
  }
}

/** Timmervägg: liggande stockar med knutar som sticker ut i hörnen. shift = varannan vägg ligger ett halvt varv högre. */
export function logWall(k: Mason, L: number, h: number, color: THREE.Color, holes: Hole[] = [], shift = false, r = 0.075): void {
  core(k, L, h, mul(color, 0.4), holes);
  const n = Math.max(1, Math.round(h / (2 * r)));
  const rr = h / n / 2;
  const seg = 4;
  for (let i = 0; i < n; i++) {
    const y = rr * (2 * i + 1) + (shift ? rr : 0);
    if (y > h) continue;
    const col = k.tint(color, 0.13);
    const cuts = holes.filter((o) => y > o.y && y < o.y + o.h);
    const ext = y + rr > h - 0.12 ? 0.015 : 0.1 + k.rnd() * 0.03;
    k.piece(() => {
      for (const [x0, , x1] of minus([-ext, 0, L + ext, 1], cuts.map((o) => ({ ...o, y: -1, h: 3 })))) {
        for (let s = 0; s < seg; s++) {
          const [a0, a1] = [-1.35 + (2.7 * s) / seg, -1.35 + (2.7 * (s + 1)) / seg];
          const [n0, n1] = [a0, a1].map((a) => new THREE.Vector3(0, Math.sin(a), Math.cos(a)));
          const at = (x: number, a: number): V3 => [x, y + Math.sin(a) * rr, Math.cos(a) * rr * 0.95 - 0.02];
          k.poly([at(x0, a0), at(x1, a0), at(x1, a1), at(x0, a1)], col, [n0, n0, n1, n1]);
        }
        for (const [x, s] of [[x0, -1], [x1, 1]] as const) {
          const ring = Array.from({ length: 8 }, (_, j) => [x, y + Math.sin((j / 8) * 6.283 * s) * rr, Math.cos((j / 8) * 6.283 * s) * rr * 0.95 - 0.02] as V3).reverse();
          k.poly(ring, k.tint(P.logEnd, 0.1));
        }
      }
    });
  }
}

/** Putsad yta med lite ojämn färg, mörkare nedtill. */
export function plasterWall(k: Mason, L: number, h: number, holes: Hole[] = [], color = P.plaster): void {
  core(k, L, h, mul(color, 0.8), holes);
  const nx = Math.max(1, Math.round(L / 0.36));
  const ny = Math.max(1, Math.round(h / 0.36));
  const shade = Array.from({ length: (nx + 1) * (ny + 1) }, (_, i) => blend(P.plasterShade, color, Math.min(1, 0.35 + k.rnd() * 0.6 + (Math.floor(i / (nx + 1)) / ny) * 0.35)));
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const cell: Rect = [(L * i) / nx, (h * j) / ny, (L * (i + 1)) / nx, (h * (j + 1)) / ny];
      const q = (a: number, b: number) => shade[b * (nx + 1) + a];
      const cut = minus(cell, holes);
      if (cut.length === 1 && cut[0][2] - cut[0][0] > (L / nx) * 0.99 && cut[0][3] - cut[0][1] > (h / ny) * 0.99) {
        k.poly([[cell[0], cell[1], 0.006], [cell[2], cell[1], 0.006], [cell[2], cell[3], 0.006], [cell[0], cell[3], 0.006]], [q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1)]);
      } else for (const [a, b, d, e] of cut) k.poly([[a, b, 0.006], [d, b, 0.006], [d, e, 0.006], [a, e, 0.006]], q(i, j));
    }
  }
}

/** En bjälke i väggens plan, från (x0, y0) till (x1, y1). */
export function timber(k: Mason, x0: number, y0: number, x1: number, y1: number, w = 0.075, color = P.timber, z = 0.012, d = 0.05): void {
  k.beam([x0, y0, z], [x1, y1, z], w, d, k.tint(color, 0.12));
}

/** Korsvirke: syll, hammarband, stolpar och snedsträvor. posts = stolparnas x (ändarna får alltid stolpar). */
export function frameTimbers(k: Mason, L: number, h: number, posts: number[], braces: [number, number][] = [], rail = 0): void {
  timber(k, 0, 0.035, L, 0.035, 0.08);
  for (const x of [0.03, ...posts, L - 0.03]) timber(k, x, 0, x, h, 0.075);
  if (rail) timber(k, 0, rail, L, rail, 0.065);
  for (const [a, b] of braces) timber(k, a, 0.06, b, h - 0.05, 0.06);
  timber(k, -0.02, h - 0.04, L + 0.02, h - 0.04, 0.085);
}

export interface RoomSide {
  holes?: Hole[];
  posts?: number[];
  braces?: [number, number][];
  rail?: number;
  /** Ritas ovanpå väggen (dörrar, fönster, sköldar) i väggens plan. */
  deco?: (L: number) => void;
}

/**
 * Rektangulärt hus: fyra väggar i epokens byggsätt runt (x, z), med stenfot. Ordning: fram (+z), höger, bak, vänster.
 */
export function room(k: Mason, look: Look, o: { x: number; z: number; y: number; w: number; d: number; h: number; wall?: Look['wall'] | 'planks'; foot?: number; stone?: THREE.Color; row?: number; quoin?: boolean; sides?: (RoomSide | undefined)[] }): void {
  const { x, z, y, w, d, h, sides = [], foot = 0.13 } = o;
  const kind = o.wall ?? look.wall;
  const at: [number, number, number, number][] = [
    [x - w / 2, z + d / 2, 0, w],
    [x + w / 2, z + d / 2, Math.PI / 2, d],
    [x + w / 2, z - d / 2, Math.PI, w],
    [x - w / 2, z - d / 2, -Math.PI / 2, d],
  ];
  at.forEach(([ax, az, ry, L], i) => {
    const s = sides[i] ?? {};
    const holes = s.holes ?? [];
    k.at(ax, y, az, ry, () => k.during('wall', () => {
      if (kind === 'stone') {
        stoneWall(k, L, h, o.stone ?? look.stone, holes, { row: o.row });
        if (o.quoin !== false) quoins(k, L, h, look.quoin);
      } else if (kind === 'logs') logWall(k, L, h, P.log, holes, i % 2 === 1);
      else if (kind === 'planks') {
        plankWall(k, L, h, P.plank, holes);
        for (const px of [0.03, ...(s.posts ?? []), L - 0.03]) timber(k, px, 0, px, h, 0.085);
        timber(k, 0, h - 0.04, L, h - 0.04, 0.08);
      } else {
        plasterWall(k, L, h, holes);
        frameTimbers(k, L, h, s.posts ?? [], s.braces, s.rail);
      }
      s.deco?.(L);
    }));
    if (foot > 0) k.at(ax, y, az, ry, () => footing(k, L, foot, look.foot, holes));
  });
}

/** Stenfot: grova stenar längs väggens nederkant (hoppar över dörrar). */
export function footing(k: Mason, L: number, h: number, color: THREE.Color, holes: Hole[] = []): void {
  k.during('base', () => {
    let x = -0.05;
    while (x < L + 0.04) {
      const w = Math.min(0.16 + k.rnd() * 0.14, L + 0.05 - x);
      const mid = x + w / 2;
      if (w > 0.04 && !holes.some((o) => o.y < h && mid > o.x - o.w / 2 - 0.02 && mid < o.x + o.w / 2 + 0.02)) {
        k.box(mid, -0.12, 0.01, w - 0.012, 0.12 + h * (0.82 + k.rnd() * 0.3), 0.11 + k.rnd() * 0.02, k.tint(color, 0.14), { taper: 0.95 });
      }
      x += w;
    }
  });
}

/** Trekantig gavel med bredden w och höjden h, mitt på x = 0 med underkanten på y = 0. */
export function gableFace(k: Mason, w: number, h: number, kind: 'stone' | 'planks' | 'plaster', color: THREE.Color, timbers = true): void {
  const back = kind === 'plaster' ? P.plasterShade : kind === 'stone' ? P.mortar : mul(color, 0.42);
  k.poly([[-w / 2, 0, 0], [w / 2, 0, 0], [0, h, 0]], back);
  k.poly([[w / 2, 0, -0.08], [-w / 2, 0, -0.08], [0, h, -0.08]], back);
  const top = (x: number) => h * (1 - Math.abs(x) / (w / 2));
  if (kind === 'stone') k.at(-w / 2, 0, 0, 0, () => stones(k, w, h, { color, edge: (y) => [(y / h) * (w / 2), w - (y / h) * (w / 2)] }));
  else if (kind === 'planks') {
    const n = Math.max(2, Math.round(w / 0.13 / 2) * 2);
    for (let i = 0; i < n; i++) {
      const [a, b] = [-w / 2 + (w * i) / n + 0.006, -w / 2 + (w * (i + 1)) / n - 0.006];
      const z = 0.012 + k.rnd() * 0.01;
      k.poly([[a, 0, z], [b, 0, z], [b, Math.max(0.001, top(b)), z], [a, Math.max(0.001, top(a)), z]], k.tint(color, 0.16));
    }
  } else {
    k.poly([[-w / 2, 0, 0.006], [w / 2, 0, 0.006], [0, h, 0.006]], color);
    if (!timbers) return;
    timber(k, 0, 0, 0, h * 0.96, 0.07);
    for (const s of [-1, 1]) {
      timber(k, s * w * 0.27, 0, s * w * 0.27, top(w * 0.27) - 0.02, 0.06);
      timber(k, 0, h * 0.12, s * w * 0.24, h * 0.46, 0.055);
    }
    timber(k, -w / 2 + 0.05, 0.03, w / 2 - 0.05, 0.03, 0.06);
  }
}

// ---------- Fönster och dörrar ----------

/** Laibningar och mörk botten i en öppning (z inåt). */
function recess(k: Mason, o: Hole, depth: number, side: THREE.Color): void {
  const [a, b, d, e] = [o.x - o.w / 2, o.y, o.x + o.w / 2, o.y + o.h];
  k.piece(() => {
    k.poly([[a, b, 0.012], [a, b, -depth], [a, e, -depth], [a, e, 0.012]], mul(side, 0.8));
    k.poly([[d, b, -depth], [d, b, 0.012], [d, e, 0.012], [d, e, -depth]], mul(side, 0.7));
    k.poly([[a, b, 0.012], [d, b, 0.012], [d, b, -depth], [a, b, -depth]], side);
  });
}

/** Rundbåge: fyller hörnen runt bågen och lägger kilstenar. (Öppningens höjd räknar in bågen.) */
export function archStones(k: Mason, o: Hole, fill: THREE.Color, color: THREE.Color, w = 0.085, jambs = true): void {
  const r = o.w / 2;
  const cy = o.y + o.h - r;
  const top = o.y + o.h;
  const n = 8;
  const p = (i: number, rr = r): [number, number] => [o.x - Math.cos((i / n) * Math.PI) * rr, cy + Math.sin((i / n) * Math.PI) * rr];
  for (let i = 0; i < n; i++) {
    const [[x0, y0], [x1, y1]] = [p(i), p(i + 1)];
    k.poly([[x0, y0, 0.012], [x1, y1, 0.012], [x1, top + 0.001, 0.012], [x0, top + 0.001, 0.012]], k.tint(fill, 0.1));
  }
  const vn = Math.max(5, Math.round((Math.PI * (r + w / 2)) / 0.13)) | 1;
  for (let i = 0; i < vn; i++) {
    const at = (t: number, rr: number, z: number): V3 => [o.x - Math.cos(t * Math.PI) * rr, cy + Math.sin(t * Math.PI) * rr, z];
    const [t0, t1] = [(i + 0.05) / vn, (i + 0.95) / vn];
    const key = i === (vn - 1) / 2 ? 1.35 : 1;
    const col = k.tint(color, 0.1);
    k.piece(() => {
      k.poly([at(t0, r - 0.01, 0.035), at(t1, r - 0.01, 0.035), at(t1, r + w * key, 0.035), at(t0, r + w * key, 0.035)], col);
      k.poly([at(t0, r + w * key, 0.035), at(t1, r + w * key, 0.035), at(t1, r + w * key, 0), at(t0, r + w * key, 0)], col);
      k.poly([at(t0, r - 0.01, -0.06), at(t1, r - 0.01, -0.06), at(t1, r - 0.01, 0.035), at(t0, r - 0.01, 0.035)], mul(col, 0.6));
    });
  }
  if (!jambs) return;
  const m = Math.max(1, Math.round((cy - o.y) / 0.16));
  for (let i = 0; i < m; i++) {
    for (const s of [-1, 1]) {
      const h = (cy - o.y) / m;
      const ww = i % 2 ? w : w * 1.45;
      k.box(o.x + s * (r + ww / 2 - 0.01), o.y + h * i + 0.004, 0.008, ww, h - 0.008, 0.055, k.tint(color, 0.1));
    }
  }
}

export interface WindowOpts {
  pane?: THREE.Color;
  /** Luckor på sidorna i den här färgen. */
  shutters?: THREE.Color;
  /** Omfattning i sten i stället för trä. */
  stone?: THREE.Color;
  fill?: THREE.Color;
  box?: boolean;
}
/** Fönster i öppningen o: ruta med spröjs, karm, fönsterbräda och ev. luckor. */
export function windowIn(k: Mason, o: Hole, w: WindowOpts = {}): void {
  const { pane = P.glass, stone } = w;
  const [a, d] = [o.x - o.w / 2, o.x + o.w / 2];
  recess(k, o, 0.06, stone ?? P.timber);
  k.poly([[a, o.y, -0.055], [d, o.y, -0.055], [d, o.y + o.h, -0.055], [a, o.y + o.h, -0.055]], [mul(pane, 0.75), mul(pane, 0.75), mul(pane, 1.1), mul(pane, 1.1)]);
  const bar = stone ? P.iron : P.timberDark;
  k.box(o.x, o.y, -0.045, 0.022, o.h, 0.02, bar);
  k.box(o.x, o.y + o.h * 0.52, -0.045, o.w, 0.022, 0.02, bar);
  if (o.arch) archStones(k, o, w.fill ?? P.stone, stone ?? P.quoin, 0.055, true);
  else {
    const col = stone ?? P.timber;
    const t = stone ? 0.06 : 0.045;
    k.box(a - t / 2, o.y - 0.01, 0.015, t, o.h + 0.02, 0.05, k.tint(col, 0.08));
    k.box(d + t / 2, o.y - 0.01, 0.015, t, o.h + 0.02, 0.05, k.tint(col, 0.08));
    k.box(o.x, o.y + o.h, 0.018, o.w + 2 * t + 0.02, t, 0.06, k.tint(col, 0.08));
  }
  k.box(o.x, o.y - 0.045, 0.035, o.w + 0.14, 0.045, 0.1, k.tint(stone ?? P.plank, 0.08));
  if (w.shutters) {
    for (const s of [-1, 1]) {
      k.at(o.x + s * (o.w / 2 + 0.05), o.y, 0.03, s * -0.22, () => {
        const sw = o.w * 0.5;
        for (let i = 0; i < 2; i++) k.box(s * (sw * (i + 0.5)) / 2, 0, 0, sw / 2 - 0.006, o.h, 0.022, k.tint(w.shutters!, 0.12));
        for (const y of [0.16, 0.74]) k.box((s * sw) / 2, o.h * y, 0.012, sw - 0.01, 0.03, 0.022, mul(w.shutters!, 0.72));
      });
    }
  }
  if (w.box) {
    k.during('prop', () => {
      k.box(o.x, o.y - 0.12, 0.1, o.w + 0.08, 0.09, 0.1, P.timber);
      for (let i = 0; i < 5; i++) {
        const x = a + (o.w * (i + 0.5)) / 5;
        k.ball(x, o.y - 0.015, 0.11, 0.035, P.leaf, 5, true);
        k.ball(x + 0.01, o.y + 0.02, 0.125, 0.02, i % 2 ? P.red : P.white, 4, true);
      }
    });
  }
}

/** Dörr av stående plankor med järnband. double = två dörrblad. */
export function doorIn(k: Mason, o: Hole, d: { color?: THREE.Color; stone?: THREE.Color; fill?: THREE.Color; double?: boolean; cross?: boolean; step?: boolean } = {}): void {
  const { color = P.plank, stone, double = false, cross = false, step = true } = d;
  recess(k, o, 0.06, stone ?? P.timber);
  const [a, w] = [o.x - o.w / 2, o.w];
  const n = Math.max(3, Math.round(w / 0.085));
  const bodyTop = o.y + o.h;
  k.poly([[a, o.y, -0.056], [a + w, o.y, -0.056], [a + w, bodyTop, -0.056], [a, bodyTop, -0.056]], mul(color, 0.35));
  for (let i = 0; i < n; i++) plate(k, [a + (w * i) / n + 0.004, o.y, a + (w * (i + 1)) / n - 0.004, bodyTop], -0.045 + k.rnd() * 0.008, k.tint(mul(color, 0.82), 0.12), true);
  for (const y of [0.18, 0.68]) k.box(o.x, o.y + o.h * y, -0.035, w * 0.94, 0.035, 0.02, P.iron);
  if (cross) {
    for (const s of double ? [-1, 1] : [0]) {
      const cx = o.x + (s * w) / 4;
      const hw = double ? w / 4 - 0.03 : w / 2 - 0.04;
      for (const q of [-1, 1]) k.beam([cx - q * hw, o.y + o.h * 0.22, -0.028], [cx + q * hw, o.y + o.h * 0.68, -0.028], 0.04, 0.02, mul(color, 0.62));
    }
  }
  if (double) k.box(o.x, o.y, -0.035, 0.022, o.h, 0.022, mul(color, 0.4));
  for (const s of double ? [-1, 1] : [1]) k.ball(o.x + s * (double ? 0.05 : w * 0.32), o.y + o.h * 0.45, -0.02, 0.022, P.iron, 5);
  if (o.arch) archStones(k, o, d.fill ?? P.stone, stone ?? P.quoin);
  else {
    const col = stone ?? P.timber;
    const t = stone ? 0.09 : 0.065;
    for (const s of [-1, 1]) k.box(o.x + s * (w / 2 + t / 2 - 0.005), o.y, 0.015, t, o.h, 0.07, k.tint(col, 0.08));
    k.box(o.x, bodyTop - 0.004, 0.02, w + 2 * t + 0.06, t + 0.01, 0.09, k.tint(col, 0.08));
  }
  if (step) k.during('base', () => k.box(o.x, o.y - 0.12, 0.1, w + 0.14, 0.15, 0.2, k.tint(P.field, 0.1)));
}

// ---------- Tak ----------

export interface RoofOpts {
  color: THREE.Color;
  kind?: 'shingle' | 'tile' | 'thatch' | 'slate' | 'boards';
  row?: number;
  col?: number;
  /** Hur mycket tonen växlar mellan pannorna. */
  vary?: number;
}
/** Takfall som skiftade spån eller pannor: a, b = takfoten (vänster, höger utifrån sett), c, d = nocken (höger, vänster). */
export function slope(k: Mason, a: V3, b: V3, e: V3, d: V3, o: RoofOpts): void {
  const kind = o.kind ?? 'shingle';
  const { row = kind === 'thatch' ? 0.24 : 0.165, col = kind === 'thatch' ? 0.075 : kind === 'boards' ? 0.2 : 0.155, vary = kind === 'thatch' ? 0.2 : kind === 'tile' ? 0.13 : 0.2, color } = o;
  const [A, B, C, D] = [a, b, e, d].map((p) => new THREE.Vector3(...p));
  const along = B.clone().sub(A).normalize();
  const up = D.clone().sub(A);
  up.addScaledVector(along, -up.dot(along));
  const len = up.length();
  up.normalize();
  const n = new THREE.Vector3().crossVectors(along, up).normalize();
  const s = (p: THREE.Vector3) => p.clone().sub(A).dot(along);
  const [sa, sb, sc, sd] = [0, s(B), s(C), s(D)];
  const rows = Math.max(1, Math.round(len / row));
  const thick = kind === 'thatch' ? 0.05 : kind === 'boards' ? 0.02 : 0.026;
  const lo = (v: number) => sa + (sd - sa) * v;
  const hi = (v: number) => sb + (sc - sb) * v;
  const at = (x: number, v: number, z: number): V3 => {
    const p = A.clone().addScaledVector(along, x).addScaledVector(up, v * len).addScaledVector(n, z);
    return [p.x, p.y, p.z];
  };
  const clamp = (x: number, l: number, h: number) => Math.max(l, Math.min(h, x));
  const mid = (sa + sb) / 2;
  const under = mul(color, 0.5);
  for (let r = 0; r < rows; r++) {
    const v0 = r / rows;
    const v1 = Math.min(1, (r + 1) / rows + 0.02);
    const [l0, h0, l1, h1] = [lo(v0), hi(v0), lo(v1), hi(v1)];
    // Underlaget, mörkt mellan pannorna.
    k.poly([at(l0, v0, -0.004), at(h0, v0, -0.004), at(h1, v1, -0.004), at(l1, v1, -0.004)], under);
    const off = kind === 'boards' ? 0 : r % 2 ? 0.5 : 0;
    const from = Math.floor((Math.min(l0, l1) - mid) / col - off) - 1;
    const to = Math.ceil((Math.max(h0, h1) - mid) / col - off) + 1;
    for (let i = from; i <= to; i++) {
      const [x0, x1] = [mid + (i + off) * col, mid + (i + 1 + off) * col];
      const g = kind === 'thatch' ? 0 : 0.004;
      const [p0, p1, p2, p3] = [clamp(x0 + g, l0, h0), clamp(x1 - g, l0, h0), clamp(x1 - g, l1, h1), clamp(x0 + g, l1, h1)];
      if (p1 - p0 < 0.008 && p2 - p3 < 0.008) continue;
      const drop = (kind === 'tile' ? 0.03 : kind === 'boards' ? 0 : kind === 'thatch' ? 0.4 : 0.12) * k.rnd() * (row / len);
      const worn = k.rnd();
      const tone = k.tint(worn < 0.07 ? blend(color, P.slate, 0.3) : worn > 0.94 ? mul(color, 0.74) : color, vary);
      const [lit, dim] = [mul(tone, 1.06), mul(tone, 0.8)];
      const z = thick * (0.85 + k.rnd() * 0.3);
      // Pannor är kupade: normalerna lutar ut åt sidorna.
      const bend = kind === 'tile' ? 0.42 : kind === 'thatch' ? 0.2 : 0;
      const [nl, nr] = [n.clone().addScaledVector(along, -bend).normalize(), n.clone().addScaledVector(along, bend).normalize()];
      k.piece(() => {
        const [q0, q1] = [at(p0, v0 - drop, z), at(p1, v0 - drop, z)];
        k.poly([q0, q1, at(p2, v1, 0.004), at(p3, v1, 0.004)], [lit, lit, dim, dim], [nl, nr, nr, nl]);
        k.poly([at(p0, v0 - drop, -0.01), at(p1, v0 - drop, -0.01), q1, q0], mul(tone, 0.62));
      });
    }
  }
}

/** Nockpannor (eller nockbräda) längs p–q. */
export function ridge(k: Mason, p: V3, q: V3, color: THREE.Color, r = 0.055): void {
  const a = new THREE.Vector3(...p);
  const dir = new THREE.Vector3(...q).sub(a);
  const len = dir.length();
  const n = Math.max(1, Math.round(len / 0.19));
  dir.normalize();
  const side = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize();
  const up = new THREE.Vector3().crossVectors(dir, side);
  k.in(new THREE.Matrix4().makeBasis(side, up, dir).setPosition(a), () => {
    for (let i = 0; i < n; i++) {
      const col = k.tint(color, 0.12);
      const [z0, z1] = [(len * i) / n, (len * (i + 1)) / n + 0.012];
      k.piece(() => {
        for (let s = 0; s < 4; s++) {
          const [a0, a1] = [-1.45 + 2.9 * (s / 4), -1.45 + 2.9 * ((s + 1) / 4)];
          const [n0, n1] = [a0, a1].map((t) => new THREE.Vector3(Math.sin(t), Math.cos(t), 0));
          const at = (t: number, z: number, rr: number): V3 => [Math.sin(t) * rr, Math.cos(t) * rr - r * 0.35, z];
          k.poly([at(a0, z1, r), at(a1, z1, r), at(a1, z0, r * 0.9), at(a0, z0, r * 0.9)], col, [n0, n1, n1, n0]);
        }
        k.poly(Array.from({ length: 5 }, (_, s) => { const t = 1.45 - 2.9 * (s / 4); return [Math.sin(t) * r, Math.cos(t) * r - r * 0.35, z1] as V3; }), mul(col, 0.7));
      });
    }
  });
}

export interface GableOpts extends RoofOpts {
  /** Utstick vid takfoten och vid gavlarna. */
  over?: number;
  end?: number;
  trim?: THREE.Color;
  /** Gavelfält: material och färg (ritas i vägglivet). */
  gable?: { kind: 'stone' | 'planks' | 'plaster'; color: THREE.Color };
  /** Ritas i gavelns plan (0 = höger, 1 = vänster). */
  deco?: (side: number) => void;
}
/** Sadeltak med nocken längs x: w = väggens längd, d = husets djup, h = nockens höjd över väggkrönet (y = 0). */
const LIFT = 0.06;
export function gableRoof(k: Mason, w: number, d: number, h: number, o: GableOpts): void {
  k.at(0, LIFT, 0, 0, () => gableRoofAt(k, w, d, h, o));
}
function gableRoofAt(k: Mason, w: number, d: number, h: number, o: GableOpts): void {
  const { over = 0.09, end = 0.1, trim = P.timber } = o;
  const drop = (over * h) / (d / 2);
  const [L, e] = [w / 2 + end, d / 2 + over];
  k.during('frame', () => {
    for (let i = 0; i <= Math.round(w / 0.45); i++) {
      const x = -w / 2 + (w * i) / Math.round(w / 0.45);
      for (const s of [-1, 1]) k.beam([x, -0.1, s * (d / 2 - 0.02)], [x, h - 0.1, 0], 0.05, 0.05, k.tint(P.plank, 0.1), [0, 1, 0]);
    }
    k.beam([-L + 0.02, h - 0.1, 0], [L - 0.02, h - 0.1, 0], 0.06, 0.06, P.timber, [0, 1, 0]);
    if (o.gable) {
      for (const s of [1, -1]) k.at((s * w) / 2, 0, 0, (s * Math.PI) / 2, () => { k.poly([[-d / 2, -LIFT, 0], [d / 2, -LIFT, 0], [d / 2, -0.04, 0], [-d / 2, -0.04, 0]], mul(o.gable!.color, 0.8));
        k.at(0, -0.04, 0, 0, () => gableFace(k, d, h, o.gable!.kind, o.gable!.color));
      });
    }
  });
  k.during('roof', () => {
    slope(k, [-L, -drop, e], [L, -drop, e], [L, h, 0], [-L, h, 0], o);
    slope(k, [L, -drop, -e], [-L, -drop, -e], [-L, h, 0], [L, h, 0], o);
    for (const s of [-1, 1]) {
      // Vindskivor längs gavelkanten.
      for (const q of [-1, 1]) k.beam([s * L, -drop - 0.02, q * e], [s * L, h + 0.01, 0], 0.03, 0.1, k.tint(trim, 0.08), [0, 1, 0]);
    }
    ridge(k, [-L - 0.02, h + 0.015, 0], [L + 0.02, h + 0.015, 0], mul(o.color, 0.86));
    if (o.deco) for (const s of [0, 1]) k.at(s ? -w / 2 : w / 2, 0, 0, s ? -Math.PI / 2 : Math.PI / 2, () => o.deco!(s));
  });
}

/** Valmat tak: w × d, nockens halva längd r (0 = pyramid). top > 0 = avkapat på höjden h med halvbredden top (tak runt en kärna). */
export function hipRoof(k: Mason, w: number, d: number, h: number, o: RoofOpts & { over?: number; r?: number; top?: [number, number]; rafters?: boolean }): void {
  k.at(0, LIFT, 0, 0, () => hipRoofAt(k, w, d, h, o));
}
function hipRoofAt(k: Mason, w: number, d: number, h: number, o: RoofOpts & { over?: number; r?: number; top?: [number, number]; rafters?: boolean }): void {
  const { over = 0.1, r = 0, top } = o;
  const [tx, tz] = top ?? [r, 0];
  const [x, z] = [w / 2 + over, d / 2 + over];
  const drop = (over * h) / Math.max(0.01, d / 2 - tz);
  const y0 = -drop;
  if (o.rafters !== false) {
    k.during('frame', () => {
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.beam([sx * (w / 2 - 0.03), -0.1, sz * (d / 2 - 0.03)], [sx * tx, h - 0.13, sz * tz], 0.05, 0.05, P.plank, [0, 1, 0]);
      for (const s of [-1, 1]) {
        k.beam([0, -0.1, s * (d / 2 - 0.03)], [0, h - 0.13, s * tz], 0.045, 0.045, P.plank, [0, 1, 0]);
        k.beam([s * (w / 2 - 0.03), -0.1, 0], [s * tx, h - 0.13, 0], 0.045, 0.045, P.plank, [0, 1, 0]);
      }
    });
  }
  k.during('roof', () => {
    slope(k, [-x, y0, z], [x, y0, z], [tx, h, tz], [-tx, h, tz], o);
    slope(k, [x, y0, -z], [-x, y0, -z], [-tx, h, -tz], [tx, h, -tz], o);
    slope(k, [x, y0, z], [x, y0, -z], [tx, h, -tz], [tx, h, tz], o);
    slope(k, [-x, y0, -z], [-x, y0, z], [-tx, h, tz], [-tx, h, -tz], o);
    const col = mul(o.color, 0.86);
    for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) ridge(k, [sx * x, y0 + 0.02, sz * z], [sx * tx, h + 0.015, sz * tz], col, 0.045);
    if (!top && r > 0) ridge(k, [-r - 0.03, h + 0.015, 0], [r + 0.03, h + 0.015, 0], col);
  });
}

/** Rund kon med pannor. */
export function coneRoof(k: Mason, r: number, h: number, o: RoofOpts): void {
  const rows = Math.max(3, Math.round(Math.hypot(r, h) / (o.row ?? 0.165)));
  k.during('roof', () => {
    k.piece(() => k.lathe([[r * 0.97, 0], [0, h * 0.99]], 14, mul(o.color, 0.45)));
    for (let i = 0; i < rows; i++) {
      const [v0, v1] = [i / rows, Math.min(1, (i + 1.12) / rows)];
      const n = Math.max(6, Math.round((2 * Math.PI * r * (1 - v0)) / (o.col ?? 0.16)));
      for (let j = 0; j < n; j++) {
        const [a0, a1] = [((j + 0.03 + (i % 2) / 2) / n) * 6.2832, ((j + 0.97 + (i % 2) / 2) / n) * 6.2832];
        const bend = 0.5 / n;
        const p = (a: number, v: number, z: number): V3 => [Math.sin(a) * (r * (1 - v) + z), h * v, Math.cos(a) * (r * (1 - v) + z)];
        const nn = (a: number) => new THREE.Vector3(Math.sin(a) * h, r, Math.cos(a) * h).normalize();
        const tone = k.tint(k.rnd() < 0.08 ? mul(o.color, 0.76) : o.color, o.vary ?? 0.18);
        const [lit, dim] = [mul(tone, 1.06), mul(tone, 0.78)];
        k.piece(() => {
          k.poly([p(a0, v0 - 0.02, 0.034), p(a1, v0 - 0.02, 0.034), p(a1, v1, 0.004), p(a0, v1, 0.004)], [lit, lit, dim, dim], [nn(a0 - bend * 2), nn(a1 + bend * 2), nn(a1 + bend * 2), nn(a0 - bend * 2)]);
          k.poly([p(a0, v0 - 0.02, -0.02), p(a1, v0 - 0.02, -0.02), p(a1, v0 - 0.02, 0.034), p(a0, v0 - 0.02, 0.034)], mul(tone, 0.6));
        });
      }
    }
  });
}

/** Skärmtak med bräder på sidorna: från yBack (vid z = zb) ned till yFront (vid z = zf). */
export function leanTo(k: Mason, w: number, zb: number, yb: number, zf: number, yf: number, o: RoofOpts & { trim?: THREE.Color }): void {
  k.during('frame', () => {
    const n = Math.max(2, Math.round(w / 0.4));
    for (let i = 0; i <= n; i++) k.beam([-w / 2 + 0.05 + ((w - 0.1) * i) / n, yf - 0.05, zf], [-w / 2 + 0.05 + ((w - 0.1) * i) / n, yb - 0.05, zb], 0.045, 0.045, k.tint(P.plank, 0.1), [0, 1, 0]);
  });
  k.during('roof', () => {
    slope(k, [-w / 2, yf, zf], [w / 2, yf, zf], [w / 2, yb, zb], [-w / 2, yb, zb], o);
    for (const s of [-1, 1]) k.beam([(s * w) / 2, yf - 0.02, zf], [(s * w) / 2, yb, zb], 0.03, 0.09, o.trim ?? P.timber, [0, 1, 0]);
  });
}

// ---------- Runda torn och tinnar ----------

/** Rund stenmur med radien r0 nedtill och r1 upptill. */
export function roundWall(k: Mason, r0: number, r1: number, h: number, color: THREE.Color, o: { row?: number; len?: number; y?: number } = {}): void {
  const { row = 0.16, len = 0.24, y = 0 } = o;
  const n = Math.max(1, Math.round(h / row));
  const m = Math.max(9, Math.round((2 * Math.PI * Math.max(r0, r1)) / len));
  const inner = Math.cos(Math.PI / m) - 0.02;
  for (let i = 0; i < n; i++) {
    const [t0, t1] = [i / n, (i + 1) / n];
    const [ra, rb] = [r0 + (r1 - r0) * t0, r0 + (r1 - r0) * t1];
    k.at(0, y, 0, 0, () => k.lathe([[ra * inner, h * t0], [rb * inner, h * t1]], m, P.mortar));
    for (let j = 0; j < m; j++) {
      const [a0, a1] = [((j + (i % 2) / 2 + 0.02) / m) * 6.2832, ((j + 1 + (i % 2) / 2 - 0.02) / m) * 6.2832];
      const p = (a: number, r: number, yy: number): V3 => [Math.sin(a) * r, y + yy, Math.cos(a) * r];
      const nn = (a: number) => new THREE.Vector3(Math.sin(a), (r0 - r1) / h, Math.cos(a)).normalize();
      const col = k.tint(color, 0.13);
      k.poly([p(a0, ra, h * t0 + 0.007), p(a1, ra, h * t0 + 0.007), p(a1, rb, h * t1 - 0.007), p(a0, rb, h * t1 - 0.007)], [mul(col, 0.86), mul(col, 0.86), mul(col, 1.06), mul(col, 1.06)], [nn(a0), nn(a1), nn(a1), nn(a0)]);
    }
  }
}

/** En tinne med avfasad topp. */
export function merlon(k: Mason, x: number, y: number, z: number, w: number, h: number, d: number, color: THREE.Color, cap: THREE.Color, ry = 0): void {
  k.piece(() => k.at(x, y, z, ry, () => {
    k.box(0, 0, 0, w, h, d, k.tint(color, 0.1));
    k.box(0, h, 0, w + 0.03, 0.035, d + 0.03, k.tint(cap, 0.08), { taper: 0.82 });
  }));
}

/** Tinnar längs en sträcka från (x0, z0) till (x1, z1). */
export function crenels(k: Mason, x0: number, z0: number, x1: number, z1: number, y: number, color: THREE.Color, cap: THREE.Color, o: { w?: number; h?: number; d?: number; n?: number; ends?: boolean } = {}): void {
  const { w = 0.16, h = 0.17, d = 0.13, ends = true } = o;
  const len = Math.hypot(x1 - x0, z1 - z0);
  const n = o.n ?? Math.max(2, Math.round((len - w) / (w * 1.95)) + 1);
  const ry = Math.atan2(-(z1 - z0), x1 - x0);
  for (let i = 0; i < n; i++) {
    if (!ends && (i === 0 || i === n - 1)) continue;
    const t = (w / 2 + ((len - w) * i) / (n - 1)) / len;
    merlon(k, x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t, w, h, d, color, cap, ry);
  }
}

/** Konsoler (bärstenar) under ett utkragat krön, i väggens plan. */
export function corbels(k: Mason, L: number, y: number, color: THREE.Color, step = 0.17, out = 0.07): void {
  const n = Math.max(2, Math.round(L / step));
  for (let i = 0; i < n; i++) k.box((L * (i + 0.5)) / n, y, out / 2, 0.075, 0.1, out + 0.02, k.tint(color, 0.1));
}

/** Skottglugg i väggens plan. */
export function slit(k: Mason, x: number, y: number, h = 0.3, z = 0.02, w = 0.05, frame = P.quoin): void {
  k.piece(() => {
    k.box(x, y - 0.03, z - 0.006, w + 0.1, h + 0.06, 0.025, frame);
    k.box(x, y, z + 0.008, w, h, 0.012, P.dark);
    k.box(x, y + h * 0.55, z + 0.009, w * 2.1, 0.045, 0.012, P.dark);
  });
}

// ---------- Tyg ----------

/** Flaggstång med fana i vinden. */
export function flag(k: Mason, x: number, y: number, z: number, t: Team, o: { pole?: number; w?: number; h?: number; gold?: boolean; pennant?: boolean } = {}): void {
  const { pole = 0.9, w = 0.55, h = 0.32, gold = false, pennant = false } = o;
  k.during('prop', () => {
    k.rod([x, y, z], [x, y + pole, z], 0.02, 6, P.timber, { r2: 0.014 });
    k.ball(x, y + pole + 0.02, z, 0.034, gold ? P.gold : P.steel, 6);
    k.at(x + 0.018, y + pole - 0.03, z, 0, () => {
      const edge = gold ? P.gold : t.light;
      k.cloth(w, h, 7, 4, (u, v) => (pennant ? (v < 0.5 ? t.main : t.dark) : v < 0.2 || v > 0.8 || u > 0.88 ? edge : t.main), (u) => u * u * 0.9 + u * 0.1, pennant ? (u) => 1 - u * 0.96 : undefined);
    });
  });
}

/** Hängande fana i väggens plan: mitten x, överkanten y. */
export function banner(k: Mason, x: number, y: number, w: number, h: number, t: Team, gold = false, z = 0.05): void {
  k.during('prop', () => {
    k.rod([x - w / 2 - 0.04, y, z], [x + w / 2 + 0.04, y, z], 0.014, 5, gold ? P.gold : P.timberDark);
    const edge = gold ? P.gold : t.light;
    k.at(x - w / 2, y - 0.005, z, 0, () => k.cloth(w, h, 4, 6, (u, v) => (v > 0.84 ? edge : Math.abs(u - 0.5) < 0.26 && v > 0.25 && v < 0.6 ? edge : t.main), (_, v) => v * v * 0.22));
  });
}

// ---------- Redskap och rekvisita ----------

export function barrel(k: Mason, x: number, y: number, z: number, r = 0.1, h = 0.24, inside?: THREE.Color): void {
  const wood = k.tint(P.plank, 0.12);
  k.piece(() => k.at(x, y, z, k.rnd() * 3, () => {
    k.lathe([[r * 0.84, 0], [r, h * 0.35], [r, h * 0.65], [r * 0.84, h]], 9, (_, j) => mul(wood, j % 2 ? 0.92 : 1.04), { cap: inside ?? mul(wood, 0.8) });
    for (const v of [0.18, 0.78]) k.lathe([[r * 0.965, h * v], [r * 0.985, h * (v + 0.09)]], 9, P.iron);
    if (inside) k.at(0, h + 0.002, 0, 0, () => k.lathe([[r * 0.88, 0], [r * 0.7, 0.004]], 9, mul(wood, 0.9), { cap: inside }));
  }));
}

export function crate(k: Mason, x: number, y: number, z: number, s = 0.2, ry = 0): void {
  k.piece(() => k.at(x, y, z, ry, () => {
    k.box(0, 0, 0, s, s * 0.86, s, k.tint(P.plankPale, 0.1));
    for (const [px, pz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box((px * s) / 2, 0, (pz * s) / 2, 0.03, s * 0.87, 0.03, P.timber);
    for (const v of [0.02, 0.74]) k.box(0, s * v, 0, s + 0.02, 0.028, s + 0.02, P.plank);
    k.beam([-s * 0.42, s * 0.1, s / 2 + 0.005], [s * 0.42, s * 0.74, s / 2 + 0.005], 0.028, 0.012, P.timber);
  }));
}

export function sack(k: Mason, x: number, y: number, z: number, r = 0.12, color = P.sack): void {
  const col = k.tint(color, 0.08);
  k.piece(() => k.at(x, y, z, 0, () => {
    k.lathe([[r * 0.75, 0], [r * 1.02, r * 0.45], [r * 0.9, r * 1.1], [r * 0.45, r * 1.65], [r * 0.2, r * 1.8], [r * 0.34, r * 2.05]], 8, col, { cap: mul(col, 0.8) });
    k.lathe([[r * 0.24, r * 1.74], [r * 0.24, r * 1.86]], 6, P.rope);
  }));
}

/** Liggande stock längs x (eller vriden ry) med ljusa ändar. */
export function log(k: Mason, x: number, y: number, z: number, len: number, r: number, ry = 0): void {
  const col = k.tint(P.log, 0.14);
  k.piece(() => k.at(x, y + r, z, ry, () => {
    k.rod([-len / 2, 0, 0], [len / 2, 0, 0], r, 8, col, { r2: r * 0.94, cap: k.tint(P.logEnd, 0.08) });
    for (const s of [-1, 1]) k.at(s * (len / 2 + 0.003), 0, 0, (s * Math.PI) / 2, () => k.poly(Array.from({ length: 6 }, (_, j) => [Math.cos((j / 6) * 6.283) * r * 0.45, Math.sin((j / 6) * 6.283) * r * 0.45, 0] as V3), mul(P.logEnd, 0.8)));
  }));
}

/** Vedtrave eller stockhög: rows = antal stockar i varje lager nedifrån. */
export function logPile(k: Mason, x: number, y: number, z: number, len: number, r: number, rows: number[], ry = 0): void {
  k.at(x, y, z, ry, () => rows.forEach((n, j) => {
    for (let i = 0; i < n; i++) log(k, (k.rnd() - 0.5) * 0.05, j * r * 1.74, (i - (n - 1) / 2) * r * 2.02, len * (0.94 + k.rnd() * 0.1), r * (0.93 + k.rnd() * 0.1));
  }));
}

/** Höbal (rund) eller fyrkantig bunt med rep. */
export function hayBale(k: Mason, x: number, y: number, z: number, ry = 0, w = 0.34, h = 0.2, d = 0.22): void {
  k.piece(() => k.at(x, y, z, ry, () => {
    k.box(0, 0, 0, w, h, d, k.tint(P.hay, 0.08), { taper: 0.96 });
    for (const s of [-1, 1]) k.box(s * w * 0.24, -0.002, 0, 0.02, h + 0.008, d + 0.012, P.rope);
    for (let i = 0; i < 9; i++) {
      const px = (k.rnd() - 0.5) * w * 0.9;
      const pz = (k.rnd() - 0.5) * d * 0.9;
      k.beam([px, h * 0.98, pz], [px + (k.rnd() - 0.5) * 0.1, h + 0.012, pz + (k.rnd() - 0.5) * 0.1], 0.012, 0.012, k.tint(P.straw, 0.15));
    }
  }));
}

/** Hövolm. */
export function hayStack(k: Mason, x: number, y: number, z: number, r = 0.25, h = 0.36): void {
  k.piece(() => k.at(x, y, z, 0, () => k.lathe([[r, 0], [r * 1.02, h * 0.25], [r * 0.7, h * 0.65], [r * 0.25, h * 0.95], [0, h]], 9, () => k.tint(P.hay, 0.12))));
}

/** Ekerhjul i planet x–y (axeln längs z), mitten i (x, y, z). */
export function wheel(k: Mason, x: number, y: number, z: number, r: number, ry = 0, spokes = 8, tilt = 0): void {
  k.piece(() => k.in(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(tilt, ry, 0, 'YXZ')).setPosition(x, y, z), () => {
    const n = 14;
    const w = r * 0.1;
    for (let i = 0; i < n; i++) {
      const [a0, a1] = [(i / n) * 6.2832, ((i + 1) / n) * 6.2832];
      const p = (a: number, rr: number, zz: number): V3 => [Math.sin(a) * rr, Math.cos(a) * rr, zz];
      const col = mul(P.timber, i % 3 ? 1.05 : 0.85);
      const [ri, ro] = [r * 0.82, r];
      k.poly([p(a0, ri, w), p(a0, ro, w), p(a1, ro, w), p(a1, ri, w)].reverse(), col);
      k.poly([p(a0, ri, -w), p(a0, ro, -w), p(a1, ro, -w), p(a1, ri, -w)], col);
      k.poly([p(a0, ro, w), p(a0, ro, -w), p(a1, ro, -w), p(a1, ro, w)].reverse(), P.iron);
      k.poly([p(a0, ri, w), p(a0, ri, -w), p(a1, ri, -w), p(a1, ri, w)], mul(col, 0.7));
    }
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * 6.2832;
      k.beam([Math.sin(a) * r * 0.12, Math.cos(a) * r * 0.12, 0], [Math.sin(a) * r * 0.85, Math.cos(a) * r * 0.85, 0], r * 0.09, w * 1.1, P.plank);
    }
    k.in(new THREE.Matrix4().makeRotationX(Math.PI / 2), () => k.lathe([[r * 0.17, -w * 1.6], [r * 0.17, w * 1.6]], 8, P.timber, { cap: P.iron, bottom: true }));
  }));
}

export function fence(k: Mason, x0: number, z0: number, x1: number, z1: number, y: number, o: { h?: number; step?: number; rails?: number } = {}): void {
  const { h = 0.32, step = 0.42, rails = 2 } = o;
  const len = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(1, Math.round(len / step));
  k.during('prop', () => {
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      k.box(x0 + (x1 - x0) * t, y - 0.12, z0 + (z1 - z0) * t, 0.055, 0.12 + h * (0.95 + k.rnd() * 0.12), 0.055, k.tint(P.timber, 0.14), { taper: 0.8, ry: k.rnd() });
    }
    for (let i = 0; i < n; i++) {
      for (let r = 0; r < rails; r++) {
        const p = (t: number): V3 => [x0 + (x1 - x0) * t, y + h * (rails === 1 ? 0.75 : 0.38 + 0.42 * r) + (k.rnd() - 0.5) * 0.02, z0 + (z1 - z0) * t];
        k.beam(p((i - 0.06) / n), p((i + 1.06) / n), 0.04, 0.03, k.tint(P.plank, 0.14), [0, 1, 0]);
      }
    }
  });
}

/** Buske av ett par löviga klot, ev. med blommor. */
export function bush(k: Mason, x: number, y: number, z: number, r = 0.12, flowers?: THREE.Color): void {
  k.during('prop', () => k.piece(() => {
    for (let i = 0; i < 3; i++) {
      const a = i * 2.2 + k.rnd();
      k.ball(x + Math.sin(a) * r * 0.55, y + r * (0.45 + i * 0.12), z + Math.cos(a) * r * 0.5, r * (0.72 - i * 0.08), k.tint(i === 1 ? P.leafDark : P.leaf, 0.1), 6, true);
    }
    if (flowers) for (let i = 0; i < 6; i++) k.ball(x + (k.rnd() - 0.5) * r * 1.6, y + r * (0.8 + k.rnd() * 0.5), z + r * 0.35 + k.rnd() * r * 0.4, r * 0.13, flowers, 4, true);
  }));
}

/** Kålrader (täppan vid huset). */
export function cabbages(k: Mason, x: number, y: number, z: number, nx: number, nz: number, step = 0.14): void {
  k.during('prop', () => {
    k.box(x, y - 0.03, z, nx * step + 0.06, 0.045, nz * step + 0.06, P.earthDark, { taper: 0.95 });
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) k.ball(x + (i - (nx - 1) / 2) * step, y + 0.035, z + (j - (nz - 1) / 2) * step, [0.05, 0.042, 0.05], k.tint(j % 2 ? P.grass : P.leaf, 0.14), 5, true);
  });
}

export function ladder(k: Mason, p: V3, q: V3, w = 0.17): void {
  k.piece(() => {
    const dir = new THREE.Vector3(q[0] - p[0], 0, q[2] - p[2]);
    const side = dir.lengthSq() < 1e-6 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(-dir.z, 0, dir.x).normalize();
    const off = (a: V3, s: number): V3 => [a[0] + side.x * s, a[1], a[2] + side.z * s];
    for (const s of [-w / 2, w / 2]) k.beam(off(p, s), off(q, s), 0.03, 0.03, P.plank);
    const len = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    const n = Math.round(len / 0.13);
    for (let i = 1; i < n; i++) {
      const m: V3 = [p[0] + ((q[0] - p[0]) * i) / n, p[1] + ((q[1] - p[1]) * i) / n, p[2] + ((q[2] - p[2]) * i) / n];
      k.beam(off(m, -w / 2), off(m, w / 2), 0.022, 0.022, P.plankPale);
    }
  });
}

/** Enheternas vapen och sköldar, i samma storlek som soldaterna bär dem. */
const MAN = 0.445;
export function weapon(k: Mason, x: number, y: number, z: number, rot: V3, draw: (m: Mesher) => void, scale = MAN): void {
  k.in(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)).setPosition(x, y, z), () => k.figure(scale, draw));
}
export const spearAt = (k: Mason, x: number, y: number, z: number, rot: V3, t: Team): void => weapon(k, x, y, z, rot, (m) => spear(m, 'all', 0, 2.0, 0.022, 0.24, t.main));
export const swordAt = (k: Mason, x: number, y: number, z: number, rot: V3): void => weapon(k, x, y, z, rot, (m) => sword(m, 'all', 0.85, 0.06));
export const roundShieldAt = (k: Mason, x: number, y: number, z: number, rot: V3, t: Team, scale = 0.5): void => weapon(k, x, y, z, rot, (m) => roundShield(m, 'all', 0.32, t.main, P.white), scale);
export const heaterAt = (k: Mason, x: number, y: number, z: number, rot: V3, t: Team, scale = 0.5): void => weapon(k, x, y, z, rot, (m) => heaterShield(m, 'all', 1, t.main, P.white), scale);

/** Skorsten av natursten med krona och två lerpipor. */
export function chimney(k: Mason, x: number, y: number, z: number, w: number, h: number, color = P.field, pots = 1): void {
  const row = 0.13;
  const n = Math.round(h / row);
  k.box(x, y, z, w - 0.03, h, w - 0.03, P.mortar);
  for (let i = 0; i < n; i++) {
    const s = w * (1 + 0.05 * (k.rnd() - 0.5));
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      k.box(x + (sx * s) / 4, y + i * (h / n), z + (sz * s) / 4, s / 2 - 0.004, h / n - 0.005, s / 2 - 0.004, k.tint(color, 0.13));
    }
  }
  k.box(x, y + h, z, w + 0.07, 0.05, w + 0.07, k.tint(P.quoin, 0.08));
  for (let i = 0; i < pots; i++) k.at(x + (i - (pots - 1) / 2) * w * 0.5, y + h + 0.05, z, 0, () => k.lathe([[0.045, 0], [0.036, 0.09], [0.045, 0.1]], 7, P.clay, { cap: P.soot }));
}

// ---------- Tomten ----------

/**
 * Trampad jord under byggnaden: en låg kulle med ojämn kant som går ned i marken (för sluttningar).
 * paved = stenlagd (borgtiden och framåt). Gården ligger på y = YARD.
 */
export const YARD = 0.07;
export function yard(k: Mason, w: number, d: number, paved = false, color = P.earth): void {
  k.during('base', () => {
    const before = k.ground;
    k.ground = 0;
    const n = 8;
    // Kantpunkter runt en rundad rektangel.
    const pts: [number, number][] = [];
    const rc = Math.min(w, d) * 0.14;
    for (const [sx, sz, a0] of [[1, 1, 0], [1, -1, 1], [-1, -1, 2], [-1, 1, 3]]) {
      const [cx, cz] = [sx * (w / 2 - rc), sz * (d / 2 - rc)];
      for (let i = 0; i <= 2; i++) {
        const a = ((a0 + i / 2) * Math.PI) / 2;
        pts.push([cx + Math.sin(a) * rc, cz + Math.cos(a) * rc]);
      }
      const next = [[1, -1], [-1, -1], [-1, 1], [1, 1]][a0];
      const [nx, nz] = [next[0] * (w / 2 - (a0 % 2 ? rc : 0)), next[1] * (d / 2 - (a0 % 2 ? 0 : rc))];
      const [px, pz] = pts[pts.length - 1];
      for (let i = 1; i < n / 2; i++) pts.push([px + ((nx - px) * i) / (n / 2), pz + ((nz - pz) * i) / (n / 2)]);
    }
    const m = pts.length;
    const jit = pts.map(() => 1 + (k.rnd() - 0.5) * (paved ? 0.01 : 0.035));
    const edge = pts.map(([x, z], i) => [x * jit[i], z * jit[i]] as [number, number]);
    const out = edge.map(([x, z]) => [x, -0.05, z] as V3);
    const low = edge.map(([x, z]) => [x * 1.02, -1, z * 1.02] as V3);
    const inn = edge.map(([x, z]) => [x * 0.94, YARD, z * 0.94] as V3);
    const half = edge.map(([x, z]) => [x * 0.5, YARD + 0.004, z * 0.5] as V3);
    const tone = (k0: number) => pts.map(() => k.tint(mul(color, k0), 0.08));
    const [cOut, cInn, cHalf] = [tone(0.8).map((q) => blend(q, P.grass, paved ? 0.25 : 0.5)), tone(0.95).map((q) => blend(q, P.grass, paved ? 0 : 0.12)), tone(1.05)];
    const cLow = mul(color, 0.6);
    const mid = mul(color, 1.02);
    k.piece(() => {
      for (let i = 0; i < m; i++) {
        const j = (i + 1) % m;
        // Punkterna går moturs sett uppifrån (från +z mot +x).
        k.poly([low[i], low[j], out[j], out[i]], [cLow, cLow, cOut[j], cOut[i]]);
        k.poly([out[i], out[j], inn[j], inn[i]], [cOut[i], cOut[j], cInn[j], cInn[i]]);
        k.poly([inn[i], inn[j], half[j], half[i]], [cInn[i], cInn[j], cHalf[j], cHalf[i]]);
        k.poly([half[i], half[j], [0, YARD + 0.004, 0]], [cHalf[i], cHalf[j], mid]);
      }
    });
    if (paved) {
      // Gatsten i skift över hela gården.
      const step = 0.24;
      const nz = Math.round((d * 0.94) / step);
      for (let r = 0; r < nz; r++) {
        const z0 = -d * 0.47 + r * step;
        let x = -w * 0.47;
        while (x < w * 0.47 - 0.05) {
          const len = Math.min(w * 0.47 - x, 0.2 + k.rnd() * 0.2);
          const y = YARD + 0.008 + k.rnd() * 0.006;
          k.poly([[x + 0.008, y, z0 + step - 0.008], [x + len - 0.008, y, z0 + step - 0.008], [x + len - 0.008, y, z0 + 0.008], [x + 0.008, y, z0 + 0.008]], k.tint(P.pave, 0.1));
          x += len;
        }
      }
    } else {
      // Småsten och tuvor i kanten.
      for (let i = 0; i < Math.round((w + d) * 2.2); i++) {
        const [x, z] = edge[Math.floor(k.rnd() * m)];
        const q = 0.9 + k.rnd() * 0.08;
        if (k.rnd() < 0.55) k.rock(x * q, YARD - 0.05, z * q, 0.03 + k.rnd() * 0.035, P.field);
        else tuft(k, x * (q + 0.05), YARD - 0.06, z * (q + 0.05));
      }
    }
    k.ground = before;
  });
}

/** Grästuva: några smala blad. */
export function tuft(k: Mason, x: number, y: number, z: number, h = 0.12): void {
  k.piece(() => {
    for (let i = 0; i < 5; i++) {
      const a = k.rnd() * 6.28;
      const [dx, dz] = [Math.sin(a), Math.cos(a)];
      const w = 0.014;
      const hh = h * (0.7 + k.rnd() * 0.5);
      const col = k.tint(P.grass, 0.15);
      const tip: V3 = [x + dx * 0.05, y + hh, z + dz * 0.05];
      k.poly([[x - dz * w, y, z + dx * w], [x + dz * w, y, z - dx * w], tip], [mul(col, 0.7), mul(col, 0.7), mul(col, 1.15)]);
      k.poly([[x + dz * w, y, z - dx * w], [x - dz * w, y, z + dx * w], tip], [mul(col, 0.7), mul(col, 0.7), mul(col, 1.15)]);
    }
  });
}

export { mul };
