// Ritar enheter, byggnader, spökbyggnad, markeringsringar, hälsostaplar och order-markeringar.
// Läser simuleringens tillstånd varje bildruta och interpolerar mellan tickar.

import { midX, midZ, nearGate, tilesOf, type GateAxis } from '../sim/gates';
import { gateLength, gateTurn } from './buildings/walls';
import { settings } from '../settings';
import * as THREE from 'three';
import { footprintHeight, structureHeight } from './footprint';
import { YARD } from './buildings/parts';
import { UNIT_TYPES, BUILDING_TYPES, CARRY_CAPACITY, FARM_FOOD, isAnimal, type Age, type BuildingKind, type UnitKind } from '../sim/defs';
import { heightAt } from '../sim/testMap';
import type { KnownStructure } from '../sim/memory';
import { TICK_SECONDS, type Unit, type World } from '../sim/world';
import type { Ghost, Ping } from '../game/controller';
import { BuildingModel, FarmModel, MONASTERY_SPIRE, WIND, createBuilding, forgetOldAges, makeGhost, tintGhost, variants as buildingVariants } from './buildings';
import { TEAM_COLORS } from './palette';
import { createFigure } from './figures';
import { relicGeometry } from './nature/relic';
import { FIGURE_MATERIAL, type Figure, type Job } from './figures/figure';
import { HOT_MATERIAL, MISSILES } from './figures/missiles';
import { stoneHeight } from './stonePath';

/** Spelaren vid den här skärmen (samma som controllerns PLAYER). */
const PLAYER = 0;

// --- Delade geometrier och material ---
const GEO = {
  /** En ruta under spökbyggnaden. */
  plate: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
  relicGlow: new THREE.CircleGeometry(0.42, 16).rotateX(-Math.PI / 2).translate(0, 0.02, 0),
  // Relik-indikator på klostrets klocktorn: gyllene vimpel, stång, klot och sken.
  relicFlagPole: new THREE.CylinderGeometry(0.025, 0.03, 0.65, 5).translate(0, 0.325, 0),
  relicFlagOrb: new THREE.OctahedronGeometry(0.075, 0).translate(0, 0.68, 0),
  relicFlag: (() => {
    const s = new THREE.Shape();
    s.moveTo(0, -0.18);
    s.lineTo(0.78, -0.13);
    s.lineTo(0.58, 0);
    s.lineTo(0.78, 0.13);
    s.lineTo(0, 0.18);
    s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: false }).translate(0, 0, -0.0175);
  })(),
  relicFlagGem: new THREE.OctahedronGeometry(0.065, 0).scale(1, 1, 0.55),
  relicBeaconGlow: new THREE.CircleGeometry(0.52, 16),
  /** Dammpuff vid katapultens nedslag (skalas till skaderadien). */
  impact: new THREE.RingGeometry(0.55, 1, 20).rotateX(-Math.PI / 2),
  impactDust: new THREE.CircleGeometry(0.75, 10).rotateX(-Math.PI / 2),
  ring: new THREE.RingGeometry(0.34, 0.44, 24).rotateX(-Math.PI / 2),
  ping: new THREE.RingGeometry(0.3, 0.42, 28).rotateX(-Math.PI / 2),
  bar: new THREE.PlaneGeometry(0.6, 0.07),
};

const MAT = {
  /** Guldet lyser lite av sig självt så att skrinet syns även i skugga. */
  relic: new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x3a2503 }),
  relicGem: new THREE.MeshLambertMaterial({ color: 0xc0392b, emissive: 0x6a1010 }),
  relicGlow: new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.35, depthWrite: false }),
  relicFlag: new THREE.MeshLambertMaterial({ color: 0xf5cb4c, emissive: 0x7a5508, flatShading: true }),
  relicBeaconGlow: new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.42, depthWrite: false }),
  ring: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false }),
  /** Fienden man granskar. */
  inspectRing: new THREE.MeshBasicMaterial({ color: 0xff5a4a, transparent: true, opacity: 0.85, depthWrite: false }),
  hoverRing: new THREE.MeshBasicMaterial({ color: 0xfff2a8, transparent: true, opacity: 0.7, depthWrite: false }),
  barBg: new THREE.MeshBasicMaterial({ color: 0x2b2620, depthTest: false }),
  barFill: new THREE.MeshBasicMaterial({ color: 0x7bd36b, depthTest: false }),
  barLow: new THREE.MeshBasicMaterial({ color: 0xe0604a, depthTest: false }),
  barBuild: new THREE.MeshBasicMaterial({ color: 0xffe08a, depthTest: false }),
  ghostOk: new THREE.MeshBasicMaterial({ color: 0x7dff9a, transparent: true, opacity: 0.45, depthWrite: false }),
  ghostBad: new THREE.MeshBasicMaterial({ color: 0xff6a5a, transparent: true, opacity: 0.45, depthWrite: false }),
};

interface UnitObj {
  root: THREE.Group;
  body: THREE.Group;
  ring: THREE.Mesh;
  bar: HealthBar;
  /** Modellen: sköter sin egen riktning och animation (se figures/). */
  figure: Figure;
  /** Ägaren, typen och kadaver-läget objektet skapades för (fåret byter färg, djuret faller, enheten uppgraderas). */
  owner: number;
  kind: UnitKind;
  carcass: boolean;
  /** Minnet av ett djur i dimman: ställningen är redan lagd. */
  still?: boolean;
}

interface BuildingObj {
  root: THREE.Group;
  /** Byggnadens modell, eller åkern (som böjs efter marken). */
  model: BuildingModel | null;
  farm: FarmModel | null;
  bar: HealthBar;
  /** Ägaren och epoken när modellen byggdes (byggnaderna byter utseende med epoken, som i AoE2, och färg när de omvänds). */
  owner: number;
  age: Age;
  /** Utseendet: spegelvänt hus, eller uppgraderingens nivå (torn, mur, port, borg). */
  look: number;
  /** Mur: vilka grannrutor som också är mur (1 = +x, 2 = −x, 4 = +z, 8 = −z). Modellen byggs om när den ändras. */
  mask: number;
  /** Markeringsram på marken runt grunden (skapas när byggnaden markeras första gången). */
  sel?: THREE.Mesh;
  /** Port: hur öppen den är (0..1). */
  gateOpen?: number;
  gateTime?: number;
  /** Kloster: guldvimpel och sken på klocktornet (syns bara när minst en relik finns i klostret). */
  relicIndicator?: THREE.Group;
}

/** Kamerans synfält (för att hoppa över enheter utanför bild), med plats för långa vapen och skuggor. */
const VIEW = new THREE.Frustum();
const VIEW_MATRIX = new THREE.Matrix4();
const VIEW_SPHERE = new THREE.Sphere(new THREE.Vector3(), 1.6);

class HealthBar {
  readonly group = new THREE.Group();
  private fill: THREE.Mesh;
  constructor() {
    const bg = new THREE.Mesh(GEO.bar, MAT.barBg);
    bg.scale.set(1.08, 1.6, 1);
    this.fill = new THREE.Mesh(GEO.bar, MAT.barFill);
    bg.renderOrder = 10;
    this.fill.renderOrder = 11;
    this.group.add(bg, this.fill);
  }
  set(frac: number, mat: THREE.Material): void {
    const f = Math.max(0, Math.min(1, frac));
    this.fill.scale.x = Math.max(0.001, f);
    this.fill.position.x = -0.3 * (1 - f);
    this.fill.material = mat;
  }
}

export class UnitsView {
  readonly root = new THREE.Group();
  private units = new Map<number, UnitObj>();
  private buildings = new Map<number, BuildingObj>();
  private arrowMeshes: THREE.Mesh[] = [];
  /** Stadshusens gårdar, som enheter kan gå på. */
  private yards: { tx: number; tz: number; size: number; y: number }[] = [];
  private impactMeshes: THREE.Group[] = [];
  private tcSel: THREE.Mesh[] = [];
  private ghostObj: THREE.Group | null = null;
  private ghostFarm: FarmModel | null = null;
  /** Vad spöket visar just nu (typ, epok, riktning), så att det bara byggs om när det behövs. */
  private ghostKey = '';
  /** Ägare som just har bytt epok (de gamla ritningarna slängs när alla byggnader är ombyggda). */
  private aged = new Set<number>();
  private wallGhosts: { g: THREE.Group; key: string }[] = [];
  private relicObjs: THREE.Group[] = [];
  private pingMeshes: THREE.Mesh[] = [];
  /**
   * Fog of war: syns punkten för spelaren? Fiender och djur i dimman ritas inte (egna alltid).
   * Null = allt syns.
   */
  sees: ((x: number, z: number) => boolean) | null = null;

  constructor(private world: World) {}

  setWorld(world: World): void {
    this.world = world;
    for (const o of this.units.values()) this.dropUnit(o);
    for (const o of this.buildings.values()) this.dropBuilding(o);
    this.units.clear();
    this.buildings.clear();
    this.syncGhost(null);
  }

  private dropUnit(o: UnitObj): void {
    this.root.remove(o.root);
    o.figure.dispose();
  }

  private dropBuilding(o: BuildingObj): void {
    this.root.remove(o.root);
    o.farm?.dispose();
    o.model?.dispose();
  }

  /** Ger modellen det den behöver veta den här bildrutan: läge, lutning, anfall, jobb och last. */
  private animate(u: Unit, o: UnitObj, x: number, z: number, time: number, relic: boolean): void {
    const map = this.world.map;
    // Markens lutning mäts en halv hästlängd fram och bak.
    const fx = Math.sin(u.facing) * 0.28;
    const fz = Math.cos(u.facing) * 0.28;
    const slope = Math.atan2(heightAt(map, x + fx, z + fz) - heightAt(map, x - fx, z - fz), 0.56);
    const { job, working, fighting } = this.activity(u);
    const def = UNIT_TYPES[u.kind];
    o.figure.update({
      x, z, facing: u.facing, time, slope,
      sinceAttack: Math.max(0, time - u.lastAttackAt), strike: this.world.meleeTuning.strikeDelay,
      cooldown: u.cooldown, cooldownTotal: def.cooldown, fighting,
      sinceHit: Math.max(0, time - u.lastHitAt),
      job, working, sinceWork: Math.max(0, time - u.lastWorkAt),
      carry: u.carry > 0.5 ? Math.min(1, u.carry / CARRY_CAPACITY) : 0, carryKind: u.carryKind,
      relic, deploy: u.deploy, manned: !!def.carries && this.world.riders(u).length > 0,
    });
  }

  /** Vad enheten gör just nu: jobbet (verktyget), om den arbetar på plats, och om den slåss. */
  private activity(u: Unit): { job: Job; working: boolean; fighting: boolean } {
    const o = u.order;
    if (o.type === 'attack' || o.type === 'raze') return { job: u.kind === 'villager' ? 'axe' : null, working: false, fighting: true };
    // Munken ber (omvänder eller helar) med lyfta händer.
    if (o.type === 'convert' || o.type === 'heal') return { job: null, working: false, fighting: this.world.time - u.lastAttackAt < 0.8 || (o.type === 'convert' && o.prayed > 0) };
    if (u.kind !== 'villager') return { job: null, working: false, fighting: false };
    switch (o.type) {
      case 'build': case 'mend':
        return { job: 'hammer', working: u.isBuilding, fighting: false };
      case 'farm':
        return { job: o.phase === 'return' ? null : 'hoe', working: o.phase === 'work', fighting: false };
      case 'gather': {
        const n = this.world.nodes[o.nodeId];
        const job: Job = !n || o.phase === 'return' ? null : n.kind === 'tree' ? (n.felled ? 'chop' : 'axe') : n.kind === 'berries' ? 'forage' : 'pick';
        return { job, working: o.phase === 'work', fighting: false };
      }
      case 'hunt': {
        const t = this.world.unitById(o.targetId);
        if (o.phase === 'return' || !t) return { job: null, working: false, fighting: false };
        if (t.carcass) return { job: 'knife', working: o.phase === 'work', fighting: false };
        return { job: t.kind === 'sheep' ? 'knife' : 'javelin', working: false, fighting: true };
      }
      default:
        return { job: null, working: false, fighting: false };
    }
  }

  /** Byggnadens mitt (pilar och kulor mot en byggnad). */
  private structureCentre(id: number): { x: number; z: number } | undefined {
    const s = this.world.producerById(id);
    return s && { x: midX(s), z: midZ(s) };
  }

  /** Höjden enheterna går på: marken, eller stadshusets gård (med en liten ramp i kanten). */
  private floorAt(x: number, z: number): number {
    const y = heightAt(this.world.map, x, z);
    for (const t of this.yards) {
      const edge = Math.min(x - t.tx, t.tx + t.size - x, z - t.tz, t.tz + t.size - z);
      if (edge > 0) return Math.max(y, y + (t.y - y) * Math.min(1, edge / 0.3));
    }
    return y;
  }

  sync(alpha: number, selection: Set<number>, hover: Set<number>, camera: THREE.Camera, ghost: Ghost | null, pings: Ping[], selectedBuildings: readonly number[] = [], inspected: number | null = null, aimed: ReadonlySet<number> = new Set()): void {
    const map = this.world.map;
    const time = this.world.time;
    WIND.value = time - (1 - alpha) * TICK_SECONDS;

    // --- Enheter ---
    const alive = new Set<number>();
    this.yards = [...map.objects, ...this.world.buildings].filter((o) => o.kind === 'townCenter').map((o) => ({ tx: o.tx, tz: o.tz, size: o.size, y: footprintHeight(map, o.tx, o.tz, o.size) + YARD }));
    const carriers = new Set<number>();
    for (const r of this.world.relics) if (r.carrier !== null) carriers.add(r.carrier);
    // Bara enheter i (eller strax utanför) bild animeras och ritas.
    camera.updateMatrixWorld();
    VIEW.setFromProjectionMatrix(VIEW_MATRIX.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    // Tiden mellan tickarna, så att animationen går mjukt och inte i 20 steg per sekund.
    const smoothTime = time - (1 - alpha) * TICK_SECONDS;
    const known = this.world.memory[PLAYER].structures();
    // Vilda djur i dimman står där spelaren senast såg dem.
    for (const u of this.world.memory[PLAYER].units()) {
      alive.add(u.id);
      let o = this.units.get(u.id);
      if (o && (o.owner !== u.owner || o.carcass !== u.carcass || o.kind !== u.kind)) {
        // Fåret fick ny ägare (halsbandets färg), djuret dog eller enheten uppgraderades (ny modell): bygg om.
        this.dropUnit(o);
        o = undefined;
      }
      if (!o) {
        o = createUnit(u.kind, u.owner, u.carcass, u.id);
        this.units.set(u.id, o);
        this.root.add(o.root);
      }
      // I ett skydd, eller en fiende/ett okänt djur i dimman: syns inte.
      // Vildsvin och hjortar (och deras kadaver) ligger kvar i dimman som de såg ut senast (som i AoE2).
      const inSight = u.owner === PLAYER || !this.sees || this.sees(u.x, u.z);
      o.root.visible = u.garrisonedIn === null && (inSight || this.world.canSeeUnit(PLAYER, u));
      if (!o.root.visible) {
        o.figure.sleep();
        continue;
      }
      const x = u.px + (u.x - u.px) * alpha;
      const z = u.pz + (u.z - u.pz) * alpha;
      const y = this.floorAt(x, z);
      o.root.position.set(x, y, z);
      VIEW_SPHERE.center.set(x, y + 0.5, z);
      const inView = VIEW.intersectsSphere(VIEW_SPHERE);
      if (inView !== (o.figure.root.parent !== null)) {
        if (inView) o.body.add(o.figure.root);
        else o.body.remove(o.figure.root);
      }
      // Minnet av ett djur rör sig inte: ställningen läggs en gång.
      const still = inView && !!u.remembered;
      if (inView && !(still && o.still)) this.animate(u, o, x, z, smoothTime, carriers.has(u.id));
      else if (!inView) o.figure.sleep();
      o.still = still;
      if (u.carcass) {
        // Kadaver: ingen hälsostapel. Krymper lite när maten tar slut.
        const left = Math.max(0, u.food) / (UNIT_TYPES[u.kind].food ?? 100);
        o.body.scale.setScalar(0.75 + 0.25 * left);
        const selected = selection.has(u.id);
        o.ring.visible = selected || hover.has(u.id);
        o.ring.material = selected ? MAT.ring : MAT.hoverRing;
        o.bar.group.visible = false;
        continue;
      }

      const selected = selection.has(u.id);
      const looked = u.id === inspected || aimed.has(u.id);
      o.ring.visible = selected || looked || hover.has(u.id);
      o.ring.material = selected ? MAT.ring : looked ? MAT.inspectRing : MAT.hoverRing;

      const frac = u.hp / this.world.stats(u.owner, u.kind).hp;
      o.bar.group.visible = inSight && (selected || looked || frac < 1 || u.kind === 'dummy');
      if (o.bar.group.visible) {
        o.bar.set(frac, frac < 0.35 ? MAT.barLow : MAT.barFill);
        o.bar.group.quaternion.copy(camera.quaternion);
      }
    }
    for (const [id, o] of this.units) {
      if (!alive.has(id)) {
        this.dropUnit(o);
        this.units.delete(id);
      }
    }

    // --- Byggnader ---
    // Bara det spelaren känner till: det som står i dimman ser ut som när det senast syntes.
    const buildings = known.filter((b) => b.id >= 0);
    const aliveB = new Set<number>();
    // Murrutor per ägare, så att varje murbit kan kopplas ihop med sina grannar.
    const size = this.world.map.size;
    const wallAt = new Map<number, number>();
    // Portar räknas som mur, så att murbitarna går ända fram till porten.
    for (const b of buildings) if (BUILDING_TYPES[b.kind].wall || BUILDING_TYPES[b.kind].gate) for (const t of tilesOf(b)) wallAt.set(t.z * size + t.x, b.owner);
    const rebuildUntil = performance.now() + 8;
    const lagging = new Set<number>();
    for (const b of buildings) {
      aliveB.add(b.id);
      let o = this.buildings.get(b.id);
      const mask = BUILDING_TYPES[b.kind].wall ? wallMask(b.tx, b.tz, size, (i) => wallAt.get(i) === b.owner) : BUILDING_TYPES[b.kind].gate ? gateAxisMask(b.gateAxis) : 0;
      const look = buildingLook(b);
      if (o && (o.age !== b.age || o.mask !== mask || o.owner !== b.owner || o.look !== look)) {
        // Ägaren har avancerat (ny epoks stil) eller muren har fått nya grannar: bygg om modellen.
        // Bara några millisekunder per bildruta, så att epokbytet inte hackar: resten byts strax efter.
        if (o.mask === mask && o.owner === b.owner && performance.now() > rebuildUntil) lagging.add(b.owner);
        else {
          if (o.age !== b.age) this.aged.add(b.owner);
          this.dropBuilding(o);
          o = undefined;
        }
      }
      if (!o) {
        o = createBuildingObj(this.world, b, mask, look, structureHeight(this.world.map, b));
        this.buildings.set(b.id, o);
        this.root.add(o.root);
      }
      const p = b.progress;
      o.farm?.setState(p, (b.food ?? 0) / (b.foodMax ?? FARM_FOOD));
      if (o.model) {
        // Under bygge läggs bitarna en i taget, med ställning runt om.
        o.model.setProgress(p);
        // Hålen följer hälsan (i dimman: den hälsa man såg senast).
        o.model.setDamage(p < 1 ? 0 : 1 - b.hp / b.maxHp, b.id + 1, settings.structureHoles);
        if (o.model.doors.length) this.animateGate(b, o, o.model, p, time);
        if (p >= 1 && b.inSight) for (const sp of o.model.spinners) sp.rotation.z = time * 0.9;
      }
      if (o.relicIndicator) {
        // Visas bara när klostret är färdigt och har minst en relik.
        const hasRelic = p >= 1 && b.relics > 0;
        o.relicIndicator.visible = hasRelic;
        if (hasRelic) {
          const flag = o.relicIndicator.getObjectByName('flag');
          if (flag) flag.rotation.y = Math.sin(time * 3.0 + b.id) * 0.22;
          const glow = o.relicIndicator.getObjectByName('glow');
          if (glow) {
            glow.quaternion.copy(camera.quaternion);
            glow.scale.setScalar(0.88 + 0.16 * Math.sin(time * 2.6 + b.id));
          }
        }
      }
      const isSel = selectedBuildings.includes(b.id);
      if (isSel && !o.sel) o.sel = createBuildingSelection(b.size, b.gateAxis);
      if (o.sel) {
        if (isSel && !o.sel.parent) o.root.add(o.sel);
        if (!isSel && o.sel.parent) o.root.remove(o.sel);
      }
      o.bar.group.visible = p < 1;
      if (p < 1) {
        o.bar.set(p, MAT.barBuild);
        o.bar.group.quaternion.copy(camera.quaternion);
      }
    }
    for (const [id, o] of this.buildings) {
      if (!aliveB.has(id)) {
        this.dropBuilding(o);
        this.buildings.delete(id);
      }
    }
    for (const owner of this.aged) {
      // En byggnad i dimman kan ha kvar sin gamla epok: då behövs formen fortfarande.
      if (lagging.has(owner) || known.some((b) => b.owner === owner && b.age !== this.world.age[owner])) continue;
      forgetOldAges(owner, this.world.age[owner]);
      this.aged.delete(owner);
    }

    // --- Reliker: på marken (där spelaren har utforskat) och på klostrets trappa ---
    this.syncRelics(time, known);

    // --- Spökbyggnad ---
    const wallGhost = !!ghost && !!BUILDING_TYPES[ghost.kind].wall;
    this.syncWallGhost(wallGhost ? ghost!.kind : null, wallGhost ? ghost!.tiles : []);
    this.syncGhost(wallGhost ? null : ghost);

    // --- Pilar i luften: båge från skytten till målet ---
    const projs = this.world.projectiles;
    while (this.arrowMeshes.length < projs.length) {
      const m = new THREE.Mesh(MISSILES.arrow, FIGURE_MATERIAL);
      m.castShadow = true;
      this.arrowMeshes.push(m);
      this.root.add(m);
    }
    this.arrowMeshes.forEach((m, i) => {
      const p = projs[i];
      const x = p ? p.px + (p.x - p.px) * alpha : 0;
      const z = p ? p.pz + (p.z - p.pz) * alpha : 0;
      m.visible = !!p && !p.wait && (p.owner === PLAYER || !this.sees || this.sees(x, z));
      if (!p || !m.visible) return;
      m.material = p.hot ? HOT_MATERIAL : FIGURE_MATERIAL;
      if (p.mode === 'bolt') {
        // Ballistans bult: nästan rak bana i axelhöjd.
        m.geometry = MISSILES.bolt;
        m.scale.setScalar(1);
        m.position.set(x, heightAt(map, x, z) + 0.5, z);
        m.rotation.set(0, Math.atan2(p.dx ?? 0, p.dz ?? 1), 0);
        return;
      }
      const cannon = p.shooter === 'cannon';
      if (p.mode === 'ground' && !cannon) {
        // Stenen går i en hög båge och snurrar.
        m.geometry = p.hot ? MISSILES.hotStone : MISSILES.stone;
        m.scale.setScalar(settings.stoneSize);
        m.position.set(x, stoneHeight(map, p, x, z), z);
        m.rotation.set(0, Math.atan2(p.x - p.px, p.z - p.pz), 0);
        m.rotateX(time * 6);
        return;
      }
      m.scale.setScalar(1);
      m.geometry = cannon ? MISSILES.ball : p.shooter === 'skirmisher' || p.shooter === 'eliteSkirmisher' || p.shooter === 'villager' ? MISSILES.javelin : MISSILES.arrow;
      // Punkten den flyger mot: nedslaget, platsen där målet stod (utan siktlära), enheten eller byggnadens mitt.
      const t = p.tx !== undefined && p.tz !== undefined ? { x: p.tx, z: p.tz } : this.world.unitById(p.targetId) ?? this.structureCentre(p.targetId);
      const done = Math.hypot(x - p.fromX, z - p.fromZ);
      const left = t ? Math.hypot(t.x - x, t.z - z) : 0;
      const f = done / Math.max(0.01, done + left);
      // Kulor och pilar går i en låg båge (från tak/torntopp när fromY är satt).
      const arc = Math.sin(f * Math.PI) * (cannon ? Math.min(0.5, (done + left) * 0.07) : Math.min(1.2, (done + left) * 0.18));
      const endY = cannon ? 0.35 : 0.55;
      const baseY = p.fromY !== undefined ? p.fromY * (1 - f) + endY * f : endY;
      m.position.set(x, heightAt(map, x, z) + baseY + arc, z);
      const dx = p.x - p.px;
      const dz = p.z - p.pz;
      m.rotation.set(0, Math.atan2(dx, dz), 0);
      if (cannon) m.rotateX(time * 6); // kulan snurrar
      else m.rotateX(-Math.cos(f * Math.PI) * 0.6 + (p.fromY !== undefined ? 0.35 : 0)); // näsan upp i början, ner på slutet
    });

    // --- Katapultens nedslag: en ring som växer till skaderadien och ett dammoln som tonar bort ---
    const impacts = this.world.impacts;
    while (this.impactMeshes.length < impacts.length) {
      const ring = new THREE.Mesh(GEO.impact, new THREE.MeshBasicMaterial({ color: 0xf3e3c3, transparent: true, depthWrite: false }));
      const dust = new THREE.Mesh(GEO.impactDust, new THREE.MeshBasicMaterial({ color: 0xb89d77, transparent: true, depthWrite: false }));
      ring.renderOrder = 3;
      dust.renderOrder = 3;
      const g = new THREE.Group();
      g.add(ring, dust);
      this.impactMeshes.push(g);
      this.root.add(g);
    }
    this.impactMeshes.forEach((g, i) => {
      const im = impacts[i];
      g.visible = !!im && (!this.sees || this.sees(im.x, im.z));
      if (!im || !g.visible) return;
      const k = Math.min(1, (time - im.time) / 0.8);
      g.position.set(im.x, heightAt(map, im.x, im.z) + 0.06, im.z);
      const [ring, dust] = g.children as THREE.Mesh[];
      (ring.material as THREE.MeshBasicMaterial).color.setHex(im.hot ? 0xffa23c : 0xf3e3c3);
      ring.scale.setScalar(im.radius * (0.5 + 0.6 * k));
      (ring.material as THREE.MeshBasicMaterial).opacity = 0.75 * (1 - k);
      dust.scale.setScalar(im.radius * (0.6 + 0.5 * k));
      (dust.material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - k) * (1 - k);
    });

    // --- Markerat stadshus (samlingsplatsen ritas av RallyLines) ---
    // Alla markerade stadshus (TC-kortet markerar alla på en gång) får en ram.
    const tcs = known.filter((b) => b.id < 0 && selectedBuildings.includes(b.id));
    while (this.tcSel.length < tcs.length) {
      const m = createBuildingSelection(tcs[this.tcSel.length].size);
      this.tcSel.push(m);
      this.root.add(m);
    }
    this.tcSel.forEach((m, i) => {
      const tc = tcs[i];
      m.visible = !!tc;
      if (tc) m.position.set(midX(tc), footprintHeight(this.world.map, tc.tx, tc.tz, tc.size) + 0.04, midZ(tc));
    });

    // --- Order-markeringar ---
    const now = performance.now();
    while (this.pingMeshes.length < pings.length) {
      const m = new THREE.Mesh(GEO.ping, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
      this.pingMeshes.push(m);
      this.root.add(m);
    }
    this.pingMeshes.forEach((m, i) => {
      const p = pings[i];
      m.visible = !!p;
      if (!p) return;
      const t = (now - p.at) / 700;
      m.position.set(p.x, heightAt(map, p.x, p.z) + 0.05, p.z);
      m.scale.setScalar(1.6 - t);
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.color.setHex(p.color);
      mat.opacity = 1 - t;
    });
  }

  /**
   * Reliker som ligger på marken syns när rutan är utforskad (som fyndigheter), med ett pulserande sken.
   * Reliker i ett kloster står på rad framför klostret. Burna reliker ritas av munken.
   */
  private syncRelics(time: number, known: readonly KnownStructure[]): void {
    const map = this.world.map;
    // På marken där spelaren har hittat dem, och framför klostren (framsidan är +z, i rader om fem).
    const at: { x: number; z: number; id: number; glow: boolean }[] = this.world.memory[PLAYER].relics().map((r) => ({ ...r, glow: true }));
    for (const b of known) {
      for (let k = 0; k < b.relics; k++) at.push({ x: b.tx + 0.55 + (k % 5) * ((b.size - 1.1) / 4), z: b.tz + b.size + 0.25 + Math.floor(k / 5) * 0.4, id: b.id + k, glow: false });
    }
    let i = 0;
    for (const r of at) {
      const { x, z, glow } = r;
      while (this.relicObjs.length <= i) {
        const g = createRelicModel(true);
        this.root.add(g);
        this.relicObjs.push(g);
      }
      const g = this.relicObjs[i++];
      g.visible = true;
      g.scale.setScalar(glow ? 1 : 0.8);
      g.position.set(x, heightAt(map, x, z), z);
      g.rotation.y = r.id * 1.3;
      const disc = g.getObjectByName('glow');
      if (disc) {
        disc.visible = glow;
        disc.scale.setScalar(0.85 + 0.15 * Math.sin(time * 2.4 + r.id));
      }
    }
    for (; i < this.relicObjs.length; i++) this.relicObjs[i].visible = false;
  }

  /** Murens spöke: en genomskinlig murbit per ruta i raden (grön = läggs ut, röd = går inte/räcker inte). */
  private syncWallGhost(kind: BuildingKind | null, tiles: { tx: number; tz: number; ok: boolean }[]): void {
    while (this.wallGhosts.length < tiles.length) {
      const g = new THREE.Group();
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), MAT.ghostOk);
      plate.position.y = 0.03;
      g.add(plate);
      this.root.add(g);
      this.wallGhosts.push({ g, key: '' });
    }
    const w = this.world;
    const size = w.map.size;
    const own = new Set(tiles.map((t) => t.tz * size + t.tx));
    if (kind) for (const b of w.buildings) if (b.owner === PLAYER && (BUILDING_TYPES[b.kind].wall || BUILDING_TYPES[b.kind].gate)) for (const t of tilesOf(b)) own.add(t.z * size + t.x);
    this.wallGhosts.forEach((o, i) => {
      const t = tiles[i];
      o.g.visible = !!t;
      if (!t || !kind) return;
      o.g.position.set(t.tx + 0.5, footprintHeight(w.map, t.tx, t.tz, 1) + 0.02, t.tz + 0.5);
      const mask = wallMask(t.tx, t.tz, size, (k) => own.has(k));
      const key = `${kind},${mask},${w.age[PLAYER]},${t.ok}`;
      if (key === o.key) return;
      o.key = key;
      if (o.g.children[1]) o.g.remove(o.g.children[1]);
      const m = createBuilding(kind, PLAYER, w.age[PLAYER], mask).root;
      makeGhost(m);
      tintGhost(m, t.ok);
      o.g.add(m);
      (o.g.children[0] as THREE.Mesh).material = t.ok ? MAT.ghostOk : MAT.ghostBad;
    });
  }

  /** Byggnadens modell (elden slår ut ur dess hål). */
  modelOf(id: number): BuildingModel | undefined {
    return this.buildings.get(id)?.model ?? undefined;
  }

  /** Porten öppnas när egna enheter är nära (färdig och inte låst), annars stängs den. */
  private animateGate(b: KnownStructure, o: BuildingObj, m: BuildingModel, p: number, time: number): void {
    if (m.lock) m.lock.visible = !!b.locked && p >= 1;
    // I dimman står dörrarna som de stod när porten senast syntes.
    if (!b.inSight) return;
    const near = p >= 1 && !b.locked && this.world.units.some(
      (u) => u.owner === b.owner && u.garrisonedIn === null && !u.carcass && u.hp > 0 && nearGate(b, u),
    );
    const dt = Math.min(0.1, Math.max(0, time - (o.gateTime ?? time)));
    o.gateTime = time;
    const target = near ? 1 : 0;
    const cur = o.gateOpen ?? 0;
    o.gateOpen = cur + Math.sign(target - cur) * Math.min(Math.abs(target - cur), dt * 3);
    const a = easeOut(o.gateOpen) * 1.4;
    for (const d of m.doors) d.pivot.rotation.y = d.side * -a;
  }

  /** Byggnaden man håller på att placera: en genomskinlig modell, grön när den får stå där och annars röd. */
  private syncGhost(ghost: Ghost | null): void {
    const w = this.world;
    const axis = gateAxisMask(ghost?.gateAxis);
    // Åkern böjs efter marken, så den byggs om när den flyttas till en ny ruta.
    const key = ghost ? [ghost.kind, w.age[PLAYER], axis, ...(ghost.kind === 'farm' ? [ghost.tx, ghost.tz] : [])].join() : '';
    if (key !== this.ghostKey) {
      if (this.ghostObj) this.root.remove(this.ghostObj);
      this.ghostFarm?.dispose();
      this.ghostFarm = null;
      this.ghostObj = null;
      this.ghostKey = key;
      if (ghost) {
        const s = BUILDING_TYPES[ghost.kind].size;
        const g = new THREE.Group();
        if (ghost.kind === 'farm') {
          this.ghostFarm = new FarmModel(s, PLAYER, w.map, ghost.tx + s / 2, ghost.tz + s / 2, footprintHeight(w.map, ghost.tx, ghost.tz, s));
          g.add(this.ghostFarm.root);
        } else g.add(createBuilding(ghost.kind, PLAYER, w.age[PLAYER], axis).root);
        makeGhost(g);
        // Rutorna byggnaden täcker, som en platta.
        const rect = { tx: 0, tz: 0, size: s, gateAxis: ghost.gateAxis };
        const plate = new THREE.Group();
        for (const t of tilesOf(rect)) {
          const q = new THREE.Mesh(GEO.plate, MAT.ghostOk);
          q.position.set(t.x + 0.5 - midX(rect), 0, t.z + 0.5 - midZ(rect));
          plate.add(q);
        }
        plate.name = 'plate';
        plate.position.y = 0.03;
        g.add(plate);
        this.ghostObj = g;
        this.root.add(g);
      }
    }
    if (!ghost || !this.ghostObj) return;
    const rect = { tx: ghost.tx, tz: ghost.tz, size: BUILDING_TYPES[ghost.kind].size, gateAxis: ghost.gateAxis };
    this.ghostObj.position.set(midX(rect), structureHeight(w.map, rect) + 0.02, midZ(rect));
    tintGhost(this.ghostObj, ghost.valid);
    for (const q of this.ghostObj.getObjectByName('plate')!.children) (q as THREE.Mesh).material = ghost.valid ? MAT.ghostOk : MAT.ghostBad;
  }
}

/** Hälsostapelns höjd per enhetstyp. */
const BAR_Y: Record<UnitKind, number> = {
  villager: 0.92, swordsman: 0.98, spearman: 0.98, archer: 0.96, skirmisher: 0.96, scout: 1.3, knight: 1.45, dummy: 0.95,
  longswordsman: 1.05, twoHandedSwordsman: 1.06, champion: 1.14, pikeman: 1.05, halberdier: 1.05, crossbowman: 0.96, eliteSkirmisher: 1.0, lightCavalry: 1.35, monk: 0.95,
  mangonel: 1.2, scorpion: 1.0, trebuchet: 1.9, ram: 1.25, cappedRam: 1.25, siegeRam: 1.3,
  drabant: 1.1, eliteDrabant: 1.15, petard: 0.98,
  sheep: 0.65, deer: 1.12, boar: 0.78,
};

function createUnit(kind: UnitKind, owner: number, carcass = false, id = 0): UnitObj {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  let relic: THREE.Group | null = null;
  if (kind === 'monk') {
    // Reliken bärs framför bröstet.
    relic = createRelicModel(false);
    relic.scale.setScalar(0.9);
    relic.visible = false;
  }
  // Djur utan ägare har ingen lagfärg.
  const wild = owner < 0 && isAnimal(kind);
  const figure = createFigure(kind, owner, wild ? undefined : TEAM_COLORS[owner] ?? TEAM_COLORS[0], id, carcass, relic);
  const ring = new THREE.Mesh(GEO.ring, MAT.ring);
  ring.position.y = 0.03;
  ring.renderOrder = 2;
  root.add(ring);
  const bar = new HealthBar();
  bar.group.position.y = BAR_Y[kind];
  bar.group.visible = false;
  root.add(bar.group);
  return { root, body, ring, bar, figure, owner, kind, carcass };
}

/** Reliken: gyllene skrin, med ett pulserande sken på marken när den ligger ute (glow). */
function createRelicModel(glow: boolean): THREE.Group {
  const g = new THREE.Group();
  const box = new THREE.Mesh(relicGeometry(), MAT.relic);
  box.castShadow = true;
  g.add(box);
  if (glow) {
    const disc = new THREE.Mesh(GEO.relicGlow, MAT.relicGlow);
    disc.name = 'glow';
    disc.renderOrder = 1;
    g.add(disc);
  }
  return g;
}

/**
 * Synlig relik-indikator på klostrets klocktorn: gyllene vimpel med röd ädelsten och ett pulserande
 * gyllene sken. Dold när klostret inte har någon relik.
 */
function createMonasteryRelicIndicator(): THREE.Group {
  const g = new THREE.Group();
  g.position.set(...MONASTERY_SPIRE);
  g.visible = false;

  const pole = new THREE.Mesh(GEO.relicFlagPole, MAT.relicFlag);
  const orb = new THREE.Mesh(GEO.relicFlagOrb, MAT.relicFlag);
  pole.castShadow = orb.castShadow = true;
  g.add(pole, orb);

  const flag = new THREE.Group();
  flag.name = 'flag';
  flag.position.set(0, 0.48, 0);
  const cloth = new THREE.Mesh(GEO.relicFlag, MAT.relicFlag);
  cloth.castShadow = true;
  const gemFront = new THREE.Mesh(GEO.relicFlagGem, MAT.relicGem);
  gemFront.position.set(0.28, 0, 0.02);
  const gemBack = new THREE.Mesh(GEO.relicFlagGem, MAT.relicGem);
  gemBack.position.set(0.28, 0, -0.02);
  flag.add(cloth, gemFront, gemBack);
  g.add(flag);

  const glow = new THREE.Mesh(GEO.relicBeaconGlow, MAT.relicBeaconGlow);
  glow.name = 'glow';
  glow.position.set(0, 0.68, 0);
  glow.renderOrder = 3;
  g.add(glow);

  return g;
}

/** Byggnadens utseende utöver epok och ägare: spegelvänt hus, tornets nivå, befäst mur och port, borgens skyttegångar. */
function buildingLook(b: KnownStructure): number {
  const upgraded = b.kind === 'tower' || b.kind === 'stoneWall' || b.kind === 'gate' || b.kind === 'castle';
  return upgraded ? b.level : b.id % buildingVariants(b.kind);
}

function createBuildingObj(world: World, b: KnownStructure, mask: number, look: number, baseY: number): BuildingObj {
  const root = new THREE.Group();
  const age = b.age;
  const cx = midX(b);
  const cz = midZ(b);
  root.position.set(cx, baseY, cz);
  // Åkern följer marken i stället för att ligga som en platt platå på den högsta punkten.
  const farm = b.kind === 'farm' ? new FarmModel(b.size, b.owner, world.map, cx, cz, baseY) : null;
  const model = farm ? null : createBuilding(b.kind, b.owner, age, mask, look);
  root.add((farm ?? model)!.root);
  const bar = new HealthBar();
  bar.group.scale.setScalar(buildBarScale(b.kind));
  bar.group.position.y = buildBarY(b.kind);
  root.add(bar.group);
  let relicIndicator: THREE.Group | undefined;
  if (b.kind === 'monastery') {
    relicIndicator = createMonasteryRelicIndicator();
    root.add(relicIndicator);
  }
  return { root, model, farm, bar, relicIndicator, owner: b.owner, age, look, mask };
}

/** Byggstapelns höjd över byggnaden (även avbryt-krysset i UI:t utgår från den). */
export function buildBarY(kind: BuildingKind): number {
  return kind === 'castle' ? 5 : kind === 'tower' || kind === 'bombardTower' ? 2.7 : kind === 'farm' ? 0.9 : kind === 'gate' ? 2.6 : kind === 'palisadeGate' ? 2.1 : BUILDING_TYPES[kind].wall ? 1.8 : 1.25 + BUILDING_TYPES[kind].size * 0.35;
}

/** Förloppsmätarens skala (bredd = 0.6 × skala). */
export function buildBarScale(kind: BuildingKind): number {
  return BUILDING_TYPES[kind].gate ? 2 : BUILDING_TYPES[kind].wall ? 1 : Math.max(1.4, BUILDING_TYPES[kind].size * 0.9);
}

/**
 * Vilka grannrutor muren hänger ihop med: 1 = +x, 2 = −x, 4 = +z, 8 = −z, och diagonalt 16 = (+,+), 32 = (−,+),
 * 64 = (+,−), 128 = (−,−). Diagonalt bara när de två angränsande sidorutorna är fria (annars bildas sneda
 * strävor i 90°-hörn).
 */
function wallMask(tx: number, tz: number, size: number, isWall: (index: number) => boolean): number {
  const at = (x: number, z: number) => x >= 0 && z >= 0 && x < size && z < size && isWall(z * size + x);
  const [e, w, s, n] = [at(tx + 1, tz), at(tx - 1, tz), at(tx, tz + 1), at(tx, tz - 1)];
  const se = !e && !s && at(tx + 1, tz + 1);
  const sw = !w && !s && at(tx - 1, tz + 1);
  const ne = !e && !n && at(tx + 1, tz - 1);
  const nw = !w && !n && at(tx - 1, tz - 1);
  return (e ? 1 : 0) | (w ? 2 : 0) | (s ? 4 : 0) | (n ? 8 : 0) | (se ? 16 : 0) | (sw ? 32 : 0) | (ne ? 64 : 0) | (nw ? 128 : 0);
}

/** Portens riktning som modellens mask: 0 = x, 1 = z, 2 och 3 = diagonalt. */
function gateAxisMask(axis: GateAxis | undefined): number {
  return axis === 'z' ? 1 : axis === 'd1' ? 2 : axis === 'd2' ? 3 : 0;
}

function easeOut(t: number): number {
  return 1 - (1 - t) * (1 - t);
}

/** Ramen runt en markerad port: lika lång som den, vriden åt samma håll. */
function createGateSelection(axis: GateAxis): THREE.Mesh {
  const [a, b] = [gateLength(gateAxisMask(axis)) / 2 + 0.12, 0.55];
  const w = 0.1;
  const box = <T extends THREE.Path>(p: T, x: number, y: number): T => {
    p.moveTo(-x, -y);
    p.lineTo(x, -y);
    p.lineTo(x, y);
    p.lineTo(-x, y);
    return p;
  };
  const shape = box(new THREE.Shape(), a + w, b + w);
  shape.holes.push(box(new THREE.Path(), a, b));
  const m = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), MAT.ring);
  m.rotation.y = gateTurn(gateAxisMask(axis));
  m.position.y = 0.04;
  m.renderOrder = 2;
  return m;
}

/** Fyrkantig ram på marken runt en markerad byggnad (en ring med fyra hörn, vriden 45°). */
function createBuildingSelection(size: number, gateAxis?: GateAxis): THREE.Mesh {
  if (gateAxis) return createGateSelection(gateAxis);
  const half = size / 2 + 0.12;
  const w = 0.1;
  const geo = new THREE.RingGeometry(half * Math.SQRT2, (half + w) * Math.SQRT2, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, MAT.ring);
  m.position.y = 0.04;
  m.renderOrder = 2;
  return m;
}

