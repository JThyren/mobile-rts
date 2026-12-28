// Spelvärlden: enheter, byggnader, ordrar. Körs i fast takt (tick) och är oberoende
// av rendering. Allt som ändrar spelet går via issue(command) – förberett för multiplayer.

import { bestGate, covers, gateOpening, gateTiles, midX, midZ, tilesAround, tilesOf, type Footprint, type GateAxis } from './gates';
import { generateTestMap, heightAt, type GameMap } from './testMap';
import { battleMap, formation, type BattleSetup } from './battle';
import { ANIMAL_FOREST_GAP, flood, generateMap, MATCH_MAP_SIZE } from './mapGen';
import { Memory } from './memory';
import { createRng, hash2, type Rng } from './rng';
import { findPath, findPathToAny, nearestFreeTile, isBlocked, GATE_OPEN, type Grid, type Point } from './pathfinding';
import {
  FARM_FOOD, FARM_RATE, FARM_RESEED_COST, FARM_STEP_SECONDS, FARM_WALK_SPEED,
  UNIT_TYPES, BUILDING_TYPES, HEIGHT_BONUS_FACTOR, HEIGHT_BONUS_MIN_DIFF, TOWN_CENTER_GARRISON,
  MELEE_STRIKE_DELAY, MELEE_STAND, canShelter, TC_ARROWS_MAX, TC_ARROW_DAMAGE, TC_ARROW_RANGE, TC_ARROW_RELOAD, TC_ARROW_SPEED, AIM_PATIENCE,
  TOWER_ARROWS_BASE, TOWER_ARROWS_MAX, TOWER_ARROW_DAMAGE, TOWER_ARROW_RANGE, TOWER_ARROW_RELOAD,
  CASTLE_ARROWS_BASE, CASTLE_ARROWS_MAX, CASTLE_ARROW_DAMAGE, CASTLE_ARROW_RANGE, CASTLE_ARROW_RELOAD,
  POP_CASTLE, AGE_UP_WEIGHT, CONSCRIPTION_BUILDINGS,
  NODE_TYPES, GATHER_RATE, CARRY_CAPACITY, RETASK_RADIUS, AUTO_BUILD_RADIUS, AUTO_RALLY_RADIUS, AUTO_RALLY_DANGER, isMilitary, START_STOCK, RESOURCE_KINDS, canAfford,
  GATHER_SPOTS_TREE, GATHER_SPOTS_NODE, GATHER_SPOTS_CARCASS, GATHER_WAIT, GATHER_SEARCH, GATHER_TRAVEL_WEIGHT, GATHER_CROWD_PENALTY, GATHER_ORDER_PER_NODE,
  DEFENSIVE_AGGRO_FACTOR, DEFENSIVE_LEASH, SMITH_TIERS, buildingSight,
  TRAINS, RESEARCHES, TECHS, QUEUE_MAX, POP_TOWN_CENTER, POP_HOUSE, POP_MAX, TEST_STOCK, unitStats, hitDamage, upgradedKind, baseKind,
  SANDBOX_POP_BONUS, MATCH_START_STOCK, AGE_INFO, AGE_UP_BUILDINGS, AGE_UP_BUILDINGS_NEEDED, AGES, ageIndex,
  type Age, type GameMode,
  isAnimal, GAIA, HUNT_DAMAGE, HUNT_RANGE, HUNT_RATE, HERD_CONVERT_RADIUS, DEER_SCARE_RADIUS, DEER_FLEE_SECONDS, CARCASS_DECAY, BOAR_LEASH, TREE_FELL_HITS, TREE_CHOP_SECONDS, TREE_STANDING_PENALTY, LONE_TREE_MAX, WALL_MAX_TILES, RELIC_GOLD_PER_SECOND, RELIC_PICKUP_REACH,
  TRADE_AMOUNT, MARKET_START_PRICE, MARKET_PRICE_STEP, MARKET_PRICE_MIN, MARKET_PRICE_MAX, marketBuyPrice, marketSellPrice,
  type UnitKind, type BuildingKind, type ResourceKind, type NodeKind, type Stock, type Stance,
  type ProducerKind, type TechId, type Tradeable, type UnitStats, type Cost,
  solidPart,
  structureStats, structureDamage, canRaze, towerLevel, techSum, techHas, convertibleBuilding, TOWER_LEVELS,
  REPAIR_HP_PER_SECOND, REPAIR_COST, repairPrice, RAZE_NEXT_RADIUS, SPIES_GOLD_PER_VILLAGER,
  CONVERT_RANGE, CONVERT_PRAYER_SECONDS, CONVERT_MIN, CONVERT_MAX, CONVERT_CHANCE, CONVERT_SCOUT, CONVERT_BUILDING, FAITH_SECONDS,
  HEAL_RANGE, HEAL_PER_SECOND, HEAL_SEEK_RADIUS, SHELTER_HEAL, SHELTER_HEAL_CASTLE, isScoutLine,
  CANNON_DAMAGE, CANNON_RANGE, CANNON_RELOAD, CANNON_SPLASH, CANNON_SPEED,
  RAM_CREW_ATTACK, RAM_CREW_SPEED, MEND_RATE, canRide, canBeMended, addsArrow,
  type StructureStats,
} from './defs';

export const TICK_SECONDS = 1 / 20;

export type Order =
  | { type: 'idle' }
  | { type: 'move'; x: number; z: number; attackMove: boolean }
  | { type: 'attack'; targetId: number; auto: boolean }
  /** Bygga och laga: at = villagerns plats alldeles intill grunden (se toSite), skip = en plats den inte kom fram till. */
  | { type: 'build'; buildingId: number; at?: Point; skip?: Point }
  | { type: 'shelter'; shelterId: number }
  /**
   * spot (samla och jaga) = villagerns plats intill resursen, se workSpots. En villager per plats; saknas = ingen plats än.
   * fullSince = när den började leta efter en ledig plats, hops = så många gånger den bytt resurs sedan dess (se noRoom).
   */
  /** Samla: gå till fyndigheten, samla tills händerna är fulla, lämna vid närmaste avlämning, tillbaka. */
  | { type: 'gather'; nodeId: number; phase: 'go' | 'work' | 'return'; spot?: number; fullSince?: number; hops?: number }
  /** Odla: gå ut på åkern, arbeta (gå runt på den) tills händerna är fulla, lämna mat, tillbaka. */
  | { type: 'farm'; buildingId: number; phase: 'go' | 'work' | 'return' }
  /** Jaga/slakta: döda djuret (får i närstrid, vilt med kastspjut), samla mat från kadavret, lämna, tillbaka. */
  | { type: 'hunt'; targetId: number; phase: 'go' | 'work' | 'return'; spot?: number; fullSince?: number; hops?: number }
  /**
   * Munk och relik: gå till reliken och ta upp den ('go'), bär den till ett eget kloster ('carry':
   * det angivna, annars det närmaste färdiga) och ställ in den där.
   */
  | { type: 'relic'; relicId: number; phase: 'go' | 'carry'; monasteryId: number | null }
  /** Riv en fiendebyggnad (id som för producenter: stadshus negativt). auto = på egen hand: fiender i närheten går före. */
  | { type: 'raze'; buildingId: number; auto: boolean }
  /**
   * Munk: omvänd en fiende (enhet eller byggnad). prayed = så länge den bett inom räckhåll, prayers = böner som är klara.
   * Bönerna följer med om målet flyr och munken går efter, men börjar om när munken får en annan order.
   */
  | { type: 'convert'; targetId: number; prayed: number; prayers: number }
  /** Munk: hela en egen enhet. auto = på egen hand. */
  | { type: 'heal'; targetId: number; auto: boolean }
  /** Fotfolk, skyttar och villagers: kliv in i murbräckan. */
  | { type: 'board'; ramId: number }
  /** Villager: laga ett eget belägringsvapen. */
  | { type: 'mend'; targetId: number };

/** Ordrar där villagern arbetar på en plats intill en resurs. */
type SpotOrder = Extract<Order, { type: 'gather' | 'hunt' }>;

export interface Unit {
  id: number;
  kind: UnitKind;
  owner: number;
  x: number;
  z: number;
  /** Inte enheten själv utan minnet av ett vilt djur i dimman (se memory.ts). */
  remembered?: boolean;
  /** Position förra ticken (för mjuk rendering). */
  px: number;
  pz: number;
  facing: number;
  hp: number;
  order: Order;
  queue: Order[];
  path: Point[];
  /** Lämnar det den bär vid närmaste avlämning innan den fortsätter med sin order (knappen Lämna). */
  dropFirst: boolean;
  /** På väg ut ur en byggplats (eller låst port) som enheten står på. Ordern ligger kvar och återupptas sedan. */
  stepOut: Point[] | null;
  repathTimer: number;
  /** Hur det går att ta sig fram (samlare och bönder, se trackWalk). squeeze = går förbi egna enheter i stället för att knuffas. */
  walk: { goal: string; best: number; since: number; squeeze: boolean } | null;
  cooldown: number;
  /** Order att återgå till efter automatisk strid. */
  resume: Order | null;
  lastAttackAt: number;
  /**
   * Närstrid: påbörjat slag. Skadan landar vid `at` även om målet hunnit ur räckhåll (slaget fullföljs).
   */
  swing: { targetId: number; at: number } | null;
  /** Närstrid: står stilla till den tiden, medan slaget syns (se paceOf). */
  standUntil: number;
  lastHitAt: number;
  isBuilding: boolean;
  /** Skyddet (Shelter.id) enheten sitter i, annars null. Då syns den inte och kan inte skadas. */
  /** Murbräckans id när enheten sitter i en sådan: då följer den med den. */
  garrisonedIn: number | null;
  /** Senaste arbetet som villagern höll på med innan den sökte skydd (för "Tillbaka till arbete"). */
  savedWork: { order: Order; queue: Order[] } | null;
  /** Vad villagern bär och hur mycket (0 = tomhänt). */
  carryKind: ResourceKind | null;
  carry: number;
  /** Senaste "hugget" vid insamling (för animation). */
  lastWorkAt: number;
  /** Hållning (bara enheter som slåss på egen hand bryr sig). */
  stance: Stance;
  /** Där den senaste automatiska jakten började (defensiv: hur långt den får förfölja, och vart den går tillbaka). */
  chaseFrom: { x: number; z: number };
  /** Djur: dött och ligger kvar som kadaver med mat (hp 0). */
  carcass: boolean;
  /** Mat kvar i kadavret. */
  food: number;
  /** Hjort: flyr från den här punkten till fleeUntil (spelets tid). */
  fleeFrom: { x: number; z: number } | null;
  fleeUntil: number;
  /** Autospaning (som AoE2 DE:s auto-scout): går själv till outforskad mark tills allt är utforskat eller en order ges. */
  autoScout: boolean;
  /** Autospaningens nuvarande mål. */
  scoutTarget: { x: number; z: number } | null;
  /** Munkens tro (0–1). Måste vara full för att omvända, och är slut efter en lyckad omvändelse. */
  faith: number;
  /** Senaste gången en fiendemunk bad för enheten / enheten helades (för renderingen). */
  prayedAt: number;
  healedAt: number;
  /** När någon senast lagade vapnet (den första varje tick ger full takt, resten hälften). */
  mendedAt: number;
  /** Blida: 0 = ihoppackad, 1 = uppställd och kan skjuta. */
  deploy: number;
  /** Blida: vill stå uppställd (sant) eller ihoppackad. En påbörjad upp- eller nedpackning görs klar även om ordern försvinner. */
  raised: boolean;
}

/** En relik (som i AoE2). Ligger på marken, bärs av en munk eller står i ett kloster. id = index. */
export interface Relic {
  id: number;
  x: number;
  z: number;
  /** Munken som bär den, annars null. */
  carrier: number | null;
  /** Klostret den står i, annars null. Ger klostrets ägare guld hela tiden. */
  monastery: number | null;
}

/** En fyndighet på kartan (träd, bärbuske, guld, sten). id = index i map.objects. */
export interface ResourceNode {
  id: number;
  kind: NodeKind;
  resource: ResourceKind;
  tx: number;
  tz: number;
  amount: number;
  /** Träd: fällt (ligger på marken, blockerar inte och kan byggas över). Stående träd måste fällas först. */
  felled?: boolean;
  /** Fällt träd: hur stammen ligger (rotationen runt y; stammen går längs (cos, −sin) från stubben) och hur stort trädet är. */
  lay?: number;
  scale?: number;
  /** Träd: hur många träd gruppen hade när kartan skapades (träd som rör varandra, även diagonalt). */
  grove?: number;
  /** Träd: hugg hittills och tid mot nästa hugg. */
  chops?: number;
  chopTime?: number;
}

/** Händelser som gränssnittet kan visa (t.ex. "+10" vid avlämning). Töms av den som läser. */
export type SimEvent =
  | { type: 'dropoff'; owner: number; kind: ResourceKind; amount: number; x: number; z: number }
  | { type: 'depleted'; nodeId: number }
  /** Ett träd föll (efter TREE_FELL_HITS hugg). */
  | { type: 'felled'; owner: number; nodeId: number; x: number; z: number }
  /** En åker tog slut: såddes om (kostade trä) eller försvann (träet räckte inte / omsådd av). */
  | { type: 'farmReseeded'; owner: number; x: number; z: number }
  | { type: 'farmExpired'; owner: number; x: number; z: number }
  /** Auto-samlingsplatsen hittade ingen säker fyndighet: villagern står vid stadshuset. */
  | { type: 'autoRallyMiss'; owner: number; resource: ResourceKind; x: number; z: number }
  /** Spelaren har avancerat till en ny epok. */
  | { type: 'ageUp'; owner: number; age: Age }
  /** En munk tog upp en relik / ställde in den i ett kloster / tappade den (munken dog, klostret revs). */
  | { type: 'relicPicked'; owner: number; x: number; z: number }
  | { type: 'relicStored'; owner: number; x: number; z: number; count: number }
  /** Ett nytt stadshus är färdigbyggt. */
  | { type: 'townCenterBuilt'; owner: number; x: number; z: number }
  | { type: 'relicDropped'; owner: number; x: number; z: number }
  /** En uppgradering är klar (inte epoker – de har ageUp). */
  | { type: 'researched'; owner: number; tech: TechId }
  /** Spelaren hittade ett får (det byter färg och går att flytta). */
  | { type: 'herdFound'; owner: number; x: number; z: number }
  /** En av spelarens enheter blev anfallen av en annan spelare (högst en gång per UNDER_ATTACK_SECONDS). */
  | { type: 'underAttack'; owner: number; x: number; z: number; villager: boolean; building?: boolean; convert?: boolean }
  /** En munk börjar be (owner) för att omvända något som target äger. */
  | { type: 'chant'; owner: number; target: number; x: number; z: number }
  /** En sprängare sprängde sig, eller kanontornet sköt. */
  | { type: 'blast'; owner: number; x: number; z: number }
  | { type: 'cannon'; owner: number; x: number; z: number }
  /** Lagningen avbröts: resurserna är slut. */
  | { type: 'repairStopped'; owner: number; x: number; z: number }
  /** En byggnad (eller ett stadshus) förstördes. by = den som rev den (−1 = okänd). */
  | { type: 'razed'; owner: number; by: number; kind: BuildingKind; x: number; z: number; size: number }
  /** En munk omvände något. owner = den nya ägaren, from = den gamla. died = målet dog i stället (martyrskap). */
  | { type: 'converted'; owner: number; from: number; x: number; z: number; unit?: UnitKind; building?: BuildingKind; died: boolean };

/** En byggnad man kan söka skydd i: stadshuset (negativt id) eller ett färdigt torn (byggnadens id). */
export interface Shelter {
  id: number;
  kind: ProducerKind;
  owner: number;
  tx: number;
  tz: number;
  size: number;
  capacity: number;
}

/** En sak i en byggnads kö: en enhet att träna eller en uppgradering att forska fram. */
/** auto = lagt i kön av stadshusets auto-produktion (går i vanlig takt även i testläget). */
/** paid = vad den kostade (tillbaka om den tas ur kön). */
export type QueueItem = ({ unit: UnitKind; tech?: undefined } | { tech: TechId; unit?: undefined }) & { auto?: boolean; paid?: Cost };

/** Samlingsplats för nya enheter: en punkt, eller en fyndighet (villagers börjar samla där). */
export interface Rally {
  x: number;
  z: number;
  nodeId: number | null;
  /** Djur eller kadaver: nya villagers jagar/slaktar det (eller nästa i närheten när det är slut). */
  huntId?: number | null;
  /** Åker: nya villagers odlar där om den är ledig. */
  farmId?: number | null;
}

/** Produktionen i en byggnad eller ett stadshus (id som för skydd: stadshus negativt). */
export interface ProducerState {
  queue: QueueItem[];
  /** Sekunder som gått på det första i kön. */
  progress: number;
  /** Manuell samlingsplats (punkt eller fyndighet). Skriver över auto-samlingsplatsen. */
  rally: Rally | null;
  /** Auto-produktion (stadshus): en villager i taget så länge det finns mat och plats. */
  auto: boolean;
  /** Smart auto-samlingsplats (stadshus): nya villagers samlar närmaste säkra fyndighet av sorten. */
  autoRally: ResourceKind | null;
}

/** En byggnad eller ett stadshus som kan producera. */
export interface Producer {
  id: number;
  kind: ProducerKind;
  owner: number;
  tx: number;
  tz: number;
  size: number;
  /** Port: riktningen (se gates.ts). */
  gateAxis?: GateAxis;
  /** Färdigbyggd (stadshuset är alltid färdigt). */
  done: boolean;
}

/**
 * En pil i luften. Följer målet och gör skadan när den når fram.
 * Belägring: en katapultsten ('ground') flyger till punkten där målet stod och skadar alla runt nedslaget;
 * en ballistabult ('bolt') flyger rakt en bestämd sträcka och skadar alla fiender den passerar.
 */
export interface Projectile {
  id: number;
  owner: number;
  x: number;
  z: number;
  px: number;
  pz: number;
  /** Var projektilen sköts ifrån (för renderingens båge). fromY = höjd över marken (stadshus/torn). */
  fromX: number;
  fromZ: number;
  fromY?: number;
  targetId: number;
  damage: number;
  speed: number;
  /** Vem som sköt (renderingen ritar pil eller kastspjut). 'cannon' = kanontornet. */
  shooter: UnitKind | 'cannon';
  /** Skyttens id (vildsvin vänder sig mot den som träffade). */
  shooterId: number;
  /**
   * Saknas = följer målet (pil, kastspjut). 'aim' = pil som flyger mot punkten där målet stod (skytten kan inte
   * siktlära): målet som hunnit undan missas, och den som står i vägen vid nedslaget träffas i stället.
   */
  mode?: 'ground' | 'bolt' | 'aim';
  /** 'ground': skaderadien (saknas = katapultens inställning). */
  radius?: number;
  /** 'ground': sekunder kvar tills armen släpper stenen. */
  wait?: number;
  /** 'ground': stenen glöder (krutlära). */
  hot?: boolean;
  /** 'aim': skyttens skada före målets rustning (om pilen träffar någon annan). */
  attack?: number;
  /** 'ground': nedslagspunkten. 'bolt': punkten bulten siktades mot (för renderingen). */
  tx?: number;
  tz?: number;
  /** 'bolt': riktning (enhetsvektor), sträcka kvar och enheter som redan träffats. */
  dx?: number;
  dz?: number;
  left?: number;
  hits?: number[];
}

/** Ett nedslag från en katapult (för renderingen: dammpuff). Rensas efter en sekund. */
export interface Impact {
  x: number;
  z: number;
  radius: number;
  time: number;
  /** En glödande sten slog ner. */
  hot?: boolean;
}

/** Belägringens inställningar som påverkar känslan (sätts från inställningarna). */
export interface SiegeTuning {
  /** Katapultstenens skaderadie (rutor). */
  splash: number;
  /** Katapultstenen skadar också egna enheter (som i AoE2). */
  friendlyFire: boolean;
  /** Blidan: sekunder att ställa upp eller packa ihop. */
  pack: number;
  /** Murbräckan: extra skada mot byggnader och extra fart (rutor/s) per fotsoldat inuti. */
  crewAttack: number;
  crewSpeed: number;
}

/** En förstörd byggnad (för renderingen: rök och bråte). Rensas efter RUIN_SECONDS. */
export interface Ruin {
  tx: number;
  tz: number;
  size: number;
  gateAxis?: GateAxis;
  kind: BuildingKind;
  time: number;
}

export interface Building {
  id: number;
  kind: BuildingKind;
  owner: number;
  tx: number;
  tz: number;
  size: number;
  /** 0..1, 1 = färdig. */
  progress: number;
  /** Någon står på platsen: bygget väntar tills de har gått undan. */
  clearing?: boolean;
  /** När någon senast byggde här (simuleringens tid): den första varje tick bygger i full takt, resten hjälper till. */
  workedAt?: number;
  /** Mat kvar (bara åkrar). */
  food?: number;
  /** Mat i åkern när den såddes (bogträ och tung plog ger mer). */
  foodMax?: number;
  /** Port: längs vilken axel porten (och muren) går (x, z, eller diagonalt d1/d2). Man går igenom den tvärs över. */
  gateAxis?: GateAxis;
  /** Port: låst = ingen går igenom, inte ens de egna (som i AoE2). */
  locked?: boolean;
}

export type { GateAxis };

export type Command =
  // queue = lägg ordern sist i enheternas kö (håll-knappen, som shift i AoE2).
  | { type: 'move'; unitIds: number[]; x: number; z: number; attackMove: boolean; queue?: boolean }
  | { type: 'attack'; unitIds: number[]; targetId: number; queue?: boolean }
  | { type: 'stop'; unitIds: number[] }
  /** Blidor: ställ upp eller packa ihop där de står. */
  | { type: 'deploy'; unitIds: number[]; up: boolean }
  // owner saknas = spelare 0 (spelaren vid skärmen). AI:n anger sitt eget nummer.
  | { type: 'place'; unitIds: number[]; kind: BuildingKind; tx: number; tz: number; queue: boolean; owner?: number; gateAxis?: GateAxis }
  /** Mur: rutorna i ordning (från wallLine). */
  | { type: 'placeWall'; unitIds: number[]; kind: BuildingKind; tiles: { tx: number; tz: number }[]; queue: boolean; owner?: number }
  | { type: 'build'; unitIds: number[]; buildingId: number; queue: boolean }
  | { type: 'cancelBuilding'; unitIds: number[]; buildingId: number }
  | { type: 'seekShelter'; unitIds: number[] }
  /** Gå in i just det skyddet (borgen tar också soldater, se canShelter). */
  | { type: 'garrison'; unitIds: number[]; shelterId: number; queue?: boolean }
  | { type: 'ungarrison'; unitIds: number[]; shelterId: number }
  /** Stadshus, torn och borgar: skjut på just det här målet (även vildsvin och hjortar). null = välj själva igen. */
  | { type: 'aim'; unitIds: number[]; owner: number; shelterIds: number[]; targetId: number | null }
  /** Skicka tillbaka villagers som söker skydd (eller sitter i ett skydd) till sina senaste arbeten. */
  | { type: 'backToWork'; unitIds: number[]; shelterId?: number }
  | { type: 'gather'; unitIds: number[]; nodeId: number; queue?: boolean }
  /** Lämna det som bärs först, fortsätt sedan med ordern (även en ny insamlingsorder som ges på vägen). */
  | { type: 'dropOff'; unitIds: number[] }
  | { type: 'setStance'; unitIds: number[]; stance: Stance }
  | { type: 'deleteBuilding'; unitIds: number[]; buildingId: number }
  /** Lås eller öppna en port. */
  | { type: 'lockGate'; unitIds: number[]; buildingId: number; locked: boolean }
  | { type: 'train'; unitIds: number[]; owner: number; producerId: number; unit: UnitKind }
  | { type: 'research'; unitIds: number[]; owner: number; producerId: number; tech: TechId }
  | { type: 'cancelQueue'; unitIds: number[]; owner: number; producerId: number; index: number }
  | { type: 'setRally'; unitIds: number[]; owner: number; producerId: number; x: number; z: number; nodeId: number | null; huntId?: number | null; farmId?: number | null }
  | { type: 'trade'; unitIds: number[]; owner: number; resource: Tradeable; action: 'buy' | 'sell' }
  | { type: 'setAuto'; unitIds: number[]; owner: number; producerId: number; on: boolean }
  | { type: 'farm'; unitIds: number[]; buildingId: number; queue?: boolean }
  | { type: 'hunt'; unitIds: number[]; targetId: number; queue?: boolean }
  | { type: 'setAutoRally'; unitIds: number[]; owner: number; producerId: number; resource: ResourceKind | null }
  /** Autospaning på/av för enheterna (som AoE2 DE:s auto-scout). */
  | { type: 'autoScout'; unitIds: number[]; on: boolean }
  /** Munkar: omvänd fienden (enhet eller byggnad, se convertLock) / hela en egen enhet. */
  | { type: 'convert'; unitIds: number[]; targetId: number; queue?: boolean }
  | { type: 'heal'; unitIds: number[]; targetId: number; queue?: boolean }
  /** Kliv in i den egna murbräckan (de närmaste som får plats). */
  | { type: 'board'; unitIds: number[]; ramId: number; queue?: boolean }
  /** Murbräckor: släpp ut alla. */
  | { type: 'unload'; unitIds: number[] }
  /** Villagers: laga ett eget belägringsvapen. */
  | { type: 'mend'; unitIds: number[]; targetId: number; queue?: boolean }
  /** Munkar: hämta reliken (den första som kommer fram tar den). */
  | { type: 'relic'; unitIds: number[]; relicId: number; queue?: boolean }
  /** Munkar som bär reliker: ställ in dem i klostret. */
  | { type: 'deliverRelic'; unitIds: number[]; buildingId: number };

/**
 * Tempo: multiplikatorer på spelets hastigheter (1 = värdena i defs). Sätts från inställningarna
 * innan varje tick; samma värden ger samma förlopp, så simuleringen är fortfarande deterministisk.
 */
export interface Tuning {
  /** Gånghastighet för alla enheter. */
  move: number;
  /** Insamlingstakt. */
  gather: number;
  /** All skada (lägre = striderna tar längre tid). */
  damage: number;
  /** Byggtakt för byggnader. */
  build: number;
  /** Tränings- och forskningstakt. */
  train: number;
  /** Så mycket en extra byggare ger jämfört med den första (AoE2: 1/3, alltså tiden 3t/(n+2) för n byggare). */
  crew: number;
}

export const DEFAULT_TUNING: Tuning = { move: 1, gather: 1, damage: 1, build: 1, train: 1, crew: 1 / 3 };

const FORMATION_SPACING = 0.75;
const DUMMY_RESPAWN_SECONDS = 6;
/** Hur nära (utöver enhetens radie) en villager måste stå för att bygga. */
const BUILD_REACH = 0.55;
/** Murbräckans avstånd till väggen när den slår (stocken svänger så långt), och hur nära man står för att kliva in i den eller laga den. */
const RAM_REACH = 0.3;
const BOARD_REACH = 0.3;
const MEND_REACH = 0.2;
/** Platserna runt en fyndighet: så långt från rutans kant står villagern (kroppen rör den), och så här ligger de två på varje sida. */
const SPOT_EDGE = 0.16;
const SPOT_ALONG = 0.26;
/** Fällt träd: stammens längd från stubben (skala 1), och hur långt från dess mittlinje villagern står. */
const LOG_LENGTH = 1.3;
const LOG_SIDE = 0.38;
/** Avståndet mellan platserna längs stammen (en villager är 0,52 bred). */
const LOG_STEP = 0.53;
/** Så långt från rutans mitt trädets stam kan stå (hela spannet). */
const TREE_JITTER = 0.36;
/** Platsen väljs när villagern är så här nära resursen (så att ingen håller en plats på långt håll). */
const SPOT_CLAIM_DIST = 2.5;
/** Framme på platsen, och så långt den som arbetar får knuffas innan den går tillbaka till platsen först. */
const SPOT_REACH = 0.08;
const SPOT_DRIFT = 0.3;
/** Den som väntar på en plats letar efter en så här ofta (sekunder). */
const SPOT_RETRY_SECONDS = 0.5;
/** Så många gånger får en villager byta resurs i jakt på en plats innan den ger upp. */
const SPOT_MAX_HOPS = 5;
/** Går vägen till platsen närmare än så här en som arbetar går villagern runt i stället. */
const SPOT_CLEARANCE = 0.4;
/**
 * En plats är upptagen också när någon vid en resurs intill står närmare den än så här (två får eller
 * buskar bredvid varandra delar mark). Två villagers på samma sida av en ruta står 0,52 isär.
 */
const SPOT_SHARE = 0.4;
/** Så långt från sin plats får en byggare ha knuffats och ändå bygga vidare (den glider tillbaka). */
const SITE_DRIFT = 0.1;
/** Så långt från grunden väntar den som inte får plats. */
const SITE_WAIT_DIST = 1.4;
/** Kommer en samlare inte framåt på så här många sekunder går den förbi de egna i stället för att knuffas. */
const WALK_SQUEEZE_SECONDS = 0.6;
/** Så mycket kortare måste vägen bli för att det ska räknas som framåt (rutor). */
const WALK_PROGRESS = 0.15;
/** Hur nära en mellanpunkt på vägen en enhet måste komma för att gå vidare mot nästa. */
const WAYPOINT_REACH = 0.4;
/** Hur ofta ett "hugg" animeras vid insamling (sekunder). */
const WORK_SWING_SECONDS = 0.9;
/** Auto-samlingsplatsen tar får och kadaver så här nära stadshuset. */
const HUNT_RALLY_RADIUS = 9;
/** Autospaningen väljer nytt mål så här ofta (ticks). */
const AUTO_SCOUT_TICKS = 10;
/** Autospaningen provar mål på det här rutavståndet. */
const AUTO_SCOUT_STEP = 3;
/** Hur mycket autospaningen håller sig nära hemma: poäng = avstånd från spejaren + vikt × avstånd från stadshuset. */
const AUTO_SCOUT_HOME_WEIGHT = 0.5;
/** Synfältet räknas om var fjärde tick (5 gånger per sekund). */
const VISIBILITY_TICKS = 4;
/** Jägare följer ett djur som inte syns så här nära (rutor). Längre bort går de dit laget såg det senast. */
const TRACK_RADIUS = 10;
/** Får byter ägare: kollas så här ofta (tickar). */
const HERD_TICKS = 10;
/** Kastspjutets fart när villagers jagar. */
const HUNT_PROJECTILE_SPEED = 8;
/** "Du blir anfallen" sägs högst så här ofta per spelare (sekunder). */
const UNDER_ATTACK_SECONDS = 20;
/** Ballistans bult flyger så här långt förbi räckvidden (eller målet, om det står längre bort). */
/** Närstrid: närmare än så här (rutor) och fri väg = gå rakt mot målet i stället för att följa en väg. */
const MELEE_DIRECT_CHASE = 3;
const BOLT_OVERSHOOT = 1.5;
/** Bulten träffar enheter vars mitt är så här nära dess bana, utöver enhetens radie. */
const BOLT_WIDTH = 0.12;
/** Nedslagen sparas så här länge för renderingen (sekunder). */
const IMPACT_SECONDS = 0.8;
/** Bråten efter en förstörd byggnad ligger kvar så här länge (sekunder). */
export const RUIN_SECONDS = 40;
/** Pil utan siktlära: så nära sin bana eller nedslagspunkten måste målet vara (utöver enhetens radie), och så långt flyger den förbi. */
const ARROW_HIT = 0.12;
const ARROW_OVERSHOOT = 0.4;
/** Enheter letar efter en byggnad att riva på egen hand så här ofta (tickar). */
const RAZE_LOOK_TICKS = 5;
/** Riv inte på egen hand med vapen som gör mindre skada än så här per träff (skyttar mot sten). */
const RAZE_MIN_DAMAGE = 3;
/** Munken letar efter någon att hela så här ofta (tickar). */
const HEAL_LOOK_TICKS = 6;
/** Under hett beck: fiender så här nära väggen (rutor). */
const FOOT_REACH = 0.9;
/** Som AoE2:s lobbyval: normal dimma, hela kartan utforskad, eller allt synligt. */
export type RevealMode = 'normal' | 'explored' | 'all';
/** Inställningar för djuren som påverkar känslan (sätts från inställningarna). */
export interface AnimalTuning {
  /** Hjortar flyr från enheter inom så här många rutor. */
  deerScare: number;
  /** Kadaver ruttnar: mat per sekund. */
  carcassDecay: number;
}

export class World {
  readonly map: GameMap;
  readonly grid: Grid;
  units: Unit[] = [];
  buildings: Building[] = [];
  time = 0;
  /** Match (AoE2-start) eller sandlåda. */
  readonly mode: GameMode;
  /** Resurser per spelare. */
  readonly stock: Stock[];
  /** Epok per spelare. */
  readonly age: Age[];
  /** Relikerna på kartan (som i AoE2). */
  readonly relics: Relic[];
  /** Reliker: guld per sekund och relik i ett kloster, och om munken själv bär reliken till klostret. */
  relicTuning = { goldPerSecond: RELIC_GOLD_PER_SECOND, autoDeliver: true };
  /**
   * Testläget (bara spelare 0): oändliga resurser och befolkning, direkt träning/forskning, direkt
   * bygge och inga byggnadskrav. null = vanlig match. Sätts från inställningarna varje bildruta.
   */
  cheats: { resources: boolean; instant: boolean; build: boolean; noReqs: boolean } | null = null;

  /** Rutnät per ägare (samma rutor, men ägarens öppna portar går att passera). */
  private readonly ownerGrids: Grid[] = [];
  /** Rutor där det står en port (uppdateras varje tick). */
  private readonly gateOpenings = new Set<number>();
  /** Färdiga stadshusbyggen (bygg-id → bygget och stadshusets producent-id). */
  private readonly promotedSites = new Map<number, { site: Building; tcId: number }>();
  /** Fyndigheter, index = index i map.objects (null för stadshusen). */
  readonly nodes: (ResourceNode | null)[];
  /** Hur mycket varje fyndighet innehåller just nu (samma index). Läses av renderingen. */
  readonly nodeAmount: Float32Array;
  /** 1 = trädet är fällt (renderingen visar det liggande). */
  readonly nodeFelled: Uint8Array;
  /**
   * Fyndigheterna som varje spelare senast såg dem (krigsdimma, som i AoE2): utanför synen syns det man
   * såg sist – hur mycket som tagits sedan dess syns först när man spanar dit igen. Uppdateras med synen.
   */
  readonly seenNodeAmount: Float32Array[];
  readonly seenNodeFelled: Uint8Array[];
  /** Rutan -> fyndighetens id, -1 = ingen. */
  private readonly nodeAtTile: Int32Array;
  events: SimEvent[] = [];
  /** Färdiga uppgraderingar per spelare. */
  readonly techs: Set<TechId>[] = [new Set(), new Set()];
  /** Sorters byggnader som spelaren har haft färdiga men förlorat: det de låste upp (smedjan → verkstaden) förblir upplåst. */
  private readonly known: Set<BuildingKind>[] = [new Set(), new Set()];
  /** Marknadens priser i guld per parti (gemensamma för alla). */
  readonly marketPrices: Record<Tradeable, number> = { food: MARKET_START_PRICE, wood: MARKET_START_PRICE, stone: MARKET_START_PRICE };
  /** Köer och samlingsplatser, per producent-id. */
  readonly production = new Map<number, ProducerState>();
  projectiles: Projectile[] = [];
  /** Senaste "du blir anfallen" per spelare (spelets tid). */
  private readonly lastAttackAlert: number[] = [];
  /** Statistik per spelare: dödade fiender (antal och värde i resurser). Läses av AI-matcherna och kan visas i spelet. */
  readonly kills: number[] = [0, 0];
  readonly killValue: number[] = [0, 0];
  /**
   * Datorstyrda spelare (index = spelare). Körs först i varje tick, med samma kommandon som spelaren,
   * så att simuleringen är lika deterministisk med AI som utan.
   */
  ais: ({ update(world: World): void } | null)[] = [];
  /** Katapultnedslag den senaste sekunden (renderingen ritar en dammpuff). */
  impacts: Impact[] = [];
  siegeTuning: SiegeTuning = { splash: 1, friendlyFire: true, pack: 5, crewAttack: RAM_CREW_ATTACK, crewSpeed: RAM_CREW_SPEED };
  /** Förstörda byggnader (renderingen ritar bråten). */
  ruins: Ruin[] = [];
  /**
   * Byggnader: damage = skada mot dem (1 = som AoE2 DE), repair = lagningens takt, autoRaze = anfall-gå och färdiga
   * rivningar fortsätter på nästa byggnad i närheten. enabled = av: byggnader kan inte skadas (som förr).
   */
  structureTuning = { enabled: true, damage: 1, repair: 1, autoRaze: true };
  /** Kanontornet (se CANNON_*). */
  cannonTuning = { damage: CANNON_DAMAGE, range: CANNON_RANGE, reload: CANNON_RELOAD };
  /** Pilar missar mål som rör sig tills ägaren har siktlära (som i AoE2). */
  arrowsMiss = true;
  /** Munkar: se CONVERT_* och HEAL_*. auto = lediga munkar omvänder fiender inom räckhåll på egen hand. */
  monkTuning = { range: CONVERT_RANGE, prayer: CONVERT_PRAYER_SECONDS, faith: FAITH_SECONDS, heal: HEAL_PER_SECOND, seek: HEAL_SEEK_RADIUS, auto: false };
  /** Läkning i skydd, hälsa per sekund (dubbelt i borgen). */
  shelterHeal = SHELTER_HEAL;
  /**
   * Skada som byggnader har tagit (id som för producenter, stadshus negativt) och när de senast träffades. Hälsan räknas
   * fram ur den, så att uppgraderingar och epoker gäller direkt (se structureHp).
   */
  private readonly wounds = new Map<number, { damage: number; at: number; by: number; fixedAt?: number }>();
  /** Senaste anfall-gå som inte hittade någon väg (se attackMovePath). */
  private closedWay: { tick: number; owner: number; x: number; z: number; gx: number; gz: number } | null = null;
  private readonly structureCache = new Map<string, StructureStats>();
  /** Slumpen i omvändelser och blidans spridning (samma frö ger samma match). */
  private readonly rng: Rng;
  /**
   * Närstrid: strikeDelay = tid från att slaget börjar tills skadan landar (slaget fullföljs även om
   * målet går ur räckhåll). stand = så länge den står stilla från att slaget börjar (hela animationen).
   * stick = följ efter målet när slaget är klart i stället för att stå still tills nästa.
   */
  meleeTuning = { strikeDelay: MELEE_STRIKE_DELAY, stand: MELEE_STAND, stick: true };
  /** Stadshusets pilar: en pil per villager inne (perVillager), högst max, plus base utan någon inne. */
  tcArrowTuning = { base: 0, perVillager: 1, max: TC_ARROWS_MAX, damage: TC_ARROW_DAMAGE, range: TC_ARROW_RANGE, reload: TC_ARROW_RELOAD };
  /** Tornets pilar: skjuter base (1) även tomt, plus en pil per villager inne upp till max. */
  towerArrowTuning = { base: TOWER_ARROWS_BASE, perVillager: 1, max: TOWER_ARROWS_MAX, damage: TOWER_ARROW_DAMAGE, range: TOWER_ARROW_RANGE, reload: TOWER_ARROW_RELOAD };
  /** Borgens pilar: som tornets, men fler (base 5, högst 21). */
  castleArrowTuning = { base: CASTLE_ARROWS_BASE, perVillager: 1, max: CASTLE_ARROWS_MAX, damage: CASTLE_ARROW_DAMAGE, range: CASTLE_ARROW_RANGE, reload: CASTLE_ARROW_RELOAD };
  /** Omladdning kvar per stadshus, torn och borg (skyddets id). */
  private tcArrowCooldown = new Map<number, number>();
  /** Utpekade mål (skyddets id → målet, och när det senast gick att skjuta på). */
  private aims = new Map<number, { targetId: number; at: number }>();
  /** Så länge (sekunder) minns en byggnad ett utpekat mål som är utom räckhåll. */
  aimTuning = { patience: AIM_PATIENCE };
  /** Tempo (se Tuning). */
  tuning: Tuning = { ...DEFAULT_TUNING };
  /** Befolkningsplats per stadshus, per hus och per borg (från inställningarna). */
  popTuning = { townCenter: POP_TOWN_CENTER, house: POP_HOUSE, castle: POP_CASTLE };
  /** Omsådd av åkrar per spelare (som i AoE2 DE): när en åker tar slut sås den om om träet räcker. */
  autoReseed: boolean[] = [true, true];
  /**
   * Åkrar i rad med flera villagers (inställning): alla bygger åkern tillsammans, en stannar och odlar,
   * resten går vidare till nästa åker i kön. Blir det villagers över står de lediga.
   */
  farmSpread: boolean[] = [true, true];
  /** Per spelare: byggarna lämnar det de bär när en avlämning eller åker blir klar. */
  buildDropOff: boolean[] = [true, true];
  /** Efter ett färdigt bygge fortsätter villagern automatiskt till närmaste ofärdiga bygge inom denna radie (0 = av). */
  autoBuildRadius = AUTO_BUILD_RADIUS;
  /** Djurens inställningar (se AnimalTuning). */
  animalTuning: AnimalTuning = { deerScare: DEER_SCARE_RADIUS, carcassDecay: CARCASS_DECAY };
  /** Högst så många villagers samtidigt vid ett träd, en annan fyndighet och ett kadaver (platserna runt den kan vara färre). */
  spotTuning = { tree: GATHER_SPOTS_TREE, node: GATHER_SPOTS_NODE, carcass: GATHER_SPOTS_CARCASS, wait: GATHER_WAIT, search: GATHER_SEARCH, build: 0 };
  /** Fälla träd: hugg som behövs och sekunder per hugg (inställningar). */
  treeTuning = { fellHits: TREE_FELL_HITS, chopSeconds: TREE_CHOP_SECONDS, loneMax: LONE_TREE_MAX };
  /** Avslöja karta per spelare (sätts från inställningarna). */
  reveal: RevealMode[] = ['normal', 'normal'];
  /** Fog of war per spelare: 1 = rutan har setts någon gång / syns just nu. */
  readonly explored: Uint8Array[];
  readonly visible: Uint8Array[];
  private ticks = 0;
  /** Räknas upp när världen kan ha ändrats (tick, kommando, ny syn): då räknas minnets listor om. */
  revision = 0;
  /** Vad varje spelare vet om kartan (krigsdimman). */
  readonly memory: Memory[];
  private nextId = 1;
  /** Uppslag för stats() (töms när en uppgradering blir klar). */
  private readonly statsCache = new Map<string, UnitStats>();
  private respawns: { at: number; x: number; z: number; owner: number }[] = [];

  /** Stridslabbets uppställning (bara i läget battle). */
  readonly battle: BattleSetup | null;

  constructor(seed: number, mode: GameMode = 'sandbox', mapSize = MATCH_MAP_SIZE, battle: BattleSetup | null = null, animalForestGap = ANIMAL_FOREST_GAP) {
    this.mode = mode;
    this.rng = createRng(seed ^ 0x5bd1e995);
    this.battle = mode === 'battle' ? battle : null;
    if (mode === 'battle' && !battle) throw new Error('Stridslabbet behöver en uppställning');
    const start = mode === 'match' ? MATCH_START_STOCK : START_STOCK;
    this.stock = [{ ...start }, { ...start }];
    // Sandlådan börjar i borgtiden så att allt går att prova.
    // Stridslabbet: imperietiden, så att alla enheter och byggnader finns.
    this.age = mode === 'match' ? ['dark', 'dark'] : mode === 'battle' ? ['imperial', 'imperial'] : ['castle', 'castle'];
    // Matchen: riktig slumpad karta. Sandlådan: den gamla testkartan (samma för testerna). Stridslabbet: uppställningens karta.
    this.map = mode === 'match' ? generateMap(seed, mapSize, animalForestGap) : this.battle ? battleMap(this.battle) : generateTestMap(seed);
    this.grid = { size: this.map.size, blocked: this.map.blocked.slice() };
    // Kartan reserverar hela stadshusets yta, men bara huset i hörnet stoppar enheter.
    for (const o of this.map.objects) {
      if (o.kind !== 'townCenter') continue;
      const s = solidPart({ kind: 'townCenter', tx: o.tx, tz: o.tz, size: o.size });
      for (let z = o.tz; z < o.tz + o.size; z++) for (let x = o.tx; x < o.tx + o.size; x++) {
        if (!inRect(s, x, z)) this.grid.blocked[z * this.grid.size + x] = 0;
      }
    }
    this.nodes = this.map.objects.map((o, i) => {
      if (o.kind === 'townCenter' || o.kind === 'ruin') return null;
      const t = NODE_TYPES[o.kind];
      return { id: i, kind: o.kind, resource: t.resource, tx: o.tx, tz: o.tz, amount: t.amount };
    });
    this.nodeAmount = new Float32Array(this.nodes.map((n) => n?.amount ?? 0));
    this.nodeFelled = new Uint8Array(this.nodes.length);
    this.seenNodeAmount = [this.nodeAmount.slice(), this.nodeAmount.slice()];
    this.seenNodeFelled = [new Uint8Array(this.nodes.length), new Uint8Array(this.nodes.length)];
    this.nodeAtTile = new Int32Array(this.map.size * this.map.size).fill(-1);
    for (const n of this.nodes) if (n) this.nodeAtTile[n.tz * this.map.size + n.tx] = n.id;
    this.measureGroves();
    this.relics = (this.map.relics ?? []).map((r, id) => ({ id, x: r.x, z: r.z, carrier: null, monastery: null }));
    const cells = this.map.size * this.map.size;
    this.explored = [new Uint8Array(cells), new Uint8Array(cells)];
    this.visible = [new Uint8Array(cells), new Uint8Array(cells)];
    // Sandlådan: hela kartan utforskad (som förr). Matchen: bara det stadshuset och enheterna ser.
    if (mode !== 'match') for (const e of this.explored) e.fill(1);
    // Stridslabbet: båda ser allt (det är ett test av striden, inte av spaningen).
    if (mode === 'battle') this.reveal = ['all', 'all'];
    this.spawnStartUnits();
    for (const a of this.map.animals) this.spawnUnit(a.kind, a.owner, a.x, a.z);
    this.memory = [new Memory(this, 0), new Memory(this, 1)];
    // Matchens början syns om kartan är avslöjad som utforskad (annars täcker det svarta tills någon har varit där).
    for (const m of this.memory) m.remember(true);
    this.updateVisibility();
  }

  // ---------- Fog of war ----------

  /** Ser spelaren rutan just nu? */
  isVisible(owner: number, tx: number, tz: number): boolean {
    if (owner < 0 || tx < 0 || tz < 0 || tx >= this.map.size || tz >= this.map.size) return false;
    return this.visible[owner][tz * this.map.size + tx] === 1;
  }

  /** Har spelaren sett rutan någon gång? */
  isExplored(owner: number, tx: number, tz: number): boolean {
    if (owner < 0 || tx < 0 || tz < 0 || tx >= this.map.size || tz >= this.map.size) return false;
    return this.explored[owner][tz * this.map.size + tx] === 1;
  }

  /** Räknar om vad varje spelare ser (enheter, byggnader och stadshus) och vad som är utforskat. */
  updateVisibility(): void {
    // Först med den gamla synen: det som just försvinner ur sikte minns man som det såg ut nu.
    for (const m of this.memory) m.remember();
    this.revision++;
    const size = this.map.size;
    for (let owner = 0; owner < this.visible.length; owner++) {
      const vis = this.visible[owner];
      const exp = this.explored[owner];
      const reveal = this.reveal[owner] ?? 'normal';
      if (reveal !== 'normal') exp.fill(1);
      if (reveal === 'all') {
        vis.fill(1);
        this.rememberNodes(owner);
        continue;
      }
      vis.fill(0);
      const mark = (x: number, z: number, r: number) => {
        const r2 = r * r;
        const x0 = Math.max(0, Math.floor(x - r));
        const x1 = Math.min(size - 1, Math.floor(x + r));
        const z0 = Math.max(0, Math.floor(z - r));
        const z1 = Math.min(size - 1, Math.floor(z + r));
        for (let tz = z0; tz <= z1; tz++) {
          const dz = tz + 0.5 - z;
          for (let tx = x0; tx <= x1; tx++) {
            const dx = tx + 0.5 - x;
            if (dx * dx + dz * dz <= r2) {
              const i = tz * size + tx;
              vis[i] = 1;
              exp[i] = 1;
            }
          }
        }
      };
      // Kunskapare: allt som fienden ser syns också.
      const spies = techHas(this.techs[owner] ?? NO_TECHS, (t) => t.spies);
      const sees = (o: number): boolean => o === owner || (spies && o >= 0);
      for (const u of this.units) {
        if (!sees(u.owner) || u.hp <= 0 || u.garrisonedIn !== null) continue;
        mark(u.x, u.z, this.stats(u.owner, u.kind).sight);
      }
      for (const b of this.buildings) {
        if (!sees(b.owner)) continue;
        mark(midX(b), midZ(b), buildingSight(b.kind, this.techs[b.owner] ?? NO_TECHS) + b.size / 2);
      }
      for (const o of this.map.objects) {
        if (o.kind === 'townCenter' && sees(o.owner)) mark(midX(o), midZ(o), buildingSight('townCenter', this.techs[o.owner] ?? NO_TECHS) + o.size / 2);
      }
      this.rememberNodes(owner);
    }
    this.revision++;
    for (const m of this.memory) m.remember();
  }

  /** Så mycket som spelaren vet att det finns kvar i fyndigheten (det som togs i dimman syns först när man är där igen). */
  knownNodeAmount(owner: number, n: ResourceNode): number {
    return this.isVisible(owner, n.tx, n.tz) ? n.amount : this.seenNodeAmount[owner]?.[n.id] ?? n.amount;
  }

  /** Fyndigheter spelaren ser just nu: minnet skrivs över med hur de ser ut nu. */
  private rememberNodes(owner: number): void {
    const vis = this.visible[owner];
    const amount = this.seenNodeAmount[owner];
    const felled = this.seenNodeFelled[owner];
    if (!amount) return;
    const size = this.map.size;
    for (const n of this.nodes) {
      if (!n || !vis[n.tz * size + n.tx]) continue;
      amount[n.id] = this.nodeAmount[n.id];
      felled[n.id] = this.nodeFelled[n.id];
    }
  }

  // ---------- Uppslag ----------

  unitById(id: number): Unit | undefined {
    return this.units.find((u) => u.id === id);
  }

  buildingById(id: number): Building | undefined {
    return this.buildings.find((b) => b.id === id);
  }

  // ---------- Byggnadernas hälsa ----------

  /** Spelarens värden för en sorts byggnad (epok och uppgraderingar). */
  structureStats(owner: number, kind: BuildingKind): StructureStats {
    const age = this.age[owner] ?? 'dark';
    const key = `${owner}:${kind}:${age}`;
    let s = this.structureCache.get(key);
    if (!s) this.structureCache.set(key, (s = structureStats(kind, age, this.techs[owner] ?? NO_TECHS)));
    return s;
  }

  /** Byggnadens (eller stadshusets) hälsa just nu. Ett bygge har så mycket som är byggt. */
  structureHp(id: number): { hp: number; max: number; at: number } {
    const p = this.producerById(id);
    if (!p) return { hp: 0, max: 1, at: -99 };
    return this.hpOf({ id, kind: p.kind, owner: p.owner, progress: p.done ? 1 : this.buildingById(id)?.progress ?? 1 });
  }

  hpOf(b: { id: number; kind: BuildingKind; owner: number; progress: number }): { hp: number; max: number; at: number } {
    const max = this.structureStats(b.owner, b.kind).hp;
    const built = b.progress >= 1 ? 1 : Math.max(0.02, b.progress);
    const w = this.wounds.get(b.id);
    return { hp: Math.max(0, max * built - (w?.damage ?? 0)), max, at: w?.at ?? -99 };
  }

  /** Alla byggnader och stadshus som en ägare har (eller alla, utan ägare). */
  structures(owner?: number): Producer[] {
    const out: Producer[] = [];
    this.map.objects.forEach((o, i) => {
      if (o.kind === 'townCenter' && (owner === undefined || o.owner === owner)) out.push({ id: -(i + 1), kind: 'townCenter', owner: o.owner, tx: o.tx, tz: o.tz, size: o.size, done: true });
    });
    for (const b of this.buildings) {
      if (owner === undefined || b.owner === owner) out.push({ id: b.id, kind: b.kind, owner: b.owner, tx: b.tx, tz: b.tz, size: b.size, gateAxis: b.gateAxis, done: b.progress >= 1 });
    }
    return out;
  }

  /** Namnet på spelarens byggnad (tornen byter namn med uppgraderingarna). */
  structureName(owner: number, kind: BuildingKind): string {
    if (kind === 'tower') return TOWER_LEVELS[towerLevel(this.techs[owner] ?? NO_TECHS)].name;
    if (techHas(this.techs[owner] ?? NO_TECHS, (t) => t.fortWall)) {
      if (kind === 'stoneWall') return 'Befäst mur';
      if (kind === 'gate') return 'Befäst port';
    }
    return BUILDING_TYPES[kind].name;
  }

  /** Vad uppgraderingen kostar spelaren (kunskapare kostar per fiendevillager, som i AoE2). */
  techCost(owner: number, tech: TechId): Cost {
    if (!TECHS[tech].spies) return TECHS[tech].cost;
    let n = 0;
    for (const u of this.units) if (u.owner >= 0 && u.owner !== owner && u.kind === 'villager' && u.hp > 0) n++;
    return { gold: SPIES_GOLD_PER_VILLAGER * Math.max(1, n) };
  }

  // ---------- Produktion: uppslag ----------

  /** Alla som kan producera: stadshusen (id −(index+1)) och byggnader som tränar eller forskar. */
  producers(): Producer[] {
    const out: Producer[] = [];
    this.map.objects.forEach((o, i) => {
      if (o.kind === 'townCenter') out.push({ id: -(i + 1), kind: 'townCenter', owner: o.owner, tx: o.tx, tz: o.tz, size: o.size, done: true });
    });
    for (const b of this.buildings) {
      // Ett stadshusbygge producerar inget förrän det blivit ett stadshus (då med eget id).
      if (b.kind === 'townCenter') continue;
      if (TRAINS[b.kind] || RESEARCHES[b.kind] || b.kind === 'market') {
        out.push({ id: b.id, kind: b.kind, owner: b.owner, tx: b.tx, tz: b.tz, size: b.size, gateAxis: b.gateAxis, done: b.progress >= 1 });
      }
    }
    return out;
  }

  producerById(id: number): Producer | undefined {
    if (id < 0) {
      const o = this.map.objects[-id - 1];
      return o && o.kind === 'townCenter' ? { id, kind: 'townCenter', owner: o.owner, tx: o.tx, tz: o.tz, size: o.size, done: true } : undefined;
    }
    const b = this.buildingById(id);
    return b ? { id: b.id, kind: b.kind, owner: b.owner, tx: b.tx, tz: b.tz, size: b.size, gateAxis: b.gateAxis, done: b.progress >= 1 } : undefined;
  }

  /** Stadshuset på rutan, som producent. */
  townCenterAtTile(tx: number, tz: number): Producer | undefined {
    const i = this.map.objects.findIndex((o) => o.kind === 'townCenter' && tx >= o.tx && tx < o.tx + o.size && tz >= o.tz && tz < o.tz + o.size);
    return i >= 0 ? this.producerById(-(i + 1)) : undefined;
  }

  /** Som townCenterAtTile, men bara rutorna där huset står (under taken och på gården är det vanlig mark). */
  townCenterHouseAt(tx: number, tz: number): Producer | undefined {
    const tc = this.townCenterAtTile(tx, tz);
    return tc && inRect(solidPart(tc), tx, tz) ? tc : undefined;
  }

  /** Kö och samlingsplats (tom om inget beställts). */
  queueOf(id: number): ProducerState {
    return this.production.get(id) ?? { queue: [], progress: 0, rally: null, auto: false, autoRally: null };
  }

  /** Spelarens stadshus (som producenter). */
  townCenters(owner: number): Producer[] {
    return this.producers().filter((p) => p.kind === 'townCenter' && p.owner === owner);
  }

  /**
   * Fyndigheten som nästa villager från stadshuset skulle gå till med auto-samlingsplatsen
   * (för rally-linjen). Samma val som när villagern kommer ut.
   */
  autoRallyTarget(producerId: number): { x: number; z: number } | undefined {
    const p = this.producerById(producerId);
    const st = this.production.get(producerId);
    if (!p || !st || !st.autoRally || st.rally) return undefined;
    const cx = midX(p);
    const cz = midZ(p);
    const t = this.pickAutoRally({ owner: p.owner, x: cx, z: cz + p.size / 2 + 0.6 }, st.autoRally, cx, cz);
    if (!t) return undefined;
    if (t.hunt) return { x: t.hunt.x, z: t.hunt.z };
    return t.farm ? { x: t.farm.tx + t.farm.size / 2, z: t.farm.tz + t.farm.size / 2 } : { x: t.node!.tx + 0.5, z: t.node!.tz + 0.5 };
  }

  /** Befolkning: alla levande egna enheter (också de i skydd). */
  popUsed(owner: number): number {
    let n = 0;
    for (const u of this.units) if (u.owner === owner && u.kind !== 'dummy' && !isAnimal(u.kind)) n++;
    return n;
  }

  popCap(owner: number): number {
    if (this.cheat(owner, 'resources')) return POP_MAX;
    let cap = 0;
    const perTc = this.popTuning.townCenter + (this.mode === 'sandbox' ? SANDBOX_POP_BONUS : 0);
    for (const o of this.map.objects) if (o.kind === 'townCenter' && o.owner === owner) cap += perTc;
    for (const b of this.buildings) {
      if (b.owner !== owner || b.progress < 1) continue;
      if (b.kind === 'house') cap += this.popTuning.house;
      else if (b.kind === 'castle') cap += this.popTuning.castle;
    }
    return Math.min(POP_MAX, cap);
  }

  // ---------- Epoker och lås ----------

  /** Gäller testlägets fusk för spelaren (bara spelare 0)? */
  cheat(owner: number, what: 'resources' | 'instant' | 'build' | 'noReqs'): boolean {
    return owner === 0 && !!this.cheats?.[what];
  }

  /** Har spelaren nått epoken? */
  hasAge(owner: number, age: Age | undefined): boolean {
    return !age || ageIndex(this.age[owner]) >= ageIndex(age);
  }

  /** Nästa epok (undefined i sista). */
  nextAge(owner: number): Age | undefined {
    return AGES[ageIndex(this.age[owner]) + 1];
  }

  /** Byggnader som räknas för att avancera från spelarens epok: { have, need }. */
  ageUpBuildings(owner: number): { have: number; need: number } {
    const kinds = AGE_UP_BUILDINGS[this.age[owner]];
    let have = 0;
    for (const b of this.buildings) if (b.owner === owner && b.progress >= 1 && kinds.includes(b.kind)) have += AGE_UP_WEIGHT[b.kind] ?? 1;
    return { have, need: AGE_UP_BUILDINGS_NEEDED };
  }

  /** Varför byggnaden inte går att bygga (epok, byggnad som krävs), eller null. */
  buildingLock(owner: number, kind: BuildingKind): string | null {
    const d = BUILDING_TYPES[kind];
    // Den som har förlorat sitt enda stadshus får bygga ett nytt, även före borgtiden (som i AoE2).
    if (kind === 'townCenter' && this.structures(owner).every((s) => s.kind !== 'townCenter')) return null;
    if (!this.hasAge(owner, d.age)) return `Kräver ${AGE_INFO[d.age!].name.toLowerCase()}`;
    if (!this.hasRequirement(owner, kind)) return `Kräver ${BUILDING_TYPES[d.requires!].name.toLowerCase()} först`;
    if (d.requiresTech && !this.techs[owner].has(d.requiresTech) && !this.cheat(owner, 'noReqs')) return `Kräver uppgraderingen ${TECHS[d.requiresTech].name.toLowerCase()} (akademin)`;
    return null;
  }

  /** Varför enheten inte går att träna (epok), eller null. */
  unitLock(owner: number, kind: UnitKind): string | null {
    const a = UNIT_TYPES[kind].age;
    return this.hasAge(owner, a) ? null : `Kräver ${AGE_INFO[a].name.toLowerCase()}`;
  }

  /** Varför uppgraderingen inte går att forska (epok, annan uppgradering, byggnader för nästa epok), eller null. */
  techLock(owner: number, tech: TechId): string | null {
    const t = TECHS[tech];
    if (t.advance) {
      const prev = AGES[ageIndex(t.advance) - 1];
      if (this.age[owner] !== prev) return this.hasAge(owner, t.advance) ? 'Redan där' : `Kräver ${AGE_INFO[prev].name.toLowerCase()}`;
      const { have, need } = this.ageUpBuildings(owner);
      if (this.cheat(owner, 'noReqs')) return null;
      if (AGE_UP_BUILDINGS[prev].length === 0) return `Kräver ${need} byggnader från ${AGE_INFO[prev].name.toLowerCase()} (kommer senare)`;
      if (have < need) return `Kräver ${need} byggnader från ${AGE_INFO[prev].name.toLowerCase()} (${have}/${need})`;
      return null;
    }
    if (!this.hasAge(owner, t.age)) return `Kräver ${AGE_INFO[t.age!].name.toLowerCase()}`;
    if (t.requiresTech && !this.techs[owner].has(t.requiresTech)) return `Kräver ${TECHS[t.requiresTech].name.toLowerCase()}`;
    return null;
  }

  /** Forskas epokuppgraderingen just nu? Ger { tech, progress 0..1 }. */
  ageResearch(owner: number): { tech: TechId; progress: number } | undefined {
    for (const [id, st] of this.production) {
      const q = st.queue[0];
      if (!q?.tech || !TECHS[q.tech].advance) continue;
      const p = this.producerById(id);
      if (p && p.owner === owner) return { tech: q.tech, progress: Math.min(1, st.progress / TECHS[q.tech].time) };
    }
    return undefined;
  }

  /** Villagerns last med skottkärra/handkärra. */
  carryCap(owner: number): number {
    let f = 1;
    for (const id of this.techs[owner]) f += TECHS[id].carry ?? 0;
    return CARRY_CAPACITY * f;
  }

  /** Insamlingstakt för resursen med uppgraderingarna (multiplikator). */
  gatherMult(owner: number, res: ResourceKind): number {
    let f = 1;
    for (const id of this.techs[owner]) f += TECHS[id].gather?.[res] ?? 0;
    return f;
  }

  /** Träningstakt för enheter i byggnaden (värnplikt), multiplikator. */
  trainMult(owner: number, kind: ProducerKind): number {
    let f = 1;
    if (CONSCRIPTION_BUILDINGS.has(kind)) for (const id of this.techs[owner] ?? []) f += TECHS[id].trainRate ?? 0;
    return f;
  }

  /** Mat i en ny eller omsådd åker. */
  farmFood(owner: number): number {
    let f = FARM_FOOD;
    for (const id of this.techs[owner]) f += TECHS[id].farmFood ?? 0;
    return f;
  }

  /** Inte redan klar och inte redan i någon kö. */
  canResearch(owner: number, tech: TechId): boolean {
    if (this.techs[owner].has(tech)) return false;
    for (const [id, st] of this.production) {
      const p = this.producerById(id);
      if (p && p.owner === owner && st.queue.some((q) => q.tech === tech)) return false;
    }
    return true;
  }

  /** Typen spelaren tränar i stället för `kind` (linjeuppgraderingarna), t.ex. svärdsman → långsvärdsman. */
  trainKind(owner: number, kind: UnitKind): UnitKind {
    return upgradedKind(kind, this.techs[owner] ?? new Set());
  }

  /** Spelarens värden för en enhetstyp, med uppgraderingarna. */
  stats(owner: number, kind: UnitKind): UnitStats {
    const key = `${owner}:${kind}`;
    let s = this.statsCache.get(key);
    if (!s) {
      s = unitStats(kind, this.techs[owner] ?? new Set());
      this.statsCache.set(key, s);
    }
    return s;
  }

  /** Alla skydd: stadshusen och färdiga byggnader med skyddsplatser. */
  shelters(): Shelter[] {
    const out: Shelter[] = [];
    this.map.objects.forEach((o, i) => {
      if (o.kind === 'townCenter') {
        out.push({ id: -(i + 1), kind: 'townCenter', owner: o.owner, tx: o.tx, tz: o.tz, size: o.size, capacity: TOWN_CENTER_GARRISON });
      }
    });
    for (const b of this.buildings) {
      const cap = BUILDING_TYPES[b.kind].garrison ?? 0;
      if (cap > 0 && b.progress >= 1) out.push({ id: b.id, kind: b.kind, owner: b.owner, tx: b.tx, tz: b.tz, size: b.size, capacity: cap });
    }
    return out;
  }

  shelterById(id: number): Shelter | undefined {
    return this.shelters().find((s) => s.id === id);
  }

  /** Enheter som sitter i skyddet. */
  garrisoned(shelterId: number): Unit[] {
    return this.units.filter((u) => u.garrisonedIn === shelterId);
  }

  /** Har någon enhet inne i skyddet ett sparat arbete att återgå till? */
  shelterHasWork(shelterId: number): boolean {
    return this.units.some((u) => u.garrisonedIn === shelterId && u.savedWork !== null);
  }

  /** Fyndighet som finns kvar på rutan. */
  nodeAt(tx: number, tz: number): ResourceNode | undefined {
    if (tx < 0 || tz < 0 || tx >= this.map.size || tz >= this.map.size) return undefined;
    const id = this.nodeAtTile[tz * this.map.size + tx];
    const n = id >= 0 ? this.nodes[id] : null;
    return n && n.amount > 0 ? n : undefined;
  }

  buildingAtTile(tx: number, tz: number): Building | undefined {
    return this.buildings.find((b) => covers(b, tx, tz));
  }

  canPlace(kind: BuildingKind, tx: number, tz: number, owner = 0, gateAxis?: GateAxis): boolean {
    if (this.buildingLock(owner, kind)) return false;
    return this.fits(kind, tx, tz, owner, gateAxis);
  }

  /** Ledigt på marken (utan att bry sig om lås). */
  fits(kind: BuildingKind, tx: number, tz: number, owner = 0, gateAxis: GateAxis = 'x'): boolean {
    if (BUILDING_TYPES[kind].gate) return gateTiles(tx, tz, gateAxis).every((t) => this.gateTileFree(t.x, t.z, owner));
    return this.fitsRect(tx, tz, BUILDING_TYPES[kind].size, owner);
  }

  /**
   * Får byggnaden plats så vitt spelaren vet? Som canPlace, men det som står gömt i dimman avslöjas inte, och det man
   * minns (en byggnad som är riven, ett träd som är hugget) är i vägen tills man har sett att det är borta.
   */
  seemsPlaceable(kind: BuildingKind, tx: number, tz: number, owner: number, gateAxis: GateAxis = 'x'): boolean {
    if (this.fits(kind, tx, tz, owner, gateAxis)) return this.nothingRemembered(kind, tx, tz, owner, gateAxis);
    const known = this.memory[owner];
    // Bara fiendens byggnader som spelaren inte vet om får räknas bort. Allt annat är ett riktigt nej.
    const hidden = this.structures().filter((s) => s.owner !== owner && !known.structure(s.id));
    if (!hidden.length) return false;
    return tilesOf({ tx, tz, size: BUILDING_TYPES[kind].size, gateAxis: BUILDING_TYPES[kind].gate ? gateAxis : undefined }).every((t) =>
      (BUILDING_TYPES[kind].gate ? this.gateTileFree(t.x, t.z, owner) : this.fitsRect(t.x, t.z, 1, owner)) ||
      (this.isExplored(owner, t.x, t.z) && hidden.some((s) => covers(s, t.x, t.z)))) && this.nothingRemembered(kind, tx, tz, owner, gateAxis);
  }

  private nothingRemembered(kind: BuildingKind, tx: number, tz: number, owner: number, gateAxis: GateAxis): boolean {
    const known = this.memory[owner].structures().filter((s) => !s.inSight);
    return tilesOf({ tx, tz, size: BUILDING_TYPES[kind].size, gateAxis: BUILDING_TYPES[kind].gate ? gateAxis : undefined }).every((t) => {
      const id = this.nodeAtTile[t.z * this.map.size + t.x];
      const n = id >= 0 ? this.nodes[id] : null;
      // Fyndigheten finns inte kvar, men det har spelaren inte sett.
      if (n && n.amount <= 0 && this.knownNodeAmount(owner, n) > 0) return false;
      return !known.some((s) => covers(s, t.x, t.z));
    });
  }

  private fitsRect(tx: number, tz: number, s: number, owner: number): boolean {
    // Bara på mark som spelaren har utforskat (som i AoE2).
    for (let z = tz; z < tz + s; z++) for (let x = tx; x < tx + s; x++) if (!this.isExplored(owner, x, z)) return false;
    // Åkrar blockerar inte rutnätet, så byggnader kollas också för sig.
    for (let z = tz; z < tz + s; z++) for (let x = tx; x < tx + s; x++) if (isBlocked(this.grid, x, z) || this.buildingAtTile(x, z)) return false;
    // Under stadshusets tak och på gården går det att gå men inte att bygga.
    if (this.map.objects.some((o) => o.kind === 'townCenter' && tx < o.tx + o.size && tx + s > o.tx && tz < o.tz + o.size && tz + s > o.tz)) return false;
    // Fällda träd går att bygga över bara om de stod för sig själva (inte i en skogsdunge).
    for (let z = tz; z < tz + s; z++) for (let x = tx; x < tx + s; x++) if (this.forestStump(this.nodeAt(x, z))) return false;
    return true;
  }

  /** Egen murbit (palissad eller stenmur, färdig eller inte) på rutan. */
  ownWallAt(tx: number, tz: number, owner = 0): Building | undefined {
    const b = this.buildingAtTile(tx, tz);
    return b && b.owner === owner && BUILDING_TYPES[b.kind].wall ? b : undefined;
  }

  /**
   * Var en port som ska täcka rutan hamnar (se bestGate): den vänds längs muren den sitter i och glider längs den så att
   * den får plats. axis låser riktningen. fits = får den stå där? (Annars porten rakt på rutan, som ett rött spöke.)
   */
  gateSpot(tx: number, tz: number, owner = 0, axis: GateAxis | null = null): { tx: number; tz: number; axis: GateAxis } {
    const isWall = (x: number, z: number) => {
      const b = this.buildingAtTile(x, z);
      return !!b && b.owner === owner && !!(BUILDING_TYPES[b.kind].wall || BUILDING_TYPES[b.kind].gate);
    };
    return bestGate(tx, tz, isWall, (tiles) => tiles.every((t) => this.gateTileFree(t.x, t.z, owner)), axis) ??
      { tx, tz, axis: axis ?? bestGate(tx, tz, isWall, () => true)!.axis };
  }

  /** Får en del av en port stå på rutan: en egen murbit (den ersätts, som i AoE2) eller fri mark. */
  private gateTileFree(x: number, z: number, owner: number): boolean {
    return this.isExplored(owner, x, z) && (!!this.ownWallAt(x, z, owner) || this.fitsRect(x, z, 1, owner));
  }

  /** Rutnätet som ägarens enheter går efter: egna öppna portar går att passera. */
  gridOf(owner: number): Grid {
    if (owner < 0) return this.grid;
    let g = this.ownerGrids[owner];
    if (!g) g = this.ownerGrids[owner] = { size: this.grid.size, blocked: this.grid.blocked, owner };
    return g;
  }

  /**
   * Portarnas öppningar i rutnätet: färdig och olåst = öppen för ägaren (GATE_OPEN + ägare), annars
   * blockerad. Stolparna i ändarna är alltid blockerade. Låses en port där någon står flyttas den ut.
   */
  private updateGates(): void {
    this.gateOpenings.clear();
    for (const b of this.buildings) {
      if (!b.gateAxis) continue;
      const want = b.progress >= 1 && !b.locked ? GATE_OPEN + b.owner : 1;
      let changed = false;
      for (const t of gateOpening(b.tx, b.tz, b.gateAxis)) {
        const i = t.z * this.grid.size + t.x;
        this.gateOpenings.add(i);
        if (this.grid.blocked[i] === want) continue;
        this.grid.blocked[i] = want;
        changed = true;
      }
      if (changed && want === 1) this.pushOutOf(b);
    }
  }

  /** Finns byggnaden som krävs (t.ex. kvarn för åker), färdig? Den som har haft en behåller tillgången även om den rivs (som i AoE2). */
  hasRequirement(owner: number, kind: BuildingKind): boolean {
    const req = BUILDING_TYPES[kind].requires;
    if (this.cheat(owner, 'noReqs')) return true;
    return !req || this.known[owner]?.has(req) || this.buildings.some((b) => b.owner === owner && b.kind === req && b.progress >= 1);
  }

  /** Villagern som odlar åkern (eller är på väg dit / bygger den för att sedan odla), om någon. */
  farmerOf(b: Building, except?: Unit): Unit | undefined {
    const isThis = (o: Order | null | undefined) => !!o && o.type === 'farm' && o.buildingId === b.id;
    return this.units.find((u) => u !== except && u.hp > 0 && u.garrisonedIn === null && (isThis(u.order) || isThis(u.queue[0])));
  }

  // ---------- Kommandon ----------

  issue(cmd: Command): void {
    this.revision++;
    const units = cmd.unitIds
      .map((id) => this.unitById(id))
      .filter((u): u is Unit => !!u && UNIT_TYPES[u.kind].speed > 0 && u.garrisonedIn === null && u.owner !== GAIA && !u.carcass && u.hp > 0);
    const unitless =
      cmd.type === 'place' || cmd.type === 'placeWall' || cmd.type === 'cancelBuilding' || cmd.type === 'ungarrison' || cmd.type === 'deleteBuilding' || cmd.type === 'lockGate' ||
      (cmd.type === 'backToWork' && cmd.shelterId !== undefined) ||
      cmd.type === 'train' || cmd.type === 'research' || cmd.type === 'cancelQueue' || cmd.type === 'setRally' || cmd.type === 'trade' ||
      cmd.type === 'setAuto' || cmd.type === 'setAutoRally' || cmd.type === 'aim';
    if (units.length === 0 && !unitless) return;
    // En vanlig order stänger av autospaningen (som i AoE2).
    if (cmd.type !== 'autoScout') for (const u of units) {
      u.autoScout = false;
      u.scoutTarget = null;
    }

    switch (cmd.type) {
      case 'autoScout':
        for (const u of units) {
          u.autoScout = cmd.on;
          u.scoutTarget = null;
          if (cmd.on) {
            u.queue = [];
            u.resume = null;
          } else if (u.order.type === 'move') {
            u.order = { type: 'idle' };
            u.path = [];
          }
        }
        break;
      case 'move': {
        const slots = formationSlots(units.length);
        const remaining = [...units];
        for (const [ox, oz] of slots) {
          const tx = cmd.x + ox;
          const tz = cmd.z + oz;
          let bi = 0;
          let bd = Infinity;
          remaining.forEach((u, i) => {
            // I kö räknas avståndet från där enheten kommer att stå (sista målet i kön).
            const at = cmd.queue ? plannedEnd(u) : u;
            const d = (at.x - tx) ** 2 + (at.z - tz) ** 2;
            if (d < bd) {
              bd = d;
              bi = i;
            }
          });
          const u = remaining.splice(bi, 1)[0];
          this.setOrder(u, { type: 'move', x: tx, z: tz, attackMove: cmd.attackMove }, !!cmd.queue);
        }
        break;
      }
      case 'relic': {
        const r = this.relics[cmd.relicId];
        if (!r || r.monastery !== null) return;
        for (const u of units) {
          if (u.kind !== 'monk') continue;
          // Bär munken redan en annan relik ställer den först in den (bara en i taget).
          if (this.carriedBy(u)) continue;
          this.setOrder(u, { type: 'relic', relicId: r.id, phase: 'go', monasteryId: null }, !!cmd.queue);
        }
        break;
      }
      case 'deliverRelic': {
        const b = this.buildingById(cmd.buildingId);
        if (!b || b.kind !== 'monastery') return;
        for (const u of units) {
          const r = this.carriedBy(u);
          if (r && b.owner === u.owner) this.setOrder(u, { type: 'relic', relicId: r.id, phase: 'carry', monasteryId: b.id }, false);
        }
        break;
      }
      case 'convert':
        for (const u of units) {
          if (u.kind !== 'monk' || this.carriedBy(u) || this.convertLock(u.owner, cmd.targetId) !== null) continue;
          // Byter munken mål mitt i bönerna följer de med (som i AoE2), men inte från en byggnad till en enhet.
          const prev = u.order.type === 'convert' && !cmd.queue && (u.order.targetId === cmd.targetId || !!this.unitById(u.order.targetId)) ? u.order : null;
          this.setOrder(u, { type: 'convert', targetId: cmd.targetId, prayed: prev?.prayed ?? 0, prayers: prev?.prayers ?? 0 }, !!cmd.queue);
        }
        break;
      case 'heal':
        for (const u of units) {
          const t = this.unitById(cmd.targetId);
          if (u.kind !== 'monk' || !t || this.carriedBy(u) || !this.canHeal(u, t)) continue;
          this.setOrder(u, { type: 'heal', targetId: t.id, auto: false }, !!cmd.queue);
        }
        break;
      case 'attack':
        if (!this.unitById(cmd.targetId)) {
          // En byggnad: riv den.
          const s = this.producerById(cmd.targetId);
          if (!s || !this.structureTuning.enabled) return;
          for (const u of units) if (canRaze(u.kind) && s.owner !== u.owner) this.setOrder(u, { type: 'raze', buildingId: s.id, auto: false }, !!cmd.queue);
          break;
        }
        for (const u of units) {
          if (isAnimal(u.kind)) continue; // får slåss inte
          if (UNIT_TYPES[u.kind].damage <= 0) continue; // munken slåss inte
          const t = this.unitById(cmd.targetId)!;
          if (!this.canStrike(u, t)) {
            // Murbräckan kan inte slå vanliga enheter: den följer med gruppen dit.
            this.setOrder(u, { type: 'move', x: t.x, z: t.z, attackMove: true }, !!cmd.queue);
            continue;
          }
          this.setOrder(u, { type: 'attack', targetId: cmd.targetId, auto: false }, !!cmd.queue);
        }
        break;
      case 'hunt': {
        // Villagers jagar/slaktar; soldater anfaller levande djur (kadavret blir kvar åt villagers).
        for (const u of units) {
          // Ett djur i dimman: det laget minns gäller, även om det har ätits upp sedan dess (det ser de när de kommer fram).
          const lost = this.memory[u.owner]?.lostAnimal(cmd.targetId);
          const t = lost ?? this.unitById(cmd.targetId);
          if (!t || !isAnimal(t.kind) || (t.carcass && t.food <= 0)) continue;
          if (u.kind === 'villager') this.setOrder(u, { type: 'hunt', targetId: t.id, phase: 'go' }, !!cmd.queue);
          else if (!isAnimal(u.kind) && !t.carcass && this.canStrike(u, t)) {
            if (lost) this.setOrder(u, { type: 'move', x: lost.x, z: lost.z, attackMove: false }, !!cmd.queue);
            this.setOrder(u, { type: 'attack', targetId: t.id, auto: false }, !!lost || !!cmd.queue);
          }
        }
        break;
      }
      case 'board': {
        const ram = this.unitById(cmd.ramId);
        if (!ram) return;
        const room = this.ramRoom(ram, units);
        const near = units.filter((u) => this.canBoard(u, ram)).sort((a, b) => dist(a, ram) - dist(b, ram) || a.id - b.id);
        for (const u of near.slice(0, room)) this.setOrder(u, { type: 'board', ramId: ram.id }, !!cmd.queue);
        break;
      }
      case 'unload':
        for (const u of units) this.unload(u);
        break;
      case 'mend': {
        const t = this.unitById(cmd.targetId);
        if (!t) return;
        for (const u of units) if (u.kind === 'villager' && this.canMend(u.owner, t)) this.setOrder(u, { type: 'mend', targetId: t.id }, !!cmd.queue);
        break;
      }
      case 'dropOff':
        for (const u of units) {
          if (u.dropFirst || u.order.type === 'shelter' || !this.canDropOff(u)) continue;
          u.dropFirst = true;
          u.path = [];
        }
        break;
      case 'stop':
      case 'deploy':
        for (const u of units) {
          if (cmd.type === 'deploy') {
            if (!UNIT_TYPES[u.kind].deploys) continue;
            u.raised = cmd.up;
          }
          u.dropFirst = false;
          u.queue = [];
          u.resume = null;
          u.savedWork = null;
          u.order = { type: 'idle' };
          u.path = [];
        }
        break;
      case 'place': {
        if (BUILDING_TYPES[cmd.kind].wall) return; // murar läggs ut med placeWall
        const b = this.placeBuilding(cmd.kind, cmd.tx, cmd.tz, cmd.owner ?? 0, cmd.gateAxis);
        if (!b) return;
        for (const u of units) {
          if (u.kind === 'villager') this.setOrder(u, { type: 'build', buildingId: b.id }, cmd.queue);
        }
        break;
      }
      case 'placeWall': {
        // En rad murrutor. Rutor där muren inte får stå hoppas över (som i AoE2), och bara så många
        // som spelaren har råd med läggs ut. Villagers bygger dem i ordning.
        if (!BUILDING_TYPES[cmd.kind].wall) return;
        let first = true;
        for (const t of cmd.tiles.slice(0, WALL_MAX_TILES)) {
          const b = this.placeBuilding(cmd.kind, t.tx, t.tz, cmd.owner ?? 0);
          if (!b) continue;
          for (const u of units) {
            if (u.kind === 'villager') this.setOrder(u, { type: 'build', buildingId: b.id }, first ? cmd.queue : true);
          }
          first = false;
        }
        break;
      }
      case 'build':
        for (const u of units) {
          if (u.kind === 'villager') this.setOrder(u, { type: 'build', buildingId: cmd.buildingId }, cmd.queue);
        }
        break;
      case 'farm': {
        // En bonde per åker (som i AoE2): den närmaste tar åkern, resten tar lediga åkrar i närheten.
        const b = this.buildingById(cmd.buildingId);
        if (!b || b.kind !== 'farm') return;
        const vill = units.filter((u) => u.kind === 'villager' && u.owner === b.owner);
        vill.sort((a, c) => distToRect(a, b) - distToRect(c, b) || a.id - c.id);
        if (cmd.queue) {
          // I kö: alla får åkern sist i sin kö (de som inte får plats tar en ledig åker när de kommer fram).
          for (const u of vill) this.setOrder(u, { type: 'farm', buildingId: b.id, phase: 'go' }, true);
          break;
        }
        const taken = this.farmerOf(b);
        vill.forEach((u, i) => {
          if (i === 0 && (!taken || vill.includes(taken))) {
            this.setOrder(u, { type: 'farm', buildingId: b.id, phase: 'go' }, false);
            return;
          }
          const other = this.freeFarm(u.owner, midX(b), midZ(b), RETASK_RADIUS, u);
          if (other) this.setOrder(u, { type: 'farm', buildingId: other.id, phase: 'go' }, false);
          else if (b.progress < 1) this.setOrder(u, { type: 'build', buildingId: b.id }, false);
        });
        break;
      }
      case 'cancelBuilding':
        this.cancelBuilding(cmd.buildingId);
        break;
      case 'seekShelter':
        for (const u of units) {
          const sh = this.nearestShelterWithRoom(u);
          if (!sh) continue;
          // Spara senaste arbetet så att "Tillbaka till arbete" kan återuppta det (skriv inte över om den redan söker skydd).
          if (u.order.type !== 'shelter') u.savedWork = this.snapshotWork(u);
          this.setOrder(u, { type: 'shelter', shelterId: sh.id }, false, true);
        }
        break;
      case 'garrison': {
        const sh = this.shelterById(cmd.shelterId);
        if (!sh) return;
        // De närmaste får platserna om inte alla ryms.
        const near = units.filter((u) => this.canEnter(u, sh)).sort((a, b) => distToRect(a, sh) - distToRect(b, sh) || a.id - b.id);
        for (const u of near.slice(0, this.shelterRoom(sh, units))) {
          if (!cmd.queue && u.order.type !== 'shelter') u.savedWork = this.snapshotWork(u);
          this.setOrder(u, { type: 'shelter', shelterId: sh.id }, !!cmd.queue, true);
        }
        break;
      }
      case 'ungarrison':
        this.ungarrison(cmd.shelterId);
        break;
      case 'aim':
        for (const id of cmd.shelterIds) {
          if (this.shelterById(id)?.owner !== cmd.owner) continue;
          const t = cmd.targetId === null ? undefined : this.unitById(cmd.targetId);
          if (!t) this.aims.delete(id);
          else if (t.owner !== cmd.owner && this.hittable(t) && this.canShoot(id)) this.aims.set(id, { targetId: t.id, at: this.time });
        }
        break;
      case 'backToWork':
        if (cmd.shelterId !== undefined) {
          this.releaseFromShelter(cmd.shelterId, true);
        } else {
          for (const u of units) {
            if (u.order.type === 'shelter' || u.savedWork !== null) this.resumeSavedWork(u);
          }
        }
        break;
      case 'setStance':
        for (const u of units) if (UNIT_TYPES[u.kind].aggro > 0) u.stance = cmd.stance;
        break;
      case 'deleteBuilding':
        this.deleteBuilding(cmd.buildingId);
        break;
      case 'lockGate': {
        const b = this.buildingById(cmd.buildingId);
        if (b && BUILDING_TYPES[b.kind].gate) b.locked = cmd.locked;
        this.updateGates();
        break;
      }
      case 'train': {
        const p = this.producerById(cmd.producerId);
        // Kön håller grundtypen i linjen; den uppgraderade typen tränas när enheten kommer ut.
        const base = baseKind(cmd.unit);
        if (!p || p.owner !== cmd.owner || !p.done || !(TRAINS[p.kind] ?? []).includes(base)) return;
        if (this.unitLock(p.owner, base)) return;
        this.enqueue(p, { unit: base }, UNIT_TYPES[base].cost);
        break;
      }
      case 'research': {
        const p = this.producerById(cmd.producerId);
        if (!p || p.owner !== cmd.owner || !p.done || !(RESEARCHES[p.kind] ?? []).includes(cmd.tech)) return;
        if (!this.canResearch(cmd.owner, cmd.tech) || this.techLock(cmd.owner, cmd.tech)) return;
        this.enqueue(p, { tech: cmd.tech }, this.techCost(cmd.owner, cmd.tech));
        break;
      }
      case 'cancelQueue': {
        const p = this.producerById(cmd.producerId);
        const st = this.production.get(cmd.producerId);
        if (!p || p.owner !== cmd.owner || !st || cmd.index < 0 || cmd.index >= st.queue.length) return;
        const [item] = st.queue.splice(cmd.index, 1);
        this.refund(p.owner, item.paid ?? itemCost(item));
        if (cmd.index === 0) st.progress = 0;
        break;
      }
      case 'setRally': {
        const p = this.producerById(cmd.producerId);
        if (!p || p.owner !== cmd.owner) return;
        const st = this.stateOf(p.id);
        st.rally = { x: cmd.x, z: cmd.z, nodeId: cmd.nodeId, huntId: cmd.huntId ?? null, farmId: cmd.farmId ?? null };
        st.autoRally = null;
        break;
      }
      case 'setAuto': {
        const p = this.producerById(cmd.producerId);
        if (!p || p.owner !== cmd.owner || p.kind !== 'townCenter') return;
        this.stateOf(p.id).auto = cmd.on;
        break;
      }
      case 'setAutoRally': {
        const p = this.producerById(cmd.producerId);
        if (!p || p.owner !== cmd.owner || p.kind !== 'townCenter') return;
        const st = this.stateOf(p.id);
        st.autoRally = cmd.resource;
        // Ett resursval tar bort den manuella samlingsplatsen (och "ingen" tar bort båda).
        st.rally = null;
        break;
      }
      case 'trade':
        this.trade(cmd.owner, cmd.resource, cmd.action);
        break;
      case 'gather': {
        const n = this.nodes[cmd.nodeId];
        if (!n || this.knownNodeAmount(units[0]?.owner ?? 0, n) <= 0) return;
        // De närmaste tar den tryckta fyndigheten (högst GATHER_ORDER_PER_NODE), resten sprids ut
        // på bästa fyndigheterna runt omkring (nära avlämningen, inte trängsel).
        const vills = units.filter((u) => u.kind === 'villager');
        if (cmd.queue) {
          for (const u of vills) this.setOrder(u, { type: 'gather', nodeId: n.id, phase: 'go' }, true);
          break;
        }
        const cx = n.tx + 0.5;
        const cz = n.tz + 0.5;
        vills.sort((a, b) => dist(a, { x: cx, z: cz }) - dist(b, { x: cx, z: cz }) || a.id - b.id);
        for (const u of vills) u.order = { type: 'idle' }; // räknas inte som trängsel på sina gamla fyndigheter
        let onTapped = 0;
        for (const u of vills) {
          let target: ResourceNode | undefined;
          // Är det fullt vid fyndigheten eller går den inte att nå (t.ex. ett träd mitt i skogen) tas en nåbar av samma sort.
          if (this.nodeRoom(n) > 0 && onTapped < GATHER_ORDER_PER_NODE) {
            target = n;
            onTapped++;
          } else {
            target = this.likeNode(u, n, -1);
          }
          if (target) this.setOrder(u, { type: 'gather', nodeId: target.id, phase: 'go' }, false);
        }
        break;
      }
    }
  }

  // ---------- Tick ----------

  tick(dt = TICK_SECONDS): void {
    this.revision++;
    for (const ai of this.ais) ai?.update(this);
    this.time += dt;
    if (this.cheat(0, 'resources')) for (const k of RESOURCE_KINDS) this.stock[0][k] = Math.max(this.stock[0][k], TEST_STOCK);
    this.ticks++;
    for (const u of this.units) {
      u.px = u.x;
      u.pz = u.z;
      u.cooldown = Math.max(0, u.cooldown - dt);
      u.isBuilding = false;
      if (u.faith < 1) u.faith = Math.min(1, u.faith + dt / this.faithSeconds(u.owner));
      if (u.garrisonedIn !== null) this.healInShelter(u, dt);
    }
    this.landSwings();
    for (const b of this.buildings) if (b.clearing) this.clearSite(b);
    for (const u of this.units) if (u.garrisonedIn === null && !u.carcass) this.updateUnit(u, dt);
    this.updateAnimals(dt);
    this.separate();
    this.moveRiders();
    this.updateTownCenterArrows(dt);
    this.updateProjectiles(dt);
    this.updateProduction(dt);
    if (this.ticks % AUTO_SCOUT_TICKS === 0) this.updateAutoScout();

    // Döda: djur blir kadaver med mat (som i AoE2), övriga försvinner. Tomma kadaver försvinner.
    let removed = false;
    for (const u of this.units) {
      if (u.hp > 0 || u.carcass) continue;
      if (isAnimal(u.kind)) {
        u.carcass = true;
        u.hp = 0;
        u.food = UNIT_TYPES[u.kind].food ?? 0;
        u.order = { type: 'idle' };
        u.queue = [];
        u.path = [];
        u.fleeFrom = null;
        continue;
      }
      removed = true;
      // En munk som dör tappar reliken där den står (som i AoE2).
      const carried = this.carriedBy(u);
      if (carried) this.dropRelic(carried, u.x, u.z, u.owner);
      // Krossas en murbräcka kliver alla ut oskadda (som i AoE2).
      this.unload(u);
      if (u.kind === 'dummy') this.respawns.push({ at: this.time + DUMMY_RESPAWN_SECONDS, x: u.x, z: u.z, owner: u.owner });
    }
    for (const u of this.units) {
      if (!u.carcass) continue;
      u.food -= this.animalTuning.carcassDecay * dt;
      if (u.food <= 0) removed = true;
    }
    if (removed) this.units = this.units.filter((u) => (u.carcass ? u.food > 0 : u.hp > 0));
    this.updateRelics(dt);
    this.updateStructures();
    this.promoteTownCenters();
    this.updateGates();
    if (this.ticks % VISIBILITY_TICKS === 0) this.updateVisibility();
    for (let i = this.respawns.length - 1; i >= 0; i--) {
      const r = this.respawns[i];
      if (this.time >= r.at) {
        this.spawnUnit('dummy', r.owner, r.x, r.z);
        this.respawns.splice(i, 1);
      }
    }
    this.revision++;
  }

  // ---------- Internt ----------

  /** Stridslabbet: byggnaderna (färdiga, gratis), smedjans uppgraderingar och lagens formationer. */
  private spawnBattle(setup: BattleSetup): void {
    // Portarna sist, så att de vänds längs muren de sitter i.
    const order = [...setup.buildings].sort((a, b) => +!!BUILDING_TYPES[a.kind].gate - +!!BUILDING_TYPES[b.kind].gate);
    for (const s of order) {
      const def = BUILDING_TYPES[s.kind];
      const gate = def.gate ? (s.gateAxis ? { tx: s.tx, tz: s.tz, axis: s.gateAxis } : this.gateSpot(s.tx, s.tz, s.owner)) : null;
      const { tx, tz } = gate ?? s;
      if (!this.fits(s.kind, tx, tz, s.owner, gate?.axis)) continue;
      if (gate) for (const t of gateTiles(tx, tz, gate.axis)) {
        const wall = this.ownWallAt(t.x, t.z, s.owner);
        if (wall) this.buildings = this.buildings.filter((o) => o !== wall);
      }
      const b: Building = {
        id: this.nextId++, kind: s.kind, owner: s.owner, tx, tz, size: def.size, progress: 1,
        ...(gate ? { gateAxis: gate.axis } : {}),
      };
      this.buildings.push(b);
      this.blockFootprint(b);
    }
    setup.teams.forEach((team, owner) => {
      for (let i = 0; i < team.smith; i++) for (const t of SMITH_TIERS[i]) this.techs[owner].add(t);
    });
    this.statsCache.clear();
    this.structureCache.clear();
    for (const owner of [0, 1]) {
      for (const p of formation(setup, owner)) {
        const tx = Math.floor(p.x);
        const tz = Math.floor(p.z);
        if (tx < 0 || tz < 0 || tx >= this.map.size || tz >= this.map.size) continue;
        if (isBlocked(this.grid, tx, tz)) this.spawnNear(p.kind, owner, p.x, p.z);
        else this.spawnUnit(p.kind, owner, p.x, p.z);
      }
    }
  }

  private spawnStartUnits(): void {
    if (this.battle) {
      this.spawnBattle(this.battle);
      return;
    }
    const size = this.map.size;
    const p = this.map.playerStarts[0];
    // Riktning från basen mot kartans mitt.
    let dx = size / 2 - p.tx;
    let dz = size / 2 - p.tz;
    const len = Math.hypot(dx, dz);
    dx /= len;
    dz /= len;
    const px = -dz;
    const pz = dx;

    if (this.mode === 'match') {
      // Som i AoE2: stadshus, tre villagers och en spejare – för båda spelarna. Fiendens folk
      // står still (defensivt) tills det finns en motståndar-AI.
      this.map.playerStarts.forEach((ps, owner) => {
        let ex = size / 2 - ps.tx;
        let ez = size / 2 - ps.tz;
        const el = Math.hypot(ex, ez) || 1;
        ex /= el;
        ez /= el;
        const base = Math.atan2(ez, ex);
        for (let i = 0; i < 3; i++) {
          const a = base + Math.PI * 0.55 + (i / 2) * Math.PI * 0.9;
          this.spawnNear('villager', owner, ps.tx + Math.cos(a) * 3.6, ps.tz + Math.sin(a) * 3.6);
        }
        this.spawnNear('scout', owner, ps.tx + ex * 5, ps.tz + ez * 5);
      });
      for (const u of this.units) if (u.owner !== 0) u.stance = 'defensive';
      return;
    }
    for (let i = 0; i < 5; i++) {
      const a = Math.PI * 0.25 + (i / 5) * Math.PI * 1.2;
      this.spawnNear('villager', 0, p.tx + Math.cos(a) * 3.6, p.tz + Math.sin(a) * 3.6);
    }
    for (let i = 0; i < 6; i++) {
      const row = Math.floor(i / 3);
      const col = (i % 3) - 1;
      this.spawnNear('swordsman', 0, p.tx + dx * (5 + row) + px * col, p.tz + dz * (5 + row) + pz * col);
    }
    // En spejare, som i AoE2.
    this.spawnNear('scout', 0, p.tx + dx * 7 - px * 2, p.tz + dz * 7 - pz * 2);
    // Träningsdockor (fiende) en bit ut mot mitten.
    for (let i = 0; i < 4; i++) {
      const off = (i - 1.5) * 1.6;
      this.spawnNear('dummy', 1, p.tx + dx * 14 + px * off, p.tz + dz * 14 + pz * off);
    }
  }

  private spawnNear(kind: UnitKind, owner: number, x: number, z: number): void {
    const t = nearestFreeTile(this.grid, Math.floor(x), Math.floor(z));
    if (!t) return;
    const inside = Math.floor(x) === t.x && Math.floor(z) === t.z;
    this.spawnUnit(kind, owner, inside ? x : t.x + 0.5, inside ? z : t.z + 0.5);
  }

  private spawnUnit(kind: UnitKind, owner: number, x: number, z: number): Unit {
    const u: Unit = {
      id: this.nextId++, kind, owner, x, z, px: x, pz: z, facing: 0,
      hp: this.stats(owner, kind).hp, order: { type: 'idle' }, queue: [], path: [], repathTimer: 0, walk: null,
      cooldown: 0, resume: null, lastAttackAt: -99, swing: null, standUntil: 0, lastHitAt: -99, isBuilding: false, stepOut: null, dropFirst: false, garrisonedIn: null, savedWork: null,
      carryKind: null, carry: 0, lastWorkAt: -99, stance: 'aggressive', chaseFrom: { x, z },
      carcass: false, food: 0, fleeFrom: null, fleeUntil: -1, autoScout: false, scoutTarget: null,
      faith: 1, prayedAt: -99, healedAt: -99, mendedAt: -99, deploy: 0, raised: false,
    };
    // Djur står åt olika håll (deterministiskt, efter id).
    if (isAnimal(kind)) u.facing = (u.id * 2.39996) % (Math.PI * 2);
    this.units.push(u);
    return u;
  }

  /** Lägger ut en byggnad om den får stå där och spelaren har råd. Betalas direkt. */
  private placeBuilding(kind: BuildingKind, tx: number, tz: number, owner = 0, gateAxis: GateAxis = 'x'): Building | null {
    const axis = BUILDING_TYPES[kind].gate ? gateAxis : undefined;
    if (!this.canPlace(kind, tx, tz, owner, axis)) return null;
    const cost = BUILDING_TYPES[kind].cost;
    if (!canAfford(this.stock[owner], cost)) return null;
    // Port på egna murbitar: de tas bort (ofärdig mur betalas tillbaka, som när ett bygge avbryts).
    if (axis) for (const t of gateTiles(tx, tz, axis)) {
      const wall = this.ownWallAt(t.x, t.z, owner);
      if (!wall) continue;
      if (wall.progress < 1) this.cancelBuilding(wall.id);
      else this.buildings = this.buildings.filter((o) => o !== wall);
    }
    for (const k of RESOURCE_KINDS) this.stock[owner][k] -= cost[k] ?? 0;
    const b: Building = {
      id: this.nextId++, kind, owner, tx, tz,
      size: BUILDING_TYPES[kind].size, progress: 0,
      ...(kind === 'farm' ? { food: this.farmFood(owner), foodMax: this.farmFood(owner) } : {}),
      ...(axis ? { gateAxis: axis } : {}),
    };
    if (axis) for (const t of gateTiles(tx, tz, axis)) this.clearFelledUnder(t.x, t.z, 1);
    else this.clearFelledUnder(b.tx, b.tz, b.size);
    this.buildings.push(b);
    this.blockTiles(b);
    // Står någon på platsen går de undan först, och bygget börjar när den är fri (som i AoE2).
    b.clearing = !BUILDING_TYPES[kind].walkable;
    this.clearSite(b);
    return b;
  }

  /**
   * Färdiga stadshusbyggen blir riktiga stadshus (som det från start): ett objekt på kartan med
   * producent-id −(index+1). Marken förblir blockerad. Bygget sparas så att byggarna hittar det
   * (de går vidare och samlar) och så att en markering kan följa med till stadshuset.
   */
  private promoteTownCenters(): void {
    for (const b of this.buildings) {
      if (b.kind !== 'townCenter' || b.progress < 1) continue;
      this.map.objects.push({ kind: 'townCenter', tx: b.tx, tz: b.tz, size: b.size, owner: b.owner, scale: 1, rot: 0 });
      this.nodes.push(null);
      const tcId = -this.map.objects.length;
      this.promotedSites.set(b.id, { site: b, tcId });
      const w = this.wounds.get(b.id);
      if (w) this.wounds.set(tcId, w);
      this.wounds.delete(b.id);
      this.events.push({ type: 'townCenterBuilt', owner: b.owner, x: midX(b), z: midZ(b) });
    }
    if (this.promotedSites.size > 0) this.buildings = this.buildings.filter((b) => !(b.kind === 'townCenter' && b.progress >= 1));
  }

  /** Stadshuset ett färdigt stadshusbygge blev (producent-id), annars undefined. */
  promotedTownCenter(buildingId: number): number | undefined {
    return this.promotedSites.get(buildingId)?.tcId;
  }

  /** Tar bort en byggnad som inte är färdig. Villagers som byggde den går vidare till nästa order i kön. */
  private cancelBuilding(id: number): void {
    const b = this.buildingById(id);
    if (!b || b.progress >= 1) return;
    this.buildings = this.buildings.filter((o) => o !== b);
    this.production.delete(b.id);
    // Full återbetalning.
    const cost = BUILDING_TYPES[b.kind].cost;
    for (const k of RESOURCE_KINDS) this.stock[b.owner][k] += cost[k] ?? 0;
    this.freeFootprint(b);
    const isThis = (o: Order) => o.type === 'build' && o.buildingId === id;
    for (const u of this.units) {
      u.queue = u.queue.filter((o) => !isThis(o));
      if (u.resume && isThis(u.resume)) u.resume = null;
      if (u.savedWork) {
        u.savedWork.queue = u.savedWork.queue.filter((o) => !isThis(o));
        if (isThis(u.savedWork.order)) {
          const next = u.savedWork.queue.shift();
          u.savedWork = next ? { order: next, queue: u.savedWork.queue } : null;
        }
      }
      if (isThis(u.order)) this.nextOrder(u);
    }
  }

  /** Färdig byggnad i en uppställning (stridslabbet): rutorna blockeras och den som står där flyttas direkt. */
  private blockFootprint(b: Building): void {
    this.blockTiles(b);
    if (!BUILDING_TYPES[b.kind].walkable) for (const u of this.units) if (this.standsOn(u, solidPart(b))) this.moveOutNow(u);
  }

  private blockTiles(b: Building): void {
    if (BUILDING_TYPES[b.kind].walkable) return;
    for (const t of tilesOf(solidPart(b))) this.grid.blocked[t.z * this.grid.size + t.x] = 1;
  }

  private standsOn(u: Unit, b: FootprintRect): boolean {
    return u.garrisonedIn === null && covers(b, Math.floor(u.x), Math.floor(u.z));
  }

  /** Står en fiende till ägaren på platsen? (Fiender går inte undan, så bygget skulle få vänta.) */
  enemyOnSite(kind: BuildingKind, tx: number, tz: number, owner: number): boolean {
    const r = solidPart({ kind, tx, tz, size: BUILDING_TYPES[kind].size });
    return this.units.some((u) => u.owner !== owner && u.owner >= 0 && u.hp > 0 && !isAnimal(u.kind) && this.standsOn(u, r));
  }

  /**
   * Byggplatsen röjs: ägarens enheter och alla djur på den går undan. Fiender står kvar, och då väntar
   * bygget tills de har gått (som i AoE2). Är platsen fri kan bygget börja.
   */
  private clearSite(b: Building): void {
    let waiting = false;
    const site = solidPart(b);
    if (b.clearing) {
      for (const u of this.units) {
        if (!this.standsOn(u, site)) continue;
        if (u.carcass || UNIT_TYPES[u.kind].speed === 0) {
          this.moveOutNow(u); // kan inte gå själva
          continue;
        }
        if (u.hp <= 0) continue;
        if (!u.stepOut && (u.owner === b.owner || isAnimal(u.kind))) this.stepOutOf(u, site);
        if (this.standsOn(u, site)) waiting = true; // (en helt instängd enhet flyttades direkt)
      }
    }
    b.clearing = waiting;
    // Testläget: färdig direkt när platsen är fri.
    if (!waiting && b.progress < 1 && this.cheat(b.owner, 'build')) b.progress = 1;
  }

  /** Enheter i en port som låses går ut ur den. */
  private pushOutOf(b: Building): void {
    for (const u of this.units) {
      if (!this.standsOn(u, b) || !isBlocked(this.gridOf(u.owner), Math.floor(u.x), Math.floor(u.z))) continue;
      if (u.carcass || UNIT_TYPES[u.kind].speed === 0) this.moveOutNow(u);
      else this.stepOutOf(u, b);
    }
  }

  /**
   * Enheten börjar gå ut ur byggnadens rutor till närmaste fria ruta intill (helst en där inte flera andra
   * redan är på väg ut). Fickor utan väg vidare väljs bara om inget annat finns.
   */
  private stepOutOf(u: Unit, b: FootprintRect): void {
    const g = this.gridOf(u.owner);
    let best: Point[] | null = null;
    let bs = Infinity;
    const own = b.gateAxis ? tilesOf(b).map((t) => ({ x: t.x + 0.5, z: t.z + 0.5 })) : null;
    const around = tilesAround(b);
    {
      for (const { x, z } of [...around.sides, ...around.corners]) {
        if (isBlocked(g, x, z)) continue;
        const to = { x: x + 0.5, z: z + 0.5 };
        let others = 0;
        for (const o of this.units) {
          const end = o !== u && o.stepOut ? o.stepOut[o.stepOut.length - 1] : undefined;
          if (end && end.x === to.x && end.z === to.z) others++;
        }
        const s = dist(u, to) + others * 0.7;
        if (s >= bs && best) continue;
        const score = s + (this.openArea(g, x, z) ? 0 : 50);
        if (score >= bs) continue;
        bs = score;
        // Ut genom rutan innanför, så att den inte skär genom grannrutans hörn.
        const inner = own ? own.reduce((p, q) => (dist(q, to) < dist(p, to) ? q : p)) : {
          x: Math.min(b.tx + b.size - 0.5, Math.max(b.tx + 0.5, to.x)),
          z: Math.min(b.tz + b.size - 0.5, Math.max(b.tz + 0.5, to.z)),
        };
        best = Math.floor(inner.x) === Math.floor(u.x) && Math.floor(inner.z) === Math.floor(u.z) ? [to] : [inner, to];
      }
    }
    if (best) u.stepOut = best;
    else this.moveOutNow(u); // helt instängd
  }

  /** Går det att komma vidare från rutan (minst 30 rutor), eller är den en ficka? */
  private openArea(g: Grid, tx: number, tz: number): boolean {
    const seen = new Set<number>([tz * g.size + tx]);
    for (const i of seen) {
      if (seen.size >= 30) return true;
      const x = i % g.size;
      const z = (i - x) / g.size;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!isBlocked(g, x + dx, z + dz)) seen.add((z + dz) * g.size + x + dx);
    }
    return seen.size >= 30;
  }

  /** Ett steg på vägen ut ur en byggplats. När enheten är ute fortsätter den med sin order. */
  private updateStepOut(u: Unit, dt: number): void {
    const g = this.gridOf(u.owner);
    const inside = isBlocked(g, Math.floor(u.x), Math.floor(u.z));
    const end = u.stepOut![u.stepOut!.length - 1];
    if (inside && isBlocked(g, Math.floor(end.x), Math.floor(end.z))) {
      // Rutan den var på väg till har också blivit byggplats (en lång mur): välj en ny.
      const b = this.buildingAtTile(Math.floor(u.x), Math.floor(u.z));
      u.stepOut = null;
      if (b) this.stepOutOf(u, solidPart(b));
      else this.moveOutNow(u);
      if (!u.stepOut) return;
    }
    const path = u.path;
    u.path = u.stepOut!;
    this.followPath(u, dt);
    u.stepOut = u.path;
    u.path = path;
    // Den som har något att göra går vidare så fort den är ute; lediga går hela vägen till rutans mitt.
    const out = !isBlocked(g, Math.floor(u.x), Math.floor(u.z));
    if (u.stepOut.length > 0 && !(out && u.order.type !== 'idle')) return;
    u.stepOut = null;
    if (u.order.type !== 'idle') this.startOrder(u, u.order);
  }

  /** Flyttar enheten direkt till närmaste fria ruta (uppställningar, kadaver och den som är helt instängd). */
  private moveOutNow(u: Unit): void {
    const g = this.gridOf(u.owner);
    const t = nearestFreeTile(g, Math.floor(u.x), Math.floor(u.z));
    u.stepOut = null;
    if (!t) return;
    u.x = u.px = t.x + 0.5;
    u.z = u.pz = t.z + 0.5;
    u.path = [];
    if (u.order.type !== 'idle') this.startOrder(u, u.order);
  }

  private setOrder(u: Unit, order: Order, queue: boolean, keepSavedWork = false): void {
    if (!keepSavedWork) u.savedWork = null;
    // En ny insamling börjar efter avlämningen. Andra ordrar (gå, bygg, skydd) lyder den direkt.
    if (!queue && order.type !== 'gather' && order.type !== 'farm' && order.type !== 'hunt') u.dropFirst = false;
    if (queue && u.order.type !== 'idle') {
      u.queue.push(order);
      return;
    }
    u.queue = [];
    u.resume = null;
    // En ny order bryter slaget först när skadan har landat (ett nytt anfall väntar ut hela).
    if (order.type !== 'attack' && order.type !== 'raze') u.standUntil = u.swing ? u.swing.at : 0;
    this.startOrder(u, order);
  }

  private startOrder(u: Unit, order: Order): void {
    u.order = order;
    u.path = [];
    u.repathTimer = 0;
    // Platsen vid resursen väljs på nytt (någon annan kan ha tagit den under tiden).
    if (order.type === 'gather' || order.type === 'hunt') order.spot = order.fullSince = order.hops = undefined;
    if (order.type === 'build') order.at = order.skip = undefined;
    u.walk = null;
    if (order.type === 'move') {
      if (order.attackMove) this.attackMovePath(u, order);
      else u.path = findPath(this.gridOf(u.owner), u.x, u.z, order.x, order.z) ?? [];
    }
  }

  private nextOrder(u: Unit): void {
    u.resume = null;
    u.path = [];
    const o = u.queue.shift();
    if (o) this.startOrder(u, o);
    else u.order = { type: 'idle' };
  }

  private updateUnit(u: Unit, dt: number): void {
    const def = UNIT_TYPES[u.kind];
    if (def.speed === 0) return;
    if (u.stepOut) {
      this.updateStepOut(u, dt);
      return;
    }
    if (u.dropFirst) {
      this.updateDropFirst(u, dt);
      return;
    }
    const o = u.order;

    switch (o.type) {
      case 'idle': {
        const r = this.aggroRadius(u);
        if (r > 0) {
          const e = this.nearestEnemy(u, r);
          // Defensiv: tillbaka dit den stod när jakten är över (en vanlig gå-order, annars
          // drar samma fiende iväg den igen på vägen). Övriga stannar där striden slutade.
          if (e) this.engage(u, e, u.stance === 'defensive' ? { type: 'move', x: u.x, z: u.z, attackMove: false } : { type: 'idle' });
        }
        if (u.order.type !== 'idle') break;
        if (u.kind === 'monk') {
          this.idleMonk(u);
        } else if (def.onlyStructures && this.lookNow(u, RAZE_LOOK_TICKS)) {
          // Murbräckan ger sig själv på byggnader den ser (som i AoE2).
          const s = this.razeTarget(u, this.razeRadius(u));
          if (s) this.startOrder(u, { type: 'raze', buildingId: s.id, auto: true });
        } else if (def.deploys && this.settle(u, dt) && u.stance !== 'standGround' && this.lookNow(u, RAZE_LOOK_TICKS)) {
          // En uppställd blida skjuter själv på byggnader inom räckhåll (rör sig inte för det). En ihoppackad kan inte
          // skjuta och väntar på en order (som i AoE2).
          const s = this.razeTarget(u, this.stats(u.owner, u.kind).range);
          if (s) this.startOrder(u, { type: 'raze', buildingId: s.id, auto: true });
        }
        break;
      }
      case 'move': {
        if (o.attackMove && this.aggroRadius(u) > 0) {
          const e = this.nearestEnemy(u, this.aggroRadius(u));
          if (e) {
            this.engage(u, e, o);
            break;
          }
        }
        // Anfall-gå: finns inga fiender rivs byggnaderna på vägen. Munkar helar på vägen (som i AoE2).
        if (o.attackMove && this.structureTuning.autoRaze && canRaze(u.kind) && u.kind !== 'villager' && !def.explodes && this.lookNow(u, RAZE_LOOK_TICKS)) {
          const s = this.razeTarget(u, this.razeRadius(u));
          if (s) {
            u.resume = o;
            u.order = { type: 'raze', buildingId: s.id, auto: true };
            u.path = [];
            u.repathTimer = 0;
            break;
          }
        }
        if (o.attackMove && u.kind === 'monk' && this.lookNow(u, HEAL_LOOK_TICKS)) {
          const t = this.woundedNear(u, this.monkTuning.seek);
          if (t) {
            u.resume = o;
            u.order = { type: 'heal', targetId: t.id, auto: true };
            u.path = [];
            break;
          }
        }
        this.followPath(u, dt);
        if (u.path.length === 0) this.nextOrder(u);
        break;
      }
      case 'attack': {
        const t = this.unitById(o.targetId);
        const giveUp = !t || t.hp <= 0 || t.garrisonedIn !== null || t.owner === u.owner || (o.auto && this.stopChasing(u, t)) || (isAnimal(t.kind) && !this.tracks(u, t));
        if (giveUp) {
          const r = u.resume;
          if (r && r.type !== 'idle') {
            u.resume = null;
            this.startOrder(u, r);
          } else {
            this.nextOrder(u);
          }
          break;
        }
        const tdef = UNIT_TYPES[t.kind];
        const range = this.stats(u.owner, u.kind).range;
        const edge = dist(u, t) - def.radius - tdef.radius;
        if (def.minRange && edge < def.minRange) {
          // För nära för belägringsvapnet: släpp målet (ta ett annat inom räckhåll, eller stå still).
          const r = u.resume;
          u.path = [];
          if (r && r.type !== 'idle') {
            u.resume = null;
            this.startOrder(u, r);
          } else {
            this.nextOrder(u);
          }
          break;
        }
        // Närstrid: bara om inget hinder står emellan (skyttar skjuter över murar, som i AoE2).
        const melee = !def.projectileSpeed && !def.splash && !def.passThrough;
        if (edge <= range + 0.05 && (range >= 1 || this.reaches(u, t))) {
          u.path = [];
          u.facing = Math.atan2(t.x - u.x, t.z - u.z);
          if (def.deploys && !this.deployed(u, dt)) break;
          if (melee && u.cooldown > 0 && this.meleeTuning.stick && edge > 0.02) {
            // Mellan slagen: håll kontakten med ett mål som rör sig. Under själva slaget står den stilla (paceOf),
            // så att skyttar hinner undan. Ett påbörjat slag landar ändå, även om målet hinner ur räckhåll.
            const d = dist(u, t) || 1;
            const step = Math.min(this.paceOf(u) * dt, edge);
            this.nudge(u, ((t.x - u.x) / d) * step, ((t.z - u.z) / d) * step);
          }
          if (u.cooldown === 0) {
            const dmg = this.damageFor(u, t);
            if (def.explodes) {
              this.explode(u);
              break;
            } else if (def.splash) {
              // Katapult: stenen landar där målet står nu (den som flyttar sig hinner undan). Blidan sprider mycket.
              this.throwStone(u, t.id, t.x, t.z, def.accuracy?.unit);
            } else if (def.passThrough) {
              // Ballista: bulten flyger rakt mot målet och vidare till räckviddens slut (och lite till).
              const d = dist(u, t) || 1;
              this.projectiles.push({
                id: this.nextId++, owner: u.owner, x: u.x, z: u.z, px: u.x, pz: u.z, fromX: u.x, fromZ: u.z,
                targetId: t.id, damage: this.stats(u.owner, u.kind).damage, speed: def.projectileSpeed ?? 12, shooter: u.kind, shooterId: u.id,
                mode: 'bolt', tx: t.x, tz: t.z, dx: (t.x - u.x) / d, dz: (t.z - u.z) / d, left: Math.max(d, range + def.radius) + BOLT_OVERSHOOT, hits: [],
              });
            } else if (def.projectileSpeed) {
              this.projectiles.push({
                id: this.nextId++, owner: u.owner, x: u.x, z: u.z, px: u.x, pz: u.z, fromX: u.x, fromZ: u.z,
                targetId: t.id, damage: dmg, speed: def.projectileSpeed, shooter: u.kind, shooterId: u.id,
                ...this.aimAt(u.owner, u.x, u.z, t, this.stats(u.owner, u.kind).damage),
              });
            } else if (this.meleeTuning.strikeDelay > 0) {
              // Närstrid: slaget börjar nu, skadan landar när det är fullföljt.
              this.stand(u);
              u.swing = { targetId: t.id, at: this.time + this.meleeTuning.strikeDelay };
            } else {
              this.stand(u);
              this.hit(t, dmg, u);
              if (def.blast) this.ramBlast(u, t.id);
            }
            u.lastAttackAt = this.time;
            u.cooldown = def.cooldown;
          }
        } else if (melee && edge < MELEE_DIRECT_CHASE && this.reaches(u, t)) {
          // Närstrid nära målet med fri väg: gå rakt mot där målet står nu, ända fram till kontakt.
          // (En väg till där målet stod halkar efter ett mål som rör sig, och att stanna precis vid
          // räckviddens kant gör att målet hinner ur räckhåll innan slaget kan börja.)
          u.path = [];
          const d = dist(u, t) || 1;
          const step = Math.min(this.paceOf(u) * dt, edge);
          u.facing = Math.atan2(t.x - u.x, t.z - u.z);
          this.nudge(u, ((t.x - u.x) / d) * step, ((t.z - u.z) / d) * step);
        } else {
          u.repathTimer -= dt;
          if (u.repathTimer <= 0 || u.path.length === 0) {
            u.path = findPath(this.gridOf(u.owner), u.x, u.z, t.x, t.z) ?? [];
            u.repathTimer = 0.5;
          }
          this.followPath(u, dt);
          // Vägen tog slut strax utom räckhåll (målet står vid ett hinder): sista biten rakt fram,
          // men gå aldrig rakt igenom blockerade rutor eller diagonala murhörn.
          if (u.path.length === 0 && edge < range + 1) {
            const d = dist(u, t) || 1;
            const step = Math.min(this.paceOf(u) * dt, edge - range);
            this.nudge(u, ((t.x - u.x) / d) * step, ((t.z - u.z) / d) * step);
          }
        }
        break;
      }
      case 'build': {
        // Ett färdigt stadshusbygge har blivit ett stadshus: byggarna ser det som färdigt och börjar samla.
        const b = this.buildingById(o.buildingId) ?? this.promotedSites.get(o.buildingId)?.site;
        // En färdig byggnad som är skadad: laga den (som i AoE2). Stadshusen lagas på samma sätt.
        const whole = b && b.progress < 1 ? undefined : this.producerById(o.buildingId);
        if (whole && whole.owner === u.owner && (this.wounds.get(whole.id)?.damage ?? 0) > 0) {
          this.updateRepair(u, o, whole, dt);
          break;
        }
        if (!b || b.progress >= 1) {
          if (b) this.dropAtNewBuilding(u, b);
          // Byggde villagern en åker börjar den odla den (om ingen annan redan gör det), som i AoE2.
          // Byggde flera villagers åkern tillsammans stannar en (den första) och resten går vidare
          // till nästa bygge i kön, så att varje åker i raden får en bonde.
          if (b && b.kind === 'farm' && !this.farmerOf(b, u)) {
            const crew =
              this.farmSpread[u.owner] &&
              this.units.some((o) => o !== u && o.owner === u.owner && o.hp > 0 && o.order.type === 'build' && o.order.buildingId === b.id);
            if (u.queue.length === 0 || crew) {
              u.queue = [];
              u.resume = null;
              this.startOrder(u, { type: 'farm', buildingId: b.id, phase: 'go' });
              break;
            }
          }
          // Fortsätt automatiskt på närmaste ofärdiga bygge i närheten (som i AoE2) om inget annat ligger i kön.
          if (b && u.queue.length === 0 && this.autoBuildNear(u, b.id)) break;
          // Byggde villagern en avlämning och har inget mer i kön börjar den samla i närheten (som i AoE2).
          if (b && u.queue.length === 0 && this.autoGatherNear(u, b)) break;
          this.nextOrder(u);
          break;
        }
        const at = this.toSite(u, o, b, !!BUILDING_TYPES[b.kind].walkable, dt);
        if (at === 'there') {
          if (b.clearing) break; // någon står i vägen: vänta
          u.isBuilding = true;
          u.facing = Math.atan2(midX(b) - u.x, midZ(b) - u.z);
          // Som i AoE2: varje byggare utöver den första ger bara en tredjedel så mycket.
          const crew = b.workedAt === this.time ? this.tuning.crew : 1;
          b.workedAt = this.time;
          b.progress = Math.min(1, b.progress + (dt * this.tuning.build * this.buildMult(u.owner) * crew) / BUILDING_TYPES[b.kind].buildTime);
        } else if (at === 'unreachable') this.nextOrder(u);
        // Fullt runt grunden: ta nästa bygge om det finns något, annars vänta bredvid.
        else if (at === 'full') {
          if (u.queue.length > 0) this.nextOrder(u);
          else this.autoBuildNear(u, b.id);
        }
        break;
      }
      case 'gather':
        this.trackWalk(u, o);
        this.updateGather(u, o, dt);
        break;
      case 'farm':
        this.trackWalk(u, o);
        this.updateFarm(u, o, dt);
        break;
      case 'hunt':
        this.trackWalk(u, o);
        this.updateHunt(u, o, dt);
        break;
      case 'relic':
        this.updateRelicOrder(u, o, dt);
        break;
      case 'raze':
        this.updateRaze(u, o, dt);
        break;
      case 'convert':
        this.updateConvert(u, o, dt);
        break;
      case 'heal':
        this.updateHeal(u, o, dt);
        break;
      case 'board':
        this.updateBoard(u, o, dt);
        break;
      case 'mend':
        this.updateMend(u, o, dt);
        break;
      case 'shelter': {
        let sh = this.shelterById(o.shelterId);
        if (sh && !this.canEnter(u, sh)) sh = undefined;
        if (sh && this.garrisoned(sh.id).length >= sh.capacity) {
          // Fullt: sök nästa skydd med plats.
          const other = this.nearestShelterWithRoom(u);
          if (other && other.id !== sh.id) {
            this.startOrder(u, { type: 'shelter', shelterId: other.id });
            break;
          }
          sh = undefined;
        }
        if (!sh) {
          this.nextOrder(u);
          break;
        }
        if (distToRect(u, sh) <= def.radius + BUILD_REACH) {
          u.garrisonedIn = sh.id;
          u.swing = null;
          u.order = { type: 'idle' };
          u.queue = [];
          u.resume = null;
          u.path = [];
        } else {
          this.followPath(u, dt);
          if (u.path.length === 0) {
            u.path = this.pathToBuilding(u, sh);
            if (u.path.length === 0) this.nextOrder(u);
          }
        }
        break;
      }
    }
  }

  // ---------- Insamling ----------

  /** Bär villagern något, och finns det någonstans att lämna det? */
  canDropOff(u: Unit): boolean {
    return u.kind === 'villager' && u.carry > 0 && u.carryKind !== null && !!this.nearestDropoff(u, u.carryKind);
  }

  /** Lägger det som bärs i lagret. */
  private deposit(u: Unit): void {
    if (u.carryKind && u.carry > 0) {
      this.stock[u.owner][u.carryKind] += u.carry;
      this.events.push({ type: 'dropoff', owner: u.owner, kind: u.carryKind, amount: u.carry, x: u.x, z: u.z });
    }
    u.carry = 0;
    u.path = [];
  }

  /**
   * En avlämning eller åker blev klar: byggarna vid den lämnar allt de bär, av vilken sort det än är
   * (ägarens önskan). Den som fortfarande är på väg dit behåller sin last.
   */
  private dropAtNewBuilding(u: Unit, b: Building): void {
    if (!this.buildDropOff[u.owner] || u.carry <= 0 || b.owner !== u.owner) return;
    if (b.kind !== 'farm' && !BUILDING_TYPES[b.kind].dropoff) return;
    if (distToRect(u, b) <= UNIT_TYPES[u.kind].radius + BUILD_REACH + 0.3) this.deposit(u);
  }

  /** Knappen Lämna: gå till närmaste avlämning, lämna allt och fortsätt sedan med ordern som ligger kvar. */
  private updateDropFirst(u: Unit, dt: number): void {
    if (u.order.type === 'gather' || u.order.type === 'hunt') u.order.spot = undefined; // lämnar sin plats
    if (u.order.type === 'build') u.order.at = undefined;
    const drop = u.carryKind && u.carry > 0 ? this.nearestDropoff(u, u.carryKind) : undefined;
    let done = !drop;
    if (drop && distToRect(u, drop) <= UNIT_TYPES[u.kind].radius + BUILD_REACH) {
      this.deposit(u);
      done = true;
    } else if (drop) {
      this.followPath(u, dt);
      if (u.path.length === 0) {
        u.path = this.pathToBuilding(u, drop);
        if (u.path.length === 0) done = true; // går inte att nå
      }
    }
    if (!done) return;
    u.dropFirst = false;
    const o = u.order;
    // Med tomma händer börjar insamlingen om från fyndigheten. Bär den fortfarande något
    // (gick inte att lämna) gäller ordern som den var.
    if (u.carry <= 0 && (o.type === 'gather' || o.type === 'farm' || o.type === 'hunt')) o.phase = 'go';
    if (o.type === 'idle') this.nextOrder(u);
    else this.startOrder(u, o);
  }

  // ---------- Platser runt en resurs ----------

  /**
   * Platserna där en villager kan stå och arbeta, i direkt kontakt med resursen (ägarens önskan: ingen
   * plockar över ryggen på någon annan). Fyndighet: två på varje sida av rutan. Fällt träd: längs stammen. Kadaver: så många som
   * får plats i en ring runt djuret. Platserna är fasta, så att numret alltid betyder samma ställe (väljs om när trädet faller).
   */
  private workSpots(o: SpotOrder): Point[] {
    if (o.type === 'gather') {
      const n = this.nodes[o.nodeId];
      return n ? nodeSpots(n) : [];
    }
    const t = this.unitById(o.targetId);
    return t ? animalSpots(t) : [];
  }

  /** Platser vid resurserna som någon har just nu (också andra spelares). */
  private heldSpots(): HeldSpot[] {
    const out: HeldSpot[] = [];
    for (const v of this.units) {
      const o = v.order;
      if (v.hp <= 0 || v.garrisonedIn !== null || (o.type !== 'gather' && o.type !== 'hunt') || o.spot === undefined) continue;
      const p = this.workSpots(o)[o.spot];
      if (p) out.push({ by: v.id, node: o.type === 'gather' ? o.nodeId : -1, animal: o.type === 'hunt' ? o.targetId : -1, spot: o.spot, x: p.x, z: p.z });
    }
    return out;
  }

  /** Platser där det går att stå och där ingen från en annan resurs redan står. */
  private openSpots(spots: Point[], foreign: HeldSpot[]): number {
    return spots.filter((p) => !isBlocked(this.grid, Math.floor(p.x), Math.floor(p.z)) && !foreign.some((h) => dist(h, p) < SPOT_SHARE)).length;
  }

  // ---------- Platser runt ett bygge ----------

  /** Platser någon har vid ett bygge (också på väg dit). */
  private heldSites(except?: Unit, skip?: (v: Unit) => boolean): Point[] {
    const out: Point[] = [];
    for (const v of this.units) if (v !== except && !skip?.(v) && v.order.type === 'build' && v.order.at && v.hp > 0 && v.garrisonedIn === null) out.push(v.order.at);
    return out;
  }

  /** Lediga platser alldeles intill grunden: längs sidorna, snett intill hörnen och (bara åkrar) på den. Bäst först. */
  private sitePlaces(rect: FootprintRect, walkable: boolean, grid: Grid, held: Point[]): Point[][] {
    const free = (p: Point) => !isBlocked(grid, Math.floor(p.x), Math.floor(p.z)) && !held.some((h) => dist(h, p) < SPOT_SHARE);
    return siteSpots(rect, UNIT_TYPES.villager.radius + this.spotTuning.build, walkable).map((tier) => tier.filter(free));
  }

  /** Får en till plats vid bygget? */
  private siteRoom(rect: FootprintRect, walkable: boolean, owner: number): boolean {
    return this.sitePlaces(rect, walkable, this.gridOf(owner), this.heldSites()).some((t) => t.length > 0);
  }

  /** Väljer den närmaste lediga platsen vid bygget som går att nå, och lägger vägen dit. */
  private pickSite(u: Unit, o: Extract<Order, { type: 'build' }>, rect: FootprintRect, walkable: boolean, held: Point[]): Point | undefined {
    const grid = this.gridOf(u.owner);
    for (const tier of this.sitePlaces(rect, walkable, grid, held)) {
      const free = o.skip ? tier.filter((p) => dist(p, o.skip!) > 0.01) : tier;
      if (free.length === 0) continue;
      free.sort((a, b) => dist(u, a) - dist(u, b));
      const straight = free.find((p) => this.clearWay(grid, u, [p]) && !crosses(u, [p], held));
      if (straight) {
        u.path = [{ ...straight }];
        return straight;
      }
      const path = findPathToAny(grid, u.x, u.z, free.map((p) => ({ x: Math.floor(p.x), z: Math.floor(p.z) })));
      if (!path) continue;
      const end = path[path.length - 1];
      const at = free.find((p) => Math.floor(p.x) === Math.floor(end.x) && Math.floor(p.z) === Math.floor(end.z))!;
      // Sista biten går raka vägen till platsen om det går, annars via mitten av rutan.
      if (this.clearWay(grid, path[path.length - 2] ?? u, [at])) path.pop();
      path.push({ ...at });
      u.path = path;
      return at;
    }
    return undefined;
  }

  /**
   * Till en egen plats alldeles intill grunden (ägarens önskan: ingen bygger på avstånd). 'there' = framme,
   * 'full' = alla platser är tagna (villagern väntar en bit ifrån), 'unreachable' = går inte att nå.
   */
  private toSite(u: Unit, o: Extract<Order, { type: 'build' }>, rect: FootprintRect, walkable: boolean, dt: number): 'there' | 'walk' | 'full' | 'unreachable' {
    const grid = this.gridOf(u.owner);
    const contact = UNIT_TYPES[u.kind].radius + this.spotTuning.build;
    // Platsen gäller inte längre (rutan blev blockerad, eller bygget fick en annan form).
    if (o.at && (distToRect(o.at, rect) > contact + 0.05 || isBlocked(grid, Math.floor(o.at.x), Math.floor(o.at.z)))) o.at = undefined;
    if (!o.at) {
      u.repathTimer -= dt;
      if (u.repathTimer > 0) {
        // Väntar på en plats: går fram till bygget men inte så nära att den står i vägen.
        if (distToRect(u, rect) > SITE_WAIT_DIST) this.followPath(u, dt);
        else u.path = [];
        return 'walk';
      }
      const held = this.heldSites(u);
      // Står redan på åkern (den sås om): bygg därifrån.
      if (walkable && distToRect(u, rect) <= 0 && !held.some((h) => dist(h, u) < SPOT_SHARE)) o.at = { x: u.x, z: u.z };
      else {
        u.path = [];
        o.at = this.pickSite(u, o, rect, walkable, held);
        if (!o.at) {
          // Fullt: ta platsen från någon som är på väg dit men har längre kvar.
          const far = (v: Unit) => {
            const p = v.order.type === 'build' && !v.isBuilding && v.owner === u.owner ? v.order.at : undefined;
            return !!p && dist(v, p) > dist(u, p) + 0.5;
          };
          const at = this.pickSite(u, o, rect, walkable, this.heldSites(u, far));
          if (at) {
            for (const v of this.units) if (v !== u && v.order.type === 'build' && v.order.at && dist(v.order.at, at) < SPOT_SHARE) v.order.at = undefined;
            o.at = at;
          }
        }
        o.skip = undefined;
      }
      if (!o.at) {
        const mine = this.units.some((v) => v !== u && v.order.type === 'build' && v.order.buildingId === o.buildingId && v.order.at);
        if (!mine) return 'unreachable';
        u.repathTimer = SPOT_RETRY_SECONDS;
        // Gå fram till bygget och vänta där.
        if (distToRect(u, rect) > SITE_WAIT_DIST) u.path = this.pathToBuilding(u, rect, walkable);
        return 'full';
      }
    }
    const speed = this.paceOf(u);
    const d = dist(u, o.at);
    if (d <= SITE_DRIFT) {
      u.path = [];
      u.walk = null;
      if (d > 0.005) this.stepToward(u, o.at.x, o.at.z, speed * dt);
      return 'there';
    }
    this.followPath(u, dt);
    if (u.path.length === 0 && dist(u, o.at) > SITE_DRIFT) {
      if (dist(u, o.at) <= 0.5) this.stepToward(u, o.at.x, o.at.z, speed * dt);
      else {
        u.path = findPath(grid, u.x, u.z, o.at.x, o.at.z) ?? [];
        if (u.path.length === 0) o.at = undefined; // stängt på vägen: leta en annan plats
        else u.path.push({ ...o.at });
      }
    }
    if (!o.at) return 'walk';
    let left = 0;
    let from: Point = u;
    for (const p of u.path.length > 0 ? u.path : [o.at]) {
      left += dist(from, p);
      from = p;
    }
    this.noteWalk(u, `build:${o.buildingId}:${o.at.x},${o.at.z}`, left);
    // Någon står i vägen och flyttar sig inte: ta en annan plats.
    if (u.walk?.squeeze && this.time - u.walk.since > WALK_SQUEEZE_SECONDS + this.spotTuning.wait) {
      o.skip = o.at;
      o.at = undefined;
      u.walk = null;
      u.repathTimer = 0;
    }
    return 'walk';
  }

  /** Så många fler villagers får plats vid fyndigheten (de som är på väg dit räknas, de som lämnar räknas inte). */
  private nodeRoom(n: ResourceNode, crowd?: Map<number, number>, held = this.heldSpots()): number {
    let here = crowd?.get(n.id) ?? 0;
    if (!crowd) for (const v of this.units) if (v.order.type === 'gather' && v.order.nodeId === n.id && v.order.phase !== 'return') here++;
    const max = n.kind === 'tree' ? this.spotTuning.tree : this.spotTuning.node;
    return Math.min(max, this.openSpots(nodeSpots(n), held.filter((h) => h.node !== n.id))) - here;
  }

  /** Så många fler villagers får plats vid djuret. */
  animalRoom(t: Unit): number {
    let here = 0;
    for (const v of this.units) if (v.order.type === 'hunt' && v.order.targetId === t.id && v.order.phase !== 'return') here++;
    // Ett levande djur flyttar sig och faller kanske någon annanstans: då räknas bara marken.
    const foreign = t.carcass ? this.heldSpots().filter((h) => h.animal !== t.id) : [];
    return Math.min(this.spotTuning.carcass, this.openSpots(animalSpots(t), foreign)) - here;
  }

  /**
   * Till en ledig plats vid resursen: väljer den som är närmast att gå till och går dit.
   * 'there' = står på den, 'walk' = på väg, 'wait' = väntar på tur, 'full' = fullt (nyss kollat),
   * 'unreachable' = går inte att nå.
   */
  private toSpot(u: Unit, o: SpotOrder, dt: number): 'there' | 'walk' | 'wait' | 'full' | 'unreachable' {
    const spots = this.workSpots(o);
    const grid = this.gridOf(u.owner);
    const open = (p: Point) => !isBlocked(grid, Math.floor(p.x), Math.floor(p.z));
    if (o.spot !== undefined && (!spots[o.spot] || !open(spots[o.spot]))) o.spot = undefined;
    if (o.spot === undefined) {
      o.phase = 'go';
      u.repathTimer -= dt;
      if (u.repathTimer > 0) return 'wait';
      u.path = [];
      const all = spots.map((p, i) => ({ p, i })).filter((c) => open(c.p));
      if (all.length === 0) return 'unreachable';
      const held = this.heldSpots().filter((h) => h.by !== u.id);
      const mine = (h: HeldSpot) => (o.type === 'gather' ? h.node === o.nodeId : h.animal === o.targetId);
      const foreign = held.filter((h) => !mine(h));
      const taken = new Set(held.filter(mine).map((h) => h.spot));
      const max = o.type === 'hunt' ? this.spotTuning.carcass : this.nodes[o.nodeId]?.kind === 'tree' ? this.spotTuning.tree : this.spotTuning.node;
      const free = taken.size < max ? all.filter((c) => !taken.has(c.i) && !foreign.some((h) => dist(h, c.p) < SPOT_SHARE)) : [];
      const workers = all.filter((c) => taken.has(c.i)).map((c) => c.p);
      // Helst den närmaste platsen som går att nå rakt fram utan att gå genom någon som arbetar.
      const straight = free.filter((c) => this.clearWay(grid, u, [c.p]) && !crosses(u, [c.p], workers)).sort((a, b) => dist(u, a.p) - dist(u, b.p) || a.i - b.i)[0];
      if (straight) {
        o.spot = straight.i;
        o.fullSince = o.hops = undefined;
        u.path = [{ x: straight.p.x, z: straight.p.z }];
      }
      const path = straight ? u.path : free.length ? findPathToAny(grid, u.x, u.z, free.map((c) => ({ x: Math.floor(c.p.x), z: Math.floor(c.p.z) }))) : null;
      if (!path) {
        if (held.length === 0 || (taken.size === 0 && free.length > 0)) return 'unreachable';
        u.repathTimer = SPOT_RETRY_SECONDS;
        return 'full';
      }
      if (!straight) {
        const end = path[path.length - 1];
        let best = free[0];
        let bd = Infinity;
        for (const c of free) {
          if (Math.floor(c.p.x) !== Math.floor(end.x) || Math.floor(c.p.z) !== Math.floor(end.z)) continue;
          const d = dist(u, c.p);
          if (d < bd) {
            bd = d;
            best = c;
          }
        }
        o.spot = best.i;
        o.fullSince = o.hops = undefined;
        path[path.length - 1] = { x: best.p.x, z: best.p.z };
        u.path = this.aroundWorkers(u, o, path, best.p, workers);
      }
    }
    const p = spots[o.spot!];
    const speed = this.paceOf(u);
    const d = dist(u, p);
    if (o.phase === 'work') {
      if (d <= SPOT_DRIFT) {
        // Knuffad en bit: glid tillbaka medan arbetet fortsätter.
        if (d > 0.01) this.stepToward(u, p.x, p.z, speed * 0.5 * dt);
        return 'there';
      }
      o.phase = 'go';
      u.path = [];
    }
    if (d <= SPOT_REACH) {
      u.path = [];
      return 'there';
    }
    this.followPath(u, dt);
    if (u.path.length === 0 && dist(u, p) > SPOT_REACH) {
      if (dist(u, p) <= 0.5) this.stepToward(u, p.x, p.z, speed * dt);
      else {
        u.path = findPath(grid, u.x, u.z, p.x, p.z) ?? [];
        if (u.path.length === 0) {
          o.spot = undefined;
          return 'unreachable';
        }
      }
    }
    return 'walk';
  }

  /**
   * Håller reda på om en samlare, jägare eller bonde kommer närmare dit den ska. Står den och trycker mot
   * andra går den efter en kort stund förbi de egna (squeeze) tills den är framme eller får ett nytt mål.
   */
  private trackWalk(u: Unit, o: SpotOrder | Extract<Order, { type: 'farm' }>): void {
    const spot = 'spot' in o ? o.spot : undefined;
    // Den som arbetar, eller väntar på en plats, är inte på väg någonstans.
    if (o.phase === 'work' || (u.path.length === 0 && spot === undefined)) {
      if (o.phase === 'work') u.walk = null;
      return;
    }
    const goal = `${o.type}:${o.phase}:${o.type === 'gather' ? o.nodeId : o.type === 'hunt' ? o.targetId : o.buildingId}:${spot ?? ''}`;
    let left = 0;
    let at: Point = u;
    for (const p of u.path) {
      left += dist(at, p);
      at = p;
    }
    if (u.path.length === 0 && o.type !== 'farm') {
      const p = this.workSpots(o)[spot!];
      if (p) left = dist(u, p);
    }
    this.noteWalk(u, goal, left);
  }

  /** Kommer enheten närmare målet (left = väg kvar)? Annars går den efter en stund förbi de egna (squeeze). */
  private noteWalk(u: Unit, goal: string, left: number): void {
    const w = u.walk;
    if (!w || w.goal !== goal) u.walk = { goal, best: left, since: this.time, squeeze: false };
    else if (left < w.best - WALK_PROGRESS) {
      w.best = left;
      w.since = this.time;
    } else if (this.time - w.since > WALK_SQUEEZE_SECONDS) w.squeeze = true;
  }

  /** Har villagern en plats den inte kommer fram till (någon annans enhet eller en byggnad i vägen)? */
  private cannotReachSpot(u: Unit, o: SpotOrder): boolean {
    return o.phase === 'go' && o.spot !== undefined && !!u.walk?.squeeze && this.time - u.walk.since > WALK_SQUEEZE_SECONDS + this.spotTuning.wait;
  }

  /**
   * En likadan fyndighet att gå till i stället för n (full, slut eller oåtkomlig): först inom RETASK_RADIUS,
   * finns ingen med plats där letas det längre bort, men bara där spelaren har varit och där inga fiendesoldater syns.
   */
  private likeNode(u: Unit, n: ResourceNode, exclude = n.id): ResourceNode | undefined {
    const x = n.tx + 0.5;
    const z = n.tz + 0.5;
    const near = this.pickNode(u, n.kind, x, z, RETASK_RADIUS, exclude);
    if ((near && this.nodeRoom(near) > 0) || this.spotTuning.search <= RETASK_RADIUS) return near;
    const threats = this.units.filter(
      (e) => e.owner !== u.owner && e.kind !== 'dummy' && isMilitary(e.kind) && e.garrisonedIn === null && e.hp > 0 && this.visibleTo(u.owner, e.x, e.z),
    );
    const far = this.pickNode(u, n.kind, x, z, this.spotTuning.search, exclude, (m) =>
      this.isExplored(u.owner, m.tx, m.tz) && !threats.some((e) => dist(e, { x: m.tx + 0.5, z: m.tz + 0.5 }) <= AUTO_RALLY_DANGER));
    return far && this.nodeRoom(far) > 0 ? far : near;
  }

  /** Går det att gå raka vägen mellan punkterna utan att korsa en blockerad ruta? */
  private clearWay(grid: Grid, from: Point, way: Point[]): boolean {
    let a = from;
    return way.every((b) => {
      const k = Math.max(1, Math.ceil(dist(a, b) / 0.2));
      let free = true;
      for (let i = 1; i <= k && free; i++) free = !isBlocked(grid, Math.floor(a.x + ((b.x - a.x) * i) / k), Math.floor(a.z + ((b.z - a.z) * i) / k));
      a = b;
      return free;
    });
  }

  /**
   * Vägen till en plats på andra sidan av resursen: går den genom någon som arbetar där går villagern i en
   * båge utanför dem i stället (kortaste hållet som är fritt). Finns ingen fri båge gäller den raka vägen.
   */
  private aroundWorkers(u: Unit, o: SpotOrder, path: Point[], spot: Point, workers: Point[]): Point[] {
    if (workers.length === 0) return path;
    const grid = this.gridOf(u.owner);
    if (!crosses(u, path, workers)) return path;
    const n = o.type === 'gather' ? this.nodes[o.nodeId] : undefined;
    // Mitten på det alla står runt: djuret, rutan eller den fällda stammen.
    const all = this.workSpots(o);
    const c = n && !n.felled ? { x: n.tx + 0.5, z: n.tz + 0.5 } : { x: all.reduce((s, p) => s + p.x, 0) / all.length, z: all.reduce((s, p) => s + p.z, 0) / all.length };
    const r = Math.max(...workers.map((w) => dist(w, c)), dist(spot, c)) + UNIT_TYPES.villager.radius * 2 + 0.15;
    const from = Math.atan2(u.x - c.x, u.z - c.z);
    let turn = Math.atan2(spot.x - c.x, spot.z - c.z) - from;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    for (const arc of [turn, turn - Math.sign(turn || 1) * Math.PI * 2]) {
      const steps = Math.max(1, Math.ceil(Math.abs(arc) / 0.5));
      const way: Point[] = [];
      for (let i = 0; i <= steps; i++) {
        const a = from + (arc * i) / steps;
        way.push({ x: c.x + Math.sin(a) * r, z: c.z + Math.cos(a) * r });
      }
      way.push({ x: spot.x, z: spot.z });
      if (this.clearWay(grid, u, way)) return way;
    }
    return path;
  }

  /**
   * Ingen ledig plats vid resursen (ägarens önskan): byt till en likadan i närheten med plats (switchTo),
   * annars leta vidare en liten stund. Hittas ingen lämnar villagern det den bär och blir ledig.
   */
  private noRoom(u: Unit, o: SpotOrder, switchTo: (() => void) | null, wait: boolean): void {
    o.spot = undefined;
    o.fullSince ??= this.time;
    if (switchTo && (o.hops ?? 0) < SPOT_MAX_HOPS) {
      o.hops = (o.hops ?? 0) + 1;
      switchTo();
      o.phase = 'go';
      u.path = [];
      u.repathTimer = 0;
      return;
    }
    if (wait && this.time - o.fullSince < this.spotTuning.wait) return;
    o.fullSince = o.hops = undefined;
    const sort = o.type === 'hunt' ? 'food' : this.nodes[o.nodeId]?.resource;
    if (u.carry > 0 && u.carryKind === sort && this.nearestDropoff(u, sort)) {
      o.phase = 'return'; // tittar efter en plats en gång till när lasten är lämnad
      u.path = [];
    } else this.nextOrder(u);
  }

  private updateGather(u: Unit, o: Extract<Order, { type: 'gather' }>, dt: number): void {
    const def = UNIT_TYPES[u.kind];
    const reach = def.radius + BUILD_REACH;

    if (o.phase === 'return') {
      const drop = u.carryKind ? this.nearestDropoff(u, u.carryKind) : undefined;
      if (!drop || !u.carryKind) {
        this.nextOrder(u);
        return;
      }
      if (distToRect(u, drop) <= reach) {
        this.deposit(u);
        // Tillbaka till samma fyndighet, eller en likadan i närheten om den tagit slut.
        const n = this.nodes[o.nodeId];
        const next = n && n.amount > 0 ? n : n ? this.likeNode(u, n) : undefined;
        if (next) {
          o.nodeId = next.id;
          o.phase = 'go';
        } else {
          this.nextOrder(u);
        }
        return;
      }
      this.followPath(u, dt);
      if (u.path.length === 0) {
        u.path = this.pathToBuilding(u, drop);
        if (u.path.length === 0) this.nextOrder(u); // går inte att nå
      }
      return;
    }

    let n = this.nodes[o.nodeId];
    if (n && n.amount <= 0 && o.phase === 'go' && this.knownNodeAmount(u.owner, n) > 0) {
      // Tömd i dimman: det vet villagern inte förrän den ser platsen.
      this.followPath(u, dt);
      if (u.path.length === 0) u.path = this.pathToBuilding(u, { tx: n.tx, tz: n.tz, size: 1 });
      if (u.path.length > 0) return;
    }
    if (!n || n.amount <= 0) {
      // Slut: ta en likadan i närheten, annars gå och lämna det som bärs.
      const next = n ? this.likeNode(u, n) : undefined;
      o.spot = undefined;
      if (next) {
        o.nodeId = next.id;
        o.phase = 'go';
        u.path = [];
      } else if (u.carry > 0) {
        o.phase = 'return';
        u.path = [];
      } else {
        this.nextOrder(u);
      }
      return;
    }

    const rect = { tx: n.tx, tz: n.tz, size: 1 };
    // Fullt, eller inringad (t.ex. mitt i skogen): en likadan i närheten med plats, annars ledig.
    const elsewhere = (wait: boolean) => {
      const next = this.likeNode(u, n);
      this.noRoom(u, o, next && this.nodeRoom(next) > 0 ? () => (o.nodeId = next.id) : null, wait);
    };
    if (o.spot === undefined && distToRect(u, rect) > SPOT_CLAIM_DIST) {
      o.phase = 'go';
      this.followPath(u, dt);
      if (u.path.length === 0) {
        u.path = this.pathToBuilding(u, rect);
        if (u.path.length === 0) elsewhere(false);
      }
      return;
    }
    const at = this.cannotReachSpot(u, o) ? 'unreachable' : this.toSpot(u, o, dt);
    if (at === 'full' || at === 'unreachable') elsewhere(at === 'full');
    if (at !== 'there') return;

    // Framme: samla.
    o.phase = 'work';
    u.path = [];
    const face = workPoint(n, u);
    u.facing = Math.atan2(face.x - u.x, face.z - u.z);
    if (u.carryKind !== n.resource) {
      // Byter sort: det villagern bar släpps (som i AoE2).
      u.carryKind = n.resource;
      u.carry = 0;
    }
    if (this.time - u.lastWorkAt >= WORK_SWING_SECONDS) u.lastWorkAt = this.time;
    if (n.kind === 'tree' && !n.felled) {
      // Stående träd: hugg tills det faller (som i AoE2), först sedan går det att ta trä.
      n.chopTime = (n.chopTime ?? 0) + dt * this.tuning.gather;
      if (n.chopTime >= this.treeTuning.chopSeconds) {
        n.chopTime = 0;
        n.chops = (n.chops ?? 0) + 1;
        if (n.chops >= this.treeTuning.fellHits) this.fell(n, u.owner);
      }
      return;
    }
    const cap = this.carryCap(u.owner);
    const take = Math.min(GATHER_RATE[n.resource] * this.gatherMult(u.owner, n.resource) * this.tuning.gather * dt, cap - u.carry, n.amount);
    u.carry += take;
    n.amount -= take;
    this.nodeAmount[n.id] = n.amount;
    if (n.amount <= 1e-6) this.deplete(n);
    if (u.carry >= cap - 1e-6) {
      u.carry = cap;
      o.phase = 'return';
      o.spot = undefined;
    }
  }

  // ---------- Åkrar ----------

  /** Ledig egen åker (ingen bonde) närmast (x, z) inom radien. */
  private freeFarm(owner: number, x: number, z: number, radius: number, except?: Unit, accept?: (b: Building) => boolean): Building | undefined {
    let best: Building | undefined;
    let bd = Infinity;
    for (const b of this.buildings) {
      if (b.kind !== 'farm' || b.owner !== owner || (accept && !accept(b))) continue;
      const d = distToRect({ x, z }, b);
      if (d > radius || d >= bd || this.farmerOf(b, except)) continue;
      bd = d;
      best = b;
    }
    return best;
  }

  private updateFarm(u: Unit, o: Extract<Order, { type: 'farm' }>, dt: number): void {
    const def = UNIT_TYPES[u.kind];
    const b = this.buildingById(o.buildingId);
    const lookElsewhere = () => {
      // Åkern är borta: lämna det som bärs, ta en ledig åker i närheten eller vänta.
      const other = this.freeFarm(u.owner, u.x, u.z, RETASK_RADIUS, u);
      if (other) {
        o.buildingId = other.id;
        o.phase = 'go';
        u.path = [];
      } else {
        this.nextOrder(u);
      }
    };

    if (o.phase === 'return' || (!b && u.carry > 0 && u.carryKind === 'food')) {
      o.phase = 'return';
      const drop = this.nearestDropoff(u, 'food');
      if (!drop || u.carryKind !== 'food') {
        this.nextOrder(u);
        return;
      }
      if (distToRect(u, drop) <= def.radius + BUILD_REACH) {
        this.deposit(u);
        o.phase = 'go';
        if (!this.buildingById(o.buildingId)) lookElsewhere();
        return;
      }
      this.followPath(u, dt);
      if (u.path.length === 0) {
        u.path = this.pathToBuilding(u, drop);
        if (u.path.length === 0) this.nextOrder(u);
      }
      return;
    }
    if (!b || b.kind !== 'farm') {
      lookElsewhere();
      return;
    }
    if (b.progress < 1) {
      // Ny eller omsådd åker: bygg den först, odla sedan.
      u.queue.unshift({ type: 'farm', buildingId: b.id, phase: 'go' });
      this.startOrder(u, { type: 'build', buildingId: b.id });
      return;
    }
    const inner = { tx: b.tx + 0.3, tz: b.tz + 0.3, size: b.size - 0.6 };
    if (o.phase === 'go') {
      if (distToRect(u, inner) <= 0.05) {
        o.phase = 'work';
        u.path = [];
      } else {
        this.followPath(u, dt);
        if (u.path.length === 0) {
          const cx = midX(b);
          const cz = midZ(b);
          u.path = findPath(this.gridOf(u.owner), u.x, u.z, cx, cz) ?? [];
          if (u.path.length === 0) this.stepToward(u, cx, cz, this.paceOf(u) * dt);
        }
        return;
      }
    }
    // Arbetar: går sakta mellan åkerns hörn medan den skördar (som bönderna i AoE2).
    const corners = [[0.8, 0.8], [b.size - 0.8, 0.8], [b.size - 0.8, b.size - 0.8], [0.8, b.size - 0.8]];
    const [sx, sz] = corners[Math.floor(this.time / FARM_STEP_SECONDS + u.id * 0.37) % 4];
    const tx = b.tx + sx;
    const tz = b.tz + sz;
    const d = Math.hypot(tx - u.x, tz - u.z);
    if (d > 0.02) {
      u.facing = Math.atan2(tx - u.x, tz - u.z);
      this.stepToward(u, tx, tz, FARM_WALK_SPEED * this.tuning.move * dt);
    }
    if (u.carryKind !== 'food') {
      u.carryKind = 'food';
      u.carry = 0;
    }
    if (this.time - u.lastWorkAt >= WORK_SWING_SECONDS) u.lastWorkAt = this.time;
    const cap = this.carryCap(u.owner);
    const take = Math.min(FARM_RATE * this.tuning.gather * dt, cap - u.carry, b.food ?? 0);
    u.carry += take;
    b.food = (b.food ?? 0) - take;
    if (b.food <= 1e-6) this.farmEmpty(b);
    if (u.carry >= cap - 1e-6) {
      u.carry = cap;
      o.phase = 'return';
      u.path = [];
    }
  }

  // ---------- Autospaning ----------

  /**
   * Autospaning: spejaren går till närmaste outforskade mark som går att nå, med en dragning mot hemmet
   * så att den först spanar runt basen (fåren, skogen, guldet) och sedan i allt större ringar.
   * Ett nytt mål väljs när enheten står still eller när målet har blivit utforskat på vägen.
   * Strider den (aggressiv hållning) får den slåss klart först.
   */
  private updateAutoScout(): void {
    for (const u of this.units) {
      if (!u.autoScout || u.hp <= 0 || u.garrisonedIn !== null) continue;
      const t = u.scoutTarget;
      const size = this.map.size;
      const targetDone = t !== null && this.explored[u.owner][Math.floor(t.z) * size + Math.floor(t.x)] === 1;
      if (u.order.type === 'move' && t && !targetDone) continue;
      if (u.order.type !== 'idle' && u.order.type !== 'move') continue;
      const next = this.pickScoutTarget(u);
      if (!next) {
        // Allt som går att nå är utforskat.
        u.autoScout = false;
        u.scoutTarget = null;
        if (u.order.type === 'move') {
          u.order = { type: 'idle' };
          u.path = [];
        }
        continue;
      }
      u.scoutTarget = next;
      this.startOrder(u, { type: 'move', x: next.x, z: next.z, attackMove: false });
    }
  }

  private pickScoutTarget(u: Unit): { x: number; z: number } | null {
    const size = this.map.size;
    const exp = this.explored[u.owner];
    const reach = flood(this.grid.blocked, size, Math.floor(u.x), Math.floor(u.z));
    const home = this.townCenters(u.owner)[0];
    const hx = home ? midX(home) : u.x;
    const hz = home ? midZ(home) : u.z;
    let best: { x: number; z: number } | null = null;
    let bs = Infinity;
    for (let z = 1; z < size - 1; z += AUTO_SCOUT_STEP) {
      for (let x = 1; x < size - 1; x += AUTO_SCOUT_STEP) {
        const i = z * size + x;
        if (exp[i] === 1 || reach[i] !== 1) continue;
        const cx = x + 0.5;
        const cz = z + 0.5;
        const s = Math.hypot(cx - u.x, cz - u.z) + AUTO_SCOUT_HOME_WEIGHT * Math.hypot(cx - hx, cz - hz);
        if (s < bs) {
          bs = s;
          best = { x: cx, z: cz };
        }
      }
    }
    return best;
  }

  // ---------- Jakt och djur ----------

  /** Lever djuret eller finns det mat kvar i kadavret? */
  private huntable(t: Unit | undefined): boolean {
    return !!t && isAnimal(t.kind) && (t.carcass ? t.food > 1e-6 : t.hp > 0);
  }

  /**
   * Nästa jaktmål i närheten (som i AoE2 när ett får är slut): först kadaver som redan ger mat
   * (så att inte alla får slaktas på en gång och ruttnar), sedan egna levande får, sedan
   * hjortar om det var hjort som jagades. Vildsvin tas aldrig av sig själv. Djur med plats går före fulla.
   */
  private nextHuntTarget(owner: number, x: number, z: number, radius: number, kind?: UnitKind, except?: number, safe?: (t: Unit) => boolean): Unit | undefined {
    const p = { x, z };
    // Djur som lagets villagers redan håller på att döda (så att alla tar samma får).
    const taken = new Set<number>();
    for (const v of this.units) if (v.owner === owner && v.order.type === 'hunt') taken.add(v.order.targetId);
    let best: Unit | undefined;
    let bd = Infinity;
    let bestRank = Infinity;
    for (const t of this.units) {
      if (t.id === except || !this.huntable(t)) continue;
      let rank: number;
      if (t.carcass) rank = t.kind === 'boar' || t.kind === kind || !kind ? 0 : 1;
      else if (taken.has(t.id) && t.kind !== 'boar' && (t.kind === 'sheep' ? t.owner === owner : kind === 'deer')) rank = 2;
      else if (t.kind === 'sheep' && t.owner === owner) rank = 3;
      else if (t.kind === 'deer' && kind === 'deer') rank = 4;
      else continue;
      // Vilt som nyss sprang in i dimman hittar de ändå (radien är liten).
      if (!this.canSeeUnit(owner, t) && !(t.kind !== 'sheep' && this.isExplored(owner, Math.floor(t.x), Math.floor(t.z)))) continue;
      const d = dist(p, t);
      if (d > radius || (safe && !safe(t))) continue;
      if (this.animalRoom(t) <= 0) rank += 10; // fullt runt djuret: bara om inget annat finns
      if (rank < bestRank || (rank === bestRank && d < bd)) {
        bestRank = rank;
        bd = d;
        best = t;
      }
    }
    return best;
  }

  private updateHunt(u: Unit, o: Extract<Order, { type: 'hunt' }>, dt: number): void {
    const def = UNIT_TYPES[u.kind];
    const reach = def.radius + BUILD_REACH;
    let t = this.unitById(o.targetId);
    if (t && !t.carcass) {
      o.spot = undefined;
      if (o.phase === 'work') o.phase = 'go'; // nytt djur som lever än
    }

    if (o.phase === 'return') {
      const drop = this.nearestDropoff(u, 'food');
      if (!drop || u.carryKind !== 'food' || u.carry <= 0) {
        if (this.huntable(t)) o.phase = 'go';
        else this.nextOrder(u);
        return;
      }
      if (distToRect(u, drop) <= reach) {
        this.deposit(u);
        o.phase = 'go';
        return;
      }
      this.followPath(u, dt);
      if (u.path.length === 0) {
        u.path = this.pathToBuilding(u, drop);
        if (u.path.length === 0) this.nextOrder(u);
      }
      return;
    }

    // Någon annan gav dödsstöten i samma tick: vänta tills djuret har blivit ett kadaver.
    if (t && isAnimal(t.kind) && !t.carcass && t.hp <= 0) return;

    // Djuret syns inte och är inte alldeles i närheten: gå dit laget såg det senast.
    const lost = t && this.tracks(u, t) ? undefined : this.memory[u.owner]?.lostAnimal(o.targetId);
    if (lost) {
      o.phase = 'go';
      o.spot = undefined;
      u.repathTimer -= dt;
      if (u.repathTimer <= 0 || u.path.length === 0) {
        u.path = findPath(this.gridOf(u.owner), u.x, u.z, lost.x, lost.z) ?? [];
        u.repathTimer = 0.6;
      }
      this.followPath(u, dt);
      if (u.path.length === 0) this.stepToward(u, lost.x, lost.z, this.stats(u.owner, u.kind).speed * this.tuning.move * dt);
      return;
    }

    if (!t || !this.huntable(t) || !this.tracks(u, t)) {
      // Slut: nästa djur i närheten, annars lämna det som bärs.
      const next = this.nextHuntTarget(u.owner, t?.x ?? u.x, t?.z ?? u.z, RETASK_RADIUS, t?.kind, t?.id);
      if (next) {
        o.targetId = next.id;
        o.spot = undefined;
        o.phase = 'go';
        t = next;
        u.path = [];
      } else {
        o.spot = undefined;
        if (u.carry > 0 && u.carryKind === 'food') o.phase = 'return';
        else this.nextOrder(u);
        u.path = [];
        return;
      }
    }

    const tdef = UNIT_TYPES[t.kind];
    const edge = dist(u, t) - def.radius - tdef.radius;
    const speed = this.paceOf(u);

    if (!t.carcass) {
      // Levande: får slaktas på nära håll, vilt (hjort, vildsvin) träffas med kastspjut.
      const ranged = t.kind !== 'sheep';
      const range = ranged ? HUNT_RANGE : def.range;
      if (edge <= range + 0.05 && (ranged || this.reaches(u, t))) {
        u.path = [];
        u.facing = Math.atan2(t.x - u.x, t.z - u.z);
        if (u.cooldown === 0) {
          if (ranged) {
            this.projectiles.push({
              id: this.nextId++, owner: u.owner, x: u.x, z: u.z, px: u.x, pz: u.z, fromX: u.x, fromZ: u.z,
              targetId: t.id, damage: HUNT_DAMAGE, speed: HUNT_PROJECTILE_SPEED, shooter: 'villager', shooterId: u.id,
            });
          } else {
            this.hit(t, HUNT_DAMAGE, u);
          }
          u.lastAttackAt = this.time;
          u.cooldown = def.cooldown;
        }
        return;
      }
      u.repathTimer -= dt;
      if (u.repathTimer <= 0 || u.path.length === 0) {
        u.path = findPath(this.gridOf(u.owner), u.x, u.z, t.x, t.z) ?? [];
        u.repathTimer = 0.4;
      }
      this.followPath(u, dt);
      if (u.path.length === 0) this.stepToward(u, t.x, t.z, Math.min(speed * dt, Math.max(0, edge - range)));
      return;
    }

    // Kadaver: gå fram och samla mat.
    if (o.spot === undefined && edge > SPOT_CLAIM_DIST) {
      o.phase = 'go';
      u.repathTimer -= dt;
      if (u.repathTimer <= 0 || u.path.length === 0) {
        u.path = findPath(this.gridOf(u.owner), u.x, u.z, t.x, t.z) ?? [];
        u.repathTimer = 0.6;
      }
      this.followPath(u, dt);
      if (u.path.length === 0) this.stepToward(u, t.x, t.z, speed * dt);
      return;
    }
    const at = this.cannotReachSpot(u, o) ? 'unreachable' : this.toSpot(u, o, dt);
    if (at === 'full' || at === 'unreachable') {
      // Fullt runt djuret: nästa kadaver eller får i närheten med plats, annars ledig.
      const next = this.nextHuntTarget(u.owner, t.x, t.z, RETASK_RADIUS, t.kind, t.id);
      this.noRoom(u, o, next && this.animalRoom(next) > 0 ? () => (o.targetId = next.id) : null, at === 'full');
    }
    if (at !== 'there') return;
    o.phase = 'work';
    u.path = [];
    u.facing = Math.atan2(t.x - u.x, t.z - u.z);
    if (u.carryKind !== 'food') {
      u.carryKind = 'food';
      u.carry = 0;
    }
    if (this.time - u.lastWorkAt >= WORK_SWING_SECONDS) u.lastWorkAt = this.time;
    const cap = this.carryCap(u.owner);
    const take = Math.min((HUNT_RATE[t.kind] ?? 1) * this.tuning.gather * dt, cap - u.carry, t.food);
    u.carry += take;
    t.food -= take;
    if (u.carry >= cap - 1e-6) {
      u.carry = cap;
      o.phase = 'return';
      o.spot = undefined;
      u.path = [];
    }
  }

  /** Fåren byter ägare, hjortar flyr. */
  private updateAnimals(dt: number): void {
    const herdCheck = this.ticks % HERD_TICKS === 0;
    let people: Unit[] | null = null;
    const getPeople = () =>
      (people ??= this.units.filter((p) => p.hp > 0 && p.garrisonedIn === null && p.owner >= 0 && !isAnimal(p.kind) && p.kind !== 'dummy'));
    for (const a of this.units) {
      if (a.carcass || a.hp <= 0 || a.stepOut) continue;
      if (a.kind === 'sheep' && herdCheck) this.herd(a, getPeople());
      else if (a.kind === 'deer') this.updateDeer(a, getPeople(), dt);
    }
  }

  /**
   * Får (som i AoE2): ett får utan ägare blir den spelares som först kommer nära. Ett ägt får
   * byter ägare när en annan spelares enhet är nära och ägaren inte har någon enhet eller
   * byggnad i närheten.
   */
  private herd(a: Unit, people: Unit[]): void {
    const r = HERD_CONVERT_RADIUS;
    let nearest: Unit | undefined;
    let nd = r;
    let guarded = false;
    for (const p of people) {
      const d = dist(a, p);
      if (d > r) continue;
      if (p.owner === a.owner) {
        guarded = true;
        break;
      }
      if (d < nd) {
        nd = d;
        nearest = p;
      }
    }
    if (guarded || !nearest) return;
    if (a.owner >= 0) {
      for (const b of this.buildings) if (b.owner === a.owner && distToRect(a, b) <= r) return;
      for (const o of this.map.objects) if (o.kind === 'townCenter' && o.owner === a.owner && distToRect(a, o) <= r) return;
    }
    a.owner = nearest.owner;
    a.order = { type: 'idle' };
    a.queue = [];
    a.path = [];
    this.events.push({ type: 'herdFound', owner: a.owner, x: a.x, z: a.z });
  }

  /** Hjort: springer bort från enheter som kommer nära (spejaren kan driva den) och när den träffas. */
  private updateDeer(a: Unit, people: Unit[], dt: number): void {
    const scare = this.animalTuning.deerScare;
    let from: Unit | undefined;
    let fd = scare;
    for (const p of people) {
      // Den som jagar just den här hjorten skrämmer den inte (annars springer den ifrån kastspjuten).
      if (p.order.type === 'hunt' && p.order.targetId === a.id) continue;
      const d = dist(a, p);
      if (d < fd) {
        fd = d;
        from = p;
      }
    }
    if (from) {
      a.fleeFrom = { x: from.x, z: from.z };
      a.fleeUntil = Math.max(a.fleeUntil, this.time + 0.4);
    }
    if (!a.fleeFrom || this.time >= a.fleeUntil) {
      a.fleeFrom = null;
      return;
    }
    let dx = a.x - a.fleeFrom.x;
    let dz = a.z - a.fleeFrom.z;
    const l = Math.hypot(dx, dz) || 1;
    dx /= l;
    dz /= l;
    const step = this.stats(a.owner, a.kind).speed * this.tuning.move * dt;
    // Rakt bort; går inte det, prova att vika av allt mer åt sidorna.
    for (const turn of [0, 0.5, -0.5, 1, -1, 1.5, -1.5]) {
      const c = Math.cos(turn);
      const sn = Math.sin(turn);
      const vx = dx * c - dz * sn;
      const vz = dx * sn + dz * c;
      const nx = a.x + vx * step;
      const nz = a.z + vz * step;
      if (nx < 0.5 || nz < 0.5 || nx > this.map.size - 0.5 || nz > this.map.size - 0.5) continue;
      const tx = Math.floor(a.x);
      const tz = Math.floor(a.z);
      const ntx = Math.floor(nx);
      const ntz = Math.floor(nz);
      if (isBlocked(this.grid, ntx, ntz)) continue;
      if (ntx !== tx && ntz !== tz && isBlocked(this.grid, ntx, tz) && isBlocked(this.grid, tx, ntz)) continue;
      a.x = nx;
      a.z = nz;
      a.facing = Math.atan2(vx, vz);
      a.order = { type: 'idle' };
      a.path = [];
      return;
    }
  }

  /**
   * Rakt mot en punkt (utan väg), högst step. Går aldrig in i en blockerad ruta (mur, byggnad, träd)
   * eller mellan två hörn som möts diagonalt – finns ingen väg står enheten kvar vid hindret.
   */
  private stepToward(u: Unit, x: number, z: number, step: number): void {
    const d = Math.hypot(x - u.x, z - u.z);
    if (d < 1e-6) return;
    const k = Math.min(1, step / d);
    this.nudge(u, (x - u.x) * k, (z - u.z) * k);
  }

  /**
   * Når närstridaren fram till målet? Inte om en mur, byggnad eller ett träd står emellan – inte heller
   * diagonalt över ett hörn där två hinder möts (då slår man inte igenom muren, som i AoE2).
   */
  private reaches(u: Unit, t: { x: number; z: number }): boolean {
    const g = this.gridOf(u.owner);
    const dx = t.x - u.x;
    const dz = t.z - u.z;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.05));
    let px = Math.floor(u.x);
    let pz = Math.floor(u.z);
    for (let i = 1; i <= steps; i++) {
      const tx = Math.floor(u.x + (dx * i) / steps);
      const tz = Math.floor(u.z + (dz * i) / steps);
      if (tx === px && tz === pz) continue;
      if (isBlocked(g, tx, tz) && !(tx === Math.floor(t.x) && tz === Math.floor(t.z))) return false;
      if (tx !== px && tz !== pz && isBlocked(g, tx, pz) && isBlocked(g, px, tz)) return false;
      px = tx;
      pz = tz;
    }
    return true;
  }

  /** Åkern är slut: sås om (bonden bygger upp den igen) om träet räcker, annars försvinner den. */
  private farmEmpty(b: Building): void {
    const stock = this.stock[b.owner];
    const at = { owner: b.owner, x: midX(b), z: midZ(b) };
    if (this.autoReseed[b.owner] && canAfford(stock, FARM_RESEED_COST)) {
      for (const k of RESOURCE_KINDS) stock[k] -= FARM_RESEED_COST[k] ?? 0;
      b.progress = 0;
      this.wounds.delete(b.id);
      b.food = b.foodMax = this.farmFood(b.owner);
      this.events.push({ type: 'farmReseeded', ...at });
    } else {
      b.food = 0;
      this.buildings = this.buildings.filter((o) => o !== b);
      this.events.push({ type: 'farmExpired', ...at });
    }
  }

  // ---------- Reliker ----------

  /** Reliken som munken bär, om någon. */
  carriedBy(u: Unit): Relic | undefined {
    return this.relics.find((r) => r.carrier === u.id);
  }

  /** Antal reliker i spelarens kloster. */
  relicsHeld(owner: number): number {
    let n = 0;
    for (const r of this.relics) if (r.monastery !== null && this.buildingById(r.monastery)?.owner === owner) n++;
    return n;
  }

  /** Reliken hamnar på marken (munken dog eller klostret revs). */
  private dropRelic(r: Relic, x: number, z: number, owner: number): void {
    r.carrier = null;
    r.monastery = null;
    r.x = x;
    r.z = z;
    this.memory[owner]?.noteRelic(r);
    this.events.push({ type: 'relicDropped', owner, x, z });
  }

  /** Burna reliker följer munken, och reliker i färdiga kloster ger ägaren guld. */
  private updateRelics(dt: number): void {
    for (const r of this.relics) {
      if (r.carrier !== null) {
        const u = this.unitById(r.carrier);
        if (u) {
          r.x = u.x;
          r.z = u.z;
        }
      } else if (r.monastery !== null) {
        const b = this.buildingById(r.monastery);
        if (b && b.progress >= 1) this.stock[b.owner].gold += this.relicTuning.goldPerSecond * dt;
      }
    }
  }

  /** Munkens relikorder (se Order 'relic'). */
  private updateRelicOrder(u: Unit, o: Extract<Order, { type: 'relic' }>, dt: number): void {
    const r = this.relics[o.relicId];
    const def = UNIT_TYPES[u.kind];
    if (o.phase === 'go') {
      // Någon annan hann före, eller reliken står redan i ett kloster.
      if (!r || r.monastery !== null || (r.carrier !== null && r.carrier !== u.id)) {
        this.nextOrder(u);
        return;
      }
      if (Math.hypot(r.x - u.x, r.z - u.z) <= def.radius + RELIC_PICKUP_REACH) {
        r.carrier = u.id;
        u.path = [];
        this.events.push({ type: 'relicPicked', owner: u.owner, x: r.x, z: r.z });
        if (this.relicTuning.autoDeliver && u.queue.length === 0) this.startOrder(u, { ...o, phase: 'carry' });
        else this.nextOrder(u);
        return;
      }
      this.followPath(u, dt);
      if (u.path.length === 0) {
        u.path = findPath(this.gridOf(u.owner), u.x, u.z, r.x, r.z) ?? [];
        if (u.path.length === 0) this.nextOrder(u); // går inte att nå
      }
      return;
    }
    // Bär reliken till klostret.
    if (!r || r.carrier !== u.id) {
      this.nextOrder(u);
      return;
    }
    let m = o.monasteryId !== null ? this.buildingById(o.monasteryId) : undefined;
    if (!m || m.owner !== u.owner || m.progress < 1) {
      m = this.nearestMonastery(u);
      if (!m) {
        // Inget kloster ännu: munken står kvar med reliken.
        u.order = { type: 'idle' };
        u.path = [];
        return;
      }
      o.monasteryId = m.id;
      u.path = [];
    }
    if (distToRect(u, m) <= def.radius + BUILD_REACH) {
      r.carrier = null;
      r.monastery = m.id;
      r.x = midX(m);
      r.z = midZ(m);
      u.path = [];
      this.events.push({ type: 'relicStored', owner: u.owner, x: r.x, z: r.z, count: this.relicsHeld(u.owner) });
      this.nextOrder(u);
      return;
    }
    this.followPath(u, dt);
    if (u.path.length === 0) {
      u.path = this.pathToBuilding(u, m);
      if (u.path.length === 0) {
        u.order = { type: 'idle' };
      }
    }
  }

  /** Närmaste egna färdiga kloster. */
  private nearestMonastery(u: Unit): Building | undefined {
    let best: Building | undefined;
    let bd = Infinity;
    for (const b of this.buildings) {
      if (b.owner !== u.owner || b.kind !== 'monastery' || b.progress < 1) continue;
      const d = distToRect(u, b);
      if (d < bd) {
        bd = d;
        best = b;
      }
    }
    return best;
  }

  /** Räknar trädgrupperna (åtta grannar) – strögträd och skogsdungar, se LONE_TREE_MAX. */
  private measureGroves(): void {
    const size = this.map.size;
    const treeAt = (x: number, z: number): ResourceNode | null => {
      if (x < 0 || z < 0 || x >= size || z >= size) return null;
      const id = this.nodeAtTile[z * size + x];
      const n = id >= 0 ? this.nodes[id] : null;
      return n && n.kind === 'tree' ? n : null;
    };
    for (const start of this.nodes) {
      if (!start || start.kind !== 'tree' || start.grove !== undefined) continue;
      const comp: ResourceNode[] = [start];
      start.grove = 0;
      for (let i = 0; i < comp.length; i++) {
        const n = comp[i];
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
          const m = treeAt(n.tx + dx, n.tz + dz);
          if (m && m.grove === undefined) {
            m.grove = 0;
            comp.push(m);
          }
        }
      }
      for (const n of comp) n.grove = comp.length;
    }
  }

  /** Fällt träd i en skogsdunge: stammen ligger kvar tills träet är slut och går inte att bygga över. */
  forestStump(n: ResourceNode | undefined): boolean {
    return !!n && n.kind === 'tree' && !!n.felled && (n.grove ?? 1) > this.treeTuning.loneMax;
  }

  /** Trädet faller helst dit det är fritt: inte över dem som hugger och inte rakt in i andra träd eller en byggnad. */
  private fallDirection(n: ResourceNode): number {
    const at = treeRoot(n);
    const near = this.units.filter((u) => u.garrisonedIn === null && dist(u, at) < 2.4);
    const rot = this.map.objects[n.id].rot;
    let best = rot;
    let cost = Infinity;
    for (let i = 0; i < 12; i++) {
      const yaw = rot + (i / 12) * Math.PI * 2;
      const dx = Math.cos(yaw);
      const dz = -Math.sin(yaw);
      let c = i * 0.01;
      for (const [d, w] of [[0.9, 1.2], [1.6, 0.8]]) {
        const x = Math.floor(at.x + dx * d);
        const z = Math.floor(at.z + dz * d);
        if (x === n.tx && z === n.tz) continue;
        if (this.nodeAt(x, z)) c += w;
        else if (isBlocked(this.grid, x, z)) c += w * 2;
      }
      for (const u of near) {
        // Avståndet mellan enheten och stammen som den kommer att ligga.
        const ux = u.x - at.x;
        const uz = u.z - at.z;
        const t = Math.max(0, Math.min(1.8, ux * dx + uz * dz));
        c += Math.max(0, 0.75 - Math.hypot(ux - dx * t, uz - dz * t)) * 3;
      }
      if (c < cost) {
        cost = c;
        best = yaw;
      }
    }
    return best;
  }

  /** Trädet faller: ligger kvar på marken med sitt trä, men blockerar inte längre (går att gå och bygga över). */
  private fell(n: ResourceNode, owner: number): void {
    n.felled = true;
    n.lay = this.fallDirection(n);
    n.scale = this.map.objects[n.id].scale;
    // Platserna ligger nu längs stammen: de som högg ner trädet väljer nya.
    for (const u of this.units) if (u.order.type === 'gather' && u.order.nodeId === n.id) u.order.spot = undefined;
    this.nodeFelled[n.id] = 1;
    if (!this.buildingAtTile(n.tx, n.tz)) this.grid.blocked[n.tz * this.grid.size + n.tx] = 0;
    this.events.push({ type: 'felled', owner, nodeId: n.id, x: n.tx + 0.5, z: n.tz + 0.5 });
  }

  /** En byggnad placeras: fällda träd under den försvinner (träet som låg kvar går förlorat). */
  private clearFelledUnder(tx: number, tz: number, size: number): void {
    for (let z = tz; z < tz + size; z++) {
      for (let x = tx; x < tx + size; x++) {
        const n = this.nodeAt(x, z);
        if (n && n.kind === 'tree' && n.felled && n.amount > 0) this.deplete(n);
      }
    }
  }

  /** En fyndighet är slut: den försvinner och rutan blir fri. */
  private deplete(n: ResourceNode): void {
    n.amount = 0;
    this.nodeAmount[n.id] = 0;
    const i = n.tz * this.grid.size + n.tx;
    if (!this.buildingAtTile(n.tx, n.tz)) this.grid.blocked[i] = 0;
    this.events.push({ type: 'depleted', nodeId: n.id });
  }

  /**
   * Bästa fyndigheten av en sort inom radien från (x, z), för villager u: nära en avlämning,
   * inte för långt att gå, utan trängsel och helst med en ledig plats (se GATHER_* i defs). Bara fyndigheter med en fri sida.
   */
  private pickNode(
    u: { owner: number; x: number; z: number },
    kind: NodeKind,
    x: number,
    z: number,
    radius: number,
    exclude = -1,
    accept?: (n: ResourceNode) => boolean,
  ): ResourceNode | undefined {
    const resource = NODE_TYPES[kind].resource;
    const drops: FootprintRect[] = [];
    for (const o of this.map.objects) if (o.kind === 'townCenter' && o.owner === u.owner) drops.push(o);
    for (const b of this.buildings) {
      if (b.owner === u.owner && b.progress >= 1 && BUILDING_TYPES[b.kind].dropoff?.includes(resource)) drops.push(b);
    }
    const crowd = new Map<number, number>();
    const here = new Map<number, number>();
    const held = this.heldSpots();
    for (const o of this.units) {
      if (o === u || o.order.type !== 'gather') continue;
      if (o.order.phase !== 'return') here.set(o.order.nodeId, (here.get(o.order.nodeId) ?? 0) + 1);
      if (o.owner !== u.owner) continue;
      crowd.set(o.order.nodeId, (crowd.get(o.order.nodeId) ?? 0) + 1);
    }
    let best: ResourceNode | undefined;
    let bs = Infinity;
    // Bästa som är full: tas bara när ingen har plats (blir ingen plats ledig blir villagern ledig, se noRoom).
    let fullBest: ResourceNode | undefined;
    let fs = Infinity;
    const r = Math.ceil(radius);
    const cx = Math.floor(x);
    const cz = Math.floor(z);
    for (let tz = cz - r; tz <= cz + r; tz++) {
      for (let tx = cx - r; tx <= cx + r; tx++) {
        const n = this.nodeAt(tx, tz);
        if (!n || n.kind !== kind || n.id === exclude || (accept && !accept(n))) continue;
        const p = { x: tx + 0.5, z: tz + 0.5 };
        if ((p.x - x) ** 2 + (p.z - z) ** 2 > radius * radius) continue;
        let dDrop = drops.length ? Infinity : 0;
        for (const d of drops) dDrop = Math.min(dDrop, distToRect(p, d));
        // Redan fällda träd först (som i AoE2 hugger man färdigt det som ligger innan man fäller nästa).
        const standing = n.kind === 'tree' && !n.felled ? TREE_STANDING_PENALTY : 0;
        const score = dDrop + GATHER_TRAVEL_WEIGHT * dist(u, p) + GATHER_CROWD_PENALTY * (crowd.get(n.id) ?? 0) + standing;
        // Tie-break på id så att valet är deterministiskt.
        const better = (than: number, cur?: ResourceNode) => score < than - 1e-9 || (Math.abs(score - than) <= 1e-9 && !!cur && n.id < cur.id);
        if (!better(bs, best) || !this.hasFreeSide(tx, tz)) continue;
        if (this.nodeRoom(n, here, held) > 0) {
          bs = score;
          best = n;
        } else if (better(fs, fullBest)) {
          fs = score;
          fullBest = n;
        }
      }
    }
    return best ?? fullBest;
  }

  /** Har rutan minst en fri granne rakt intill (så att en villager kan stå där)? */
  private hasFreeSide(tx: number, tz: number): boolean {
    return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => !isBlocked(this.grid, tx + dx, tz + dz));
  }

  /** Närmaste egna avlämning för en resurs: stadshuset tar allt, annars färdiga byggnader som tar emot sorten. */
  private nearestDropoff(u: Unit, kind: ResourceKind): FootprintRect | undefined {
    let best: FootprintRect | undefined;
    let bd = Infinity;
    const consider = (r: FootprintRect) => {
      const d = distToRect(u, r);
      if (d < bd) {
        bd = d;
        best = r;
      }
    };
    for (const o of this.map.objects) if (o.kind === 'townCenter' && o.owner === u.owner) consider(o);
    for (const b of this.buildings) {
      if (b.owner === u.owner && b.progress >= 1 && BUILDING_TYPES[b.kind].dropoff?.includes(kind)) consider(b);
    }
    return best;
  }

  /** Efter att ha byggt en avlämning: börja samla närmaste passande fyndighet. */
  private autoGatherNear(u: Unit, b: Building): boolean {
    const kinds = BUILDING_TYPES[b.kind].dropoff;
    if (!kinds) return false;
    const cx = midX(b);
    const cz = midZ(b);
    let best: ResourceNode | undefined;
    let bd = Infinity;
    for (const nk of Object.keys(NODE_TYPES) as NodeKind[]) {
      if (!kinds.includes(NODE_TYPES[nk].resource)) continue;
      const n = this.pickNode(u, nk, cx, cz, 8);
      if (n) {
        const d = (n.tx + 0.5 - cx) ** 2 + (n.tz + 0.5 - cz) ** 2;
        if (d < bd) {
          bd = d;
          best = n;
        }
      }
    }
    if (!best) return false;
    this.startOrder(u, { type: 'gather', nodeId: best.id, phase: 'go' });
    return true;
  }

  /** Efter ett färdigt bygge: fortsätt automatiskt till närmaste egna ofärdiga bygge inom radien. */
  private autoBuildNear(u: Unit, finishedId: number): boolean {
    if (this.autoBuildRadius <= 0) return false;
    const cands = this.buildings
      .filter((other) => other.owner === u.owner && other.progress < 1 && other.id !== finishedId && distToRect(u, other) <= this.autoBuildRadius)
      .sort((a, b) => distToRect(u, a) - distToRect(u, b) || a.id - b.id);
    for (const next of cands) {
      const walkable = !!BUILDING_TYPES[next.kind].walkable;
      if (!this.siteRoom(next, walkable, u.owner)) continue;
      if (distToRect(u, next) <= 1 || this.pathToBuilding(u, next, walkable).length > 0) {
        this.startOrder(u, { type: 'build', buildingId: next.id });
        return true;
      }
    }
    return false;
  }

  /** Får enheten gå in i skyddet? Villagers överallt, soldater, ryttare och munkar i borgen. En munk med relik får inte. */
  canEnter(u: Unit, sh: Shelter): boolean {
    return u.owner === sh.owner && u.hp > 0 && u.garrisonedIn === null && canShelter(u.kind, sh.kind) && !this.carriedBy(u);
  }

  /** Lediga platser i skyddet. De som är på väg in räknas (utom `except`, som får en ny order). */
  shelterRoom(sh: Shelter, except: Unit[] = []): number {
    const n = this.units.filter((u) => u.garrisonedIn === sh.id || (u.order.type === 'shelter' && u.order.shelterId === sh.id && u.hp > 0 && !except.includes(u))).length;
    return Math.max(0, sh.capacity - n);
  }

  /** Närmaste egna skydd som enheten får gå in i och som har plats, räknat med dem som redan är på väg dit. */
  private nearestShelterWithRoom(u: Unit): Shelter | undefined {
    let best: Shelter | undefined;
    let bd = Infinity;
    for (const sh of this.shelters()) {
      if (!this.canEnter(u, sh) || this.shelterRoom(sh, [u]) <= 0) continue;
      const d = distToRect(u, sh);
      if (d < bd) {
        bd = d;
        best = sh;
      }
    }
    return best;
  }

  /** Sparar villagerns pågående arbete (och kö) inför skydd, så att den kan återgå dit senare. */
  private snapshotWork(u: Unit): { order: Order; queue: Order[] } | null {
    if (u.kind !== 'villager') return null;
    const o = u.order;
    const work = o.type === 'gather' || o.type === 'farm' || o.type === 'hunt' || o.type === 'build' || (o.type === 'move' && u.queue.length > 0);
    if (!work) return null;
    return { order: { ...o }, queue: u.queue.map((q) => ({ ...q })) };
  }

  /** Återupptar det senaste sparade arbetet (annars står enheten ledig). */
  private resumeSavedWork(u: Unit): void {
    const saved = u.savedWork;
    u.savedWork = null;
    u.resume = null;
    u.path = [];
    if (!saved) {
      u.queue = [];
      u.order = { type: 'idle' };
      return;
    }
    u.queue = saved.queue.map((q) => ({ ...q }));
    const o: Order = { ...saved.order };
    if (o.type === 'gather' || o.type === 'hunt') {
      if (o.phase === 'work' || (o.phase === 'return' && u.carry <= 0)) o.phase = 'go';
    } else if (o.type === 'farm') {
      if (o.phase === 'work' || (o.phase === 'return' && u.carry <= 0)) o.phase = 'go';
      const b = this.buildingById(o.buildingId);
      if (b && this.farmerOf(b, u)) {
        // Någon annan tog över åkern medan villagern var i skydd: ta en ledig åker intill.
        const other = this.freeFarm(u.owner, midX(b), midZ(b), RETASK_RADIUS, u);
        if (other) o.buildingId = other.id;
        else {
          this.nextOrder(u);
          return;
        }
      }
    }
    this.startOrder(u, o);
  }

  /** Släpper ut alla ur ett skydd, på fria rutor runt det. */
  private ungarrison(shelterId: number): void {
    this.releaseFromShelter(shelterId, false);
  }

  /** Släpper ut alla ur ett skydd; med returnToWork återgår varje villager till sitt senaste arbete. */
  private releaseFromShelter(shelterId: number, returnToWork: boolean): void {
    const sh = this.shelterById(shelterId);
    const inside = this.garrisoned(shelterId);
    inside.forEach((u, i) => {
      u.garrisonedIn = null;
      u.order = { type: 'idle' };
      u.path = [];
      if (sh) {
        // Ur borgen kommer de ut genom porten på framsidan.
        const t = nearestFreeTile(this.grid, Math.floor(midX(sh)), sh.kind === 'castle' ? sh.tz + sh.size : Math.floor(midZ(sh)));
        if (t) {
          // Lite spridning så att de inte står i varandra (knuffningen sköter resten).
          const a = i * 2.39996;
          u.x = u.px = t.x + 0.5 + Math.cos(a) * 0.25;
          u.z = u.pz = t.z + 0.5 + Math.sin(a) * 0.25;
        }
      }
      if (returnToWork) this.resumeSavedWork(u);
      else u.savedWork = null;
    });
  }

  // ---------- Produktion ----------

  private stateOf(id: number): ProducerState {
    let st = this.production.get(id);
    if (!st) {
      st = { queue: [], progress: 0, rally: null, auto: false, autoRally: null };
      this.production.set(id, st);
    }
    return st;
  }

  /** Lägger något i kön. Betalas direkt (som i AoE2); tillbaka om det tas ur kön. */
  private enqueue(p: Producer, item: QueueItem, cost: Cost): void {
    const st = this.stateOf(p.id);
    if (st.queue.length >= QUEUE_MAX) return;
    const stock = this.stock[p.owner];
    if (!canAfford(stock, cost)) return;
    for (const k of RESOURCE_KINDS) stock[k] -= cost[k] ?? 0;
    st.queue.push({ ...item, paid: { ...cost } });
  }

  private refund(owner: number, cost: Cost): void {
    for (const k of RESOURCE_KINDS) this.stock[owner][k] += cost[k] ?? 0;
  }

  private updateProduction(dt: number): void {
    for (const [id, st] of this.production) {
      const p = this.producerById(id);
      if (!p || !p.done) continue;
      // Auto-produktion: en villager i taget när kön är tom, det finns plats och maten räcker.
      // (Bara en åt gången så att resurserna inte låses i kön.)
      if (st.auto && st.queue.length === 0 && p.kind === 'townCenter' && this.popUsed(p.owner) < this.popCap(p.owner)) {
        this.enqueue(p, { unit: 'villager', auto: true }, UNIT_TYPES.villager.cost);
      }
      const item = st.queue[0];
      if (!item) continue;
      // Fullt i befolkningen: enheten väntar (forskning går ändå).
      if (item.unit && this.popUsed(p.owner) >= this.popCap(p.owner)) continue;
      st.progress += dt * this.tuning.train * (item.unit ? this.trainMult(p.owner, p.kind) : 1);
      const time = item.unit ? UNIT_TYPES[this.trainKind(p.owner, item.unit)].trainTime : TECHS[item.tech!].time;
      // Testläget: klart direkt (en sak per tick). Auto-produktionen går i vanlig takt – annars
      // fylls kartan med villagers på några sekunder.
      // Står något eget i kön bakom auto-villagern blir den också klar direkt.
      if (this.cheat(p.owner, 'instant') && (!item.auto || st.queue.some((q) => !q.auto))) st.progress = time;
      if (st.progress < time) continue;
      st.queue.shift();
      st.progress = 0;
      if (item.unit) this.spawnFrom(p, st, this.trainKind(p.owner, item.unit));
      else this.completeTech(p.owner, item.tech!);
    }
  }

  /** En uppgradering är klar: epok, hälsa (vävstol ger också villagers som redan finns mer hälsa). */
  private completeTech(owner: number, tech: TechId): void {
    const t = TECHS[tech];
    const before = new Map<UnitKind, number>();
    for (const u of this.units) if (u.owner === owner && !before.has(u.kind)) before.set(u.kind, this.stats(owner, u.kind).hp);
    this.techs[owner].add(tech);
    this.statsCache.clear();
    this.structureCache.clear();
    for (const u of this.units) {
      if (u.owner !== owner) continue;
      const old = before.get(u.kind) ?? 0;
      // Linjeuppgradering (som i AoE2): enheten byter typ – modell, namn och värden. Skadan den tagit följer med.
      if (t.upgrade && u.kind === t.upgrade.from) u.kind = t.upgrade.to;
      const gain = this.stats(owner, u.kind).hp - old;
      if (gain > 0) u.hp += gain;
    }
    if (t.advance) {
      this.age[owner] = t.advance;
      this.events.push({ type: 'ageUp', owner, age: t.advance });
    } else {
      this.events.push({ type: 'researched', owner, tech });
    }
  }

  /** Ny enhet vid byggnaden; går till samlingsplatsen (villagers på en fyndighet börjar samla). */
  private spawnFrom(p: Producer, st: ProducerState, kind: UnitKind): void {
    const cx = midX(p);
    const cz = midZ(p);
    // Ut på den sida som vetter mot samlingsplatsen, annars framsidan (+z, mot kameran).
    const r = st.rally;
    let ax = 0;
    let az = 1;
    if (r) {
      const l = Math.hypot(r.x - cx, r.z - cz);
      if (l > 0.01) {
        ax = (r.x - cx) / l;
        az = (r.z - cz) / l;
      }
    }
    const t = nearestFreeTile(this.grid, Math.floor(cx + ax * (p.size / 2 + 0.6)), Math.floor(cz + az * (p.size / 2 + 0.6)));
    if (!t) return;
    const u = this.spawnUnit(kind, p.owner, t.x + 0.5, t.z + 0.5);
    u.facing = Math.atan2(ax, az);
    if (!r && kind === 'villager' && st.autoRally) {
      // Smart auto-samlingsplats: närmaste säkra fyndighet av vald sort, nära en avlämning.
      const t = this.pickAutoRally(u, st.autoRally, cx, cz);
      if (t?.hunt) this.startOrder(u, { type: 'hunt', targetId: t.hunt.id, phase: 'go' });
      else if (t?.farm) this.startOrder(u, { type: 'farm', buildingId: t.farm.id, phase: 'go' });
      else if (t?.node) this.startOrder(u, { type: 'gather', nodeId: t.node.id, phase: 'go' });
      else this.events.push({ type: 'autoRallyMiss', owner: p.owner, resource: st.autoRally, x: u.x, z: u.z });
      return;
    }
    if (!r) return;
    if (kind === 'villager' && r.huntId != null) {
      // Samlingsplats på ett djur: slakta/jaga det, eller nästa får/kadaver i närheten när det är slut.
      const a = this.unitById(r.huntId);
      const target = a && this.huntable(a) && (a.carcass || a.kind !== 'boar') ? a : this.nextHuntTarget(p.owner, r.x, r.z, HUNT_RALLY_RADIUS, a?.kind);
      if (target) {
        this.startOrder(u, { type: 'hunt', targetId: target.id, phase: 'go' });
        return;
      }
    }
    if (kind === 'villager' && r.farmId != null) {
      const f = this.buildings.find((b) => b.id === r.farmId && b.kind === 'farm' && b.owner === p.owner);
      if (f && !this.units.some((v) => v.order.type === 'farm' && v.order.buildingId === f.id)) {
        this.startOrder(u, { type: 'farm', buildingId: f.id, phase: 'go' });
        return;
      }
    }
    const n = r.nodeId !== null ? this.nodes[r.nodeId] : null;
    if (kind === 'villager' && n) {
      const target = n.amount > 0 && this.nodeRoom(n) > 0 ? n : this.likeNode(u, n);
      if (target) {
        this.startOrder(u, { type: 'gather', nodeId: target.id, phase: 'go' });
        return;
      }
    }
    this.startOrder(u, { type: 'move', x: r.x, z: r.z, attackMove: false });
  }

  /**
   * Bästa fyndigheten av en resurs inom AUTO_RALLY_RADIUS från stadshuset, utan synliga fiendesoldater
   * inom AUTO_RALLY_DANGER rutor ("säker radie").
   */
  private pickAutoRally(
    u: { owner: number; x: number; z: number },
    res: ResourceKind,
    cx: number,
    cz: number,
  ): { farm?: Building; node?: ResourceNode; hunt?: Unit } | undefined {
    const threats = this.units.filter(
      (e) => e.owner !== u.owner && e.kind !== 'dummy' && isMilitary(e.kind) && e.garrisonedIn === null && e.hp > 0 && this.visibleTo(u.owner, e.x, e.z),
    );
    const safe = (n: ResourceNode) => {
      const p = { x: n.tx + 0.5, z: n.tz + 0.5 };
      return !threats.some((e) => dist(e, p) <= AUTO_RALLY_DANGER);
    };
    // Mat: kadaver och egna får vid stadshuset först (som i AoE2:s början), sedan en ledig åker,
    // sist bärbuskar (de tar slut, åkrarna sås om).
    if (res === 'food') {
      const hunt = this.nextHuntTarget(u.owner, cx, cz, HUNT_RALLY_RADIUS, 'sheep', -1, (t) => !threats.some((e) => dist(e, t) <= AUTO_RALLY_DANGER));
      if (hunt) return { hunt };
      const farm = this.freeFarm(u.owner, cx, cz, AUTO_RALLY_RADIUS, undefined, (b) => {
        const p = { x: midX(b), z: midZ(b) };
        return !threats.some((e) => dist(e, p) <= AUTO_RALLY_DANGER);
      });
      if (farm) return { farm };
    }
    let best: ResourceNode | undefined;
    let bd = Infinity;
    for (const nk of Object.keys(NODE_TYPES) as NodeKind[]) {
      if (NODE_TYPES[nk].resource !== res) continue;
      const n = this.pickNode(u, nk, cx, cz, AUTO_RALLY_RADIUS, -1, safe);
      if (!n) continue;
      const d = (n.tx + 0.5 - cx) ** 2 + (n.tz + 0.5 - cz) ** 2;
      if (d < bd) {
        bd = d;
        best = n;
      }
    }
    return best ? { node: best } : undefined;
  }

  // ---------- Marknaden ----------

  private trade(owner: number, res: Tradeable, action: 'buy' | 'sell'): void {
    const hasMarket = this.buildings.some((b) => b.owner === owner && b.kind === 'market' && b.progress >= 1);
    if (!hasMarket) return;
    const stock = this.stock[owner];
    const price = this.marketPrices[res];
    if (action === 'buy') {
      const cost = marketBuyPrice(price);
      if (stock.gold < cost) return;
      stock.gold -= cost;
      stock[res] += TRADE_AMOUNT;
      this.marketPrices[res] = Math.min(MARKET_PRICE_MAX, price + MARKET_PRICE_STEP);
    } else {
      if (stock[res] < TRADE_AMOUNT) return;
      stock[res] -= TRADE_AMOUNT;
      stock.gold += marketSellPrice(price);
      this.marketPrices[res] = Math.max(MARKET_PRICE_MIN, price - MARKET_PRICE_STEP);
    }
  }

  // ---------- Strid ----------

  /** Skada från a på t: max(1, skada − rustning) + klassbonus, gånger höjdbonus. */
  private damageFor(a: Unit, t: Unit): number {
    if (UNIT_TYPES[t.kind].deployedArmor && t.deploy >= 1) return this.siegeDamage(a.kind, this.stats(a.owner, a.kind).damage, t);
    const hu = heightAt(this.map, a.x, a.z);
    const ht = heightAt(this.map, t.x, t.z);
    const height = hu - ht >= HEIGHT_BONUS_MIN_DIFF ? HEIGHT_BONUS_FACTOR : 1;
    return hitDamage(a.kind, this.stats(a.owner, a.kind).damage, t.kind, this.stats(t.owner, t.kind)) * height * this.tuning.damage;
  }

  /** Skada från ett belägringsvapen (sten eller bult) mot en enhet: rustning och klassbonus räknas vid träffen. */
  private siegeDamage(shooter: UnitKind | 'cannon', attack: number, t: Unit): number {
    let s = this.stats(t.owner, t.kind);
    const up = UNIT_TYPES[t.kind].deployedArmor;
    if (up && t.deploy >= 1) s = { ...s, meleeArmor: up.melee, pierceArmor: up.pierce };
    if (shooter === 'cannon') return Math.max(1, attack - s.meleeArmor);
    return hitDamage(shooter, attack, t.kind, s) * this.tuning.damage;
  }

  /** Kan träffas av en sten eller bult: lever, står ute (inte i ett skydd) och är inget kadaver. */
  private hittable(t: Unit): boolean {
    return t.hp > 0 && !t.carcass && t.garrisonedIn === null;
  }

  private hit(t: Unit, damage: number, from?: Unit, fromOwner?: number): void {
    t.hp -= damage;
    t.lastHitAt = this.time;
    const attacker = from ? from.owner : fromOwner;
    if (attacker !== undefined && attacker !== t.owner && t.owner >= 0 && attacker >= 0) {
      if (this.time - (this.lastAttackAlert[t.owner] ?? -1e9) >= UNDER_ATTACK_SECONDS) {
        this.lastAttackAlert[t.owner] = this.time;
        this.events.push({ type: 'underAttack', owner: t.owner, x: t.x, z: t.z, villager: t.kind === 'villager' });
      }
      if (t.hp <= 0 && !isAnimal(t.kind)) {
        this.kills[attacker] = (this.kills[attacker] ?? 0) + 1;
        this.killValue[attacker] = (this.killValue[attacker] ?? 0) + costValue(UNIT_TYPES[t.kind].cost);
      }
    }
    if (!from || t.hp <= 0) return;
    if (t.kind === 'deer') {
      // Hjorten springer iväg när den träffas.
      t.fleeFrom = { x: from.x, z: from.z };
      t.fleeUntil = this.time + DEER_FLEE_SECONDS;
    } else if (t.kind === 'boar') {
      // Vildsvinet vänder sig mot den som anföll (om det inte redan jagar någon som lever).
      const cur = t.order.type === 'attack' ? this.unitById(t.order.targetId) : undefined;
      if (!cur || cur.hp <= 0 || cur.garrisonedIn !== null) {
        t.chaseFrom = { x: t.x, z: t.z };
        t.order = { type: 'attack', targetId: from.id, auto: true };
        t.path = [];
        t.repathTimer = 0;
      }
    }
  }

  /**
   * Påbörjade närstridsslag som är klara landar, oavsett var målet står nu (slaget fullföljs).
   * Alla slag som är klara samma tick landar samtidigt, så att två som slår varandra båda träffar
   * (annars skulle ordningen i enhetslistan avgöra vem som hinner först).
   */
  private landSwings(): void {
    const due = this.units.filter((u) => u.swing && this.time >= u.swing.at && u.hp > 0 && u.garrisonedIn === null);
    for (const u of due) {
      const id = u.swing!.targetId;
      const t = this.unitById(id);
      u.swing = null;
      if (!t) this.hitStructure(id, this.damageToStructure(u.owner, u.kind, id, this.crewAttack(u)), u.owner);
      if (t && t.hp > 0 && !t.carcass && t.garrisonedIn === null) this.hit(t, this.damageFor(u, t), u);
      if (UNIT_TYPES[u.kind].blast) this.ramBlast(u, id);
    }
  }

  /** Pilvärdena för en sorts skydd (stadshus, borg eller torn). */
  private arrowTuning(kind: ProducerKind | undefined): World['towerArrowTuning'] {
    return kind === 'townCenter' ? this.tcArrowTuning : kind === 'castle' ? this.castleArrowTuning : this.towerArrowTuning;
  }

  /** Räckvidden för en byggnads pilar från väggen, med ägarens piluppgraderingar. */
  arrowRange(owner: number, kind: ProducerKind): number {
    return (kind === 'bombardTower' ? this.cannonTuning : this.arrowTuning(kind)).range + this.towerTechBonus(owner, kind).range;
  }

  /**
   * Pilarna från en sorts byggnad för infopanelen: grundvärden, smedjans tillägg och antal pilar.
   * null = byggnaden skjuter inte.
   */
  arrowInfo(owner: number, kind: ProducerKind): { damage: number; range: number; upDamage: number; upRange: number; base: number; max: number; reload: number } | null {
    const up = this.towerTechBonus(owner, kind);
    if (kind === 'bombardTower') return { damage: this.cannonTuning.damage, range: this.cannonTuning.range, upDamage: up.attack, upRange: up.range, base: 1, max: 1, reload: this.cannonTuning.reload };
    if (kind !== 'townCenter' && kind !== 'castle' && kind !== 'tower') return null;
    const t = this.arrowTuning(kind);
    return { damage: t.damage, range: t.range, upDamage: up.attack, upRange: up.range, base: t.base, max: t.max, reload: t.reload };
  }

  /** Hur många pilar ett skydd (stadshus, färdigt torn eller borg) skjuter per salva just nu. */
  tcArrows(shelterId: number): number {
    const kind = shelterId < 0 ? 'townCenter' : this.buildingById(shelterId)?.kind;
    if (kind === 'bombardTower') return 1; // en kula, oavsett vilka som är inne
    const t = this.arrowTuning(kind);
    let inside = 0;
    for (const u of this.units) if (u.garrisonedIn === shelterId && addsArrow(u.kind)) inside++;
    return Math.min(t.max, t.base + inside * t.perVillager);
  }

  /** Kan byggnaden skjuta just nu, eller strax (en villager är på väg in)? */
  canShoot(shelterId: number): boolean {
    const sh = this.shelterById(shelterId);
    if (!sh || !this.arrowInfo(sh.owner, sh.kind) || this.arrowTuning(sh.kind).max <= 0) return false;
    return this.tcArrows(sh.id) > 0 || this.units.some((u) => addsArrow(u.kind) && u.order.type === 'shelter' && u.order.shelterId === sh.id);
  }

  /** Hur många rutor utanför byggnadens pilräckvidd enheten står (0 eller mindre = inom räckhåll). */
  beyondArrows(shelterId: number, u: Unit): number {
    const sh = this.shelterById(shelterId);
    return sh ? distToRect(u, sh) - UNIT_TYPES[u.kind].radius - this.arrowRange(sh.owner, sh.kind) : Infinity;
  }

  /** Målet som ägaren har pekat ut för byggnadens pilar, om något. */
  aimOf(shelterId: number): Unit | undefined {
    const a = this.aims.get(shelterId);
    const t = a && this.unitById(a.targetId);
    return t && this.hittable(t) ? t : undefined;
  }

  /** Skydden som har ett utpekat mål. */
  aimingShelters(owner: number): number[] {
    return [...this.aims.keys()].filter((id) => this.shelterById(id)?.owner === owner);
  }

  /** Det utpekade målet om det går att skjuta på nu. Glömmer mål som är borta, eller utom räckhåll för länge. */
  private readyAim(sh: Shelter): Unit | undefined {
    const a = this.aims.get(sh.id);
    if (!a) return undefined;
    const t = this.unitById(a.targetId);
    if (!t || !this.hittable(t) || t.owner === sh.owner) {
      this.aims.delete(sh.id);
      return undefined;
    }
    if (this.tcArrows(sh.id) > 0 && this.beyondArrows(sh.id, t) <= 0 && this.visibleTo(sh.owner, t.x, t.z)) {
      a.at = this.time;
      return t;
    }
    if (this.time - a.at > this.aimTuning.patience) this.aims.delete(sh.id);
    return undefined;
  }

  /**
   * Uppgraderingarna för byggnader som skjuter: smedjans pilar (+1 skada och +1 räckvidd per steg, stadshuset bara
   * skadan), krutlära (+1 skada), och för torn också nivån (vakttorn, kastal) och skottgluggarna.
   */
  private towerTechBonus(owner: number, kind: ProducerKind): { attack: number; range: number } {
    let attack = 0;
    let range = 0;
    if (kind === 'tower') {
      const techs = this.techs[owner] ?? NO_TECHS;
      const level = towerLevel(techs);
      attack += TOWER_LEVELS[level].damage + techSum(techs, (t) => t.towerAttack?.[level]);
    }
    for (const id of this.techs[owner] ?? []) {
      const td = TECHS[id];
      if (!td.classes?.includes('archer')) continue;
      attack += td.attack ?? 0;
      range += td.range ?? 0;
    }
    // Stadshuset får skadan men inte räckvidden (som i AoE2 DE).
    return { attack, range: kind === 'townCenter' ? 0 : range };
  }

  /**
   * Stadshus (med villagers inne), färdiga torn och borgar skjuter pilar mot närmaste synliga fiende inom räckhåll.
   * Har ägaren pekat ut ett mål skjuts det först (även vildsvin och hjortar, som annars lämnas i fred).
   * Borgen har så många pilar att de som inte behövs för det första målet går vidare till nästa.
   * Ingen minsta räckvidd: även fiender som står direkt intill väggen beskjuts.
   * Pilarna utgår från taket/torntoppen (nära mitten), så de alltid syns tydligt även på helt nära håll,
   * och skadan skalas inte ner av stridstempot.
   */
  private updateTownCenterArrows(dt: number): void {
    for (const sh of this.shelters()) {
      if (sh.kind === 'bombardTower') {
        this.updateCannon(sh, dt);
        continue;
      }
      const isTc = sh.id < 0;
      const t = this.arrowTuning(sh.kind);
      const aim = this.readyAim(sh);
      const cd = (this.tcArrowCooldown.get(sh.id) ?? 0) - dt;
      if (cd > 0) {
        this.tcArrowCooldown.set(sh.id, cd);
        continue;
      }
      const n = this.tcArrows(sh.id);
      if (n <= 0) {
        this.tcArrowCooldown.set(sh.id, 0);
        continue;
      }
      const bonus = this.towerTechBonus(sh.owner, sh.kind);
      // Hett beck: mer skada på dem som står intill väggen.
      const foot = isTc ? 0 : techSum(this.techs[sh.owner] ?? NO_TECHS, (x) => x.footDamage);
      const range = this.arrowRange(sh.owner, sh.kind);
      const attack = t.damage + bonus.attack;
      // Pilarna utgår från husets mitt (stadshusets hus står i hörnet).
      const house = solidPart(sh);
      const cx = midX(house);
      const cz = midZ(house);
      const inRange: { e: Unit; d: number }[] = [];
      for (const e of this.units) {
        if (e.owner === sh.owner || e.owner < 0 || e.hp <= 0 || e.carcass || e.garrisonedIn !== null) continue;
        if (isAnimal(e.kind) || e.kind === 'dummy') continue;
        // Avstånd från byggnadens vägg (ingen minsta räckvidd – även d <= 0 träffas).
        const d = distToRect(e, sh) - UNIT_TYPES[e.kind].radius;
        if (d > range || !this.visibleTo(sh.owner, e.x, e.z)) continue;
        inRange.push({ e, d });
      }
      inRange.sort((p, q) => p.d - q.d); // stabil: lika långt bort = ordningen i enhetslistan
      if (aim) {
        const at = inRange.findIndex((r) => r.e === aim);
        if (at >= 0) inRange.splice(at, 1);
        inRange.unshift({ e: aim, d: 0 });
      }
      const best = inRange[0]?.e;
      if (!best) {
        this.tcArrowCooldown.set(sh.id, 0);
        continue;
      }
      const dmgTo = (e: Unit) => {
        const armor = UNIT_TYPES[e.kind].deployedArmor && e.deploy >= 1 ? UNIT_TYPES[e.kind].deployedArmor!.pierce : this.stats(e.owner, e.kind).pierceArmor;
        return Math.max(1, attack - armor) + (foot && distToRect(e, sh) - UNIT_TYPES[e.kind].radius <= FOOT_REACH ? foot : 0);
      };
      // Ett mål per pil. Stadshus och torn: alla på det första (det utpekade, annars den närmaste). Borgen: så många
      // som dödar det första, sedan nästa. Blir det pilar över får det första resten.
      const targets: Unit[] = [];
      if (sh.kind === 'castle') {
        for (const { e } of inRange) {
          for (let k = Math.ceil(e.hp / dmgTo(e)); k > 0 && targets.length < n; k--) targets.push(e);
          if (targets.length >= n) break;
        }
      }
      while (targets.length < n) targets.push(best);
      const d = Math.hypot(best.x - cx, best.z - cz) || 1;
      const ux = (best.x - cx) / d;
      const uz = (best.z - cz) / d;
      const spacing = Math.min(0.32, (house.size * 0.6) / Math.max(1, n));
      const fromY = isTc ? 2.4 : sh.kind === 'castle' ? 4.6 : 2.7;
      for (let i = 0; i < n; i++) {
        // Pilarna utgår från byggnadens mitt/tak och sprids ut längs bredden mot målet.
        const side = (i - (n - 1) / 2) * spacing;
        const x = cx - uz * side;
        const z = cz + ux * side;
        this.projectiles.push({
          id: this.nextId++, owner: sh.owner, x, z, px: x, pz: z, fromX: x, fromZ: z, fromY,
          targetId: targets[i].id, damage: dmgTo(targets[i]), speed: TC_ARROW_SPEED, shooter: 'archer', shooterId: -1,
          ...this.aimAt(sh.owner, x, z, targets[i], attack),
        });
      }
      this.tcArrowCooldown.set(sh.id, t.reload);
    }
  }

  private updateProjectiles(dt: number): void {
    const keep: Projectile[] = [];
    this.impacts = this.impacts.filter((i) => this.time - i.time < IMPACT_SECONDS);
    for (const p of this.projectiles) {
      p.px = p.x;
      p.pz = p.z;
      if (p.wait) {
        // Blidans arm är på väg över: stenen har inte släppt än.
        p.wait = Math.max(0, p.wait - dt);
        keep.push(p);
        continue;
      }
      if (p.mode === 'ground') {
        // Katapultsten: till nedslagspunkten, sedan skada på alla inom radien (hälften i kanten).
        const gx = p.tx!;
        const gz = p.tz!;
        const d = Math.hypot(gx - p.x, gz - p.z);
        const step = p.speed * dt;
        if (d > step) {
          p.x += ((gx - p.x) / d) * step;
          p.z += ((gz - p.z) / d) * step;
          keep.push(p);
          continue;
        }
        p.x = gx;
        p.z = gz;
        const radius = p.radius ?? this.siegeTuning.splash;
        const from = this.unitById(p.shooterId);
        if (p.shooter !== 'cannon') this.stoneOnStructures(p, gx, gz, radius);
        for (const t of this.units) {
          if (!this.hittable(t)) continue;
          if (t.owner === p.owner && (p.shooter === 'cannon' || !this.siegeTuning.friendlyFire)) continue;
          const r = Math.hypot(t.x - gx, t.z - gz) - UNIT_TYPES[t.kind].radius;
          if (r > radius) continue;
          const falloff = r <= radius / 2 ? 1 : 1 - (r - radius / 2) / radius;
          this.hit(t, this.siegeDamage(p.shooter, p.damage, t) * falloff, t.owner === p.owner ? undefined : from, t.owner === p.owner ? undefined : p.owner);
        }
        this.impacts.push({ x: gx, z: gz, radius, time: this.time, hot: p.hot });
        continue;
      }
      if (p.mode === 'bolt') {
        // Ballistabult: rakt fram, skadar varje fiende den passerar (en gång var).
        const step = Math.min(p.speed * dt, p.left!);
        const ax = p.x;
        const az = p.z;
        p.x += p.dx! * step;
        p.z += p.dz! * step;
        p.left! -= step;
        const from = this.unitById(p.shooterId);
        for (const t of this.units) {
          if (t.owner === p.owner || !this.hittable(t) || p.hits!.includes(t.id)) continue;
          if (t.owner === GAIA && t.id !== p.targetId) continue; // djur träffas bara om de var målet
          if (distToSegment(t.x, t.z, ax, az, p.x, p.z) > UNIT_TYPES[t.kind].radius + BOLT_WIDTH) continue;
          p.hits!.push(t.id);
          this.hit(t, this.siegeDamage(p.shooter, p.damage, t), from, p.owner);
        }
        this.boltOnStructures(p, ax, az);
        if (p.left! > 0) keep.push(p);
        continue;
      }
      if (p.mode === 'aim') {
        if (this.flyAimed(p, dt)) keep.push(p);
        continue;
      }
      const t = this.unitById(p.targetId);
      if (!t) {
        // En byggnad som mål: pilen träffar väggen.
        if (this.flyAtStructure(p, dt)) keep.push(p);
        continue;
      }
      if (t.hp <= 0 || t.garrisonedIn !== null) continue; // målet borta: pilen försvinner
      const d = Math.hypot(t.x - p.x, t.z - p.z);
      const step = p.speed * dt;
      if (d <= step) {
        this.hit(t, p.damage, this.unitById(p.shooterId), p.owner);
        continue;
      }
      p.x += ((t.x - p.x) / d) * step;
      p.z += ((t.z - p.z) / d) * step;
      keep.push(p);
    }
    this.projectiles = keep;
  }

  // ---------- Riva, laga och omvända ----------

  /** Dags för enheten att leta (utspritt över tickarna, så att inte alla letar samtidigt)? */
  private lookNow(u: Unit, every: number): boolean {
    return (this.ticks + u.id) % every === 0;
  }

  /** Skada per träff från en enhetstyp mot en byggnad (0 om byggnaden inte finns). */
  damageToStructure(owner: number, kind: UnitKind, id: number, extra = 0): number {
    const s = this.producerById(id);
    if (!s || !canRaze(kind)) return 0;
    return structureDamage(kind, this.stats(owner, kind).damage, this.techs[owner] ?? NO_TECHS, s.kind, this.structureStats(s.owner, s.kind), extra) * this.tuning.damage;
  }

  /** Skada på en byggnad. Den faller i slutet av ticken om hälsan är slut (updateStructures). */
  private hitStructure(id: number, damage: number, by: number): void {
    if (!this.structureTuning.enabled || damage <= 0) return;
    const s = this.producerById(id);
    if (!s || s.owner === by) return;
    const w = this.wounds.get(id) ?? { damage: 0, at: 0, by: -1 };
    w.damage += damage * this.structureTuning.damage;
    w.at = this.time;
    w.by = by;
    this.wounds.set(id, w);
    if (s.owner >= 0 && by >= 0 && this.time - (this.lastAttackAlert[s.owner] ?? -1e9) >= UNDER_ATTACK_SECONDS) {
      this.lastAttackAlert[s.owner] = this.time;
      this.events.push({ type: 'underAttack', owner: s.owner, x: midX(s), z: midZ(s), villager: false, building: true });
    }
  }

  /** Byggnader utan hälsa kvar faller, och gammal bråte försvinner. */
  private updateStructures(): void {
    for (const [id, w] of [...this.wounds]) {
      const s = this.producerById(id);
      if (!s) this.wounds.delete(id);
      else if (this.structureHp(id).hp <= 0) this.destroyStructure(s, w.by);
    }
    if (this.ruins.length > 0) this.ruins = this.ruins.filter((r) => this.time - r.time < RUIN_SECONDS);
  }

  private destroyStructure(s: Producer, by: number): void {
    const b = this.buildingById(s.id);
    if (b) {
      this.emptyBuilding(b);
      this.buildings = this.buildings.filter((o) => o !== b);
    } else {
      // Stadshus: ett objekt på kartan. Platsen i listan måste finnas kvar (index = id), så den blir en ruin.
      this.ungarrison(s.id);
      this.refundQueue(s.id, s.owner);
      this.production.delete(s.id);
      this.tcArrowCooldown.delete(s.id);
      this.aims.delete(s.id);
      this.map.objects[-s.id - 1].kind = 'ruin';
    }
    this.freeFootprint(s);
    if (!BUILDING_TYPES[s.kind].walkable) this.ruins.push({ tx: s.tx, tz: s.tz, size: s.size, gateAxis: s.gateAxis, kind: s.kind, time: this.time });
    this.events.push({ type: 'razed', owner: s.owner, by, kind: s.kind, x: midX(s), z: midZ(s), size: s.size });
  }

  /** Ser ägaren någon del av byggnaden (mitten eller den sida som är närmast punkten)? */
  private seesStructure(owner: number, s: FootprintRect, from: { x: number; z: number }): boolean {
    if (this.visibleTo(owner, midX(s), midZ(s))) return true;
    if (s.gateAxis) return tilesOf(s).some((t) => this.visibleTo(owner, t.x + 0.5, t.z + 0.5));
    return this.visibleTo(owner, Math.max(s.tx, Math.min(s.tx + s.size - 0.01, from.x)), Math.max(s.tz, Math.min(s.tz + s.size - 0.01, from.z)));
  }

  /**
   * Närmaste fiendebyggnad som enheten kan riva på egen hand inom så här många rutor. Murar, portar och åkrar
   * lämnas (murar rivs bara om de stänger vägen, se breach), och det vapnet knappt biter på hoppas över.
   */
  private razeTarget(u: Unit, radius: number): Producer | undefined {
    if (!this.structureTuning.enabled || !this.structureTuning.autoRaze) return undefined;
    const def = UNIT_TYPES[u.kind];
    let best: Producer | undefined;
    let bd = Infinity;
    for (const s of this.structures()) {
      if (s.owner === u.owner || s.owner < 0 || s.kind === 'farm' || BUILDING_TYPES[s.kind].wall || BUILDING_TYPES[s.kind].gate) continue;
      const edge = distToRect(u, solidPart(s)) - def.radius;
      if (edge > radius || edge >= bd || (def.minRange && edge < def.minRange)) continue;
      if (!this.seesStructure(u.owner, s, u) || this.damageToStructure(u.owner, u.kind, s.id) < RAZE_MIN_DAMAGE * this.tuning.damage) continue;
      bd = edge;
      best = s;
    }
    return best;
  }

  /** Rivningen är klar: tillbaka till anfall-gå, nästa i kön, eller nästa byggnad i närheten. */
  private razeDone(u: Unit): void {
    const r = u.resume;
    if (r && r.type !== 'idle') {
      u.resume = null;
      this.startOrder(u, r);
      return;
    }
    if (u.queue.length === 0 && u.stance !== 'standGround') {
      // Blidan tar nästa den når utan att packa ihop.
      const next = this.razeTarget(u, UNIT_TYPES[u.kind].deploys ? this.stats(u.owner, u.kind).range : RAZE_NEXT_RADIUS);
      if (next) {
        this.startOrder(u, { type: 'raze', buildingId: next.id, auto: true });
        return;
      }
    }
    this.nextOrder(u);
  }

  /** Byggnaden går inte att nå: fortsätt med anfall-gå om det var på väg någonstans, annars nästa i kön. */
  private razeGiveUp(u: Unit): void {
    const r = u.resume;
    u.resume = null;
    if (r && r.type !== 'idle') this.startOrder(u, r);
    else this.nextOrder(u);
  }

  /** Så långt bort river enheten byggnader på egen hand under anfall-gå: följer hållningen. Står den kvar rivs bara det den når. */
  private razeRadius(u: Unit): number {
    const range = this.stats(u.owner, u.kind).range;
    if (u.stance === 'standGround') return range >= 1 ? range : UNIT_TYPES[u.kind].onlyStructures ? RAM_REACH : BUILD_REACH;
    return UNIT_TYPES[u.kind].deploys ? Math.max(range, this.aggroRadius(u)) : this.aggroRadius(u);
  }

  /** Riv en fiendebyggnad (se Order 'raze'). */
  private updateRaze(u: Unit, o: Extract<Order, { type: 'raze' }>, dt: number): void {
    const def = UNIT_TYPES[u.kind];
    // På egen hand: en fiende i närheten går före byggnaden.
    if (o.auto && this.aggroRadius(u) > 0) {
      const e = this.nearestEnemy(u, this.aggroRadius(u));
      if (e) {
        this.engage(u, e, u.resume ?? o);
        return;
      }
    }
    const s = this.producerById(o.buildingId);
    if (!s || s.owner === u.owner) {
      this.razeDone(u);
      return;
    }
    const rect = solidPart(s);
    const cx = midX(rect);
    const cz = midZ(rect);
    const range = this.stats(u.owner, u.kind).range;
    // Murbräckan måste ända fram, så att stocken når väggen.
    const reach = range >= 1 ? range + 0.05 : def.onlyStructures ? RAM_REACH : BUILD_REACH;
    const edge = distToRect(u, rect) - def.radius;
    if (def.minRange && edge < def.minRange) {
      // För nära för belägringsvapnet: backa rakt ut från byggnaden.
      if (u.path.length === 0) {
        const d = Math.hypot(u.x - cx, u.z - cz) || 1;
        const out = def.minRange + def.radius + rect.size * 0.75 + 0.5;
        const lim = this.map.size - 0.5;
        u.path = findPath(this.gridOf(u.owner), u.x, u.z, Math.max(0.5, Math.min(lim, cx + ((u.x - cx) / d) * out)), Math.max(0.5, Math.min(lim, cz + ((u.z - cz) / d) * out))) ?? [];
        if (u.path.length === 0) {
          this.razeGiveUp(u);
          return;
        }
      }
      this.followPath(u, dt);
      return;
    }
    if (edge <= reach) {
      u.path = [];
      u.facing = Math.atan2(cx - u.x, cz - u.z);
      if (def.deploys && !this.deployed(u, dt)) return;
      if (def.onlyStructures) {
        // Stocken slår rakt mot den del av väggen som är närmast.
        const p = nearestIn(rect, u);
        if (dist(p, u) > 0.05) u.facing = Math.atan2(p.x - u.x, p.z - u.z);
      }
      if (u.cooldown === 0) this.strikeStructure(u, s, cx, cz);
      return;
    }
    if (o.auto && u.stance === 'standGround') {
      this.razeGiveUp(u);
      return;
    }
    u.repathTimer -= dt;
    if (u.path.length === 0 && u.repathTimer <= 0) {
      u.path = this.pathToRaze(u, o.buildingId, rect, !!BUILDING_TYPES[s.kind].walkable);
      u.repathTimer = 0.6;
      if (u.path.length === 0) {
        // Ingen väg fram: slå hål i muren som stänger, annars ge upp.
        if (!this.breach(u, { x: cx, z: cz }, o, o.auto)) this.razeGiveUp(u);
        return;
      }
    }
    this.followPath(u, dt);
  }

  /** Vägen fram till en byggnad som ska rivas. Närstrid sprider ut sig: rutor där två redan står och slår hoppas över. */
  private pathToRaze(u: Unit, id: number, rect: FootprintRect, walkable: boolean): Point[] {
    if (this.stats(u.owner, u.kind).range < 1 && !walkable) {
      const crowd = new Map<number, number>();
      for (const v of this.units) {
        if (v === u || v.order.type !== 'raze' || v.order.buildingId !== id || v.path.length > 0 || v.hp <= 0) continue;
        const i = Math.floor(v.z) * this.grid.size + Math.floor(v.x);
        crowd.set(i, (crowd.get(i) ?? 0) + 1);
      }
      const free = tilesAround(rect).sides.filter((t) => (crowd.get(t.z * this.grid.size + t.x) ?? 0) < (UNIT_TYPES[u.kind].onlyStructures ? 1 : 2));
      const way = findPathToAny(this.gridOf(u.owner), u.x, u.z, free);
      if (way) return way;
    }
    return this.pathToBuilding(u, rect, walkable);
  }

  /** Ett slag eller skott mot en byggnad. */
  private strikeStructure(u: Unit, s: Producer, cx: number, cz: number): void {
    const def = UNIT_TYPES[u.kind];
    const damage = this.damageToStructure(u.owner, u.kind, s.id, this.crewAttack(u));
    if (def.explodes) {
      this.explode(u);
      return;
    }
    const shot = { owner: u.owner, x: u.x, z: u.z, px: u.x, pz: u.z, fromX: u.x, fromZ: u.z, targetId: s.id, shooter: u.kind, shooterId: u.id };
    if (def.splash) {
      this.throwStone(u, s.id, cx, cz, def.accuracy?.building);
    } else if (def.passThrough) {
      const d = Math.hypot(cx - u.x, cz - u.z) || 1;
      this.projectiles.push({
        id: this.nextId++, ...shot, damage: this.stats(u.owner, u.kind).damage, speed: def.projectileSpeed ?? 12,
        mode: 'bolt', tx: cx, tz: cz, dx: (cx - u.x) / d, dz: (cz - u.z) / d, left: d, hits: [],
      });
    } else if (def.projectileSpeed) {
      this.projectiles.push({ id: this.nextId++, ...shot, damage, speed: def.projectileSpeed });
    } else if (this.meleeTuning.strikeDelay > 0) {
      this.stand(u);
      u.swing = { targetId: s.id, at: this.time + this.meleeTuning.strikeDelay };
    } else {
      this.stand(u);
      this.hitStructure(s.id, damage, u.owner);
      if (def.blast) this.ramBlast(u, s.id);
    }
    u.lastAttackAt = this.time;
    u.cooldown = def.cooldown;
  }

  /** En sten från katapult eller blida mot en punkt. Med träffsäkerhet under 1 hamnar den ibland bredvid. */
  private throwStone(u: Unit, targetId: number, x: number, z: number, accuracy?: number): void {
    const def = UNIT_TYPES[u.kind];
    if (accuracy !== undefined && this.rng() > accuracy) {
      const a = this.rng() * Math.PI * 2;
      const r = 1 + this.rng() * 1.6;
      x += Math.cos(a) * r;
      z += Math.sin(a) * r;
    }
    this.projectiles.push({
      id: this.nextId++, owner: u.owner, x: u.x, z: u.z, px: u.x, pz: u.z, fromX: u.x, fromZ: u.z,
      targetId, damage: this.stats(u.owner, u.kind).damage, speed: def.projectileSpeed ?? 7, shooter: u.kind, shooterId: u.id,
      mode: 'ground', tx: x, tz: z, ...(def.deploys ? { radius: def.splash } : {}),
      ...(def.release ? { wait: def.release } : {}), ...(this.techs[u.owner]?.has('chemistry') ? { hot: true } : {}),
    });
  }

  /** Blidan ställs upp. Sant när den kan skjuta. */
  private deployed(u: Unit, dt: number): boolean {
    u.raised = true;
    return this.settle(u, dt);
  }

  /** Blidan fortsätter att ställa upp sig eller packa ihop. Sant när den står uppställd. */
  private settle(u: Unit, dt: number): boolean {
    const step = dt / Math.max(0.01, this.siegeTuning.pack);
    u.deploy = u.raised ? Math.min(1, u.deploy + step) : Math.max(0, u.deploy - step);
    return u.raised && u.deploy >= 1;
  }

  /** Sprängaren offrar sig: skada på allt fientligt intill, både enheter och byggnader. */
  private explode(u: Unit): void {
    const r = (UNIT_TYPES[u.kind].explodes ?? 0) + UNIT_TYPES[u.kind].radius;
    for (const t of this.units) {
      if (t.owner === u.owner || !this.hittable(t) || isAnimal(t.kind)) continue;
      if (dist(u, t) - UNIT_TYPES[t.kind].radius <= r) this.hit(t, this.damageFor(u, t), u);
    }
    // Den riktar laddningen mot det den gick till, så bara den närmaste byggnaden får hela smällen.
    const aim = u.order.type === 'raze' ? u.order.buildingId : null;
    for (const s of this.structures()) {
      if (s.owner === u.owner || s.owner < 0) continue;
      if (s.id === aim ? distToRect(u, solidPart(s)) <= r + BUILD_REACH : aim === null && distToRect(u, solidPart(s)) <= r) {
        this.hitStructure(s.id, this.damageToStructure(u.owner, u.kind, s.id), u.owner);
      }
    }
    this.impacts.push({ x: u.x, z: u.z, radius: 1.6, time: this.time });
    this.events.push({ type: 'blast', owner: u.owner, x: u.x, z: u.z });
    u.hp = 0;
  }

  /**
   * Ingen väg till målet: hitta fiendens mur (eller port) som är närmast vägen dit och riv den först. Ordern `then`
   * fortsätter när muren är nere. Falskt om det inte finns någon mur att riva.
   */
  private breach(u: Unit, goal: Point, then: Order, auto: boolean): boolean {
    if (!this.structureTuning.enabled || !this.structureTuning.autoRaze || !canRaze(u.kind) || u.stance === 'standGround') return false;
    const size = this.grid.size;
    const walls = this.buildings
      .filter((b) => b.owner !== u.owner && (BUILDING_TYPES[b.kind].wall || BUILDING_TYPES[b.kind].gate))
      .map((b) => ({ b, d: dist(u, { x: midX(b), z: midZ(b) }) + dist(goal, { x: midX(b), z: midZ(b) }) }))
      .sort((p, q) => p.d - q.d || p.b.id - q.b.id)
      .slice(0, 24);
    if (walls.length === 0) return false;
    const beside = new Map<number, Building>();
    const goals: Point[] = [];
    for (const { b } of walls) for (const t of tilesAround(b).sides) {
      if (beside.has(t.z * size + t.x)) continue;
      beside.set(t.z * size + t.x, b);
      goals.push(t);
    }
    const way = findPathToAny(this.gridOf(u.owner), u.x, u.z, goals);
    const end = way?.[way.length - 1];
    const wall = end && beside.get(Math.floor(end.z) * size + Math.floor(end.x));
    if (!way || !wall) return false;
    u.resume = then;
    u.order = { type: 'raze', buildingId: wall.id, auto };
    u.path = way;
    u.repathTimer = 0;
    return true;
  }

  /**
   * Väg till en punkt för anfall-gå. Går den inte att nå (en mur stänger) rivs muren. Flera enheter i samma grupp frågar
   * samma tick: har en granne redan fått veta att det är stängt räcker det (sökningen är dyr när allt är stängt).
   */
  private attackMovePath(u: Unit, order: Extract<Order, { type: 'move' }>): void {
    const m = this.closedWay;
    const known = m && m.tick === this.ticks && m.owner === u.owner && dist(m, u) < 5 && Math.hypot(m.gx - order.x, m.gz - order.z) < 5;
    const way = known ? null : findPath(this.gridOf(u.owner), u.x, u.z, order.x, order.z);
    if (way) {
      u.path = way;
      return;
    }
    this.closedWay = { tick: this.ticks, owner: u.owner, x: u.x, z: u.z, gx: order.x, gz: order.z };
    this.breach(u, order, order, true);
  }

  /** Byggare: lagar en skadad byggnad. Kostar högst halva priset, i takt med hälsan (som i AoE2). */
  private updateRepair(u: Unit, o: Extract<Order, { type: 'build' }>, s: Producer, dt: number): void {
    const rect = solidPart(s);
    const at = this.toSite(u, o, rect, !!BUILDING_TYPES[s.kind].walkable, dt);
    if (at === 'unreachable' || (at === 'full' && u.queue.length > 0)) this.nextOrder(u);
    if (at !== 'there') return;
    const w = this.wounds.get(s.id)!;
    const crew = w.fixedAt === this.time ? 0.5 : 1; // de som hjälper till ger hälften
    const max = this.structureStats(s.owner, s.kind).hp;
    const hp = Math.min(w.damage, REPAIR_HP_PER_SECOND * crew * this.structureTuning.repair * this.tuning.build * dt);
    const stock = this.stock[u.owner];
    const cost = repairPrice(s.kind);
    const share = hp / max;
    if (RESOURCE_KINDS.some((k) => stock[k] < (cost[k] ?? 0) * share)) {
      this.events.push({ type: 'repairStopped', owner: u.owner, x: u.x, z: u.z });
      this.nextOrder(u);
      return;
    }
    for (const k of RESOURCE_KINDS) stock[k] -= (cost[k] ?? 0) * share;
    u.isBuilding = true;
    u.facing = Math.atan2(midX(rect) - u.x, midZ(rect) - u.z);
    w.fixedAt = this.time;
    w.damage -= hp;
    if (w.damage <= 1e-6) this.wounds.delete(s.id);
  }

  /** Kan villagers laga byggnaden (egen, skadad)? */
  damaged(id: number): boolean {
    return (this.wounds.get(id)?.damage ?? 0) > 0;
  }

  private buildMult(owner: number): number {
    return 1 + techSum(this.techs[owner] ?? NO_TECHS, (t) => t.buildRate);
  }

  // ---------- Murbräckor ----------

  /** Alla som sitter i murbräckan. */
  riders(ram: Unit): Unit[] {
    return UNIT_TYPES[ram.kind].carries ? this.units.filter((u) => u.garrisonedIn === ram.id) : [];
  }

  /** Bara fotfolket gör murbräckan snabbare och starkare (skyttar och villagers är bara skyddade, som i AoE2). */
  private crew(ram: Unit): number {
    return this.riders(ram).filter((u) => UNIT_TYPES[u.kind].class === 'infantry').length;
  }

  /** Extra skada mot byggnader från fotfolket inuti. */
  crewAttack(u: Unit): number {
    return UNIT_TYPES[u.kind].carries ? this.crew(u) * this.siegeTuning.crewAttack : 0;
  }

  /** Enhetens fart (rutor/s före tempot), med fotfolket som skjuter på inuti murbräckan. */
  speedOf(u: Unit): number {
    return this.stats(u.owner, u.kind).speed + (UNIT_TYPES[u.kind].carries ? this.crew(u) * this.siegeTuning.crewSpeed : 0);
  }

  /** Hur fort enheten rör sig just nu (rutor/s): 0 medan ett närstridsslag pågår. */
  private paceOf(u: Unit): number {
    return this.time < u.standUntil ? 0 : this.speedOf(u) * this.tuning.move;
  }

  /** Närstridsslaget börjar: stå stilla tills animationen är klar. */
  private stand(u: Unit): void {
    u.standUntil = this.time + Math.max(this.meleeTuning.strikeDelay, this.meleeTuning.stand);
  }

  /** Kan enheten slå målet? Murbräckan slår bara belägringsvapen (och byggnader). */
  private canStrike(u: Unit, t: Unit): boolean {
    return !UNIT_TYPES[u.kind].onlyStructures || UNIT_TYPES[t.kind].class === 'siege';
  }

  canBoard(u: Unit, ram: Unit): boolean {
    return u !== ram && !!UNIT_TYPES[ram.kind].carries && ram.hp > 0 && u.owner === ram.owner && canRide(u.kind) && u.garrisonedIn === null;
  }

  /** Lediga platser i murbräckan. De som är på väg in räknas (utom `except`, som får en ny order). */
  ramRoom(ram: Unit, except: Unit[] = []): number {
    const n = this.units.filter((u) => u.garrisonedIn === ram.id || (u.order.type === 'board' && u.order.ramId === ram.id && u.hp > 0 && !except.includes(u))).length;
    return Math.max(0, (UNIT_TYPES[ram.kind].carries ?? 0) - n);
  }

  private updateBoard(u: Unit, o: Extract<Order, { type: 'board' }>, dt: number): void {
    const ram = this.unitById(o.ramId);
    if (!ram || !this.canBoard(u, ram) || this.riders(ram).length >= (UNIT_TYPES[ram.kind].carries ?? 0)) {
      this.nextOrder(u);
      return;
    }
    if (dist(u, ram) - UNIT_TYPES[u.kind].radius - UNIT_TYPES[ram.kind].radius > BOARD_REACH || !this.reaches(u, ram)) {
      this.follow(u, ram, dt);
      return;
    }
    u.garrisonedIn = ram.id;
    u.order = { type: 'idle' };
    u.queue = [];
    u.resume = null;
    u.path = [];
    u.swing = null;
  }

  /** De som sitter i en murbräcka följer med den. */
  private moveRiders(): void {
    for (const u of this.units) {
      if (u.garrisonedIn === null) continue;
      const ram = this.unitById(u.garrisonedIn);
      if (!ram) continue; // ett vanligt skydd
      u.x = u.px = ram.x;
      u.z = u.pz = ram.z;
    }
  }

  /** Alla kliver ut runt murbräckan. */
  private unload(ram: Unit): void {
    const inside = this.riders(ram);
    const g = this.gridOf(ram.owner);
    inside.forEach((u, i) => {
      u.garrisonedIn = null;
      u.x = u.px = ram.x;
      u.z = u.pz = ram.z;
      u.facing = ram.facing;
      // Ut åt sidorna och bakåt, aldrig genom väggen den står vid.
      const a = ram.facing + Math.PI + (i - (inside.length - 1) / 2) * 0.7;
      const x = ram.x + Math.sin(a) * 0.9;
      const z = ram.z + Math.cos(a) * 0.9;
      if (!isBlocked(g, Math.floor(x), Math.floor(z)) && this.reaches(ram, { x, z })) {
        u.x = u.px = x;
        u.z = u.pz = z;
      }
    });
  }

  /** De uppgraderade murbräckornas stöt skadar också det som står bredvid målet: byggnader (murbitar) och belägringsvapen. */
  private ramBlast(u: Unit, targetId: number): void {
    const r = UNIT_TYPES[u.kind].blast!;
    const extra = this.crewAttack(u);
    for (const s of this.structures()) {
      if (s.id === targetId || s.owner === u.owner || s.owner < 0 || distToRect(u, solidPart(s)) > r) continue;
      this.hitStructure(s.id, this.damageToStructure(u.owner, u.kind, s.id, extra), u.owner);
    }
    for (const t of this.units) {
      if (t.id === targetId || t.owner === u.owner || t.owner < 0 || !this.hittable(t) || !this.canStrike(u, t)) continue;
      if (dist(u, t) - UNIT_TYPES[t.kind].radius <= r) this.hit(t, this.damageFor(u, t), u);
    }
  }

  /** Kan ägarens villagers laga vapnet (eget, skadat)? */
  canMend(owner: number, t: Unit): boolean {
    return t.owner === owner && canBeMended(t.kind) && t.hp > 0 && t.garrisonedIn === null && t.hp < this.stats(t.owner, t.kind).hp;
  }

  /** Villager: lagar ett belägringsvapen. Går efter om det rör sig. Kostar högst halva priset, i takt med hälsan. */
  private updateMend(u: Unit, o: Extract<Order, { type: 'mend' }>, dt: number): void {
    const t = this.unitById(o.targetId);
    if (!t || !this.canMend(u.owner, t)) {
      this.nextOrder(u);
      return;
    }
    if (dist(u, t) - UNIT_TYPES[u.kind].radius - UNIT_TYPES[t.kind].radius > MEND_REACH) {
      this.follow(u, t, dt);
      return;
    }
    u.path = [];
    u.facing = Math.atan2(t.x - u.x, t.z - u.z);
    const max = this.stats(t.owner, t.kind).hp;
    const share = t.mendedAt === this.time ? 0.5 : 1;
    const hp = Math.min(max - t.hp, REPAIR_HP_PER_SECOND * MEND_RATE * share * this.structureTuning.repair * this.tuning.build * dt);
    const cost = UNIT_TYPES[t.kind].cost;
    const stock = this.stock[u.owner];
    const part = (hp / max) * REPAIR_COST;
    if (RESOURCE_KINDS.some((k) => stock[k] < (cost[k] ?? 0) * part)) {
      this.events.push({ type: 'repairStopped', owner: u.owner, x: u.x, z: u.z });
      this.nextOrder(u);
      return;
    }
    for (const k of RESOURCE_KINDS) stock[k] -= (cost[k] ?? 0) * part;
    u.isBuilding = true;
    t.mendedAt = this.time;
    t.hp += hp;
  }

  // ---------- Munkar ----------

  /** Varför munken inte kan omvända målet (enhet eller byggnad), eller null om det går. */
  convertLock(owner: number, targetId: number): string | null {
    const techs = this.techs[owner] ?? NO_TECHS;
    const siege = techHas(techs, (t) => t.convertSiege);
    const t = this.unitById(targetId);
    if (t) {
      if (t.owner === owner || t.owner < 0 || isAnimal(t.kind) || t.kind === 'dummy' || t.hp <= 0 || t.carcass || t.garrisonedIn !== null) return 'Går inte att omvända';
      if (UNIT_TYPES[t.kind].class === 'siege' && !siege) return `Belägringsvapen kräver ${TECHS.redemption.name.toLowerCase()} (klostret)`;
      if (t.kind === 'monk' && !techHas(techs, (x) => x.convertMonks)) return `Munkar kräver ${TECHS.atonement.name.toLowerCase()} (klostret)`;
      return null;
    }
    const s = this.producerById(targetId);
    if (!s || s.owner === owner || s.owner < 0 || !s.done || !convertibleBuilding(s.kind)) return 'Går inte att omvända';
    return siege ? null : `Byggnader kräver ${TECHS.redemption.name.toLowerCase()} (klostret)`;
  }

  /** Hur långt bort munken kan omvända (kant till kant). */
  convertRange(owner: number): number {
    return this.monkTuning.range + techSum(this.techs[owner] ?? NO_TECHS, (t) => t.convertRange);
  }

  /** Så lång tid tar det för tron att komma tillbaka. */
  faithSeconds(owner: number): number {
    return Math.max(0.01, this.monkTuning.faith / (1 + techSum(this.techs[owner] ?? NO_TECHS, (t) => t.faithRate)));
  }

  /** Kan munken hela enheten? Egna levande utom belägringsvapen, och bara när den själv inte bär en relik. */
  canHeal(u: Unit, t: Unit): boolean {
    if (t === u || t.owner !== u.owner || t.hp <= 0 || t.carcass || t.garrisonedIn !== null || isAnimal(t.kind)) return false;
    const c = UNIT_TYPES[t.kind].class;
    return c !== 'siege' && c !== 'dummy' && t.hp < this.stats(t.owner, t.kind).hp;
  }

  private woundedNear(u: Unit, radius: number): Unit | undefined {
    if (radius <= 0 || this.monkTuning.heal <= 0 || this.carriedBy(u)) return undefined;
    let best: Unit | undefined;
    let bd = radius;
    for (const t of this.units) {
      if (t.owner !== u.owner || !this.canHeal(u, t)) continue;
      const d = dist(u, t);
      if (d < bd) {
        bd = d;
        best = t;
      }
    }
    return best;
  }

  /** Ledig munk: omvänder (om det är påslaget) eller helar på egen hand. */
  private idleMonk(u: Unit): void {
    if (!this.lookNow(u, HEAL_LOOK_TICKS) || this.carriedBy(u)) return;
    if (this.monkTuning.auto && u.faith >= 1) {
      const range = this.convertRange(u.owner);
      let best: Unit | undefined;
      let bd = Infinity;
      for (const e of this.units) {
        if (e.owner === u.owner || e.owner < 0 || !this.canSeeUnit(u.owner, e)) continue;
        const d = dist(u, e) - UNIT_TYPES[u.kind].radius - UNIT_TYPES[e.kind].radius;
        if (d > range || d >= bd || UNIT_TYPES[e.kind].deploys || UNIT_TYPES[e.kind].carries || this.convertLock(u.owner, e.id) !== null) continue;
        bd = d;
        best = e;
      }
      if (best) {
        this.startOrder(u, { type: 'convert', targetId: best.id, prayed: 0, prayers: 0 });
        return;
      }
    }
    const t = this.woundedNear(u, this.monkTuning.seek);
    if (t) this.startOrder(u, { type: 'heal', targetId: t.id, auto: true });
  }

  /** Går mot en enhet (vägen räknas om medan den rör sig). */
  private follow(u: Unit, t: { x: number; z: number }, dt: number): void {
    u.repathTimer -= dt;
    if (u.repathTimer <= 0 || u.path.length === 0) {
      u.path = findPath(this.gridOf(u.owner), u.x, u.z, t.x, t.z) ?? [];
      u.repathTimer = 0.5;
    }
    this.followPath(u, dt);
  }

  private updateHeal(u: Unit, o: Extract<Order, { type: 'heal' }>, dt: number): void {
    const t = this.unitById(o.targetId);
    if (!t || !this.canHeal(u, t) || this.carriedBy(u)) {
      const r = u.resume;
      if (r && r.type !== 'idle') {
        u.resume = null;
        this.startOrder(u, r);
      } else {
        this.nextOrder(u);
      }
      return;
    }
    if (dist(u, t) - UNIT_TYPES[u.kind].radius - UNIT_TYPES[t.kind].radius > HEAL_RANGE) {
      this.follow(u, t, dt);
      return;
    }
    u.path = [];
    u.facing = Math.atan2(t.x - u.x, t.z - u.z);
    const share = t.healedAt === this.time ? 0.5 : 1; // en munk till på samma enhet ger hälften
    t.healedAt = this.time;
    t.hp = Math.min(this.stats(t.owner, t.kind).hp, t.hp + this.monkTuning.heal * share * dt);
  }

  private updateConvert(u: Unit, o: Extract<Order, { type: 'convert' }>, dt: number): void {
    if (this.convertLock(u.owner, o.targetId) !== null || this.carriedBy(u)) {
      this.nextOrder(u);
      return;
    }
    const def = UNIT_TYPES[u.kind];
    const t = this.unitById(o.targetId);
    const s = t ? undefined : this.producerById(o.targetId)!;
    // Byggnader, blidor och murbräckor: munken måste stå intill.
    const reach = s || UNIT_TYPES[t!.kind].deploys || UNIT_TYPES[t!.kind].carries ? BUILD_REACH : this.convertRange(u.owner);
    const edge = s ? distToRect(u, solidPart(s)) - def.radius : dist(u, t!) - def.radius - UNIT_TYPES[t!.kind].radius;
    if (t && !this.canSeeUnit(u.owner, t) && edge > reach) {
      this.nextOrder(u); // försvann i dimman
      return;
    }
    if (edge > reach) {
      if (t) this.follow(u, t, dt);
      else {
        this.followPath(u, dt);
        if (u.path.length === 0) {
          u.path = this.pathToBuilding(u, solidPart(s!));
          if (u.path.length === 0) this.nextOrder(u);
        }
      }
      return;
    }
    u.path = [];
    const at = t ?? { x: midX(s!), z: midZ(s!) };
    u.facing = Math.atan2(at.x - u.x, at.z - u.z);
    if (u.faith < 1) return; // väntar på tron
    if (o.prayed === 0 && o.prayers === 0) {
      const owner = t ? t.owner : s!.owner;
      this.events.push({ type: 'chant', owner: u.owner, target: owner, x: u.x, z: u.z });
      if (this.time - (this.lastAttackAlert[owner] ?? -1e9) >= UNDER_ATTACK_SECONDS) {
        this.lastAttackAlert[owner] = this.time;
        this.events.push({ type: 'underAttack', owner, x: at.x, z: at.z, villager: false, convert: true });
      }
    }
    u.lastWorkAt = this.time;
    if (t) t.prayedAt = this.time;
    o.prayed += dt;
    const p = s ? CONVERT_BUILDING : t && isScoutLine(t.kind) ? CONVERT_SCOUT : { min: CONVERT_MIN, max: CONVERT_MAX, chance: CONVERT_CHANCE };
    const resist = t ? techSum(this.techs[t.owner] ?? NO_TECHS, (x) => x.resist) : 0;
    while (o.prayed >= Math.max(0.01, this.monkTuning.prayer)) {
      o.prayed -= Math.max(0.01, this.monkTuning.prayer);
      o.prayers++;
      if (o.prayers < p.min + resist) continue;
      if (o.prayers >= p.max + resist || this.rng() < p.chance) {
        this.converted(u, o.targetId);
        return;
      }
    }
  }

  /** Omvändelsen lyckades: målet byter sida, och munkarna som bad måste vila (bara en med klosterorden). */
  private converted(u: Unit, targetId: number): void {
    const techs = this.techs[u.owner] ?? NO_TECHS;
    u.faith = 0;
    if (!techHas(techs, (t) => t.oneRests)) {
      for (const m of this.units) {
        if (m.owner === u.owner && m.order.type === 'convert' && m.order.targetId === targetId && (m.order.prayers > 0 || m.order.prayed > 0)) m.faith = 0;
      }
    }
    const t = this.unitById(targetId);
    if (t) {
      const from = t.owner;
      const died = techHas(this.techs[from] ?? NO_TECHS, (x) => x.martyrs);
      if (died) t.hp = 0;
      else this.switchSides(t, u.owner);
      this.events.push({ type: 'converted', owner: u.owner, from, x: t.x, z: t.z, unit: t.kind, died });
    } else {
      const b = this.buildingById(targetId);
      if (b) {
        const from = b.owner;
        this.emptyBuilding(b);
        b.owner = u.owner;
        // Den som förlorade den vet vems den är nu, även om ingen står i närheten.
        this.memory[from]?.noteStructure(b);
        this.events.push({ type: 'converted', owner: u.owner, from, x: midX(b), z: midZ(b), building: b.kind, died: false });
      }
    }
    this.nextOrder(u);
  }

  /** Enheten byter ägare: den glömmer sina ordrar och får den nya ägarens uppgraderingar (i AoE2 behåller den sina gamla). */
  private switchSides(t: Unit, owner: number): void {
    this.unload(t);
    t.owner = owner;
    t.hp = Math.min(t.hp, this.stats(owner, t.kind).hp);
    t.order = { type: 'idle' };
    t.queue = [];
    t.resume = null;
    t.savedWork = null;
    t.dropFirst = false;
    t.path = [];
    t.swing = null;
    t.standUntil = 0;
    t.autoScout = false;
    t.scoutTarget = null;
    if (t.kind === 'monk') t.faith = 0;
  }

  /** Enheter i skydd läker sakta (dubbelt så fort i borgen, sex gånger så fort med örtagård). Inte belägringsvapen. */
  private healInShelter(u: Unit, dt: number): void {
    // I en murbräcka läker ingen (som i AoE2).
    if (UNIT_TYPES[u.kind].class === 'siege' || this.unitById(u.garrisonedIn!)) return;
    const max = this.stats(u.owner, u.kind).hp;
    if (u.hp <= 0 || u.hp >= max) return;
    const castle = this.buildingById(u.garrisonedIn!)?.kind === 'castle' ? SHELTER_HEAL_CASTLE / SHELTER_HEAL : 1;
    u.hp = Math.min(max, u.hp + this.shelterHeal * castle * Math.max(1, techSum(this.techs[u.owner] ?? NO_TECHS, (t) => t.shelterHeal)) * dt);
  }

  // ---------- Pilar som kan missa, stenar mot byggnader och kanontornet ----------

  /** Pilens sikte: utan siktlära flyger den mot punkten där målet stod (fältet tomt = följer målet). */
  private aimAt(owner: number, x: number, z: number, t: Unit, attack: number): Partial<Projectile> {
    if (!this.arrowsMiss || isAnimal(t.kind) || techHas(this.techs[owner] ?? NO_TECHS, (d) => d.ballistics)) return {};
    const d = Math.hypot(t.x - x, t.z - z) || 1;
    return { mode: 'aim', tx: t.x, tz: t.z, dx: (t.x - x) / d, dz: (t.z - z) / d, left: d + ARROW_OVERSHOOT, attack };
  }

  /** En pil utan siktlära: träffar målet om det är nära banan, annars den som står vid nedslaget (halv skada). Sant = flyger vidare. */
  private flyAimed(p: Projectile, dt: number): boolean {
    const step = Math.min(p.speed * dt, p.left!);
    const ax = p.x;
    const az = p.z;
    p.x += p.dx! * step;
    p.z += p.dz! * step;
    p.left! -= step;
    const near = (t: Unit) => distToSegment(t.x, t.z, ax, az, p.x, p.z) <= UNIT_TYPES[t.kind].radius + ARROW_HIT;
    const from = this.unitById(p.shooterId);
    const t = this.unitById(p.targetId);
    if (t && this.hittable(t) && near(t)) {
      if (t.owner !== p.owner) this.hit(t, p.damage, from, p.owner);
      return false;
    }
    if (p.left! > 1e-6) return true;
    for (const e of this.units) {
      if (e.owner === p.owner || e.owner < 0 || !this.hittable(e) || dist(e, p) > UNIT_TYPES[e.kind].radius + ARROW_HIT) continue;
      const full = p.shooterId < 0 ? Math.max(1, p.attack! - this.stats(e.owner, e.kind).pierceArmor) : this.siegeDamage(p.shooter, p.attack!, e);
      this.hit(e, full / 2, from, p.owner);
      break;
    }
    return false;
  }

  /** En pil mot en byggnad: den träffar väggen. Sant = flyger vidare. */
  private flyAtStructure(p: Projectile, dt: number): boolean {
    const s = this.producerById(p.targetId);
    if (!s) return false;
    const rect = solidPart(s);
    const cx = midX(rect);
    const cz = midZ(rect);
    const d = Math.hypot(cx - p.x, cz - p.z);
    const step = p.speed * dt;
    if (d > 1e-6) {
      p.x += ((cx - p.x) / d) * Math.min(step, d);
      p.z += ((cz - p.z) / d) * Math.min(step, d);
    }
    if (distToRect(p, rect) > 0) return true;
    this.hitStructure(s.id, p.damage, p.owner);
    return false;
  }

  /** Stenen från en katapult eller blida skadar fiendebyggnader vid nedslaget (hälften i kanten, som mot enheter). */
  private stoneOnStructures(p: Projectile, x: number, z: number, radius: number): void {
    if (p.shooter === 'cannon') return;
    for (const s of this.structures()) {
      if (s.owner === p.owner || s.owner < 0) continue;
      const d = distToRect({ x, z }, solidPart(s));
      if (d > radius) continue;
      const falloff = d <= radius / 2 ? 1 : 1 - (d - radius / 2) / radius;
      this.hitStructure(s.id, this.damageToStructure(p.owner, p.shooter, s.id) * falloff, p.owner);
    }
  }

  /** Ballistans bult skadar byggnaden den siktade på. */
  private boltOnStructures(p: Projectile, ax: number, az: number): void {
    if (p.shooter === 'cannon' || p.hits!.includes(p.targetId)) return;
    const s = this.producerById(p.targetId);
    if (!s) return;
    const rect = solidPart(s);
    if (distToRect(p, rect) > 0 && distToRect({ x: (ax + p.x) / 2, z: (az + p.z) / 2 }, rect) > 0) return;
    p.hits!.push(s.id);
    this.hitStructure(s.id, this.damageToStructure(p.owner, p.shooter, s.id), p.owner);
  }

  /** Kanontornet: en kula i taget mot närmaste synliga fiende. Kulan landar där målet är på väg (siktlära) eller stod. */
  private updateCannon(sh: Shelter, dt: number): void {
    const aim = this.readyAim(sh);
    const cd = (this.tcArrowCooldown.get(sh.id) ?? 0) - dt;
    this.tcArrowCooldown.set(sh.id, Math.max(0, cd));
    if (cd > 0) return;
    // Det utpekade målet först, annars det närmaste.
    let best = aim;
    const bonus = this.towerTechBonus(sh.owner, sh.kind);
    let bd = this.cannonTuning.range + bonus.range;
    for (const e of aim ? [] : this.units) {
      if (e.owner === sh.owner || e.owner < 0 || !this.hittable(e) || isAnimal(e.kind) || e.kind === 'dummy') continue;
      const d = distToRect(e, sh) - UNIT_TYPES[e.kind].radius;
      if (d >= bd || !this.visibleTo(sh.owner, e.x, e.z)) continue;
      bd = d;
      best = e;
    }
    if (!best) return;
    const x = midX(sh);
    const z = midZ(sh);
    let tx = best.x;
    let tz = best.z;
    if (!this.arrowsMiss || techHas(this.techs[sh.owner] ?? NO_TECHS, (t) => t.ballistics)) {
      const flight = Math.hypot(best.x - x, best.z - z) / CANNON_SPEED;
      tx += ((best.x - best.px) / dt) * flight;
      tz += ((best.z - best.pz) / dt) * flight;
    }
    this.projectiles.push({
      id: this.nextId++, owner: sh.owner, x, z, px: x, pz: z, fromX: x, fromZ: z, fromY: 2.6,
      targetId: best.id, damage: this.cannonTuning.damage + bonus.attack, speed: CANNON_SPEED, shooter: 'cannon', shooterId: -1,
      mode: 'ground', tx, tz, radius: CANNON_SPLASH,
    });
    this.events.push({ type: 'cannon', owner: sh.owner, x, z });
    this.tcArrowCooldown.set(sh.id, this.cannonTuning.reload);
  }

  // ---------- Hållningar ----------

  /** Hur långt bort enheten själv upptäcker fiender, efter hållning. 0 = aldrig. */
  private aggroRadius(u: Unit): number {
    const def = UNIT_TYPES[u.kind];
    if (def.aggro <= 0) return 0;
    switch (u.stance) {
      case 'standGround':
        // Vapnets räckvidd (kant till kant) + egen radie + en typisk målradie,
        // så att allt den ser också går att slå utan att flytta sig.
        return this.stats(u.owner, u.kind).range + def.radius + 0.3;
      case 'defensive':
        // Skyttar skjuter ändå på allt inom räckhåll.
        return Math.max(def.aggro * DEFENSIVE_AGGRO_FACTOR, this.stats(u.owner, u.kind).range + def.radius + 0.3);
      default:
        return def.aggro;
    }
  }

  /** Automatisk jakt: dags att släppa målet? */
  private stopChasing(u: Unit, t: Unit): boolean {
    const def = UNIT_TYPES[u.kind];
    // Vildsvinet följer den som anföll, men inte hur långt som helst.
    if (isAnimal(u.kind)) return dist(u, u.chaseFrom) > BOAR_LEASH;
    switch (u.stance) {
      case 'standGround':
        // Rör sig aldrig: utom räckhåll = släpp.
        return dist(u, t) - def.radius - UNIT_TYPES[t.kind].radius > this.stats(u.owner, u.kind).range + 0.05;
      case 'defensive':
        return dist(u, u.chaseFrom) > DEFENSIVE_LEASH || dist(u, t) > this.aggroRadius(u) * 1.6;
      default:
        // Aggressiv: så länge laget ser fienden (enhetens egen syn räknas direkt, rutnätet släpar lite).
        return dist(u, t) > this.stats(u.owner, u.kind).sight && !this.visibleTo(u.owner, t.x, t.z);
    }
  }

  /** Ser laget punkten? (Någon egen enhet eller byggnad har den inom synhåll.) */
  visibleTo(owner: number, x: number, z: number): boolean {
    return this.isVisible(owner, Math.floor(x), Math.floor(z));
  }

  /** Vet enheten var djuret är? Det syns för laget, eller är så nära att spåren räcker. */
  private tracks(u: Unit, t: Unit): boolean {
    return dist(u, t) <= TRACK_RADIUS || this.canSeeUnit(u.owner, t);
  }

  /** Syns enheten för laget? Egna alltid, övriga bara i direkt synhåll. Minnet av ett djur (memory.ts) syns där det senast sågs. */
  canSeeUnit(owner: number, u: Unit): boolean {
    if (u.garrisonedIn !== null) return false;
    if (u.owner === owner) return true;
    if (u.remembered) return this.isExplored(owner, Math.floor(u.x), Math.floor(u.z));
    return this.visibleTo(owner, u.x, u.z);
  }

  /** Rivning: ofärdiga byggen avbryts (med återbetalning), färdiga försvinner utan ersättning. */
  private deleteBuilding(id: number): void {
    const b = this.buildingById(id);
    if (!b) return;
    if (b.progress < 1) {
      this.cancelBuilding(id);
      return;
    }
    this.emptyBuilding(b);
    this.buildings = this.buildings.filter((o) => o !== b);
    this.freeFootprint(b);
  }

  /** Byggnaden försvinner (rivs, förstörs eller byter ägare): folk släpps ut, reliker hamnar bredvid och kön betalas tillbaka. */
  private emptyBuilding(b: Building): void {
    if (b.progress >= 1) this.known[b.owner]?.add(b.kind);
    this.ungarrison(b.id);
    for (const r of this.relics) {
      if (r.monastery !== b.id) continue;
      const t = nearestFreeTile(this.grid, b.tx + b.size, b.tz + Math.floor(b.size / 2)) ?? { x: b.tx + b.size, z: b.tz };
      this.dropRelic(r, t.x + 0.5, t.z + 0.5, b.owner);
    }
    // Det som låg i kön betalas tillbaka (som i AoE2).
    this.refundQueue(b.id, b.owner);
    this.production.delete(b.id);
    this.aims.delete(b.id);
    this.tcArrowCooldown.delete(b.id);
  }

  private refundQueue(id: number, owner: number): void {
    for (const item of this.production.get(id)?.queue ?? []) this.refund(owner, item.paid ?? itemCost(item));
  }

  /** Rutorna under en borttagen byggnad blir fria (byggnader kan bara stå på fria rutor). */
  private freeFootprint(b: { id?: number; kind: BuildingKind } & FootprintRect): void {
    if (b.id !== undefined) this.wounds.delete(b.id);
    if (BUILDING_TYPES[b.kind].walkable) return;
    for (const t of tilesOf(solidPart(b))) this.grid.blocked[t.z * this.grid.size + t.x] = 0;
  }

  private engage(u: Unit, enemy: Unit, resume: Order): void {
    u.chaseFrom = { x: u.x, z: u.z };
    u.resume = resume;
    u.order = { type: 'attack', targetId: enemy.id, auto: true };
    u.path = [];
    u.repathTimer = 0;
  }

  private nearestEnemy(u: Unit, range: number): Unit | undefined {
    let best: Unit | undefined;
    let bd = range;
    const def = UNIT_TYPES[u.kind];
    for (const e of this.units) {
      // Djur anfalls aldrig av sig själv (bara på order, som i AoE2).
      if (e.owner === u.owner || e.hp <= 0 || e.garrisonedIn !== null || isAnimal(e.kind) || e.owner === GAIA) continue;
      const d = dist(u, e);
      // Belägringsvapen kan inte skjuta på fiender som står för nära.
      if (def.minRange && d - def.radius - UNIT_TYPES[e.kind].radius < def.minRange) continue;
      if (def.onlyStructures && !this.canStrike(u, e)) continue;
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  private followPath(u: Unit, dt: number): void {
    // Blidan måste packas ihop innan den kan röra sig.
    if (u.path.length > 0) u.raised = false;
    if (u.deploy > 0 && u.path.length > 0) {
      this.settle(u, dt);
      return;
    }
    let step = this.paceOf(u) * dt;
    while (step > 0 && u.path.length > 0) {
      const p = u.path[0];
      const dx = p.x - u.x;
      const dz = p.z - u.z;
      const d = Math.hypot(dx, dz);
      // Mellanpunkter räknas som avklarade på nära håll. Annars kan två enheter med samma
      // mellanpunkt knuffa varandra runt den i all evighet utan att någon når fram.
      if (u.path.length > 1 && d < WAYPOINT_REACH) {
        u.path.shift();
        continue;
      }
      if (d > 1e-4) u.facing = Math.atan2(dx, dz);
      // Vägen går genom en port som låsts (eller inte är enhetens egen): leta en ny väg till målet.
      if (this.gateOpenings.size > 0) {
        const k = Math.min(1, step / Math.max(d, 1e-6));
        const tx = Math.floor(u.x + dx * k);
        const tz = Math.floor(u.z + dz * k);
        const g = this.gridOf(u.owner);
        if (this.gateOpenings.has(tz * this.grid.size + tx) && isBlocked(g, tx, tz) && !isBlocked(g, Math.floor(u.x), Math.floor(u.z))) {
          const goal = u.path[u.path.length - 1];
          u.path = findPath(g, u.x, u.z, goal.x, goal.z) ?? [];
          return;
        }
      }
      if (d <= step) {
        u.x = p.x;
        u.z = p.z;
        u.path.shift();
        step -= d;
      } else {
        u.x += (dx / d) * step;
        u.z += (dz / d) * step;
        step = 0;
      }
    }
  }

  private pathToBuilding(u: Unit, b: FootprintRect, walkable = false): Point[] {
    // Närmaste ruta runt byggnaden som går att nå. Rutor i en ficka (t.ex. bakom en mur mot skogen
    // eller kartkanten) hoppas över – förr valdes närmaste rutan fågelvägen och gick den inte att nå
    // gav villagern upp, fast andra sidan gick bra.
    const { sides, corners } = tilesAround(b);
    // Helst rakt intill en sida. Går ingen sida att nå (en murbit inklämd mellan träd) räcker
    // villagern fram även från ett hörn snett intill. Går byggnaden att gå på (åker) duger också dess egna rutor.
    const grid = this.gridOf(u.owner);
    const hit = findPathToAny(grid, u.x, u.z, sides) ?? findPathToAny(grid, u.x, u.z, corners);
    if (hit || !walkable) return hit ?? [];
    const inside: Point[] = [];
    for (let z = b.tz; z < b.tz + b.size; z++) for (let x = b.tx; x < b.tx + b.size; x++) inside.push({ x, z });
    return findPathToAny(grid, u.x, u.z, inside) ?? [];
  }

  /** Enkel knuffning så att enheter inte står i varandra. */
  private separate(): void {
    const us = this.units.filter((u) => u.garrisonedIn === null && !u.carcass);
    for (let i = 0; i < us.length; i++) {
      const a = us[i];
      const ra = UNIT_TYPES[a.kind].radius;
      for (let j = i + 1; j < us.length; j++) {
        const b = us[j];
        const rb = UNIT_TYPES[b.kind].radius;
        let dx = b.x - a.x;
        let dz = b.z - a.z;
        let d = Math.hypot(dx, dz);
        const min = ra + rb;
        if (d >= min) continue;
        if (d < 1e-4) {
          dx = Math.cos(a.id * 1.7);
          dz = Math.sin(a.id * 1.7);
          d = 1;
        }
        const overlap = min - d;
        // En blida som är (eller håller på att bli) uppställd knuffas inte undan, utom av en annan som står för tätt.
        const aFixed = UNIT_TYPES[a.kind].speed === 0 || (a.deploy > 0 && b.deploy === 0);
        const bFixed = UNIT_TYPES[b.kind].speed === 0 || (b.deploy > 0 && a.deploy === 0);
        if (aFixed && bFixed) continue;
        // Byggare på sina platser står kvar även om axlarna nuddar.
        if (a.owner === b.owner && a.isBuilding && b.isBuilding) continue;
        // Den som går till eller från sin plats trycker inte undan dem som arbetar runt samma resurs.
        if (a.owner === b.owner && ((atSpot(a) && commuting(b)) || (atSpot(b) && commuting(a)))) continue;
        // Den som fastnat i trängseln går förbi de egna i stället för att alla trycker mot varandra.
        if (a.owner === b.owner && (squeezing(a) || squeezing(b))) continue;
        // Den som arbetar på sin plats står kvar, den som väntar eller går förbi flyttar sig.
        const holdA = a.owner === b.owner && atSpot(a) && !atSpot(b);
        const holdB = a.owner === b.owner && atSpot(b) && !atSpot(a);
        const fa = aFixed || holdA ? 0 : bFixed || holdB ? 1 : 0.5;
        const fb = 1 - fa;
        this.nudge(a, (-dx / d) * overlap * fa, (-dz / d) * overlap * fa);
        this.nudge(b, (dx / d) * overlap * fb, (dz / d) * overlap * fb);
      }
    }
  }

  private nudge(u: Unit, dx: number, dz: number): void {
    const nx = u.x + dx;
    const nz = u.z + dz;
    if (!isBlocked(this.gridOf(u.owner), Math.floor(nx), Math.floor(u.z))) u.x = nx;
    if (!isBlocked(this.gridOf(u.owner), Math.floor(u.x), Math.floor(nz))) u.z = nz;
  }
}

const NO_TECHS: ReadonlySet<TechId> = new Set<TechId>();

function dist(a: { x: number; z: number }, b: { x: number; z: number }): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

/** Står på sin plats vid en resurs eller ett bygge och arbetar. */
function atSpot(u: Unit): boolean {
  if (u.order.type === 'build') return u.isBuilding;
  return (u.order.type === 'gather' || u.order.type === 'hunt') && u.order.phase === 'work';
}

/** Samlare eller bonde som fastnat på vägen och går förbi de egna (se trackWalk). */
function squeezing(u: Unit): boolean {
  if (u.order.type === 'build') return !!u.walk?.squeeze && !u.isBuilding;
  return !!u.walk?.squeeze && (u.order.type === 'gather' || u.order.type === 'hunt' || u.order.type === 'farm') && u.order.phase !== 'work';
}

/** Villager på väg till sin plats eller till avlämningen (inte den som står och väntar på tur). */
function commuting(u: Unit): boolean {
  const o = u.order;
  if (o.type === 'build') return !!o.at && !u.isBuilding;
  if (o.type !== 'gather' && o.type !== 'hunt' && o.type !== 'farm') return false;
  return o.phase !== 'work' && (u.path.length > 0 || ('spot' in o && o.spot !== undefined));
}

/** En plats vid en resurs som någon har: vem, vilken resurs (fyndighet eller djur, annars -1), platsens nummer och läge. */
interface HeldSpot extends Point {
  by: number;
  node: number;
  animal: number;
  spot: number;
}

/** Rutor en byggnad (eller ett skydd) täcker. */
type FootprintRect = Footprint;

/** Ett grovt värde för en kostnad (alla resurser lika). */
function costValue(c: Cost): number {
  return (c.food ?? 0) + (c.wood ?? 0) + (c.gold ?? 0) + (c.stone ?? 0);
}

/**
 * Platserna r från en byggnads kant: två per ruta längs sidorna, en snett intill varje hörn och (går den att gå på)
 * rutorna på den. Räknas ruta för ruta, så att det stämmer även runt en port som går diagonalt.
 */
function siteSpots(b: FootprintRect, r: number, walkable: boolean): Point[][] {
  const out = r + 0.01;
  const c = out * Math.SQRT1_2;
  const sides: Point[] = [];
  const corners: Point[] = [];
  const tiles = tilesOf(b);
  for (const t of tiles) {
    const [x, z] = [t.x + 0.5, t.z + 0.5];
    for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      if (covers(b, t.x + dx, t.z + dz)) continue;
      for (const a of [-0.26, 0.26]) sides.push({ x: x + dx * (0.5 + out) + dz * a, z: z + dz * (0.5 + out) + dx * a });
    }
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      if (covers(b, t.x + dx, t.z) || covers(b, t.x, t.z + dz) || covers(b, t.x + dx, t.z + dz)) continue;
      corners.push({ x: x + dx * (0.5 + c), z: z + dz * (0.5 + c) });
    }
  }
  // I en inåtvikning (diagonal port) kan platsen vid en ruta hamna i nästa.
  const clear = (p: Point) => distToRect(p, b) >= r;
  return [sides.filter(clear), corners.filter(clear), walkable ? tiles.map((t) => ({ x: t.x + 0.5, z: t.z + 0.5 })) : []];
}

/** Avstånd från punkten (x, z) till sträckan a–b. */
function distToSegment(x: number, z: number, ax: number, az: number, bx: number, bz: number): number {
  const vx = bx - ax;
  const vz = bz - az;
  const l2 = vx * vx + vz * vz;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / l2)) : 0;
  return Math.hypot(x - (ax + vx * t), z - (az + vz * t));
}

/** Var trädets stam står i rutan (lite vid sidan av mitten, samma förskjutning som när den ritas). */
export function treeRoot(n: { tx: number; tz: number }): Point {
  return { x: n.tx + 0.5 + (hash2(n.tx, n.tz, 11) - 0.5) * TREE_JITTER, z: n.tz + 0.5 + (hash2(n.tx, n.tz, 23) - 0.5) * TREE_JITTER };
}

/** Går vägen genom någon som arbetar (närmare än SPOT_CLEARANCE)? */
function crosses(from: Point, way: Point[], workers: Point[]): boolean {
  let a = from;
  for (const b of way) {
    for (const w of workers) if (distToSegment(w.x, w.z, a.x, a.z, b.x, b.z) < SPOT_CLEARANCE) return true;
    a = b;
  }
  return false;
}

/** Dit villagern vänder sig när den arbetar: fyndighetens mitt, eller närmaste stället på den fällda stammen. */
function workPoint(n: ResourceNode, u: { x: number; z: number }): Point {
  if (!n.felled || n.lay === undefined) return { x: n.tx + 0.5, z: n.tz + 0.5 };
  const at = treeRoot(n);
  const dx = Math.cos(n.lay);
  const dz = -Math.sin(n.lay);
  const t = Math.max(0, Math.min(LOG_LENGTH * (n.scale ?? 1), (u.x - at.x) * dx + (u.z - at.z) * dz));
  return { x: at.x + dx * t, z: at.z + dz * t };
}

/** Platserna runt en fyndighet: två på varje sida, intill kanten. Runt ett fällt träd: tre på var sida om stammen och en i varje ände. */
function nodeSpots(n: ResourceNode): Point[] {
  if (n.felled && n.lay !== undefined) {
    const at = treeRoot(n);
    const dx = Math.cos(n.lay);
    const dz = -Math.sin(n.lay);
    const end = LOG_LENGTH * (n.scale ?? 1);
    const p = (along: number, side: number): Point => ({ x: at.x + dx * along - dz * side, z: at.z + dz * along + dx * side });
    const out: Point[] = [];
    for (const k of [-1, 0, 1]) out.push(p(end / 2 + k * LOG_STEP, LOG_SIDE), p(end / 2 + k * LOG_STEP, -LOG_SIDE));
    out.push(p(-LOG_SIDE, 0), p(end + LOG_SIDE, 0));
    return out;
  }
  const cx = n.tx + 0.5;
  const cz = n.tz + 0.5;
  const out = 0.5 + SPOT_EDGE;
  const spots: Point[] = [];
  for (const [dx, dz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
    for (const k of [-SPOT_ALONG, SPOT_ALONG]) spots.push({ x: cx + dx * out + dz * k, z: cz + dz * out + dx * k });
  }
  return spots;
}

/** Platserna i en ring runt ett djur, kropp mot kropp (6 runt får och hjort, 7 runt vildsvin). */
function animalSpots(t: Unit): Point[] {
  const rv = UNIT_TYPES.villager.radius;
  const ring = rv + UNIT_TYPES[t.kind].radius;
  const n = Math.max(1, Math.floor(Math.PI / Math.asin(Math.min(1, rv / ring)) + 1e-6));
  const spots: Point[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    spots.push({ x: t.x + Math.sin(a) * ring, z: t.z + Math.cos(a) * ring });
  }
  return spots;
}

function inRect(r: FootprintRect, tx: number, tz: number): boolean {
  return covers(r, tx, tz);
}

/** Punkten i byggnaden som är närmast. */
function nearestIn(b: FootprintRect, p: { x: number; z: number }): Point {
  if (b.gateAxis) {
    return tilesOf(b).map((t) => nearestIn({ tx: t.x, tz: t.z, size: 1 }, p)).reduce((a, q) => (dist(q, p) < dist(a, p) ? q : a));
  }
  return { x: Math.max(b.tx, Math.min(b.tx + b.size, p.x)), z: Math.max(b.tz, Math.min(b.tz + b.size, p.z)) };
}

function distToRect(u: { x: number; z: number }, b: FootprintRect): number {
  if (b.gateAxis) return Math.min(...tilesOf(b).map((t) => distToRect(u, { tx: t.x, tz: t.z, size: 1 })));
  const dx = Math.max(b.tx - u.x, 0, u.x - (b.tx + b.size));
  const dz = Math.max(b.tz - u.z, 0, u.z - (b.tz + b.size));
  return Math.hypot(dx, dz);
}

/** Platser i en tät fyrkant runt målpunkten, närmast mitten först. */
function formationSlots(n: number): [number, number][] {
  const cols = Math.ceil(Math.sqrt(n));
  const rows = Math.ceil(n / cols);
  const slots: [number, number][] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      slots.push([(c - (cols - 1) / 2) * FORMATION_SPACING, (r - (rows - 1) / 2) * FORMATION_SPACING]);
    }
  }
  slots.sort((a, b) => a[0] ** 2 + a[1] ** 2 - (b[0] ** 2 + b[1] ** 2));
  return slots.slice(0, n);
}

/** Där enheten står när dess order och kö är klara (för formation i kö). */
function plannedEnd(u: Unit): { x: number; z: number } {
  for (let i = u.queue.length - 1; i >= 0; i--) {
    const o = u.queue[i];
    if (o.type === 'move') return o;
  }
  return u.order.type === 'move' ? u.order : u;
}

function itemCost(item: QueueItem): Cost {
  return item.unit ? UNIT_TYPES[item.unit].cost : TECHS[item.tech!].cost;
}
