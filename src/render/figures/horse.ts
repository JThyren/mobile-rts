// Häst med ryttare: spejare, lätt ryttare och pansarryttare (och hästen i stallets hage).
//
// Modellen byggs i kod med en riktig hästs mått i meter (mankhöjd 1,6 m) och skalas till spelets
// storlek. Allt – häst, sadel och ryttare – är ETT nät med färg per hörn, så varje ryttare kostar
// bara ett ritanrop. Gången räknas fram i quadruped.ts.
//
// Hästen tittar mot +z och y är uppåt. Då är höger sida −x (vapenhanden) och vänster +x (tyglar, sköld).

import * as THREE from 'three';
import { Mesher, chain, lerp, mix, smooth, type V3, type WeightFn, type Weights } from './mesher';
import { COLOR, at, ell, heaterShield, sabre, spear, sword, teamColors, type TeamColors } from './gear';
import { FIGURE_MATERIAL, Mover, Rig, TAU, boneIndex, type BoneDef, type Figure, type FigureInput } from './figure';
import { QuadGait, buildLegs, buildTrunk, quadBones, trunkAt, type LegRing, type QuadSpec, type TrunkRing } from './quadruped';

/** Spelenheter per meter (villagern är ungefär 0,75 hög). */
export const HORSE_SCALE = 0.41;

const HORSE: QuadSpec = {
  front: { x: 0.15, shoulder: [1.36, 0.43], knee: [0.54, 0.45], fetlock: [0.2, 0.44], hoof: [0, 0.51] },
  hind: { x: 0.16, hip: [1.26, -0.5], stifle: [0.98, -0.34], hock: [0.6, -0.68], fetlock: [0.22, -0.62], hoof: [0, -0.53] },
  body: [1.2, 0], pelvis: [1.38, -0.22], neck1: [1.4, 0.5], neck2: [1.68, 0.78], head: [1.94, 0.99],
  tail: [[1.44, -0.78], [1.2, -0.9], [0.94, -0.94]],
};

const BONES: BoneDef[] = [
  ...quadBones(HORSE),
  ['rider', 'body', 0, 1.62, 0.02],
  ['rhead', 'rider', 0, 2.24, 0.03],
  ['arm', 'rider', -0.21, 2.1, 0.02],
  ['weapon', 'arm', -0.36, 1.78, 0.3],
  ['cape', 'rider', 0, 2.12, -0.12],
];
const BONE_INDEX = boneIndex(BONES);

// ---------- Hästens form ----------

/** Bålen, halsen och huvudet i ett stycke: [överkant z, y, underkant z, y, halva bredden, bredast nedtill]. */
const TRUNK: TrunkRing[] = [
  [-0.83, 1.31, -0.83, 1.13, 0.06, 0],
  [-0.79, 1.43, -0.815, 1.02, 0.17, 0],
  [-0.68, 1.53, -0.71, 0.96, 0.25, -0.05],
  [-0.52, 1.575, -0.53, 0.95, 0.28, -0.05],
  [-0.35, 1.555, -0.36, 0.955, 0.27, 0],
  [-0.18, 1.515, -0.18, 0.91, 0.28, 0.08],
  [0.0, 1.495, 0.01, 0.865, 0.29, 0.12],
  [0.16, 1.515, 0.18, 0.845, 0.28, 0.16],
  [0.3, 1.59, 0.36, 0.86, 0.25, 0.25],
  [0.42, 1.605, 0.54, 0.93, 0.235, 0.28],
  [0.52, 1.64, 0.68, 1.05, 0.21, 0.28],
  [0.61, 1.72, 0.755, 1.2, 0.165, 0.25],
  [0.71, 1.83, 0.82, 1.37, 0.125, 0.22],
  [0.81, 1.94, 0.885, 1.53, 0.1, 0.2],
  [0.91, 2.03, 0.94, 1.66, 0.088, 0.12],
  [1.01, 2.085, 0.985, 1.745, 0.084, 0],
  [1.1, 2.06, 1.03, 1.735, 0.1, -0.1],
  [1.18, 1.995, 1.1, 1.72, 0.1, -0.18],
  [1.27, 1.915, 1.2, 1.7, 0.078, -0.15],
  [1.36, 1.83, 1.29, 1.65, 0.06, -0.05],
  [1.44, 1.75, 1.37, 1.59, 0.058, 0.05],
  [1.49, 1.69, 1.42, 1.555, 0.052, 0.05],
  [1.505, 1.65, 1.46, 1.565, 0.03, 0],
];

const trunkWeights: WeightFn = (_x, y, z) => {
  if (z < 0.2) return chain(['pelvis', 'body'], [[-0.42, 0.02]], z);
  // Längs halsen mäts det framåt-uppåt, så att manken följer kroppen och strupen huvudet.
  const s = z + (y - 1.4) * 0.45;
  return chain(['body', 'neck1', 'neck2', 'head'], [[0.42, 0.72], [0.82, 1.06], [1.1, 1.24]], s);
};

const FRONT_RINGS: LegRing[] = [
  [1.42, 0.34, 0.52, 0.04, 0.1],
  [1.3, 0.31, 0.63, 0.08, 0.13],
  [1.15, 0.29, 0.68, 0.105, 0.15],
  [1.02, 0.29, 0.64, 0.105, 0.15],
  [0.91, 0.31, 0.57, 0.085, 0.15],
  [0.79, 0.355, 0.54, 0.066, 0.15],
  [0.67, 0.385, 0.515, 0.05, 0.15],
  [0.575, 0.385, 0.515, 0.052, 0.15],
  [0.5, 0.39, 0.505, 0.048, 0.15],
  [0.42, 0.395, 0.48, 0.035, 0.15],
  [0.28, 0.395, 0.48, 0.034, 0.15],
  [0.2, 0.385, 0.495, 0.043, 0.15],
  [0.13, 0.43, 0.52, 0.036, 0.15],
  [0.085, 0.435, 0.56, 0.052, 0.15],
  [0, 0.43, 0.6, 0.064, 0.15],
];
const HIND_RINGS: LegRing[] = [
  [1.4, -0.68, -0.42, 0.05, 0.1],
  [1.29, -0.76, -0.32, 0.1, 0.13],
  [1.17, -0.815, -0.25, 0.128, 0.16],
  [1.04, -0.815, -0.21, 0.127, 0.165],
  [0.92, -0.785, -0.25, 0.105, 0.165],
  [0.81, -0.755, -0.4, 0.08, 0.16],
  [0.71, -0.755, -0.53, 0.06, 0.16],
  [0.63, -0.77, -0.595, 0.052, 0.16],
  [0.55, -0.75, -0.605, 0.047, 0.16],
  [0.45, -0.705, -0.605, 0.037, 0.16],
  [0.3, -0.675, -0.58, 0.035, 0.16],
  [0.22, -0.685, -0.565, 0.044, 0.16],
  [0.14, -0.63, -0.535, 0.037, 0.16],
  [0.085, -0.62, -0.49, 0.053, 0.16],
  [0, -0.62, -0.445, 0.065, 0.16],
];

export interface Coat {
  body: number;
  belly: number;
  /** Benens nedre del, nos. */
  points: number;
  hair: number;
  /** Bläs och strumpor. */
  white: boolean;
}

/** Hästarnas färger: brun, fux och mörkbrun. Vilken en ryttare får beror på enhetens nummer. */
export const COATS: Coat[] = [
  { body: 0x9c5e36, belly: 0xb98455, points: 0x2a1c16, hair: 0x1d1512, white: false },
  { body: 0xa8602f, belly: 0xc48a55, points: 0x8a4a22, hair: 0xc08a52, white: true },
  { body: 0x6b4630, belly: 0x87603f, points: 0x1f1613, hair: 0x15100e, white: false },
];

function buildHorse(m: Mesher, coat: Coat): void {
  const cBody = new THREE.Color(coat.body);
  const cBelly = new THREE.Color(coat.belly);
  const cPoints = new THREE.Color(coat.points);
  const cHair = new THREE.Color(coat.hair);
  const cHoof = new THREE.Color(0x3a312a);
  const cWhite = new THREE.Color(0xeae2d4);
  const cDark = new THREE.Color(0x17110f);

  /** Bålens färg: ljusare mage, mörkare rygg. */
  const coatAt = (y: number, z: number): THREE.Color => {
    const low = z < 0.7 ? smooth(1.2, 0.88, y) : 0;
    const top = smooth(1.42, 1.58, y) * (z < 0.6 ? 0.16 : 0);
    return mix(mix(cBody, cBelly, low * 0.75), cPoints, top);
  };
  // Bål, hals, huvud.
  buildTrunk(m, TRUNK, 16, (x, y, z) => {
    if (z > 1.2) {
      // Mörk mule, ev. bläs mitt på nosryggen.
      const c = mix(cBody, cPoints, smooth(1.32, 1.46, z) * 0.85);
      const front = y - (3.13 - z * 1.0) > 0.0 && Math.abs(x) < 0.03;
      return coat.white && front ? cWhite : c;
    }
    return coatAt(y, z);
  }, trunkWeights);

  buildLegs(m, HORSE, TRUNK, FRONT_RINGS, HIND_RINGS, 10, (y, hind) => {
    if (y < 0.07) return cHoof;
    const c = mix(cBody, cPoints, smooth(0.78, 0.5, y));
    return hind && coat.white ? mix(c, cWhite, smooth(0.34, 0.26, y)) : c;
  });
  for (const s of [-1, 1]) {
    // Öron och ögon.
    m.limb([[s * 0.05, 2.05, 1.03, 0.034], [s * 0.062, 2.13, 1.035, 0.04], [s * 0.06, 2.24, 1.06, 0.006]], 6, (_x, y) => mix(cBody, cPoints, smooth(2.1, 2.24, y)), 'head', 0.6);
    m.limb([[s * 0.07, 1.935, 1.17, 0.018], [s * 0.092, 1.935, 1.172, 0.026], [s * 0.104, 1.935, 1.174, 0.008]], 6, cDark, 'head');
    m.limb([[s * 0.036, 1.7, 1.45, 0.006], [s * 0.052, 1.7, 1.45, 0.017], [s * 0.056, 1.695, 1.45, 0.006]], 5, cDark, 'head');
  }

  // Man: en kam längs halsen och testar som faller åt sidorna.
  const crest: [number, number][] = TRUNK.slice(9, 16).map(([tz, ty]) => [tz, ty]);
  m.tube(crest.map(([z, y], i) => {
    const h = 0.045 + 0.02 * Math.sin(i * 2.1);
    return { c: [0, y - 0.01, z] as V3, u: [0, h * 0.8, -h * 0.6] as V3, v: [0.028, 0, 0] as V3 };
  }), 6, () => cHair, trunkWeights);
  // Håret ligger som ett tunt skikt mot halsen, långt på höger sida, kort på vänster, med ojämn kant.
  for (const [side, len] of [[1, 0.3], [-1, 0.17]] as const) {
    const N = 13;
    const from = m.count;
    m.tube(Array.from({ length: N }, (_, i) => {
      const t = (i / (N - 1)) * (crest.length - 1.001);
      const k = Math.floor(t);
      const z = lerp(crest[k][0], crest[k + 1][0], t - k);
      const y = lerp(crest[k][1], crest[k + 1][1], t - k);
      const w = lerp(0.19, 0.085, t / (crest.length - 1));
      const l = (i === 0 || i === N - 1 ? 0.4 : 0.85 + (i % 2) * 0.3) * len;
      const top: V3 = [side * 0.01, y + 0.02, z];
      const end: V3 = [side * (w * 1.02 + 0.012), y - l, z - 0.05];
      return {
        c: [(top[0] + end[0]) / 2 + side * 0.03, (top[1] + end[1]) / 2, (top[2] + end[2]) / 2] as V3,
        u: [(top[0] - end[0]) / 2, (top[1] - end[1]) / 2, (top[2] - end[2]) / 2] as V3,
        v: [side * 0.028, 0.02, 0] as V3,
      };
    }), 6, (_x, y, z) => mix(cHair, cBody, 0.12 + 0.12 * Math.sin(z * 60 + y * 9)), (_x, _y, z) => {
      const c = TRUNK.slice(9, 16);
      const k = Math.max(0, c.findIndex((q) => q[0] > z + 0.02) - 1);
      return trunkWeights(0, c[k][1], z + 0.02);
    });
    m.soften(from, () => [side, 0.75, 0], () => 0.55);
  }
  // Pannlugg.
  m.limb([[0, 2.1, 1.0, 0.04], [0, 2.07, 1.12, 0.035], [0, 1.97, 1.215, 0.008]], 5, cHair, 'head');

  // Svans.
  m.limb([[0, 1.46, -0.74, 0.035], [0, 1.44, -0.83, 0.05], [0, 1.32, -0.9, 0.068], [0, 1.14, -0.94, 0.082], [0, 0.95, -0.96, 0.082], [0, 0.77, -0.97, 0.06], [0, 0.6, -0.98, 0.01]],
    8, cHair, (_x, y) => chain(['tail1', 'tail2', 'tail3'], [[-1.28, -1.1], [-1.02, -0.84]], -y));
}

// ---------- Sadel, träns och ryttare ----------

function buildTack(m: Mesher, team: THREE.Color, cloth: boolean, reins: boolean): void {
  const leather = new THREE.Color(0x5a3a22);
  const leatherDark = new THREE.Color(0x3a2618);
  const trim = new THREE.Color(0xe8d9b4);
  const iron = new THREE.Color(0x8d9296);

  // Schabrak i lagfärg med ljus kant: ligger utanpå bålen, kanterna går in i kroppen.
  // Dubbla ringar vid kanten ger en skarp gräns mellan lagfärgen och kanten.
  if (cloth) {
    const zs: [number, boolean, boolean][] = [[-0.425, true, true], [-0.42, true, false], [-0.385, true, false], [-0.384, false, false], [-0.2, false, false], [-0.05, false, false], [0.09, false, false], [0.215, false, false], [0.216, true, false], [0.25, true, false], [0.255, true, true]];
    for (const layer of [0, 1]) {
      // Lager 0 = kanten (lite längre ner åt sidorna), lager 1 = tyget i lagfärg ovanpå.
      const half = layer === 0 ? 1.98 : 1.84;
      const use = layer === 0 ? zs : zs.filter((q) => !q[1]);
      m.tube(use.map(([z, , edge], r) => {
        const s = trunkAt(TRUNK, z);
        const end = edge || (layer === 1 && (r === 0 || r === use.length - 1));
        return {
          c: [0, (s.top + s.bottom) / 2, z] as V3, u: [0, (s.top - s.bottom) / 2, 0] as V3, v: [s.w, 0, 0] as V3, wide: s.wide,
          grow: (t: number) => (t > half ? 0.8 : end ? (layer === 0 ? 0.97 : 1.05) : layer === 0 ? 1.06 : 1.075),
        };
      }), 24, () => (layer === 0 ? trim : team), trunkWeights);
    }
  }

  // Sadel med fram- och bakvalv, gjord och stigbyglar.
  m.tube([[-0.27, 1.6, 0.05, 0.14], [-0.255, 1.655, 0.08, 0.17], [-0.2, 1.635, 0.08, 0.175], [-0.05, 1.59, 0.06, 0.17], [0.1, 1.61, 0.07, 0.15], [0.17, 1.67, 0.1, 0.1], [0.195, 1.66, 0.09, 0.07]].map(([z, y, h, w]) => ({
    c: [0, y - h * 0.6, z] as V3, u: [0, h, 0] as V3, v: [w, 0, 0] as V3,
  })), 10, () => leather, () => [['body', 1]]);
  // Bröstrem.
  for (const s of [-1, 1]) {
    m.limb([[s * 0.27, 1.32, 0.24, 0.022], [s * 0.275, 1.27, 0.42, 0.022], [s * 0.225, 1.23, 0.64, 0.022], [s * 0.09, 1.21, 0.76, 0.022], [0, 1.21, 0.785, 0.022]], 5, leatherDark, 'body');
    m.limb([[s * 0.33, 1.3, 0.14, 0.012], [s * 0.36, 0.98, 0.12, 0.012]], 4, leatherDark, 'body');
    m.limb([[s * 0.3, 0.92, 0.13, 0.016], [s * 0.42, 0.92, 0.13, 0.016]], 4, iron, 'body');
    // Träns: nosgrimma, sidstycke, nackstycke och tygel till ryttarens vänstra hand.
    m.limb([[0, 1.885, 1.315, 0.012], [s * 0.07, 1.82, 1.29, 0.013], [s * 0.068, 1.73, 1.25, 0.013], [0, 1.665, 1.255, 0.012]], 4, leatherDark, 'head');
    m.limb([[0, 2.1, 1.035, 0.014], [s * 0.098, 1.98, 1.07, 0.014], [s * 0.106, 1.86, 1.13, 0.014], [s * 0.07, 1.74, 1.29, 0.014]], 4, leatherDark, 'head');
    if (reins) m.limb([[s * 0.07, 1.73, 1.3, 0.01], [s * 0.13, 1.66, 1.05, 0.01], [s * 0.15, 1.66, 0.75, 0.01], [s * 0.02 + 0.08, 1.8, 0.36, 0.01]], 4, leatherDark,
      (_x, _y, z) => chain(['rider', 'neck1', 'head'], [[0.4, 0.75], [0.8, 1.2]], z));
  }
}

/** Schabrak som täcker hela hästen ner till knäna (pansarryttaren), och täcke över halsen. */
function buildCaparison(m: Mesher, team: TeamColors): void {
  const HEM = 0.66;
  const hemAt = (z: number): number => HEM + 0.025 * Math.sin(z * 14);
  const stations: [number, number, number][] = [
    [-0.93, 1.3, 0.1], [-0.9, 1.42, 0.22], [-0.78, 1.55, 0.31], [-0.5, 1.61, 0.345], [-0.2, 1.56, 0.34], [0.1, 1.55, 0.345],
    [0.35, 1.64, 0.335], [0.55, 1.61, 0.305], [0.7, 1.46, 0.25], [0.8, 1.32, 0.17], [0.84, 1.22, 0.08], [0.845, 1.21, 0.07],
  ];
  const side = (T: number, W: number, z: number): [number, number][] => {
    const hem = hemAt(z);
    return [[0.5 * W, T - 0.035], [0.85 * W, T - 0.13], [W, T - 0.3], [1.03 * W, T - 0.52], [1.07 * W, hem + 0.1], [1.07 * W, hem + 0.098], [1.1 * W, hem]];
  };
  m.loft(stations.map(([z, T, W]) => {
    const r = side(T, W, z);
    return [[0, T, z], ...r.map(([x, y]) => [x, y, z] as V3), [0, r[6][1] + 0.05, z], ...[...r].reverse().map(([x, y]) => [-x, y, z] as V3)] as V3[];
  }), (_x, y, z) => (y < hemAt(z) + 0.099 && z < 0.842 ? COLOR.linen : team.main), (x, y, z) => {
    // Nertill följer tyget benen, så att de inte sticker igenom i galoppen.
    const k = smooth(1.15, HEM, y) * 0.62;
    const f = smooth(-0.05, 0.4, z);
    const h = smooth(-0.1, -0.5, z);
    const l = x < 0 ? ['fl1', 'hl1'] : ['fr1', 'hr1'];
    const both = Math.abs(x) < 0.02 ? 0.5 : 1;
    const base: Weights = [['pelvis', smooth(0.02, -0.42, z)], ['body', 1 - smooth(0.02, -0.42, z)]];
    const legs = k * both * (f + h);
    return [...base.map(([n, w]): [string, number] => [n, w * (1 - legs)]), [l[0], k * both * f] as [string, number], [l[1], k * both * h] as [string, number]].filter((w) => w[1] > 0.001);
  });
  // Halsen: tyget ligger runt halsen och hänger lite under strupen, ljus kant upptill.
  m.tube([[9, 1.12], [10, 1.13], [11, 1.17], [12, 1.22], [13, 1.25], [14, 1.26], [14.01, 1.28], [14.5, 1.28]].map(([i, k]) => {
    const a = TRUNK[Math.floor(i)];
    const b = TRUNK[Math.floor(i) + 1];
    const q = a.map((v, n) => lerp(v, b[n], i % 1));
    return { c: [0, (q[1] + q[3]) / 2 - 0.02, (q[0] + q[2]) / 2] as V3, u: [0, ((q[1] - q[3]) / 2) * k, ((q[0] - q[2]) / 2) * k] as V3, v: [q[4] * k * 1.04, 0, 0] as V3, wide: q[5] };
  }), 14, (_x, y, z) => (y + z * 0.9 > 2.66 ? COLOR.linen : team.main), trunkWeights);
  // Pannplåt.
  m.tube([[15.6, 1.1], [16, 1.13], [17, 1.13], [18, 1.15], [19, 1.16], [19.5, 1.1]].map(([i, k]) => {
    const a = TRUNK[Math.floor(i)];
    const b = TRUNK[Math.floor(i) + 1];
    const q = a.map((v, n) => lerp(v, b[n], i % 1));
    return {
      c: [0, (q[1] + q[3]) / 2, (q[0] + q[2]) / 2] as V3, u: [0, (q[1] - q[3]) / 2, (q[0] - q[2]) / 2] as V3, v: [q[4], 0, 0] as V3, wide: q[5],
      grow: (t: number) => (t > 1.5 ? 0.9 : k),
    };
  }), 12, () => COLOR.steel, () => [['head', 1]]);
  m.limb([[0, 2.0, 1.2, 0.03], [0, 2.07, 1.27, 0.022], [0, 2.17, 1.36, 0.004]], 6, COLOR.gold, 'head');
}

export type RiderKind = 'scout' | 'lightCavalry' | 'knight';

function buildRider(m: Mesher, kind: RiderKind, team: TeamColors): void {
  const knight = kind === 'knight';
  const light = kind === 'lightCavalry';
  const skin = COLOR.skin[0];
  const sleeve = knight || light ? COLOR.mail : team.main;
  const glove = knight ? COLOR.steelDark : COLOR.leather;
  const rider = (): Weights => [['rider', 1]];
  const rhead = (): Weights => [['rhead', 1]];

  // Ben: lår över sadeln, knä framåt, stövel (eller plåt) i stigbygeln.
  const out = knight ? 0.05 : 0;
  for (const s of [-1, 1]) {
    m.limb([[s * 0.08, 1.66, -0.06, 0.1], [s * 0.2, 1.62, 0.06, 0.105], [s * (0.325 + out), 1.42, 0.22, 0.085], [s * (0.345 + out), 1.3, 0.25, 0.07]], 8, knight ? COLOR.mail : COLOR.brown, 'body');
    const boot = knight ? COLOR.steelDark : COLOR.leatherDark;
    const x = 0.36 + out;
    m.limb([[s * (x - 0.02), 1.36, 0.25, 0.082], [s * (x - 0.01), 1.24, 0.215, 0.078], [s * x, 1.06, 0.14, 0.058], [s * x, 0.97, 0.12, 0.055], [s * x, 0.94, 0.17, 0.052], [s * x, 0.935, 0.28, 0.04], [s * x, 0.935, 0.32, 0.015]], 8, boot, 'body');
    if (knight) m.ball([s * (0.35 + out), 1.33, 0.29], [0.07, 0.07, 0.05], 7, COLOR.steel, 'body');
  }
  // Tunika (eller vapenrock) i lagfärg, kort kjol över låren, bälte.
  m.tube([ell(1.5, 0.02, 0.27, 0.21), ell(1.6, 0.01, 0.235, 0.19), ell(1.74, 0.0, 0.165, 0.125)], 10, (_x, y) => (y < 1.55 ? team.dark : team.main), () => [['rider', 0.6], ['body', 0.4]]);
  m.tube([ell(1.7, 0, 0.16, 0.12), ell(1.78, 0, 0.165, 0.125), ell(1.92, 0.01, 0.19, 0.14), ell(2.04, 0.01, 0.21, 0.14), ell(2.12, 0.01, 0.185, 0.11), ell(2.17, 0.015, 0.09, 0.08), ell(2.22, 0.02, 0.065, 0.065)], 12,
    (_x, y) => (y > 2.15 ? skin : team.main), rider);
  m.tube([ell(1.735, 0, 0.17, 0.133), ell(1.75, 0, 0.182, 0.143), ell(1.79, 0, 0.182, 0.143), ell(1.805, 0, 0.17, 0.133)], 12, () => COLOR.leather, rider);
  // Axelkrage i lagfärg: det är den man ser uppifrån, så den visar vems ryttaren är. Tunga ryttare har brynja och axelplåtar.
  if (!knight) m.tube([ell(2.05, 0.01, 0.235, 0.165), ell(2.13, 0.01, 0.2, 0.14), ell(2.2, 0.015, 0.1, 0.095), ell(2.26, 0.02, 0.09, 0.09)], 12, (_x, y) => (y > 2.24 ? (light ? COLOR.mail : COLOR.linen) : team.light), rider);
  else {
    m.tube([ell(2.1, 0.01, 0.2, 0.14), ell(2.16, 0.01, 0.15, 0.12), ell(2.22, 0.015, 0.1, 0.095), ell(2.28, 0.02, 0.095, 0.095)], 12, () => COLOR.mail, rider);
    for (const s of [-1, 1]) m.ball([s * 0.225, 2.09, 0.005], [0.095, 0.075, 0.1], 9, COLOR.steel, 'rider');
    // Ljust kors på vapenrockens bröst.
    m.box([0, 1.95, 0.145], [0.035, 0.2, 0.02], COLOR.linen, 'rider');
    m.box([0, 1.98, 0.147], [0.14, 0.035, 0.02], COLOR.linen, 'rider');
  }

  // Huvud (lite större än i verkligheten, så att det syns).
  m.tube([ell(2.21, 0.035, 0.05, 0.05), ell(2.26, 0.04, 0.09, 0.1), ell(2.34, 0.035, 0.11, 0.125), ell(2.44, 0.03, 0.115, 0.13), ell(2.5, 0.025, 0.09, 0.1)], 10,
    (_x, y, z) => (z < 0.0 && y > 2.25 ? (light ? COLOR.mail : COLOR.hair[0]) : skin), rhead);
  if (knight) {
    // Tunnhjälm med ögonspringa, förstärkt kors och plym i lagfärg.
    m.tube([ell(2.2, 0.035, 0.115, 0.135), ell(2.3, 0.035, 0.135, 0.158), ell(2.5, 0.03, 0.14, 0.16), ell(2.5, 0.03, 0.14, 0.16), ell(2.58, 0.02, 0.125, 0.14), ell(2.6, 0.02, 0.07, 0.08)], 14, () => COLOR.steel, rhead);
    m.box([0, 2.425, 0.175], [0.2, 0.026, 0.04], COLOR.dark, 'rhead');
    m.box([0, 2.38, 0.186], [0.032, 0.3, 0.024], COLOR.gold, 'rhead');
    m.limb([[0, 2.57, 0.02, 0.03], [0, 2.7, -0.0, 0.055], [0, 2.78, -0.09, 0.065], [0, 2.75, -0.22, 0.055], [0, 2.62, -0.32, 0.01]], 7, team.light, 'rhead', 0.7);
  } else {
    m.limb([[0, 2.375, 0.145, 0.012], [0, 2.34, 0.175, 0.02], [0, 2.325, 0.165, 0.008]], 5, skin, 'rhead');
    // Konisk hjälm med nässkydd; den lätta ryttaren har spets, lagfärgad tofs och ringbrynja bak.
    m.tube([ell(2.405, 0.025, 0.12, 0.136), ell(2.41, 0.025, 0.14, 0.156), ell(2.44, 0.025, 0.138, 0.154), ell(2.52, 0.02, 0.118, 0.13), ell(2.6, 0.015, 0.075, 0.08), ell(2.68, 0.01, 0.012, 0.012)], 12,
      (_x, y) => (y < 2.45 ? COLOR.steelDark : COLOR.steel), rhead);
    m.limb([[0, 2.45, 0.172, 0.02], [0, 2.34, 0.19, 0.016]], 4, COLOR.steelDark, 'rhead');
    if (light) {
      m.tube([ell(2.2, -0.02, 0.15, 0.14), ell(2.3, 0.0, 0.135, 0.135), ell(2.42, 0.015, 0.13, 0.145)].map((r) => ({ ...r, grow: (t: number) => (t < 0.9 ? 0.5 : 1) })), 12, () => COLOR.mail, rhead);
      m.limb([[0, 2.64, 0.01, 0.016], [0, 2.8, 0.01, 0.01]], 5, COLOR.gold, 'rhead');
      m.limb([[0, 2.78, 0.0, 0.03], [0, 2.79, -0.09, 0.045], [0, 2.7, -0.2, 0.008]], 5, team.light, 'rhead');
    }
  }

  // Vänster arm håller tyglarna (och skölden), höger arm vapnet.
  m.limb([[0.2, 2.1, 0.0, 0.07], [0.265, 2.0, 0.0, 0.068], [0.3, 1.86, 0.06, 0.058], [0.22, 1.8, 0.22, 0.05], [0.12, 1.8, 0.33, 0.042]], 8, sleeve, 'rider');
  m.limb([[0.13, 1.8, 0.31, 0.036], [0.085, 1.8, 0.36, 0.048], [0.05, 1.8, 0.4, 0.02]], 6, glove, 'rider');
  const armW: WeightFn = (_x, y) => [['arm', smooth(2.14, 2.02, y)], ['rider', 1 - smooth(2.14, 2.02, y)]];
  m.limb([[-0.2, 2.1, 0.0, 0.07], [-0.27, 2.0, -0.02, 0.068], [-0.33, 1.86, 0.04, 0.058], [-0.35, 1.8, 0.18, 0.05], [-0.36, 1.78, 0.27, 0.042]], 8, sleeve, armW);
  m.limb([[-0.36, 1.78, 0.25, 0.036], [-0.36, 1.78, 0.3, 0.05], [-0.36, 1.78, 0.35, 0.02]], 6, glove, 'weapon');

  const HAND: V3 = [-0.36, 1.78, 0.3];
  at(m, HAND, () => {
    if (kind === 'scout') spear(m, 'weapon', 0.75, 1.45, 0.022, 0.29, team.main);
    else if (light) sabre(m, 'weapon');
    else sword(m, 'weapon', 1.05, 0.042);
  });
  if (knight) {
    // Skölden på vänstra armen, vänd utåt-framåt.
    const from = m.count;
    heaterShield(m, 'rider', 1.25, team.main, COLOR.linen);
    m.place(from, new THREE.Matrix4().makeRotationY(1.05).setPosition(0.4, 1.84, 0.12));
  }
  if (light) {
    // Mantel i lagfärg som fladdrar i farten.
    const rows: [number, number, number][] = [[2.14, -0.09, 0.15], [2.05, -0.16, 0.21], [1.9, -0.19, 0.24], [1.74, -0.22, 0.27], [1.58, -0.26, 0.3], [1.52, -0.27, 0.3]];
    m.tube(rows.map(([y, z, w]) => ({ c: [0, y, z] as V3, u: [0, 0, 0.022] as V3, v: [w, 0, 0] as V3 })), 12, (_x, y) => (y < 1.56 ? COLOR.linen : team.main), (_x, y) => [['cape', smooth(2.12, 1.95, y)], ['rider', 1 - smooth(2.12, 1.95, y)]]);
  }
}

// ---------- Geometri per sort, lag och hästfärg ----------

/** Pansarryttaren rider en mörk stridshäst, den lätta ryttaren en skimmel. Spejarnas färg varierar. */
const BLACK: Coat = { body: 0x4a352a, belly: 0x5d4434, points: 0x1a1412, hair: 0x120e0c, white: false };
const GREY: Coat = { body: 0xb5afa5, belly: 0xcbc6bc, points: 0x6b665f, hair: 0x8a857c, white: false };

const GEOMETRY = new Map<string, THREE.BufferGeometry>();
function riderGeometry(kind: RiderKind, owner: number, teamHex: number, coat: number): THREE.BufferGeometry {
  const key = `${kind}:${owner}:${coat}`;
  let g = GEOMETRY.get(key);
  if (!g) {
    const m = new Mesher(BONE_INDEX);
    const team = teamColors(teamHex);
    buildHorse(m, kind === 'knight' ? BLACK : kind === 'lightCavalry' ? GREY : COATS[coat]);
    if (kind === 'knight') buildCaparison(m, team);
    buildTack(m, team.main, kind !== 'knight', true);
    buildRider(m, kind, team);
    g = m.build();
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.3, 0.1), 2.4);
    GEOMETRY.set(key, g);
  }
  return g;
}

/** En sadlad häst som står still (stallets hage). Ett vanligt nät utan skelett. */
export function standingHorse(teamHex: number): THREE.Mesh {
  const key = `stall:${teamHex}`;
  let g = GEOMETRY.get(key);
  if (!g) {
    const m = new Mesher(BONE_INDEX);
    buildHorse(m, COATS[1]);
    buildTack(m, new THREE.Color(teamHex), true, false);
    g = m.build();
    g.deleteAttribute('skinIndex');
    g.deleteAttribute('skinWeight');
    GEOMETRY.set(key, g);
  }
  const mesh = new THREE.Mesh(g, FIGURE_MATERIAL);
  mesh.scale.setScalar(HORSE_SCALE);
  mesh.castShadow = true;
  return mesh;
}

// ---------- Ryttaren i rörelse ----------

/** Vapnets lutning framåt i vila (radianer från lodrätt). */
const CARRY: Record<RiderKind, number> = { scout: 0.38, lightCavalry: 0.1, knight: 0.0 };
/** Pansarryttaren är lite större, som förut. */
const SIZE: Record<RiderKind, number> = { scout: 1, lightCavalry: 1.03, knight: 1.1 };

export class Horseman implements Figure {
  private rig: Rig;
  private mover: Mover;
  private gait: QuadGait;
  private aside = 0;

  constructor(private kind: RiderKind, owner: number, teamHex: number, id: number) {
    const seed = (id * 0.618034) % 1;
    const coat = kind === 'scout' ? Math.floor(((id * 0.7548776) % 1) * COATS.length) : 0;
    this.rig = new Rig(BONES, riderGeometry(kind, owner, teamHex, coat), HORSE_SCALE * SIZE[kind]);
    this.mover = new Mover(HORSE_SCALE * SIZE[kind]);
    this.gait = new QuadGait(this.rig, HORSE, this.mover, seed);
  }

  get root(): THREE.Object3D {
    return this.rig.root;
  }

  sleep(): void {
    this.mover.sleep();
  }

  dispose(): void {
    this.rig.dispose();
  }

  update(i: FigureInput): void {
    const { mover, gait, rig } = this;
    mover.update(i);
    rig.root.rotation.set(-mover.pitch, mover.yaw, mover.roll);
    gait.update(i);
    // I strid håller ryttaren åt vänster, så att två ryttare möts med svärdssidan mot varandra
    // i stället för att hästhuvudena går in i varandra.
    this.aside += ((i.fighting && mover.speed < 2.5 ? 1 : 0) - this.aside) * (1 - Math.exp(-mover.dt / 0.18));
    const left = 0.15 * this.aside;
    rig.root.position.set(Math.cos(mover.yaw) * left, 0, -Math.sin(mover.yaw) * left);
    const B = rig.bones;
    const { go, phase: p, pose } = gait;

    const s = i.sinceAttack;
    const hit = Math.max(0.12, i.strike);
    const flinch = i.sinceHit < 0.3 ? Math.sin((i.sinceHit / 0.3) * Math.PI) : 0;
    B.rider.position.y = rig.rest.rider.y + pose.rise;
    if (this.kind === 'scout') {
      // Fäller lansen och stöter när skadan landar.
      const ready = s < 2.4 ? smooth(0, 0.1, s) * (1 - smooth(1.7, 2.4, s)) : 0;
      const thrust = s < hit ? smooth(0.25 * hit, hit, s) : 1 - smooth(hit, hit + 0.35, s);
      B.rider.rotation.set(pose.lean + pose.pitch * 0.7 + thrust * 0.22 - flinch * 0.2, thrust * 0.35, 0);
      B.rhead.rotation.set(-pose.lean * 0.8 - thrust * 0.15, gait.look * 0.8 - thrust * 0.35, 0);
      B.arm.rotation.x = -0.25 * ready - thrust * 0.45 + go * 0.05 * Math.cos(TAU * (p - 0.6));
      B.arm.position.z = rig.rest.arm.z + (thrust * 0.16 - ready * 0.06);
      const level = Math.PI / 2 + 0.12;
      B.weapon.rotation.x = lerp(CARRY.scout + 0.12 * go, level - B.arm.rotation.x - B.rider.rotation.x, ready);
      return;
    }
    // Svärd och sabel: höjs när slaget är laddat, hugger ner åt höger sida när skadan landar.
    const near = i.fighting && mover.speed < 2.5 ? 1 : 0;
    const wound = s < hit ? 1 - smooth(0.15 * hit, hit, s) : near * smooth(0.55, 0.12, i.cooldown) * smooth(hit + 0.3, hit + 0.5, s);
    const cut = s < hit ? smooth(0.15 * hit, hit, s) : 1 - smooth(hit + 0.12, hit + 0.5, s);
    const ready = i.fighting ? 1 : 0;
    const armX = lerp(lerp(0, -0.35, ready), -1.75, wound) * (1 - cut) - 0.35 * cut + go * 0.05 * Math.cos(TAU * (p - 0.6));
    B.arm.rotation.set(armX, 0, -0.25 * wound + 0.12 * cut);
    B.rider.rotation.set(pose.lean + pose.pitch * 0.7 + cut * 0.25 - wound * 0.08 - flinch * 0.2, cut * 0.4 - wound * 0.35, cut * 0.16);
    B.rhead.rotation.set(-pose.lean * 0.8 - cut * 0.1, gait.look * 0.8 - cut * 0.4 + wound * 0.35, 0);
    // Klingans vinkel i världen: vilar mot axeln, pekar bakåt när den är höjd, framåt-neråt efter hugget.
    const blade = lerp(lerp(lerp(-0.35, 0.35, ready), -0.9, wound), 1.95, cut);
    B.weapon.rotation.x = blade - armX - B.rider.rotation.x;
    // Manteln fladdrar i farten.
    const wind = smooth(0.5, 6, mover.speed);
    B.cape.rotation.x = 0.05 + wind * (0.75 + 0.12 * Math.sin(TAU * p * 2)) - pose.lean * 0.5;
    B.cape.rotation.z = wind * 0.08 * Math.sin(TAU * p + 1);
  }
}
