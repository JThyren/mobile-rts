// Enhets- och byggnadsdata. Egna namn och siffror – bara platshållare för prototypen.

export type UnitKind = 'villager' | 'soldier' | 'dummy';

export interface UnitDef {
  name: string;
  hp: number;
  /** Rutor per sekund. */
  speed: number;
  radius: number;
  damage: number;
  /** Räckvidd kant till kant, i rutor. */
  range: number;
  /** Sekunder mellan slag. */
  cooldown: number;
  /** Hur långt bort enheten själv upptäcker fiender i aggressiv hållning (0 = aldrig). */
  aggro: number;
  /** Synvidd i rutor. Laget ser allt som någon egen enhet eller byggnad ser. */
  sight: number;
}

export const UNIT_TYPES: Record<UnitKind, UnitDef> = {
  villager: { name: 'Villager', hp: 25, speed: 2.3, radius: 0.26, damage: 3, range: 0.25, cooldown: 1.5, aggro: 0, sight: 4 },
  soldier: { name: 'Soldat', hp: 45, speed: 2.6, radius: 0.3, damage: 6, range: 0.3, cooldown: 1.2, aggro: 6, sight: 6 },
  dummy: { name: 'Träningsdocka', hp: 120, speed: 0, radius: 0.32, damage: 0, range: 0, cooldown: 1, aggro: 0, sight: 2 },
};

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
  | 'house' | 'mill' | 'lumber' | 'mine' | 'market'
  | 'barracks' | 'archery' | 'stable' | 'tower';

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
}

/** Stadshusets (TC) skyddsplatser. */
export const TOWN_CENTER_GARRISON = 15;

export const BUILDING_TYPES: Record<BuildingKind, BuildingDef> = {
  house: { name: 'Hus', category: 'eco', size: 2, buildTime: 8, icon: '🏠', cost: { wood: 30 } },
  mill: { name: 'Kvarn', category: 'eco', size: 2, buildTime: 12, icon: '🌾', cost: { wood: 80 }, dropoff: ['food'] },
  lumber: { name: 'Sågverk', category: 'eco', size: 2, buildTime: 12, icon: '🪵', cost: { wood: 80 }, dropoff: ['wood'] },
  mine: { name: 'Gruvläger', category: 'eco', size: 2, buildTime: 12, icon: '⛏️', cost: { wood: 80 }, dropoff: ['gold', 'stone'] },
  market: { name: 'Marknad', category: 'eco', size: 3, buildTime: 20, icon: '⚖️', cost: { wood: 150 } },
  barracks: { name: 'Kasern', category: 'mil', size: 3, buildTime: 16, icon: '⚔️', cost: { wood: 140 } },
  archery: { name: 'Skyttebana', category: 'mil', size: 3, buildTime: 16, icon: '🏹', cost: { wood: 140 } },
  stable: { name: 'Stall', category: 'mil', size: 3, buildTime: 16, icon: '🐎', cost: { wood: 140 } },
  tower: { name: 'Torn', category: 'mil', size: 1, buildTime: 12, icon: '🗼', garrison: 5, cost: { wood: 40, stone: 120 }, sight: 8 },
};

export const BUILDINGS_BY_CATEGORY: Record<BuildingCategory, BuildingKind[]> = {
  eco: ['house', 'mill', 'lumber', 'mine', 'market'],
  mil: ['barracks', 'archery', 'stable', 'tower'],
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

export const START_STOCK: Stock = { food: 200, wood: 200, gold: 100, stone: 150 };

/** Hur mycket en villager bär innan den går och lämnar. */
export const CARRY_CAPACITY = 10;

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
