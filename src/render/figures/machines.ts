// Belägringsvapen och träningsdockan. Måtten är i meter, som för människorna.
//
// Hjulen rullar med sträckan. Katapultens arm slår upp mot den vadderade bommen och vevas ner igen,
// ballistans bågarmar och sträng dras bakåt när den laddas. Murbräckans stock hänger i rep under taket och svänger.

import * as THREE from 'three';
import type { UnitKind } from '../../sim/defs';
import { FIGURE_MATERIAL, Mover, Rig, boneIndex, type BoneDef, type Figure, type FigureInput } from './figure';
import { COLOR, at, ell, teamColors, type TeamColors } from './gear';
import { Mesher, lerp, mix, smooth, type V3, type Weights } from './mesher';

/** Spelenheter per meter. */
const MACHINE_SCALE = 0.41;

export type MachineKind = Extract<UnitKind, 'mangonel' | 'scorpion' | 'trebuchet' | 'dummy' | 'ram' | 'cappedRam' | 'siegeRam'>;
type RamKind = Extract<MachineKind, 'ram' | 'cappedRam' | 'siegeRam'>;
const isRam = (kind: MachineKind): kind is RamKind => kind === 'ram' || kind === 'cappedRam' || kind === 'siegeRam';

const c = (hex: number): THREE.Color => new THREE.Color(hex);
const OAK = c(0x8a6540);
const OAK_DARK = c(0x64472c);
const ROPE = c(0xc9b184);

/** Ekerhjul med järnskodd ring och nav, på båda sidor om axeln (benet = hjulets mitt). */
function wheel(m: Mesher, bone: string, p: V3, r: number, w: number): void {
  const n = 12;
  at(m, p, () => {
    const len = 2 * r * Math.sin(Math.PI / n) * 1.06;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      m.box([0, Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9], [w, r * 0.2, len * 0.93], OAK, bone, [a, 0, 0]);
      m.box([0, Math.cos(a) * r * 1.0, Math.sin(a) * r * 1.0], [w * 0.8, r * 0.05, len], COLOR.iron, bone, [a, 0, 0]);
      if (i % 2 === 0) m.box([0, Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45], [w * 0.45, r * 0.8, r * 0.1], OAK_DARK, bone, [a, 0, 0]);
    }
    m.limb([[-w * 0.95, 0, 0, r * 0.12], [-w * 0.9, 0, 0, r * 0.18], [w * 0.9, 0, 0, r * 0.18], [w * 0.95, 0, 0, r * 0.12]], 8, COLOR.iron, bone);
  });
}
/** Bjälke mellan två punkter. */
function beam(m: Mesher, a: V3, b: V3, w: number, h: number, color: THREE.Color, bone = 'base'): void {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = d.length();
  const from = m.count;
  m.box([0, 0, 0], [w, len, h], color, bone);
  m.place(from, new THREE.Matrix4().compose(
    new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2),
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()),
    new THREE.Vector3(1, 1, 1),
  ));
}
/** Rep: tjockt knippe med lindning, eller en smal lina. */
function rope(m: Mesher, a: V3, b: V3, r: number, bone = 'base', turns = 0): void {
  const n = Math.max(1, turns * 2);
  m.limb(Array.from({ length: n + 1 }, (_, i): [number, number, number, number] => {
    const t = i / n;
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t), r * (turns && i % 2 ? 0.86 : 1)];
  }), turns ? 9 : 4, ROPE, bone);
}
/** Stång med vimpel i lagfärg: visar ägaren även uppifrån. */
function pennon(m: Mesher, p: V3, h: number, team: TeamColors): void {
  m.limb([[p[0], p[1], p[2], 0.022], [p[0], p[1] + h, p[2], 0.018]], 5, OAK_DARK, 'pole');
  const y = p[1] + h - 0.2;
  m.limb([[p[0], y, p[2] - 0.01, 0.19], [p[0] + 0.03, y - 0.02, p[2] - 0.3, 0.17], [p[0] - 0.02, y - 0.05, p[2] - 0.62, 0.02]], 4, team.main, 'flag', 0.1);
}

// ---------- Katapult ----------

const M_AXLE = 0.36;
const M_PIVOT: V3 = [0, 0.74, -0.05];
const M_WHEELS: [string, V3][] = [['w0', [-0.74, M_AXLE, -0.78]], ['w1', [0.74, M_AXLE, -0.78]], ['w2', [-0.74, M_AXLE, 0.78]], ['w3', [0.74, M_AXLE, 0.78]]];
const M_ARM = 1.6;
const M_REST = 0.2;
const M_FIRED = 1.86;
const M_FLAG: V3 = [0.5, 1.75, 0.42];
const MANGONEL_BONES: BoneDef[] = [
  ['base', null, 0, 0, 0],
  ...M_WHEELS.map(([n, p]): BoneDef => [n, 'base', ...p]),
  ['arm', 'base', ...M_PIVOT],
  ['stone', 'arm', 0, M_PIVOT[1] + 0.13, M_PIVOT[2] - M_ARM + 0.02],
  ['winch', 'base', 0, 0.7, -1.02],
  ['pole', 'base', ...M_FLAG], ['flag', 'pole', ...M_FLAG],
];

function buildMangonel(m: Mesher, team: TeamColors): void {
  // Ram.
  for (const s of [-1, 1]) {
    beam(m, [s * 0.55, 0.5, -1.2], [s * 0.55, 0.5, 1.2], 0.15, 0.2, OAK);
    for (const z of [-1.16, 1.16]) m.box([s * 0.55, 0.5, z], [0.17, 0.22, 0.12], COLOR.iron, 'base');
    // Sidobräda i lagfärg med ljus list.
    m.box([s * 0.6, 0.68, 0.0], [0.05, 0.2, 1.25], team.main, 'base');
    m.box([s * 0.6, 0.79, 0.0], [0.07, 0.035, 1.29], COLOR.linen, 'base');
    // Stolpar med snedsträvor fram och bak.
    beam(m, [s * 0.42, 0.55, 0.42], [s * 0.42, 1.78, 0.42], 0.13, 0.15, OAK);
    beam(m, [s * 0.42, 0.56, 1.05], [s * 0.42, 1.5, 0.47], 0.09, 0.1, OAK_DARK);
    m.box([s * 0.42, 1.45, 0.42], [0.15, 0.06, 0.17], COLOR.iron, 'base');
    // Järnbrickor som håller repknippet.
    m.limb([[s * 0.62, ...M_PIVOT.slice(1) as [number, number], 0.2], [s * 0.67, ...M_PIVOT.slice(1) as [number, number], 0.19]], 10, COLOR.iron, 'base');
  }
  for (const z of [-1.02, 0.42, 1.02]) beam(m, [-0.5, 0.5, z], [0.5, 0.5, z], 0.15, 0.13, OAK_DARK);
  for (const [, p] of M_WHEELS.filter((_, i) => i % 2 === 0)) m.limb([[-0.8, p[1], p[2], 0.045], [0.8, p[1], p[2], 0.045]], 6, COLOR.iron, 'base');
  // Tvärbommen med vaddering i lagfärg, surrad med rep.
  beam(m, [-0.56, 1.74, 0.42], [0.56, 1.74, 0.42], 0.15, 0.15, OAK);
  m.limb([[-0.27, 1.74, 0.38, 0.12], [-0.24, 1.74, 0.38, 0.16], [0.24, 1.74, 0.38, 0.16], [0.27, 1.74, 0.38, 0.12]], 9, team.main, 'base');
  for (const x of [-0.17, 0.0, 0.17]) m.limb([[x - 0.02, 1.74, 0.38, 0.17], [x + 0.02, 1.74, 0.38, 0.17]], 9, ROPE, 'base');
  // Torsionsknippet.
  rope(m, [-0.6, M_PIVOT[1], M_PIVOT[2]], [0.6, M_PIVOT[1], M_PIVOT[2]], 0.155, 'base', 6);
  // Vinschen baktill.
  for (const s of [-1, 1]) beam(m, [s * 0.46, 0.55, -1.02], [s * 0.46, 0.84, -1.02], 0.08, 0.12, OAK_DARK);
  m.limb([[-0.62, 0.7, -1.02, 0.05], [-0.45, 0.7, -1.02, 0.055], [-0.44, 0.7, -1.02, 0.075], [0.44, 0.7, -1.02, 0.075], [0.45, 0.7, -1.02, 0.055], [0.62, 0.7, -1.02, 0.05]], 8, OAK, 'winch');
  for (const s of [-1, 1]) for (const a of [0, Math.PI / 2]) m.box([s * 0.64, 0.7, -1.02], [0.035, 0.46, 0.04], OAK_DARK, 'winch', [a + 0.4, 0, 0]);
  rope(m, [-0.12, 0.7, -1.02], [0.12, 0.7, -1.02], 0.095, 'winch', 3);
  // Kastarmen med skopa och sten. Linan går från armen till vinschen.
  const [, py, pz] = M_PIVOT;
  m.limb([[0, py, pz + 0.16, 0.05], [0, py, pz + 0.12, 0.085], [0, py, pz - 0.5, 0.075], [0, py, pz - M_ARM + 0.22, 0.055], [0, py, pz - M_ARM + 0.1, 0.05]], 7, OAK, 'arm');
  for (const z of [0.35, 0.75, 1.1]) m.limb([[0, py, pz - z + 0.05, 0.085], [0, py, pz - z - 0.05, 0.08]], 8, ROPE, 'arm');
  at(m, [0, py + 0.02, pz - M_ARM + 0.02], () => {
    m.tube([ell(-0.09, 0, 0.09, 0.09), ell(-0.03, 0, 0.17, 0.17), ell(0.08, 0, 0.215, 0.215), ell(0.085, 0, 0.18, 0.18), ell(0.0, 0, 0.12, 0.12)], 11, (_x, y) => (y > 0.07 ? COLOR.iron : OAK_DARK), () => [['arm', 1]]);
    m.ball([0, 0.13, 0], [0.165, 0.155, 0.165], 8, c(0x9b978d), 'stone');
  });
  m.limb([[0.0, py - 0.03, pz - 1.0, 0.016], [0, 0.76, -1.03, 0.016]], 4, ROPE, (_x, _y, z) => [[z > -1.04 && z < -1.02 ? 'base' : 'arm', 1]]);
  for (const [n, p] of M_WHEELS) wheel(m, n, p, M_AXLE, 0.1);
  pennon(m, M_FLAG, 0.95, team);
}

// ---------- Ballista ----------

const S_AXLE = 0.43;
const S_WHEELS: [string, V3][] = [['w0', [-0.7, S_AXLE, 0]], ['w1', [0.7, S_AXLE, 0]]];
const S_Y = 1.32;
/** Bågarmarnas fäste, längd och vinkel bakåt (avfyrad och spänd). */
const S_ARM = { x: 0.3, z: 0.72, len: 0.78, rest: 0.28, drawn: 0.92 };
const tipX = (a: number): number => S_ARM.x + Math.cos(a) * S_ARM.len;
const tipZ = (a: number): number => S_ARM.z - Math.sin(a) * S_ARM.len;
const S_STRING = tipZ(S_ARM.rest);
const S_FLAG: V3 = [0.44, S_Y + 0.3, S_ARM.z];
const SCORPION_BONES: BoneDef[] = [
  ['base', null, 0, 0, 0],
  ...S_WHEELS.map(([n, p]): BoneDef => [n, 'base', ...p]),
  ['bowR', 'base', -S_ARM.x, S_Y, S_ARM.z], ['bowL', 'base', S_ARM.x, S_Y, S_ARM.z],
  ['string', 'base', 0, S_Y, S_STRING],
  ['bolt', 'base', 0, S_Y, S_STRING],
  ['winch', 'base', 0, S_Y - 0.06, -0.98],
  ['pole', 'base', ...S_FLAG], ['flag', 'pole', ...S_FLAG],
];

function buildScorpion(m: Mesher, team: TeamColors): void {
  // Kärran: axel, två bjälkar som möts i en dragstång bak.
  m.limb([[-0.78, S_AXLE, 0, 0.05], [0.78, S_AXLE, 0, 0.05]], 6, COLOR.iron, 'base');
  beam(m, [-0.5, S_AXLE + 0.08, 0], [0.5, S_AXLE + 0.08, 0], 0.15, 0.14, OAK_DARK);
  for (const s of [-1, 1]) {
    beam(m, [s * 0.38, S_AXLE + 0.12, 0.78], [s * 0.1, 0.2, -1.35], 0.11, 0.15, OAK);
    beam(m, [s * 0.32, 0.55, 0.42], [s * 0.06, 1.18, 0.12], 0.07, 0.08, OAK_DARK);
    beam(m, [s * 0.2, 0.42, -0.6], [s * 0.05, 1.12, 0.02], 0.07, 0.08, OAK_DARK);
  }
  beam(m, [-0.42, S_AXLE + 0.12, 0.72], [0.42, S_AXLE + 0.12, 0.72], 0.12, 0.12, OAK_DARK);
  m.box([0, 0.18, -1.36], [0.3, 0.1, 0.14], COLOR.iron, 'base');
  // Sköld av plankor i lagfärg framtill.
  for (let i = 0; i < 5; i++) m.box([(i - 2) * 0.225, 0.8, 0.86], [0.215, 0.56 - Math.abs(i - 2) * 0.05, 0.05], i % 2 ? team.light : team.main, 'base', [-0.12, 0, 0]);
  for (const y of [0.63, 0.95]) m.box([0, y, 0.895 - (y - 0.8) * 0.12], [1.12, 0.045, 0.03], COLOR.iron, 'base', [-0.12, 0, 0]);
  // Svängtapp och stock med ränna.
  m.limb([[0, 0.5, 0.08, 0.1], [0, 1.1, 0.08, 0.075], [0, 1.2, 0.08, 0.13], [0, 1.24, 0.08, 0.13]], 8, OAK, 'base');
  beam(m, [0, S_Y - 0.09, -1.12], [0, S_Y - 0.09, 1.0], 0.17, 0.13, OAK);
  for (const s of [-1, 1]) beam(m, [s * 0.055, S_Y - 0.015, -0.7], [s * 0.055, S_Y - 0.015, 0.98], 0.04, 0.04, OAK_DARK);
  // Ramen med två stående repknippen.
  for (const y of [S_Y - 0.28, S_Y + 0.28]) {
    beam(m, [-0.44, y, S_ARM.z], [0.44, y, S_ARM.z], 0.07, 0.24, OAK);
    for (const s of [-1, 1]) m.limb([[s * S_ARM.x, y - 0.05, S_ARM.z, 0.11], [s * S_ARM.x, y + 0.05, S_ARM.z, 0.11]], 9, COLOR.iron, 'base');
  }
  for (const s of [-1, 1]) {
    for (const x of [0.17, 0.43]) beam(m, [s * x, S_Y - 0.26, S_ARM.z], [s * x, S_Y + 0.26, S_ARM.z], 0.05, 0.16, x < 0.3 ? OAK_DARK : COLOR.iron);
    rope(m, [s * S_ARM.x, S_Y - 0.26, S_ARM.z], [s * S_ARM.x, S_Y + 0.26, S_ARM.z], 0.085, 'base', 4);
    const bone = s < 0 ? 'bowR' : 'bowL';
    const p = (k: number, r: number): [number, number, number, number] => [s * lerp(S_ARM.x, tipX(S_ARM.rest), k), S_Y, lerp(S_ARM.z, S_STRING, k), r];
    m.limb([p(-0.12, 0.03), p(0, 0.05), p(0.5, 0.04), p(0.97, 0.026), p(1.02, 0.03), p(1.06, 0.012)], 7, OAK_DARK, bone);
    m.limb([[s * tipX(S_ARM.rest), S_Y, S_STRING, 0.012], [0, S_Y, S_STRING, 0.012]], 4, ROPE, (x): Weights => [[Math.abs(x) > 0.1 ? bone : 'string', 1]]);
  }
  // Bult med järnspets och styrfjädrar.
  m.limb([[0, S_Y, S_STRING, 0.024], [0, S_Y, S_STRING + 1.1, 0.022]], 6, COLOR.wood, 'bolt');
  m.limb([[0, S_Y, S_STRING + 1.07, 0.03], [0, S_Y, S_STRING + 1.13, 0.05], [0, S_Y, S_STRING + 1.32, 0.002]], 5, COLOR.steel, 'bolt');
  for (const s of [-1, 1]) m.box([s * 0.045, S_Y + 0.02, S_STRING + 0.14], [0.08, 0.012, 0.2], COLOR.white, 'bolt', [0, 0, s * 0.4]);
  // Vinsch baktill.
  m.limb([[-0.24, S_Y - 0.06, -0.98, 0.04], [0.24, S_Y - 0.06, -0.98, 0.04]], 7, COLOR.iron, 'winch');
  for (const s of [-1, 1]) for (const a of [0, Math.PI / 2]) m.box([s * 0.25, S_Y - 0.06, -0.98], [0.03, 0.42, 0.035], OAK_DARK, 'winch', [a, 0, 0]);
  for (const [n, p] of S_WHEELS) wheel(m, n, p, S_AXLE, 0.09);
  pennon(m, S_FLAG, 0.75, team);
}

// ---------- Blida ----------

// Två lägen, som i AoE2. Ihoppackad är den en låg vagn med allt timmer hopfällt och surrat på flaket. När den ställs
// upp sänks flaket till marken, hjulen tas av, stödbenen skjuts ut och bocken reses med armen och motvikten i.

const T_AXLE = 0.34;
const T_WHEELS: [string, V3][] = [['w0', [-0.95, T_AXLE, -1.0]], ['w1', [0.95, T_AXLE, -1.0]], ['w2', [-0.95, T_AXLE, 1.0]], ['w3', [0.95, T_AXLE, 1.0]]];
/** Så långt sänks flaket när hjulen är av. */
const T_DROP = 0.37;
/** Armens lager på toppen av bocken, benens fötter (höjd, avstånd från mitten) och längd. */
const T_PIVOT: V3 = [0, 3.0, 0];
const T_FOOT = { y: 0.5, z: 1.15 };
const T_LEG = Math.hypot(T_PIVOT[1] - T_FOOT.y, T_FOOT.z);
/** Benens vinkel från lodrätt när bocken står. */
const T_SPLAY = Math.atan2(T_FOOT.z, T_PIVOT[1] - T_FOOT.y);
const T_LONG = 3.0;
const T_SHORT = 0.85;
/** Ihoppackad: lagrets plats på flaket, timrets lutning bakåt och motviktens plats. */
const T_BED: V3 = [0, 1.36, 0.5];
const T_PACKED = -0.17;
const T_BOX: V3 = [0, 1.74, 1.02];
const T_COCKED = -0.95;
const T_FIRED = 1.95;
const T_FLAG: V3 = [0.62, 0.62, -1.35];
const TREBUCHET_BONES: BoneDef[] = [
  ['base', null, 0, 0, 0],
  ...T_WHEELS.map(([n, p]): BoneDef => [n, 'base', ...p]),
  ['legF', 'base', ...T_PIVOT], ['legB', 'base', ...T_PIVOT], ['ties', 'base', ...T_PIVOT],
  ['arm', 'base', ...T_PIVOT],
  ['weight', 'base', 0, T_PIVOT[1], T_SHORT], ['straps', 'weight', 0, T_PIVOT[1], T_SHORT],
  ['sling', 'arm', 0, T_PIVOT[1], -T_LONG],
  ['stay', 'base', 0, 0.42, 0], ['lash', 'base', 0, 0.6, 0], ['ammo', 'base', 1.25, 0.39, -0.5],
  ['winch', 'base', 0, 0.72, -1.15],
  ['pole', 'base', ...T_FLAG], ['flag', 'pole', ...T_FLAG],
];
const STONE = c(0x9b978d);

function buildTrebuchet(m: Mesher, team: TeamColors): void {
  // Flaket: två långa bjälkar med tvärslåar, plankor och järnskodda ändar.
  for (const s of [-1, 1]) {
    beam(m, [s * 0.68, 0.5, -1.6], [s * 0.68, 0.5, 1.5], 0.17, 0.22, OAK);
    for (const z of [-1.56, 1.46]) m.box([s * 0.68, 0.5, z], [0.19, 0.24, 0.12], COLOR.iron, 'base');
    m.box([s * 0.79, 0.52, 0], [0.04, 0.2, 1.5], team.main, 'base');
    m.box([s * 0.79, 0.635, 0], [0.055, 0.035, 1.54], COLOR.linen, 'base');
  }
  for (const z of [-1.35, -0.5, 0.5, 1.3]) beam(m, [-0.66, 0.48, z], [0.66, 0.48, z], 0.15, 0.13, OAK_DARK);
  // Rännan där slungan ligger.
  m.box([0, 0.56, -0.7], [0.36, 0.05, 1.6], c(0x9c7a50), 'base');
  // Axlarna följer med hjulen.
  for (const [n, p] of T_WHEELS) m.limb([[0, p[1], p[2], 0.05], [p[0] * 1.05, p[1], p[2], 0.05]], 6, COLOR.iron, n);
  // Vinschen baktill.
  m.limb([[-0.85, 0.72, -1.15, 0.05], [-0.6, 0.72, -1.15, 0.055], [-0.59, 0.72, -1.15, 0.085], [0.59, 0.72, -1.15, 0.085], [0.6, 0.72, -1.15, 0.055], [0.85, 0.72, -1.15, 0.05]], 8, OAK, 'winch');
  for (const s of [-1, 1]) for (const a of [0, Math.PI / 2]) m.box([s * 0.88, 0.72, -1.15], [0.04, 0.6, 0.05], OAK_DARK, 'winch', [a + 0.4, 0, 0]);
  rope(m, [-0.16, 0.72, -1.15], [0.16, 0.72, -1.15], 0.11, 'winch', 3);
  // Bockens ben: gångjärn i toppen, så att de kan fällas ihop och ligga längs flaket.
  const [, py] = T_PIVOT;
  for (const [bone, q, x] of [['legF', 1, 0.57], ['legB', -1, 0.42]] as const) {
    const on = (t: number, side: number): V3 => [side * x, lerp(py + 0.08, T_FOOT.y - 0.06, t), q * lerp(0, T_FOOT.z, t)];
    for (const s of [-1, 1]) {
      beam(m, on(0, s), on(1, s), 0.15, 0.17, OAK, bone);
      m.box(on(1, s), [0.18, 0.12, 0.2], COLOR.iron, bone);
    }
    for (const t of [0.34, 0.86]) beam(m, on(t, -1.1), on(t, 1.1), 0.09, 0.1, OAK_DARK, bone);
  }
  // Slåar, snedsträvor och skyltar som sätts fast när bocken står.
  for (const s of [-1, 1]) {
    const x = s * 0.62;
    beam(m, [x, 1.25, 0.86], [x, 1.25, -0.86], 0.08, 0.13, OAK_DARK, 'ties');
    beam(m, [x, 1.95, 0.52], [x, 1.95, -0.52], 0.08, 0.11, OAK_DARK, 'ties');
    beam(m, [s * 0.68, 0.5, 0], [s * 0.6, py - 0.1, 0], 0.11, 0.12, OAK_DARK, 'ties');
    beam(m, [s * 1.16, 0.44, 0], [x, 1.9, 0], 0.09, 0.1, OAK_DARK, 'ties');
    m.box([x + s * 0.06, 1.6, 0], [0.03, 0.5, 0.42], team.main, 'ties');
    m.box([x + s * 0.06, 1.33, 0], [0.04, 0.05, 0.46], COLOR.gold, 'ties');
  }
  // Stödbenen: breda bjälkar tvärs under flaket, med pålar i marken.
  for (const z of [-1.05, 0, 1.05]) {
    beam(m, [-1.3, 0.44, z], [1.3, 0.44, z], 0.17, 0.14, OAK, 'stay');
    for (const s of [-1, 1]) m.limb([[s * 1.22, 0.74, z, 0.05], [s * 1.22, 0.36, z, 0.045]], 6, OAK_DARK, 'stay');
  }
  // Surrningen runt timret på flaket.
  for (const [z, y] of [[-0.35, 1.22], [-1.3, 1.06]]) {
    m.box([0, y + 0.07, z], [1.36, 0.045, 0.1], ROPE, 'lash');
    for (const s of [-1, 1]) m.box([s * 0.67, (y + 0.6) / 2 + 0.03, z], [0.045, y - 0.5, 0.1], ROPE, 'lash');
  }
  // Stenhögen bredvid, när den är uppställd.
  for (const [x, y, z, r] of [[0, 0.14, -0.2, 0.17], [0.05, 0.14, 0.14, 0.16], [0.28, 0.13, -0.04, 0.15], [0.1, 0.36, -0.03, 0.15]]) m.ball([1.25 + x, 0.39 + y, -0.5 + z], [r, r * 0.92, r], 7, STONE, 'ammo');
  // Armen: grov vid lagret, smal i spetsen, lindad med rep. Axeln sitter i armen.
  m.limb([[-0.66, py, 0, 0.06], [0.66, py, 0, 0.06]], 8, COLOR.iron, 'arm');
  m.limb([[0, py, T_SHORT + 0.12, 0.08], [0, py, T_SHORT, 0.14], [0, py, 0, 0.15], [0, py, -T_LONG * 0.5, 0.1], [0, py, -T_LONG + 0.05, 0.06], [0, py, -T_LONG, 0.03]], 8, OAK, 'arm');
  for (const z of [0.3, -0.35, -0.95, -1.6, -2.2]) m.limb([[0, py, z + 0.05, 0.155 - Math.max(0, -z) * 0.028], [0, py, z - 0.05, 0.152 - Math.max(0, -z) * 0.028]], 9, ROPE, 'arm');
  // Motvikten: järnbunden kista full med sten. Hänger fritt i järnen, eller står på flaket.
  const wz = T_SHORT;
  for (const s of [-1, 1]) beam(m, [s * 0.2, py + 0.05, wz], [s * 0.24, py - 0.5, wz], 0.06, 0.08, COLOR.iron, 'straps');
  m.box([0, py - 0.82, wz], [0.62, 0.62, 0.72], OAK_DARK, 'weight');
  for (const y of [-0.6, -1.04]) m.box([0, py + y, wz], [0.65, 0.07, 0.75], COLOR.iron, 'weight');
  for (const s of [-1, 1]) m.box([s * 0.315, py - 0.82, wz], [0.02, 0.34, 0.4], team.main, 'weight');
  for (const [x, z, r] of [[-0.14, -0.14, 0.16], [0.15, 0.08, 0.17], [-0.08, 0.18, 0.14]]) m.ball([x, py - 0.49, wz + z], [r, r * 0.8, r], 7, STONE, 'weight');
  // Slungan med stenen.
  for (const s of [-1, 1]) rope(m, [s * 0.02, py, -T_LONG], [s * 0.09, py - 0.5, -T_LONG + 0.12], 0.016, 'sling');
  m.ball([0, py - 0.56, -T_LONG + 0.12], [0.17, 0.16, 0.17], 8, STONE, 'sling');
  for (const [n, p] of T_WHEELS) wheel(m, n, p, T_AXLE, 0.12);
  pennon(m, T_FLAG, 1.3, team);
}

// ---------- Murbräckor ----------

const R_AXLE = 0.36;
const R_WHEELS: [string, V3][] = [['w0', [-0.74, R_AXLE, -0.78]], ['w1', [0.74, R_AXLE, -0.78]], ['w2', [-0.74, R_AXLE, 0.78]], ['w3', [0.74, R_AXLE, 0.78]]];
/** Takets nock och takfot (halva bredden, höjden), och hur långt det sticker ut bak och fram. */
const R_RIDGE = 2.1;
const R_EAVE = { x: 0.98, y: 1.18 };
const R_BACK = -1.34;
const R_FRONT = 1.2;
const R_LOG = 0.98;
/** Så långt svänger stocken bakåt och framåt. */
const R_PULL = -0.5;
const R_HIT = 0.55;
const R_FLAG: V3 = [0, R_RIDGE, -0.95];
const RAM_BONES: BoneDef[] = [
  ['base', null, 0, 0, 0],
  ...R_WHEELS.map(([n, p]): BoneDef => [n, 'base', ...p]),
  ['log', 'base', 0, R_LOG, 0],
  ['pole', 'base', ...R_FLAG], ['flag', 'pole', ...R_FLAG],
];

/** Tak på hjul med en stock i rep: hudar och trubbig stock, plankor och järnhuvud, eller järnplåt och spets. */
function buildRam(m: Mesher, team: TeamColors, kind: RamKind): void {
  const slope = Math.atan2(R_RIDGE - R_EAVE.y, R_EAVE.x);
  const side = Math.hypot(R_RIDGE - R_EAVE.y, R_EAVE.x);
  const iron = kind === 'siegeRam';
  // Ram, axlar och låga plankväggar.
  for (const s of [-1, 1]) {
    beam(m, [s * 0.55, 0.5, -1.22], [s * 0.55, 0.5, 1.12], 0.15, 0.19, OAK);
    for (let i = 0; i < 6; i++) m.box([s * 0.6, 0.86, -1.0 + i * 0.38], [0.05, 0.6, 0.35], i % 2 ? OAK : mix(OAK, OAK_DARK, 0.45), 'base');
    if (kind !== 'ram') m.box([s * 0.63, 0.86, -0.05], [0.04, 0.07, 2.3], COLOR.iron, 'base');
    for (const z of [-1.14, -0.05, 1.04]) {
      beam(m, [s * 0.52, 0.5, z], [s * 0.52, 1.5, z], 0.11, 0.12, OAK_DARK);
      beam(m, [s * R_EAVE.x * 0.96, R_EAVE.y, z], [0, R_RIDGE - 0.05, z], 0.09, 0.1, OAK_DARK);
    }
  }
  for (const z of [-1.14, 1.04]) beam(m, [-0.52, 0.48, z], [0.52, 0.48, z], 0.13, 0.12, OAK_DARK);
  for (const [, p] of R_WHEELS.filter((_, i) => i % 2 === 0)) m.limb([[-0.82, p[1], p[2], 0.05], [0.82, p[1], p[2], 0.05]], 6, COLOR.iron, 'base');
  beam(m, [0, R_RIDGE - 0.06, R_BACK + 0.04], [0, R_RIDGE - 0.06, R_FRONT + 0.1], 0.12, 0.12, OAK);
  // Taket. k = 0 vid nocken, 1 vid takfoten.
  const slab = (s: number, k: number, z: number, w: number, len: number, h: number, up: number, color: THREE.Color): void => {
    const x = R_EAVE.x * k + Math.sin(slope) * up;
    const y = R_RIDGE - (R_RIDGE - R_EAVE.y) * k + Math.cos(slope) * up;
    m.box([s * x, y, z], [w * side, h, len], color, 'base', [0, 0, -s * slope]);
  };
  const depth = R_FRONT - R_BACK;
  const mid = (R_FRONT + R_BACK) / 2;
  for (const s of [-1, 1]) {
    if (kind === 'ram') {
      // Överlappande djurhudar i olika bruna toner.
      slab(s, 0.5, mid, 1, depth, 0.05, 0, c(0x5a3f28));
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
        const t = ((i * 7 + j * 5 + (s > 0 ? 3 : 0)) % 5) / 4;
        slab(s, 0.27 + j * 0.47, R_BACK + 0.34 + i * 0.62 + (j ? 0.05 : -0.02), 0.52, 0.6, 0.05, 0.05 - j * 0.015, mix(c(0x74512f), c(0xa67d50), t));
      }
    } else if (kind === 'cappedRam') {
      // Grova plankor längs taket med järnband över.
      for (let j = 0; j < 5; j++) slab(s, 0.1 + j * 0.2, mid, 0.215, depth, 0.07, 0.03 - (j % 2) * 0.012, j % 2 ? c(0x94704a) : c(0xa9845a));
      for (const z of [-0.72, 0.58]) slab(s, 0.5, z, 1.02, 0.09, 0.05, 0.075, COLOR.iron);
    } else {
      // Nitade järnplåtar.
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
        const z = R_BACK + depth * (i + 0.5) / 4;
        slab(s, 0.26 + j * 0.49, z, 0.5, depth / 4 - 0.03, 0.07, 0.04, (i + j) % 2 ? c(0x8b939b) : c(0x767e87));
        for (const dz of [-0.24, 0.24]) for (const dk of [-0.19, 0.19]) slab(s, 0.26 + j * 0.49 + dk, z + dz, 0.05, 0.06, 0.04, 0.085, COLOR.steel);
      }
    }
    // Lagfärg: breda band runt taket fram och bak, och en list längs takfoten.
    for (const z of [R_BACK + 0.13, R_FRONT - 0.13]) slab(s, 0.5, z, 1.03, 0.27, 0.05, 0.1, team.main);
    slab(s, 0.97, mid, 0.09, depth + 0.02, 0.1, 0.05, iron ? COLOR.iron : team.dark);
  }
  m.box([0, R_RIDGE + 0.07, mid], [0.2, 0.09, depth + 0.02], team.main, 'base');
  // Stocken hänger i två rep.
  for (const z of [-0.62, 0.62]) {
    for (const x of [-0.13, 0.13]) m.limb([[x * 0.4, R_RIDGE - 0.1, z, 0.022], [x, R_LOG, z, 0.022]], 5, ROPE, (_x, y) => [['base', smooth(R_LOG, R_RIDGE - 0.1, y)], ['log', 1 - smooth(R_LOG, R_RIDGE - 0.1, y)]]);
    m.limb([[0, R_LOG, z - 0.07, 0.185], [0, R_LOG, z + 0.07, 0.185]], 10, ROPE, 'log');
  }
  const tip = 1.42;
  m.limb([[0, R_LOG, -1.24, 0.13], [0, R_LOG, -1.2, 0.165], [0, R_LOG, 0.4, 0.165], [0, R_LOG, tip, 0.15], [0, R_LOG, tip + 0.03, 0.1]], 10, kind === 'ram' ? c(0x9b7448) : OAK, 'log');
  if (kind === 'ram') {
    for (const z of [tip - 0.3, tip - 0.05]) m.limb([[0, R_LOG, z - 0.035, 0.178], [0, R_LOG, z + 0.035, 0.178]], 10, COLOR.iron, 'log');
  } else {
    // Järnhuvud: trubbigt med krage, eller en fyrkantig spets.
    const steel = iron ? COLOR.steel : c(0x7d858d);
    m.limb([[0, R_LOG, tip - 0.36, 0.2], [0, R_LOG, tip - 0.28, 0.2]], 10, COLOR.iron, 'log');
    if (iron) m.limb([[0, R_LOG, tip - 0.3, 0.19], [0, R_LOG, tip - 0.02, 0.26], [0, R_LOG, tip + 0.1, 0.24], [0, R_LOG, tip + 0.42, 0.02]], 4, steel, 'log');
    else m.limb([[0, R_LOG, tip - 0.3, 0.185], [0, R_LOG, tip - 0.05, 0.215], [0, R_LOG, tip + 0.1, 0.225], [0, R_LOG, tip + 0.2, 0.14], [0, R_LOG, tip + 0.22, 0.02]], 10, steel, 'log');
  }
  for (const [n, p] of R_WHEELS) wheel(m, n, p, R_AXLE, 0.13);
  pennon(m, R_FLAG, 1.0, team);
}

// ---------- Träningsdocka ----------

const DUMMY_BONES: BoneDef[] = [['base', null, 0, 0, 0], ['top', 'base', 0, 0.35, 0]];
function buildDummy(m: Mesher, team: TeamColors): void {
  const top = (): Weights => [['top', 1]];
  const straw = (x: number, y: number, z: number): THREE.Color => mix(COLOR.strawDark, COLOR.straw, 0.5 + 0.5 * Math.sin(x * 40 + y * 23 + z * 31));
  m.limb([[0, 0, 0, 0.09], [0, 0.4, 0, 0.075], [0, 1.0, 0, 0.07]], 8, OAK_DARK, (_x, y) => [['top', smooth(0.2, 0.5, y)], ['base', 1 - smooth(0.2, 0.5, y)]]);
  for (const a of [0, 1, 2, 3]) beam(m, [Math.cos(a * 1.571) * 0.36, 0.03, Math.sin(a * 1.571) * 0.36], [0, 0.3, 0], 0.06, 0.06, OAK_DARK);
  m.tube([ell(0.72, 0, 0.13, 0.11), ell(0.8, 0, 0.21, 0.17), ell(1.0, 0, 0.23, 0.18), ell(1.25, 0, 0.24, 0.18), ell(1.42, 0, 0.2, 0.15), ell(1.5, 0, 0.09, 0.08)], 12, straw, top);
  for (const y of [0.84, 1.16]) m.tube([ell(y, 0, 0.22, 0.17), ell(y + 0.005, 0, 0.25, 0.2), ell(y + 0.045, 0, 0.25, 0.2), ell(y + 0.05, 0, 0.22, 0.17)], 12, () => ROPE, top);
  m.limb([[-0.72, 1.33, 0, 0.04], [0.72, 1.33, 0, 0.04]], 7, OAK_DARK, 'top');
  for (const s of [-1, 1]) m.limb([[s * 0.2, 1.33, 0, 0.1], [s * 0.45, 1.33, 0, 0.085], [s * 0.6, 1.33, 0, 0.09], [s * 0.66, 1.33, 0, 0.05]], 8, straw, 'top');
  m.ball([0, 1.68, 0], [0.15, 0.17, 0.15], 11, c(0xcdb890), 'top');
  m.tube([ell(1.7, 0, 0.13, 0.13), ell(1.72, 0, 0.17, 0.17), ell(1.8, 0, 0.16, 0.16), ell(1.89, 0, 0.09, 0.09), ell(1.91, 0, 0.02, 0.02)], 12, () => COLOR.steelDark, top);
  // Bröstlapp i lagfärg med måltavla.
  const disc = (r: number, z: number, color: THREE.Color): void => {
    const ring = (k: number, dz: number): { c: V3; u: V3; v: V3 } => ({ c: [0, 1.1, z + dz], u: [0, r * k, 0], v: [r * k, 0, 0] });
    m.tube([ring(1, -0.03), ring(1, 0), ring(0.96, 0.006)], 12, () => color, top);
  };
  disc(0.17, 0.2, COLOR.linen);
  disc(0.12, 0.212, team.main);
  disc(0.05, 0.224, COLOR.linen);
}

// ---------- Figuren ----------

const BONES: Record<MachineKind, BoneDef[]> = { mangonel: MANGONEL_BONES, scorpion: SCORPION_BONES, trebuchet: TREBUCHET_BONES, dummy: DUMMY_BONES, ram: RAM_BONES, cappedRam: RAM_BONES, siegeRam: RAM_BONES };
const WHEELS: Record<MachineKind, [string, V3][]> = { mangonel: M_WHEELS, scorpion: S_WHEELS, trebuchet: T_WHEELS, dummy: [], ram: R_WHEELS, cappedRam: R_WHEELS, siegeRam: R_WHEELS };
const GEOMETRY = new Map<string, THREE.BufferGeometry>();
function machineGeometry(kind: MachineKind, owner: number, teamHex: number): THREE.BufferGeometry {
  const key = `${kind}:${owner}`;
  let g = GEOMETRY.get(key);
  if (!g) {
    const m = new Mesher(boneIndex(BONES[kind]));
    const team = teamColors(teamHex);
    if (kind === 'mangonel') buildMangonel(m, team);
    else if (kind === 'scorpion') buildScorpion(m, team);
    else if (kind === 'trebuchet') buildTrebuchet(m, team);
    else if (isRam(kind)) buildRam(m, team, kind);
    else buildDummy(m, team);
    g = m.build();
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.1, 0), kind === 'trebuchet' ? 6 : 2.6);
    GEOMETRY.set(key, g);
  }
  return g;
}

/** Ett vapen som står still (belägringsverkstaden). without = delar som saknas än. */
export function standingMachine(kind: MachineKind, teamHex: number, without: string[]): THREE.Mesh {
  const key = `still:${kind}:${teamHex}:${without.join()}`;
  let g = GEOMETRY.get(key);
  if (!g) {
    g = machineGeometry(kind, -1 - teamHex, teamHex).clone();
    const skip = new Set(without.map((n) => boneIndex(BONES[kind])[n]));
    const bone = g.getAttribute('skinIndex');
    const from = g.index!.array;
    const keep: number[] = [];
    for (let i = 0; i < from.length; i += 3) if (!skip.has(bone.getX(from[i]))) keep.push(from[i], from[i + 1], from[i + 2]);
    g.setIndex(keep);
    g.deleteAttribute('skinIndex');
    g.deleteAttribute('skinWeight');
    GEOMETRY.set(key, g);
  }
  const mesh = new THREE.Mesh(g, FIGURE_MATERIAL);
  mesh.scale.setScalar(MACHINE_SCALE);
  mesh.castShadow = true;
  return mesh;
}

export class Machine implements Figure {
  private rig: Rig;
  private mover: Mover;
  private lastYaw: number | null = null;
  private rolled = 0;

  constructor(private kind: MachineKind, owner: number, teamHex: number) {
    this.rig = new Rig(BONES[kind], machineGeometry(kind, owner, teamHex), MACHINE_SCALE);
    this.mover = new Mover(MACHINE_SCALE, 0.16, 0);
  }

  get root(): THREE.Object3D {
    return this.rig.root;
  }

  sleep(): void {
    this.mover.sleep();
    this.lastYaw = null;
  }

  dispose(): void {
    this.rig.dispose();
  }

  update(i: FigureInput): void {
    const { rig, mover } = this;
    const B = rig.bones;
    mover.update(i);
    rig.root.rotation.set(-mover.pitch, mover.yaw, 0);
    if (this.kind === 'dummy') {
      // Gungar till när den träffas.
      const s = i.sinceHit;
      B.top.rotation.x = s < 1 ? -0.28 * Math.sin(s * 16) * Math.exp(-s * 4.5) : 0;
      return;
    }

    // Hjulen rullar med sträckan, och åt var sitt håll när den svänger på stället.
    const step = this.lastYaw === null ? 0 : mover.yaw - this.lastYaw;
    this.lastYaw = mover.yaw;
    this.rolled += mover.dist;
    for (const [n, p] of WHEELS[this.kind]) B[n].rotation.x += (mover.dist - step * p[0]) / p[1];
    const jolt = smooth(0.2, 1.5, mover.speed) * 0.008 * Math.sin(this.rolled * 9);

    // Vimpeln fladdrar.
    B.flag.rotation.y = 0.25 * Math.sin(i.time * 3.1) + 0.12 * Math.sin(i.time * 7.3);

    const s = i.sinceAttack;
    if (isRam(this.kind)) {
      // Stocken dras bakåt innan nästa stöt, slår i väggen när skadan landar och svänger ut. Flaggan är uppe när någon sitter inuti.
      const hit = Math.max(0.08, i.strike);
      const after = s - hit;
      let z = 0.05 * smooth(0.2, 1, mover.speed) * Math.sin(this.rolled * 5);
      if (s < hit) z = lerp(R_PULL, R_HIT, (s / hit) ** 2);
      else {
        if (after < 3) z += R_HIT * Math.cos(after * 3.6) * Math.exp(-after * 1.5);
        if (i.fighting && mover.speed < 0.3) z = lerp(z, R_PULL, 1 - smooth(0.1, 1.3, i.cooldown));
      }
      B.log.position.set(0, R_LOG + 0.16 * z * z, z);
      B.base.position.set(0, jolt, after > 0 && after < 0.5 ? -0.05 * Math.sin(after * 22) * Math.exp(-after * 8) : 0);
      B.pole.scale.setScalar(i.manned ? 1 : 0.0001);
      return;
    }
    const kick = s < 0.6 ? Math.sin(Math.min(1, s / 0.1) * (Math.PI / 2)) * Math.exp(-Math.max(0, s - 0.1) * 7) : 0;
    B.base.position.set(0, jolt + (this.kind === 'mangonel' ? 0.03 * kick : 0), -0.1 * kick);
    B.base.rotation.x = (this.kind === 'mangonel' ? 0.05 : -0.03) * kick;
    const reload = i.cooldownTotal * 0.8;
    if (this.kind === 'trebuchet') {
      // Uppställningen i steg: flaket ner och hjulen av, bocken reses, främre benen fälls ut, armen vevas ner.
      const up = i.deploy;
      const down = smooth(0, 0.2, up);
      const rise = smooth(0.15, 0.68, up);
      const split = smooth(0.55, 0.8, up);
      const last = smooth(0.7, 1, up);
      const part = (b: THREE.Bone, k: number): void => { b.scale.setScalar(Math.max(0.0001, k)); };
      B.base.position.y -= T_DROP * down;
      for (const [n, p] of T_WHEELS) {
        part(B[n], 1 - smooth(0.12, 0.26, up));
        // Hjulen står kvar på marken medan flaket sänks.
        B[n].position.y = p[1] + T_DROP * down;
      }
      part(B.lash, 1 - smooth(0.04, 0.14, up));
      B.stay.scale.set(Math.max(0.0001, smooth(0.1, 0.3, up)), up > 0.1 ? 1 : 0.0001, up > 0.1 ? 1 : 0.0001);
      part(B.ammo, smooth(0.75, 0.95, up));
      part(B.ties, smooth(0.76, 0.9, up));
      // Bocken: bakre benen står med fötterna på flaket medan toppen lyfts, de främre ligger intill tills de fälls ut.
      const lean = lerp(-Math.PI / 2 + T_PACKED, -Math.PI + T_SPLAY, rise);
      const foot = { y: T_BED[1] + T_LEG * Math.cos(-Math.PI / 2 + T_PACKED), z: T_BED[2] - T_LEG * Math.cos(T_PACKED) };
      const ay = lerp(foot.y, T_FOOT.y, rise) - T_LEG * Math.cos(lean);
      const az = lerp(foot.z, -T_FOOT.z, rise) - T_LEG * Math.sin(lean);
      B.legB.rotation.x = lean + Math.PI - T_SPLAY;
      B.legF.rotation.x = lerp(lean + Math.PI + T_SPLAY, 0, split);
      for (const b of [B.legF, B.legB, B.arm]) b.position.set(0, ay, az);

      // Skottet: motvikten faller och armen slår över, svänger ut och vevas ner igen.
      let a = T_COCKED;
      if (s < 0.4) a = lerp(T_COCKED, T_FIRED, Math.sin((s / 0.4) * (Math.PI / 2)) ** 1.6);
      else if (s < 2) a = T_FIRED - 0.35 * Math.sin((s - 0.4) * 5) * Math.exp(-(s - 0.4) * 1.6);
      else if (s < reload) a = lerp(T_FIRED, T_COCKED, smooth(2, reload, s));
      a = lerp(T_PACKED, a, last);
      B.arm.rotation.x = a;
      // Motvikten lyfts från flaket, hänger rakt ner och pendlar efter slaget.
      const hang = smooth(0.45, 0.8, up);
      B.weight.position.set(0, lerp(T_BOX[1], ay - Math.sin(a) * T_SHORT, hang), lerp(T_BOX[2], az + Math.cos(a) * T_SHORT, hang));
      B.weight.rotation.x = s < 4 ? 0.3 * last * Math.sin(s * 6) * Math.exp(-s * 1.1) : 0;
      B.straps.scale.y = Math.max(0.0001, hang);
      B.sling.rotation.x = -a * (s < 0.4 ? 0.2 : 1);
      part(B.sling, up > 0.95 && (s < 0.3 || s >= reload) ? 1 : 0);
      B.winch.rotation.x = -(a - T_COCKED) * 6;
      return;
    }
    if (this.kind === 'mangonel') {
      // Armen slår upp mot bommen, studsar till, står kvar en stund och vevas sedan tillbaka.
      let a = M_REST;
      if (s < 0.13) a = lerp(M_REST, M_FIRED, Math.sin((s / 0.13) * (Math.PI / 2)));
      else if (s < 0.7) a = M_FIRED - 0.1 * Math.abs(Math.sin((s - 0.13) * 14)) * Math.exp(-(s - 0.13) * 7);
      else if (s < reload) a = lerp(M_FIRED, M_REST, smooth(0.7, reload, s));
      B.arm.rotation.x = a;
      B.winch.rotation.x = -(a - M_REST) * 7;
      B.stone.scale.setScalar(s < 0.06 || s >= reload ? 1 : 0.0001);
      return;
    }
    // Ballistan: armarna far fram, sedan vevas de tillbaka och en ny bult läggs i.
    const drawn = s < 0.05 ? 1 - s / 0.05 : smooth(0.5, reload, s);
    const a = lerp(S_ARM.rest, S_ARM.drawn, drawn);
    B.bowL.rotation.y = a - S_ARM.rest;
    B.bowR.rotation.y = -(a - S_ARM.rest);
    const half = tipX(S_ARM.rest);
    const z = tipZ(a) - Math.sqrt(Math.max(0, half * half - tipX(a) ** 2));
    B.string.position.z = z;
    B.bolt.position.z = z;
    B.bolt.scale.setScalar(s < 0.03 || s >= reload * 0.92 ? 1 : 0.0001);
    B.winch.rotation.x = -drawn * 9;
  }
}
