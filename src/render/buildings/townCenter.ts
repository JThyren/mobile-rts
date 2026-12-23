// Stadshuset (4×4), byggt som i AoE2: ett högt hus i bakre vänstra hörnet (2×2 rutor, det enda som stoppar enheter),
// ett öppet tak på stolpar längs var och en av de två fria sidorna, och en öppen gård i hörnet mot kameran.
// Enheter går under taken och över gården. Taken är lösa delar som tonas när någon står under dem.
// Formen är densamma i alla epoker, så att de gångbara rutorna aldrig ändras – bara material, tak och detaljer byts:
//  mörka tiden   timmer och plank, halmtak på vingarna, klockstapel på nocken
//  feodaltiden   korsvirke med utkragad övervåning och korsande sadeltak
//  borgtiden     bottenvåning i sten, korsvirke ovanpå, tegeltak och skorsten
//  imperietiden  ljust stenhus med list, valmat tak med takkupor och stenpelare under vingarna

import * as THREE from 'three';
import type { Draft } from './index';
import { Mason } from './mason';
import * as B from './parts';
import { P, YARD, type Hole, type RoomSide } from './parts';

/** Husets mitt (x = z) och mått. */
const AT = -0.98;
const W = 1.74;
/** Bottenvåningens höjd och stolparnas höjd under vingtaken (en ryttare får plats). */
const H1 = 1.24;
const POST = 1.04;
/** Vingens längd och bredd. */
const [LEN, WID] = [1.86, 1.5];

export function drawTownCenter({ k, t, look, parts, scaffolds }: Draft): void {
  const a = look.a;
  B.yard(k, 3.94, 3.94, a >= 2);
  const y = YARD;

  // --- Huset, bottenvåningen: port mot vardera taket ---
  const door: Hole = { x: W / 2, y: 0.02, w: 0.6, h: 0.8, arch: a >= 2 };
  const stoneTrim = a >= 2 ? look.quoin : undefined;
  const pair = (L: number, yy: number): Hole[] => [0.17, 0.83].map((v) => ({ x: L * v, y: yy, w: 0.22, h: 0.32, arch: a >= 2 }));
  const win = (o: Hole) => B.windowIn(k, o, { pane: P.amber, stone: stoneTrim, fill: look.stone, shutters: a === 1 ? t.main : undefined });
  const lower = (gate: boolean): RoomSide => ({
    holes: gate ? [door, ...pair(W, 0.4)] : pair(W, 0.4),
    posts: [W * 0.06, W * 0.31, W * 0.69, W * 0.94],
    deco: () => {
      if (gate) B.doorIn(k, door, { double: true, stone: stoneTrim, fill: look.stone });
      pair(W, 0.4).forEach(win);
    },
  });
  B.room(k, look, { x: AT, z: AT, y, w: W, d: W, h: H1, foot: 0.12, sides: [lower(true), lower(true), lower(false), lower(false)] });

  // --- Övervåningen ---
  const jet = a === 1 || a === 2 ? 0.08 : 0;
  const w2 = W + 2 * jet;
  const h2 = [0.66, 0.74, 0.8, 0.92][a];
  const y2 = y + H1 + (jet ? 0.12 : 0);
  if (jet) {
    k.box(AT, y + H1 - 0.02, AT, w2 + 0.05, 0.14, w2 + 0.05, a === 2 ? k.tint(P.timber, 0.04) : P.timber, { bottom: true });
  } else if (a === 3) k.box(AT, y2 - 0.05, AT, W + 0.12, 0.1, W + 0.12, k.tint(look.quoin, 0.04), { bottom: true });
  const wy = [0.26, 0.3, 0.32, 0.38][a];
  const row = (L: number): Hole[] => (a === 0 ? [0.2, 0.8] : [0.15, 0.5, 0.85]).map((v) => ({ x: L * v, y: wy, w: 0.2, h: a === 0 ? 0.18 : 0.3, arch: a === 3 }));
  const upper: RoomSide = {
    holes: row(w2),
    posts: [w2 * 0.05, w2 * 0.26, w2 * 0.39, w2 * 0.61, w2 * 0.74, w2 * 0.95],
    braces: a === 1 || a === 2 ? [[w2 * 0.27, w2 * 0.37], [w2 * 0.73, w2 * 0.63]] : [],
    deco: () => row(w2).forEach((o) => B.windowIn(k, o, { pane: P.amber, stone: a === 3 ? look.quoin : undefined, fill: look.stone, shutters: a === 2 ? t.main : undefined })),
  };
  B.room(k, look, { x: AT, z: AT, y: y2, w: w2, d: w2, h: h2, foot: 0, wall: a === 0 ? 'planks' : a < 3 ? 'frame' : 'stone', sides: [upper, upper, upper, upper] });
  const top = y2 + h2;
  scaffolds.push([AT, AT, W, W, top]);

  // --- Huvudtaket i lagfärg ---
  const main = { color: t.roof, kind: look.roof };
  if (a === 0) {
    k.at(AT, top, AT, 0, () => B.hipRoof(k, w2, w2, 0.82, { ...main, r: 0.28, over: 0.15 }));
    belfry(k, AT, top + 0.77, AT, 0.19, t, look.roof);
  } else if (a < 3) {
    // Två sadeltak i kors: en gavel åt varje håll.
    const h = a === 1 ? 0.88 : 0.98;
    for (const ry of [0, Math.PI / 2]) k.at(AT, top, AT, ry, () => B.gableRoof(k, w2, w2, h, { ...main, over: 0.13, end: 0.12, gable: { kind: 'plaster', color: P.plaster } }));
    if (a === 1) belfry(k, AT, top + h - 0.05, AT, 0.18, t, look.roof);
    else {
      B.chimney(k, AT - 0.5, top + 0.35, AT - 0.5, 0.24, 0.85, look.stone, 2);
      B.flag(k, AT, top + h, AT, t, { pole: 0.72, w: 0.58, h: 0.34, gold: true });
    }
  } else {
    k.box(AT, top - 0.02, AT, w2 + 0.2, 0.09, w2 + 0.2, k.tint(look.quoin, 0.04), { bottom: true });
    const h = 0.98;
    k.at(AT, top + 0.05, AT, 0, () => B.hipRoof(k, w2 + 0.1, w2 + 0.1, h, { ...main, r: 0.3, over: 0.14 }));
    for (const ry of [0, Math.PI / 2]) k.at(AT, top + 0.05, AT, ry, () => { for (const s of [-1, 1]) dormer(k, s * 0.42, 0.14, w2 / 2 - 0.08, t, look.roof); });
    for (const s of [-1, 1]) B.chimney(k, AT + s * 0.62, top + 0.3, AT - 0.55, 0.24, 0.95, look.stone, 2);
    k.during('roof', () => { for (const s of [-1, 1]) k.ball(AT + s * 0.32, top + h + 0.16, AT, 0.05, P.gold, 8); });
    B.flag(k, AT, top + h + 0.05, AT, t, { pole: 0.8, w: 0.62, h: 0.36, gold: true });
  }

  // --- Vingarna: 0 = till höger om huset, 1 = framför det ---
  const cover = [
    { color: P.thatch, kind: 'thatch' as const },
    { color: new THREE.Color(0x8c6a49), kind: 'shingle' as const, vary: 0.2 },
    { color: P.clay, kind: 'tile' as const, vary: 0.14 },
    { color: P.clay, kind: 'tile' as const, vary: 0.14 },
  ][a];
  for (const side of [0, 1]) {
    const roof = new Mason(911 + a * 17 + side);
    // I vingens eget system går x ut från husväggen.
    const place = (m: Mason, draw: () => void) => (side ? m.at(AT, y, AT + W / 2 + jet, -Math.PI / 2, draw) : m.at(AT + W / 2 + jet, y, AT, 0, draw));
    const len = LEN - jet;
    place(k, () => {
      for (const x of [len * 0.5, len - 0.1]) for (const s of [-1, 1]) post(k, a, x, (s * WID) / 2, look);
    });
    place(roof, () => {
      roof.during('frame', () => {
        // Bärlinor, och en list i lagfärg under takfoten så att ägaren syns.
        for (const s of [-1, 1]) {
          roof.beam([0, POST + 0.04, (s * WID) / 2], [len, POST + 0.04, (s * WID) / 2], 0.09, 0.09, a === 3 ? roof.tint(look.quoin, 0.04) : P.timber);
          roof.box(len / 2 + 0.03, POST - 0.02, s * (WID / 2 + 0.06), len + 0.02, 0.07, 0.025, t.main, { bottom: true });
        }
        roof.beam([len - 0.1, POST + 0.04, -WID / 2], [len - 0.1, POST + 0.04, WID / 2], 0.09, 0.09, a === 3 ? roof.tint(look.quoin, 0.04) : P.timber);
        roof.box(len + 0.01, POST - 0.02, 0, 0.025, 0.07, WID + 0.1, t.main, { bottom: true });
      });
      const gable = a === 0 ? { kind: 'planks' as const, color: P.plank } : a === 3 ? { kind: 'stone' as const, color: look.stone } : { kind: 'plaster' as const, color: P.plaster };
      roof.at(len / 2 - 0.02, POST + 0.07, 0, 0, () => B.gableRoof(roof, len - 0.06, WID, 0.42, { ...cover, over: 0.12, end: 0.06, gable }));
      roof.at(len + 0.02, 0, 0, Math.PI / 2, () => B.banner(roof, 0, POST - 0.04, 0.3, 0.36, t, a >= 2, 0.03));
    });
    parts.push({ k: roof, at: [0, 0, 0], role: 'roof', side });
  }

  // --- Redskap och last längs husväggen, ur vägen för den som går förbi ---
  k.during('prop', () => {
    const w = AT + W / 2 + 0.14;
    B.barrel(k, w, y, AT - 0.68, 0.1, 0.25);
    B.barrel(k, w + 0.04, y, AT - 0.46, 0.09, 0.22, P.water);
    B.sack(k, w, y, AT + 0.6, 0.1);
    B.crate(k, AT - 0.62, y, w + 0.02, 0.22, 0.15);
    B.sack(k, AT - 0.38, y, w, 0.1);
    B.logPile(k, AT + 0.62, y, w + 0.02, 0.44, 0.05, [3, 2, 1], 0);
  });
  // Grönska i vinkeln mellan taken, som i AoE2.
  B.bush(k, AT + W / 2 + 0.16, y, AT + W / 2 + 0.16, 0.15, P.red);
  B.bush(k, 1.84, y - 0.02, -1.84, 0.12);
  B.bush(k, -1.84, y - 0.02, 1.84, 0.12);
}

/** Stolpe (trä) eller pelare (sten) under vingtaken. */
function post(k: Mason, a: number, x: number, z: number, look: B.Look): void {
  if (a < 3) {
    k.box(x, -0.03, z, 0.17, a === 2 ? 0.2 : 0.09, 0.17, k.tint(look.foot, 0.06));
    if (a === 0) k.rod([x, 0.04, z], [x, POST, z], 0.055, 8, k.tint(P.log, 0.1));
    else k.beam([x, 0.04, z], [x, POST, z], 0.095, 0.095, k.tint(P.timber, 0.1));
    k.beam([x, POST - 0.24, z], [x - 0.2, POST - 0.01, z], 0.045, 0.045, P.timber);
    return;
  }
  k.piece(() => k.at(x, 0, z, 0, () => k.lathe([[0.1, 0], [0.1, 0.06], [0.07, 0.1]], 10, k.tint(look.quoin, 0.05))));
  const n = 5;
  const h = (POST - 0.22) / n;
  for (let i = 0; i < n; i++) k.at(x, 0.1 + i * h, z, 0, () => k.lathe([[0.068, 0.004], [0.066, h - 0.004]], 10, k.tint(look.stone, 0.07)));
  k.piece(() => k.at(x, POST - 0.12, z, 0, () => k.lathe([[0.066, 0], [0.105, 0.07], [0.105, 0.12]], 10, k.tint(look.quoin, 0.05), { cap: look.quoin })));
}

function bellAt(k: Mason, x: number, y: number, z: number): void {
  k.at(x, y, z, 0, () => k.lathe([[0.11, 0], [0.09, 0.035], [0.07, 0.12], [0.035, 0.17], [0, 0.18]], 9, P.gold));
}

/** Takkupa på takfallet mot +z. */
function dormer(k: Mason, x: number, y: number, z: number, t: B.Team, kind: 'shingle' | 'tile'): void {
  k.at(x, y, z, 0, () => {
    const o: Hole = { x: 0.2, y: 0.08, w: 0.17, h: 0.18 };
    B.room(k, B.LOOKS[3], { x: 0, z: -0.2, y: 0, w: 0.4, d: 0.42, h: 0.32, foot: 0, sides: [{ holes: [o], deco: () => B.windowIn(k, o, { pane: P.amber }) }] });
    k.at(0, 0.32, -0.26, -Math.PI / 2, () => B.gableRoof(k, 0.54, 0.4, 0.22, { color: t.roof, kind, over: 0.05, end: 0.04, row: 0.12, col: 0.13, gable: { kind: 'plaster', color: P.plaster } }));
  });
}

/** Klockstapel på nocken med flagga. */
function belfry(k: Mason, x: number, y: number, z: number, r: number, t: B.Team, kind: 'shingle' | 'tile'): void {
  k.during('roof', () => {
    k.box(x, y - 0.12, z, 2 * r + 0.06, 0.24, 2 * r + 0.06, P.plank, { taper: 0.94 });
    for (const s of [-1, 1]) for (const q of [-1, 1]) k.beam([x + s * r * 0.85, y + 0.1, z + q * r * 0.85], [x + s * r * 0.85, y + 0.44, z + q * r * 0.85], 0.05, 0.05, P.timber);
    bellAt(k, x, y + 0.19, z);
    k.at(x, y + 0.42, z, 0, () => B.hipRoof(k, 2 * r, 2 * r, 0.38, { color: t.roof, kind, over: 0.08, row: 0.12, col: 0.13, rafters: false }));
  });
  B.flag(k, x, y + 0.82, z, t, { pole: 0.6, w: 0.56, h: 0.32 });
}
