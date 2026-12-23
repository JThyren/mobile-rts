// Fyndigheter i berg: guldgruva och stenbrott. Varje block är en kropp som huggits fram av plan (snittet av
// halvrymder), så att den får skarpa brottytor och ljusare kanter. Guldet är ådror tvärs genom blocken och klimpar.

import * as THREE from 'three';
import type { Mason, V3 } from '../buildings/mason';
import { P, blend } from '../buildings/parts';

const c = (hex: number) => new THREE.Color(hex);
const mul = (a: THREE.Color, k: number) => a.clone().multiplyScalar(k);
type Pt = THREE.Vector3;
interface Plane {
  n: Pt;
  d: number;
}

/** Den del av månghörningen som ligger innanför planet (n·p ≤ d). */
function clip(poly: Pt[], { n, d }: Plane): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < poly.length; i++) {
    const [a, b] = [poly[i], poly[(i + 1) % poly.length]];
    const [da, db] = [a.dot(n) - d, b.dot(n) - d];
    if (da <= 0) out.push(a);
    if (da * db < 0) out.push(a.clone().lerp(b, da / (da - db)));
  }
  return out;
}

const arr = (p: Pt): V3 => [p.x, p.y, p.z];

interface Block {
  x: number;
  z: number;
  /** Halva måtten i sidled, höjd och djup. */
  size: V3;
  color: THREE.Color;
  /** Ljusare kanter (stora block). */
  edge?: boolean;
  veins?: number;
  y?: number;
  /** Lutning: 0 = plant block. */
  lean?: number;
}

/** Ett block med brottytor. */
function block(k: Mason, o: Block): void {
  const [sx, sy, sz] = o.size;
  const planes: Plane[] = [];
  const add = (x: number, y: number, z: number, d: number) => planes.push({ n: new THREE.Vector3(x, y, z).normalize(), d });
  const j = (a: number) => (k.rnd() - 0.5) * 2 * a;
  // En låda i enhetsmått med sneda sidor, och hörnen avhuggna.
  for (const s of [-1, 1]) {
    add(s, j(0.3) + 0.12, j(0.3), 0.86 + j(0.1));
    add(j(0.3), j(0.3) + 0.12, s, 0.86 + j(0.1));
  }
  add(j(0.28), 1, j(0.28), 0.8 + j(0.1));
  add(0, -1, 0, 0.7);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 6.283 + j(0.5);
    add(Math.sin(a), 0.55 + k.rnd() * 0.7, Math.cos(a), 0.9 + j(0.12));
  }
  for (let i = 0; i < 2; i++) {
    const a = k.rnd() * 6.283;
    add(Math.sin(a), j(0.2), Math.cos(a), 0.98 + j(0.06));
  }
  const slabs: Plane[] = Array.from({ length: o.veins ?? 0 }, (_, i) => {
    const a = k.rnd() * 6.283;
    return { n: new THREE.Vector3(Math.sin(a) * 0.8, 0.55 + k.rnd() * 0.5, Math.cos(a) * 0.8).normalize(), d: (i - ((o.veins ?? 1) - 1) / 2) * 0.62 + 0.2 + j(0.12) };
  });
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(j(o.lean ?? 0.15), k.rnd() * 6.283, j(o.lean ?? 0.15))).multiply(new THREE.Matrix4().makeScale(sx, sy, sz));
  m.setPosition(o.x, (o.y ?? 0) + sy * 0.55, o.z);
  k.piece(() => k.in(m, () => {
    for (const p of planes) {
      if (p.n.y < -0.9) continue;
      const u = new THREE.Vector3().crossVectors(p.n, Math.abs(p.n.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize();
      const v = new THREE.Vector3().crossVectors(p.n, u);
      const mid = p.n.clone().multiplyScalar(p.d);
      let f = [[-4, -4], [4, -4], [4, 4], [-4, 4]].map(([a, b]) => mid.clone().addScaledVector(u, a).addScaledVector(v, b));
      for (const q of planes) if (q !== p && f.length > 2) f = clip(f, q);
      if (f.length < 3) continue;
      const up = Math.max(0, p.n.y);
      const col = k.tint(mul(o.color, 0.88 + 0.2 * up), 0.07);
      const cen = f.reduce((s, q) => s.add(q), new THREE.Vector3()).multiplyScalar(1 / f.length);
      if (o.edge) {
        // Kanterna är nötta och ljusare än ytan innanför.
        const inner = f.map((q) => q.clone().lerp(cen, 0.2));
        const rim = blend(col, P.white, 0.22);
        for (let i = 0; i < f.length; i++) {
          const l = (i + 1) % f.length;
          k.poly([f[i], f[l], inner[l], inner[i]].map(arr), [rim, rim, col, col]);
        }
        k.poly(inner.map(arr), col);
      } else k.poly(f.map(arr), col);
      for (const s of slabs) {
        const w = 0.075 + k.rnd() * 0.07;
        let g = clip(f, { n: s.n, d: s.d + w });
        if (g.length > 2) g = clip(g, { n: s.n.clone().negate(), d: -(s.d - w) });
        if (g.length > 2) k.poly(g.map((q) => arr(q.clone().addScaledVector(p.n, 0.018))), k.tint(blend(GOLD, GOLD_LIGHT, up * 0.6), 0.08));
      }
    }
  }));
}

const GOLD = c(0xdca32c);
const GOLD_LIGHT = c(0xffd766);

/** Guldklimp: litet kantigt block i rent guld. */
function nugget(k: Mason, x: number, y: number, z: number, r: number): void {
  block(k, { x, z, y, size: [r, r * 0.95, r * 0.85], color: k.tint(blend(GOLD, GOLD_LIGHT, 0.25 + k.rnd() * 0.5), 0.06), lean: 0.5 });
}

function gravel(k: Mason, n: number, color: THREE.Color, r0: number, r1: number): void {
  for (let i = 0; i < n; i++) {
    const a = k.rnd() * 6.283;
    const r = r0 + k.rnd() * (r1 - r0);
    k.rock(Math.sin(a) * r, -0.01, Math.cos(a) * r, 0.025 + k.rnd() * 0.03, k.tint(color, 0.12));
  }
}

/** Så många steg har en guldgruva och ett stenbrott (0 = orört). */
export const ROCK_STAGES = 5;

/** Blocken i den ordning de tas bort: det sista i listan försvinner först. */
interface Spot {
  x: number;
  z: number;
  r: number;
  h: number;
}
const SPOTS: Spot[][] = [
  [{ x: -0.08, z: -0.14, r: 0.3, h: 0.36 }, { x: 0.22, z: 0.12, r: 0.22, h: 0.25 }, { x: -0.24, z: 0.2, r: 0.19, h: 0.2 }, { x: 0.26, z: -0.25, r: 0.17, h: 0.2 }, { x: 0.02, z: 0.34, r: 0.13, h: 0.13 }],
  [{ x: 0.1, z: -0.1, r: 0.31, h: 0.34 }, { x: -0.25, z: 0.05, r: 0.21, h: 0.28 }, { x: 0.12, z: 0.27, r: 0.18, h: 0.18 }, { x: -0.18, z: -0.28, r: 0.17, h: 0.18 }, { x: 0.36, z: 0.18, r: 0.12, h: 0.13 }],
  [{ x: 0.0, z: -0.02, r: 0.28, h: 0.4 }, { x: -0.27, z: -0.14, r: 0.2, h: 0.22 }, { x: 0.27, z: -0.14, r: 0.2, h: 0.24 }, { x: 0.12, z: 0.3, r: 0.17, h: 0.17 }, { x: -0.2, z: 0.27, r: 0.14, h: 0.14 }],
];
export const ROCK_VARIANTS = SPOTS.length;

export function gold(k: Mason, v: number, stage: number, far: boolean): void {
  const rock = c(0x8f8069);
  const spots = SPOTS[v].slice(0, SPOTS[v].length - stage);
  spots.forEach((s, i) => {
    const q = [1, 1, 1, 0.9, 0.76][stage];
    block(k, { x: s.x, z: s.z, size: [s.r * q, s.h * q, s.r * 0.92 * q], color: k.tint(rock, 0.08), edge: !far && i < 3, veins: i < 3 ? 2 : 1 });
  });
  // Klimparna tränger fram mellan blocken.
  const n = [9, 7, 6, 4, 3][stage];
  for (let i = 0; i < n; i++) {
    const s = spots[i % spots.length];
    const a = i * 2.4 + v + 0.6;
    const r = s.r * (0.72 + 0.25 * k.rnd());
    nugget(k, s.x + Math.sin(a) * r, i % 3 === 2 ? 0 : s.h * (0.45 + 0.4 * k.rnd()), s.z + Math.cos(a) * r, 0.055 + k.rnd() * 0.04);
  }
  gravel(k, far ? 0 : 7, rock, 0.28, 0.48);
  if (!far) for (let i = 0; i < 4; i++) { const a = k.rnd() * 6.283; nugget(k, Math.sin(a) * 0.42, 0, Math.cos(a) * 0.42, 0.028 + k.rnd() * 0.014); }
}

export function stone(k: Mason, v: number, stage: number, far: boolean): void {
  const rock = c(0xb4b3ae);
  const spots = SPOTS[v].slice(0, SPOTS[v].length - stage);
  spots.forEach((s, i) => {
    const q = [1, 1, 1, 0.9, 0.76][stage];
    const cool = k.tint(blend(rock, c(0x97a0a6), k.rnd() * 0.55), 0.07);
    block(k, { x: s.x, z: s.z, size: [s.r * 1.12 * q, s.h * 0.95 * q, s.r * 0.98 * q], color: cool, edge: !far && i < 4, lean: 0.12 });
    // Lösa flak ovanpå de största blocken.
    if (i < 2 && stage < 3) block(k, { x: s.x + (k.rnd() - 0.5) * 0.1, z: s.z + (k.rnd() - 0.5) * 0.1, y: s.h * 1.2, size: [s.r * 0.62, s.h * 0.34, s.r * 0.55], color: k.tint(mul(cool, 1.06), 0.05), edge: !far, lean: 0.2 });
  });
  gravel(k, far ? 0 : 11, rock, 0.28, 0.5);
}
