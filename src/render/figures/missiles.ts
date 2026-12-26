// Pilar, kastspjut, bultar och stenar i luften. Spetsen pekar mot +z. En aning tjockare än i
// verkligheten, så att de syns på mobilen.

import * as THREE from 'three';
import { COLOR } from './gear';
import { Mesher } from './mesher';

const SCALE = 0.42;
const made = (draw: (m: Mesher) => void): THREE.BufferGeometry => {
  const m = new Mesher({ all: 0 });
  draw(m);
  const g = m.build();
  g.deleteAttribute('skinIndex');
  g.deleteAttribute('skinWeight');
  return g.scale(SCALE, SCALE, SCALE);
};
/** Styrfjädrar: två korsade blad. */
const feathers = (m: Mesher, z: number, len: number, r: number, color: THREE.Color): void => {
  for (const flat of [0.12, 1 / 0.12]) m.limb([[0, 0, z, 0.012 * Math.min(1, flat)], [0, 0, z + len * 0.2, flat < 1 ? r : r * 0.12], [0, 0, z + len, 0.01]], 4, color, 'all', flat);
};

/** Lyser av sig själv. */
export const HOT_MATERIAL = new THREE.MeshBasicMaterial({ vertexColors: true });

export const MISSILES = {
  arrow: made((m) => {
    m.limb([[0, 0, -0.48, 0.017], [0, 0, 0.42, 0.017]], 5, COLOR.wood, 'all');
    m.limb([[0, 0, 0.38, 0.022], [0, 0, 0.42, 0.04], [0, 0, 0.56, 0.002]], 5, COLOR.steel, 'all', 0.6);
    feathers(m, -0.5, 0.2, 0.055, COLOR.white);
  }),
  javelin: made((m) => {
    m.limb([[0, 0, -0.72, 0.008], [0, 0, -0.6, 0.019], [0, 0, 0.6, 0.021]], 5, COLOR.wood, 'all');
    m.limb([[0, 0, 0.56, 0.024], [0, 0, 0.62, 0.042], [0, 0, 0.84, 0.002]], 5, COLOR.steel, 'all', 0.6);
  }),
  bolt: made((m) => {
    m.limb([[0, 0, -0.65, 0.032], [0, 0, 0.6, 0.03]], 6, COLOR.wood, 'all');
    m.limb([[0, 0, 0.55, 0.036], [0, 0, 0.62, 0.065], [0, 0, 0.88, 0.002]], 6, COLOR.steel, 'all');
    feathers(m, -0.66, 0.3, 0.1, COLOR.white);
  }),
  /** Kanontornets järnkula. */
  ball: made((m) => m.ball([0, 0, 0], [0.2, 0.2, 0.2], 8, new THREE.Color(0x35383c), 'all')),
  stone: made((m) => m.ball([0, 0, 0], [0.26, 0.23, 0.25], 8, new THREE.Color(0x9b978d), 'all')),
  /** Glödande sten (krutlära): ljusa sprickor i mörkröd skorpa. Ritas med HOT_MATERIAL. */
  hotStone: made((m) => m.ball([0, 0, 0], [0.26, 0.23, 0.25], 10, (x, y, z) => {
    const k = Math.abs(Math.sin(x * 31 + y * 9) * Math.cos(y * 27 - z * 13) + 0.4 * Math.sin(z * 37));
    return new THREE.Color(0xffe08a).lerp(new THREE.Color(0xff5a12), Math.min(1, k * 2.2)).lerp(new THREE.Color(0x8c1a06), Math.max(0, k * 1.6 - 0.7));
  }, 'all')),
};
