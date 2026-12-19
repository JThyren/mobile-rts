// Spelvärlden: enheter, byggnader, ordrar. Körs i fast takt (tick) och är oberoende
// av rendering. Allt som ändrar spelet går via issue(command) – förberett för multiplayer.

import { generateTestMap, heightAt, type GameMap } from './testMap';
import { findPath, nearestFreeTile, isBlocked, type Grid, type Point } from './pathfinding';
import {
  UNIT_TYPES, BUILDING_TYPES, HEIGHT_BONUS_FACTOR, HEIGHT_BONUS_MIN_DIFF, TOWN_CENTER_GARRISON,
  type UnitKind, type BuildingKind,
} from './defs';

export const TICK_SECONDS = 1 / 20;

export type Order =
  | { type: 'idle' }
  | { type: 'move'; x: number; z: number; attackMove: boolean }
  | { type: 'attack'; targetId: number; auto: boolean }
  | { type: 'build'; buildingId: number }
  | { type: 'shelter'; shelterId: number };

export interface Unit {
  id: number;
  kind: UnitKind;
  owner: number;
  x: number;
  z: number;
  /** Position förra ticken (för mjuk rendering). */
  px: number;
  pz: number;
  facing: number;
  hp: number;
  order: Order;
  queue: Order[];
  path: Point[];
  repathTimer: number;
  cooldown: number;
  /** Order att återgå till efter automatisk strid. */
  resume: Order | null;
  lastAttackAt: number;
  lastHitAt: number;
  isBuilding: boolean;
  /** Skyddet (Shelter.id) enheten sitter i, annars null. Då syns den inte och kan inte skadas. */
  garrisonedIn: number | null;
}

/** En byggnad man kan söka skydd i: stadshuset (negativt id) eller ett färdigt torn (byggnadens id). */
export interface Shelter {
  id: number;
  owner: number;
  tx: number;
  tz: number;
  size: number;
  capacity: number;
}

export interface Building {
  id: number;
  kind: BuildingKind;
  owner: number;
  tx: number;
  tz: number;
  size: number;
  /** 0..1, 1 = färdig. */
  progress: number;
}

export type Command =
  | { type: 'move'; unitIds: number[]; x: number; z: number; attackMove: boolean }
  | { type: 'attack'; unitIds: number[]; targetId: number }
  | { type: 'stop'; unitIds: number[] }
  | { type: 'place'; unitIds: number[]; kind: BuildingKind; tx: number; tz: number; queue: boolean }
  | { type: 'build'; unitIds: number[]; buildingId: number; queue: boolean }
  | { type: 'cancelBuilding'; unitIds: number[]; buildingId: number }
  | { type: 'seekShelter'; unitIds: number[] }
  | { type: 'ungarrison'; unitIds: number[]; shelterId: number };

const FORMATION_SPACING = 0.75;
const DUMMY_RESPAWN_SECONDS = 6;
/** Hur nära (utöver enhetens radie) en villager måste stå för att bygga. */
const BUILD_REACH = 0.55;
/** Hur nära en mellanpunkt på vägen en enhet måste komma för att gå vidare mot nästa. */
const WAYPOINT_REACH = 0.4;

export class World {
  readonly map: GameMap;
  readonly grid: Grid;
  units: Unit[] = [];
  buildings: Building[] = [];
  time = 0;
  private nextId = 1;
  private respawns: { at: number; x: number; z: number; owner: number }[] = [];

  constructor(seed: number) {
    this.map = generateTestMap(seed);
    this.grid = { size: this.map.size, blocked: this.map.blocked.slice() };
    this.spawnStartUnits();
  }

  // ---------- Uppslag ----------

  unitById(id: number): Unit | undefined {
    return this.units.find((u) => u.id === id);
  }

  buildingById(id: number): Building | undefined {
    return this.buildings.find((b) => b.id === id);
  }

  /** Alla skydd: stadshusen och färdiga byggnader med skyddsplatser. */
  shelters(): Shelter[] {
    const out: Shelter[] = [];
    this.map.objects.forEach((o, i) => {
      if (o.kind === 'townCenter') {
        out.push({ id: -(i + 1), owner: o.owner, tx: o.tx, tz: o.tz, size: o.size, capacity: TOWN_CENTER_GARRISON });
      }
    });
    for (const b of this.buildings) {
      const cap = BUILDING_TYPES[b.kind].garrison ?? 0;
      if (cap > 0 && b.progress >= 1) out.push({ id: b.id, owner: b.owner, tx: b.tx, tz: b.tz, size: b.size, capacity: cap });
    }
    return out;
  }

  shelterById(id: number): Shelter | undefined {
    return this.shelters().find((s) => s.id === id);
  }

  /** Enheter som sitter i skyddet. */
  garrisoned(shelterId: number): Unit[] {
    return this.units.filter((u) => u.garrisonedIn === shelterId);
  }

  buildingAtTile(tx: number, tz: number): Building | undefined {
    return this.buildings.find((b) => tx >= b.tx && tx < b.tx + b.size && tz >= b.tz && tz < b.tz + b.size);
  }

  canPlace(kind: BuildingKind, tx: number, tz: number): boolean {
    const s = BUILDING_TYPES[kind].size;
    for (let z = tz; z < tz + s; z++) for (let x = tx; x < tx + s; x++) if (isBlocked(this.grid, x, z)) return false;
    return true;
  }

  // ---------- Kommandon ----------

  issue(cmd: Command): void {
    const units = cmd.unitIds
      .map((id) => this.unitById(id))
      .filter((u): u is Unit => !!u && UNIT_TYPES[u.kind].speed > 0 && u.garrisonedIn === null);
    if (units.length === 0 && cmd.type !== 'place' && cmd.type !== 'cancelBuilding' && cmd.type !== 'ungarrison') return;

    switch (cmd.type) {
      case 'move': {
        const slots = formationSlots(units.length);
        const remaining = [...units];
        for (const [ox, oz] of slots) {
          const tx = cmd.x + ox;
          const tz = cmd.z + oz;
          let bi = 0;
          let bd = Infinity;
          remaining.forEach((u, i) => {
            const d = (u.x - tx) ** 2 + (u.z - tz) ** 2;
            if (d < bd) {
              bd = d;
              bi = i;
            }
          });
          const u = remaining.splice(bi, 1)[0];
          this.setOrder(u, { type: 'move', x: tx, z: tz, attackMove: cmd.attackMove }, false);
        }
        break;
      }
      case 'attack':
        for (const u of units) this.setOrder(u, { type: 'attack', targetId: cmd.targetId, auto: false }, false);
        break;
      case 'stop':
        for (const u of units) {
          u.queue = [];
          u.resume = null;
          u.order = { type: 'idle' };
          u.path = [];
        }
        break;
      case 'place': {
        if (!this.canPlace(cmd.kind, cmd.tx, cmd.tz)) return;
        const b: Building = {
          id: this.nextId++, kind: cmd.kind, owner: 0, tx: cmd.tx, tz: cmd.tz,
          size: BUILDING_TYPES[cmd.kind].size, progress: 0,
        };
        this.buildings.push(b);
        this.blockFootprint(b);
        for (const u of units) {
          if (u.kind === 'villager') this.setOrder(u, { type: 'build', buildingId: b.id }, cmd.queue);
        }
        break;
      }
      case 'build':
        for (const u of units) {
          if (u.kind === 'villager') this.setOrder(u, { type: 'build', buildingId: cmd.buildingId }, cmd.queue);
        }
        break;
      case 'cancelBuilding':
        this.cancelBuilding(cmd.buildingId);
        break;
      case 'seekShelter':
        for (const u of units) {
          const sh = this.nearestShelterWithRoom(u);
          if (sh) this.setOrder(u, { type: 'shelter', shelterId: sh.id }, false);
        }
        break;
      case 'ungarrison':
        this.ungarrison(cmd.shelterId);
        break;
    }
  }

  // ---------- Tick ----------

  tick(dt = TICK_SECONDS): void {
    this.time += dt;
    for (const u of this.units) {
      u.px = u.x;
      u.pz = u.z;
      u.cooldown = Math.max(0, u.cooldown - dt);
      u.isBuilding = false;
    }
    for (const u of this.units) if (u.garrisonedIn === null) this.updateUnit(u, dt);
    this.separate();

    const dead = this.units.filter((u) => u.hp <= 0);
    if (dead.length) {
      for (const d of dead) {
        if (d.kind === 'dummy') this.respawns.push({ at: this.time + DUMMY_RESPAWN_SECONDS, x: d.x, z: d.z, owner: d.owner });
      }
      this.units = this.units.filter((u) => u.hp > 0);
    }
    for (let i = this.respawns.length - 1; i >= 0; i--) {
      const r = this.respawns[i];
      if (this.time >= r.at) {
        this.spawnUnit('dummy', r.owner, r.x, r.z);
        this.respawns.splice(i, 1);
      }
    }
  }

  // ---------- Internt ----------

  private spawnStartUnits(): void {
    const size = this.map.size;
    const p = this.map.playerStarts[0];
    // Riktning från basen mot kartans mitt.
    let dx = size / 2 - p.tx;
    let dz = size / 2 - p.tz;
    const len = Math.hypot(dx, dz);
    dx /= len;
    dz /= len;
    const px = -dz;
    const pz = dx;

    for (let i = 0; i < 5; i++) {
      const a = Math.PI * 0.25 + (i / 5) * Math.PI * 1.2;
      this.spawnNear('villager', 0, p.tx + Math.cos(a) * 3.6, p.tz + Math.sin(a) * 3.6);
    }
    for (let i = 0; i < 6; i++) {
      const row = Math.floor(i / 3);
      const col = (i % 3) - 1;
      this.spawnNear('soldier', 0, p.tx + dx * (5 + row) + px * col, p.tz + dz * (5 + row) + pz * col);
    }
    // Träningsdockor (fiende) en bit ut mot mitten.
    for (let i = 0; i < 4; i++) {
      const off = (i - 1.5) * 1.6;
      this.spawnNear('dummy', 1, p.tx + dx * 14 + px * off, p.tz + dz * 14 + pz * off);
    }
  }

  private spawnNear(kind: UnitKind, owner: number, x: number, z: number): void {
    const t = nearestFreeTile(this.grid, Math.floor(x), Math.floor(z));
    if (!t) return;
    const inside = Math.floor(x) === t.x && Math.floor(z) === t.z;
    this.spawnUnit(kind, owner, inside ? x : t.x + 0.5, inside ? z : t.z + 0.5);
  }

  private spawnUnit(kind: UnitKind, owner: number, x: number, z: number): Unit {
    const u: Unit = {
      id: this.nextId++, kind, owner, x, z, px: x, pz: z, facing: 0,
      hp: UNIT_TYPES[kind].hp, order: { type: 'idle' }, queue: [], path: [], repathTimer: 0,
      cooldown: 0, resume: null, lastAttackAt: -99, lastHitAt: -99, isBuilding: false, garrisonedIn: null,
    };
    this.units.push(u);
    return u;
  }

  /** Tar bort en byggnad som inte är färdig. Villagers som byggde den går vidare till nästa order i kön. */
  private cancelBuilding(id: number): void {
    const b = this.buildingById(id);
    if (!b || b.progress >= 1) return;
    this.buildings = this.buildings.filter((o) => o !== b);
    // Rutorna blir som på kartan igen.
    for (let z = b.tz; z < b.tz + b.size; z++) {
      for (let x = b.tx; x < b.tx + b.size; x++) {
        const i = z * this.grid.size + x;
        this.grid.blocked[i] = this.map.blocked[i];
      }
    }
    const isThis = (o: Order) => o.type === 'build' && o.buildingId === id;
    for (const u of this.units) {
      u.queue = u.queue.filter((o) => !isThis(o));
      if (u.resume && isThis(u.resume)) u.resume = null;
      if (isThis(u.order)) this.nextOrder(u);
    }
  }

  private blockFootprint(b: Building): void {
    for (let z = b.tz; z < b.tz + b.size; z++) {
      for (let x = b.tx; x < b.tx + b.size; x++) this.grid.blocked[z * this.grid.size + x] = 1;
    }
    // Enheter som står i vägen flyttas ut.
    for (const u of this.units) {
      if (isBlocked(this.grid, Math.floor(u.x), Math.floor(u.z))) {
        const t = nearestFreeTile(this.grid, Math.floor(u.x), Math.floor(u.z));
        if (t) {
          u.x = u.px = t.x + 0.5;
          u.z = u.pz = t.z + 0.5;
          u.path = [];
          if (u.order.type !== 'idle') this.startOrder(u, u.order);
        }
      }
    }
  }

  private setOrder(u: Unit, order: Order, queue: boolean): void {
    if (queue && u.order.type !== 'idle') {
      u.queue.push(order);
      return;
    }
    u.queue = [];
    u.resume = null;
    this.startOrder(u, order);
  }

  private startOrder(u: Unit, order: Order): void {
    u.order = order;
    u.path = [];
    u.repathTimer = 0;
    if (order.type === 'move') {
      u.path = findPath(this.grid, u.x, u.z, order.x, order.z) ?? [];
    } else if (order.type === 'build') {
      const b = this.buildingById(order.buildingId);
      if (b) u.path = this.pathToBuilding(u, b);
    }
  }

  private nextOrder(u: Unit): void {
    u.resume = null;
    u.path = [];
    const o = u.queue.shift();
    if (o) this.startOrder(u, o);
    else u.order = { type: 'idle' };
  }

  private updateUnit(u: Unit, dt: number): void {
    const def = UNIT_TYPES[u.kind];
    if (def.speed === 0) return;
    const o = u.order;

    switch (o.type) {
      case 'idle': {
        if (def.aggro > 0) {
          const e = this.nearestEnemy(u, def.aggro);
          if (e) this.engage(u, e, { type: 'idle' });
        }
        break;
      }
      case 'move': {
        if (o.attackMove && def.aggro > 0) {
          const e = this.nearestEnemy(u, def.aggro);
          if (e) {
            this.engage(u, e, o);
            break;
          }
        }
        this.followPath(u, dt);
        if (u.path.length === 0) this.nextOrder(u);
        break;
      }
      case 'attack': {
        const t = this.unitById(o.targetId);
        const giveUp = !t || t.hp <= 0 || t.garrisonedIn !== null || (o.auto && dist(u, t) > def.aggro * 1.8);
        if (giveUp) {
          const r = u.resume;
          if (r && r.type !== 'idle') {
            u.resume = null;
            this.startOrder(u, r);
          } else {
            this.nextOrder(u);
          }
          break;
        }
        const tdef = UNIT_TYPES[t.kind];
        const edge = dist(u, t) - def.radius - tdef.radius;
        if (edge <= def.range + 0.05) {
          u.path = [];
          u.facing = Math.atan2(t.x - u.x, t.z - u.z);
          if (u.cooldown === 0) {
            const hu = heightAt(this.map, u.x, u.z);
            const ht = heightAt(this.map, t.x, t.z);
            const bonus = hu - ht >= HEIGHT_BONUS_MIN_DIFF ? HEIGHT_BONUS_FACTOR : 1;
            t.hp -= def.damage * bonus;
            t.lastHitAt = this.time;
            u.lastAttackAt = this.time;
            u.cooldown = def.cooldown;
          }
        } else {
          u.repathTimer -= dt;
          if (u.repathTimer <= 0 || u.path.length === 0) {
            u.path = findPath(this.grid, u.x, u.z, t.x, t.z) ?? [];
            u.repathTimer = 0.5;
          }
          this.followPath(u, dt);
        }
        break;
      }
      case 'build': {
        const b = this.buildingById(o.buildingId);
        if (!b || b.progress >= 1) {
          this.nextOrder(u);
          break;
        }
        if (distToRect(u, b) <= def.radius + BUILD_REACH) {
          u.path = [];
          u.isBuilding = true;
          u.facing = Math.atan2(b.tx + b.size / 2 - u.x, b.tz + b.size / 2 - u.z);
          b.progress = Math.min(1, b.progress + dt / BUILDING_TYPES[b.kind].buildTime);
        } else {
          this.followPath(u, dt);
          if (u.path.length === 0) {
            u.path = this.pathToBuilding(u, b);
            if (u.path.length === 0) this.nextOrder(u); // går inte att nå
          }
        }
        break;
      }
      case 'shelter': {
        let sh = this.shelterById(o.shelterId);
        if (sh && this.garrisoned(sh.id).length >= sh.capacity) {
          // Fullt: sök nästa skydd med plats.
          const other = this.nearestShelterWithRoom(u);
          if (other && other.id !== sh.id) {
            this.startOrder(u, { type: 'shelter', shelterId: other.id });
            break;
          }
          sh = undefined;
        }
        if (!sh) {
          this.nextOrder(u);
          break;
        }
        if (distToRect(u, sh) <= def.radius + BUILD_REACH) {
          u.garrisonedIn = sh.id;
          u.order = { type: 'idle' };
          u.queue = [];
          u.resume = null;
          u.path = [];
        } else {
          this.followPath(u, dt);
          if (u.path.length === 0) {
            u.path = this.pathToBuilding(u, sh);
            if (u.path.length === 0) this.nextOrder(u);
          }
        }
        break;
      }
    }
  }

  /** Närmaste egna skydd som har plats, räknat med dem som redan är på väg dit. */
  private nearestShelterWithRoom(u: Unit): Shelter | undefined {
    let best: Shelter | undefined;
    let bd = Infinity;
    for (const sh of this.shelters()) {
      if (sh.owner !== u.owner) continue;
      const taken = this.units.filter(
        (o) => o !== u && (o.garrisonedIn === sh.id || (o.order.type === 'shelter' && o.order.shelterId === sh.id)),
      ).length;
      if (taken >= sh.capacity) continue;
      const d = distToRect(u, sh);
      if (d < bd) {
        bd = d;
        best = sh;
      }
    }
    return best;
  }

  /** Släpper ut alla ur ett skydd, på fria rutor runt det. */
  private ungarrison(shelterId: number): void {
    const sh = this.shelterById(shelterId);
    const inside = this.garrisoned(shelterId);
    inside.forEach((u, i) => {
      u.garrisonedIn = null;
      u.order = { type: 'idle' };
      u.path = [];
      if (!sh) return;
      const t = nearestFreeTile(this.grid, Math.floor(sh.tx + sh.size / 2), Math.floor(sh.tz + sh.size / 2));
      if (!t) return;
      // Lite spridning så att de inte står i varandra (knuffningen sköter resten).
      const a = i * 2.39996;
      u.x = u.px = t.x + 0.5 + Math.cos(a) * 0.25;
      u.z = u.pz = t.z + 0.5 + Math.sin(a) * 0.25;
    });
  }

  private engage(u: Unit, enemy: Unit, resume: Order): void {
    u.resume = resume;
    u.order = { type: 'attack', targetId: enemy.id, auto: true };
    u.path = [];
    u.repathTimer = 0;
  }

  private nearestEnemy(u: Unit, range: number): Unit | undefined {
    let best: Unit | undefined;
    let bd = range;
    for (const e of this.units) {
      if (e.owner === u.owner || e.hp <= 0 || e.garrisonedIn !== null) continue;
      const d = dist(u, e);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  private followPath(u: Unit, dt: number): void {
    let step = UNIT_TYPES[u.kind].speed * dt;
    while (step > 0 && u.path.length > 0) {
      const p = u.path[0];
      const dx = p.x - u.x;
      const dz = p.z - u.z;
      const d = Math.hypot(dx, dz);
      // Mellanpunkter räknas som avklarade på nära håll. Annars kan två enheter med samma
      // mellanpunkt knuffa varandra runt den i all evighet utan att någon når fram.
      if (u.path.length > 1 && d < WAYPOINT_REACH) {
        u.path.shift();
        continue;
      }
      if (d > 1e-4) u.facing = Math.atan2(dx, dz);
      if (d <= step) {
        u.x = p.x;
        u.z = p.z;
        u.path.shift();
        step -= d;
      } else {
        u.x += (dx / d) * step;
        u.z += (dz / d) * step;
        step = 0;
      }
    }
  }

  private pathToBuilding(u: Unit, b: FootprintRect): Point[] {
    // Närmaste fria ruta runt byggnaden.
    let best: Point | null = null;
    let bd = Infinity;
    for (let z = b.tz - 1; z <= b.tz + b.size; z++) {
      for (let x = b.tx - 1; x <= b.tx + b.size; x++) {
        const sideX = x === b.tx - 1 || x === b.tx + b.size;
        const sideZ = z === b.tz - 1 || z === b.tz + b.size;
        // Bara rutor rakt intill en sida – inte diagonalt vid hörnen.
        if (sideX === sideZ || isBlocked(this.grid, x, z)) continue;
        const d = (x + 0.5 - u.x) ** 2 + (z + 0.5 - u.z) ** 2;
        if (d < bd) {
          bd = d;
          best = { x, z };
        }
      }
    }
    if (!best) return [];
    return findPath(this.grid, u.x, u.z, best.x + 0.5, best.z + 0.5) ?? [];
  }

  /** Enkel knuffning så att enheter inte står i varandra. */
  private separate(): void {
    const us = this.units.filter((u) => u.garrisonedIn === null);
    for (let i = 0; i < us.length; i++) {
      const a = us[i];
      const ra = UNIT_TYPES[a.kind].radius;
      for (let j = i + 1; j < us.length; j++) {
        const b = us[j];
        const rb = UNIT_TYPES[b.kind].radius;
        let dx = b.x - a.x;
        let dz = b.z - a.z;
        let d = Math.hypot(dx, dz);
        const min = ra + rb;
        if (d >= min) continue;
        if (d < 1e-4) {
          dx = Math.cos(a.id * 1.7);
          dz = Math.sin(a.id * 1.7);
          d = 1;
        }
        const overlap = min - d;
        const aFixed = UNIT_TYPES[a.kind].speed === 0;
        const bFixed = UNIT_TYPES[b.kind].speed === 0;
        if (aFixed && bFixed) continue;
        const fa = aFixed ? 0 : bFixed ? 1 : 0.5;
        const fb = 1 - fa;
        this.nudge(a, (-dx / d) * overlap * fa, (-dz / d) * overlap * fa);
        this.nudge(b, (dx / d) * overlap * fb, (dz / d) * overlap * fb);
      }
    }
  }

  private nudge(u: Unit, dx: number, dz: number): void {
    const nx = u.x + dx;
    const nz = u.z + dz;
    if (!isBlocked(this.grid, Math.floor(nx), Math.floor(u.z))) u.x = nx;
    if (!isBlocked(this.grid, Math.floor(u.x), Math.floor(nz))) u.z = nz;
  }
}

function dist(a: { x: number; z: number }, b: { x: number; z: number }): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

/** Rutor en byggnad (eller ett skydd) täcker. */
interface FootprintRect {
  tx: number;
  tz: number;
  size: number;
}

function distToRect(u: { x: number; z: number }, b: FootprintRect): number {
  const dx = Math.max(b.tx - u.x, 0, u.x - (b.tx + b.size));
  const dz = Math.max(b.tz - u.z, 0, u.z - (b.tz + b.size));
  return Math.hypot(dx, dz);
}

/** Platser i en tät fyrkant runt målpunkten, närmast mitten först. */
function formationSlots(n: number): [number, number][] {
  const cols = Math.ceil(Math.sqrt(n));
  const rows = Math.ceil(n / cols);
  const slots: [number, number][] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      slots.push([(c - (cols - 1) / 2) * FORMATION_SPACING, (r - (rows - 1) / 2) * FORMATION_SPACING]);
    }
  }
  slots.sort((a, b) => a[0] ** 2 + a[1] ** 2 - (b[0] ** 2 + b[1] ** 2));
  return slots.slice(0, n);
}
