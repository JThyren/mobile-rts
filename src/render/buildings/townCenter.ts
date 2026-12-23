// Stadshuset (4×4): en kärna på en låg plattform med öppen veranda på alla fyra sidor, fanor under takfoten
// och huvudtaket i lagfärg. Växer med epoken:
//  mörka tiden   timrad hall med halmtak runt om och en liten klockstapel på nocken
//  feodaltiden   korsvirke med utkragad övervåning och takkupor
//  borgtiden     sten, runda pelare, tinnar och ett centralt torn
//  imperietiden  ljus sten, högre torn med spira och fyra hörntorn med spetsiga tak

import * as THREE from 'three';
import type { Draft } from './index';
import type { Mason } from './mason';
import * as B from './parts';
import { P, YARD, mul, type Hole, type RoomSide } from './parts';

/** Fyra väderstreck runt (0, 0, z0): (vridning, riktning x, riktning z). */
const SIDES: [number, number, number][] = [[0, 0, 1], [Math.PI / 2, 1, 0], [Math.PI, 0, -1], [-Math.PI / 2, -1, 0]];

export function drawTownCenter({ k, t, look, scaffolds }: Draft): void {
  const a = look.a;
  B.yard(k, 3.94, 3.94, a >= 2);
  const z = -0.12;
  // --- Plattformen med trappsteg fram ---
  const [pw, pd] = [3.3, 3.1];
  const y = YARD + 0.1;
  k.during('base', () => {
    const g = k.ground;
    k.ground = 0.3;
    k.box(0, YARD - 0.1, z, pw, 0.19, pd, k.tint(a >= 2 ? P.pave : P.earth, 0.03));
    for (const [ry, ox, oz] of SIDES) {
      const [L, r] = ox ? [pd, pw / 2] : [pw, pd / 2];
      k.at(ox * r, 0, z + oz * r, ry, () => {
        for (let x = -L / 2; x < L / 2 - 0.02;) { const w = Math.min(0.2 + k.rnd() * 0.14, L / 2 - x); k.box(x + w / 2, YARD - 0.14, -0.05, w - 0.012, 0.245, 0.15, k.tint(look.foot, 0.12), { taper: 0.96 }); x += w; }
      });
    }
    // Golvet: plank eller stenplattor.
    const n = a >= 2 ? 11 : 20;
    for (let i = 0; i < n; i++) {
      const zz = z - pd / 2 + 0.1 + ((pd - 0.2) * (i + 0.5)) / n;
      if (a < 2) k.box(0, y - 0.012, zz, pw - 0.2, 0.02, (pd - 0.2) / n - 0.012, k.tint(P.plank, 0.1));
      else for (let j = 0; j < 9; j++) k.box(-pw / 2 + 0.1 + ((pw - 0.2) * (j + 0.5)) / 9 + (i % 2 ? 0.05 : -0.05), y - 0.012, zz, (pw - 0.2) / 9 - 0.012, 0.02, (pd - 0.2) / n - 0.012, k.tint(P.pave, 0.08));
    }
    k.box(0, YARD - 0.05, z + pd / 2 + 0.12, 1.0, 0.1, 0.22, k.tint(look.foot, 0.05));
    k.ground = g;
  });

  // --- Kärnan, bottenvåningen ---
  const [w, d] = [2.0, 1.8];
  // Stommen är lika stor i alla epoker (ägarens beslut): bara material, tak och detaljer byts.
  const h1 = 1.08;
  const door: Hole = { x: w / 2, y: 0.02, w: 0.62, h: 0.8, arch: a >= 2 };
  const pair = (L: number, yy: number, s = 0.24, hh = 0.32): Hole[] => [0.2, 0.8].map((v) => ({ x: L * v, y: yy, w: s, h: hh, arch: a >= 2 }));
  const win = (o: Hole) => B.windowIn(k, o, { pane: P.amber, stone: a >= 2 ? look.quoin : undefined, fill: look.stone, shutters: a === 1 ? t.main : undefined });
  const lower = (L: number, front: boolean): RoomSide => ({
    holes: front ? [door, ...pair(L, 0.36)] : pair(L, 0.36),
    posts: [L * 0.06, L * 0.34, L * 0.66, L * 0.94],
    deco: () => {
      if (front) B.doorIn(k, door, { double: true, stone: a >= 2 ? look.quoin : undefined, fill: look.stone });
      pair(L, 0.36).forEach(win);
    },
  });
  B.room(k, look, { x: 0, z, y, w, d, h: h1, foot: 0.12, sides: [lower(w, true), lower(d, false), lower(w, false), lower(d, false)] });

  // --- Verandan: stolpar eller pelare, bärlinor, fanor och skärmtak ---
  const [vx, vz] = [pw / 2 - 0.16, pd / 2 - 0.16];
  const post = 0.8;
  for (const [ry, ox, oz] of SIDES) {
    const [L, r] = ox ? [2 * vz, vx] : [2 * vx, vz];
    k.at(ox * r, y, z + oz * r, ry, () => {
      const xs = [-L / 2, -L * 0.185, L * 0.185];
      for (const x of xs) {
        if (a >= 2) {
          k.piece(() => k.at(x, 0, 0, 0, () => k.lathe([[0.105, 0], [0.105, 0.05], [0.075, 0.09]], 10, k.tint(look.quoin, 0.05))));
          for (let i = 0; i < 4; i++) k.at(x, 0.09 + i * 0.145, 0, 0, () => k.lathe([[0.074, 0.004], [0.072, 0.141]], 10, k.tint(look.stone, 0.07)));
          k.piece(() => k.at(x, 0.67, 0, 0, () => k.lathe([[0.072, 0], [0.115, 0.07], [0.115, 0.13]], 10, k.tint(look.quoin, 0.05), { cap: look.quoin })));
        } else {
          k.box(x, -0.02, 0, 0.17, 0.08, 0.17, k.tint(look.foot));
          if (a === 0) k.rod([x, 0.04, 0], [x, post, 0], 0.062, 8, k.tint(P.log, 0.1));
          else k.beam([x, 0.04, 0], [x, post, 0], 0.1, 0.1, k.tint(P.timber, 0.1));
          for (const s of [-1, 1]) if (x + s * 0.2 > -L / 2) k.beam([x, post - 0.25, 0], [x + s * 0.21, post - 0.02, 0], 0.045, 0.045, P.timber);
        }
      }
      k.beam([-L / 2 - 0.08, post + 0.03, 0], [L / 2 + 0.08, post + 0.03, 0], 0.09, 0.1, a >= 2 ? k.tint(look.quoin, 0.04) : P.timber);
      // Fanorna hänger mellan stolparna, synliga från alla håll.
      for (const v of [-0.345, 0.345]) B.banner(k, L * v, post - 0.02, 0.3, 0.46, t, a >= 2, 0.05);
    });
  }
  const skirt = [
    { color: P.thatch, kind: 'thatch' as const },
    { color: new THREE.Color(0x8c6a49), kind: 'shingle' as const, vary: 0.2 },
    { color: P.clay, kind: 'tile' as const, vary: 0.14 },
    { color: P.clay, kind: 'tile' as const, vary: 0.14 },
  ][a];
  const rise = h1 - post + 0.2;
  k.at(0, y + post + 0.05, z, 0, () => B.hipRoof(k, 2 * vx, 2 * vz, rise, { ...skirt, top: [w / 2 + 0.02, d / 2 + 0.02], over: 0.2 }));
  scaffolds.push([0, z, w, d, y + h1 + 0.6]);

  // --- Övervåningen ---
  const y2 = y + h1 + 0.1;
  const jet = a === 1 ? 0.08 : 0;
  const [w2, d2] = [w + 2 * jet, d + 2 * jet];
  const h2 = a === 1 ? 0.6 : 0.74;
  if (a === 1) k.box(0, y2 + 0.08, z, w2 + 0.04, 0.08, d2 + 0.04, P.timber, { bottom: true });
  const yy = y2 + (a === 1 ? 0.14 : 0);
  const wy = [0.36, 0.2, 0.28, 0.28][a];
  const row = (L: number): Hole[] => (a === 0 ? [0.25, 0.75] : [0.17, 0.5, 0.83]).map((v) => ({ x: L * v, y: wy, w: 0.2, h: a === 0 ? 0.16 : 0.28, arch: a >= 2 }));
  const upper = (L: number): RoomSide => ({
    holes: row(L), posts: [L * 0.06, L * 0.29, L * 0.38, L * 0.62, L * 0.71, L * 0.94], braces: a === 1 ? [[L * 0.3, L * 0.37], [L * 0.7, L * 0.63]] : [],
    deco: () => row(L).forEach((o) => B.windowIn(k, o, { pane: P.amber, stone: a >= 2 ? look.quoin : undefined, fill: look.stone })),
  });
  B.room(k, look, { x: 0, z, y: yy, w: w2, d: d2, h: h2, foot: 0, wall: a === 0 ? 'planks' : undefined, sides: [upper(w2), upper(d2), upper(w2), upper(d2)] });
  const top = yy + h2;

  if (a < 2) mainRoof(k, a, w2, d2, top, z, t, look.roof);
  else {
    // --- Tinnar, huvudtaket runt tornet, och tornet ---
    const out = 0.09;
    const [W, D] = [w2 + 2 * out, d2 + 2 * out];
    for (const [ry, ox, oz] of SIDES) {
      const [L, r] = ox ? [d2, w2 / 2] : [w2, d2 / 2];
      k.at(ox * r, top - 0.12, z + oz * r, ry, () => k.at(-L / 2, 0, 0, 0, () => B.corbels(k, L, 0, look.quoin, 0.18, out)));
      const [LL, rr] = ox ? [D, W / 2] : [W, D / 2];
      k.at(ox * (rr - 0.06), top, z + oz * (rr - 0.06), ry, () => {
        k.box(0, 0.04, 0, LL, 0.1, 0.12, k.tint(look.stone, 0.05));
        B.crenels(k, -LL / 2, 0, LL / 2, 0, 0.14, look.stone, look.quoin, { w: 0.17, h: 0.15, d: 0.12, ends: !ox });
      });
    }
    k.box(0, top - 0.03, z, W, 0.08, D, k.tint(look.quoin, 0.04), { bottom: true, top: mul(P.pave, 0.92) });
    const tw = 0.86;
    const [rw, rd] = [w2 - 0.12, d2 - 0.12];
    const rh = 0.52;
    k.at(0, top + 0.08, z, 0, () => B.hipRoof(k, rw, rd, rh, { color: t.roof, kind: 'tile', top: [tw / 2, tw / 2], over: 0.05 }));
    const th = 1.12;
    const bell: Hole = { x: tw / 2, y: th - 0.56, w: 0.32, h: 0.42, arch: true };
    const face: RoomSide = { holes: [bell], deco: () => { B.archStones(k, bell, look.stone, look.quoin, 0.06); k.box(tw / 2, th - 0.64, 0.02, tw + 0.05, 0.05, 0.06, look.quoin, { bottom: true }); } };
    B.room(k, look, { x: 0, z, y: top, w: tw, d: tw, h: th, foot: 0, sides: [face, face, face, face] });
    k.box(0, top + th - 0.62, z, tw - 0.12, 0.03, tw - 0.12, P.timberDark);
    bellAt(k, 0, top + th - 0.5, z, 1.2);
    k.box(0, top + th - (a === 2 ? 0.02 : 0.12), z, tw + 0.1, 0.07, tw + 0.1, k.tint(look.quoin, 0.04), { bottom: true });
    if (a === 2) {
      for (const [ry, ox, oz] of SIDES) k.at(ox * (tw / 2 + 0.01), top + th + 0.05, z + oz * (tw / 2 + 0.01), ry, () => B.crenels(k, -tw / 2 - 0.05, 0, tw / 2 + 0.05, 0, 0, look.stone, look.quoin, { n: 4, w: 0.15, h: 0.14, d: 0.1, ends: !ox }));
      k.at(0, top + th + 0.05, z, 0, () => B.hipRoof(k, tw - 0.16, tw - 0.16, 0.52, { color: t.roof, kind: 'tile', over: 0.03, rafters: false }));
      B.flag(k, 0, top + th + 0.6, z, t, { pole: 0.72, w: 0.62, h: 0.36, gold: true });
    } else {
      k.at(0, top + th + 0.03, z, 0, () => B.hipRoof(k, tw, tw, 0.66, { color: t.roof, kind: 'tile', over: 0.09 }));
      k.during('roof', () => k.ball(0, top + th + 0.78, z, 0.07, P.gold, 8));
      B.flag(k, 0, top + th + 0.74, z, t, { pole: 0.6, w: 0.62, h: 0.36, gold: true });
      // Hörntorn på övervåningen.
      for (const s of [-1, 1]) for (const q of [-1, 1]) k.at((s * w2) / 2, y2 + 0.02, z + (q * d2) / 2, 0, () => {
        k.lathe([[0.04, -0.12], [0.2, 0.06]], 10, k.tint(look.quoin, 0.05));
        B.roundWall(k, 0.2, 0.2, h2 + 0.44, look.stone, { row: 0.15, len: 0.2 });
        k.lathe([[0.2, h2 + 0.36], [0.25, h2 + 0.44]], 10, look.quoin, { cap: P.timber });
        k.at(0, h2 + 0.43, 0, 0, () => B.coneRoof(k, 0.28, 0.58, { color: t.roof, row: 0.13, col: 0.14 }));
        k.during('roof', () => k.ball(0, h2 + 1.03, 0, 0.04, P.gold, 6));
        B.slit(k, 0, 0.3, 0.26, 0.2, 0.045, look.quoin);
      });
    }
  }

  // --- Gården: brunn, last som just har lämnats in, bänk och anslagstavla ---
  k.during('prop', () => {
    B.barrel(k, 1.52, y, z + 1.28, 0.1, 0.25);
    B.barrel(k, 1.3, y, z + 1.34, 0.09, 0.22, P.water);
    B.crate(k, -1.5, y, z + 1.24, 0.24, 0.15);
    B.sack(k, -1.22, y, z + 1.3, 0.1);
    B.sack(k, -1.32, y + 0.0, z + 1.1, 0.1);
    B.logPile(k, 1.78, YARD, 0.7, 0.5, 0.055, [3, 2, 1], Math.PI / 2);
    k.box(-0.62, y + 0.13, z + d / 2 + 0.16, 0.44, 0.035, 0.14, P.plankPale, { bottom: true });
    for (const s of [-1, 1]) k.box(-0.62 + s * 0.17, y, z + d / 2 + 0.16, 0.05, 0.13, 0.12, P.timber);
    // Anslagstavla framme till höger om trappan.
    k.at(0.86, YARD, 1.72, -0.15, () => {
      for (const s of [-1, 1]) k.beam([s * 0.17, -0.05, 0], [s * 0.17, 0.52, 0], 0.035, 0.035, P.timber);
      k.box(0, 0.24, 0, 0.36, 0.22, 0.025, P.plank, { bottom: true });
      k.box(0, 0.48, 0.01, 0.46, 0.03, 0.1, P.timber, { bottom: true });
      k.box(-0.07, 0.29, 0.015, 0.1, 0.13, 0.008, P.white);
      k.box(0.08, 0.31, 0.015, 0.09, 0.1, 0.008, P.straw);
    });
  });
  B.bush(k, -1.76, YARD, 1.72, 0.14, P.red);
  B.bush(k, 1.76, YARD, -1.72, 0.14);
  B.bush(k, -1.8, YARD, -1.5, 0.13);
}

function bellAt(k: Mason, x: number, y: number, z: number, s = 1): void {
  k.at(x, y, z, 0, () => k.lathe([[0.11, 0], [0.09, 0.035], [0.07, 0.12], [0.035, 0.17], [0, 0.18]], 9, P.gold), s);
}

/** Mörka tidens och feodaltidens tak: valmat tak i lagfärg med en klockstapel på nocken, och takkupor i korsvirke. */
function mainRoof(k: Mason, a: number, w: number, d: number, y: number, z: number, t: B.Team, kind: 'shingle' | 'tile'): void {
  const h = 0.9;
  k.at(0, y, z, 0, () => B.hipRoof(k, w, d, h, { color: t.roof, kind, r: 0.34, over: 0.15 }));
  if (a === 1) {
    for (const s of [-1, 1]) k.at(s * 0.46, y + 0.14, z + d / 2 - 0.1, 0, () => {
      const o: Hole = { x: 0.2, y: 0.08, w: 0.17, h: 0.18 };
      B.room(k, B.LOOKS[1], { x: 0, z: -0.2, y: 0, w: 0.4, d: 0.42, h: 0.32, foot: 0, sides: [{ holes: [o], deco: () => B.windowIn(k, o, { pane: P.amber }) }] });
      k.at(0, 0.32, -0.26, -Math.PI / 2, () => B.gableRoof(k, 0.54, 0.4, 0.22, { color: t.roof, kind, over: 0.05, end: 0.04, row: 0.12, col: 0.13, gable: { kind: 'plaster', color: P.plaster } }));
    });
  }
  // Klockstapeln.
  const ty = y + h - 0.05;
  const r = a === 0 ? 0.19 : 0.23;
  k.during('roof', () => {
    k.box(0, ty - 0.12, z, 2 * r + 0.06, 0.24, 2 * r + 0.06, P.plank, { taper: 0.94 });
    for (const s of [-1, 1]) for (const q of [-1, 1]) k.beam([s * r * 0.85, ty + 0.1, z + q * r * 0.85], [s * r * 0.85, ty + 0.44, z + q * r * 0.85], 0.05, 0.05, P.timber);
    bellAt(k, 0, ty + 0.19, z);
    k.at(0, ty + 0.42, z, 0, () => B.hipRoof(k, 2 * r, 2 * r, 0.4, { color: t.roof, kind, over: 0.08, row: 0.12, col: 0.13, rafters: false }));
  });
  B.flag(k, 0, ty + 0.84, z, t, { pole: 0.6, w: 0.56, h: 0.32 });
}
