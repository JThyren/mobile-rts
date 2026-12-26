// Vapen, sköldar och färger som människor och ryttare delar. Varje del ritas runt sitt grepp
// (m.origin = handen): vapnets skaft går längs +y, klingans egg och sköldens utsida mot +z.

import * as THREE from 'three';
import { Mesher, type V3 } from './mesher';

const c = (hex: number): THREE.Color => new THREE.Color(hex);

export const COLOR = {
  skin: [c(0xe3b48c), c(0xcf9a70), c(0xeabf9b)],
  hair: [c(0x4a3020), c(0x2a1d16), c(0x9a6a38), c(0x7a4a28)],
  linen: c(0xddd0b0), wool: c(0x9a8767), brown: c(0x6b5038), leather: c(0x6a4527), leatherDark: c(0x3f2a1c),
  steel: c(0xb4babf), steelDark: c(0x80878d), mail: c(0x6f767c), iron: c(0x565c62), gold: c(0xd9ae4a),
  wood: c(0x8f6538), woodDark: c(0x6a4828), straw: c(0xdcc078), strawDark: c(0xb8975a), dark: c(0x1d1815), white: c(0xefe8da),
};

export interface TeamColors {
  main: THREE.Color;
  light: THREE.Color;
  dark: THREE.Color;
}
export const teamColors = (hex: number): TeamColors => {
  const main = c(hex);
  return { main, light: main.clone().lerp(c(0xffffff), 0.16), dark: main.clone().multiplyScalar(0.6) };
};

/** Ritar en del runt en annan punkt (handen, axeln …). */
export function at(m: Mesher, origin: THREE.Vector3 | V3, draw: () => void): void {
  const before = m.origin;
  m.origin = origin instanceof THREE.Vector3 ? [origin.x, origin.y, origin.z] : origin;
  draw();
  m.origin = before;
}

/** Vågrät ellips (kroppsdelar som går uppåt): höjd, z-mitt, halva bredden, halva djupet. */
export const ell = (y: number, z: number, w: number, d: number, x = 0): { c: V3; u: V3; v: V3 } => ({ c: [x, y, z], u: [0, 0, d], v: [w, 0, 0] });

export function sword(m: Mesher, bone: string, len: number, w: number): void {
  m.limb([[0, -0.13, 0, 0.022], [0, 0.05, 0, 0.02]], 5, COLOR.leatherDark, bone);
  m.ball([0, -0.16, 0], [0.032, 0.032, 0.032], 6, COLOR.gold, bone);
  m.box([0, 0.06, 0], [0.04, 0.035, 0.24], COLOR.steelDark, bone);
  m.limb([[0, 0.07, 0, w], [0, len * 0.8, 0, w * 0.82], [0, len, 0, 0.004]], 4, COLOR.steel, bone, 0.28);
}

/** Tvåhandssvärd: handtaget räcker till två händer under greppet, bred parerstång. */
export function greatsword(m: Mesher, bone: string, len: number, w: number, fittings: THREE.Color): void {
  m.limb([[0, -0.32, 0, 0.018], [0, -0.14, 0, 0.022], [0, 0.05, 0, 0.022]], 6, COLOR.leatherDark, bone);
  m.ball([0, -0.35, 0], [0.04, 0.042, 0.04], 7, fittings, bone);
  m.limb([[0, 0.085, -0.19, 0.014], [0, 0.06, -0.09, 0.02], [0, 0.06, 0.09, 0.02], [0, 0.085, 0.19, 0.014]], 5, fittings, bone);
  m.limb([[0, 0.07, 0, w * 0.8], [0, 0.17, 0, w], [0, len * 0.84, 0, w * 0.78], [0, len, 0, 0.004]], 4, COLOR.steel, bone, 0.26);
}

/** Hellebard: skaft, lång spets, yxblad framåt och hake bakåt, vimpel under huvudet. */
export function halberd(m: Mesher, bone: string, below: number, above: number, tassel: THREE.Color): void {
  m.limb([[0, -below, 0, 0.016], [0, -below + 0.05, 0, 0.022], [0, 0, 0, 0.024], [0, above, 0, 0.02]], 6, COLOR.woodDark, bone);
  m.limb([[0, above - 0.36, 0, 0.026], [0, above + 0.03, 0, 0.03]], 6, COLOR.steelDark, bone);
  m.limb([[0, above, 0, 0.026], [0, above + 0.1, 0, 0.04], [0, above + 0.42, 0, 0.002]], 5, COLOR.steel, bone, 0.6);
  m.loft([[0.015, 0.024, 0.075, 0.075], [0.09, 0.02, 0.09, 0.09], [0.2, 0.013, 0.17, 0.17], [0.27, 0.003, 0.2, 0.2]].map(([z, t, down, up]): V3[] => {
    const y = above - 0.16;
    return [[-t, y - down, z], [t, y - down, z], [t, y + up, z], [-t, y + up, z]];
  }), () => COLOR.steel, () => [[bone, 1]]);
  m.limb([[0, above - 0.14, -0.01, 0.05], [0, above - 0.17, -0.12, 0.035], [0, above - 0.24, -0.23, 0.003]], 4, COLOR.steel, bone, 0.4);
  m.limb([[0, above - 0.35, 0, 0.034], [0, above - 0.42, 0, 0.05], [0, above - 0.56, 0, 0.03]], 7, tassel, bone);
}

export function sabre(m: Mesher, bone: string): void {
  m.limb([[0, -0.1, 0, 0.022], [0, 0.05, 0, 0.02]], 5, COLOR.leatherDark, bone);
  m.box([0, 0.055, 0.01], [0.04, 0.03, 0.18], COLOR.gold, bone);
  m.limb([[0, 0.06, 0, 0.03], [0, 0.35, 0.0, 0.036], [0, 0.6, -0.045, 0.042], [0, 0.82, -0.13, 0.03], [0, 0.92, -0.19, 0.004]], 4, COLOR.steel, bone, 0.3);
}

/** Spjut, pik eller lans: skaft från −below till +above, bladspets och ev. vimpel. */
export function spear(m: Mesher, bone: string, below: number, above: number, r: number, tip: number, pennant?: THREE.Color): void {
  m.limb([[0, -below, 0, r * 0.7], [0, -below + 0.05, 0, r], [0, 0, 0, r * 1.05], [0, above, 0, r * 0.8]], 6, COLOR.wood, bone);
  m.limb([[0, above - 0.05, 0, r], [0, above + 0.02, 0, r * 1.15], [0, above + 0.08, 0, tip * 0.24], [0, above + tip, 0, 0.002]], 6, COLOR.steel, bone, 0.7);
  if (pennant) m.limb([[0, above - 0.12, -0.01, 0.075], [0, above - 0.14, -0.16, 0.07], [0, above - 0.18, -0.34, 0.012]], 4, pennant, bone, 0.12);
}

export function roundShield(m: Mesher, bone: string, r: number, face: THREE.Color, rim: THREE.Color, wicker = false): void {
  const ring = (z: number, k: number) => ({ c: [0, 0, z] as V3, u: [0, r * k, 0] as V3, v: [r * k, 0, 0] as V3 });
  m.tube([ring(-0.015, 1), ring(0.02, 1), ring(0.03, 0.95)], 14, () => rim, () => [[bone, 1]]);
  m.tube([ring(0.03, 0.9), ring(0.031, 0.88), ring(0.05, 0.5), ring(0.06, 0.05)], 14, () => face, () => [[bone, 1]]);
  m.ball([0, 0, 0.06], [0.055, 0.055, 0.04], 7, wicker ? COLOR.strawDark : COLOR.steel, bone);
}

/** Trekantig riddarsköld: lagfärg med ljus kant, ev. ett ljust band. */
export function heaterShield(m: Mesher, bone: string, size: number, team: THREE.Color, band: THREE.Color | null): void {
  const shape: [number, number][] = [[-0.21, 0.27], [-0.1, 0.29], [0, 0.295], [0.1, 0.29], [0.21, 0.27], [0.215, 0.05], [0.16, -0.16], [0, -0.36], [-0.16, -0.16], [-0.215, 0.05]];
  const outline = (z: number, k: number): V3[] => shape.map(([x, y]) => [x * k * size, y * k * size, z - x * x * 1.6 * size]);
  const w = () => [[bone, 1]] as [string, number][];
  m.loft([outline(-0.02, 1), outline(0.015, 1), outline(0.015, 1), outline(0.017, 0.99)], () => COLOR.linen, w);
  m.loft([outline(0.012, 0.88), outline(0.03, 0.88), outline(0.03, 0.88), outline(0.032, 0.87)], () => team, w);
  if (band) m.box([0, 0.06 * size, 0.03], [0.09 * size, 0.42 * size, 0.012], band, bone);
}
