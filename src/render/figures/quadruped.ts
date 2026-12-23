// Fyrbent gång: skritt, trav och galopp för hästar, hjortar, vildsvin och får.
//
// Hovarnas banor kommer från gångarten och benen löses med invers kinematik. Fasen drivs av sträckan
// djuret gått, så hovarna står still mot marken. Gångarterna är hästens; mindre djur tar kortare och
// snabbare steg (skalas efter benlängden, som i verkligheten).

import * as THREE from 'three';
import { chain, lerp, smooth, Mesher, type ColorFn, type V3, type Weights, type WeightFn } from './mesher';
import { Mover, Rig, TAU, solveLeg, type BoneDef, type FigureInput } from './figure';

/** Led i sidoplanet: [y, z]. */
type P2 = readonly [number, number];

export interface QuadSpec {
  front: { x: number; shoulder: P2; knee: P2; fetlock: P2; hoof: P2 };
  hind: { x: number; hip: P2; stifle: P2; hock: P2; fetlock: P2; hoof: P2 };
  body: P2;
  pelvis: P2;
  neck1: P2;
  neck2: P2;
  head: P2;
  tail: [P2, P2, P2];
  /** Hur mycket halsen och huvudet rör sig (hästen = 1). */
  neckAmp?: number;
  /** Betar när den står still: halsens och huvudets vinkel nere vid marken. */
  graze?: [number, number];
}

export function quadBones(q: QuadSpec): BoneDef[] {
  const { front: f, hind: h } = q;
  const out: BoneDef[] = [
    ['body', null, 0, ...q.body],
    ['pelvis', 'body', 0, ...q.pelvis],
    ['neck1', 'body', 0, ...q.neck1],
    ['neck2', 'neck1', 0, ...q.neck2],
    ['head', 'neck2', 0, ...q.head],
    ['tail1', 'pelvis', 0, ...q.tail[0]],
    ['tail2', 'tail1', 0, ...q.tail[1]],
    ['tail3', 'tail2', 0, ...q.tail[2]],
  ];
  for (const [n, s] of [['fl', -1], ['fr', 1]] as const) {
    out.push([`${n}1`, 'body', s * f.x, ...f.shoulder], [`${n}2`, `${n}1`, s * f.x, ...f.knee], [`${n}3`, `${n}2`, s * f.x, ...f.fetlock]);
  }
  for (const [n, s] of [['hl', -1], ['hr', 1]] as const) {
    out.push([`${n}1`, 'pelvis', s * h.x, ...h.hip], [`${n}2`, `${n}1`, s * h.x, ...h.stifle], [`${n}3`, `${n}2`, s * h.x, ...h.hock], [`${n}4`, `${n}3`, s * h.x, ...h.fetlock]);
  }
  return out;
}

// ---------- Form ----------

/** Bålens ring: [överkant z, y, underkant z, y, halva bredden, bredast nedtill]. */
export type TrunkRing = [number, number, number, number, number, number];
/** Benets ring: [y, bakkant z, framkant z, halva bredden, x]. */
export type LegRing = [number, number, number, number, number];

/** Bålens tvärsnitt vid z (rak ring), för sådant som ligger utanpå kroppen. */
export function trunkAt(trunk: TrunkRing[], z: number): { top: number; bottom: number; w: number; wide: number } {
  let i = 0;
  while (i < trunk.length - 2 && trunk[i + 1][0] < z) i++;
  const [a, b] = [trunk[i], trunk[i + 1]];
  const t = Math.max(0, Math.min(1, (z - a[0]) / (b[0] - a[0])));
  return { top: lerp(a[1], b[1], t), bottom: lerp(a[3], b[3], t), w: lerp(a[4], b[4], t), wide: lerp(a[5], b[5], t) };
}

/** Bål, hals och huvud i ett stycke. */
export function buildTrunk(m: Mesher, trunk: TrunkRing[], seg: number, color: ColorFn, weight: WeightFn, bump?: (ring: number, angle: number) => number): void {
  m.tube(trunk.map(([tz, ty, bz, by, w, wide], i) => ({
    c: [0, (ty + by) / 2, (tz + bz) / 2] as V3, u: [0, (ty - by) / 2, (tz - bz) / 2] as V3, v: [w, 0, 0] as V3, wide, grow: bump && ((a: number) => bump(i, a)),
  })), seg, color, weight);
}

/** Fyra ben: lår och bog går in i kroppen, nedåt smalnar de till skenben, kota och hov (eller klöv). */
export function buildLegs(m: Mesher, q: QuadSpec, trunk: TrunkRing[], front: LegRing[], hind: LegRing[], seg: number, color: (y: number, hind: boolean) => THREE.Color): void {
  const k = q.front.shoulder[0] / 1.36;
  const band = (y: number, up: number, down: number): [number, number] => [-(y + up * k), -(y - down * k)];
  const leg = (rings: LegRing[], side: number, names: string[], root: string, cuts: [number, number][], rootCut: [number, number], isHind: boolean): void => {
    const from = m.count;
    m.tube(rings.map(([y, b, f, w, x]) => ({ c: [side * x, y, (b + f) / 2] as V3, u: [0, 0, (f - b) / 2] as V3, v: [w, 0, 0] as V3 })), seg, (_x, y) => color(y, isHind), (_x, y) => {
      const r = smooth(rootCut[0], rootCut[1], -y);
      const w: Weights = [[root, 1 - r], ...chain(names, cuts, -y).map(([n, a]): [string, number] => [n, a * r])];
      return w.filter((a) => a[1] > 0.001);
    });
    // Överst får benet bålens ljus, så att skarven inte syns.
    const top = isHind ? q.hind.hip[0] : q.front.shoulder[0];
    m.soften(from, (x, y, z) => {
      const t = trunkAt(trunk, z);
      const h = (t.top - t.bottom) / 2;
      return [x / (t.w * t.w), (y - (t.top + t.bottom) / 2) / (h * h), 0];
    }, (_x, y) => smooth(top - (isHind ? 0.28 : 0.38) * k, top - (isHind ? 0.02 : 0.12) * k, y) * 0.9);
  };
  for (const [s, f, h] of [[-1, 'fl', 'hl'], [1, 'fr', 'hr']] as const) {
    leg(front, s, [`${f}1`, `${f}2`, `${f}3`], 'body', [band(q.front.knee[0], 0.06, 0.06), band(q.front.fetlock[0], 0.03, 0.04)], band(q.front.shoulder[0], 0.06, 0.28), false);
    leg(hind, s, [`${h}1`, `${h}2`, `${h}3`, `${h}4`], 'pelvis', [band(q.hind.stifle[0], 0.08, 0.14), band(q.hind.hock[0], 0.07, 0.06), band(q.hind.fetlock[0], 0.03, 0.05)], band(q.hind.hip[0], 0.18, 0.12), true);
  }
}

/** Benringar utifrån lederna: thick = halva djupet upptill, vid knät och på skenbenet. */
export function legRings(q: QuadSpec, hind: boolean, thick: [number, number, number]): LegRing[] {
  const joints: P2[] = hind ? [q.hind.hip, q.hind.stifle, q.hind.hock, q.hind.fetlock, q.hind.hoof] : [q.front.shoulder, q.front.knee, q.front.fetlock, q.front.hoof];
  const x = hind ? q.hind.x : q.front.x;
  const [top, mid, low] = thick;
  const k = joints[0][0] / 1.36;
  const last = joints.length - 1;
  // [led, andel mot nästa led, halvt djup]
  const plan: [number, number, number][] = hind
    ? [[0, -0.12, top * 0.7], [0, 0.35, top], [0, 0.9, top * 0.88], [1, 0.4, mid * 1.45], [1, 0.8, mid * 0.95], [2, 0, mid], [2, 0.3, low * 1.05], [2, 0.75, low]]
    : [[0, -0.12, top * 0.6], [0, 0.12, top], [0, 0.4, top * 0.82], [0, 0.7, mid * 1.15], [0, 0.95, mid], [1, 0.08, mid * 0.95], [1, 0.4, low], [1, 0.8, low]];
  const rings: LegRing[] = plan.map(([j, t, d], i) => {
    const [a, b] = [joints[j], joints[j + 1]];
    const z = lerp(a[1], b[1], Math.max(0, t));
    return [a[0] + (b[0] - a[0]) * t, z - d, z + d, d * (i < 3 ? 0.62 : 0.8), x * (i === 0 ? 0.75 : i === 1 ? 0.9 : 1)];
  });
  const f = joints[last - 1];
  const h = joints[last];
  rings.push([f[0], f[1] - low * 1.25, f[1] + low * 1.1, low, x], [0.075 * k, h[1] - low * 1.2, h[1] + low * 1.1, low * 1.05, x], [0.068 * k, h[1] - low * 1.3, h[1] + low * 1.2, low * 1.15, x], [0, h[1] - low * 1.4, h[1] + low * 1.7, low * 1.3, x]);
  return rings;
}

/** Bålens benvikter: bäcken, kropp, hals och huvud. rise = hur mycket halsen reser sig (0 = rakt fram). */
export function trunkWeight(q: QuadSpec, rise: number): WeightFn {
  const k = q.front.shoulder[0] / 1.36;
  const s = (z: number, y: number): number => z + (y - q.neck1[0]) * rise;
  const [a, b, c] = [q.neck1, q.neck2, q.head].map((j) => s(j[1], j[0]));
  return (_x, y, z) => (z < 0.2 * k
    ? chain(['pelvis', 'body'], [[-0.42 * k, 0.02 * k]], z)
    : chain(['body', 'neck1', 'neck2', 'head'], [[a - 0.08 * k, a + 0.12 * k], [b - 0.08 * k, b + 0.08 * k], [c - 0.1 * k, c + 0.01 * k]], s(z, y)));
}

// ---------- Gångarter ----------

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

const seglen = (a: P2, b: P2): number => Math.hypot(b[0] - a[0], b[1] - a[1]);
const segang = (a: P2, b: P2): number => Math.atan2(b[1] - a[1], -(b[0] - a[0]));

/** Animerar ett fyrbent skelett. Ryttare och annat ovanpå läser fasen och kroppens läge härifrån. */
export class QuadGait {
  /** Var i steget den är (0..1), hur mycket den går (0 = står still) och hur mycket den galopperar. */
  phase: number;
  go = 0;
  gallop = 0;
  pose: BodyPose = { y: 0, pitch: 0, tuck: 0, neck: 0, head: 0, tail: 0, lean: 0, rise: 0 };
  /** Tittar sig omkring (radianer) när den står still. */
  look = 0;
  private readonly size: number;
  private readonly len: { f1: number; f2: number; fa1: number; fa2: number; fp: number; fpa: number; h1: number; h2: number; ha1: number; ha2: number; hp: number; hpa: number };

  constructor(private rig: Rig, private spec: QuadSpec, readonly mover: Mover, readonly seed: number) {
    this.phase = seed;
    const { front: f, hind: h } = spec;
    this.size = f.shoulder[0] / 1.36;
    // Bakbenet: knät och hasen böjs alltid tillsammans (som hos en riktig häst), så låret och skenbenet
    // vrids lika mycket. Då räcker en tvåledad lösning: lår + skenben som en del, underbenet som den andra.
    const sum: P2 = [h.stifle[0] - h.hip[0] + h.fetlock[0] - h.hock[0], h.stifle[1] - h.hip[1] + h.fetlock[1] - h.hock[1]];
    this.len = {
      f1: seglen(f.shoulder, f.knee), f2: seglen(f.knee, f.fetlock), fa1: segang(f.shoulder, f.knee), fa2: segang(f.knee, f.fetlock),
      fp: seglen(f.fetlock, f.hoof), fpa: segang(f.fetlock, f.hoof),
      h1: Math.hypot(...sum), ha1: segang([0, 0], sum), h2: seglen(h.stifle, h.hock), ha2: segang(h.stifle, h.hock),
      hp: seglen(h.fetlock, h.hoof), hpa: segang(h.fetlock, h.hoof),
    };
  }

  update(i: FigureInput): void {
    const { rig, spec, size, mover } = this;
    const B = rig.bones;
    const rest = rig.rest;
    // Små djur byter gångart vid lägre fart: farten räknas om till "hästfart".
    const v = mover.speed / Math.sqrt(size);

    // --- Gångart: blanda två grannar i fartskalan ---
    const toTrot = smooth(1.6, 2.4, v);
    const toGallop = smooth(3.4, 4.4, v);
    const [ga, gb, k] = toGallop > 0 ? [TROT, GALLOP, toGallop] : [WALK, TROT, toTrot];
    const strideA = ga.stride(v);
    const strideB = gb.stride(v);
    this.phase = (this.phase + mover.dist / (lerp(strideA, strideB, k) * size)) % 1;
    const p = this.phase;
    const go = smooth(0.15, 0.7, v);
    this.go = go;
    this.gallop = toGallop;
    const pa_ = ga.body(p);
    const pb_ = gb.body(p);
    const t = i.time + this.seed * 20;
    const breathe = Math.sin(t * 1.7);
    const calm = Math.sin(t * 0.37) * Math.sin(t * 0.23 + 1);
    const idle: BodyPose = { y: -0.012 + 0.004 * breathe, pitch: 0, tuck: 0.03, neck: 0.16 + 0.2 * calm, head: 0.02 - 0.1 * calm, tail: 0.02, lean: -0.02, rise: 0 };
    const pose = this.pose;
    for (const key of Object.keys(idle) as (keyof BodyPose)[]) pose[key] = lerp(idle[key], lerp(pa_[key], pb_[key], k), go);
    const amp = spec.neckAmp ?? 1;
    let neck = pose.neck * amp;
    let head = pose.head * amp;
    if (spec.graze) {
      // Betar: huvudet nere vid marken långa stunder, upp och tittar ibland.
      const down = (1 - go) * smooth(-0.35, 0.1, Math.sin(t * 0.29) + 0.25 * Math.sin(t * 0.83));
      neck = lerp(neck, spec.graze[0] + 0.03 * Math.sin(t * 5), down);
      head = lerp(head, spec.graze[1] + 0.06 * Math.sin(t * 5 + 1), down);
    }
    const by = pose.y * size;
    const { pitch, tuck } = pose;
    B.body.position.y = rest.body.y + by;
    B.body.rotation.x = -pitch;
    B.pelvis.rotation.x = -tuck;
    // Stående: vikten vilar på ett bakben, höften sjunker på andra sidan.
    B.pelvis.rotation.z = (1 - go) * 0.045;
    B.neck1.rotation.x = neck * 0.55;
    B.neck2.rotation.x = neck * 0.45;
    B.head.rotation.x = head;
    this.look = (1 - go) * 0.35 * Math.sin(t * 0.31) * Math.max(0, Math.sin(t * 0.17));
    B.neck1.rotation.y = (this.look * 0.5 + mover.turn * 0.25) * amp;
    B.neck2.rotation.y = (this.look * 0.5 + mover.turn * 0.2) * amp;

    // Svansen: hänger och viftar, strömmar bakåt i galopp.
    const tail = pose.tail;
    const swish = (1 - go) * 0.4 * Math.sin(t * 3.1) * Math.max(0, Math.sin(t * 0.7)) + go * 0.1 * Math.sin(TAU * p);
    B.tail1.rotation.set(tail * 0.8 + pitch, 0, swish * 0.5);
    B.tail2.rotation.set(-0.05 + tail * 0.25 * (1 + 0.5 * wave(p, 0.45) * go), 0, swish * 0.7);
    B.tail3.rotation.set(-tail * 0.2 + 0.2 * go * wave(p, 0.6), 0, swish * 0.8);

    // --- Benen ---
    const L = this.len;
    const cock = this.seed > 0.5 ? 0 : 1;
    for (let n = 0; n < 4; n++) {
      const hind = n < 2;
      footAt((p - ga.phase[n] + 2) % 1, Math.min(0.65, (2 * ga.reach) / strideA), ga.reach, hind ? ga.liftH : ga.liftF, !hind, footA);
      footAt((p - gb.phase[n] + 2) % 1, Math.min(0.65, (2 * gb.reach) / strideB), gb.reach, hind ? gb.liftH : gb.liftF, !hind, footB);
      const restZ = hind ? spec.hind.hoof[1] : spec.front.hoof[1];
      const restA = hind ? L.hpa : L.fpa;
      // Neutrala läget: frambenen under bogen, bakbenen längre in under kroppen i galopp.
      const mid = hind ? lerp(0.05, 0.14, toGallop) : lerp(-0.05, -0.02, toGallop);
      const cocked = n === cock ? 1 - go : 0; // vilande bakben på tåspetsen
      const hz = restZ + size * ((hind ? -0.1 * (1 - go) : 0) + go * (mid + lerp(footA.z, footB.z, k)) + cocked * 0.07);
      const hy = size * (go * lerp(footA.y, footB.y, k) + cocked * 0.03);
      const pa = lerp(restA - cocked * 0.55, lerp(footA.a, footB.a, k), go);
      // Kotans läge i världen → in i kroppens (och bäckenets) system.
      const pl = hind ? L.hp : L.fp;
      let fz = hz - Math.sin(pa) * pl;
      let fy = hy + Math.cos(pa) * pl - by;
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
      undo(spec.body[0], spec.body[1], -pitch);
      if (hind) {
        undo(spec.pelvis[0], spec.pelvis[1], -tuck);
        const name = n === 0 ? 'hl' : 'hr';
        solveLeg(fz - spec.hind.hip[1], fy - spec.hind.hip[0], L.h1, L.h2, ang);
        const r1 = L.ha1 - ang[0];
        const r2 = L.ha2 - ang[1];
        B[`${name}1`].rotation.x = r1;
        B[`${name}2`].rotation.x = r2 - r1;
        B[`${name}3`].rotation.x = r1 - r2;
        B[`${name}4`].rotation.x = L.hpa - pa - tilt - r1;
      } else {
        const name = n === 2 ? 'fl' : 'fr';
        solveLeg(fz - spec.front.shoulder[1], fy - spec.front.shoulder[0], L.f1, L.f2, ang);
        const r1 = L.fa1 - ang[0];
        const r2 = L.fa2 - ang[1];
        B[`${name}1`].rotation.x = r1;
        B[`${name}2`].rotation.x = r2 - r1;
        B[`${name}3`].rotation.x = L.fpa - pa - tilt - r2;
      }
    }
  }

  /** Död: ligger på sidan med slappa ben och hals. */
  lie(): void {
    const B = this.rig.bones;
    B.neck1.rotation.set(0.35, 0.25, 0);
    B.neck2.rotation.set(0.25, 0.2, 0);
    B.head.rotation.set(-0.2, 0, 0);
    for (const [n, a] of [['fl', 0.1], ['fr', -0.35]] as const) {
      B[`${n}1`].rotation.x = a;
      B[`${n}2`].rotation.x = 0.7;
      B[`${n}3`].rotation.x = 0.5;
    }
    for (const [n, a] of [['hl', 0.35], ['hr', 0.05]] as const) {
      B[`${n}1`].rotation.x = a;
      B[`${n}2`].rotation.x = 0.35;
      B[`${n}3`].rotation.x = -0.3;
      B[`${n}4`].rotation.x = 0.3;
    }
    B.tail1.rotation.set(0.2, 0, 0.2);
  }
}

const footA: FootPose = { z: 0, y: 0, a: 0 };
const footB: FootPose = { z: 0, y: 0, a: 0 };
const ang: [number, number] = [0, 0];
