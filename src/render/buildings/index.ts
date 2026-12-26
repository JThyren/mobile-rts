// Byggnadernas modeller: ritningar per typ, ägare och epok (delas av alla likadana byggnader),
// bygget bit för bit, byggnadsställningar och spökbyggnaden.

import * as THREE from 'three';
import { BUILDING_TYPES, ageIndex, type Age, type BuildingKind } from '../../sim/defs';
import { TEAM_COLORS } from '../palette';
import { drawEconomy } from './economy';
import { drawMilitary } from './military';
import { LOOKS, P, ladder, teamOf, type Look, type Team } from './parts';
import { drawTownCenter } from './townCenter';
import { drawWallSite, drawWalls, gateTurn } from './walls';
import { Mason, WIND, windy, type Built, type V3 } from './mason';
import { Wreck, spotsOf, type Wound } from './wreck';

export { FarmModel } from './farm';
export { MONASTERY_SPIRE } from './economy';
export { wreckPrimers, type Wound } from './wreck';
export { WIND };

export type Role = 'spin' | 'door' | 'lock' | 'roof';
/** Lös del: kvarnens vingar, portens dörrar, låsbommen, och stadshusets två tak (tonas när någon står under dem). */
export interface Part {
  k: Mason;
  at: V3;
  role: Role;
  side?: number;
}
/** Färdig modell (enhet) som står på gården. */
export interface Extra {
  make: () => THREE.Object3D;
  at: V3;
  ry: number;
  scale: number;
}
export interface Draft {
  k: Mason;
  t: Team;
  look: Look;
  owner: number;
  /** Murens grannar eller portens riktning. */
  mask: number;
  variant: number;
  parts: Part[];
  extras: Extra[];
  /** Byggnadsställningar runt huskropparna: x, z, bredd, djup, höjd. */
  scaffolds: [number, number, number, number, number][];
}

interface Blueprint {
  kind: BuildingKind;
  main: Built;
  parts: { built: Built; at: V3; role: Role; side: number }[];
  extras: Extra[];
  scaffold: Built | null;
  top: number;
}

export const BUILDING_MATERIAL = windy(new THREE.MeshLambertMaterial({ vertexColors: true, shadowSide: THREE.DoubleSide }));

const blueprints = new Map<string, Blueprint>();

function blueprint(kind: BuildingKind, owner: number, age: Age, mask: number, variant: number): Blueprint {
  const key = `${owner}:${age}:${kind}:${mask}:${variant}`;
  let b = blueprints.get(key);
  if (b) return b;
  const a = ageIndex(age);
  const d: Draft = {
    k: new Mason(kind.length * 131 + kind.charCodeAt(0) * 7 + a * 17 + mask * 3 + variant * 5 + 1),
    t: teamOf(TEAM_COLORS[owner] ?? TEAM_COLORS[0]), look: LOOKS[a], owner, mask, variant, parts: [], extras: [], scaffolds: [],
  };
  draw(kind, d);
  const main = d.k.build();
  const type = BUILDING_TYPES[kind];
  b = {
    kind,
    main,
    parts: d.parts.map((p) => ({ built: p.k.build(), at: p.at, role: p.role, side: p.side ?? 0 })),
    extras: d.extras,
    scaffold: d.scaffolds.length ? drawScaffolds(d.scaffolds) : type.wall || type.gate ? drawWallSite(!!type.gate, mask) : null,
    top: main.geometry.boundingBox!.max.y,
  };
  blueprints.set(key, b);
  return b;
}

/** Slänger ritningar från epoker som ägaren har lämnat. */
export function forgetOldAges(owner: number, age: Age): void {
  for (const [key, b] of blueprints) {
    const [o, a] = key.split(':');
    if (Number(o) !== owner || a === age) continue;
    for (const g of [b.main, ...b.parts.map((p) => p.built), ...(b.scaffold ? [b.scaffold] : [])]) g.geometry.dispose();
    blueprints.delete(key);
  }
}

function draw(kind: BuildingKind, d: Draft): void {
  if (kind === 'townCenter') drawTownCenter(d);
  else if (!drawEconomy(kind, d) && !drawMilitary(kind, d)) drawWalls(kind, d);
}

/** Ställningar: stolpar, slanor, gångplank i två våningar och en stege. */
function drawScaffolds(list: Draft['scaffolds']): Built {
  const k = new Mason(7);
  k.phase = 'wall';
  for (const [cx, cz, w0, d0, h] of list) {
    const [w, d] = [w0 / 2 + 0.13, d0 / 2 + 0.13];
    k.at(cx, 0, cz, 0, () => {
      const nx = Math.max(1, Math.round((2 * w) / 0.75));
      const nz = Math.max(1, Math.round((2 * d) / 0.75));
      const pole = (x: number, z: number) => k.rod([x, -0.1, z], [x + (k.rnd() - 0.5) * 0.04, h + 0.12 + k.rnd() * 0.12, z], 0.024, 5, k.tint(P.plankPale, 0.12));
      for (let i = 0; i <= nx; i++) for (const s of [-1, 1]) pole(-w + (2 * w * i) / nx, s * d);
      for (let i = 1; i < nz; i++) for (const s of [-1, 1]) pole(s * w, -d + (2 * d * i) / nz);
      const levels = Math.max(1, Math.round(h / 0.62));
      for (let l = 1; l <= levels; l++) {
        const y = (h * l) / levels - 0.06;
        for (const s of [-1, 1]) {
          k.rod([-w - 0.08, y, s * d], [w + 0.08, y, s * d], 0.018, 5, P.plankPale);
          k.rod([s * w, y, -d - 0.08], [s * w, y, d + 0.08], 0.018, 5, P.plankPale);
          k.box(0, y + 0.015, s * (d - 0.02), 2 * w, 0.025, 0.13, k.tint(P.plank, 0.1), { bottom: true });
          k.box(s * (w - 0.02), y + 0.015, 0, 0.13, 0.025, 2 * d, k.tint(P.plank, 0.1), { bottom: true });
        }
      }
      k.rod([-w, 0.05, d + 0.02], [-w + (2 * w) / nx, h / levels, d + 0.02], 0.014, 5, P.plank);
      k.rod([w, 0.05, d + 0.02], [w - (2 * w) / nx, h / levels, d + 0.02], 0.014, 5, P.plank);
      ladder(k, [w * 0.45, 0, d + 0.3], [w * 0.45, h + 0.06, d + 0.06]);
    });
  }
  return k.build();
}

/** Hur stor del av bitarna som är lagda vid förloppet p. */
function laid(b: Built, p: number): number {
  let lo = 0;
  let hi = b.times.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (b.times[m] <= p) lo = m + 1;
    else hi = m;
  }
  return lo ? b.ends[lo - 1] : 0;
}

/** Samma hörn som ritningen men med egen ritmängd (för en byggnad under bygge). */
function partial(b: Built): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(b.geometry.attributes)) g.setAttribute(name, attr);
  g.setIndex(b.geometry.index);
  g.boundingBox = b.geometry.boundingBox;
  g.boundingSphere = b.geometry.boundingSphere;
  return g;
}

export class BuildingModel {
  readonly root = new THREE.Group();
  readonly spinners: THREE.Object3D[] = [];
  readonly doors: { pivot: THREE.Object3D; side: number }[] = [];
  lock: THREE.Object3D | null = null;
  readonly top: number;
  private main: THREE.Mesh;
  /** Tak man kan gå under. */
  private roofs: { mesh: THREE.Mesh; built: Built; ghost: THREE.Material[] | null; shown: number }[] = [];
  private late: THREE.Object3D[] = [];
  private scaffold: THREE.Mesh | null = null;
  private shown = -1;
  private wreck: Wreck | null = null;

  constructor(private plan: Blueprint) {
    this.top = plan.top;
    this.main = solid(plan.main.geometry);
    this.root.add(this.main);
    for (const p of plan.parts) {
      if (p.role === 'roof') {
        const mesh = solid(p.built.geometry);
        this.root.add(mesh);
        this.roofs[p.side] = { mesh, built: p.built, ghost: null, shown: 1 };
        continue;
      }
      const pivot = new THREE.Group();
      pivot.position.set(...p.at);
      pivot.add(solid(p.built.geometry));
      this.root.add(pivot);
      if (p.role === 'spin') this.spinners.push(pivot);
      if (p.role === 'door') this.doors.push({ pivot, side: p.side });
      if (p.role === 'lock') {
        this.lock = pivot;
        pivot.visible = false;
      } else this.late.push(pivot);
    }
    for (const e of plan.extras) {
      const g = new THREE.Group();
      g.position.set(...e.at);
      g.rotation.y = e.ry;
      g.scale.setScalar(e.scale);
      g.add(e.make());
      this.root.add(g);
      this.late.push(g);
    }
  }

  /** Bygget: bitarna läggs i ordning, ställningen reses först och plockas ned sist. */
  setProgress(p: number): void {
    if (p === this.shown || (p >= 1 && this.shown >= 1)) return;
    const { scaffold } = this.plan;
    if (p >= 1) {
      for (const { mesh, built } of this.pieces()) {
        if (mesh.geometry !== built.geometry) release(mesh.geometry);
        mesh.geometry = built.geometry;
      }
      if (this.scaffold) {
        release(this.scaffold.geometry);
        this.root.remove(this.scaffold);
      }
      this.scaffold = null;
    } else {
      for (const { mesh, built } of this.pieces()) {
        if (mesh.geometry === built.geometry) mesh.geometry = partial(built);
        mesh.geometry.setDrawRange(0, laid(built, p));
      }
      if (scaffold) {
        if (!this.scaffold) this.root.add((this.scaffold = solid(partial(scaffold))));
        this.scaffold.geometry.setDrawRange(0, laid(scaffold, Math.min(0.1 + p * 6, (1 - p) * 8)));
      }
    }
    for (const o of this.late) o.visible = p >= 0.9;
    this.shown = p;
  }

  /**
   * Skadan 0..1 på en färdig byggnad: hål, sot och bråte (se wreck.ts). seed = egna hål för varje byggnad.
   * holes = false visar byggnaden hel men vet ändå var det brinner.
   */
  setDamage(hurt: number, seed: number, holes: boolean): void {
    if (this.shown < 1 || (hurt <= 0.1 && !this.wreck)) return;
    if (hurt <= 0.1) {
      this.wreck!.dispose();
      this.wreck = null;
      this.repaint();
      return;
    }
    if (!this.wreck) {
      const { kind } = this.plan;
      const type = BUILDING_TYPES[kind];
      const parts = this.pieces();
      this.wreck = new Wreck(this.root, parts, BUILDING_MATERIAL, type.size, !!type.wall, seed, spotsOf(parts.map((p) => p.built), this.top));
    }
    this.wreck.set(hurt, holes);
    this.repaint();
  }

  /** Hålen (även de som inte har öppnat sig än, med radien 0), i modellens koordinater. */
  get wounds(): readonly Wound[] {
    return this.wreck?.wounds ?? [];
  }

  /** Hur mycket det glöder i hålen (0 = har slocknat). */
  glow(v: number): void {
    this.wreck?.glow(v);
  }

  /** Taken får rätt material igen efter att skadan har ändrats. */
  private repaint(): void {
    for (const r of this.roofs) {
      if (!r.ghost || r.shown >= 1) continue;
      r.ghost[0].dispose();
      r.ghost = null;
      this.paintRoof(r);
    }
  }

  private paintRoof(r: BuildingModel['roofs'][number]): void {
    const cut = !!this.wreck && r.mesh.geometry !== r.built.geometry;
    if (r.shown >= 1) {
      r.mesh.material = cut ? this.wreck!.materials : BUILDING_MATERIAL;
      return;
    }
    r.ghost ??= cut
      ? this.wreck!.ghost()
      : [windy(new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, shadowSide: THREE.DoubleSide }))];
    r.ghost[0].opacity = r.shown;
    r.mesh.material = cut ? r.ghost : r.ghost[0];
  }

  /** Stommen och taken: allt som byggs bit för bit. */
  private pieces(): { mesh: THREE.Mesh; built: Built }[] {
    return [{ mesh: this.main, built: this.plan.main }, ...this.roofs];
  }

  /** Tonar taken mot opacity (ett värde per tak) så att man ser vem som står under. step = hur mycket det får ändras. */
  fadeRoofs(opacity: readonly number[], step: number): void {
    this.roofs.forEach((r, i) => {
      const want = opacity[i] ?? 1;
      if (r.shown === want) return;
      r.shown = r.shown < want ? Math.min(want, r.shown + step) : Math.max(want, r.shown - step);
      this.paintRoof(r);
    });
  }

  /** Släpper de egna näten från bygget (ritningen delas och ligger kvar). */
  dispose(): void {
    this.wreck?.dispose();
    for (const { mesh, built } of this.pieces()) if (mesh.geometry !== built.geometry) release(mesh.geometry);
    for (const r of this.roofs) r.ghost?.[0].dispose();
    if (this.scaffold) release(this.scaffold.geometry);
  }
}

/** Släpper ett nät som delar hörnen med ritningen, utan att ritningens buffertar tas bort. */
function release(g: THREE.BufferGeometry): void {
  for (const name of Object.keys(g.attributes)) g.deleteAttribute(name);
  g.setIndex(null);
  g.dispose();
}

function solid(g: THREE.BufferGeometry): THREE.Mesh {
  const m = new THREE.Mesh(g, BUILDING_MATERIAL);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function createBuilding(kind: BuildingKind, owner: number, age: Age, mask = 0, variant = 0): BuildingModel {
  const m = new BuildingModel(blueprint(kind, owner, age, mask, variant));
  if (BUILDING_TYPES[kind].gate) m.root.rotation.y = gateTurn(mask);
  return m;
}

/** Modellens höjd över marken (färdig byggnad), så att ett tryck på taket träffar byggnaden. */
const tops = new Map<string, number>();
export function buildingModelTop(kind: BuildingKind, age: Age): number {
  const key = `${kind}:${age}`;
  let top = tops.get(key);
  if (top === undefined) tops.set(key, (top = blueprint(kind, 0, age, 0, 0).top));
  return top;
}

/** Antal slumpade utseenden (husen är spegelvända ibland, så att en by inte ser stämplad ut). Torn, murar och borgar byter i stället utseende med uppgraderingarna. */
export const variants = (kind: BuildingKind): number => (kind === 'house' ? 2 : 1);

// ---------- Spökbyggnad ----------

const ghost = (r: number, g: number, b: number) =>
  windy(new THREE.MeshLambertMaterial({ vertexColors: true, color: new THREE.Color(r, g, b), transparent: true, opacity: 0.7, depthWrite: false, userData: { noFog: true } }));
const GHOST_OK = ghost(0.75, 1.3, 0.75);
const GHOST_BAD = ghost(1.7, 0.5, 0.45);
/** Ritar bara djupet, så att det genomskinliga spöket visar sin närmaste yta och inte sitt innandöme. */
const GHOST_DEPTH = windy(new THREE.MeshBasicMaterial({ colorWrite: false }));

/** Gör en modell till ett spöke (visas där man tänker bygga). */
export function makeGhost(root: THREE.Object3D): void {
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
  for (const m of meshes) {
    const depth = new THREE.Mesh(m.geometry, GHOST_DEPTH);
    // Sist bland det ogenomskinliga, annars försvinner marken bakom spöket.
    depth.renderOrder = 4;
    m.renderOrder = 4;
    m.castShadow = m.receiveShadow = false;
    m.userData.ghost = true;
    m.material = GHOST_OK;
    m.add(depth);
  }
}

export function tintGhost(root: THREE.Object3D, ok: boolean): void {
  root.traverse((o) => {
    if (o.userData.ghost) (o as THREE.Mesh).material = ok ? GHOST_OK : GHOST_BAD;
  });
}
