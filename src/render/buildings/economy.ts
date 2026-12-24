// Ekonomibyggnaderna: hus, kvarn, sågverk, gruvläger, marknad, smedja, kloster och akademi. Framsidan vetter mot kameran (+z).

import * as THREE from 'three';
import type { BuildingKind } from '../../sim/defs';
import type { Draft } from './index';
import { Mason, type V3 } from './mason';
import * as B from './parts';
import { P, YARD, blend, mul, type Hole, type Team } from './parts';

export function drawEconomy(kind: BuildingKind, d: Draft): boolean {
  switch (kind) {
    case 'house': house(d); return true;
    case 'mill': mill(d); return true;
    case 'lumber': lumber(d); return true;
    case 'mine': mine(d); return true;
    case 'market': market(d); return true;
    case 'blacksmith': blacksmith(d); return true;
    case 'monastery': monastery(d); return true;
    case 'university': university(d); return true;
    default: return false;
  }
}

/**
 * Hus. Mörka tiden: timrad stuga med vedtrave. Feodaltiden: korsvirke. Borgtiden: bottenvåning i sten och en
 * utkragad övervåning i korsvirke. Spegelvänt för vartannat hus.
 */
function house({ k, t, look, variant, scaffolds }: Draft): void {
  const a = look.a;
  const s = variant ? -1 : 1;
  const y = YARD;
  const [w, dd] = [1.4, 1.0];
  const [x, z] = [-0.1 * s, -0.24];
  // Väggar och tak har samma mått i alla epoker (ägarens beslut). Med övervåning är bottenvåningen indragen.
  const walls = 1.06;
  const jet = a >= 2 ? 0.07 : 0;
  const [lw, ld] = [w - 2 * jet, dd - 2 * jet];
  const h = a >= 2 ? 0.6 : walls;
  B.yard(k, 1.94, 1.94);
  const mx = (v: number) => (s > 0 ? v : lw - v);
  const door = { x: mx(0.34), y: 0.02, w: 0.34, h: a >= 2 ? 0.55 : 0.64, arch: a >= 2 };
  const win = { x: mx(a >= 2 ? 0.89 : 0.98), y: a >= 2 ? 0.24 : 0.38, w: 0.27, h: a >= 2 ? 0.24 : 0.3 };
  const side = { x: ld / 2, y: a >= 2 ? 0.24 : 0.4, w: 0.24, h: 0.25 };
  const shutter = a === 0 ? P.plank : t.main;
  const windowSide = { holes: [side], posts: [0.27, 0.73], deco: () => B.windowIn(k, side, { pane: P.amber }) };
  const plainSide = { posts: [0.5], braces: [[0.06, 0.46], [0.94, 0.54]] as [number, number][] };
  B.room(k, look, {
    x, z, y, w: lw, d: ld, h,
    sides: [
      {
        holes: [door, win], posts: [mx(0.16), mx(0.56), mx(0.8), mx(1.16)],
        deco: () => {
          if (a >= 2) B.doorIn(k, door, { stone: look.quoin, fill: look.stone });
          else B.doorIn(k, door);
          B.windowIn(k, win, { pane: P.amber, shutters: shutter, box: a >= 1, stone: a >= 2 ? look.quoin : undefined });
        },
      },
      s > 0 ? plainSide : windowSide, plainSide, s > 0 ? windowSide : plainSide,
    ],
  });
  let top = y + h;
  if (a >= 2) {
    // Övervåningen kragar ut på bjälkhuvuden.
    k.during('wall', () => {
      k.box(x, top - 0.01, z, w, 0.07, dd, P.timber, { bottom: true });
      for (let i = 0; i < 6; i++) k.box(x - w / 2 + 0.1 + (i * (w - 0.2)) / 5, top - 0.06, z + dd / 2 - 0.03, 0.07, 0.07, 0.12, P.timberDark, { bottom: true });
    });
    top += 0.06;
    const h2 = walls - h - 0.06;
    const wins = [0.38, 1.02].map((v) => ({ x: v, y: 0.08, w: 0.23, h: 0.23 }));
    B.room(k, look, {
      x, z, y: top, w, d: dd, h: h2, wall: 'frame', foot: 0,
      sides: [
        { holes: wins, posts: [0.21, 0.55, 0.85, 1.19], braces: [[0.57, 0.83]], deco: () => wins.forEach((o2) => B.windowIn(k, o2, { pane: P.amber, shutters: t.main })) },
        { posts: [0.33, 0.67], braces: [[0.07, 0.3], [0.93, 0.7]] }, { posts: [0.47, 0.93] }, { posts: [0.33, 0.67], braces: [[0.07, 0.3], [0.93, 0.7]] },
      ],
    });
    top += h2;
  }
  const rh = 0.68;
  k.at(x, top, z, 0, () => B.gableRoof(k, w, dd, rh, { color: t.roof, kind: look.roof, gable: a === 0 ? { kind: 'planks', color: P.plank } : { kind: 'plaster', color: P.plaster } }));
  if (a === 3) {
    // Imperietiden: en takkupa med fönster.
    k.at(x, top + 0.14, z + dd / 2 - 0.13, 0, () => {
      B.room(k, look, { x: 0, z: -0.2, y: 0, w: 0.42, d: 0.42, h: 0.25, wall: 'frame', foot: 0, sides: [{ holes: [{ x: 0.21, y: 0.05, w: 0.17, h: 0.16 }], deco: () => B.windowIn(k, { x: 0.21, y: 0.05, w: 0.17, h: 0.16 }, { pane: P.amber }) }] });
      k.at(0, 0.25, -0.19, -Math.PI / 2, () => B.gableRoof(k, 0.4, 0.42, 0.17, { color: t.roof, kind: 'tile', over: 0.05, end: 0.04, row: 0.12, col: 0.13, gable: { kind: 'plaster', color: P.plaster } }));
    });
  }
  B.chimney(k, x + s * (w / 2 + 0.11), y - 0.02, z - 0.1, 0.27, top - y + rh * 0.92, a >= 2 ? look.stone : P.field, a >= 2 ? 2 : 1);
  scaffolds.push([x, z, w, dd, top]);
  // Gården: stenhällar till dörren, vedtrave, tunna, kålland och buskar.
  k.during('base', () => {
    for (let i = 0; i < 3; i++) k.box(x + s * (0.36 - w / 2) + (k.rnd() - 0.5) * 0.06, y - 0.02, z + dd / 2 + 0.26 + i * 0.17, 0.2, 0.035, 0.13, k.tint(P.pave, 0.1), { ry: (k.rnd() - 0.5) * 0.4, taper: 0.9 });
  });
  B.cabbages(k, x + s * 0.42, y, 0.66, 4, 2);
  k.during('prop', () => {
    B.barrel(k, x - s * 0.62, y, z + dd / 2 + 0.17, 0.1, 0.25, P.water);
    if (a < 2) B.logPile(k, x - s * (w / 2 + 0.05), y, 0.6, 0.3, 0.042, [4, 3, 2], Math.PI / 2);
    else {
      k.box(x - s * 0.62, y, 0.62, 0.36, 0.13, 0.13, P.plank);
      B.crate(k, x - s * 0.72, y, 0.46, 0.15, 0.3);
    }
  });
  B.bush(k, x + s * 0.72, y, z + dd / 2 + 0.12, 0.13, a >= 1 ? P.red : undefined);
}

/** Kvarn: avsmalnande torn (bräder, från borgtiden sten), kon i lagfärg och fyra segelvingar som snurrar. */
function mill({ k, t, look, parts, scaffolds }: Draft): void {
  const a = look.a;
  const y = YARD;
  const z = -0.16;
  const h = 1.32;
  const [r0, r1] = [0.62, 0.43];
  B.yard(k, 1.92, 1.92);
  if (a >= 2) k.at(0, y, z, 0, () => B.roundWall(k, r0, r1, h, look.stone, { row: 0.15 }));
  else {
    // Åtta sidor med liggande bräder på en stenfot, stolpar i hörnen.
    const foot = a === 0 ? 0.14 : 0.42;
    const R = (v: number) => (r0 + (r1 - r0) * v) / Math.cos(Math.PI / 8);
    const p = (i: number, v: number, o = 0): V3 => {
      const an = ((i + 0.5) / 8) * Math.PI * 2;
      return [Math.sin(an) * (R(v) + o), h * v, Math.cos(an) * (R(v) + o)];
    };
    k.at(0, y, z, 0, () => {
      B.roundWall(k, r0 + 0.05, r0 + 0.02 - 0.19 * (foot / h), foot, look.foot, { row: 0.14 });
      const v0 = (foot - 0.02) / h;
      for (let i = 0; i < 8; i++) {
        B.slope(k, p(i - 1, v0), p(i, v0), p(i, 1), p(i - 1, 1), { color: a === 0 ? P.plank : P.plankPale, kind: 'boards', row: 0.12, col: 0.7, vary: 0.13 });
        k.beam(p(i, v0, 0.012), p(i, 1, 0.012), 0.06, 0.06, P.timber);
      }
    });
  }
  // Krans under taket.
  k.at(0, y + h, z, 0, () => k.lathe([[r1 + 0.02, -0.06], [r1 + 0.09, 0], [r1 + 0.09, 0.05]], 12, P.timber, { cap: P.timberDark }));
  k.at(0, y + h + 0.04, z, 0, () => B.coneRoof(k, r1 + 0.13, 0.82, { color: t.roof, row: 0.15 }));
  k.during('roof', () => {
    k.ball(0, y + h + 0.89, z, 0.045, a >= 2 ? P.gold : P.timber, 6);
    k.box(0, y + h - 0.3, z + r1 + 0.02, 0.24, 0.2, 0.12, P.timber, { bottom: true });
  });
  // Dörr och lucka mot kameran.
  k.at(-0.17, y, z + r0 + 0.075, 0, () => k.in(new THREE.Matrix4().makeRotationX(-0.06), () => {
    k.box(0.17, -0.02, -0.2, 0.46, 0.66, 0.26, a >= 2 ? look.quoin : P.timberDark);
    B.doorIn(k, { x: 0.17, y: 0.02, w: 0.31, h: 0.56 }, { stone: a >= 2 ? look.quoin : undefined });
    k.at(0.17, 0, 0, 0, () => B.leanTo(k, 0.6, -0.16, 0.82, 0.13, 0.68, { color: t.roof, row: 0.12, col: 0.13 }));
  }));
  // Vingarna: en stång, spjälor och segelduk med en rand i lagfärg ytterst.
  const s = new Mason(5);
  s.ground = 0;
  s.in(new THREE.Matrix4().makeRotationX(Math.PI / 2), () => s.lathe([[0.03, -0.24], [0.045, 0], [0.085, 0.005], [0.085, 0.09], [0.03, 0.12]], 8, P.timber, { cap: P.iron }));
  for (let i = 0; i < 4; i++) {
    s.in(new THREE.Matrix4().makeRotationZ((i * Math.PI) / 2 + Math.PI / 4), () => {
      s.beam([0, 0.02, 0.05], [0, 0.98, 0.05], 0.042, 0.035, P.timber);
      s.beam([0.2, 0.26, 0.035], [0.2, 0.97, 0.035], 0.02, 0.02, P.plank);
      for (let j = 0; j < 7; j++) s.beam([-0.03, 0.27 + j * 0.115, 0.045], [0.215, 0.27 + j * 0.115, 0.035], 0.018, 0.018, P.plankPale);
      for (let j = 0; j < 5; j++) {
        const [y0, y1] = [0.28 + j * 0.135, 0.28 + (j + 1) * 0.135];
        const col = j === 4 ? t.main : s.tint(P.white, 0.05);
        const q: V3[] = [[0.02, y0, 0.07], [0.195, y0, 0.05], [0.195, y1, 0.05], [0.02, y1, 0.07]];
        s.poly(q, col);
        s.poly([...q].reverse(), mul(col, 0.85));
      }
    });
  }
  parts.push({ k: s, at: [0, y + h - 0.19, z + r1 + 0.3], role: 'spin' });
  scaffolds.push([0, z, 1.1, 1.0, y + h]);
  k.during('prop', () => {
    for (const [x, zz, r] of [[0.62, 0.42, 0.12], [0.42, 0.6, 0.11], [0.7, 0.66, 0.105], [0.56, 0.52, 0.1]]) B.sack(k, x, x === 0.56 ? y + 0.2 : y, zz, r);
    // Kvarnsten lutad mot väggen.
    k.in(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(1.25, 0, 0)).setPosition(0.52, y + 0.02, 0.27), () => k.at(0, 0, -0.18, 0, () => k.lathe([[0.19, 0], [0.19, 0.07]], 14, k.tint(P.field), { cap: P.stone, bottom: true })));
    B.barrel(k, -0.68, y, 0.34, 0.1, 0.24, P.hay);
    B.crate(k, -0.62, y, 0.66, 0.2, 0.35);
    k.at(-0.62, y + 0.17, 0.66, 0.35, () => { for (let i = 0; i < 5; i++) k.ball((k.rnd() - 0.5) * 0.12, 0.02, (k.rnd() - 0.5) * 0.12, 0.035, P.straw, 5, true); });
  });
  B.bush(k, -0.76, y, -0.4, 0.13);
}

/** Yxa: skaft längs +y från (x, y, z) med eggen åt sidan. */
function axe(k: Mason, x: number, y: number, z: number, rot: V3): void {
  k.piece(() => k.in(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)).setPosition(x, y, z), () => {
    k.beam([0, 0, 0], [0, 0.34, 0], 0.022, 0.03, P.plankPale);
    k.box(0.05, 0.27, 0, 0.1, 0.075, 0.018, P.steel, { taper: 0.9 });
  }));
}
function pick(k: Mason, x: number, y: number, z: number, rot: V3): void {
  k.piece(() => k.in(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)).setPosition(x, y, z), () => {
    k.beam([0, 0, 0], [0, 0.42, 0], 0.024, 0.03, P.plankPale);
    k.beam([0, 0.41, 0], [0.16, 0.36, 0], 0.03, 0.022, P.steel);
    k.beam([0, 0.41, 0], [-0.16, 0.36, 0], 0.03, 0.022, P.steel);
  }));
}

/** Sågverk: öppet skjul i lagfärg med virke, stockhög, sågbock med stock och såg, huggkubbe med yxa. */
function lumber({ k, t, look, scaffolds }: Draft): void {
  const a = look.a;
  const y = YARD;
  B.yard(k, 1.92, 1.92);
  const [w, zb, zf] = [1.5, -0.82, -0.2];
  const [x0, x1] = [-0.82, -0.82 + w];
  const cx = (x0 + x1) / 2;
  const hb = 1.0;
  const hf = hb - 0.28;
  // Bakvägg och gavlar, stolpar fram.
  k.at(x1, y, zb, Math.PI, () => (a >= 2 ? B.stoneWall(k, w, hb, look.stone) : B.plankWall(k, w, hb, P.plank)));
  k.at(x0, y, zb, 0, () => { B.planks(k, w, hb, mul(P.plank, 0.8), [], { lying: true, board: 0.16 }); });
  k.at(x0, 0, zb, 0, () => B.footing(k, w, 0.15, look.foot));
  for (const x of [x0 + 0.05, cx, x1 - 0.05]) {
    k.beam([x, y - 0.05, zf], [x, y + hf - 0.02, zf], 0.075, 0.075, k.tint(P.timber, 0.1));
    if (x !== cx) k.beam([x, y + hf - 0.3, zf], [x + (x < cx ? 0.2 : -0.2), y + hf - 0.04, zf], 0.05, 0.05, P.timber);
    k.box(x, y - 0.05, zf, 0.15, 0.09, 0.15, k.tint(look.foot));
  }
  k.beam([x0 - 0.03, y + hf - 0.04, zf], [x1 + 0.03, y + hf - 0.04, zf], 0.075, 0.08, P.timber);
  for (const x of [x0 + 0.03, x1 - 0.03]) k.beam([x, y + hb - 0.05, zb + 0.05], [x, y + hf - 0.05, zf], 0.06, 0.06, P.timber);
  k.at(cx, 0, 0, 0, () => B.leanTo(k, w + 0.14, zb - 0.1, y + hb + 0.09, zf + 0.12, y + hf + 0.02, { color: t.roof, kind: 'shingle' }));
  scaffolds.push([cx, (zb + zf) / 2, w, zf - zb, y + hb]);
  k.during('prop', () => {
    // Sågat virke på läkt inne i skjulet.
    for (let l = 0; l < 4; l++) for (let i = 0; i < 4; i++) k.box(x0 + 0.42, y + 0.03 + l * 0.065, zb + 0.16 + i * 0.11, 0.66, 0.042, 0.1, k.tint(P.plankPale, 0.12));
    B.logPile(k, x1 - 0.4, y, zb + 0.34, 0.62, 0.075, [3, 2, 1]);
    // Stockhögen framför.
    B.logPile(k, 0.42, y, 0.42, 0.86, 0.085, [4, 3, 2]);
    for (const s of [-1, 1]) for (const zz of [0.02, 0.82]) k.beam([0.42 + s * 0.3, y - 0.05, zz], [0.42 + s * 0.3, y + 0.24, zz + (zz > 0.4 ? 0.03 : -0.03)], 0.04, 0.04, P.timber);
    // Sågbock med en halvsågad stock och en ramsåg.
    const [sx, sz] = [-0.5, 0.18];
    for (const d of [-0.18, 0.18]) for (const q of [-1, 1]) k.beam([sx + d, y, sz + q * 0.12], [sx + d, y + 0.34, sz - q * 0.08], 0.035, 0.035, P.plank);
    B.log(k, sx + 0.02, y + 0.2, sz, 0.62, 0.065);
    k.beam([sx + 0.05, y + 0.3, sz - 0.2], [sx + 0.05, y + 0.3, sz + 0.24], 0.012, 0.05, P.steel);
    for (const q of [-0.2, 0.24]) k.beam([sx + 0.05, y + 0.26, sz + q], [sx + 0.05, y + 0.48, sz + q], 0.022, 0.022, P.timber);
    k.beam([sx + 0.05, y + 0.46, sz - 0.2], [sx + 0.05, y + 0.46, sz + 0.24], 0.02, 0.02, P.timber);
    // Huggkubbe, yxa, kluven ved och spån.
    k.at(-0.55, y, 0.66, 0, () => k.lathe([[0.14, 0], [0.13, 0.17]], 9, P.log, { cap: P.logEnd }));
    axe(k, -0.55, y + 0.15, 0.66, [0.1, 0.5, 0.75]);
    for (let i = 0; i < 7; i++) k.box(-0.28 + k.rnd() * 0.22, y + (i > 4 ? 0.06 : 0), 0.62 + k.rnd() * 0.2, 0.18, 0.06, 0.06, k.tint(P.logEnd, 0.15), { ry: k.rnd() * 3 });
    for (let i = 0; i < 16; i++) k.box(-0.55 + (k.rnd() - 0.5) * 0.7, y + 0.004, 0.4 + (k.rnd() - 0.5) * 0.7, 0.05, 0.01, 0.025, k.tint(P.logEnd, 0.15), { ry: k.rnd() * 3 });
  });
}

/** Malmhög: kantiga stenar, en del i guld. */
function ore(k: Mason, x: number, y: number, z: number, n: number, r: number, spread: number, gold: number): void {
  for (let i = 0; i < n; i++) {
    const a = k.rnd() * 6.28;
    const d = Math.sqrt(k.rnd()) * spread;
    k.rock(x + Math.sin(a) * d, y + Math.max(0, (spread - d) * 0.55 - 0.03), z + Math.cos(a) * d, r * (0.7 + k.rnd() * 0.5), k.rnd() < gold ? P.gold : P.field);
  }
}

/** Gruvläger: stenbod med timrad öppning, räls ut ur boden med en malmvagn, guld- och stenhögar, hackor och en vinsch. */
function mine({ k, t, look, scaffolds }: Draft): void {
  const a = look.a;
  const y = YARD;
  B.yard(k, 1.92, 1.92, false, blend(P.earth, P.field, 0.35));
  const [w, dd, x, z] = [1.3, 0.62, -0.18, -0.5];
  const h = 0.8;
  const gap: Hole = { x: 0.92, y: 0, w: 0.42, h: 0.58 };
  B.room(k, look, {
    x, z, y, w, d: dd, h, wall: 'stone', quoin: a >= 1, row: a >= 2 ? 0.14 : 0.17,
    sides: [{
      holes: [gap],
      deco: () => {
        // Gruvöppningen: mörker, grova timmerstolpar och en lykta.
        k.poly([[gap.x - 0.21, 0, -0.09], [gap.x + 0.21, 0, -0.09], [gap.x + 0.21, 0.58, -0.09], [gap.x - 0.21, 0.58, -0.09]], P.dark);
        for (const s of [-1, 1]) k.beam([gap.x + s * 0.23, -0.03, 0.03], [gap.x + s * 0.2, 0.58, 0.03], 0.075, 0.09, k.tint(P.timber));
        k.beam([gap.x - 0.31, 0.6, 0.035], [gap.x + 0.31, 0.6, 0.035], 0.085, 0.1, k.tint(P.timber));
        k.during('prop', () => {
          k.beam([gap.x - 0.3, 0.5, 0.06], [gap.x - 0.3, 0.42, 0.1], 0.015, 0.015, P.iron);
          k.box(gap.x - 0.3, 0.32, 0.1, 0.06, 0.09, 0.06, P.ember, { bottom: true });
          k.box(gap.x - 0.3, 0.41, 0.1, 0.075, 0.02, 0.075, P.iron, { bottom: true });
        });
        const win = { x: 0.34, y: 0.3, w: 0.22, h: 0.2 };
        k.box(win.x, win.y - 0.03, 0, 0.3, 0.28, 0.03, P.timber);
        k.box(win.x, win.y, 0.006, win.w, win.h, 0.03, P.dark);
        k.box(win.x, win.y, 0.012, 0.025, win.h, 0.03, P.timberDark);
      },
    }],
  });
  k.at(x, y + h, z, 0, () => B.gableRoof(k, w, dd, 0.46, { color: t.roof, kind: look.roof, gable: { kind: 'planks', color: P.plank } }));
  scaffolds.push([x, z, w, dd, y + h]);
  const rx = x - w / 2 + gap.x;
  k.during('base', () => {
    for (let i = 0; i < 7; i++) k.box(rx, y - 0.01, z + dd / 2 + 0.1 + i * 0.15, 0.34, 0.03, 0.055, k.tint(P.timber, 0.15), { ry: (k.rnd() - 0.5) * 0.12 });
    for (const s of [-1, 1]) k.box(rx + s * 0.105, y + 0.018, z + dd / 2 + 0.52, 0.025, 0.03, 1.06, P.iron);
  });
  k.during('prop', () => {
    // Malmvagn: brädkorg med järnband och fyra hjul.
    k.at(rx, y + 0.045, 0.36, 0, () => {
      for (const s of [-1, 1]) for (const q of [-1, 1]) B.wheel(k, s * 0.115, 0.075, q * 0.12, 0.075, Math.PI / 2, 5);
      k.box(0, 0.09, 0, 0.26, 0.04, 0.42, P.timber, { bottom: true });
      for (const [px, pz, ry, L] of [[0, 0.2, 0, 0.3], [0, -0.2, Math.PI, 0.3], [0.15, 0, Math.PI / 2, 0.4], [-0.15, 0, -Math.PI / 2, 0.4]] as const) {
        k.at(px, 0.12, pz, ry, () => {
          for (let i = 0; i < 2; i++) k.box(0, i * 0.1, 0, L, 0.092, 0.025, k.tint(P.plank, 0.12), { bottom: true });
          for (const q of [-1, 1]) k.box(q * L * 0.44, 0, 0.012, 0.025, 0.2, 0.02, P.iron);
        });
      }
      ore(k, 0, 0.22, 0, 11, 0.075, 0.12, 0.75);
    });
    ore(k, -0.62, y - 0.02, 0.42, 16, 0.085, 0.2, 0.85);
    ore(k, 0.68, y - 0.02, 0.5, 13, 0.1, 0.18, 0);
    pick(k, 0.2 - 0.62, y, -0.1, [-0.32, 0, 0.12]);
    pick(k, 0.38 - 0.62, y, -0.1, [-0.3, 0.2, -0.1]);
    B.barrel(k, 0.72, y, -0.5, 0.1, 0.24);
    B.crate(k, 0.7, y, -0.18, 0.2, 0.2);
    B.sack(k, -0.28, y, 0.72, 0.09, P.field);
    B.sack(k, -0.14, y, 0.78, 0.08, P.field);
  });
}

/** Marknadsstånd med randig, hängande markis, disk och varor. goods väljer varor. */
function stall(k: Mason, t: Team, x: number, z: number, ry: number, goods: number): void {
  k.at(x, YARD, z, ry, () => {
    const [w, d] = [0.8, 0.46];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.beam([(sx * w) / 2, -0.05, (sz * d) / 2], [(sx * w) / 2, sz < 0 ? 0.86 : 0.68, (sz * d) / 2], 0.04, 0.04, k.tint(P.timber));
    k.box(0, 0, 0.06, w - 0.06, 0.28, 0.28, P.plank);
    for (let i = 0; i < 7; i++) k.box(-w / 2 + 0.03 + (i + 0.5) * ((w - 0.06) / 7), 0, 0.205, 0.1, 0.27, 0.014, k.tint(i % 2 ? P.plank : P.plankPale, 0.08));
    k.box(0, 0.28, 0.06, w - 0.02, 0.03, 0.34, k.tint(P.plankPale, 0.06), { bottom: true });
    // Markisen: åtta våder som bågnar och slutar i en uddig kappa.
    k.during('roof', () => {
      const n = 8;
      const W = w + 0.16;
      const prof: [number, number][] = [[-d / 2 - 0.06, 0.9], [-0.02, 0.815], [d / 2 + 0.1, 0.69], [d / 2 + 0.17, 0.635]];
      for (let i = 0; i < n; i++) {
        const [a, b] = [-W / 2 + (W * i) / n, -W / 2 + (W * (i + 1)) / n];
        const col = i % 2 ? P.white : t.main;
        k.piece(() => {
          for (let j = 0; j < 3; j++) {
            const [[z0, y0], [z1, y1]] = [prof[j], prof[j + 1]];
            k.poly([[a, y1, z1], [b, y1, z1], [b, y0, z0], [a, y0, z0]], k.tint(col, 0.03));
            k.poly([[a, y0 - 0.008, z0], [b, y0 - 0.008, z0], [b, y1 - 0.008, z1], [a, y1 - 0.008, z1]], mul(col, 0.7));
          }
          k.poly([[a, 0.56, d / 2 + 0.175], [(a + b) / 2, 0.525, d / 2 + 0.178], [b, 0.56, d / 2 + 0.175], [b, 0.636, d / 2 + 0.172], [a, 0.636, d / 2 + 0.172]], mul(col, 0.94));
        });
      }
    });
    k.during('prop', () => {
      const top = 0.31;
      const heap = (cx: number, col: THREE.Color, n: number, r: number) => {
        k.box(cx, top, 0.08, 0.2, 0.05, 0.22, P.timber, { taper: 1.08, top: mul(col, 0.6) });
        for (let i = 0; i < n; i++) k.ball(cx + ((i % 3) - 1) * 0.055, top + 0.06 + (i > 8 ? 0.035 : 0), 0.02 + Math.floor((i % 9) / 3) * 0.06, r, k.tint(col, 0.12), 5);
      };
      if (goods === 0) {
        heap(-0.24, P.red, 11, 0.032);
        heap(0, P.grass, 11, 0.035);
        heap(0.24, P.amber, 11, 0.032);
      } else if (goods === 1) {
        // Tygrullar och hoprullade mattor.
        [t.main, P.red, P.amber, P.white, t.dark].forEach((col, i) => k.rod([-0.3 + i * 0.12, top + 0.045 + (i % 2) * 0.02, -0.06], [-0.3 + i * 0.12, top + 0.045 + (i % 2) * 0.02, 0.2], 0.045, 8, col, { cap: mul(col, 0.8) }));
        k.rod([0.33, 0, 0.3], [0.36, 0.42, 0.24], 0.05, 8, P.red, { cap: P.white });
      } else {
        // Krukor och ostar.
        for (const [px, pz, s] of [[-0.28, 0.02, 1], [-0.13, 0.1, 0.8], [0.02, 0.0, 1.1]]) k.at(px, top, pz, 0, () => k.lathe([[0.03, 0], [0.065, 0.05], [0.06, 0.1], [0.03, 0.13], [0.042, 0.155]], 8, k.tint(P.clay, 0.1), { cap: P.dark }), s);
        for (const [px, pz, py] of [[0.2, 0.02, 0], [0.28, 0.12, 0], [0.22, 0.05, 0.055]]) k.at(px, top + py, pz, 0, () => k.lathe([[0.065, 0], [0.065, 0.05]], 9, P.amber, { cap: P.straw }));
      }
    });
  });
}

/** Marknad: handelshall med valmat tak, tre stånd med randiga markiser, varor och en dragkärra. */
function market({ k, t, look, scaffolds }: Draft): void {
  const a = look.a;
  const y = YARD;
  B.yard(k, 2.9, 2.9, a >= 2);
  const [w, dd, x, z] = [1.6, 0.92, -0.12, -0.8];
  const h = 0.98;
  const door: Hole = { x: w / 2, y: 0.02, w: 0.44, h: 0.68, arch: a >= 2 };
  const wins: Hole[] = [0.32, w - 0.32].map((v) => ({ x: v, y: 0.34, w: 0.28, h: 0.36, arch: a >= 2 }));
  const sideWin: Hole = { x: dd / 2, y: 0.36, w: 0.26, h: 0.32, arch: a >= 2 };
  const win = (o: Hole) => B.windowIn(k, o, { pane: P.amber, shutters: a < 2 ? t.main : undefined, stone: a >= 2 ? look.quoin : undefined, fill: look.stone });
  B.room(k, look, {
    x, z, y, w, d: dd, h, wall: a === 0 ? 'planks' : undefined,
    sides: [
      { holes: [door, ...wins], posts: [0.12, 0.54, w - 0.54, w - 0.12], deco: () => { B.doorIn(k, door, { stone: a >= 2 ? look.quoin : undefined, fill: look.stone, double: true }); wins.forEach(win); } },
      { holes: [sideWin], posts: [0.24, dd - 0.24], deco: () => win(sideWin) }, { posts: [0.5, 1.1] }, { holes: [sideWin], posts: [0.24, dd - 0.24], deco: () => win(sideWin) },
    ],
  });
  k.at(x, y + h, z, 0, () => B.hipRoof(k, w, dd, 0.72, { color: t.roof, kind: look.roof, r: 0.36 }));
  // Skylt med en våg över dörren.
  k.during('prop', () => {
    const sy = y + 0.88;
    const sz = z + dd / 2;
    k.beam([x + 0.36, sy, sz], [x + 0.36, sy, sz + 0.3], 0.025, 0.025, P.iron);
    k.box(x + 0.36, sy - 0.22, sz + 0.2, 0.025, 0.18, 0.18, P.timber, { bottom: true });
    k.ball(x + 0.375, sy - 0.13, sz + 0.2, [0.012, 0.05, 0.05], P.gold, 7);
  });
  if (a >= 1) B.flag(k, x, y + h + 0.74, z, t, { gold: a >= 2, pennant: a === 1, w: a === 1 ? 0.45 : 0.5, pole: 0.72 });
  scaffolds.push([x, z, w, dd, y + h]);
  stall(k, t, -0.86, 0.42, 0.18, 0);
  stall(k, t, 0.42, 0.62, -0.06, 1);
  stall(k, t, 1.12, -0.38, -0.95, 2);
  k.during('prop', () => {
    // Dragkärra med tunnor och säckar.
    k.at(-0.62, y, 1.12, 0.12, () => {
      for (const s of [-1, 1]) B.wheel(k, 0, 0.17, s * 0.19, 0.17, 0, 8);
      k.box(0.02, 0.17, 0, 0.56, 0.035, 0.32, P.plank, { bottom: true });
      for (const s of [-1, 1]) {
        k.box(0.02, 0.2, s * 0.155, 0.56, 0.09, 0.022, k.tint(P.plankPale), { bottom: true });
        k.beam([0.28, 0.2, s * 0.13], [0.72, 0.1, s * 0.09], 0.028, 0.028, P.timber);
      }
      B.sack(k, -0.14, 0.2, 0.02, 0.09);
      B.sack(k, 0.02, 0.2, -0.05, 0.085);
      B.barrel(k, 0.17, 0.2, 0.02, 0.085, 0.2);
    });
    B.barrel(k, 1.22, y, 0.62, 0.11, 0.26);
    B.barrel(k, 1.26, y, 0.88, 0.1, 0.24, P.red);
    B.crate(k, 1.0, y, 1.1, 0.24, 0.3);
    B.crate(k, 0.74, y, 1.2, 0.2, -0.2);
    k.at(0.74, y + 0.18, 1.2, 0, () => { for (let i = 0; i < 6; i++) k.ball(((i % 3) - 1) * 0.055, 0.015, (Math.floor(i / 3) - 0.5) * 0.07, 0.032, k.tint(P.leaf, 0.15), 5); });
    B.crate(k, -1.2, y, -0.62, 0.22, 0.1);
    B.crate(k, -1.2, y + 0.19, -0.62, 0.18, 0.5);
    B.sack(k, -1.18, y, -0.9, 0.12);
    // Matta utrullad på marken.
    k.box(0.0, y + 0.012, 1.2, 0.42, 0.012, 0.26, P.red, { ry: 0.1 });
    k.box(0.0, y + 0.02, 1.2, 0.32, 0.008, 0.17, P.amber, { ry: 0.1 });
    k.box(0.0, y + 0.025, 1.2, 0.22, 0.008, 0.09, t.main, { ry: 0.1 });
  });
}

/**
 * Smedja: låg ässja i sten med skiffertak, hög kraftig skorsten med glöd, öppen härd med blåsbälg mot kameran,
 * verkstadsskjul med plankat tak och kappa i lagfärg, städ, kylkar, slipsten och vapenställ.
 */
function blacksmith({ k, t, look, scaffolds }: Draft): void {
  const a = look.a;
  const y = YARD;
  B.yard(k, 2.9, 2.9, a >= 2, blend(P.earth, P.soot, 0.18));
  const stone = a >= 2 ? look.stone : P.field;
  // --- Ässjan ---
  const [fw, fd, fx, fz] = [1.3, 1.1, -0.62, -0.42];
  const fh = 0.88;
  const mouth: Hole = { x: 0.78, y: 0.16, w: 0.56, h: 0.56, arch: true };
  B.room(k, look, {
    x: fx, z: fz, y, w: fw, d: fd, h: fh, wall: 'stone', stone, row: 0.16,
    sides: [{
      holes: [mouth],
      deco: () => {
        B.archStones(k, mouth, stone, look.quoin, 0.1);
        // Härden: sotig nisch med glödande kol och lågor.
        const g = k.ground;
        k.ground = 0;
        const [l, r2, b, tp] = [mouth.x - 0.28, mouth.x + 0.28, mouth.y, mouth.y + mouth.h];
        k.poly([[l, b, -0.26], [r2, b, -0.26], [r2, tp, -0.26], [l, tp, -0.26]], [P.glow, P.glow, P.soot, P.soot]);
        k.poly([[l, b, 0], [r2, b, 0], [r2, b, -0.26], [l, b, -0.26]], P.soot);
        k.poly([[l, b, 0], [l, b, -0.26], [l, tp, -0.26], [l, tp, 0]], [P.soot, P.glow, P.soot, P.soot]);
        k.poly([[r2, b, -0.26], [r2, b, 0], [r2, tp, 0], [r2, tp, -0.26]], [P.glow, P.soot, P.soot, P.soot]);
        k.during('prop', () => {
          for (let i = 0; i < 14; i++) k.ball(l + 0.08 + k.rnd() * 0.4, b + 0.02, -0.18 + k.rnd() * 0.16, 0.035 + k.rnd() * 0.02, [P.glow, P.ember, P.soot][i % 3], 5, true);
          for (let i = 0; i < 4; i++) k.at(l + 0.14 + i * 0.09, b + 0.03, -0.14, i, () => k.lathe([[0.03, 0], [0.036, 0.05], [0, 0.13 + k.rnd() * 0.08]], 5, i % 2 ? P.ember : P.glow));
        });
        k.ground = g;
        k.box(mouth.x, b - 0.07, 0.07, 0.72, 0.07, 0.18, k.tint(look.quoin), { bottom: true });
      },
    }],
  });
  k.at(fx, y + fh, fz, 0, () => B.gableRoof(k, fw, fd, 0.42, { color: P.slate, kind: 'slate', vary: 0.14, gable: { kind: 'stone', color: stone } }));
  scaffolds.push([fx, fz, fw, fd, y + fh]);
  // --- Skorstenen: bred fot, smalnar av, sotig krona med glöd ---
  const [cx, cz] = [fx - 0.38, fz - 0.42];
  const dark = blend(stone, P.soot, 0.35);
  const ch = [[0.62, 1.25], [0.5, 0.95]] as const;
  let cy = y - 0.05;
  for (const [cw, hh] of ch) {
    const n = Math.round(hh / 0.15);
    k.box(cx, cy, cz, cw - 0.03, hh, cw - 0.03, P.mortar);
    for (let i = 0; i < n; i++) for (const [sx, sz] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) {
      const sh = i % 2 ? 0.06 : -0.06;
      const wl = cw / 2 + sx * sh;
      k.box(cx - (sx * cw) / 2 + sx * (cw - wl / 1) + (sx * wl) / 2, cy + (hh * i) / n, cz + (sz * cw) / 4, wl - 0.008, hh / n - 0.008, cw / 2 - 0.006, k.tint(dark, 0.14));
    }
    cy += hh;
    k.box(cx, cy - 0.02, cz, cw + 0.05, 0.06, cw + 0.05, k.tint(look.quoin), { taper: 0.88 });
  }
  k.box(cx, cy + 0.03, cz, 0.58, 0.09, 0.58, P.soot, { bottom: true });
  k.box(cx, cy + 0.11, cz, 0.36, 0.015, 0.36, blend(P.glow, P.soot, 0.45));
  k.during('roof', () => { for (let i = 0; i < 12; i++) k.ball(cx + (k.rnd() - 0.5) * 0.28, cy + 0.12, cz + (k.rnd() - 0.5) * 0.28, 0.05, [P.soot, P.glow, P.ember][i % 3], 5, true); });
  // --- Blåsbälgen bredvid härden ---
  k.during('prop', () => k.at(fx - 0.42, y, fz + fd / 2 + 0.2, 0.25, () => {
    for (const s of [-1, 1]) k.beam([s * 0.13, 0, 0], [s * 0.13, 0.42, 0], 0.035, 0.035, P.timber);
    k.beam([-0.15, 0.4, 0], [0.15, 0.4, 0], 0.03, 0.03, P.timber);
    for (let i = 0; i < 4; i++) k.box(0, 0.13 + i * 0.045, 0.02 + i * 0.012, 0.22 - i * 0.006, 0.04, 0.32, i % 2 ? c2(0x6a4527) : c2(0x86603c), { taper: i % 2 ? 1.05 : 0.95, bottom: true });
    k.box(0, 0.31, 0.06, 0.2, 0.025, 0.34, P.plank, { bottom: true });
    k.box(0, 0.335, 0.07, 0.13, 0.012, 0.24, c2(0x7a4a2c));
    k.beam([0, 0.34, 0.2], [0, 0.4, 0.36], 0.03, 0.03, P.timberDark);
    k.rod([0, 0.2, -0.12], [0.12, 0.2, -0.24], 0.025, 6, P.iron);
  }));
  // --- Verkstadsskjulet: stolpar, plankat snedtak och kappa i lagfärg ---
  const [sx, sw, zb, zf] = [0.78, 1.12, -1.18, -0.12];
  const [hb, hf] = [1.34, 1.02];
  for (const s of [-1, 1]) {
    const px = sx + s * (sw / 2 - 0.05);
    k.beam([px, y, zb + 0.05], [px, y + hb, zb + 0.05], 0.085, 0.085, k.tint(P.timber));
    k.beam([px, y, zf], [px, y + hf, zf], 0.085, 0.085, k.tint(P.timber));
    k.beam([px, y + hf - 0.28, zf], [px - s * 0.2, y + hf - 0.03, zf], 0.05, 0.05, P.timber);
    k.beam([px, y + hb - 0.03, zb + 0.05], [px, y + hf - 0.03, zf], 0.07, 0.07, P.timber);
  }
  k.beam([sx - sw / 2, y + hf - 0.02, zf], [sx + sw / 2, y + hf - 0.02, zf], 0.08, 0.08, P.timber);
  k.at(sx + sw / 2, y, zb, Math.PI, () => B.plankWall(k, sw, 0.62, P.plank));
  k.at(sx, 0, 0, 0, () => B.leanTo(k, sw + 0.16, zb - 0.08, y + hb + 0.07, zf + 0.12, y + hf + 0.05, { color: P.plankPale, kind: 'boards', row: 0.32, col: 0.14, vary: 0.2 }));
  k.during('prop', () => {
    // Kappan: uddigt tyg i lagfärg längs takfoten.
    const n = 7;
    const W = sw + 0.16;
    for (let i = 0; i < n; i++) {
      const [x0, x1] = [sx - W / 2 + (W * i) / n, sx - W / 2 + (W * (i + 1)) / n];
      const [zz, yy] = [zf + 0.135, y + hf + 0.05];
      k.poly([[x0, yy - 0.13, zz], [(x0 + x1) / 2, yy - 0.2, zz + 0.012], [x1, yy - 0.13, zz], [x1, yy, zz], [x0, yy, zz]], k.tint(i % 2 ? t.main : blend(t.main, P.white, 0.14), 0.04));
    }
    // Arbetsbänk med tänger och hammare längst in.
    k.box(sx + 0.1, y + 0.3, zb + 0.22, 0.8, 0.045, 0.26, P.plankPale, { bottom: true });
    for (const s of [-1, 1]) k.box(sx + 0.1 + s * 0.34, y, zb + 0.22, 0.05, 0.3, 0.2, P.timber);
    k.box(sx, y + 0.35, zb + 0.2, 0.16, 0.05, 0.08, P.steel);
    k.rod([sx + 0.2, y + 0.36, zb + 0.18], [sx + 0.38, y + 0.36, zb + 0.28], 0.012, 5, P.iron);
    // Slipsten med vev i en ram.
    k.at(sx + 0.18, y, -0.42, 0.2, () => {
      for (const s of [-1, 1]) k.beam([s * 0.09, 0, 0.02], [s * 0.09, 0.32, 0.02], 0.04, 0.05, P.timber);
      k.in(new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0.045, 0.31, 0.02), () => k.lathe([[0.19, 0], [0.19, 0.09]], 16, P.stone, { cap: P.field, bottom: true }));
      k.rod([0.09, 0.31, 0.02], [0.18, 0.31, 0.02], 0.014, 5, P.iron);
      k.rod([0.18, 0.31, 0.02], [0.18, 0.22, 0.06], 0.014, 5, P.iron);
    });
    // Städet på stubben, hammare och en glödande ten.
    k.at(0.42, y, 0.5, -0.25, () => {
      k.lathe([[0.15, 0], [0.13, 0.05], [0.13, 0.22]], 9, P.log, { cap: P.logEnd });
      k.box(0, 0.22, 0, 0.18, 0.04, 0.12, P.iron);
      k.box(0, 0.26, 0, 0.1, 0.05, 0.08, P.iron);
      k.box(0, 0.31, 0, 0.26, 0.07, 0.12, P.steel, { bottom: true });
      k.rod([-0.12, 0.35, 0], [-0.27, 0.36, 0], 0.045, 7, P.steel, { r2: 0.006 });
      k.box(0.03, 0.38, 0.01, 0.2, 0.018, 0.03, P.glow, { ry: 0.5 });
      k.beam([0.06, 0.385, 0.05], [0.24, 0.42, 0.09], 0.018, 0.018, P.plankPale);
      k.box(0.05, 0.38, 0.045, 0.05, 0.05, 0.1, P.iron, { ry: 0.4 });
    });
    B.barrel(k, 0.86, y, 0.62, 0.15, 0.27, P.water);
    // Vapenställ: svärd, spjut och sköldar mot en slå.
    const rz = 0.92;
    for (const s of [-1, 1]) {
      k.beam([-0.62 + s * 0.52, y, rz], [-0.62 + s * 0.52, y + 0.52, rz], 0.05, 0.05, P.timber);
      k.beam([-0.62 + s * 0.52, y, rz + 0.12], [-0.62 + s * 0.52, y + 0.3, rz], 0.035, 0.035, P.timber);
    }
    for (const h of [0.18, 0.48]) k.beam([-1.18, y + h, rz], [-0.06, y + h, rz], 0.04, 0.04, P.timber);
    for (let i = 0; i < 4; i++) B.swordAt(k, -1.04 + i * 0.13, y + 0.4, rz + 0.045, [Math.PI + 0.06, Math.PI / 2, 0]);
    for (let i = 0; i < 2; i++) B.spearAt(k, -0.48 + i * 0.1, y, rz + 0.07, [-0.08, 0, 0.03 * (i ? 1 : -1)], t);
    B.heaterAt(k, -0.22, y + 0.2, rz + 0.08, [-0.15, 0, 0.06], t, 0.52);
    B.roundShieldAt(k, -0.62, y + 0.13, rz + 0.1, [-0.35, 0, 0], t, 0.46);
    // Kolhög, tackor och hästskor.
    for (let i = 0; i < 16; i++) { const an = k.rnd() * 6.28; const q = Math.sqrt(k.rnd()) * 0.2; k.rock(1.18 + Math.sin(an) * q, y + (0.2 - q) * 0.5 - 0.03, 0.14 + Math.cos(an) * q, 0.06, P.soot); }
    for (let i = 0; i < 5; i++) k.box(0.62 + (i % 3) * 0.1, y + (i > 2 ? 0.05 : 0), 1.02, 0.08, 0.05, 0.2, k.tint(P.steel, 0.1), { taper: 0.82 });
    B.crate(k, 1.12, y, 1.0, 0.24, 0.2);
  });
  if (a >= 1) B.flag(k, sx + sw / 2 - 0.05, y + hb - 0.05, zb + 0.05, t, { pole: 0.72, w: 0.46, h: 0.27, gold: a >= 2 });
}
const c2 = (hex: number): THREE.Color => new THREE.Color(hex);

/**
 * Kloster: långhus i sten med strävpelare och spetsiga fönster, rosettfönster och port i gaveln mot kameran,
 * absid bakåt, klocktorn med synlig klocka framme till vänster och en örtagård.
 */
function monastery({ k, t, look, scaffolds }: Draft): void {
  const a = look.a;
  const y = YARD;
  const stone = a >= 2 ? look.stone : P.stone;
  B.yard(k, 2.92, 2.92, false, blend(P.earth, P.grass, 0.4));
  // Stenlagd gång till porten.
  k.during('base', () => {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) k.box(0.32 + (j - 1) * 0.2 + (k.rnd() - 0.5) * 0.02, y - 0.02, 1.02 + i * 0.125, 0.185, 0.03, 0.11, k.tint(P.pave, 0.1));
  });
  const [w, dd, x, z] = [1.24, 2.0, 0.32, -0.12];
  const h = 1.16;
  const door: Hole = { x: w / 2, y: 0.02, w: 0.46, h: 0.72, arch: true };
  const sideWins: Hole[] = [0.36, 1.0, 1.64].map((v) => ({ x: v, y: 0.38, w: 0.2, h: 0.52, arch: true }));
  const lancet = (o: Hole) => B.windowIn(k, o, { pane: blend(P.glass, t.main, 0.35), stone: look.quoin, fill: stone });
  B.room(k, look, {
    x, z, y, w, d: dd, h, wall: 'stone', stone,
    sides: [
      {
        holes: [door], deco: () => {
          B.doorIn(k, door, { stone: look.quoin, fill: stone, double: true });
          // Ett kors i relief på var sida om porten.
          for (const s of [-1, 1]) { k.box(w / 2 + s * 0.42, 0.42, 0.02, 0.05, 0.34, 0.03, look.quoin); k.box(w / 2 + s * 0.42, 0.6, 0.02, 0.17, 0.05, 0.03, look.quoin); }
        },
      },
      { holes: sideWins, deco: () => sideWins.forEach(lancet) }, {}, { holes: sideWins.slice(0, 2), deco: () => sideWins.slice(0, 2).forEach(lancet) },
    ],
  });
  // Strävpelare med avfasad topp.
  for (const s of [-1, 1]) for (const v of [-0.98, -0.34, 0.3, 0.94]) {
    if (s < 0 && v > 0) continue;
    for (let i = 0; i < 5; i++) k.box(x + s * (w / 2 + 0.07), y + i * 0.17, z + v, 0.16 - i * 0.008, 0.164, 0.15, k.tint(look.quoin, 0.1));
    k.box(x + s * (w / 2 + 0.05), y + 0.85, z + v, 0.14, 0.12, 0.15, look.quoin, { taper: 0.4 });
  }
  // Taket: nocken längs z. Gaveln får ett rosettfönster och ett kors.
  k.at(x, y + h, z, -Math.PI / 2, () => B.gableRoof(k, dd, w, 0.86, { color: t.roof, kind: 'tile', gable: { kind: 'stone', color: stone }, trim: look.quoin }));
  const front = z + dd / 2;
  k.during('roof', () => k.at(x, y + h + 0.26, front + 0.022, 0, () => {
    const n = 12;
    const p = (i: number, r: number, zz: number): V3 => [Math.sin((i / n) * 6.2832) * r, Math.cos((i / n) * 6.2832) * r, zz];
    for (let i = 0; i < n; i++) {
      k.poly([p(i, 0.14, 0.03), p(i, 0.2, 0.03), p(i + 1, 0.2, 0.03), p(i + 1, 0.14, 0.03)].reverse() as V3[], k.tint(look.quoin, 0.08));
      k.poly([p(i, 0.04, 0.01), p(i, 0.145, 0.01), p(i + 1, 0.145, 0.01), p(i + 1, 0.04, 0.01)].reverse() as V3[], [t.main, P.amber, P.red][i % 3]);
    }
    k.ball(0, 0, 0.015, 0.05, P.gold, 6);
  }));
  const cross = (cx: number, cy: number, cz: number, s: number) => k.during('roof', () => {
    k.box(cx, cy, cz, 0.04 * s, 0.3 * s, 0.04 * s, P.gold);
    k.box(cx, cy + 0.17 * s, cz, 0.18 * s, 0.045 * s, 0.04 * s, P.gold, { bottom: true });
  });
  cross(x, y + h + 0.92, front + 0.02, 0.9);
  // Absiden bakåt.
  k.at(x, y, z - dd / 2, 0, () => B.roundWall(k, 0.5, 0.5, 0.92, stone));
  k.at(x, y + 0.92, z - dd / 2, 0, () => B.coneRoof(k, 0.6, 0.5, { color: t.roof }));
  scaffolds.push([x, z, w + 0.1, dd, y + h]);
  // Klocktornet.
  const [tx, tz, tw] = [-0.72, 0.5, 0.66];
  const th = 1.72;
  const bell: Hole = { x: tw / 2, y: 1.18, w: 0.32, h: 0.42, arch: true };
  const slot: Hole = { x: tw / 2, y: 0.55, w: 0.13, h: 0.34, arch: true };
  const bellSide = { holes: [bell], deco: () => B.archStones(k, bell, stone, look.quoin, 0.06) };
  B.room(k, look, { x: tx, z: tz, y, w: tw, d: tw, h: th, wall: 'stone', stone, sides: [{ holes: [bell, slot], deco: () => { B.archStones(k, bell, stone, look.quoin, 0.06); lancet(slot); } }, bellSide, bellSide, bellSide] });
  k.box(tx, y + 1.02, tz, tw + 0.07, 0.06, tw + 0.07, look.quoin, { bottom: true });
  k.box(tx, y + 1.1, tz, tw - 0.12, 0.03, tw - 0.12, P.timberDark);
  k.at(tx, y + 1.2, tz, 0, () => k.lathe([[0.13, 0], [0.105, 0.04], [0.085, 0.14], [0.04, 0.2], [0, 0.21]], 9, P.gold));
  k.beam([tx - 0.26, y + 1.44, tz], [tx + 0.26, y + 1.44, tz], 0.05, 0.05, P.timber);
  k.box(tx, y + th - 0.12, tz, tw + 0.08, 0.06, tw + 0.08, look.quoin, { bottom: true });
  k.at(tx, y + th + 0.03, tz, 0, () => B.hipRoof(k, tw, tw, 0.86, { color: t.roof, kind: 'tile', over: 0.08 }));
  scaffolds.push([tx, tz, tw, tw, y + th]);
  // Örtagård med häck, bänk och några gravstenar.
  B.cabbages(k, 1.2, y, 0.62, 2, 4, 0.13);
  for (const zz of [-0.7, -0.3, 0.12]) B.bush(k, 1.24, y, zz, 0.13, zz === -0.3 ? P.white : undefined);
  B.bush(k, -1.2, y, 0.0, 0.14, P.red);
  k.during('prop', () => {
    k.box(1.05, y + 0.12, 1.12, 0.42, 0.04, 0.14, k.tint(P.stone), { bottom: true });
    for (const s of [-1, 1]) k.box(1.05 + s * 0.15, y, 1.12, 0.06, 0.12, 0.12, look.quoin);
    for (const [gx, gz] of [[-1.05, -0.5], [-0.78, -0.62], [-1.1, -0.92], [-0.76, -1.02]]) {
      k.box(gx, y - 0.03, gz, 0.15, 0.24, 0.05, k.tint(P.field, 0.12), { ry: (k.rnd() - 0.5) * 0.3, taper: 0.88 });
      k.box(gx, y - 0.02, gz + 0.16, 0.16, 0.035, 0.24, blend(P.earth, P.grass, 0.6), { taper: 0.8 });
    }
  });
}

/** Klocktornets spets (för reliksymbolen ovanför). */
export const MONASTERY_SPIRE: V3 = [-0.72, YARD + 1.72 + 0.03 + 0.06 + 0.86, 0.5];

/**
 * Akademi (4×4): stenhall med höga bågfönster och en valvgång framför, ett runt observatorium med ärgad kopparkupol
 * och kikare till höger, en biblioteksflygel till vänster och en gård med solur, böcker och en modell av himlen.
 */
function university({ k, t, look, scaffolds }: Draft): void {
  const y = YARD;
  const stone = look.a >= 2 ? look.stone : P.stone;
  const copper = new THREE.Color(0x6fa592);
  B.yard(k, 3.92, 3.92, true);
  // --- Hallen: nocken längs x, höga fönster ---
  const [hx, hz, hw, hd, hh] = [-0.4, -1.0, 2.7, 1.45, 1.55];
  const pane = blend(P.glass, P.amber, 0.45);
  const tall: Hole[] = [0.42, 0.88, 1.82, 2.28].map((v) => ({ x: v, y: 0.95, w: 0.2, h: 0.44, arch: true }));
  const back: Hole[] = [0.4, 1.02, 1.68, 2.3].map((v) => ({ x: v, y: 0.45, w: 0.22, h: 0.7, arch: true }));
  const gothic = (o: Hole) => B.windowIn(k, o, { pane, stone: look.quoin, fill: stone });
  const door: Hole = { x: hw / 2, y: 0.02, w: 0.48, h: 0.74, arch: true };
  const gable: Hole = { x: hd / 2, y: 0.5, w: 0.3, h: 0.7, arch: true };
  B.room(k, look, {
    x: hx, z: hz, y, w: hw, d: hd, h: hh, wall: 'stone', stone,
    sides: [
      { holes: [door, ...tall], deco: () => { B.doorIn(k, door, { stone: look.quoin, fill: stone, double: true }); tall.forEach(gothic); } },
      { holes: [gable], deco: () => gothic(gable) }, { holes: back, deco: () => back.forEach(gothic) }, { holes: [gable], deco: () => gothic(gable) },
    ],
  });
  k.box(hx, y + hh - 0.05, hz, hw + 0.1, 0.07, hd + 0.1, look.quoin, { bottom: true });
  k.at(hx, y + hh + 0.02, hz, 0, () => B.gableRoof(k, hw, hd, 0.86, { color: t.roof, kind: 'tile', over: 0.1, gable: { kind: 'stone', color: stone }, trim: look.quoin }));
  scaffolds.push([hx, hz, hw, hd, y + hh]);
  // --- Valvgången: pelare med bågar och ett lågt tak mot hallen ---
  const front = hz + hd / 2;
  const [cz, ch] = [front + 0.52, 0.72];
  const cols = 6;
  for (let i = 0; i < cols; i++) {
    const cx = hx - hw / 2 + 0.12 + (i * (hw - 0.24)) / (cols - 1);
    k.box(cx, y, cz, 0.16, 0.07, 0.16, k.tint(look.quoin, 0.05));
    k.at(cx, y + 0.07, cz, 0, () => k.lathe([[0.05, 0], [0.046, ch - 0.16], [0.075, ch - 0.09], [0.075, ch - 0.07]], 9, k.tint(stone, 0.05)));
    if (i === cols - 1) continue;
    const step = (hw - 0.24) / (cols - 1);
    // Valvbågen mellan två pelare.
    k.during('frame', () => {
      const n = 6;
      for (let j = 0; j < n; j++) {
        const [a0, a1] = [(j / n) * Math.PI, ((j + 1) / n) * Math.PI];
        const p = (a: number): V3 => [cx + step / 2 - Math.cos(a) * (step / 2 - 0.03), y + ch - 0.04 + Math.sin(a) * 0.15, cz];
        k.beam(p(a0), p(a1), 0.07, 0.13, k.tint(look.quoin, 0.06));
      }
    });
  }
  k.box(hx, y + ch + 0.13, cz, hw, 0.09, 0.15, k.tint(stone, 0.04), { bottom: true });
  k.at(hx, y, 0, 0, () => B.leanTo(k, hw, front, 0.94 + 0.32, cz + 0.1, ch + 0.24, { color: t.roof, kind: 'tile' }));
  k.at(0, 0, cz + 0.1, 0, () => { for (const s of [-1, 1]) B.banner(k, hx + s * 0.8, y + ch + 0.16, 0.22, 0.42, t, true); });
  // --- Observatoriet: runt torn, balustrad och kupol med springa och kikare ---
  const [ox, oz, or, oh] = [1.28, -0.35, 0.56, 1.95];
  k.at(ox, y, oz, 0, () => {
    k.lathe([[or + 0.1, -0.5], [or + 0.07, 0.03], [or + 0.02, 0.14]], 18, k.tint(look.quoin, 0.04));
    B.roundWall(k, or, or - 0.03, oh, stone, { row: 0.16, len: 0.24 });
    for (const [an, h] of [[0, 0.5], [0, 1.25], [1.2, 0.85], [-1.2, 1.25], [2.3, 1.25], [-2.3, 0.6]]) k.at(Math.sin(an) * (or - 0.012), h, Math.cos(an) * (or - 0.012), an, () => B.windowIn(k, { x: 0, y: 0, w: 0.17, h: 0.4, arch: true }, { pane, stone: look.quoin, fill: stone }));
    k.lathe([[or - 0.03, oh - 0.1], [or + 0.1, oh], [or + 0.1, oh + 0.07]], 18, k.tint(look.quoin, 0.04), { cap: mul(P.pave, 0.95) });
    for (let i = 0; i < 16; i++) { const an = (i / 16) * 6.2832; k.box(Math.sin(an) * (or + 0.05), oh + 0.07, Math.cos(an) * (or + 0.05), 0.045, 0.15, 0.045, k.tint(stone, 0.06), { ry: an }); }
    k.at(0, oh + 0.22, 0, 0, () => k.lathe([[or + 0.02, 0], [or + 0.09, 0.01], [or + 0.09, 0.045], [or + 0.02, 0.05]], 18, look.quoin));
    // Trumman och kupolen.
    k.during('roof', () => {
      k.at(0, oh + 0.07, 0, 0, () => k.lathe([[or - 0.12, 0], [or - 0.12, 0.26]], 16, k.tint(stone, 0.04)));
      const dome: [number, number][] = Array.from({ length: 7 }, (_, i) => { const a = (i / 6) * (Math.PI / 2); return [Math.cos(a) * (or - 0.09), 0.33 + Math.sin(a) * (or + 0.02)]; });
      k.at(0, oh, 0, 0, () => k.lathe(dome, 16, (i, r) => mul(copper, 0.9 + 0.12 * ((i + r) % 2))));
      // Springan med kikaren.
      const p = (a: number, r: number): V3 => [0, oh + 0.33 + Math.sin(a) * r, Math.cos(a) * r];
      for (let i = 0; i < 5; i++) k.beam(p(0.12 + i * 0.27, or - 0.06), p(0.12 + (i + 1) * 0.27, or - 0.06), 0.17, 0.02, P.dark, [1, 0, 0]);
      k.rod(p(0.75, 0.2), p(0.75, or + 0.38), 0.062, 9, P.gold, { r2: 0.085, cap: P.glass });
      k.rod(p(0.75, or + 0.3), p(0.75, or + 0.42), 0.095, 9, mul(P.gold, 0.8), { cap: P.glass });
      k.ball(0, oh + 0.33 + or + 0.05, 0, 0.055, P.gold, 7);
    });
  });
  scaffolds.push([ox, oz, or * 2, or * 2, y + oh]);
  // --- Biblioteksflygeln till vänster, med gaveln mot kameran ---
  const [bx, bz, bw, bd, bh] = [-1.32, 0.72, 0.92, 1.5, 0.98];
  const bwin: Hole = { x: bw / 2, y: 0.36, w: 0.36, h: 0.5, arch: true };
  const bside: Hole[] = [0.4, 1.1].map((v) => ({ x: v, y: 0.34, w: 0.22, h: 0.46, arch: true }));
  B.room(k, look, { x: bx, z: bz, y, w: bw, d: bd, h: bh, wall: 'stone', stone, sides: [{ holes: [bwin], deco: () => gothic(bwin) }, { holes: bside, deco: () => bside.forEach(gothic) }, {}, { holes: bside, deco: () => bside.forEach(gothic) }] });
  k.at(bx, y + bh, bz, -Math.PI / 2, () => B.gableRoof(k, bd, bw, 0.62, { color: t.roof, kind: 'tile', gable: { kind: 'stone', color: stone }, trim: look.quoin }));
  // En uppslagen bok i relief på gaveln.
  k.during('prop', () => k.at(bx, y + bh + 0.17, bz + bd / 2 + 0.03, 0, () => { for (const s of [-1, 1]) k.in(new THREE.Matrix4().makeRotationY(s * -0.35).setPosition(s * 0.075, 0, 0.01), () => k.box(0, 0, 0, 0.15, 0.19, 0.03, P.white, { bottom: true })); k.box(0, -0.01, 0.005, 0.03, 0.21, 0.03, t.main, { bottom: true }); }));
  scaffolds.push([bx, bz, bw, bd, y + bh]);
  B.flag(k, hx - hw / 2 + 0.12, y + hh + 0.88, hz, t, { pole: 0.72, w: 0.52, h: 0.3, gold: true });
  // --- Gården: himmelsglob, solur, läsbord med böcker och rullar, buskar ---
  k.during('prop', () => {
    k.at(0.5, y, 1.02, 0, () => {
      k.lathe([[0.3, 0], [0.3, 0.06], [0.2, 0.07], [0.2, 0.13], [0.09, 0.15], [0.075, 0.42], [0.13, 0.46], [0.13, 0.5]], 12, k.tint(look.quoin, 0.05), { cap: look.quoin });
      const c: V3 = [0, 0.78, 0];
      for (const [ax, az] of [[0, 0], [Math.PI / 2, 0], [Math.PI / 2 - 0.41, 0.3], [0, Math.PI / 2]]) k.in(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(ax, 0, az)).setPosition(...c), () => {
        const n = 18;
        for (let i = 0; i < n; i++) { const [p, q] = [(i / n) * 6.2832, ((i + 1) / n) * 6.2832]; k.beam([Math.cos(p) * 0.27, Math.sin(p) * 0.27, 0], [Math.cos(q) * 0.27, Math.sin(q) * 0.27, 0], 0.022, 0.034, P.gold); }
      });
      k.ball(...c, 0.085, t.main, 9);
      k.rod([c[0] - 0.1, c[1] - 0.3, 0], [c[0] + 0.1, c[1] + 0.3, 0], 0.01, 5, P.gold);
    });
    // Läsbord.
    k.at(-0.35, y, 1.3, 0.2, () => {
      for (const s of [-1, 1]) for (const q of [-1, 1]) k.box(s * 0.24, 0, q * 0.1, 0.04, 0.26, 0.04, P.timber);
      k.box(0, 0.26, 0, 0.62, 0.035, 0.32, k.tint(P.plank), { bottom: true });
      for (const [px, pz, c, h] of [[-0.2, 0.02, t.main, 0.05], [-0.19, 0.03, P.red, 0.1], [-0.21, 0.01, P.gold, 0.14]] as const) k.box(px, 0.25 + h, pz, 0.15, 0.04, 0.19, c, { bottom: true, ry: h * 3 });
      for (const s of [-1, 1]) k.box(0.06 + s * 0.055, 0.3, 0, 0.11, 0.02, 0.16, P.white, { ry: 0 });
      k.rod([0.22, 0.32, -0.08], [0.24, 0.32, 0.1], 0.022, 7, P.sack);
      k.rod([0.27, 0.32, -0.1], [0.18, 0.32, 0.06], 0.02, 7, P.white);
      k.box(0, 0.11, 0.3, 0.5, 0.03, 0.12, k.tint(P.plank), { bottom: true });
      for (const s of [-1, 1]) k.box(s * 0.2, 0, 0.3, 0.035, 0.11, 0.1, P.timber);
    });
    // Solur på en låg sten.
    k.at(1.55, y, 0.95, 0, () => { k.lathe([[0.13, 0], [0.1, 0.24], [0.15, 0.28], [0.15, 0.31]], 10, k.tint(stone, 0.05), { cap: P.white }); k.beam([0, 0.31, -0.08], [0, 0.42, 0.06], 0.012, 0.03, P.gold, [1, 0, 0]); });
  });
  for (const [px, pz, c] of [[-0.62, 1.72, undefined], [0.02, 1.75, P.red], [1.05, 1.68, P.white], [1.72, 1.55, undefined], [1.75, 0.45, P.red]] as const) B.bush(k, px, y, pz, 0.13, c);
}
