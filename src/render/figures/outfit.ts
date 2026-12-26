// Människornas form: kropp, kläder, hjälmar, verktyg och vapen för varje sorts enhet till fots.
//
// Kroppen är 1,75 m lång med riktiga proportioner (huvudet är en aning större, så att det syns).
// Figuren tittar mot +z: höger hand (vapnet) är −x och vänster hand (skölden, bågen) +x.

import * as THREE from 'three';
import type { UnitKind } from '../../sim/defs';
import { COLOR, at, ell, greatsword, halberd, heaterShield, roundShield, spear, sword, type TeamColors } from './gear';
import { Mesher, chain, lerp, mix, smooth, type V3, type WeightFn, type Weights } from './mesher';
import type { BoneDef } from './figure';

export type HumanKind = Extract<UnitKind,
  'villager' | 'swordsman' | 'longswordsman' | 'twoHandedSwordsman' | 'champion' | 'spearman' | 'pikeman' | 'halberdier' | 'archer' | 'crossbowman' | 'skirmisher' | 'eliteSkirmisher' | 'monk' | 'drabant' | 'eliteDrabant' | 'petard'>;

// ---------- Skelett ----------

/** Lederna i vila (vänster sida, +x). */
export const J = {
  hips: [0, 0.96, 0], chest: [0, 1.1, 0], head: [0, 1.57, 0.01],
  shoulder: [0.185, 1.44, -0.01], elbow: [0.235, 1.16, -0.02], grip: [0.26, 0.88, 0.022],
  hip: [0.095, 0.92, 0], knee: [0.095, 0.5, 0.02], ankle: [0.095, 0.085, -0.015],
} satisfies Record<string, V3>;
const right = (p: V3): V3 => [-p[0], p[1], p[2]];

const BASE: BoneDef[] = [
  ['hips', null, ...(J.hips as V3)],
  ['chest', 'hips', ...(J.chest as V3)],
  ['head', 'chest', ...(J.head as V3)],
  ['ra1', 'chest', ...right(J.shoulder as V3)], ['ra2', 'ra1', ...right(J.elbow as V3)],
  ['la1', 'chest', ...(J.shoulder as V3)], ['la2', 'la1', ...(J.elbow as V3)],
  ['rl1', 'hips', ...right(J.hip as V3)], ['rl2', 'rl1', ...right(J.knee as V3)], ['rl3', 'rl2', ...right(J.ankle as V3)],
  ['ll1', 'hips', ...(J.hip as V3)], ['ll2', 'll1', ...(J.knee as V3)], ['ll3', 'll2', ...(J.ankle as V3)],
  ['weapon', 'chest', ...right(J.grip as V3)],
  ['off', 'chest', ...(J.grip as V3)],
];
const G = J.grip as V3;
const GR = right(G);

/** Bågsträngens mitt i vila, bakom greppet. */
export const STRING_REST = -0.17;
export const TOOLS = ['axe', 'pick', 'hoe', 'hammer', 'knife', 'javelin'] as const;
/** Var bördan bärs: stockarna på höger axel, korgen framför magen. */
const LOGS: V3 = [-0.2, 1.57, 0.02];
export const BASKET: V3 = [0, 1.06, 0.33];

export const humanBones = (kind: HumanKind): BoneDef[] => {
  if (kind === 'archer') return [...BASE, ['string', 'off', G[0], G[1], G[2] + STRING_REST], ['arrow', 'off', G[0], G[1], G[2] + STRING_REST]];
  if (kind === 'villager') {
    return [
      ...BASE, ...TOOLS.map((t): BoneDef => [t, 'weapon', ...GR]),
      ['logs', 'chest', ...LOGS], ['basket', 'chest', ...BASKET],
      ['food', 'basket', ...BASKET], ['gold', 'basket', ...BASKET], ['stone', 'basket', ...BASKET],
    ];
  }
  return BASE;
};

// ---------- Kropp och kläder ----------

interface Outfit {
  skin: THREE.Color;
  hair: THREE.Color;
  torso: THREE.Color;
  sleeve: THREE.Color;
  /** Underarm (från armbågen) och hand. */
  forearm: THREE.Color;
  hand: THREE.Color;
  legs: THREE.Color;
  boots: THREE.Color;
  /** Tunikans eller kjolens fåll (m över marken), färg och kant. */
  hem: number;
  skirt: THREE.Color;
  trim: THREE.Color;
  belt: THREE.Color;
  /** Axelkrage: det man mest ser uppifrån. */
  mantle: THREE.Color | null;
  collar: THREE.Color;
  /** Skuldrornas och bålens bredd (1 = normal). */
  bulk: number;
}

const chestW: WeightFn = (_x, y) => chain(['hips', 'chest'], [[1.02, 1.2]], y);
const headW = (): Weights => [['head', 1]];

/** Axelkragen lyfts lite av armarna, så att ärmen inte sticker igenom när armen höjs. */
const mantleW: WeightFn = (x, y) => {
  const k = smooth(0.09, 0.2, Math.abs(x)) * smooth(1.52, 1.4, y) * 0.75;
  return k > 0.001 ? [['chest', 1 - k], [x < 0 ? 'ra1' : 'la1', k]] : [['chest', 1]];
};

/** Kjolens mått på höjden y: smal i midjan, över höfterna och ut mot fållen. */
function skirtAt(hem: number, y: number): { w: number; d: number } {
  const flare = lerp(0.222, 0.27, smooth(0.75, 0.15, hem));
  const w = y > 0.88 ? lerp(0.207, 0.16, smooth(0.88, 1.1, y)) : lerp(flare, 0.207, smooth(hem, 0.88, y));
  return { w, d: w * lerp(0.95, 0.76, smooth(hem, 1.09, y)) };
}
/** Tunikans kjol följer låren när figuren går. En lång kjol eller kåpa följer hela benet. */
const skirtW: WeightFn = (x, y) => {
  const k = smooth(1.02, 0.7, y) * 0.92;
  const l = smooth(-0.13, 0.13, x);
  const low = smooth(0.62, 0.36, y) * 0.8;
  const out: Weights = [['hips', 1 - k]];
  for (const [n, a] of [['r', 1 - l], ['l', l]] as const) out.push([`${n}l1`, k * a * (1 - low)], [`${n}l2`, k * a * low]);
  return out.filter((q) => q[1] > 0.001);
};
const SKIRT_ROWS = [0, 0.03, 0.031, 0.25, 0.5, 0.72, 0.88, 1];

/** Tygstycke utanpå kjolen, fram (side 1) eller bak (−1): förkläde och stola. */
function panel(m: Mesher, hem: number, from: number, to: number, angle: number, side: 1 | -1, c: THREE.Color): void {
  const row = (y: number): V3[] => {
    const q = skirtAt(hem, y);
    const arc = [-1, -0.5, 0, 0.5, 1].map((k) => k * angle);
    const at = (a: number, g: number): V3 => [Math.sin(a) * (q.w + g), y, side * Math.cos(a) * (q.d + g)];
    return [...arc.map((a) => at(a, 0.022)), ...arc.reverse().map((a) => at(a, -0.02))];
  };
  // Samma höjder som kjolens ringar, så att tygen böjs likadant.
  const ys = SKIRT_ROWS.map((k) => lerp(hem, 1.09, k)).filter((y) => y > from + 0.02 && y < to - 0.02);
  m.loft([from, ...ys, to].map(row), () => c, skirtW);
}

function buildBody(m: Mesher, o: Outfit): void {
  const b = o.bulk;
  // Ben, stövlar och fötter.
  for (const [s, n] of [[-1, 'r'], [1, 'l']] as const) {
    const leg = [`${n}l1`, `${n}l2`, `${n}l3`];
    const w: WeightFn = (_x, y) => {
      const r = smooth(-1.0, -0.84, -y);
      return [['hips', 1 - r], ...chain(leg, [[-0.57, -0.43], [-0.13, -0.07]], -y).map(([k, a]): [string, number] => [k, a * r])].filter((x) => (x[1] as number) > 0.001) as Weights;
    };
    const x = s * 0.095;
    m.limb([[s * 0.075, 1.0, 0, 0.085], [x, 0.92, 0, 0.096], [x, 0.78, 0.005, 0.086], [x, 0.63, 0.012, 0.07], [x, 0.5, 0.016, 0.06], [x, 0.39, -0.002, 0.06], [x, 0.3, -0.008, 0.055]], 8, o.legs, w);
    m.limb([[x, 0.37, 0.0, 0.05], [x, 0.35, -0.004, 0.061], [x, 0.24, -0.012, 0.052], [x, 0.12, -0.014, 0.044], [x, 0.07, -0.01, 0.052], [x, 0.045, 0.04, 0.047], [x, 0.036, 0.11, 0.043], [x, 0.03, 0.165, 0.022]], 8, o.boots,
      (px, y, z) => (z > 0.05 ? [[leg[2], 1]] : w(px, y, z)));
    m.ball([x, 0.035, -0.045], [0.04, 0.036, 0.04], 6, o.boots, leg[2]);
  }
  m.tube(SKIRT_ROWS.map((k) => {
    const y = lerp(o.hem, 1.09, k);
    const q = skirtAt(o.hem, y);
    return ell(y, 0, q.w * b, q.d * b);
  }), 14, (_x, y) => (y < lerp(o.hem, 1.09, 0.0305) ? o.trim : o.skirt), skirtW);
  // Bål och hals.
  m.tube([ell(1.03, 0, 0.152 * b, 0.115 * b), ell(1.12, 0, 0.16 * b, 0.12 * b), ell(1.26, 0.01, 0.185 * b, 0.137 * b), ell(1.38, 0.01, 0.2 * b, 0.136 * b), ell(1.46, 0.01, 0.17 * b, 0.105 * b), ell(1.505, 0.012, 0.085, 0.075), ell(1.6, 0.018, 0.06, 0.06)], 12,
    (_x, y) => (y > 1.49 ? o.skin : o.torso), (_x, y) => chain(['hips', 'chest', 'head'], [[1.02, 1.2], [1.52, 1.62]], y));
  m.tube([[1.045, 0], [1.055, 0.012], [1.095, 0.012], [1.105, 0]].map(([y, e]) => ell(y, 0, 0.165 * b + e, 0.125 * b + e)), 12, () => o.belt, chestW);
  if (o.mantle) {
    const c = o.mantle;
    m.tube([ell(1.35, 0.003, 0.272 * b, 0.172 * b), ell(1.355, 0.003, 0.272 * b, 0.172 * b), ell(1.43, 0.003, 0.26 * b, 0.162 * b), ell(1.49, 0.006, 0.2 * b, 0.135 * b), ell(1.53, 0.015, 0.1, 0.095), ell(1.585, 0.02, 0.09, 0.09)], 12, (_x, y) => (y > 1.56 ? o.collar : c), mantleW);
  }
  // Armar och händer (knutna nävar).
  for (const [s, n] of [[-1, 'r'], [1, 'l']] as const) {
    const w: WeightFn = (_x, y) => {
      const r = smooth(-1.49, -1.37, -y);
      return [['chest', 1 - r] as [string, number], ...chain([`${n}a1`, `${n}a2`], [[-1.22, -1.1]], -y).map(([k, a]): [string, number] => [k, a * r])].filter((x) => x[1] > 0.001);
    };
    m.limb([[s * 0.15 * b, 1.44, -0.01, 0.045], [s * 0.192, 1.415, -0.01, 0.058 * b], [s * 0.217, 1.3, -0.015, 0.057 * b], [s * 0.235, 1.17, -0.02, 0.05 * b], [s * 0.236, 1.15, -0.019, 0.049 * b], [s * 0.247, 1.05, -0.003, 0.046 * b], [s * 0.255, 0.94, 0.014, 0.037]], 8,
      (_x, y) => (y > 1.16 ? o.sleeve : o.forearm), w);
    m.limb([[s * 0.256, 0.95, 0.013, 0.03], [s * 0.26, 0.905, 0.02, 0.043], [s * 0.261, 0.865, 0.026, 0.04], [s * 0.26, 0.835, 0.03, 0.015]], 7, o.hand, `${n}a2`);
  }
}

function buildHead(m: Mesher, skin: THREE.Color, hair: THREE.Color, beard: boolean): void {
  m.tube([ell(1.55, 0.035, 0.05, 0.05), ell(1.6, 0.04, 0.088, 0.1), ell(1.68, 0.035, 0.108, 0.124), ell(1.78, 0.03, 0.113, 0.13), ell(1.84, 0.025, 0.088, 0.1), ell(1.865, 0.02, 0.04, 0.045)], 12,
    (_x, y, z) => ((z < 0.02 && y > 1.6) || y > 1.8 ? hair : skin), headW);
  m.limb([[0, 1.715, 0.148, 0.012], [0, 1.68, 0.177, 0.02], [0, 1.665, 0.165, 0.008]], 5, skin, 'head');
  for (const s of [-1, 1]) {
    m.box([s * 0.043, 1.713, 0.152], [0.024, 0.024, 0.014], COLOR.dark, 'head', [0, s * 0.3, 0]);
    m.box([s * 0.043, 1.742, 0.153], [0.04, 0.011, 0.016], mix(hair, COLOR.dark, 0.2), 'head', [0, s * 0.3, 0]);
    m.ball([s * 0.113, 1.69, 0.02], [0.014, 0.028, 0.02], 5, skin, 'head');
  }
  if (beard) m.tube([ell(1.515, 0.1, 0.012, 0.014), ell(1.56, 0.09, 0.06, 0.06), ell(1.62, 0.075, 0.088, 0.082), ell(1.665, 0.06, 0.1, 0.09)], 9, () => hair, headW);
}

/** Ring där höjden varierar runt om (kupade brätten, nackskydd). front är 1 framåt och −1 bakåt. */
const wavy = (y: number, z: number, w: number, d: number, dy: (front: number, side: number) => number, n = 14): V3[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return [Math.sin(a) * w, y + dy(Math.cos(a), Math.abs(Math.sin(a))), z + Math.cos(a) * d];
  });

/** Luva eller huvudduk: öppen framåt så att ansiktet syns. */
function hood(m: Mesher, c: THREE.Color, tip = false): void {
  const open = (t: number): number => (t < 0.75 ? 0.72 : t < 1.05 ? 0.95 : 1);
  m.tube([
    { ...ell(1.5, 0.0, 0.15, 0.13) }, { ...ell(1.57, 0.012, 0.122, 0.135), grow: open }, { ...ell(1.68, 0.012, 0.13, 0.15), grow: open }, { ...ell(1.775, 0.015, 0.134, 0.155), grow: open },
    { ...ell(1.8, 0.015, 0.132, 0.152) }, { ...ell(1.86, 0.0, 0.1, 0.12) }, { ...ell(1.9, -0.02, 0.035, 0.05) },
  ], 14, () => c, (_x, y) => chain(['chest', 'head'], [[1.5, 1.6]], y));
  if (tip) m.limb([[0, 1.86, -0.05, 0.075], [0, 1.83, -0.15, 0.05], [0, 1.74, -0.21, 0.008]], 7, c, 'head');
}

/** Rund hjälmkulle, ev. spetsig. */
const DOME: [number, number][] = [[1.745, 0.88], [1.75, 1], [1.79, 1], [1.86, 0.84], [1.91, 0.52], [1.935, 0.1]];
const CONE: [number, number][] = [[1.745, 0.88], [1.75, 1], [1.78, 0.99], [1.86, 0.84], [1.94, 0.53], [2.02, 0.08]];
function helmet(m: Mesher, shape: [number, number][], c: THREE.Color, rim: THREE.Color): void {
  m.tube(shape.map(([y, k]) => ell(y, 0.025, 0.14 * k, 0.156 * k)), 12, (_x, y) => (y < 1.785 ? rim : c), headW);
}
const nasal = (m: Mesher): void => m.limb([[0, 1.79, 0.172, 0.02], [0, 1.68, 0.19, 0.016]], 4, COLOR.steelDark, 'head');
/** Brynjehuva: bakom och runt ansiktet, ner över halsen. */
const coif = (m: Mesher): void => m.tube([ell(1.47, 0.0, 0.17, 0.14), ell(1.55, 0.015, 0.125, 0.13), ell(1.68, 0.015, 0.13, 0.142), ell(1.77, 0.02, 0.13, 0.145)].map((r) => ({ ...r, grow: (t: number) => (t < 0.75 ? 0.75 : 1) })), 12, () => COLOR.mail, (_x, y) => chain(['chest', 'head'], [[1.5, 1.6]], y));

const pauldrons = (m: Mesher, c: THREE.Color, k = 1): void => {
  for (const [s, n] of [[-1, 'r'], [1, 'l']] as const) m.ball([s * 0.205, 1.43, -0.005], [0.09 * k, 0.075 * k, 0.095 * k], 9, c, () => [['chest', 0.5], [`${n}a1`, 0.5]]);
};

/** Skäggyxa: långt skaft och ett brett blad som drar ner mot handen. */
function beardedAxe(m: Mesher, bone: string, len: number, edge: THREE.Color): void {
  m.limb([[0, -0.2, 0, 0.018], [0, 0.3, 0, 0.017], [0, len, 0, 0.019]], 6, COLOR.woodDark, bone);
  m.loft([[-0.05, 0.034, 0.05, 0.05], [0.03, 0.03, 0.05, 0.05], [0.12, 0.014, 0.12, 0.09], [0.2, 0.003, 0.2, 0.11]].map(([z, w, down, up]): V3[] => {
    const y = len - 0.09;
    return [[-w, y - down, z], [w, y - down, z], [w, y + up, z], [-w, y + up, z]];
  }), () => COLOR.steel, () => [[bone, 1]]);
  m.ball([0, len + 0.01, 0], [0.026, 0.02, 0.026], 6, edge, bone);
}

/** Pälskrage över axlarna. */
const furCollar = (m: Mesher, c: THREE.Color): void => {
  m.tube([ell(1.4, 0.0, 0.265, 0.185), ell(1.42, 0.0, 0.285, 0.2), ell(1.48, 0.0, 0.235, 0.17), ell(1.54, 0.005, 0.13, 0.12), ell(1.545, 0.005, 0.1, 0.09)], 13, (x, _y, z) => mix(c, COLOR.dark, 0.18 + 0.18 * Math.sin(x * 60 + z * 47)), mantleW);
};

/** Mantel på ryggen som följer med stegen. */
const cape = (m: Mesher, c: THREE.Color): void => {
  const row = (y: number, w: number, z: number): V3[] => {
    const xs = [-1, -0.5, 0, 0.5, 1];
    return [...xs.map((k): V3 => [k * w, y, z + 0.05 * k * k]), ...[...xs].reverse().map((k): V3 => [k * w, y, z + 0.03 + 0.05 * k * k])];
  };
  m.loft([row(1.46, 0.17, -0.16), row(1.3, 0.23, -0.21), row(1.0, 0.26, -0.24), row(0.7, 0.28, -0.27), row(0.42, 0.29, -0.31)], () => c, (_x, y) => chain(['hips', 'chest'], [[0.95, 1.25]], y));
};

/** Kastspjut, ritat runt greppet. */
const javelin = (m: Mesher, bone: string): void => {
  m.limb([[0, -0.62, 0, 0.006], [0, -0.55, 0, 0.013], [0, 0, 0, 0.016], [0, 0.6, 0, 0.012]], 5, COLOR.wood, bone);
  m.limb([[0, 0.56, 0, 0.016], [0, 0.64, 0, 0.028], [0, 0.8, 0, 0.002]], 5, COLOR.steel, bone, 0.6);
};

function backQuiver(m: Mesher, c: THREE.Color, tuft: THREE.Color): void {
  m.limb([[0.1, 1.1, -0.17, 0.04], [0.09, 1.12, -0.175, 0.052], [-0.09, 1.5, -0.2, 0.06], [-0.092, 1.505, -0.2, 0.05]], 8, c, 'chest');
  for (const [x, z] of [[-0.03, 0.02], [0.02, -0.02], [-0.01, -0.03], [0.03, 0.02]]) {
    m.limb([[-0.09 + x, 1.49, -0.2 + z, 0.007], [-0.125 + x, 1.58, -0.21 + z, 0.007]], 4, COLOR.wood, 'chest');
    m.limb([[-0.118 + x, 1.565, -0.208 + z, 0.02], [-0.145 + x, 1.63, -0.215 + z, 0.018]], 4, tuft, 'chest', 0.35);
  }
}

const backJavelins = (m: Mesher, n: number): void => {
  for (let i = 0; i < n; i++) {
    const o = (i - (n - 1) / 2) * 0.05;
    m.limb([[0.16 + o, 0.85, -0.17, 0.012], [-0.12 + o, 1.72, -0.19, 0.011]], 4, COLOR.wood, 'chest');
    m.limb([[-0.115 + o, 1.7, -0.19, 0.024], [-0.16 + o, 1.85, -0.195, 0.002]], 5, COLOR.steel, 'chest');
  }
  m.box([0.02, 1.28, -0.175], [0.2, 0.05, 0.05], COLOR.leather, 'chest', [0, 0, -0.3]);
};

// ---------- Varje enhet ----------

const straight = (c: THREE.Color): Pick<Outfit, 'sleeve' | 'forearm'> => ({ sleeve: c, forearm: c });

/** Antal olika utseenden (villagers: två män och två kvinnor). */
export const looks = (kind: HumanKind): number => (kind === 'villager' ? 4 : 2);

export function buildHuman(m: Mesher, kind: HumanKind, t: TeamColors, look: number): void {
  const skin = COLOR.skin[look % 3];
  const hair = COLOR.hair[look % 4];
  const base: Outfit = {
    skin, hair, torso: t.main, ...straight(t.main), hand: skin, legs: COLOR.brown, boots: COLOR.leatherDark,
    hem: 0.66, skirt: t.main, trim: t.dark, belt: COLOR.leather, mantle: t.light, collar: COLOR.linen, bulk: 1,
  };
  switch (kind) {
    case 'villager': return buildVillager(m, base, t, look);
    case 'swordsman':
      buildBody(m, { ...base, ...straight(COLOR.wool), hand: COLOR.leather, bulk: 1.04 });
      buildHead(m, skin, hair, look === 1);
      helmet(m, DOME, COLOR.steel, COLOR.steelDark);
      nasal(m);
      at(m, GR, () => sword(m, 'weapon', 0.82, 0.036));
      return at(m, G, () => roundShield(m, 'off', 0.33, t.main, COLOR.linen));
    case 'longswordsman':
      buildBody(m, { ...base, ...straight(COLOR.mail), hand: COLOR.steelDark, legs: COLOR.mail, boots: COLOR.steelDark, hem: 0.56, trim: COLOR.linen, mantle: null, bulk: 1.1 });
      buildHead(m, skin, hair, false);
      coif(m);
      helmet(m, CONE, COLOR.steel, COLOR.steelDark);
      nasal(m);
      pauldrons(m, COLOR.steel, 1.15);
      m.tube([ell(1.42, 0.01, 0.2, 0.145), ell(1.48, 0.01, 0.17, 0.125), ell(1.53, 0.012, 0.1, 0.09)], 12, () => t.light, () => [['chest', 1]]);
      at(m, GR, () => sword(m, 'weapon', 1.0, 0.042));
      return at(m, G, () => heaterShield(m, 'off', 1.3, t.main, COLOR.steel));
    case 'twoHandedSwordsman':
      // Ringbrynja under en lång vapenrock i lagfärg, salad med nackskydd och ett svärd över axeln.
      buildBody(m, { ...base, torso: t.main, ...straight(COLOR.mail), hand: COLOR.steelDark, legs: COLOR.mail, boots: COLOR.steelDark, hem: 0.44, trim: COLOR.linen, belt: COLOR.leatherDark, mantle: null, bulk: 1.12 });
      panel(m, 0.44, 0.47, 1.05, 0.2, 1, COLOR.linen);
      buildHead(m, skin, hair, look === 1);
      m.tube([ell(1.4, 0.0, 0.225, 0.16), ell(1.47, 0.0, 0.2, 0.15), ell(1.54, 0.01, 0.125, 0.12), ell(1.6, 0.012, 0.115, 0.115)].map((r, i) => ({ ...r, grow: (a: number) => (a < 0.75 && i > 2 ? 0.8 : 1) })), 12, () => COLOR.mail, mantleW);
      m.loft([
        wavy(1.68, 0.0, 0.155, 0.2, (f) => (f > 0.3 ? 0.085 : -0.07 * (1 - f))), wavy(1.74, 0.015, 0.146, 0.17, (f) => (f > 0.3 ? 0.035 : -0.01)), wavy(1.8, 0.02, 0.142, 0.158, () => 0),
        wavy(1.88, 0.015, 0.115, 0.132, () => 0), wavy(1.93, 0.01, 0.062, 0.076, () => 0), wavy(1.945, 0.01, 0.012, 0.014, () => 0),
      ], () => COLOR.steel, headW);
      m.limb([[0, 1.8, 0.175, 0.01], [0, 1.95, 0.05, 0.02], [0, 1.94, -0.05, 0.018], [0, 1.8, -0.15, 0.01]], 5, t.light, 'head', 0.8);
      pauldrons(m, COLOR.steel, 1.25);
      return at(m, GR, () => greatsword(m, 'weapon', 1.12, 0.046, COLOR.steelDark));
    case 'champion':
      // Hel rustning med guldkanter, sluten hjälm med plym, mantel i lagfärg och ett förgyllt tvåhandssvärd.
      buildBody(m, { ...base, torso: COLOR.steel, ...straight(COLOR.steel), hand: COLOR.steelDark, legs: COLOR.steel, boots: COLOR.steelDark, hem: 0.6, skirt: t.main, trim: COLOR.gold, belt: COLOR.gold, mantle: null, bulk: 1.16 });
      buildHead(m, skin, hair, false);
      cape(m, t.main);
      m.tube([ell(1.1, 0.005, 0.19, 0.15), ell(1.18, 0.015, 0.2, 0.162), ell(1.31, 0.022, 0.228, 0.178), ell(1.41, 0.015, 0.22, 0.16), ell(1.48, 0.01, 0.17, 0.125), ell(1.52, 0.012, 0.11, 0.1)], 14, (_x, y) => (y < 1.13 || y > 1.485 ? COLOR.gold : COLOR.steel), chestW);
      m.box([0, 1.3, 0.198], [0.13, 0.17, 0.012], t.main, 'chest');
      m.tube([ell(1.53, 0.02, 0.105, 0.11), ell(1.6, 0.03, 0.122, 0.142), ell(1.68, 0.04, 0.138, 0.172), ell(1.76, 0.032, 0.146, 0.172), ell(1.84, 0.02, 0.13, 0.148), ell(1.92, 0.01, 0.08, 0.095), ell(1.945, 0.01, 0.02, 0.025)], 13, () => COLOR.steel, headW);
      m.box([0, 1.735, 0.2], [0.17, 0.022, 0.02], COLOR.dark, 'head');
      m.tube([ell(1.765, 0.03, 0.15, 0.176), ell(1.785, 0.028, 0.149, 0.173)], 13, () => COLOR.gold, headW);
      for (const x of [-0.05, 0, 0.05]) m.box([x, 1.65, 0.208], [0.012, 0.05, 0.012], COLOR.dark, 'head');
      m.limb([[0, 1.92, 0.0, 0.022], [0, 2.06, -0.02, 0.06], [0, 2.05, -0.16, 0.062], [0, 1.9, -0.27, 0.04], [0, 1.74, -0.3, 0.008]], 7, t.light, 'head', 0.65);
      pauldrons(m, COLOR.steel, 1.45);
      for (const [s, n] of [[-1, 'r'], [1, 'l']] as const) m.ball([s * 0.232, 1.475, -0.005], [0.05, 0.03, 0.06], 7, COLOR.gold, () => [['chest', 0.5], [`${n}a1`, 0.5]]);
      return at(m, GR, () => greatsword(m, 'weapon', 1.14, 0.052, COLOR.gold));
    case 'spearman':
      buildBody(m, { ...base, ...straight(COLOR.linen), hand: skin });
      buildHead(m, skin, hair, look === 1);
      // Kittelhatt: bred brätte runt om.
      m.tube([[1.79, 1], [1.8, 1.02], [1.822, 0.6], [1.87, 0.55], [1.92, 0.4], [1.95, 0.05]].map(([y, k]) => ell(y, 0.025, 0.235 * k, 0.25 * k)), 14, (_x, y) => (y < 1.81 ? COLOR.steelDark : COLOR.steel), headW);
      at(m, GR, () => spear(m, 'weapon', 0.95, 1.1, 0.02, 0.24));
      return at(m, G, () => {
        // Smal, hög sköld.
        const o = (z: number, k: number): V3[] => Array.from({ length: 12 }, (_, i) => {
          const a = (i / 12) * Math.PI * 2;
          return [Math.sin(a) * 0.19 * k, Math.cos(a) * 0.34 * k, z - (Math.sin(a) * 0.19) ** 2 * 1.5];
        });
        const w = (): Weights => [['off', 1]];
        m.loft([o(-0.02, 0.5), o(-0.015, 1), o(0.015, 1), o(0.02, 0.97), o(0.02, 0.5)], () => COLOR.linen, w);
        m.loft([o(0.0, 0.88), o(0.034, 0.87), o(0.05, 0.45), o(0.055, 0.1)], () => t.main, w);
        m.ball([0, 0, 0.045], [0.05, 0.05, 0.035], 7, COLOR.steel, 'off');
      });
    case 'pikeman':
      buildBody(m, { ...base, torso: COLOR.steel, hand: COLOR.leather, legs: t.dark, hem: 0.72, skirt: t.main, trim: COLOR.linen, mantle: null, bulk: 1.05 });
      buildHead(m, skin, hair, true);
      // Bröstharnesk med rygg i mitten, halskrage och axelplåtar.
      m.tube([ell(1.08, 0.005, 0.178, 0.14), ell(1.16, 0.015, 0.183, 0.15), ell(1.3, 0.02, 0.205, 0.165), ell(1.4, 0.015, 0.2, 0.15), ell(1.47, 0.01, 0.16, 0.115), ell(1.5, 0.012, 0.1, 0.09)], 14, (_x, y) => (y < 1.1 ? COLOR.steelDark : COLOR.steel), chestW);
      pauldrons(m, t.light, 1.2);
      m.tube([ell(1.48, 0.012, 0.13, 0.115), ell(1.52, 0.015, 0.115, 0.11), ell(1.55, 0.015, 0.1, 0.1)], 10, () => t.light, () => [['chest', 1]]);
      // Morion: kupat brätte och kam.
      m.loft([wavy(1.77, 0.025, 0.2, 0.25, (f, s) => 0.09 * f * f - 0.02 * s), wavy(1.78, 0.025, 0.2, 0.25, (f, s) => 0.09 * f * f - 0.02 * s), wavy(1.79, 0.025, 0.143, 0.158, () => 0), wavy(1.87, 0.02, 0.12, 0.137, () => 0), wavy(1.94, 0.015, 0.06, 0.08, () => 0), wavy(1.955, 0.015, 0.015, 0.02, () => 0)], () => COLOR.steel, headW);
      m.limb([[0, 1.8, 0.17, 0.012], [0, 1.93, 0.13, 0.04], [0, 2.0, 0.015, 0.055], [0, 1.93, -0.1, 0.04], [0, 1.8, -0.14, 0.012]], 5, COLOR.steelDark, 'head', 0.3);
      return at(m, GR, () => spear(m, 'weapon', 1.15, 2.0, 0.022, 0.26, t.main));
    case 'halberdier':
      // Bröstharnesk över puffärmar i två färger, bred barett med vit fjäder och hellebard.
      buildBody(m, { ...base, torso: COLOR.steel, sleeve: t.light, forearm: COLOR.white, hand: COLOR.leather, legs: COLOR.white, boots: COLOR.leatherDark, hem: 0.68, skirt: t.main, trim: COLOR.white, belt: COLOR.gold, mantle: null, bulk: 1.08 });
      buildHead(m, skin, hair, true);
      m.tube([ell(1.08, 0.005, 0.182, 0.144), ell(1.16, 0.015, 0.188, 0.155), ell(1.3, 0.02, 0.21, 0.17), ell(1.4, 0.015, 0.205, 0.154), ell(1.47, 0.01, 0.165, 0.12), ell(1.51, 0.012, 0.105, 0.095)], 14, (_x, y) => (y < 1.1 || y > 1.475 ? COLOR.gold : COLOR.steel), chestW);
      for (const [s, n] of [[-1, 'r'], [1, 'l']] as const) {
        m.ball([s * 0.212, 1.4, -0.008], [0.095, 0.1, 0.1], 9, t.main, () => [['chest', 0.35], [`${n}a1`, 0.65]]);
        m.ball([s * 0.228, 1.27, -0.014], [0.078, 0.07, 0.082], 9, COLOR.white, `${n}a1`);
      }
      m.tube([ell(1.49, 0.012, 0.125, 0.115), ell(1.53, 0.015, 0.135, 0.13), ell(1.56, 0.015, 0.1, 0.1)], 11, () => COLOR.white, () => [['chest', 1]]);
      m.tube([ell(1.785, 0.015, 0.13, 0.145), ell(1.79, 0.01, 0.225, 0.235), ell(1.82, 0.0, 0.245, 0.255), ell(1.86, -0.01, 0.21, 0.22), ell(1.885, -0.015, 0.1, 0.11), ell(1.888, -0.015, 0.02, 0.02)], 14, (_x, y) => (y < 1.8 ? t.dark : t.main), headW);
      m.limb([[0.14, 1.87, 0.1, 0.012], [0.17, 1.97, 0.0, 0.045], [0.16, 2.0, -0.14, 0.055], [0.12, 1.92, -0.3, 0.012]], 6, COLOR.white, 'head', 0.5);
      return at(m, GR, () => halberd(m, 'weapon', 1.1, 1.62, t.main));
    case 'archer':
      buildBody(m, { ...base, ...straight(COLOR.wool), forearm: COLOR.leather, hem: 0.7, belt: COLOR.leatherDark });
      buildHead(m, skin, hair, look === 1);
      hood(m, t.main, true);
      backQuiver(m, COLOR.leather, COLOR.white);
      return at(m, G, () => {
        for (const s of [-1, 1]) m.limb([[0, 0, 0, 0.019], [0, s * 0.3, 0.02, 0.018], [0, s * 0.56, -0.05, 0.014], [0, s * 0.74, STRING_REST, 0.007]], 6, COLOR.woodDark, 'off', 0.8);
        m.limb([[0, -0.08, 0, 0.026], [0, 0.08, 0, 0.026]], 6, COLOR.leather, 'off');
        for (const s of [-1, 1]) m.limb([[0, s * 0.735, STRING_REST, 0.005], [0, 0, STRING_REST, 0.005]], 3, COLOR.white, (_x, y) => (Math.abs(y) < 0.1 ? [['string', 1]] : [['off', 1]]));
        // Pilen: nocken vid strängen, spetsen framåt.
        m.limb([[0, 0, STRING_REST, 0.008], [0, 0, STRING_REST + 0.72, 0.008]], 4, COLOR.wood, 'arrow');
        m.limb([[0, 0, STRING_REST + 0.7, 0.02], [0, 0, STRING_REST + 0.79, 0.002]], 4, COLOR.steel, 'arrow');
        m.limb([[0, 0, STRING_REST + 0.02, 0.024], [0, 0, STRING_REST + 0.13, 0.012]], 4, COLOR.white, 'arrow', 0.3);
      });
    case 'crossbowman':
      buildBody(m, { ...base, ...straight(COLOR.mail), hand: COLOR.leather, hem: 0.72, legs: COLOR.brown, bulk: 1.08 });
      buildHead(m, skin, hair, look === 1);
      // Salad: hjälm med långt nackskydd.
      m.loft([
        wavy(1.7, 0.01, 0.15, 0.18, (f) => (f > 0.3 ? 0.075 : -0.05 * (1 - f))), wavy(1.74, 0.02, 0.143, 0.162, (f) => (f > 0.3 ? 0.04 : -0.01)), wavy(1.8, 0.02, 0.14, 0.156, () => 0),
        wavy(1.87, 0.015, 0.115, 0.132, () => 0), wavy(1.92, 0.01, 0.065, 0.078, () => 0), wavy(1.935, 0.01, 0.012, 0.014, () => 0),
      ], () => COLOR.steel, headW);
      // Koger med skäktor vid höger höft.
      m.limb([[-0.2, 0.8, -0.05, 0.045], [-0.205, 1.0, -0.08, 0.06]], 7, COLOR.leather, 'hips');
      for (const x of [-0.03, 0, 0.03]) m.limb([[-0.205 + x, 0.98, -0.08, 0.007], [-0.21 + x, 1.06, -0.09, 0.016]], 4, COLOR.white, 'hips');
      return at(m, GR, () => {
        // Stocken längs +y, bågen tvärs över, undersidan mot +z.
        m.limb([[0, -0.34, 0.04, 0.02], [0, -0.32, 0.035, 0.04], [0, -0.05, 0.01, 0.034], [0, 0.42, 0, 0.026], [0, 0.44, 0, 0.012]], 6, COLOR.wood, 'weapon', 0.75);
        for (const s of [-1, 1]) {
          m.limb([[0, 0.38, -0.02, 0.022], [s * 0.18, 0.36, -0.02, 0.02], [s * 0.34, 0.26, -0.02, 0.01]], 5, COLOR.steelDark, 'weapon');
          m.limb([[s * 0.335, 0.262, -0.025, 0.005], [0, 0.1, -0.03, 0.005]], 3, COLOR.white, 'weapon');
        }
        m.limb([[0, 0.1, -0.035, 0.01], [0, 0.42, -0.035, 0.01], [0, 0.48, -0.035, 0.002]], 4, COLOR.steel, 'weapon');
        m.limb([[-0.05, 0.44, 0, 0.01], [0, 0.52, 0, 0.012], [0.05, 0.44, 0, 0.01]], 4, COLOR.iron, 'weapon');
      });
    case 'skirmisher':
      buildBody(m, { ...base, ...straight(skin), forearm: COLOR.leather, legs: skin, hem: 0.62 });
      buildHead(m, skin, hair, look === 1);
      helmet(m, DOME, COLOR.leather, COLOR.leatherDark);
      backJavelins(m, 3);
      at(m, GR, () => javelin(m, 'weapon'));
      return at(m, G, () => roundShield(m, 'off', 0.26, COLOR.straw, COLOR.strawDark, true));
    case 'eliteSkirmisher':
      buildBody(m, { ...base, ...straight(COLOR.wool), forearm: COLOR.leatherDark, hem: 0.6, trim: COLOR.linen, bulk: 1.05 });
      buildHead(m, skin, hair, true);
      helmet(m, CONE, COLOR.steel, COLOR.gold);
      m.limb([[0, 1.99, 0.02, 0.02], [0, 2.07, -0.02, 0.045], [0, 2.05, -0.14, 0.04], [0, 1.94, -0.22, 0.008]], 6, t.light, 'head', 0.7);
      pauldrons(m, COLOR.leather, 1.1);
      backJavelins(m, 4);
      at(m, GR, () => javelin(m, 'weapon'));
      return at(m, G, () => roundShield(m, 'off', 0.32, COLOR.linen, t.main));
    case 'drabant':
      // Ringbrynja, hjälm med glasögonskydd, stor rund sköld och skäggyxa.
      buildBody(m, { ...base, torso: COLOR.mail, ...straight(COLOR.mail), hand: COLOR.leather, legs: COLOR.wool, hem: 0.6, skirt: t.main, trim: COLOR.linen, mantle: null, bulk: 1.08 });
      buildHead(m, skin, hair, true);
      furCollar(m, COLOR.brown);
      cape(m, t.dark);
      helmet(m, CONE, COLOR.steelDark, COLOR.steel);
      nasal(m);
      at(m, GR, () => beardedAxe(m, 'weapon', 0.74, COLOR.steelDark));
      return at(m, G, () => {
        roundShield(m, 'off', 0.42, t.main, COLOR.linen);
        for (let i = 0; i < 4; i++) m.box([0, 0, 0.044], [0.05, 0.74, 0.012], COLOR.linen, 'off', [0, 0, (i * Math.PI) / 4]);
        m.ball([0, 0, 0.055], [0.085, 0.085, 0.055], 8, COLOR.steel, 'off');
      });
    case 'eliteDrabant':
      // Livdrabanten: förgylld hjälm med tagelplym, ljus päls och järnskodd sköld med guldbuckla.
      buildBody(m, { ...base, torso: COLOR.steelDark, ...straight(COLOR.mail), hand: COLOR.leatherDark, legs: COLOR.mail, boots: COLOR.steelDark, hem: 0.52, skirt: t.main, trim: COLOR.gold, belt: COLOR.gold, mantle: null, bulk: 1.14 });
      buildHead(m, skin, hair, true);
      furCollar(m, COLOR.white);
      cape(m, t.main);
      coif(m);
      helmet(m, CONE, COLOR.steel, COLOR.gold);
      nasal(m);
      m.limb([[0, 2.0, 0.02, 0.022], [0, 2.1, -0.03, 0.055], [0, 2.06, -0.17, 0.05], [0, 1.9, -0.27, 0.01]], 6, t.light, 'head', 0.6);
      at(m, GR, () => beardedAxe(m, 'weapon', 0.86, COLOR.gold));
      return at(m, G, () => {
        roundShield(m, 'off', 0.46, t.main, COLOR.steel);
        for (let i = 0; i < 4; i++) m.box([0, 0, 0.046], [0.035, 0.82, 0.012], COLOR.gold, 'off', [0, 0, (i * Math.PI) / 4]);
        m.ball([0, 0, 0.06], [0.1, 0.1, 0.065], 8, COLOR.gold, 'off');
      });
    case 'petard': {
      // Sprängaren: krutfat på ryggen med järnband och stubin, läderförkläde och en brinnande fackla.
      buildBody(m, { ...base, ...straight(COLOR.linen), forearm: COLOR.leather, hand: COLOR.leatherDark, legs: COLOR.brown, hem: 0.6, mantle: t.light, bulk: 1.02 });
      panel(m, 0.6, 0.66, 1.06, 0.7, 1, COLOR.leather);
      buildHead(m, skin, hair, look === 1);
      hood(m, t.main);
      m.limb([[-0.24, 1.2, -0.33, 0.16], [-0.235, 1.2, -0.33, 0.19], [0, 1.2, -0.33, 0.225], [0.235, 1.2, -0.33, 0.19], [0.24, 1.2, -0.33, 0.16]], 11, (x) => mix(COLOR.wood, COLOR.woodDark, Math.abs(x) > 0.236 ? 0.7 : 0.15), 'chest');
      for (const x of [-0.15, 0.15]) m.limb([[x - 0.02, 1.2, -0.33, 0.216], [x + 0.02, 1.2, -0.33, 0.216]], 11, COLOR.iron, 'chest');
      for (const s of [-1, 1]) m.limb([[s * 0.13, 1.47, -0.14, 0.022], [s * 0.14, 1.4, 0.13, 0.022], [s * 0.13, 1.18, 0.15, 0.02], [s * 0.14, 1.08, -0.12, 0.02]], 5, COLOR.leatherDark, 'chest');
      m.limb([[0.04, 1.42, -0.33, 0.014], [0.06, 1.52, -0.36, 0.014], [0.02, 1.58, -0.38, 0.01]], 5, COLOR.linen, 'chest');
      m.ball([0.02, 1.6, -0.385], [0.03, 0.03, 0.03], 6, new THREE.Color(0xffb347), 'chest');
      return at(m, GR, () => {
        m.limb([[0, -0.18, 0, 0.018], [0, 0.4, 0, 0.022]], 6, COLOR.woodDark, 'weapon');
        m.limb([[0, 0.36, 0, 0.03], [0, 0.44, 0, 0.045], [0, 0.5, 0, 0.04]], 7, COLOR.dark, 'weapon');
        m.limb([[0, 0.46, 0, 0.05], [0, 0.54, 0, 0.062], [0.01, 0.64, 0, 0.035], [0, 0.76, 0, 0.003]], 7, new THREE.Color(0xff8a2e), 'weapon');
        m.limb([[0, 0.5, 0.01, 0.03], [0, 0.56, 0.02, 0.038], [0, 0.66, 0.02, 0.003]], 6, new THREE.Color(0xffe08a), 'weapon');
      });
    }
    case 'monk': {
      const robe = new THREE.Color(0x7a5232);
      const dark = robe.clone().multiplyScalar(0.8);
      buildBody(m, { ...base, torso: robe, ...straight(robe), hand: skin, legs: dark, boots: COLOR.leather, hem: 0.1, skirt: robe, trim: dark, belt: t.light, mantle: robe, collar: dark, bulk: 1.05 });
      buildHead(m, skin, hair, look === 1);
      // Tonsur: hårkrans runt en kal hjässa. Skapular (stola) i lagfärg fram och bak, och nerfälld luva.
      m.tube([ell(1.72, 0.0, 0.122, 0.125), ell(1.78, 0.012, 0.126, 0.135), ell(1.825, 0.018, 0.112, 0.125), ell(1.835, 0.02, 0.09, 0.1)].map((r) => ({ ...r, grow: (a: number) => (a < 0.8 ? 0.85 : 1) })), 12, () => hair, headW);
      m.tube([ell(1.83, 0.02, 0.094, 0.104), ell(1.855, 0.02, 0.075, 0.085), ell(1.872, 0.02, 0.03, 0.035)], 10, () => skin, headW);
      const strip = (pts: [number, number][]): void => {
        const row = (o: number): V3[] => [...pts.map(([y, z]): V3 => [o, y, z + Math.sign(z) * 0.012]), ...[...pts].reverse().map(([y, z]): V3 => [o, y, z - Math.sign(z) * 0.03])];
        m.loft([row(-0.075), row(0.075)], () => t.main, chestW);
      };
      strip([[1.5, 0.105], [1.38, 0.17], [1.26, 0.16], [1.08, 0.142]]);
      strip([[1.5, -0.1], [1.38, -0.165], [1.26, -0.15], [1.08, -0.138]]);
      panel(m, 0.1, 0.32, 1.09, 0.42, 1, t.main);
      panel(m, 0.1, 0.32, 1.09, 0.42, -1, t.main);
      m.tube([ell(1.47, 0.0, 0.205, 0.15), ell(1.5, 0.0, 0.2, 0.15), ell(1.55, 0.0, 0.14, 0.12), ell(1.56, 0.0, 0.09, 0.08)], 12, () => t.main, () => [['chest', 1]]);
      m.limb([[0.1, 1.5, -0.1, 0.03], [0, 1.47, -0.17, 0.07], [-0.1, 1.5, -0.1, 0.03]], 7, t.main, 'chest');
      m.limb([[0.06, 1.06, 0.15, 0.013], [0.07, 0.8, 0.19, 0.012], [0.07, 0.74, 0.2, 0.02]], 5, COLOR.linen, () => [['hips', 1]]);
      return at(m, GR, () => {
        m.limb([[0, -1.0, 0, 0.016], [0, 0, 0, 0.02], [0, 0.72, 0, 0.018]], 6, COLOR.woodDark, 'weapon');
        m.box([0, 0.86, 0], [0.04, 0.3, 0.04], COLOR.gold, 'weapon');
        m.box([0, 0.9, 0], [0.2, 0.04, 0.04], COLOR.gold, 'weapon');
      });
    }
  }
}

function buildVillager(m: Mesher, base: Outfit, t: TeamColors, look: number): void {
  const woman = look % 2 === 1;
  const skin = COLOR.skin[look % 3];
  if (woman) {
    buildBody(m, { ...base, ...straight(COLOR.linen), forearm: skin, legs: COLOR.wool, boots: COLOR.leather, hem: 0.26, trim: t.dark, collar: t.main });
    // Förkläde.
    panel(m, 0.26, 0.36, 1.06, 0.68, 1, COLOR.white);
    buildHead(m, skin, base.hair, false);
    // Huvudduk i lagfärg (eller håruppsättning med band) och krage.
    if (look === 1) hood(m, t.light);
    else {
      m.tube([ell(1.58, -0.02, 0.1, 0.09), ell(1.7, -0.005, 0.124, 0.13), ell(1.79, 0.01, 0.125, 0.14), ell(1.85, 0.005, 0.1, 0.115), ell(1.88, 0, 0.04, 0.05)].map((r, i) => ({ ...r, grow: (a: number) => (a < 0.9 && i < 3 ? 0.8 : 1) })), 12, () => base.hair, headW);
      m.ball([0, 1.8, -0.15], [0.065, 0.065, 0.06], 8, base.hair, 'head');
      m.tube([ell(1.8, 0.008, 0.132, 0.147), ell(1.835, 0.006, 0.118, 0.135)], 12, () => t.light, headW);
    }
  } else {
    buildBody(m, { ...base, ...straight(COLOR.linen), forearm: skin, legs: look === 0 ? COLOR.brown : COLOR.wool, boots: COLOR.leather, hem: 0.64 });
    buildHead(m, skin, base.hair, look === 2);
    if (look === 0) {
      // Filtmössa med uppvikt kant.
      m.tube([ell(1.765, 0.02, 0.128, 0.146), ell(1.77, 0.02, 0.142, 0.16), ell(1.81, 0.02, 0.142, 0.16), ell(1.815, 0.02, 0.128, 0.146), ell(1.88, 0.0, 0.11, 0.125), ell(1.93, -0.03, 0.06, 0.07), ell(1.945, -0.05, 0.02, 0.025)], 12, (_x, y) => (y < 1.812 ? t.main : t.light), headW);
    } else {
      // Halmhatt med band i lagfärg.
      m.tube([ell(1.785, 0.02, 0.25, 0.265), ell(1.795, 0.02, 0.255, 0.27), ell(1.815, 0.02, 0.135, 0.15), ell(1.816, 0.02, 0.137, 0.152), ell(1.85, 0.02, 0.132, 0.147), ell(1.851, 0.02, 0.128, 0.143), ell(1.91, 0.015, 0.11, 0.122), ell(1.925, 0.015, 0.05, 0.055)], 14,
        (_x, y) => (y > 1.8155 && y < 1.8505 ? t.main : COLOR.straw), headW);
    }
  }

  // Verktygen: alla ligger i samma hand, bara det som används syns.
  at(m, GR, () => {
    m.limb([[0, -0.16, 0, 0.018], [0, 0.3, 0, 0.016], [0, 0.62, 0, 0.018]], 6, COLOR.wood, 'axe');
    m.loft([[-0.035, 0.03], [0.03, 0.03], [0.12, 0.012], [0.165, 0.002]].map(([z, w], i): V3[] => {
      const h = [0.04, 0.04, 0.075, 0.095][i];
      return [[-w, 0.55 - h, z], [w, 0.55 - h, z], [w, 0.55 + h, z], [-w, 0.55 + h, z]];
    }), () => COLOR.steel, () => [['axe', 1]]);
    m.limb([[0, -0.16, 0, 0.018], [0, 0.66, 0, 0.018]], 6, COLOR.wood, 'pick');
    m.limb([[0, 0.55, 0.27, 0.004], [0, 0.61, 0.13, 0.022], [0, 0.63, 0, 0.034], [0, 0.61, -0.13, 0.022], [0, 0.55, -0.27, 0.004]], 5, COLOR.steelDark, 'pick');
    m.limb([[0, -0.3, 0, 0.016], [0, 1.0, 0, 0.016]], 6, COLOR.wood, 'hoe');
    m.box([0, 0.99, 0.08], [0.17, 0.02, 0.17], COLOR.steelDark, 'hoe', [0.25, 0, 0]);
    m.limb([[0, -0.07, 0, 0.017], [0, 0.27, 0, 0.015]], 6, COLOR.wood, 'hammer');
    m.box([0, 0.27, 0.01], [0.07, 0.08, 0.17], COLOR.steelDark, 'hammer');
    m.limb([[0, -0.06, 0, 0.016], [0, 0.05, 0, 0.016]], 5, COLOR.leatherDark, 'knife');
    m.limb([[0, 0.05, 0.005, 0.022], [0, 0.17, 0.0, 0.02], [0, 0.25, 0.015, 0.002]], 4, COLOR.steel, 'knife', 0.3);
    javelin(m, 'javelin');
  });
  // Bördan: stockar på axeln eller en korg med mat, guld eller sten.
  at(m, LOGS, () => {
    const bark = new THREE.Color(0x7a5433);
    const cut = new THREE.Color(0xd2a76c);
    for (const [x, y, r, l] of [[-0.05, 0, 0.055, 0.5], [0.05, 0.01, 0.05, 0.46], [0, 0.085, 0.052, 0.48]]) {
      m.limb([[x, y, -l, r * 0.8], [x, y, -l + 0.004, r], [x, y, l - 0.004, r], [x, y, l, r * 0.8]], 7, (_x, _y, z) => (Math.abs(z) > l - 0.002 ? cut : bark), 'logs');
    }
  });
  at(m, BASKET, () => {
    m.tube([ell(-0.1, 0, 0.13, 0.11), ell(-0.02, 0, 0.165, 0.135), ell(0.06, 0, 0.18, 0.15), ell(0.09, 0, 0.19, 0.16), ell(0.09, 0, 0.165, 0.135), ell(0.03, 0, 0.15, 0.12)], 12, (_x, y) => (y > 0.055 ? COLOR.straw : COLOR.strawDark), () => [['basket', 1]]);
    const heap: V3[] = [[0, 0.1, 0], [0.085, 0.085, 0.03], [-0.085, 0.085, 0.02], [0.02, 0.09, 0.08], [-0.02, 0.09, -0.08], [0.07, 0.09, -0.06], [-0.07, 0.09, 0.075]];
    const berry = [new THREE.Color(0xb23a3a), new THREE.Color(0xd9653f), new THREE.Color(0xe0a43c)];
    heap.forEach((p, i) => {
      m.ball(p, [0.056, 0.05, 0.056], 6, berry[i % 3], 'food');
      m.ball(p, [0.062, 0.05, 0.055], 5, i % 2 ? COLOR.gold : new THREE.Color(0xf0cb5e), 'gold');
      m.ball(p, [0.064, 0.052, 0.058], 5, new THREE.Color(i % 2 ? 0x9a9a96 : 0xb2b1ab), 'stone');
    });
  });
}
