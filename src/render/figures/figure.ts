// Det gemensamma för alla enheter med skelett: vad de får veta varje bildruta, och riggen.

import * as THREE from 'three';
import type { ResourceKind } from '../../sim/defs';

/** Vad en villager håller på med (vilket verktyg den har). */
export type Job = 'axe' | 'chop' | 'pick' | 'hoe' | 'hammer' | 'forage' | 'knife' | 'javelin' | null;

export interface FigureInput {
  /** Interpolerad position och riktning. */
  x: number;
  z: number;
  facing: number;
  /** Mjuk tid (interpolerad mellan tickarna). */
  time: number;
  /** Markens lutning framåt (radianer, + = uppför). */
  slope: number;
  /** Sekunder sedan senaste anfallet (skyttar: skottet) började, och närstridsslagets längd. */
  sinceAttack: number;
  strike: number;
  /** Sekunder tills enheten kan anfalla igen, och hela tiden mellan anfallen. */
  cooldown: number;
  cooldownTotal: number;
  /** Har ett mål att slåss mot (eller jaga). */
  fighting: boolean;
  /** Sekunder sedan enheten träffades. */
  sinceHit: number;
  /** Villager: jobbet, om den arbetar just nu, och sekunder sedan senaste hugget. */
  job: Job;
  working: boolean;
  sinceWork: number;
  /** Villager: det den bär (0..1 av full last). */
  carry: number;
  carryKind: ResourceKind | null;
  /** Munk: bär en relik. */
  relic: boolean;
  /** Blida: 0 = ihoppackad, 1 = uppställd. */
  deploy: number;
  /** Murbräcka: någon sitter inuti (då är flaggan uppe, som i AoE2). */
  manned: boolean;
}

/** En enhet som sköter sin egen modell, riktning och animation. */
export interface Figure {
  readonly root: THREE.Object3D;
  update(i: FigureInput): void;
  /** Enheten har varit utanför bild: nästa uppdatering börjar om från rätt plats. */
  sleep(): void;
  dispose(): void;
}

export const TAU = Math.PI * 2;

/** Ett ben: [namn, förälder, x, y, z] i vila. */
export type BoneDef = readonly [string, string | null, number, number, number];
export const boneIndex = (defs: readonly BoneDef[]): Record<string, number> => Object.fromEntries(defs.map((b, i) => [b[0], i]));

export const FIGURE_MATERIAL = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0 });

/** Skelett + nät. Nätets geometri och materialet delas mellan alla enheter av samma sort. */
export class Rig {
  readonly root = new THREE.Group();
  readonly bones: Record<string, THREE.Bone> = {};
  readonly rest: Record<string, THREE.Vector3> = {};
  readonly mesh: THREE.SkinnedMesh;
  private skeleton: THREE.Skeleton;

  constructor(defs: readonly BoneDef[], geometry: THREE.BufferGeometry, scale: number) {
    const at: Record<string, THREE.Vector3> = {};
    const tops: THREE.Bone[] = [];
    for (const [name, parent, x, y, z] of defs) {
      const b = new THREE.Bone();
      const p = new THREE.Vector3(x, y, z);
      at[name] = p;
      b.position.copy(parent ? p.clone().sub(at[parent]) : p);
      this.rest[name] = b.position.clone();
      if (parent) this.bones[parent].add(b);
      else tops.push(b);
      this.bones[name] = b;
    }
    this.mesh = new THREE.SkinnedMesh(geometry, FIGURE_MATERIAL);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.add(...tops);
    this.mesh.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(defs.map((b) => this.bones[b[0]]));
    this.mesh.bind(this.skeleton);
    // Lemmar och vapen når utanför viloläget: en rymlig, fast sfär i stället för att räkna ut den varje gång.
    this.mesh.boundingSphere = geometry.boundingSphere ?? new THREE.Sphere(new THREE.Vector3(0, 1.2, 0), 3);
    this.root.add(this.mesh);
    this.root.scale.setScalar(scale);
    this.root.rotation.order = 'YXZ';
  }

  /** Släpper skelettets textur på grafikkortet när enheten tas bort. */
  dispose(): void {
    this.skeleton.dispose();
  }
}

/**
 * Följer enhetens rörelse mellan bildrutorna: tid, sträcka (i modellens meter), utjämnad fart och
 * mjuk svängning. Samma för allt som går.
 */
export class Mover {
  speed = 0;
  yaw = 0;
  roll = 0;
  pitch = 0;
  /** Hur mycket som är kvar att svänga (radianer). */
  turn = 0;
  dist = 0;
  dt = 0;
  private last: { x: number; z: number; t: number } | null = null;

  constructor(private scale: number, private turnTime = 0.09, private lean = 0.03, private follow = 1) {}

  sleep(): void {
    this.last = null;
  }

  update(i: FigureInput): void {
    if (!this.last) {
      this.last = { x: i.x, z: i.z, t: i.time };
      this.yaw = i.facing;
      this.pitch = i.slope * this.follow;
    }
    const dt = Math.max(0, Math.min(0.1, i.time - this.last.t));
    this.dt = dt;
    this.dist = Math.hypot(i.x - this.last.x, i.z - this.last.z) / this.scale;
    if (this.dist > 3) this.dist = 0; // flyttad (t.ex. ut ur ett skydd), inte gången
    this.last = { x: i.x, z: i.z, t: i.time };
    if (dt > 0) this.speed += (this.dist / dt - this.speed) * (1 - Math.exp(-dt / 0.12));
    // Svänger mjukt och lutar sig in i svängen.
    let turn = i.facing - this.yaw;
    turn -= Math.round(turn / TAU) * TAU;
    this.turn = turn;
    const step = turn * (1 - Math.exp(-dt / this.turnTime));
    this.yaw += step;
    const want = dt > 0 ? Math.max(-0.16, Math.min(0.16, -(step / dt) * this.lean * Math.min(1, this.speed / 4))) : this.roll;
    this.roll += (want - this.roll) * (1 - Math.exp(-dt / 0.1));
    this.pitch += (i.slope * this.follow - this.pitch) * (1 - Math.exp(-dt / 0.12));
  }
}

/** Tvåledat ben i sidoplanet. Vinklarna (0 = rakt ner, + = framåt) för övre och nedre delen; leden pekar framåt. */
export function solveLeg(dz: number, dy: number, l1: number, l2: number, out: [number, number]): void {
  const d = Math.max(Math.abs(l1 - l2) + 0.01, Math.min(l1 + l2 - 0.002, Math.hypot(dz, dy)));
  const base = Math.atan2(dz, -dy);
  const a1 = base + Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
  const kz = Math.sin(a1) * l1;
  const ky = -Math.cos(a1) * l1;
  out[0] = a1;
  out[1] = Math.atan2(Math.sin(base) * d - kz, -(-Math.cos(base) * d - ky));
}
