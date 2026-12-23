// Småsaker på marken: grästuvor, blommor, ormbunkar och småsten. Bara för ögat – de påverkar aldrig spelet och hålls
// låga och dämpade så att enheter och fyndigheter syns bättre än de. Slås av i ⚙ Visning.

import * as THREE from 'three';
import { hash2, valueNoise } from '../../sim/rng';
import type { Ground } from '../ground';
import { PALETTE } from '../palette';
import type { Mason, V3 } from '../buildings/mason';
import { P, blend } from '../buildings/parts';

const c = (hex: number) => new THREE.Color(hex);
const mul = (a: THREE.Color, k: number) => a.clone().multiplyScalar(k);
const UP = new THREE.Vector3(0, 1, 0);

const LUSH = c(PALETTE.grassLush);
const DRY = c(PALETTE.grassDry);

/** Ett strå som är brett mot kameran (den vrids aldrig, så baksidan behövs inte). */
function blade(k: Mason, x: number, z: number, h: number, lean: number, w: number, low: THREE.Color, tip: THREE.Color): void {
  const mid: V3 = [x + lean * 0.35, h * 0.6, z + 0.004];
  const top: V3 = [x + lean, h, z - 0.01];
  const m = blend(low, tip, 0.6);
  k.poly([[x - w, -0.01, z], [x + w, -0.01, z], [mid[0] + w * 0.7, mid[1], mid[2]], [mid[0] - w * 0.7, mid[1], mid[2]]], [low, low, m, m], [UP, UP, UP, UP]);
  k.poly([[mid[0] - w * 0.7, mid[1], mid[2]], [mid[0] + w * 0.7, mid[1], mid[2]], top], [m, m, tip], [UP, UP, UP]);
}

function tuft(k: Mason, v: number): void {
  const n = [9, 12, 7][v];
  const spread = [0.06, 0.09, 0.05][v];
  const tall = [0.14, 0.12, 0.21][v];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n - 0.5;
    const x = t * 2 * spread + (k.rnd() - 0.5) * 0.02;
    const z = (k.rnd() - 0.5) * spread * 1.2;
    const g = k.tint(LUSH, 0.1);
    blade(k, x, z, tall * (0.65 + k.rnd() * 0.5) * (1 - Math.abs(t) * 0.5), t * tall * 1.1 + (k.rnd() - 0.5) * 0.04, 0.0095, mul(g, 0.78), mul(blend(g, DRY, 0.4), 1.34));
  }
}

/** Vita, gula och ljusrosa. Inte rött, blått eller lila: det är bärens och lagens färger. */
const PETALS = [c(0xf6f1e2), c(0xf0d768), c(0xf0c9c0)];

function flowers(k: Mason, v: number): void {
  const g = mul(LUSH, 0.75);
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4 + k.rnd();
    const r = 0.05 + 0.13 * Math.sqrt(i / 6);
    const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
    const h = 0.07 + k.rnd() * 0.06;
    blade(k, x, z, h, 0.01, 0.006, mul(g, 0.8), g);
    blade(k, x + 0.015, z + 0.01, h * 0.7, 0.04, 0.009, mul(g, 0.8), mul(g, 1.25));
    // Blomman: ett krus av kronblad med ljusare mitt, vänt uppåt mot kameran.
    const s = 0.021 + k.rnd() * 0.009;
    const col = k.tint(PETALS[v], 0.07);
    const top = (q: number, y: number, m: number, color: THREE.Color) =>
      k.poly(Array.from({ length: m }, (_, j) => [x + 0.01 + Math.sin((j / m) * 6.283) * q, h + y - Math.cos((j / m) * 6.283) * q * 0.35, z + Math.cos((j / m) * 6.283) * q] as V3), color, Array.from({ length: m }, () => UP));
    top(s, 0.004, 6, col);
    top(s * 0.42, 0.009, 5, v === 0 ? c(0xe8b93e) : mul(col, 0.72));
  }
}

function fern(k: Mason): void {
  const base = c(0x55793a);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 6.283 + (k.rnd() - 0.5) * 0.5;
    const l = 0.13 + k.rnd() * 0.06;
    const [s, q] = [Math.sin(a), Math.cos(a)];
    const at = (d: number, w: number, y: number): V3 => [s * d + q * w, y, q * d - s * w];
    const g = k.tint(base, 0.12);
    k.poly([at(0.01, 0, 0.01), at(l * 0.55, 0.032, 0.085), at(l, 0, 0.045), at(l * 0.55, -0.032, 0.085)], [mul(g, 0.6), g, mul(g, 1.25), g], [UP, UP, UP, UP]);
  }
}

function pebbles(k: Mason, v: number): void {
  const n = [3, 5][v];
  for (let i = 0; i < n; i++) {
    const a = i * 2.3 + k.rnd();
    const r = 0.03 + 0.035 * i;
    k.rock(Math.sin(a) * r, -0.008, Math.cos(a) * r, (v ? 0.022 : 0.036) + k.rnd() * 0.02, k.tint(blend(P.field, P.white, 0.2), 0.1));
  }
}

/** Ritar småsaken look (t.ex. "tuft1") till modellnyckeln "decor:look:0:0". */
export function decorModel(k: Mason, look: string): void {
  const v = Number(look.slice(-1));
  if (look.startsWith('tuft')) tuft(k, v);
  else if (look.startsWith('flower')) flowers(k, v);
  else if (look.startsWith('fern')) fern(k);
  else pebbles(k, v);
}

export interface Decor {
  key: string;
  x: number;
  z: number;
  yaw: number;
  scale: number;
  tint: THREE.Color;
}

const WHITE = c(0xffffff);

/** Vad som växer eller ligger i en ruta. Samma ruta ger alltid samma svar. */
export function decorAt(ground: Ground, tx: number, tz: number): Decor[] {
  const out: Decor[] = [];
  // Tuvor växer i sjok och blommor på ängar, så att det finns lugna ytor emellan.
  const lush = valueNoise(tx / 3.7, tz / 3.7, 51);
  const meadow = valueNoise(tx / 7, tz / 7, 52);
  for (let i = 0; i < 3; i++) {
    const h = (seed: number) => hash2(tx * 3 + i, tz, seed);
    const [x, z] = [tx + h(61), tz + h(62)];
    const s = ground.at(x, z);
    const [p, q] = [h(63), h(64)];
    let look: string | null = null;
    let tint = WHITE;
    if (s.gravel > 0.3) look = p < 0.3 ? `pebble${q < 0.5 ? 0 : 1}` : null;
    else if (s.dirt > 0.55) look = p < 0.1 ? `pebble${q < 0.3 ? 0 : 1}` : null;
    else if (s.forest > 0.45) look = p < 0.2 ? 'fern0' : p < 0.28 ? 'pebble0' : null;
    else if (meadow > 0.68 && p < 0.26) look = `flower${q < 0.6 ? 0 : q < 0.85 ? 1 : 2}`;
    else if (p < 0.1 + 0.55 * Math.max(0, lush - 0.35) + (s.dirt > 0.3 ? 0.3 : 0)) look = `tuft${Math.floor(q * 3)}`;
    if (!look) continue;
    if (look.startsWith('tuft')) tint = new THREE.Color().lerpColors(LUSH, DRY, s.dry).multiply(new THREE.Color(1 / LUSH.r, 1 / LUSH.g, 1 / LUSH.b));
    out.push({ key: `decor:${look}:0:0`, x, z, yaw: look[0] === 'p' || look === 'fern0' ? h(65) * 6.28 : (h(65) - 0.5) * 0.9, scale: 0.8 + h(66) * 0.5, tint });
  }
  return out;
}
