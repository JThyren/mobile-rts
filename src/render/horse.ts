// Häst med ryttare: en sammanhängande kropp med skelett (SkinnedMesh) i stället för lådor.
//
// Modellen byggs i kod med en riktig hästs mått i meter (mankhöjd 1,6 m) och skalas till spelets
// storlek. Hästen tittar mot +z, y är uppåt. Allt – häst, sadel och ryttare – är ETT nät med
// färg per hörn, så varje ryttare kostar bara ett ritanrop.
//
// Animationen räknas fram: hovarnas banor kommer från gångarten (skritt, trav, galopp) och benen
// löses med invers kinematik. Fasen drivs av sträckan hästen gått, så hovarna står still mot marken.

import * as THREE from 'three';

/** Spelenheter per meter (villagern är 0,69 hög). */
export const HORSE_SCALE = 0.41;

// ---------- Skelett ----------

type BoneName =
  | 'body' | 'pelvis' | 'neck1' | 'neck2' | 'head' | 'tail1' | 'tail2' | 'tail3'
  | 'fl1' | 'fl2' | 'fl3' | 'fr1' | 'fr2' | 'fr3'
  | 'hl1' | 'hl2' | 'hl3' | 'hl4' | 'hr1' | 'hr2' | 'hr3' | 'hr4'
  | 'rider' | 'rhead' | 'arm' | 'lance';

const FRONT = { x: 0.15, shoulder: [1.36, 0.43], knee: [0.54, 0.45], fetlock: [0.2, 0.44], hoof: [0, 0.51] } as const;
const HIND = { x: 0.16, hip: [1.26, -0.5], stifle: [0.98, -0.34], hock: [0.6, -0.68], fetlock: [0.22, -0.62], hoof: [0, -0.53] } as const;

/** Benens leder i vila: [ben, förälder, x, y, z]. */
const BONES: [BoneName, BoneName | null, number, number, number][] = [
  ['body', null, 0, 1.2, 0],
  ['pelvis', 'body', 0, 1.38, -0.22],
  ['neck1', 'body', 0, 1.4, 0.5],
  ['neck2', 'neck1', 0, 1.68, 0.78],
  ['head', 'neck2', 0, 1.94, 0.99],
  ['tail1', 'pelvis', 0, 1.44, -0.78],
  ['tail2', 'tail1', 0, 1.2, -0.9],
  ['tail3', 'tail2', 0, 0.94, -0.94],
  ...([['fl', -1], ['fr', 1]] as const).flatMap(([n, s]): [BoneName, BoneName | null, number, number, number][] => [
    [`${n}1`, 'body', s * FRONT.x, ...FRONT.shoulder],
    [`${n}2`, `${n}1`, s * FRONT.x, ...FRONT.knee],
    [`${n}3`, `${n}2`, s * FRONT.x, ...FRONT.fetlock],
  ]),
  ...([['hl', -1], ['hr', 1]] as const).flatMap(([n, s]): [BoneName, BoneName | null, number, number, number][] => [
    [`${n}1`, 'pelvis', s * HIND.x, ...HIND.hip],
    [`${n}2`, `${n}1`, s * HIND.x, ...HIND.stifle],
    [`${n}3`, `${n}2`, s * HIND.x, ...HIND.hock],
    [`${n}4`, `${n}3`, s * HIND.x, ...HIND.fetlock],
  ]),
  ['rider', 'body', 0, 1.62, 0.02],
  ['rhead', 'rider', 0, 2.24, 0.03],
  ['arm', 'rider', 0.21, 2.1, 0.02],
  ['lance', 'arm', 0.36, 1.78, 0.3],
];
const BONE_INDEX = Object.fromEntries(BONES.map((b, i) => [b[0], i])) as Record<BoneName, number>;

// ---------- Nätbygge ----------

type V3 = [number, number, number];
type Weights = [BoneName, number][];
type ColorFn = (x: number, y: number, z: number) => THREE.Color;
type WeightAmount = (x: number, y: number, z: number) => number;
type WeightFn = (x: number, y: number, z: number) => Weights;

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const mix = (a: THREE.Color, b: THREE.Color, t: number): THREE.Color => a.clone().lerp(b, Math.max(0, Math.min(1, t)));

/** Kedja av ben längs en riktning: vikterna går mjukt från det ena benet till nästa vid varje gräns. */
const chain = (bones: BoneName[], cuts: [number, number][], v: number): Weights => {
  const out: Weights = [];
  let rest = 1;
  for (let i = 0; i < bones.length; i++) {
    const next = i < cuts.length ? smooth(cuts[i][0], cuts[i][1], v) : 0;
    out.push([bones[i], rest * (1 - next)]);
    rest *= next;
  }
  return out.filter((w) => w[1] > 0.001);
};

class Mesher {
  private pos: number[] = [];
  private col: number[] = [];
  private si: number[] = [];
  private sw: number[] = [];
  private idx: number[] = [];
  /** Hörn vars normal ska dras mot en given riktning (så att bog och lår smälter ihop med bålen). */
  private soft: [number, V3, number][] = [];

  soften(from: number, dir: (x: number, y: number, z: number) => V3, amount: WeightAmount): void {
    for (let i = from; i < this.count; i++) {
      const [x, y, z] = [this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]];
      const a = amount(x, y, z);
      if (a > 0) this.soft.push([i, dir(x, y, z), a]);
    }
  }

  get count(): number {
    return this.pos.length / 3;
  }

  vert(p: V3, color: THREE.Color, w: Weights): number {
    this.pos.push(...p);
    this.col.push(color.r, color.g, color.b);
    const top = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = top.reduce((s, x) => s + x[1], 0) || 1;
    for (let i = 0; i < 4; i++) {
      this.si.push(top[i] ? BONE_INDEX[top[i][0]] : 0);
      this.sw.push(top[i] ? top[i][1] / sum : 0);
    }
    return this.pos.length / 3 - 1;
  }

  /** Stänger ett rör av ringar (alla med lika många hörn). Vänder trianglarna så att de pekar utåt. */
  private skin(rings: number[][]): void {
    const tris: number[] = [];
    const n = rings[0].length;
    for (let r = 0; r + 1 < rings.length; r++) {
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const [a, b, c, d] = [rings[r][i], rings[r][j], rings[r + 1][i], rings[r + 1][j]];
        tris.push(a, b, c, b, d, c);
      }
    }
    for (const [ring, flip] of [[rings[0], true], [rings[rings.length - 1], false]] as const) {
      for (let i = 1; i + 1 < n; i++) tris.push(ring[0], flip ? ring[i + 1] : ring[i], flip ? ring[i] : ring[i + 1]);
    }
    // Volymens tecken avgör åt vilket håll trianglarna pekar.
    let vol = 0;
    const p = (i: number): THREE.Vector3 => new THREE.Vector3(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]);
    const o = p(rings[0][0]);
    for (let i = 0; i < tris.length; i += 3) {
      const [a, b, c] = [p(tris[i]).sub(o), p(tris[i + 1]).sub(o), p(tris[i + 2]).sub(o)];
      vol += a.dot(b.cross(c));
    }
    if (vol < 0) for (let i = 0; i < tris.length; i += 3) [tris[i + 1], tris[i + 2]] = [tris[i + 2], tris[i + 1]];
    this.idx.push(...tris);
  }

  /** Rör av ellipser: varje ring har mitt, halvaxel u (vinkel 0) och v (vinkel 90°). wide > 0 = bredast på −u-sidan. */
  tube(rings: { c: V3; u: V3; v: V3; wide?: number; grow?: (angle: number) => number }[], seg: number, color: ColorFn, weight: WeightFn): void {
    this.skin(rings.map(({ c, u, v, wide = 0, grow }) => {
      const ring: number[] = [];
      for (let i = 0; i < seg; i++) {
        const t = (i / seg) * Math.PI * 2;
        const k = grow ? grow(t > Math.PI ? Math.PI * 2 - t : t) : 1;
        const cu = Math.cos(t) * k;
        const cv = Math.sin(t) * (1 - wide * Math.cos(t)) * k;
        const p: V3 = [c[0] + u[0] * cu + v[0] * cv, c[1] + u[1] * cu + v[1] * cv, c[2] + u[2] * cu + v[2] * cv];
        ring.push(this.vert(p, color(...p), weight(...p)));
      }
      return ring;
    }));
  }

  /** Rund lem genom punkterna [x, y, z, radie], ev. tillplattad (flat = djup i sidled/framåt). */
  limb(pts: [number, number, number, number][], seg: number, color: THREE.Color | ColorFn, weight: BoneName | WeightFn, flat = 1): void {
    const col: ColorFn = color instanceof THREE.Color ? () => color : color;
    const w: WeightFn = typeof weight === 'string' ? () => [[weight, 1]] : weight;
    const P = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    this.tube(pts.map((p, i) => {
      const dir = P[Math.min(P.length - 1, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize();
      const ref = Math.abs(dir.x) > 0.8 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
      const u = ref.sub(dir.clone().multiplyScalar(ref.dot(dir))).normalize();
      const v = dir.clone().cross(u);
      return { c: [p[0], p[1], p[2]], u: u.multiplyScalar(p[3] * flat).toArray() as V3, v: v.multiplyScalar(p[3]).toArray() as V3 };
    }), seg, col, w);
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    const nrm = g.getAttribute('normal');
    const n = new THREE.Vector3();
    for (const [i, d, a] of this.soft) {
      n.fromBufferAttribute(nrm, i).lerp(new THREE.Vector3(...d).normalize(), a).normalize();
      nrm.setXYZ(i, n.x, n.y, n.z);
    }
    return g;
  }
}

// ---------- Hästens form ----------

/** Bålen, halsen och huvudet i ett stycke: [överkant z, y, underkant z, y, halva bredden, bredast nedtill]. */
const TRUNK: [number, number, number, number, number, number][] = [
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

/** Framben och bakben: [y, bakkant z, framkant z, halva bredden, x]. */
type LegRing = [number, number, number, number, number];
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
  m.tube(TRUNK.map(([tz, ty, bz, by, w, wide]) => ({
    c: [0, (ty + by) / 2, (tz + bz) / 2], u: [0, (ty - by) / 2, (tz - bz) / 2], v: [w, 0, 0], wide,
  })), 16, (x, y, z) => {
    if (z > 1.2) {
      // Mörk mule, ev. bläs mitt på nosryggen.
      const c = mix(cBody, cPoints, smooth(1.32, 1.46, z) * 0.85);
      const front = y - (3.13 - z * 1.0) > 0.0 && Math.abs(x) < 0.03;
      return coat.white && front ? cWhite : c;
    }
    return coatAt(y, z);
  }, trunkWeights);

  // Ben: lår och bog går in i kroppen, nedåt smalnar de till skenben, kota och hov.
  const leg = (rings: LegRing[], side: number, names: BoneName[], root: BoneName, cuts: [number, number][], rootCut: [number, number], sock: boolean): void => {
    const from = m.count;
    m.tube(rings.map(([y, b, f, w, x]) => ({ c: [side * x, y, (b + f) / 2], u: [0, 0, (f - b) / 2], v: [w, 0, 0] })), 10, (_x, y) => {
      if (y < 0.07) return cHoof;
      const c = mix(cBody, cPoints, smooth(0.78, 0.5, y));
      return sock ? mix(c, cWhite, smooth(0.34, 0.26, y)) : c;
    }, (_x, y) => {
      const r = smooth(rootCut[0], rootCut[1], -y);
      return [[root, 1 - r] as [BoneName, number], ...chain(names, cuts, -y).map(([n, w]) => [n, w * r] as [BoneName, number])].filter((w) => w[1] > 0.001);
    });
    // Överst får benet bålens ljus, så att skarven inte syns.
    m.soften(from, (x, y, z) => {
      const t = trunkAt(z);
      const h = (t.top - t.bottom) / 2;
      return [x / (t.w * t.w), (y - (t.top + t.bottom) / 2) / (h * h), 0];
    }, (_x, y) => smooth(0.98, 1.24, y) * 0.9);
  };
  for (const [s, f, h] of [[-1, 'fl', 'hl'], [1, 'fr', 'hr']] as const) {
    leg(FRONT_RINGS, s, [`${f}1`, `${f}2`, `${f}3`], 'body', [[-0.6, -0.48], [-0.23, -0.16]], [-1.42, -1.08], false);
    leg(HIND_RINGS, s, [`${h}1`, `${h}2`, `${h}3`, `${h}4`], 'pelvis', [[-1.06, -0.84], [-0.67, -0.54], [-0.25, -0.17]], [-1.44, -1.14], coat.white);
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

/** Bålens tvärsnitt vid z (rak ring), för sådant som ligger utanpå kroppen. */
function trunkAt(z: number): { top: number; bottom: number; w: number; wide: number } {
  let i = 0;
  while (i < TRUNK.length - 2 && TRUNK[i + 1][0] < z) i++;
  const [a, b] = [TRUNK[i], TRUNK[i + 1]];
  const t = (z - a[0]) / (b[0] - a[0]);
  return { top: lerp(a[1], b[1], t), bottom: lerp(a[3], b[3], t), w: lerp(a[4], b[4], t), wide: lerp(a[5], b[5], t) };
}

function buildTack(m: Mesher, team: THREE.Color): void {
  const leather = new THREE.Color(0x5a3a22);
  const leatherDark = new THREE.Color(0x3a2618);
  const trim = new THREE.Color(0xe8d9b4);
  const iron = new THREE.Color(0x8d9296);

  // Schabrak i lagfärg med ljus kant: ligger utanpå bålen, kanterna går in i kroppen.
  // Dubbla ringar vid kanten ger en skarp gräns mellan lagfärgen och kanten.
  const zs: [number, boolean, boolean][] = [[-0.425, true, true], [-0.42, true, false], [-0.385, true, false], [-0.384, false, false], [-0.2, false, false], [-0.05, false, false], [0.09, false, false], [0.215, false, false], [0.216, true, false], [0.25, true, false], [0.255, true, true]];
  for (const layer of [0, 1]) {
    // Lager 0 = kanten (lite längre ner åt sidorna), lager 1 = tyget i lagfärg ovanpå.
    const half = layer === 0 ? 1.98 : 1.84;
    const use = layer === 0 ? zs : zs.filter((q) => !q[1]);
    m.tube(use.map(([z, , edge], r) => {
      const s = trunkAt(z);
      const end = edge || (layer === 1 && (r === 0 || r === use.length - 1));
      return {
        c: [0, (s.top + s.bottom) / 2, z] as V3, u: [0, (s.top - s.bottom) / 2, 0] as V3, v: [s.w, 0, 0] as V3, wide: s.wide,
        grow: (t: number) => (t > half ? 0.8 : end ? (layer === 0 ? 0.97 : 1.05) : layer === 0 ? 1.06 : 1.075),
      };
    }), 24, () => (layer === 0 ? trim : team), trunkWeights);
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
    m.limb([[s * 0.07, 1.73, 1.3, 0.01], [s * 0.13, 1.66, 1.05, 0.01], [s * 0.15, 1.66, 0.75, 0.01], [s * 0.02 - 0.08, 1.8, 0.36, 0.01]], 4, leatherDark,
      (_x, _y, z) => chain(['rider', 'neck1', 'head'], [[0.4, 0.75], [0.8, 1.2]], z));
  }
}

function buildScoutRider(m: Mesher, team: THREE.Color): void {
  const skin = new THREE.Color(0xe0b088);
  const trousers = new THREE.Color(0x6b5a44);
  const boots = new THREE.Color(0x3f2a1c);
  const leather = new THREE.Color(0x6a4527);
  const metal = new THREE.Color(0xa9afb4);
  const metalDark = new THREE.Color(0x7f868c);
  const linen = new THREE.Color(0xd8c9a6);
  const wood = new THREE.Color(0x8a6238);
  const hair = new THREE.Color(0x4a3020);
  const teamLight = team.clone().lerp(new THREE.Color(0xffffff), 0.14);
  const teamDark = team.clone().multiplyScalar(0.6);

  // Ben: lår över sadeln, knä framåt, stövel i stigbygeln.
  for (const s of [-1, 1]) {
    m.limb([[s * 0.08, 1.66, -0.06, 0.1], [s * 0.2, 1.62, 0.06, 0.105], [s * 0.325, 1.42, 0.22, 0.085], [s * 0.345, 1.3, 0.25, 0.07]], 8, trousers, 'body');
    m.limb([[s * 0.34, 1.36, 0.25, 0.082], [s * 0.35, 1.24, 0.215, 0.078], [s * 0.36, 1.06, 0.14, 0.058], [s * 0.36, 0.97, 0.12, 0.055], [s * 0.36, 0.94, 0.17, 0.052], [s * 0.36, 0.935, 0.28, 0.04], [s * 0.36, 0.935, 0.32, 0.015]], 8, boots, 'body');
  }
  // Vadderad tunika i lagfärg, kort kjol över låren, bälte.
  const ell = (y: number, z: number, w: number, d: number) => ({ c: [0, y, z] as V3, u: [0, 0, d] as V3, v: [w, 0, 0] as V3 });
  m.tube([ell(1.5, 0.02, 0.27, 0.21), ell(1.6, 0.01, 0.235, 0.19), ell(1.74, 0.0, 0.165, 0.125)], 10, (_x, y) => (y < 1.55 ? teamDark : team), () => [['rider', 0.6], ['body', 0.4]]);
  m.tube([ell(1.7, 0, 0.16, 0.12), ell(1.78, 0, 0.165, 0.125), ell(1.92, 0.01, 0.19, 0.14), ell(2.04, 0.01, 0.21, 0.14), ell(2.12, 0.01, 0.185, 0.11), ell(2.17, 0.015, 0.09, 0.08), ell(2.22, 0.02, 0.065, 0.065)], 12,
    (_x, y) => (y > 2.15 ? skin : team), () => [['rider', 1]]);
  m.tube([ell(1.735, 0, 0.17, 0.133), ell(1.75, 0, 0.182, 0.143), ell(1.79, 0, 0.182, 0.143), ell(1.805, 0, 0.17, 0.133)], 12, () => leather, () => [['rider', 1]]);
  // Axelkrage i lagfärg med ljus kant: det är den man ser uppifrån, så den visar vems ryttaren är.
  m.tube([ell(2.05, 0.01, 0.235, 0.165), ell(2.13, 0.01, 0.2, 0.14), ell(2.2, 0.015, 0.1, 0.095), ell(2.26, 0.02, 0.09, 0.09)], 12, (_x, y) => (y > 2.24 ? linen : teamLight), () => [['rider', 1]]);

  // Huvud (lite större än i verkligheten, så att det syns) med hår och konisk hjälm med nässkydd.
  m.tube([ell(2.21, 0.035, 0.05, 0.05), ell(2.26, 0.04, 0.09, 0.1), ell(2.34, 0.035, 0.11, 0.125), ell(2.44, 0.03, 0.115, 0.13), ell(2.5, 0.025, 0.09, 0.1)], 10,
    (_x, y, z) => (z < 0.0 && y > 2.25 ? hair : skin), () => [['rhead', 1]]);
  m.limb([[0, 2.375, 0.145, 0.012], [0, 2.34, 0.175, 0.02], [0, 2.325, 0.165, 0.008]], 5, skin, 'rhead');
  m.tube([ell(2.405, 0.025, 0.12, 0.136), ell(2.41, 0.025, 0.14, 0.156), ell(2.44, 0.025, 0.138, 0.154), ell(2.52, 0.02, 0.118, 0.13), ell(2.6, 0.015, 0.075, 0.08), ell(2.68, 0.01, 0.012, 0.012)], 12,
    (_x, y) => (y < 2.45 ? metalDark : metal), () => [['rhead', 1]]);
  m.limb([[0, 2.45, 0.172, 0.02], [0, 2.34, 0.19, 0.016]], 4, metalDark, 'rhead');

  // Vänster arm håller tyglarna, höger arm lansen.
  m.limb([[-0.2, 2.1, 0.0, 0.07], [-0.265, 2.0, 0.0, 0.068], [-0.3, 1.86, 0.06, 0.058], [-0.22, 1.8, 0.22, 0.05], [-0.12, 1.8, 0.33, 0.042]], 8, team, 'rider');
  m.limb([[-0.13, 1.8, 0.31, 0.036], [-0.085, 1.8, 0.36, 0.048], [-0.05, 1.8, 0.4, 0.02]], 6, leather, 'rider');
  m.limb([[0.2, 2.1, 0.0, 0.07], [0.27, 2.0, -0.02, 0.068], [0.33, 1.86, 0.04, 0.058], [0.35, 1.8, 0.18, 0.05], [0.36, 1.78, 0.27, 0.042]], 8, team, (_x, y) => [['arm', smooth(2.14, 2.02, y)], ['rider', 1 - smooth(2.14, 2.02, y)]]);
  m.limb([[0.36, 1.78, 0.25, 0.036], [0.36, 1.78, 0.3, 0.05], [0.36, 1.78, 0.35, 0.02]], 6, leather, 'lance');

  // Lätt lans, lutad framåt (LANCE_TILT från lodrätt), med bladspets och liten vimpel i lagfärg.
  const at = (d: number, r: number, off = 0): [number, number, number, number] => [0.36, 1.78 + Math.cos(LANCE_TILT) * d - Math.sin(LANCE_TILT) * off, 0.3 + Math.sin(LANCE_TILT) * d + Math.cos(LANCE_TILT) * off, r];
  m.limb([at(-0.75, 0.014), at(-0.7, 0.021), at(0.1, 0.023), at(1.45, 0.017)], 6, wood, 'lance');
  m.limb([at(1.4, 0.022), at(1.48, 0.024), at(1.53, 0.045), at(1.74, 0.002)], 6, metal, 'lance');
  m.limb([at(1.32, 0.075, -0.01), at(1.3, 0.07, -0.16), at(1.27, 0.012, -0.34)], 4, team, 'lance', 0.12);
}

const LANCE_TILT = 0.38;

// ---------- Geometri per lag och hästfärg ----------

const GEOMETRY = new Map<string, THREE.BufferGeometry>();
function scoutGeometry(owner: number, team: THREE.Color, coat: number): THREE.BufferGeometry {
  const key = `${owner}:${coat}`;
  let g = GEOMETRY.get(key);
  if (!g) {
    const m = new Mesher();
    buildHorse(m, COATS[coat]);
    buildTack(m, team);
    buildScoutRider(m, team);
    g = m.build();
    // Benen och lansen når utanför viloläget: en rymlig, fast sfär i stället för att räkna ut den varje gång.
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.3, 0.1), 2.4);
    GEOMETRY.set(key, g);
  }
  return g;
}

const MATERIAL = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0 });

// ---------- Riggen ----------

interface FootPose {
  z: number;
  y: number;
  /** Kotans vinkel (0 = rakt ner, + = hoven framåt). */
  a: number;
}

interface BodyPose {
  y: number;
  /** Nosen upp (+) eller ner (−). */
  pitch: number;
  /** Bäckenet in under kroppen (+). */
  tuck: number;
  /** Halsen framåt-nedåt (+). */
  neck: number;
  head: number;
  tail: number;
  /** Ryttarens lutning framåt. */
  lean: number;
  rise: number;
}

interface Gait {
  /** Steglängd (m) – en hel cykel – vid farten v (m/s). */
  stride: (v: number) => number;
  /** När varje hov sätts ner i cykeln: vänster bak, höger bak, vänster fram, höger fram. */
  phase: [number, number, number, number];
  /** Halva sträckan hoven står kvar på marken (m). */
  reach: number;
  liftF: number;
  liftH: number;
  body: (p: number) => BodyPose;
}

const TAU = Math.PI * 2;
const wave = (p: number, at: number): number => Math.cos(TAU * (p - at));

const WALK: Gait = {
  stride: () => 1.45, phase: [0, 0.5, 0.25, 0.75], reach: 0.43, liftF: 0.1, liftH: 0.08,
  body: (p) => ({ y: -0.03 + 0.012 * wave(p * 2, 0.3), pitch: 0.012 * wave(p * 2, 0), tuck: 0, neck: 0.22 + 0.06 * wave(p * 2, 0.1), head: -0.1, tail: 0.1, lean: 0.02, rise: 0 }),
};
const TROT: Gait = {
  stride: (v) => 1.5 + 0.3 * v, phase: [0, 0.5, 0.5, 0], reach: 0.42, liftF: 0.22, liftH: 0.16,
  body: (p) => ({ y: -0.035 + 0.035 * wave(p * 2, 0.85), pitch: 0, tuck: 0.02, neck: 0.08, head: 0, tail: 0.35, lean: 0.06, rise: 0.05 + 0.04 * wave(p, 0.1) }),
};
/** Galopp: bakbenen först, sedan frambenen, sedan ett svävmoment där benen samlas under kroppen. */
const GALLOP: Gait = {
  stride: (v) => 1.35 + 0.33 * v, phase: [0, 0.13, 0.4, 0.54], reach: 0.45, liftF: 0.42, liftH: 0.3,
  body: (p) => ({
    y: -0.05 + 0.055 * wave(p, 0.93), pitch: 0.1 * wave(p, 0.08), tuck: 0.2 * wave(p, 0.95),
    neck: 0.42 - 0.1 * wave(p, 0.12), head: -0.24 + 0.08 * wave(p, 0.2), tail: 0.95 + 0.16 * wave(p, 0.3), lean: 0.3 + 0.05 * wave(p, 0.5), rise: 0.06 + 0.03 * wave(p, 0.4),
  }),
};

/** Hovens läge vid fasen p (0 = sätts ner) för ett ben som står på marken andelen duty. */
function footAt(p: number, duty: number, reach: number, lift: number, front: boolean, out: FootPose): void {
  if (p < duty) {
    // På marken: följer marken bakåt i exakt samma fart. Kotan fjädrar, och mot slutet rullar hoven över tån.
    const s = p / duty;
    out.z = reach * (1 - 2 * s);
    out.y = 0;
    out.a = 0.4 + 0.25 * Math.sin(Math.min(1, s / 0.75) * Math.PI) - smooth(0.6, 1, s);
    return;
  }
  // I luften: benet viks ihop, förs fram, sträcks och börjar gå bakåt strax innan det sätts ner.
  const s = (p - duty) / (1 - duty);
  const m = -2 * reach * ((1 - duty) / duty) * 0.35;
  const s2 = s * s;
  const s3 = s2 * s;
  out.z = (2 * s3 - 3 * s2 + 1) * -reach + (s3 - 2 * s2 + s) * m + (-2 * s3 + 3 * s2) * reach + (s3 - s2) * m;
  const peak = front ? 0.45 : 0.4;
  const h = s < peak ? Math.sin((s / peak) * (Math.PI / 2)) : Math.cos(((s - peak) / (1 - peak)) * (Math.PI / 2));
  out.y = lift * h * h * (3 - 2 * h);
  out.a = lerp(-0.6, 0.4, smooth(0.45, 0.95, s)) - (0.35 + lift * 1.6) * Math.sin(Math.min(1, s / 0.75) * Math.PI);
}

/** Tvåledat ben i sidoplanet. Returnerar vinklarna (0 = rakt ner, + = framåt) för övre och nedre delen; leden pekar framåt. */
function solve(dz: number, dy: number, l1: number, l2: number, out: [number, number]): void {
  const d = Math.max(Math.abs(l1 - l2) + 0.01, Math.min(l1 + l2 - 0.002, Math.hypot(dz, dy)));
  const base = Math.atan2(dz, -dy);
  const a1 = base + Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
  const kz = Math.sin(a1) * l1;
  const ky = -Math.cos(a1) * l1;
  out[0] = a1;
  out[1] = Math.atan2(Math.sin(base) * d - kz, -(-Math.cos(base) * d - ky));
}

type P2 = readonly [number, number]; // [y, z]
const seglen = (a: P2, b: P2): number => Math.hypot(b[0] - a[0], b[1] - a[1]);
const segang = (a: P2, b: P2): number => Math.atan2(b[1] - a[1], -(b[0] - a[0]));

const F1 = seglen(FRONT.shoulder, FRONT.knee);
const F2 = seglen(FRONT.knee, FRONT.fetlock);
const FA1 = segang(FRONT.shoulder, FRONT.knee);
const FA2 = segang(FRONT.knee, FRONT.fetlock);
const FP = seglen(FRONT.fetlock, FRONT.hoof);
const FPA = segang(FRONT.fetlock, FRONT.hoof);
// Bakbenet: knät och hasen böjs alltid tillsammans (som hos en riktig häst), så låret och skenbenet
// vrids lika mycket. Då räcker en tvåledad lösning: lår + skenben som en del, underbenet som den andra.
const H_SUM: P2 = [HIND.stifle[0] - HIND.hip[0] + HIND.fetlock[0] - HIND.hock[0], HIND.stifle[1] - HIND.hip[1] + HIND.fetlock[1] - HIND.hock[1]];
const H1 = Math.hypot(...H_SUM);
const HA1 = segang([0, 0], H_SUM);
const H2 = seglen(HIND.stifle, HIND.hock);
const HA2 = segang(HIND.stifle, HIND.hock);
const HP = seglen(HIND.fetlock, HIND.hoof);
const HPA = segang(HIND.fetlock, HIND.hoof);

export interface HorsemanInput {
  /** Interpolerad position och riktning. */
  x: number;
  z: number;
  facing: number;
  /** Mjuk tid (interpolerad mellan tickarna). */
  time: number;
  /** Sekunder sedan senaste anfallet började, och slagets längd. */
  sinceAttack: number;
  strike: number;
  /** Markens lutning framåt (radianer, + = uppför). */
  slope: number;
}

export class Horseman {
  readonly root = new THREE.Group();
  private skeleton: THREE.Skeleton;
  private bones: Record<BoneName, THREE.Bone>;
  private rest: Record<BoneName, THREE.Vector3>;
  private last: { x: number; z: number; t: number } | null = null;
  private speed = 0;
  private phase: number;
  private yaw = 0;
  private roll = 0;
  private pitch = 0;
  private readonly seed: number;

  constructor(owner: number, team: THREE.Color, id: number) {
    this.seed = (id * 0.618034) % 1;
    this.phase = this.seed;
    const coat = Math.floor(((id * 0.7548776) % 1) * COATS.length);
    const bones = {} as Record<BoneName, THREE.Bone>;
    const rest = {} as Record<BoneName, THREE.Vector3>;
    const at = new Map<BoneName, THREE.Vector3>();
    for (const [name, parent, x, y, z] of BONES) {
      const b = new THREE.Bone();
      const p = new THREE.Vector3(x, y, z);
      at.set(name, p);
      b.position.copy(parent ? p.clone().sub(at.get(parent)!) : p);
      rest[name] = b.position.clone();
      if (parent) bones[parent].add(b);
      bones[name] = b;
    }
    this.bones = bones;
    this.rest = rest;
    const mesh = new THREE.SkinnedMesh(scoutGeometry(owner, team, coat), MATERIAL);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.add(bones.body);
    mesh.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(BONES.map((b) => bones[b[0]]));
    mesh.bind(this.skeleton);
    mesh.boundingSphere = mesh.geometry.boundingSphere!.clone();
    this.root.add(mesh);
    this.root.scale.setScalar(HORSE_SCALE);
    this.root.rotation.order = 'YXZ';
  }

  /** Släpper skelettets textur på grafikkortet när enheten tas bort (nätet och materialet delas). */
  dispose(): void {
    this.skeleton.dispose();
  }

  update(i: HorsemanInput): void {
    // --- Fart och fas från sträckan ---
    if (!this.last) {
      this.last = { x: i.x, z: i.z, t: i.time };
      this.yaw = i.facing;
      this.pitch = i.slope;
    }
    const dt = Math.max(0, Math.min(0.1, i.time - this.last.t));
    let dist = Math.hypot(i.x - this.last.x, i.z - this.last.z) / HORSE_SCALE;
    if (dist > 3) dist = 0; // flyttad (t.ex. ut ur ett skydd), inte gången
    this.last = { x: i.x, z: i.z, t: i.time };
    if (dt > 0) this.speed += (dist / dt - this.speed) * (1 - Math.exp(-dt / 0.12));
    const v = this.speed;
    // Hästen svänger mjukt och lutar sig in i svängen.
    let turn = i.facing - this.yaw;
    turn -= Math.round(turn / TAU) * TAU;
    const step = turn * (1 - Math.exp(-dt / 0.09));
    this.yaw += step;
    const wantRoll = dt > 0 ? Math.max(-0.16, Math.min(0.16, -(step / dt) * 0.03 * Math.min(1, v / 4))) : this.roll;
    this.roll += (wantRoll - this.roll) * (1 - Math.exp(-dt / 0.1));
    this.pitch += (i.slope - this.pitch) * (1 - Math.exp(-dt / 0.12));
    this.root.rotation.set(-this.pitch, this.yaw, this.roll);

    // --- Gångart: blanda två grannar i fartskalan ---
    const toTrot = smooth(1.6, 2.4, v);
    const toGallop = smooth(3.4, 4.4, v);
    const [ga, gb, k] = toGallop > 0 ? [TROT, GALLOP, toGallop] : [WALK, TROT, toTrot];
    const stride = lerp(ga.stride(v), gb.stride(v), k);
    this.phase = (this.phase + dist / stride) % 1;
    const p = this.phase;
    const go = smooth(0.15, 0.7, v); // 0 = står still
    const A = ga.body(p);
    const B = gb.body(p);
    const t = i.time + this.seed * 20;
    const breathe = Math.sin(t * 1.7);
    const calm = Math.sin(t * 0.37) * Math.sin(t * 0.23 + 1);
    const idle: BodyPose = { y: -0.012 + 0.004 * breathe, pitch: 0, tuck: 0.03, neck: 0.16 + 0.2 * calm, head: 0.02 - 0.1 * calm, tail: 0.02, lean: -0.02, rise: 0 };
    const b = (key: keyof BodyPose): number => lerp(idle[key], lerp(A[key], B[key], k), go);
    const by = b('y');
    const pitch = b('pitch');
    const tuck = b('tuck');
    const B_ = this.bones;
    B_.body.position.y = this.rest.body.y + by;
    B_.body.rotation.x = -pitch;
    B_.pelvis.rotation.x = -tuck;
    // Stående: vikten vilar på ett bakben, höften sjunker på andra sidan.
    B_.pelvis.rotation.z = (1 - go) * 0.045;
    const neck = b('neck');
    B_.neck1.rotation.x = neck * 0.55;
    B_.neck2.rotation.x = neck * 0.45;
    B_.head.rotation.x = b('head');
    const look = (1 - go) * 0.35 * Math.sin(t * 0.31) * Math.max(0, Math.sin(t * 0.17));
    B_.neck1.rotation.y = look * 0.5 + turn * 0.25;
    B_.neck2.rotation.y = look * 0.5 + turn * 0.2;

    // Svansen: hänger och viftar, strömmar bakåt i galopp.
    const tail = b('tail');
    const swish = (1 - go) * 0.4 * Math.sin(t * 3.1) * Math.max(0, Math.sin(t * 0.7)) + go * 0.1 * Math.sin(TAU * p);
    B_.tail1.rotation.set(tail * 0.8 + pitch, 0, swish * 0.5);
    B_.tail2.rotation.set(-0.05 + tail * 0.25 * (1 + 0.5 * wave(p, 0.45) * go), 0, swish * 0.7);
    B_.tail3.rotation.set(-tail * 0.2 + 0.2 * go * wave(p, 0.6), 0, swish * 0.8);

    // --- Benen ---
    const fa: FootPose = { z: 0, y: 0, a: 0 };
    const fb: FootPose = { z: 0, y: 0, a: 0 };
    const ang: [number, number] = [0, 0];
    for (let n = 0; n < 4; n++) {
      const hind = n < 2;
      const strideA = ga.stride(v);
      const strideB = gb.stride(v);
      footAt((p - ga.phase[n] + 2) % 1, Math.min(0.65, (2 * ga.reach) / strideA), ga.reach, hind ? ga.liftH : ga.liftF, !hind, fa);
      footAt((p - gb.phase[n] + 2) % 1, Math.min(0.65, (2 * gb.reach) / strideB), gb.reach, hind ? gb.liftH : gb.liftF, !hind, fb);
      const restZ = hind ? HIND.hoof[1] : FRONT.hoof[1];
      const restA = hind ? HPA : FPA;
      // Neutrala läget: frambenen under bogen, bakbenen längre in under kroppen i galopp.
      const mid = hind ? lerp(0.05, 0.14, toGallop) : lerp(-0.05, -0.02, toGallop);
      const cocked = n === (this.seed > 0.5 ? 0 : 1) ? 1 - go : 0; // vilande bakben på tåspetsen
      const hz = restZ + (hind ? -0.1 * (1 - go) : 0) + go * (mid + lerp(fa.z, fb.z, k)) + cocked * 0.07;
      const hy = go * lerp(fa.y, fb.y, k) + cocked * 0.03;
      const pa = lerp(restA - cocked * 0.55, lerp(fa.a, fb.a, k), go);
      // Kotans läge i världen → in i kroppens (och bäckenets) system.
      const pl = hind ? HP : FP;
      let fz = hz - Math.sin(pa) * pl;
      let fy = hy + Math.cos(pa) * pl;
      let tilt = 0;
      const undo = (py: number, pz: number, th: number): void => {
        const y = fy - py;
        const z = fz - pz;
        const c = Math.cos(th);
        const s = Math.sin(th);
        fy = py + y * c + z * s;
        fz = pz - y * s + z * c;
        tilt += th;
      };
      fy -= by;
      undo(this.rest.body.y, 0, -pitch);
      if (hind) {
        undo(1.38, -0.22, -tuck);
        const [n1, n2, n3, n4] = n === 0 ? (['hl1', 'hl2', 'hl3', 'hl4'] as const) : (['hr1', 'hr2', 'hr3', 'hr4'] as const);
        solve(fz - HIND.hip[1], fy - HIND.hip[0], H1, H2, ang);
        const r1 = HA1 - ang[0];
        const r2 = HA2 - ang[1];
        B_[n1].rotation.x = r1;
        B_[n2].rotation.x = r2 - r1;
        B_[n3].rotation.x = r1 - r2;
        B_[n4].rotation.x = HPA - pa - tilt - r1;
      } else {
        const [n1, n2, n3] = n === 2 ? (['fl1', 'fl2', 'fl3'] as const) : (['fr1', 'fr2', 'fr3'] as const);
        solve(fz - FRONT.shoulder[1], fy - FRONT.shoulder[0], F1, F2, ang);
        const r1 = FA1 - ang[0];
        const r2 = FA2 - ang[1];
        B_[n1].rotation.x = r1;
        B_[n2].rotation.x = r2 - r1;
        B_[n3].rotation.x = FPA - pa - tilt - r2;
      }
    }

    // --- Ryttaren: följer med i sitsen, fäller lansen och stöter när den anfaller ---
    const s = i.sinceAttack;
    const ready = s < 2.4 ? smooth(0, 0.1, s) * (1 - smooth(1.7, 2.4, s)) : 0;
    const hit = Math.max(0.12, i.strike);
    const thrust = s < hit ? smooth(0.25 * hit, hit, s) : 1 - smooth(hit, hit + 0.35, s);
    B_.rider.position.y = this.rest.rider.y + b('rise');
    B_.rider.rotation.x = b('lean') + pitch * 0.7 + thrust * 0.22;
    B_.rider.rotation.y = -thrust * 0.35;
    B_.rhead.rotation.x = -b('lean') * 0.8 - thrust * 0.15;
    B_.rhead.rotation.y = look * 0.8 + thrust * 0.35;
    B_.arm.rotation.x = -0.25 * ready - thrust * 0.45 + go * 0.05 * wave(p, 0.6);
    B_.arm.position.z = this.rest.arm.z + (thrust * 0.16 - ready * 0.06);
    const level = Math.PI / 2 - LANCE_TILT + 0.12;
    B_.lance.rotation.x = lerp(0.12 * go, level - B_.arm.rotation.x - B_.rider.rotation.x, ready);
  }
}
