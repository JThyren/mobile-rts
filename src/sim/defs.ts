// Enhets- och byggnadsdata. Egna namn och siffror – bara platshållare för prototypen.

import type { Footprint } from './gates';
import { ICON } from './icons';

export type UnitKind =
  | 'villager' | 'swordsman' | 'spearman' | 'archer' | 'skirmisher' | 'scout' | 'knight' | 'dummy'
  // Borgtidens uppgraderingar av linjerna (som i AoE2): enheterna byter typ när uppgraderingen är klar.
  | 'longswordsman' | 'pikeman' | 'crossbowman' | 'eliteSkirmisher' | 'lightCavalry'
  // Kasernens steg i imperietiden
  | 'twoHandedSwordsman' | 'champion' | 'halberdier'
  // Klostret (borgtiden): munken hämtar reliker till klostret (som i AoE2).
  | 'monk'
  // Borgen: spelets egen unika enhet (drabant), sprängaren och blidan (imperietiden).
  | 'drabant' | 'eliteDrabant' | 'petard' | 'trebuchet'
  // Belägringsverkstaden (borgtiden): katapult (sten med områdesskada) och ballista (bult som går igenom leden).
  | 'mangonel' | 'scorpion'
  // Murbräckan (borgtiden) och dess två steg i imperietiden: river byggnader, tål pilar, fotfolk kan kliva in.
  | 'ram' | 'cappedRam' | 'siegeRam'
  // Djur (som i AoE2): får (går att ta och flytta), hjortar (flyr, spejaren kan driva dem), vildsvin (slår tillbaka).
  | 'sheep' | 'deer' | 'boar';

/** Klass styr bonusskada och vilka uppgraderingar som gäller. */
export type UnitClass = 'villager' | 'infantry' | 'archer' | 'cavalry' | 'monk' | 'siege' | 'dummy' | 'animal';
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
  /** Kortaste avstånd (kant till kant) som enheten kan skjuta på. Närmare fiender kan den inte träffa. */
  minRange?: number;
  /**
   * Belägring: stenen landar där målet stod när den sköts och skadar alla inom radien (rutor), även egna
   * (som AoE2:s mangonel). Full skada i mitten, hälften i kanten. Radien kan ändras i inställningarna.
   */
  splash?: number;
  /** Belägring: bulten flyger rakt, förbi målet, och skadar alla fiender den passerar (som AoE2:s scorpion). */
  passThrough?: boolean;
  /** Hur långt bort enheten själv upptäcker fiender i aggressiv hållning (0 = aldrig). */
  aggro: number;
  /** Synvidd i rutor. Laget ser allt som någon egen enhet eller byggnad ser. */
  sight: number;
  /** Kostnad att träna (betalas när den läggs i kön, tillbaka om den tas ur kön). */
  cost: Cost;
  /** Träningstid i sekunder. */
  trainTime: number;
  /** Tidigaste epok. */
  age: Age;
  /** Djur: mat i kadavret när djuret är dödat. */
  food?: number;
  /** Extra skada mot alla byggnader. Belägring och villagers dämpas av byggnadernas bonusrustning (murarskrå, byggmästare). */
  vsBuildings?: number;
  /** Extra skada mot murar och portar, och mot borgar (sprängaren). */
  vsWalls?: number;
  vsCastle?: number;
  /** Blida: måste ställas upp innan den skjuter och packas ihop innan den rör sig (sekunder, se siegeTuning.pack). */
  deploys?: boolean;
  /** Blida: sekunder från att armen börjar slå tills stenen släpper. */
  release?: number;
  /** Blida: rustning när den är uppställd (pilar biter inte på den, som i AoE2). */
  deployedArmor?: { melee: number; pierce: number };
  /** Sprängare: spränger sig själv intill målet och skadar allt fientligt inom radien (rutor). */
  explodes?: number;
  /** Murbräcka: slår bara byggnader och belägringsvapen, aldrig vanliga enheter. */
  onlyStructures?: boolean;
  /** Murbräcka: så många fotsoldater, skyttar eller villagers får plats inuti (se canRide). */
  carries?: number;
  /** Murbräcka: varje stöt skadar också andra byggnader och belägringsvapen inom så här många rutor (från dess mitt). */
  blast?: number;
  /** Stenens träffsäkerhet mot byggnader och mot enheter (0–1, saknas = träffar alltid där den siktar). */
  accuracy?: { building: number; unit: number };
}

export const UNIT_TYPES: Record<UnitKind, UnitDef> = {
  villager: {
    name: 'Villager', plural: 'villagers', icon: ICON.villager, class: 'villager', hp: 25, speed: 2.3, radius: 0.26,
    damage: 3, attackType: 'melee', range: 0.25, cooldown: 1.5, armor: { melee: 0, pierce: 0 }, vsBuildings: 3,
    aggro: 0, sight: 4, cost: { food: 50 }, trainTime: 12, age: 'dark',
  },
  // Svärdslinjen: grundmodellen finns i mörka tiden och feodaltiden. Sedan ett steg i borgtiden och två i imperietiden.
  swordsman: {
    name: 'Svärdsman', plural: 'svärdsmän', icon: '🗡️', class: 'infantry', hp: 50, speed: 2.4, radius: 0.3,
    damage: 6, attackType: 'melee', range: 0.3, cooldown: 1.3, armor: { melee: 0, pierce: 1 }, vsBuildings: 2,
    aggro: 6, sight: 6, cost: { food: 50, gold: 20 }, trainTime: 14, age: 'dark',
  },
  // Spjutlinjen: billig och svag, men stor bonus mot ryttare.
  spearman: {
    name: 'Spjutbärare', plural: 'spjutbärare', icon: ICON.spear, class: 'infantry', hp: 45, speed: 2.5, radius: 0.3,
    damage: 3, attackType: 'melee', range: 0.45, cooldown: 1.5, armor: { melee: 0, pierce: 0 },
    vsBuildings: 1, bonus: { cavalry: 14 }, aggro: 6, sight: 6, cost: { food: 35, wood: 25 }, trainTime: 12, age: 'feudal',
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
    name: 'Kastare', plural: 'kastare', icon: ICON.javelin, class: 'archer', hp: 30, speed: 2.4, radius: 0.27,
    damage: 2, attackType: 'pierce', range: 4, cooldown: 2.4, armor: { melee: 0, pierce: 3 },
    bonus: { archer: 3 }, projectileSpeed: 8, aggro: 6, sight: 7, cost: { food: 25, wood: 35 }, trainTime: 14, age: 'feudal',
  },
  // Lätta ryttarlinjen: snabb, ser långt, tål pilar. En spejare finns från start; fler tränas i stallet från feodaltiden.
  scout: {
    name: 'Spejare', plural: 'spejare', icon: '🐎', class: 'cavalry', hp: 45, speed: 3.8, radius: 0.36,
    damage: 3, attackType: 'melee', range: 0.3, cooldown: 2, armor: { melee: 0, pierce: 2 },
    aggro: 6, sight: 8, cost: { food: 80 }, trainTime: 15, age: 'feudal',
  },
  // Tunga ryttarlinjen: dyr, tålig och slår hårt. Kontras av spjutbärare (+14 mot ryttare).
  knight: {
    name: 'Pansarryttare', plural: 'pansarryttare', icon: ICON.knight, class: 'cavalry', hp: 100, speed: 3.3, radius: 0.4,
    damage: 10, attackType: 'melee', range: 0.3, cooldown: 1.8, armor: { melee: 2, pierce: 2 },
    aggro: 6, sight: 5, cost: { food: 60, gold: 75 }, trainTime: 24, age: 'castle',
  },
  // --- Borgtidens linjeuppgraderingar (forskas i produktionsbyggnaden, som i AoE2). Samma kostnad som grundmodellen. ---
  longswordsman: {
    name: 'Långsvärdsman', plural: 'långsvärdsmän', icon: '⚔️', class: 'infantry', hp: 60, speed: 2.4, radius: 0.31,
    damage: 9, attackType: 'melee', range: 0.35, cooldown: 1.3, armor: { melee: 1, pierce: 1 }, vsBuildings: 3,
    aggro: 6, sight: 6, cost: { food: 50, gold: 20 }, trainTime: 14, age: 'castle',
  },
  // Imperietidens två steg i svärdslinjen: svärd med två händer, ingen sköld.
  twoHandedSwordsman: {
    name: 'Tvåhandssvärdsman', plural: 'tvåhandssvärdsmän', icon: ICON.greatsword, class: 'infantry', hp: 65, speed: 2.4, radius: 0.31,
    damage: 12, attackType: 'melee', range: 0.35, cooldown: 1.3, armor: { melee: 1, pierce: 1 }, vsBuildings: 4,
    aggro: 6, sight: 6, cost: { food: 50, gold: 20 }, trainTime: 14, age: 'imperial',
  },
  champion: {
    name: 'Mästersvärdsman', plural: 'mästersvärdsmän', icon: ICON.champion, class: 'infantry', hp: 70, speed: 2.4, radius: 0.32,
    damage: 14, attackType: 'melee', range: 0.35, cooldown: 1.3, armor: { melee: 1, pierce: 1 }, vsBuildings: 4,
    aggro: 6, sight: 6, cost: { food: 50, gold: 20 }, trainTime: 14, age: 'imperial',
  },
  // Imperietidens steg i spjutlinjen.
  halberdier: {
    name: 'Hellebardiär', plural: 'hellebardiärer', icon: ICON.halberd, class: 'infantry', hp: 60, speed: 2.5, radius: 0.3,
    damage: 6, attackType: 'melee', range: 0.55, cooldown: 1.5, armor: { melee: 0, pierce: 0 },
    vsBuildings: 1, bonus: { cavalry: 32 }, aggro: 6, sight: 6, cost: { food: 35, wood: 25 }, trainTime: 12, age: 'imperial',
  },
  pikeman: {
    name: 'Pikenerare', plural: 'pikenerare', icon: ICON.pikes, class: 'infantry', hp: 55, speed: 2.5, radius: 0.3,
    damage: 4, attackType: 'melee', range: 0.55, cooldown: 1.5, armor: { melee: 0, pierce: 0 },
    vsBuildings: 1, bonus: { cavalry: 22 }, aggro: 6, sight: 6, cost: { food: 35, wood: 25 }, trainTime: 12, age: 'castle',
  },
  crossbowman: {
    name: 'Armborstskytt', plural: 'armborstskyttar', icon: ICON.crossbow, class: 'archer', hp: 35, speed: 2.3, radius: 0.28,
    damage: 5, attackType: 'pierce', range: 5, cooldown: 2, armor: { melee: 0, pierce: 0 },
    projectileSpeed: 11, aggro: 7, sight: 8, cost: { wood: 25, gold: 45 }, trainTime: 15, age: 'castle',
  },
  eliteSkirmisher: {
    name: 'Elitkastare', plural: 'elitkastare', icon: ICON.javelins, class: 'archer', hp: 35, speed: 2.4, radius: 0.28,
    damage: 3, attackType: 'pierce', range: 5, cooldown: 2.4, armor: { melee: 0, pierce: 4 },
    bonus: { archer: 4 }, projectileSpeed: 9, aggro: 7, sight: 8, cost: { food: 25, wood: 35 }, trainTime: 14, age: 'castle',
  },
  lightCavalry: {
    name: 'Lätt ryttare', plural: 'lätta ryttare', icon: '🏇', class: 'cavalry', hp: 60, speed: 3.9, radius: 0.37,
    damage: 7, attackType: 'melee', range: 0.3, cooldown: 2, armor: { melee: 0, pierce: 2 },
    aggro: 6, sight: 10, cost: { food: 80 }, trainTime: 15, age: 'castle',
  },
  // Munken (som i AoE2 DE): 100 guld, 30 hälsa, långsam, slåss inte. Omvänder fiender på avstånd (CONVERT_*),
  // helar egna (HEAL_*) och bär reliker till klostret. Ser lite längre än den når.
  monk: {
    name: 'Munk', plural: 'munkar', icon: ICON.monk, class: 'monk', hp: 30, speed: 2.0, radius: 0.27,
    damage: 0, attackType: 'melee', range: 0, cooldown: 1, armor: { melee: 0, pierce: 0 },
    aggro: 0, sight: 11, cost: { gold: 100 }, trainTime: 25, age: 'castle',
  },
  // --- Belägringsverkstaden (borgtiden). Kostnader som i AoE2 DE, tider halva, fart ~3× (0,6 → 1,8). ---
  // Katapult (AoE2:s mangonel): tung sten i en båge som landar där målet stod och skadar alla runt om.
  // Når 7 men kan inte skjuta på fiender närmare än 3. Tål pilar (6), men dör snabbt i närstrid.
  mangonel: {
    name: 'Katapult', plural: 'katapulter', icon: ICON.mangonel, class: 'siege', hp: 50, speed: 1.8, radius: 0.45,
    damage: 40, attackType: 'melee', range: 7, minRange: 3, splash: 1, vsBuildings: 35, cooldown: 6, armor: { melee: 0, pierce: 6 },
    projectileSpeed: 7, aggro: 8, sight: 9, cost: { wood: 160, gold: 135 }, trainTime: 23, age: 'castle',
  },
  // Ballista (AoE2:s scorpion): stor armborst på hjul. Bulten går igenom leden och skadar alla fiender på vägen.
  scorpion: {
    name: 'Ballista', plural: 'ballistor', icon: ICON.scorpion, class: 'siege', hp: 40, speed: 1.9, radius: 0.4,
    damage: 11, attackType: 'pierce', range: 7, minRange: 2, passThrough: true, vsBuildings: 3, cooldown: 3.6, armor: { melee: 0, pierce: 7 },
    projectileSpeed: 14, aggro: 8, sight: 9, cost: { wood: 75, gold: 75 }, trainTime: 15, age: 'castle',
  },
  // Murbräckorna (AoE2 DE:s rams): tak på hjul med en stock som svänger. River byggnader fort och pilar biter inte alls,
  // men rustningen mot närstrid är negativ: till och med villagers slår sönder dem. Fotfolk inuti gör dem snabbare och
  // starkare (se siegeTuning.crew*). Uppgraderade murbräckor träffar flera murbitar på en gång.
  ram: {
    name: 'Murbräcka', plural: 'murbräckor', icon: ICON.ram, class: 'siege', hp: 175, speed: 1.8, radius: 0.5,
    damage: 2, attackType: 'melee', range: 0.2, vsBuildings: 150, bonus: { siege: 40 }, onlyStructures: true, carries: 6,
    cooldown: 5, armor: { melee: -3, pierce: 180 }, aggro: 5, sight: 5, cost: { wood: 160, gold: 75 }, trainTime: 18, age: 'castle',
  },
  cappedRam: {
    name: 'Förstärkt murbräcka', plural: 'förstärkta murbräckor', icon: ICON.cappedRam, class: 'siege', hp: 200, speed: 1.8, radius: 0.5,
    damage: 3, attackType: 'melee', range: 0.2, vsBuildings: 160, bonus: { siege: 50 }, onlyStructures: true, carries: 6, blast: 1.5,
    cooldown: 5, armor: { melee: -2, pierce: 190 }, aggro: 5, sight: 5, cost: { wood: 160, gold: 75 }, trainTime: 18, age: 'imperial',
  },
  siegeRam: {
    name: 'Belägringsmurbräcka', plural: 'belägringsmurbräckor', icon: ICON.siegeRam, class: 'siege', hp: 270, speed: 1.8, radius: 0.5,
    damage: 4, attackType: 'melee', range: 0.2, vsBuildings: 200, bonus: { siege: 65 }, onlyStructures: true, carries: 6, blast: 2,
    cooldown: 5, armor: { melee: -1, pierce: 195 }, aggro: 5, sight: 5, cost: { wood: 160, gold: 75 }, trainTime: 18, age: 'imperial',
  },
  // --- Borgen ---
  // Drabanten: spelets egen unika enhet. Snabbt fotfolk med stor sköld som pilar knappt biter på, bra mot skyttar
  // och bra på att riva (värdena följer AoE2 DE:s snabba, sköldbärande nordiska fotfolk).
  drabant: {
    name: 'Drabant', plural: 'drabanter', icon: ICON.drabant, class: 'infantry', hp: 60, speed: 2.8, radius: 0.31,
    damage: 10, attackType: 'melee', range: 0.3, cooldown: 1.3, armor: { melee: 0, pierce: 6 }, vsBuildings: 2,
    bonus: { archer: 6 }, aggro: 6, sight: 6, cost: { food: 75, gold: 35 }, trainTime: 8, age: 'castle',
  },
  eliteDrabant: {
    name: 'Livdrabant', plural: 'livdrabanter', icon: ICON.eliteDrabant, class: 'infantry', hp: 70, speed: 2.8, radius: 0.32,
    damage: 12, attackType: 'melee', range: 0.3, cooldown: 1.3, armor: { melee: 0, pierce: 8 }, vsBuildings: 3,
    bonus: { archer: 10 }, aggro: 6, sight: 7, cost: { food: 75, gold: 35 }, trainTime: 8, age: 'imperial',
  },
  // Sprängaren (AoE2:s petard): krutfat på ryggen, spränger sig intill en mur, byggnad eller belägringsvapen.
  petard: {
    name: 'Sprängare', plural: 'sprängare', icon: ICON.petard, class: 'siege', hp: 50, speed: 2.2, radius: 0.29,
    damage: 25, attackType: 'melee', range: 0.3, cooldown: 1, armor: { melee: 0, pierce: 2 },
    vsBuildings: 500, vsWalls: 900, vsCastle: 100, explodes: 0.5,
    bonus: { siege: 60 }, aggro: 0, sight: 5, cost: { food: 65, gold: 20 }, trainTime: 13, age: 'castle',
  },
  // Blidan (AoE2:s trebuchet): når 16 rutor och river allt, men måste ställas upp först och är nästan hjälplös själv.
  trebuchet: {
    name: 'Blida', plural: 'blidor', icon: ICON.trebuchet, class: 'siege', hp: 150, speed: 2.0, radius: 0.5,
    damage: 200, attackType: 'pierce', range: 16, minRange: 4, splash: 0.5, vsBuildings: 250, cooldown: 10,
    armor: { melee: 2, pierce: 8 }, deployedArmor: { melee: 1, pierce: 150 }, deploys: true, release: 0.3, accuracy: { building: 0.8, unit: 0.15 },
    projectileSpeed: 9, aggro: 0, sight: 19, cost: { wood: 200, gold: 200 }, trainTime: 25, age: 'imperial',
  },
  // --- Djur. Ägs av ingen (GAIA) tills en spelare hittar fåren. Räknas inte i befolkningen. ---
  // Får: långsamma, ägs av den som hittar dem och kan flyttas hem till stadshuset (som i AoE2).
  sheep: {
    name: 'Får', plural: 'får', icon: '🐑', class: 'animal', hp: 7, speed: 0.8, radius: 0.26,
    damage: 0, attackType: 'melee', range: 0, cooldown: 1, armor: { melee: 0, pierce: 0 },
    aggro: 0, sight: 3, cost: {}, trainTime: 1, age: 'dark', food: 100,
  },
  // Hjort: flyr från enheter som kommer nära – spejaren kan driva den mot stadshuset.
  deer: {
    name: 'Hjort', plural: 'hjortar', icon: '🦌', class: 'animal', hp: 5, speed: 2.2, radius: 0.28,
    damage: 0, attackType: 'melee', range: 0, cooldown: 1, armor: { melee: 0, pierce: 0 },
    aggro: 0, sight: 3, cost: {}, trainTime: 1, age: 'dark', food: 140,
  },
  // Vildsvin: mycket mat, slår tillbaka mot den som anfaller. Lockas till stadshuset av en villager.
  boar: {
    name: 'Vildsvin', plural: 'vildsvin', icon: '🐗', class: 'animal', hp: 75, speed: 2.4, radius: 0.34,
    damage: 7, attackType: 'melee', range: 0.3, cooldown: 2, armor: { melee: 0, pierce: 1 },
    aggro: 0, sight: 4, cost: {}, trainTime: 1, age: 'dark', food: 340,
  },
  dummy: {
    name: 'Träningsdocka', plural: 'träningsdockor', icon: ICON.dummy, class: 'dummy', hp: 120, speed: 0, radius: 0.32,
    damage: 0, attackType: 'melee', range: 0, cooldown: 1, armor: { melee: 0, pierce: 0 },
    aggro: 0, sight: 2, cost: {}, trainTime: 1, age: 'dark',
  },
};

/** Enheter som slåss (allt utom villagers, dockor och djur). */
export const isMilitary = (kind: UnitKind): boolean => {
  const c = UNIT_TYPES[kind].class;
  return c !== 'villager' && c !== 'animal' && kind !== 'dummy';
};
export const isAnimal = (kind: UnitKind): boolean => UNIT_TYPES[kind].class === 'animal';
/** Spejarlinjen (spejare och lätt ryttare): kan autospana. */
export const isScoutLine = (kind: UnitKind): boolean => kind === 'scout' || kind === 'lightCavalry';

/** Ägare för djur som ingen har hittat (naturen). */
export const GAIA = -1;

// ---------- Jakt och herdar (som i AoE2) ----------
/** Villagerns jakt: skada per kast/slag (tempot för strid påverkar inte jakten) och räckvidd mot hjort och vildsvin. */
export const HUNT_DAMAGE = 3;
export const HUNT_RANGE = 2.5;
/** Mat per sekund från ett kadaver (före tempot): får lite långsammare än vilt, båda snabbare än bär. */
export const HUNT_RATE: Partial<Record<UnitKind, number>> = { sheep: 0.85, deer: 1.0, boar: 1.0 };
/** Ett får byter ägare när en enhet kommer så här nära och ägarens egna enheter inte är nära. */
export const HERD_CONVERT_RADIUS = 4;
/** Hjortar flyr från enheter inom så här många rutor (spejaren driver dem), och så länge efter en träff. */
export const DEER_SCARE_RADIUS = 2.6;
export const DEER_FLEE_SECONDS = 1.6;
/** Kadaver ruttnar: mat som försvinner per sekund. */
export const CARCASS_DECAY = 0.2;

// ---------- Fälla träd ----------
/** Ett träd måste fällas innan det går att hugga trä: så här många hugg, så här lång tid per hugg (före tempot). */
export const TREE_FELL_HITS = 2;
export const TREE_CHOP_SECONDS = 0.9;
/** Valet av nästa träd föredrar redan fällda träd (poängtillägg för stående). */
export const TREE_STANDING_PENALTY = 2;
/**
 * Ett fällt träd får byggas över bara om det stod för sig själv: högst så många träd i gruppen
 * (träd som rör varandra, även diagonalt, när kartan skapades). Större grupper är skogsdungar –
 * där ligger den fällda stammen kvar och går inte att bygga över.
 */
export const LONE_TREE_MAX = 3;
/** Vildsvinet släpper jakten om det är så här långt från där det blev anfallet. */
export const BOAR_LEASH = 30;

// ---------- Produktion ----------

/** Allt som kan producera: byggnaderna och stadshuset (som är ett kartobjekt). */
export type ProducerKind = BuildingKind | 'townCenter';

/** Vad varje byggnad tränar. */
export const TRAINS: Partial<Record<ProducerKind, UnitKind[]>> = {
  townCenter: ['villager'],
  barracks: ['swordsman', 'spearman'],
  archery: ['archer', 'skirmisher'],
  stable: ['scout', 'knight'],
  monastery: ['monk'],
  siegeWorkshop: ['ram', 'mangonel', 'scorpion'],
  castle: ['drabant', 'petard', 'trebuchet'],
};

/** Högst så många saker i en byggnads kö. */
export const QUEUE_MAX = 10;
/**
 * Befolkning: stadshuset och hus höjer taket, upp till POP_MAX (som i AoE2: 5 + 5 per hus, högst 200).
 * Standardvärden – spelet läser dem från inställningarna via world.popTuning.
 */
export const POP_TOWN_CENTER = 5;
export const POP_HOUSE = 5;
/** Borgen ger lika mycket som i AoE2: 20. */
export const POP_CASTLE = 20;
export const POP_MAX = 200;
/** Sandlådan börjar med en hel armé: stadshuset ger extra plats där. */
export const SANDBOX_POP_BONUS = 10;

// ---------- Epoker (som i AoE2) ----------

export const AGES: Age[] = ['dark', 'feudal', 'castle', 'imperial'];
export const ageIndex = (a: Age): number => AGES.indexOf(a);
export const AGE_INFO: Record<Age, { name: string; numeral: string }> = {
  dark: { name: 'Mörka tiden', numeral: 'I' },
  feudal: { name: 'Feodaltiden', numeral: 'II' },
  castle: { name: 'Borgtiden', numeral: 'III' },
  imperial: { name: 'Imperietiden', numeral: 'IV' },
};
/**
 * Byggnader som räknas för att avancera från en epok (som i AoE2: två valfria färdiga byggnader
 * från listan, samma sort räknas två gånger). Hus och åkrar räknas inte.
 * Borgtiden: kloster, akademi, belägringsverkstad och borg.
 * Borgen räcker ensam för imperietiden (AGE_UP_WEIGHT), som i AoE2.
 */
export const AGE_UP_BUILDINGS: Record<Age, BuildingKind[]> = {
  dark: ['barracks', 'mill', 'lumber', 'mine'],
  feudal: ['market', 'archery', 'stable', 'blacksmith'],
  castle: ['monastery', 'university', 'siegeWorkshop', 'castle'],
  imperial: [],
};
export const AGE_UP_BUILDINGS_NEEDED = 2;
/** Byggnader som räknas som fler än en (annars 1). */
export const AGE_UP_WEIGHT: Partial<Record<BuildingKind, number>> = { castle: 2 };

/** Spellägen: match (AoE2-start i mörka tiden), sandlåda (armé och dockor, borgtiden) eller stridslabb (ställ upp två arméer). */
export type GameMode = 'match' | 'sandbox' | 'battle';

/** Resurser i testläget (fylls på varje tick). */
export const TEST_STOCK = 99999;
/** Startresurser i en match (AoE2 standard). */
export const MATCH_START_STOCK: Stock = { food: 200, wood: 200, gold: 100, stone: 200 };

// ---------- Uppgraderingar (smedjan) ----------

export type TechId =
  | 'forging' | 'scaleMail' | 'scaleBarding' | 'fletching' | 'paddedArmor'
  | 'feudalAge' | 'castleAge' | 'imperialAge'
  | 'loom' | 'wheelbarrow' | 'handCart'
  | 'doubleBitAxe' | 'bowSaw' | 'horseCollar' | 'heavyPlow'
  | 'goldMining' | 'goldShaft' | 'stoneMining' | 'stoneShaft'
  // Smedjans borgtidsnivå
  | 'ironCasting' | 'chainMail' | 'chainBarding' | 'bodkinArrow' | 'leatherArmor'
  // Smedjans tredje nivå (imperietiden)
  | 'blastFurnace' | 'plateMail' | 'plateBarding' | 'bracer' | 'ringArmor'
  // Linjeuppgraderingar i produktionsbyggnaderna (borgtiden)
  | 'longswordsmanUp' | 'pikemanUp' | 'crossbowmanUp' | 'eliteSkirmisherUp' | 'lightCavalryUp'
  // Kasernen: imperietidens linjeuppgraderingar och fotfolkets tekniker
  | 'twoHandedSwordsmanUp' | 'championUp' | 'halberdierUp' | 'arson' | 'squires' | 'gambesons'
  // Belägringsverkstaden (imperietiden)
  | 'cappedRamUp' | 'siegeRamUp'
  // Borgen (imperietiden)
  | 'conscription' | 'eliteDrabantUp' | 'hoardings' | 'sappers' | 'spies'
  // Klostret
  | 'fervor' | 'sanctity' | 'redemption' | 'atonement' | 'herbalMedicine' | 'heresy' | 'devotion' | 'faith'
  | 'illumination' | 'blockPrinting' | 'theocracy'
  // Akademin
  | 'masonry' | 'architecture' | 'fortifiedWall' | 'ballistics' | 'guardTower' | 'keep' | 'bombardTowerTech'
  | 'arrowslits' | 'murderHoles' | 'treadmillCrane' | 'chemistry' | 'siegeEngineers';

export interface TechDef {
  name: string;
  icon: string;
  help: string;
  cost: Cost;
  /** Forskningstid i sekunder. */
  time: number;
  /** Tidigaste epok (saknas = mörka tiden). */
  age?: Age;
  /** Uppgradering som måste vara klar först (t.ex. skottkärra före handkärra). */
  requiresTech?: TechId;
  /** Epokuppgradering: spelaren avancerar till den här epoken när den är klar. */
  advance?: Age;
  /** Vilka klasser som får effekten. */
  classes?: UnitClass[];
  /** Bara de här enhetstyperna i klassen (saknas = alla). */
  kinds?: readonly UnitKind[];
  /** Extra hälsa. */
  hp?: number;
  /** Gånghastighet, andel (0.1 = +10 %). */
  speed?: number;
  /** Villagerns last, andel (0.25 = +25 %). */
  carry?: number;
  /** Insamlingstakt per resurs, andel. */
  gather?: Partial<Record<ResourceKind, number>>;
  /** Träningstakt i CONSCRIPTION_BUILDINGS, andel (0.33 = +33 %). */
  trainRate?: number;
  /** Mer mat i varje åker (nya och omsådda). */
  farmFood?: number;
  attack?: number;
  /** Bara för närstridsskada (svärd, spjut, ryttare) – inte pilar. */
  meleeOnly?: boolean;
  meleeArmor?: number;
  pierceArmor?: number;
  range?: number;
  /** Bara enheter som skjuter (räckvidd minst 1). */
  rangedOnly?: boolean;
  /** Blidans hela skada (även bonusen mot byggnader), andel. */
  trebuchetDamage?: number;
  /** Extra synvidd. */
  sight?: number;
  // --- Munkar och omvändelse (se CONVERT_*) ---
  /** Omvändelsens räckvidd. */
  convertRange?: number;
  /** Tron kommer tillbaka så här mycket fortare, andel. */
  faithRate?: number;
  /** Munkarna kan omvända belägringsvapen och de flesta byggnader / andra munkar. */
  convertSiege?: boolean;
  convertMonks?: boolean;
  /** Bara en munk behöver vila när flera omvänt samma mål. */
  oneRests?: boolean;
  /** De egna enheterna står emot så här många böner till, både minst och mest. */
  resist?: number;
  /** Egna enheter som blir omvända dör i stället för att byta sida. */
  martyrs?: boolean;
  /** Enheter i skydd läker så här många gånger fortare. */
  shelterHeal?: number;
  // --- Byggnader ---
  /** Alla byggnader utom murar, portar och åkrar: hälsa (andel), rustning mot allt, och mot belägringens bonusskada. */
  buildingHp?: number;
  buildingArmor?: number;
  buildingBonusArmor?: number;
  /** Stenmurar och stenportar blir befästa. */
  fortWall?: boolean;
  /** Tornens nivå (1 = vakttorn, 2 = kastal): mer hälsa, rustning och skada. */
  towerLevel?: number;
  /** Extra skada för torn per nivå (torn, vakttorn, kastal). */
  towerAttack?: [number, number, number];
  /** Torn och borgar skadar fiender intill väggen så här mycket mer per pil. */
  footDamage?: number;
  /** Borgens hälsa, andel. */
  castleHp?: number;
  /** Villagers bygger fortare, andel. */
  buildRate?: number;
  /** Skyttar, ballistor, torn, borgar och stadshus träffar mål som rör sig. */
  ballistics?: boolean;
  /** Belägringens bonusskada mot byggnader, andel (sprängaren får det dubbla). */
  siegeVsBuildings?: number;
  /** Extra skada mot byggnader för klasserna i `classes`. */
  vsBuildings?: number;
  /** Spelaren ser allt som fienden ser. Kostar SPIES_GOLD_PER_VILLAGER per fiendevillager. */
  spies?: boolean;
  /** Linjeuppgradering: alla enheter av typen `from` blir `to` (ny modell, nytt namn, nya värden), och byggnaden tränar `to`. */
  upgrade?: { from: UnitKind; to: UnitKind };
}

/** Smedjans tre piluppgraderingar (som i AoE2 DE: stadshuset får skadan och synvidden, men inte räckvidden). */
const ARROW_HELP = '+1 skada, +1 räckvidd och +1 synvidd för skyttar, torn och borgar. Stadshuset: +1 skada och +1 synvidd.';

// Kostnader som i AoE2, tider ungefär halva AoE2:s (som enheternas), före tempot.
export const TECHS: Record<TechId, TechDef> = {
  // Epoker (stadshuset). Blockerar stadshusets kö medan de forskas, som i AoE2.
  feudalAge: { name: 'Feodaltiden', icon: ICON.feudal, help: 'Avancera till feodaltiden. Kräver 2 byggnader från mörka tiden (kasern, kvarn, sågverk, gruvläger).', cost: { food: 500 }, time: 65, advance: 'feudal' },
  castleAge: { name: 'Borgtiden', icon: ICON.castle, help: 'Avancera till borgtiden. Kräver 2 byggnader från feodaltiden (skyttebana, stall, smedja, marknad).', cost: { food: 800, gold: 200 }, time: 80, age: 'feudal', advance: 'castle' },
  imperialAge: { name: 'Imperietiden', icon: ICON.imperial, help: 'Avancera till imperietiden. Kräver 2 byggnader från borgtiden (kloster, akademi, belägringsverkstad) eller en borg.', cost: { food: 1000, gold: 800 }, time: 95, age: 'castle', advance: 'imperial' },
  // Stadshuset
  loom: { name: 'Vävstol', icon: '🧵', help: 'Villagers: +15 hälsa och +1/+2 rustning', cost: { gold: 50 }, time: 13, classes: ['villager'], hp: 15, meleeArmor: 1, pierceArmor: 2 },
  wheelbarrow: { name: 'Skottkärra', icon: ICON.wheelbarrow, help: 'Villagers går 10 % fortare och bär 25 % mer', cost: { food: 175, wood: 50 }, time: 38, age: 'feudal', classes: ['villager'], speed: 0.1, carry: 0.25 },
  handCart: { name: 'Handkärra', icon: ICON.handCart, help: 'Villagers går 10 % fortare och bär 50 % mer', cost: { food: 300, wood: 200 }, time: 28, age: 'castle', requiresTech: 'wheelbarrow', classes: ['villager'], speed: 0.1, carry: 0.5 },
  // Sågverket
  doubleBitAxe: { name: 'Dubbelyxa', icon: '🪓', help: 'Villagers hugger trä 20 % fortare', cost: { food: 100, wood: 50 }, time: 13, age: 'feudal', gather: { wood: 0.2 } },
  bowSaw: { name: 'Bågsåg', icon: '🪚', help: 'Villagers hugger trä 20 % fortare', cost: { food: 150, wood: 100 }, time: 25, age: 'castle', requiresTech: 'doubleBitAxe', gather: { wood: 0.2 } },
  // Kvarnen
  horseCollar: { name: 'Bogträ', icon: '🐴', help: 'Åkrar ger 75 mat mer', cost: { food: 75, wood: 75 }, time: 10, age: 'feudal', farmFood: 75 },
  heavyPlow: { name: 'Tung plog', icon: ICON.heavyPlow, help: 'Åkrar ger 125 mat mer', cost: { food: 125, wood: 125 }, time: 20, age: 'castle', requiresTech: 'horseCollar', farmFood: 125 },
  // Gruvlägret
  goldMining: { name: 'Guldbrytning', icon: ICON.goldMining, help: 'Villagers bryter guld 15 % fortare', cost: { food: 100, wood: 75 }, time: 15, age: 'feudal', gather: { gold: 0.15 } },
  goldShaft: { name: 'Guldschakt', icon: ICON.goldShaft, help: 'Villagers bryter guld 15 % fortare', cost: { food: 175, wood: 75 }, time: 38, age: 'castle', requiresTech: 'goldMining', gather: { gold: 0.15 } },
  stoneMining: { name: 'Stenbrytning', icon: ICON.stoneMining, help: 'Villagers bryter sten 15 % fortare', cost: { food: 100, wood: 75 }, time: 15, age: 'feudal', gather: { stone: 0.15 } },
  stoneShaft: { name: 'Stenschakt', icon: ICON.stoneShaft, help: 'Villagers bryter sten 15 % fortare', cost: { food: 175, wood: 75 }, time: 38, age: 'castle', requiresTech: 'stoneMining', gather: { stone: 0.15 } },
  // Smedjan (feodaltiden)
  forging: { name: 'Härdat stål', icon: '⚒️', help: '+1 närstridsskada för fotfolk och ryttare', cost: { food: 150 }, time: 25, age: 'feudal', classes: ['infantry', 'cavalry'], attack: 1, meleeOnly: true },
  scaleMail: { name: 'Fjällbrynja', icon: ICON.scaleMail, help: '+1/+1 rustning för fotfolk', cost: { food: 100 }, time: 20, age: 'feudal', classes: ['infantry'], meleeArmor: 1, pierceArmor: 1 },
  scaleBarding: { name: 'Hästpansar', icon: ICON.scaleBarding, help: '+1/+1 rustning för ryttare', cost: { food: 150 }, time: 23, age: 'feudal', classes: ['cavalry'], meleeArmor: 1, pierceArmor: 1 },
  fletching: { name: 'Fjäderpilar', icon: '🪶', help: ARROW_HELP, cost: { food: 100, gold: 50 }, time: 15, age: 'feudal', classes: ['archer'], attack: 1, range: 1, sight: 1 },
  paddedArmor: { name: 'Vadderad jacka', icon: ICON.paddedArmor, help: '+1/+1 rustning för skyttar', cost: { food: 100 }, time: 20, age: 'feudal', classes: ['archer'], meleeArmor: 1, pierceArmor: 1 },
  // Smedjan (borgtiden), kräver feodaltidens steg
  ironCasting: { name: 'Gjutjärn', icon: '🔨', help: '+1 närstridsskada för fotfolk och ryttare', cost: { food: 220, gold: 120 }, time: 38, age: 'castle', requiresTech: 'forging', classes: ['infantry', 'cavalry'], attack: 1, meleeOnly: true },
  chainMail: { name: 'Ringbrynja', icon: ICON.chainMail, help: '+1/+1 rustning för fotfolk', cost: { food: 200, gold: 100 }, time: 28, age: 'castle', requiresTech: 'scaleMail', classes: ['infantry'], meleeArmor: 1, pierceArmor: 1 },
  chainBarding: { name: 'Ringpansar för häst', icon: ICON.chainBarding, help: '+1/+1 rustning för ryttare', cost: { food: 250, gold: 150 }, time: 30, age: 'castle', requiresTech: 'scaleBarding', classes: ['cavalry'], meleeArmor: 1, pierceArmor: 1 },
  bodkinArrow: { name: 'Pansarpilar', icon: ICON.bodkinArrow, help: ARROW_HELP, cost: { food: 200, gold: 100 }, time: 18, age: 'castle', requiresTech: 'fletching', classes: ['archer'], attack: 1, range: 1, sight: 1 },
  leatherArmor: { name: 'Läderrustning', icon: ICON.leatherArmor, help: '+1/+1 rustning för skyttar', cost: { food: 150, gold: 150 }, time: 28, age: 'castle', requiresTech: 'paddedArmor', classes: ['archer'], meleeArmor: 1, pierceArmor: 1 },
  // Smedjans tredje nivå (imperietiden). Rustningarna ger dubbelt mot pilar.
  blastFurnace: { name: 'Damaskstål', icon: ICON.damaskSteel, help: '+2 närstridsskada för fotfolk och ryttare', cost: { food: 275, gold: 225 }, time: 50, age: 'imperial', requiresTech: 'ironCasting', classes: ['infantry', 'cavalry'], attack: 2, meleeOnly: true },
  plateMail: { name: 'Harnesk', icon: ICON.plateMail, help: '+1/+2 rustning för fotfolk', cost: { food: 300, gold: 150 }, time: 35, age: 'imperial', requiresTech: 'chainMail', classes: ['infantry'], meleeArmor: 1, pierceArmor: 2 },
  plateBarding: { name: 'Hästharnesk', icon: ICON.plateBarding, help: '+1/+2 rustning för ryttare', cost: { food: 350, gold: 200 }, time: 38, age: 'imperial', requiresTech: 'chainBarding', classes: ['cavalry'], meleeArmor: 1, pierceArmor: 2 },
  bracer: { name: 'Armskena', icon: ICON.bracer, help: ARROW_HELP, cost: { food: 300, gold: 200 }, time: 20, age: 'imperial', requiresTech: 'bodkinArrow', classes: ['archer'], attack: 1, range: 1, sight: 1 },
  ringArmor: { name: 'Brigantin', icon: ICON.brigandine, help: '+1/+2 rustning för skyttar', cost: { food: 250, gold: 250 }, time: 35, age: 'imperial', requiresTech: 'leatherArmor', classes: ['archer'], meleeArmor: 1, pierceArmor: 2 },
  // Linjeuppgraderingar (borgtiden). Alla enheter i linjen byter modell, namn och värden.
  longswordsmanUp: { name: 'Långsvärdsman', icon: '⚔️', help: 'Svärdsmän blir långsvärdsmän: 60 hälsa, 9 skada, 1/1 rustning. Gäller också de som redan finns.', cost: { food: 150, gold: 65 }, time: 20, age: 'castle', upgrade: { from: 'swordsman', to: 'longswordsman' } },
  pikemanUp: { name: 'Pikenerare', icon: ICON.pikes, help: 'Spjutbärare blir pikenerare: 55 hälsa, 4 skada, +22 mot ryttare, längre pik. Gäller också de som redan finns.', cost: { food: 160, gold: 90 }, time: 18, age: 'castle', upgrade: { from: 'spearman', to: 'pikeman' } },
  twoHandedSwordsmanUp: { name: 'Tvåhandssvärdsman', icon: ICON.greatsword, help: 'Långsvärdsmän blir tvåhandssvärdsmän: 65 hälsa, 12 skada. Gäller också de som redan finns.', cost: { food: 200, gold: 100 }, time: 23, age: 'imperial', requiresTech: 'longswordsmanUp', upgrade: { from: 'longswordsman', to: 'twoHandedSwordsman' } },
  championUp: { name: 'Mästersvärdsman', icon: ICON.champion, help: 'Tvåhandssvärdsmän blir mästersvärdsmän: 70 hälsa, 14 skada. Gäller också de som redan finns.', cost: { food: 650, gold: 350 }, time: 35, age: 'imperial', requiresTech: 'twoHandedSwordsmanUp', upgrade: { from: 'twoHandedSwordsman', to: 'champion' } },
  halberdierUp: { name: 'Hellebardiär', icon: ICON.halberd, help: 'Pikenerare blir hellebardiärer: 60 hälsa, 6 skada, +32 mot ryttare. Gäller också de som redan finns.', cost: { food: 300, gold: 600 }, time: 25, age: 'imperial', requiresTech: 'pikemanUp', upgrade: { from: 'pikeman', to: 'halberdier' } },
  // Kasernens tekniker (AoE2 DE: Arson, Squires, Gambesons).
  arson: { name: 'Mordbrand', icon: '🔥', help: 'Fotfolk gör +2 skada mot byggnader', cost: { food: 75, gold: 25 }, time: 13, age: 'feudal', classes: ['infantry'], vsBuildings: 2 },
  squires: { name: 'Väpnare', icon: ICON.squires, help: 'Fotfolk går 10 % fortare', cost: { food: 100 }, time: 20, age: 'castle', classes: ['infantry'], speed: 0.1 },
  gambesons: { name: 'Vapenrock', icon: ICON.gambeson, help: 'Svärdsmän (alla steg i linjen): +1 rustning mot pilar', cost: { food: 50, gold: 100 }, time: 13, age: 'castle', classes: ['infantry'], kinds: ['swordsman', 'longswordsman', 'twoHandedSwordsman', 'champion'], pierceArmor: 1 },
  crossbowmanUp: { name: 'Armborstskytt', icon: ICON.crossbow, help: 'Bågskyttar blir armborstskyttar: 35 hälsa, 5 skada, räckvidd 5. Gäller också de som redan finns.', cost: { food: 125, gold: 75 }, time: 18, age: 'castle', upgrade: { from: 'archer', to: 'crossbowman' } },
  eliteSkirmisherUp: { name: 'Elitkastare', icon: ICON.javelins, help: 'Kastare blir elitkastare: 35 hälsa, +4 mot skyttar, 0/4 rustning, räckvidd 5. Gäller också de som redan finns.', cost: { wood: 230, gold: 130 }, time: 25, age: 'castle', upgrade: { from: 'skirmisher', to: 'eliteSkirmisher' } },
  lightCavalryUp: { name: 'Lätt ryttare', icon: '🏇', help: 'Spejare blir lätta ryttare: 60 hälsa, 7 skada, synvidd 10. Gäller också de som redan finns.', cost: { food: 150, gold: 50 }, time: 23, age: 'castle', upgrade: { from: 'scout', to: 'lightCavalry' } },
  // Borgen (imperietiden, som i AoE2: Conscription).
  conscription: { name: 'Värnplikt', icon: '📯', help: 'Kasern, skyttebana och stall tränar 33 % fortare', cost: { food: 150, gold: 150 }, time: 30, age: 'imperial', trainRate: 0.33 },
  cappedRamUp: { name: 'Förstärkt murbräcka', icon: ICON.cappedRam, help: 'Murbräckor får järnbeslagen stock: 200 hälsa, +160 mot byggnader, och stöten träffar allt inom 1,5 rutor (flera murbitar på en gång). Gäller också de som redan finns.', cost: { food: 300 }, time: 25, age: 'imperial', upgrade: { from: 'ram', to: 'cappedRam' } },
  siegeRamUp: { name: 'Belägringsmurbräcka', icon: ICON.siegeRam, help: 'Förstärkta murbräckor får tak av järnplåt: 270 hälsa, +200 mot byggnader, och stöten träffar allt inom 2 rutor. Gäller också de som redan finns.', cost: { food: 1000 }, time: 38, age: 'imperial', requiresTech: 'cappedRamUp', upgrade: { from: 'cappedRam', to: 'siegeRam' } },
  eliteDrabantUp: { name: 'Livdrabant', icon: ICON.eliteDrabant, help: 'Drabanter blir livdrabanter: 70 hälsa, 12 skada, 0/8 rustning, +10 mot skyttar. Gäller också de som redan finns.', cost: { food: 1200, gold: 550 }, time: 20, age: 'imperial', upgrade: { from: 'drabant', to: 'eliteDrabant' } },
  hoardings: { name: 'Skyttegångar', icon: ICON.hoardings, help: 'Borgar får 21 % mer hälsa', cost: { food: 400, wood: 400 }, time: 38, age: 'imperial', castleHp: 0.21 },
  sappers: { name: 'Undergrävning', icon: '⛏️', help: 'Villagers gör +15 skada mot byggnader', cost: { food: 400, wood: 200 }, time: 5, age: 'imperial', classes: ['villager'], vsBuildings: 15 },
  spies: { name: 'Kunskapare', icon: '🕵️', help: 'Du ser allt som fienden ser. Kostar 200 guld per fiendevillager.', cost: { gold: 200 }, time: 1, age: 'imperial', spies: true },
  // Klostret (som i AoE2 DE, egna namn).
  fervor: { name: 'Pilgrimssteg', icon: '👣', help: 'Munkar går 15 % fortare', cost: { gold: 140 }, time: 25, age: 'castle', classes: ['monk'], speed: 0.15 },
  sanctity: { name: 'Välsignelse', icon: '✨', help: 'Munkar: +15 hälsa', cost: { gold: 175 }, time: 30, age: 'castle', classes: ['monk'], hp: 15 },
  redemption: { name: 'Benådning', icon: '🕊️', help: 'Munkar kan omvända belägringsvapen och de flesta byggnader. Inte stadshus, borgar, kloster, murar, portar och åkrar.', cost: { gold: 475 }, time: 25, age: 'castle', convertSiege: true },
  atonement: { name: 'Botgöring', icon: '📿', help: 'Munkar kan omvända fiendens munkar', cost: { gold: 325 }, time: 20, age: 'castle', convertMonks: true },
  herbalMedicine: { name: 'Örtagård', icon: '🌿', help: 'Enheter i skydd läker sex gånger så fort', cost: { gold: 200 }, time: 18, age: 'castle', shelterHeal: 6 },
  heresy: { name: 'Martyrskap', icon: '☠️', help: 'Dina enheter dör i stället för att byta sida när de omvänds', cost: { gold: 1000 }, time: 30, age: 'castle', martyrs: true },
  devotion: { name: 'Fromhet', icon: '🙏', help: 'Dina enheter är svårare att omvända: en bön till', cost: { food: 100, gold: 200 }, time: 20, age: 'castle', resist: 1 },
  faith: { name: 'Orubblig tro', icon: '🛐', help: 'Dina enheter är mycket svårare att omvända: fyra böner till', cost: { food: 550, gold: 750 }, time: 30, age: 'imperial', requiresTech: 'devotion', resist: 4 },
  illumination: { name: 'Handskrifter', icon: '📜', help: 'Munkarnas tro kommer tillbaka nästan dubbelt så fort', cost: { gold: 120 }, time: 33, age: 'imperial', faithRate: 0.875 },
  blockPrinting: { name: 'Boktryck', icon: '📖', help: 'Munkar omvänder på 3 rutor längre håll', cost: { gold: 200 }, time: 28, age: 'imperial', classes: ['monk'], sight: 3, convertRange: 3 },
  theocracy: { name: 'Klosterorden', icon: '🔔', help: 'När flera munkar omvänder samma fiende behöver bara en av dem vila', cost: { gold: 200 }, time: 38, age: 'imperial', oneRests: true },
  // Akademin (AoE2 DE:s universitet, egna namn). Det som bara gäller skepp finns inte här.
  masonry: { name: 'Murarskrå', icon: '🧱', help: 'Byggnader: +10 % hälsa, +1/+1 rustning och +3 mot belägring. Inte murar, portar och åkrar.', cost: { food: 150, wood: 175 }, time: 25, age: 'castle', buildingHp: 0.1, buildingArmor: 1, buildingBonusArmor: 3 },
  architecture: { name: 'Byggmästare', icon: '📐', help: 'Byggnader: +10 % hälsa, +1/+1 rustning och +3 mot belägring. Inte murar, portar och åkrar.', cost: { food: 300, wood: 200 }, time: 35, age: 'imperial', requiresTech: 'masonry', buildingHp: 0.1, buildingArmor: 1, buildingBonusArmor: 3 },
  fortifiedWall: { name: 'Befäst mur', icon: ICON.fortWall, help: 'Stenmurar: 3000 hälsa och 12/12 rustning. Stenportar: 4000 hälsa.', cost: { food: 200, wood: 100 }, time: 25, age: 'castle', fortWall: true },
  ballistics: { name: 'Siktlära', icon: '🎯', help: 'Skyttar, ballistor, torn, borgar och stadshus träffar också mål som rör sig', cost: { wood: 300, gold: 175 }, time: 30, age: 'castle', ballistics: true },
  guardTower: { name: 'Vakttorn', icon: ICON.tower, help: 'Torn blir vakttorn: 1500 hälsa, 2/8 rustning och +2 skada', cost: { food: 100, wood: 250 }, time: 15, age: 'castle', towerLevel: 1 },
  keep: { name: 'Kastal', icon: ICON.keep, help: 'Vakttorn blir kastaler: 2250 hälsa, 3/9 rustning och +1 skada', cost: { food: 500, wood: 350 }, time: 38, age: 'imperial', requiresTech: 'guardTower', towerLevel: 2 },
  bombardTowerTech: { name: 'Kanontorn', icon: ICON.cannonTower, help: 'Villagers kan bygga kanontorn', cost: { food: 800, wood: 400 }, time: 30, age: 'imperial', requiresTech: 'chemistry' },
  arrowslits: { name: 'Skottgluggar', icon: ICON.arrowslit, help: 'Torn +1, vakttorn +2 och kastaler +3 skada', cost: { food: 250, wood: 250 }, time: 13, age: 'imperial', towerAttack: [1, 2, 3] },
  murderHoles: { name: 'Hett beck', icon: '♨️', help: 'Torn och borgar gör +4 skada per pil mot fiender som står intill väggen', cost: { food: 200, stone: 100 }, time: 18, age: 'castle', footDamage: 4 },
  treadmillCrane: { name: 'Trampkran', icon: '🏗️', help: 'Villagers bygger 20 % fortare', cost: { wood: 200, stone: 50 }, time: 10, age: 'castle', buildRate: 0.2 },
  chemistry: { name: 'Krutlära', icon: '⚗️', help: '+1 skada för skyttar, torn, borgar och belägringsvapen som skjuter. Blidor gör 10 % mer skada, och stenarna glöder. Krävs för kanontorn.', cost: { food: 300, gold: 200 }, time: 50, age: 'imperial', classes: ['archer', 'siege'], attack: 1, rangedOnly: true, trebuchetDamage: 0.1 },
  siegeEngineers: { name: 'Krigsingenjörer', icon: '🛠️', help: 'Belägringsvapen: +1 räckvidd och 20 % mer bonusskada mot byggnader (sprängare 40 %)', cost: { food: 500, wood: 600 }, time: 23, age: 'imperial', classes: ['siege'], range: 1, siegeVsBuildings: 0.2 },
};

/** Kunskapare: pris per fiendevillager (som i AoE2 DE), minst SPIES_GOLD_PER_VILLAGER. */
export const SPIES_GOLD_PER_VILLAGER = 200;

/** Typen som spelaren tränar och har i stället för `kind`, med linjeuppgraderingarna. */
export function upgradedKind(kind: UnitKind, techs: ReadonlySet<TechId>): UnitKind {
  let k = kind;
  for (let guard = 0; guard < 4; guard++) {
    let next: UnitKind | null = null;
    for (const id of techs) {
      const up = TECHS[id].upgrade;
      if (up && up.from === k) next = up.to;
    }
    if (!next) break;
    k = next;
  }
  return k;
}

/** Grundtypen i linjen (det byggnaden har i sin lista), t.ex. långsvärdsman → svärdsman. */
export function baseKind(kind: UnitKind): UnitKind {
  let k = kind;
  for (let guard = 0; guard < 4; guard++) {
    const up = Object.values(TECHS).find((t) => t.upgrade?.to === k)?.upgrade;
    if (!up) break;
    k = up.from;
  }
  return k;
}

/** Vad varje byggnad forskar fram. Stadshusets epoker visas bara en i taget (nästa). */
export const RESEARCHES: Partial<Record<ProducerKind, TechId[]>> = {
  townCenter: ['loom', 'wheelbarrow', 'handCart', 'feudalAge', 'castleAge', 'imperialAge'],
  lumber: ['doubleBitAxe', 'bowSaw'],
  mill: ['horseCollar', 'heavyPlow'],
  mine: ['goldMining', 'goldShaft', 'stoneMining', 'stoneShaft'],
  blacksmith: ['forging', 'scaleMail', 'scaleBarding', 'fletching', 'paddedArmor', 'ironCasting', 'chainMail', 'chainBarding', 'bodkinArrow', 'leatherArmor', 'blastFurnace', 'plateMail', 'plateBarding', 'bracer', 'ringArmor'],
  barracks: ['longswordsmanUp', 'twoHandedSwordsmanUp', 'championUp', 'pikemanUp', 'halberdierUp', 'arson', 'squires', 'gambesons'],
  siegeWorkshop: ['cappedRamUp', 'siegeRamUp'],
  archery: ['crossbowmanUp', 'eliteSkirmisherUp'],
  stable: ['lightCavalryUp'],
  monastery: ['fervor', 'sanctity', 'redemption', 'atonement', 'herbalMedicine', 'devotion', 'heresy', 'faith', 'illumination', 'blockPrinting', 'theocracy'],
  university: ['ballistics', 'masonry', 'guardTower', 'murderHoles', 'fortifiedWall', 'treadmillCrane', 'chemistry', 'siegeEngineers', 'architecture', 'keep', 'arrowslits', 'bombardTowerTech'],
  castle: ['eliteDrabantUp', 'conscription', 'hoardings', 'sappers', 'spies'],
};

/** Byggnader som tränar fortare med värnplikt (som i AoE2). */
export const CONSCRIPTION_BUILDINGS: ReadonlySet<ProducerKind> = new Set<ProducerKind>(['barracks', 'archery', 'stable', 'castle']);

/** Smedjans nivåer (för stridslabbet). */
export const SMITH_TIERS: readonly (readonly TechId[])[] = [
  ['forging', 'scaleMail', 'scaleBarding', 'fletching', 'paddedArmor'],
  ['ironCasting', 'chainMail', 'chainBarding', 'bodkinArrow', 'leatherArmor'],
  ['blastFurnace', 'plateMail', 'plateBarding', 'bracer', 'ringArmor'],
];

/** En enhets värden med spelarens uppgraderingar. */
export interface UnitStats {
  damage: number;
  meleeArmor: number;
  pierceArmor: number;
  range: number;
  /** Största hälsa. */
  hp: number;
  /** Gånghastighet (rutor/s, före tempot). */
  speed: number;
  /** Synvidd i rutor. */
  sight: number;
}

/** Gäller uppgraderingens värden den här enhetstypen? */
const techFits = (t: TechDef, kind: UnitKind): boolean => !!t.classes?.includes(UNIT_TYPES[kind].class) && (!t.kinds || t.kinds.includes(kind));

export function unitStats(kind: UnitKind, techs: ReadonlySet<TechId>): UnitStats {
  const d = UNIT_TYPES[kind];
  const s: UnitStats = { damage: d.damage, meleeArmor: d.armor.melee, pierceArmor: d.armor.pierce, range: d.range, hp: d.hp, speed: d.speed, sight: d.sight };
  let speed = 0;
  for (const id of techs) {
    const t = TECHS[id];
    if (!techFits(t, kind) || (t.rangedOnly && d.range < 1)) continue;
    s.hp += t.hp ?? 0;
    s.sight += t.sight ?? 0;
    speed += t.speed ?? 0;
    if (t.attack && !(t.meleeOnly && d.attackType !== 'melee')) s.damage += t.attack;
    s.meleeArmor += t.meleeArmor ?? 0;
    s.pierceArmor += t.pierceArmor ?? 0;
    if (t.range && d.range >= 1) s.range += t.range;
    if (t.trebuchetDamage && d.deploys) s.damage += d.damage * t.trebuchetDamage;
  }
  s.speed = d.speed * (1 + speed);
  return s;
}

/**
 * Skada per träff före höjdbonus och stridstempo: max(1, skada − rustning) + klassbonus.
 * `attack` är anfallarens skada med uppgraderingar. Används av både striden och infopanelen, så att siffrorna alltid är samma.
 */
export function hitDamage(attacker: UnitKind, attack: number, target: UnitKind, targetStats: UnitStats): number {
  const ad = UNIT_TYPES[attacker];
  const armor = ad.attackType === 'melee' ? targetStats.meleeArmor : targetStats.pierceArmor;
  return Math.max(1, attack - armor) + (ad.bonus?.[UNIT_TYPES[target].class] ?? 0);
}

// ---------- Byggnadernas hälsa ----------

/** En byggnads hälsa och rustning med ägarens epok och uppgraderingar. */
export interface StructureStats {
  hp: number;
  meleeArmor: number;
  pierceArmor: number;
  /** Drar av från belägringens och villagers bonusskada mot byggnader. */
  bonusArmor: number;
}

type PerAge = [number, number, number, number];
const flat = (n: number): PerAge => [n, n, n, n];
/** Vanliga byggnader: rustningen växer med epoken. */
const MELEE: PerAge = [0, 1, 2, 3];
const PIERCE: PerAge = [7, 8, 9, 10];

/** Hälsa och rustning per epok (mörk, feodal, borg, imperie). Siffrorna är AoE2 DE:s. */
const DURABILITY: Record<BuildingKind, { hp: PerAge; melee: PerAge; pierce: PerAge }> = {
  house: { hp: [550, 750, 900, 900], melee: [-2, -1, 1, 3], pierce: PIERCE },
  mill: { hp: [600, 800, 1000, 1000], melee: MELEE, pierce: PIERCE },
  lumber: { hp: [600, 800, 1000, 1000], melee: MELEE, pierce: PIERCE },
  mine: { hp: [600, 800, 1000, 1000], melee: MELEE, pierce: PIERCE },
  farm: { hp: flat(480), melee: flat(0), pierce: flat(0) },
  market: { hp: [1800, 1800, 2100, 2100], melee: MELEE, pierce: PIERCE },
  barracks: { hp: [1200, 1500, 1800, 2100], melee: MELEE, pierce: PIERCE },
  archery: { hp: [1500, 1500, 1800, 2100], melee: MELEE, pierce: PIERCE },
  stable: { hp: [1500, 1500, 1800, 2100], melee: MELEE, pierce: PIERCE },
  blacksmith: { hp: [1800, 1800, 2100, 2100], melee: MELEE, pierce: PIERCE },
  monastery: { hp: flat(2100), melee: MELEE, pierce: PIERCE },
  university: { hp: flat(2100), melee: MELEE, pierce: PIERCE },
  siegeWorkshop: { hp: [1500, 1500, 1800, 2100], melee: MELEE, pierce: PIERCE },
  townCenter: { hp: flat(2400), melee: [3, 4, 5, 6], pierce: [5, 6, 7, 8] },
  castle: { hp: flat(4800), melee: flat(8), pierce: flat(11) },
  tower: { hp: [850, 850, 1020, 1020], melee: flat(1), pierce: flat(7) },
  bombardTower: { hp: flat(2220), melee: flat(3), pierce: flat(9) },
  palisade: { hp: [150, 250, 250, 250], melee: flat(2), pierce: flat(5) },
  palisadeGate: { hp: [240, 400, 400, 400], melee: flat(2), pierce: flat(4) },
  stoneWall: { hp: [1080, 1080, 1800, 1800], melee: flat(8), pierce: flat(10) },
  gate: { hp: [1650, 1650, 2750, 2750], melee: flat(6), pierce: flat(6) },
};
/** Tornets nivåer: torn (se DURABILITY), vakttorn och kastal. damage = extra skada jämfört med tornet. */
export const TOWER_LEVELS = [
  { name: 'Torn', hp: 0, melee: 1, pierce: 7, damage: 0 },
  { name: 'Vakttorn', hp: 1500, melee: 2, pierce: 8, damage: 2 },
  { name: 'Kastal', hp: 2250, melee: 3, pierce: 9, damage: 3 },
];
/** Befäst mur och befäst port. */
const FORT_WALL = { hp: 3000, armor: 12 };
const FORT_GATE = { hp: 4000, armor: 6 };

/** Tornens nivå (0 = torn, 1 = vakttorn, 2 = kastal). */
export function towerLevel(techs: ReadonlySet<TechId>): number {
  let n = 0;
  for (const id of techs) n = Math.max(n, TECHS[id].towerLevel ?? 0);
  return n;
}

/** Byggnadens uppgraderade utseende: tornets nivå, befästa murar och portar, borgens skyttegångar. */
export function structureLevel(kind: BuildingKind, techs: ReadonlySet<TechId>): number {
  if (kind === 'tower') return towerLevel(techs);
  if (kind === 'stoneWall' || kind === 'gate') return techHas(techs, (t) => t.fortWall) ? 1 : 0;
  if (kind === 'castle') return techs.has('hoardings') ? 1 : 0;
  return 0;
}

/** Murar, portar och åkrar får inte murarskråets och byggmästarnas bonus (som i AoE2). */
const isWallKind = (kind: BuildingKind): boolean => !!(BUILDING_TYPES[kind].wall || BUILDING_TYPES[kind].gate);

export function structureStats(kind: BuildingKind, age: Age, techs: ReadonlySet<TechId>): StructureStats {
  const d = DURABILITY[kind];
  const a = ageIndex(age);
  const s: StructureStats = { hp: d.hp[a], meleeArmor: d.melee[a], pierceArmor: d.pierce[a], bonusArmor: 0 };
  if (kind === 'tower') {
    const l = towerLevel(techs);
    if (l > 0) Object.assign(s, { hp: TOWER_LEVELS[l].hp, meleeArmor: TOWER_LEVELS[l].melee, pierceArmor: TOWER_LEVELS[l].pierce });
  }
  let hp = 1;
  for (const id of techs) {
    const t = TECHS[id];
    if (t.fortWall && (kind === 'stoneWall' || kind === 'gate')) {
      const f = kind === 'gate' ? FORT_GATE : FORT_WALL;
      s.hp = f.hp;
      s.meleeArmor = s.pierceArmor = f.armor;
    }
    if (kind === 'castle') hp += t.castleHp ?? 0;
    if (isWallKind(kind) || kind === 'farm') continue;
    hp += t.buildingHp ?? 0;
    s.meleeArmor += t.buildingArmor ?? 0;
    s.pierceArmor += t.buildingArmor ?? 0;
    s.bonusArmor += t.buildingBonusArmor ?? 0;
  }
  s.hp = Math.round(s.hp * hp);
  return s;
}

/** Bonusskada mot en sorts byggnad, med anfallarens uppgraderingar (före byggnadens bonusrustning). */
export function buildingBonus(attacker: UnitKind, techs: ReadonlySet<TechId>, target: BuildingKind): number {
  const d = UNIT_TYPES[attacker];
  let n = d.vsBuildings ?? 0;
  if (isWallKind(target)) n += d.vsWalls ?? 0;
  if (target === 'castle') n += d.vsCastle ?? 0;
  let siege = 1;
  for (const id of techs) {
    const t = TECHS[id];
    if (!techFits(t, attacker)) continue;
    n += t.vsBuildings ?? 0;
    if (d.class === 'siege') siege += (t.siegeVsBuildings ?? 0) * (d.explodes ? 2 : 1);
    if (d.deploys) siege += t.trebuchetDamage ?? 0;
  }
  return n * siege;
}

/**
 * Skada per träff mot en byggnad, före stridstempot: som mot enheter, men bonusen dämpas av murarskrå och byggmästare.
 * extra = mer bonusskada (fotfolket i en murbräcka).
 */
export function structureDamage(attacker: UnitKind, attack: number, techs: ReadonlySet<TechId>, target: BuildingKind, s: StructureStats, extra = 0): number {
  const d = UNIT_TYPES[attacker];
  const armor = d.attackType === 'melee' ? s.meleeArmor : s.pierceArmor;
  const resisted = d.class === 'siege' || d.class === 'villager' ? s.bonusArmor : 0;
  return Math.max(1, Math.max(0, attack - armor) + Math.max(0, buildingBonus(attacker, techs, target) + extra - resisted));
}

/** Får plats i en murbräcka: fotfolk, skyttar till fots och villagers (som i AoE2). */
export const canRide = (kind: UnitKind): boolean => ['infantry', 'archer', 'villager'].includes(UNIT_TYPES[kind].class);
/**
 * Får enheten söka skydd i byggnaden? Villagers i alla, i borgen också fotfolk, skyttar, ryttare och munkar
 * (som i AoE2). Aldrig belägringsvapen eller djur.
 */
export const canShelter = (kind: UnitKind, place: ProducerKind): boolean =>
  kind === 'villager' || (place === 'castle' && ['infantry', 'archer', 'cavalry', 'monk'].includes(UNIT_TYPES[kind].class));
/** Ger den en pil till från skyddet? Villagers och skyttar (som i AoE2). */
export const addsArrow = (kind: UnitKind): boolean => UNIT_TYPES[kind].class === 'villager' || UNIT_TYPES[kind].class === 'archer';
/** Murbräckans fotfolk: extra skada mot byggnader per fotsoldat, och extra fart (AoE2 DE: +0,05 – full murbräcka går då lika fort som en svärdsman). */
export const RAM_CREW_ATTACK = 10;
export const RAM_CREW_SPEED = 0.1;
/** Villagers lagar belägringsvapen i en fjärdedel av takten för byggnader (som i AoE2). Priset är halva vapnets, i takt med hälsan. */
export const MEND_RATE = 0.25;
export const canBeMended = (kind: UnitKind): boolean => UNIT_TYPES[kind].class === 'siege' && !UNIT_TYPES[kind].explodes;
/** Kan enheten skada byggnader (allt som gör skada, utom djur)? */
export const canRaze = (kind: UnitKind): boolean => UNIT_TYPES[kind].damage > 0 && !isAnimal(kind);

/** Laga (som i AoE2 DE): hälsa per sekund för den första villagern (var och en till ger hälften), och priset som andel av byggnadens. */
export const REPAIR_HP_PER_SECOND = 12.5;
export const REPAIR_COST = 0.5;
/** Priset för att laga hela byggnaden från noll. Stadshuset kostar ingen sten men dubbelt så mycket trä (AoE2 DE). */
export function repairPrice(kind: BuildingKind): Cost {
  const c = BUILDING_TYPES[kind].cost;
  if (kind === 'townCenter') return { wood: (c.wood ?? 0) * 2 };
  return Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v * REPAIR_COST])) as Cost;
}
/** Efter en riven byggnad fortsätter enheterna på nästa inom så här många rutor. */
export const RAZE_NEXT_RADIUS = 8;

// ---------- Munkar: omvändelse och helande (som i AoE2 DE) ----------

/** Omvändelsens räckvidd (kant till kant). Byggnader och blidor måste munken stå intill. */
export const CONVERT_RANGE = 9;
/**
 * En bön tar så här lång tid. AoE2 DE: 1,25 s. Här går enheterna 2,5–3 gånger så fort, så bönen är halva tiden –
 * annars hinner allt fram till munken. De första bönerna gör ingenting, sedan har varje bön en chans, och
 * efter den sista lyckas det alltid.
 */
export const CONVERT_PRAYER_SECONDS = 0.6;
export const CONVERT_MIN = 5;
export const CONVERT_MAX = 9;
export const CONVERT_CHANCE = 0.38;
/** Spejarlinjen står emot bättre, och byggnader mycket bättre. chance = chansen per bön. */
export const CONVERT_SCOUT = { min: 8, max: 10, chance: 0.19 };
export const CONVERT_BUILDING = { min: 15, max: 25, chance: 0.13 };
/** Så lång tid tar det för tron att komma tillbaka efter en omvändelse (AoE2 DE: 62 s, här halva som allt annat). */
export const FAITH_SECONDS = 31;
/** Helande: räckvidd och hälsa per sekund för den första munken (var och en till på samma enhet ger hälften). */
export const HEAL_RANGE = 4;
export const HEAL_PER_SECOND = 2.5;
/** En ledig munk går till en skadad egen enhet inom så här många rutor. */
export const HEAL_SEEK_RADIUS = 7;
/** Hälsa per sekund i skydd: stadshus och torn, och dubbelt i borgen (AoE2 DE: 0,1 och 0,2, här dubbelt som ekonomin). */
export const SHELTER_HEAL = 0.2;
export const SHELTER_HEAL_CASTLE = 0.4;

/** Byggnader som inte går att omvända ens med benådning (som i AoE2). */
const HOLY_GROUND: ReadonlySet<BuildingKind> = new Set<BuildingKind>(['townCenter', 'castle', 'monastery', 'farm']);
export const convertibleBuilding = (kind: BuildingKind): boolean => !HOLY_GROUND.has(kind) && !isWallKind(kind);

/** Summan av ett tal i spelarens uppgraderingar, och om någon av dem har en egenskap. */
export function techSum(techs: ReadonlySet<TechId>, f: (t: TechDef) => number | undefined): number {
  let n = 0;
  for (const id of techs) n += f(TECHS[id]) ?? 0;
  return n;
}
export function techHas(techs: ReadonlySet<TechId>, f: (t: TechDef) => boolean | undefined): boolean {
  for (const id of techs) if (f(TECHS[id])) return true;
  return false;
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
  standGround: { name: 'Stå kvar', icon: '⚓', help: 'Rör sig inte, anfaller inom vapnets räckvidd' },
};
/** Defensiv: aggro-radien är så här stor del av den aggressiva. */
export const DEFENSIVE_AGGRO_FACTOR = 0.55;
/** Defensiv: förföljer högst så här långt från där jakten började, sedan tillbaka. */
export const DEFENSIVE_LEASH = 4;
/** Stadshusets och tornets synvidd; övriga byggnader ser lite runt sig. */
export const TOWN_CENTER_SIGHT = 8;
export const BUILDING_SIGHT = 3;
/** Byggnader som skjuter ser längre med smedjans piluppgraderingar. */
const SHOOTS: ReadonlySet<BuildingKind> = new Set<BuildingKind>(['townCenter', 'castle', 'tower', 'bombardTower']);
/** En byggnads synvidd från väggen, med ägarens uppgraderingar. */
export function buildingSight(kind: BuildingKind, techs: ReadonlySet<TechId>): number {
  const base = kind === 'townCenter' ? TOWN_CENTER_SIGHT : BUILDING_TYPES[kind].sight ?? BUILDING_SIGHT;
  return SHOOTS.has(kind) ? base + techSum(techs, (t) => (t.classes?.includes('archer') ? t.sight : 0)) : base;
}

/** Höjdbonus: anfallare som står minst så här mycket högre gör extra skada. */
export const HEIGHT_BONUS_MIN_DIFF = 0.4;
export const HEIGHT_BONUS_FACTOR = 1.25;

export type BuildingCategory = 'eco' | 'mil';
export type BuildingKind =
  | 'house' | 'mill' | 'farm' | 'lumber' | 'mine' | 'market'
  | 'barracks' | 'archery' | 'stable' | 'blacksmith' | 'tower' | 'palisade' | 'stoneWall' | 'monastery'
  /** Akademi (borgtiden, AoE2:s universitet): uppgraderingar för byggnader, torn, skyttar och belägring. */
  | 'university'
  /** Kanontorn (imperietiden, kräver uppgraderingen). */
  | 'bombardTower'
  /** Belägringsverkstad (borgtiden): katapult och ballista. */
  | 'siegeWorkshop'
  /** Borg (borgtiden): starkaste försvaret, plats för 20 i skydd, +20 befolkning. */
  | 'castle'
  /** Portar i murarna (som i AoE2): egna enheter går igenom, fiender inte. */
  | 'palisadeGate' | 'gate'
  /** Nytt stadshus (borgtiden). Ett bygge tills det är klart – sedan ett stadshus som det från start. */
  | 'townCenter';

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
  /** Uppgradering som måste vara klar innan den här kan placeras. */
  requiresTech?: TechId;
  /** Enheter kan gå över den (åkrar): blockerar inte rutnätet. */
  walkable?: boolean;
  /** Bara så här många rutor (en kvadrat i bakre vänstra hörnet) stoppar enheter. Resten går att gå under/över, men inte bygga på (stadshuset, som i AoE2). */
  solid?: number;
  /** Tidigaste epok (saknas = mörka tiden). */
  age?: Age;
  /** Mur: läggs ut som en rad rutor (start och slut), kostnaden gäller per ruta. */
  wall?: boolean;
  /** Port: muren den hör till (utseende). Fyra rutor lång (se gates.ts; size är 1). Kan ställas på egna murrutor och ersätter dem då. */
  gate?: BuildingKind;
}

/** Stadshusets (TC) skyddsplatser. */
export const TOWN_CENTER_GARRISON = 15;
/** Närstrid: sekunder från att slaget börjar tills skadan landar (slaget fullföljs även om målet går undan). */
export const MELEE_STRIKE_DELAY = 0.2;
/** Så länge står en närstridare stilla från att slaget börjar (s): tills animationen är klar, så att skyttar hinner undan. */
export const MELEE_STAND = 0.65;
/**
 * Stadshusets pilar (som i AoE2): en pil per villager som söker skydd inne, högst TC_ARROWS_MAX (10 som i AoE2).
 * Villagers utöver taket skyddas bara. Ingen minsta räckvidd – skjuter även på fiender ända intill väggen.
 * Skadan skalas inte ner av stridstempot, så att fiender inte kan stå kvar under stadshuset.
 */
export const TC_ARROWS_MAX = 10;
export const TC_ARROW_DAMAGE = 8;
export const TC_ARROW_RANGE = 6;
export const TC_ARROW_RELOAD = 2;
export const TC_ARROW_SPEED = 9;
/** Så länge (sekunder) minns en byggnad ett utpekat mål som är utom räckhåll. */
export const AIM_PATIENCE = 15;
/**
 * Tornets pilar (som AoE2:s vakttorn, men utan minsta räckvidd – ägarens önskan).
 * Skjuter 1 pil även utan någon inne, plus en pil per villager inne upp till TOWER_ARROWS_MAX.
 * Får smedjans piluppgraderingar (fjäderpilar och pansarpilar: +1 skada och +1 räckvidd per nivå).
 */
export const TOWER_ARROWS_BASE = 1;
export const TOWER_ARROWS_MAX = 5;
export const TOWER_ARROW_DAMAGE = 8;
export const TOWER_ARROW_RANGE = 8;
export const TOWER_ARROW_RELOAD = 2;
/**
 * Borgens pilar (som i AoE2 DE: 11 skada, räckvidd 8, 5 pilar tom och högst 21, men utan minsta räckvidd).
 * En pil till per villager inne. Får smedjans piluppgraderingar, som tornet. En salva som är större än vad
 * som behövs för att döda närmaste fienden delas mellan flera.
 */
export const CASTLE_ARROWS_BASE = 5;
export const CASTLE_ARROWS_MAX = 21;
export const CASTLE_ARROW_DAMAGE = 11;
export const CASTLE_ARROW_RANGE = 8;
export const CASTLE_ARROW_RELOAD = 2;

/**
 * Kanontornets kula (AoE2 DE:s bombard tower): 120 skada (rustning mot närstrid), räckvidd 8, var 6 s. Kulan landar
 * där målet stod och skadar bara det som är precis intill.
 */
export const CANNON_DAMAGE = 120;
export const CANNON_RANGE = 8;
export const CANNON_RELOAD = 6;
export const CANNON_SPLASH = 0.5;
export const CANNON_SPEED = 11;

export const BUILDING_TYPES: Record<BuildingKind, BuildingDef> = {
  // Kostnader som i AoE2.
  house: { name: 'Hus', category: 'eco', size: 2, buildTime: 8, icon: '🏠', cost: { wood: 25 } },
  mill: { name: 'Kvarn', category: 'eco', size: 2, buildTime: 12, icon: ICON.mill, cost: { wood: 100 }, dropoff: ['food'] },
  farm: { name: 'Åker', category: 'eco', size: 3, buildTime: 6, icon: '🌾', cost: { wood: 60 }, requires: 'mill', walkable: true },
  lumber: { name: 'Sågverk', category: 'eco', size: 2, buildTime: 12, icon: ICON.lumber, cost: { wood: 100 }, dropoff: ['wood'] },
  mine: { name: 'Gruvläger', category: 'eco', size: 2, buildTime: 12, icon: ICON.mine, cost: { wood: 100 }, dropoff: ['gold', 'stone'] },
  market: { name: 'Marknad', category: 'eco', size: 3, buildTime: 20, icon: ICON.market, cost: { wood: 175 }, age: 'feudal' },
  barracks: { name: 'Kasern', category: 'mil', size: 3, buildTime: 16, icon: ICON.barracks, cost: { wood: 175 } },
  // Som i AoE2: skyttebana och stall kräver en färdig kasern.
  archery: { name: 'Skyttebana', category: 'mil', size: 3, buildTime: 16, icon: ICON.archery, cost: { wood: 175 }, age: 'feudal', requires: 'barracks' },
  stable: { name: 'Stall', category: 'mil', size: 3, buildTime: 16, icon: ICON.stable, cost: { wood: 175 }, age: 'feudal', requires: 'barracks' },
  blacksmith: { name: 'Smedja', category: 'eco', size: 3, buildTime: 13, icon: ICON.blacksmith, cost: { wood: 150 }, age: 'feudal' },
  tower: { name: 'Torn', category: 'mil', size: 1, buildTime: 12, icon: ICON.tower, garrison: 5, cost: { wood: 35, stone: 125 }, sight: 10, age: 'feudal' },
  // Klostret (som i AoE2 DE: 175 trä, borgtiden). Munkar tränas här och relikerna ställs in här.
  // Fler stadshus i borgtiden, som i AoE2 DE (275 trä + 100 sten; byggtid ~1/3 av AoE2:s 150 s).
  townCenter: { name: 'Stadshus', category: 'eco', size: 4, solid: 2, buildTime: 50, icon: ICON.townCenter, cost: { wood: 275, stone: 100 }, age: 'castle', dropoff: ['food', 'wood', 'gold', 'stone'] },
  monastery: { name: 'Kloster', category: 'eco', size: 3, buildTime: 13, icon: '⛪', cost: { wood: 175 }, age: 'castle' },
  // Akademin (AoE2 DE:s universitet): 200 trä, 4×4 rutor. Byggtid ~1/3 av AoE2:s 60 s.
  university: { name: 'Akademi', category: 'eco', size: 4, buildTime: 20, icon: ICON.university, cost: { wood: 200 }, age: 'castle' },
  // Belägringsverkstad som i AoE2 DE: 200 trä, borgtiden, kräver smedja, 4×4 rutor. Byggtid ~1/3 av AoE2:s 40 s.
  siegeWorkshop: { name: 'Belägringsverkstad', category: 'mil', size: 4, buildTime: 13, icon: ICON.siegeWorkshop, cost: { wood: 200 }, age: 'castle', requires: 'blacksmith' },
  // Borgen som i AoE2 DE (men 6×6 rutor i stället för 4×4, ägarens önskan): 650 sten, plats för 20, synvidd 11. Byggtid ~1/3 av AoE2:s 200 s.
  castle: { name: 'Borg', category: 'mil', size: 6, buildTime: 67, icon: '🏰', garrison: 20, cost: { stone: 650 }, sight: 11, age: 'castle' },
  // Kanontornet (AoE2 DE:s bombard tower): 125 sten och 100 guld, kräver uppgraderingen i akademin.
  bombardTower: { name: 'Kanontorn', category: 'mil', size: 1, buildTime: 27, icon: ICON.cannonTower, garrison: 5, cost: { stone: 125, gold: 100 }, sight: 10, age: 'imperial', requiresTech: 'bombardTowerTech' },
  // Murar: kostnad per ruta som i AoE2 DE (palissad 3 trä, sten 5 sten), byggtiden ungefär en tredjedel
  // som för de andra byggnaderna. Stenmuren kommer i borgtiden (ägarens val; i AoE2 redan i feodaltiden).
  palisade: { name: 'Palissad', category: 'mil', size: 1, buildTime: 2, icon: '🚧', cost: { wood: 3 }, sight: 2, wall: true },
  // Portar som i AoE2 DE: 30 trä / 30 sten; byggtid ~1/3 av AoE2:s (30 s / 70 s).
  palisadeGate: { name: 'Palissadport', category: 'mil', size: 1, buildTime: 10, icon: ICON.palisadeGate, cost: { wood: 30 }, sight: 3, gate: 'palisade' },
  gate: { name: 'Stenport', category: 'mil', size: 1, buildTime: 23, icon: ICON.gate, cost: { stone: 30 }, sight: 3, age: 'castle', gate: 'stoneWall' },
  stoneWall: { name: 'Stenmur', category: 'mil', size: 1, buildTime: 3, icon: ICON.stoneWall, cost: { stone: 5 }, sight: 2, age: 'castle', wall: true },
};

// ---------- Reliker (som i AoE2) ----------
export const RELIC_ICON = ICON.relic;
export const CONVERT_ICON = ICON.convert;
/** Antal reliker på matchkartan (som AoE2 för två spelare). */
export const RELIC_COUNT = 5;
/**
 * Guld per sekund för varje relik i ett kloster. AoE2 DE: 0,5 guld/s. Ekonomin här går ungefär dubbelt
 * så fort (insamling, träning), så 1 guld/s ger samma vikt i matchen.
 */
export const RELIC_GOLD_PER_SECOND = 1;
/** Så nära (kant till mitt) munken ska vara för att ta upp en relik. */
export const RELIC_PICKUP_REACH = 0.6;

/** Högst så många rutor mur i en utläggning. */
export const WALL_MAX_TILES = 40;

/**
 * Murens rutor från a till b (Bresenham i 8 riktningar): rakt eller diagonalt utan sicksack.
 * Varje ruta rör nästa (sida eller hörn), vilket blockerar enheter eftersom A* inte klipper hörn.
 */
export function wallLine(ax: number, az: number, bx: number, bz: number): { tx: number; tz: number }[] {
  const out: { tx: number; tz: number }[] = [{ tx: ax, tz: az }];
  const dx = Math.abs(bx - ax);
  const dz = Math.abs(bz - az);
  const sx = Math.sign(bx - ax);
  const sz = Math.sign(bz - az);
  let x = ax;
  let z = az;
  let err = dx - dz;
  while ((x !== bx || z !== bz) && out.length < WALL_MAX_TILES) {
    const e2 = 2 * err;
    if (e2 > -dz) {
      err -= dz;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      z += sz;
    }
    out.push({ tx: x, tz: z });
  }
  return out;
}

export const BUILDINGS_BY_CATEGORY: Record<BuildingCategory, BuildingKind[]> = {
  // Som AoE2 DE: smedja, kloster och akademi ligger i ekonomimenyn.
  eco: ['house', 'mill', 'farm', 'lumber', 'mine', 'blacksmith', 'market', 'monastery', 'university', 'townCenter'],
  mil: ['barracks', 'archery', 'stable', 'siegeWorkshop', 'castle', 'tower', 'bombardTower', 'palisade', 'palisadeGate', 'stoneWall', 'gate'],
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
/** Rutorna i en byggnad som stoppar enheter (hela byggnaden, utom stadshuset där bara huset i hörnet är solitt). */
export function solidPart(b: { kind: BuildingKind | 'townCenter' } & Footprint): Footprint {
  return { tx: b.tx, tz: b.tz, size: BUILDING_TYPES[b.kind].solid ?? b.size, gateAxis: b.gateAxis };
}
export const TOWN_CENTER_ICON = ICON.townCenter;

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
/** När en villager byggt klart en byggnad fortsätter den automatiskt på närmaste ofärdiga bygge inom så här många rutor. */
export const AUTO_BUILD_RADIUS = 10;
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
/**
 * Högst så många villagers samtidigt vid ett träd, en annan fyndighet och ett kadaver. Var och en står på en egen
 * plats i kontakt med resursen, så det kan bli färre: två per fri sida av en fyndighet, sex runt ett får.
 */
export const GATHER_SPOTS_TREE = 8;
export const GATHER_SPOTS_NODE = 8;
export const GATHER_SPOTS_CARCASS = 7;
/** Så länge letar en villager efter en ledig plats när det är fullt överallt, sedan blir den ledig (sekunder). */
export const GATHER_WAIT = 2;
/** Finns ingen likadan med plats inom RETASK_RADIUS letar villagern så här långt bort, i utforskad mark utan fiendesoldater (rutor). */
export const GATHER_SEARCH = 16;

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
