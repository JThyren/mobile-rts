// Spelarens "hjärna" på den här enheten: markering, kontextorder, direkta tryck,
// byggplacering. Översätter inmatning till kommandon till simuleringen.

import * as THREE from 'three';
import { settings } from '../settings';
import type { CameraRig } from '../render/cameraRig';
import type { Rect } from '../input/zones';
import { inRect } from '../input/zones';
import { heightAt } from '../sim/testMap';
import { BUILDING_TYPES, UNIT_TYPES, RESOURCES, canAfford, type BuildingKind, type UnitKind, type NodeKind, type Stock } from '../sim/defs';
import type { Command, ResourceNode, Unit, World } from '../sim/world';

export const PLAYER = 0;

export type ContextKind = 'attack' | 'move' | 'attackMove' | 'build' | 'place' | 'gather';

/** Ikon och verb för att samla från en fyndighet. */
const GATHER_LABEL: Record<NodeKind, { icon: string; label: string }> = {
  tree: { icon: '🪓', label: 'Hugg' },
  berries: { icon: '🫐', label: 'Plocka' },
  gold: { icon: '⛏️', label: 'Gräv guld' },
  stone: { icon: '⛏️', label: 'Bryt sten' },
};

export interface ContextInfo {
  kind: ContextKind;
  icon: string;
  label: string;
  disabled?: boolean;
  targetId?: number;
  buildingId?: number;
  nodeId?: number;
}

export type SpecialOrder = 'retreat' | 'attackMove' | 'stop';

export interface Ghost {
  kind: BuildingKind;
  tx: number;
  tz: number;
  /** Går att placera: ledig plats och råd. */
  valid: boolean;
  /** Har råd (röd spökbyggnad och "saknar …" annars). */
  affordable: boolean;
  placed: number;
}

export interface Ping {
  x: number;
  z: number;
  color: number;
  at: number;
}

export type ActionMode = 'none' | 'villager' | 'soldier' | 'ghost';

export class Controller {
  readonly selection = new Set<number>();
  /** Enheter inom boxen medan den ritas. */
  readonly hover = new Set<number>();
  ghost: Ghost | null = null;
  pings: Ping[] = [];
  /** Väpnad order från åtgärdsfältet: nästa tryck på kartan använder den. */
  armed: 'retreat' | 'attackMove' | null = null;
  private hit = new THREE.Vector3();
  private lastUnitTap: { kind: UnitKind; at: number; x: number; y: number } | null = null;

  constructor(
    private world: World,
    private readonly rig: CameraRig,
  ) {}

  setWorld(world: World): void {
    this.world = world;
    this.selection.clear();
    this.hover.clear();
    this.ghost = null;
    this.pings = [];
    this.armed = null;
  }

  private get crosshairMode(): boolean {
    return settings.controlScheme === 'crosshair';
  }

  // ---------- Markering ----------

  selectedUnits(): Unit[] {
    const out: Unit[] = [];
    for (const id of this.selection) {
      const u = this.world.unitById(id);
      if (u && u.garrisonedIn === null) out.push(u);
    }
    return out;
  }

  /** Egna enheter vars skärmposition ligger i rektangeln (med soldatprioritet). */
  unitsInRect(r: Rect): Unit[] {
    const inside = this.world.units.filter((u) => {
      if (u.owner !== PLAYER || u.garrisonedIn !== null) return false;
      const s = this.screenPos(u);
      return inRect(r, s.x, s.y);
    });
    if (settings.boxSoldierPriority && inside.some((u) => u.kind === 'soldier')) {
      return inside.filter((u) => u.kind === 'soldier');
    }
    return inside;
  }

  setHover(r: Rect | null): void {
    this.hover.clear();
    if (r) for (const u of this.unitsInRect(r)) this.hover.add(u.id);
  }

  /** En box som inte träffar några egna enheter ändrar inte markeringen. */
  selectRect(r: Rect): void {
    const units = this.unitsInRect(r);
    if (units.length > 0) this.setSelection(units);
  }

  /** Alla egna enheter av en sort som syns på skärmen. */
  selectAllVisible(kind: UnitKind): void {
    const units = this.world.units.filter((u) => {
      if (u.owner !== PLAYER || u.kind !== kind || u.garrisonedIn !== null) return false;
      const s = this.screenPos(u);
      return s.x >= 0 && s.y >= 0 && s.x <= window.innerWidth && s.y <= window.innerHeight;
    });
    if (units.length) this.setSelection(units);
  }

  private setSelection(units: Unit[]): void {
    this.selection.clear();
    for (const u of units) this.selection.add(u.id);
    this.ghost = null;
    this.armed = null;
    buzz(6);
  }

  deselect(): void {
    this.selection.clear();
    this.ghost = null;
    this.armed = null;
  }

  arm(order: 'retreat' | 'attackMove'): void {
    this.armed = this.armed === order ? null : order;
  }

  // ---------- Läge och kontext ----------

  actionMode(): ActionMode {
    if (this.ghost) return 'ghost';
    const units = this.selectedUnits();
    if (units.length === 0) return 'none';
    return units.some((u) => u.kind === 'villager') && !units.some((u) => u.kind === 'soldier') ? 'villager' : 'soldier';
  }

  selectionSummary(): string {
    const units = this.selectedUnits();
    if (units.length === 0) return '';
    const s = units.filter((u) => u.kind === 'soldier').length;
    const v = units.filter((u) => u.kind === 'villager').length;
    const parts: string[] = [];
    if (s) parts.push(`${s} ${s === 1 ? 'soldat' : 'soldater'}`);
    if (v) {
      // Vad villagers gör: t.ex. "5 villagers – 🪵 2 · 🍖 2 · 🪙 1".
      const jobs = new Map<string, number>();
      for (const u of units) {
        if (u.kind !== 'villager' || u.order.type !== 'gather') continue;
        const n = this.world.nodes[u.order.nodeId];
        if (n) jobs.set(RESOURCES[n.resource].icon, (jobs.get(RESOURCES[n.resource].icon) ?? 0) + 1);
      }
      const what = [...jobs].map(([icon, c]) => `${icon} ${c}`).join(' · ');
      parts.push(`${v} villager${v === 1 ? '' : 's'}${what ? ` – ${what}` : ''}`);
    }
    return parts.join(' · ');
  }

  /** Vad kontextknappen skulle göra just nu, med korshåret som mål. */
  resolveContext(): ContextInfo | null {
    if (this.ghost) {
      return { kind: 'place', icon: '🔨', label: BUILDING_TYPES[this.ghost.kind].name, disabled: !this.ghost.valid };
    }
    if (!this.crosshairMode) return null; // direkt-läget: order ges genom att trycka på kartan
    const units = this.selectedUnits();
    if (units.length === 0) return null;
    if (this.armed === 'retreat') return { kind: 'move', icon: '🏃', label: 'Reträtt' };
    if (this.armed === 'attackMove') return { kind: 'attackMove', icon: '🗡️', label: 'Anfall-gå' };
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;

    const enemy = this.enemyNearScreen(cx, cy, settings.aimAssist);
    if (enemy) return { kind: 'attack', icon: '⚔️', label: 'Anfall', targetId: enemy.id };

    this.rig.crosshairGroundPoint(this.hit);
    const b = this.world.buildingAtTile(Math.floor(this.hit.x), Math.floor(this.hit.z));
    if (b && b.owner === PLAYER && b.progress < 1 && units.some((u) => u.kind === 'villager')) {
      return { kind: 'build', icon: '🔨', label: 'Bygg', buildingId: b.id };
    }
    if (units.some((u) => u.kind === 'villager')) {
      const n = this.nodeNearScreen(cx, cy, settings.aimAssist);
      if (n) return { kind: 'gather', ...GATHER_LABEL[n.kind], nodeId: n.id };
    }
    if (units.some((u) => u.kind === 'soldier') && settings.groundTap === 'attackMove') {
      return { kind: 'attackMove', icon: '🗡️', label: 'Anfall-gå' };
    }
    return { kind: 'move', icon: '🥾', label: 'Gå' };
  }

  /** Kontextknappen / snabbt tryck på joystickytan. */
  executeContext(): void {
    const ctx = this.resolveContext();
    if (!ctx || ctx.disabled) return;
    if (ctx.kind === 'place') {
      this.placeGhost();
      return;
    }
    this.rig.crosshairGroundPoint(this.hit);
    this.executeAt(ctx, this.hit.x, this.hit.z);
    this.armed = null;
  }

  /** Specialorder från cirkelmenyn, mot korshåret. */
  special(order: SpecialOrder): void {
    this.armed = null;
    const ids = this.selectedIds();
    if (ids.length === 0) return;
    if (order === 'stop') {
      this.issue({ type: 'stop', unitIds: ids });
      buzz(10);
      return;
    }
    this.rig.crosshairGroundPoint(this.hit);
    this.issue({ type: 'move', unitIds: ids, x: this.hit.x, z: this.hit.z, attackMove: order === 'attackMove' });
    this.ping(this.hit.x, this.hit.z, order === 'attackMove' ? 0xff7a5c : 0xbfe3ff);
  }

  /** Direkt tryck på kartan (ovanför tumzonerna). */
  directTap(sx: number, sy: number, now = performance.now()): void {
    if (this.crosshairMode && !settings.directTaps) return;
    const ground = this.rig.screenToGround(sx, sy, new THREE.Vector3());
    if (this.ghost) {
      if (ground) {
        this.moveGhostTo(ground.x, ground.z);
        this.placeGhost();
      }
      return;
    }
    // Väpnad order (Reträtt / Anfall-gå från åtgärdsfältet) går före allt annat.
    if (this.armed && ground && this.selection.size > 0) {
      const kind = this.armed === 'retreat' ? 'move' : 'attackMove';
      this.executeAt({ kind, icon: '', label: '' }, ground.x, ground.z);
      this.armed = null;
      return;
    }
    const own = this.unitNearScreen(sx, sy, 30, (u) => u.owner === PLAYER);
    if (own) {
      const last = this.lastUnitTap;
      const isDouble = last && last.kind === own.kind && now - last.at <= settings.doubleTapTime * 1000 && Math.hypot(sx - last.x, sy - last.y) < 60;
      if (isDouble) {
        this.selectAllVisible(own.kind);
        this.lastUnitTap = null;
      } else {
        this.setSelection([own]);
        this.lastUnitTap = { kind: own.kind, at: now, x: sx, y: sy };
      }
      return;
    }
    this.lastUnitTap = null;
    if (this.selection.size === 0 || !ground) return;
    const enemy = this.enemyNearScreen(sx, sy, settings.aimAssist);
    if (enemy) {
      this.executeAt({ kind: 'attack', icon: '', label: '', targetId: enemy.id }, ground.x, ground.z);
      return;
    }
    const units = this.selectedUnits();
    const b = this.world.buildingAtTile(Math.floor(ground.x), Math.floor(ground.z));
    if (b && b.owner === PLAYER && b.progress < 1 && units.some((u) => u.kind === 'villager')) {
      this.executeAt({ kind: 'build', icon: '', label: '', buildingId: b.id }, ground.x, ground.z);
      return;
    }
    if (units.some((u) => u.kind === 'villager')) {
      const n = this.nodeNearScreen(sx, sy, 28);
      if (n) {
        this.executeAt({ kind: 'gather', icon: '', label: '', nodeId: n.id }, ground.x, ground.z);
        return;
      }
    }
    const attackMove = units.some((u) => u.kind === 'soldier') && settings.groundTap === 'attackMove';
    this.executeAt({ kind: attackMove ? 'attackMove' : 'move', icon: '', label: '' }, ground.x, ground.z);
  }

  /** Direkt-läget: kan ett långt tryck ge en order just nu (soldater markerade, ingen byggplacering)? */
  canHoldOrder(): boolean {
    return !this.ghost && this.selectedUnits().some((u) => UNIT_TYPES[u.kind].aggro > 0);
  }

  /** Direkt-läget: långt tryck. Fiende = anfall, annars anfall-gå. Returnerar om en order gavs. */
  directHold(sx: number, sy: number): boolean {
    if (!this.canHoldOrder()) return false;
    const ground = this.rig.screenToGround(sx, sy, new THREE.Vector3());
    if (!ground) return false;
    this.armed = null;
    const enemy = this.enemyNearScreen(sx, sy, settings.aimAssist);
    if (enemy) this.executeAt({ kind: 'attack', icon: '', label: '', targetId: enemy.id }, ground.x, ground.z);
    else this.executeAt({ kind: 'attackMove', icon: '', label: '' }, ground.x, ground.z);
    return true;
  }

  /** Spelarens resurser. */
  stock(): Stock {
    return this.world.stock[PLAYER];
  }

  // ---------- Skydd ----------

  /** Markerade villagers springer till närmaste skydd (stadshus, torn) och går in. */
  seekShelter(): void {
    const ids = this.selectedUnits().filter((u) => u.kind === 'villager').map((u) => u.id);
    if (ids.length) this.issue({ type: 'seekShelter', unitIds: ids });
  }

  /** Släpper ut alla ur ett skydd. */
  ungarrison(shelterId: number): void {
    this.issue({ type: 'ungarrison', unitIds: [], shelterId });
  }

  // ---------- Byggande ----------

  /** Avbryter en egen byggnad som inte är färdig. */
  cancelBuilding(buildingId: number): void {
    this.issue({ type: 'cancelBuilding', unitIds: [], buildingId });
  }

  startGhost(kind: BuildingKind): void {
    this.ghost = { kind, tx: 0, tz: 0, valid: false, affordable: false, placed: 0 };
    this.armed = null;
    // Börjar mitt på skärmen. I direkt-läget flyttas den sedan med fingret.
    this.rig.crosshairGroundPoint(this.hit);
    this.moveGhostTo(this.hit.x, this.hit.z);
  }

  /** Direkt-läget: spökbyggnaden följer fingret. */
  moveGhostToScreen(sx: number, sy: number): void {
    const g = this.rig.screenToGround(sx, sy, new THREE.Vector3());
    if (g) this.moveGhostTo(g.x, g.z);
  }

  cancelGhost(): void {
    this.ghost = null;
  }

  /** Spökbyggnaden följer korshåret. Anropas varje bildruta. */
  updateGhost(): void {
    if (!this.ghost) return;
    if (!this.selectedUnits().some((u) => u.kind === 'villager')) {
      this.ghost = null;
      return;
    }
    if (this.crosshairMode) {
      this.rig.crosshairGroundPoint(this.hit);
      this.moveGhostTo(this.hit.x, this.hit.z);
    } else {
      this.refreshGhost();
    }
  }

  private moveGhostTo(x: number, z: number): void {
    if (!this.ghost) return;
    const s = BUILDING_TYPES[this.ghost.kind].size;
    this.ghost.tx = Math.round(x - s / 2);
    this.ghost.tz = Math.round(z - s / 2);
    this.refreshGhost();
  }

  /** Ledig plats och råd? Resurserna ändras hela tiden, så detta körs varje bildruta. */
  private refreshGhost(): void {
    const g = this.ghost;
    if (!g) return;
    g.affordable = canAfford(this.world.stock[PLAYER], BUILDING_TYPES[g.kind].cost);
    g.valid = g.affordable && this.world.canPlace(g.kind, g.tx, g.tz);
  }

  private placeGhost(): void {
    const g = this.ghost;
    if (!g || !g.valid) {
      buzz([20, 40, 20]);
      return;
    }
    const villagers = this.selectedUnits().filter((u) => u.kind === 'villager').map((u) => u.id);
    this.issue({ type: 'place', unitIds: villagers, kind: g.kind, tx: g.tx, tz: g.tz, queue: g.placed > 0 });
    const s = BUILDING_TYPES[g.kind].size;
    this.ping(g.tx + s / 2, g.tz + s / 2, 0xffe08a);
    g.placed++;
    if (!settings.ghostRepeat) this.ghost = null;
    else this.refreshGhost();
  }

  // ---------- Hjälpare ----------

  private executeAt(ctx: ContextInfo, x: number, z: number): void {
    const ids = this.selectedIds();
    switch (ctx.kind) {
      case 'place':
        this.placeGhost();
        return;
      case 'attack':
        this.issue({ type: 'attack', unitIds: ids, targetId: ctx.targetId! });
        this.ping(x, z, 0xff5a4a);
        return;
      case 'gather': {
        // Villagers samlar, andra markerade enheter går dit.
        const units = this.selectedUnits();
        const vill = units.filter((u) => u.kind === 'villager').map((u) => u.id);
        const others = units.filter((u) => u.kind !== 'villager').map((u) => u.id);
        this.issue({ type: 'gather', unitIds: vill, nodeId: ctx.nodeId! });
        if (others.length) this.world.issue({ type: 'move', unitIds: others, x, z, attackMove: false });
        const n = this.world.nodes[ctx.nodeId!];
        this.ping(n ? n.tx + 0.5 : x, n ? n.tz + 0.5 : z, n ? RESOURCES[n.resource].color : 0xffffff);
        return;
      }
      case 'build':
        this.issue({ type: 'build', unitIds: ids, buildingId: ctx.buildingId!, queue: false });
        this.ping(x, z, 0xffe08a);
        return;
      case 'move':
      case 'attackMove':
        this.issue({ type: 'move', unitIds: ids, x, z, attackMove: ctx.kind === 'attackMove' });
        this.ping(x, z, ctx.kind === 'attackMove' ? 0xff7a5c : 0xbfe3ff);
        return;
    }
  }

  private issue(cmd: Command): void {
    this.world.issue(cmd);
    buzz(10);
  }

  private selectedIds(): number[] {
    return this.selectedUnits().map((u) => u.id);
  }

  private ping(x: number, z: number, color: number): void {
    this.pings.push({ x, z, color, at: performance.now() });
  }

  /** Rensar bort döda enheter ur markeringen. Anropas varje bildruta. */
  update(): void {
    // Döda enheter och enheter som gått in i ett skydd tas bort ur markeringen.
    for (const id of this.selection) if (!(this.world.unitById(id)?.garrisonedIn === null)) this.selection.delete(id);
    this.updateGhost();
    const now = performance.now();
    this.pings = this.pings.filter((p) => now - p.at < 700);
  }

  screenPos(u: Unit): { x: number; y: number } {
    const y = heightAt(this.world.map, u.x, u.z) + UNIT_TYPES[u.kind].radius;
    return this.rig.worldToScreen(u.x, y, u.z);
  }

  private unitNearScreen(sx: number, sy: number, radius: number, filter: (u: Unit) => boolean): Unit | undefined {
    let best: Unit | undefined;
    let bd = radius;
    for (const u of this.world.units) {
      if (u.garrisonedIn !== null || !filter(u)) continue;
      const s = this.screenPos(u);
      const d = Math.hypot(s.x - sx, s.y - sy);
      if (d < bd) {
        bd = d;
        best = u;
      }
    }
    return best;
  }

  /** Fyndighet (som finns kvar) närmast en skärmpunkt, inom radien. */
  nodeNearScreen(sx: number, sy: number, radius: number): ResourceNode | undefined {
    let best: ResourceNode | undefined;
    let bd = radius;
    const map = this.world.map;
    for (const n of this.world.nodes) {
      if (!n || n.amount <= 0) continue;
      const x = n.tx + 0.5;
      const z = n.tz + 0.5;
      // Mitt på modellen (träd är högre).
      const y = heightAt(map, x, z) + (n.kind === 'tree' ? 0.8 : 0.3);
      const p = this.rig.worldToScreen(x, y, z);
      const d = Math.hypot(p.x - sx, p.y - sy);
      if (d < bd) {
        bd = d;
        best = n;
      }
    }
    return best;
  }

  private enemyNearScreen(sx: number, sy: number, radius: number): Unit | undefined {
    return this.unitNearScreen(sx, sy, Math.max(radius, 1), (u) => u.owner !== PLAYER);
  }
}

function buzz(pattern: number | number[]): void {
  if (settings.orderHaptics) navigator.vibrate?.(pattern);
}
