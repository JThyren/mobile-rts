// Spelarens "hjärna" på den här enheten: markering, kontextorder, direkta tryck,
// byggplacering. Översätter inmatning till kommandon till simuleringen.

import { midX, midZ, tilesOf, type GateAxis } from '../sim/gates';
import * as THREE from 'three';
import { settings, crosshairScheme } from '../settings';
import type { CameraRig } from '../render/cameraRig';
import type { Rect } from '../input/zones';
import { inRect } from '../input/zones';
import { heightAt } from '../sim/testMap';
import {
  BUILDING_TYPES, UNIT_TYPES, RESOURCES, TECHS, TRAINS, TOWN_CENTER_ICON, FARM_FOOD, NODE_TYPES, canAfford, isMilitary, isAnimal, isScoutLine, wallLine, RESOURCE_KINDS, RELIC_ICON, CONVERT_ICON, canRaze,
  type BuildingKind, type UnitKind, type NodeKind, type Stock, type Stance, type TechId, type Tradeable, type ProducerKind,
  type ResourceKind, type Age,
  solidPart, marketBuyPrice, TRADE_AMOUNT,
} from '../sim/defs';
import type { KnownRelic, Memory } from '../sim/memory';
import type { Building, Command, Producer, ResourceNode, Unit, World } from '../sim/world';
import { notify } from './notices';
import { cue, CueRank } from '../audio/cues';
import { buildingSound, readySound } from '../audio/names';

export const PLAYER = 0;

/**
 * Vad infobladet visar: markeringen (enheter eller byggnad), fienden man granskar, eller en sak man höll
 * fingret på i en knapp (uppgradering, enhet som tränas, byggnad i byggmenyn).
 */
export type InfoTopic =
  | { type: 'selection' }
  | { type: 'enemy' }
  | { type: 'tech'; id: TechId }
  | { type: 'unit'; kind: UnitKind }
  | { type: 'building'; kind: ProducerKind };

export type ContextKind = 'attack' | 'move' | 'attackMove' | 'build' | 'place' | 'gather' | 'farm' | 'hunt' | 'rally' | 'relic' | 'deliver' | 'raze' | 'repair' | 'convert' | 'heal' | 'aim' | 'board' | 'mend' | 'garrison';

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
  relicId?: number;
  /** Varför det inte går (visas om man trycker ändå). */
  why?: string;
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
  /** Varför byggnaden är låst (epok, byggnad som krävs), annars null. */
  missingReq: string | null;
  /** Någon ruta under byggnaden är outforskad (byggs bara på mark man sett, som i AoE2). */
  unexplored: boolean;
  placed: number;
  /** Mur: startrutan (första trycket), null innan den är satt. */
  wallStart: { tx: number; tz: number } | null;
  /** Mur: rutorna som skulle läggas ut, ok = får stå där och spelaren har råd. */
  tiles: { tx: number; tz: number; ok: boolean }[];
  /** Port: riktningen den hamnar i, rutan spelaren siktar på, och en riktning vald med 🔄 Vrid (annars följer den muren). */
  gateAxis?: GateAxis;
  aimAt?: { tx: number; tz: number };
  turned?: GateAxis;
}

/** Tryck på en egen byggnad markerar en enhet som står där bara om trycket landar så här nära enheten. */
const UNIT_ON_BUILDING_TAP_PX = 12;
/** Detsamma för en enhet som står under stadshusets tak eller på gården. */
const UNIT_UNDER_TC_TAP_PX = 24;
/** Vingtakens underkant och nock på stadshuset (höjd över marken). */
const TC_WING_Y: [number, number] = [1.05, 1.6];
/** Dubbeltryck + box: så långt från trycket får boxen börja. */
const DOUBLE_TAP_BOX_PX = 50;

export interface Ping {
  x: number;
  z: number;
  color: number;
  at: number;
}

export type ActionMode = 'none' | 'villager' | 'soldier' | 'ghost' | 'building' | 'herd';

export class Controller {
  readonly selection = new Set<number>();
  /** Enheter inom boxen medan den ritas. */
  readonly hover = new Set<number>();
  ghost: Ghost | null = null;
  pings: Ping[] = [];
  /** Väpnad order från åtgärdsfältet: nästa tryck på kartan använder den. */
  armed: 'retreat' | 'attackMove' | null = null;
  /** Följ-läget: kameran följer de här enheterna. */
  following: number[] | null = null;
  /** Markerad egen byggnad (för rivning m.m.). Utesluter enhetsmarkering. */
  selectedBuilding: number | null = null;
  /**
   * Stadshuspanel öppnad från TC-kortet medan enheter är markerade: visar stadshusets åtgärdsfält
   * utan att röra enhetsmarkeringen. Stängs av ett tryck med vänster tumme, av ett tryck på kartan eller av en ny markering.
   */
  peekBuilding: number | null = null;
  /**
   * Flera byggnader av samma sort markerade på en gång (genvägskortet eller TC-kortet: alla av sorten,
   * ägarens önskan). selectedBuilding är då den första av dem. Gäller bara så länge selectedBuilding
   * finns i gruppen – en ny markering gör gruppen ogiltig av sig själv.
   */
  private buildingGroup: number[] = [];
  /** Tryckdiagnos: vad senaste direkta trycket gjorde. */
  lastTap = '';
  /** Vänster tumme hålls på skärmen: ordrar läggs sist i kön (som shift i AoE2). Sätts av inmatningen (main.ts). */
  queueHeld = false;
  /** En köad order har getts medan vänster tumme hölls: den ritar då ingen box och räknas inte som ett tryck när den lyfts. */
  queueUsed = false;
  /** Senaste trycket med vänster tumme: markerade det (då kan ett dubbeltryck följa) eller avmarkerade det? */
  private lastLeftTap: { x: number; y: number; at: number; deselected: boolean } | null = null;
  /** Boxen som ritas började med ett dubbeltryck: den tar bara villagers. */
  villagerBox = false;
  /** Senaste trycket som en villager-box kan följa på (bara om inget var markerat före det). */
  private boxTap: { x: number; y: number; upAt: number } | null = null;
  private hit = new THREE.Vector3();
  /**
   * Byggnadsmodellens höjd över marken (renderingen sätter den från de riktiga modellerna).
   * Används för att träffa byggnader på skärmen precis som enheter – även på taket.
   */
  structureTop: (kind: ProducerKind, age: Age) => number = (kind) => (kind === 'townCenter' ? 2.4 : 0.9 + (BUILDING_TYPES[kind].size ?? 2) * 0.35);
  private lastUnitTap: { kind: UnitKind; at: number; x: number; y: number } | null = null;

  constructor(
    private world: World,
    private readonly rig: CameraRig,
  ) {
    this.startWorld();
  }

  /** Inställningar som gäller från spelstart: auto-produktion i stadshusen och autospaning med första spejaren. */
  private startWorld(): void {
    for (const tc of this.world.townCenters(PLAYER)) {
      if (settings.tcAutoStart) this.issue({ type: 'setAuto', unitIds: [], owner: PLAYER, producerId: tc.id, on: true });
    }
    if (settings.autoScoutStart) {
      const scout = this.world.units.find((u) => u.owner === PLAYER && isScoutLine(u.kind));
      if (scout) this.issue({ type: 'autoScout', unitIds: [scout.id], on: true });
    }
  }

  // ---------- Autospaning ----------

  /** De markerade spejarna. */
  selectedScouts(): Unit[] {
    return this.selectedUnits().filter((u) => isScoutLine(u.kind));
  }

  /** Autospanar alla markerade spejare? */
  scoutsAutoScouting(): boolean {
    const s = this.selectedScouts();
    return s.length > 0 && s.every((u) => u.autoScout);
  }

  /** Slå på autospaning för markerade spejare, eller av om alla redan spanar. */
  toggleAutoScout(): void {
    const scouts = this.selectedScouts();
    if (scouts.length === 0) return;
    const on = !scouts.every((u) => u.autoScout);
    this.issue({ type: 'autoScout', unitIds: scouts.map((u) => u.id), on });
    notify(on ? 'Autospaning på' : 'Autospaning av');
    buzz(6);
  }

  setWorld(world: World): void {
    this.world = world;
    this.peekBuilding = null;
    this.buildingGroup = [];
    this.selection.clear();
    this.hover.clear();
    this.ghost = null;
    this.pings = [];
    this.armed = null;
    this.following = null;
    this.selectedBuilding = null;
    this.clearInspect();
    this.infoTopic = null;
    this.idleCursor = -1;
    this.hotkeys = [];
    this.startWorld();
  }

  // ---------- Information ----------

  /** Fienden (eller djuret) spelaren har tryckt på för att se dess värden. */
  private inspectId: number | null = null;
  /** Fiendebyggnaden spelaren har tryckt på (stadshus negativt id). */
  private inspectBuildingId: number | null = null;
  /** Öppet infoblad, null = stängt. */
  infoTopic: InfoTopic | null = null;

  /** Granskad enhet, så länge spelaren faktiskt ser den. Annars den fiende korshåret pekar på (inställning). */
  inspected(): Unit | undefined {
    if (this.inspectId !== null) {
      const u = this.known.unit(this.inspectId);
      if (u && u.hp > 0 && !u.carcass && this.world.canSeeUnit(PLAYER, u)) return u;
      this.inspectId = null;
    }
    if (this.crosshairMode && settings.infoAim && !this.ghost) {
      return this.enemyNearScreen(window.innerWidth / 2, window.innerHeight / 2, settings.aimAssist);
    }
    return undefined;
  }

  /** Id på enheten som ska ha granskningsring (bara den man har tryckt på). */
  inspectedId(): number | null {
    return this.inspectId;
  }

  inspectedBuilding(): Producer | undefined {
    const p = this.inspectBuildingId !== null ? this.known.structure(this.inspectBuildingId) : undefined;
    if (!p || p.owner === PLAYER) this.inspectBuildingId = null;
    return this.inspectBuildingId !== null ? p : undefined;
  }

  /** Fiende, vilt eller fiendebyggnad under punkten: visa dess värden. Ger ingen order. */
  private inspectAt(sx: number, sy: number, buildings = true): boolean {
    const radius = Math.max(30, settings.aimAssist);
    // Med en byggnad markerad är ett tryck vid ett djur fortfarande en samlingsplats.
    const wild = !this.rallyProducer();
    const u = this.unitNearScreen(sx, sy, radius, (x) => x.owner !== PLAYER && (wild || !isAnimal(x.kind)) && x.hp > 0 && !x.carcass && this.world.canSeeUnit(PLAYER, x));
    if (u) {
      this.inspectId = u.id;
      this.inspectBuildingId = null;
      this.lastTap = `granska ${UNIT_TYPES[u.kind].name.toLowerCase()}`;
      buzz(6);
      return true;
    }
    const t = buildings ? this.structureTileAt(sx, sy) : null;
    const b = t ? this.known.buildingAt(t.tx, t.tz) ?? this.known.townCenterAt(t.tx, t.tz) : undefined;
    if (!b || b.owner === PLAYER) return false;
    this.inspectId = null;
    this.inspectBuildingId = b.id;
    this.lastTap = 'granska byggnad';
    buzz(6);
    return true;
  }

  /** Sluta granska (tryck på tom mark, avmarkera eller ny order). */
  clearInspect(): void {
    this.inspectId = null;
    this.inspectBuildingId = null;
    if (this.infoTopic?.type === 'enemy') this.infoTopic = null;
  }

  /** Öppna infobladet. Samma sak igen stänger det. */
  showInfo(topic: InfoTopic, toggle = false): void {
    if (toggle && this.infoTopic && JSON.stringify(this.infoTopic) === JSON.stringify(topic)) this.infoTopic = null;
    else this.infoTopic = topic;
    buzz(6);
  }

  // ---------- Armén (knappen bredvid lediga villagers) ----------

  /** Alla egna soldater ute på kartan (inte villagers, djur eller dockor). */
  armyUnits(): Unit[] {
    return this.world.units.filter((u) => u.owner === PLAYER && isMilitary(u.kind) && u.garrisonedIn === null && u.hp > 0);
  }

  /** Markera hela armén. jump = kameran till den soldat som står närmast arméns mitt. Antal markerade. */
  selectArmy(jump: boolean): number {
    const army = this.armyUnits();
    if (army.length === 0) return 0;
    this.setSelection(army);
    if (jump) this.jumpToMiddle(army);
    return army.length;
  }

  /** Kameran till den enhet som står närmast gruppens mitt. */
  private jumpToMiddle(units: Unit[]): void {
    let cx = 0;
    let cz = 0;
    for (const u of units) {
      cx += u.x;
      cz += u.z;
    }
    cx /= units.length;
    cz /= units.length;
    const c = units.reduce((a, b) => (Math.hypot(a.x - cx, a.z - cz) <= Math.hypot(b.x - cx, b.z - cz) ? a : b));
    this.jumpTo(c.x, c.z);
  }

  // ---------- Snabbval (de grå knapparna 1, 2, 3 bredvid lediga villagers) ----------

  /** Enheternas id per snabbval (index 0 = knapp 1). */
  private hotkeys: number[][] = [];

  /** Snabbvalets enheter som lever, också de som är inne i en byggnad. */
  hotkeyUnits(slot: number): Unit[] {
    const out: Unit[] = [];
    for (const id of this.hotkeys[slot] ?? []) {
      const u = this.world.unitById(id);
      if (u && u.owner === PLAYER && u.hp > 0 && !u.carcass) out.push(u);
    }
    return out;
  }

  /** Spara de markerade enheterna på knappen (det som låg där ersätts). Svarar med enheterna. */
  bindHotkey(slot: number): Unit[] {
    const units = this.selectedUnits();
    if (units.length) this.hotkeys[slot] = units.map((u) => u.id);
    return units;
  }

  /** Markera snabbvalets enheter ute på kartan. jump = kameran dit. Antal markerade. */
  selectHotkey(slot: number, jump: boolean): number {
    const units = this.hotkeyUnits(slot).filter((u) => u.garrisonedIn === null);
    if (units.length === 0) return 0;
    this.setSelection(units);
    if (jump) this.jumpToMiddle(units);
    return units.length;
  }

  // ---------- Lediga villagers (som AoE2:s knapp för lediga villagers) ----------

  /** Egna villagers utan något att göra (inte inne i en byggnad), i id-ordning så att knappen cyklar stabilt. */
  idleVillagers(): Unit[] {
    return this.world.units.filter(
      (u) => u.owner === PLAYER && u.kind === 'villager' && u.order.type === 'idle' && !u.dropFirst && u.queue.length === 0 && u.garrisonedIn === null && u.hp > 0,
    );
  }

  /** Senast valda lediga villager, så att nästa tryck tar nästa. */
  private idleCursor = -1;

  /** Markera nästa lediga villager och flytta kameran dit. False = inga lediga. */
  nextIdleVillager(): boolean {
    const idle = this.idleVillagers();
    if (idle.length === 0) return false;
    const next = idle.find((u) => u.id > this.idleCursor) ?? idle[0];
    this.idleCursor = next.id;
    this.setSelection([next]);
    this.jumpTo(next.x, next.z);
    return true;
  }

  /** Markera alla lediga villagers (kameran till den första). Antal markerade. */
  selectAllIdleVillagers(): number {
    const idle = this.idleVillagers();
    if (idle.length === 0) return 0;
    this.setSelection(idle);
    this.jumpTo(idle[0].x, idle[0].z);
    return idle.length;
  }

  private jumpTo(x: number, z: number): void {
    this.stopFollow();
    this.rig.stopGlide();
    this.rig.lookAt(x, z);
  }

  private get crosshairMode(): boolean {
    return crosshairScheme();
  }

  /** Korshårsläget med inställningen på: enheter och byggnader markeras bara med korshåret, aldrig med ett tryck på dem. */
  private get onlyCrosshairSelect(): boolean {
    return this.crosshairMode && settings.crosshairOnlySelect;
  }

  // ---------- Markering ----------

  selectedUnits(): Unit[] {
    const out: Unit[] = [];
    for (const id of this.selection) {
      const u = this.world.unitById(id);
      if (u && u.garrisonedIn === null && !u.carcass) out.push(u);
    }
    return out;
  }

  /** Egna enheter vars skärmposition ligger i rektangeln (med soldatprioritet, eller bara villagers efter ett dubbeltryck; får bara om inget annat). */
  unitsInRect(r: Rect): Unit[] {
    let inside = this.world.units.filter((u) => {
      if (u.owner !== PLAYER || u.garrisonedIn !== null || u.carcass) return false;
      const s = this.screenPos(u);
      return inRect(r, s.x, s.y);
    });
    if (inside.some((u) => !isAnimal(u.kind))) inside = inside.filter((u) => !isAnimal(u.kind));
    if (this.villagerBox) return inside.filter((u) => u.kind === 'villager');
    if (settings.boxSoldierPriority && inside.some((u) => isMilitary(u.kind))) {
      return inside.filter((u) => isMilitary(u.kind));
    }
    return inside;
  }

  /** Varje bildruta: boxen som ritas (null = ingen). */
  setHover(r: Rect | null): void {
    this.hover.clear();
    if (!r) this.villagerBox = false;
    if (r) for (const u of this.unitsInRect(r)) this.hover.add(u.id);
  }

  /**
   * Dubbeltryck + box = bara villagers (ägarens önskan), bara när inget är markerat – då ger trycken ingen order
   * och en order följd av en vanlig box blir aldrig en villager-box av misstag.
   * Anropas före varje snabbt tryck där en box kan börja.
   */
  noteBoxTap(x: number, y: number, downAt: number, upAt: number): void {
    const empty = this.selection.size === 0 && !this.structure() && !this.ghost;
    // Andra trycket i ett dubbeltryck räknas även om det första råkade markera något.
    const ok = settings.doubleTapVillagerBox && (empty || this.followsTap(x, y, downAt));
    this.boxTap = ok ? { x, y, upAt } : null;
  }

  /** Sattes fingret ner strax efter ett tryck på samma ställe (som ett dubbeltryck)? */
  private followsTap(x: number, y: number, downAt: number): boolean {
    const t = this.boxTap;
    return !!t && downAt - t.upAt <= settings.doubleTapTime * 1000 && Math.hypot(x - t.x, y - t.y) <= DOUBLE_TAP_BOX_PX;
  }

  /** En box börjar dras från (x, y). Kom den direkt efter ett tryck (utan markering) tar den bara villagers. */
  beginBox(x: number, y: number, downAt: number): void {
    this.villagerBox = this.followsTap(x, y, downAt);
    if (this.villagerBox) buzz([8, 30, 8]);
    this.boxTap = null;
    this.lastUnitTap = null;
  }

  /** En box som inte träffar några egna enheter ändrar inte markeringen. */
  selectRect(r: Rect): void {
    const units = this.unitsInRect(r);
    if (units.length > 0) this.setSelection(units);
  }

  /** Alla egna enheter av en sort som syns på skärmen. */
  selectAllVisible(kind: UnitKind, accept?: (u: Unit) => boolean): void {
    const units = this.world.units.filter((u) => {
      if (u.owner !== PLAYER || u.kind !== kind || u.garrisonedIn !== null || u.carcass) return false;
      if (accept && !accept(u)) return false;
      const s = this.screenPos(u);
      return s.x >= 0 && s.y >= 0 && s.x <= window.innerWidth && s.y <= window.innerHeight;
    });
    if (units.length) this.setSelection(units);
  }

  /** Står villagern still utan något i kön (som idle-knappen räknar)? */
  private isIdleVillager(u: Unit): boolean {
    return u.kind === 'villager' && u.order.type === 'idle' && !u.dropFirst && u.queue.length === 0 && u.garrisonedIn === null && u.hp > 0;
  }

  /**
   * Dubbeltryck på en egen enhet. Villagers (ägarens önskan): på en ledig villager markeras alla lediga
   * villagers i bild; på en som arbetar händer inget mer – bara den är markerad. Andra enheter: alla av sorten i bild.
   */
  private doubleTapSelect(own: Unit, prefix: string): void {
    this.lastUnitTap = null;
    if (own.kind === 'villager') {
      if (this.isIdleVillager(own)) {
        this.selectAllVisible('villager', (u) => this.isIdleVillager(u));
        this.lastTap = `${prefix}dubbeltryck → lediga villagers i bild (${this.selection.size})`;
      } else {
        this.setSelection([own]);
        this.lastTap = `${prefix}dubbeltryck på arbetande villager → bara den`;
      }
      return;
    }
    this.selectAllVisible(own.kind);
    this.lastTap = `${prefix}dubbeltryck → alla av typen i bild (${this.selection.size})`;
  }

  private setSelection(units: Unit[]): void {
    this.selection.clear();
    for (const u of units) this.selection.add(u.id);
    this.ghost = null;
    this.armed = null;
    this.selectedBuilding = null;
    this.peekBuilding = null;
    this.newSelectionInfo();
    buzz(6);
    // Den sort det finns flest av svarar.
    const count = new Map<UnitKind, number>();
    for (const u of units) count.set(u.kind, (count.get(u.kind) ?? 0) + 1);
    const most = [...count].sort((a, b) => b[1] - a[1])[0];
    if (most) cue(readySound(most[0]), CueRank.Select);
  }

  /** Ny markering: fienden släpps, och ett öppet blad följer med till det nya som är markerat. */
  private newSelectionInfo(): void {
    this.clearInspect();
    if (this.infoTopic) this.infoTopic = { type: 'selection' };
  }

  deselect(): void {
    if (this.selection.size > 0 || this.structure() || this.ghost) cue('close', CueRank.Menu);
    this.clearInspect();
    this.infoTopic = null;
    this.selection.clear();
    this.ghost = null;
    this.armed = null;
    this.selectedBuilding = null;
    this.peekBuilding = null;
  }

  /**
   * Snabbt tryck med vänster tumme (ägarens önskan): avmarkerar, höger tumme ger ordrar. Stänger spökbyggnaden,
   * en väpnad order eller stadshuspanelen först. False = inget att avmarkera: trycket gäller som vanligt (markera).
   */
  leftTap(x: number, y: number, now: number): boolean {
    if (!settings.leftTapDeselect) return false;
    const last = this.lastLeftTap;
    const again = !!last && now - last.at <= settings.doubleTapTime * 1000 && Math.hypot(x - last.x, y - last.y) < 60;
    // Andra trycket i ett dubbeltryck: på en enhet = alla av sorten. Efter en avmarkering händer inget mer.
    if (again) {
      this.lastLeftTap = null;
      return last!.deselected;
    }
    const any = this.ghost || this.armed || this.selection.size > 0 || this.structure() || this.inspectId !== null || this.inspectBuildingId !== null || this.infoTopic;
    this.lastLeftTap = { x, y, at: now, deselected: !!any };
    if (!any) return false;
    if (this.ghost) this.cancelGhost();
    else if (this.armed) this.armed = null;
    else this.closePanel();
    this.lastUnitTap = null;
    this.lastTap = 'vänster tumme → avmarkera';
    buzz(8);
    return true;
  }

  /** ⊘ i byggnadsfältet: stänger stadshuspanelen (enheterna är kvar markerade) eller avmarkerar. */
  closePanel(): void {
    if (this.peekBuilding !== null) this.peekBuilding = null;
    else this.deselect();
  }

  // ---------- Byggnader ----------

  /** Markerar en byggnad eller ett stadshus (id som för producenter: stadshus negativt). */
  private selectBuilding(id: number): void {
    this.selection.clear();
    this.ghost = null;
    this.armed = null;
    this.selectedBuilding = id;
    this.peekBuilding = null;
    this.buildingGroup = [];
    this.newSelectionInfo();
    buzz(6);
    const p = this.world.producerById(id);
    if (p) cue(p.done ? buildingSound(p.kind) : 'crew', CueRank.Select);
  }

  /** Markerar flera byggnader av samma sort på en gång (den första visas i panelen). */
  private selectBuildings(ids: number[]): void {
    this.selectBuilding(ids[0]);
    if (ids.length > 1) this.buildingGroup = ids.slice();
  }

  /** Är en hel grupp markerad just nu? */
  groupSelected(): boolean {
    return this.peekBuilding === null && this.selectedBuilding !== null && this.buildingGroup.length > 1 && this.buildingGroup.includes(this.selectedBuilding);
  }

  /**
   * Alla markerade byggnader och stadshus, som producenter: hela gruppen när alla av en sort är
   * markerade, annars den som visas. Träning, samlingsplats och auto gäller dem alla.
   */
  selectedProducers(): Producer[] {
    if (!this.groupSelected()) {
      const p = this.structure();
      return p ? [p] : [];
    }
    return this.buildingGroup.map((id) => this.world.producerById(id)).filter((p): p is Producer => !!p);
  }

  /** Id:n som ska ritas markerade (ram på marken, samlingslinjer). */
  shownStructureIds(): number[] {
    if (this.groupSelected()) return this.selectedProducers().map((p) => p.id);
    const id = this.shownStructureId();
    return id === null ? [] : [id];
  }

  /** Den markerade byggnaden (inte stadshuset). */
  building(): Building | undefined {
    return this.selectedBuilding === null || this.selectedBuilding < 0 ? undefined : this.world.buildingById(this.selectedBuilding);
  }

  /** Den markerade byggnaden eller stadshuset, som producent (byggnader som inte producerar ger också svar). */
  structure(): Producer | undefined {
    const id = this.peekBuilding ?? this.selectedBuilding;
    return id === null ? undefined : this.world.producerById(id);
  }

  /** Producenten vars panel visas (TC-kortets panel eller markerad byggnad). */
  shownStructureId(): number | null {
    return this.peekBuilding ?? this.selectedBuilding;
  }

  // ---------- TC-kortet ----------

  /**
   * Tryck på ett kort för en sorts byggnad (TC-kortet eller ett genvägskort), ägarens önskan:
   * första trycket markerar **alla** av sorten (så att t.ex. tre skyttebanor tränar tre bågskyttar på
   * ett tryck), sedan går varje tryck till nästa enskilda byggnad (för att t.ex. sätta olika
   * samlingsplatser), och efter den sista markeras alla igen. Finns bara en: tryck igen = avmarkera.
   * Enheter som var markerade avmarkeras (som när man markerar en byggnad på kartan).
   */
  private cycleGroup(ids: number[]): void {
    if (!ids.length) return;
    if (this.groupSelected() && ids.includes(this.selectedBuilding!)) {
      this.selectBuilding(ids[0]);
      return;
    }
    const at = ids.indexOf(this.shownStructureId() ?? NaN);
    if (at < 0) this.selectBuildings(ids);
    else if (ids.length === 1) this.closePanel();
    else if (at === ids.length - 1) this.selectBuildings(ids);
    else this.selectBuilding(ids[at + 1]);
  }

  /** Tryck på TC-kortet (ett kort för alla stadshus). */
  openTownCenters(): void {
    this.cycleGroup(this.world.townCenters(PLAYER).map((t) => t.id));
  }

  /** Dubbeltryck på TC-kortet: kameran till stadshuset som visas (det första om alla är markerade). */
  lookAtTownCenter(): void {
    const tcs = this.world.townCenters(PLAYER);
    if (!tcs.length) return;
    const tc = tcs.find((t) => t.id === this.shownStructureId()) ?? tcs[0];
    this.stopFollow();
    this.rig.stopGlide();
    this.rig.lookAt(midX(tc), midZ(tc) + settings.tcCameraOffset);
    buzz(8);
  }

  // ---------- Genvägskorten för produktionsbyggnader ----------

  /** Egna färdiga byggnader av en sort, i den ordning de byggdes. */
  ownBuildings(kind: BuildingKind): Building[] {
    return this.world.buildings.filter((b) => b.owner === PLAYER && b.kind === kind && b.progress >= 1);
  }

  /** Tryck på ett genvägskort: alla av sorten, sedan en i taget (se cycleGroup). */
  openBuildingKind(kind: BuildingKind): void {
    this.cycleGroup(this.ownBuildings(kind).map((b) => b.id));
  }

  /** Dubbeltryck på ett genvägskort: kameran till den visade byggnaden av sorten (markeras om ingen visas). */
  lookAtBuildingKind(kind: BuildingKind): void {
    const list = this.ownBuildings(kind);
    if (!list.length) return;
    let b = list.find((x) => x.id === this.shownStructureId());
    if (!b) {
      b = list[0];
      this.selectBuildings(list.map((x) => x.id));
    }
    this.stopFollow();
    this.rig.stopGlide();
    this.rig.lookAt(midX(b), midZ(b) + settings.tcCameraOffset);
    buzz(8);
  }

  /** Auto-produktion av/på för de markerade stadshusen (alla får samma läge som det som visas). */
  toggleAuto(): void {
    const p = this.structure();
    if (!p || p.kind !== 'townCenter') return;
    const on = !this.world.queueOf(p.id).auto;
    for (const tc of this.selectedProducers()) {
      if (tc.kind === 'townCenter') this.issue({ type: 'setAuto', unitIds: [], owner: PLAYER, producerId: tc.id, on });
    }
    buzz(6);
  }

  /** Smart auto-samlingsplats för de markerade stadshusen (null = ingen, och tar bort en manuell). */
  setAutoRally(resource: ResourceKind | null): void {
    for (const p of this.selectedProducers()) {
      if (p.kind === 'townCenter') this.issue({ type: 'setAutoRally', unitIds: [], owner: PLAYER, producerId: p.id, resource });
    }
    buzz(6);
  }

  // ---------- Produktion ----------

  /**
   * Träna: en enhet i **varje** markerad byggnad som tränar den (tre skyttebanor markerade = tre
   * bågskyttar på ett tryck). Räcker resurserna inte till alla tränas så många som går.
   */
  train(unit: UnitKind): void {
    const ps = this.selectedProducers().filter((p) => p.done && TRAINS[p.kind]?.includes(unit));
    if (!ps.length) return;
    const lock = this.world.unitLock(PLAYER, unit);
    if (lock) {
      notify(`${UNIT_TYPES[unit].name}: ${lock.toLowerCase()}`);
      refuse();
      return;
    }
    let n = 0;
    for (const p of ps) {
      if (!canAfford(this.stock(), UNIT_TYPES[unit].cost)) break;
      this.issue({ type: 'train', unitIds: [], owner: PLAYER, producerId: p.id, unit });
      n++;
    }
    if (!n) refuse();
  }

  research(tech: TechId): void {
    const p = this.structure();
    if (!p) return;
    const lock = this.world.techLock(PLAYER, tech);
    if (lock) {
      notify(`${TECHS[tech].name}: ${lock.toLowerCase()}`);
      refuse();
      return;
    }
    if (!canAfford(this.stock(), this.world.techCost(PLAYER, tech))) {
      refuse();
      return;
    }
    this.issue({ type: 'research', unitIds: [], owner: PLAYER, producerId: p.id, tech });
  }

  cancelQueue(index: number): void {
    const p = this.structure();
    if (p) this.issue({ type: 'cancelQueue', unitIds: [], owner: PLAYER, producerId: p.id, index });
  }

  trade(resource: Tradeable, action: 'buy' | 'sell'): void {
    const stock = this.stock();
    if (action === 'buy' ? stock.gold < marketBuyPrice(this.world.marketPrices[resource]) : stock[resource] < TRADE_AMOUNT) {
      refuse();
      return;
    }
    this.issue({ type: 'trade', unitIds: [], owner: PLAYER, resource, action });
  }

  /** Spelarens befolkning: använd / tak, och hur många av dem som är villagers (också de i skydd). */
  pop(): { used: number; cap: number; villagers: number } {
    let villagers = 0;
    for (const u of this.world.units) if (u.owner === PLAYER && u.kind === 'villager') villagers++;
    return { used: this.world.popUsed(PLAYER), cap: this.world.popCap(PLAYER), villagers };
  }

  /** Det spelaren vet om kartan (krigsdimman): allt man trycker på läses härifrån. */
  private get known(): Memory {
    return this.world.memory[PLAYER];
  }

  world_(): World {
    return this.world;
  }

  /** River den markerade byggnaden (ofärdig = avbryts med pengarna tillbaka). */
  deleteSelectedBuilding(): void {
    const b = this.building();
    if (!b) return;
    this.issue({ type: 'deleteBuilding', unitIds: [], buildingId: b.id });
    this.selectedBuilding = null;
    buzz([15, 30, 15]);
  }

  // ---------- Hållning ----------

  /** Gemensam hållning för markerade stridande enheter, eller null om de har olika. */
  stance(): Stance | null {
    const fighters = this.selectedUnits().filter((u) => UNIT_TYPES[u.kind].aggro > 0);
    if (fighters.length === 0) return null;
    const first = fighters[0].stance;
    return fighters.every((u) => u.stance === first) ? first : null;
  }

  setStance(stance: Stance): void {
    const ids = this.selectedIds();
    if (ids.length) this.issue({ type: 'setStance', unitIds: ids, stance });
  }

  // ---------- Följ-läge ----------

  toggleFollow(): void {
    if (this.following) {
      this.following = null;
      return;
    }
    const ids = this.selectedIds();
    this.following = ids.length ? ids : null;
    buzz(6);
  }

  stopFollow(): void {
    this.following = null;
  }

  /** Mittpunkten av de följda enheterna som lever och syns, eller null (och följet slutar). */
  followTarget(): { x: number; z: number } | null {
    if (!this.following) return null;
    let x = 0;
    let z = 0;
    let n = 0;
    for (const id of this.following) {
      const u = this.world.unitById(id);
      if (!u || u.hp <= 0 || u.garrisonedIn !== null) continue;
      x += u.px + (u.x - u.px) * 0.5;
      z += u.pz + (u.z - u.pz) * 0.5;
      n++;
    }
    if (n === 0) {
      this.following = null;
      return null;
    }
    return { x: x / n, z: z / n };
  }

  arm(order: 'retreat' | 'attackMove'): void {
    this.armed = this.armed === order ? null : order;
  }

  // ---------- Läge och kontext ----------

  actionMode(): ActionMode {
    if (this.ghost) return 'ghost';
    if (this.peekBuilding !== null && this.structure()) return 'building';
    const units = this.selectedUnits();
    if (units.length === 0) return this.structure() ? 'building' : 'none';
    if (units.every((u) => isAnimal(u.kind))) return 'herd';
    return units.some((u) => u.kind === 'villager') && !units.some((u) => isMilitary(u.kind)) ? 'villager' : 'soldier';
  }

  selectionSummary(): string {
    const units = this.selectedUnits();
    if (units.length === 0 || this.peekBuilding !== null) return this.structureSummary();
    const parts: string[] = [];
    for (const kind of Object.keys(UNIT_TYPES) as UnitKind[]) {
      if (!isMilitary(kind)) continue;
      const n = units.filter((u) => u.kind === kind).length;
      if (!n) continue;
      // Munkar som bär reliker: "2 munkar (🏺 1)".
      const carrying = kind === 'monk' ? units.filter((u) => u.kind === 'monk' && this.world.carriedBy(u)).length : 0;
      parts.push(`${n} ${n === 1 ? UNIT_TYPES[kind].name.toLowerCase() : UNIT_TYPES[kind].plural}${carrying ? ` (${RELIC_ICON} ${carrying})` : ''}`);
    }
    const v = units.filter((u) => u.kind === 'villager').length;
    if (v) {
      // Vad villagers gör: t.ex. "5 villagers – 🪵 2 · 🍖 2 · 🪙 1".
      const jobs = new Map<string, number>();
      for (const u of units) {
        if (u.kind !== 'villager') continue;
        if (u.dropFirst) jobs.set('📥', (jobs.get('📥') ?? 0) + 1);
        else if (u.order.type === 'shelter') jobs.set('🛖', (jobs.get('🛖') ?? 0) + 1);
        else if (u.order.type === 'farm' || u.order.type === 'hunt') jobs.set(RESOURCES.food.icon, (jobs.get(RESOURCES.food.icon) ?? 0) + 1);
        else if (u.order.type === 'gather') {
          const n = this.world.nodes[u.order.nodeId];
          if (n) jobs.set(RESOURCES[n.resource].icon, (jobs.get(RESOURCES[n.resource].icon) ?? 0) + 1);
        }
      }
      const what = [...jobs].map(([icon, c]) => `${icon} ${c}`).join(' · ');
      parts.push(`${v} villager${v === 1 ? '' : 's'}${what ? ` – ${what}` : ''}`);
    }
    const sheep = units.filter((u) => isAnimal(u.kind)).length;
    if (sheep) parts.push(`${UNIT_TYPES.sheep.icon} ${sheep} får${parts.length ? '' : ' – för hem dem till stadshuset, slakta med en villager'}`);
    return parts.join(' · ');
  }

  /** Markerad port: lås den (ingen går igenom) eller öppna den igen (som i AoE2). */
  toggleGateLock(): void {
    const b = this.building();
    if (!b || !BUILDING_TYPES[b.kind].gate) return;
    this.issue({ type: 'lockGate', unitIds: [], buildingId: b.id, locked: !b.locked });
    buzz(8);
  }

  /** Text för markerad byggnad: namn, bygge eller vad som tränas. */
  private structureSummary(): string {
    const p = this.structure();
    if (!p) return '';
    const { icon } = structureLabel(p.kind);
    const name = this.world.structureName(PLAYER, p.kind);
    if (this.groupSelected()) {
      // Alla av sorten markerade: hur många, hur mycket som står i kö och vad nästa tryck gör.
      const ps = this.selectedProducers();
      const queued = ps.reduce((n, q) => n + this.world.queueOf(q.id).queue.length, 0);
      const pop = this.pop();
      const housed = queued > 0 && pop.used >= pop.cap ? ` · 👥 fullt (${pop.used}/${pop.cap}), bygg hus` : '';
      return `${icon} ${name} ×${ps.length} – ${queued ? `${queued} i kö` : 'alla markerade'}${housed}${this.aimText() || ' · tryck på kortet igen för en i taget'}`;
    }
    const b = this.building();
    if (b && b.clearing) return `${icon} ${name} – väntar tills platsen är fri`;
    if (b && b.progress < 1) return `${icon} ${name} – ${b.kind === 'farm' && b.food! < (b.foodMax ?? FARM_FOOD) ? 'sås om' : 'byggs'} ${Math.floor(b.progress * 100)} %`;
    if (b && BUILDING_TYPES[b.kind].gate) {
      return `${icon} ${name} – ${b.locked ? '🔒 låst: ingen går igenom' : 'öppen för dina enheter, stängd för fiender'}`;
    }
    if (b && b.kind === 'farm') {
      const farmer = this.world.farmerOf(b);
      return `${icon} ${name} – ${RESOURCES.food.icon} ${Math.ceil(b.food ?? 0)}/${b.foodMax ?? FARM_FOOD} · ${farmer ? 'odlas' : 'ledig, tryck med en villager markerad'}`;
    }
    const st = this.world.queueOf(p.id);
    const first = st.queue[0];
    // Stadshuset: auto-läge och vart nya villagers går. Klostret: relikerna och guldet de ger.
    const relics = p.kind === 'monastery' ? this.world.relics.filter((r) => r.monastery === p.id).length : 0;
    const aim = this.aimText();
    const tcInfo =
      p.kind === 'monastery'
        ? ` · ${RELIC_ICON} ${relics}${relics ? ` (+${(relics * this.world.relicTuning.goldPerSecond).toLocaleString('sv-SE')} ${RESOURCES.gold.icon}/s)` : ''}`
        : p.kind !== 'townCenter'
          ? aim
          : aim + (st.auto ? ' · 🔁 auto' : '') + (st.rally ? ' · → 🚩' : st.autoRally ? ` · → ${RESOURCES[st.autoRally].icon}` : '');
    if (!first) {
      if (p.kind === 'townCenter' && st.auto) {
        const pop = this.pop();
        const why = pop.used >= pop.cap ? `👥 fullt (${pop.used}/${pop.cap}), bygg hus` : 'väntar på mat';
        return `${icon} ${name} – ${why}${tcInfo}`;
      }
      const hint = this.peekBuilding !== null || p.kind === 'monastery' || aim ? '' : TRAINS[p.kind] ? ' – tryck på marken för samlingsplats' : '';
      return `${icon} ${name}${hint}${tcInfo}`;
    }
    const kind = first.unit ? this.world.trainKind(PLAYER, first.unit) : null;
    const what = kind ? UNIT_TYPES[kind].name : TECHS[first.tech!].name;
    const time = kind ? UNIT_TYPES[kind].trainTime : TECHS[first.tech!].time;
    const pop = this.pop();
    const housed = first.unit && pop.used >= pop.cap;
    const more = st.queue.length > 1 ? ` · ${st.queue.length - 1} till i kö` : '';
    return housed
      ? `${icon} ${name} – 👥 fullt (${pop.used}/${pop.cap}), bygg hus${more}${tcInfo}`
      : `${icon} ${name} – ${what} ${Math.floor((st.progress / time) * 100)} %${more}${tcInfo}`;
  }


  /** Vad kontextknappen skulle göra just nu, med korshåret som mål. */
  resolveContext(): ContextInfo | null {
    if (this.ghost) {
      return { kind: 'place', icon: '🔨', label: BUILDING_TYPES[this.ghost.kind].name, disabled: !this.ghost.valid };
    }
    if (!this.crosshairMode) return null; // direkt-läget: order ges genom att trycka på kartan
    const units = this.selectedUnits();
    if (units.length === 0) {
      // Markerat stadshus, torn eller borg med ett mål under korshåret: skjut på det.
      const aim = this.aimContext(window.innerWidth / 2, window.innerHeight / 2);
      if (aim) return aim;
      // Markerad produktionsbyggnad: samlingsplatsen sätts precis som en Gå-order.
      return this.rallyProducer() ? { kind: 'rally', icon: '🚩', label: 'Samling' } : null;
    }
    if (this.armed === 'retreat') return { kind: 'move', icon: '🏃', label: 'Reträtt' };
    if (this.armed === 'attackMove') return { kind: 'attackMove', icon: '🗡️', label: 'Anfall-gå' };
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;

    const enemy = this.enemyNearScreen(cx, cy, settings.aimAssist);
    if (enemy) return this.attackContext(enemy, units);
    const heal = this.healContext(cx, cy, settings.aimAssist, units) ?? this.ramContext(cx, cy, settings.aimAssist, units);
    if (heal) return heal;
    const hunt = this.huntContext(cx, cy, settings.aimAssist, units);
    if (hunt) return hunt;
    const relicCtx = this.relicContext(cx, cy, settings.aimAssist, units);
    if (relicCtx) return relicCtx;

    this.rig.crosshairGroundPoint(this.hit);
    const hasVill = units.some((u) => u.kind === 'villager');
    const groundWork = hasVill ? this.ownWorkBuildingAt(this.hit.x, this.hit.z) : undefined;
    const ct = this.structureTileAt(cx, cy) ?? { tx: Math.floor(this.hit.x), tz: Math.floor(this.hit.z) };
    const topB = this.known.buildingAt(ct.tx, ct.tz);
    const deliver = this.deliverContext(topB, units);
    if (deliver) return deliver;
    const structure = groundWork ? null : this.structureContext(ct, units);
    if (structure) return structure;
    const b = groundWork ?? topB;
    if (b && b.owner === PLAYER && b.progress < 1 && hasVill) {
      return { kind: 'build', icon: '🔨', label: 'Bygg', buildingId: b.id };
    }
    if (b && b.owner === PLAYER && b.kind === 'farm' && hasVill) {
      return { kind: 'farm', icon: '🌾', label: 'Odla', buildingId: b.id };
    }
    if (units.some((u) => u.kind === 'villager')) {
      const n = this.nodeNearScreen(cx, cy, settings.aimAssist);
      if (n) return { kind: 'gather', ...GATHER_LABEL[n.kind], nodeId: n.id };
    }
    if (this.groundOrder(this.hit.x, this.hit.z) === 'attackMove') {
      return { kind: 'attackMove', icon: '🗡️', label: 'Anfall-gå' };
    }
    return { kind: 'move', icon: '🥾', label: 'Gå' };
  }

  /** Kontextknappen / snabbt tryck på joystickytan. */
  executeContext(): void {
    // Inga enheter markerade och en fiende under korshåret: trycket granskar den (det finns inget som kan anfalla).
    const aiming = this.crosshairMode && !!this.aimContext(window.innerWidth / 2, window.innerHeight / 2);
    if (!this.ghost && !aiming && this.crosshairMode && this.selection.size === 0 && this.inspectAt(window.innerWidth / 2, window.innerHeight / 2, !this.rallyProducer())) return;
    const ctx = this.resolveContext();
    if (ctx?.why) {
      notify(ctx.why);
      refuse();
    }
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

  /**
   * Korshårsläget, vänster tumme (box-ytan) med "som joysticken": order när något är markerat
   * (precis som höger tumme), annars markera under korshåret. Andra trycket i ett dubbeltryck på
   * en egen enhet under korshåret markerar fortfarande alla av sorten.
   */
  padTapSmart(now = performance.now()): void {
    if (this.aimContext(window.innerWidth / 2, window.innerHeight / 2)) {
      this.executeContext();
      return;
    }
    if (!this.ghost && this.rallyProducer()) {
      // Markerad produktionsbyggnad: egen enhet/byggnad under korshåret markeras, annars samlingsplats dit.
      const cx = window.innerWidth / 2;
      const cy = window.innerHeight / 2;
      const own = this.unitNearScreen(cx, cy, Math.max(30, settings.aimAssist), (x) => x.owner === PLAYER && !x.carcass && !isAnimal(x.kind));
      const t = this.structureTileAt(cx, cy);
      const b = t ? this.known.buildingAt(t.tx, t.tz) ?? this.known.townCenterAt(t.tx, t.tz) : undefined;
      // Åkrar räknas inte: samlingsplats på en åker = nya villagers odlar där.
      if (own || (b && b.owner === PLAYER && b.kind !== 'farm')) this.selectAtCrosshair(now);
      else this.executeContext();
      return;
    }
    if (this.ghost || this.selection.size === 0) {
      if (this.ghost) this.executeContext();
      else this.selectAtCrosshair(now);
      return;
    }
    const last = this.lastUnitTap;
    if (last && now - last.at <= settings.doubleTapTime * 1000) {
      const u = this.unitNearScreen(window.innerWidth / 2, window.innerHeight / 2, Math.max(30, settings.aimAssist), (x) => x.owner === PLAYER && !x.carcass);
      if (u && u.kind === last.kind) {
        this.selectAtCrosshair(now);
        return;
      }
    }
    this.lastUnitTap = null;
    this.executeContext();
    this.lastTap = 'box-ytan: order';
  }

  /**
   * Korshårsläget, tryck på box-ytan: markerar egen enhet eller byggnad under korshåret.
   * Dubbeltryck på samma sort = alla av sorten på skärmen. Inget där = avmarkera.
   */
  selectAtCrosshair(now = performance.now()): void {
    if (this.ghost) return;
    const sx = window.innerWidth / 2;
    const sy = window.innerHeight / 2;
    if (this.tapSelectUnit(sx, sy, this.unitTapRadius(sx, sy, Math.max(30, settings.aimAssist)), now, false, 'box-ytan: ')) return;
    this.lastUnitTap = null;
    // Byggnader under korshåret träffas på hela modellen (tak och väggar), precis som enheter.
    const t = this.structureTileAt(sx, sy);
    const tx = t?.tx ?? -1;
    const tz = t?.tz ?? -1;
    const b = this.known.buildingAt(tx, tz);
    if (b && b.owner === PLAYER) {
      this.selectBuilding(b.id);
      this.lastTap = `box-ytan: markera ${BUILDING_TYPES[b.kind].name.toLowerCase()}`;
      return;
    }
    const tc = this.known.townCenterAt(tx, tz);
    if (tc && tc.owner === PLAYER) {
      this.selectBuilding(tc.id);
      this.lastTap = 'box-ytan: markera stadshus';
      return;
    }
    this.deselect();
    if (this.inspectAt(sx, sy)) return;
    this.lastTap = 'box-ytan: inget under korshåret → avmarkera';
  }

  /**
   * Korshårsläget: snabbt tryck med en tumme (box-ytan eller joystickytan) rakt på en egen enhet markerar den,
   * dubbeltryck markerar alla av sorten på skärmen. Returnerar false om ingen egen enhet fanns under tummen.
   */
  selectUnderThumb(sx: number, sy: number, now = performance.now()): boolean {
    if (this.ghost || !settings.thumbTapSelect) return false;
    // Markerad produktionsbyggnad: tummens tryck sätter samlingsplatsen vid korshåret. Det som råkar
    // ligga under tummen (stadshuset, ett får) ska inte stjäla trycket.
    if (this.crosshairMode && (this.rallyProducer() || this.aimContext(window.innerWidth / 2, window.innerHeight / 2))) return false;
    // Enheter och byggnader markeras bara med korshåret (ägarens önskan): tummen markerar inget.
    if (this.onlyCrosshairSelect) return false;
    if (this.tapSelectUnit(sx, sy, this.unitTapRadius(sx, sy, 30), now, true, 'tumme: ')) return true;
    return this.tapSelectBuilding(sx, sy, 'tumme: ');
  }

  /**
   * Markera en egen byggnad eller ett stadshus under skärmpunkten (som direkta tryck).
   * Undantag: med villagers markerade gäller tryck på ofärdiga byggen och åkrar villagerna, och från
   * en markerad byggnad är en åker en samlingsplats.
   */
  private tapSelectBuilding(sx: number, sy: number, prefix: string): boolean {
    const units = this.selectedUnits();
    const vill = units.some((u) => u.kind === 'villager');
    if (vill) {
      const g = this.rig.screenToGround(sx, sy, new THREE.Vector3());
      if (g && this.ownWorkBuildingAt(g.x, g.z)) return false;
    }
    const t = this.structureTileAt(sx, sy);
    if (!t) return false;
    const { tx, tz } = t;
    const b = this.known.buildingAt(tx, tz);
    if (b && b.owner === PLAYER) {
      if (b.kind === 'farm' && (units.length > 0 || this.rallyProducer())) return false;
      if ((b.progress < 1 || this.world.damaged(b.id)) && vill) return false;
      this.selectBuilding(b.id);
      this.lastTap = `${prefix}markera ${BUILDING_TYPES[b.kind].name.toLowerCase()}`;
      return true;
    }
    const tc = this.known.townCenterAt(tx, tz);
    if (tc && tc.owner === PLAYER) {
      if (vill && this.world.damaged(tc.id)) return false;
      this.selectBuilding(tc.id);
      this.lastTap = `${prefix}markera stadshus`;
      return true;
    }
    return false;
  }

  /** Markera en egen enhet nära skärmpunkten (dubbeltryck = alla av sorten i bild). */
  private tapSelectUnit(sx: number, sy: number, radius: number, now: number, samePlace: boolean, prefix: string): boolean {
    const own = this.unitNearScreen(sx, sy, radius, (u) => u.owner === PLAYER && !u.carcass);
    if (!own) return false;
    this.peekBuilding = null;
    const last = this.lastUnitTap;
    const isDouble =
      last && last.kind === own.kind && now - last.at <= settings.doubleTapTime * 1000 && (!samePlace || Math.hypot(sx - last.x, sy - last.y) < 60);
    if (isDouble) {
      this.doubleTapSelect(own, prefix);
    } else {
      this.setSelection([own]);
      this.lastUnitTap = { kind: own.kind, at: now, x: sx, y: sy };
      this.lastTap = `${prefix}markera ${UNIT_TYPES[own.kind].name.toLowerCase()}`;
    }
    return true;
  }

  /** Direkt tryck på kartan (ovanför tumzonerna). */
  directTap(sx: number, sy: number, now = performance.now()): void {
    this.lastTap = 'inget';
    if (this.crosshairMode && !settings.directTaps) return;
    // Ett tryck på kartan stänger stadshuspanelen från TC-kortet; trycket gäller sedan enheterna som vanligt.
    this.peekBuilding = null;
    const ground = this.rig.screenToGround(sx, sy, new THREE.Vector3());
    if (this.ghost) {
      if (ground) {
        this.moveGhostTo(ground.x, ground.z);
        this.placeGhost();
        this.lastTap = 'placera byggnad';
      }
      return;
    }
    // Väpnad order (Reträtt / Anfall-gå från åtgärdsfältet) går före allt annat.
    if (this.armed && ground && this.selection.size > 0) {
      const kind = this.armed === 'retreat' ? 'move' : 'attackMove';
      this.executeAt({ kind, icon: '', label: '' }, ground.x, ground.z);
      this.armed = null;
      this.lastTap = `väpnad order (${kind})`;
      return;
    }
    // Djur under fingret med villagers (eller soldater mot levande djur) markerade: jaga/slakta – även egna får.
    const huntCtx = this.huntContext(sx, sy, 30, this.selectedUnits());
    if (huntCtx && ground) {
      const t = this.known.unit(huntCtx.targetId!)!;
      const ownNear = this.unitNearScreen(sx, sy, 30, (u) => u.owner === PLAYER && !u.carcass && !isAnimal(u.kind));
      const sp = this.screenPos(t);
      if (!ownNear || Math.hypot(sp.x - sx, sp.y - sy) <= Math.hypot(this.screenPos(ownNear).x - sx, this.screenPos(ownNear).y - sy)) {
        this.executeAt(huntCtx, ground.x, ground.z);
        this.lastUnitTap = null;
        this.lastTap = `${huntCtx.label.toLowerCase()} (${UNIT_TYPES[t.kind].name.toLowerCase()})`;
        return;
      }
    }
    // Markerat stadshus med villagers inne, torn eller borg: tryck på ett mål = skjut på det.
    const aim = this.aimContext(sx, sy, !this.onlyCrosshairSelect);
    if (aim && ground) {
      this.executeAt(aim, ground.x, ground.z);
      this.lastUnitTap = null;
      return;
    }
    // Markerat stadshus: tryck på ett djur (även egna får) = samlingsplats där, inte markera djuret.
    const rp = this.rallyProducer();
    if (rp && rp.kind === 'townCenter' && ground) {
      const animal = this.unitNearScreen(sx, sy, 30, (u) => isAnimal(u.kind) && (u.carcass ? u.food > 0 : u.hp > 0) && this.world.canSeeUnit(PLAYER, u));
      if (animal) {
        this.setRallyAt(rp, ground.x, ground.z, sx, sy);
        return;
      }
    }
    // Bara munkar markerade: tryck på en egen sårad enhet = hela den (i stället för att markera den).
    const healCtx = this.healContext(sx, sy, 30, this.selectedUnits());
    if (healCtx && ground) {
      this.executeAt(healCtx, ground.x, ground.z);
      this.lastUnitTap = null;
      this.lastTap = 'hela';
      return;
    }
    // Fotfolk markerat: tryck på en egen murbräcka = kliv in. Villagers och ett skadat belägringsvapen = laga det.
    const ramCtx = this.ramContext(sx, sy, 30, this.selectedUnits());
    if (ramCtx && ground) {
      this.executeAt(ramCtx, ground.x, ground.z);
      this.lastUnitTap = null;
      this.lastTap = ramCtx.label.toLowerCase();
      return;
    }
    // Korshårsläget: egna enheter och byggnader markeras bara med korshåret, inte med ett tryck på kartan (ägarens önskan).
    const own = this.onlyCrosshairSelect ? undefined : this.unitNearScreen(sx, sy, this.unitTapRadius(sx, sy, 30), (u) => u.owner === PLAYER && !u.carcass);
    if (own) {
      const last = this.lastUnitTap;
      const isDouble = last && last.kind === own.kind && now - last.at <= settings.doubleTapTime * 1000 && Math.hypot(sx - last.x, sy - last.y) < 60;
      if (isDouble) {
        this.doubleTapSelect(own, '');
      } else {
        this.setSelection([own]);
        this.lastUnitTap = { kind: own.kind, at: now, x: sx, y: sy };
        this.lastTap = `markera ${UNIT_TYPES[own.kind].name.toLowerCase()}`;
      }
      return;
    }
    this.lastUnitTap = null;
    if (!ground) {
      this.lastTap = 'utanför kartan';
      return;
    }
    const units0 = this.selectedUnits();
    // Munkar markerade: tryck på en relik = hämta den.
    const relicCtx = this.relicContext(sx, sy, 34, units0);
    if (relicCtx) {
      this.executeAt(relicCtx, ground.x, ground.z);
      this.lastTap = 'hämta relik';
      return;
    }
    const hasVill = units0.some((u) => u.kind === 'villager');
    const groundWork = hasVill ? this.ownWorkBuildingAt(ground.x, ground.z) : undefined;
    const tile = this.structureTileAt(sx, sy) ?? { tx: Math.floor(ground.x), tz: Math.floor(ground.z) };
    const tapped = this.known.buildingAt(tile.tx, tile.tz);
    // Munk med relik: tryck på eget kloster = ställ in reliken (i stället för att markera klostret).
    const deliver = this.deliverContext(tapped, units0);
    if (deliver) {
      this.executeAt(deliver, ground.x, ground.z);
      this.lastTap = 'lämna relik';
      return;
    }
    // Villagers markerade och en egen skadad byggnad (eller stadshuset): laga den i stället för att markera den.
    const work = groundWork ? null : this.structureContext(tile, units0);
    if (work?.kind === 'repair' || (work?.kind === 'garrison' && (this.onlyCrosshairSelect || settings.castleTapEnter))) {
      this.executeAt(work, ground.x, ground.z);
      this.lastTap = work.label.toLowerCase();
      return;
    }
    // Åkrar går att gå över: med enheter markerade gäller trycket enheterna (odla / gå dit), inte markering.
    // Åkrar går också att rallya till från en markerad byggnad.
    // Ligger en egen åker eller ett ofärdigt bygge direkt på marken under fingret med villagers markerade
    // ska ett tak framför (t.ex. stadshuset eller kvarnen) inte stjäla trycket.
    const farmForUnits = tapped?.kind === 'farm' && (units0.length > 0 || this.rallyProducer() !== undefined);
    // Korshårsläget (inställning): byggnader markeras bara med korshåret, trycket gäller då marken.
    const pick = !this.onlyCrosshairSelect && !groundWork;
    if (pick && tapped && tapped.owner === PLAYER && !farmForUnits && !(tapped.progress < 1 && hasVill)) {
      // Tryck på egen byggnad markerar den (utom när villagers ska bygga på den).
      this.selectBuilding(tapped.id);
      this.lastTap = `markera ${BUILDING_TYPES[tapped.kind].name.toLowerCase()}`;
      return;
    }
    const tc = this.known.townCenterAt(tile.tx, tile.tz);
    // En fiende under det egna stadshusets tak: med enheter markerade är trycket ett anfall.
    const intruder = tc && units0.length > 0 ? this.enemyNearScreen(sx, sy, UNIT_UNDER_TC_TAP_PX) : undefined;
    if (tc && intruder && this.underTc(intruder, tc)) {
      this.tapOrder(this.attackContext(intruder, units0), ground);
      return;
    }
    if (pick && tc && tc.owner === PLAYER) {
      this.selectBuilding(tc.id);
      this.lastTap = 'markera stadshus';
      return;
    }
    if (this.selection.size === 0) {
      // Inget som kan ta order: ett tryck på en fiende (eller vilt) visar dess värden.
      if (this.inspectAt(sx, sy, !this.rallyProducer())) return;
      this.clearInspect();
      // Markerad byggnad som tränar: tryck på marken = samlingsplats (på en fyndighet börjar villagers samla).
      const p = this.rallyProducer();
      if (p) {
        this.setRallyAt(p, ground.x, ground.z, sx, sy);
        return;
      }
      this.selectedBuilding = null;
      this.lastTap = 'mark, inget markerat';
      return;
    }
    const enemy = this.enemyNearScreen(sx, sy, settings.aimAssist);
    if (enemy) {
      this.tapOrder(this.attackContext(enemy, units0), ground);
      return;
    }
    if (work) {
      this.tapOrder(work, ground);
      return;
    }
    const units = this.selectedUnits();
    const tappedWork = tapped && tapped.owner === PLAYER && (tapped.progress < 1 || tapped.kind === 'farm') ? tapped : undefined;
    const b = groundWork ?? tappedWork ?? this.known.buildingAt(Math.floor(ground.x), Math.floor(ground.z));
    if (b && b.owner === PLAYER && b.progress < 1 && units.some((u) => u.kind === 'villager')) {
      this.executeAt({ kind: 'build', icon: '', label: '', buildingId: b.id }, ground.x, ground.z);
      this.lastTap = 'bygg';
      return;
    }
    if (b && b.owner === PLAYER && b.kind === 'farm' && units.some((u) => u.kind === 'villager')) {
      this.executeAt({ kind: 'farm', icon: '', label: '', buildingId: b.id }, ground.x, ground.z);
      this.lastTap = 'odla';
      return;
    }
    if (units.some((u) => u.kind === 'villager')) {
      const n = this.nodeNearScreen(sx, sy, 28);
      if (n) {
        this.executeAt({ kind: 'gather', icon: '', label: '', nodeId: n.id }, ground.x, ground.z);
        this.lastTap = 'samla';
        return;
      }
    }
    const kind = this.groundOrder(ground.x, ground.z);
    this.executeAt({ kind, icon: '', label: '' }, ground.x, ground.z);
    this.lastTap = `${kind === 'move' ? 'gå' : 'anfall-gå'} (${this.selectedUnits().length} enheter)`;
  }

  /** Ett tryck blev en order (eller en förklaring till varför den inte går). */
  private tapOrder(ctx: ContextInfo, ground: { x: number; z: number }): void {
    this.lastTap = ctx.label.toLowerCase();
    if (ctx.disabled) {
      if (ctx.why) notify(ctx.why);
      refuse();
      return;
    }
    this.executeAt(ctx, ground.x, ground.z);
  }

  /** Fienden under punkten: anfall, eller omvänd om bara munkar är markerade. */
  private attackContext(enemy: Unit, units: Unit[]): ContextInfo {
    if (!units.length || units.some((u) => u.kind !== 'monk')) return { kind: 'attack', icon: '⚔️', label: 'Anfall', targetId: enemy.id };
    return this.convertContext(enemy.id);
  }

  private convertContext(targetId: number): ContextInfo {
    const why = this.world.convertLock(PLAYER, targetId) ?? undefined;
    return { kind: 'convert', icon: CONVERT_ICON, label: 'Omvänd', targetId, disabled: !!why, why };
  }

  /** Bara munkar (utan relik) markerade och en egen sårad enhet under punkten: hela den. */
  private healContext(sx: number, sy: number, radius: number, units: Unit[]): ContextInfo | null {
    const monks = units.filter((u) => u.kind === 'monk' && !this.world.carriedBy(u));
    if (!monks.length || monks.length < units.length) return null;
    const t = this.unitNearScreen(sx, sy, Math.max(radius, 1), (u) => monks.some((m) => this.world.canHeal(m, u)));
    return t ? { kind: 'heal', icon: '💚', label: 'Hela', targetId: t.id } : null;
  }

  /** Ett eget belägringsvapen under punkten: markerade villagers lagar det om det är skadat, annars kliver fotfolket in i en murbräcka med plats. */
  private ramContext(sx: number, sy: number, radius: number, units: Unit[]): ContextInfo | null {
    if (!units.length) return null;
    // Närmast fingret bland alla egna enheter, så att ett tryck på en soldat bredvid fortfarande markerar soldaten.
    const t = this.unitNearScreen(sx, sy, Math.max(radius, 1), (u) => u.owner === PLAYER && !u.carcass);
    if (!t) return null;
    if (this.world.canMend(PLAYER, t) && units.every((u) => u.kind === 'villager')) return { kind: 'mend', icon: '🔧', label: 'Laga', targetId: t.id };
    if (!settings.ramTapBoard || !units.some((u) => this.world.canBoard(u, t)) || this.world.ramRoom(t, units) <= 0) return null;
    return { kind: 'board', icon: '🛖', label: 'Kliv in', targetId: t.id };
  }

  /** Byggnaden eller stadshuset på rutan: fiendens rivs (eller omvänds av munkar), den egna lagas av villagers. */
  private structureContext(tile: { tx: number; tz: number }, units: Unit[]): ContextInfo | null {
    if (!units.length) return null;
    const p = this.known.buildingAt(tile.tx, tile.tz) ?? this.known.townCenterAt(tile.tx, tile.tz);
    if (!p || p.owner < 0) return null;
    if (p.owner === PLAYER) {
      const done = !('progress' in p) || p.progress >= 1;
      if (!done) return null;
      if (this.world.damaged(p.id) && units.some((u) => u.kind === 'villager')) return { kind: 'repair', icon: '🔧', label: 'Laga', buildingId: p.id };
      // Borgen släpper in soldater, ryttare, munkar och villagers.
      const sh = 'kind' in p && p.kind === 'castle' ? this.world.shelterById(p.id) : undefined;
      if (!sh || !units.some((u) => this.world.canEnter(u, sh))) return null;
      return { kind: 'garrison', icon: '🛖', label: 'Gå in', buildingId: p.id };
    }
    if (units.every((u) => u.kind === 'monk')) return this.convertContext(p.id);
    // Villagers river bara fiendens byggnader när bara villagers är markerade och inget annat finns att göra där.
    if (!settings.structureDamage || !units.some((u) => canRaze(u.kind))) return null;
    return { kind: 'raze', icon: '🔥', label: 'Riv', buildingId: p.id };
  }

  /** Direkt-läget: kan ett långt tryck ge en order just nu (stridande enheter markerade, ingen byggplacering)? */
  canHoldOrder(): boolean {
    return !this.ghost && this.selectedUnits().some((u) => UNIT_TYPES[u.kind].aggro > 0);
  }

  /** Vad ett långt tryck här skulle bli: anfall på en fiende, annars anfall-gå. */
  holdKindAt(sx: number, sy: number): 'attack' | 'attackMove' {
    if (this.enemyNearScreen(sx, sy, settings.aimAssist)) return 'attack';
    const tile = this.structureTileAt(sx, sy);
    return tile && this.structureContext(tile, this.selectedUnits())?.kind === 'raze' ? 'attack' : 'attackMove';
  }

  /** Direkt-läget: långt tryck. Fiende = anfall, annars anfall-gå. Returnerar vilken order som gavs. */
  directHold(sx: number, sy: number): 'attack' | 'attackMove' | null {
    if (!this.canHoldOrder()) return null;
    const ground = this.rig.screenToGround(sx, sy, new THREE.Vector3());
    if (!ground) return null;
    this.armed = null;
    const enemy = this.enemyNearScreen(sx, sy, settings.aimAssist);
    if (enemy) {
      this.executeAt({ kind: 'attack', icon: '', label: '', targetId: enemy.id }, ground.x, ground.z);
      return 'attack';
    }
    const tile = this.structureTileAt(sx, sy);
    const raze = tile ? this.structureContext(tile, this.selectedUnits()) : null;
    if (raze?.kind === 'raze') {
      this.executeAt(raze, ground.x, ground.z);
      return 'attack';
    }
    this.executeAt({ kind: 'attackMove', icon: '', label: '' }, ground.x, ground.z);
    return 'attackMove';
  }

  /**
   * Tryck på marken (standard: gå – ignorera fiender, så att enheterna aldrig fastnar).
   * Smart läge (inställning): anfall-gå, men tryck bakom enheterna blir reträtt. Trycker man bakom enheterna, bort från
   * närmaste fiende, blir det en vanlig gå-order (reträtt) som struntar i fiender.
   */
  groundOrder(x: number, z: number): 'move' | 'attackMove' {
    const units = this.selectedUnits();
    if (!units.some((u) => UNIT_TYPES[u.kind].aggro > 0)) return 'move';
    const mode = settings.groundTapOrder;
    if (mode === 'move') return 'move';
    if (mode === 'attackMove') return 'attackMove';
    let cx = 0;
    let cz = 0;
    for (const u of units) {
      cx += u.x;
      cz += u.z;
    }
    cx /= units.length;
    cz /= units.length;
    // Närmaste fiende som laget ser, nära gruppen.
    let enemy: Unit | undefined;
    let bd = settings.retreatEnemyRadius;
    for (const e of this.world.units) {
      if (e.owner === PLAYER || e.hp <= 0 || e.garrisonedIn !== null || isAnimal(e.kind)) continue;
      const d = Math.hypot(e.x - cx, e.z - cz);
      if (d < bd && this.world.visibleTo(PLAYER, e.x, e.z)) {
        bd = d;
        enemy = e;
      }
    }
    if (!enemy) return 'attackMove';
    const tx = x - cx;
    const tz = z - cz;
    const tl = Math.hypot(tx, tz);
    if (tl < 0.5) return 'attackMove';
    const ex = enemy.x - cx;
    const ez = enemy.z - cz;
    const cos = (tx * ex + tz * ez) / (tl * Math.max(1e-6, Math.hypot(ex, ez)));
    const angle = (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
    return angle > settings.retreatAngle ? 'move' : 'attackMove';
  }

  /** Spelarens resurser. */
  stock(): Stock {
    return this.world.stock[PLAYER];
  }

  // ---------- Last och avlämning ----------

  /** Vad enheterna bär tillsammans, hela enheter per resurs. */
  carriedBy(units: readonly Unit[]): Partial<Record<ResourceKind, number>> {
    const sum: Partial<Record<ResourceKind, number>> = {};
    for (const u of units) if (u.kind === 'villager' && u.carryKind && u.carry > 0) sum[u.carryKind] = (sum[u.carryKind] ?? 0) + u.carry;
    for (const r of RESOURCE_KINDS) {
      const n = Math.floor((sum[r] ?? 0) + 1e-6);
      if (n > 0) sum[r] = n;
      else delete sum[r];
    }
    return sum;
  }

  /** Knappen Lämna: de markerade villagers lämnar det de bär och fortsätter sedan med sin (eller en ny) order. */
  dropOff(): void {
    const ids = this.selectedUnits().filter((u) => this.world.canDropOff(u)).map((u) => u.id);
    if (!ids.length) {
      notify('Ingen av dem bär något att lämna');
      return;
    }
    this.issue({ type: 'dropOff', unitIds: ids });
    buzz(8);
  }

  /** Är någon markerad villager på väg att lämna med knappen? */
  droppingOff(): boolean {
    return this.selectedUnits().some((u) => u.dropFirst);
  }

  // ---------- Skydd ----------

  /** Markerade villagers springer till närmaste skydd (stadshus, torn) och går in. */
  seekShelter(): void {
    const ids = this.selectedUnits().filter((u) => u.kind === 'villager').map((u) => u.id);
    if (ids.length) this.issue({ type: 'seekShelter', unitIds: ids });
  }

  /** Kan någon markerad soldat eller munk söka skydd (det finns en färdig borg)? */
  canTakeCover(): boolean {
    const castles = this.world.shelters().filter((s) => s.owner === PLAYER && s.kind === 'castle');
    return castles.length > 0 && this.selectedUnits().some((u) => castles.some((s) => this.world.canEnter(u, s)));
  }

  /** De markerade går in i närmaste borg med plats (villagers i närmaste skydd). */
  takeCover(): void {
    const units = this.selectedUnits();
    const all = this.world.shelters().filter((s) => s.owner === PLAYER);
    const able = units.filter((u) => all.some((s) => this.world.canEnter(u, s)));
    const room = all.filter((s) => able.some((u) => this.world.canEnter(u, s))).reduce((sum, s) => sum + this.world.shelterRoom(s, units), 0);
    if (room <= 0) {
      notify('🛖 Borgen är full');
      refuse();
      return;
    }
    this.issue({ type: 'seekShelter', unitIds: able.map((u) => u.id) });
    if (able.length > room) notify(`🛖 ${room} av ${able.length} får plats`);
  }

  /** Springer någon markerad villager mot ett skydd just nu? */
  villagersSeekingShelter(): boolean {
    return this.selectedUnits().some((u) => u.kind === 'villager' && u.order.type === 'shelter');
  }

  /** Skickar markerade villagers som söker skydd tillbaka till sina senaste arbeten. */
  backToWork(): void {
    const ids = this.selectedUnits().filter((u) => u.kind === 'villager' && (u.order.type === 'shelter' || u.savedWork !== null)).map((u) => u.id);
    if (ids.length) this.issue({ type: 'backToWork', unitIds: ids });
  }

  /** Släpper ut alla ur ett skydd (utan att återgå till arbetet). */
  ungarrison(shelterId: number): void {
    this.issue({ type: 'ungarrison', unitIds: [], shelterId });
  }

  /** De markerade murbräckorna med någon inuti. */
  loadedRams(): Unit[] {
    return this.selectedUnits().filter((u) => this.world.riders(u).length > 0);
  }

  /** Knappen för blidorna: sant = ställ upp dem, falskt = packa ihop (alla är redan på väg upp), null = inga markerade. */
  deployUp(): boolean | null {
    const trebs = this.selectedUnits().filter((u) => UNIT_TYPES[u.kind].deploys);
    return trebs.length ? trebs.some((u) => !u.raised) : null;
  }

  /** Ställer upp eller packar ihop de markerade blidorna där de står. */
  toggleDeploy(): void {
    const up = this.deployUp();
    if (up === null) return;
    this.issue({ type: 'deploy', unitIds: this.selectedIds(), up });
    buzz(10);
  }

  /** Släpper ut alla ur murbräckan (utan id: ur de markerade). */
  unloadRams(id?: number): void {
    this.issue({ type: 'unload', unitIds: id !== undefined ? [id] : this.loadedRams().map((u) => u.id) });
  }

  /** Släpper ut alla ur ett skydd och skickar tillbaka dem till sina senaste arbeten. */
  ungarrisonToWork(shelterId: number): void {
    this.issue({ type: 'backToWork', unitIds: [], shelterId });
  }

  // ---------- Byggande ----------

  /** Avbryter en egen byggnad som inte är färdig. */
  cancelBuilding(buildingId: number): void {
    this.issue({ type: 'cancelBuilding', unitIds: [], buildingId });
  }

  startGhost(kind: BuildingKind): void {
    const lock = this.world.buildingLock(PLAYER, kind);
    if (lock) {
      notify(`${BUILDING_TYPES[kind].name}: ${lock.toLowerCase()}`);
      refuse();
      return;
    }
    this.ghost = { kind, tx: 0, tz: 0, valid: false, affordable: false, missingReq: null, unexplored: false, placed: 0, wallStart: null, tiles: [] };
    this.armed = null;
    // Börjar mitt på skärmen. I direkt-läget flyttas den sedan med fingret.
    this.rig.crosshairGroundPoint(this.hit);
    this.moveGhostTo(this.hit.x, this.hit.z);
    cue('open', CueRank.Menu);
  }

  /** Direkt-läget: spökbyggnaden följer fingret. */
  moveGhostToScreen(sx: number, sy: number): void {
    const g = this.rig.screenToGround(sx, sy, new THREE.Vector3());
    if (g) this.moveGhostTo(g.x, g.z);
  }

  /** ✕ Avbryt: en mur som har en startruta backar ett steg (startrutan tas bort), annars stängs spökbyggnaden. */
  cancelGhost(): void {
    if (this.ghost) cue('close', CueRank.Menu);
    if (this.ghost?.wallStart) {
      this.ghost.wallStart = null;
      this.refreshGhost();
      return;
    }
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
    const g = this.ghost;
    if (!g) return;
    const s = BUILDING_TYPES[g.kind].size;
    g.tx = Math.round(x - s / 2);
    g.tz = Math.round(z - s / 2);
    if (BUILDING_TYPES[g.kind].gate) {
      g.aimAt = { tx: g.tx, tz: g.tz };
      this.fitGate();
      return;
    }
    // Murar snäpper inte: de ska hamna precis där man siktar.
    if (settings.ghostSnap && !BUILDING_TYPES[g.kind].wall && !this.world.fits(g.kind, g.tx, g.tz)) {
      const spot = this.snapSpot(g.kind, x, z);
      if (spot) {
        g.tx = spot.tx;
        g.tz = spot.tz;
      }
    }
    this.refreshGhost();
  }

  /** Porten täcker rutan man siktar på, vänd längs muren och skjuten längs den så att den får plats. */
  private fitGate(): void {
    const g = this.ghost;
    if (!g?.aimAt) return;
    const at = this.world.gateSpot(g.aimAt.tx, g.aimAt.tz, PLAYER, g.turned ?? null);
    g.tx = at.tx;
    g.tz = at.tz;
    g.gateAxis = at.axis;
    this.refreshGhost();
  }

  /** 🔄 Vrid: porten ett åttondels varv till (för en port på fri mark, innan muren finns). */
  turnGate(): void {
    const g = this.ghost;
    if (!g?.gateAxis) return;
    const turn: GateAxis[] = ['x', 'd2', 'z', 'd1'];
    g.turned = turn[(turn.indexOf(g.gateAxis) + 1) % turn.length];
    this.fitGate();
    cue('open', CueRank.Menu);
  }

  /**
   * Närmaste plats där byggnaden får stå, räknat från där spelaren siktade (byggnadens mitt).
   * Avlämningsbyggnader dras mot sin resurs: platser som rör en fyndighet av rätt sort räknas som närmare,
   * så att ett sågverk som dras in i skogen fastnar mot skogskanten.
   */
  private snapSpot(kind: BuildingKind, x: number, z: number): { tx: number; tz: number } | null {
    const def = BUILDING_TYPES[kind];
    const s = def.size;
    const r = Math.round(settings.ghostSnapRadius);
    const cx0 = Math.round(x - s / 2);
    const cz0 = Math.round(z - s / 2);
    const drops = def.dropoff ?? [];
    let best: { tx: number; tz: number } | null = null;
    let bd = Infinity;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        const tx = cx0 + dx;
        const tz = cz0 + dz;
        // Avstånd från siktpunkten till byggnadens mitt.
        let d = Math.hypot(tx + s / 2 - x, tz + s / 2 - z);
        if (d > r + 0.5 || d >= bd) continue;
        if (drops.length && this.touchesResource(tx, tz, s, drops)) d -= 1.5;
        if (d >= bd || !this.world.fits(kind, tx, tz)) continue;
        bd = d;
        best = { tx, tz };
      }
    }
    return best;
  }

  /** Rör rutorna runt fotavtrycket en fyndighet av någon av sorterna? */
  private touchesResource(tx: number, tz: number, s: number, kinds: ResourceKind[]): boolean {
    for (let z = tz - 1; z <= tz + s; z++) {
      for (let x = tx - 1; x <= tx + s; x++) {
        if (x >= tx && x < tx + s && z >= tz && z < tz + s) continue;
        const n = this.world.nodeAt(x, z);
        if (n && kinds.includes(NODE_TYPES[n.kind].resource)) return true;
      }
    }
    return false;
  }

  /** Ledig plats och råd? Resurserna ändras hela tiden, så detta körs varje bildruta. */
  private refreshGhost(): void {
    const g = this.ghost;
    if (!g) return;
    g.affordable = canAfford(this.world.stock[PLAYER], BUILDING_TYPES[g.kind].cost);
    g.missingReq = this.world.buildingLock(PLAYER, g.kind);
    // Så vitt spelaren vet: en byggnad i dimman som man inte har sett ska inte avslöjas av att spöket blir rött.
    g.valid = g.affordable && !g.missingReq && this.world.seemsPlaceable(g.kind, g.tx, g.tz, PLAYER, g.gateAxis);
    const size = BUILDING_TYPES[g.kind].size;
    g.unexplored = false;
    for (const t of tilesOf({ tx: g.tx, tz: g.tz, size, gateAxis: g.gateAxis })) if (!this.world.isExplored(PLAYER, t.x, t.z)) g.unexplored = true;
    if (!BUILDING_TYPES[g.kind].wall) return;
    // Mur: före första trycket bara rutan vid siktet, sedan hela raden från startrutan.
    const cost = BUILDING_TYPES[g.kind].cost;
    const left = { ...this.world.stock[PLAYER] };
    // Rutor där det redan står egen mur hoppas över, så att en ny mur kan börja (eller sluta) i en gammal.
    const ownWall = (tx: number, tz: number) => {
      const b = this.known.buildingAt(tx, tz);
      return !!b && b.owner === PLAYER && !!(BUILDING_TYPES[b.kind].wall || BUILDING_TYPES[b.kind].gate);
    };
    const line = g.wallStart ? wallLine(g.wallStart.tx, g.wallStart.tz, g.tx, g.tz) : [{ tx: g.tx, tz: g.tz }];
    const lock = g.missingReq !== null;
    g.tiles = line.filter((t) => !ownWall(t.tx, t.tz)).map((t) => {
      const ok = !lock && this.world.seemsPlaceable(g.kind, t.tx, t.tz, PLAYER) && canAfford(left, cost);
      if (ok) for (const k of RESOURCE_KINDS) left[k] -= cost[k] ?? 0;
      return { ...t, ok };
    });
    if (!g.wallStart) g.valid = !lock && g.affordable && (g.valid || ownWall(g.tx, g.tz));
    else g.valid = g.tiles.some((t) => t.ok);
  }

  /** Mur: antal rutor som skulle läggas ut och vad de kostar tillsammans. */
  wallPlan(): { count: number; total: number; cost: Partial<Record<ResourceKind, number>> } | null {
    const g = this.ghost;
    if (!g || !BUILDING_TYPES[g.kind].wall) return null;
    const count = g.tiles.filter((t) => t.ok).length;
    const cost: Partial<Record<ResourceKind, number>> = {};
    for (const [k, v] of Object.entries(BUILDING_TYPES[g.kind].cost)) cost[k as ResourceKind] = (v ?? 0) * count;
    return { count, total: g.tiles.length, cost };
  }

  private placeGhost(): void {
    const g = this.ghost;
    if (!g || !g.valid) {
      refuse();
      return;
    }
    const villagers = this.selectedUnits().filter((u) => u.kind === 'villager').map((u) => u.id);
    if (BUILDING_TYPES[g.kind].wall) {
      // Mur i två tryck: första trycket sätter startrutan, andra lägger ut raden dit.
      if (!g.wallStart) {
        g.wallStart = { tx: g.tx, tz: g.tz };
        this.ping(g.tx + 0.5, g.tz + 0.5, 0xffe08a);
        this.lastTap = 'mur: start';
        buzz(8);
        cue('rally', CueRank.Order);
        this.refreshGhost();
        return;
      }
      const tiles = g.tiles.filter((t) => t.ok).map(({ tx, tz }) => ({ tx, tz }));
      this.issue({ type: 'placeWall', unitIds: villagers, kind: g.kind, tiles, queue: g.placed > 0 || this.queueHeld });
      this.ping(g.tx + 0.5, g.tz + 0.5, 0xffe08a);
      this.lastTap = `mur: ${tiles.length} rutor`;
      buzz(10);
      g.wallStart = null;
      g.placed++;
      if (!settings.ghostRepeat && !this.queueHeld) this.ghost = null;
      else this.refreshGhost();
      return;
    }
    const rect = { tx: g.tx, tz: g.tz, size: BUILDING_TYPES[g.kind].size, gateAxis: g.gateAxis };
    if (!this.world.canPlace(g.kind, g.tx, g.tz, PLAYER, g.gateAxis)) {
      // Något står där i dimman som spelaren inte har sett: villagers går dit och tittar.
      this.issue({ type: 'move', unitIds: villagers, x: midX(rect), z: midZ(rect), attackMove: false, queue: this.queueHeld });
      this.ping(midX(rect), midZ(rect), 0xffe08a);
      notify('🌫️ Något är i vägen där i dimman – villagers går dit och tittar');
      if (!settings.ghostRepeat && !this.queueHeld) this.ghost = null;
      return;
    }
    this.issue({ type: 'place', unitIds: villagers, kind: g.kind, tx: g.tx, tz: g.tz, gateAxis: g.gateAxis, queue: g.placed > 0 || this.queueHeld });
    this.ping(midX(rect), midZ(rect), 0xffe08a);
    g.placed++;
    // Med kö-knappen inne ligger spökbyggnaden kvar (flera byggen i rad, som shift i AoE2).
    if (!settings.ghostRepeat && !this.queueHeld) this.ghost = null;
    else this.refreshGhost();
  }

  // ---------- Hjälpare ----------

  /** Markerad, färdig byggnad som tränar enheter (samlingsplats går att sätta). */
  rallyProducer(): Producer | undefined {
    if (this.selection.size > 0) return undefined;
    const p = this.structure();
    return p && p.done && TRAINS[p.kind] ? p : undefined;
  }

  /** Samlingsplats dit (på en fyndighet börjar nya villagers samla där). */
  private setRallyAt(p: Producer, x: number, z: number, sx: number, sy: number): void {
    const radius = Math.max(28, settings.aimAssist);
    // Djur (får, vilt, kadaver): nya villagers slaktar/jagar det, som att rallya till fåren i AoE2.
    const animal = p.kind === 'townCenter'
      ? this.unitNearScreen(sx, sy, radius, (u) => isAnimal(u.kind) && (u.carcass ? u.food > 0 : u.hp > 0) && this.world.canSeeUnit(PLAYER, u))
      : undefined;
    const n = animal ? undefined : this.nodeNearScreen(sx, sy, radius);
    const b = animal || n ? undefined : this.known.buildingAt(Math.floor(x), Math.floor(z));
    const farm = b && b.kind === 'farm' && b.owner === PLAYER ? b : undefined;
    const rx = animal ? animal.x : n ? n.tx + 0.5 : x;
    const rz = animal ? animal.z : n ? n.tz + 0.5 : z;
    // Hela gruppen (alla av sorten markerade) får samma samlingsplats.
    const group = this.selectedProducers().filter((q) => q.done && TRAINS[q.kind] && q.kind === p.kind);
    for (const q of group.length ? group : [p]) {
      this.issue({
        type: 'setRally', unitIds: [], owner: PLAYER, producerId: q.id, x: rx, z: rz,
        nodeId: n ? n.id : null, huntId: animal ? animal.id : null, farmId: farm ? farm.id : null,
      });
    }
    this.ping(rx, rz, animal || farm ? RESOURCES.food.color : n ? RESOURCES[n.resource].color : 0xffffff);
    this.lastTap = animal ? `samlingsplats: ${UNIT_TYPES[animal.kind].name.toLowerCase()}` : 'samlingsplats';
  }

  // ---------- Byggnadernas pilar ----------

  /** Markerade byggnader som kan skjuta (stadshus med villagers inne eller på väg in, torn, borgar). */
  private shooters(): Producer[] {
    if (this.selection.size > 0) return [];
    return this.selectedProducers().filter((p) => p.owner === PLAYER && this.world.canShoot(p.id));
  }

  /**
   * Ett mål för de markerade byggnadernas pilar nära skärmpunkten: en synlig fiende, eller ett levande
   * vildsvin eller en hjort inom (eller strax utanför) räckhåll. Djur längre bort är som förut en samlingsplats.
   * Är en egen enhet närmare punkten gäller trycket den (ownFirst).
   */
  private aimContext(sx: number, sy: number, ownFirst = true): ContextInfo | null {
    if (this.ghost) return null;
    const from = this.shooters();
    if (!from.length) return null;
    const radius = Math.max(30, settings.aimAssist);
    const t = this.unitNearScreen(sx, sy, radius, (u) => {
      if (u.owner === PLAYER || u.hp <= 0 || u.carcass) return false;
      if (!isAnimal(u.kind)) return this.world.visibleTo(PLAYER, u.x, u.z);
      return u.kind !== 'sheep' && this.world.canSeeUnit(PLAYER, u) && from.some((p) => this.world.beyondArrows(p.id, u) <= AIM_ANIMAL_MARGIN);
    });
    if (!t) return null;
    const own = ownFirst ? this.unitNearScreen(sx, sy, radius, (u) => u.owner === PLAYER && !u.carcass && !isAnimal(u.kind)) : undefined;
    if (own) {
      const [a, b] = [this.screenPos(own), this.screenPos(t)];
      if (Math.hypot(a.x - sx, a.y - sy) < Math.hypot(b.x - sx, b.y - sy)) return null;
    }
    return { kind: 'aim', icon: '🎯', label: 'Skjut', targetId: t.id };
  }

  /** Alla markerade byggnader som kan skjuta tar målet. */
  private aimAt(t: Unit | undefined): void {
    const from = this.shooters();
    if (!t || !from.length) return;
    this.issue({ type: 'aim', unitIds: [], owner: PLAYER, shelterIds: from.map((p) => p.id), targetId: t.id });
    this.ping(t.x, t.z, 0xff5a4a);
    const name = UNIT_TYPES[t.kind].name.toLowerCase();
    if (!from.some((p) => this.world.beyondArrows(p.id, t) <= 0)) notify(`🎯 Utom räckhåll – skjuter när ${name} kommer nära`);
    this.lastTap = `skjut på ${name}`;
  }

  /** Målen som egna byggnader skjuter på (ringen på marken). */
  aimedIds(): Set<number> {
    const out = new Set<number>();
    for (const id of this.world.aimingShelters(PLAYER)) {
      const t = this.world.aimOf(id);
      if (t && this.world.canSeeUnit(PLAYER, t)) out.add(t.id);
    }
    return out;
  }

  /** Har någon markerad byggnad ett utpekat mål? */
  aiming(): boolean {
    return this.selectedProducers().some((p) => this.world.aimOf(p.id));
  }

  /** 🏹 Fri eld: byggnaderna väljer mål själva igen. */
  freeFire(): void {
    this.issue({ type: 'aim', unitIds: [], owner: PLAYER, shelterIds: this.selectedProducers().map((p) => p.id), targetId: null });
    this.clearInspect();
  }

  /** Vad de markerade byggnaderna skjuter på, eller hur man väljer mål. */
  private aimText(): string {
    const ps = this.selectedProducers();
    const p = ps.find((q) => this.world.aimOf(q.id));
    const t = p && this.world.aimOf(p.id);
    if (t && p) {
      const max = this.world.stats(t.owner, t.kind).hp;
      const far = ps.every((q) => this.world.beyondArrows(q.id, t) > 0);
      return ` · 🎯 ${UNIT_TYPES[t.kind].name} ${Math.max(0, Math.ceil(t.hp))}/${max}${far ? ' (utom räckhåll)' : ''}`;
    }
    const from = this.shooters();
    const arrows = from.reduce((n, q) => n + this.world.tcArrows(q.id), 0);
    return from.length ? ` · 🏹 ${arrows || 'villagers på väg in'}, tryck på ett mål` : '';
  }

  private executeAt(ctx: ContextInfo, x: number, z: number): void {
    const ids = this.selectedIds();
    // Anfallsmålet granskas (man ser vad man slåss mot), andra ordrar släpper den man tittade på.
    if (ctx.kind === 'raze') {
      this.inspectId = null;
      this.inspectBuildingId = ctx.buildingId ?? null;
    } else if (ctx.kind !== 'attack' && ctx.kind !== 'hunt' && ctx.kind !== 'aim') this.clearInspect();
    else {
      this.inspectId = ctx.targetId ?? null;
      this.inspectBuildingId = null;
    }
    switch (ctx.kind) {
      case 'rally': {
        const p = this.rallyProducer();
        if (p) this.setRallyAt(p, x, z, window.innerWidth / 2, window.innerHeight / 2);
        return;
      }
      case 'place':
        this.placeGhost();
        return;
      case 'aim':
        this.aimAt(this.known.unit(ctx.targetId!));
        return;
      case 'attack':
        this.attackOrConvert(ctx.targetId!, x, z);
        return;
      case 'raze':
        this.attackOrConvert(ctx.buildingId!, x, z);
        return;
      case 'convert':
        this.issue({ type: 'convert', unitIds: ids, targetId: ctx.targetId!, queue: this.queueHeld });
        this.ping(x, z, 0xffe08a);
        return;
      case 'heal': {
        this.issue({ type: 'heal', unitIds: ids, targetId: ctx.targetId!, queue: this.queueHeld });
        const t = this.world.unitById(ctx.targetId!);
        this.ping(t ? t.x : x, t ? t.z : z, 0x7bd36b);
        return;
      }
      case 'board':
      case 'mend': {
        const t = this.world.unitById(ctx.targetId!);
        if (ctx.kind === 'mend') this.issue({ type: 'mend', unitIds: ids, targetId: ctx.targetId!, queue: this.queueHeld });
        else {
          const room = t ? this.world.ramRoom(t, this.selectedUnits()) : 0;
          const n = t ? this.selectedUnits().filter((u) => this.world.canBoard(u, t)).length : 0;
          this.issue({ type: 'board', unitIds: ids, ramId: ctx.targetId!, queue: this.queueHeld });
          if (n > room) notify(`🛖 ${room} av ${n} får plats i murbräckan`);
        }
        this.ping(t ? t.x : x, t ? t.z : z, 0x7bd36b);
        return;
      }
      case 'garrison': {
        const sh = this.world.shelterById(ctx.buildingId!);
        if (!sh) return;
        const units = this.selectedUnits();
        const n = units.filter((u) => this.world.canEnter(u, sh)).length;
        const room = this.world.shelterRoom(sh, units);
        if (room <= 0) {
          notify('🛖 Borgen är full');
          refuse();
          return;
        }
        this.issue({ type: 'garrison', unitIds: ids, shelterId: sh.id, queue: this.queueHeld });
        if (n > room) notify(`🛖 ${room} av ${n} får plats i borgen`);
        this.ping(x, z, 0x7bd36b);
        return;
      }
      case 'repair': {
        // Villagers lagar, andra markerade går dit.
        const units = this.selectedUnits();
        const vill = units.filter((u) => u.kind === 'villager').map((u) => u.id);
        const others = units.filter((u) => u.kind !== 'villager').map((u) => u.id);
        this.issue({ type: 'build', unitIds: vill, buildingId: ctx.buildingId!, queue: this.queueHeld });
        if (others.length) this.world.issue({ type: 'move', unitIds: others, x, z, attackMove: false, queue: this.queueHeld });
        this.ping(x, z, 0x7bd36b);
        return;
      }
      case 'gather': {
        // Villagers samlar, andra markerade enheter går dit.
        const units = this.selectedUnits();
        const vill = units.filter((u) => u.kind === 'villager').map((u) => u.id);
        const others = units.filter((u) => u.kind !== 'villager').map((u) => u.id);
        this.issue({ type: 'gather', unitIds: vill, nodeId: ctx.nodeId!, queue: this.queueHeld });
        if (others.length) this.world.issue({ type: 'move', unitIds: others, x, z, attackMove: false, queue: this.queueHeld });
        const n = this.world.nodes[ctx.nodeId!];
        this.ping(n ? n.tx + 0.5 : x, n ? n.tz + 0.5 : z, n ? RESOURCES[n.resource].color : 0xffffff);
        return;
      }
      case 'farm': {
        // Villagers odlar (en per åker, resten tar lediga åkrar intill), andra går dit.
        const units = this.selectedUnits();
        const vill = units.filter((u) => u.kind === 'villager').map((u) => u.id);
        const others = units.filter((u) => u.kind !== 'villager').map((u) => u.id);
        this.issue({ type: 'farm', unitIds: vill, buildingId: ctx.buildingId!, queue: this.queueHeld });
        if (others.length) this.world.issue({ type: 'move', unitIds: others, x, z, attackMove: false, queue: this.queueHeld });
        this.ping(x, z, RESOURCES.food.color);
        return;
      }
      case 'hunt': {
        // Villagers jagar/slaktar, soldater anfaller levande djur (simuleringen delar upp det).
        this.issue({ type: 'hunt', unitIds: ids, targetId: ctx.targetId!, queue: this.queueHeld });
        const t = this.known.unit(ctx.targetId!);
        this.ping(t ? t.x : x, t ? t.z : z, RESOURCES.food.color);
        return;
      }
      case 'relic': {
        // Munkar hämtar reliken (den första som kommer fram tar den), andra markerade går dit.
        const units = this.selectedUnits();
        const monks = units.filter((u) => u.kind === 'monk').map((u) => u.id);
        const others = units.filter((u) => u.kind !== 'monk').map((u) => u.id);
        const r = this.known.relics().find((k) => k.id === ctx.relicId);
        const now = this.world.relics[ctx.relicId!];
        // Någon har tagit reliken i dimman: munkarna går dit och ser efter.
        const gone = now.carrier !== null || now.monastery !== null || (r && Math.hypot(now.x - r.x, now.z - r.z) > 0.5);
        if (r && gone) this.issue({ type: 'move', unitIds: monks, x: r.x, z: r.z, attackMove: false, queue: this.queueHeld });
        else this.issue({ type: 'relic', unitIds: monks, relicId: ctx.relicId!, queue: this.queueHeld });
        if (others.length) this.world.issue({ type: 'move', unitIds: others, x, z, attackMove: false, queue: this.queueHeld });
        this.ping(r ? r.x : x, r ? r.z : z, 0xe3b53e);
        return;
      }
      case 'deliver': {
        // Munkar med reliker ställer in dem i klostret, övriga går dit.
        const units = this.selectedUnits();
        const carriers = units.filter((u) => this.world.carriedBy(u)).map((u) => u.id);
        const others = units.filter((u) => !this.world.carriedBy(u)).map((u) => u.id);
        this.issue({ type: 'deliverRelic', unitIds: carriers, buildingId: ctx.buildingId! });
        if (others.length) this.world.issue({ type: 'move', unitIds: others, x, z, attackMove: false, queue: this.queueHeld });
        this.ping(x, z, 0xe3b53e);
        return;
      }
      case 'build':
        this.issue({ type: 'build', unitIds: ids, buildingId: ctx.buildingId!, queue: this.queueHeld });
        this.ping(x, z, 0xffe08a);
        return;
      case 'move':
      case 'attackMove':
        this.issue({ type: 'move', unitIds: ids, x, z, attackMove: ctx.kind === 'attackMove', queue: this.queueHeld });
        this.ping(x, z, ctx.kind === 'attackMove' ? 0xff7a5c : 0xbfe3ff);
        return;
    }
  }

  /** Soldaterna anfaller (enhet eller byggnad), munkarna i samma grupp omvänder målet om det går. */
  private attackOrConvert(targetId: number, x: number, z: number): void {
    if (!this.world.unitById(targetId) && !this.world.producerById(targetId)) {
      // Byggnaden de minns är borta (eller blev ett stadshus), men det syns inte förrän de är där.
      const tc = this.world.promotedTownCenter(targetId);
      if (tc !== undefined) targetId = tc;
      else {
        this.issue({ type: 'move', unitIds: this.selectedIds(), x, z, attackMove: true, queue: this.queueHeld });
        this.ping(x, z, 0xff5a4a);
        return;
      }
    }
    const units = this.selectedUnits();
    const fight = units.filter((u) => u.kind !== 'monk').map((u) => u.id);
    const pray = units.filter((u) => u.kind === 'monk' && !this.world.carriedBy(u)).map((u) => u.id);
    if (pray.length && !this.world.convertLock(PLAYER, targetId)) this.world.issue({ type: 'convert', unitIds: pray, targetId, queue: this.queueHeld });
    if (fight.length) this.issue({ type: 'attack', unitIds: fight, targetId, queue: this.queueHeld });
    this.ping(x, z, 0xff5a4a);
  }

  private issue(cmd: Command): void {
    this.world.issue(cmd);
    cue(orderSound(cmd), CueRank.Order);
    if (this.queueHeld) this.queueUsed = true;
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
    for (const id of this.selection) {
      const u = this.world.unitById(id);
      if (!u || u.garrisonedIn !== null || u.carcass) this.selection.delete(id);
    }
    if (this.peekBuilding !== null && !this.world.producerById(this.peekBuilding)) this.peekBuilding = null;
    if (this.peekBuilding !== null && this.selection.size === 0) {
      // Enheterna dog eller gick in i skydd: panelen blir en vanlig markering.
      this.selectedBuilding = this.peekBuilding;
      this.peekBuilding = null;
    }
    // Ett färdigt stadshusbygge blir ett stadshus med nytt id: markeringen följer med.
    if (this.selectedBuilding !== null && this.selectedBuilding > 0) {
      const tc = this.world.promotedTownCenter(this.selectedBuilding);
      if (tc !== undefined) this.selectedBuilding = tc;
    }
    if (this.selectedBuilding !== null && !this.world.producerById(this.selectedBuilding)) this.selectedBuilding = null;
    // Kö-läget (⇧ Kö) slås av när inga enheter är markerade och inget placeras.
    if (this.queueHeld && this.selection.size === 0 && !this.ghost) this.queueHeld = false;
    this.updateGhost();
    const now = performance.now();
    this.pings = this.pings.filter((p) => now - p.at < 700);
  }

  screenPos(u: Unit): { x: number; y: number } {
    const y = heightAt(this.world.map, u.x, u.z) + UNIT_TYPES[u.kind].radius;
    return this.rig.worldToScreen(u.x, y, u.z);
  }

  /** Eget ofärdigt bygge eller egen åker direkt på markrutan (x, z). */
  private ownWorkBuildingAt(x: number, z: number): Building | undefined {
    const b = this.known.buildingAt(Math.floor(x), Math.floor(z));
    return b && b.owner === PLAYER && (b.progress < 1 || b.kind === 'farm') ? b : undefined;
  }

  /**
   * Hur nära en egen enhet ett tryck måste landa för att markera den. Ligger en egen byggnad, ett
   * ofärdigt bygge (även en ofärdig åker) eller ett stadshus under trycket måste man träffa enheten
   * nästan exakt – annars gäller trycket byggnaden/bygget (villagers som står bredvid stjäl inte trycket).
   */
  private unitTapRadius(sx: number, sy: number, radius: number): number {
    if (this.selectedUnits().some((u) => u.kind === 'villager')) {
      const g = this.rig.screenToGround(sx, sy, new THREE.Vector3());
      const gb = g ? this.known.buildingAt(Math.floor(g.x), Math.floor(g.z)) : undefined;
      if (gb && gb.owner === PLAYER && gb.progress < 1) return Math.min(radius, UNIT_ON_BUILDING_TAP_PX);
    }
    const t = this.structureTileAt(sx, sy, 0);
    if (!t) return radius;
    const b = this.known.buildingAt(t.tx, t.tz) ?? this.known.townCenterAt(t.tx, t.tz);
    if (b && b.kind === 'townCenter' && b.owner === PLAYER) {
      const under = this.unitNearScreen(sx, sy, UNIT_UNDER_TC_TAP_PX, (u) => u.owner === PLAYER && !u.carcass && this.underTc(u, b));
      if (under) return Math.min(radius, UNIT_UNDER_TC_TAP_PX);
    }
    const unfinishedFarm = b && 'progress' in b && b.progress < 1;
    return b && b.owner === PLAYER && (b.kind !== 'farm' || unfinishedFarm) ? Math.min(radius, UNIT_ON_BUILDING_TAP_PX) : radius;
  }

  /**
   * Byggnaden eller stadshuset som syns under skärmpunkten, som en ruta i den. Hela modellen räknas
   * (fot till tak), så ett korshår eller tryck på taket träffar byggnaden och inte marken bakom –
   * precis som enheterna. Inom `slack` px från modellen räknas också (sikthjälp). Ligger flera över
   * varandra på skärmen vinner den som står närmast kameran (ritas framför). Ingen byggnad = rutan
   * på marken under punkten (null utanför kartan).
   */
  structureTileAt(sx: number, sy: number, slack = settings.buildingAimAssist): { tx: number; tz: number } | null {
    const map = this.world.map;
    let best: { tx: number; tz: number } | null = null;
    let bestD = Infinity;
    let bestBase = -Infinity;
    const consider = (tx: number, tz: number, size: number, top: number, from = 0, at?: { tx: number; tz: number }): void => {
      const cx = tx + size / 2;
      const cz = tz + size / 2;
      const y0 = heightAt(map, cx, cz);
      let x0 = Infinity, x1 = -Infinity, y0s = Infinity, y1s = -Infinity;
      for (const x of [tx, tx + size]) for (const z of [tz, tz + size]) for (const y of [y0 + from, y0 + top]) {
        // Delvis bakom kameran: syns inte där man trycker (rutan runt den blir annars hur stor som helst).
        if (!this.rig.inFront(x, y, z)) return;
        const p = this.rig.worldToScreen(x, y, z);
        x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x);
        y0s = Math.min(y0s, p.y); y1s = Math.max(y1s, p.y);
      }
      const d = Math.hypot(Math.max(x0 - sx, 0, sx - x1), Math.max(y0s - sy, 0, sy - y1s));
      if (d > slack) return;
      const base = this.rig.worldToScreen(cx, y0, cz).y;
      if (d < bestD - 0.5 || (d <= bestD + 0.5 && base > bestBase)) {
        best = at ?? { tx: Math.floor(cx), tz: Math.floor(cz) };
        bestD = d;
        bestBase = base;
      }
    };
    for (const b of this.known.structures()) {
      const top = this.structureTop(b.kind, b.age);
      if (b.id >= 0) {
        consider(b.tx, b.tz, b.size, b.progress < 1 ? Math.max(0.35, top * b.progress) : top);
        continue;
      }
      // Stadshus: huset i hörnet och de två taken var för sig. Gården och marken man ser under taken är vanlig mark.
      const h = solidPart(b).size;
      const at = { tx: b.tx, tz: b.tz };
      consider(b.tx, b.tz, h, top, 0, at);
      consider(b.tx + h, b.tz, h, TC_WING_Y[1], TC_WING_Y[0], at);
      consider(b.tx, b.tz + h, h, TC_WING_Y[1], TC_WING_Y[0], at);
    }
    if (best) return best;
    const g = this.rig.screenToGround(sx, sy, new THREE.Vector3());
    return g ? { tx: Math.floor(g.x), tz: Math.floor(g.z) } : null;
  }

  /** Står enheten under stadshusets tak eller på gården? */
  private underTc(u: Unit, tc: { tx: number; tz: number; size: number }): boolean {
    return u.x >= tc.tx && u.z >= tc.tz && u.x < tc.tx + tc.size && u.z < tc.tz + tc.size;
  }

  private unitNearScreen(sx: number, sy: number, radius: number, filter: (u: Unit) => boolean): Unit | undefined {
    let best: Unit | undefined;
    let bd = radius;
    for (const u of this.known.units()) {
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
  /** Relik på marken där spelaren senast såg den, närmast skärmpunkten. */
  relicNearScreen(sx: number, sy: number, radius: number): KnownRelic | undefined {
    let best: KnownRelic | undefined;
    let bd = radius;
    for (const r of this.known.relics()) {
      const p = this.rig.worldToScreen(r.x, heightAt(this.world.map, r.x, r.z) + 0.2, r.z);
      const d = Math.hypot(p.x - sx, p.y - sy);
      if (d < bd) {
        bd = d;
        best = r;
      }
    }
    return best;
  }

  /** Munkar markerade och en relik under punkten: hämta den. */
  private relicContext(sx: number, sy: number, radius: number, units: Unit[]): ContextInfo | null {
    if (!units.some((u) => u.kind === 'monk' && !this.world.carriedBy(u))) return null;
    const r = this.relicNearScreen(sx, sy, Math.max(radius, 30));
    return r ? { kind: 'relic', icon: RELIC_ICON, label: 'Hämta', relicId: r.id } : null;
  }

  /** Munk med relik markerad och ett eget färdigt kloster under punkten: ställ in reliken. */
  private deliverContext(b: Building | undefined, units: Unit[]): ContextInfo | null {
    if (!b || b.kind !== 'monastery' || b.owner !== PLAYER || b.progress < 1) return null;
    if (!units.some((u) => this.world.carriedBy(u))) return null;
    return { kind: 'deliver', icon: BUILDING_TYPES.monastery.icon, label: 'Lämna', buildingId: b.id };
  }

  nodeNearScreen(sx: number, sy: number, radius: number): ResourceNode | undefined {
    let best: ResourceNode | undefined;
    let bd = radius;
    const map = this.world.map;
    for (const n of this.world.nodes) {
      if (!n || this.world.knownNodeAmount(PLAYER, n) <= 0 || !this.world.isExplored(PLAYER, n.tx, n.tz)) continue;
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

  /** Fiende (inte djur) nära skärmpunkten som spelaren ser – fiender i dimman går inte att trycka på. */
  private enemyNearScreen(sx: number, sy: number, radius: number): Unit | undefined {
    return this.unitNearScreen(
      sx, sy, Math.max(radius, 1),
      (u) => u.owner !== PLAYER && u.hp > 0 && !isAnimal(u.kind) && this.world.visibleTo(PLAYER, u.x, u.z),
    );
  }

  /**
   * Jakt nära skärmpunkten för de markerade: villagers slaktar får (även egna), jagar hjort och vildsvin
   * och samlar från kadaver. Soldater anfaller levande djur. Egna får alltid, utforskade hjortar och vildsvin även i dimman.
   */
  private huntContext(sx: number, sy: number, radius: number, units: Unit[]): ContextInfo | null {
    const vill = units.some((u) => u.kind === 'villager');
    const fighters = units.some((u) => isMilitary(u.kind));
    if (!vill && !fighters) return null;
    const t = this.unitNearScreen(sx, sy, Math.max(radius, 1), (u) => {
      if (!isAnimal(u.kind)) return false;
      if (u.carcass ? !vill || u.food <= 0 : u.hp <= 0) return false;
      if (!u.carcass && !vill && u.owner === PLAYER) return false; // soldater slaktar inte egna får
      return this.world.canSeeUnit(PLAYER, u);
    });
    if (!t) return null;
    if (t.carcass) return { kind: 'hunt', icon: RESOURCES.food.icon, label: 'Samla mat', targetId: t.id };
    if (!vill) return { kind: 'hunt', icon: '⚔️', label: 'Anfall', targetId: t.id };
    if (t.kind === 'sheep') return { kind: 'hunt', icon: '🔪', label: 'Slakta', targetId: t.id };
    return { kind: 'hunt', icon: t.kind === 'boar' ? '🐗' : '🏹', label: 'Jaga', targetId: t.id };
  }
}

/** Djur så här många rutor utanför pilarnas räckhåll går att peka ut (ett vildsvin som är på väg in). */
const AIM_ANIMAL_MARGIN = 4;

/** Går inte: låst, för dyrt eller fel plats. */
function refuse(): void {
  buzz([20, 40, 20]);
  cue('error', CueRank.Error);
}

/** Ljudet för en order som spelaren ger. */
function orderSound(cmd: Command): string {
  switch (cmd.type) {
    case 'move': return cmd.attackMove ? 'orderAttack' : 'order';
    case 'attack': return 'orderAttack';
    case 'aim': return cmd.targetId === null ? 'order' : 'orderAttack';
    case 'convert': case 'heal': return 'monk';
    case 'place': case 'placeWall': return 'place';
    case 'train': case 'research': return 'queued';
    case 'cancelQueue': case 'cancelBuilding': case 'deleteBuilding': return 'cancel';
    case 'setRally': case 'setAutoRally': case 'setAuto': return 'rally';
    case 'seekShelter': return 'townBell';
    case 'lockGate': return 'lock';
    case 'trade': return 'trade';
    default: return 'order';
  }
}

function buzz(pattern: number | number[]): void {
  if (settings.orderHaptics) navigator.vibrate?.(pattern);
}

/** Namn och ikon för en byggnad eller ett stadshus. */
export function structureLabel(kind: ProducerKind): { icon: string; name: string } {
  return kind === 'townCenter' ? { icon: TOWN_CENTER_ICON, name: 'Stadshus' } : { icon: BUILDING_TYPES[kind].icon, name: BUILDING_TYPES[kind].name };
}

/** "1 spejare", "5 villagers", "3 svärdsmän · 2 bågskyttar". */
export function describeUnits(units: Unit[]): string {
  const counts = new Map<UnitKind, number>();
  for (const u of units) counts.set(u.kind, (counts.get(u.kind) ?? 0) + 1);
  return [...counts]
    .map(([k, n]) => `${n} ${n === 1 ? UNIT_TYPES[k].name.toLowerCase() : UNIT_TYPES[k].plural}`)
    .join(' · ');
}
