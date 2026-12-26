// De militära byggnaderna: kasern, skyttebana, stall, belägringsverkstad, torn och borg.
// Framsidan vetter mot kameran (+z). Alla mått i rutor, mitten av byggnaden i origo.

import * as THREE from 'three';
import type { BuildingKind } from '../../sim/defs';
import { standingHorse } from '../figures/horse';
import { standingMachine } from '../figures/machines';
import { TEAM_COLORS } from '../palette';
import type { Draft } from './index';
import type { Mason, V3 } from './mason';
import * as B from './parts';
import { P, YARD, blend, mul, type Hole, type Look, type Team } from './parts';

export function drawMilitary(kind: BuildingKind, d: Draft): boolean {
  switch (kind) {
    case 'barracks': barracks(d); return true;
    case 'archery': archery(d); return true;
    case 'stable': stable(d); return true;
    case 'siegeWorkshop': siegeWorkshop(d); return true;
    case 'tower': tower(d); return true;
    case 'bombardTower': cannonTower(d); return true;
    case 'castle': castle(d); return true;
    default: return false;
  }
}

/** Ring (eller skiva när r0 = 0) i planet x–y, vänd mot +z. */
function ring(k: Mason, r0: number, r1: number, z: number, color: THREE.Color, n = 14): void {
  k.piece(() => {
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i / n) * 6.2832, ((i + 1) / n) * 6.2832];
      const p = (t: number, r: number): V3 => [Math.cos(t) * r, Math.sin(t) * r, z];
      if (r0 > 0) k.poly([p(a, r0), p(a, r1), p(b, r1), p(b, r0)], color);
      else k.poly([[0, 0, z], p(a, r1), p(b, r1)], color);
    }
  });
}

/** Halmdocka på en stolpe, med ett band i lagfärg och en sköld (ingen hjälm: den ska inte se ut som en soldat). */
function dummy(k: Mason, t: Team, x: number, z: number, ry: number): void {
  k.at(x, YARD, z, ry, () => {
    k.rod([0, -0.05, 0], [0, 0.72, 0], 0.028, 6, P.timber);
    k.beam([-0.23, 0.5, 0], [0.23, 0.5, 0], 0.04, 0.04, P.timber);
    for (const s of [-1, 1]) k.beam([s * 0.13, 0, 0], [0, 0.18, 0], 0.03, 0.03, P.timber);
    k.lathe([[0.06, 0.2], [0.105, 0.28], [0.12, 0.42], [0.1, 0.54], [0.045, 0.58]], 9, (i) => (i === 1 ? t.main : k.tint(P.hay, 0.12)), { cap: P.hay });
    k.lathe([[0.112, 0.34], [0.122, 0.37]], 9, P.rope);
    k.ball(0, 0.66, 0, [0.075, 0.085, 0.075], P.hay, 8);
    k.lathe([[0.05, 0.575], [0.052, 0.6]], 7, P.rope);
    for (let i = 0; i < 6; i++) k.beam([(k.rnd() - 0.5) * 0.06, 0.72, (k.rnd() - 0.5) * 0.06], [(k.rnd() - 0.5) * 0.18, 0.79, (k.rnd() - 0.5) * 0.18], 0.014, 0.014, P.straw);
    for (const s of [-1, 1]) k.rod([s * 0.1, 0.5, 0], [s * 0.21, 0.5, 0], 0.042, 6, P.hay);
    B.roundShieldAt(k, -0.2, 0.46, 0.06, [0, -0.2, 0], t, 0.36);
    k.beam([0.21, 0.36, 0.05], [0.25, 0.74, 0.09], 0.03, 0.02, P.plankPale);
  });
}

/** Kasern: långhus med sköldar på fasaden, vakttorn med flagga och en inhägnad övningsgård med halmdockor. */
function barracks({ k, t, look, scaffolds }: Draft): void {
  const a = look.a;
  const y = YARD;
  B.yard(k, 2.92, 2.92, a >= 2);
  const [w, dd, x, z] = [2.5, 0.98, 0.05, -0.8];
  const h = 0.94;
  const door: Hole = { x: w / 2 + 0.1, y: 0.02, w: 0.5, h: 0.68, arch: a >= 2 };
  const wins: Hole[] = [0.62, w - 0.42].map((v) => ({ x: v, y: 0.4, w: 0.2, h: 0.28, arch: a >= 2 }));
  B.room(k, look, {
    x, z, y, w, d: dd, h,
    sides: [
      {
        holes: [door, ...wins], posts: [0.4, 0.86, w / 2 - 0.24, w / 2 + 0.44, w - 0.64], braces: [[0.06, 0.36], [w - 0.06, w - 0.3]],
        deco: () => {
          B.doorIn(k, door, { stone: a >= 2 ? look.quoin : undefined, fill: look.stone, double: true });
          wins.forEach((o) => B.windowIn(k, o, { stone: a >= 2 ? look.quoin : undefined, fill: look.stone }));
          k.during('prop', () => {
            for (const sx of [0.9, w / 2 + 0.6, w - 0.12]) {
              for (const q of [-1, 1]) k.in(new THREE.Matrix4().makeRotationZ(q * 0.7).setPosition(sx, 0.58, 0.045), () => k.beam([0, -0.22, 0], [0, 0.26, 0], 0.022, 0.012, P.steel));
              B.heaterAt(k, sx, 0.58, 0.07, [0, 0, 0], t, 0.42);
            }
          });
        },
      },
      { posts: [0.32, 0.66] }, { posts: [0.6, 1.2, 1.8] }, { posts: [0.32, 0.66] },
    ],
  });
  k.at(x, y + h, z, 0, () => B.gableRoof(k, w, dd, 0.66, { color: t.roof, kind: look.roof, gable: a >= 1 ? { kind: a >= 2 ? 'stone' : 'plaster', color: a >= 2 ? look.stone : P.plaster } : { kind: 'planks', color: P.plank } }));
  B.chimney(k, x + 0.72, y + h + 0.12, z - 0.2, 0.22, 0.6, a >= 2 ? look.stone : P.field, 1);
  scaffolds.push([x, z, w, dd, y + h]);

  // Vakttornet framme till vänster.
  const [tx, tz, tw] = [-1.05, 0.55, 0.62];
  if (a < 2) {
    const [h1, h2, h3] = [0.62, 1.22, 1.78];
    B.room(k, look, { x: tx, z: tz, y, w: tw, d: tw, h: h1, wall: 'planks', sides: [{ holes: [{ x: tw / 2, y: 0.02, w: 0.28, h: 0.54 }], deco: () => B.doorIn(k, { x: tw / 2, y: 0.02, w: 0.28, h: 0.54 }, { step: false }) }] });
    const c = tw / 2 - 0.03;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.beam([tx + sx * c, y + h1 - 0.05, tz + sz * c], [tx + sx * c, y + h3, tz + sz * c], 0.075, 0.075, k.tint(P.timber));
    for (const [px, pz, qx, qz] of [[-c, c, c, c], [c, c, c, -c], [c, -c, -c, -c], [-c, -c, -c, c]]) {
      k.beam([tx + px, y + h1, tz + pz], [tx + qx, y + h2 - 0.03, tz + qz], 0.045, 0.045, P.timber, [0, 1, 0]);
      k.beam([tx + qx, y + h1, tz + qz], [tx + px, y + h2 - 0.03, tz + pz], 0.045, 0.045, P.timber, [0, 1, 0]);
    }
    k.box(tx, y + h2 - 0.02, tz, tw + 0.14, 0.05, tw + 0.14, P.plank, { bottom: true });
    for (const [ry, ox, oz] of [[0, 0, 1], [Math.PI / 2, 1, 0], [Math.PI, 0, -1], [-Math.PI / 2, -1, 0]]) {
      const r = tw / 2 + 0.04;
      k.at(tx + ox * r - Math.cos(ry) * r, y + h2 + 0.03, tz + oz * r + Math.sin(ry) * r, ry, () => B.plankWall(k, 2 * r, 0.24, P.plank, [], { board: 0.1 }));
    }
    k.at(tx, y + h3, tz, 0, () => B.hipRoof(k, tw, tw, 0.46, { color: t.roof, over: 0.12, row: 0.14 }));
    B.flag(k, tx, y + h3 + 0.5, tz, t, { pole: 0.72, w: 0.48, h: 0.27 });
    scaffolds.push([tx, tz, tw, tw, y + h2]);
  } else {
    const h1 = 1.88; // tinnarna slutar där trätornets tak gör det
    const dr: Hole = { x: tw / 2, y: 0.02, w: 0.28, h: 0.54, arch: true };
    const side = { deco: () => B.slit(k, tw / 2, 1.0, 0.26) };
    B.room(k, look, { x: tx, z: tz, y, w: tw, d: tw, h: h1, sides: [{ holes: [dr], deco: () => { B.doorIn(k, dr, { stone: look.quoin, fill: look.stone, step: false }); B.slit(k, tw / 2, 0.98, 0.26); } }, side, side, side] });
    parapet(k, look, tx, y + h1, tz, tw, 0.07, 3);
    B.flag(k, tx, y + h1 + 0.05, tz, t, { pole: 0.98, w: 0.52, h: 0.3, gold: true });
    scaffolds.push([tx, tz, tw, tw, y + h1]);
  }

  // Övningsgården.
  B.fence(k, -0.62, 1.34, 1.36, 1.34, y);
  B.fence(k, 1.36, 1.34, 1.36, -0.12, y);
  dummy(k, t, 0.12, 0.72, 0.25);
  dummy(k, t, 0.86, 0.92, -0.3);
  weaponRack(k, t, 1.02, y, 0.02, -0.1, 0.62);
  k.during('prop', () => {
    B.barrel(k, -0.42, y, 0.05, 0.1, 0.24);
    B.spearAt(k, -0.45, y + 0.05, 0.05, [0.12, 0, 0.1], t);
    B.spearAt(k, -0.4, y + 0.05, 0.04, [-0.1, 0.4, -0.12], t);
    k.box(0.5, y + 0.12, -0.12, 0.42, 0.035, 0.13, P.plankPale, { bottom: true });
    for (const s of [-1, 1]) k.box(0.5 + s * 0.16, y, -0.12, 0.05, 0.12, 0.11, P.timber);
    // Ett svärd som någon har lämnat i sanden.
    B.swordAt(k, 0.5, y + 0.36, 1.08, [Math.PI + 0.25, 0.6, 0.1]);
  });
}

/** Vapenställ: två stolpar och slåar med svärd, spjut och en sköld. */
function weaponRack(k: Mason, t: Team, x: number, y: number, z: number, ry: number, w: number): void {
  k.during('prop', () => k.at(x, y, z, ry, () => {
    for (const s of [-1, 1]) {
      k.beam([(s * w) / 2, 0, 0], [(s * w) / 2, 0.5, 0], 0.045, 0.045, P.timber);
      k.beam([(s * w) / 2, 0, 0.12], [(s * w) / 2, 0.28, 0], 0.03, 0.03, P.timber);
    }
    for (const h of [0.16, 0.45]) k.beam([-w / 2 - 0.04, h, 0], [w / 2 + 0.04, h, 0], 0.035, 0.035, P.timber);
    for (let i = 0; i < 3; i++) B.swordAt(k, -w * 0.36 + i * 0.11, 0.4, 0.04, [Math.PI + 0.06, Math.PI / 2, 0]);
    B.spearAt(k, w * 0.12, 0, 0.06, [-0.07, 0, 0.02], t);
    B.spearAt(k, w * 0.22, 0, 0.06, [-0.07, 0, -0.03], t);
    B.heaterAt(k, w * 0.36, 0.2, 0.07, [-0.12, 0, 0], t, 0.4);
  }));
}

/** Utkragat krön på en fyrkantig mur: bärstenar, golv, bröstning och tinnar. */
function parapet(k: Mason, look: Look, x: number, y: number, z: number, w: number, out: number, n: number, d = w): void {
  const [W, D] = [w + 2 * out, d + 2 * out];
  k.during('wall', () => {
    for (const [ax, az, ry, L] of [[x - w / 2, z + d / 2, 0, w], [x + w / 2, z + d / 2, Math.PI / 2, d], [x + w / 2, z - d / 2, Math.PI, w], [x - w / 2, z - d / 2, -Math.PI / 2, d]] as const) {
      k.at(ax, y - 0.12, az, ry, () => B.corbels(k, L, 0, look.quoin, 0.17, out));
    }
    k.box(x, y - 0.02, z, W, 0.07, D, k.tint(look.quoin, 0.05), { bottom: true, top: mul(P.pave, 0.95) });
    const t = 0.1;
    for (const s of [-1, 1]) {
      k.box(x, y + 0.05, z + s * (D / 2 - t / 2), W, 0.1, t, k.tint(look.stone, 0.06));
      k.box(x + s * (W / 2 - t / 2), y + 0.05, z, t, 0.1, D - 2 * t, k.tint(look.stone, 0.06));
      B.crenels(k, x - W / 2, z + s * (D / 2 - t / 2), x + W / 2, z + s * (D / 2 - t / 2), y + 0.15, look.stone, look.quoin, { n, w: 0.15, h: 0.13, d: t });
      const m = Math.max(3, Math.round((n * D) / W));
      B.crenels(k, x + s * (W / 2 - t / 2), z - D / 2, x + s * (W / 2 - t / 2), z + D / 2, y + 0.15, look.stone, look.quoin, { n: m, w: 0.15, h: 0.13, d: t, ends: false });
    }
  });
}

/** Skottavla: halmskiva med målade ringar på en trefot, några pilar sitter i. */
function target(k: Mason, t: Team, x: number, z: number, ry: number, arrows: number): void {
  k.during('prop', () => k.at(x, YARD, z, ry, () => {
    for (const s of [-1, 1]) k.beam([s * 0.24, -0.03, 0.08], [s * 0.05, 0.86, -0.05], 0.04, 0.04, P.timber);
    k.beam([0, -0.03, -0.3], [0, 0.84, -0.06], 0.04, 0.04, P.timber);
    k.beam([-0.22, 0.17, 0.07], [0.22, 0.17, 0.07], 0.035, 0.035, P.timber);
    k.in(new THREE.Matrix4().makeRotationX(-0.16).setPosition(0, 0.5, 0.07), () => {
      k.in(new THREE.Matrix4().makeRotationX(Math.PI / 2), () => k.lathe([[0.3, -0.05], [0.31, 0], [0.3, 0.05]], 16, (_, i) => k.tint(P.hay, i % 2 ? 0.05 : 0.12), { cap: P.hay, bottom: true }));
      [[0.27, P.white], [0.215, t.main], [0.155, P.white], [0.1, P.red], [0.045, P.gold]].forEach(([r, c], i, all) => ring(k, (all[i + 1]?.[0] as number) ?? 0, r as number, 0.053 + i * 0.001, c as THREE.Color));
      for (let i = 0; i < arrows; i++) {
        const [ax, ay] = [(k.rnd() - 0.5) * 0.3, (k.rnd() - 0.5) * 0.3];
        const q: V3 = [ax + (k.rnd() - 0.5) * 0.05, ay + 0.05, 0.3];
        k.rod([ax, ay, 0.04], q, 0.009, 4, P.plankPale);
        k.box(q[0], q[1] - 0.02, q[2] - 0.03, 0.045, 0.04, 0.06, i % 2 ? P.white : t.main);
      }
    });
  }));
}

/** Skyttebana: öppen skyttehall med snedtak i lagfärg, repade skjutbanor och tre stora tavlor framför en halmvall. */
function archery({ k, t, look, scaffolds }: Draft): void {
  const a = look.a;
  const y = YARD;
  B.yard(k, 2.92, 2.92, false, blend(P.earth, P.grass, 0.45));
  // --- Hallen längs vänsterkanten: vägg i epokens stil bakåt och åt vänster, öppen mot banorna ---
  const [xl, xr, zb, zf] = [-1.36, -0.5, -1.28, 0.86];
  const L = zf - zb;
  const [hb, hf] = [1.22, 0.92];
  const wall = (len: number, h: number) => {
    if (a >= 2) { B.stoneWall(k, len, h, look.stone); B.quoins(k, len, h, look.quoin); }
    else if (a === 1) { B.plasterWall(k, len, h); B.frameTimbers(k, len, h, [len / 3, (2 * len) / 3], [[0.06, len / 3 - 0.05]]); }
    else B.logWall(k, len, h, P.log);
  };
  k.at(xl, y, zb, -Math.PI / 2, () => { wall(L, hb); });
  k.at(xl, y, zb, -Math.PI / 2, () => B.footing(k, L, 0.13, look.foot));
  // Insidan av väggen: brädfodring där bågarna hänger.
  k.at(xl + 0.02, y, zf, Math.PI / 2, () => {
    B.planks(k, L, hb, mul(P.plank, 0.85), [], { lying: true, board: 0.15 });
    k.during('prop', () => {
      for (const v of [0.45, 0.8, 1.15, 1.5]) bow(k, v, 0.62, 0.06);
      k.beam([0.25, 0.86, 0.05], [L - 0.25, 0.86, 0.05], 0.04, 0.05, P.timber);
    });
  });
  k.at(xr, y, zb, Math.PI, () => { wall(xr - xl, hb - 0.22); });
  k.at(xl, y, zb + 0.1, 0, () => B.planks(k, xr - xl, hf, mul(P.plank, 0.85), [], { board: 0.12 }));
  for (const v of [0, 1, 2]) {
    const pz = zb + 0.08 + ((L - 0.16) * v) / 2;
    k.beam([xr, y - 0.05, pz], [xr, y + hf, pz], 0.08, 0.08, k.tint(P.timber));
    k.box(xr, y - 0.04, pz, 0.16, 0.1, 0.16, k.tint(look.foot));
    if (v < 2) k.beam([xr, y + hf - 0.25, pz], [xr, y + hf - 0.03, pz + 0.18], 0.045, 0.045, P.timber);
    if (v > 0) k.beam([xr, y + hf - 0.25, pz], [xr, y + hf - 0.03, pz - 0.18], 0.045, 0.045, P.timber);
    k.beam([xl, y + hb, pz], [xr, y + hf, pz], 0.06, 0.06, P.timber);
  }
  k.beam([xr, y + hf - 0.02, zb], [xr, y + hf - 0.02, zf], 0.08, 0.08, P.timber);
  k.at(0, 0, (zb + zf) / 2, Math.PI / 2, () => B.leanTo(k, L + 0.2, xl - 0.12, y + hb + 0.1, xr + 0.16, y + hf + 0.03, { color: t.roof, kind: look.roof }));
  B.flag(k, xl + 0.06, y + hb - 0.05, zf + 0.02, t, { pole: 0.95, w: 0.5, h: 0.29, gold: a >= 2 });
  scaffolds.push([(xl + xr) / 2, (zb + zf) / 2, xr - xl, L, y + hb]);

  // --- Kulfånget: en låg jordvall med halmbalar bakom tavlorna ---
  k.during('base', () => {
    for (let i = 0; i < 7; i++) k.rock(-0.24 + i * 0.27, y - 0.06, -1.28 + (i % 2) * 0.05, 0.2, blend(P.earth, P.grass, 0.6));
  });
  k.during('prop', () => {
    for (let i = 0; i < 4; i++) B.hayBale(k, -0.1 + i * 0.42, y + 0.02, -1.2, (k.rnd() - 0.5) * 0.12, 0.4, 0.24, 0.24);
    for (let i = 0; i < 3; i++) B.hayBale(k, 0.12 + i * 0.42, y + 0.26, -1.21, (k.rnd() - 0.5) * 0.12, 0.4, 0.22, 0.22);
  });
  const lanes = [-0.06, 0.52, 1.1];
  target(k, t, lanes[0], -0.72, 0.05, 4);
  target(k, t, lanes[1], -0.8, 0, 5);
  target(k, t, lanes[2], -0.7, -0.06, 3);
  // --- Banorna: rep mellan låga pinnar och en skjutlinje av plank ---
  k.during('prop', () => {
    for (const x of [-0.35, 0.23, 0.81, 1.36]) {
      const zs = [-0.35, 0.3, 0.95];
      zs.forEach((z, i) => {
        k.rod([x, y - 0.05, z], [x, y + 0.2, z], 0.02, 5, P.timber);
        k.ball(x, y + 0.21, z, 0.027, t.main, 5);
        if (i) for (let j = 0; j < 4; j++) {
          const f = (u: number): V3 => [x, y + 0.18 - Math.sin(u * Math.PI) * 0.06, zs[i - 1] + (z - zs[i - 1]) * u];
          k.beam(f(j / 4), f((j + 1) / 4), 0.014, 0.014, P.rope);
        }
      });
    }
    k.box(0.5, y - 0.01, 1.05, 1.72, 0.03, 0.09, P.white);
    // Pilkoger, bänk, en båge mot ett ställ och pilar i marken.
    B.barrel(k, -0.32, y, 1.22, 0.1, 0.24, P.dark);
    for (let i = 0; i < 9; i++) {
      const [ax, az] = [-0.32 + (k.rnd() - 0.5) * 0.12, 1.22 + (k.rnd() - 0.5) * 0.12];
      k.rod([ax, y + 0.15, az], [ax + (ax + 0.32) * 0.5, y + 0.43, az + (az - 1.22) * 0.5], 0.008, 4, P.plankPale);
      k.box(ax + (ax + 0.32) * 0.5, y + 0.37, az + (az - 1.22) * 0.5, 0.035, 0.07, 0.035, i % 3 ? P.white : t.main);
    }
    k.box(-0.95, y + 0.14, 1.14, 0.62, 0.035, 0.16, P.plankPale, { bottom: true });
    for (const s of [-1, 1]) k.box(-0.95 + s * 0.24, y, 1.14, 0.05, 0.14, 0.14, P.timber);
    k.at(-0.95, y + 0.19, 1.16, 0, () => k.in(new THREE.Matrix4().makeRotationX(-Math.PI / 2 + 0.05), () => bow(k, 0, 0.0, 0.0, Math.PI / 2)));
    for (const [ax, az] of [[0.2, 1.24], [0.27, 1.28], [0.78, 1.22], [0.86, 1.27]]) {
      k.rod([ax, y - 0.02, az], [ax + 0.02, y + 0.26, az + 0.03], 0.008, 4, P.plankPale);
      k.box(ax + 0.02, y + 0.21, az + 0.03, 0.035, 0.06, 0.035, t.main);
    }
  });
  B.bush(k, 1.3, y, 1.28, 0.12);
}

/** Pilbåge i väggens plan: böjd stav och sträng, mitten i (x, y, z). */
function bow(k: Mason, x: number, y: number, z: number, rot = 0): void {
  k.piece(() => k.in(new THREE.Matrix4().makeRotationZ(rot).setPosition(x, y, z), () => {
    const n = 6;
    const p = (i: number): V3 => { const u = (i / n) * 2 - 1; return [0.09 * (1 - u * u) - 0.02, u * 0.27, 0]; };
    for (let i = 0; i < n; i++) k.beam(p(i), p(i + 1), 0.02, 0.018, i === 2 || i === 3 ? P.timberDark : P.plankPale);
    k.beam(p(0), p(n), 0.007, 0.007, P.white);
  }));
}

/** Brutet tak med nocken längs x: knäet på halvbredden knee × d/2 och höjden h1, nocken på h. */
function gambrelRoof(k: Mason, w: number, d: number, h1: number, h: number, knee: number, o: B.RoofOpts & { end?: number }): void {
  const { end = 0.12 } = o;
  const L = w / 2 + end;
  const [e, m] = [d / 2 + 0.08, (d / 2) * knee];
  k.at(0, 0.05, 0, 0, () => {
    k.during('frame', () => {
      const n = Math.round(w / 0.45);
      for (let i = 0; i <= n; i++) {
        const x = -w / 2 + (w * i) / n;
        for (const s of [-1, 1]) {
          k.beam([x, -0.1, s * (d / 2 - 0.02)], [x, h1 - 0.06, s * (m - 0.03)], 0.05, 0.05, k.tint(P.plank, 0.1), [0, 1, 0]);
          k.beam([x, h1 - 0.07, s * (m - 0.02)], [x, h - 0.1, 0], 0.05, 0.05, k.tint(P.plank, 0.1), [0, 1, 0]);
        }
      }
      k.beam([-L + 0.02, h - 0.1, 0], [L + 0.18, h - 0.1, 0], 0.06, 0.06, P.timber, [0, 1, 0]);
    });
    k.during('roof', () => {
      const y0 = -0.08;
      for (const s of [1, -1]) k.at(0, 0, 0, s > 0 ? 0 : Math.PI, () => {
        B.slope(k, [-L, y0, e], [L, y0, e], [L, h1, m], [-L, h1, m], o);
        B.slope(k, [-L, h1 - 0.02, m + 0.05], [L, h1 - 0.02, m + 0.05], [L, h, 0], [-L, h, 0], o);
        for (const q of [-1, 1]) {
          k.beam([q * L, y0 - 0.01, e], [q * L, h1 + 0.01, m], 0.03, 0.1, P.timber, [0, 1, 0]);
          k.beam([q * L, h1, m], [q * L, h + 0.01, 0], 0.03, 0.1, P.timber, [0, 1, 0]);
        }
      });
      B.ridge(k, [-L - 0.02, h + 0.015, 0], [L + 0.02, h + 0.015, 0], mul(o.color, 0.86));
    });
  });
}

/** Stall: lada med brutet tak i lagfärg, dubbeldörrar med kryss, höloft med talja, och en hage med häst. */
function stable({ k, t, look, extras, owner, scaffolds }: Draft): void {
  const a = look.a;
  const y = YARD;
  B.yard(k, 2.92, 2.92);
  const [w, dd, x, z] = [1.56, 1.75, -0.6, -0.42];
  const h = 0.82;
  const door: Hole = { x: w / 2, y: 0.02, w: 0.74, h: 0.68 };
  const sideWin: Hole = { x: 0.5, y: 0.36, w: 0.22, h: 0.24 };
  const half: Hole = { x: 1.25, y: 0.02, w: 0.36, h: 0.6 };
  const side = { holes: [sideWin, half], posts: [0.28, 0.75, 1.02, 1.48], deco: () => { B.windowIn(k, sideWin, { shutters: t.main, stone: a >= 2 ? look.quoin : undefined }); B.doorIn(k, half, { stone: a >= 2 ? look.quoin : undefined, step: false }); } };
  B.room(k, look, {
    x, z, y, w, d: dd, h, wall: a === 0 ? 'planks' : undefined,
    sides: [{ holes: [door], posts: [0.2, w - 0.2], deco: () => B.doorIn(k, door, { double: true, cross: true, stone: a >= 2 ? look.quoin : undefined, step: false }) }, side, { posts: [0.5, 1.0] }, { posts: [0.6, 1.15] }],
  });
  const [h1, hr, knee] = [0.44, 0.74, 0.64];
  k.at(x, y + h, z, -Math.PI / 2, () => gambrelRoof(k, dd, w, h1, hr, knee, { color: t.roof, kind: look.roof }));
  // Gavlarna av stående plank och en lucka till höloftet mot kameran.
  for (const s of [0, 1]) k.at(x, y + h, z + (s ? -dd / 2 : dd / 2), s ? Math.PI : 0, () => k.during('frame', () => {
    const topAt = (px: number) => { const u = Math.abs(px) / (w / 2); return u > knee ? ((1 - u) / (1 - knee)) * h1 : h1 + (1 - u / knee) * (hr - h1); };
    const n = 12;
    k.poly([[-w / 2, 0, 0], [w / 2, 0, 0], [(w / 2) * knee, h1, 0], [0, hr, 0], [(-w / 2) * knee, h1, 0]], mul(P.plank, 0.42));
    for (let i = 0; i < n; i++) {
      const [p, q] = [-w / 2 + (w * i) / n + 0.006, -w / 2 + (w * (i + 1)) / n - 0.006];
      k.poly([[p, -0.02, 0.014], [q, -0.02, 0.014], [q, Math.max(0.01, topAt(q)), 0.014], [p, Math.max(0.01, topAt(p)), 0.014]], k.tint(P.plank, 0.15));
    }
    B.timber(k, -w / 2, 0.02, w / 2, 0.02, 0.07);
    if (s) return;
    k.box(0, 0.12, 0.012, 0.4, 0.36, 0.03, P.timber);
    k.box(0, 0.14, 0.02, 0.31, 0.3, 0.03, P.dark);
    k.during('prop', () => {
      for (const q of [-1, 1]) k.at(q * 0.2, 0.13, 0.04, q * -0.5, () => { for (let i = 0; i < 2; i++) k.box(q * (0.045 + i * 0.075), 0, 0, 0.07, 0.31, 0.02, k.tint(t.main, 0.08)); });
      k.ball(0, 0.16, 0.05, [0.14, 0.09, 0.07], P.hay, 7);
      for (let i = 0; i < 8; i++) k.beam([(k.rnd() - 0.5) * 0.24, 0.2, 0.06], [(k.rnd() - 0.5) * 0.28, 0.1, 0.13], 0.014, 0.01, k.tint(P.straw));
      // Talja i nockbommen.
      k.rod([0, hr - 0.1, 0.24], [0, 0.42, 0.24], 0.009, 4, P.rope);
      k.ball(0, 0.4, 0.24, 0.03, P.iron, 5);
    });
  }));
  scaffolds.push([x, z, w, dd, y + h]);
  B.flag(k, x, y + h + hr + 0.05, z - 0.5, t, { pole: 0.68, w: 0.48, h: 0.28, gold: a >= 2 });
  // --- Hagen ---
  B.fence(k, 0.36, -1.32, 1.36, -1.32, y);
  B.fence(k, 1.36, -1.32, 1.36, 1.32, y);
  B.fence(k, 1.36, 1.32, 0.34, 1.32, y);
  B.fence(k, 0.34, 1.32, 0.34, 0.78, y, { step: 0.5 });
  extras.push({ make: () => standingHorse(TEAM_COLORS[owner]), at: [0.88, y, 0.2], ry: -Math.PI / 2 - 0.35, scale: 1.0 });
  k.during('prop', () => {
    // Vattenho av plank med järnband.
    k.at(0.9, y, -1.02, 0.05, () => {
      for (const s of [-1, 1]) { k.box(0, 0.04, s * 0.1, 0.56, 0.15, 0.025, k.tint(P.plank)); k.box(s * 0.28, 0.04, 0, 0.025, 0.15, 0.2, P.timber); k.box(s * 0.2, 0, 0, 0.06, 0.05, 0.24, P.timber); }
      k.box(0, 0.05, 0, 0.54, 0.1, 0.19, P.water);
    });
    B.hayStack(k, 1.12, y, -0.5, 0.17, 0.24);
    B.hayBale(k, 0.02, y, 1.02, 0.2);
    B.hayBale(k, -0.22, y, 1.2, -0.1);
    B.hayBale(k, -0.08, y + 0.2, 1.1, 0.5);
    // Högaffel mot balarna, hink och hästskor över dörren.
    k.at(0.2, y, 1.18, 0, () => { k.beam([0, 0, 0.1], [-0.1, 0.62, -0.06], 0.022, 0.022, P.plankPale); for (const s of [-1, 0, 1]) k.beam([-0.1 + s * 0.04, 0.6, -0.06], [-0.115 + s * 0.045, 0.76, -0.09], 0.012, 0.012, P.steel); });
    k.at(-1.18, y, 0.78, 0, () => k.lathe([[0.07, 0], [0.09, 0.14]], 8, P.plank, { cap: P.water }));
    // Sadel och täcke på staketet.
    k.at(1.36, y + 0.27, 0.72, Math.PI / 2, () => {
      k.box(0, -0.14, 0.035, 0.34, 0.17, 0.016, t.main);
      k.box(0, -0.14, -0.035, 0.34, 0.17, 0.016, t.main);
      k.box(0, 0.02, 0, 0.34, 0.016, 0.09, t.main);
      k.ball(0, 0.045, 0, [0.13, 0.045, 0.07], new THREE.Color(0x6a4527), 8);
      k.box(-0.12, 0.05, 0, 0.03, 0.07, 0.1, new THREE.Color(0x4e321c));
    });
    // Halmstrån på marken i hagen.
    for (let i = 0; i < 22; i++) k.box(0.48 + k.rnd() * 0.78, y + 0.006, -1.15 + k.rnd() * 2.3, 0.12, 0.008, 0.014, k.tint(P.straw, 0.12), { ry: k.rnd() * 3 });
  });
  B.bush(k, -1.28, y, 1.18, 0.12);
}

/**
 * Belägringsverkstad (4×4): hög öppen timmerhall med en halvfärdig katapult, trampkran till höger och
 * en färdig ballista, stockar, stenkulor, sågade plankor och ett reservhjul framför.
 */
function siegeWorkshop({ k, t, look, extras, owner, scaffolds }: Draft): void {
  const a = look.a;
  const y = YARD;
  B.yard(k, 3.92, 3.92, a >= 2);
  const [hx, hz, w, dd] = [-0.55, -0.82, 2.5, 1.6];
  const h = 1.36;
  const [xl, xr, zb, zf] = [hx - w / 2, hx + w / 2, hz - dd / 2, hz + dd / 2];
  // Låg mur i epokens sten runt tre sidor, plank ovanför mot norr.
  const low = a >= 2 ? 0.55 : 0.3;
  for (const [ax, az, ry, L] of [[xr, zb, Math.PI, w], [xl, zb, -Math.PI / 2, dd], [xr, zf, Math.PI / 2, dd]] as const) {
    k.at(ax, y, az, ry, () => { B.stoneWall(k, L, low, a >= 2 ? look.stone : P.field); B.footing(k, L, 0.12, look.foot); });
    k.at(ax, y, az, ry, () => k.box(L / 2, low, -0.05, L + 0.02, 0.05, 0.16, k.tint(look.quoin, 0.06)));
  }
  k.at(xl, y + 0.02, zb + 0.06, 0, () => B.stones(k, w, low, { color: a >= 2 ? look.stone : P.field }));
  k.at(xr, y + low + 0.05, zb, Math.PI, () => B.plankWall(k, w, h - low - 0.05, P.plank));
  k.at(xl, y + low + 0.05, zb + 0.04, 0, () => B.planks(k, w, h - low - 0.05, mul(P.plank, 0.85), [], { lying: true, board: 0.16 }));
  for (const px of [xl + 0.05, hx, xr - 0.05]) for (const pz of [zb + 0.05, zf - 0.05]) {
    k.beam([px, y - 0.05, pz], [px, y + h, pz], 0.12, 0.12, k.tint(P.timber));
    k.box(px, y - 0.04, pz, 0.2, 0.12, 0.2, k.tint(look.foot));
    if (pz > hz) for (const s of [-1, 1]) if ((px + s * 0.2 > xl) && (px + s * 0.2 < xr)) k.beam([px, y + h - 0.36, pz], [px + s * 0.28, y + h - 0.05, pz], 0.06, 0.06, P.timber);
  }
  for (const pz of [zb + 0.05, zf - 0.05]) k.beam([xl - 0.05, y + h - 0.05, pz], [xr + 0.05, y + h - 0.05, pz], 0.12, 0.12, P.timber);
  for (const px of [xl + 0.05, hx, xr - 0.05]) k.beam([px, y + h - 0.05, zb], [px, y + h - 0.05, zf], 0.1, 0.1, P.timber);
  k.at(hx, y + h, hz, 0, () => B.gableRoof(k, w, dd, 0.86, { color: t.roof, kind: look.roof, over: 0.12, end: 0.14, gable: { kind: 'planks', color: P.plank } }));
  B.flag(k, xl + 0.1, y + h + 0.88, hz, t, { pole: 0.75, w: 0.55, h: 0.32, gold: a >= 2 });
  scaffolds.push([hx, hz, w, dd, y + h]);
  k.at(0, 0, zf, 0, () => { B.banner(k, xl + w * 0.25, y + h - 0.1, 0.26, 0.42, t, a >= 2); B.banner(k, xl + w * 0.75, y + h - 0.1, 0.26, 0.42, t, a >= 2); });
  // En halvfärdig katapult i hallens öppning.
  extras.push({ make: () => standingMachine('mangonel', TEAM_COLORS[owner], ['arm', 'stone', 'pole', 'flag', 'w3']), at: [hx + 0.2, y, zf + 0.12], ry: 0.45, scale: 1.0 });
  extras.push({ make: () => standingMachine('scorpion', TEAM_COLORS[owner], []), at: [1.22, y, 1.1], ry: -0.5, scale: 1.05 });

  // --- Trampkranen: dubbelt hjul mellan två bockar, mast med bom, rep och en sten ---
  const [cx, cz, wy] = [1.36, -0.86, y + 0.62];
  k.during('prop', () => {
    for (const s of [-1, 1]) {
      B.wheel(k, cx, wy, cz + s * 0.17, 0.56, 0, 8);
      for (const q of [-1, 1]) k.beam([cx + q * 0.34, y - 0.04, cz + s * 0.29], [cx, wy + 0.06, cz + s * 0.27], 0.07, 0.06, P.timber);
    }
    for (let i = 0; i < 18; i++) { const an = (i / 18) * 6.2832; k.in(new THREE.Matrix4().makeRotationZ(an).setPosition(cx, wy, cz), () => k.box(0.49, -0.07, 0, 0.018, 0.14, 0.32, k.tint(P.plankPale, 0.12), { bottom: true })); }
    k.rod([cx, wy, cz - 0.42], [cx, wy, cz + 0.36], 0.045, 8, P.timber, { cap: P.logEnd });
  });
  const [mx, mz, mh] = [cx + 0.2, cz - 0.62, 2.35];
  k.beam([mx, y - 0.05, mz], [mx, y + mh, mz], 0.13, 0.13, P.timber);
  for (const [ox, oz] of [[-0.4, 0], [0.24, 0.1], [0, 0.4]]) k.beam([mx + ox, y - 0.03, mz + oz], [mx, y + 0.7, mz], 0.06, 0.06, P.timber);
  const tip: V3 = [1.05, y + mh + 0.28, 0.28];
  k.during('roof', () => {
    k.beam([mx + 0.06, y + mh - 0.42, mz - 0.32], tip, 0.1, 0.1, P.plank, [0, 1, 0]);
    k.beam([mx, y + mh - 0.9, mz + 0.02], [1.32, y + mh - 0.05, mz + 0.72], 0.06, 0.06, P.timber, [0, 1, 0]);
  });
  k.during('prop', () => {
    k.rod([tip[0], tip[1] - 0.04, tip[2]], [tip[0], y + 0.98, tip[2]], 0.011, 4, P.rope);
    k.rod([tip[0], tip[1], tip[2]], [cx, wy + 0.05, cz], 0.009, 4, P.rope);
    k.ball(tip[0], y + 0.82, tip[2], 0.15, P.field, 8, true);
    for (const r of [0, Math.PI / 2]) k.at(tip[0], y + 0.82, tip[2], r, () => k.in(new THREE.Matrix4().makeRotationX(Math.PI / 2), () => k.lathe([[0.158, -0.015], [0.158, 0.015]], 12, P.rope)));
    k.at(tip[0], tip[1] + 0.05, tip[2], 0, () => k.cloth(0.34, 0.2, 5, 2, (_, v) => (v < 0.5 ? t.main : t.dark), (u) => u * u, (u) => 1 - 0.95 * u));
    // --- Gården framför ---
    B.logPile(k, -1.42, y, 1.25, 0.82, 0.085, [4, 3, 2]);
    for (const [sx, sz, sy] of [[-0.18, 1.45, 0], [0.04, 1.5, 0], [-0.08, 1.64, 0], [0.14, 1.68, 0], [-0.03, 1.55, 0.14]]) k.ball(sx, y + 0.095 + sy, sz, 0.105, k.tint(P.field, 0.12), 8, true);
    B.wheel(k, -0.78, y + 0.27, 0.98, 0.28, 0.35, 8, -0.28);
    // Sågbord med en planka på gång och verktyg.
    k.at(0.42, y, 1.02, -0.3, () => {
      for (const s of [-1, 1]) for (const q of [-1, 1]) k.beam([s * 0.24 + q * 0.05, 0, q * 0.12], [s * 0.24, 0.3, q * 0.05], 0.035, 0.035, P.timber);
      for (let i = 0; i < 2; i++) k.box(0, 0.3 + i * 0.03, (i - 0.5) * 0.05, 0.86, 0.028, 0.2, k.tint(P.plankPale), { bottom: true, ry: i * 0.05 });
      k.box(0.1, 0.36, 0.02, 0.2, 0.012, 0.07, P.steel);
      k.box(-0.03, 0.36, 0.02, 0.07, 0.03, 0.05, P.timber);
    });
    for (let i = 0; i < 14; i++) k.box(0.42 + (k.rnd() - 0.5) * 0.9, y + 0.006, 1.05 + (k.rnd() - 0.5) * 0.6, 0.05, 0.01, 0.025, k.tint(P.logEnd, 0.15), { ry: k.rnd() * 3 });
    B.crate(k, 1.68, y, 0.42, 0.24, 0.3);
    B.barrel(k, 1.62, y, 0.12, 0.1, 0.24, P.soot);
    for (let i = 0; i < 3; i++) k.box(-1.72 + i * 0.03, y + i * 0.045, 0.5, 0.14, 0.04, 0.9, k.tint(P.plankPale, 0.12), { ry: 0.04 * i });
  });
}

/**
 * Torn (1×1). Feodaltiden: stenfot, plankad kropp och utkragat krön med tak i lagfärg. Borgtiden: stentorn med
 * tinnar, fanor och ett lågt tak. Imperietiden: ljus huggen sten med spira. Samma höjd i alla epoker.
 * variant = nivån: vakttornet får strävpelare och ett band av järn, kastalen är bredare med hängande hörntureller.
 */
function tower({ k, t, look, variant, scaffolds }: Draft): void {
  const a = look.a;
  const y = YARD;
  B.yard(k, 0.98, 0.98, a >= 2);
  if (a < 2) {
    const [w1, h1, w2, h2] = [0.7, 0.72, 0.58, 1.52];
    const dr: Hole = { x: w1 / 2, y: 0.02, w: 0.27, h: 0.52 };
    B.room(k, look, { x: 0, z: 0, y, w: w1, d: w1, h: h1, wall: 'stone', stone: P.field, sides: [{ holes: [dr], deco: () => B.doorIn(k, dr, { stone: undefined, step: false }) }] });
    k.box(0, y + h1, 0, w1 + 0.05, 0.05, w1 + 0.05, P.timber, { bottom: true });
    B.room(k, look, { x: 0, z: 0, y: y + h1 + 0.05, w: w2, d: w2, h: h2 - h1, wall: 'planks', foot: 0, sides: Array.from({ length: 4 }, () => ({ deco: () => B.slit(k, w2 / 2, 0.24, 0.24, 0.03, 0.05, P.timber) })) });
    const r = 0.42;
    const top = y + h2 + 0.05;
    for (const s of [-1, 1]) for (const q of [-1, 1]) {
      k.beam([s * w2 * 0.42, top - 0.26, q * w2 * 0.42], [s * (r - 0.04), top - 0.01, q * (r - 0.04)], 0.055, 0.055, P.timber);
      k.beam([s * (r - 0.04), top, q * (r - 0.04)], [s * (r - 0.04), top + 0.62, q * (r - 0.04)], 0.06, 0.06, P.timber);
    }
    k.box(0, top - 0.03, 0, 2 * r + 0.04, 0.06, 2 * r + 0.04, P.plank, { bottom: true });
    for (const [ry, ox, oz] of [[0, 0, 1], [Math.PI / 2, 1, 0], [Math.PI, 0, -1], [-Math.PI / 2, -1, 0]]) {
      k.at(ox * r - Math.cos(ry) * r, top + 0.03, oz * r + Math.sin(ry) * r, ry, () => B.plankWall(k, 2 * r, 0.28, P.plank, [{ x: r, y: 0.16, w: 0.16, h: 0.2 }], { board: 0.1 }));
    }
    k.at(0, top + 0.62, 0, 0, () => B.hipRoof(k, 2 * r, 2 * r, 0.56, { color: t.roof, over: 0.1, row: 0.14, col: 0.14 }));
    B.flag(k, 0, top + 1.18, 0, t, { pole: 0.48, w: 0.38, h: 0.2, pennant: true });
    scaffolds.push([0, 0, w1, w1, y + h2]);
    return;
  }
  const w = variant === 2 ? 0.8 : 0.68;
  const h = 1.9; // taktoppen hamnar på samma höjd som trätornets
  const dr: Hole = { x: w / 2, y: 0.02, w: 0.27, h: 0.54, arch: true };
  const face = (front: boolean) => ({
    holes: front ? [dr] : [],
    deco: () => {
      if (front) B.doorIn(k, dr, { stone: look.quoin, fill: look.stone, step: false });
      if (!front) B.slit(k, w / 2, 0.42, 0.28);
      B.banner(k, w / 2, h - 0.2, 0.28, 0.62, t, a === 3, 0.06);
    },
  });
  k.box(0, y - 0.02, 0, w + 0.13, 0.14, w + 0.13, k.tint(look.quoin, 0.05), { taper: 0.93 });
  B.room(k, look, { x: 0, z: 0, y, w, d: w, h, foot: 0, sides: [face(true), face(false), face(false), face(false)] });
  parapet(k, look, 0, y + h, 0, w, 0.09, 4);
  scaffolds.push([0, 0, w, w, y + h]);
  if (variant >= 1) {
    // Strävpelare i hörnen och järnband runt kroppen.
    for (const s of [-1, 1]) for (const q of [-1, 1]) for (let i = 0; i < 6; i++) k.box(s * (w / 2 + 0.01), y + i * 0.17, q * (w / 2 + 0.01), 0.19 - i * 0.012, 0.166, 0.19 - i * 0.012, k.tint(look.quoin, 0.08));
    for (const v of [1.14, 1.56]) k.box(0, y + v, 0, w + 0.045, 0.055, w + 0.045, k.tint(P.iron, 0.05), { bottom: true });
  }
  if (variant === 2) {
    // Hängande tureller i krönets hörn.
    for (const s of [-1, 1]) for (const q of [-1, 1]) k.at(s * (w / 2 + 0.03), y + h - 0.34, q * (w / 2 + 0.03), 0, () => {
      k.lathe([[0.02, -0.2], [0.13, 0]], 9, k.tint(look.quoin, 0.05));
      B.roundWall(k, 0.13, 0.13, 0.62, look.stone, { row: 0.155, len: 0.16 });
      k.lathe([[0.13, 0.58], [0.165, 0.62]], 9, look.quoin, { cap: P.timber });
      k.at(0, 0.61, 0, 0, () => B.coneRoof(k, 0.18, 0.34, { color: t.roof, row: 0.11, col: 0.12 }));
    });
  }
  if (a === 2) {
    k.box(0, y + h + 0.04, 0, 0.46, 0.2, 0.46, k.tint(P.plank, 0.05));
    k.at(0, y + h + 0.22, 0, 0, () => B.hipRoof(k, 0.46, 0.46, 0.56, { color: t.roof, kind: 'tile', over: 0.07, row: 0.13, col: 0.13, rafters: false }));
    B.flag(k, 0, y + h + 0.8, 0, t, { pole: 0.5, w: 0.4, h: 0.23, gold: true });
  } else {
    for (const s of [-1, 1]) for (const q of [-1, 1]) k.box(s * 0.23, y + h + 0.05, q * 0.23, 0.09, 0.3, 0.09, k.tint(look.stone, 0.05));
    k.box(0, y + h + 0.05, 0, 0.3, 0.3, 0.3, P.dark);
    k.at(0, y + h + 0.33, 0, 0, () => B.hipRoof(k, 0.54, 0.54, 0.6, { color: t.roof, kind: 'tile', over: 0.08, row: 0.13, col: 0.13, rafters: false }));
    k.during('roof', () => { k.ball(0, y + h + 1.0, 0, 0.05, P.gold, 7); k.rod([0, y + h + 1.0, 0], [0, y + h + 1.36, 0], 0.012, 5, P.gold, { r2: 0.003 }); });
  }
}

/**
 * Kanontorn (1×1): lågt, brett och runt av tjock sten med järnband, skottportar med kanonmynningar åt alla håll,
 * och ett tak på stolpar över den stora kanonen högst upp.
 */
function cannonTower({ k, t, look: at, scaffolds }: Draft): void {
  const look = B.LOOKS[Math.max(2, at.a)];
  const y = YARD;
  B.yard(k, 0.98, 0.98, true);
  const [r0, r1, h] = [0.43, 0.36, 1.46];
  k.lathe([[r0 + 0.06, -0.5], [r0 + 0.05, 0.05], [r0, 0.2]], 16, k.tint(look.quoin, 0.04));
  k.at(0, y, 0, 0, () => {
    B.roundWall(k, r0, r1, h, look.stone, { row: 0.165, len: 0.24 });
    for (const v of [0.36, 1.02]) { const r = r0 + ((r1 - r0) * v) / h + 0.012; k.at(0, v, 0, 0, () => k.lathe([[r, 0], [r + 0.012, 0.01], [r + 0.012, 0.055], [r, 0.065]], 16, P.iron)); }
    // Skottportar: mörk öppning med kanonens mynning.
    for (let i = 0; i < 4; i++) k.at(0, 0, 0, (i * Math.PI) / 2, () => {
      const r = r0 + ((r1 - r0) * 0.72) / h;
      k.box(0, 0.58, r - 0.02, 0.27, 0.27, 0.07, k.tint(look.quoin, 0.05), { bottom: true });
      k.box(0, 0.62, r - 0.012, 0.18, 0.18, 0.07, P.dark, { bottom: true });
      k.during('prop', () => { k.rod([0, 0.71, r - 0.1], [0, 0.71, r + 0.17], 0.052, 9, mul(P.iron, 0.85), { cap: P.dark }); k.rod([0, 0.71, r + 0.12], [0, 0.71, r + 0.175], 0.066, 9, P.iron, { cap: P.dark }); });
    });
    // Dörr till vänster om porten mot kameran.
    k.at(Math.sin(0.78) * (r0 - 0.01), 0, Math.cos(0.78) * (r0 - 0.01), 0.78, () => B.doorIn(k, { x: 0, y: 0.02, w: 0.2, h: 0.38, arch: true }, { stone: look.quoin, fill: look.stone, step: false }));
    k.lathe([[r1, h - 0.14], [r1 + 0.1, h], [r1 + 0.1, h + 0.1]], 16, k.tint(look.quoin, 0.04), { cap: mul(P.pave, 0.9) });
    for (let i = 0; i < 9; i++) { const an = ((i + 0.5) / 9) * 6.2832; B.merlon(k, Math.sin(an) * (r1 + 0.04), h + 0.1, Math.cos(an) * (r1 + 0.04), 0.17, 0.15, 0.1, look.stone, look.quoin, an); }
  });
  scaffolds.push([0, 0, r0 * 2, r0 * 2, y + h]);
  const top = y + h + 0.1;
  // Stora kanonen på en vridbar lavett under ett tak på stolpar.
  k.during('prop', () => {
    k.at(0, top, 0, 0.5, () => {
      for (const s of [-1, 1]) k.box(s * 0.075, 0, -0.02, 0.04, 0.16, 0.34, k.tint(P.timber));
      k.rod([0, 0.17, -0.2], [0, 0.23, 0.46], 0.082, 10, P.iron, { r2: 0.066, cap: P.dark });
      k.rod([0, 0.222, 0.4], [0, 0.231, 0.48], 0.085, 10, mul(P.iron, 1.15), { cap: P.dark });
      k.ball(0, 0.17, -0.22, 0.07, P.iron, 7);
    });
    for (const [a, b] of [[0.2, 0], [0.24, 0.07], [0.16, 0.06]]) k.ball(-a, top + 0.04, -0.16 + b, 0.042, P.dark, 6);
  });
  for (const s of [-1, 1]) for (const q of [-1, 1]) k.beam([s * 0.25, top - 0.02, q * 0.25], [s * 0.25, top + 0.52, q * 0.25], 0.055, 0.055, k.tint(P.timber));
  k.at(0, top + 0.5, 0, 0, () => B.hipRoof(k, 0.56, 0.56, 0.42, { color: t.roof, kind: 'tile', over: 0.1, row: 0.13, col: 0.13, rafters: false }));
  B.flag(k, 0, top + 0.94, 0, t, { pole: 0.42, w: 0.36, h: 0.2, gold: true });
}

/**
 * Borg (6×6, ägarens önskan: massigare än AoE2:s 4×4): ringmur med gångbana och tinnar, fyra runda hörntorn, porthus med fällgaller och vindbrygga mot
 * kameran, och ett högt kärntorn med hörntureller, fanor och tak i lagfärg. Imperietiden: ljus sten, spetsiga
 * tak på hörntornen och guld. Ritas på 5×5 och förstoras, så att stenar och tinnar bara blir lite större än på
 * andra byggnader medan murar och torn blir mycket större.
 */
const CASTLE_SCALE = 1.2;
function castle(d: Draft): void {
  d.k.at(0, 0, 0, 0, () => castleParts(d), CASTLE_SCALE);
}

function castleParts({ k, t, look: at, variant, scaffolds }: Draft): void {
  const look = B.LOOKS[Math.max(2, at.a)];
  const imp = look.a === 3;
  const y = YARD;
  B.yard(k, 4.94, 4.94, true, blend(P.earth, P.field, 0.4));
  const R = 1.76;
  const T = 0.48;
  const wh = 1.54;
  const len = 2 * (R - 0.4);
  // --- Ringmuren: utsida, insida, gångbana och tinnar ---
  for (const [ry, ox, oz] of [[0, 0, 1], [Math.PI / 2, 1, 0], [Math.PI, 0, -1], [-Math.PI / 2, -1, 0]]) {
    k.at(ox * R, y, oz * R, ry, () => {
      k.box(0, -0.6, 0, len, 0.82, T + 0.18, k.tint(look.quoin, 0.04), { taper: 0.97 });
      k.at(-len / 2, 0, T / 2, 0, () => {
        B.stoneWall(k, len, wh, look.stone, [], { row: 0.155 });
        if (ry !== 0) for (const v of [0.3, 0.7]) B.slit(k, len * v, 0.72, 0.34, 0.02, 0.05, look.quoin);
      });
      if (ry !== 0) k.at(len / 2, 0, -T / 2, Math.PI, () => B.stoneWall(k, len, wh, look.stone, [], { row: 0.24, len: 0.36 }));
      k.box(0, wh, 0.03, len, 0.05, T + 0.1, k.tint(look.quoin, 0.04), { bottom: true, top: mul(P.pave, 0.92) });
      B.crenels(k, -len / 2 + 0.06, T / 2 + 0.03, len / 2 - 0.06, T / 2 + 0.03, wh + 0.05, look.stone, look.quoin, { w: 0.17, h: 0.18, d: 0.11 });
      k.box(0, wh + 0.05, T / 2 + 0.03, len, 0.05, 0.1, k.tint(look.stone, 0.05));
    });
  }
  // --- Hörntornen ---
  const th = 2.1;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const [x, z] = [sx * 1.79, sz * 1.79];
    k.at(x, y, z, 0, () => {
      k.lathe([[0.68, -0.8], [0.65, 0.02], [0.555, 0.26]], 16, k.tint(look.quoin, 0.04));
      B.roundWall(k, 0.54, 0.5, th, look.stone, { row: 0.155, len: 0.23 });
      k.lathe([[0.5, th - 0.14], [0.585, th - 0.02], [0.585, th + 0.12], [0.585, th + 0.12]], 16, k.tint(look.quoin, 0.04), { cap: mul(P.pave, 0.9) });
      const n = 10;
      for (let i = 0; i < n; i++) { const an = ((i + 0.5) / n) * 6.2832; B.merlon(k, Math.sin(an) * 0.525, th + 0.12, Math.cos(an) * 0.525, 0.18, 0.16, 0.11, look.stone, look.quoin, an); }
      for (const an of [Math.atan2(sx, sz), Math.atan2(sx, sz) + 0.9]) k.at(Math.sin(an) * 0.518, 0, Math.cos(an) * 0.518, an, () => { B.slit(k, 0, 0.62, 0.3, 0.01, 0.05, look.quoin); B.slit(k, 0, 1.36, 0.3, 0, 0.05, look.quoin); });
      if (imp) {
        k.at(0, th + 0.1, 0, 0, () => k.lathe([[0.4, 0], [0.4, 0.24]], 14, k.tint(look.stone, 0.05), { cap: P.timber }));
        k.at(0, th + 0.32, 0, 0, () => B.coneRoof(k, 0.52, 0.8, { color: t.roof, row: 0.13, col: 0.14 }));
        k.during('roof', () => { k.ball(0, th + 1.14, 0, 0.05, P.gold, 6); k.rod([0, th + 1.14, 0], [0, th + 1.32, 0], 0.012, 5, P.gold, { r2: 0.003 }); });
      } else {
        k.at(0, th + 0.1, 0, 0, () => B.coneRoof(k, 0.4, 0.46, { color: t.roof, row: 0.13, col: 0.14 }));
        k.during('roof', () => k.ball(0, th + 0.57, 0, 0.04, P.timberDark, 6));
      }
    });
  }
  // --- Porthuset ---
  const [gw, gd, gh, gz] = [1.36, 0.78, 1.96, 1.8];
  const gate: Hole = { x: gw / 2, y: 0, w: 0.62, h: 1.06, arch: true };
  const [hw, ht] = [gate.w / 2, gate.h];
  B.room(k, look, {
    x: 0, z: gz, y, w: gw, d: gd, h: gh, foot: 0, row: 0.155,
    sides: [{
      holes: [gate], deco: () => {
        B.archStones(k, gate, look.stone, look.quoin, 0.1);
        const z1 = -0.14;
        k.poly([[gate.x - hw, 0, z1 - 0.04], [gate.x + hw, 0, z1 - 0.04], [gate.x + hw, ht, z1 - 0.04], [gate.x - hw, ht, z1 - 0.04]], P.dark);
        for (const s of [-1, 1]) k.poly(s < 0 ? [[gate.x - hw, 0, 0], [gate.x - hw, 0, z1 - 0.04], [gate.x - hw, ht, z1 - 0.04], [gate.x - hw, ht, 0]] : [[gate.x + hw, 0, z1 - 0.04], [gate.x + hw, 0, 0], [gate.x + hw, ht, 0], [gate.x + hw, ht, z1 - 0.04]], mul(look.stone, 0.5));
        // Fällgallret, halvt nere, med spetsar.
        k.during('frame', () => {
          for (let i = 0; i < 6; i++) { const px = gate.x - hw + 0.06 + (i * (gate.w - 0.12)) / 5; k.beam([px, 0.2, z1 + 0.03], [px, ht, z1 + 0.03], 0.024, 0.024, P.iron); k.beam([px, 0.21, z1 + 0.03], [px, 0.14, z1 + 0.03], 0.012, 0.012, P.steel); }
          for (let i = 0; i < 6; i++) k.beam([gate.x - hw, 0.27 + i * 0.14, z1 + 0.035], [gate.x + hw, 0.27 + i * 0.14, z1 + 0.035], 0.022, 0.022, P.iron);
        });
        k.during('prop', () => { for (const s of [-1, 1]) B.heaterAt(k, gate.x + s * 0.5, 0.8, 0.06, [0, 0, 0], t, 0.52); });
        B.banner(k, gw / 2, gh - 0.14, 0.44, 0.54, t, true, 0.07);
      },
    }],
  });
  parapet(k, look, 0, y + gh, gz, gw, 0.08, 6, gd);
  k.during('prop', () => {
    // Vindbryggan med kedjor.
    for (let i = 0; i < 4; i++) k.box(0, YARD + 0.02, gz + gd / 2 + 0.05 + i * 0.045, 0.64, 0.03, 0.042, k.tint(P.plank, 0.12));
    for (const s of [-1, 1]) k.beam([s * 0.3, YARD + 0.05, gz + gd / 2 + 0.2], [s * 0.37, y + 0.9, gz + gd / 2 + 0.01], 0.014, 0.014, P.iron);
  });
  // --- Kärntornet ---
  const [kw, kd, kz, kh] = [1.94, 1.7, -0.38, 3.06];
  const kd2: Hole = { x: kw / 2, y: 0.05, w: 0.4, h: 0.7, arch: true };
  const high = (L: number): Hole[] => [0.25, 0.75].map((v) => ({ x: L * v, y: kh - 0.86, w: 0.2, h: 0.48, arch: true }));
  const kwin = (o: Hole) => B.windowIn(k, o, { pane: P.amber, stone: look.quoin, fill: look.stone });
  const kside = (L: number, front = false) => ({
    holes: front ? [kd2, ...high(L)] : high(L),
    deco: () => {
      if (front) B.doorIn(k, kd2, { stone: look.quoin, fill: look.stone });
      high(L).forEach(kwin);
      B.banner(k, L / 2, kh - 0.32, 0.46, 1.2, t, true, 0.07);
      for (const v of [0.25, 0.75]) B.slit(k, L * v, kh - 1.6, 0.34, 0.01, 0.055, look.quoin);
      k.box(L / 2, kh - 1.04, 0.01, L + 0.06, 0.06, 0.07, k.tint(look.quoin, 0.05), { bottom: true });
    },
  });
  k.box(0, y - 0.02, kz, kw + 0.26, 0.3, kd + 0.26, k.tint(look.quoin, 0.04), { taper: 0.9 });
  B.room(k, look, { x: 0, z: kz, y, w: kw, d: kd, h: kh, foot: 0, row: 0.165, sides: [kside(kw, true), kside(kd), kside(kw), kside(kd)] });
  parapet(k, look, 0, y + kh, kz, kw, 0.11, 8, kd);
  k.at(0, y + kh + 0.06, kz, 0, () => {
    k.box(0, 0, 0, kw - 0.32, 0.18, kd - 0.32, k.tint(look.stone, 0.04));
    k.at(0, 0.16, 0, 0, () => B.hipRoof(k, kw - 0.32, kd - 0.32, 1.0, { color: t.roof, kind: 'tile', over: 0.07, r: 0.12 }));
  });
  for (const s of [-1, 1]) for (const q of [-1, 1]) k.at((s * kw) / 2, y + kh - 0.52, kz + (q * kd) / 2, 0, () => {
    k.lathe([[0.03, -0.32], [0.22, 0]], 10, k.tint(look.quoin, 0.05));
    B.roundWall(k, 0.22, 0.22, 1.15, look.stone, { row: 0.153, len: 0.18 });
    k.lathe([[0.22, 1.08], [0.265, 1.15]], 10, look.quoin, { cap: P.timber });
    k.at(0, 1.14, 0, 0, () => B.coneRoof(k, 0.295, 0.58, { color: t.roof, row: 0.12, col: 0.13 }));
    k.during('roof', () => k.ball(0, 1.73, 0, 0.038, P.gold, 6));
  });
  if (variant === 1) {
    // Skyttegångar: utkragade gångar av plank med springor och tak, runt kärntornet och på ringmuren.
    const gallery = (gx: number, gy: number, gz: number, ry: number, L: number): void => k.at(gx, gy, gz, ry, () => {
      for (let i = 0; i <= Math.round(L / 0.4); i++) k.beam([-L / 2 + (i * L) / Math.round(L / 0.4), -0.2, -0.02], [-L / 2 + (i * L) / Math.round(L / 0.4), 0, 0.2], 0.05, 0.05, P.timber);
      k.box(0, 0, 0.11, L, 0.04, 0.26, P.plank, { bottom: true });
      k.at(-L / 2, 0.04, 0.23, 0, () => B.plankWall(k, L, 0.27, P.plank, Array.from({ length: Math.max(1, Math.round(L / 0.36)) }, (_, i, a = Math.max(1, Math.round(L / 0.36))) => ({ x: (L * (i + 0.5)) / a, y: 0.1, w: 0.07, h: 0.13 })), { board: 0.1 }));
      k.at(0, 0, 0, 0, () => B.leanTo(k, L + 0.06, -0.04, 0.5, 0.32, 0.31, { color: P.plank, kind: 'shingle' }));
    });
    gallery(0, y + kh - 0.02, kz + kd / 2 + 0.08, 0, kw - 0.44);
    gallery(kw / 2 + 0.08, y + kh - 0.02, kz, Math.PI / 2, kd - 0.44);
    gallery(-kw / 2 - 0.08, y + kh - 0.02, kz, -Math.PI / 2, kd - 0.44);
    for (const s of [-1, 1]) gallery(s * (R + T / 2 + 0.05), y + wh + 0.02, 0, s * (Math.PI / 2), 1.9);
  }
  B.flag(k, 0, y + kh + 1.28, kz, t, { pole: 1.1, w: 0.86, h: 0.5, gold: true });
  const c = CASTLE_SCALE; // ställningarna ritas utanför förstoringen
  scaffolds.push([0, kz * c, kw * c, kd * c, (y + kh) * c], [0, 0, 4.4 * c, 4.4 * c, (y + wh) * c]);
  // Borggården: brunn, tunnor och ett vapenställ.
  k.during('prop', () => {
    k.at(0.98, y, 0.96, 0, () => { B.roundWall(k, 0.15, 0.15, 0.2, P.field, { row: 0.1, len: 0.13 }); k.lathe([[0.125, 0.15], [0.12, 0.155]], 10, P.dark, { cap: P.water }); });
    B.barrel(k, -1.12, y, 1.02, 0.09, 0.22);
    B.barrel(k, -0.9, y, 1.08, 0.09, 0.22);
    B.crate(k, -1.14, y, 0.72, 0.2, 0.2);
  });
}
