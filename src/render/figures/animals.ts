// Får, hjort och vildsvin: samma fyrbenta gång som hästen, i djurens egna mått (meter).

import * as THREE from 'three';
import type { UnitKind } from '../../sim/defs';
import { Mover, Rig, boneIndex, type BoneDef, type Figure, type FigureInput } from './figure';
import { COLOR, teamColors, type TeamColors } from './gear';
import { Mesher, lerp, mix, smooth, type V3 } from './mesher';
import { QuadGait, buildLegs, buildTrunk, legRings, quadBones, trunkAt, trunkWeight, type QuadSpec, type TrunkRing } from './quadruped';

export type AnimalKind = Extract<UnitKind, 'sheep' | 'deer' | 'boar'>;

interface Beast {
  spec: QuadSpec;
  trunk: TrunkRing[];
  /** Hur mycket halsen reser sig (benvikternas riktning längs halsen). */
  rise: number;
  /** Spelenheter per meter. Fåret och svinet är lite större än i verkligheten, så att de syns. */
  scale: number;
  /** Halva bredden: så högt ligger kroppen när djuret är dött. */
  half: number;
  looks: number;
  build: (m: Mesher, b: Beast, look: number, team: TeamColors | null) => void;
}

const c = (hex: number): THREE.Color => new THREE.Color(hex);
/** Slumpliknande men fast värde (0..1) för en punkt: ullens och pälsens små skiftningar. */
const speck = (x: number, y: number, z: number): number => {
  const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return v - Math.floor(v);
};
const eyes = (m: Mesher, x: number, y: number, z: number, r: number): void => {
  for (const s of [-1, 1]) m.ball([s * x, y, z], [r * 0.6, r, r], 6, COLOR.dark, 'head');
};
/** Öra: blad från roten till spetsen. */
const ear = (m: Mesher, root: V3, tip: V3, r: number, color: THREE.Color): void => {
  const mid: V3 = [lerp(root[0], tip[0], 0.45), lerp(root[1], tip[1], 0.45), lerp(root[2], tip[2], 0.45)];
  m.limb([[...root, r * 0.6], [...mid, r], [...tip, r * 0.15]], 6, color, 'head', 0.5);
};
/** Fler ringar mellan de givna, så att ytan kan få struktur. */
const finer = (t: TrunkRing[]): TrunkRing[] => t.flatMap((a, i) => (i + 1 < t.length ? [a, a.map((v, n) => lerp(v, t[i + 1][n], 0.5)) as TrunkRing] : [a]));

const SHEEP: Beast = {
  spec: {
    front: { x: 0.11, shoulder: [0.56, 0.24], knee: [0.28, 0.25], fetlock: [0.09, 0.245], hoof: [0, 0.275] },
    hind: { x: 0.11, hip: [0.56, -0.3], stifle: [0.42, -0.2], hock: [0.25, -0.37], fetlock: [0.1, -0.34], hoof: [0, -0.3] },
    body: [0.5, 0], pelvis: [0.6, -0.12], neck1: [0.64, 0.3], neck2: [0.74, 0.4], head: [0.86, 0.49],
    tail: [[0.64, -0.46], [0.54, -0.51], [0.44, -0.51]], neckAmp: 0.6, graze: [1.35, 0.25],
  },
  trunk: [
    [-0.51, 0.6, -0.51, 0.5, 0.06, 0], [-0.47, 0.72, -0.48, 0.4, 0.16, 0], [-0.38, 0.79, -0.39, 0.32, 0.215, 0], [-0.2, 0.81, -0.2, 0.29, 0.24, 0],
    [0, 0.8, 0, 0.28, 0.245, 0.05], [0.18, 0.805, 0.2, 0.3, 0.23, 0.05], [0.3, 0.83, 0.36, 0.37, 0.195, 0.05], [0.36, 0.89, 0.45, 0.48, 0.16, 0.05],
    [0.41, 0.96, 0.51, 0.62, 0.13, 0], [0.46, 1.0, 0.53, 0.73, 0.1, 0],
  ],
  rise: 0.45, scale: 0.46, half: 0.2, looks: 2,
  build(m, b, look, team) {
    const wool = c(look ? 0xe9dfca : 0xf2ead9);
    const shade = c(0xcfc0a2);
    const face = c(look ? 0x3b302a : 0x57463a);
    const w = trunkWeight(b.spec, b.rise);
    const fleece = finer(b.trunk);
    buildTrunk(m, fleece, 14, (x, y, z) => {
      const base = mix(shade, wool, smooth(0.3, 0.6, y) * 0.6 + 0.4 * speck(x, y, z));
      // Herdens märke i lagfärg på ryggen: det syns uppifrån vems fåret är.
      return team && y > 0.72 && z > -0.36 && z < 0.08 ? mix(base, team.main, 0.85) : base;
    }, w, (i, a) => (i === 0 || i === fleece.length - 1 ? 1 : 0.97 + 0.075 * Math.sin(i * 2.4 + 1) * Math.sin(a * 5 + i * 1.7)));
    // Huvudet: smalt och mörkt, med en tofs ull i pannan.
    buildTrunk(m, [
      [0.44, 0.96, 0.49, 0.76, 0.06, 0], [0.49, 1.0, 0.52, 0.75, 0.085, 0], [0.56, 0.98, 0.57, 0.755, 0.08, 0], [0.64, 0.93, 0.63, 0.75, 0.064, 0],
      [0.71, 0.875, 0.68, 0.745, 0.054, 0], [0.745, 0.83, 0.72, 0.75, 0.042, 0], [0.75, 0.8, 0.735, 0.765, 0.02, 0],
    ], 10, (_x, _y, z) => (z > 0.715 ? COLOR.dark : face), () => [['head', 1]]);
    m.ball([0, 1.01, 0.48], [0.085, 0.05, 0.075], 8, wool, 'head');
    for (const s of [-1, 1]) ear(m, [s * 0.07, 0.95, 0.5], [s * 0.19, 0.91, 0.47], 0.035, face);
    eyes(m, 0.075, 0.915, 0.575, 0.016);
    buildLegs(m, b.spec, b.trunk, legRings(b.spec, false, [0.075, 0.034, 0.024]), legRings(b.spec, true, [0.11, 0.038, 0.025]), 7, (y) => (y < 0.035 ? COLOR.dark : y > 0.4 ? wool : face));
    m.limb([[0, 0.66, -0.45, 0.04], [0, 0.56, -0.52, 0.045], [0, 0.45, -0.525, 0.03], [0, 0.42, -0.52, 0.008]], 6, wool, (_x, y) => (y > 0.55 ? [['tail1', 1]] : [['tail2', 1]]));
    if (team) {
      // Halsband i lagfärg.
      const ring = (k: number, g: number): TrunkRing => {
        const [a, z] = [b.trunk[8], b.trunk[9]];
        const q = a.map((v, n) => lerp(v, z[n], k)) as TrunkRing;
        return [q[0] - g * 0.4, q[1] + g, q[2] + g * 0.4, q[3] - g, q[4] + g, 0];
      };
      buildTrunk(m, [ring(0.2, 0), ring(0.25, 0.025), ring(0.7, 0.025), ring(0.75, 0)], 12, () => team.main, () => [['neck2', 1]]);
    }
  },
};

const DEER: Beast = {
  spec: {
    front: { x: 0.11, shoulder: [1.0, 0.34], knee: [0.5, 0.35], fetlock: [0.16, 0.345], hoof: [0, 0.39] },
    hind: { x: 0.12, hip: [1.0, -0.4], stifle: [0.78, -0.28], hock: [0.5, -0.52], fetlock: [0.18, -0.47], hoof: [0, -0.41] },
    body: [0.92, 0], pelvis: [1.06, -0.18], neck1: [1.1, 0.4], neck2: [1.36, 0.56], head: [1.62, 0.7],
    tail: [[1.1, -0.6], [1.02, -0.645], [0.95, -0.655]], neckAmp: 0.8, graze: [1.95, 0.1],
  },
  trunk: [
    [-0.64, 1.04, -0.64, 0.94, 0.05, 0], [-0.6, 1.14, -0.62, 0.84, 0.13, 0], [-0.48, 1.2, -0.5, 0.78, 0.18, 0], [-0.3, 1.2, -0.3, 0.76, 0.185, 0],
    [-0.08, 1.175, -0.06, 0.7, 0.19, 0.05], [0.12, 1.18, 0.14, 0.66, 0.19, 0.1], [0.26, 1.22, 0.32, 0.68, 0.175, 0.15], [0.36, 1.24, 0.46, 0.76, 0.15, 0.15],
    [0.42, 1.3, 0.56, 0.9, 0.122, 0.1], [0.48, 1.42, 0.6, 1.08, 0.098, 0.1], [0.54, 1.55, 0.645, 1.26, 0.083, 0.05], [0.6, 1.67, 0.685, 1.41, 0.074, 0],
    [0.66, 1.735, 0.715, 1.5, 0.072, 0], [0.74, 1.735, 0.765, 1.51, 0.08, 0], [0.82, 1.69, 0.83, 1.5, 0.07, 0], [0.91, 1.62, 0.9, 1.48, 0.05, 0],
    [0.98, 1.565, 0.96, 1.46, 0.042, 0], [1.01, 1.53, 0.99, 1.475, 0.022, 0],
  ],
  rise: 0.45, scale: 0.42, half: 0.17, looks: 2,
  build(m, b, look) {
    const stag = look === 1;
    const coat = c(stag ? 0x8f5a34 : 0xa56c40);
    const belly = c(0xd9c09a);
    const dark = c(0x4d3524);
    buildTrunk(m, b.trunk, 14, (_x, y, z) => {
      if (z > 0.965) return COLOR.dark;
      if (z > 0.88) return belly;
      if (z < -0.56 && y < 1.12) return c(0xf0e4ca);
      const base = mix(belly, coat, smooth(0.68, 0.86, y - Math.max(0, z - 0.3) * 0.5));
      // Hjortens mörka halskrage.
      return stag && z > 0.36 && z < 0.68 ? mix(base, dark, 0.45) : base;
    }, trunkWeight(b.spec, b.rise));
    buildLegs(m, b.spec, b.trunk, legRings(b.spec, false, [0.13, 0.048, 0.031]), legRings(b.spec, true, [0.18, 0.055, 0.034]), 8, (y) => (y < 0.055 ? COLOR.dark : mix(coat, dark, smooth(0.75, 0.35, y) * 0.55)));
    for (const s of [-1, 1]) ear(m, [s * 0.06, 1.71, 0.7], [s * 0.2, 1.8, 0.64], 0.045, coat);
    eyes(m, 0.074, 1.655, 0.81, 0.018);
    m.limb([[0, 1.12, -0.6, 0.035], [0, 1.03, -0.655, 0.04], [0, 0.93, -0.665, 0.01]], 6, c(0xf0e4ca), 'tail1');
    if (stag) {
      const horn = c(0xb89a6e);
      const tip = c(0xe6d6b4);
      for (const s of [-1, 1]) {
        const beam: [number, number, number, number][] = [[s * 0.045, 1.72, 0.7, 0.022], [s * 0.1, 1.86, 0.62, 0.021], [s * 0.22, 2.03, 0.52, 0.019], [s * 0.27, 2.2, 0.53, 0.016], [s * 0.24, 2.36, 0.6, 0.004]];
        const col = (_x: number, y: number): THREE.Color => mix(horn, tip, smooth(2.1, 2.36, y));
        m.limb(beam, 6, col, 'head');
        for (const [from, to] of [[[0.06, 1.77, 0.68], [0.12, 1.84, 0.86]], [[0.14, 1.92, 0.58], [0.24, 2.02, 0.74]], [[0.24, 2.1, 0.52], [0.36, 2.24, 0.62]], [[0.26, 2.2, 0.53], [0.32, 2.36, 0.44]]] as const) {
          m.limb([[s * from[0], from[1], from[2], 0.015], [s * lerp(from[0], to[0], 0.6), lerp(from[1], to[1], 0.45), lerp(from[2], to[2], 0.6), 0.013], [s * to[0], to[1], to[2], 0.003]], 5, col, 'head');
        }
      }
    }
  },
};

const BOAR: Beast = {
  spec: {
    front: { x: 0.13, shoulder: [0.66, 0.34], knee: [0.33, 0.35], fetlock: [0.11, 0.345], hoof: [0, 0.38] },
    hind: { x: 0.13, hip: [0.66, -0.36], stifle: [0.48, -0.25], hock: [0.29, -0.45], fetlock: [0.12, -0.42], hoof: [0, -0.37] },
    body: [0.6, 0], pelvis: [0.7, -0.15], neck1: [0.72, 0.42], neck2: [0.7, 0.56], head: [0.7, 0.68],
    tail: [[0.74, -0.55], [0.63, -0.6], [0.52, -0.61]], neckAmp: 0.5, graze: [0.5, 0.15],
  },
  trunk: [
    [-0.58, 0.68, -0.58, 0.56, 0.05, 0], [-0.54, 0.8, -0.55, 0.45, 0.15, 0], [-0.42, 0.88, -0.43, 0.38, 0.205, 0], [-0.2, 0.92, -0.2, 0.34, 0.225, 0.05],
    [0.02, 0.98, 0.04, 0.31, 0.24, 0.05], [0.22, 1.05, 0.26, 0.31, 0.245, 0.05], [0.38, 1.05, 0.42, 0.34, 0.23, 0.05], [0.5, 1.0, 0.55, 0.4, 0.2, 0],
    [0.6, 0.94, 0.66, 0.45, 0.17, 0], [0.7, 0.87, 0.74, 0.48, 0.142, 0], [0.8, 0.78, 0.82, 0.48, 0.112, 0], [0.9, 0.69, 0.9, 0.47, 0.082, 0],
    [1.0, 0.62, 0.98, 0.46, 0.064, 0], [1.08, 0.575, 1.06, 0.455, 0.058, 0], [1.085, 0.59, 1.06, 0.445, 0.066, 0], [1.105, 0.59, 1.085, 0.45, 0.064, 0],
  ],
  rise: 0, scale: 0.48, half: 0.21, looks: 2,
  build(m, b, look) {
    const fur = c(look ? 0x5a4636 : 0x4a3b30);
    const belly = c(0x7a6450);
    const dark = c(0x231b16);
    const w = trunkWeight(b.spec, b.rise);
    buildTrunk(m, b.trunk, 14, (x, y, z) => {
      if (z > 1.06) return c(0x8a6a60);
      const base = mix(mix(belly, fur, smooth(0.38, 0.62, y)), dark, 0.25 * speck(x, y, z) + smooth(0.82, 1.0, y) * 0.35);
      return z > 0.8 ? mix(base, belly, 0.35) : base;
    }, w);
    // Borst längs ryggen: en taggig kam.
    const ridge: V3[][] = [];
    for (let i = 0; i <= 12; i++) {
      const z = lerp(-0.35, 0.72, i / 12);
      const top = trunkAt(b.trunk, z).top;
      const h = (0.03 + 0.05 * Math.sin((Math.PI * i) / 12)) * (i % 2 ? 1 : 0.6);
      ridge.push([[-0.03, top - 0.03, z], [0, top + h, z - 0.03], [0.03, top - 0.03, z]]);
    }
    m.loft(ridge, () => dark, w);
    buildLegs(m, b.spec, b.trunk, legRings(b.spec, false, [0.11, 0.046, 0.033]), legRings(b.spec, true, [0.145, 0.05, 0.034]), 8, (y) => (y < 0.04 ? COLOR.dark : mix(fur, dark, smooth(0.5, 0.25, y))));
    for (const s of [-1, 1]) {
      ear(m, [s * 0.1, 0.87, 0.68], [s * 0.16, 1.0, 0.6], 0.05, dark);
      m.limb([[s * 0.055, 0.5, 0.94, 0.016], [s * 0.1, 0.51, 0.99, 0.015], [s * 0.115, 0.58, 1.01, 0.011], [s * 0.1, 0.64, 0.99, 0.002]], 5, COLOR.white, 'head');
      m.ball([s * 0.028, 0.53, 1.1], [0.012, 0.018, 0.008], 5, COLOR.dark, 'head');
    }
    eyes(m, 0.106, 0.725, 0.79, 0.016);
    m.limb([[0, 0.76, -0.55, 0.018], [0, 0.63, -0.6, 0.013], [0, 0.54, -0.61, 0.022], [0, 0.47, -0.61, 0.004]], 5, dark, (_x, y) => (y > 0.63 ? [['tail1', 1]] : [['tail2', 1]]));
  },
};

const BEASTS: Record<AnimalKind, Beast & { bones: BoneDef[] }> = {
  sheep: { ...SHEEP, bones: quadBones(SHEEP.spec) },
  deer: { ...DEER, bones: quadBones(DEER.spec) },
  boar: { ...BOAR, bones: quadBones(BOAR.spec) },
};

const GEOMETRY = new Map<string, THREE.BufferGeometry>();
function animalGeometry(kind: AnimalKind, look: number, owner: number, teamHex: number | undefined): THREE.BufferGeometry {
  // Vilda djur (och får som ingen har hittat) har ingen lagfärg.
  const team = kind === 'sheep' && teamHex !== undefined ? teamColors(teamHex) : null;
  const key = `${kind}:${look}:${team ? owner : '-'}`;
  let g = GEOMETRY.get(key);
  if (!g) {
    const b = BEASTS[kind];
    const m = new Mesher(boneIndex(b.bones));
    b.build(m, b, look, team);
    g = m.build();
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.8, 0.1), 2);
    GEOMETRY.set(key, g);
  }
  return g;
}

export class Animal implements Figure {
  private rig: Rig;
  private mover: Mover;
  private gait: QuadGait;

  /** teamHex: ägarens färg, eller odefinierad om djuret är vilt. */
  constructor(private kind: AnimalKind, owner: number, teamHex: number | undefined, id: number, private carcass: boolean) {
    const b = BEASTS[kind];
    this.rig = new Rig(b.bones, animalGeometry(kind, id % b.looks, owner, teamHex), b.scale);
    this.mover = new Mover(b.scale, 0.12);
    this.gait = new QuadGait(this.rig, b.spec, this.mover, (id * 0.618034) % 1);
    if (carcass) {
      this.gait.lie();
      this.rig.root.position.y = b.half * b.scale * 0.92;
    }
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
    if (this.carcass) {
      // Ligger på sidan.
      rig.root.rotation.set(0, i.facing, Math.PI / 2);
      return;
    }
    mover.update(i);
    gait.update(i);
    const B = rig.bones;
    const flinch = i.sinceHit < 0.3 ? Math.sin((i.sinceHit / 0.3) * Math.PI) : 0;
    let lunge = 0;
    if (this.kind === 'boar') {
      // Vildsvinet stångar: sänker huvudet, kastar sig fram och rycker upp betarna när skadan landar.
      const s = i.sinceAttack;
      const at = Math.max(0.12, i.strike);
      const ready = i.fighting ? smooth(0.5, 0.1, i.cooldown) * smooth(at + 0.3, at + 0.5, s) : 0;
      const toss = s < at ? smooth(0.2 * at, at, s) : 1 - smooth(at + 0.05, at + 0.4, s);
      const low = Math.max(ready, s < at ? 1 - toss : 0);
      B.neck1.rotation.x += 0.35 * low - 0.3 * toss;
      B.head.rotation.x += 0.2 * low - 0.45 * toss;
      lunge = 0.24 * toss - 0.08 * low;
    }
    B.body.position.z = rig.rest.body.z + lunge * 0.4;
    B.neck1.rotation.x -= flinch * 0.25;
    rig.root.position.set(Math.sin(mover.yaw) * lunge * 0.3, 0, Math.cos(mover.yaw) * lunge * 0.3);
    rig.root.rotation.set(-mover.pitch, mover.yaw, mover.roll);
  }
}
