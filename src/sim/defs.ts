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
  /** Hur långt bort enheten själv upptäcker fiender (0 = aldrig). */
  aggro: number;
}

export const UNIT_TYPES: Record<UnitKind, UnitDef> = {
  villager: { name: 'Villager', hp: 25, speed: 2.3, radius: 0.26, damage: 3, range: 0.25, cooldown: 1.5, aggro: 0 },
  soldier: { name: 'Soldat', hp: 45, speed: 2.6, radius: 0.3, damage: 6, range: 0.3, cooldown: 1.2, aggro: 5 },
  dummy: { name: 'Träningsdocka', hp: 120, speed: 0, radius: 0.32, damage: 0, range: 0, cooldown: 1, aggro: 0 },
};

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
}

/** Stadshusets (TC) skyddsplatser. */
export const TOWN_CENTER_GARRISON = 15;

export const BUILDING_TYPES: Record<BuildingKind, BuildingDef> = {
  house: { name: 'Hus', category: 'eco', size: 2, buildTime: 8, icon: '🏠' },
  mill: { name: 'Kvarn', category: 'eco', size: 2, buildTime: 12, icon: '🌾' },
  lumber: { name: 'Sågverk', category: 'eco', size: 2, buildTime: 12, icon: '🪵' },
  mine: { name: 'Gruvläger', category: 'eco', size: 2, buildTime: 12, icon: '⛏️' },
  market: { name: 'Marknad', category: 'eco', size: 3, buildTime: 20, icon: '⚖️' },
  barracks: { name: 'Kasern', category: 'mil', size: 3, buildTime: 16, icon: '⚔️' },
  archery: { name: 'Skyttebana', category: 'mil', size: 3, buildTime: 16, icon: '🏹' },
  stable: { name: 'Stall', category: 'mil', size: 3, buildTime: 16, icon: '🐎' },
  tower: { name: 'Torn', category: 'mil', size: 1, buildTime: 12, icon: '🗼', garrison: 5 },
};

export const BUILDINGS_BY_CATEGORY: Record<BuildingCategory, BuildingKind[]> = {
  eco: ['house', 'mill', 'lumber', 'mine', 'market'],
  mil: ['barracks', 'archery', 'stable', 'tower'],
};
