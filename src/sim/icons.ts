// Ikoner som saknas bland emojierna (katapult, ballista, städ, väderkvarn …). Varje ikon är ett eget
// tecken i Unicodes privata område, så det kan skrivas i texter precis som en emoji. src/ui/icons.ts
// byter tecknet mot en tecknad bild överallt i gränssnittet. Bara tecken – inget DOM här.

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
  university: ch(42), // akademi: bok och valvbåge
  cannonTower: ch(43), // kanontorn
  // Borgens enheter
  drabant: ch(44), // stor sköld och yxa
  eliteDrabant: ch(45), // samma med krona och två yxor
  petard: ch(46), // krutfat med brinnande stubin
  trebuchet: ch(47), // blida
  // Akademin och borgen
  fortWall: ch(48), // mur med kraftiga tinnar och järnband
  keep: ch(49), // kastal: brett torn
  arrowslit: ch(50), // skottglugg
  hoardings: ch(51), // skyttegång av trä på borgmur
  // Ordrar
  convert: ch(52), // munkens stav med strålar (omvänd)
  // Smedjans tredje nivå
  damaskSteel: ch(53), // glödande klinga med vågmönster
  plateMail: ch(54),
  plateBarding: ch(55),
  bracer: ch(56), // skyttens armskena med spännen
  brigandine: ch(57), // nitad jacka
  // Murbräckorna
  ram: ch(58), // tak av hudar på hjul, stock med trubbig ände
  cappedRam: ch(59), // brädtak, stock med järnhuvud
  siegeRam: ch(60), // järnplåtstak, stock med spetsigt järnhuvud
  // Kasernen
  greatsword: ch(61), // tvåhandssvärd med långt handtag
  champion: ch(62), // tvåhandssvärd i en gyllene lagerkrans
  halberd: ch(63), // hellebard
  squires: ch(64), // stövel med fartstreck
  gambeson: ch(65), // stoppad vapenrock
  // Villagern
  villager: ch(66), // bonde med halmhatt, blå krage och yxa över axeln (som modellen på kartan)
} as const;

export type IconName = keyof typeof ICON;
