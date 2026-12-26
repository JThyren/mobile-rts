// Datorstyrd motståndare (skriptad AI, i AoE2-AI:ns anda). Spelar med samma kommandon som spelaren
// (world.issue) och ser bara det dess egna enheter och byggnader ser (krigsdimma), med två undantag
// som en människa också vet: att kartan är spegelvänd (fiendens bas ligger mitt emot) och att enheter
// som dött är borta. Ingen Math.random: samma match ger samma spel (simuleringen är deterministisk).
//
// Varje "tanke" (några gånger per sekund) går den igenom:
//  1. Vad den ser av fienden (minne med tid, styrka och sammansättning).
//  2. Ekonomi: villagers hela tiden, lediga villagers till den resurs som behövs mest (får → bär → åkrar,
//     trä vid sågverk, guld/sten vid gruvläger), omfördelning efter epokens behov, hus i tid,
//     avlämningsbyggnader vid skog/bär/gruvor, fler stadshus i borgtiden.
//  3. Epoker: sparar till nästa epok när villagers och byggnadskrav finns.
//  4. Armé: produktionsbyggnader efter epok, enheter som kontrar det den sett, smedja, akademi, kloster och linjeuppgraderingar.
//  5. Strid: försvar av basen (villagers i skydd vid räder), samla armén, anfall när den är starkare,
//     reträtt när den förlorar, villagers som mål, sedan byggnaderna. Blidor mot borgar, munkar som helar och omvänder.
//  6. Mikro (svår): skyttar backar från fotfolk, katapulten siktar där fienden står tätast (och inte där de egna står).

import {
  UNIT_TYPES, BUILDING_TYPES, TECHS, TRAINS, RESEARCHES, RESOURCE_KINDS, AGE_UP_BUILDINGS,
  isMilitary, isAnimal, ageIndex, canAfford, repairPrice,
  type BuildingKind, type Cost, type ResourceKind, type Stock, type TechId, type UnitKind, type ProducerKind,
} from './defs';
import type { World, Unit, Building, Producer } from './world';
import { isBlocked } from './pathfinding';

export type AiLevel = 'easy' | 'normal' | 'hard';

interface LevelDef {
  /** Tickar mellan varje tanke (20 tickar = 1 s). */
  think: number;
  /** Tickar mellan mikro (0 = ingen mikro). */
  micro: number;
  /** Armén tränas alltid upp till så här många, även när det sparas till nästa epok. */
  minArmy: [number, number, number, number];
  /** Armén blir aldrig större än så här (per epok). */
  maxArmy: [number, number, number, number];
  /** Tidigast till nästa epok, i minuter (feodal, borg, imperie). */
  ageMinTime: [number, number, number];
  /** Mål för antal villagers per epok (mörk, feodal, borg, imperie). */
  vills: [number, number, number, number];
  /** Avancera vid så här många villagers (feodal, borg, imperie). */
  ageAt: [number, number, number];
  /** Minsta arméstyrka för att anfalla, per epok. */
  attackMin: [number, number, number, number];
  /** Kontrar det den sett av fiendens armé. */
  counters: boolean;
  /** Bygger fler stadshus i borgtiden. */
  extraTcs: number;
  /** Fler produktionsbyggnader per villager. */
  production: number;
}

const LEVELS: Record<AiLevel, LevelDef> = {
  easy: { think: 40, micro: 0, minArmy: [0, 3, 8, 12], maxArmy: [2, 10, 20, 28], ageMinTime: [8, 18, 30], vills: [17, 24, 30, 32], ageAt: [16, 24, 999], attackMin: [999, 90, 150, 200], counters: false, extraTcs: 0, production: 0.5 },
  normal: { think: 20, micro: 0, minArmy: [0, 6, 14, 20], maxArmy: [5, 40, 120, 200], ageMinTime: [0, 0, 0], vills: [20, 30, 48, 55], ageAt: [19, 28, 50], attackMin: [999, 70, 150, 220], counters: true, extraTcs: 1, production: 0.8 },
  hard: { think: 8, micro: 5, minArmy: [0, 8, 18, 25], maxArmy: [8, 200, 200, 200], ageMinTime: [0, 0, 0], vills: [22, 36, 72, 85], ageAt: [19, 30, 60], attackMin: [999, 55, 140, 220], counters: true, extraTcs: 2, production: 1 },
};

/** Vad AI:n minns om en fiendeenhet den sett. */
interface Seen {
  kind: UnitKind;
  x: number;
  z: number;
  t: number;
}

type ArmyState = 'home' | 'attack' | 'defend' | 'retreat';
type Job = ResourceKind | 'build' | 'idle' | 'hidden' | 'other';

const ECO_TECHS: { tech: TechId; when: (ai: Ai) => boolean }[] = [
  { tech: 'loom', when: (ai) => ai.vills.length >= 17 || ai.underAttack },
  { tech: 'wheelbarrow', when: (ai) => ai.vills.length >= 22 },
  { tech: 'doubleBitAxe', when: (ai) => ai.jobCount.wood >= 5 },
  { tech: 'horseCollar', when: (ai) => ai.farmCount >= 4 },
  { tech: 'goldMining', when: (ai) => ai.jobCount.gold >= 6 },
  { tech: 'handCart', when: (ai) => ai.vills.length >= 35 },
  { tech: 'bowSaw', when: (ai) => ai.jobCount.wood >= 10 },
  { tech: 'heavyPlow', when: (ai) => ai.farmCount >= 10 },
  { tech: 'goldShaft', when: (ai) => ai.jobCount.gold >= 10 },
  { tech: 'stoneMining', when: (ai) => ai.jobCount.stone >= 4 },
];

/** Smedjans uppgraderingar per klass, i ordning. */
const SMITH: { tech: TechId; cls: 'infantry' | 'archer' | 'cavalry' | 'melee' }[] = [
  { tech: 'fletching', cls: 'archer' },
  { tech: 'forging', cls: 'melee' },
  { tech: 'scaleBarding', cls: 'cavalry' },
  { tech: 'scaleMail', cls: 'infantry' },
  { tech: 'paddedArmor', cls: 'archer' },
  { tech: 'bodkinArrow', cls: 'archer' },
  { tech: 'ironCasting', cls: 'melee' },
  { tech: 'chainBarding', cls: 'cavalry' },
  { tech: 'chainMail', cls: 'infantry' },
  { tech: 'leatherArmor', cls: 'archer' },
  { tech: 'bracer', cls: 'archer' },
  { tech: 'blastFurnace', cls: 'melee' },
  { tech: 'plateBarding', cls: 'cavalry' },
  { tech: 'plateMail', cls: 'infantry' },
  { tech: 'ringArmor', cls: 'archer' },
];

const LINE_UPS: TechId[] = ['crossbowmanUp', 'eliteSkirmisherUp', 'pikemanUp', 'longswordsmanUp', 'lightCavalryUp', 'eliteDrabantUp', 'twoHandedSwordsmanUp', 'championUp', 'halberdierUp'];
/** Kasernens tekniker: värda priset när det finns så här många som har nytta av dem. */
const FOOT_TECHS: { tech: TechId; min: number }[] = [{ tech: 'squires', min: 6 }, { tech: 'gambesons', min: 6 }, { tech: 'arson', min: 8 }];
/** Murbräckorna är få: deras uppgraderingar lönar sig från två. */
const RAM_UPS: TechId[] = ['cappedRamUp', 'siegeRamUp'];

/** Akademins och klostrets uppgraderingar, i ordning. Villkoren håller dem borta tills det finns något som har nytta av dem. */
const LATE_TECHS: { tech: TechId; when: (ai: Ai) => boolean }[] = [
  { tech: 'ballistics', when: (ai) => ai.ranged >= 5 },
  { tech: 'treadmillCrane', when: (ai) => ai.vills.length >= 40 },
  { tech: 'chemistry', when: (ai) => ai.ranged >= 8 },
  { tech: 'siegeEngineers', when: (ai) => ai.siege >= 3 },
  { tech: 'masonry', when: (ai) => ai.vills.length >= 48 && ai.rich('food', 'wood') },
  { tech: 'architecture', when: (ai) => ai.rich('food', 'wood') },
  { tech: 'hoardings', when: (ai) => ai.rich('food', 'wood') },
  { tech: 'sanctity', when: (ai) => ai.monks.length >= 2 && ai.rich('gold') },
  { tech: 'fervor', when: (ai) => ai.monks.length >= 2 && ai.rich('gold') },
  { tech: 'blockPrinting', when: (ai) => ai.monks.length >= 3 && ai.rich('gold') },
  { tech: 'illumination', when: (ai) => ai.monks.length >= 3 && ai.rich('gold') },
  { tech: 'devotion', when: (ai) => ai.enemyMonks >= 2 },
  { tech: 'faith', when: (ai) => ai.enemyMonks >= 3 && ai.rich('gold') },
];

const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

export class Ai {
  private lv: LevelDef;
  private ticks = 0;
  private readonly enemy: number;
  // --- Läget, uppdaterat varje tanke (publikt för uppgraderingsvillkoren och AI-matcherna) ---
  vills: Unit[] = [];
  army: Unit[] = [];
  jobCount: Record<Job, number> = { food: 0, wood: 0, gold: 0, stone: 0, build: 0, idle: 0, hidden: 0, other: 0 };
  farmCount = 0;
  /** Sparar till nästa epok: armén hålls mindre så länge, annars äter ersättarna upp maten och epoken kommer aldrig. */
  private saving = false;
  monks: Unit[] = [];
  /** Egna skyttar och belägringsvapen, och fiendens munkar som setts. */
  ranged = 0;
  siege = 0;
  enemyMonks = 0;
  underAttack = false;
  state: ArmyState = 'home';
  // --- Minne ---
  private seen = new Map<number, Seen>();
  private home = { x: 0, z: 0 };
  private enemyGuess = { x: 0, z: 0 };
  /** Riktning hemifrån mot fienden (enhetsvektor). */
  private dir = { x: 0, z: 1 };
  private staging = { x: 0, z: 0 };
  private attackers = new Set<number>();
  private attackTarget: { x: number; z: number } | null = null;
  private attackStartPower = 0;
  private lastEnemyNearTarget = 0;
  private retreatUntil = 0;
  private lastThreat = -1e9;
  private kiteUntil = new Map<number, number>();
  private herded = new Set<number>();
  /** Det som finns kvar efter köp och reservationer (det som sparas till något viktigare). */
  private avail: Stock = { food: 0, wood: 0, gold: 0, stone: 0 };
  /** Det som finns kvar efter köp (utan reservationer): armén får ta härifrån tills den har sin minsta storlek. */
  private raw: Stock = { food: 0, wood: 0, gold: 0, stone: 0 };
  private lastTrade = -1e9;
  private lastRebalance = -1e9;
  private nodeCrowd = new Map<number, number>();
  /** Fiendens byggnader som den känner till (utforskad mark), utan murar och åkrar. */
  private sites: Producer[] = [];
  private treeCache: { at: number; ids: number[] } = { at: -1e9, ids: [] };
  private started = false;

  /**
   * battle = stridslabbet: ingen ekonomi, bara strid. Armén går mot närmaste fiende och slåss
   * med svår nivås mikro (skyttar backar, katapulter siktar).
   */
  constructor(readonly owner: number, level: AiLevel = 'hard', readonly battle = false) {
    this.lv = LEVELS[level];
    this.enemy = owner === 0 ? 1 : 0;
  }

  /** Byt svårighetsgrad mitt i matchen (inställningen). */
  setLevel(level: AiLevel): void {
    this.lv = LEVELS[level];
  }

  update(w: World): void {
    this.ticks++;
    if (this.battle) {
      this.battleUpdate(w);
      return;
    }
    if (!this.started) this.start(w);
    if (this.lv.micro && this.ticks % this.lv.micro === 0) this.micro(w);
    if (this.ticks % this.lv.think !== 0) return;
    this.observe(w);
    this.avail = { ...w.stock[this.owner] };
    this.raw = { ...w.stock[this.owner] };
    // Turordningen är prioriteten: det som kommer först får resurserna först.
    this.villagerProduction(w);
    this.assignVillagers(w);
    this.finishBuildings(w);
    this.repairs(w);
    this.houses(w);
    this.ageUp(w);
    this.dropSites(w);
    this.ecoTechs(w);
    this.militaryBuildings(w);
    if (!this.smithFirst(w)) this.lineFirst(w);
    this.trainArmy(w);
    this.militaryTechs(w);
    this.lateTechs(w);
    this.townCenters(w);
    this.relics(w);
    this.monkWork(w);
    this.trade(w);
    this.herdSheep(w);
    if (this.ticks % (this.lv.think * 2) === 0) this.armyControl(w);
  }

  /** Läget som text (för AI-matcherna och felsökning). */
  status(w: World): string {
    const o = this.owner;
    const j = this.jobCount;
    return `${w.age[o]} vill ${this.vills.length} (🍖${j.food} 🪵${j.wood} 🪙${j.gold} 🪨${j.stone} 🔨${j.build} 💤${j.idle} 🛖${j.hidden}) armé ${this.army.length} (${Math.round(this.power(w, this.army))}) ${this.state} · ${Object.entries(w.stock[o]).map(([k, v]) => `${k[0]}${Math.round(v)}`).join(' ')} · pop ${w.popUsed(o)}/${w.popCap(o)}`;
  }

  // ---------- Stridslabbet ----------

  private battleUpdate(w: World): void {
    if (this.ticks % 5 === 0) this.micro(w);
    if (this.ticks % 10 !== 1) return;
    this.observe(w);
    // Villagers slåss också i labbet (de räknas som armé här).
    const fighters = [...this.army, ...this.vills.filter((v) => v.garrisonedIn === null)];
    const enemies = w.units.filter((e) => e.owner === this.enemy && e.hp > 0 && e.garrisonedIn === null && !isAnimal(e.kind) && e.kind !== 'dummy');
    if (!enemies.length) return;
    const c = this.center(fighters);
    // Mål: fiendens närmaste klump (mitten av de fiender som står närmast vår mitt).
    enemies.sort((a, b) => dist(a, c) - dist(b, c) || a.id - b.id);
    const near = enemies.slice(0, Math.max(3, Math.ceil(enemies.length / 3)));
    const goal = this.center(near);
    for (const u of fighters) {
      if (u.order.type === 'attack' || (this.kiteUntil.get(u.id) ?? 0) > w.time) continue;
      // Den som kommit fram utan att hitta något går mot närmaste fiende i stället.
      const to = dist(u, goal) < 3 ? enemies.reduce((m, e) => (dist(e, u) < dist(m, u) ? e : m), enemies[0]) : goal;
      if (u.order.type === 'move' && u.order.attackMove && Math.hypot(u.order.x - to.x, u.order.z - to.z) < 3) continue;
      w.issue({ type: 'move', unitIds: [u.id], x: to.x, z: to.z, attackMove: true });
    }
  }

  // ---------- Start ----------

  private start(w: World): void {
    this.started = true;
    const tc = w.townCenters(this.owner)[0];
    if (tc) this.home = { x: tc.tx + tc.size / 2, z: tc.tz + tc.size / 2 };
    const n = w.map.size;
    // Kartan är spegelvänd: fiendens bas ligger mitt emot (det vet en människa också).
    this.enemyGuess = { x: n - this.home.x, z: n - this.home.z };
    const dx = this.enemyGuess.x - this.home.x;
    const dz = this.enemyGuess.z - this.home.z;
    const l = Math.hypot(dx, dz) || 1;
    this.dir = { x: dx / l, z: dz / l };
    this.staging = { x: this.home.x + this.dir.x * 8, z: this.home.z + this.dir.z * 8 };
    const mine = w.units.filter((u) => u.owner === this.owner);
    for (const u of mine) if (u.kind !== 'villager' && !isAnimal(u.kind)) w.issue({ type: 'setStance', unitIds: [u.id], stance: 'aggressive' });
    const scout = mine.find((u) => u.kind === 'scout');
    if (scout) w.issue({ type: 'autoScout', unitIds: [scout.id], on: true });
    if (tc) w.issue({ type: 'setAuto', unitIds: [], owner: this.owner, producerId: tc.id, on: true });
  }

  // ---------- Läget ----------

  private observe(w: World): void {
    const o = this.owner;
    const t = w.time;
    this.vills = [];
    this.army = [];
    this.monks = [];
    this.jobCount = { food: 0, wood: 0, gold: 0, stone: 0, build: 0, idle: 0, hidden: 0, other: 0 };
    this.nodeCrowd.clear();
    const alive = new Set<number>();
    for (const u of w.units) {
      if (u.hp <= 0 || u.carcass) continue;
      alive.add(u.id);
      if (u.owner === o) {
        if (u.kind === 'villager') {
          this.vills.push(u);
          this.jobCount[this.jobOf(w, u)]++;
          if (u.order.type === 'gather') this.nodeCrowd.set(u.order.nodeId, (this.nodeCrowd.get(u.order.nodeId) ?? 0) + 1);
        } else if (u.kind === 'monk') {
          this.monks.push(u);
        } else if (isMilitary(u.kind)) {
          if (!(u.autoScout && this.isScout(u))) this.army.push(u);
        }
      } else if (u.owner === this.enemy && u.garrisonedIn === null && w.isVisible(o, Math.floor(u.x), Math.floor(u.z))) {
        this.seen.set(u.id, { kind: u.kind, x: u.x, z: u.z, t });
      }
    }
    // Döda enheter glöms, och det som inte setts på två minuter.
    for (const [id, s] of this.seen) if (!alive.has(id) || t - s.t > 120) this.seen.delete(id);
    this.farmCount = w.buildings.filter((b) => b.owner === o && b.kind === 'farm').length;
    this.ranged = this.army.filter((u) => UNIT_TYPES[u.kind].class === 'archer').length;
    this.siege = this.army.filter((u) => UNIT_TYPES[u.kind].class === 'siege').length;
    this.enemyMonks = [...this.seen.values()].filter((s) => s.kind === 'monk').length;
    // Bara det datorn har sett (samma krigsdimma som för spelaren): nya byggnader i dimman är okända, rivna minns den.
    this.sites = w.memory[o].structures().filter((s) => s.owner === this.enemy && s.kind !== 'farm' && !BUILDING_TYPES[s.kind].wall && !BUILDING_TYPES[s.kind].gate);
    // Stadshuset hemma är rivet men det finns ett annat: där är hemma nu.
    const tcs = w.townCenters(o).map((p) => ({ x: p.tx + p.size / 2, z: p.tz + p.size / 2 }));
    if (tcs.length && !tcs.some((p) => dist(p, this.home) < 3)) {
      tcs.sort((a, b) => dist(a, this.home) - dist(b, this.home));
      this.home = tcs[0];
      this.staging = { x: this.home.x + this.dir.x * 8, z: this.home.z + this.dir.z * 8 };
    }
  }

  /** Mer på lager än det som behövs till armén. */
  rich(...res: ResourceKind[]): boolean {
    return res.every((r) => this.avail[r] > 900);
  }

  private isScout(u: Unit): boolean {
    return u.kind === 'scout' || u.kind === 'lightCavalry';
  }

  private jobOf(w: World, u: Unit): Job {
    if (u.garrisonedIn !== null) return 'hidden';
    const o = u.order;
    switch (o.type) {
      case 'gather':
        return w.nodes[o.nodeId]?.resource ?? 'other';
      case 'farm':
      case 'hunt':
        return 'food';
      case 'build':
        return 'build';
      case 'idle':
        return u.queue.length ? 'other' : 'idle';
      case 'move':
        // Nyss tränad och på väg, eller på flykt: räknas som ledig när den står still.
        return u.path.length === 0 && u.queue.length === 0 ? 'idle' : 'other';
      default:
        return 'other';
    }
  }

  /** Stridsvärde: ungefär sqrt(hälsa × skada per sekund), lite mer för skyttar och katapulter. */
  private unitPower(w: World, owner: number, kind: UnitKind): number {
    const d = UNIT_TYPES[kind];
    if (!isMilitary(kind) || d.damage <= 0) return 0;
    if (d.deploys || d.explodes || d.onlyStructures) return 4; // gjorda för byggnader, nästan inget värda i ett slag
    const s = w.stats(owner, kind);
    let p = Math.sqrt(s.hp * (s.damage / d.cooldown));
    if (d.range >= 1) p *= 1.2;
    if (d.splash) p *= 1.8;
    if (d.passThrough) p *= 1.4;
    return p;
  }

  private power(w: World, units: { kind: UnitKind; owner?: number }[], owner = this.owner): number {
    let p = 0;
    for (const u of units) p += this.unitPower(w, u.owner ?? owner, u.kind);
    return p;
  }

  /** Fiendens kända armé (minnet). */
  private knownEnemyPower(w: World): number {
    let p = 0;
    for (const s of this.seen.values()) p += this.unitPower(w, this.enemy, s.kind);
    return p;
  }

  /** Andel av fiendens kända armé per klass (för kontringarna). */
  private enemyMix(): { cav: number; arch: number; inf: number; siege: number; n: number } {
    const m = { cav: 0, arch: 0, inf: 0, siege: 0, n: 0 };
    for (const s of this.seen.values()) {
      const c = UNIT_TYPES[s.kind].class;
      if (c === 'cavalry') m.cav++;
      else if (c === 'archer') m.arch++;
      else if (c === 'infantry') m.inf++;
      else if (c === 'siege') m.siege++;
      else continue;
      m.n++;
    }
    if (m.n) {
      m.cav /= m.n;
      m.arch /= m.n;
      m.inf /= m.n;
      m.siege /= m.n;
    }
    return m;
  }

  // ---------- Budget ----------

  /** Har råd efter det som redan reserverats för viktigare saker? */
  private canSpend(cost: Cost): boolean {
    // Bara det som köpet kostar: för mycket reserverat trä ska inte stoppa en borg som bara kostar sten.
    return RESOURCE_KINDS.every((k) => !cost[k] || this.avail[k] >= cost[k]!);
  }

  /** Köpt: dras av från båda. */
  private take(cost: Cost): void {
    for (const k of RESOURCE_KINDS) {
      this.avail[k] -= cost[k] ?? 0;
      this.raw[k] -= cost[k] ?? 0;
    }
  }

  /** Reserverat för något viktigare som snart ska köpas: det som kommer efter får vänta. */
  private reserve(cost: Cost): void {
    for (const k of RESOURCE_KINDS) this.avail[k] -= cost[k] ?? 0;
  }

  // ---------- Epoker ----------

  private ageUp(w: World): void {
    this.saving = false;
    const o = this.owner;
    const next = w.nextAge(o);
    if (!next || w.ageResearch(o) || !w.townCenters(o).length) return;
    const idx = ageIndex(next) - 1;
    if (this.vills.length < this.lv.ageAt[idx] || w.time < this.lv.ageMinTime[idx] * 60) return;
    const tech = (['feudalAge', 'castleAge', 'imperialAge'] as TechId[])[idx];
    if (w.techLock(o, tech)) {
      // Byggnaderna som krävs byggs av militaryBuildings / dropSites; här säkras bara att något kommer.
      return;
    }
    const cost = TECHS[tech].cost;
    const tc = this.idleTc(w) ?? w.townCenters(o)[0];
    if (tc && this.canSpend(cost)) {
      w.issue({ type: 'research', unitIds: [], owner: o, producerId: tc.id, tech });
      this.take(cost);
    } else {
      this.reserve(cost); // sparas tills det går
      this.saving = true;
    }
  }

  private idleTc(w: World): Producer | undefined {
    return w.townCenters(this.owner).find((p) => w.queueOf(p.id).queue.length === 0);
  }

  /** Behöver byggnader för nästa epok: vilka som saknas (av listan för nuvarande epok). */
  private ageBuildingsMissing(w: World): number {
    const { have, need } = w.ageUpBuildings(this.owner);
    return Math.max(0, need - have);
  }

  // ---------- Villagers och resurser ----------

  private villTarget(w: World): number {
    return this.lv.vills[ageIndex(w.age[this.owner])];
  }

  private villagerProduction(w: World): void {
    const o = this.owner;
    const want = this.vills.length < this.villTarget(w) && w.popUsed(o) < w.popCap(o);
    for (const tc of w.townCenters(o)) {
      const st = w.queueOf(tc.id);
      if (st.auto !== want) w.issue({ type: 'setAuto', unitIds: [], owner: o, producerId: tc.id, on: want });
    }
  }

  /** Andelar mat/trä/guld/sten efter epok och vad som behövs just nu. */
  private ratios(w: World): Record<ResourceKind, number> {
    const a = ageIndex(w.age[this.owner]);
    const n = this.vills.length;
    let r: Record<ResourceKind, number>;
    if (a === 0) r = { food: 0.62, wood: 0.38, gold: n >= 17 ? 0.08 : 0, stone: 0 };
    else if (a === 1) r = { food: 0.44, wood: 0.33, gold: 0.23, stone: 0 };
    else r = { food: 0.4, wood: 0.27, gold: 0.28, stone: this.wantsCastle(w) ? 0.12 : this.lv.extraTcs ? 0.05 : 0.02 };
    // Mycket på lager: färre på den resursen. Snart en epok: mer mat och guld.
    const stock = w.stock[this.owner];
    for (const k of RESOURCE_KINDS) {
      const big = k === 'stone' ? (this.wantsCastle(w) ? 800 : 350) : 500;
      if (stock[k] > big * 2.4) r[k] *= 0.15;
      else if (stock[k] > big * 1.4) r[k] *= 0.45;
      else if (stock[k] > big) r[k] *= 0.75;
    }
    // Guld som bara ligger gör ingen nytta: nästan ingen på guld förrän lagret sjunker.
    if (stock.gold > 800) r.gold = Math.min(r.gold, 0.03);
    const next = w.nextAge(this.owner);
    if (next && n >= this.lv.ageAt[ageIndex(next) - 1] - 3) {
      const c = TECHS[(['feudalAge', 'castleAge', 'imperialAge'] as TechId[])[ageIndex(next) - 1]].cost;
      if ((c.gold ?? 0) > stock.gold) r.gold = Math.max(r.gold, 0.15);
    }
    const sum = r.food + r.wood + r.gold + r.stone || 1;
    for (const k of RESOURCE_KINDS) r[k] /= sum;
    return r;
  }

  private assignVillagers(w: World): void {
    const r = this.ratios(w);
    const workers = this.vills.filter((v) => v.garrisonedIn === null);
    const total = workers.length;
    const want: Record<ResourceKind, number> = { food: 0, wood: 0, gold: 0, stone: 0 };
    for (const k of RESOURCE_KINDS) want[k] = r[k] * total;
    const have: Record<ResourceKind, number> = { food: this.jobCount.food, wood: this.jobCount.wood, gold: this.jobCount.gold, stone: this.jobCount.stone };
    const idle = workers.filter((v) => this.jobOf(w, v) === 'idle');
    for (const v of idle) {
      const order = (RESOURCE_KINDS as ResourceKind[]).filter((k) => r[k] > 0).sort((a, b) => (have[a] - want[a]) - (have[b] - want[b]));
      for (const k of order) {
        if (this.sendTo(w, v, k)) {
          have[k]++;
          break;
        }
      }
    }
    // Omfördelning: flytta någon från en resurs med för många till en med för få (högst två åt gången).
    if (w.time - this.lastRebalance < 6) return;
    this.lastRebalance = w.time;
    for (let moves = 0; moves < 2; moves++) {
      const over = (RESOURCE_KINDS as ResourceKind[]).filter((k) => have[k] > want[k] + 1.5).sort((a, b) => (have[b] - want[b]) - (have[a] - want[a]))[0];
      const under = (RESOURCE_KINDS as ResourceKind[]).filter((k) => have[k] < want[k] - 0.5).sort((a, b) => (have[a] - want[a]) - (have[b] - want[b]))[0];
      if (!over || !under) break;
      // Bönder flyttas sist (åkern står annars tom), och den som bär mycket får gå och lämna först.
      const cands = workers.filter((v) => this.jobOf(w, v) === over && v.carry < 5).sort((a, b) => (a.order.type === 'farm' ? 1 : 0) - (b.order.type === 'farm' ? 1 : 0) || a.id - b.id);
      const v = cands[0];
      if (!v || !this.sendTo(w, v, under)) break;
      have[over]--;
      have[under]++;
    }
  }

  /** Skicka en villager till en resurs. false = hittade inget att samla. */
  private sendTo(w: World, v: Unit, res: ResourceKind): boolean {
    if (res === 'food') return this.sendToFood(w, v);
    const drops = this.dropPoints(w, res);
    const node = this.bestNode(w, v, res, drops);
    if (!node) return false;
    w.issue({ type: 'gather', unitIds: [v.id], nodeId: node });
    return true;
  }

  private sendToFood(w: World, v: Unit): boolean {
    const o = this.owner;
    const tcs = w.townCenters(o).map((p) => ({ x: p.tx + p.size / 2, z: p.tz + p.size / 2 }));
    const nearTc = (u: { x: number; z: number }, r: number) => tcs.some((c) => dist(c, u) < r);
    // 1. Får och kadaver vid stadshuset (högst 7 på jakt). Kadaver först, så att maten inte ruttnar.
    const hunters = this.vills.filter((u) => u.order.type === 'hunt').length;
    if (hunters < 7) {
      let best: Unit | undefined;
      let bd = Infinity;
      for (const a of w.units) {
        if (a.kind !== 'sheep' && a.kind !== 'deer') continue;
        if (a.carcass ? a.food <= 1 : a.owner !== o || a.hp <= 0) continue;
        if (!nearTc(a, 9) || w.animalRoom(a) <= 0) continue; // fullt: villagern skulle bara bli ledig igen
        const d = dist(a, v) - (a.carcass ? 6 : 0);
        if (d < bd) {
          bd = d;
          best = a;
        }
      }
      if (best) {
        w.issue({ type: 'hunt', unitIds: [v.id], targetId: best.id });
        return true;
      }
    }
    // 2. Bär (högst 6), helst vid en kvarn.
    const berryPickers = this.vills.filter((u) => u.order.type === 'gather' && w.nodes[u.order.nodeId]?.kind === 'berries').length;
    if (berryPickers < 6) {
      const node = this.bestNode(w, v, 'food', this.dropPoints(w, 'food'), 'berries');
      if (node !== null) {
        w.issue({ type: 'gather', unitIds: [v.id], nodeId: node });
        return true;
      }
    }
    // 3. En ledig åker, annars en ny (60 trä).
    const free = w.buildings.find((b) => b.owner === o && b.kind === 'farm' && !w.farmerOf(b));
    if (free) {
      w.issue({ type: 'farm', unitIds: [v.id], buildingId: free.id });
      return true;
    }
    const cost = BUILDING_TYPES.farm.cost;
    if (this.canSpend(cost) && w.buildings.some((b) => b.owner === o && b.kind === 'mill' && b.progress >= 1)) {
      const spot = this.farmSpot(w);
      if (spot && this.place(w, 'farm', spot, [v])) {
        this.take(cost);
        return true;
      }
    }
    return false;
  }

  /** Avlämningsplatser för resursen (mitt i byggnaden). */
  private dropPoints(w: World, res: ResourceKind): { x: number; z: number }[] {
    const o = this.owner;
    const out = w.townCenters(o).map((p) => ({ x: p.tx + p.size / 2, z: p.tz + p.size / 2 }));
    for (const b of w.buildings) {
      if (b.owner !== o || b.progress < 1) continue;
      if (BUILDING_TYPES[b.kind].dropoff?.includes(res)) out.push({ x: b.tx + b.size / 2, z: b.tz + b.size / 2 });
    }
    return out;
  }

  /** Fyndigheter AI:n känner till (utforskade), med mängd kvar. */
  private knownNodes(w: World, res: ResourceKind, kind?: string): number[] {
    const o = this.owner;
    if (res === 'wood' && !kind) {
      if (w.time - this.treeCache.at > 5) {
        const ids: number[] = [];
        for (const n of w.nodes) if (n && n.resource === 'wood' && n.amount > 0 && w.isExplored(o, n.tx, n.tz)) ids.push(n.id);
        this.treeCache = { at: w.time, ids };
      }
      return this.treeCache.ids.filter((id) => (w.nodes[id]?.amount ?? 0) > 0);
    }
    const out: number[] = [];
    for (const n of w.nodes) {
      if (!n || n.resource !== res || n.amount <= 0 || (kind && n.kind !== kind)) continue;
      if (res === 'food' && n.kind !== 'berries') continue;
      if (w.isExplored(o, n.tx, n.tz)) out.push(n.id);
    }
    return out;
  }

  private hasFreeSide(w: World, tx: number, tz: number): boolean {
    return !isBlocked(w.grid, tx + 1, tz) || !isBlocked(w.grid, tx - 1, tz) || !isBlocked(w.grid, tx, tz + 1) || !isBlocked(w.grid, tx, tz - 1);
  }

  /** Farligt: fiendesoldater sedda nära på sistone. */
  private dangerous(w: World, x: number, z: number, r = 7): boolean {
    for (const s of this.seen.values()) {
      if (w.time - s.t > 20 || !isMilitary(s.kind)) continue;
      if (Math.abs(s.x - x) < r && Math.abs(s.z - z) < r) return true;
    }
    return false;
  }

  /**
   * Bästa fyndigheten: nära en avlämning, inte långt för villagern, inte trängsel, inte farligt.
   * Poäng = avstånd till närmaste avlämning + 0,3 × avstånd från villagern + 2,5 per annan samlare.
   */
  private bestNode(w: World, v: Unit, res: ResourceKind, drops: { x: number; z: number }[], kind?: string): number | null {
    let best: number | null = null;
    let bs = Infinity;
    const ids = this.knownNodes(w, res, kind);
    for (const id of ids) {
      const n = w.nodes[id]!;
      const p = { x: n.tx + 0.5, z: n.tz + 0.5 };
      if (Math.abs(p.x - this.home.x) > 40 || Math.abs(p.z - this.home.z) > 40) continue;
      let dd = Infinity;
      for (const d of drops) dd = Math.min(dd, dist(d, p));
      if (dd > 30) continue;
      const crowd = this.nodeCrowd.get(id) ?? 0;
      if (crowd >= (res === 'wood' ? 2 : 3)) continue;
      const s = dd + 0.3 * dist(v, p) + 2.5 * crowd;
      if (s >= bs) continue;
      if (!this.hasFreeSide(w, n.tx, n.tz) || this.dangerous(w, p.x, p.z)) continue;
      bs = s;
      best = id;
    }
    if (best !== null) this.nodeCrowd.set(best, (this.nodeCrowd.get(best) ?? 0) + 1);
    return best;
  }

  // ---------- Byggande ----------

  private mineB(w: World, kind: BuildingKind, done = false): Building[] {
    return w.buildings.filter((b) => b.owner === this.owner && b.kind === kind && (!done || b.progress >= 1));
  }

  /**
   * Plats för en byggnad: ring för ring ut från (ax, az); i varje ring den som ligger mest åt hållet (px, pz).
   * Lämnar en ruta fritt runt (inga instängda villagers) och blockerar inte guld, sten och bär.
   */
  private findSpot(
    w: World, kind: BuildingKind, ax: number, az: number, rMin: number, rMax: number,
    prefer: { x: number; z: number } = { x: 0, z: 0 }, tight = false,
  ): { tx: number; tz: number } | null {
    const s = BUILDING_TYPES[kind].size;
    const o = this.owner;
    const cx = Math.floor(ax - s / 2);
    const cz = Math.floor(az - s / 2);
    for (let r = rMin; r <= rMax; r++) {
      let best: { tx: number; tz: number } | null = null;
      let bs = -Infinity;
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const tx = cx + dx;
          const tz = cz + dz;
          if (!w.canPlace(kind, tx, tz, o) || w.enemyOnSite(kind, tx, tz, o)) continue;
          if (!tight && !this.clearAround(w, tx, tz, s)) continue;
          if (this.blocksResource(w, tx, tz, s)) continue;
          const score = dx * prefer.x + dz * prefer.z;
          if (score > bs) {
            bs = score;
            best = { tx, tz };
          }
        }
      }
      if (best) return best;
    }
    return null;
  }

  private clearAround(w: World, tx: number, tz: number, s: number): boolean {
    for (let z = tz - 1; z <= tz + s; z++) {
      for (let x = tx - 1; x <= tx + s; x++) {
        if (x >= tx && x < tx + s && z >= tz && z < tz + s) continue;
        const b = w.buildingAtTile(x, z);
        if (b && b.kind !== 'farm') return false;
        if (w.townCenterAtTile(x, z)) return false;
      }
    }
    return true;
  }

  private blocksResource(w: World, tx: number, tz: number, s: number): boolean {
    for (let z = tz - 1; z <= tz + s; z++) {
      for (let x = tx - 1; x <= tx + s; x++) {
        const n = w.nodeAt(x, z);
        if (n && n.resource !== 'wood') return true;
      }
    }
    return false;
  }

  /** Lägger ut en byggnad med de här villagerna som byggare. De går tillbaka till sin fyndighet efteråt. */
  private place(w: World, kind: BuildingKind, at: { tx: number; tz: number }, builders: Unit[]): Building | null {
    const before = w.buildings.length;
    const prev = builders.map((u) => (u.order.type === 'gather' ? u.order.nodeId : null));
    w.issue({ type: 'place', unitIds: builders.map((u) => u.id), kind, tx: at.tx, tz: at.tz, queue: false, owner: this.owner });
    if (w.buildings.length === before) return null;
    builders.forEach((u, i) => {
      const n = prev[i];
      if (n !== null && kind !== 'farm' && !BUILDING_TYPES[kind].dropoff) w.issue({ type: 'gather', unitIds: [u.id], nodeId: n, queue: true });
    });
    return w.buildings[w.buildings.length - 1];
  }

  /** Byggare: lediga först, sedan trähuggare, sedan andra (inte bönder), närmast platsen. */
  private pickBuilders(w: World, at: { x: number; z: number }, n: number): Unit[] {
    const rank = (u: Unit): number => {
      const j = this.jobOf(w, u);
      if (j === 'idle') return 0;
      if (j === 'wood') return 1;
      if (j === 'gold' || j === 'stone') return 2;
      if (j === 'food' && u.order.type !== 'farm') return 3;
      return 9;
    };
    return this.vills
      .filter((u) => u.garrisonedIn === null && rank(u) < 9)
      .sort((a, b) => rank(a) - rank(b) || dist(a, at) - dist(b, at) || a.id - b.id)
      .slice(0, n);
  }

  private build(w: World, kind: BuildingKind, at: { tx: number; tz: number } | null, builders: number): boolean {
    if (!at) return false;
    const cost = BUILDING_TYPES[kind].cost;
    if (!this.canSpend(cost)) {
      this.reserve(cost); // spara till den
      return false;
    }
    const s = BUILDING_TYPES[kind].size;
    const who = this.pickBuilders(w, { x: at.tx + s / 2, z: at.tz + s / 2 }, builders);
    if (!who.length) return false;
    if (!this.place(w, kind, at, who)) return false;
    this.take(cost);
    return true;
  }

  /** Ofärdiga byggen utan byggare (byggaren dog eller fick annat att göra): någon tar över. */
  private finishBuildings(w: World): void {
    for (const b of w.buildings) {
      if (b.owner !== this.owner || b.progress >= 1) continue;
      const busy = this.vills.some((u) => (u.order.type === 'build' && u.order.buildingId === b.id) || u.queue.some((q) => q.type === 'build' && q.buildingId === b.id));
      if (busy || (b.kind === 'farm' && w.farmerOf(b))) continue;
      if (this.dangerous(w, b.tx, b.tz, 6)) continue;
      const who = this.pickBuilders(w, { x: b.tx + b.size / 2, z: b.tz + b.size / 2 }, b.size >= 3 ? 2 : 1);
      if (who.length) w.issue({ type: 'build', unitIds: who.map((u) => u.id), buildingId: b.id, queue: false });
    }
  }

  private houses(w: World): void {
    const o = this.owner;
    const cap = w.popCap(o);
    if (cap >= 200) return;
    const producers = w.producers().filter((p) => p.owner === o && p.done && TRAINS[p.kind]).length;
    const margin = 3 + producers * 2;
    const building = this.mineB(w, 'house').filter((b) => b.progress < 1).length;
    if (cap - w.popUsed(o) > margin || building >= (producers > 3 ? 2 : 1)) return;
    // Bakom basen (bort från fienden), lite ut åt sidorna.
    const at = this.findSpot(w, 'house', this.home.x - this.dir.x * 5, this.home.z - this.dir.z * 5, 1, 16, { x: -this.dir.x, z: -this.dir.z });
    this.build(w, 'house', at, 1);
  }

  /** Sågverk vid skogen, kvarn vid bären, gruvläger vid guld och sten – när det behövs. */
  private dropSites(w: World): void {
    const n = this.vills.length;
    if (n < 5) return;
    const r = this.ratios(w);
    // Sågverk: när skogen nära närmaste avlämning tar slut (färre än 12 träd inom 6 rutor).
    if (r.wood > 0 && !this.mineB(w, 'lumber').some((b) => b.progress < 1)) {
      const drops = this.dropPoints(w, 'wood');
      const trees = this.knownNodes(w, 'wood');
      const near = (d: { x: number; z: number }) => trees.filter((id) => dist(d, { x: w.nodes[id]!.tx + 0.5, z: w.nodes[id]!.tz + 0.5 }) < 6).length;
      const lumbers = this.mineB(w, 'lumber', true).map((b) => ({ x: b.tx + 1, z: b.tz + 1 }));
      if (lumbers.length === 0 || lumbers.every((d) => near(d) < 12)) {
        const spot = this.forestSpot(w, trees, drops);
        if (spot && this.build(w, 'lumber', spot, 2)) return;
      }
    }
    // Kvarn vid bären (när bären finns), annars vid stadshuset när åkrarna kommer.
    if (n >= 8 && this.mineB(w, 'mill').length === 0) {
      const berries = this.knownNodes(w, 'food', 'berries');
      const spot = berries.length ? this.resourceSpot(w, 'mill', berries) : this.findSpot(w, 'mill', this.home.x, this.home.z, 4, 10, { x: -this.dir.x, z: -this.dir.z });
      if (this.build(w, 'mill', spot, 1)) return;
    }
    // Ny kvarn när åkrarna inte får plats längre (en kvarn med plats runt för 6–8 åkrar).
    if (r.food > 0.25 && this.farmCount >= 6 && !this.mineB(w, 'mill').some((b) => b.progress < 1) && !this.farmSpot(w)) {
      const back = { x: -this.dir.x, z: -this.dir.z };
      const side = this.mineB(w, 'mill').length % 2 === 0 ? 1 : -1;
      const ax = this.home.x + back.x * 9 + this.dir.z * 8 * side;
      const az = this.home.z + back.z * 9 - this.dir.x * 8 * side;
      const at = this.findSpot(w, 'mill', ax, az, 0, 14, back);
      if (this.build(w, 'mill', at, 1)) return;
    }
    // Gruvläger vid guld och sten när det finns samlare där (eller snart ska).
    for (const res of ['gold', 'stone'] as const) {
      if (r[res] <= 0 || this.jobCount[res] + (res === 'gold' ? 2 : 1) < 2) continue;
      const nodes = this.knownNodes(w, res);
      if (!nodes.length) continue;
      const drops = this.dropPoints(w, res);
      const best = this.nearestCluster(w, nodes);
      if (!best) continue;
      if (drops.some((d) => dist(d, best) < 5)) continue;
      if (this.mineB(w, 'mine').some((b) => b.progress < 1)) continue;
      const spot = this.resourceSpot(w, 'mine', nodes.filter((id) => dist(this.nodePos(w, id), best) < 5));
      if (this.build(w, 'mine', spot, 1)) return;
    }
  }

  private nodePos(w: World, id: number): { x: number; z: number } {
    const n = w.nodes[id]!;
    return { x: n.tx + 0.5, z: n.tz + 0.5 };
  }

  /** Närmaste grupp av fyndigheter hemifrån (som inte är farlig). */
  private nearestCluster(w: World, ids: number[]): { x: number; z: number } | null {
    let best: { x: number; z: number } | null = null;
    let bd = Infinity;
    for (const id of ids) {
      const p = this.nodePos(w, id);
      const d = dist(p, this.home);
      if (d < bd && d < 35 && !this.dangerous(w, p.x, p.z)) {
        bd = d;
        best = p;
      }
    }
    return best;
  }

  /** Plats för en avlämning bredvid fyndigheterna (1–2 rutor från närmaste). */
  private resourceSpot(w: World, kind: BuildingKind, ids: number[]): { tx: number; tz: number } | null {
    if (!ids.length) return null;
    const ps = ids.map((id) => this.nodePos(w, id));
    const c = { x: ps.reduce((s, p) => s + p.x, 0) / ps.length, z: ps.reduce((s, p) => s + p.z, 0) / ps.length };
    const s = BUILDING_TYPES[kind].size;
    let best: { tx: number; tz: number } | null = null;
    let bs = Infinity;
    for (let dz = -5; dz <= 5; dz++) {
      for (let dx = -5; dx <= 5; dx++) {
        const tx = Math.floor(c.x - s / 2) + dx;
        const tz = Math.floor(c.z - s / 2) + dz;
        if (!w.canPlace(kind, tx, tz, this.owner) || w.enemyOnSite(kind, tx, tz, this.owner)) continue;
        const m = { x: tx + s / 2, z: tz + s / 2 };
        let dn = Infinity;
        for (const p of ps) dn = Math.min(dn, dist(p, m));
        // Lagom nära (ca 1,8 rutor från mitten till närmaste), åt hemmet till.
        const score = Math.abs(dn - 1.8) * 2 + dist(m, this.home) * 0.05 + (this.clearAround(w, tx, tz, s) ? 0 : 0.6);
        if (score < bs) {
          bs = score;
          best = { tx, tz };
        }
      }
    }
    return best;
  }

  /** Sågverk: där det står tätast med träd, inte för långt bort och inte nära en befintlig avlämning. */
  private forestSpot(w: World, trees: number[], drops: { x: number; z: number }[]): { tx: number; tz: number } | null {
    let best: { x: number; z: number } | null = null;
    let bs = -Infinity;
    const ps = trees.map((id) => this.nodePos(w, id));
    for (let i = 0; i < ps.length; i += 3) {
      const p = ps[i];
      const dh = dist(p, this.home);
      if (dh < 5 || dh > 26 || this.dangerous(w, p.x, p.z)) continue;
      if (drops.some((d) => dist(d, p) < 6)) continue;
      let dens = 0;
      for (const q of ps) if (Math.abs(q.x - p.x) < 4 && Math.abs(q.z - p.z) < 4) dens++;
      const s = dens - dh * 0.6;
      if (s > bs) {
        bs = s;
        best = p;
      }
    }
    if (!best) return null;
    const near = trees.filter((id) => dist(this.nodePos(w, id), best!) < 4);
    return this.resourceSpot(w, 'lumber', near);
  }

  private farmSpotCache: { at: number; spot: { tx: number; tz: number } | null } = { at: -1, spot: null };

  /** Plats för nästa åker (sparas en stund: sökningen är dyr och svaret ändras sällan). */
  private farmSpot(w: World): { tx: number; tz: number } | null {
    const c = this.farmSpotCache;
    if (this.ticks - c.at < 60 && (!c.spot || w.canPlace('farm', c.spot.tx, c.spot.tz, this.owner))) return c.spot;
    c.spot = this.searchFarmSpot(w);
    c.at = this.ticks;
    return c.spot;
  }

  private searchFarmSpot(w: World): { tx: number; tz: number } | null {
    // Runt stadshusen först, sedan runt kvarnarna (åkrar får ligga kant i kant).
    for (const tc of w.townCenters(this.owner)) {
      const at = this.findSpot(w, 'farm', tc.tx + tc.size / 2, tc.tz + tc.size / 2, 3, 7, { x: -this.dir.x, z: -this.dir.z }, true);
      if (at) return at;
    }
    for (const m of this.mineB(w, 'mill', true)) {
      const at = this.findSpot(w, 'farm', m.tx + 1, m.tz + 1, 2, 5, { x: -this.dir.x, z: -this.dir.z }, true);
      if (at) return at;
    }
    return null;
  }

  // ---------- Armé: byggnader och enheter ----------

  /** Hur många av varje militär byggnad som önskas just nu. */
  private wantedBuildings(w: World): Partial<Record<BuildingKind, number>> {
    const a = ageIndex(w.age[this.owner]);
    const n = this.vills.length;
    const p = this.lv.production;
    if (a === 0) return n >= 12 ? { barracks: 1 } : {};
    if (a === 1) {
      return {
        barracks: 1,
        archery: n >= 22 * (2 - p) ? 2 : 1,
        blacksmith: n >= 20 ? 1 : 0,
        stable: n >= 26 ? 1 : 0,
        market: n >= 26 && w.stock[this.owner].gold > 600 ? 1 : 0,
      };
    }
    const mix = this.enemyMix();
    return {
      barracks: 1,
      archery: Math.max(1, Math.round((n / 25) * p)),
      stable: Math.max(1, Math.round((n / 22) * p * (mix.arch > 0.4 ? 1.4 : 1))),
      blacksmith: 1,
      siegeWorkshop: n >= 30 ? 1 : 0,
      castle: this.wantsCastle(w) ? 1 : 0,
      monastery: n >= 38 ? 1 : 0,
      university: n >= 40 ? 1 : 0,
      market: n >= 34 || w.stock[this.owner].gold > 600 ? 1 : 0,
    };
  }

  /** Sparar sten till en borg: normal och svår, en borg, när ekonomin står stadigt i borgtiden. */
  private wantsCastle(w: World): boolean {
    return this.lv.extraTcs > 0 && ageIndex(w.age[this.owner]) >= 2 && this.vills.length >= 36 && !this.mineB(w, 'castle').length;
  }

  private militaryBuildings(w: World): void {
    if (this.vills.length < 10) return;
    const want = this.wantedBuildings(w);
    // Byggnader som krävs för nästa epok går före (två av listan för den här epoken).
    const ageNeed = this.ageBuildingsMissing(w);
    const next = w.nextAge(this.owner);
    if (next && ageNeed > 0 && this.vills.length >= this.lv.ageAt[ageIndex(next) - 1] - 4) {
      for (const k of AGE_UP_BUILDINGS[w.age[this.owner]]) {
        if (k === 'mill' || k === 'lumber' || k === 'mine') continue; // kommer av sig själva
        if (k === 'castle') continue; // för dyr bara för epokens skull
        want[k] = Math.max(want[k] ?? 0, 1);
      }
    }
    let started = 0;
    for (const [kind, count] of Object.entries(want) as [BuildingKind, number][]) {
      if (started >= 1 || !count) continue;
      if (w.buildingLock(this.owner, kind)) continue;
      const have = this.mineB(w, kind);
      if (have.length >= count || have.some((b) => b.progress < 1)) continue;
      const fwd = kind === 'barracks' || kind === 'archery' || kind === 'stable' || kind === 'siegeWorkshop';
      const ax = this.home.x + this.dir.x * (fwd ? 7 : 2);
      const az = this.home.z + this.dir.z * (fwd ? 7 : 2);
      const at = this.findSpot(w, kind, ax, az, fwd ? 0 : 5, 18, fwd ? this.dir : { x: this.dir.z, z: -this.dir.x });
      if (this.build(w, kind, at, kind === 'castle' ? 5 : kind === 'siegeWorkshop' ? 3 : 2)) started++;
    }
  }

  /** Vilken enhet byggnaden ska träna nu (kontringar och hur armén ser ut). */
  private chooseUnit(w: World, kind: ProducerKind): UnitKind | null {
    const o = this.owner;
    const a = ageIndex(w.age[o]);
    const mix = this.lv.counters ? this.enemyMix() : { cav: 0.33, arch: 0.33, inf: 0.33, siege: 0, n: 0 };
    const count = (k: UnitKind) => this.army.filter((u) => u.kind === w.trainKind(o, k)).length;
    // Ont om guld: lite på lager och få som bryter det. Då blir det enheter utan guld (spjut, kastare, spejare).
    const lowGold = w.stock[o].gold < 150 || (w.stock[o].gold < 400 && this.jobCount.gold < 5);
    switch (kind) {
      case 'archery': {
        // Kastare mot skyttar (och när guldet tryter), annars bågskyttar/armborstskyttar.
        const skirmShare = lowGold ? 1 : mix.arch > 0.35 ? 0.6 : 0.15;
        return count('skirmisher') < (count('archer') + count('skirmisher') + 1) * skirmShare ? 'skirmisher' : 'archer';
      }
      case 'barracks': {
        // Spjut mot ryttare (alltid några som skydd), svärd mot kastare och fotfolk.
        const spears = count('spearman');
        const swords = count('swordsman');
        const wantSpears = mix.cav > 0.25 || lowGold ? 0.8 : 0.5;
        if (a >= 2 && mix.cav < 0.2 && !lowGold && spears > 3) return 'swordsman';
        return spears <= (spears + swords + 1) * wantSpears ? 'spearman' : 'swordsman';
      }
      case 'stable':
        // Pansarryttare när det finns guld (borgtiden), annars spejare/lätta ryttare.
        if (a >= 2 && !lowGold && mix.cav < 0.5) return 'knight';
        return 'scout';
      case 'siegeWorkshop': {
        // Katapulter mot klumpar av skyttar och fotfolk, ballistor mot massor av fotfolk; några få.
        // Murbräckor när det finns något att riva: de går först mot byggnaderna och tar emot pilarna.
        const rams = this.army.length >= 25 ? 3 : 2;
        if (this.sites.length && this.army.length >= 8 && !lowGold && count('ram') < rams) return 'ram';
        const siege = count('mangonel') + count('scorpion');
        if (siege >= Math.max(2, Math.round(this.army.length / 8)) || lowGold) return null;
        return count('scorpion') < count('mangonel') && mix.inf > 0.3 ? 'scorpion' : 'mangonel';
      }
      case 'monastery': {
        // Två som hämtar reliker, sedan några som följer armén (inte lätt svårighetsgrad).
        const relics = w.relics.some((r) => r.monastery === null && r.carrier === null) ? 2 : 0;
        const field = this.lv.counters && this.army.length >= 10 && !lowGold ? 4 : 0;
        return this.monks.length < Math.max(relics, field) ? 'monk' : null;
      }
      case 'castle': {
        // Blidor när det finns något att riva, annars drabanter mot skyttar.
        const treb = count('trebuchet');
        if (a >= 3 && !lowGold && this.sites.length && treb < (this.army.length >= 25 ? 3 : 2) && this.army.length >= 10) return 'trebuchet';
        return !lowGold && count('drabant') < this.army.length * (mix.arch > 0.35 ? 0.35 : 0.12) ? 'drabant' : null;
      }
      default:
        return null;
    }
  }

  private trainArmy(w: World): void {
    const o = this.owner;
    const room = Math.min(w.popCap(o) - w.popUsed(o), this.lv.maxArmy[ageIndex(w.age[o])] - this.army.length);
    if (room <= 0) return;
    // Feodaltiden och framåt: armén får det som blir över när villagers, hus och epoker är betalda.
    let queued = 0;
    for (const p of w.producers()) {
      if (p.owner !== o || !p.done || p.kind === 'townCenter' || !TRAINS[p.kind]) continue;
      const st = w.queueOf(p.id);
      if (st.queue.length >= 2) continue;
      if (!st.rally || Math.abs(st.rally.x - this.staging.x) > 1 || Math.abs(st.rally.z - this.staging.z) > 1) {
        w.issue({ type: 'setRally', unitIds: [], owner: o, producerId: p.id, x: this.staging.x, z: this.staging.z, nodeId: null });
      }
      let k = this.chooseUnit(w, p.kind);
      // Låst (t.ex. spjutbärare i mörka tiden): den första olåsta enheten byggnaden har.
      if (k && w.unitLock(o, k)) k = (TRAINS[p.kind] ?? []).find((x) => x !== 'monk' && UNIT_TYPES[x].class !== 'siege' && !w.unitLock(o, x)) ?? null;
      if (!k || queued >= room) continue;
      const cost = UNIT_TYPES[k].cost;
      const few = this.army.length + queued < this.lv.minArmy[ageIndex(w.age[o])] * (this.saving ? 0.5 : 1) || (this.underAttack && !this.saving) ||
        (this.underAttack && this.army.length + queued < this.lv.minArmy[ageIndex(w.age[o])]);
      if (!this.canSpend(cost) && !(few && canAfford(this.raw, cost))) continue;
      w.issue({ type: 'train', unitIds: [], owner: o, producerId: p.id, unit: k });
      this.take(cost);
      queued++;
    }
  }

  private research(w: World, tech: TechId, queued = 0): boolean {
    const o = this.owner;
    if (!w.canResearch(o, tech) || w.techLock(o, tech)) return false;
    const producer = w.producers().find((p) => {
      if (p.owner !== o || !p.done) return false;
      if (!(RESEARCHES[p.kind] ?? []).includes(tech)) return false;
      return w.queueOf(p.id).queue.length <= (p.kind === 'townCenter' ? 1 : queued);
    });
    if (!producer) return false;
    const cost = w.techCost(o, tech);
    if (!this.canSpend(cost)) return false;
    w.issue({ type: 'research', unitIds: [], owner: o, producerId: producer.id, tech });
    this.take(cost);
    return true;
  }

  private ecoTechs(w: World): void {
    for (const t of ECO_TECHS) if (t.when(this) && this.research(w, t.tech)) return;
  }

  /** Hur många i armén som har nytta av en smedjeuppgradering. */
  private smithUsers(cls: (typeof SMITH)[number]['cls']): number {
    return this.army.filter((u) => {
      const c = UNIT_TYPES[u.kind].class;
      return cls === 'melee' ? c === 'infantry' || c === 'cavalry' : c === cls;
    }).length;
  }

  /**
   * Från borgtiden: är armén stor nog går nästa uppgradering i smedjan före fler soldater, och datorn sparar till den.
   * Annars äter soldaterna upp allt och de dyra nivåerna blir aldrig av.
   */
  private smithFirst(w: World): boolean {
    const o = this.owner;
    const age = ageIndex(w.age[o]);
    if (age < 2 || this.saving || this.underAttack || this.army.length < this.lv.minArmy[age]) return false;
    const free = w.producers().some((p) => p.owner === o && p.done && p.kind === 'blacksmith' && !w.queueOf(p.id).queue.length);
    if (!free) return false;
    const next = SMITH.find((s) => this.smithUsers(s.cls) >= 6 && w.canResearch(o, s.tech) && !w.techLock(o, s.tech));
    if (!next) return false;
    if (!this.research(w, next.tech)) this.reserve(w.techCost(o, next.tech));
    return true;
  }

  /**
   * Samma sak för linjerna: är många av armén av en sort sparar datorn till deras uppgradering, och den får ställas
   * i kö efter en soldat. Annars är kasernens kö aldrig tom och uppgraderingen blir aldrig av.
   */
  private lineFirst(w: World): void {
    const o = this.owner;
    const age = ageIndex(w.age[o]);
    if (age < 2 || this.saving || this.underAttack || this.army.length < this.lv.minArmy[age]) return;
    const next = LINE_UPS.find((t) => this.army.filter((u) => u.kind === TECHS[t].upgrade!.from).length >= 6 && w.canResearch(o, t) && !w.techLock(o, t) &&
      w.producers().some((p) => p.owner === o && p.done && (RESEARCHES[p.kind] ?? []).includes(t)));
    if (next && !this.research(w, next, 1)) this.reserve(w.techCost(o, next));
  }


  private militaryTechs(w: World): void {
    if (this.army.length < 4) return;
    for (const s of SMITH) if (this.smithUsers(s.cls) >= 4 && this.research(w, s.tech)) return;
    if (this.army.length >= 10 && this.research(w, 'conscription')) return;
    for (const t of LINE_UPS) {
      const from = TECHS[t].upgrade!.from;
      if (this.army.filter((u) => u.kind === from).length >= 3 && this.research(w, t)) return;
    }
    if (ageIndex(w.age[this.owner]) >= 2) {
      for (const { tech, min } of FOOT_TECHS) {
        const t = TECHS[tech];
        const users = this.army.filter((u) => UNIT_TYPES[u.kind].class === 'infantry' && (!t.kinds || t.kinds.includes(u.kind))).length;
        if (users >= min && this.research(w, tech)) return;
      }
    }
    for (const t of RAM_UPS) {
      const from = TECHS[t].upgrade!.from;
      if (this.army.filter((u) => u.kind === from).length >= 2 && (t === 'cappedRamUp' || this.rich('food')) && this.research(w, t)) return;
    }
  }

  private lateTechs(w: World): void {
    if (ageIndex(w.age[this.owner]) < 2 || this.army.length < 8) return;
    for (const t of LATE_TECHS) if (t.when(this) && this.research(w, t.tech)) return;
  }

  // ---------- Lagning ----------

  /** Skadade byggnader lagas när ingen fiende är nära: stadshus, borg och torn först. */
  private repairs(w: World): void {
    if (w.structureTuning.repair <= 0 || w.time - this.lastThreat < 4) return;
    const rank = (s: Producer): number => (s.kind === 'townCenter' ? 0 : s.kind === 'castle' ? 1 : s.kind === 'tower' ? 2 : 3);
    const hurt = w.structures(this.owner).filter((s) => {
      if (!s.done || !w.damaged(s.id) || BUILDING_TYPES[s.kind].wall || s.kind === 'farm') return false;
      const h = w.structureHp(s.id);
      return h.hp < h.max * 0.9;
    }).sort((a, b) => rank(a) - rank(b) || a.id - b.id);
    for (const s of hurt.slice(0, 2)) {
      if (this.vills.some((u) => u.order.type === 'build' && u.order.buildingId === s.id) || this.dangerous(w, s.tx, s.tz, 8)) continue;
      const price = repairPrice(s.kind);
      const part = Object.fromEntries(RESOURCE_KINDS.map((k) => [k, (price[k] ?? 0) * 0.25])) as Cost;
      if (!this.canSpend(part)) continue;
      const who = this.pickBuilders(w, { x: s.tx + s.size / 2, z: s.tz + s.size / 2 }, s.size >= 3 ? 3 : 1);
      const back = who.map((u) => (u.order.type === 'gather' ? u.order.nodeId : null));
      if (!who.length) continue;
      w.issue({ type: 'build', unitIds: who.map((u) => u.id), buildingId: s.id, queue: false });
      who.forEach((u, i) => {
        if (back[i] !== null) w.issue({ type: 'gather', unitIds: [u.id], nodeId: back[i]!, queue: true });
      });
    }
  }

  // ---------- Fler stadshus (borgtiden) ----------

  private townCenters(w: World): void {
    const o = this.owner;
    // Det sista stadshuset är rivet: bygg ett nytt så fort det går, i alla epoker (se World.buildingLock).
    if (!w.townCenters(o).length) {
      if (this.mineB(w, 'townCenter').length || this.underAttack || !this.vills.length) return;
      this.build(w, 'townCenter', this.findSpot(w, 'townCenter', this.home.x, this.home.z, 0, 18, { x: -this.dir.x, z: -this.dir.z }), 6);
      return;
    }
    if (ageIndex(w.age[o]) < 2) return;
    const tcs = w.townCenters(o).length + this.mineB(w, 'townCenter').filter((b) => b.progress < 1).length;
    if (tcs >= 1 + this.lv.extraTcs || this.vills.length < 30 + (tcs - 1) * 12) return;
    if (this.mineB(w, 'townCenter').some((b) => b.progress < 1)) return;
    // Vid guld eller skog en bit bort, på vår sida av kartan.
    const gold = this.knownNodes(w, 'gold').map((id) => this.nodePos(w, id)).filter((p) => {
      const d = dist(p, this.home);
      return d > 12 && d < 30 && dist(p, this.enemyGuess) > dist(p, this.home) && !this.dangerous(w, p.x, p.z, 10);
    });
    const anchor = gold[0] ?? { x: this.home.x - this.dir.z * 14, z: this.home.z + this.dir.x * 14 };
    const at = this.findSpot(w, 'townCenter', anchor.x, anchor.z, 3, 10, { x: this.home.x - anchor.x, z: this.home.z - anchor.z });
    this.build(w, 'townCenter', at, 4);
  }

  // ---------- Reliker, handel, får ----------

  private relics(w: World): void {
    for (const m of w.units) {
      if (m.owner !== this.owner || m.kind !== 'monk' || m.order.type !== 'idle' || w.carriedBy(m)) continue;
      let best = -1;
      let bd = Infinity;
      for (const r of w.memory[this.owner].relics()) {
        if (this.dangerous(w, r.x, r.z, 8)) continue;
        const d = dist(r, m);
        if (d < bd) {
          bd = d;
          best = r.id;
        }
      }
      if (best >= 0) w.issue({ type: 'relic', unitIds: [m.id], relicId: best });
    }
  }

  /** Munkarna: omvänd det dyraste i närheten när tron är full, annars följ armén (och hela på vägen). */
  private monkWork(w: World): void {
    if (!this.lv.counters) return;
    const o = this.owner;
    const reach = w.convertRange(o) + 3;
    const field = this.army.filter((u) => this.attackers.has(u.id) || this.state !== 'attack');
    const taken = new Set<number>();
    for (const m of this.monks) if (m.order.type === 'convert') taken.add(m.order.targetId);
    for (const m of this.monks) {
      if (m.garrisonedIn !== null || w.carriedBy(m) || m.order.type === 'convert' || m.order.type === 'relic') continue;
      if (m.faith >= 1) {
        let best: Unit | undefined;
        let bs = 0;
        for (const e of w.units) {
          if (e.owner !== this.enemy || e.hp <= 0 || taken.has(e.id) || dist(e, m) > reach) continue;
          if (!w.isVisible(o, Math.floor(e.x), Math.floor(e.z)) || w.convertLock(o, e.id) !== null) continue;
          // Dyra enheter först (pansarryttare), och helst de som är nära.
          const c = UNIT_TYPES[e.kind].cost;
          const s = (c.food ?? 0) + (c.wood ?? 0) + (c.gold ?? 0) * 1.5 - dist(e, m) * 6;
          if (s > bs) {
            bs = s;
            best = e;
          }
        }
        if (best) {
          taken.add(best.id);
          w.issue({ type: 'convert', unitIds: [m.id], targetId: best.id });
          continue;
        }
      }
      if (m.order.type === 'heal' || !field.length) continue;
      // Snett bakom arméns mitt, sett från fienden.
      const c = this.center(field);
      const to = this.state === 'attack' ? { x: c.x - this.dir.x * 3, z: c.z - this.dir.z * 3 } : this.staging;
      if (dist(m, to) < 5 || (m.order.type === 'move' && Math.hypot(m.order.x - to.x, m.order.z - to.z) < 4)) continue;
      w.issue({ type: 'move', unitIds: [m.id], x: to.x, z: to.z, attackMove: true });
    }
  }

  private trade(w: World): void {
    const o = this.owner;
    if (w.time - this.lastTrade < 3 || !this.mineB(w, 'market', true).length) return;
    const s = w.stock[o];
    // Guld behövs till armén: sälj det som ligger och skräpar.
    if (s.gold < 300) {
      const k = (['food', 'wood', 'stone'] as const).filter((r) => s[r] > (r === 'stone' ? (this.wantsCastle(w) ? 900 : 650) : 700)).sort((a, b) => s[b] - s[a])[0];
      if (k) {
        w.issue({ type: 'trade', unitIds: [], owner: o, resource: k, action: 'sell' });
        this.lastTrade = w.time;
      }
    } else if (s.gold > 600) {
      const k = (['food', 'wood'] as const).filter((r) => s[r] < 300).sort((a, b) => s[a] - s[b])[0];
      if (k) {
        w.issue({ type: 'trade', unitIds: [], owner: o, resource: k, action: 'buy' });
        this.lastTrade = w.time;
      }
    }
  }

  /** Får som spejaren hittat drivs hem till stadshuset. */
  private herdSheep(w: World): void {
    for (const a of w.units) {
      if (a.kind !== 'sheep' || a.owner !== this.owner || a.carcass || a.hp <= 0) continue;
      if (dist(a, this.home) < 6 || this.herded.has(a.id) && a.order.type === 'move') continue;
      this.herded.add(a.id);
      w.issue({ type: 'move', unitIds: [a.id], x: this.home.x + this.dir.z * 3, z: this.home.z - this.dir.x * 3, attackMove: false });
    }
  }

  // ---------- Strid ----------

  /** Fiendesoldater som syns nära basen (stadshus, byggnader, villagers). */
  private threats(w: World): Unit[] {
    const o = this.owner;
    const points: { x: number; z: number; r: number }[] = [];
    for (const tc of w.townCenters(o)) points.push({ x: tc.tx + 2, z: tc.tz + 2, r: 14 });
    for (const b of w.buildings) if (b.owner === o && b.kind !== 'farm' && BUILDING_TYPES[b.kind].size >= 2) points.push({ x: b.tx + 1, z: b.tz + 1, r: 8 });
    const out: Unit[] = [];
    for (const e of w.units) {
      if (e.owner !== this.enemy || e.hp <= 0 || e.garrisonedIn !== null || !isMilitary(e.kind)) continue;
      if (!w.isVisible(o, Math.floor(e.x), Math.floor(e.z))) continue;
      const far = UNIT_TYPES[e.kind].deploys ? 8 : 0; // blidan river på långt håll
      if (points.some((p) => Math.abs(e.x - p.x) < p.r + far && Math.abs(e.z - p.z) < p.r + far) || this.vills.some((v) => v.garrisonedIn === null && dist(v, e) < 6)) out.push(e);
    }
    return out;
  }

  private center(us: { x: number; z: number }[]): { x: number; z: number } {
    let x = 0;
    let z = 0;
    for (const u of us) {
      x += u.x;
      z += u.z;
    }
    return { x: x / Math.max(1, us.length), z: z / Math.max(1, us.length) };
  }

  /** Ger en anfall-gå-order bara till dem som inte redan slåss eller är på väg dit. Den som river en byggnad avbryts bara av fiender (`foes`). */
  private attackMove(w: World, units: Unit[], to: { x: number; z: number }, foes = false): void {
    const ids = units.filter((u) => {
      if (u.order.type === 'attack') return false;
      if (u.order.type === 'raze' && (!foes || UNIT_TYPES[u.kind].class === 'siege')) return false;
      if (u.order.type === 'move' && u.order.attackMove && Math.hypot(u.order.x - to.x, u.order.z - to.z) < 4) return false;
      return true;
    }).map((u) => u.id);
    if (ids.length) w.issue({ type: 'move', unitIds: ids, x: to.x, z: to.z, attackMove: true });
  }

  private armyControl(w: World): void {
    const o = this.owner;
    const t = w.time;
    const threats = this.threats(w);
    this.underAttack = threats.length > 0;
    const myPower = this.power(w, this.army);

    // --- Villagers i skydd när det är farligt, ut igen när det är lugnt ---
    if (threats.length) {
      this.lastThreat = t;
      const threatPower = this.power(w, threats, this.enemy);
      const c = this.center(threats);
      const defenders = this.army.filter((u) => dist(u, c) < 14);
      if (threatPower < 18 && threats.length <= 2 && defenders.length === 0) {
        // En ensam spejare som stör: tre villagers per fiende slår tillbaka (som i AoE2), resten jobbar vidare.
        for (const e of threats) {
          const fighters = this.vills
            .filter((v) => v.garrisonedIn === null && dist(v, e) < 9 && !(v.order.type === 'attack' && v.order.targetId === e.id))
            .sort((a, b) => dist(a, e) - dist(b, e) || a.id - b.id)
            .slice(0, Math.max(0, 3 - this.vills.filter((v) => v.order.type === 'attack' && v.order.targetId === e.id).length));
          if (fighters.length) w.issue({ type: 'attack', unitIds: fighters.map((v) => v.id), targetId: e.id });
        }
      } else if (threatPower > this.power(w, defenders) * 0.8) {
        const flee = this.vills.filter((v) => v.garrisonedIn === null && v.order.type !== 'shelter' && threats.some((e) => dist(e, v) < 5.5));
        if (flee.length) w.issue({ type: 'seekShelter', unitIds: flee.map((v) => v.id) });
      }
    } else {
      // Inget hot kvar: villagers som jagade en spejare går tillbaka till jobbet.
      const chasers = this.vills.filter((v) => v.order.type === 'attack');
      if (chasers.length) w.issue({ type: 'stop', unitIds: chasers.map((v) => v.id) });
    }
    // Ut ur skyddet så fort ingen fiende står nära just den byggnaden (stadshuset skjuter inte, så att sitta inne kostar bara).
    if (t - this.lastThreat > 3 || this.ticks % (this.lv.think * 4) === 0) {
      const shelters = new Map<number, Unit>();
      for (const v of this.vills) if (v.garrisonedIn !== null) shelters.set(v.garrisonedIn, v);
      for (const [id] of shelters) {
        const at = this.shelterPos(w, id);
        if (at && !threats.some((e) => dist(e, at) < 10)) w.issue({ type: 'ungarrison', unitIds: [], shelterId: id });
      }
    }

    // --- Försvar: hela armén (utom ett anfall långt borta som klarar sig) mot hotet ---
    if (threats.length) {
      const c = this.center(threats);
      const threatPower = this.power(w, threats, this.enemy);
      const attacking = this.state === 'attack' && this.attackers.size > 0;
      if (!attacking || threatPower > myPower * 0.35) {
        this.state = 'defend';
        this.attackers.clear();
        this.attackMove(w, this.army, c, true);
        return;
      }
      // Anfallet fortsätter; de som står hemma försvarar.
      this.attackMove(w, this.army.filter((u) => !this.attackers.has(u.id)), c, true);
    } else if (this.state === 'defend') {
      this.state = 'home';
    }

    if (this.state === 'retreat') {
      const home = this.army.filter((u) => dist(u, this.staging) < 6).length;
      if (t > this.retreatUntil || home >= this.army.length * 0.7) this.state = 'home';
      return;
    }

    if (this.state === 'home') {
      // Samla armén vid uppställningsplatsen.
      for (const u of this.army) {
        if (u.order.type === 'idle' && dist(u, this.staging) > 6) w.issue({ type: 'move', unitIds: [u.id], x: this.staging.x, z: this.staging.z, attackMove: true });
      }
      const a = ageIndex(w.age[o]);
      const enemyPower = this.knownEnemyPower(w);
      const ready = this.army.filter((u) => dist(u, this.staging) < 9);
      const readyPower = this.power(w, ready);
      const popFull = w.popUsed(o) >= Math.min(195, w.popCap(o) - 1) && w.popCap(o) >= 150;
      if ((readyPower >= this.lv.attackMin[a] && readyPower >= enemyPower * 1.3) || (popFull && readyPower > 0)) {
        this.state = 'attack';
        this.attackers = new Set(ready.map((u) => u.id));
        this.attackStartPower = readyPower;
        this.attackTarget = this.pickTarget(w);
        this.lastEnemyNearTarget = t;
        this.attackMove(w, ready, this.attackTarget);
      }
      return;
    }

    if (this.state === 'attack') {
      const group = this.army.filter((u) => this.attackers.has(u.id));
      // Förstärkningar: när fem står redo hemma går de efter.
      const fresh = this.army.filter((u) => !this.attackers.has(u.id) && dist(u, this.staging) < 9);
      if (fresh.length >= 5) for (const u of fresh) this.attackers.add(u.id);
      const gp = this.power(w, group);
      if (!group.length || gp < this.attackStartPower * 0.35) {
        this.retreat(w, group);
        return;
      }
      const c = this.center(group);
      // Strid nära gruppen: räcker styrkan? Annars reträtt.
      const near = w.units.filter((e) => e.owner === this.enemy && e.hp > 0 && e.garrisonedIn === null && isMilitary(e.kind) && dist(e, c) < 12 && w.isVisible(o, Math.floor(e.x), Math.floor(e.z)));
      const nearPower = this.power(w, near, this.enemy);
      if (nearPower > 0 && this.power(w, group.filter((u) => dist(u, c) < 12)) < nearPower * 0.55) {
        this.retreat(w, group);
        return;
      }
      // Eftersläntrare samlas.
      for (const u of group) if (dist(u, c) > 14 && u.order.type !== 'attack') w.issue({ type: 'move', unitIds: [u.id], x: c.x, z: c.z, attackMove: true });
      // Mål: närmaste synliga fiende (villagers först), annars nästa kända mål.
      const prey = w.units
        .filter((e) => e.owner === this.enemy && e.hp > 0 && e.garrisonedIn === null && !isAnimal(e.kind) && dist(e, c) < 14 && w.isVisible(o, Math.floor(e.x), Math.floor(e.z)) && !this.underCastle(w, e))
        .sort((a, b) => (a.kind === 'villager' ? -3 : 0) + dist(a, c) - ((b.kind === 'villager' ? -3 : 0) + dist(b, c)))[0];
      if (prey) {
        this.lastEnemyNearTarget = t;
        this.attackMove(w, group, prey, true);
        return;
      }
      if (this.siegeCastle(w, group, c)) {
        this.lastEnemyNearTarget = t;
        return;
      }
      // Någon river fortfarande: målet är inte klart än.
      if (group.some((u) => u.order.type === 'raze')) this.lastEnemyNearTarget = t;
      if (!this.attackTarget || (dist(c, this.attackTarget) < 6 && t - this.lastEnemyNearTarget > 8)) {
        this.attackTarget = this.pickTarget(w, this.attackTarget);
        this.lastEnemyNearTarget = t;
      }
      this.attackMove(w, group, this.attackTarget);
    }
  }

  /**
   * Med blidor eller minst två murbräckor i gruppen: skicka dem mot närmaste borg, torn eller stadshus och låt resten hålla
   * sig runt dem (blidorna står utanför skotthåll, murbräckorna tar emot pilarna). false = inget att belägra med, eller inget
   * sådant mål i närheten.
   */
  private siegeCastle(w: World, group: Unit[], c: { x: number; z: number }): boolean {
    const trebs = group.filter((u) => u.kind === 'trebuchet' && dist(u, c) < 20);
    const rams = group.filter((u) => UNIT_TYPES[u.kind].onlyStructures && dist(u, c) < 20);
    if (!trebs.length && rams.length < 2) return false;
    const siege = [...trebs, ...rams];
    const mid = (s: Producer) => ({ x: s.tx + s.size / 2, z: s.tz + s.size / 2 });
    const goal = this.sites.filter((s) => (s.kind === 'castle' || s.kind === 'tower' || s.kind === 'bombardTower' || s.kind === 'townCenter') && dist(mid(s), c) < 32)
      .sort((a, b) => dist(mid(a), c) - dist(mid(b), c) || a.id - b.id)[0];
    if (!goal) return false;
    const ids = siege.filter((u) => !(u.order.type === 'raze' && u.order.buildingId === goal.id)).map((u) => u.id);
    if (ids.length) w.issue({ type: 'attack', unitIds: ids, targetId: goal.id });
    const guard = this.center(trebs.length ? trebs : rams);
    for (const u of group) {
      if (siege.includes(u) || u.order.type === 'attack' || dist(u, guard) < 5) continue;
      if (u.order.type === 'move' && Math.hypot(u.order.x - guard.x, u.order.z - guard.z) < 4) continue;
      w.issue({ type: 'move', unitIds: [u.id], x: guard.x, z: guard.z, attackMove: true });
    }
    return true;
  }

  private shelterPos(w: World, id: number): { x: number; z: number } | null {
    const p = w.producerById(id);
    if (p) return { x: p.tx + p.size / 2, z: p.tz + p.size / 2 };
    const b = w.buildings.find((q) => q.id === id);
    return b ? { x: b.tx + b.size / 2, z: b.tz + b.size / 2 } : null;
  }

  private retreat(w: World, group: Unit[]): void {
    this.state = 'retreat';
    this.retreatUntil = w.time + 15;
    this.attackers.clear();
    if (group.length) w.issue({ type: 'move', unitIds: group.map((u) => u.id), x: this.staging.x, z: this.staging.z, attackMove: false });
  }

  /** Står platsen inom skotthåll för en känd fiendeborg? (Utan blidor går man inte dit frivilligt.) */
  private underCastle(w: World, p: { x: number; z: number }): boolean {
    return this.sites.some((b) => {
      if (b.kind !== 'castle' || !b.done) return false;
      const dx = Math.max(b.tx - p.x, 0, p.x - (b.tx + b.size));
      const dz = Math.max(b.tz - p.z, 0, p.z - (b.tz + b.size));
      return Math.hypot(dx, dz) < w.arrowRange(this.enemy, 'castle') + 1;
    });
  }

  /** Anfallsmål: där fiendens villagers senast setts (flest på en gång), annars stadshuset/basen. */
  private pickTarget(w: World, not?: { x: number; z: number } | null): { x: number; z: number } {
    let best: { x: number; z: number } | null = null;
    let bs = -Infinity;
    const vills = [...this.seen.values()].filter((s) => s.kind === 'villager' && w.time - s.t < 90);
    for (const s of vills) {
      if ((not && dist(s, not) < 5) || this.underCastle(w, s)) continue;
      let n = 0;
      for (const q of vills) if (dist(q, s) < 6) n++;
      const score = n * 3 - dist(s, this.home) * 0.05 - (w.time - s.t) * 0.05;
      if (score > bs) {
        bs = score;
        best = { x: s.x, z: s.z };
      }
    }
    if (best) return best;
    // Inga villagers att jaga: riv det som finns kvar. Stadshuset och det som tränar enheter först, inte under en borg.
    const site = this.sites
      .map((s) => ({ s, x: s.tx + s.size / 2, z: s.tz + s.size / 2 }))
      .filter((p) => !(not && dist(p, not) < 5) && !this.underCastle(w, p))
      .sort((a, b) => dist(a, this.home) - (a.s.kind === 'townCenter' ? 25 : TRAINS[a.s.kind] ? 10 : 0) - dist(b, this.home) + (b.s.kind === 'townCenter' ? 25 : TRAINS[b.s.kind] ? 10 : 0) || a.s.id - b.s.id)[0];
    if (site) return { x: site.x, z: site.z };
    const tc = this.sites.find((p) => p.kind === 'townCenter' && p.done);
    const base = tc ? { x: tc.tx + 2, z: tc.tz + 2 } : this.enemyGuess;
    if (not && dist(base, not) < 5) {
      // Runt basen: där guld och skog brukar finnas (en bit ut åt sidan).
      const side = this.ticks % 2 === 0 ? 1 : -1;
      return { x: base.x + this.dir.z * 9 * side, z: base.z - this.dir.x * 9 * side };
    }
    return base;
  }

  // ---------- Mikro (svår) ----------

  private micro(w: World): void {
    const t = w.time;
    for (const u of this.army) {
      const d = UNIT_TYPES[u.kind];
      if (d.range < 1 || d.deploys || u.garrisonedIn !== null) continue;
      if ((this.kiteUntil.get(u.id) ?? 0) > t) continue;
      if (d.splash) {
        this.aimMangonel(w, u);
        continue;
      }
      // Skyttar: backa från fotfolk som kommer för nära (precis efter ett skott). Ryttare springer ifatt ändå.
      if (u.cooldown < 0.4) continue;
      const speed = w.stats(u.owner, u.kind).speed;
      let threat: Unit | undefined;
      let td = 1.6;
      for (const e of w.units) {
        if (e.owner !== this.enemy || e.hp <= 0 || e.garrisonedIn !== null) continue;
        const ed = UNIT_TYPES[e.kind];
        if (ed.range >= 1 || !isMilitary(e.kind) || w.stats(e.owner, e.kind).speed > speed * 1.15) continue;
        const dd = dist(u, e) - d.radius - ed.radius;
        if (dd < td) {
          td = dd;
          threat = e;
        }
      }
      if (threat) this.stepAway(w, u, threat, 2.2);
    }
  }

  private stepAway(w: World, u: Unit, from: { x: number; z: number }, len: number): void {
    const dx = u.x - from.x;
    const dz = u.z - from.z;
    const l = Math.hypot(dx, dz) || 1;
    for (const ang of [0, 0.6, -0.6, 1.2, -1.2]) {
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      const x = u.x + ((dx * c - dz * s) / l) * len;
      const z = u.z + ((dx * s + dz * c) / l) * len;
      if (isBlocked(w.grid, Math.floor(x), Math.floor(z))) continue;
      w.issue({ type: 'move', unitIds: [u.id], x, z, attackMove: false });
      this.kiteUntil.set(u.id, w.time + 0.7);
      return;
    }
  }

  /** Katapulten: skjut där flest fiender står tätt och inga egna; backa från närstridare. */
  private aimMangonel(w: World, u: Unit): void {
    const d = UNIT_TYPES[u.kind];
    const range = w.stats(u.owner, u.kind).range;
    const splash = w.siegeTuning.splash;
    const enemies = w.units.filter((e) => e.owner === this.enemy && e.hp > 0 && e.garrisonedIn === null && !isAnimal(e.kind) && dist(e, u) < range + 3 && w.isVisible(this.owner, Math.floor(e.x), Math.floor(e.z)));
    const close = enemies.find((e) => UNIT_TYPES[e.kind].range < 1 && dist(e, u) - d.radius - UNIT_TYPES[e.kind].radius < (d.minRange ?? 0) + 0.5);
    if (close) {
      this.stepAway(w, u, close, 3);
      return;
    }
    if (u.cooldown > 0.6) return;
    let best: Unit | undefined;
    let bs = 1.5;
    for (const e of enemies) {
      const edge = dist(e, u) - d.radius - UNIT_TYPES[e.kind].radius;
      if (edge < (d.minRange ?? 0) + 0.2 || edge > range) continue;
      let s = 0;
      for (const q of enemies) if (dist(q, e) < splash + 0.3) s += 1;
      for (const q of this.army) if (dist(q, e) < splash + 0.5) s -= 2;
      for (const v of this.vills) if (dist(v, e) < splash + 0.5) s -= 2;
      if (s > bs) {
        bs = s;
        best = e;
      }
    }
    const cur = u.order.type === 'attack' ? u.order.targetId : -1;
    if (best && best.id !== cur) w.issue({ type: 'attack', unitIds: [u.id], targetId: best.id });
  }
}
