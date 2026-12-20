// Enhets- och byggnadsdata. Egna namn och siffror – bara platshållare för prototypen.

export type UnitKind = 'villager' | 'swordsman' | 'spearman' | 'archer' | 'skirmisher' | 'scout' | 'knight' | 'dummy';

/** Klass styr bonusskada och vilka uppgraderingar som gäller. */
export type UnitClass = 'villager' | 'infantry' | 'archer' | 'cavalry' | 'dummy';
export type AttackType = 'melee' | 'pierce';
export type Age = 'dark' | 'feudal' | 'castle' | 'imperial';

export interface UnitDef {
  name: string;
  /** Pluralform (markeringstexten). */
  plural: string;
  icon: string;
  class: UnitClass;
  hp: number;
  /** Rutor per sekund. */
  speed: number;
  radius: number;
  damage: number;
  /** Närstrid (svärd, spjut) eller pil – avgör vilken rustning som räknas. */
  attackType: AttackType;
  /** Räckvidd kant till kant, i rutor. */
  range: number;
  /** Sekunder mellan slag/skott. */
  cooldown: number;
  /** Rustning mot närstrid och mot pilar. Skada = max(1, skada − rustning) + bonus. */
  armor: { melee: number; pierce: number };
  /** Extra skada mot vissa klasser (kontringssystemet). */
  bonus?: Partial<Record<UnitClass, number>>;
  /** Skjuter projektiler med den här farten (rutor/s). Saknas = närstrid. */
  projectileSpeed?: number;
  /** Hur långt bort enheten själv upptäcker fiender i aggressiv hållning (0 = aldrig). */
  aggro: number;
  /** Synvidd i rutor. Laget ser allt som någon egen enhet eller byggnad ser. */
  sight: number;
  /** Kostnad att träna (betalas när den läggs i kön, tillbaka om den tas ur kön). */
  cost: Cost;
  /** Träningstid i sekunder. */
  trainTime: number;
  /** Tidigaste epok (epoker finns inte än – används när de kommer). */
  age: Age;
}

export const UNIT_TYPES: Record<UnitKind, UnitDef> = {
  villager: {
    name: 'Villager', plural: 'villagers', icon: '🧑‍🌾', class: 'villager', hp: 25, speed: 2.3, radius: 0.26,
    damage: 3, attackType: 'melee', range: 0.25, cooldown: 1.5, armor: { melee: 0, pierce: 0 },
    aggro: 0, sight: 4, cost: { food: 50 }, trainTime: 12, age: 'dark',
  },
  // Svärdslinjen: grundmodellen finns i mörka tiden och feodaltiden. Senare ett steg i borgtiden och två i sista epoken.
  swordsman: {
    name: 'Svärdsman', plural: 'svärdsmän', icon: '🗡️', class: 'infantry', hp: 50, speed: 2.4, radius: 0.3,
    damage: 6, attackType: 'melee', range: 0.3, cooldown: 1.3, armor: { melee: 0, pierce: 1 },
    aggro: 6, sight: 6, cost: { food: 60, gold: 20 }, trainTime: 14, age: 'dark',
  },
  // Spjutlinjen: billig och svag, men stor bonus mot ryttare.
  spearman: {
    name: 'Spjutbärare', plural: 'spjutbärare', icon: '🔱', class: 'infantry', hp: 45, speed: 2.5, radius: 0.3,
    damage: 3, attackType: 'melee', range: 0.45, cooldown: 1.5, armor: { melee: 0, pierce: 0 },
    bonus: { cavalry: 14 }, aggro: 6, sight: 6, cost: { food: 35, wood: 25 }, trainTime: 12, age: 'feudal',
  },
  // Skyttelinjen: skjuter på avstånd, klen i närstrid.
  archer: {
    name: 'Bågskytt', plural: 'bågskyttar', icon: '🏹', class: 'archer', hp: 30, speed: 2.3, radius: 0.27,
    damage: 4, attackType: 'pierce', range: 4, cooldown: 2, armor: { melee: 0, pierce: 0 },
    projectileSpeed: 9, aggro: 6, sight: 7, cost: { wood: 25, gold: 45 }, trainTime: 15, age: 'feudal',
  },
  // Kastarlinjen: billig mot-skytt utan guld. Tål pilar och gör bonus mot skyttar, klen mot allt annat.
  // Räknas som skytt (får skyttarnas uppgraderingar).
  skirmisher: {
    name: 'Kastare', plural: 'kastare', icon: '🎯', class: 'archer', hp: 30, speed: 2.4, radius: 0.27,
    damage: 2, attackType: 'pierce', range: 4, cooldown: 2.4, armor: { melee: 0, pierce: 3 },
    bonus: { archer: 3 }, projectileSpeed: 8, aggro: 6, sight: 7, cost: { food: 25, wood: 35 }, trainTime: 14, age: 'feudal',
  },
  // Lätta ryttarlinjen: snabb, ser långt, tål pilar. Uppgraderas automatiskt i feodaltiden (när epoker finns).
  scout: {
    name: 'Spejare', plural: 'spejare', icon: '🐎', class: 'cavalry', hp: 45, speed: 3.8, radius: 0.36,
    damage: 3, attackType: 'melee', range: 0.3, cooldown: 2, armor: { melee: 0, pierce: 2 },
    aggro: 6, sight: 8, cost: { food: 80 }, trainTime: 15, age: 'dark',
  },
  // Tunga ryttarlinjen: dyr, tålig och slår hårt. Kontras av spjutbärare (+14 mot ryttare).
  knight: {
    name: 'Pansarryttare', plural: 'pansarryttare', icon: '🏇', class: 'cavalry', hp: 100, speed: 3.3, radius: 0.4,
    damage: 10, attackType: 'melee', range: 0.3, cooldown: 1.8, armor: { melee: 2, pierce: 2 },
    aggro: 6, sight: 5, cost: { food: 60, gold: 75 }, trainTime: 24, age: 'castle',
  },
  dummy: {
    name: 'Träningsdocka', plural: 'träningsdockor', icon: '🪆', class: 'dummy', hp: 120, speed: 0, radius: 0.32,
    damage: 0, attackType: 'melee', range: 0, cooldown: 1, armor: { melee: 0, pierce: 0 },
    aggro: 0, sight: 2, cost: {}, trainTime: 1, age: 'dark',
  },
};

/** Enheter som slåss (allt utom villagers och dockor). */
export const isMilitary = (kind: UnitKind): boolean => UNIT_TYPES[kind].class !== 'villager' && kind !== 'dummy';

// ---------- Produktion ----------

/** Allt som kan producera: byggnaderna och stadshuset (som är ett kartobjekt). */
export type ProducerKind = BuildingKind | 'townCenter';

/** Vad varje byggnad tränar. */
export const TRAINS: Partial<Record<ProducerKind, UnitKind[]>> = {
  townCenter: ['villager'],
  barracks: ['swordsman', 'spearman'],
  archery: ['archer', 'skirmisher'],
  stable: ['scout', 'knight'],
};

/** Högst så många saker i en byggnads kö. */
export const QUEUE_MAX = 10;
/** Befolkning: stadshuset och hus höjer taket, upp till POP_MAX. */
export const POP_TOWN_CENTER = 15;
export const POP_HOUSE = 5;
export const POP_MAX = 100;

// ---------- Uppgraderingar (smedjan) ----------

export type TechId = 'forging' | 'scaleMail' | 'scaleBarding' | 'fletching' | 'paddedArmor';

export interface TechDef {
  name: string;
  icon: string;
  help: string;
  cost: Cost;
  /** Forskningstid i sekunder. */
  time: number;
  /** Vilka klasser som får effekten. */
  classes: UnitClass[];
  attack?: number;
  /** Bara för närstridsskada (svärd, spjut, ryttare) – inte pilar. */
  meleeOnly?: boolean;
  meleeArmor?: number;
  pierceArmor?: number;
  range?: number;
}

export const TECHS: Record<TechId, TechDef> = {
  forging: { name: 'Härdat stål', icon: '⚒️', help: '+1 närstridsskada för fotfolk och ryttare', cost: { food: 150 }, time: 30, classes: ['infantry', 'cavalry'], attack: 1, meleeOnly: true },
  scaleMail: { name: 'Fjällbrynja', icon: '🥋', help: '+1/+1 rustning för fotfolk', cost: { food: 100 }, time: 30, classes: ['infantry'], meleeArmor: 1, pierceArmor: 1 },
  scaleBarding: { name: 'Hästpansar', icon: '🐴', help: '+1/+1 rustning för ryttare', cost: { food: 150 }, time: 30, classes: ['cavalry'], meleeArmor: 1, pierceArmor: 1 },
  fletching: { name: 'Fjäderpilar', icon: '🪶', help: '+1 skada och +1 räckvidd för skyttar', cost: { food: 100, gold: 50 }, time: 30, classes: ['archer'], attack: 1, range: 1 },
  paddedArmor: { name: 'Vadderad jacka', icon: '🧥', help: '+1/+1 rustning för skyttar', cost: { food: 100 }, time: 30, classes: ['archer'], meleeArmor: 1, pierceArmor: 1 },
};

/** Vad varje byggnad forskar fram. */
export const RESEARCHES: Partial<Record<ProducerKind, TechId[]>> = {
  blacksmith: ['forging', 'scaleMail', 'scaleBarding', 'fletching', 'paddedArmor'],
};

/** En enhets värden med spelarens uppgraderingar. */
export interface UnitStats {
  damage: number;
  meleeArmor: number;
  pierceArmor: number;
  range: number;
}

export function unitStats(kind: UnitKind, techs: ReadonlySet<TechId>): UnitStats {
  const d = UNIT_TYPES[kind];
  const s: UnitStats = { damage: d.damage, meleeArmor: d.armor.melee, pierceArmor: d.armor.pierce, range: d.range };
  for (const id of techs) {
    const t = TECHS[id];
    if (!t.classes.includes(d.class)) continue;
    if (t.attack && !(t.meleeOnly && d.attackType !== 'melee')) s.damage += t.attack;
    s.meleeArmor += t.meleeArmor ?? 0;
    s.pierceArmor += t.pierceArmor ?? 0;
    if (t.range && d.range >= 1) s.range += t.range;
  }
  return s;
}

// ---------- Marknaden ----------

/** Det som går att köpa och sälja (för guld). */
export type Tradeable = 'food' | 'wood' | 'stone';
export const TRADEABLES: Tradeable[] = ['food', 'wood', 'stone'];
/** Man handlar alltid i partier om så här mycket. */
export const TRADE_AMOUNT = 100;
/** Startpris i guld för ett parti. Priserna är gemensamma för alla spelare (som i AoE2). */
export const MARKET_START_PRICE = 100;
/** Varje köp höjer priset så här mycket, varje försäljning sänker det lika mycket. */
export const MARKET_PRICE_STEP = 6;
export const MARKET_PRICE_MIN = 25;
export const MARKET_PRICE_MAX = 400;
/** Säljer man får man priset minus marknadens avgift. */
export const MARKET_SELL_FACTOR = 0.7;
export const marketBuyPrice = (price: number): number => Math.round(price);
export const marketSellPrice = (price: number): number => Math.round(price * MARKET_SELL_FACTOR);

// ---------- Hållningar (som i AoE2) ----------

export type Stance = 'aggressive' | 'defensive' | 'standGround';
export const STANCE_LIST: Stance[] = ['aggressive', 'defensive', 'standGround'];
export const STANCES: Record<Stance, { name: string; icon: string; help: string }> = {
  aggressive: { name: 'Aggressiv', icon: '🔥', help: 'Stor aggro-radie, förföljer så länge laget ser fienden' },
  defensive: { name: 'Defensiv', icon: '🛡️', help: 'Liten aggro-radie, förföljer en bit och går tillbaka' },
  standGround: { name: 'Stå kvar', icon: '🧱', help: 'Rör sig inte, anfaller inom vapnets räckvidd' },
};
/** Defensiv: aggro-radien är så här stor del av den aggressiva. */
export const DEFENSIVE_AGGRO_FACTOR = 0.55;
/** Defensiv: förföljer högst så här långt från där jakten började, sedan tillbaka. */
export const DEFENSIVE_LEASH = 4;
/** Stadshusets och tornets synvidd; övriga byggnader ser lite runt sig. */
export const TOWN_CENTER_SIGHT = 8;
export const BUILDING_SIGHT = 3;

/** Höjdbonus: anfallare som står minst så här mycket högre gör extra skada. */
export const HEIGHT_BONUS_MIN_DIFF = 0.4;
export const HEIGHT_BONUS_FACTOR = 1.25;

export type BuildingCategory = 'eco' | 'mil';
export type BuildingKind =
  | 'house' | 'mill' | 'farm' | 'lumber' | 'mine' | 'market'
  | 'barracks' | 'archery' | 'stable' | 'blacksmith' | 'tower';

export interface BuildingDef {
  name: string;
  category: BuildingCategory;
  /** Storlek i rutor (kvadratisk). */
  size: number;
  /** Byggtid i sekunder för en villager. */
  buildTime: number;
  icon: string;
  /** Hur många enheter som kan söka skydd i byggnaden (0/saknas = inga). */
  garrison?: number;
  /** Kostnad att placera (betalas direkt, återbetalas helt om bygget avbryts). */
  cost: Cost;
  /** Resurser som villagers kan lämna här (stadshuset tar emot allt). */
  dropoff?: ResourceKind[];
  /** Synvidd (annars BUILDING_SIGHT). */
  sight?: number;
  /** Byggnad som måste finnas (färdig) innan den här kan placeras. */
  requires?: BuildingKind;
  /** Enheter kan gå över den (åkrar): blockerar inte rutnätet. */
  walkable?: boolean;
}

/** Stadshusets (TC) skyddsplatser. */
export const TOWN_CENTER_GARRISON = 15;

export const BUILDING_TYPES: Record<BuildingKind, BuildingDef> = {
  house: { name: 'Hus', category: 'eco', size: 2, buildTime: 8, icon: '🏠', cost: { wood: 30 } },
  mill: { name: 'Kvarn', category: 'eco', size: 2, buildTime: 12, icon: '🌾', cost: { wood: 80 }, dropoff: ['food'] },
  farm: { name: 'Åker', category: 'eco', size: 3, buildTime: 6, icon: '🌱', cost: { wood: 60 }, requires: 'mill', walkable: true },
  lumber: { name: 'Sågverk', category: 'eco', size: 2, buildTime: 12, icon: '🪵', cost: { wood: 80 }, dropoff: ['wood'] },
  mine: { name: 'Gruvläger', category: 'eco', size: 2, buildTime: 12, icon: '⛏️', cost: { wood: 80 }, dropoff: ['gold', 'stone'] },
  market: { name: 'Marknad', category: 'eco', size: 3, buildTime: 20, icon: '⚖️', cost: { wood: 150 } },
  barracks: { name: 'Kasern', category: 'mil', size: 3, buildTime: 16, icon: '⚔️', cost: { wood: 140 } },
  archery: { name: 'Skyttebana', category: 'mil', size: 3, buildTime: 16, icon: '🏹', cost: { wood: 140 } },
  stable: { name: 'Stall', category: 'mil', size: 3, buildTime: 16, icon: '🐎', cost: { wood: 140 } },
  blacksmith: { name: 'Smedja', category: 'mil', size: 3, buildTime: 16, icon: '⚒️', cost: { wood: 150 } },
  tower: { name: 'Torn', category: 'mil', size: 1, buildTime: 12, icon: '🗼', garrison: 5, cost: { wood: 40, stone: 120 }, sight: 8 },
};

export const BUILDINGS_BY_CATEGORY: Record<BuildingCategory, BuildingKind[]> = {
  eco: ['house', 'mill', 'farm', 'lumber', 'mine', 'market'],
  mil: ['barracks', 'archery', 'stable', 'blacksmith', 'tower'],
};

// ---------- Resurser ----------

export type ResourceKind = 'food' | 'wood' | 'gold' | 'stone';
export const RESOURCE_KINDS: ResourceKind[] = ['food', 'wood', 'gold', 'stone'];
export type Cost = Partial<Record<ResourceKind, number>>;
export type Stock = Record<ResourceKind, number>;

export interface ResourceDef {
  name: string;
  icon: string;
  /** Färgkodningen från designen: mat pastellröd, trä grön, guld gul, sten grå. */
  color: number;
}

export const RESOURCES: Record<ResourceKind, ResourceDef> = {
  food: { name: 'Mat', icon: '🍖', color: 0xe08a86 },
  wood: { name: 'Trä', icon: '🪵', color: 0x6fae5a },
  gold: { name: 'Guld', icon: '🪙', color: 0xe3b53e },
  stone: { name: 'Sten', icon: '🪨', color: 0xa9a59c },
};

/** Stadshusets ikon (🏰 är reserverad för borgen som kommer senare). */
export const TOWN_CENTER_ICON = '🏛️';

/** Manuell samlingsplats (rally-linje, TC-kortets ram): isblå. */
export const MANUAL_RALLY_COLOR = 0xbfe3ff;

export const START_STOCK: Stock = { food: 200, wood: 200, gold: 100, stone: 150 };

/** Hur mycket en villager bär innan den går och lämnar. */
export const CARRY_CAPACITY = 10;

// ---------- Åkrar (som i AoE2) ----------
/** Mat i en ny åker. */
export const FARM_FOOD = 175;
/** Bondens takt (mat/s, före tempot) – ungefär som bärplockning. */
export const FARM_RATE = 0.7;
/** Omsådd när åkern är slut (automatiskt om inställningen är på och träet räcker). */
export const FARM_RESEED_COST: Cost = { wood: 60 };
/** Bonden flyttar sig till nästa hörn av åkern så här ofta (sekunder), och går så här fort när den arbetar. */
export const FARM_STEP_SECONDS = 3;
export const FARM_WALK_SPEED = 0.45;

/** Insamlingsfart i enheter per sekund när villagern står vid fyndigheten. */
export const GATHER_RATE: Record<ResourceKind, number> = { food: 0.75, wood: 0.85, gold: 0.75, stone: 0.7 };

/** Fyndigheter på kartan och vad de innehåller. */
export type NodeKind = 'tree' | 'berries' | 'gold' | 'stone';
export const NODE_TYPES: Record<NodeKind, { resource: ResourceKind; amount: number; name: string }> = {
  tree: { resource: 'wood', amount: 80, name: 'Träd' },
  berries: { resource: 'food', amount: 100, name: 'Bärbuske' },
  gold: { resource: 'gold', amount: 450, name: 'Guldgruva' },
  stone: { resource: 'stone', amount: 350, name: 'Stenbrott' },
};

/** Tar en fyndighet slut letar villagern efter en likadan inom så här många rutor. */
export const RETASK_RADIUS = 7;
/**
 * Smart auto-samlingsplats (stadshus): nya villagers letar fyndigheter av vald resurs inom så här
 * många rutor från stadshuset, och hoppar över fyndigheter med en synlig fiendesoldat inom AUTO_RALLY_DANGER.
 */
export const AUTO_RALLY_RADIUS = 14;
export const AUTO_RALLY_DANGER = 6;
/**
 * Val av nästa fyndighet (när en tar slut, när flera får samma order, efter bygge av avlämning):
 * poäng = avstånd fyndighet→närmaste avlämning + vikt × avstånd villager→fyndighet
 *       + trängselstraff per annan villager som redan samlar där. Lägst vinner.
 * Ger ett jämnt hygge närmast lägret i stället för en gång rakt in i skogen.
 */
export const GATHER_TRAVEL_WEIGHT = 0.5;
export const GATHER_CROWD_PENALTY = 2.5;
/** Så många villagers får samma fyndighet direkt när en grupp får en samla-order; resten sprids ut. */
export const GATHER_ORDER_PER_NODE = 2;

export function canAfford(stock: Stock, cost: Cost): boolean {
  return RESOURCE_KINDS.every((k) => stock[k] >= (cost[k] ?? 0));
}

/** Vad som fattas, t.ex. { wood: 12 }. Tomt objekt = har råd. */
export function missing(stock: Stock, cost: Cost): Cost {
  const out: Cost = {};
  for (const k of RESOURCE_KINDS) {
    const need = (cost[k] ?? 0) - stock[k];
    if (need > 0) out[k] = Math.ceil(need);
  }
  return out;
}
