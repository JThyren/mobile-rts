// Människor till fots: gång och språng, arbete, och anfall för varje vapen.
//
// Rörelserna byggs av poser: var handen med vapnet är, hur vapnet pekar, var den andra handen är och
// hur kroppen vrids. Poserna blandas mjukt och armarna löses med invers kinematik, så händerna
// alltid håller i det de håller i. Fötterna följer marken: fasen drivs av sträckan figuren gått.

import * as THREE from 'three';
import { Mover, Rig, TAU, boneIndex, solveLeg, type Figure, type FigureInput, type Job } from './figure';
import { teamColors } from './gear';
import { Mesher, lerp, smooth, type V3 } from './mesher';
import { J, STRING_REST, TOOLS, buildHuman, humanBones, looks, type HumanKind } from './outfit';

/** Spelenheter per meter. En aning större än hästarna, så att en ensam man syns på mobilen. */
const HUMAN_SCALE = 0.445;
/** Tunga soldater är lite större, som förut. */
const SIZE: Partial<Record<HumanKind, number>> = { longswordsman: 1.05, twoHandedSwordsman: 1.06, champion: 1.09, pikeman: 1.02, halberdier: 1.04, villager: 0.98, drabant: 1.05, eliteDrabant: 1.09 };

// ---------- Poser ----------

const vec = (p: readonly number[]): THREE.Vector3 => new THREE.Vector3(p[0], p[1], p[2]);
const HIPS = vec(J.hips);
const CHEST = vec(J.chest);
/** Så stor del av framåtböjningen som sker i höften (resten i ryggen). */
const HIP_BEND = 0.4;

interface PoseSpec {
  /** Höger hand och vapnets riktning (skaftet) och framsida (egg). Allt i meter sett utifrån, figuren tittar mot +z. */
  r: V3;
  d?: V3;
  e?: V3;
  /** Vänster hand: fri i punkten l (med sköldens upp- och utåtriktning), eller på vapenskaftet (on m från höger hand). */
  l?: V3;
  ld?: V3;
  le?: V3;
  on?: number;
  /** Kroppen: vridning åt vänster (+), framåtböjning, lutning, djupt i knäna, framåt, fötterna isär (vänster fram), nick. */
  twist?: number;
  bend?: number;
  side?: number;
  crouch?: number;
  push?: number;
  step?: number;
  nod?: number;
  /** Handen flyttar sig utåt på skaftet, så att spetsen inte går rakt igenom motståndaren (m). */
  slide?: number;
}

const tmpM = new THREE.Matrix4();
/** Riktning + framsida → vridning (skaftet längs +y, framsidan längs +z). */
function basis(d: V3, e?: V3): THREE.Quaternion {
  const y = vec(d).normalize();
  const z = e ? vec(e) : new THREE.Vector3(0, -y.z, y.y);
  z.addScaledVector(y, -z.dot(y)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(tmpM.makeBasis(y.clone().cross(z), y, z));
}

/** En färdig pose, räknad i bröstkorgens system, så att vapnet följer med när kroppen vrids. */
class Pose {
  r = new THREE.Vector3();
  q = new THREE.Quaternion();
  l = new THREE.Vector3();
  lq = new THREE.Quaternion();
  /** 1 = vänster hand på vapenskaftet, reach m från höger. */
  on = 0;
  reach = 0;
  twist = 0;
  bend = 0;
  side = 0;
  crouch = 0;
  push = 0;
  step = 0;
  nod = 0;
  slide = 0;

  static of(s: PoseSpec): Pose {
    const p = new Pose();
    p.twist = s.twist ?? 0;
    p.bend = s.bend ?? 0;
    p.side = s.side ?? 0;
    p.crouch = s.crouch ?? 0;
    p.push = s.push ?? 0;
    p.step = s.step ?? 0;
    p.nod = s.nod ?? 0;
    p.slide = s.slide ?? 0;
    p.on = s.on === undefined ? 0 : 1;
    p.reach = s.on ?? 0;
    const hipQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(p.bend * HIP_BEND, 0, 0));
    const chestQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(p.bend * (1 - HIP_BEND), p.twist, p.side, 'YXZ'));
    const at = CHEST.clone().sub(HIPS).applyQuaternion(hipQ).add(HIPS).add(new THREE.Vector3(0, -p.crouch, p.push));
    const inv = hipQ.multiply(chestQ).invert();
    const local = (v: V3): THREE.Vector3 => vec(v).sub(at).applyQuaternion(inv);
    p.r.copy(local(s.r));
    p.q.copy(inv).multiply(basis(s.d ?? [0, 1, 0], s.e));
    p.l.copy(local(s.l ?? [-s.r[0], s.r[1], s.r[2]]));
    p.lq.copy(inv).multiply(basis(s.ld ?? [0, 1, 0], s.le ?? [0, 0, 1]));
    return p;
  }

  copy(b: Pose): this {
    this.r.copy(b.r);
    this.q.copy(b.q);
    this.l.copy(b.l);
    this.lq.copy(b.lq);
    for (const k of SCALARS) this[k] = b[k];
    return this;
  }

  /** Blandar in b (0 = inget, 1 = helt). */
  mix(b: Pose, t: number): this {
    if (t <= 0) return this;
    if (t >= 1) return this.copy(b);
    this.r.lerp(b.r, t);
    this.q.slerp(b.q, t);
    this.l.lerp(b.l, t);
    this.lq.slerp(b.lq, t);
    // Skaftgreppets plats blandas bara när båda håller i skaftet.
    const reach = this.on < 0.01 ? b.reach : b.on < 0.01 ? this.reach : lerp(this.reach, b.reach, t);
    for (const k of SCALARS) this[k] = lerp(this[k], b[k], t);
    this.reach = reach;
    return this;
  }
}
const SCALARS = ['on', 'reach', 'twist', 'bend', 'side', 'crouch', 'push', 'step', 'nod', 'slide'] as const;

const P = Pose.of;
/** Närstrid: vila, förflyttning, gard, uppladdat slag och träff. */
interface Melee {
  idle: Pose;
  move: Pose;
  guard: Pose;
  back: Pose;
  hit: Pose;
}
const SWORD: Melee = {
  idle: P({ r: [-0.28, 0.9, 0.1], d: [-0.18, -0.42, 0.88], l: [0.27, 1.02, 0.14], le: [0.6, 0, 0.8] }),
  move: P({ r: [-0.29, 1.02, 0.12], d: [-0.12, 0.75, 0.65], l: [0.22, 1.12, 0.22], le: [0.45, 0, 0.9], bend: 0.06 }),
  guard: P({ r: [-0.27, 1.16, 0.24], d: [0.12, 0.92, 0.36], l: [0.15, 1.2, 0.34], le: [0.12, 0.05, 1], twist: -0.25, bend: 0.12, crouch: 0.09, step: 0.17 }),
  back: P({ r: [-0.27, 1.62, -0.02], d: [0.15, 0.5, -0.85], l: [0.17, 1.24, 0.34], le: [0.15, 0.05, 1], twist: -0.55, bend: 0.02, crouch: 0.07, push: -0.03, step: 0.19 }),
  hit: P({ r: [0.05, 1.08, 0.5], d: [0.3, -0.3, 0.9], e: [0.75, -0.65, 0], l: [0.3, 1.12, 0.14], le: [0.6, 0, 0.8], twist: 0.4, bend: 0.3, crouch: 0.13, push: 0.1, step: 0.24 }),
};
const SPEAR: Melee = {
  idle: P({ r: [-0.3, 1.0, 0.16], d: [-0.05, 1, 0.03], l: [0.25, 1.0, 0.16], le: [0.45, 0, 0.9] }),
  move: P({ r: [-0.28, 0.98, 0.08], d: [0, 0.62, 0.78], l: [0.22, 1.08, 0.22], le: [0.45, 0, 0.9], bend: 0.06 }),
  guard: P({ r: [-0.27, 1.22, 0.02], d: [0.1, -0.02, 1], l: [0.15, 1.18, 0.34], le: [0.15, 0.05, 1], twist: -0.35, bend: 0.12, crouch: 0.1, step: 0.2, slide: 0.3 }),
  back: P({ r: [-0.27, 1.28, -0.16], d: [0.12, -0.05, 1], l: [0.15, 1.2, 0.34], le: [0.15, 0.05, 1], twist: -0.6, bend: 0.05, crouch: 0.1, push: -0.05, step: 0.2, slide: 0.3 }),
  hit: P({ r: [-0.12, 1.26, 0.56], d: [0.05, -0.08, 1], l: [0.26, 1.12, 0.14], le: [0.5, 0, 0.85], twist: 0.35, bend: 0.28, crouch: 0.15, push: 0.13, step: 0.27, slide: 0.3 }),
};
const PIKE: Melee = {
  idle: P({ r: [-0.2, 1.17, 0.24], d: [0, 1, 0.02], on: 0.22, step: 0.03 }),
  move: P({ r: [-0.24, 1.02, 0.06], d: [0.08, 0.72, 0.69], on: 0.36, twist: -0.2, bend: 0.06 }),
  guard: P({ r: [-0.22, 1.12, -0.24], d: [0.2, 0.03, 1], on: 0.52, twist: -0.6, bend: 0.12, crouch: 0.12, step: 0.24, slide: 0.55 }),
  back: P({ r: [-0.24, 1.15, -0.34], d: [0.2, 0.03, 1], on: 0.52, twist: -0.8, bend: 0.05, crouch: 0.12, push: -0.07, step: 0.24, slide: 0.55 }),
  hit: P({ r: [-0.13, 1.16, 0.1], d: [0.12, 0.0, 1], on: 0.5, twist: -0.15, bend: 0.26, crouch: 0.17, push: 0.12, step: 0.29, slide: 0.55 }),
};
/** Tvåhandssvärd: höger hand vid parerstången, vänster längst ner på handtaget. I vila ligger klingan mot axeln. */
const GREATSWORD: Melee = {
  idle: P({ r: [-0.1, 1.22, 0.25], d: [-0.42, 0.8, -0.32], e: [0.3, 0.5, 0.8], on: -0.2, step: 0.04 }),
  move: P({ r: [-0.12, 1.2, 0.24], d: [-0.42, 0.75, -0.42], e: [0.3, 0.5, 0.8], on: -0.2, twist: -0.1, bend: 0.07 }),
  guard: P({ r: [-0.1, 1.14, 0.3], d: [0.1, 0.78, 0.55], on: -0.2, twist: -0.3, bend: 0.12, crouch: 0.1, step: 0.2 }),
  back: P({ r: [-0.13, 1.68, 0.02], d: [-0.1, 0.45, -0.88], on: -0.2, twist: -0.5, bend: -0.02, crouch: 0.07, push: -0.04, step: 0.21 }),
  hit: P({ r: [0.02, 1.04, 0.48], d: [0.22, -0.3, 0.92], e: [0.7, -0.7, 0], on: -0.2, twist: 0.32, bend: 0.34, crouch: 0.16, push: 0.12, step: 0.27 }),
};
const MELEE: Partial<Record<HumanKind, Melee>> = {
  swordsman: SWORD, spearman: SPEAR, pikeman: PIKE, halberdier: PIKE, twoHandedSwordsman: GREATSWORD,
  // Mästaren vilar på svärdet med spetsen i marken.
  champion: { ...GREATSWORD, idle: P({ r: [-0.03, 1.13, 0.31], d: [0, -1, 0.06], e: [1, 0, 0], on: -0.16, step: 0.05 }) },
  drabant: { ...SWORD, idle: P({ r: [-0.27, 0.98, 0.16], d: [-0.08, 0.95, 0.25], l: [0.24, 1.08, 0.2], le: [0.35, 0, 0.95] }) },
  eliteDrabant: { ...SWORD, idle: P({ r: [-0.27, 0.98, 0.16], d: [-0.08, 0.95, 0.25], l: [0.24, 1.08, 0.2], le: [0.35, 0, 0.95] }) },
  // Facklan hålls högt och bort från krutet.
  petard: {
    ...SWORD,
    idle: P({ r: [-0.3, 1.12, 0.26], d: [-0.12, 1, 0.12], l: [0.22, 1.0, 0.12], bend: 0.1 }),
    move: P({ r: [-0.31, 1.2, 0.26], d: [-0.1, 0.95, 0.25], l: [0.22, 1.05, 0.15], bend: 0.2 }),
    guard: P({ r: [-0.29, 1.3, 0.3], d: [-0.05, 0.95, 0.3], l: [0.22, 1.05, 0.2], bend: 0.18, crouch: 0.08, step: 0.17 }),
  },
  longswordsman: {
    ...SWORD,
    idle: P({ r: [-0.26, 1.0, 0.18], d: [-0.05, 0.93, -0.35], l: [0.25, 1.02, 0.17], le: [0.45, 0, 0.9] }),
    move: P({ r: [-0.28, 1.05, 0.14], d: [-0.1, 0.9, -0.3], l: [0.2, 1.12, 0.23], le: [0.4, 0, 0.9], bend: 0.06 }),
  },
};

/** Båge: vänster hand håller bågen, höger drar strängen. Kroppen står med sidan mot målet. */
const BOW = {
  idle: P({ r: [-0.26, 0.9, 0.05], l: [0.27, 0.92, 0.1], ld: [0.05, 0.75, 0.6], le: [0.1, -0.6, 0.75] }),
  move: P({ r: [-0.25, 1.05, 0.12], l: [0.27, 0.95, 0.12], ld: [0, 0.35, 0.95], le: [0.2, -0.95, 0.35], bend: 0.08 }),
  aim: P({ r: [-0.12, 1.48, 0.1], l: [0.1, 1.44, 0.62], ld: [0.08, 1, 0], le: [0, 0.03, 1], twist: -0.95, step: 0.16, crouch: 0.03 }),
  reach: P({ r: [-0.16, 1.66, -0.13], l: [0.16, 1.2, 0.5], ld: [0.35, 0.9, 0.1], le: [0, 0, 1], twist: -0.6, step: 0.16, crouch: 0.03 }),
  nock: P({ r: [-0.02, 1.28, 0.25], l: [0.12, 1.25, 0.48], ld: [0.4, 0.9, 0], le: [0, -0.15, 1], twist: -0.65, step: 0.16, crouch: 0.03, nod: 0.15 }),
};
const CROSSBOW = {
  idle: P({ r: [-0.2, 1.05, 0.14], d: [0.45, -0.35, 0.8], on: 0.3 }),
  move: P({ r: [-0.21, 1.08, 0.12], d: [0.5, 0.25, 0.8], on: 0.3, twist: -0.1, bend: 0.06 }),
  aim: P({ r: [-0.1, 1.45, 0.24], d: [0.03, 0.02, 1], on: 0.33, twist: -0.45, step: 0.16, crouch: 0.03, nod: 0.08 }),
  kick: P({ r: [-0.1, 1.47, 0.16], d: [0.03, 0.14, 1], on: 0.33, twist: -0.52, bend: -0.05, step: 0.16, crouch: 0.03, nod: 0.05 }),
  load: P({ r: [-0.12, 0.9, 0.38], d: [0.08, -0.85, 0.5], l: [0.08, 0.72, 0.47], twist: -0.1, bend: 0.45, crouch: 0.06, step: 0.12 }),
  pull: P({ r: [-0.12, 0.92, 0.36], d: [0.08, -0.85, 0.5], l: [0.05, 1.02, 0.27], twist: 0.05, bend: 0.2, crouch: 0.02, step: 0.12 }),
};
const THROW = {
  idle: P({ r: [-0.28, 0.98, 0.14], d: [-0.03, 0.9, 0.43], l: [0.26, 1.0, 0.15], le: [0.55, 0, 0.85] }),
  move: P({ r: [-0.28, 1.0, 0.1], d: [0, 0.35, 0.94], l: [0.22, 1.1, 0.22], le: [0.45, 0, 0.9], bend: 0.06 }),
  aim: P({ r: [-0.3, 1.66, -0.2], d: [0.12, 0.16, 1], l: [0.14, 1.36, 0.46], le: [0.1, 0.25, 1], twist: -0.75, bend: -0.1, step: 0.2, crouch: 0.07, push: -0.05 }),
  thrown: P({ r: [0.02, 1.32, 0.52], d: [0.15, -0.55, 0.8], l: [0.27, 1.08, 0.08], le: [0.6, 0, 0.8], twist: 0.45, bend: 0.32, step: 0.24, crouch: 0.1, push: 0.12 }),
  reach: P({ r: [-0.2, 1.62, -0.1], d: [0, 0.9, 0.3], l: [0.17, 1.2, 0.34], le: [0.2, 0, 1], twist: -0.35, step: 0.17, crouch: 0.04 }),
};
const MONK = {
  idle: P({ r: [-0.29, 1.05, 0.2], d: [0, 1, 0.02], l: [0.1, 1.1, 0.24] }),
  move: P({ r: [-0.29, 1.1, 0.22], d: [0, 0.97, 0.2], l: [0.26, 0.95, 0.06], bend: 0.06 }),
  relic: P({ r: [-0.17, 1.06, 0.36], l: [0.17, 1.06, 0.36], bend: -0.05 }),
  pray: P({ r: [-0.26, 1.5, 0.3], d: [0, 1, 0.05], l: [0.26, 1.55, 0.3], bend: -0.12, nod: -0.25 }),
};
const FREE = P({ r: [-0.255, 0.9, 0.05] });
const FREE_RUN = P({ r: [-0.235, 1.08, 0.13], bend: 0.05 });
/** Villagerns bördor: stockar på axeln, eller korgen i famnen. */
const HAUL_LOGS = P({ r: [-0.21, 1.47, 0.3], l: [0.25, 0.94, 0.06], side: 0.05, bend: 0.06, nod: 0.02 });
const HAUL_BASKET = P({ r: [-0.175, 1.03, 0.32], l: [0.175, 1.03, 0.32], bend: -0.03 });
/** Verktyget i handen på väg till jobbet. */
const CARRY_TOOL = P({ r: [-0.26, 0.98, 0.12], d: [0, 0.55, 0.85], l: [0.235, 1.08, 0.13], bend: 0.05 });

/** Jobben: höjt läge och träff (hugget landar när simuleringen räknar det). */
const WORK: Record<Exclude<Job, null>, { up: Pose; down: Pose }> = {
  // Fäller trädet från sidan, i midjehöjd.
  axe: {
    up: P({ r: [-0.42, 1.36, -0.1], d: [-0.5, 0.45, -0.75], e: [-0.5, 0.2, 0.8], on: -0.14, twist: -0.95, step: 0.14, crouch: 0.05, bend: 0.05 }),
    down: P({ r: [-0.05, 1.0, 0.42], d: [0.1, -0.08, 1], e: [1, -0.35, 0], on: -0.13, twist: 0.05, step: 0.17, crouch: 0.12, bend: 0.32, push: 0.04 }),
  },
  // Hackan över huvudet och rakt ner i berget.
  pick: {
    up: P({ r: [-0.14, 1.72, 0.1], d: [0.12, 0.55, -0.8], on: -0.14, twist: -0.15, step: 0.13, crouch: 0.02, bend: -0.12, nod: 0.15 }),
    down: P({ r: [-0.05, 0.86, 0.46], d: [0.03, -0.2, 1], on: -0.14, twist: 0, step: 0.17, crouch: 0.16, bend: 0.55 }),
  },
  // Kapar ett fällt träd: yxan rakt uppifrån.
  chop: {
    up: P({ r: [-0.14, 1.72, 0.1], d: [0.12, 0.55, -0.8], on: -0.14, twist: -0.15, step: 0.13, crouch: 0.02, bend: -0.12, nod: 0.15 }),
    down: P({ r: [-0.05, 0.8, 0.44], d: [0.03, -0.3, 1], on: -0.14, twist: 0, step: 0.17, crouch: 0.16, bend: 0.55 }),
  },
  hoe: {
    up: P({ r: [-0.13, 1.1, 0.14], d: [0.05, 0.12, 1], on: 0.34, twist: -0.35, step: 0.14, crouch: 0.04, bend: 0.12, nod: 0.2 }),
    down: P({ r: [-0.13, 1.02, 0.14], d: [0.1, -0.78, 0.65], on: 0.34, twist: -0.2, step: 0.15, crouch: 0.08, bend: 0.4 }),
  },
  hammer: {
    up: P({ r: [-0.3, 1.5, 0.14], d: [0.05, 0.75, -0.6], l: [0.16, 1.12, 0.42], twist: -0.3, step: 0.12, crouch: 0.05, bend: 0.08 }),
    down: P({ r: [-0.06, 1.18, 0.46], d: [0.1, 0.2, 0.95], l: [0.16, 1.1, 0.43], twist: 0.05, step: 0.13, crouch: 0.07, bend: 0.22, nod: 0.05 }),
  },
  // Plockar bär: händerna växlar mellan busken och korgen.
  forage: {
    up: P({ r: [-0.16, 0.85, 0.52], l: [0.13, 0.62, 0.38], bend: 0.6, crouch: 0.2, step: 0.1 }),
    down: P({ r: [-0.13, 0.62, 0.38], l: [0.16, 0.85, 0.52], bend: 0.6, crouch: 0.2, step: 0.1, twist: 0.1 }),
  },
  // Styckar viltet på knä.
  knife: {
    up: P({ r: [-0.15, 0.5, 0.42], d: [0.4, -0.5, 0.75], l: [0.14, 0.42, 0.5], bend: 0.75, crouch: 0.38, step: 0.18, twist: -0.1 }),
    down: P({ r: [-0.02, 0.36, 0.56], d: [0.5, -0.6, 0.6], l: [0.16, 0.42, 0.5], bend: 0.85, crouch: 0.4, step: 0.18, twist: 0.1 }),
  },
  javelin: { up: THROW.aim, down: THROW.thrown },
};

// ---------- Gång ----------

interface Foot {
  /** Trampdynan framför/bakom höften, höjden, och fotens vinkel (+ = tårna ner). */
  z: number;
  y: number;
  a: number;
}
const footA: Foot = { z: 0, y: 0, a: 0 };
const footB: Foot = { z: 0, y: 0, a: 0 };

/** Foten vid fasen p (0 = hälen sätts i). Stegets längd på marken är len meter. */
function footAt(p: number, duty: number, len: number, lift: number, toe: number, out: Foot): void {
  if (p < duty) {
    const s = p / duty;
    out.z = len * (0.5 - s);
    out.a = -0.26 * (1 - smooth(0, 0.22, s)) + toe * smooth(0.5, 1, s) ** 1.5;
    out.y = out.a < 0 ? Math.sin(-out.a) * 0.16 : 0;
    return;
  }
  const s = (p - duty) / (1 - duty);
  const m = -len * ((1 - duty) / duty) * 0.4;
  const s2 = s * s;
  const s3 = s2 * s;
  out.z = (2 * s3 - 3 * s2 + 1) * (-len / 2) + (s3 - 2 * s2 + s) * m + (-2 * s3 + 3 * s2) * (len / 2) + (s3 - s2) * m;
  out.y = lift * Math.sin(Math.PI * Math.min(1, s ** 0.75)) ** 1.3 + 0.04 * smooth(0.6, 1, s);
  out.a = lerp(toe + 0.3 * Math.sin(Math.PI * Math.min(1, s * 1.6)), -0.26, smooth(0.15, 0.85, s));
}

/** Trampdynan i förhållande till ankeln. */
const BALL_Z = 0.11;
const ANKLE_Y = J.ankle[1];
const THIGH = Math.hypot(J.hip[1] - J.knee[1], J.knee[2] - J.hip[2]);
const SHIN = Math.hypot(J.knee[1] - J.ankle[1], J.ankle[2] - J.knee[2]);
const THIGH_A = Math.atan2(J.knee[2] - J.hip[2], J.hip[1] - J.knee[1]);
const SHIN_A = Math.atan2(J.ankle[2] - J.knee[2], J.knee[1] - J.ankle[1]);
const legAng: [number, number] = [0, 0];

// ---------- Armar ----------

const SHOULDER = vec(J.shoulder).sub(CHEST);
const UPPER = vec(J.elbow).sub(vec(J.shoulder));
const LOWER = vec(J.grip).sub(vec(J.elbow));
const L1 = UPPER.length();
const L2 = LOWER.length();
const REST = [1, -1].map((s) => ({
  shoulder: SHOULDER.clone().multiply(new THREE.Vector3(s, 1, 1)),
  upper: UPPER.clone().normalize().multiply(new THREE.Vector3(s, 1, 1)),
  lower: LOWER.clone().normalize().multiply(new THREE.Vector3(s, 1, 1)),
  /** Armbågen pekar neråt, bakåt och lite utåt. */
  pole: new THREE.Vector3(s * 0.55, -0.75, -0.6).normalize(),
}));
const vDir = new THREE.Vector3();
const vElbow = new THREE.Vector3();
const vLow = new THREE.Vector3();
const vPole = new THREE.Vector3();
const qInv = new THREE.Quaternion();
const vTmp = new THREE.Vector3();

/** Sträcker armen till punkten hand (i bröstkorgens system). Flyttar hand om den är för långt bort. */
function reachArm(side: 0 | 1, hand: THREE.Vector3, upper: THREE.Bone, lower: THREE.Bone): void {
  const A = REST[side];
  vDir.copy(hand).sub(A.shoulder);
  const want = vDir.length();
  const d = Math.max(0.12, Math.min(L1 + L2 - 0.004, want));
  vDir.divideScalar(want || 1);
  hand.copy(A.shoulder).addScaledVector(vDir, d);
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  vPole.copy(A.pole).addScaledVector(vDir, -A.pole.dot(vDir)).normalize();
  vElbow.copy(vDir).multiplyScalar(a).addScaledVector(vPole, h);
  vLow.copy(hand).sub(A.shoulder).sub(vElbow).normalize();
  upper.quaternion.setFromUnitVectors(A.upper, vElbow.normalize());
  lower.quaternion.setFromUnitVectors(A.lower, vLow.applyQuaternion(qInv.copy(upper.quaternion).invert()));
}

// ---------- Geometri ----------

const GEOMETRY = new Map<string, THREE.BufferGeometry>();
function humanGeometry(kind: HumanKind, owner: number, teamHex: number, look: number): THREE.BufferGeometry {
  const key = `${kind}:${owner}:${look}`;
  let g = GEOMETRY.get(key);
  if (!g) {
    const m = new Mesher(boneIndex(humanBones(kind)));
    buildHuman(m, kind, teamColors(teamHex), look);
    g = m.build();
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.1, 0.2), kind === 'pikeman' || kind === 'halberdier' ? 3 : 1.9);
    GEOMETRY.set(key, g);
  }
  return g;
}

/** Göm en del genom att krympa dess ben till en punkt. */
const show = (b: THREE.Bone, k: number): void => {
  b.scale.setScalar(Math.max(0.0001, k));
};

// ---------- Figuren ----------

export class Human implements Figure {
  private rig: Rig;
  private mover: Mover;
  private seed: number;
  private phase: number;
  private pose = new Pose();
  /** Mjuka övergångar: 1 = står och slåss, arbetar, bär. */
  private fight = 0;
  private work = 0;
  private haul = 0;
  private job: Job = null;
  private stringZ = STRING_REST;

  /** relic: munkens relikmodell (visas när han bär en). */
  constructor(private kind: HumanKind, owner: number, teamHex: number, id: number, private relic: THREE.Object3D | null = null) {
    this.seed = (id * 0.618034) % 1;
    this.phase = this.seed;
    const scale = HUMAN_SCALE * (SIZE[kind] ?? 1);
    this.rig = new Rig(humanBones(kind), humanGeometry(kind, owner, teamHex, id % looks(kind)), scale);
    this.mover = new Mover(scale, 0.07, 0.035, 0.25);
    const { bones } = this.rig;
    bones.chest.rotation.order = 'YXZ';
    bones.head.rotation.order = 'YXZ';
    if (relic) {
      relic.scale.multiplyScalar(0.68 / scale); // mindre än på marken, så att munken syns bakom
      relic.position.set(0, 0.98, 0.36);
      this.rig.root.add(relic);
    }
    if (kind === 'villager') for (const n of [...TOOLS, 'logs', 'basket', 'food', 'gold', 'stone']) show(bones[n], 0);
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
    const { mover, rig, pose } = this;
    mover.update(i);
    const B = rig.bones;
    const v = mover.speed;
    const t = i.time + this.seed * 30;
    const ease = (now: number, want: number, sec: number): number => now + (want - now) * (1 - Math.exp(-mover.dt / sec));
    this.fight = ease(this.fight, i.fighting && v < 1 ? 1 : 0, 0.09);

    // --- Gångart: gång under 2 m/s, språng över ---
    const monk = this.kind === 'monk';
    const run = monk ? smooth(1.9, 2.7, v) * 0.45 : smooth(1.9, 2.7, v);
    const go = smooth(0.1, 0.6, v);
    // Munkens kåpa ger korta, snabba steg.
    const strideWalk = monk ? Math.min(1.45, 0.85 + 0.42 * v) : 0.85 + 0.42 * v;
    const strideRun = monk ? 1.6 : 1.2 + 0.33 * v;
    this.phase = (this.phase + mover.dist / lerp(strideWalk, strideRun, run)) % 1;
    const p = this.phase;

    // --- Överkroppens pose ---
    this.act(i, go);
    const swing = Math.cos(TAU * p) * go * lerp(0.13, 0.17, run);
    const loose = 1 - this.fight;

    // --- Höft och bål ---
    const breathe = Math.sin(t * 1.9);
    const bounce = go * lerp(0.014 * Math.cos(2 * TAU * (p - 0.31)), -0.032 * Math.cos(2 * TAU * (p - 0.16)), run);
    const dip = lerp(0.008, lerp(0.022, 0.06, run), go) + pose.crouch;
    const lean = go * lerp(0.03, 0.13, run);
    const flinch = i.sinceHit < 0.3 ? Math.sin((i.sinceHit / 0.3) * Math.PI) : 0;
    const hipPitch = pose.bend * HIP_BEND + lean * 0.4;
    const hipYaw = -Math.cos(TAU * p) * go * lerp(0.1, 0.14, run) * loose;
    const hipY = J.hips[1] - dip + bounce;
    const sway = (1 - go) * loose * Math.sin(t * 0.33) * 0.016;
    B.hips.position.set(sway, hipY, pose.push);
    B.hips.rotation.set(hipPitch, hipYaw, go * 0.045 * Math.sin(TAU * p) - sway * 1.2);
    B.chest.rotation.set(
      pose.bend * (1 - HIP_BEND) + lean * 0.6 + 0.012 * breathe - flinch * 0.22,
      pose.twist - hipYaw * 2.1 * loose - hipYaw * (1 - loose),
      pose.side - go * 0.05 * Math.sin(TAU * p) + sway * 1.4,
    );
    const look = (1 - go) * loose * (1 - this.work) * 0.5 * Math.sin(t * 0.41) * Math.max(0, Math.sin(t * 0.19));
    B.head.rotation.set(-(pose.bend + lean) * 0.6 + pose.nod - flinch * 0.12 + (1 - go) * 0.03 * Math.sin(t * 0.7), -pose.twist * 0.8 + hipYaw * 0.9 + look + mover.turn * 0.3, -pose.side * 0.5);

    // --- Ben ---
    for (const [n, s, off] of [['l', 1, 0], ['r', -1, 0.5]] as const) {
      const q = (p + off) % 1;
      const dutyW = 0.6;
      const dutyR = monk ? 0.45 : 0.33;
      footAt(q, dutyW, strideWalk * dutyW, 0.07, 0.6, footA);
      footAt(q, dutyR, strideRun * dutyR, monk ? 0.12 : 0.24, monk ? 0.6 : 0.95, footB);
      // Trampdynans läge på marken → ankeln.
      const stand = BALL_Z + J.ankle[2] + s * pose.step;
      const z = lerp(stand, lerp(footA.z, footB.z - 0.05, run) + 0.05, go);
      const y = go * lerp(footA.y, footB.y, run);
      const heel = Math.max(0, s < 0 ? pose.step - 0.12 : 0) * 1.8;
      const a = lerp(heel, lerp(footA.a, footB.a, run), go);
      const az = z - Math.cos(a) * BALL_Z + Math.sin(a) * ANKLE_Y;
      const ay = y + Math.sin(a) * BALL_Z + Math.cos(a) * ANKLE_Y;
      // In i höftens system.
      const c = Math.cos(hipPitch);
      const si = Math.sin(hipPitch);
      const dy = ay - hipY;
      const dz = az - pose.push;
      const ly = dy * c + dz * si;
      const lz = -dy * si + dz * c;
      solveLeg(lz - J.hip[2], ly - (J.hip[1] - J.hips[1]), THIGH, SHIN, legAng);
      const r1 = THIGH_A - legAng[0];
      const r2 = SHIN_A - legAng[1];
      const splay = (1 - go) * s * (0.03 + pose.crouch * 0.3);
      B[`${n}l1`].rotation.set(r1, 0, splay);
      B[`${n}l2`].rotation.x = r2 - r1;
      B[`${n}l3`].rotation.set(a - hipPitch - r2, s * 0.16 * (1 - go * 0.7), -splay);
    }

    // --- Händer, vapen och armar ---
    const held = this.kind === 'villager' || monk ? 0 : 0.6;
    const free = loose * (1 - this.work) * (1 - this.haul);
    pose.r.z += swing * free * (1 - held * 0.5);
    pose.r.y += Math.abs(swing) * free * 0.25;
    pose.l.z -= swing * loose * (1 - this.work) * (1 - pose.on) * (this.haul > 0.5 && this.job === null ? 0.2 : 1) * (1 - held * 0.6);
    pose.r.y += 0.006 * breathe;
    if (this.kind === 'archer') this.nock(i);
    reachArm(1, pose.r, B.ra1, B.ra2);
    B.weapon.position.copy(vTmp.set(0, -pose.slide, 0).applyQuaternion(pose.q)).add(pose.r);
    B.weapon.quaternion.copy(pose.q);
    if (pose.on > 0) pose.l.lerp(vTmp.set(0, pose.reach, 0).applyQuaternion(pose.q).add(pose.r), pose.on);
    reachArm(0, pose.l, B.la1, B.la2);
    B.off.position.copy(pose.l);
    B.off.quaternion.copy(pose.lq);

    rig.root.rotation.set(-mover.pitch, mover.yaw, mover.roll);
    // Bärplockaren kliver fram till busken.
    const lead = this.job === 'forage' ? 0.2 * this.work : 0;
    rig.root.position.set(Math.sin(mover.yaw) * lead, 0, Math.cos(mover.yaw) * lead);
  }

  private act(i: FigureInput, go: number): void {
    const { pose, fight } = this;
    const s = i.sinceAttack;
    const total = i.cooldownTotal || 2;
    switch (this.kind) {
      case 'villager': return this.labour(i, go);
      case 'monk': {
        this.haul += ((i.relic ? 1 : 0) - this.haul) * (1 - Math.exp(-this.mover.dt / 0.12));
        pose.copy(MONK.idle).mix(MONK.move, go).mix(MONK.pray, fight).mix(MONK.relic, this.haul);
        show(this.rig.bones.weapon, 1 - smooth(0.2, 0.7, this.haul));
        if (this.relic) this.relic.visible = i.relic;
        return;
      }
      case 'archer': {
        // Skott vid s = 0: släpp, ta en ny pil ur kogret, lägg an och dra. Håller draget tills nästa skott.
        const u = (s / total) * 2;
        pose.copy(BOW.aim).mix(BOW.reach, smooth(0.2, 0.5, u) * (1 - smooth(0.62, 0.95, u))).mix(BOW.nock, smooth(0.62, 0.95, u) * (1 - smooth(1.05, 1.4, u)));
        const aim = borrow(pose);
        pose.copy(BOW.idle).mix(BOW.move, go).mix(aim, fight);
        return;
      }
      case 'crossbowman': {
        const u = (s / total) * 2;
        const load = smooth(0.25, 0.55, u) * (1 - smooth(1.2, 1.55, u));
        pose.copy(CROSSBOW.aim).mix(CROSSBOW.kick, smooth(0, 0.05, u) * (1 - smooth(0.08, 0.3, u))).mix(CROSSBOW.load, load).mix(CROSSBOW.pull, load * smooth(0.6, 1.0, u));
        const aim = borrow(pose);
        pose.copy(CROSSBOW.idle).mix(CROSSBOW.move, go).mix(aim, fight);
        return;
      }
      case 'skirmisher':
      case 'eliteSkirmisher':
        this.throwing(i);
        pose.copy(THROW.idle).mix(THROW.move, go).mix(this.scratch, fight);
        return;
      default: {
        const m = MELEE[this.kind]!;
        pose.copy(m.idle).mix(m.move, go).mix(m.guard, fight);
        this.strike(i, m.back, m.hit);
      }
    }
  }

  private scratch = new Pose();

  /** Slaget: laddas upp strax innan det går, landar när skadan räknas och går tillbaka till garden. */
  private strike(i: FigureInput, back: Pose, hit: Pose): void {
    const s = i.sinceAttack;
    const at = Math.max(0.1, i.strike);
    const near = i.fighting && this.mover.speed < 1 ? 1 : 0;
    const wound = s < at ? 1 - smooth(0.2 * at, at, s) : near * smooth(0.45, 0.08, i.cooldown) * smooth(at + 0.3, at + 0.5, s);
    const cut = s < at ? smooth(0.1 * at, at, s) : 1 - smooth(at + 0.1, at + 0.45, s);
    this.pose.mix(back, wound * (1 - cut)).mix(hit, cut);
  }

  /** Kastspjut: kastet vid s = 0, sedan ett nytt spjut från ryggen och upp i kastläge. */
  private throwing(i: FigureInput): void {
    const s = i.sinceAttack;
    const u = (s / (i.cooldownTotal || 2)) * 2;
    const fling = i.fighting ? smooth(0.14, 0.02, i.cooldown) * (s > 0.3 ? 1 : 0) * 0.55 : 0;
    this.scratch.copy(THROW.aim).mix(THROW.thrown, Math.max(1 - smooth(0.15, 0.5, u), fling)).mix(THROW.reach, smooth(0.35, 0.7, u) * (1 - smooth(0.85, 1.3, u)));
    show(this.kind === 'villager' ? this.rig.bones.javelin : this.rig.bones.weapon, s < 99 && u < 0.72 ? 0 : 1);
  }

  /** Bågen: höger hand följer strängen när pilen är lagd, och strängen dras bakåt. */
  private nock(i: FigureInput): void {
    const { pose, fight, rig } = this;
    const u = (i.sinceAttack / (i.cooldownTotal || 2)) * 2;
    const armed = smooth(0.9, 0.96, u) * (fight > 0.6 ? 1 : 0);
    const pull = 0.4 * smooth(1.25, 1.7, u) * smooth(0.7, 1, fight);
    const want = armed ? STRING_REST - pull : STRING_REST;
    this.stringZ += (want - this.stringZ) * (want > this.stringZ ? 0.8 : 1);
    if (armed) pose.r.lerp(vTmp.set(0, 0, this.stringZ - 0.02).applyQuaternion(pose.lq).add(pose.l), smooth(0.9, 1.05, u));
    rig.bones.string.position.z = this.stringZ;
    rig.bones.arrow.position.z = this.stringZ;
    show(rig.bones.arrow, armed);
  }

  /** Villagern: verktyg efter jobbet, och bördan på väg hem. */
  private labour(i: FigureInput, go: number): void {
    const { pose, rig, mover } = this;
    const B = rig.bones;
    const ease = (now: number, want: number, sec: number): number => now + (want - now) * (1 - Math.exp(-mover.dt / sec));
    // Bördan syns när villagern går med den, inte mitt i arbetet.
    const carrying = i.carry > 0 && !i.working && !i.fighting && i.job !== 'hammer';
    this.haul = ease(this.haul, carrying ? 1 : 0, 0.1);
    const active = i.working || (i.fighting && mover.speed < 1.2);
    this.work = ease(this.work, active ? 1 : 0, 0.1);
    if (i.job || this.work < 0.05) this.job = i.job;
    const job = this.job;

    pose.copy(FREE).mix(job && job !== 'forage' ? CARRY_TOOL : FREE_RUN, job && job !== 'forage' ? 1 : go);
    if (job) {
      if (job === 'javelin') {
        this.throwing(i);
        pose.mix(this.scratch, this.work);
      } else {
        const w = WORK[job];
        let up: number;
        if (i.fighting) {
          // Slår: höjer strax innan och träffar när skadan räknas.
          const at = Math.max(0.1, i.strike);
          up = i.sinceAttack < at ? 1 - smooth(0.2 * at, at, i.sinceAttack) : smooth(at + 0.15, at + 0.6, i.sinceAttack);
        } else {
          // Hugget landar vid 0. Bygget har ingen egen takt i simuleringen, så där går en egen klocka.
          const beat = i.sinceWork < 1.4 ? Math.min(1, i.sinceWork / 0.9) : ((i.time + this.seed * 9) / 0.75) % 1;
          up = job === 'forage' || job === 'knife' ? 0.5 - 0.5 * Math.cos(TAU * beat) : smooth(0.12, 0.6, beat) * (1 - smooth(0.78, 1, beat));
        }
        const act = this.scratch.copy(w.down).mix(w.up, up);
        pose.mix(act, this.work);
      }
    }
    const wood = i.carryKind === 'wood';
    pose.mix(wood ? HAUL_LOGS : HAUL_BASKET, this.haul);

    const tool = this.haul > 0.5 || job === 'forage' ? null : job === 'chop' ? 'axe' : job;
    for (const n of TOOLS) if (n !== 'javelin' || tool !== 'javelin' || this.work < 0.3) show(B[n], n === tool ? 1 : 0);
    const load = this.haul > 0.5 && i.carry > 0 ? 1 : 0;
    show(B.logs, load && wood ? 0.65 + 0.35 * i.carry : 0);
    show(B.basket, load && !wood ? 1 : 0);
    for (const n of ['food', 'gold', 'stone'] as const) show(B[n], n === i.carryKind ? 0.65 + 0.35 * i.carry : 0);
  }
}

/** Lånad kopia av en pose, så att den kan blandas in i sig själv. */
const loan = new Pose();
const borrow = (p: Pose): Pose => loan.copy(p);
