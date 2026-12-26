// Texter till infopanelen och knapparnas effektlappar. Siffrorna kommer från src/sim/unitInfo.ts
// (samma tabeller som striden), här görs de bara till svenska.

import {
  BUILDING_TYPES, RESOURCES, RESOURCE_KINDS, TECHS, TOWER_LEVELS, UNIT_TYPES,
  type Cost, type TechId, type UnitClass, type UnitKind,
} from '../sim/defs';
import type { StatChange, StatKey, TechEffects } from '../sim/unitInfo';

/** Tal på svenska, högst `d` decimaler. */
export const num = (n: number, d = 1): string => n.toLocaleString('sv-SE', { maximumFractionDigits: d });
const pct = (n: number): string => `${Math.round(n * 100)}\u00a0%`;

/** "40🪵 120🪨" – kompakt så att det får plats på knapparna. */
export const costText = (c: Cost): string =>
  RESOURCE_KINDS.filter((k) => c[k]).map((k) => `${c[k]}${RESOURCES[k].icon}`).join(' ');

/** Klassens namn i ental (rubriken) och efter "mot". */
export const CLASS_NAME: Record<UnitClass, { one: string; vs: string }> = {
  villager: { one: 'Arbetare', vs: 'villagers' },
  infantry: { one: 'Fotfolk', vs: 'fotfolk' },
  archer: { one: 'Skytt', vs: 'skyttar' },
  cavalry: { one: 'Ryttare', vs: 'ryttare' },
  monk: { one: 'Munk', vs: 'munkar' },
  siege: { one: 'Belägringsvapen', vs: 'belägringsvapen' },
  dummy: { one: 'Träningsdocka', vs: 'träningsdockor' },
  animal: { one: 'Djur', vs: 'djur' },
};

export const STAT_NAME: Record<StatKey, string> = {
  hp: 'Hälsa',
  damage: 'Skada',
  meleeArmor: 'Rustning mot närstrid',
  pierceArmor: 'Rustning mot pilar',
  range: 'Räckvidd',
  speed: 'Fart',
  sight: 'Synvidd',
  cooldown: 'Tid mellan anfall',
  bonus: 'Bonusskada',
  vsBuildings: 'Extra mot byggnader',
};

/** Enhetens ikon och namn. */
export const unitName = (k: UnitKind): string => `${UNIT_TYPES[k].icon} ${UNIT_TYPES[k].name}`;

/**
 * Kort effekt, t.ex. "+1⚔️ +1🎯". Tom för epoker och linjeuppgraderingar (de har egna namn).
 * short = på knappen: bara det som väger tyngst när allt inte får plats (vävstol: hälsan, skottkärra: lasten, pilar: inte synvidden).
 */
export function techTag(id: TechId, short = false): string {
  const t = TECHS[id];
  const out: string[] = [];
  if (t.hp) out.push(`+${t.hp}❤️`);
  if (t.attack) out.push(`+${t.attack}⚔️`);
  if (t.range) out.push(`+${t.range}🎯`);
  if (t.meleeArmor || t.pierceArmor) out.push(`+${t.meleeArmor ?? 0}/${t.pierceArmor ?? 0}🛡️`);
  if (t.speed) out.push(`+${pct(t.speed)}🏃`);
  if (t.carry) out.push(`+${pct(t.carry)}🎒`);
  for (const r of RESOURCE_KINDS) if (t.gather?.[r]) out.push(`+${pct(t.gather[r]!)}${RESOURCES[r].icon}`);
  if (t.farmFood) out.push(`+${t.farmFood}${RESOURCES.food.icon}`);
  if (t.trainRate) out.push(`+${pct(t.trainRate)}⏱️`);
  if (t.sight && !t.convertRange && !(short && t.range)) out.push(`+${t.sight}👁️`);
  if (t.convertRange) out.push(`+${t.convertRange}🎯`);
  if (t.faithRate) out.push(`+${pct(t.faithRate)}🙏`);
  if (t.resist) out.push(`+${t.resist}🙏`);
  if (t.shelterHeal) out.push(`×${t.shelterHeal}❤️`);
  if (t.buildingHp) out.push(`+${pct(t.buildingHp)}🏠`);
  if (t.castleHp) out.push(`+${pct(t.castleHp)}🏰`);
  if (t.towerAttack) out.push(`+${t.towerAttack[0]}–${t.towerAttack[2]}⚔️`);
  if (t.footDamage) out.push(`+${t.footDamage}⚔️`);
  if (t.buildRate) out.push(`+${pct(t.buildRate)}🔨`);
  if (t.vsBuildings) out.push(`+${t.vsBuildings}🏠`);
  if (t.siegeVsBuildings) out.push(`+${pct(t.siegeVsBuildings)}🏠`);
  if (short && t.hp) return out[0];
  if (short && t.carry) return out[out.length - 1];
  if (short && t.siegeVsBuildings) return out[0];
  return out.join(' ');
}

export interface EffectLine {
  label: string;
  /** HTML (bara egna texter, aldrig inmatning). */
  text: string;
}

const arrow = (from: string, to: string): string => `${from}\u00a0→\u00a0<b class="up">${to}</b>`;

const value = (c: StatChange, n: number, move: number): string => {
  if (c.stat === 'speed') return `${num(n * move, 2)}`;
  if (c.stat === 'cooldown') return `${num(n)}\u00a0s`;
  if (c.stat === 'bonus') return `+${n}`;
  return num(n);
};

/** Allt uppgraderingen ändrar, en rad per värde: "Skada: Svärdsman 6 → 7 · Spjutbärare 3 → 4". */
export function effectLines(e: TechEffects, tempo: { move: number; gather: number; train: number }): EffectLine[] {
  const out: EffectLine[] = [];
  const line = e.units.length === 1 && e.units[0].from !== e.units[0].to ? e.units[0] : undefined;
  if (line) {
    // Linjeuppgradering: en enhet byter namn och får nya värden.
    out.push({ label: 'Blir', text: `${arrow(unitName(line.from), unitName(line.to))} – även de som redan finns` });
    for (const c of line.changes) {
      out.push({ label: c.vs ? `Bonus mot ${CLASS_NAME[c.vs].vs}` : STAT_NAME[c.stat], text: arrow(value(c, c.from, tempo.move), value(c, c.to, tempo.move)) });
    }
  } else {
    const byStat = new Map<StatKey, string[]>();
    for (const u of e.units) {
      for (const c of u.changes) {
        const list = byStat.get(c.stat) ?? [];
        list.push(`${unitName(u.to)} ${arrow(value(c, c.from, tempo.move), value(c, c.to, tempo.move))}`);
        byStat.set(c.stat, list);
      }
    }
    for (const [stat, list] of byStat) out.push({ label: STAT_NAME[stat], text: list.join('<br>') });
  }
  if (e.arrows) {
    const { attack, range, sight } = e.arrows;
    const parts = (reach: boolean) => [attack ? `+${attack} skada` : '', reach && range ? `+${range} räckvidd` : '', sight ? `+${sight} synvidd` : ''].filter(Boolean).join(', ');
    if (range) {
      out.push({ label: 'Torn och borg', text: `<b class="up">${parts(true)}</b>` });
      out.push({ label: 'Stadshus', text: `<b class="up">${parts(false)}</b>` });
    } else out.push({ label: 'Torn, borg och stadshus', text: `<b class="up">${parts(true)}</b>` });
  }
  for (const s of e.structures) {
    const same = s.from.meleeArmor === s.to.meleeArmor && s.from.pierceArmor === s.to.pierceArmor;
    out.push({
      label: `${BUILDING_TYPES[s.kind].icon} ${BUILDING_TYPES[s.kind].name}`,
      text: `❤️${arrow(num(s.from.hp, 0), num(s.to.hp, 0))}${same ? '' : `<br>🛡️${arrow(`${s.from.meleeArmor}/${s.from.pierceArmor}`, `${s.to.meleeArmor}/${s.to.pierceArmor}`)}`}`,
    });
  }
  if (e.carry) out.push({ label: 'Villagern bär', text: arrow(num(e.carry.from), num(e.carry.to)) });
  for (const g of e.gather) {
    const f = 60 * tempo.gather;
    out.push({ label: `${RESOURCES[g.res].icon} per minut och villager`, text: `${arrow(num(g.from * f, 0), num(g.to * f, 0))} (utan gångtid)` });
  }
  if (e.farmFood) out.push({ label: 'Mat per ny åker', text: arrow(num(e.farmFood.from), num(e.farmFood.to)) });
  if (e.train) {
    out.push({
      label: 'Träningstid',
      text: e.train.units.map((u) => `${unitName(u.kind)} ${arrow(num(u.from / tempo.train, 0), `${num(u.to / tempo.train, 0)}\u00a0s`)}`).join('<br>'),
    });
  }
  return out;
}

/** Uppgraderingens regler som inte är ett värde på en enhet eller byggnad (munkarnas tro, pilarnas sikte, tornens skada …). */
export function ruleLines(id: TechId, now: { faith: number; convertRange: number; shelterHeal: number }): EffectLine[] {
  const t = TECHS[id];
  const out: EffectLine[] = [];
  const up = (label: string, text: string) => out.push({ label, text: `<b class="up">${text}</b>` });
  if (t.convertRange) up('Omvänder på längre håll', `+${t.convertRange} rutor`);
  if (t.faithRate) out.push({ label: 'Tron är tillbaka efter', text: arrow(num(now.faith), `${num(now.faith / (1 + t.faithRate))}\u00a0s`) });
  if (t.convertSiege) up('Munkar kan omvända', 'belägringsvapen och de flesta byggnader');
  if (t.convertMonks) up('Munkar kan omvända', 'fiendens munkar');
  if (t.oneRests) up('Flera munkar på samma mål', 'bara en behöver vila');
  if (t.resist) up('Fienden måste be', `${t.resist} ${t.resist === 1 ? 'gång' : 'gånger'} till`);
  if (t.martyrs) up('Dina enheter som omvänds', 'dör i stället för att byta sida');
  if (t.shelterHeal) out.push({ label: 'Läkning i skydd', text: arrow(num(now.shelterHeal, 2), `${num(now.shelterHeal * t.shelterHeal, 2)}/s`) });
  if (t.buildingBonusArmor) up('Mot belägringens bonusskada', `+${t.buildingBonusArmor} rustning`);
  if (t.towerLevel) up('Pilar', `+${TOWER_LEVELS[t.towerLevel].damage - TOWER_LEVELS[t.towerLevel - 1].damage} skada`);
  if (t.towerAttack) up('Torn / vakttorn / kastal', t.towerAttack.map((n) => `+${n}`).join(' / ') + ' skada');
  if (t.footDamage) up('Fiender intill väggen', `+${t.footDamage} skada per pil`);
  if (t.buildRate) up('Villagers bygger', `${pct(t.buildRate)} fortare`);
  if (t.ballistics) up('Pilar och bultar', 'träffar också mål som rör sig');
  if (t.trebuchetDamage) up('Blidor', `+${pct(t.trebuchetDamage)} skada, glödande stenar`);
  if (t.siegeVsBuildings) up('Bonusskada mot byggnader', `+${pct(t.siegeVsBuildings)}`);
  if (t.vsBuildings) up('Skada mot byggnader', `+${t.vsBuildings}`);
  if (t.spies) up('Du ser', 'allt som fienden ser');
  if (id === 'bombardTowerTech') up('Ny byggnad', `${BUILDING_TYPES.bombardTower.icon} ${BUILDING_TYPES.bombardTower.name}`);
  return out;
}
