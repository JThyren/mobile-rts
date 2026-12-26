// Det som händer med byggnader och runt munkar, ovanpå själva modellerna: hälsostaplar på skadade byggnader,
// rök och eld (mer ju värre skadad), dammet när en byggnad rasar och bråten efteråt, ljuset runt den som
// omvänds eller helas, och munkens tro. Läser bara simuleringens tillstånd – inget sparas mellan bildrutorna.

import { GATE_DIR, covers, midX, midZ } from '../sim/gates';
import * as THREE from 'three';
import { BUILDING_TYPES, type BuildingKind } from '../sim/defs';
import { heightAt } from '../sim/testMap';
import { RUIN_SECONDS, type Ruin, type World } from '../sim/world';
import { settings } from '../settings';
import { structureHeight } from './footprint';
import { stoneHeight } from './stonePath';
import { BUILDING_MATERIAL, buildingModelTop } from './buildings';
import { Mason } from './buildings/mason';
import { P } from './buildings/parts';

const PLAYER = 0;
/** Andel av hälsan när röken och elden börjar. */
const SMOKE_AT = 0.75;
const FIRE_AT = 0.5;
/** Så länge visas stapeln efter en träff även om byggnaden nästan är hel. */
const HIT_SECONDS = 4;
const COLLAPSE_SECONDS = 1.8;

/** Ett moln av likadana små bilder som alltid vänder sig mot kameran, ritade i ett svep. */
class Sprites {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private m = new THREE.Matrix4();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();
  private c = new THREE.Color();

  constructor(private max: number, geo: THREE.BufferGeometry, material: THREE.Material, order: number) {
    this.mesh = new THREE.InstancedMesh(geo, material, max);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.setColorAt(0, this.c.set(0xffffff));
    this.mesh.count = 0;
  }
  begin(): void {
    this.n = 0;
  }
  add(x: number, y: number, z: number, w: number, h: number, q: THREE.Quaternion, r: number, g: number, b: number): void {
    if (this.n >= this.max || w <= 0) return;
    this.mesh.setMatrixAt(this.n, this.m.compose(this.p.set(x, y, z), q, this.s.set(w, h, 1)));
    this.mesh.setColorAt(this.n, this.c.setRGB(r, g, b));
    this.n++;
  }
  end(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (!this.n) return;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}

/** Flamma: droppformad, med spetsen upp och foten i origo. */
function flameShape(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(0.42, 0.02, 0.5, 0.36, 0.22, 0.62);
  s.bezierCurveTo(0.14, 0.74, 0.1, 0.86, 0.02, 1);
  s.bezierCurveTo(-0.04, 0.8, -0.24, 0.7, -0.36, 0.48);
  s.bezierCurveTo(-0.52, 0.22, -0.34, 0.0, 0, 0);
  return new THREE.ShapeGeometry(s, 5);
}

const flat = (opacity: number): THREE.MeshBasicMaterial =>
  new THREE.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false, userData: { noFog: true } });

/** Mjukt moln: vitt i mitten som tonar ut mot kanten. */
function softDisc(): THREE.DataTexture {
  const n = 32;
  const px = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const d = Math.hypot((i % n) - 15.5, Math.floor(i / n) - 15.5) / 16;
    const a = Math.max(0, 1 - d) ** 0.8;
    px.set([255, 255, 255, Math.round(255 * Math.min(1, a * 1.35))], i * 4);
  }
  const t = new THREE.DataTexture(px, n, n);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

const smokeMaterial = (): THREE.MeshBasicMaterial => {
  const m = flat(0.5);
  m.map = softDisc();
  return m;
};

/** Samma slumptal varje gång för samma sak (0..1). */
const hash = (a: number, b: number): number => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const frac = (v: number): number => v - Math.floor(v);

const BAR = new THREE.PlaneGeometry(1, 1);

const emberMaterial = (): THREE.MeshBasicMaterial => {
  const m = flat(1);
  m.map = softDisc();
  m.blending = THREE.AdditiveBlending;
  return m;
};

export class StructureFx {
  readonly root = new THREE.Group();
  private smoke = new Sprites(260, new THREE.PlaneGeometry(1.5, 1.5), smokeMaterial(), 5);
  private fire = new Sprites(200, flameShape(), flat(0.92), 6);
  private glow = new Sprites(160, new THREE.OctahedronGeometry(0.5, 0), flat(0.9), 6);
  /** Skenet runt glödande stenar. */
  private ember = new Sprites(260, new THREE.PlaneGeometry(1, 1), emberMaterial(), 7);
  private bars = new Sprites(300, BAR, new THREE.MeshBasicMaterial({ depthTest: false, transparent: true, userData: { noFog: true } }), 12);
  private rings: THREE.Mesh[] = [];
  private rubble = new Map<Ruin, THREE.Mesh>();
  /** Fog of war (som i UnitsView). */
  sees: ((x: number, z: number) => boolean) | null = null;

  constructor(private world: World) {
    for (const s of [this.smoke, this.fire, this.glow, this.ember, this.bars]) this.root.add(s.mesh);
  }

  setWorld(world: World): void {
    this.world = world;
    for (const m of this.rubble.values()) this.dropRubble(m);
    this.rubble.clear();
  }

  /** Glödande stenar (krutlära): ett sken runt stenen, en svans av eld efter den och gnistor när den slår ner. */
  private embers(alpha: number, time: number, q: THREE.Quaternion, seen: (x: number, z: number) => boolean): void {
    const w = this.world;
    for (const p of w.projectiles) {
      if (!p.hot || p.wait) continue;
      const x = p.px + (p.x - p.px) * alpha;
      const z = p.pz + (p.z - p.pz) * alpha;
      if (p.owner !== PLAYER && !seen(x, z)) continue;
      const size = settings.stoneSize;
      const y = stoneHeight(w.map, p, x, z);
      this.ember.add(x, y, z, 0.85 * size, 0.85 * size, q, 0.95, 0.42, 0.1);
      const gone = Math.hypot(x - p.fromX, z - p.fromZ);
      const [ux, uz] = gone > 0.01 ? [(x - p.fromX) / gone, (z - p.fromZ) / gone] : [0, 0];
      const tail = Math.min(gone, 1.7);
      for (let i = 1; i <= 12; i++) {
        const k = i / 12;
        const back = tail * k;
        const [tx, tz] = [x - ux * back, z - uz * back];
        const r = (0.42 - 0.3 * k) * size * (0.8 + 0.4 * hash(p.id + i, Math.floor(time * 20)));
        this.ember.add(tx, stoneHeight(w.map, p, tx, tz), tz, r, r, q, 0.9 * (1 - k * 0.75), 0.4 * (1 - k) ** 1.5, 0.06 * (1 - k));
      }
    }
    for (const im of w.impacts) {
      const t = time - im.time;
      if (!im.hot || t < 0 || t > 0.8 || !seen(im.x, im.z)) continue;
      const k = t / 0.8;
      // Träffar stenen en byggnad slår gnistorna upp ur taket i stället för att gömmas därinne.
      const roof = [...w.structures()].some((s) => covers(s, Math.floor(im.x), Math.floor(im.z)) && !BUILDING_TYPES[s.kind].walkable) ? 1.3 : 0;
      const y = heightAt(w.map, im.x, im.z) + roof;
      const flash = Math.max(0, 1 - t / 0.3);
      this.ember.add(im.x, y + 0.25, im.z, 1.6 * flash, 1.6 * flash, q, 1, 0.55, 0.15);
      for (let i = 0; i < 12; i++) {
        const a = hash(i, im.time) * Math.PI * 2;
        const v = 0.6 + 1.1 * hash(i + 7, im.time);
        const up = 2.2 + 2 * hash(i + 19, im.time);
        const s = 0.2 * (1 - k);
        this.ember.add(im.x + Math.cos(a) * v * t, y + 0.15 + Math.max(0, up * t - 4.5 * t * t), im.z + Math.sin(a) * v * t, s, s, q, 1, 0.5 * (1 - k), 0.08);
      }
    }
  }

  private dropRubble(m: THREE.Mesh): void {
    this.root.remove(m);
    m.geometry.dispose();
  }

  sync(alpha: number, camera: THREE.Camera, selection: ReadonlySet<number>, structures: readonly number[], inspected: number | null): void {
    const w = this.world;
    const time = w.time;
    const q = camera.quaternion;
    for (const s of [this.smoke, this.fire, this.glow, this.ember, this.bars]) s.begin();
    const seen = (x: number, z: number) => !this.sees || this.sees(x, z);
    this.embers(alpha, time, q, seen);

    for (const s of w.structures()) {
      if (!s.done) continue;
      const { hp, max, at } = w.structureHp(s.id);
      const f = hp / max;
      const shown = structures.includes(s.id) || s.id === inspected;
      if (f >= 1 && !(shown && inspected === s.id)) continue;
      const x = midX(s);
      const z = midZ(s);
      if (s.owner !== PLAYER && !seen(x, z)) continue;
      const y = structureHeight(w.map, s);
      const top = s.kind === 'farm' ? 0.2 : buildingModelTop(s.kind, w.age[s.owner] ?? 'dark');
      const small = BUILDING_TYPES[s.kind].wall || BUILDING_TYPES[s.kind].gate;
      // Murar visar stapeln en stund efter träffen (annars blir en skadad ringmur en lång rad staplar).
      if (shown || time - at < HIT_SECONDS || (!small && f < 1)) this.bar(x, y + Math.min(top, s.kind === 'castle' ? 4.2 : 2.6) + 0.35, z, s.gateAxis ? 1.2 : small ? 0.62 : Math.max(0.9, s.size * 0.42), f, q);
      if (s.kind !== 'farm') this.burn(s.id, s.gateAxis ? 2.4 : s.size, x, y, z, top, f, time, q);
    }

    this.monks(alpha, time, q, selection, seen);
    this.syncRubble(time, q, seen);
    for (const s of [this.smoke, this.fire, this.glow, this.ember, this.bars]) s.end();
  }

  private bar(x: number, y: number, z: number, width: number, f: number, q: THREE.Quaternion, color: readonly [number, number, number] | null = null, h = 0.1): void {
    const right = RIGHT.set(1, 0, 0).applyQuaternion(q);
    this.bars.add(x, y, z, width + 0.05, h + 0.05, q, 0.024, 0.019, 0.014);
    const shift = (-width * (1 - f)) / 2;
    const [r, g, b] = color ?? (f < 0.35 ? [0.745, 0.117, 0.069] : f < 0.65 ? [0.83, 0.52, 0.1] : [0.198, 0.651, 0.147]);
    this.bars.add(x + right.x * shift, y + right.y * shift, z + right.z * shift, Math.max(0.01, width * f), h, q, r, g, b);
  }

  /** Rök och lågor på fasta platser på byggnaden: fler ju mindre hälsa som är kvar. */
  private burn(id: number, size: number, x: number, y: number, z: number, top: number, f: number, time: number, q: THREE.Quaternion): void {
    if (f >= SMOKE_AT || !settings.structureFire) return;
    const hurt = (SMOKE_AT - f) / SMOKE_AT;
    const spread = size * 0.32;
    const spots = Math.max(1, Math.round((0.6 + hurt) * (0.7 + size * 0.9)));
    for (let i = 0; i < spots; i++) {
      const [ox, oz] = [(hash(id, i) - 0.5) * 2 * spread, (hash(id, i + 31) - 0.5) * 2 * spread];
      const oy = top * 0.62 * (0.45 + 0.55 * hash(id, i + 57));
      const burning = f < FIRE_AT && i < spots * Math.min(1, (FIRE_AT - f) * 2.4 + 0.25);
      if (burning) {
        const size0 = (0.24 + 0.24 * hurt) * (0.8 + 0.4 * hash(id, i + 71)) * Math.min(1.15, 0.7 + size * 0.12);
        for (let k = 0; k < 3; k++) {
          const flick = 0.82 + 0.18 * Math.sin(time * (9 + k * 2.3) + i * 2.1 + k * 4 + id);
          const dx = (k - 1) * size0 * 0.34;
          // Framför byggnaden mot kameran, så att lågan inte göms inne i väggen.
          const s = size0 * (k === 1 ? 1.25 : 0.85);
          this.fire.add(x + ox + dx + size * 0.12, y + oy, z + oz + size * 0.2, s * 0.8, s * 1.35 * flick, q, 1, 0.2 + 0.1 * k, 0.02);
          this.fire.add(x + ox + dx + size * 0.12, y + oy + 0.02, z + oz + size * 0.2 + 0.03, s * 0.42, s * 0.8 * flick, q, 1, 0.62, 0.12);
        }
      }
      const puffs = burning ? 4 : 3;
      for (let k = 0; k < puffs; k++) {
        const life = frac(time * 0.34 + k / puffs + hash(id, i + 11));
        const s = (0.22 + 0.62 * life) * (burning ? 1.25 : 0.95) * Math.min(1, life * 6) * Math.min(1, (1 - life) * 3);
        const dark = burning ? 0.035 + 0.06 * life : 0.16 + 0.12 * life;
        this.smoke.add(x + ox + life * 0.55 + Math.sin(life * 5 + i) * 0.06, y + oy + 0.15 + life * 1.7, z + oz - life * 0.15, s, s, q, dark, dark, dark * 1.02);
      }
    }
  }

  /** Munkarna: ringen under den som omvänds, gnistor över den som helas, och trons stapel över egna munkar. */
  private monks(alpha: number, time: number, q: THREE.Quaternion, selection: ReadonlySet<number>, seen: (x: number, z: number) => boolean): void {
    const w = this.world;
    let ring = 0;
    const chant = (x: number, y: number, z: number, size: number, own: boolean): void => {
      if (ring >= this.rings.length) {
        const m = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 28).rotateX(-Math.PI / 2), flat(0.8));
        m.renderOrder = 3;
        this.rings.push(m);
        this.root.add(m);
      }
      const m = this.rings[ring++];
      const k = frac(time * 0.9);
      m.visible = true;
      m.position.set(x, y + 0.05, z);
      m.scale.setScalar(size * (1.25 - 0.6 * k));
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.color.setHex(own ? 0xffe08a : 0xff8a6a);
      mat.opacity = 0.85 * Math.min(1, k * 4) * (1 - k * 0.6);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + time * 1.7;
        const up = frac(time * 0.8 + i / 6);
        this.glow.add(x + Math.cos(a) * size * 0.75, y + 0.15 + up * (0.6 + size * 0.7), z + Math.sin(a) * size * 0.75, 0.09 * (1 - up), 0.13 * (1 - up), q, 1, own ? 0.75 : 0.3, own ? 0.25 : 0.14);
      }
    };
    for (const u of w.units) {
      if (u.garrisonedIn !== null || u.hp <= 0) continue;
      const monk = u.kind === 'monk';
      const healed = time - u.healedAt < 0.4;
      const prayed = time - u.prayedAt < 0.4;
      if (!monk && !healed && !prayed) continue;
      if (u.owner !== PLAYER && !seen(u.x, u.z)) continue;
      const x = u.px + (u.x - u.px) * alpha;
      const z = u.pz + (u.z - u.pz) * alpha;
      const y = heightAt(w.map, x, z);
      if (prayed) chant(x, y, z, 0.62, u.owner !== PLAYER);
      if (healed) for (let i = 0; i < 4; i++) {
        const up = frac(time * 0.75 + i / 4 + hash(u.id, i));
        const a = hash(u.id, i + 5) * 6.28;
        const s = 0.13 * Math.sin(up * Math.PI);
        // Små plustecken: en stående och en liggande gnista.
        this.glow.add(x + Math.cos(a) * 0.24, y + 0.3 + up * 0.75, z + Math.sin(a) * 0.24, s * 0.36, s, q, 0.32, 0.95, 0.42);
        this.glow.add(x + Math.cos(a) * 0.24, y + 0.3 + up * 0.75, z + Math.sin(a) * 0.24, s, s * 0.36, q, 0.32, 0.95, 0.42);
      }
      // Tron: guldstapel tills munken kan omvända igen.
      if (monk && u.owner === PLAYER && (u.faith < 1 || selection.has(u.id)) && settings.monkFaithBar) this.bar(x, y + 1.06, z, 0.6, u.faith, q, u.faith < 1 ? [0.5, 0.33, 0.06] : [1, 0.72, 0.16], 0.055);
    }
    for (const u of w.units) {
      if (u.kind !== 'monk' || u.order.type !== 'convert' || !u.order.prayed || u.garrisonedIn !== null) continue;
      const s = w.unitById(u.order.targetId) ? undefined : w.producerById(u.order.targetId);
      if (s && (u.owner === PLAYER || s.owner === PLAYER)) chant(midX(s), structureHeight(w.map, s), midZ(s), s.size * 0.72, u.owner === PLAYER);
    }
    for (; ring < this.rings.length; ring++) this.rings[ring].visible = false;
  }

  /** Bråten där byggnaden stod: dammet lägger sig, högen ryker och sjunker till slut ner i marken. */
  private syncRubble(time: number, q: THREE.Quaternion, seen: (x: number, z: number) => boolean): void {
    const w = this.world;
    for (const [r, m] of this.rubble) if (!w.ruins.includes(r)) {
      this.dropRubble(m);
      this.rubble.delete(r);
    }
    for (const r of w.ruins) {
      const x = midX(r);
      const z = midZ(r);
      let m = this.rubble.get(r);
      const vis = seen(x, z);
      if (!m) {
        if (!vis) continue;
        m = new THREE.Mesh(rubbleGeometry(r), BUILDING_MATERIAL);
        m.castShadow = m.receiveShadow = true;
        this.rubble.set(r, m);
        this.root.add(m);
      }
      const y = structureHeight(w.map, r);
      const age = time - r.time;
      const left = RUIN_SECONDS - age;
      m.position.set(x, y - (left < 6 ? (1 - left / 6) * 0.6 : 0), z);
      if (!vis) continue;
      if (age < COLLAPSE_SECONDS) {
        const k = age / COLLAPSE_SECONDS;
        const size = r.gateAxis ? 2.6 : r.size;
        const n = Math.round(8 + size * 9);
        for (let i = 0; i < n; i++) {
          const a = hash(i, r.tx + r.tz) * 6.283;
          const d = size * (0.18 + 0.52 * hash(i, 3) * (0.4 + k));
          const s = (0.35 + 0.75 * hash(i, 9)) * (0.5 + size * 0.17) * (0.5 + k) * Math.min(1, (1 - k) * 2.2);
          const c = 0.36 + 0.2 * hash(i, 13);
          this.smoke.add(x + Math.cos(a) * d, y + 0.2 + hash(i, 21) * size * 0.45 * (1 - k * 0.35), z + Math.sin(a) * d, s, s, q, c, c * 0.86, c * 0.68);
        }
      } else if (left > 14 && settings.structureFire) this.burn(r.tx * 97 + r.tz, r.gateAxis ? 2.4 : r.size, x, y - 0.3, z, 0.5, 0.5, time, q);
    }
  }
}

const RIGHT = new THREE.Vector3();

/** En hög av stenar, plankor och bjälkar som passar byggnadens storlek och material. */
function rubbleGeometry(r: Ruin): THREE.BufferGeometry {
  const k = new Mason(r.tx * 31 + r.tz * 7 + r.size);
  const wood: BuildingKind[] = ['palisade', 'palisadeGate', 'house', 'lumber', 'mine', 'mill'];
  const stony = !wood.includes(r.kind);
  const half = r.size / 2 - 0.12;
  // Porten är en rad på fyra rutor: högen dras ut längs den.
  const row = r.gateAxis ? GATE_DIR[r.gateAxis] : null;
  const n = row ? 45 : Math.round(10 + r.size * r.size * 5);
  for (let i = 0; i < n; i++) {
    const a = k.rnd() * 6.283;
    const d = Math.sqrt(k.rnd()) * half;
    const lift = Math.max(0, 1 - d / half) * 0.2 * r.size * 0.45;
    const along = row ? k.rnd() * 3.2 - 1.6 : 0;
    const [x, z] = [Math.cos(a) * d + along * (row?.[0] ?? 0), Math.sin(a) * d + along * (row?.[1] ?? 0)];
    if (k.rnd() < (stony ? 0.68 : 0.25)) {
      const s = 0.1 + k.rnd() * 0.16;
      k.box(x, lift * k.rnd() - 0.02, z, s * 1.4, s, s * 1.1, k.tint(stony ? P.stone : P.field, 0.25), { ry: k.rnd() * 3 });
    } else {
      const L = 0.3 + k.rnd() * 0.55;
      const t = k.rnd() * 6.283;
      k.beam([x, 0.03 + lift, z], [x + Math.cos(t) * L, 0.04 + lift * 0.3 + k.rnd() * 0.22, z + Math.sin(t) * L], 0.07, 0.06, k.tint(k.rnd() < 0.4 ? P.soot : P.timber, 0.2));
    }
  }
  return k.build().geometry;
}
