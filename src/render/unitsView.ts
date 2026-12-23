// Ritar enheter, byggnader, spökbyggnad, markeringsringar, hälsostaplar och order-markeringar.
// Läser simuleringens tillstånd varje bildruta och interpolerar mellan tickar.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { UNIT_TYPES, BUILDING_TYPES, RESOURCES, CARRY_CAPACITY, FARM_FOOD, ageIndex, type Age, type BuildingKind, type UnitKind, type ResourceKind } from '../sim/defs';
import { heightAt } from '../sim/testMap';
import { TICK_SECONDS, type Building, type GateAxis, type World } from '../sim/world';
import type { Ghost, Ping } from '../game/controller';
import { PALETTE, TEAM_COLORS } from './palette';
import { buildTownCenter } from './world';
import { Horseman } from './horse';

/** Spelaren vid den här skärmen (samma som controllerns PLAYER). */
const PLAYER = 0;

const lambert = (color: number) => new THREE.MeshLambertMaterial({ color, flatShading: true });

// --- Delade geometrier och material ---
const GEO = {
  // Munk: lång kåpa, kal hjässa med krans, rep i lagfärg, stav.
  robe: new THREE.CylinderGeometry(0.12, 0.22, 0.62, 7).translate(0, 0.31, 0),
  cowl: new THREE.CylinderGeometry(0.15, 0.13, 0.1, 7).translate(0, 0.62, -0.02),
  monkHead: new THREE.IcosahedronGeometry(0.11, 0).translate(0, 0.73, 0),
  tonsure: new THREE.TorusGeometry(0.095, 0.03, 4, 8).rotateX(Math.PI / 2).translate(0, 0.76, 0),
  rope: new THREE.TorusGeometry(0.155, 0.025, 4, 8).rotateX(Math.PI / 2).translate(0, 0.38, 0),
  ropeEnd: new THREE.BoxGeometry(0.04, 0.2, 0.04).translate(0.1, 0.28, 0.13),
  staff: new THREE.CylinderGeometry(0.02, 0.022, 1.05, 4).translate(0.24, 0.52, 0.06),
  staffTop: new THREE.TorusGeometry(0.06, 0.016, 4, 8).translate(0.24, 1.08, 0.06),
  // Relik: ett litet gyllene skrin med sadeltak (Kit används inte här, så geometrin finns färdig).
  relicBox: new THREE.BoxGeometry(0.3, 0.2, 0.2).translate(0, 0.1, 0),
  relicLid: new THREE.CylinderGeometry(0.115, 0.115, 0.32, 3).rotateZ(Math.PI / 2).rotateX(Math.PI / 6).translate(0, 0.23, 0),
  relicGem: new THREE.OctahedronGeometry(0.05, 0).translate(0, 0.33, 0),
  relicGlow: new THREE.CircleGeometry(0.42, 16).rotateX(-Math.PI / 2).translate(0, 0.02, 0),
  // Relik-indikator på klostrets klocktorn: gyllene vimpel, stång, klot och sken.
  relicFlagPole: new THREE.CylinderGeometry(0.025, 0.03, 0.65, 5).translate(0, 0.325, 0),
  relicFlagOrb: new THREE.OctahedronGeometry(0.075, 0).translate(0, 0.68, 0),
  relicFlag: (() => {
    const s = new THREE.Shape();
    s.moveTo(0, -0.18);
    s.lineTo(0.78, -0.13);
    s.lineTo(0.58, 0);
    s.lineTo(0.78, 0.13);
    s.lineTo(0, 0.18);
    s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: false }).translate(0, 0, -0.0175);
  })(),
  relicFlagGem: new THREE.OctahedronGeometry(0.065, 0).scale(1, 1, 0.55),
  relicBeaconGlow: new THREE.CircleGeometry(0.52, 16),
  vBody: new THREE.CylinderGeometry(0.13, 0.17, 0.4, 6).translate(0, 0.2, 0),
  vHead: new THREE.IcosahedronGeometry(0.11, 0).translate(0, 0.5, 0),
  vHat: new THREE.ConeGeometry(0.15, 0.14, 6).translate(0, 0.62, 0),
  vTool: new THREE.BoxGeometry(0.04, 0.04, 0.32).translate(0.16, 0.28, 0.08),
  sBody: new THREE.CylinderGeometry(0.17, 0.21, 0.48, 6).translate(0, 0.24, 0),
  sHead: new THREE.IcosahedronGeometry(0.12, 0).translate(0, 0.6, 0),
  sHelm: new THREE.SphereGeometry(0.135, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.62, 0),
  sSpear: new THREE.CylinderGeometry(0.02, 0.02, 0.95, 4).translate(0.22, 0.45, 0.05),
  sTip: new THREE.ConeGeometry(0.05, 0.14, 4).translate(0.22, 0.98, 0.05),
  sShield: new THREE.BoxGeometry(0.05, 0.3, 0.24).translate(-0.2, 0.3, 0.05),
  // Svärdsman: svärd och rund sköld.
  blade: new THREE.BoxGeometry(0.045, 0.42, 0.02).translate(0.23, 0.5, 0.13),
  guard: new THREE.BoxGeometry(0.15, 0.035, 0.04).translate(0.23, 0.29, 0.13),
  roundShield: new THREE.CylinderGeometry(0.17, 0.17, 0.04, 8).rotateZ(Math.PI / 2).translate(-0.22, 0.33, 0.05),
  boss: new THREE.SphereGeometry(0.05, 6, 4).translate(-0.25, 0.33, 0.05),
  // Spjutbärare: långt spjut, spetsig hjälm, smal sköld.
  pike: new THREE.CylinderGeometry(0.018, 0.018, 1.3, 4).translate(0.22, 0.6, 0.08),
  pikeTip: new THREE.ConeGeometry(0.045, 0.16, 4).translate(0.22, 1.33, 0.08),
  kettle: new THREE.ConeGeometry(0.15, 0.2, 6).translate(0, 0.74, 0),
  kiteShield: new THREE.BoxGeometry(0.05, 0.38, 0.18).translate(-0.2, 0.32, 0.06),
  // Bågskytt: luva, båge, koger.
  aBody: new THREE.CylinderGeometry(0.14, 0.19, 0.44, 6).translate(0, 0.22, 0),
  hood: new THREE.ConeGeometry(0.14, 0.22, 6).translate(0, 0.7, -0.01),
  bow: new THREE.TorusGeometry(0.27, 0.018, 4, 12, Math.PI).rotateZ(-Math.PI / 2).translate(-0.17, 0.45, 0.14),
  bowString: new THREE.CylinderGeometry(0.005, 0.005, 0.54, 3).translate(-0.17, 0.45, 0.14),
  quiver: new THREE.CylinderGeometry(0.05, 0.05, 0.3, 5).rotateX(0.35).translate(0.08, 0.42, -0.17),
  quiverArrows: new THREE.ConeGeometry(0.06, 0.08, 5).rotateX(0.35).translate(0.08, 0.6, -0.11),
  // Häst (pansarryttare, lätt ryttare och stallets hage; spejaren har den nya i horse.ts).
  horseBody: new THREE.BoxGeometry(0.27, 0.25, 0.66).translate(0, 0.45, 0),
  horseNeck: new THREE.BoxGeometry(0.16, 0.34, 0.15).rotateX(0.55).translate(0, 0.66, 0.3),
  horseHead: new THREE.BoxGeometry(0.14, 0.14, 0.27).translate(0, 0.79, 0.45),
  horseTail: new THREE.BoxGeometry(0.06, 0.26, 0.06).rotateX(-0.4).translate(0, 0.45, -0.37),
  horseLeg: new THREE.CylinderGeometry(0.04, 0.035, 0.34, 4).translate(0, 0.17, 0),
  rider: new THREE.CylinderGeometry(0.11, 0.14, 0.3, 6).translate(0, 0.72, -0.04),
  riderHead: new THREE.IcosahedronGeometry(0.1, 0).translate(0, 0.96, -0.04),
  saddle: new THREE.BoxGeometry(0.3, 0.06, 0.26).translate(0, 0.6, -0.04),
  // Kastare: läderhätta, kastspjut i handen och fler på ryggen, liten flätad sköld.
  cap: new THREE.SphereGeometry(0.13, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.62, 0),
  javelinHand: new THREE.CylinderGeometry(0.014, 0.014, 0.62, 4).rotateX(-0.5).translate(0.2, 0.55, 0.1),
  javelinBack: new THREE.CylinderGeometry(0.012, 0.012, 0.55, 4).rotateZ(0.3).translate(0.05, 0.5, -0.17),
  buckler: new THREE.CylinderGeometry(0.13, 0.13, 0.035, 8).rotateZ(Math.PI / 2).translate(-0.2, 0.32, 0.06),
  // Pansarryttare.
  caparison: new THREE.BoxGeometry(0.33, 0.2, 0.7).translate(0, 0.36, 0),
  chanfron: new THREE.BoxGeometry(0.15, 0.1, 0.2).translate(0, 0.84, 0.47),
  kRider: new THREE.CylinderGeometry(0.12, 0.15, 0.32, 6).translate(0, 0.73, -0.04),
  kTabard: new THREE.BoxGeometry(0.2, 0.2, 0.26).translate(0, 0.68, -0.04),
  greatHelm: new THREE.CylinderGeometry(0.105, 0.11, 0.17, 6).translate(0, 0.98, -0.04),
  plume: new THREE.ConeGeometry(0.05, 0.16, 4).translate(0, 1.14, -0.06),
  kLance: new THREE.CylinderGeometry(0.02, 0.025, 1.3, 5).rotateX(1.35).translate(0.18, 0.85, 0.32),
  kLanceTip: new THREE.ConeGeometry(0.035, 0.14, 4).rotateX(1.35 - Math.PI).translate(0.18, 0.99, 0.97),
  kShield: new THREE.BoxGeometry(0.04, 0.3, 0.2).translate(-0.17, 0.72, 0.0),
  // --- Borgtidens uppgraderade modeller (byts in när linjeuppgraderingen är klar) ---
  // Långsvärdsman: ringbrynja, axelskydd, hjälm med nässkydd, långt svärd och sköld med lagfärg.
  mailSkirt: new THREE.CylinderGeometry(0.2, 0.24, 0.2, 7).translate(0, 0.1, 0),
  pauldrons: mergeGeometries([
    new THREE.SphereGeometry(0.08, 5, 3).scale(1, 0.7, 1).translate(-0.17, 0.48, 0),
    new THREE.SphereGeometry(0.08, 5, 3).scale(1, 0.7, 1).translate(0.17, 0.48, 0),
  ]),
  nasalHelm: mergeGeometries([
    new THREE.CylinderGeometry(0.12, 0.135, 0.16, 7).translate(0, 0.66, 0),
    new THREE.ConeGeometry(0.12, 0.1, 7).translate(0, 0.79, 0),
    new THREE.BoxGeometry(0.025, 0.1, 0.03).translate(0, 0.6, 0.13),
  ]),
  longBlade: new THREE.BoxGeometry(0.055, 0.6, 0.022).translate(0.24, 0.6, 0.14),
  longGuard: new THREE.BoxGeometry(0.22, 0.04, 0.05).translate(0.24, 0.3, 0.14),
  pommel: new THREE.SphereGeometry(0.035, 5, 3).translate(0.24, 0.2, 0.14),
  heaterShield: new THREE.BoxGeometry(0.05, 0.42, 0.26).translate(-0.22, 0.32, 0.06),
  shieldBand: new THREE.BoxGeometry(0.055, 0.08, 0.27).translate(-0.22, 0.38, 0.06),
  // Pikenerare: bröstharnesk, morionhjälm med brätte, mycket lång pik som hålls med båda händerna.
  cuirass: new THREE.CylinderGeometry(0.18, 0.19, 0.24, 7).translate(0, 0.32, 0),
  morion: mergeGeometries([
    new THREE.CylinderGeometry(0.2, 0.2, 0.025, 8).translate(0, 0.66, 0),
    new THREE.SphereGeometry(0.12, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.66, 0),
    new THREE.BoxGeometry(0.03, 0.08, 0.2).translate(0, 0.78, 0),
  ]),
  longPike: new THREE.CylinderGeometry(0.018, 0.02, 1.8, 4).rotateX(-0.08).translate(0.22, 0.82, 0.1),
  longPikeTip: new THREE.ConeGeometry(0.045, 0.22, 4).rotateX(-0.08).translate(0.22, 1.82, 0.02),
  pikePennant: new THREE.BoxGeometry(0.01, 0.12, 0.18).translate(0.22, 1.58, -0.08),
  // Armborstskytt: sallad (hjälm), vadderad väst, armborst framför sig och bultkoger vid höften.
  sallet: mergeGeometries([
    new THREE.SphereGeometry(0.135, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.62, 0),
    new THREE.ConeGeometry(0.06, 0.16, 4).rotateX(-Math.PI / 2).translate(0, 0.66, -0.17),
  ]),
  xbowStock: new THREE.BoxGeometry(0.06, 0.06, 0.42).translate(0.05, 0.42, 0.22),
  xbowProd: new THREE.TorusGeometry(0.15, 0.022, 4, 10, Math.PI).rotateX(Math.PI / 2).translate(0.05, 0.44, 0.28),
  boltCase: new THREE.BoxGeometry(0.08, 0.22, 0.08).translate(0.19, 0.24, -0.06),
  // Elitkastare: läderharnesk, metallhätta, stor rund sköld med lagfärgad kant, fler spjut.
  eliteCap: mergeGeometries([
    new THREE.SphereGeometry(0.135, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.62, 0),
    new THREE.CylinderGeometry(0.15, 0.15, 0.02, 8).translate(0, 0.62, 0),
  ]),
  bigBuckler: new THREE.CylinderGeometry(0.18, 0.18, 0.035, 9).rotateZ(Math.PI / 2).translate(-0.21, 0.34, 0.06),
  bucklerRim: new THREE.TorusGeometry(0.18, 0.022, 4, 12).rotateY(Math.PI / 2).translate(-0.23, 0.34, 0.06),
  // Lätt ryttare: grå häst, sadeltäcke och mantel i lagfärg, hjälm med spets, lans med vimpel.
  saddleCloth: new THREE.BoxGeometry(0.32, 0.16, 0.36).translate(0, 0.5, -0.04),
  cape: new THREE.BoxGeometry(0.2, 0.3, 0.04).rotateX(0.25).translate(0, 0.7, -0.17),
  spikeHelm: mergeGeometries([
    new THREE.SphereGeometry(0.114, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.97, -0.04),
    new THREE.ConeGeometry(0.035, 0.12, 4).translate(0, 1.12, -0.04),
  ]),
  lcLance: new THREE.CylinderGeometry(0.016, 0.018, 1.2, 4).rotateX(1.2).translate(0.17, 0.88, 0.22),
  pennant: new THREE.BoxGeometry(0.01, 0.1, 0.16).translate(0.17, 1.1, -0.2),
  // --- Djur ---
  // Får: ullig kropp, mörkt huvud, korta ben. Halsband i lagfärg när fåret har en ägare.
  wool: new THREE.DodecahedronGeometry(0.2, 0).scale(1, 0.85, 1.35).translate(0, 0.3, -0.02),
  woolTop: new THREE.DodecahedronGeometry(0.13, 0).translate(0, 0.43, 0.02),
  sheepHead: new THREE.BoxGeometry(0.12, 0.13, 0.17).translate(0, 0.36, 0.27),
  sheepEar: new THREE.BoxGeometry(0.2, 0.03, 0.05).translate(0, 0.4, 0.24),
  collar: new THREE.TorusGeometry(0.085, 0.022, 4, 10).rotateX(0.5).translate(0, 0.35, 0.2),
  sheepLeg: new THREE.CylinderGeometry(0.03, 0.025, 0.2, 4).translate(0, 0.1, 0),
  // Hjort: smal brun kropp, ljus mage, lång hals, horn.
  deerBody: new THREE.BoxGeometry(0.2, 0.2, 0.5).translate(0, 0.46, 0),
  deerBelly: new THREE.BoxGeometry(0.16, 0.06, 0.42).translate(0, 0.35, 0),
  deerNeck: new THREE.BoxGeometry(0.1, 0.28, 0.1).rotateX(0.45).translate(0, 0.64, 0.22),
  deerHead: new THREE.BoxGeometry(0.1, 0.1, 0.2).translate(0, 0.78, 0.32),
  antlers: mergeGeometries([
    new THREE.CylinderGeometry(0.012, 0.015, 0.22, 3).rotateZ(0.5).translate(-0.06, 0.92, 0.27),
    new THREE.CylinderGeometry(0.012, 0.015, 0.22, 3).rotateZ(-0.5).translate(0.06, 0.92, 0.27),
    new THREE.CylinderGeometry(0.01, 0.012, 0.1, 3).rotateX(0.6).translate(-0.1, 0.98, 0.3),
    new THREE.CylinderGeometry(0.01, 0.012, 0.1, 3).rotateX(0.6).translate(0.1, 0.98, 0.3),
  ]),
  deerTail: new THREE.BoxGeometry(0.06, 0.08, 0.04).translate(0, 0.52, -0.27),
  deerLeg: new THREE.CylinderGeometry(0.025, 0.02, 0.36, 4).translate(0, 0.18, 0),
  // Vildsvin: tung, mörk kropp, lågt huvud, betar och borst längs ryggen.
  boarBody: new THREE.BoxGeometry(0.3, 0.28, 0.6).translate(0, 0.36, -0.02),
  boarHump: new THREE.BoxGeometry(0.24, 0.12, 0.3).translate(0, 0.53, 0.08),
  boarHead: new THREE.BoxGeometry(0.2, 0.2, 0.24).rotateX(0.3).translate(0, 0.32, 0.36),
  boarSnout: new THREE.CylinderGeometry(0.055, 0.06, 0.08, 6).rotateX(Math.PI / 2).translate(0, 0.27, 0.5),
  tusks: mergeGeometries([
    new THREE.ConeGeometry(0.018, 0.1, 4).rotateX(-0.5).translate(-0.07, 0.3, 0.47),
    new THREE.ConeGeometry(0.018, 0.1, 4).rotateX(-0.5).translate(0.07, 0.3, 0.47),
  ]),
  bristle: new THREE.BoxGeometry(0.04, 0.07, 0.5).translate(0, 0.6, 0.02),
  boarLeg: new THREE.CylinderGeometry(0.04, 0.035, 0.24, 4).translate(0, 0.12, 0),
  /** Kastspjut i luften. */
  javelin: new THREE.CylinderGeometry(0.018, 0.018, 0.6, 4).rotateX(Math.PI / 2),
  /** Pil i luften. */
  arrow: new THREE.BoxGeometry(0.025, 0.025, 0.42),
  /** Katapultens sten och ballistans bult i luften. */
  rock: new THREE.DodecahedronGeometry(0.11, 0),
  bolt: mergeGeometries([
    new THREE.CylinderGeometry(0.022, 0.022, 0.62, 4).rotateX(Math.PI / 2),
    new THREE.ConeGeometry(0.045, 0.12, 4).rotateX(Math.PI / 2).translate(0, 0, 0.36),
  ]),
  /** Dammpuff vid katapultens nedslag (skalas till skaderadien). */
  impact: new THREE.RingGeometry(0.55, 1, 20).rotateX(-Math.PI / 2),
  impactDust: new THREE.CircleGeometry(0.75, 10).rotateX(-Math.PI / 2),
  dPost: new THREE.CylinderGeometry(0.05, 0.05, 0.75, 5).translate(0, 0.37, 0),
  dBody: new THREE.CylinderGeometry(0.17, 0.2, 0.36, 6).translate(0, 0.45, 0),
  dHead: new THREE.IcosahedronGeometry(0.12, 0).translate(0, 0.74, 0),
  dArm: new THREE.BoxGeometry(0.6, 0.06, 0.06).translate(0, 0.52, 0),
  dBand: new THREE.CylinderGeometry(0.205, 0.205, 0.07, 6).translate(0, 0.42, 0),
  ring: new THREE.RingGeometry(0.34, 0.44, 24).rotateX(-Math.PI / 2),
  ping: new THREE.RingGeometry(0.3, 0.42, 28).rotateX(-Math.PI / 2),
  bar: new THREE.PlaneGeometry(0.6, 0.07),
  /** Last på ryggen: knyte/stockar/klumpar i resursens färg. */
  carry: new THREE.DodecahedronGeometry(0.11, 0).scale(1.1, 0.9, 0.8).translate(0, 0.36, -0.17),
};

const MAT = {
  // Munkens kåpa och reliken (guld som guldikonen).
  robe: lambert(0x8a5a32),
  robeDark: lambert(0x5e3b20),
  relic: lambert(0xe3b53e),
  relicDark: lambert(0xb98a22),
  relicGem: new THREE.MeshLambertMaterial({ color: 0xc0392b, emissive: 0x6a1010 }),
  relicGlow: new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.35, depthWrite: false }),
  relicFlag: new THREE.MeshLambertMaterial({ color: 0xf5cb4c, emissive: 0x7a5508, flatShading: true }),
  relicBeaconGlow: new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.42, depthWrite: false }),
  skin: lambert(0xf0c9a0),
  tunic: lambert(0xc9a06a),
  tool: lambert(PALETTE.woodDark),
  metal: lambert(0x9da3a8),
  straw: lambert(0xd9c27a),
  post: lambert(PALETTE.woodDark),
  horse: lambert(0x8a5a3a),
  horseDark: lambert(0x4a3424),
  horseGrey: lambert(0xb9b2a6),
  mane: lambert(0x3b2a1e),
  leather: lambert(0x7a5634),
  arrow: lambert(0x5a4632),
  rockShot: lambert(0x8f8a80),
  wheel: lambert(0x4a3b2c),
  wool: lambert(0xf1ece0),
  sheepFace: lambert(0x3a332c),
  deer: lambert(0xa8703f),
  deerLight: lambert(0xe8d3b0),
  antler: lambert(0xd9c9a5),
  boar: lambert(0x4a3b33),
  boarDark: lambert(0x2c231e),
  tusk: lambert(0xf3efe2),
  hoof: lambert(0x2a2420),
  team: TEAM_COLORS.map((c) => lambert(c)),
  ring: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false }),
  /** Fienden man granskar. */
  inspectRing: new THREE.MeshBasicMaterial({ color: 0xff5a4a, transparent: true, opacity: 0.85, depthWrite: false }),
  hoverRing: new THREE.MeshBasicMaterial({ color: 0xfff2a8, transparent: true, opacity: 0.7, depthWrite: false }),
  barBg: new THREE.MeshBasicMaterial({ color: 0x2b2620, depthTest: false }),
  barFill: new THREE.MeshBasicMaterial({ color: 0x7bd36b, depthTest: false }),
  barLow: new THREE.MeshBasicMaterial({ color: 0xe0604a, depthTest: false }),
  barBuild: new THREE.MeshBasicMaterial({ color: 0xffe08a, depthTest: false }),
  ghostOk: new THREE.MeshBasicMaterial({ color: 0x7dff9a, transparent: true, opacity: 0.45, depthWrite: false }),
  ghostBad: new THREE.MeshBasicMaterial({ color: 0xff6a5a, transparent: true, opacity: 0.45, depthWrite: false }),
  scaffold: lambert(0xe3c99a),
  carry: {
    food: lambert(RESOURCES.food.color),
    wood: lambert(PALETTE.treeTrunk),
    gold: lambert(RESOURCES.gold.color),
    stone: lambert(RESOURCES.stone.color),
  } as Record<ResourceKind, THREE.Material>,
};

interface UnitObj {
  root: THREE.Group;
  body: THREE.Group;
  /** Hästens ben (galopp). */
  legs: THREE.Object3D[];
  ring: THREE.Mesh;
  bar: HealthBar;
  carry?: THREE.Mesh;
  /** Ryttare med den nya hästen (skelett och riktiga gångarter). Sköter sin egen riktning och animation. */
  horseman?: Horseman;
  /** Munk: reliken den bär (syns bara då). */
  relic?: THREE.Group;
  /** Katapult: kastarmen (svänger när den skjuter) och stenen i skopan. */
  arm?: THREE.Object3D;
  armStone?: THREE.Object3D;
  /** Ägaren, typen och kadaver-läget objektet skapades för (fåret byter färg, djuret faller, enheten uppgraderas). */
  owner: number;
  kind: UnitKind;
  carcass: boolean;
}

interface BuildingObj {
  root: THREE.Group;
  body: THREE.Group;
  roofs: THREE.Object3D[];
  /** Delar som snurrar när byggnaden är klar (kvarnens vingar). */
  spinners: THREE.Object3D[];
  bar: HealthBar;
  /** Ägarens epok när modellen byggdes (byggnaderna byter utseende med epoken, som i AoE2). */
  age: Age;
  /** Mur: vilka grannrutor som också är mur (1 = +x, 2 = −x, 4 = +z, 8 = −z). Modellen byggs om när den ändras. */
  mask: number;
  /** Markeringsram på marken runt grunden (skapas när byggnaden markeras första gången). */
  sel?: THREE.Mesh;
  /** Port: dörrarnas gångjärn, järnbommen (låst) och hur öppen den är (0..1). */
  doors?: THREE.Object3D[];
  gateBar?: THREE.Object3D;
  gateOpen?: number;
  gateTime?: number;
  /** Åker: grödan (växer när den är klar, krymper när den skördas) och jorden. */
  crops?: THREE.Object3D;
  soil?: THREE.Mesh;
  /** Kloster: guldvimpel och sken på klocktornet (syns bara när minst en relik finns i klostret). */
  relicIndicator?: THREE.Group;
}

class HealthBar {
  readonly group = new THREE.Group();
  private fill: THREE.Mesh;
  constructor() {
    const bg = new THREE.Mesh(GEO.bar, MAT.barBg);
    bg.scale.set(1.08, 1.6, 1);
    this.fill = new THREE.Mesh(GEO.bar, MAT.barFill);
    bg.renderOrder = 10;
    this.fill.renderOrder = 11;
    this.group.add(bg, this.fill);
  }
  set(frac: number, mat: THREE.Material): void {
    const f = Math.max(0, Math.min(1, frac));
    this.fill.scale.x = Math.max(0.001, f);
    this.fill.position.x = -0.3 * (1 - f);
    this.fill.material = mat;
  }
}

export class UnitsView {
  readonly root = new THREE.Group();
  private units = new Map<number, UnitObj>();
  private buildings = new Map<number, BuildingObj>();
  private arrowMeshes: THREE.Mesh[] = [];
  private impactMeshes: THREE.Group[] = [];
  private tcSel: THREE.Mesh[] = [];
  private ghostObj: THREE.Group | null = null;
  private ghostKind: BuildingKind | null = null;
  /** Rutan spökåkern senast böjdes efter marken på. */
  private ghostDraped = '';
  private wallGhosts: THREE.Group[] = [];
  private relicObjs: THREE.Group[] = [];
  private pingMeshes: THREE.Mesh[] = [];
  /**
   * Fog of war: syns punkten för spelaren? Fiender och djur i dimman ritas inte (egna alltid).
   * Null = allt syns.
   */
  sees: ((x: number, z: number) => boolean) | null = null;

  constructor(private world: World) {}

  setWorld(world: World): void {
    this.world = world;
    for (const o of this.units.values()) this.dropUnit(o);
    for (const o of this.buildings.values()) this.root.remove(o.root);
    this.units.clear();
    this.buildings.clear();
    this.setGhost(null);
  }

  private dropUnit(o: UnitObj): void {
    this.root.remove(o.root);
    o.horseman?.dispose();
  }

  sync(alpha: number, selection: Set<number>, hover: Set<number>, camera: THREE.Camera, ghost: Ghost | null, pings: Ping[], selectedBuildings: readonly number[] = [], inspected: number | null = null): void {
    const map = this.world.map;
    const time = this.world.time;

    // --- Enheter ---
    const alive = new Set<number>();
    const carriers = new Set<number>();
    for (const r of this.world.relics) if (r.carrier !== null) carriers.add(r.carrier);
    for (const u of this.world.units) {
      alive.add(u.id);
      let o = this.units.get(u.id);
      if (o && (o.owner !== u.owner || o.carcass !== u.carcass || o.kind !== u.kind)) {
        // Fåret fick ny ägare (halsbandets färg), djuret dog eller enheten uppgraderades (ny modell): bygg om.
        this.dropUnit(o);
        o = undefined;
      }
      if (!o) {
        o = createUnit(u.kind, u.owner, u.carcass, u.id);
        this.units.set(u.id, o);
        this.root.add(o.root);
      }
      // I ett skydd, eller en fiende/ett okänt djur i dimman: syns inte.
      // Utforskade vildsvin och hjortar (och deras kadaver) syns genom dimman (som i AoE2).
      const inSight = u.owner === PLAYER || !this.sees || this.sees(u.x, u.z);
      o.root.visible = u.garrisonedIn === null && (inSight || this.world.canSeeUnit(PLAYER, u));
      if (!o.root.visible) continue;
      const x = u.px + (u.x - u.px) * alpha;
      const z = u.pz + (u.z - u.pz) * alpha;
      const y = heightAt(map, x, z);
      o.root.position.set(x, y, z);
      o.body.rotation.y = o.horseman ? 0 : u.facing;
      if (u.carcass) {
        // Kadaver: ligger på sidan, ingen hälsostapel. Krymper lite när maten tar slut.
        const left = Math.max(0, u.food) / (UNIT_TYPES[u.kind].food ?? 100);
        o.body.scale.setScalar(0.75 + 0.25 * left);
        const selected = selection.has(u.id);
        o.ring.visible = selected || hover.has(u.id);
        o.ring.material = selected ? MAT.ring : MAT.hoverRing;
        o.bar.group.visible = false;
        continue;
      }

      // Små animationer: utfall vid slag, studs vid träff, gung vid bygge.
      // Hugg vid insamling animeras som ett utfall.
      const sinceAttack = Math.min(time - u.lastAttackAt, time - u.lastWorkAt);
      // Skyttar rycker bakåt när de skjuter, övriga gör ett utfall.
      const lungeDir = UNIT_TYPES[u.kind].projectileSpeed ? -0.5 : 1;
      // Närstrid: utfallet når längst fram när skadan landar (slagets längd), sedan tillbaka.
      const lungeT = lungeDir > 0 ? Math.max(0.25, this.world.meleeTuning.strikeDelay * 2) : 0.25;
      const lunge = sinceAttack < lungeT ? Math.sin((sinceAttack / lungeT) * Math.PI) * 0.12 * lungeDir : 0;
      if (o.legs.length) {
        // Hästen galopperar när den rör sig.
        const moving = Math.hypot(u.x - u.px, u.z - u.pz) > 1e-3;
        o.legs.forEach((leg, i) => (leg.rotation.x = moving ? Math.sin(time * 14 + (i % 2 === 0 ? 0 : Math.PI) + (i < 2 ? 0 : 0.8)) * 0.5 : 0));
      }
      o.body.position.set(Math.sin(u.facing) * lunge, u.isBuilding ? Math.abs(Math.sin(time * 9)) * 0.05 : 0, Math.cos(u.facing) * lunge);
      const sinceHit = time - u.lastHitAt;
      const squash = sinceHit < 0.15 ? 1 - Math.sin((sinceHit / 0.15) * Math.PI) * 0.15 : 1;
      o.body.scale.set(1, squash, 1);

      if (o.horseman) {
        // Markens lutning mäts en halv hästlängd fram och bak.
        const fx = Math.sin(u.facing) * 0.28;
        const fz = Math.cos(u.facing) * 0.28;
        const slope = Math.atan2(heightAt(map, x + fx, z + fz) - heightAt(map, x - fx, z - fz), 0.56);
        // Tiden mellan tickarna, så att animationen går mjukt och inte i 20 steg per sekund.
        const smoothTime = time - (1 - alpha) * TICK_SECONDS;
        o.horseman.update({ x, z, facing: u.facing, time: smoothTime, sinceAttack: smoothTime - u.lastAttackAt, strike: this.world.meleeTuning.strikeDelay, slope });
      }
      if (o.relic) o.relic.visible = carriers.has(u.id);
      if (o.arm) {
        // Katapulten: armen slår upp mot stoppbommen när den skjuter, står kvar en stund och vevas sedan tillbaka.
        const t = time - u.lastAttackAt;
        const reload = UNIT_TYPES[u.kind].cooldown * 0.8;
        let a = MANGONEL_ARM_REST;
        if (t < 0.15) a = MANGONEL_ARM_REST + (MANGONEL_ARM_FIRED - MANGONEL_ARM_REST) * Math.sin((t / 0.15) * (Math.PI / 2));
        else if (t < 0.6) a = MANGONEL_ARM_FIRED;
        else if (t < reload) a = MANGONEL_ARM_FIRED + (MANGONEL_ARM_REST - MANGONEL_ARM_FIRED) * ((t - 0.6) / (reload - 0.6));
        o.arm.rotation.x = a;
        if (o.armStone) o.armStone.visible = t >= reload || t < 0.05;
      }
      if (o.carry) {
        o.carry.visible = u.carry > 0.5 && u.carryKind !== null;
        if (o.carry.visible) {
          o.carry.material = MAT.carry[u.carryKind!];
          o.carry.scale.setScalar(0.55 + 0.45 * (u.carry / CARRY_CAPACITY));
        }
      }

      const selected = selection.has(u.id);
      const looked = u.id === inspected;
      o.ring.visible = selected || looked || hover.has(u.id);
      o.ring.material = selected ? MAT.ring : looked ? MAT.inspectRing : MAT.hoverRing;

      const frac = u.hp / this.world.stats(u.owner, u.kind).hp;
      o.bar.group.visible = inSight && (selected || looked || frac < 1 || u.kind === 'dummy');
      if (o.bar.group.visible) {
        o.bar.set(frac, frac < 0.35 ? MAT.barLow : MAT.barFill);
        o.bar.group.quaternion.copy(camera.quaternion);
      }
    }
    for (const [id, o] of this.units) {
      if (!alive.has(id)) {
        this.dropUnit(o);
        this.units.delete(id);
      }
    }

    // --- Byggnader ---
    const aliveB = new Set<number>();
    const monasteriesWithRelic = new Set<number>();
    for (const r of this.world.relics) if (r.monastery !== null) monasteriesWithRelic.add(r.monastery);
    // Murrutor per ägare, så att varje murbit kan kopplas ihop med sina grannar.
    const size = this.world.map.size;
    const wallAt = new Map<number, number>();
    // Portar räknas som mur, så att murbitarna går ända fram till porten.
    for (const b of this.world.buildings) if (BUILDING_TYPES[b.kind].wall || BUILDING_TYPES[b.kind].gate) wallAt.set(b.tz * size + b.tx, b.owner);
    const wallMask = (b: Building): number => {
      const at = (x: number, z: number) => x >= 0 && z >= 0 && x < size && z < size && wallAt.get(z * size + x) === b.owner;
      const e = at(b.tx + 1, b.tz);
      const w = at(b.tx - 1, b.tz);
      const s = at(b.tx, b.tz + 1);
      const n = at(b.tx, b.tz - 1);
      // Diagonala kopplingar bara när de två angränsande sidorutorna är fria (annars bildas sneda strävor i 90°-hörn).
      const se = !e && !s && at(b.tx + 1, b.tz + 1);
      const sw = !w && !s && at(b.tx - 1, b.tz + 1);
      const ne = !e && !n && at(b.tx + 1, b.tz - 1);
      const nw = !w && !n && at(b.tx - 1, b.tz - 1);
      return (e ? 1 : 0) | (w ? 2 : 0) | (s ? 4 : 0) | (n ? 8 : 0) | (se ? 16 : 0) | (sw ? 32 : 0) | (ne ? 64 : 0) | (nw ? 128 : 0);
    };
    for (const b of this.world.buildings) {
      aliveB.add(b.id);
      let o = this.buildings.get(b.id);
      const mask = BUILDING_TYPES[b.kind].wall ? wallMask(b) : BUILDING_TYPES[b.kind].gate ? gateAxisMask(b.gateAxis) : 0;
      if (o && (o.age !== this.world.age[b.owner] || o.mask !== mask)) {
        // Ägaren har avancerat (ny epoks stil) eller muren har fått nya grannar: bygg om modellen.
        this.root.remove(o.root);
        o = undefined;
      }
      if (!o) {
        o = createBuildingObj(b, this.world.age[b.owner], mask);
        const baseY = footprintHeight(this.world, b.tx, b.tz, b.size);
        o.root.position.set(b.tx + b.size / 2, baseY, b.tz + b.size / 2);
        // Åkern följer marken i stället för att ligga som en platt platå på den högsta punkten.
        if (b.kind === 'farm') drapeFarm(o.body, this.world.map, b.tx + b.size / 2, b.tz + b.size / 2, baseY);
        this.buildings.set(b.id, o);
        this.root.add(o.root);
      }
      const p = b.progress;
      if (o.crops && o.soil) {
        // Åker: jorden plöjs under bygget, grödan står när den är klar och sjunker när den skördas.
        o.soil.material = p < 1 ? FARM_MAT.unplowed : FARM_MAT.soil;
        o.crops.visible = p >= 1;
        // Sjunker ner i jorden (inte skalas: stråna står på olika höjd när åkern följer en sluttning).
        o.crops.position.y = 0.08 - 0.36 * (1 - Math.max(0, Math.min(1, (b.food ?? 0) / (b.foodMax ?? FARM_FOOD))));
      } else {
        // Under bygge: väggarna växer, taket kommer först mot slutet.
        o.body.scale.y = 0.15 + 0.85 * easeOut(Math.min(1, p / 0.75));
      }
      for (const r of o.roofs) r.visible = p >= 0.75;
      if (o.doors) this.animateGate(b, o, p, time);
      if (p >= 1) for (const sp of o.spinners) sp.rotation.z = time * 0.9;
      if (o.relicIndicator) {
        // Visas bara när klostret är färdigt och har minst en relik.
        const hasRelic = p >= 1 && monasteriesWithRelic.has(b.id);
        o.relicIndicator.visible = hasRelic;
        if (hasRelic) {
          const flag = o.relicIndicator.getObjectByName('flag');
          if (flag) flag.rotation.y = Math.sin(time * 3.0 + b.id) * 0.22;
          const glow = o.relicIndicator.getObjectByName('glow');
          if (glow) {
            glow.quaternion.copy(camera.quaternion);
            glow.scale.setScalar(0.88 + 0.16 * Math.sin(time * 2.6 + b.id));
          }
        }
      }
      o.body.traverse((c) => {
        const m = c as THREE.Mesh;
        if (m.isMesh && m.userData.wall) m.material = p < 1 ? MAT.scaffold : (m.userData.finalMat as THREE.Material);
      });
      const isSel = selectedBuildings.includes(b.id);
      if (isSel && !o.sel) o.sel = createBuildingSelection(b.size);
      if (o.sel) {
        if (isSel && !o.sel.parent) o.root.add(o.sel);
        if (!isSel && o.sel.parent) o.root.remove(o.sel);
      }
      o.bar.group.visible = p < 1;
      if (p < 1) {
        o.bar.set(p, MAT.barBuild);
        o.bar.group.quaternion.copy(camera.quaternion);
      }
    }
    for (const [id, o] of this.buildings) {
      if (!aliveB.has(id)) {
        this.root.remove(o.root);
        this.buildings.delete(id);
      }
    }

    // --- Reliker: på marken (där spelaren har utforskat) och på klostrets trappa ---
    this.syncRelics(time);

    // --- Spökbyggnad ---
    const wallGhost = !!ghost && !!BUILDING_TYPES[ghost.kind].wall;
    this.setGhost(ghost && !wallGhost ? ghost.kind : null);
    this.syncWallGhost(wallGhost ? ghost!.tiles : []);
    if (ghost && this.ghostObj) {
      const s = BUILDING_TYPES[ghost.kind].size;
      const gy = footprintHeight(this.world, ghost.tx, ghost.tz, s);
      // Spökåkern följer också marken: byggs om och böjs när den flyttas till en ny ruta.
      if (ghost.kind === 'farm' && this.ghostDraped !== `${ghost.tx},${ghost.tz}`) {
        this.ghostKind = null;
        this.setGhost('farm');
        drapeFarm(this.ghostObj!, this.world.map, ghost.tx + s / 2, ghost.tz + s / 2, gy);
        this.ghostDraped = `${ghost.tx},${ghost.tz}`;
      }
      this.ghostObj!.position.set(ghost.tx + s / 2, gy + 0.02, ghost.tz + s / 2);
      // Port: vrids längs muren den ställs i (även diagonalt), men rutplattan ligger kvar längs rutnätet.
      if (BUILDING_TYPES[ghost.kind].gate) {
        const rot = gateRotation(this.world.gateAxisAt(ghost.tx, ghost.tz, PLAYER));
        this.ghostObj.rotation.y = rot;
        const plate = this.ghostObj.getObjectByName('plate');
        if (plate) plate.rotation.y = -rot;
      }
      const mat = ghost.valid ? MAT.ghostOk : MAT.ghostBad;
      this.ghostObj.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) (c as THREE.Mesh).material = mat;
      });
    }

    // --- Pilar i luften: båge från skytten till målet ---
    const projs = this.world.projectiles;
    while (this.arrowMeshes.length < projs.length) {
      const m = new THREE.Mesh(GEO.arrow, MAT.arrow);
      this.arrowMeshes.push(m);
      this.root.add(m);
    }
    this.arrowMeshes.forEach((m, i) => {
      const p = projs[i];
      const x = p ? p.px + (p.x - p.px) * alpha : 0;
      const z = p ? p.pz + (p.z - p.pz) * alpha : 0;
      m.visible = !!p && (p.owner === PLAYER || !this.sees || this.sees(x, z));
      if (!p || !m.visible) return;
      if (p.mode === 'bolt') {
        // Ballistans bult: nästan rak bana i axelhöjd.
        m.geometry = GEO.bolt;
        m.material = MAT.arrow;
        m.position.set(x, heightAt(map, x, z) + 0.5, z);
        m.rotation.set(0, Math.atan2(p.dx ?? 0, p.dz ?? 1), 0);
        return;
      }
      const ground = p.mode === 'ground';
      m.geometry = ground ? GEO.rock : p.shooter === 'skirmisher' || p.shooter === 'eliteSkirmisher' || p.shooter === 'villager' ? GEO.javelin : GEO.arrow;
      m.material = ground ? MAT.rockShot : MAT.arrow;
      const t = ground ? { x: p.tx ?? x, z: p.tz ?? z } : this.world.unitById(p.targetId);
      const done = Math.hypot(x - p.fromX, z - p.fromZ);
      const left = t ? Math.hypot(t.x - x, t.z - z) : 0;
      const f = done / Math.max(0.01, done + left);
      // Katapultstenen går i en hög båge, pilar i en låg (från tak/torntopp när fromY är satt).
      const arc = Math.sin(f * Math.PI) * (ground ? Math.min(3.2, (done + left) * 0.4) : Math.min(1.2, (done + left) * 0.18));
      const endY = ground ? 0.75 : 0.55;
      const baseY = p.fromY !== undefined ? p.fromY * (1 - f) + endY * f : endY;
      m.position.set(x, heightAt(map, x, z) + baseY + arc, z);
      const dx = p.x - p.px;
      const dz = p.z - p.pz;
      m.rotation.set(0, Math.atan2(dx, dz), 0);
      if (ground) m.rotateX(time * 6); // stenen snurrar
      else m.rotateX(-Math.cos(f * Math.PI) * 0.6 + (p.fromY !== undefined ? 0.35 : 0)); // näsan upp i början, ner på slutet
    });

    // --- Katapultens nedslag: en ring som växer till skaderadien och ett dammoln som tonar bort ---
    const impacts = this.world.impacts;
    while (this.impactMeshes.length < impacts.length) {
      const ring = new THREE.Mesh(GEO.impact, new THREE.MeshBasicMaterial({ color: 0xf3e3c3, transparent: true, depthWrite: false }));
      const dust = new THREE.Mesh(GEO.impactDust, new THREE.MeshBasicMaterial({ color: 0xb89d77, transparent: true, depthWrite: false }));
      ring.renderOrder = 3;
      dust.renderOrder = 3;
      const g = new THREE.Group();
      g.add(ring, dust);
      this.impactMeshes.push(g);
      this.root.add(g);
    }
    this.impactMeshes.forEach((g, i) => {
      const im = impacts[i];
      g.visible = !!im && (!this.sees || this.sees(im.x, im.z));
      if (!im || !g.visible) return;
      const k = Math.min(1, (time - im.time) / 0.8);
      g.position.set(im.x, heightAt(map, im.x, im.z) + 0.06, im.z);
      const [ring, dust] = g.children as THREE.Mesh[];
      ring.scale.setScalar(im.radius * (0.5 + 0.6 * k));
      (ring.material as THREE.MeshBasicMaterial).opacity = 0.75 * (1 - k);
      dust.scale.setScalar(im.radius * (0.6 + 0.5 * k));
      (dust.material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - k) * (1 - k);
    });

    // --- Markerat stadshus (samlingsplatsen ritas av RallyLines) ---
    // Alla markerade stadshus (TC-kortet markerar alla på en gång) får en ram.
    const tcs = selectedBuildings.filter((id) => id < 0).map((id) => this.world.producerById(id)).filter((p) => !!p);
    while (this.tcSel.length < tcs.length) {
      const m = createBuildingSelection(tcs[this.tcSel.length]!.size);
      this.tcSel.push(m);
      this.root.add(m);
    }
    this.tcSel.forEach((m, i) => {
      const tc = tcs[i];
      m.visible = !!tc;
      if (tc) m.position.set(tc.tx + tc.size / 2, footprintHeight(this.world, tc.tx, tc.tz, tc.size) + 0.04, tc.tz + tc.size / 2);
    });

    // --- Order-markeringar ---
    const now = performance.now();
    while (this.pingMeshes.length < pings.length) {
      const m = new THREE.Mesh(GEO.ping, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
      this.pingMeshes.push(m);
      this.root.add(m);
    }
    this.pingMeshes.forEach((m, i) => {
      const p = pings[i];
      m.visible = !!p;
      if (!p) return;
      const t = (now - p.at) / 700;
      m.position.set(p.x, heightAt(map, p.x, p.z) + 0.05, p.z);
      m.scale.setScalar(1.6 - t);
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.color.setHex(p.color);
      mat.opacity = 1 - t;
    });
  }

  /**
   * Reliker som ligger på marken syns när rutan är utforskad (som fyndigheter), med ett pulserande sken.
   * Reliker i ett kloster står på rad framför klostret. Burna reliker ritas av munken.
   */
  private syncRelics(time: number): void {
    const map = this.world.map;
    const perMonastery = new Map<number, number>();
    let i = 0;
    for (const r of this.world.relics) {
      if (r.carrier !== null) continue;
      let x = r.x;
      let z = r.z;
      let glow = true;
      if (r.monastery !== null) {
        const b = this.world.buildingById(r.monastery);
        if (!b) continue;
        const k = perMonastery.get(b.id) ?? 0;
        perMonastery.set(b.id, k + 1);
        // Framsidan (+z), i rader om fem.
        x = b.tx + 0.55 + (k % 5) * ((b.size - 1.1) / 4);
        z = b.tz + b.size + 0.25 + Math.floor(k / 5) * 0.4;
        glow = false;
      } else if (!this.world.isExplored(PLAYER, Math.floor(x), Math.floor(z))) continue;
      while (this.relicObjs.length <= i) {
        const g = createRelicModel(true);
        this.root.add(g);
        this.relicObjs.push(g);
      }
      const g = this.relicObjs[i++];
      g.visible = true;
      g.scale.setScalar(glow ? 1 : 0.8);
      g.position.set(x, heightAt(map, x, z), z);
      g.rotation.y = r.id * 1.3;
      const disc = g.getObjectByName('glow');
      if (disc) {
        disc.visible = glow;
        disc.scale.setScalar(0.85 + 0.15 * Math.sin(time * 2.4 + r.id));
      }
    }
    for (; i < this.relicObjs.length; i++) this.relicObjs[i].visible = false;
  }

  /** Murens spöke: en genomskinlig bit per ruta i raden (grön = läggs ut, röd = går inte/räcker inte). */
  private syncWallGhost(tiles: { tx: number; tz: number; ok: boolean }[]): void {
    while (this.wallGhosts.length < tiles.length) {
      const g = new THREE.Group();
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.9, 0.7).translate(0, 0.45, 0), MAT.ghostOk);
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), MAT.ghostOk);
      plate.position.y = 0.03;
      g.add(post, plate);
      this.root.add(g);
      this.wallGhosts.push(g);
    }
    this.wallGhosts.forEach((g, i) => {
      const t = tiles[i];
      g.visible = !!t;
      if (!t) return;
      g.position.set(t.tx + 0.5, footprintHeight(this.world, t.tx, t.tz, 1) + 0.02, t.tz + 0.5);
      const m = t.ok ? MAT.ghostOk : MAT.ghostBad;
      for (const c of g.children) (c as THREE.Mesh).material = m;
    });
  }

  /** Porten öppnas när egna enheter är nära (färdig och inte låst), annars stängs den. */
  private animateGate(b: Building, o: BuildingObj, p: number, time: number): void {
    const cx = b.tx + 0.5;
    const cz = b.tz + 0.5;
    const near = p >= 1 && !b.locked && this.world.units.some(
      (u) => u.owner === b.owner && u.garrisonedIn === null && !u.carcass && u.hp > 0 && Math.abs(u.x - cx) < 1.6 && Math.abs(u.z - cz) < 1.6,
    );
    const dt = Math.min(0.1, Math.max(0, time - (o.gateTime ?? time)));
    o.gateTime = time;
    const target = near ? 1 : 0;
    const cur = o.gateOpen ?? 0;
    o.gateOpen = cur + Math.sign(target - cur) * Math.min(Math.abs(target - cur), dt * 3);
    const a = easeOut(o.gateOpen) * 1.4;
    for (const d of o.doors!) d.rotation.y = (d.userData.door as number) * -a;
    if (o.gateBar) o.gateBar.visible = !!b.locked && p >= 1;
  }

  private setGhost(kind: BuildingKind | null): void {
    if (kind === this.ghostKind) return;
    this.ghostDraped = '';
    if (this.ghostObj) this.root.remove(this.ghostObj);
    this.ghostObj = null;
    this.ghostKind = kind;
    if (!kind) return;
    const g = buildBuildingModel(kind, 0, this.world.age[PLAYER]);
    const s = BUILDING_TYPES[kind].size;
    // Rutorna byggnaden täcker, som en platta.
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(s, s).rotateX(-Math.PI / 2), MAT.ghostOk);
    plate.name = 'plate';
    plate.position.y = 0.03;
    g.add(plate);
    this.ghostObj = g;
    this.root.add(g);
  }
}

/** Hälsostapelns höjd per enhetstyp. */
const BAR_Y: Record<UnitKind, number> = {
  villager: 0.9, swordsman: 1.15, spearman: 1.5, archer: 1.05, skirmisher: 1.05, scout: 1.3, knight: 1.5, dummy: 1.05,
  longswordsman: 1.2, pikeman: 1.85, crossbowman: 1.05, eliteSkirmisher: 1.05, lightCavalry: 1.35, monk: 1.0,
  mangonel: 1.05, scorpion: 0.95,
  sheep: 0.7, deer: 1.15, boar: 0.85,
};

// ---------- Belägringsvapen ----------
// Modellerna byggs en gång per sort (sammanslagen geometri per material). 'team' = ägarens lagfärg.

type SiegeMat = THREE.Material | 'team';
const MANGONEL_ARM_REST = 0.32;
const MANGONEL_ARM_FIRED = 1.75;

/** Slår ihop delarna per material. */
function mergeByMat(parts: [THREE.BufferGeometry, SiegeMat][]): [THREE.BufferGeometry, SiegeMat][] {
  const by = new Map<SiegeMat, THREE.BufferGeometry[]>();
  for (const [g, m] of parts) {
    if (!by.has(m)) by.set(m, []);
    by.get(m)!.push(g.index ? g.toNonIndexed() : g);
  }
  return [...by].map(([m, gs]) => [mergeGeometries(gs), m]);
}

const wheelGeo = (r: number, w: number, x: number, y: number, z: number) => new THREE.CylinderGeometry(r, r, w, 10).rotateZ(Math.PI / 2).translate(x, y, z);

/**
 * Katapult: hjulförsedd ram, två stolpar med en stoppbom (vaddering i lagfärg), torsionsknippe av rep.
 * Kastarmen med skopa och sten är en egen grupp (MANGONEL_ARM) som svänger när den skjuter.
 */
function buildMangonelParts(): [THREE.BufferGeometry, SiegeMat][] {
  const p: [THREE.BufferGeometry, SiegeMat][] = [];
  for (const x of [-0.24, 0.24]) p.push([new THREE.BoxGeometry(0.08, 0.09, 0.9).translate(x, 0.2, 0), MAT.tool]);
  for (const z of [-0.38, 0.38, 0]) p.push([new THREE.BoxGeometry(0.56, 0.07, 0.08).translate(0, 0.22, z), MAT.tool]);
  for (const [x, z] of [[-0.31, -0.28], [0.31, -0.28], [-0.31, 0.3], [0.31, 0.3]]) {
    p.push([wheelGeo(0.14, 0.05, x, 0.14, z), MAT.wheel]);
    p.push([wheelGeo(0.04, 0.07, x, 0.14, z), MAT.metal]);
  }
  // Stolpar och stoppbom framtill; vadderingen i lagfärg.
  for (const x of [-0.19, 0.19]) {
    p.push([new THREE.BoxGeometry(0.07, 0.48, 0.07).translate(x, 0.48, 0.16), MAT.tool]);
    p.push([new THREE.BoxGeometry(0.05, 0.42, 0.05).rotateX(0.55).translate(x, 0.42, 0.32), MAT.tool]); // stötta
  }
  p.push([new THREE.BoxGeometry(0.46, 0.07, 0.08).translate(0, 0.72, 0.16), MAT.tool]);
  p.push([new THREE.BoxGeometry(0.22, 0.1, 0.12).translate(0, 0.72, 0.13), 'team']);
  // Torsionsknippet (rep) som armen sitter i.
  p.push([new THREE.CylinderGeometry(0.075, 0.075, 0.42, 8).rotateZ(Math.PI / 2).translate(0, 0.3, -0.02), MAT.straw]);
  // Sidobräder i lagfärg.
  for (const x of [-0.29, 0.29]) p.push([new THREE.BoxGeometry(0.02, 0.08, 0.5).translate(x, 0.26, 0), 'team']);
  return mergeByMat(p);
}

/** Kastarmen (i vila bakåt, mot −z) med skopa i änden. Stenen läggs till separat. */
const MANGONEL_ARM: [THREE.BufferGeometry, THREE.Material][] = [
  [mergeGeometries([
    new THREE.BoxGeometry(0.07, 0.07, 0.62).translate(0, 0, -0.3),
  ]), MAT.tool],
  [new THREE.CylinderGeometry(0.1, 0.06, 0.07, 8).translate(0, 0.04, -0.6), MAT.wheel],
];

/**
 * Ballista: kärra på två hjul med en sköld i lagfärg framtill, och på en svängtapp en stor armborst:
 * lång stock, två bågarmar ur torsionsramar, sträng och en laddad bult.
 */
function buildScorpionParts(): [THREE.BufferGeometry, SiegeMat][] {
  const p: [THREE.BufferGeometry, SiegeMat][] = [];
  p.push([new THREE.BoxGeometry(0.46, 0.07, 0.62).translate(0, 0.22, -0.04), MAT.tool]);
  for (const x of [-0.3, 0.3]) {
    p.push([wheelGeo(0.17, 0.05, x, 0.17, -0.06), MAT.wheel]);
    p.push([wheelGeo(0.045, 0.08, x, 0.17, -0.06), MAT.metal]);
  }
  p.push([new THREE.BoxGeometry(0.05, 0.05, 0.4).rotateX(-0.35).translate(0, 0.14, -0.48), MAT.tool]); // dragstång bak
  p.push([new THREE.BoxGeometry(0.48, 0.22, 0.04).translate(0, 0.33, 0.28), 'team']); // sköld
  p.push([new THREE.BoxGeometry(0.5, 0.04, 0.05).translate(0, 0.45, 0.28), MAT.tool]);
  p.push([new THREE.CylinderGeometry(0.05, 0.07, 0.24, 6).translate(0, 0.37, -0.02), MAT.tool]); // svängtapp
  // Stocken och torsionsramarna.
  p.push([new THREE.BoxGeometry(0.09, 0.07, 0.82).translate(0, 0.53, 0.02), MAT.tool]);
  for (const x of [-0.09, 0.09]) p.push([new THREE.BoxGeometry(0.07, 0.2, 0.09).translate(x, 0.55, 0.3), MAT.metal]);
  // Bågarmarna svept bakåt, och strängen från spetsarna till låset.
  for (const sx of [-1, 1]) {
    p.push([new THREE.BoxGeometry(0.3, 0.04, 0.04).rotateY(sx * 0.45).translate(sx * 0.25, 0.56, 0.25), MAT.tool]);
    p.push([new THREE.CylinderGeometry(0.006, 0.006, 0.42, 3).rotateZ(Math.PI / 2).rotateY(sx * -0.62).translate(sx * 0.19, 0.57, 0.06), MAT.straw]);
  }
  // Laddad bult med spets.
  p.push([new THREE.CylinderGeometry(0.018, 0.018, 0.62, 4).rotateX(Math.PI / 2).translate(0, 0.59, 0.14), MAT.arrow]);
  p.push([new THREE.ConeGeometry(0.04, 0.1, 4).rotateX(Math.PI / 2).translate(0, 0.59, 0.49), MAT.metal]);
  // Liten vimpel i lagfärg på en stång vid skölden.
  p.push([new THREE.CylinderGeometry(0.012, 0.012, 0.45, 4).translate(0.22, 0.6, 0.27), MAT.tool]);
  p.push([new THREE.BoxGeometry(0.02, 0.1, 0.16).translate(0.22, 0.76, 0.19), 'team']);
  return mergeByMat(p);
}

const SIEGE_PARTS = new Map<UnitKind, [THREE.BufferGeometry, SiegeMat][]>();
function siegeParts(kind: 'mangonel' | 'scorpion'): [THREE.BufferGeometry, SiegeMat][] {
  let parts = SIEGE_PARTS.get(kind);
  if (!parts) {
    parts = kind === 'mangonel' ? buildMangonelParts() : buildScorpionParts();
    SIEGE_PARTS.set(kind, parts);
  }
  return parts;
}

function createUnit(kind: UnitKind, owner: number, carcass = false, id = 0): UnitObj {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const team = MAT.team[owner] ?? MAT.team[0];
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    body.add(m);
  };
  const addLegs = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, zf: number, zb: number) => {
    for (const [lx, lz] of [[-x, zf], [x, zf], [-x, zb], [x, zb]]) {
      const leg = new THREE.Mesh(geo, mat);
      leg.position.set(lx, 0, lz);
      leg.castShadow = true;
      leg.userData.leg = !carcass;
      body.add(leg);
    }
  };
  if (kind === 'sheep') {
    add(GEO.wool, MAT.wool);
    add(GEO.woolTop, MAT.wool);
    add(GEO.sheepHead, MAT.sheepFace);
    add(GEO.sheepEar, MAT.sheepFace);
    if (owner >= 0) add(GEO.collar, team);
    addLegs(GEO.sheepLeg, MAT.sheepFace, 0.09, 0.14, -0.16);
  } else if (kind === 'deer') {
    add(GEO.deerBody, MAT.deer);
    add(GEO.deerBelly, MAT.deerLight);
    add(GEO.deerNeck, MAT.deer);
    add(GEO.deerHead, MAT.deer);
    add(GEO.antlers, MAT.antler);
    add(GEO.deerTail, MAT.deerLight);
    addLegs(GEO.deerLeg, MAT.deer, 0.07, 0.19, -0.19);
  } else if (kind === 'boar') {
    add(GEO.boarBody, MAT.boar);
    add(GEO.boarHump, MAT.boar);
    add(GEO.boarHead, MAT.boarDark);
    add(GEO.boarSnout, MAT.boarDark);
    add(GEO.tusks, MAT.tusk);
    add(GEO.bristle, MAT.boarDark);
    addLegs(GEO.boarLeg, MAT.hoof, 0.1, 0.18, -0.2);
  }
  if (kind === 'villager') {
    add(GEO.vBody, MAT.tunic);
    add(GEO.vHead, MAT.skin);
    add(GEO.vHat, team);
    add(GEO.vTool, MAT.tool);
  } else if (kind === 'swordsman') {
    add(GEO.sBody, team);
    add(GEO.sHead, MAT.skin);
    add(GEO.sHelm, MAT.metal);
    add(GEO.blade, MAT.metal);
    add(GEO.guard, MAT.tool);
    add(GEO.roundShield, team);
    add(GEO.boss, MAT.metal);
  } else if (kind === 'spearman') {
    add(GEO.sBody, team);
    add(GEO.sHead, MAT.skin);
    add(GEO.kettle, MAT.metal);
    add(GEO.pike, MAT.tool);
    add(GEO.pikeTip, MAT.metal);
    add(GEO.kiteShield, team);
  } else if (kind === 'archer') {
    add(GEO.aBody, team);
    add(GEO.sHead, MAT.skin);
    add(GEO.hood, MAT.tunic);
    add(GEO.bow, MAT.tool);
    add(GEO.bowString, MAT.straw);
    add(GEO.quiver, MAT.leather);
    add(GEO.quiverArrows, MAT.straw);
  } else if (kind === 'skirmisher') {
    add(GEO.aBody, team);
    add(GEO.sHead, MAT.skin);
    add(GEO.cap, MAT.leather);
    add(GEO.javelinHand, MAT.tool);
    add(GEO.javelinBack, MAT.tool);
    add(GEO.javelinBack.clone().translate(0.07, 0, 0), MAT.tool);
    add(GEO.buckler, MAT.straw);
  } else if (kind === 'longswordsman') {
    add(GEO.sBody, team);
    add(GEO.mailSkirt, MAT.metal);
    add(GEO.pauldrons, MAT.metal);
    add(GEO.sHead, MAT.skin);
    add(GEO.nasalHelm, MAT.metal);
    add(GEO.longBlade, MAT.metal);
    add(GEO.longGuard, MAT.metal);
    add(GEO.pommel, MAT.metal);
    add(GEO.heaterShield, team);
    add(GEO.shieldBand, MAT.metal);
    // Lite större än svärdsmannen.
    for (const c of body.children) {
      c.scale.multiplyScalar(1.08);
      c.position.multiplyScalar(1.08);
    }
  } else if (kind === 'pikeman') {
    add(GEO.sBody, team);
    add(GEO.cuirass, MAT.metal);
    add(GEO.sHead, MAT.skin);
    add(GEO.morion, MAT.metal);
    add(GEO.longPike, MAT.tool);
    add(GEO.longPikeTip, MAT.metal);
    add(GEO.pikePennant, team);
  } else if (kind === 'crossbowman') {
    add(GEO.aBody, team);
    add(GEO.pauldrons, MAT.leather);
    add(GEO.sHead, MAT.skin);
    add(GEO.sallet, MAT.metal);
    add(GEO.xbowStock, MAT.tool);
    add(GEO.xbowProd, MAT.metal);
    add(GEO.boltCase, MAT.leather);
  } else if (kind === 'eliteSkirmisher') {
    add(GEO.aBody, team);
    add(GEO.pauldrons, MAT.leather);
    add(GEO.sHead, MAT.skin);
    add(GEO.eliteCap, MAT.metal);
    add(GEO.javelinHand, MAT.tool);
    add(GEO.javelinBack, MAT.tool);
    add(GEO.javelinBack.clone().translate(0.07, 0, 0), MAT.tool);
    add(GEO.javelinBack.clone().translate(-0.07, 0, 0), MAT.tool);
    add(GEO.bigBuckler, MAT.straw);
    add(GEO.bucklerRim, team);
  } else if (kind === 'knight' || kind === 'lightCavalry') {
    const horse = kind === 'knight' ? MAT.horseDark : MAT.horseGrey;
    add(GEO.horseBody, horse);
    add(GEO.horseNeck, horse);
    add(GEO.horseHead, horse);
    add(GEO.horseTail, MAT.mane);
    for (const [x, z] of [[-0.09, 0.24], [0.09, 0.24], [-0.09, -0.24], [0.09, -0.24]]) {
      const leg = new THREE.Mesh(GEO.horseLeg, horse);
      leg.position.set(x, 0, z);
      leg.castShadow = true;
      leg.userData.leg = true;
      body.add(leg);
    }
  }
  if (kind === 'knight') {
    // Pansarryttare: täcke i lagfärg över hästen, ryttare i plåt med tunnhjälm, plym, lång lans och sköld.
    add(GEO.caparison, team);
    add(GEO.chanfron, MAT.metal);
    add(GEO.kRider, MAT.metal);
    add(GEO.kTabard, team);
    add(GEO.riderHead, MAT.skin);
    add(GEO.greatHelm, MAT.metal);
    add(GEO.plume, team);
    add(GEO.kLance, MAT.tool);
    add(GEO.kLanceTip, MAT.metal);
    add(GEO.kShield, team);
    // Lite större än spejaren (kroppens skala används av animationerna, så delarna skalas var för sig).
    for (const c of body.children) {
      c.scale.multiplyScalar(1.12);
      c.position.multiplyScalar(1.12);
    }
  } else if (kind === 'lightCavalry') {
    add(GEO.saddleCloth, team);
    add(GEO.rider, MAT.metal);
    add(GEO.cape, team);
    add(GEO.riderHead, MAT.skin);
    add(GEO.spikeHelm, MAT.metal);
    add(GEO.lcLance, MAT.tool);
    add(GEO.pennant, team);
    for (const c of body.children) {
      c.scale.multiplyScalar(1.05);
      c.position.multiplyScalar(1.05);
    }
  } else if (kind === 'monk') {
    add(GEO.robe, MAT.robe);
    add(GEO.cowl, MAT.robe);
    add(GEO.monkHead, MAT.skin);
    add(GEO.tonsure, MAT.robeDark);
    add(GEO.rope, team);
    add(GEO.ropeEnd, team);
    add(GEO.staff, MAT.tool);
    add(GEO.staffTop, MAT.tool);
  } else if (kind === 'mangonel' || kind === 'scorpion') {
    for (const [geo, m] of siegeParts(kind)) add(geo, m === 'team' ? team : m);
  } else if (kind === 'dummy') {
    add(GEO.dPost, MAT.post);
    add(GEO.dBody, MAT.straw);
    add(GEO.dHead, MAT.straw);
    add(GEO.dArm, MAT.post);
    add(GEO.dBand, team);
  }
  let carry: THREE.Mesh | undefined;
  if (kind === 'villager') {
    carry = new THREE.Mesh(GEO.carry, MAT.carry.wood);
    carry.castShadow = true;
    carry.visible = false;
    body.add(carry);
  }
  let horseman: Horseman | undefined;
  if (kind === 'scout') {
    // Stilprovet för de nya, mer verklighetstrogna modellerna (se horse.ts).
    horseman = new Horseman(owner, new THREE.Color(TEAM_COLORS[owner] ?? TEAM_COLORS[0]), id);
    body.add(horseman.root);
  }
  let arm: THREE.Object3D | undefined;
  let armStone: THREE.Object3D | undefined;
  if (kind === 'mangonel') {
    // Kastarmen sitter på en axel i torsionsknippet och ligger bakåt i vila (mot −z).
    arm = new THREE.Group();
    arm.position.set(0, 0.3, -0.02);
    arm.rotation.x = MANGONEL_ARM_REST;
    for (const [geo, m] of MANGONEL_ARM) {
      const mesh = new THREE.Mesh(geo, m);
      mesh.castShadow = true;
      arm.add(mesh);
    }
    armStone = new THREE.Mesh(GEO.rock, MAT.rockShot);
    armStone.position.set(0, 0.09, -0.6);
    armStone.scale.setScalar(0.8);
    arm.add(armStone);
    body.add(arm);
  }
  let relic: THREE.Group | undefined;
  if (kind === 'monk') {
    // Reliken bärs framför bröstet.
    relic = createRelicModel(false);
    relic.scale.setScalar(0.9);
    relic.position.set(0, 0.4, 0.24);
    relic.visible = false;
    body.add(relic);
  }
  root.add(body);
  const ring = new THREE.Mesh(GEO.ring, MAT.ring);
  ring.position.y = 0.03;
  ring.renderOrder = 2;
  root.add(ring);
  const bar = new HealthBar();
  bar.group.position.y = BAR_Y[kind];
  root.add(bar.group);
  const legs: THREE.Object3D[] = [];
  body.traverse((c) => {
    if (c.userData.leg) legs.push(c);
  });
  if (carcass) {
    // Dött djur: på sidan, en bit upp så att det inte sjunker ner i marken.
    const lie = new THREE.Group();
    lie.rotation.z = Math.PI / 2;
    lie.position.y = 0.14;
    for (const c of [...body.children]) lie.add(c);
    body.add(lie);
    bar.group.visible = false;
  }
  return { root, body, ring, bar, carry, horseman, relic, arm, armStone, legs, owner, kind, carcass };
}

/** Reliken: gyllene skrin, med ett pulserande sken på marken när den ligger ute (glow). */
function createRelicModel(glow: boolean): THREE.Group {
  const g = new THREE.Group();
  for (const [geo, m] of [[GEO.relicBox, MAT.relic], [GEO.relicLid, MAT.relicDark], [GEO.relicGem, MAT.relicGem]] as const) {
    const mesh = new THREE.Mesh(geo, m);
    mesh.castShadow = true;
    g.add(mesh);
  }
  if (glow) {
    const disc = new THREE.Mesh(GEO.relicGlow, MAT.relicGlow);
    disc.name = 'glow';
    disc.renderOrder = 1;
    g.add(disc);
  }
  return g;
}

/**
 * Synlig relik-indikator på klostrets klocktorn: gyllene vimpel med röd ädelsten och ett pulserande
 * gyllene sken. Dold när klostret inte har någon relik.
 */
function createMonasteryRelicIndicator(age: Age): THREE.Group {
  const sc = age === 'castle' || age === 'imperial' ? 1.1 : age === 'feudal' ? 1.05 : 1;
  const g = new THREE.Group();
  // Klocktornets spira i buildMonastery ligger vid (-0.78, FOOT + 2.65, 0.55) före epokskalan.
  g.position.set(-0.78 * sc, FOOT + 2.65 * sc, 0.55 * sc);
  g.visible = false;

  const pole = new THREE.Mesh(GEO.relicFlagPole, MAT.relicFlag);
  const orb = new THREE.Mesh(GEO.relicFlagOrb, MAT.relicFlag);
  pole.castShadow = orb.castShadow = true;
  g.add(pole, orb);

  const flag = new THREE.Group();
  flag.name = 'flag';
  flag.position.set(0, 0.48, 0);
  const cloth = new THREE.Mesh(GEO.relicFlag, MAT.relicFlag);
  cloth.castShadow = true;
  const gemFront = new THREE.Mesh(GEO.relicFlagGem, MAT.relicGem);
  gemFront.position.set(0.28, 0, 0.02);
  const gemBack = new THREE.Mesh(GEO.relicFlagGem, MAT.relicGem);
  gemBack.position.set(0.28, 0, -0.02);
  flag.add(cloth, gemFront, gemBack);
  g.add(flag);

  const glow = new THREE.Mesh(GEO.relicBeaconGlow, MAT.relicBeaconGlow);
  glow.name = 'glow';
  glow.position.set(0, 0.68, 0);
  glow.renderOrder = 3;
  g.add(glow);

  return g;
}

function createBuildingObj(b: Building, age: Age, mask = 0): BuildingObj {
  const root = new THREE.Group();
  const body = buildBuildingModel(b.kind, b.owner, age, mask);
  root.add(body);
  const bar = new HealthBar();
  bar.group.scale.setScalar(buildBarScale(b.kind));
  bar.group.position.y = buildBarY(b.kind);
  root.add(bar.group);
  const roofs: THREE.Object3D[] = [];
  const spinners: THREE.Object3D[] = [];
  body.traverse((c) => {
    if (c.userData.roof) roofs.push(c);
    if (c.userData.spin) spinners.push(c);
  });
  const doors: THREE.Object3D[] = [];
  let gateBar: THREE.Object3D | undefined;
  body.traverse((c) => {
    if (c.userData.door) doors.push(c);
    if (c.userData.gateBar) gateBar = c;
  });
  const crops = body.getObjectByName('crops') ?? undefined;
  const soil = (body.getObjectByName('soil') as THREE.Mesh | undefined) ?? undefined;
  let relicIndicator: THREE.Group | undefined;
  if (b.kind === 'monastery') {
    relicIndicator = createMonasteryRelicIndicator(age);
    root.add(relicIndicator);
  }
  return { root, body, roofs, spinners, bar, crops, soil, relicIndicator, age, mask, ...(doors.length ? { doors, gateBar } : {}) };
}

const FARM_MAT = {
  soil: lambert(0x8d6a44),
  unplowed: lambert(0xb79c74),
  furrow: lambert(0x6c4f33),
  wheat: lambert(0xdcb54e),
  stalk: lambert(0xa8b25a),
  rail: lambert(PALETTE.woodDark),
};

/**
 * Åker: plöjd jord med fåror, låga staketslanor i kanten och rader av vete. Mitt i rutorna. Byggs platt
 * men med tätt rutnät i jorden, fårorna och slanorna, så att den sedan kan böjas efter marken (drapeFarm).
 */
function buildFarmModel(size: number): THREE.Group {
  const g = new THREE.Group();
  const w = size - 0.1;
  // Jorden: ett rutnät (inte en låda) så att den kan följa kullar. Kanten fälls ner en bit som en kjol,
  // så att det inte blir en springa under jorden i sluttningar.
  const soil = new THREE.Mesh(buildSoilGeometry(w), FARM_MAT.soil);
  soil.name = 'soil';
  soil.receiveShadow = true;
  g.add(soil);
  const rows = 5;
  const seg = Math.max(2, Math.ceil(size * 4));
  const furrows: THREE.BufferGeometry[] = [];
  const wheat: THREE.BufferGeometry[] = [];
  const stalks: THREE.BufferGeometry[] = [];
  const centers: [number, number][] = [];
  for (let r = 0; r < rows; r++) {
    const x = -w / 2 + 0.35 + (r * (w - 0.7)) / (rows - 1);
    furrows.push(new THREE.BoxGeometry(0.12, 0.02, w - 0.3, 1, 1, seg).translate(x, 0.085, 0));
    for (let i = 0; i < 7; i++) {
      const z = -w / 2 + 0.35 + (i * (w - 0.7)) / 6 + (r % 2 ? 0.12 : 0);
      centers.push([x, z]);
      stalks.push(new THREE.CylinderGeometry(0.02, 0.03, 0.3, 4).translate(x, 0.15, z));
      wheat.push(new THREE.ConeGeometry(0.09, 0.26, 5).translate(x, 0.38, z));
    }
  }
  const fur = new THREE.Mesh(mergeGeometries(furrows), FARM_MAT.furrow);
  fur.receiveShadow = true;
  g.add(fur);
  const crops = new THREE.Group();
  crops.name = 'crops';
  const st = new THREE.Mesh(mergeGeometries(stalks), FARM_MAT.stalk);
  const wh = new THREE.Mesh(mergeGeometries(wheat), FARM_MAT.wheat);
  st.castShadow = wh.castShadow = true;
  // Varje strå och ax flyttas som en helhet (efter marken vid strået), så att det står rakt.
  st.userData.items = { centers, verts: stalks[0].getAttribute('position').count };
  wh.userData.items = { centers, verts: wheat[0].getAttribute('position').count };
  crops.add(st, wh);
  crops.position.y = 0.08;
  g.add(crops);
  // Låga slanor längs två sidor (hörnstolpar) – visar åkerns kant utan att blockera synen.
  const rails: THREE.BufferGeometry[] = [];
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) rails.push(new THREE.BoxGeometry(0.08, 0.28, 0.08).translate((x * w) / 2, 0.14, (z * w) / 2));
  rails.push(new THREE.BoxGeometry(w, 0.05, 0.05, seg, 1, 1).translate(0, 0.2, -w / 2));
  rails.push(new THREE.BoxGeometry(0.05, 0.05, w, 1, 1, seg).translate(-w / 2, 0.2, 0));
  const rail = new THREE.Mesh(mergeGeometries(rails), FARM_MAT.rail);
  rail.castShadow = true;
  g.add(rail);
  return g;
}

/** Jordens yta 0,08 över marken (rutnät med halva rutor, samma diagonal som marken) och en kjol runt kanten. */
function buildSoilGeometry(w: number): THREE.BufferGeometry {
  // Linjerna ligger på hela och halva rutor plus kanterna, så att jorden följer markens trianglar nästan
  // exakt när den böjs (mitten ligger alltid på en hel eller halv ruta, så halva steg från mitten passar).
  const half = w / 2;
  const lines: number[] = [-half];
  for (let v = Math.ceil(-half * 2) / 2; v < half; v += 0.5) if (v > -half + 0.02 && v < half - 0.02) lines.push(v);
  lines.push(half);
  const n = lines.length;
  const top = 0.08;
  const pos: number[] = [];
  const idx: number[] = [];
  for (const z of lines) for (const x of lines) pos.push(x, top, z);
  for (let j = 0; j < n - 1; j++) {
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i;
      const b = (j + 1) * n + i;
      const c = (j + 1) * n + i + 1;
      const d = j * n + i + 1;
      // Samma diagonal som marken: (x,z) (x,z+1) (x+1,z) och (x+1,z) (x,z+1) (x+1,z+1).
      idx.push(a, b, d, d, b, c);
    }
  }
  // Kjolen: varje kantpunkt får en kopia en bit under marken.
  const ring: number[] = [];
  for (let i = 0; i < n - 1; i++) ring.push(i);
  for (let j = 0; j < n - 1; j++) ring.push(j * n + n - 1);
  for (let i = n - 1; i > 0; i--) ring.push((n - 1) * n + i);
  for (let j = n - 1; j > 0; j--) ring.push(j * n);
  const base = pos.length / 3;
  for (const r of ring) pos.push(pos[r * 3], -0.06, pos[r * 3 + 2]);
  for (let k = 0; k < ring.length; k++) {
    const t0 = ring[k];
    const t1 = ring[(k + 1) % ring.length];
    const b0 = base + k;
    const b1 = base + ((k + 1) % ring.length);
    idx.push(t0, b0, t1, t1, b0, b1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Markens höjd som den ritas: två trianglar per ruta (inte bilinjärt), så att åkern ligger exakt på den. */
function groundHeight(map: World['map'], x: number, z: number): number {
  const n = map.size + 1;
  const cx = Math.min(map.size - 1e-6, Math.max(0, x));
  const cz = Math.min(map.size - 1e-6, Math.max(0, z));
  const x0 = Math.floor(cx);
  const z0 = Math.floor(cz);
  const fx = cx - x0;
  const fz = cz - z0;
  const h00 = map.heights[z0 * n + x0];
  const h10 = map.heights[z0 * n + x0 + 1];
  const h01 = map.heights[(z0 + 1) * n + x0];
  const h11 = map.heights[(z0 + 1) * n + x0 + 1];
  if (fx + fz <= 1) return h00 + (h10 - h00) * fx + (h01 - h00) * fz;
  return h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz);
}

/**
 * Böjer åkern efter marken (ägarens önskan: på en kulle blev den en platt platå, som en balkong där bonden
 * hamnade under). Varje hörn i jorden, fårorna och slanorna lyfts eller sänks till markens höjd under sig
 * (relativt modellens origo på höjden baseY). Strån och ax flyttas som helheter så att de står raka.
 */
function drapeFarm(body: THREE.Object3D, map: World['map'], cx: number, cz: number, baseY: number): void {
  body.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const geo = o.geometry as THREE.BufferGeometry;
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const items = o.userData.items as { centers: [number, number][]; verts: number } | undefined;
    if (items) {
      // Sammanslagna strån, lika många hörn vardera och i samma ordning som mittpunkterna.
      items.centers.forEach(([x, z], k) => {
        const dy = groundHeight(map, cx + x, cz + z) - baseY;
        for (let i = k * items.verts; i < (k + 1) * items.verts; i++) pos.setY(i, pos.getY(i) + dy);
      });
    } else {
      for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) + groundHeight(map, cx + pos.getX(i), cz + pos.getZ(i)) - baseY);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
  });
}

// ---------- Byggnadsmodeller ----------
// Procedurella low-poly-modeller i Becastled-anda: stenfot, varmt trä, tak i lagfärg.
// Taggar som styr byggförloppet: wall = byggnadsställning tills klar, roof = syns först mot slutet
// (tak och rekvisita), spin = snurrar när byggnaden är klar. Framsidan vetter mot kameran (+z).

const matCache = new Map<number, THREE.Material>();
const mat = (color: number) => {
  let m = matCache.get(color);
  if (!m) matCache.set(color, (m = lambert(color)));
  return m;
};

const C = {
  wood: PALETTE.wood,
  woodDark: PALETTE.woodDark,
  stone: PALETTE.stoneLight,
  rock: PALETTE.stone,
  trunk: PALETTE.treeTrunk,
  plaster: 0xf0e4c8,
  window: 0xf6dc8c,
  door: 0x6e4a2c,
  sail: 0xf3ead8,
  sack: 0xe6d3a3,
  metal: 0x9da3a8,
  gold: PALETTE.gold,
  cloth: 0xf3ead8,
};

type Tag = 'wall' | 'roof' | undefined;

/** Liten byggsats: lägger till lådor, cylindrar m.m. i en grupp. y = underkant om inget annat sägs. */
class Kit {
  readonly g = new THREE.Group();
  constructor(parent?: THREE.Object3D) {
    parent?.add(this.g);
  }
  mesh(geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, tag?: Tag): THREE.Mesh {
    const m = new THREE.Mesh(geo, mat(color));
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    if (tag === 'wall') {
      m.userData.wall = true;
      m.userData.finalMat = m.material;
    }
    if (tag === 'roof') m.userData.roof = true;
    this.g.add(m);
    return m;
  }
  box(w: number, h: number, d: number, color: number, x: number, y: number, z: number, tag?: Tag): THREE.Mesh {
    return this.mesh(new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z, tag);
  }
  cyl(rt: number, rb: number, h: number, seg: number, color: number, x: number, y: number, z: number, tag?: Tag): THREE.Mesh {
    return this.mesh(new THREE.CylinderGeometry(rt, rb, h, seg), color, x, y + h / 2, z, tag);
  }
  cone(r: number, h: number, seg: number, color: number, x: number, y: number, z: number, tag?: Tag): THREE.Mesh {
    return this.mesh(new THREE.ConeGeometry(r, h, seg), color, x, y + h / 2, z, tag);
  }
  /** Sadeltak: nocken längs z, gavlar åt ±x. */
  gable(w: number, d: number, h: number, color: number, x: number, y: number, z: number, tag: Tag = 'roof'): THREE.Mesh {
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, 0);
    shape.lineTo(w / 2, 0);
    shape.lineTo(0, h);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
    return this.mesh(geo, color, x, y, z, tag);
  }
  /** Mansardtak (ladugård): brant nedtill, flackt upptill. Nocken längs z, gavlar åt ±x. */
  gambrel(w: number, d: number, h: number, color: number, x: number, y: number, z: number, tag: Tag = 'roof'): THREE.Mesh {
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, 0);
    shape.lineTo(w / 2, 0);
    shape.lineTo(w * 0.34, h * 0.62);
    shape.lineTo(0, h);
    shape.lineTo(-w * 0.34, h * 0.62);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
    return this.mesh(geo, color, x, y, z, tag);
  }
  /** Liggande stock längs x. */
  log(len: number, r: number, color: number, x: number, y: number, z: number, tag?: Tag): THREE.Mesh {
    const m = this.mesh(new THREE.CylinderGeometry(r, r, len, 6), color, x, y + r, z, tag);
    m.rotation.z = Math.PI / 2;
    return m;
  }
  /** Lutande skärmtak (ett plan) som sluttar mot framsidan. */
  leanTo(w: number, d: number, color: number, x: number, yBack: number, yFront: number, z: number, tag: Tag = 'roof'): THREE.Mesh {
    const slope = Math.atan2(yBack - yFront, d);
    const len = Math.hypot(d, yBack - yFront);
    const m = this.mesh(new THREE.BoxGeometry(w, 0.07, len), color, x, (yBack + yFront) / 2, z, tag);
    m.rotation.x = slope;
    return m;
  }
}

/** Stenfoten går en bit ner i marken så att byggnaden inte svävar i sluttningar. Överkant y = 0.18. */
const FOOT = 0.18;
function foundation(k: Kit, s: number): void {
  k.box(s - 0.25, 1.2, s - 0.25, C.stone, 0, FOOT - 1.2, 0);
}

/** Ekonomibyggnaderna modelleras i "1 ruta ≈ 1" och skalas upp så att de fyller sin tomt. */
const MODEL_SCALE: Partial<Record<BuildingKind, number>> = { house: 1.3, mill: 1.3, lumber: 1.3, mine: 1.3, market: 1.25 };

/** Höjd över marken för byggets förloppsmätare (och avbryt-knappen bredvid). */
export function buildBarY(kind: BuildingKind): number {
  return kind === 'castle' ? 3.4 : kind === 'tower' ? 2.7 : kind === 'farm' ? 0.9 : BUILDING_TYPES[kind].wall || BUILDING_TYPES[kind].gate ? 1.8 : 1.25 + BUILDING_TYPES[kind].size * 0.35;
}

/** Förloppsmätarens skala (bredd = 0.6 × skala). */
export function buildBarScale(kind: BuildingKind): number {
  return BUILDING_TYPES[kind].wall || BUILDING_TYPES[kind].gate ? 1 : Math.max(1.4, BUILDING_TYPES[kind].size * 0.9);
}

const topCache = new Map<string, number>();

/** Modellens höjd över marken (färdig byggnad), så att ett tryck på taket träffar byggnaden. */
export function buildingModelTop(kind: BuildingKind, age: Age): number {
  const key = `${kind}:${age}`;
  let top = topCache.get(key);
  if (top === undefined) {
    top = new THREE.Box3().setFromObject(buildBuildingModel(kind, 0, age)).max.y;
    topCache.set(key, top);
  }
  return top;
}

function buildBuildingModel(kind: BuildingKind, owner: number, age: Age = 'dark', mask = 0): THREE.Group {
  const team = TEAM_COLORS[owner] ?? TEAM_COLORS[0];
  const s = BUILDING_TYPES[kind].size;
  if (kind === 'farm') return buildFarmModel(s);
  if (BUILDING_TYPES[kind].wall) return buildWallModel(kind, team, mask);
  if (BUILDING_TYPES[kind].gate) return buildGateModel(kind, team, mask);
  // Nytt stadshus under bygge: samma modell som stadshusen på kartan (väggarna växer under bygget).
  if (kind === 'townCenter') return buildTownCenter(owner, age, (x) => x);
  if (kind === 'castle') return buildCastle(team, age);
  const base = new Kit();
  foundation(base, s);
  const k = new Kit(base.g);
  // Senare epoker: lite större byggnader (som i AoE2).
  const sc = (MODEL_SCALE[kind] ?? 1) * (age === 'castle' || age === 'imperial' ? 1.1 : age === 'feudal' ? 1.05 : 1);
  k.g.scale.setScalar(sc);
  k.g.position.y = FOOT - FOOT * sc; // skalan ska inte lyfta byggnaden från foten
  switch (kind) {
    case 'house':
      buildHouse(k, team);
      break;
    case 'mill':
      buildMill(k, team);
      break;
    case 'lumber':
      buildLumberCamp(k, team);
      break;
    case 'mine':
      buildMiningCamp(k, team);
      break;
    case 'market':
      buildMarket(k, team);
      break;
    case 'monastery':
      buildMonastery(k, team);
      break;
    case 'blacksmith':
      buildBlacksmith(k, team);
      break;
    case 'barracks':
      buildBarracks(k, team, age);
      break;
    case 'archery':
      buildArcheryRange(k, team, age);
      break;
    case 'stable':
      buildStable(k, team, age);
      break;
    case 'siegeWorkshop':
      buildSiegeWorkshop(k, team, age);
      break;
    default:
      buildGeneric(k, kind, team, age);
  }
  applyAgeStyle(base, kind, team, age);
  return base.g;
}

// ---------- Borgen ----------

/**
 * Borg (4×4, som AoE2:s borg i siluetten): ringmur med tinnar, fyra runda hörntorn med bred fot, porthus med
 * fällgaller mot kameran och en hög kärna med hörntorn på taket och en stor fana. Lagfärg på kärnans tak och
 * på fanorna. Imperietiden: ljusare sten, koniska tak med guldknopp på hörntornen, högre spira och guldkanter.
 * Geometrin slås ihop per färg och tagg (få ritanrop trots alla tinnar).
 */
function buildCastle(team: number, age: Age): THREE.Group {
  const imp = age === 'imperial';
  const stone = imp ? 0xe6dcc6 : AGE_STONE;
  const dark = AGE_STONE_DARK;
  const hole = 0x3b2a1c;
  const parts = new Map<string, { color: number; tag: Tag; geos: THREE.BufferGeometry[] }>();
  const put = (geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, tag: Tag = 'wall', ry = 0) => {
    if (ry) geo.rotateY(ry);
    geo.translate(x, y, z);
    const key = `${color}:${tag}`;
    let p = parts.get(key);
    if (!p) parts.set(key, (p = { color, tag, geos: [] }));
    p.geos.push(geo.index ? geo.toNonIndexed() : geo);
  };
  /** Låda och cylinder med underkanten på y. */
  const box = (w: number, h: number, d: number, color: number, x: number, y: number, z: number, tag: Tag = 'wall', ry = 0) =>
    put(new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z, tag, ry);
  const cyl = (rt: number, rb: number, h: number, seg: number, color: number, x: number, y: number, z: number, tag: Tag = 'wall') =>
    put(new THREE.CylinderGeometry(rt, rb, h, seg), color, x, y + h / 2, z, tag);
  /** Pyramidtak med halvbredden lo. */
  const pyramid = (lo: number, h: number, color: number, x: number, y: number, z: number) =>
    put(new THREE.CylinderGeometry(0, lo * Math.SQRT2, h, 4, 1), color, x, y + h / 2, z, 'roof', Math.PI / 4);
  /** Tinnar runt en kvadrat med halvbredden r. */
  const crenels = (cx: number, cz: number, r: number, y: number, n: number, s: number) => {
    for (let i = 0; i < n; i++) {
      const t = -r + s / 2 + (i * (2 * r - s)) / (n - 1);
      box(s, s, s, stone, cx + t, y, cz - r + s / 2);
      box(s, s, s, stone, cx + t, y, cz + r - s / 2);
      if (i === 0 || i === n - 1) continue;
      box(s, s, s, stone, cx - r + s / 2, y, cz + t);
      box(s, s, s, stone, cx + r - s / 2, y, cz + t);
    }
  };
  /** Fana som hänger på en vägg: vridning ry, 0 = mot kameran. */
  const banner = (w: number, h: number, x: number, top: number, z: number, ry = 0) => {
    box(w, h, 0.04, team, x, top - h, z, 'roof', ry);
    box(w + 0.05, 0.05, 0.06, imp ? C.gold : C.woodDark, x, top, z, 'roof', ry);
    if (imp) box(w, 0.05, 0.05, C.gold, x, top - h, z, 'roof', ry);
  };

  // --- Grund: stenfot ned i marken (för sluttningar) och borggård ---
  const y = 0.2;
  box(3.8, 0.9 + y, 3.8, C.rock, 0, -0.9, 0);
  box(2.7, 0.04, 2.7, PALETTE.dirt, 0, y, 0);

  // --- Ringmuren ---
  const R = 1.42; // murens och hörntornens mitt
  const wallTop = y + 1.25;
  const T = 0.36;
  for (const [x, z, w, d] of [[0, -R, 2 * R, T], [-R, 0, T, 2 * R], [R, 0, T, 2 * R], [0, R, 2 * R, T]]) {
    box(w, wallTop - y, d, stone, x, y, z);
    box(w + 0.08, 0.2, d + 0.12, dark, x, y, z); // sockel
    box(w + 0.02, 0.07, d + 0.08, dark, x, wallTop - 0.14, z); // list under tinnarna
  }
  for (const t of [-0.8, -0.4, 0, 0.4, 0.8]) {
    for (const s of [-1, 1]) box(0.14, 0.17, 0.2, stone, s * (R + 0.08), wallTop, t, 'wall', Math.PI / 2);
    box(0.2, 0.17, 0.14, stone, t, wallTop, -R - 0.08);
  }
  for (const [x, z, ry] of [[R + T / 2 + 0.01, 0, Math.PI / 2], [-R - T / 2 - 0.01, 0, -Math.PI / 2], [0, -R - T / 2 - 0.01, Math.PI]] as const) {
    banner(0.42, 0.62, x, wallTop - 0.2, z, ry);
    const c = Math.cos(ry);
    const sn = Math.sin(ry);
    for (const t of [-0.55, 0.55]) box(0.07, 0.34, 0.03, hole, x + t * c, y + 0.5, z - t * sn, 'wall', ry); // skottgluggar
  }

  // --- Runda hörntorn: bred fot, utkragad krona med tinnar ---
  const towerTop = y + (imp ? 2.15 : 2.0);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const x = sx * R;
    const z = sz * R;
    cyl(0.38, 0.46, 0.45, 10, dark, x, y - 0.02, z);
    cyl(0.36, 0.39, towerTop - y - 0.3, 10, stone, x, y + 0.3, z);
    cyl(0.45, 0.37, 0.16, 10, dark, x, towerTop - 0.16, z);
    cyl(0.45, 0.45, 0.12, 10, stone, x, towerTop, z);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      box(0.17, 0.17, 0.12, stone, x + Math.sin(a) * 0.38, towerTop + 0.12, z + Math.cos(a) * 0.38, 'wall', a);
    }
    // Skottgluggar utåt.
    const out = Math.atan2(sx, sz);
    for (const da of [-0.6, 0.6]) {
      const a = out + da;
      box(0.07, 0.32, 0.05, hole, x + Math.sin(a) * 0.365, towerTop - 0.72, z + Math.cos(a) * 0.365, 'wall', a);
    }
    if (imp) {
      put(new THREE.ConeGeometry(0.36, 0.72, 10), team, x, towerTop + 0.12 + 0.36, z, 'roof');
      put(new THREE.OctahedronGeometry(0.07, 0), C.gold, x, towerTop + 0.9, z, 'roof');
    } else {
      // Liten vimpel på varje torn.
      box(0.035, 0.6, 0.035, C.woodDark, x, towerTop + 0.1, z, 'roof');
      put(new THREE.ConeGeometry(0.1, 0.34, 3).rotateZ(-Math.PI / 2), team, x + 0.18, towerTop + 0.58, z, 'roof');
    }
  }

  // --- Porthuset (+z, mot kameran): två fyrkantiga torn, port med rundbåge och fällgaller ---
  const gz = R + 0.06;
  const gTop = y + 1.7;
  for (const s of [-1, 1]) {
    box(0.42, gTop - y, 0.6, stone, s * 0.5, y, gz);
    box(0.48, 0.24, 0.66, dark, s * 0.5, y, gz);
    box(0.48, 0.08, 0.66, dark, s * 0.5, gTop, gz);
    crenels(s * 0.5, gz, 0.24, gTop + 0.08, 2, 0.16);
    box(0.07, 0.3, 0.03, hole, s * 0.5, y + 1.15, gz + 0.31);
    banner(0.24, 0.5, s * 0.5, y + 1.0, gz + 0.32);
  }
  box(0.6, 0.62, 0.5, stone, 0, y + 0.86, gz);
  for (const x of [-0.18, 0.02, 0.22]) box(0.12, 0.14, 0.14, stone, x - 0.02, y + 1.48, gz + 0.17);
  box(0.56, 0.62, 0.05, hole, 0, y, gz + 0.22);
  put(new THREE.CylinderGeometry(0.28, 0.28, 0.05, 10, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2), hole, 0, y + 0.62, gz + 0.24);
  for (const x of [-0.18, -0.06, 0.06, 0.18]) box(0.035, 0.76, 0.03, C.metal, x, y + 0.08, gz + 0.27, 'roof');
  for (const h of [0.26, 0.5, 0.72]) box(0.5, 0.035, 0.03, C.metal, 0, y + h, gz + 0.275, 'roof');
  box(0.6, 0.07, 0.3, C.woodDark, 0, y - 0.04, gz + 0.38, 'roof'); // brygga

  // --- Kärnan: högt fyrkantigt torn bakom porten, med hörntorn och tak i lagfärg ---
  const kz = -0.22;
  const K = 0.8;
  const kTop = y + (imp ? 2.95 : 2.7);
  box(2 * K + 0.16, 0.35, 2 * K + 0.16, dark, 0, y, kz);
  box(2 * K, kTop - y, 2 * K, stone, 0, y, kz);
  // Strävpelare mitt på sidorna.
  for (const s of [-1, 1]) for (const t of [-0.3, 0.3]) box(0.1, kTop - y - 0.5, 0.16, stone, s * (K + 0.04), y, kz + t);
  box(2 * K + 0.14, 0.12, 2 * K + 0.14, dark, 0, kTop - 0.12, kz);
  crenels(0, kz, K + 0.05, kTop, 6, 0.17);
  // Fönster mot kameran: två rundbågade fönster och en stor fana mellan dem.
  const fz = kz + K + 0.015;
  for (const x of [-0.5, 0.5]) {
    box(0.2, 0.3, 0.04, hole, x, kTop - 0.85, fz);
    put(new THREE.CylinderGeometry(0.1, 0.1, 0.04, 8, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2), hole, x, kTop - 0.55, fz);
  }
  banner(0.46, 0.95, 0, kTop - 0.22, fz + 0.02);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const x = sx * K;
    const z = kz + sz * K;
    cyl(0.2, 0.12, 0.3, 8, dark, x, kTop - 0.4, z);
    cyl(0.2, 0.2, 0.5, 8, stone, x, kTop - 0.1, z);
    cyl(0.24, 0.24, 0.08, 8, dark, x, kTop + 0.4, z);
    put(new THREE.ConeGeometry(0.25, imp ? 0.55 : 0.4, 8), team, x, kTop + 0.48 + (imp ? 0.275 : 0.2), z, 'roof');
  }
  const roofH = imp ? 1.15 : 0.6;
  pyramid(K - 0.12, roofH, team, 0, kTop, kz);
  if (imp) put(new THREE.OctahedronGeometry(0.1, 0), C.gold, 0, kTop + roofH, kz, 'roof');
  // Den stora fanan högst upp.
  const top = kTop + roofH - 0.1;
  const poleH = 0.95;
  box(0.055, poleH, 0.055, C.woodDark, 0, top, kz, 'roof');
  box(0.72, 0.42, 0.04, team, 0.38, top + poleH - 0.46, kz, 'roof');
  box(0.72, 0.06, 0.05, C.gold, 0.38, top + poleH - 0.06, kz, 'roof');

  const g = new THREE.Group();
  for (const p of parts.values()) {
    const m = new THREE.Mesh(mergeGeometries(p.geos), mat(p.color));
    m.castShadow = true;
    m.receiveShadow = true;
    if (p.tag === 'wall') {
      m.userData.wall = true;
      m.userData.finalMat = m.material;
    } else if (p.tag === 'roof') m.userData.roof = true;
    g.add(m);
  }
  return g;
}

// ---------- Murar ----------
// En bit per ruta. Biten sträcker sig från rutans mitt mot varje granne som också är mur (rakt eller
// diagonalt), så att raden hänger ihop utan sicksack eller glipor. En ensam bit ligger längs x.
// Geometrin slås ihop per färg (få ritanrop även för långa murar).

const WALL_DIRS: [number, number, number][] = [
  [1, 1, 0], [2, -1, 0], [4, 0, 1], [8, 0, -1],
  [16, 1, 1], [32, -1, 1], [64, 1, -1], [128, -1, -1],
];

function buildWallModel(kind: BuildingKind, team: number, mask: number): THREE.Group {
  const g = new THREE.Group();
  let dirs = WALL_DIRS.filter(([bit]) => mask & bit).map(([, dx, dz]) => [dx, dz] as [number, number]);
  if (dirs.length === 0) dirs = [[1, 0], [-1, 0]];
  const straight = dirs.length === 2 && dirs[0][0] === -dirs[1][0] && dirs[0][1] === -dirs[1][1];
  const parts = new Map<number, THREE.BufferGeometry[]>();
  const add = (color: number, geo: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0) => {
    if (ry) geo.rotateY(ry);
    geo.translate(x, y, z);
    if (!parts.has(color)) parts.set(color, []);
    parts.get(color)!.push(geo);
  };
  if (kind === 'palisade') {
    // Spetsade stockar tätt i rad, en tvärslå på insidan.
    const stake = (x: number, z: number, i: number) => {
      const h = 0.92 + ((i * 7) % 5) * 0.035;
      add(C.trunk, new THREE.CylinderGeometry(0.085, 0.095, h, 6), x, h / 2 - 0.08, z);
      add(C.wood, new THREE.ConeGeometry(0.085, 0.18, 6), x, h - 0.08 + 0.09, z);
    };
    stake(0, 0, 0);
    dirs.forEach(([dx, dz], d) => {
      const diag = dx !== 0 && dz !== 0;
      const len = diag ? Math.SQRT2 * 0.5 : 0.5;
      const ry = Math.atan2(-dz, dx);
      // Diagonalt är avståndet till grannen √2 ≈ 1,414; 3 stockar på 1/7..3/7 ger samma täta delning (~0,20) som rakt.
      const steps = diag ? 3 : 2;
      const stepFrac = diag ? 1 / 7 : 0.2;
      for (let i = 1; i <= steps; i++) stake(dx * stepFrac * i, dz * stepFrac * i, i + d * 3 + 1);
      const rail = new THREE.BoxGeometry(len + 0.02, 0.07, 0.06);
      add(C.woodDark, rail, dx * 0.25, 0.42, dz * 0.25, ry);
    });
  } else {
    // Stenmur: murbitar mot grannarna med tinnar, en pelare i ändar och hörn.
    const h = 1.0;
    dirs.forEach(([dx, dz]) => {
      const diag = dx !== 0 && dz !== 0;
      const len = diag ? Math.SQRT2 * 0.5 : 0.5;
      const ry = Math.atan2(-dz, dx);
      add(AGE_STONE, new THREE.BoxGeometry(len + 0.04, h, 0.44), dx * 0.25, h / 2 - 0.1, dz * 0.25, ry);
      add(AGE_STONE_DARK, new THREE.BoxGeometry(len + 0.04, 0.16, 0.5), dx * 0.25, -0.02, dz * 0.25, ry);
      const merlons = diag ? [1 / 12, 3 / 12, 5 / 12] : [0.14, 0.38];
      for (const t of merlons) {
        if (!straight && t < 0.15) continue;
        add(AGE_STONE, new THREE.BoxGeometry(0.12, 0.16, 0.44), dx * t, h - 0.1 + 0.08, dz * t, ry);
      }
    });
    if (straight) {
      const ry = Math.atan2(-dirs[0][1], dirs[0][0]);
      add(AGE_STONE, new THREE.BoxGeometry(0.44, h, 0.44), 0, h / 2 - 0.1, 0, ry);
    } else {
      const ph = h + 0.3;
      const diagOnly = dirs.every(([dx, dz]) => dx !== 0 && dz !== 0);
      const ry = diagOnly ? Math.PI / 4 : 0;
      add(AGE_STONE, new THREE.BoxGeometry(0.58, ph, 0.58), 0, ph / 2 - 0.1, 0, ry);
      add(AGE_STONE_DARK, new THREE.BoxGeometry(0.66, 0.1, 0.66), 0, ph - 0.1, 0, ry);
      add(team, new THREE.BoxGeometry(0.3, 0.12, 0.3), 0, ph + 0.05, 0, ry);
    }
  }
  for (const [color, geos] of parts) {
    const m = new THREE.Mesh(mergeGeometries(geos.map((x) => x.toNonIndexed())), mat(color));
    m.castShadow = true;
    m.receiveShadow = true;
    m.userData.wall = true;
    m.userData.finalMat = m.material;
    g.add(m);
  }
  return g;
}

// ---------- Portar ----------
// En ruta. Modellen går längs x (stolpar/torn i båda ändar, dörrar emellan) och vrids längs muren:
// 0 = x, 1 = z, 2 = diagonalt (+x,+z), 3 = diagonalt (+x,-z). Dörrarna sitter på gångjärn och öppnas
// när egna enheter kommer nära; en låst port får en järnbom tvärs över (som AoE2:s låsta portar).

function gateAxisMask(axis: GateAxis | undefined): number {
  return axis === 'z' ? 1 : axis === 'd1' ? 2 : axis === 'd2' ? 3 : 0;
}

function gateRotation(axis: GateAxis | undefined): number {
  return axis === 'z' ? Math.PI / 2 : axis === 'd1' ? -Math.PI / 4 : axis === 'd2' ? Math.PI / 4 : 0;
}

function buildGateModel(kind: BuildingKind, team: number, mask: number): THREE.Group {
  const g = new THREE.Group();
  const k = new Kit(g);
  const stone = BUILDING_TYPES[kind].gate === 'stoneWall';
  const diag = mask >= 2;
  const doorColor = stone ? C.door : C.wood;
  if (stone) {
    // Två små torn med tinnar, ett valv över öppningen och fanor i lagfärg.
    // Tornen har spetsiga tak i lagfärg, så att porten syns från alla håll (även från sidan).
    const px = diag ? 0.56 : 0.4;
    for (const x of [-px, px]) {
      k.box(0.32, 1.55, 0.54, AGE_STONE, x, -0.1, 0, 'wall');
      k.box(0.38, 0.1, 0.6, AGE_STONE_DARK, x, 1.45, 0, 'wall');
      k.cone(0.3, 0.45, 4, team, x, 1.55, 0, 'roof').rotation.y = Math.PI / 4;
    }
    k.box(diag ? 0.88 : 0.56, 0.3, 0.46, AGE_STONE, 0, 0.95, 0, 'wall');
    k.box(0.22, 0.16, 0.03, team, 0, 1.02, 0.245, 'roof');

  } else {
    // Två grova stolpar med spetsar och en tvärslå med en vimpel i lagfärg.
    const px = diag ? 0.6 : 0.42;
    for (const x of [-px, px]) {
      k.cyl(0.11, 0.12, 1.3, 7, C.trunk, x, -0.1, 0, 'wall');
      k.cone(0.11, 0.2, 7, C.wood, x, 1.2, 0, 'roof');
    }
    const beam = k.cyl(0.07, 0.07, diag ? 1.32 : 0.96, 6, C.woodDark, 0, 0.98, 0, 'wall');
    beam.rotation.z = Math.PI / 2;
    beam.position.y = 1.02;
    k.box(0.04, 0.35, 0.04, C.woodDark, 0, 1.05, 0, 'roof');
    k.box(0.2, 0.13, 0.02, team, 0.11, 1.24, 0, 'roof');
  }
  // Dörrarna: var sin halva på ett gångjärn vid stolpen/tornet.
  const inner = stone ? (diag ? 0.41 : 0.25) : (diag ? 0.49 : 0.31);
  const leafW = inner;
  const leafH = stone ? 0.95 : 0.9;
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * inner, 0, 0);
    pivot.userData.door = side;
    g.add(pivot);
    const leaf = new Kit(pivot);
    leaf.box(leafW, leafH, 0.07, doorColor, -side * leafW / 2, -0.05, 0, 'roof');
    leaf.box(leafW * 0.9, 0.06, 0.09, stone ? C.metal : C.woodDark, -side * leafW / 2, 0.2, 0, 'roof');
    leaf.box(leafW * 0.9, 0.06, 0.09, stone ? C.metal : C.woodDark, -side * leafW / 2, 0.6, 0, 'roof');
  }
  // Järnbom när porten är låst.
  const bar = new THREE.Mesh(new THREE.BoxGeometry(inner * 2 + 0.1, 0.08, 0.05), mat(0x3a3330));
  bar.position.set(0, 0.42, 0.08);
  bar.userData.gateBar = true;
  bar.visible = false;
  g.add(bar);
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.05), mat(C.gold));
  lock.position.set(0, 0.42, 0.11);
  bar.add(lock);
  lock.position.set(0, 0, 0.03);
  g.rotation.y = mask === 1 ? Math.PI / 2 : mask === 2 ? -Math.PI / 4 : mask === 3 ? Math.PI / 4 : 0;
  return g;
}

// ---------- Epokernas stil (som i AoE2: alla byggnader byter utseende när spelaren avancerar) ----------
// Mörka tiden: trä och halm. Feodaltiden: korsvirke med kalkade väggar, stensockel, vimpel på taket.
// Borgtiden: stenväggar, hög sockel, hörnkedjor i sten och en fana i lagfärg.

const AGE_STONE = 0xd6cdbb;
const AGE_STONE_DARK = 0x8e8576;
const AGE_PLASTER = 0xefe4c9;

/** Väggfärger per epok: trä blir kalkat korsvirke i feodaltiden och sten i borgtiden. */
function ageWallColor(color: number, age: Age): number {
  const a = ageIndex(age);
  if (a >= 2) {
    if (color === C.wood || color === C.plaster || color === C.stone) return AGE_STONE;
    if (color === C.woodDark || color === C.door) return color === C.door ? C.door : AGE_STONE_DARK;
    return color;
  }
  if (a === 1 && color === C.wood) return AGE_PLASTER;
  return color;
}

function applyAgeStyle(base: Kit, kind: BuildingKind, team: number, age: Age): void {
  const a = ageIndex(age);
  if (a === 0) return;
  // Färga om väggarna (och det de visar när bygget är klart).
  base.g.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const roofBox = new THREE.Box3();
  base.g.traverse((c) => {
    const m = c as THREE.Mesh;
    if (!m.isMesh) return;
    if (m.userData.wall) {
      const col = ((m.material as THREE.MeshLambertMaterial).color?.getHex?.() ?? 0) as number;
      const next = ageWallColor(col, age);
      if (next !== col) {
        m.material = mat(next);
        m.userData.finalMat = m.material;
      }
      box.expandByObject(m);
    } else if (m.userData.roof && !m.parent?.userData.spin) roofBox.expandByObject(m);
  });
  if (box.isEmpty()) return;
  // Klostret är byggt i sten och har ett eget torn: sockel, hörnkedjor och fana passar inte dess form.
  // Smedjan är en öppen verkstad med lös skorsten: inte heller den passar formen.
  // De militära produktionsbyggnaderna har egna former (gård, skjul, hage) och sätter själva sockel och fana.
  if (kind === 'monastery' || kind === 'blacksmith' || OWN_AGE_STYLE.has(kind)) return;
  const k = new Kit(base.g);
  const w = box.max.x - box.min.x;
  const d = box.max.z - box.min.z;
  const cx = (box.min.x + box.max.x) / 2;
  const cz = (box.min.z + box.max.z) / 2;
  const wallTop = box.max.y;
  // Stensockel runt väggarnas fot.
  const plinthH = a >= 2 ? 0.26 : 0.15;
  k.box(w + 0.1, plinthH, d + 0.1, a >= 2 ? C.rock : C.stone, cx, FOOT - 0.02, cz, 'wall');
  if (a >= 2) {
    // Hörnkedjor i mörk sten.
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      k.box(0.13, wallTop - FOOT, 0.13, AGE_STONE_DARK, cx + (sx * w) / 2, FOOT, cz + (sz * d) / 2, 'wall');
    }
  }
  if (kind === 'house' && a < 2) return;
  // Fana (borgtiden) eller vimpel (feodaltiden) i lagfärg ovanpå taket.
  const top = roofBox.isEmpty() ? wallTop : roofBox.max.y;
  const px = roofBox.isEmpty() ? cx : (roofBox.min.x + roofBox.max.x) / 2;
  const pz = roofBox.isEmpty() ? cz : (roofBox.min.z + roofBox.max.z) / 2;
  ageFlag(k, team, a, px, top, pz);
}

/** Epokens flagga på en stång: vimpel i feodaltiden, fana med guldkant i borgtiden (inget i mörka tiden). */
function ageFlag(k: Kit, team: number, a: number, px: number, top: number, pz: number): void {
  if (a === 0) return;
  const poleH = a >= 2 ? 0.85 : 0.5;
  k.box(0.045, poleH, 0.045, C.woodDark, px, top - 0.08, pz, 'roof');
  if (a >= 2) {
    k.box(0.42, 0.28, 0.03, team, px + 0.22, top + poleH - 0.38, pz, 'roof');
    k.box(0.42, 0.05, 0.035, C.gold, px + 0.22, top + poleH - 0.12, pz, 'roof');
  } else {
    k.mesh(new THREE.ConeGeometry(0.1, 0.36, 3).rotateZ(-Math.PI / 2), team, px + 0.18, top + poleH - 0.18, pz, 'roof');
  }
}

/** Stensockel under väggarna från feodaltiden (sten i borgtiden). */
function agePlinth(k: Kit, a: number, w: number, d: number, x: number, z: number): void {
  if (a === 0) return;
  k.box(w + 0.1, a >= 2 ? 0.26 : 0.15, d + 0.1, a >= 2 ? C.rock : C.stone, x, FOOT - 0.02, z, 'wall');
}

/** Byggnader som sätter epokens sockel och fana själva (applyAgeStyle färgar bara om väggarna). */
const OWN_AGE_STYLE = new Set<BuildingKind>(['barracks', 'archery', 'stable', 'siegeWorkshop']);

/** Staket: stolpar och två slanor från (x0, z0) till (x1, z1). */
function fence(k: Kit, x0: number, z0: number, x1: number, z1: number, posts: number): void {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const ry = Math.atan2(x1 - x0, z1 - z0);
  for (let i = 0; i <= posts; i++) {
    const t = i / posts;
    k.box(0.06, 0.36, 0.06, C.woodDark, x0 + (x1 - x0) * t, FOOT - 0.1, z0 + (z1 - z0) * t, 'roof');
  }
  for (const h of [0.08, 0.2]) {
    k.box(0.035, 0.04, len, C.wood, (x0 + x1) / 2, FOOT + h, (z0 + z1) / 2, 'roof').rotation.y = ry;
  }
}

/** Hus: korsvirkesstuga med skorsten, dörr och tänt fönster. */
function buildHouse(k: Kit, team: number): void {
  const y = FOOT;
  k.box(1.25, 0.62, 1.0, C.plaster, 0, y, 0, 'wall');
  // Korsvirke: hörnstolpar och en tvärslå.
  for (const [x, z] of [[-0.6, -0.47], [0.6, -0.47], [-0.6, 0.47], [0.6, 0.47]]) k.box(0.09, 0.62, 0.09, C.woodDark, x, y, z, 'wall');
  k.box(1.29, 0.07, 1.04, C.woodDark, 0, y + 0.3, 0, 'wall');
  k.box(0.24, 0.36, 0.04, C.door, -0.2, y, 0.51, 'wall');
  k.box(0.2, 0.16, 0.04, C.window, 0.3, y + 0.35, 0.51, 'wall');
  k.gable(1.5, 1.22, 0.58, team, 0, y + 0.62, 0);
  k.box(0.17, 0.5, 0.17, C.stone, 0.34, y + 0.8, -0.22, 'roof'); // skorsten
  k.cyl(0.11, 0.1, 0.24, 7, C.woodDark, 0.72, y, 0.62, 'roof'); // tunna
}

/** Kvarn: åttkantigt torn med konformat tak och fyra vingar som snurrar. Säckar vid foten. */
function buildMill(k: Kit, team: number): void {
  const y = FOOT;
  k.cyl(0.52, 0.66, 0.95, 8, C.wood, 0, y, 0, 'wall');
  k.cyl(0.5, 0.53, 0.12, 8, C.woodDark, 0, y + 0.95, 0, 'wall');
  k.box(0.26, 0.4, 0.05, C.door, 0, y, 0.62, 'wall');
  k.cone(0.68, 0.72, 8, team, 0, y + 1.07, 0, 'roof');
  // Vingar på en nav framtill.
  const sails = new THREE.Group();
  sails.position.set(0, y + 1.05, 0.62);
  sails.userData.roof = true;
  sails.userData.spin = true;
  const sk = new Kit(sails);
  sk.mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.12, 8).rotateX(Math.PI / 2), C.woodDark, 0, 0, 0.02);
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI) / 2 + Math.PI / 4;
    const ak = new Kit(arm);
    ak.mesh(new THREE.BoxGeometry(0.05, 0.95, 0.04), C.woodDark, 0, 0.5, 0.05);
    ak.mesh(new THREE.BoxGeometry(0.2, 0.62, 0.02), C.sail, 0.11, 0.6, 0.07);
    sails.add(arm);
  }
  k.g.add(sails);
  // Mjölsäckar.
  for (const [x, z, r] of [[0.72, 0.45, 0.14], [0.6, 0.66, 0.12], [-0.72, 0.5, 0.13]]) {
    k.mesh(new THREE.DodecahedronGeometry(r, 0).scale(1, 1.15, 1), C.sack, x, y + r, z, 'roof');
  }
}

/** Sågverk: öppet skjul med skärmtak, stockhög, huggkubbe med yxa. */
function buildLumberCamp(k: Kit, team: number): void {
  const y = FOOT;
  // Bakvägg av plank och fyra stolpar.
  k.box(1.3, 0.62, 0.1, C.woodDark, -0.1, y, -0.5, 'wall');
  for (const [x, z] of [[-0.72, -0.5], [0.52, -0.5], [-0.72, -0.08], [0.52, -0.08]]) k.box(0.09, z < -0.3 ? 0.86 : 0.6, 0.09, C.woodDark, x, y, z, 'wall');
  k.leanTo(1.42, 0.6, team, -0.1, y + 0.9, y + 0.58, -0.3);
  // Stockar i skjulet och en hög framför.
  for (const [lx, ly, lz] of [[-0.1, 0, -0.32], [-0.1, 0, -0.13], [-0.1, 0.17, -0.23]]) k.log(1.0, 0.085, C.trunk, lx, y + ly, lz, 'roof');
  for (const [lx, ly, lz] of [[0.15, 0, 0.3], [0.15, 0, 0.48], [0.15, 0, 0.66], [0.15, 0.16, 0.39], [0.15, 0.16, 0.57], [0.15, 0.31, 0.48]]) {
    k.log(0.75, 0.08, C.trunk, lx, y + ly, lz, 'roof');
  }
  // Huggkubbe med yxa.
  k.cyl(0.13, 0.14, 0.2, 7, C.trunk, -0.58, y, 0.5, 'roof');
  k.box(0.04, 0.32, 0.04, C.woodDark, -0.58, y + 0.2, 0.5, 'roof').rotation.z = 0.35;
  k.box(0.14, 0.08, 0.03, C.metal, -0.52, y + 0.46, 0.5, 'roof');
}

/** Gruvläger: stenbod med skärmtak, gruvvagn, högar av guld och sten, en hacka. */
function buildMiningCamp(k: Kit, team: number): void {
  const y = FOOT;
  k.box(1.3, 0.6, 0.5, C.rock, -0.05, y, -0.4, 'wall');
  k.box(0.24, 0.34, 0.04, C.door, -0.35, y, -0.14, 'wall');
  k.leanTo(1.42, 0.5, team, -0.05, y + 0.92, y + 0.62, -0.42);
  // Gruvvagn med hjul.
  k.box(0.46, 0.2, 0.3, C.woodDark, 0.35, y + 0.08, 0.38, 'roof');
  for (const [x, z] of [[0.2, 0.22], [0.5, 0.22], [0.2, 0.54], [0.5, 0.54]]) {
    k.mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 8).rotateX(Math.PI / 2), 0x4a3b2c, x, y + 0.07, z, 'roof');
  }
  for (const [x, z] of [[0.3, 0.36], [0.42, 0.42]]) k.mesh(new THREE.OctahedronGeometry(0.08, 0), C.gold, x, y + 0.32, z, 'roof');
  // Guldhög och stenhög.
  for (const [x, z, r] of [[-0.45, 0.45, 0.12], [-0.6, 0.6, 0.1], [-0.32, 0.62, 0.09]]) k.mesh(new THREE.OctahedronGeometry(r, 0), C.gold, x, y + r * 0.7, z, 'roof');
  for (const [x, z, r] of [[0.7, -0.2, 0.13], [0.72, 0.05, 0.1]]) k.mesh(new THREE.DodecahedronGeometry(r, 0), C.rock, x, y + r * 0.8, z, 'roof');
  // Hacka lutad mot boden.
  k.box(0.04, 0.42, 0.04, C.woodDark, 0.32, y, -0.02, 'roof').rotation.x = -0.3;
  k.box(0.26, 0.05, 0.04, C.metal, 0.32, y + 0.4, -0.1, 'roof');
}

/** Marknad: litet handelshus i mitten och tre stånd med randiga markiser, lådor och tunnor. */
function buildMarket(k: Kit, team: number): void {
  const y = FOOT;
  k.box(0.95, 0.72, 0.95, C.plaster, 0, y, -0.55, 'wall');
  k.box(0.26, 0.38, 0.04, C.door, 0, y, -0.06, 'wall');
  const roof = k.cone(0.88, 0.6, 4, team, 0, y + 0.72, -0.55, 'roof');
  roof.rotation.y = Math.PI / 4;
  const stall = (x: number, z: number, rot: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rot;
    k.g.add(g);
    const sk = new Kit(g);
    for (const [px, pz] of [[-0.32, -0.2], [0.32, -0.2], [-0.32, 0.2], [0.32, 0.2]]) sk.box(0.05, 0.55, 0.05, C.woodDark, px, y, pz, 'wall');
    sk.box(0.66, 0.26, 0.3, C.wood, 0, y, 0, 'wall');
    // Randig markis: tre band i lagfärg och ljus duk.
    for (let i = 0; i < 4; i++) {
      const band = sk.box(0.18, 0.05, 0.56, i % 2 === 0 ? team : C.cloth, -0.27 + i * 0.18, y + 0.55, 0, 'roof');
      band.rotation.x = -0.25;
    }
    sk.mesh(new THREE.DodecahedronGeometry(0.06, 0), PALETTE.berry, -0.12, y + 0.3, 0.02, 'roof');
    sk.mesh(new THREE.OctahedronGeometry(0.06, 0), C.gold, 0.12, y + 0.3, 0.02, 'roof');
  };
  stall(-0.85, 0.55, 0.3);
  stall(0.85, 0.55, -0.3);
  stall(0.95, -0.55, -Math.PI / 2);
  k.box(0.2, 0.2, 0.2, C.wood, -0.95, y, -0.95, 'roof');
  k.box(0.16, 0.16, 0.16, C.woodDark, -0.75, y, -1.1, 'roof');
  k.cyl(0.1, 0.09, 0.22, 7, C.woodDark, 0.1, y, 0.95, 'roof');
}

// Militära byggnader: enkel stil tills vidare (väggar + tak i lagfärg).
interface Style {
  wallH: number;
  roof: 'pyramid' | 'gable';
  wall: number;
  roofH: number;
}

const STYLES: Partial<Record<BuildingKind, Style>> = {
  barracks: { wallH: 0.95, roof: 'gable', wall: PALETTE.stoneLight, roofH: 0.8 },
  archery: { wallH: 0.8, roof: 'gable', wall: PALETTE.wood, roofH: 0.75 },
  stable: { wallH: 0.7, roof: 'gable', wall: PALETTE.woodDark, roofH: 0.7 },
  blacksmith: { wallH: 0.75, roof: 'gable', wall: PALETTE.stoneLight, roofH: 0.55 },
  tower: { wallH: 2.1, roof: 'pyramid', wall: PALETTE.stoneLight, roofH: 0.7 },
};

function buildGeneric(k: Kit, kind: BuildingKind, team: number, age: Age = 'dark'): void {
  const s = BUILDING_TYPES[kind].size;
  const st0 = STYLES[kind] ?? { wallH: 0.7, roof: 'gable', wall: PALETTE.wood, roofH: 0.6 };
  // Senare epoker: högre väggar, så att stenen/korsvirket syns under taket.
  const st = { ...st0, wallH: st0.wallH * (ageIndex(age) >= 2 ? 1.35 : ageIndex(age) === 1 ? 1.15 : 1) };
  const inset = s === 1 ? 0.2 : 0.35;
  const w = s - inset * 2;
  k.box(w, st.wallH, w, st.wall, 0, FOOT, 0, 'wall');
  const roofY = FOOT + st.wallH;
  if (st.roof === 'pyramid') {
    const roof = k.cone((w + 0.25) / Math.SQRT2, st.roofH, 4, team, 0, roofY, 0, 'roof');
    roof.rotation.y = Math.PI / 4;
  } else {
    k.gable(w + 0.25, w + 0.2, st.roofH, team, 0, roofY, 0);
  }
  if (kind === 'barracks' || kind === 'tower') {
    k.box(0.06, 0.8, 0.06, PALETTE.woodDark, 0, roofY + st.roofH - 0.2, 0, 'roof');
    k.box(0.4, 0.25, 0.03, team, 0.2, roofY + st.roofH + 0.3, 0, 'roof');
  }
}

// ---------- Militära produktionsbyggnader ----------
// Var och en har sin egen siluett, så att de går att känna igen på långt håll:
// kasern = långhus med vakttorn och övningsgård, skyttebana = öppet skjul och skottavlor,
// stall = ladugård med mansardtak och hage med häst, belägringsverkstad = öppen timmerhall med trampkran.

/** Halmdocka på en stolpe med en bindel i lagfärg (kasernens övningsgård). */
function trainingDummy(k: Kit, team: number, x: number, z: number): void {
  k.cyl(0.03, 0.03, 0.62, 5, C.woodDark, x, FOOT - 0.05, z, 'roof');
  k.cyl(0.1, 0.12, 0.3, 6, 0xd9c27a, x, FOOT + 0.22, z, 'roof');
  k.mesh(new THREE.IcosahedronGeometry(0.08, 0), 0xd9c27a, x, FOOT + 0.6, z, 'roof');
  k.box(0.42, 0.04, 0.04, C.woodDark, x, FOOT + 0.42, z, 'roof');
  k.cyl(0.122, 0.122, 0.06, 6, team, x, FOOT + 0.36, z, 'roof');
}

/**
 * Kasern: ett långhus längst bak (nocken längs x) med port och tre sköldar i lagfärg på fasaden,
 * ett fyrkantigt vakttorn framme till vänster och en inhägnad övningsgård med halmdockor och ett vapenställ.
 */
function buildBarracks(k: Kit, team: number, age: Age): void {
  const a = ageIndex(age);
  const y = FOOT;
  const wallH = [0.8, 0.9, 1.0, 1.0][a];
  const hx = 0.15;
  const hz = -0.72;
  const hw = 2.4;
  const hd = 1.05;
  agePlinth(k, a, hw, hd, hx, hz);
  k.box(hw, wallH, hd, C.wood, hx, y, hz, 'wall');
  // Timmer (mörka tiden) eller korsvirke (feodaltiden): mörka band; i borgtiden blir de mörk sten.
  k.box(hw + 0.02, 0.07, hd + 0.02, C.woodDark, hx, y + wallH * 0.5, hz, 'wall');
  for (const x of [hx - hw / 2, hx + hw / 2]) k.box(0.1, wallH, 0.1, C.woodDark, x, y, hz + hd / 2, 'wall');
  const roof = k.gable(hd + 0.3, hw + 0.2, 0.75, team, hx, y + wallH, hz);
  roof.rotation.y = Math.PI / 2;
  const front = hz + hd / 2 + 0.02;
  k.box(0.42, 0.6, 0.04, C.door, hx + 0.35, y, front, 'wall');
  for (const x of [hx - 0.25, hx + 0.95]) {
    k.cyl(0.14, 0.14, 0.04, 8, team, x, y + wallH * 0.62, front + 0.02, 'roof').rotation.x = Math.PI / 2;
    k.cyl(0.04, 0.04, 0.05, 6, C.metal, x, y + wallH * 0.62, front + 0.04, 'roof').rotation.x = Math.PI / 2;
  }
  // Vakttornet framme till vänster: högre än långhuset, med bröstvärn (trä) eller tinnar (sten).
  const tx = -0.95;
  const tz = 0.5;
  const tw = 0.72;
  const th = wallH + 1.0;
  agePlinth(k, a, tw, tw, tx, tz);
  k.box(tw, th, tw, C.wood, tx, y, tz, 'wall');
  k.box(0.16, 0.24, 0.04, 0x3b2a1c, tx, y + th - 0.5, tz + tw / 2 + 0.01, 'wall'); // skottglugg
  if (a >= 2) {
    k.box(tw + 0.12, 0.08, tw + 0.12, AGE_STONE_DARK, tx, y + th, tz, 'wall');
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]]) {
      k.box(0.16, 0.16, 0.16, AGE_STONE, tx + dx * (tw / 2 - 0.02), y + th + 0.08, tz + dz * (tw / 2 - 0.02), 'wall');
    }
  } else {
    k.box(tw + 0.14, 0.12, tw + 0.14, C.woodDark, tx, y + th, tz, 'wall');
  }
  const cap = k.cone((tw + 0.2) / Math.SQRT2, 0.6, 4, team, tx, y + th + (a >= 2 ? 0.24 : 0.12), tz, 'roof');
  cap.rotation.y = Math.PI / 4;
  // Flaggan sitter alltid på tornet (stång i alla epoker, fana från feodaltiden).
  const top = y + th + (a >= 2 ? 0.24 : 0.12) + 0.55;
  if (a === 0) {
    k.box(0.045, 0.6, 0.045, C.woodDark, tx, top - 0.08, tz, 'roof');
    k.box(0.36, 0.22, 0.03, team, tx + 0.19, top + 0.24, tz, 'roof');
  } else {
    ageFlag(k, team, a, tx, top, tz);
  }
  // Övningsgården till höger om tornet: staket, två halmdockor och ett vapenställ med spjut och sköldar.
  fence(k, -0.45, 1.32, 1.35, 1.32, 5);
  fence(k, 1.35, -0.1, 1.35, 1.32, 4);
  trainingDummy(k, team, 0.05, 0.75);
  trainingDummy(k, team, 0.85, 0.45);
  const rz = 0.02;
  k.box(0.05, 0.45, 0.05, C.woodDark, -0.2, y, rz, 'roof');
  k.box(0.05, 0.45, 0.05, C.woodDark, 0.5, y, rz, 'roof');
  k.box(0.75, 0.05, 0.05, C.woodDark, 0.15, y + 0.4, rz, 'roof');
  for (const x of [-0.08, 0.08, 0.24]) {
    const sp = k.cyl(0.015, 0.015, 0.8, 4, C.woodDark, x, y, rz - 0.04, 'roof');
    sp.rotation.x = -0.12;
    k.cone(0.035, 0.1, 4, C.metal, x, y + 0.79, rz - 0.13, 'roof');
  }
  k.cyl(0.13, 0.13, 0.04, 8, team, 0.42, y + 0.18, rz + 0.05, 'roof').rotation.x = Math.PI / 2 - 0.2;
}

/** Skottavla på en bock: halm med ringar (lagfärg och rött i mitten). Vänd mot riktningen ry. */
function archeryTarget(k: Kit, team: number, x: number, z: number, ry: number): void {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = ry;
  k.g.add(g);
  const t = new Kit(g);
  const y = FOOT;
  for (const sx of [-0.16, 0.16]) t.box(0.04, 0.5, 0.04, C.woodDark, sx, y - 0.05, -0.05, 'roof').rotation.x = 0.2;
  t.box(0.04, 0.5, 0.04, C.woodDark, 0, y - 0.05, -0.16, 'roof').rotation.x = -0.35;
  const ring = (r: number, color: number, dz: number) => {
    t.cyl(r, r, 0.05, 12, color, 0, y + 0.42, dz, 'roof').rotation.x = Math.PI / 2;
  };
  ring(0.27, 0xd9c27a, 0);
  ring(0.2, C.cloth, 0.012);
  ring(0.13, team, 0.024);
  ring(0.055, 0xc0392b, 0.036);
  // Några pilar som sitter i tavlan.
  for (const [ax, ay] of [[0.06, 0.05], [-0.1, -0.06], [0.12, -0.1]]) {
    t.box(0.015, 0.015, 0.22, C.woodDark, ax, y + 0.42 + ay, 0.12, 'roof');
  }
}

/**
 * Skyttebana: ett öppet skjul längs vänsterkanten (skärmtak i lagfärg, bågar på bakväggen, en tunna pilar),
 * skjutbanor med repslanor över gården och tre stora skottavlor till höger, vridna mot kameran.
 */
function buildArcheryRange(k: Kit, team: number, age: Age): void {
  const a = ageIndex(age);
  const y = FOOT;
  // Skjulet byggs i en egen grupp: lokalt x = längs skjulet (världens −z), lokalt +z = öppen framsida (världens +x).
  const shed = new THREE.Group();
  shed.position.set(-0.92, 0, -0.05);
  shed.rotation.y = Math.PI / 2;
  k.g.add(shed);
  const s = new Kit(shed);
  const len = 2.5;
  const wallH = [0.85, 0.95, 1.05, 1.05][a];
  agePlinth(s, a, len, 0.12, 0, -0.42);
  s.box(len, wallH, 0.12, C.wood, 0, y, -0.42, 'wall');
  for (const x of [-len / 2, len / 2]) s.box(0.1, wallH * 0.8, 0.85, C.wood, x, y, -0.05, 'wall');
  for (const x of [-len / 2 + 0.05, 0, len / 2 - 0.05]) s.box(0.09, wallH * 0.78, 0.09, C.woodDark, x, y, 0.38, 'wall');
  s.leanTo(len + 0.2, 1.0, team, 0, y + wallH + 0.25, y + wallH * 0.75, -0.02);
  // Bågar på bakväggen och en tunna med pilar.
  for (const x of [-0.7, -0.35, 0]) {
    s.mesh(new THREE.TorusGeometry(0.22, 0.018, 4, 10, Math.PI).rotateZ(Math.PI / 2), C.woodDark, x, y + 0.5, -0.33, 'roof');
  }
  s.cyl(0.12, 0.11, 0.3, 8, C.woodDark, 0.6, y, -0.15, 'roof');
  s.cone(0.12, 0.12, 8, 0xd9c27a, 0.6, y + 0.3, -0.15, 'roof');
  // Skjutlinjen: en bänk framför skjulet.
  s.box(1.6, 0.06, 0.14, C.wood, -0.2, y + 0.22, 0.6, 'roof');
  for (const x of [-0.85, 0.45]) s.box(0.06, 0.22, 0.1, C.woodDark, x, y, 0.6, 'roof');
  // Fana (från feodaltiden) på skjulets tak, en vimpelstång i mörka tiden.
  const top = y + wallH + 0.25;
  if (a === 0) {
    s.box(0.045, 0.55, 0.045, C.woodDark, len / 2 - 0.05, top - 0.08, -0.4, 'roof');
    s.mesh(new THREE.ConeGeometry(0.1, 0.36, 3).rotateZ(-Math.PI / 2), team, len / 2 + 0.13, top + 0.3, -0.4, 'roof');
  } else {
    ageFlag(s, team, a, len / 2 - 0.05, top, -0.4);
  }
  // Repslanor som delar banorna, och skottavlorna.
  for (const z of [-0.55, 0.35]) {
    for (const x of [-0.15, 1.3]) k.box(0.05, 0.3, 0.05, C.woodDark, x, y - 0.05, z, 'roof');
    k.box(1.45, 0.025, 0.025, 0xd9c27a, 0.575, y + 0.22, z, 'roof');
  }
  for (const [x, z] of [[1.12, -1.0], [1.12, -0.1], [1.12, 0.8]]) archeryTarget(k, team, x, z, -Math.PI / 2 + 0.75);
}

/**
 * Stall: en ladugård med mansardtak i lagfärg, stora dubbeldörrar med kryss och en höglucka mot kameran,
 * en hage med staket och en häst, ett vattentråg, höbalar och en sadel på staketet.
 */
function buildStable(k: Kit, team: number, age: Age): void {
  const a = ageIndex(age);
  const y = FOOT;
  const bx = -0.55;
  const bz = -0.35;
  const bw = 1.55;
  const bd = 2.0;
  const wallH = [0.75, 0.85, 0.95, 0.95][a];
  agePlinth(k, a, bw, bd, bx, bz);
  k.box(bw, wallH, bd, C.wood, bx, y, bz, 'wall');
  // Bjälkar i hörnen (mörkt trä, mörk sten i borgtiden).
  for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) k.box(0.1, wallH, 0.1, C.woodDark, bx + (sx * bw) / 2, y, bz + (sz * bd) / 2, 'wall');
  k.gambrel(bw + 0.3, bd + 0.2, 1.05, team, bx, y + wallH, bz);
  // Gaveln mot kameran: dubbeldörrar med kryss och en höglucka med hö.
  const fz = bz + bd / 2 + 0.02;
  k.box(0.8, wallH * 0.85, 0.04, C.door, bx, y, fz, 'wall');
  for (const sx of [-1, 1]) {
    const br = k.box(0.04, wallH * 0.95, 0.03, C.woodDark, bx + sx * 0.2, y + 0.02, fz + 0.02, 'roof');
    br.rotation.z = sx * 0.5;
  }
  k.box(0.03, wallH * 0.85, 0.035, C.woodDark, bx, y, fz + 0.02, 'roof');
  k.box(0.36, 0.3, 0.05, 0x3b2a1c, bx, y + wallH + 0.25, fz - 0.06, 'roof');
  k.box(0.28, 0.12, 0.1, 0xd9c27a, bx, y + wallH + 0.25, fz - 0.02, 'roof');
  // Flaggan på nocken.
  ageFlag(k, team, a === 0 ? 1 : a, bx, y + wallH + 1.0, bz - 0.4);
  // Hagen till höger med en häst.
  fence(k, 0.4, -1.3, 1.38, -1.3, 3);
  fence(k, 1.38, -1.3, 1.38, 1.3, 6);
  fence(k, 0.4, 1.3, 1.38, 1.3, 3);
  const horse = new THREE.Group();
  horse.userData.roof = true;
  horse.position.set(0.92, 0.02, 0.15);
  horse.rotation.y = -Math.PI / 2 - 0.35; // från sidan mot kameran, nosen mot ladan
  horse.scale.setScalar(1.1);
  for (const geo of [GEO.horseBody, GEO.horseNeck, GEO.horseHead]) horse.add(new THREE.Mesh(geo, MAT.horse));
  horse.add(new THREE.Mesh(GEO.horseTail, MAT.mane));
  for (const [x, z] of [[-0.09, 0.24], [0.09, 0.24], [-0.09, -0.24], [0.09, -0.24]]) {
    const leg = new THREE.Mesh(GEO.horseLeg, MAT.horse);
    leg.position.set(x, 0, z);
    horse.add(leg);
  }
  horse.add(new THREE.Mesh(GEO.saddle, mat(team)));
  horse.traverse((c) => (c.castShadow = true));
  k.g.add(horse);
  // Vattentråg i hagen, höbalar vid ladan, sadel på staketet.
  k.box(0.5, 0.16, 0.2, C.woodDark, 0.95, y - 0.08, -0.95, 'roof');
  k.box(0.44, 0.02, 0.14, 0x5c7f95, 0.95, y + 0.07, -0.95, 'roof');
  for (const [x, z] of [[0.1, 1.05], [0.1, 0.65]]) k.cyl(0.17, 0.17, 0.32, 8, 0xd9c27a, x, y + 0.01, z, 'roof').rotation.z = Math.PI / 2;
  k.cyl(0.15, 0.15, 0.3, 8, 0xd9c27a, -0.2, y, 1.0, 'roof');
  k.box(0.2, 0.08, 0.26, team, 1.38, y + 0.2, 0.55, 'roof');
}

/**
 * Belägringsverkstad (4×4): en hög, öppen timmerhall med sadeltak i lagfärg och en halvfärdig katapult inne,
 * en trampkran med stort hjul och bom till höger, och framför: en färdig ballista, stockar, stenkulor och ett reservhjul.
 */
function buildSiegeWorkshop(k: Kit, team: number, age: Age): void {
  const a = ageIndex(age);
  const y = FOOT;
  const hx = -0.55;
  const hz = -0.75;
  const hw = 2.4;
  const hd = 1.5;
  const postH = [1.3, 1.4, 1.5, 1.5][a];
  agePlinth(k, a, hw, 0.14, hx, hz - hd / 2);
  // Bakvägg av plank och stolpar runt hallen; framsidan är öppen.
  k.box(hw, postH, 0.12, C.wood, hx, y, hz - hd / 2, 'wall');
  for (const x of [hx - hw / 2, hx, hx + hw / 2]) {
    for (const z of [hz - hd / 2, hz + hd / 2]) k.box(0.13, postH, 0.13, C.woodDark, x, y, z, 'wall');
  }
  for (const z of [hz - hd / 2, hz + hd / 2]) k.box(hw + 0.1, 0.12, 0.14, C.woodDark, hx, y + postH - 0.12, z, 'wall');
  // Snedsträvor i hörnen under takbjälken.
  for (const x of [hx - hw / 2 + 0.2, hx + hw / 2 - 0.2]) {
    k.box(0.06, 0.45, 0.06, C.woodDark, x, y + postH - 0.5, hz + hd / 2, 'wall').rotation.z = x < hx ? -0.75 : 0.75;
  }
  const roof = k.gable(hd + 0.35, hw + 0.3, 0.85, team, hx, y + postH, hz);
  roof.rotation.y = Math.PI / 2;
  ageFlag(k, team, a === 0 ? 1 : a, hx - hw / 2 + 0.1, y + postH + 0.8, hz);
  // En halvfärdig katapult i hallen (samma modell som enheten, lite större).
  const wip = new THREE.Group();
  wip.userData.roof = true;
  wip.position.set(hx + 0.1, y - 0.05, hz + 0.05);
  wip.rotation.y = 0.5;
  wip.scale.setScalar(1.35);
  for (const [geo, m] of siegeParts('mangonel')) {
    const mesh = new THREE.Mesh(geo, m === 'team' ? mat(team) : m);
    mesh.castShadow = true;
    wip.add(mesh);
  }
  k.g.add(wip);
  // Trampkran till höger: ett stort hjul (mot kameran) mellan två bockar, en hög mast och en bom med en sten i repet.
  const cx = 1.25;
  const cz = -1.05;
  const wy = y + 0.62;
  k.mesh(new THREE.TorusGeometry(0.55, 0.05, 5, 16), C.woodDark, cx, wy, cz, 'roof');
  k.mesh(new THREE.TorusGeometry(0.55, 0.05, 5, 16), C.woodDark, cx, wy, cz - 0.3, 'roof');
  for (let i = 0; i < 4; i++) {
    k.box(0.05, 1.08, 0.05, C.wood, cx, wy - 0.54, cz, 'roof').rotation.z = (i * Math.PI) / 4;
  }
  k.cyl(0.06, 0.06, 0.42, 6, C.woodDark, cx, wy - 0.21, cz - 0.15, 'roof').rotation.x = Math.PI / 2;
  for (const z of [cz + 0.12, cz - 0.42]) {
    for (const sx of [-1, 1]) k.box(0.06, 0.72, 0.06, C.woodDark, cx + sx * 0.18, y - 0.05, z, 'roof').rotation.z = sx * 0.3;
  }
  const mx = cx + 0.35;
  const mz = cz - 0.35;
  const mastH = 2.3;
  k.box(0.13, mastH, 0.13, C.woodDark, mx, y, mz, 'wall');
  // Bommen lutar ut mot gården; repet hänger rakt ned från toppen.
  const boomLen = 1.5;
  const boomAng = 0.55;
  const boom = k.mesh(new THREE.BoxGeometry(0.09, boomLen, 0.09).translate(0, boomLen / 2, 0), C.wood, mx, y + mastH - 0.35, mz, 'roof');
  boom.rotation.set(boomAng, 0, 0.35);
  boom.updateMatrix();
  const tip = new THREE.Vector3(0, boomLen, 0).applyMatrix4(boom.matrix);
  const ropeLen = tip.y - (y + 0.75);
  k.cyl(0.012, 0.012, ropeLen, 4, 0xd9c27a, tip.x, y + 0.75, tip.z, 'roof');
  k.mesh(new THREE.DodecahedronGeometry(0.16, 0), C.rock, tip.x, y + 0.62, tip.z, 'roof');
  k.mesh(new THREE.ConeGeometry(0.08, 0.3, 3).rotateZ(-Math.PI / 2), team, tip.x + 0.15, tip.y + 0.05, tip.z, 'roof');
  // Framför hallen: en färdig ballista, en stockhög, stenkulor och ett reservhjul.
  const bal = new THREE.Group();
  bal.userData.roof = true;
  bal.position.set(1.05, y - 0.05, 1.0);
  bal.rotation.y = -0.5;
  bal.scale.setScalar(1.3);
  for (const [geo, m] of siegeParts('scorpion')) {
    const mesh = new THREE.Mesh(geo, m === 'team' ? mat(team) : m);
    mesh.castShadow = true;
    bal.add(mesh);
  }
  k.g.add(bal);
  for (const [lx, ly, lz] of [[-1.15, 0, 1.0], [-1.15, 0, 1.2], [-1.15, 0, 1.4], [-1.15, 0.16, 1.1], [-1.15, 0.16, 1.3]]) {
    k.log(0.9, 0.08, C.trunk, lx, y + ly - 0.04, lz, 'roof');
  }
  for (const [sx, sz, sy] of [[-0.15, 1.2, 0], [0.07, 1.25, 0], [-0.05, 1.42, 0], [-0.04, 1.28, 0.13]]) {
    k.mesh(new THREE.DodecahedronGeometry(0.1, 0), C.rock, sx, y + 0.06 + sy, sz, 'roof');
  }
  // Reservhjul lutat mot stockhögen: fälg och ekrar.
  const wheel = new THREE.Group();
  wheel.userData.roof = true;
  wheel.position.set(-0.6, y + 0.27, 1.15);
  wheel.rotation.set(0, Math.PI / 2, -0.25);
  const wk = new Kit(wheel);
  wk.mesh(new THREE.TorusGeometry(0.26, 0.04, 4, 12), C.woodDark, 0, 0, 0);
  for (let i = 0; i < 3; i++) wk.mesh(new THREE.BoxGeometry(0.04, 0.5, 0.03), C.wood, 0, 0, 0).rotation.z = (i * Math.PI) / 3;
  wk.mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.08, 8).rotateX(Math.PI / 2), C.metal, 0, 0, 0);
  k.g.add(wheel);
}

/**
 * Smedja – ska inte se ut som ett stort hus: en låg ässja i mörk sten med en kraftig, hög skorsten
 * och en glödande eldstad mot kameran, plus ett öppet verkstadsskjul (stolpar och snedtak i lagfärg)
 * med städ, slipsten och kylkar. Framför: ett vapenställ med svärd, spjut och sköld, och en kolhög.
 */
function buildBlacksmith(base: Kit, team: number): void {
  // Allt lite framåt på tomten, så att framkanten inte blir tom.
  const k = new Kit(base.g);
  k.g.position.z = 0.2;
  const dark = 0x6f665c;
  const soot = 0x3a3330;
  const glow = 0xff8a3c;
  const slate = 0x5b5550;
  // Ässjan (bak till vänster): låg stenbyggnad med snedtak i skiffer.
  const fx = -0.55;
  const fz = -0.45;
  const fw = 1.25;
  const fd = 1.25;
  const fh = 0.85;
  k.box(fw, fh, fd, C.stone, fx, FOOT, fz, 'wall');
  k.leanTo(fw + 0.15, fd + 0.15, slate, fx, FOOT + fh + 0.35, FOOT + fh, fz);
  // Eldstaden: välvd öppning mot kameran med glöd och en blåsbälg bredvid.
  const front = fz + fd / 2;
  k.box(0.56, 0.5, 0.05, soot, fx + 0.1, FOOT + 0.05, front + 0.01, 'roof');
  k.box(0.42, 0.32, 0.06, glow, fx + 0.1, FOOT + 0.08, front + 0.02, 'roof');
  k.cyl(0.28, 0.28, 0.05, 10, soot, fx + 0.1, FOOT + 0.42, front + 0.01, 'roof').rotation.x = Math.PI / 2;
  k.box(0.24, 0.14, 0.3, 0x7a4e2c, fx - 0.4, FOOT + 0.12, front + 0.18, 'roof'); // blåsbälg
  // Skorstenen: bred fot, smalare topp, sotig krona med glöd – syns på långt håll.
  const cx = fx - 0.32;
  const cz = fz - 0.32;
  k.box(0.6, 1.35, 0.6, dark, cx, FOOT, cz, 'wall');
  k.box(0.44, 0.9, 0.44, dark, cx, FOOT + 1.35, cz, 'roof');
  k.box(0.54, 0.1, 0.54, soot, cx, FOOT + 2.25, cz, 'roof');
  k.box(0.26, 0.06, 0.26, glow, cx, FOOT + 2.33, cz, 'roof');
  // Verkstadsskjulet (bak till höger): stolpar och plankat snedtak med kant i lagfärg och en vimpel.
  const sx = 0.62;
  const sw = 1.1;
  const zBack = -1.05;
  const zFront = 0.0;
  for (const x of [sx - sw / 2 + 0.06, sx + sw / 2 - 0.06]) {
    k.box(0.09, 1.25, 0.09, C.woodDark, x, FOOT, zBack + 0.08);
    k.box(0.09, 1.0, 0.09, C.woodDark, x, FOOT, zFront - 0.06);
  }
  k.leanTo(sw + 0.2, zFront - zBack + 0.2, C.wood, sx, FOOT + 1.3, FOOT + 1.03, (zBack + zFront) / 2);
  k.box(sw + 0.2, 0.12, 0.05, team, sx, FOOT + 0.92, zFront + 0.1, 'roof');
  k.box(0.05, 0.75, 0.05, C.woodDark, sx + sw / 2, FOOT + 1.2, zBack + 0.1, 'roof');
  k.box(0.32, 0.2, 0.03, team, sx + sw / 2 - 0.17, FOOT + 1.7, zBack + 0.1, 'roof');
  // Slipsten (stående hjul) i en ram under skjulet.
  k.box(0.05, 0.3, 0.05, C.woodDark, sx + 0.08, FOOT, -0.3);
  k.box(0.05, 0.3, 0.05, C.woodDark, sx + 0.32, FOOT, -0.3);
  k.cyl(0.2, 0.2, 0.08, 12, 0xb9b2a6, sx + 0.2, FOOT + 0.12, -0.3).rotation.z = Math.PI / 2;
  // Framför skjulet: städ på en stubbe (med horn) och kylkar med vatten.
  k.cyl(0.13, 0.15, 0.22, 7, C.woodDark, sx - 0.12, FOOT, 0.5);
  k.box(0.34, 0.1, 0.16, C.metal, sx - 0.12, FOOT + 0.22, 0.5);
  k.cone(0.06, 0.16, 6, C.metal, sx + 0.12, FOOT + 0.25, 0.5).rotation.z = -Math.PI / 2;
  k.cyl(0.16, 0.14, 0.26, 8, C.woodDark, sx + 0.38, FOOT, 0.72);
  k.cyl(0.14, 0.14, 0.02, 8, 0x5c7f95, sx + 0.38, FOOT + 0.25, 0.72);
  // Vapenställ framför ässjan: två stolpar, en slå, lutande svärd och spjut, och en sköld i lagfärg.
  const rz = front + 0.55;
  k.box(0.06, 0.5, 0.06, C.woodDark, fx - 0.4, FOOT, rz);
  k.box(0.06, 0.5, 0.06, C.woodDark, fx + 0.4, FOOT, rz);
  k.box(0.86, 0.05, 0.06, C.woodDark, fx, FOOT + 0.42, rz);
  [-0.25, -0.05, 0.15].forEach((x, i) => {
    const blade = k.box(0.05, i === 2 ? 0.7 : 0.5, 0.02, C.metal, fx + x, FOOT + 0.02, rz - 0.05);
    blade.rotation.x = -0.18;
  });
  k.cyl(0.16, 0.16, 0.04, 10, team, fx + 0.3, FOOT + 0.1, rz - 0.06).rotation.x = Math.PI / 2 - 0.2;
  // Kolhög bakom ässjan.
  k.cone(0.22, 0.18, 7, soot, fx + 0.45, FOOT, fz - 0.55);
}

/**
 * Kloster: långhus (nocken längs z) med absid bakåt, klocktorn i ena hörnet, port och ett runt
 * fönster i gaveln mot kameran. Tak i lagfärg. Stenväggar kommer från borgtidens stil.
 */
function buildMonastery(k: Kit, team: number): void {
  const wallH = 1.0;
  const nave = { w: 1.3, d: 2.0 };
  k.box(nave.w, wallH, nave.d, C.plaster, 0.15, FOOT, 0.1, 'wall');
  k.gable(nave.w + 0.2, nave.d + 0.15, 0.7, team, 0.15, FOOT + wallH, 0.1);
  // Gaveln mot kameran (+z): port och runt fönster.
  k.box(0.36, 0.55, 0.04, C.door, 0.15, FOOT, 0.1 + nave.d / 2 + 0.01, 'roof');
  const rose = k.cyl(0.16, 0.16, 0.04, 10, C.window, 0.15, FOOT + wallH + 0.04, 0.1 + nave.d / 2 + 0.09, 'roof');
  rose.rotation.x = Math.PI / 2;
  // Absid bakåt.
  k.cyl(0.55, 0.55, wallH * 0.85, 10, C.plaster, 0.15, FOOT, 0.1 - nave.d / 2, 'wall');
  k.cone(0.66, 0.5, 10, team, 0.15, FOOT + wallH * 0.85, 0.1 - nave.d / 2, 'roof');
  // Klocktorn framme till vänster med en ljudlucka och spetsigt tak.
  const tx = -0.78;
  const tz = 0.55;
  k.box(0.6, 1.9, 0.6, C.plaster, tx, FOOT, tz, 'wall');
  k.box(0.3, 0.32, 0.04, 0x3a3330, tx, FOOT + 1.45, tz + 0.31, 'roof');
  k.cone(0.5, 0.75, 4, team, tx, FOOT + 1.9, tz, 'roof').rotation.y = Math.PI / 4;
  k.box(0.05, 0.3, 0.05, C.gold, tx, FOOT + 2.6, tz, 'roof');
  // Liten trädgård med bänk framför (rekvisita som kommer mot slutet).
  k.box(0.5, 0.08, 0.16, C.woodDark, 0.95, FOOT, 1.05, 'roof');
}

function footprintHeight(world: World, tx: number, tz: number, s: number): number {
  let h = 0;
  for (const [x, z] of [[tx, tz], [tx + s, tz], [tx, tz + s], [tx + s, tz + s], [tx + s / 2, tz + s / 2]]) {
    h = Math.max(h, heightAt(world.map, x, z));
  }
  return h;
}

function easeOut(t: number): number {
  return 1 - (1 - t) * (1 - t);
}

/** Fyrkantig ram på marken runt en markerad byggnad (en ring med fyra hörn, vriden 45°). */
function createBuildingSelection(size: number): THREE.Mesh {
  const half = size / 2 + 0.12;
  const w = 0.1;
  const geo = new THREE.RingGeometry(half * Math.SQRT2, (half + w) * Math.SQRT2, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, MAT.ring);
  m.position.y = 0.04;
  m.renderOrder = 2;
  return m;
}

