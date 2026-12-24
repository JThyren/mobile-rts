// Murar, palissader och portar. En bit per ruta som går från rutans mitt mot varje granne (rakt eller
// diagonalt), så att raden hänger ihop. En ensam bit ligger längs x. Portar ritas längs x och vrids.

import * as THREE from 'three';
import type { BuildingKind } from '../../sim/defs';
import type { Draft } from './index';
import { Mason, type Built } from './mason';
import * as B from './parts';
import { LOOKS, P, mul, type Hole } from './parts';

/** Grannbit i masken, riktning x och z. */
const DIRS: [number, number, number][] = [
  [1, 1, 0], [2, -1, 0], [4, 0, 1], [8, 0, -1],
  [16, 1, 1], [32, -1, 1], [64, 1, -1], [128, -1, -1],
];

export function drawWalls(kind: BuildingKind, d: Draft): boolean {
  switch (kind) {
    case 'palisade': palisade(d); return true;
    case 'stoneWall': stoneWall(d); return true;
    case 'palisadeGate': palisadeGate(d); return true;
    case 'gate': stoneGate(d); return true;
    default: return false;
  }
}

/** Utstakad byggplats för en mur eller port: trampad jord, pålar och rep. Syns från att grunden läggs tills biten är klar. */
export function drawWallSite(gate: boolean, mask: number): Built {
  const k = new Mason(mask + 41);
  k.phase = 'base';
  const diagGate = gate && mask >= 2;
  let dirs = gate ? [] : DIRS.filter(([bit]) => mask & bit).map(([, x, z]) => [x, z]);
  if (!dirs.length) dirs = [[1, 0], [-1, 0]];
  const W = 0.27;
  for (const [dx, dz] of dirs) k.at(0, 0, 0, Math.atan2(-dz, dx), () => {
    const L = diagGate ? Math.SQRT1_2 : Math.hypot(dx, dz) * 0.5;
    k.box(L / 2, -0.5, 0, L, 0.53, 2 * W, k.tint(P.earth, 0.06), { bottom: true, top: k.tint(mul(P.earth, 1.05), 0.06) });
    for (const s of [-1, 1]) {
      k.rod([L - 0.06, -0.2, s * (W + 0.03)], [L - 0.05, 0.26, s * (W + 0.03)], 0.02, 5, P.plankPale, { cap: P.logEnd });
      k.rod([0, 0.2, s * (W + 0.03)], [L - 0.05, 0.2, s * (W + 0.03)], 0.007, 4, P.white);
    }
    for (let i = 0; i < 2; i++) k.rock(L * (0.3 + i * 0.4), 0.05, (k.rnd() - 0.5) * W, 0.045, P.quoin);
  });
  return k.build();
}

/** Portens vridning: 0 = längs x, 1 = längs z, 2 = diagonalt (+x,+z), 3 = diagonalt (+x,−z). */
export const gateTurn = (mask: number): number => [0, Math.PI / 2, -Math.PI / 4, Math.PI / 4][mask] ?? 0;

/** Spetsad stock: barkad stam, ljus huggen topp. order skjuter upp den så att stockarna reses en i taget. */
function stake(k: Mason, x: number, z: number, h: number, r: number, order: number): void {
  const bark = k.tint(P.log, 0.16);
  k.piece(() => k.at(x, 0, z, k.rnd() * 3, () => {
    k.lathe([[r * 1.06, -0.6 + order * 0.02], [r * 1.04, 0.1], [r * 0.95, h - r * 2.4]], 7, bark);
    k.lathe([[r * 0.95, h - r * 2.4], [r * 0.45, h - r * 0.8], [0, h]], 7, (i, j) => mul(P.logEnd, (j % 2 ? 0.94 : 1.04) * (i ? 1 : 0.9)));
  }));
}

function palisade({ k, mask }: Draft): void {
  let dirs = DIRS.filter(([bit]) => mask & bit).map(([, x, z]) => [x, z]);
  if (!dirs.length) dirs = [[1, 0], [-1, 0]];
  k.phase = 'wall';
  let n = 0;
  const h = () => 0.96 + k.rnd() * 0.16;
  stake(k, 0, 0, h() + 0.05, 0.1, n++);
  dirs.forEach(([dx, dz]) => {
    const diag = dx !== 0 && dz !== 0;
    // Diagonalt är avståndet till grannen √2; tre stockar ger samma täta delning som två rakt.
    const [steps, step] = diag ? [3, 1 / 7] : [2, 0.2];
    for (let i = 1; i <= steps; i++) stake(k, dx * step * i + (k.rnd() - 0.5) * 0.015, dz * step * i + (k.rnd() - 0.5) * 0.015, h(), 0.092, n++);
  });
  k.during('frame', () => {
    for (const [dx, dz] of dirs) {
      const L = Math.hypot(dx, dz) * 0.5;
      const ry = Math.atan2(-dz, dx);
      // Tvärslåar på båda sidor, surrade med rep.
      for (const s of [-1, 1]) k.at(0, 0, 0, ry, () => {
        k.beam([-0.02, 0.56, s * 0.115], [L + 0.02, 0.56, s * 0.115], 0.075, 0.05, k.tint(P.plank, 0.12));
        k.beam([-0.02, 0.24, s * 0.115], [L + 0.02, 0.24, s * 0.115], 0.07, 0.045, k.tint(P.plank, 0.12));
      });
      k.at(dx * 0.2, 0.5, dz * 0.2, ry, () => k.box(0, 0, 0, 0.055, 0.125, 0.31, P.rope, { bottom: true }));
    }
  });
}

/** Ett murstycke längs x från 0 till L: två sidor i sten, gångbana och tinnar på båda kanterna. */
function run(k: Mason, L: number, h: number, T: number, stone: THREE.Color, quoin: THREE.Color, merlons: number[]): void {
  const deep = 0.45;
  for (const s of [0, 1]) k.at(s ? L : 0, 0, s ? -T / 2 : T / 2, s ? Math.PI : 0, () => {
    k.poly([[0, -deep, 0.03], [L, -deep, 0.03], [L, 0.1, 0.03], [0, 0.1, 0.03]], mul(quoin, 0.82));
    k.poly([[0, 0.1, 0.03], [L, 0.1, 0.03], [L, 0.13, 0], [0, 0.13, 0]], quoin);
    k.at(0, 0.12, 0, 0, () => B.stones(k, L, h - 0.12, { color: stone, row: 0.17, len: 0.28 }));
  });
  // Ändarna syns bara när grannbiten inte är byggd än.
  for (const s of [0, 1]) k.at(s ? L : 0, 0, s ? T / 2 : -T / 2, s ? Math.PI / 2 : -Math.PI / 2, () => k.at(0, 0.12, 0, 0, () => B.stones(k, T, h - 0.12, { color: stone, row: 0.17, len: 0.28 })));
  // Kärnan växer skift för skift tillsammans med stenarna.
  const rows = 5;
  for (let i = 0; i < rows; i++) k.box(L / 2, 0.12 + ((h - 0.12) * i) / rows, 0, L, (h - 0.12) / rows, T, P.mortar, { top: mul(P.pave, 0.85) });
  k.box(L / 2, h, 0, L, 0.05, T + 0.07, k.tint(quoin, 0.05), { bottom: true, top: k.tint(P.pave, 0.06) });
  for (const x of merlons) for (const s of [-1, 1]) B.merlon(k, x, h + 0.05, s * (T / 2 - 0.02), 0.16, 0.15, 0.1, stone, quoin);
}

function stoneWall({ k, t, look: at, mask, variant }: Draft): void {
  const look = LOOKS[Math.max(2, at.a)];
  let dirs = DIRS.filter(([bit]) => mask & bit).map(([, x, z]) => [x, z]);
  const alone = !dirs.length;
  if (alone) dirs = [[1, 0], [-1, 0]];
  k.phase = 'wall';
  // Befäst mur: högre, tjockare och med järnband.
  const fort = variant === 1;
  const [h, T] = fort ? [1.04, 0.52] : [0.92, 0.42];
  const bands = (L: number): void => { if (fort) for (const v of [0.34, 0.72]) k.box(L / 2, v, 0, L, 0.05, T + 0.05, k.tint(P.iron, 0.05), { bottom: true }); };
  const straight = dirs.length === 2 && dirs[0][0] === -dirs[1][0] && dirs[0][1] === -dirs[1][1];
  if (straight) {
    const [dx, dz] = dirs[0];
    const L = Math.hypot(dx, dz);
    const n = L > 1.2 ? 4 : 3;
    k.at(-dx / 2, 0, -dz / 2, Math.atan2(-dz, dx), () => { run(k, L, h, T, look.stone, look.quoin, Array.from({ length: n }, (_, i) => (L * (i + 0.5)) / n)); bands(L); });
    return;
  }
  for (const [dx, dz] of dirs) {
    const L = Math.hypot(dx, dz) * 0.5;
    k.at(0, 0, 0, Math.atan2(-dz, dx), () => { run(k, L, h, T, look.stone, look.quoin, L > 0.6 ? [0.4, 0.62] : [0.41]); bands(L); });
  }
  // Pelare i ändar och hörn med ett litet tak i lagfärg.
  const ry = dirs.every(([dx, dz]) => dx !== 0 && dz !== 0) ? Math.PI / 4 : 0;
  k.at(0, 0, 0, ry, () => {
    const w = fort ? 0.64 : 0.56;
    k.box(0, -0.5, 0, w + 0.1, 0.62, w + 0.1, k.tint(look.quoin, 0.05), { taper: 0.94 });
    B.room(k, look, { x: 0, z: 0, y: 0, w, d: w, h: 1.22, wall: 'stone', foot: 0, row: 0.17 });
    k.box(0, 1.2, 0, w + 0.1, 0.07, w + 0.1, k.tint(look.quoin, 0.05), { bottom: true });
    k.at(0, 1.24, 0, 0, () => B.hipRoof(k, w - 0.06, w - 0.06, 0.32, { color: t.roof, kind: 'tile', over: 0.05, row: 0.13, col: 0.14, rafters: false }));
    k.during('roof', () => k.ball(0, 1.64, 0, 0.035, look.a >= 3 ? P.gold : P.quoin, 6));
  });
}

/** Dörrblad från gångjärnet (x = 0) mot mitten: plankor, järnband och nitar, lika på båda sidor. */
function leaf(side: number, w: number, h: number, color: THREE.Color, band: THREE.Color, pointed: boolean): Mason {
  const k = new Mason(side + 9);
  k.phase = 'prop';
  const s = -side;
  const n = Math.max(2, Math.round(w / 0.085));
  for (let i = 0; i < n; i++) {
    const x = (s * w * (i + 0.5)) / n;
    const top = h - (pointed ? k.rnd() * 0.05 : 0);
    k.box(x, 0.02, 0, w / n - 0.006, top, 0.055, k.tint(color, 0.14), { bottom: true });
    if (pointed) k.box(x, 0.02 + top, 0, w / n - 0.006, 0.09, 0.055, P.logEnd, { taper: 0.05 });
  }
  for (const y of [0.2, 0.66]) {
    k.box((s * w) / 2, y, 0, w * 0.96, 0.05, 0.08, band, { bottom: true });
    for (let i = 0; i < 2; i++) for (const q of [-1, 1]) k.ball(s * w * (0.25 + i * 0.45), y + 0.025, q * 0.043, 0.014, mul(band, 1.4), 4);
  }
  for (const q of [-1, 1]) k.beam([s * 0.03, 0.26, q * 0.032], [s * (w - 0.03), 0.65, q * 0.032], 0.04, 0.014, mul(color, 0.75));
  return k;
}

function lockBar(w: number): Mason {
  const k = new Mason(3);
  for (const s of [-1, 1]) {
    k.box(0, 0, s * 0.085, w, 0.075, 0.035, P.iron, { bottom: true });
    k.box(0, -0.03, s * 0.115, 0.1, 0.12, 0.035, P.gold, { bottom: true });
    k.box(0, 0.015, s * 0.135, 0.022, 0.04, 0.006, P.dark);
  }
  return k;
}

function addDoors(d: Draft, inner: number, h: number, color: THREE.Color, band: THREE.Color, pointed: boolean): void {
  for (const side of [-1, 1]) d.parts.push({ k: leaf(side, inner - 0.005, h, color, band, pointed), at: [side * inner, 0, 0], role: 'door', side });
  d.parts.push({ k: lockBar(inner * 2 + 0.06), at: [0, 0.42, 0], role: 'lock' });
}

/** Palissadport: två grova stolpar, en stock tvärs över med surrningar och en vimpel i lagfärg. */
function palisadeGate(d: Draft): void {
  const { k, t, mask } = d;
  const diag = mask >= 2;
  const px = diag ? 0.6 : 0.42;
  for (const s of [-1, 1]) {
    stake(k, s * px, 0, 1.46, 0.125, s + 1);
    for (const y of [0.98, 1.06]) k.at(s * px, y, 0, 0, () => k.lathe([[0.128, 0], [0.128, 0.05]], 8, P.rope));
    k.beam([s * px, 0.72, 0], [s * (px - 0.2), 1.0, 0], 0.055, 0.055, P.timber);
  }
  k.during('frame', () => {
    for (const z of [-0.09, 0.09]) k.rod([-px - 0.16, 1.05, z], [px + 0.16, 1.05, z], 0.055, 7, k.tint(P.log, 0.1), { cap: P.logEnd });
    for (let i = 0; i < (diag ? 9 : 6); i++) k.box(-px + 0.09 + (i * (2 * px - 0.18)) / (diag ? 8 : 5), 1.1, 0, 0.11, 0.025, 0.3, k.tint(P.plankPale, 0.12));
  });
  B.flag(k, px, 1.4, 0, t, { pole: 0.42, w: 0.36, h: 0.2, pennant: true });
  B.banner(k, 0, 1.06, diag ? 0.34 : 0.26, 0.2, t, false, 0.16);
  k.at(0, 0, 0, Math.PI, () => B.banner(k, 0, 1.06, diag ? 0.34 : 0.26, 0.2, t, false, 0.16));
  addDoors(d, diag ? 0.48 : 0.3, 0.86, P.plank, P.timber, true);
}

/** Stenport: två smala torn med spetsiga tak i lagfärg och ett valv med tinnar över öppningen. */
function stoneGate(d: Draft): void {
  const { k, t, mask, variant } = d;
  const look = LOOKS[Math.max(2, d.look.a)];
  const diag = mask >= 2;
  const inner = diag ? 0.41 : 0.25;
  const [tw, td] = [0.32, 0.56];
  const px = inner + tw / 2 - 0.01;
  for (const s of [-1, 1]) {
    k.box(s * px, -0.5, 0, tw + 0.08, 0.62, td + 0.08, k.tint(look.quoin, 0.05), { taper: 0.95 });
    B.room(k, look, { x: s * px, z: 0, y: 0, w: tw, d: td, h: 1.5, wall: 'stone', foot: 0, row: 0.165, quoin: false, sides: [{ deco: () => B.slit(k, tw / 2, 0.92, 0.26) }, {}, { deco: () => B.slit(k, tw / 2, 0.92, 0.26) }, {}] });
    if (variant === 1) for (const v of [0.4, 0.78, 1.28]) k.box(s * px, v, 0, tw + 0.04, 0.05, td + 0.04, k.tint(P.iron, 0.05), { bottom: true });
    k.box(s * px, 1.48, 0, tw + 0.09, 0.07, td + 0.09, k.tint(look.quoin, 0.05), { bottom: true });
    k.at(s * px, 1.53, 0, 0, () => B.hipRoof(k, tw, td, 0.48, { color: t.roof, kind: 'tile', over: 0.05, r: 0, row: 0.13, col: 0.13, rafters: false }));
    k.during('roof', () => k.ball(s * px, 2.1, 0, 0.035, P.gold, 6));
  }
  const L = 2 * inner;
  const hole: Hole = { x: inner, y: -0.1, w: L, h: 1.06, arch: true };
  const D = 0.44;
  for (const s of [0, 1]) k.at(s ? inner : -inner, 0, s ? -D / 2 : D / 2, s ? Math.PI : 0, () => {
    B.stoneWall(k, L, 1.22, look.stone, [hole], { row: 0.165 });
    B.archStones(k, hole, look.stone, look.quoin, 0.08, false);
    B.banner(k, inner, 1.2, diag ? 0.3 : 0.2, 0.22, t, look.a >= 3, 0.05);
  });
  // Valvets undersida och gångbanan ovanpå.
  k.box(0, 0.965, 0, L, 0.02, D - 0.02, mul(look.stone, 0.55), { bottom: true });
  k.box(0, 1.22, 0, L, 0.05, D + 0.06, k.tint(look.quoin, 0.05), { bottom: true, top: P.pave });
  for (const s of [-1, 1]) B.crenels(k, -inner, s * (D / 2 - 0.02), inner, s * (D / 2 - 0.02), 1.27, look.stone, look.quoin, { n: diag ? 4 : 2, w: 0.14, h: 0.14, d: 0.1 });
  addDoors(d, inner, 0.94, mul(P.plank, 0.8), P.iron, false);
}
