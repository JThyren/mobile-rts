// Reliken: ett förgyllt skrin format som ett litet hus, med pelare i hörnen, bågar på sidorna och ädelstenar.

import * as THREE from 'three';
import { Mason, type V3 } from '../buildings/mason';

const c = (hex: number) => new THREE.Color(hex);
const GOLD = c(0xe6b23a);
const LIGHT = c(0xffdf83);
const DARK = c(0x9a6a1c);
const RED = c(0xb8232c);
const BLUE = c(0x2f5fb0);

let geo: THREE.BufferGeometry | null = null;

/** Skrinets geometri: 0,34 brett, 0,37 högt, framsidan mot +z. */
export function relicGeometry(): THREE.BufferGeometry {
  if (geo) return geo;
  const k = new Mason(77);
  const [w, d] = [0.3, 0.19];
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.ball(x * 0.135, 0.018, z * 0.08, 0.026, DARK, 6);
  k.box(0, 0.025, 0, w + 0.04, 0.03, d + 0.04, GOLD);
  k.box(0, 0.055, 0, w, 0.13, d, c(0xc8922a));
  k.box(0, 0.18, 0, w + 0.035, 0.022, d + 0.035, LIGHT);
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.rod([x * w * 0.5, 0.05, z * d * 0.5], [x * w * 0.5, 0.185, z * d * 0.5], 0.017, 6, LIGHT);
  // Bågar med mörk botten längs långsidorna och en sten i varje.
  for (const s of [-1, 1]) {
    for (const [i, x] of [-0.09, 0, 0.09].entries()) {
      const y = 0.068;
      const arch = (r: number, z: number, col: THREE.Color) => {
        const pts: V3[] = [[-r, 0, z], [r, 0, z], [r, 0.055, z], [r * 0.6, 0.082, z], [0, 0.093, z], [-r * 0.6, 0.082, z], [-r, 0.055, z]];
        k.at(x * s, y, 0, s < 0 ? Math.PI : 0, () => k.poly(pts, col));
      };
      arch(0.037, d / 2 + 0.003, LIGHT);
      arch(0.027, d / 2 + 0.006, DARK);
      k.ball(x * s, y + 0.045, s * (d / 2 + 0.008), [0.016, 0.018, 0.01], i === 1 ? RED : BLUE, 6);
    }
  }
  // Sadeltak med ås, krön och kulor.
  const [e, r, y0, y1] = [w / 2 + 0.02, d / 2 + 0.02, 0.2, 0.31];
  for (const s of [-1, 1]) {
    const rows = 3;
    for (let i = 0; i < rows; i++) {
      const at = (t: number, x: number, lift: number): V3 => [x * s, y0 + (y1 - y0) * t + lift, s * r * (1 - t)];
      k.poly([at(i / rows, -e, 0.008), at(i / rows, e, 0.008), at((i + 1) / rows, e, 0), at((i + 1) / rows, -e, 0)], k.tint(i % 2 ? GOLD : c(0xd49e30), 0.05));
    }
    k.poly([[s * e, y0, s * r], [s * e, y0, -s * r], [s * e, y1, 0]], c(0xc8922a));
    k.ball(s * (e + 0.002), y0 + 0.04, 0, [0.012, 0.02, 0.02], RED, 6);
  }
  k.beam([-e - 0.005, y1, 0], [e + 0.005, y1, 0], 0.022, 0.022, LIGHT);
  for (const x of [-1, 1]) k.ball(x * (e + 0.005), y1 + 0.012, 0, 0.021, LIGHT, 6);
  k.ball(0, y1 + 0.03, 0, [0.03, 0.034, 0.03], RED, 7);
  geo = k.build().geometry;
  return geo;
}
