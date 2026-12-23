// Växter: lövträd, granar, björkar, stubbar, fällda träd och bärbuskar.
// Kronan är mörka klot med lager av små blad ovanpå. Bladen skuggas som om kronan vore rund, så att
// den blir mjukt ljus uppifrån men får en flikig kant. Mått i rutor; en människa är cirka 0,78 hög.

import * as THREE from 'three';
import type { Mason, V3 } from '../buildings/mason';
import { smooth } from '../buildings/mason';
import { P, blend } from '../buildings/parts';

const c = (hex: number) => new THREE.Color(hex);
const mul = (a: THREE.Color, k: number) => a.clone().multiplyScalar(k);
const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const UP = vec(0, 1, 0);

export type Species = 'oak' | 'pine' | 'birch';

interface Look {
  bark: THREE.Color;
  /** Kronans färg i skuggan inne i trädet, på sidorna och i solen högst upp. */
  dark: THREE.Color;
  mid: THREE.Color;
  sun: THREE.Color;
  trunk: number;
}
const LOOK: Record<Species, Look> = {
  oak: { bark: c(0x7d6549), dark: c(0x2f4a24), mid: c(0x527a35), sun: c(0x86a546), trunk: 0.105 },
  pine: { bark: c(0x77573f), dark: c(0x26442f), mid: c(0x3d6a45), sun: c(0x74985a), trunk: 0.085 },
  birch: { bark: c(0xd9d3c4), dark: c(0x496028), mid: c(0x7c9a3e), sun: c(0xb2bd56), trunk: 0.065 },
};

interface Lobe {
  p: THREE.Vector3;
  r: number;
}

/** Ett blad (egentligen en liten kvist): smal romb som ligger mot ytan och pekar längs along. */
function leaf(k: Mason, p: THREE.Vector3, n: THREE.Vector3, along: THREE.Vector3, s: number, w: number, shade: THREE.Vector3, base: THREE.Color, tip: THREE.Color): void {
  const t = along.clone().addScaledVector(n, -along.dot(n));
  if (t.lengthSq() < 1e-6) t.set(1, 0, 0).addScaledVector(n, -n.x);
  t.normalize();
  const b = vec(0, 0, 0).crossVectors(n, t);
  const at = (u: number, v: number, h: number): V3 => {
    const q = p.clone().addScaledVector(t, u * s).addScaledVector(b, v * s).addScaledVector(n, h * s);
    return [q.x, q.y, q.z];
  };
  const mid = blend(base, tip, 0.55);
  k.poly([at(-0.45, 0, 0), at(0.05, -w, 0.02), at(0.6, 0, -0.1), at(0.05, w, 0.02)], [base, mid, tip, mid], [shade, shade, shade, shade]);
}

/** Lövkrona av flera klot. n = blad per klot vid radien 0,33. */
function crown(k: Mason, lobes: Lobe[], look: Look, o: { n: number; size: number; wide?: number }): void {
  const mid = lobes.reduce((s, l) => s.add(l.p), vec(0, 0, 0)).multiplyScalar(1 / lobes.length);
  const top = Math.max(...lobes.map((l) => l.p.y + l.r));
  const bottom = Math.min(...lobes.map((l) => l.p.y - l.r));
  const lit = (y: number) => smooth(0.25, 1, (y - bottom) / (top - bottom));
  for (const l of lobes) {
    k.during('base', () => k.ball(l.p.x, l.p.y, l.p.z, [l.r * 0.93, l.r * 0.86, l.r * 0.93], blend(look.dark, look.mid, 0.3 + 0.55 * lit(l.p.y)), 6));
    const n = Math.round(o.n * (l.r / 0.33) ** 2);
    const spin = k.rnd() * 6.28;
    for (let i = 0; i < n; i++) {
      const y = 1 - (i + 0.5) * (1.45 / n);
      const a = spin + i * 2.39996 + (k.rnd() - 0.5) * 0.5;
      const q = Math.sqrt(Math.max(0, 1 - y * y));
      const d = vec(Math.sin(a) * q, y, Math.cos(a) * q);
      const p = l.p.clone().addScaledVector(d, l.r * (0.93 + k.rnd() * 0.12));
      if (lobes.some((m) => m !== l && m.p.distanceTo(p) < m.r * 0.9)) continue;
      const out = p.clone().sub(mid).normalize();
      const shade = d.clone().multiplyScalar(0.75).add(out).normalize();
      const lean = d.clone().add(vec((k.rnd() - 0.5) * 0.7, (k.rnd() - 0.3) * 0.5, (k.rnd() - 0.5) * 0.7)).normalize();
      const along = vec(d.x + (k.rnd() - 0.5) * 1.3, -0.45, d.z + (k.rnd() - 0.5) * 1.3);
      const sun = lit(p.y) * (0.55 + 0.45 * smooth(-0.2, 0.8, d.y));
      const col = k.tint(sun < 0.5 ? blend(look.dark, look.mid, 0.35 + sun * 1.3) : blend(look.mid, look.sun, (sun - 0.5) * 1.9), 0.16);
      k.during(i % 3 ? 'prop' : 'base', () => leaf(k, p, lean, along, o.size * (0.8 + k.rnd() * 0.45), o.wide ?? 0.31, shade, mul(col, 0.76), mul(col, 1.1)));
    }
  }
}

/** Rötter och en tuva gräs runt stammen, så att trädet växer ur marken. */
function roots(k: Mason, r: number, bark: THREE.Color): void {
  const n = 5;
  const spin = k.rnd() * 6;
  for (let i = 0; i < n; i++) {
    const a = spin + (i / n) * 6.283 + (k.rnd() - 0.5) * 0.6;
    const l = r * (1.7 + k.rnd() * 0.7);
    k.rod([Math.sin(a) * r * 0.7, 0.07, Math.cos(a) * r * 0.7], [Math.sin(a) * l, -0.015, Math.cos(a) * l], r * 0.36, 5, mul(bark, 0.95 + k.rnd() * 0.15), { r2: r * 0.14 });
  }
}

function tufts(k: Mason, n: number, r0: number, r1: number): void {
  for (let i = 0; i < n; i++) {
    const a = k.rnd() * 6.283;
    const r = r0 + k.rnd() * (r1 - r0);
    const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
    const g = k.tint(blend(P.grass, c(0x97a552), k.rnd()), 0.1);
    for (let j = 0; j < 3; j++) {
      const b = k.rnd() * 6.283;
      const [dx, dz] = [Math.sin(b), Math.cos(b)];
      const h = 0.07 + k.rnd() * 0.06;
      const tip: V3 = [x + dx * 0.05, h, z + dz * 0.05];
      k.poly([[x - dz * 0.018, 0, z + dx * 0.018], [x + dz * 0.018, 0, z - dx * 0.018], tip], [mul(g, 0.8), mul(g, 0.8), mul(g, 1.15)], [UP, UP, UP]);
      k.poly([[x + dz * 0.018, 0, z - dx * 0.018], [x - dz * 0.018, 0, z + dx * 0.018], tip], [mul(g, 0.8), mul(g, 0.8), mul(g, 1.15)], [UP, UP, UP]);
    }
  }
}

/** Stam längs y från 0 till h. Björken får svarta streck. */
function trunk(k: Mason, sp: Species, h: number, r: number, seg = 7): void {
  const { bark } = LOOK[sp];
  k.during('base', () => k.lathe([[r * 1.45, -0.25], [r * 1.25, 0.03], [r, 0.2], [r * 0.82, h * 0.62], [r * 0.5, h]], seg, (_, i) => k.tint(mul(bark, i % 2 ? 0.88 : 1.06), 0.07)));
  if (sp === 'birch') marks(k, h, r);
}

function marks(k: Mason, h: number, r: number): void {
  for (let i = 0; i < 9; i++) {
    const y = 0.1 + ((h - 0.1) * i) / 9 + k.rnd() * 0.05;
    const a = k.rnd() * 6.283;
    const q = r * (1.04 - 0.22 * (y / h)) + 0.004;
    const w = 0.35 + k.rnd() * 0.35;
    const at = (b: number, yy: number): V3 => [Math.sin(a + b) * q, yy, Math.cos(a + b) * q];
    const n = vec(Math.sin(a), 0, Math.cos(a));
    k.poly([at(-w, y), at(w, y + 0.005), at(w * 0.7, y + 0.028), at(-w * 0.8, y + 0.022)], P.soot, [n, n, n, n]);
  }
}

function oakLobes(k: Mason, v: number): Lobe[] {
  const out: Lobe[] = [{ p: vec(0, 1.22, 0), r: 0.4 }, { p: vec((k.rnd() - 0.5) * 0.16, 1.55 + v * 0.05, (k.rnd() - 0.5) * 0.16), r: 0.31 }];
  const n = 5 + (v % 2);
  const spin = k.rnd() * 6;
  for (let i = 0; i < n; i++) {
    const a = spin + (i / n) * 6.283 + (k.rnd() - 0.5) * 0.45;
    const d = 0.32 + k.rnd() * 0.1;
    out.push({ p: vec(Math.sin(a) * d, 1.0 + k.rnd() * 0.32, Math.cos(a) * d), r: 0.25 + k.rnd() * 0.08 });
  }
  return out;
}

function birchLobes(k: Mason): Lobe[] {
  const out: Lobe[] = [{ p: vec(0, 1.25, 0), r: 0.27 }, { p: vec(0.03, 1.62, -0.02), r: 0.24 }, { p: vec(-0.02, 1.88, 0.02), r: 0.15 }];
  const spin = k.rnd() * 6;
  for (let i = 0; i < 4; i++) {
    const a = spin + (i / 4) * 6.283 + (k.rnd() - 0.5) * 0.5;
    out.push({ p: vec(Math.sin(a) * 0.23, 1.0 + (i % 2) * 0.32 + k.rnd() * 0.08, Math.cos(a) * 0.23), r: 0.19 + k.rnd() * 0.04 });
  }
  return out;
}

/** Grankrona: våningar av nedåtböjda grenar runt en mörk kon. */
function needles(k: Mason, look: Look, tiers: number, h0: number, h1: number, r0: number, per: number): void {
  k.during('base', () => k.lathe([[r0 * 0.62, h0 - 0.02], [r0 * 0.4, h0 + (h1 - h0) * 0.45], [0, h1 - 0.05]], 7, mul(look.dark, 0.95)));
  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 1);
    const y = h0 + 0.1 + (h1 - h0 - 0.2) * f ** 0.92;
    const r = r0 * (1 - f) ** 0.85 + 0.09;
    const n = Math.max(5, Math.round(per * (1 - f * 0.4)));
    const spin = k.rnd() * 6;
    for (let i = 0; i < n; i++) {
      const a = spin + (i / n) * 6.283 + (k.rnd() - 0.5) * 0.25;
      const len = r * (0.86 + k.rnd() * 0.26);
      const [s, q] = [Math.sin(a), Math.cos(a)];
      const w = Math.min(0.15, (2.3 * r) / n) * (0.85 + k.rnd() * 0.35);
      const drop = 0.1 + 0.16 * (1 - f) + k.rnd() * 0.05;
      const at = (d: number, side: number, dy: number): V3 => [s * d + q * side, y + dy, q * d - s * side];
      const col = k.tint(blend(look.mid, look.sun, 0.05 + 0.5 * f + k.rnd() * 0.25), 0.16);
      const [c0, c1, c2] = [mul(look.dark, 0.95), mul(col, 0.8), mul(col, 1.18)];
      const nrm = (tilt: number) => vec(s * 0.75 + q * tilt, 0.85, q * 0.75 - s * tilt).normalize();
      const [nl, nr, nm] = [nrm(-0.5), nrm(0.5), nrm(0)];
      const root = at(r * 0.12, 0, 0.13 + drop * 0.2);
      const spine = at(len * 0.62, 0, 0.0);
      const tip = at(len, 0, -drop);
      // Två halvor med en ås i mitten, så att varje gren fångar ljuset. Varannan gren räcker för skuggan.
      k.during(i % 2 ? 'prop' : 'base', () => k.piece(() => {
        k.poly([root, spine, tip, at(len * 0.55, w, -drop * 0.55)], [c0, c2, c2, c1], [nr, nm, nm, nr]);
        k.poly([root, at(len * 0.55, -w, -drop * 0.55), tip, spine], [c0, c1, c2, c2], [nl, nl, nm, nm]);
      }));
    }
  }
}

/** Stående träd. far = enklare variant för utzoomad kamera. */
export function tree(k: Mason, sp: Species, v: number, far: boolean): void {
  const look = LOOK[sp];
  const seg = far ? 5 : 7;
  if (sp === 'pine') {
    const tall = 1.95 + v * 0.1;
    trunk(k, sp, 0.7, look.trunk, seg);
    if (!far) roots(k, look.trunk, look.bark);
    needles(k, look, far ? 5 : 9, 0.32, tall, 0.53, far ? 7 : 11);
  } else {
    trunk(k, sp, sp === 'oak' ? 1.05 : 1.5, look.trunk, seg);
    const lobes = sp === 'oak' ? oakLobes(k, v) : birchLobes(k);
    if (!far) {
      roots(k, look.trunk, look.bark);
      // Grenar upp i kronan.
      for (const l of lobes.slice(2, 6)) k.rod([0, sp === 'oak' ? 0.55 : 0.75, 0], [l.p.x * 0.8, l.p.y - l.r * 0.5, l.p.z * 0.8], look.trunk * 0.42, 5, mul(look.bark, 0.85), { r2: look.trunk * 0.2 });
    }
    crown(k, lobes, look, sp === 'oak' ? { n: far ? 9 : 30, size: far ? 0.34 : 0.215, wide: far ? 0.36 : 0.31 } : { n: far ? 11 : 44, size: far ? 0.25 : 0.145, wide: far ? 0.36 : 0.32 });
  }
  if (!far) tufts(k, 4, 0.16, 0.42);
}

/** Stubbe med årsringar, fällskär och spån på marken. */
export function stump(k: Mason, sp: Species): void {
  const { bark, trunk: r } = LOOK[sp];
  const wood = P.logEnd;
  k.lathe([[r * 1.5, -0.2], [r * 1.3, 0.03], [r * 1.12, 0.17]], 9, (_, i) => k.tint(mul(bark, i % 2 ? 0.86 : 1.04), 0.06), { cap: wood });
  const ring = (q: number, y: number, col: THREE.Color) => k.poly(Array.from({ length: 9 }, (_, i) => [Math.sin((i / 9) * 6.283) * q, y, Math.cos((i / 9) * 6.283) * q] as V3), col);
  ring(r * 0.86, 0.173, mul(wood, 0.86));
  ring(r * 0.72, 0.176, wood);
  ring(r * 0.36, 0.179, mul(wood, 0.8));
  ring(r * 0.24, 0.182, mul(wood, 1.02));
  // Flisan som blev kvar när stammen gick av.
  k.poly([[-r * 0.8, 0.17, -r * 0.5], [r * 0.5, 0.17, -r * 0.9], [r * 0.1, 0.29, -r * 0.75]], mul(wood, 0.95), [UP, UP, UP]);
  k.poly([[r * 0.5, 0.17, -r * 0.9], [-r * 0.8, 0.17, -r * 0.5], [r * 0.1, 0.29, -r * 0.75]], mul(bark, 0.9), [UP, UP, UP]);
  roots(k, r * 1.05, bark);
  chips(k, 8, 0.18, 0.42);
  tufts(k, 3, 0.2, 0.36);
}

function chips(k: Mason, n: number, r0: number, r1: number, x = 0): void {
  for (let i = 0; i < n; i++) {
    const a = k.rnd() * 6.283;
    const r = r0 + k.rnd() * (r1 - r0);
    k.box(x + Math.sin(a) * r, 0.0, Math.cos(a) * r, 0.05 + k.rnd() * 0.03, 0.014, 0.022, k.tint(P.logEnd, 0.14), { ry: k.rnd() * 3 });
  }
}

/** Så många steg har ett fällt träd (0 = nyss fällt, sista = nästan slut). */
export const FALLEN_STAGES = 4;

/** Fällt träd längs x med rotänden vid stubben. Kronan huggs bort först, sedan kapas stammen. */
export function fallen(k: Mason, sp: Species, stage: number): void {
  const look = LOOK[sp];
  const r = look.trunk;
  const [x0, x1] = [0.2, [1.25, 1.2, 0.98, 0.62][stage]];
  const y = r * 1.02;
  const wood = P.logEnd;
  k.in(new THREE.Matrix4().makeRotationZ(-Math.PI / 2).setPosition(x0, y, 0), () => {
    k.lathe([[0, 0], [r * 0.5, 0.0], [r * 0.95, 0.03]], 8, mul(wood, 0.97));
    k.lathe([[r, 0.03], [r * 0.93, (x1 - x0) * 0.5], [r * 0.78, x1 - x0]], 8, (_, i) => k.tint(mul(look.bark, i % 2 ? 0.88 : 1.05), 0.07), { cap: wood });
    if (sp === 'birch') marks(k, x1 - x0, r * 1.0);
  });
  // Avhuggna kvistar.
  for (let i = 0; i < 4 - stage; i++) {
    const x = x0 + 0.3 + i * 0.2;
    const s = i % 2 ? 1 : -1;
    k.rod([x, y, 0], [x + 0.09, y + r * 1.25, s * r * 1.3], 0.022, 5, look.bark, { cap: wood });
  }
  if (stage < 2) {
    // Kronan ligger tillplattad mot marken och glesnar när den huggs.
    const n = stage ? 4 : 7;
    for (let i = 0; i < 4; i++) {
      const a = (i - 1.5) * 0.55;
      k.rod([x1 - 0.25, y, 0], [x1 + 0.3 * Math.cos(a), y + 0.12, 0.42 * Math.sin(a)], 0.03, 5, mul(look.bark, 0.85), { r2: 0.012 });
    }
    if (sp === 'pine') {
      k.in(new THREE.Matrix4().makeRotationZ(-Math.PI / 2).setPosition(0.12, 0.24, 0).multiply(new THREE.Matrix4().makeScale(0.55, 0.9, 0.88)), () => needles(k, look, stage ? 3 : 6, stage ? 0.95 : 0.55, 1.85, stage ? 0.38 : 0.5, stage ? 6 : 9));
    } else {
      const lobes = (sp === 'oak' ? oakLobes(k, 0) : birchLobes(k)).slice(0, n).map((l) => ({ p: vec(l.p.y * 0.98 + 0.08, 0.25 + Math.max(0, l.p.x) * 0.35, l.p.z * (stage ? 0.75 : 1.05)), r: l.r * (stage ? 0.8 : 0.9) }));
      crown(k, lobes, look, sp === 'oak' ? { n: 28, size: 0.21 } : { n: 40, size: 0.145 });
    }
  } else {
    // Kapade bitar och ris vid sidan om.
    k.rod([x0 + 0.15, r * 0.7, 0.24], [x0 + 0.5, r * 0.7, 0.29], r * 0.68, 7, k.tint(look.bark, 0.06), { cap: wood });
    if (stage === 2) k.rod([x0 + 0.5, r * 0.55, -0.22], [x0 + 0.8, r * 0.55, -0.27], r * 0.55, 7, k.tint(look.bark, 0.06), { cap: wood });
    for (let i = 0; i < 9; i++) {
      const p = vec(x1 + 0.1 + k.rnd() * 0.4, 0.02, (k.rnd() - 0.5) * 0.6);
      leaf(k, p, UP, vec(k.rnd() - 0.5, 0, k.rnd() - 0.5), 0.1, 0.3, UP, mul(look.mid, 0.8), look.mid);
    }
  }
  chips(k, 7, 0.12, 0.3, x0 + 0.35);
}

/** Så många steg har en bärbuske (0 = full med bär). */
export const BUSH_STAGES = 5;

/** Bärbuske: bären blir färre för varje steg och bladverket glesare mot slutet. */
export function bush(k: Mason, v: number, stage: number, far: boolean): void {
  const look: Look = { bark: c(0x6d5540), dark: c(0x2c4a26), mid: c(0x4c7d38), sun: c(0x82aa4a), trunk: 0.03 };
  const lobes: Lobe[] = [{ p: vec(0, 0.3, 0), r: 0.27 }];
  const n = 5;
  const spin = v * 1.3 + 0.4;
  for (let i = 0; i < n; i++) {
    const a = spin + (i / n) * 6.283 + (k.rnd() - 0.5) * 0.4;
    lobes.push({ p: vec(Math.sin(a) * 0.23, 0.19 + k.rnd() * 0.1, Math.cos(a) * 0.23), r: 0.17 + k.rnd() * 0.05 });
  }
  crown(k, lobes, look, { n: far ? 16 : 66, size: far ? 0.2 : 0.125, wide: 0.3 });
  // Bären sitter i små klasar ytterst på bladverket.
  const count = [60, 42, 26, 13, 4][stage];
  const mid = vec(0, 0.2, 0);
  let left = count;
  for (let i = 0; left > 0 && i < 200; i++) {
    const l = lobes[Math.floor(k.rnd() * lobes.length)];
    const a = k.rnd() * 6.283;
    const y = 0.05 + k.rnd() * 0.93;
    const q = Math.sqrt(Math.max(0, 1 - y * y));
    const p = l.p.clone().add(vec(Math.sin(a) * q, y, Math.cos(a) * q).multiplyScalar(l.r * 1.04));
    if (lobes.some((m) => m !== l && m.p.distanceTo(p) < m.r)) continue;
    const col = k.tint(blend(c(0xc8242f), c(0xe85a60), k.rnd() * 0.8), 0.08);
    const out = p.clone().sub(mid).normalize();
    for (let j = 0; j < Math.min(3, left); j++) {
      const o = vec(k.rnd() - 0.5, k.rnd() - 0.5, k.rnd() - 0.5).multiplyScalar(0.07);
      berry(k, p.clone().add(o).addScaledVector(out, 0.012), 0.035 + k.rnd() * 0.01, col);
    }
    left -= 3;
  }
  if (!far) tufts(k, 5, 0.3, 0.46);
}

function berry(k: Mason, p: THREE.Vector3, r: number, col: THREE.Color): void {
  // Åttasidig droppe med mjuka normaler: läses som ett runt bär på mobilen.
  const top: V3 = [p.x, p.y + r, p.z];
  const low: V3 = [p.x, p.y - r, p.z];
  const at = (i: number): V3 => [p.x + Math.sin(i * 1.5708) * r, p.y, p.z + Math.cos(i * 1.5708) * r];
  const n = (i: number) => vec(Math.sin(i * 1.5708), 0.15, Math.cos(i * 1.5708)).normalize();
  k.piece(() => {
    for (let i = 0; i < 4; i++) {
      k.poly([at(i), at(i + 1), top], [col, col, blend(col, P.white, 0.4)], [n(i), n(i + 1), UP]);
      k.poly([at(i + 1), at(i), low], mul(col, 0.75), [n(i + 1), n(i), vec(0, -1, 0)]);
    }
  });
}
