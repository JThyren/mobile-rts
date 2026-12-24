// Spelets egna ikoner. Varje ikon är ett eget tecken i Unicodes privata område, så det kan skrivas i
// texter precis som en bokstav. src/ui/icons.ts byter tecknet mot en tecknad bild överallt i gränssnittet
// (och samma sak med de emojis som står i texterna). Bara tecken – inget DOM här.

const ch = (n: number) => String.fromCharCode(0xe100 + n);

export const ICON = {
  // Enheter
  spear: ch(0), // spjutbärare
  pikes: ch(1), // pikenerare: två korsade pikar
  crossbow: ch(2), // armborstskytt
  javelin: ch(3), // kastare: kastspjut och sköld
  javelins: ch(4), // elitkastare: två kastspjut och sköld
  knight: ch(5), // pansarryttare: tunnhjälm med plym
  monk: ch(6),
  mangonel: ch(7), // katapult
  scorpion: ch(8), // ballista
  dummy: ch(9), // träningsdocka
  // Epoker
  feudal: ch(10),
  castle: ch(11),
  imperial: ch(12),
  // Ekonomiuppgraderingar
  wheelbarrow: ch(13),
  handCart: ch(14),
  heavyPlow: ch(15),
  goldMining: ch(16),
  stoneMining: ch(17),
  goldShaft: ch(18),
  stoneShaft: ch(19),
  // Smedjan
  scaleMail: ch(20),
  chainMail: ch(21),
  paddedArmor: ch(22),
  leatherArmor: ch(23),
  scaleBarding: ch(24),
  chainBarding: ch(25),
  bodkinArrow: ch(26),
  // Byggnader
  mill: ch(27), // väderkvarn
  lumber: ch(28), // yxa i huggkubbe
  mine: ch(29), // gruvvagn med guld och sten
  market: ch(30), // marknadsstånd
  barracks: ch(31), // hall med korsade svärd
  archery: ch(32), // måltavla med pil
  stable: ch(33), // hästsko
  blacksmith: ch(34), // städ och hammare
  siegeWorkshop: ch(35), // trähjul och hammare
  tower: ch(36), // vakttorn i sten
  stoneWall: ch(37),
  gate: ch(38), // stenport
  palisadeGate: ch(39),
  relic: ch(40), // relikskrin
  townCenter: ch(41), // stadshus: timrad hall med dubbla tak och fana
  // Resurser
  food: ch(42),
  wood: ch(43),
  gold: ch(44), // guldtacka
  stone: ch(45),
  // Värden (värderaden, infobladet, effekter)
  health: ch(46),
  attack: ch(47),
  armor: ch(48),
  range: ch(49),
  arrows: ch(50), // pilar per salva
  hourglass: ch(51), // tid
  speed: ch(52),
  sight: ch(53),
  carry: ch(54),
  population: ch(55),
  // Enheter och djur
  villager: ch(56),
  swordsman: ch(57),
  archer: ch(58),
  scout: ch(59),
  longswordsman: ch(60),
  lightCavalry: ch(61),
  sheep: ch(62),
  deer: ch(63),
  boar: ch(64),
  // Fler byggnader
  house: ch(65),
  farm: ch(66),
  monastery: ch(67),
  keep: ch(68), // borg (castle är epoken)
  palisade: ch(69),
  // Fler uppgraderingar
  loom: ch(70),
  doubleBitAxe: ch(71),
  bowSaw: ch(72),
  horseCollar: ch(73),
  forging: ch(74),
  ironCasting: ch(75),
  fletching: ch(76),
  conscription: ch(77),
  // Hållningar
  aggressive: ch(78),
  standGround: ch(79),
  stances: ch(80), // blandade hållningar
  // Ordrar och knappar
  build: ch(81),
  work: ch(82), // tillbaka till arbetet
  axe: ch(83),
  berries: ch(84),
  butcher: ch(85),
  move: ch(86),
  attackMove: ch(87),
  retreat: ch(88), // vit flagga
  rally: ch(89),
  pin: ch(90),
  demolish: ch(91),
  erase: ch(92),
  stop: ch(93),
  dropOff: ch(94),
  shelter: ch(95),
  leave: ch(96), // släpp ut ur skydd
  auto: ch(97),
  mixed: ch(98), // olika samlingsplatser
  idle: ch(99),
  follow: ch(100),
  explore: ch(101),
  lock: ch(102),
  unlock: ch(103),
  back: ch(104),
  deselect: ch(105),
  queue: ch(106),
  upgrade: ch(107), // antal uppgraderingar
  economy: ch(108), // menyn Ekonomi
  military: ch(109), // menyn Militär
  // Kartan
  sprout: ch(110),
  tree: ch(111),
  raise: ch(112),
  lower: ch(113),
  flatten: ch(114),
  smooth: ch(115),
  // System
  close: ch(116),
  check: ch(117),
  ring: ch(118), // inte klar
  play: ch(119),
  pause: ch(120),
  gear: ch(121),
  fullscreen: ch(122),
  reset: ch(123),
  dice: ch(124),
  newMatch: ch(125),
  test: ch(126),
  pointer: ch(127),
  info: ch(134),
  rotate: ch(135), // vrid telefonen
  design: ch(136), // speldesign: ritning och penna
  headphones: ch(137), // provlyssning
  // Stridslabbet
  tools: ch(128),
  teamBlue: ch(129),
  teamPurple: ch(130),
  computer: ch(131), // datorn styr
  player: ch(132), // du styr
  edit: ch(133),
} as const;

export type IconName = keyof typeof ICON;
