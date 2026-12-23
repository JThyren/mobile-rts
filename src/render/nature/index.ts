// Träd, bärbuskar, guld och sten. Varje modell byggs en gång och ritas med instancing; bara det som syns i
// bild (plus en marginal för skuggor och höga träd) läggs i listorna, så att en stor karta inte kostar mer.

import * as THREE from 'three';
import type { GameMap } from '../../sim/testMap';
import { heightAt } from '../../sim/testMap';
import { hash2, valueNoise } from '../../sim/rng';
import { NODE_TYPES, type NodeKind } from '../../sim/defs';
import type { Building } from '../../sim/world';
import { settings } from '../../settings';
import { Mason, WIND } from '../buildings/mason';
import type { Ground } from '../ground';
import { BUSH_STAGES, FALLEN_STAGES, bush, fallen, stump, tree, type Species } from './plants';
import { decorAt, decorModel, type Decor } from './decor';
import { ROCK_STAGES, ROCK_VARIANTS, gold, stone } from './rocks';

const VARIANTS: Record<Species, number> = { oak: 3, pine: 3, birch: 2 };
const BUSH_VARIANTS = 2;

/** Växter och berg. Kronor och buskar svajar i vinden: mer ju högre upp hörnet sitter. */
export const SOLID = new THREE.MeshLambertMaterial({ vertexColors: true });
/** Bladen är tunna: båda sidorna kastar skugga. */
export const SWAY = new THREE.MeshLambertMaterial({ vertexColors: true, shadowSide: THREE.DoubleSide });
SWAY.onBeforeCompile = (s) => {
  s.uniforms.uWind = WIND;
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float uWind;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      {
        vec2 at = instanceMatrix[3].xz;
        float up = max(0.0, position.y - 0.05);
        float gust = 0.65 + 0.35 * sin(uWind * 0.37 + at.x * 0.13 - at.y * 0.09);
        transformed.x += gust * up * 0.022 * sin(uWind * 1.25 + at.x * 0.8 + at.y * 0.55);
        transformed.z += gust * up * 0.016 * sin(uWind * 0.95 + at.x * 0.45 - at.y * 0.9);
        transformed += gust * min(up, 0.5) * 0.02 * normal * sin(uWind * 3.1 + position.x * 9.0 + position.z * 7.0 + at.x * 3.0);
      }
      #endif`);
};
SWAY.userData.shaderKey = 'sway';
SWAY.customProgramCacheKey = () => 'sway';

const models = new Map<string, THREE.BufferGeometry>();

/** Modellen för en nyckel: sort:utseende:steg:far. Byggs första gången den behövs och delas av alla kartor. */
export function natureModel(key: string): THREE.BufferGeometry {
  let g = models.get(key);
  if (g) return g;
  const [kind, look, st, f] = key.split(':');
  const far = f === '1';
  const stage = Number(st);
  const v = Number(look.slice(-1)) || 0;
  let seed = 7;
  for (const ch of `${kind}:${look}`) seed = (seed * 31 + ch.charCodeAt(0)) % 65521;
  const k = new Mason(seed);
  k.phase = 'prop';
  const sp = look.replace(/\d/, '') as Species;
  // Träden hålls låga så att de skymmer så lite som möjligt.
  if (kind === 'tree') k.in(new THREE.Matrix4().makeScale(1, 0.92, 1), () => tree(k, sp, v, far));
  else if (kind === 'decor') decorModel(k, look);
  else if (kind === 'stump') stump(k, sp);
  else if (kind === 'fallen') fallen(k, sp, stage);
  else if (kind === 'berries') bush(k, v, stage, far);
  else if (kind === 'gold') gold(k, v, stage, far);
  else stone(k, v, stage, far);
  const built = k.build();
  g = built.geometry;
  // Skuggan ritas bara med de första bitarna (stam, klot och en del av bladen): det räcker och halverar kostnaden.
  let n = 0;
  while (n < built.times.length && built.times[n] <= 0) n++;
  g.userData.shadow = n ? built.ends[n - 1] : Infinity;
  models.set(key, g);
  return g;
}

/** Bara det som svajar i vinden får det materialet. */
export const natureMaterial = (key: string): THREE.Material => (/^(tree|berries|decor:[tf])/.test(key) ? SWAY : SOLID);

interface Item {
  id: number;
  kind: NodeKind;
  /** Utseende: trädslag eller variant. */
  look: string;
  tx: number;
  tz: number;
  pos: THREE.Vector3;
  yaw: number;
  /** Hållet det fällda trädet ligger åt. */
  lay: number;
  scale: number;
  tint: THREE.Color;
}

/** Trädslag: granskog och lövskog i olika delar av kartan, med inslag av de andra. */
function species(tx: number, tz: number): Species {
  const zone = valueNoise(tx / 13, tz / 13, 71);
  const q = hash2(tx, tz, 5);
  return zone < 0.42 ? (q < 0.8 ? 'pine' : q < 0.9 ? 'birch' : 'oak') : q < 0.72 ? 'oak' : q < 0.9 ? 'birch' : 'pine';
}

const FALL_TIME = 1.3;
/** Den del av tiden då kronan slår i marken. */
const LANDING = 0.62;
const SHAKE_TIME = 0.45;
/** Så brett får det vara i bild (rutor) innan de enklare modellerna används. */
const FAR_WIDTH = 34;

export interface NatureState {
  camera: THREE.PerspectiveCamera;
  /** Mängd kvar och fällda träd som spelaren senast såg dem. */
  amounts: Float32Array;
  felled: Uint8Array;
  /** Rutor som syns just nu (huggen skakar bara träd man ser). */
  visible: Uint8Array;
  nodes: readonly ({ chops?: number } | null)[];
  buildings: readonly Building[];
  units: readonly { x: number; z: number }[];
}

/** Ritar kartans fyndigheter. */
export class NatureView {
  readonly root = new THREE.Group();
  private items: (Item | null)[];
  /** Fyndighetens nummer per ruta, −1 = ingen. */
  private at: Int32Array;
  private meshes = new Map<string, { mesh: THREE.InstancedMesh; n: number }>();
  private amount: Float32Array;
  private felled: Uint8Array;
  private chops: Uint16Array;
  /** Pågående fall och skakningar: starttid. */
  private falling = new Map<number, number>();
  private shaking = new Map<number, number>();
  private covered = new Set<number>();
  private coverKey = '';
  private viewKey = '';
  private dirty = true;
  /** Småsakerna per ruta, uträknade första gången rutan syns. */
  private decor = new Map<number, Decor[]>();

  constructor(private map: GameMap, private ground: Ground) {
    const { size } = map;
    this.at = new Int32Array(size * size).fill(-1);
    this.items = map.objects.map((o, id) => {
      if (o.kind === 'townCenter') return null;
      const jitter = o.kind === 'tree' ? 0.18 : 0.1;
      const x = o.tx + 0.5 + (hash2(o.tx, o.tz, 11) - 0.5) * jitter * 2;
      const z = o.tz + 0.5 + (hash2(o.tx, o.tz, 23) - 0.5) * jitter * 2;
      const pick = (n: number) => Math.min(n - 1, Math.floor(hash2(o.tx, o.tz, 37) * n));
      let look: string;
      if (o.kind === 'tree') {
        const sp = species(o.tx, o.tz);
        look = sp + pick(VARIANTS[sp]);
      } else look = o.kind[0] + pick(o.kind === 'berries' ? BUSH_VARIANTS : ROCK_VARIANTS);
      this.at[o.tz * size + o.tx] = id;
      // Varje träd får en egen ton, så att skogen inte blir en platt matta.
      const [a, b] = [hash2(o.tx, o.tz, 41) - 0.5, hash2(o.tx, o.tz, 43) - 0.5];
      const s = o.kind === 'tree' ? 1 : o.kind === 'berries' ? 0.5 : 0.35;
      return {
        id, kind: o.kind, look, tx: o.tx, tz: o.tz, pos: new THREE.Vector3(x, heightAt(map, x, z), z), yaw: o.rot, lay: o.rot, scale: o.scale,
        tint: new THREE.Color(1 + s * (a * 0.3 + b * 0.18), 1 + s * a * 0.3, 1 + s * (a * 0.3 - b * 0.18)),
      };
    });
    this.amount = new Float32Array(this.items.length).fill(-1);
    this.felled = new Uint8Array(this.items.length);
    this.chops = new Uint16Array(this.items.length);
    // Tomma nät så att dimman hittar materialen direkt.
    this.root.add(new THREE.Mesh(new THREE.BufferGeometry(), SWAY), new THREE.Mesh(new THREE.BufferGeometry(), SOLID));
  }

  sync(s: NatureState): void {
    const time = WIND.value;
    this.readState(s, time);
    this.readBuildings(s.buildings);
    for (const [m, len] of [[this.falling, FALL_TIME], [this.shaking, SHAKE_TIME]] as const) {
      for (const [id, t] of m) {
        this.dirty = true;
        // Tiden kan börja om vid en ny match.
        if (time - t > len || time < t) m.delete(id);
      }
    }
    const view = this.view(s.camera);
    const key = view.planes.map((p) => [p.zn, p.zf, p.nl, p.fr].map((v) => Math.round(v * 2)).join()).join() + view.far + settings.groundDecor;
    if (!this.dirty && key === this.viewKey) return;
    this.viewKey = key;
    this.dirty = false;
    this.fill(view, time);
  }

  dispose(): void {
    for (const { mesh } of this.meshes.values()) mesh.dispose();
  }

  private readState(s: NatureState, time: number): void {
    const { size } = this.map;
    for (const it of this.items) {
      if (!it) continue;
      const [a, f] = [s.amounts[it.id], s.felled[it.id]];
      const c = it.kind === 'tree' ? s.nodes[it.id]?.chops ?? 0 : 0;
      if (c !== this.chops[it.id]) {
        this.chops[it.id] = c;
        if (c > 0 && !f && s.visible[it.tz * size + it.tx]) this.shaking.set(it.id, time);
      }
      if (a === this.amount[it.id] && f === this.felled[it.id]) continue;
      // Nyss fällt (inget taget än) = trädet faller. Första genomgången visar bara läget.
      if (f && !this.felled[it.id]) it.lay = this.fallDirection(it, s.units);
      if (f && !this.felled[it.id] && this.amount[it.id] >= 0 && a >= NODE_TYPES.tree.amount - 1) this.falling.set(it.id, time);
      if (this.parts(it, a, f) !== this.parts(it, this.amount[it.id], this.felled[it.id])) this.dirty = true;
      this.amount[it.id] = a;
      this.felled[it.id] = f;
    }
  }

  /** Trädet faller helst dit det är fritt: inte över dem som hugger och inte rakt in i andra träd. */
  private fallDirection(it: Item, units: NatureState['units']): number {
    const { size } = this.map;
    const near = units.filter((u) => Math.hypot(u.x - it.pos.x, u.z - it.pos.z) < 2.4);
    let [best, cost] = [it.yaw, Infinity];
    for (let i = 0; i < 12; i++) {
      const yaw = it.yaw + (i / 12) * Math.PI * 2;
      const [dx, dz] = [Math.cos(yaw), -Math.sin(yaw)];
      let c = i * 0.01;
      for (const [d, w] of [[0.9, 1.2], [1.6, 0.8]]) {
        const [x, z] = [Math.floor(it.pos.x + dx * d), Math.floor(it.pos.z + dz * d)];
        const id = x < 0 || z < 0 || x >= size || z >= size ? 0 : this.at[z * size + x];
        if (id >= 0 && id !== it.id && this.amount[id] !== 0) c += w;
        if (this.covered.has(z * size + x)) c += w * 2;
      }
      for (const u of near) {
        // Avståndet mellan enheten och stammen som den kommer att ligga.
        const [ux, uz] = [u.x - it.pos.x, u.z - it.pos.z];
        const t = Math.max(0, Math.min(1.8, ux * dx + uz * dz));
        c += Math.max(0, 0.75 - Math.hypot(ux - dx * t, uz - dz * t)) * 3;
      }
      if (c < cost) [best, cost] = [yaw, c];
    }
    return best;
  }

  /** Stubbar under byggnader ritas inte (de skulle sticka upp genom gården eller åkern). */
  private readBuildings(buildings: readonly Building[]): void {
    let sum = 0;
    for (const b of buildings) sum += b.id;
    const key = `${buildings.length},${sum},${this.map.objects.length}`;
    if (key === this.coverKey) return;
    this.coverKey = key;
    this.dirty = true;
    this.covered.clear();
    const add = (tx: number, tz: number, size: number) => {
      for (let z = tz; z < tz + size; z++) for (let x = tx; x < tx + size; x++) this.covered.add(z * this.map.size + x);
    };
    for (const b of buildings) add(b.tx, b.tz, b.size);
    for (const o of this.map.objects) if (o.kind === 'townCenter') add(o.tx, o.tz, o.size);
  }

  /** Marken som syns, som två trapetser: på marknivå och i höjd med trädtopparna på en kulle. */
  private view(camera: THREE.PerspectiveCamera): { far: boolean; planes: Trapezoid[] } {
    camera.updateMatrixWorld();
    const eye = camera.position;
    const ray = new THREE.Vector3();
    const hit = (nx: number, ny: number, y: number): [number, number] => {
      ray.set(nx, ny, 0.5).unproject(camera).sub(eye);
      const t = ray.y < -1e-3 ? (y - eye.y) / ray.y : 1e3;
      return [eye.x + ray.x * t, eye.z + ray.z * t];
    };
    const planes = [-0.2, 4.6].map((y) => {
      const [nl, zn] = hit(-1, -1, y);
      const [nr] = hit(1, -1, y);
      const [fl, zf] = hit(-1, 1, y);
      const [fr] = hit(1, 1, y);
      return { zn, zf, nl, nr, fl, fr };
    });
    return { far: hit(1, 0, 0)[0] - hit(-1, 0, 0)[0] > FAR_WIDTH, planes };
  }

  /** Lägger alla synliga fyndigheter i listorna. */
  private fill(view: { far: boolean; planes: Trapezoid[] }, time: number): void {
    const { size } = this.map;
    for (const m of this.meshes.values()) m.n = 0;
    // Marginal för skuggor in i bilden och för att slippa lägga om listorna vid varje liten rörelse.
    const M = 2.2;
    const z0 = Math.max(0, Math.floor(Math.min(...view.planes.map((p) => p.zf)) - M));
    const z1 = Math.min(size - 1, Math.ceil(Math.max(...view.planes.map((p) => p.zn)) + M));
    for (let z = z0; z <= z1; z++) {
      let [l, r] = [Infinity, -Infinity];
      for (const p of view.planes) {
        const t = Math.max(0, Math.min(1, (p.zn - z) / (p.zn - p.zf)));
        l = Math.min(l, p.nl + (p.fl - p.nl) * t);
        r = Math.max(r, p.nr + (p.fr - p.nr) * t);
      }
      const x1 = Math.min(size - 1, Math.ceil(r + M));
      for (let x = Math.max(0, Math.floor(l - M)); x <= x1; x++) {
        const tile = z * size + x;
        const id = this.at[tile];
        if (id >= 0) this.place(this.items[id]!, view.far, time);
        else if (settings.groundDecor && !view.far && !this.covered.has(tile)) this.placeDecor(x, z, tile);
      }
    }
    for (const { mesh, n } of this.meshes.values()) {
      mesh.count = n;
      mesh.visible = n > 0;
      if (!n) continue;
      for (const [attr, w] of [[mesh.instanceMatrix, 16], [mesh.instanceColor!, 3]] as const) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, n * w);
        attr.needsUpdate = true;
      }
    }
  }

  /** Vilka modeller en fyndighet består av just nu (utan detaljnivå), t.ex. "stump:oak0:0 fallen:oak0:1". */
  private parts(it: Item, amount: number, felled: number): string {
    const frac = amount / NODE_TYPES[it.kind].amount;
    if (it.kind !== 'tree') return amount > 0 ? `${it.kind}:${it.look}:${stageOf(frac, it.kind === 'berries' ? BUSH_STAGES : ROCK_STAGES)}` : '';
    if (!felled && amount > 0) return `tree:${it.look}:0`;
    // Stubben är lika för alla varianter av ett trädslag.
    const sp = it.look.slice(0, -1);
    return `stump:${sp}0:0${amount > 0 ? ` fallen:${sp}0:${frac > 0.75 ? 0 : frac > 0.45 ? 1 : frac > 0.18 ? 2 : FALLEN_STAGES - 1}` : ''}`;
  }

  private place(it: Item, far: boolean, time: number): void {
    const falling = this.falling.get(it.id);
    const list = this.parts(it, this.amount[it.id], this.felled[it.id]);
    if (!list || (this.felled[it.id] || this.amount[it.id] <= 0 ? this.covered.has(it.tz * this.map.size + it.tx) : false)) return;
    for (const part of list.split(' ')) {
      BASE.compose(it.pos, Q.setFromAxisAngle(UP, part.startsWith('fallen') ? it.lay : it.yaw), S.setScalar(it.scale));
      const t = falling !== undefined && part.startsWith('fallen') ? (time - falling) / FALL_TIME : 1;
      if (t < LANDING) {
        // Trädet välter åt det håll stammen sedan ligger: långsamt först, sedan allt fortare.
        const f = (t / LANDING) ** 2.6;
        // Mot slutet plattas kronan till och stammen glider av stubben, så att den hamnar där det fällda trädet ligger.
        const end = Math.max(0, (f - 0.6) / 0.4);
        const flat = 1 - 0.42 * end;
        M1.makeScale(1, flat, 1).multiply(M2.makeRotationZ(-f * 1.5)).premultiply(M2.makeTranslation(0.05 + 0.15 * end, 0.16 - 0.04 * end, 0)).multiply(M2.makeTranslation(-0.05, -0.16, 0)).multiply(M2.makeRotationY(it.yaw - it.lay));
        this.push(`tree:${it.look}:0:${far ? 1 : 0}`, M1.premultiply(BASE), it.tint);
      } else {
        M1.copy(BASE);
        const shake = part.startsWith('tree') ? this.shaking.get(it.id) : undefined;
        if (shake !== undefined) {
          const a = time - shake;
          M1.multiply(M2.makeRotationZ(0.045 * Math.sin(a * 34) * Math.exp(-a * 7)));
        } else if (t < 1) {
          // Nedslaget: kronan trycks ihop mot marken och fjädrar tillbaka.
          const a = (t - LANDING) / (1 - LANDING);
          M1.multiply(M2.makeScale(1, 1 - 0.32 * Math.cos(a * 7) * (1 - a) ** 2, 1));
        }
        const lod = part.startsWith('stump') || part.startsWith('fallen') ? 0 : far ? 1 : 0;
        this.push(`${part}:${lod}`, M1, it.tint);
      }
    }
  }

  private placeDecor(tx: number, tz: number, tile: number): void {
    let list = this.decor.get(tile);
    if (!list) this.decor.set(tile, (list = decorAt(this.ground, tx, tz)));
    for (const d of list) {
      M1.compose(POS.set(d.x, heightAt(this.map, d.x, d.z), d.z), Q.setFromAxisAngle(UP, d.yaw), S.setScalar(d.scale));
      this.push(d.key, M1, d.tint);
    }
  }

  private push(key: string, matrix: THREE.Matrix4, tint: THREE.Color): void {
    let e = this.meshes.get(key);
    if (!e || e.n >= e.mesh.instanceMatrix.count) {
      const grown = this.create(key, e ? e.mesh.instanceMatrix.count * 2 : 32);
      if (e) {
        grown.instanceMatrix.array.set(e.mesh.instanceMatrix.array);
        grown.instanceColor!.array.set(e.mesh.instanceColor!.array);
        this.root.remove(e.mesh);
        e.mesh.dispose();
        e.mesh = grown;
      } else this.meshes.set(key, (e = { mesh: grown, n: 0 }));
      this.root.add(grown);
    }
    e.mesh.setMatrixAt(e.n, matrix);
    e.mesh.setColorAt(e.n, tint);
    e.n++;
  }

  private create(key: string, capacity: number): THREE.InstancedMesh {
    const geo = natureModel(key);
    const mesh = new THREE.InstancedMesh(geo, natureMaterial(key), capacity);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.receiveShadow = true;
    mesh.castShadow = !key.startsWith('decor');
    // Bara det som syns ligger i listan, så three behöver inte räkna ut en omslutande sfär.
    mesh.frustumCulled = false;
    mesh.onBeforeShadow = () => geo.setDrawRange(0, geo.userData.shadow as number);
    mesh.onAfterShadow = () => geo.setDrawRange(0, Infinity);
    return mesh;
  }
}

interface Trapezoid {
  zn: number;
  zf: number;
  nl: number;
  nr: number;
  fl: number;
  fr: number;
}

const stageOf = (frac: number, stages: number): number => Math.max(0, Math.min(stages - 1, Math.floor((1 - frac) * stages)));

const UP = new THREE.Vector3(0, 1, 0);
const Q = new THREE.Quaternion();
const S = new THREE.Vector3();
const POS = new THREE.Vector3();
const BASE = new THREE.Matrix4();
const M1 = new THREE.Matrix4();
const M2 = new THREE.Matrix4();
