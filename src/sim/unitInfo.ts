// Underlag till infopanelen: vad en uppgradering ändrar, vilka uppgraderingar som gäller en enhet och
// vem som gör bonusskada på vem. Allt räknas ut ur samma tabeller som striden använder, så att texten i
// spelet aldrig kan säga något annat än vad som händer. Ingen DOM och ingen formatering här.

import {
  AGE_INFO, BUILDING_TYPES, CARRY_CAPACITY, CONSCRIPTION_BUILDINGS, FARM_FOOD, GATHER_RATE, RESOURCE_KINDS, TECHS, TRAINS, UNIT_TYPES,
  ageIndex, baseKind, hitDamage, structureStats, unitStats, upgradedKind,
  type Age, type BuildingKind, type ProducerKind, type ResourceKind, type TechId, type UnitClass, type UnitKind, type UnitStats, type StructureStats,
} from './defs';

type Techs = ReadonlySet<TechId>;
const NONE: Techs = new Set<TechId>();

/** Ett värde som en uppgradering ändrar. */
export type StatKey = 'hp' | 'damage' | 'meleeArmor' | 'pierceArmor' | 'range' | 'speed' | 'sight' | 'cooldown' | 'bonus' | 'vsBuildings';
export interface StatChange {
  stat: StatKey;
  from: number;
  to: number;
  /** stat = 'bonus': mot vilken klass. */
  vs?: UnitClass;
}

const STAT_KEYS = ['hp', 'damage', 'meleeArmor', 'pierceArmor', 'range', 'speed', 'sight'] as const satisfies readonly (keyof UnitStats)[];

/** Skillnaderna mellan två uppsättningar värden (samma enhet med fler uppgraderingar, eller en ny enhetstyp). */
function diff(a: UnitKind, at: Techs, b: UnitKind, bt: Techs): StatChange[] {
  const sa = unitStats(a, at);
  const sb = unitStats(b, bt);
  const out: StatChange[] = [];
  const add = (stat: StatKey, from: number, to: number, vs?: UnitClass) => {
    if (Math.abs(from - to) > 1e-9) out.push({ stat, from, to, vs });
  };
  for (const k of STAT_KEYS) add(k, sa[k], sb[k]);
  if (a !== b) {
    const da = UNIT_TYPES[a];
    const db = UNIT_TYPES[b];
    for (const c of new Set([...Object.keys(da.bonus ?? {}), ...Object.keys(db.bonus ?? {})]) as Set<UnitClass>) {
      add('bonus', da.bonus?.[c] ?? 0, db.bonus?.[c] ?? 0, c);
    }
    add('vsBuildings', da.vsBuildings ?? 0, db.vsBuildings ?? 0);
    add('cooldown', da.cooldown, db.cooldown);
  }
  return out;
}

/** Alla enhetstyper som går att träna, i byggnadernas ordning. */
export const TRAINABLE: UnitKind[] = [...new Set(Object.values(TRAINS).flat())];

/** Alla enhetstyper som slåss i en match, även de uppgraderade. */
const ALL_LINES: UnitKind[] = (Object.keys(UNIT_TYPES) as UnitKind[]).filter((k) => TRAINABLE.includes(baseKind(k)));

/** Enhetstyperna av en klass, t.ex. ryttare = spejare, lätt ryttare och pansarryttare. */
export const kindsOfClass = (c: UnitClass): UnitKind[] => ALL_LINES.filter((k) => UNIT_TYPES[k].class === c);

export interface TechEffects {
  /** Enheter som får nya värden: från → till (olika typer vid en linjeuppgradering). */
  units: { from: UnitKind; to: UnitKind; changes: StatChange[] }[];
  /** Torn, borgar och stadshus skjuter bättre (smedjans piluppgraderingar, krutlära). Stadshuset får inte räckvidden. */
  arrows?: { attack: number; range: number; sight: number };
  /** Villagerns last. */
  carry?: { from: number; to: number };
  /** Insamling per sekund, före tempot. */
  gather: { res: ResourceKind; from: number; to: number }[];
  /** Mat i en ny åker. */
  farmFood?: { from: number; to: number };
  /** Träningstid i sekunder, före tempot. */
  train?: { buildings: ProducerKind[]; units: { kind: UnitKind; from: number; to: number }[] };
  /** Byggnader som får ny hälsa eller rustning (med ägarens epok, minst den epok där uppgraderingen finns). */
  structures: { kind: BuildingKind; from: StructureStats; to: StructureStats }[];
  /** Epok: allt som låses upp. */
  unlocks?: { buildings: BuildingKind[]; units: UnitKind[]; techs: TechId[] };
}

const sum = (techs: Techs, f: (id: TechId) => number | undefined): number => {
  let n = 0;
  for (const id of techs) n += f(id) ?? 0;
  return n;
};

/**
 * Exakt vad uppgraderingen ändrar för en spelare som redan har `techs`. Är den redan klar jämförs
 * med läget utan den, så att bladet säger samma sak före och efter.
 */
export function techEffects(id: TechId, techs: Techs, age: Age = 'imperial'): TechEffects {
  const t = TECHS[id];
  const before = new Set(techs);
  before.delete(id);
  const after = new Set(before).add(id);
  const out: TechEffects = { units: [], gather: [], structures: [] };
  // Husen och de andra byggnaderna får samma andel, så några få räcker som exempel.
  // Nivåer jämförs med nivån under (kastal mot vakttorn), även om den inte är klar än.
  const base = new Set(before);
  for (let r = t.requiresTech; r; r = TECHS[r].requiresTech) base.add(r);
  const at: Age = ageIndex(age) > ageIndex(t.age ?? 'dark') ? age : t.age ?? 'dark';
  for (const kind of ['house', 'barracks', 'townCenter', 'castle', 'tower', 'stoneWall', 'gate'] as const) {
    const [from, to] = [structureStats(kind, at, base), structureStats(kind, at, new Set(base).add(id))];
    if (from.hp !== to.hp || from.meleeArmor !== to.meleeArmor) out.structures.push({ kind, from, to });
  }
  for (const k of TRAINABLE) {
    const from = upgradedKind(k, before);
    const to = upgradedKind(k, after);
    const changes = diff(from, before, to, after);
    if (changes.length) out.units.push({ from, to, changes });
  }
  if (t.classes?.includes('archer') && (t.attack || t.range)) out.arrows = { attack: t.attack ?? 0, range: t.range ?? 0, sight: t.sight ?? 0 };
  if (t.carry) {
    const f = CARRY_CAPACITY * (1 + sum(before, (x) => TECHS[x].carry));
    out.carry = { from: f, to: f + CARRY_CAPACITY * t.carry };
  }
  for (const res of RESOURCE_KINDS) {
    const g = t.gather?.[res];
    if (!g) continue;
    const f = 1 + sum(before, (x) => TECHS[x].gather?.[res]);
    out.gather.push({ res, from: GATHER_RATE[res] * f, to: GATHER_RATE[res] * (f + g) });
  }
  if (t.farmFood) {
    const f = FARM_FOOD + sum(before, (x) => TECHS[x].farmFood);
    out.farmFood = { from: f, to: f + t.farmFood };
  }
  if (t.trainRate) {
    const f = 1 + sum(before, (x) => TECHS[x].trainRate);
    const buildings = [...CONSCRIPTION_BUILDINGS].filter((b) => TRAINS[b]?.length);
    out.train = {
      buildings,
      units: buildings.flatMap((b) => TRAINS[b]!).map((k) => {
        const kind = upgradedKind(k, before);
        return { kind, from: UNIT_TYPES[kind].trainTime / f, to: UNIT_TYPES[kind].trainTime / (f + t.trainRate!) };
      }),
    };
  }
  if (t.advance) out.unlocks = unlockedBy(t.advance);
  return out;
}

function unlockedBy(age: Age): NonNullable<TechEffects['unlocks']> {
  return {
    buildings: (Object.keys(BUILDING_TYPES) as BuildingKind[]).filter((b) => BUILDING_TYPES[b].age === age),
    units: TRAINABLE.filter((k) => UNIT_TYPES[k].age === age),
    techs: (Object.keys(TECHS) as TechId[]).filter((id) => TECHS[id].age === age && !TECHS[id].advance),
  };
}

/** Uppgraderingarna som påverkar en enhetstyp (även de som inte är forskade), i epokordning. */
export function techsFor(kind: UnitKind): TechId[] {
  const line = baseKind(kind);
  return (Object.keys(TECHS) as TechId[]).filter((id) => {
    const t = TECHS[id];
    if (t.upgrade) return baseKind(t.upgrade.from) === line;
    if (kind === 'villager' && (t.gather || t.carry || t.farmFood || t.buildRate)) return true;
    // Mordbrand: skadan mot byggnader är inte ett av enhetens vanliga värden.
    if (t.vsBuildings && t.classes?.includes(UNIT_TYPES[kind].class)) return true;
    if (kind === 'monk' && (t.convertRange || t.faithRate || t.convertSiege || t.convertMonks || t.oneRests)) return true;
    const d = UNIT_TYPES[kind];
    if (d.class === 'siege' && t.siegeVsBuildings && d.vsBuildings) return true;
    if (t.ballistics && (d.class === 'archer' || kind === 'scorpion')) return true;
    return diff(kind, NONE, kind, new Set([id])).length > 0;
  });
}

/** Vilka enheter som gör bonusskada mot den här enheten. */
export function bonusAgainst(kind: UnitKind): { kind: UnitKind; bonus: number }[] {
  const c = UNIT_TYPES[kind].class;
  return ALL_LINES.flatMap((k) => {
    const bonus = UNIT_TYPES[k].bonus?.[c];
    return bonus ? [{ kind: k, bonus }] : [];
  });
}

/** En mot en på plan mark: skada per träff och hur många träffar som krävs mot full hälsa. */
export function duel(a: UnitKind, at: Techs, b: UnitKind, bt: Techs, damageTempo: number): { perHit: number; hits: number; seconds: number } | null {
  const sa = unitStats(a, at);
  if (sa.damage <= 0) return null;
  const sb = unitStats(b, bt);
  const perHit = hitDamage(a, sa.damage, b, sb) * damageTempo;
  const hits = Math.ceil(sb.hp / perHit - 1e-9);
  return { perHit, hits, seconds: (hits - 1) * UNIT_TYPES[a].cooldown };
}

export const ageName = (a: Age | undefined): string => AGE_INFO[a ?? 'dark'].name;
