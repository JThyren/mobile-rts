// Regissören: tittar på världen varje bildruta och spelar det som händer. Simuleringen vet inget om ljud –
// allt läses ut ur det som ändå finns där (senaste slaget, senaste hugget, nya projektiler, händelser).
//
// Slumpen här får vara Math.random: den påverkar bara vad som hörs, aldrig matchen.

import { midX, midZ, nearGate } from '../sim/gates';
import * as THREE from 'three';
import { settings, camViewWidth } from '../settings';
import { BUILDING_TYPES, UNIT_TYPES, isAnimal, type UnitKind } from '../sim/defs';
import { TICK_SECONDS, type Building, type Projectile, type Unit, type World } from '../sim/world';
import { audio, sfx } from './engine';
import { takeCue } from './cues';
import { buildingSound, readySound, wallHit } from './names';

const PLAYER = 0;

interface UnitTrack {
  kind: UnitKind;
  owner: number;
  x: number;
  z: number;
  heard: boolean;
  carcass: boolean;
  inside: boolean;
  attackAt: number;
  /** Slaget som är på väg: när det landar och på vem. */
  strike: { at: number; target: number } | null;
  workAt: number;
  hitAt: number;
  /** Blidans uppställning senast (0–1). */
  rig: number;
  /** Byggarens hammarslag (klockan i animationen). */
  beat: number;
  /** Sträcka sedan senaste steget. */
  walked: number;
  seen: number;
}

interface ShotTrack {
  shooter: Projectile['shooter'];
  target: number;
  x: number;
  z: number;
  mode?: Projectile['mode'];
  seen: number;
}

interface BuildingTrack {
  kind: Building['kind'];
  owner: number;
  x: number;
  z: number;
  done: boolean;
  open: boolean;
  seen: number;
}

const wearsMetal = (kind: UnitKind): boolean => ['swordsman', 'longswordsman', 'twoHandedSwordsman', 'champion', 'knight', 'lightCavalry'].includes(kind);
const chance = (p: number): boolean => Math.random() < p;
const between = (a: number, b: number): number => a + Math.random() * (b - a);

export class Director {
  private world!: World;
  private units = new Map<number, UnitTrack>();
  private shots = new Map<number, ShotTrack>();
  private buildings = new Map<number, BuildingTrack>();
  private lastImpact = -1;
  private frameNo = 0;
  /** Första bildrutan i en ny värld: allt som redan finns där är inte nytt. */
  private fresh = true;
  private newMatch = false;
  private nextBird = 3;
  private nextCuckoo = 45;
  private nextLeaves = 6;
  private nextAnimal = 5;
  /** Hur mycket strid som hörts nyss (fåglarna tystnar). */
  private heat = 0;
  /** Hur många verktygsslag som hörts den senaste sekunden (klingar av), och när det räknades. */
  private busy = 0;
  private busyAt = 0;
  /** Vyn i rutor: halva bredden och halva djupet på marken. */
  private halfW = 13;
  private halfD = 8;

  constructor(
    private readonly target: THREE.Vector3,
    private readonly sees: (x: number, z: number) => boolean,
  ) {}

  /** Ny karta eller ny match: glöm allt, så att inget låter bara för att världen byttes. */
  setWorld(world: World): void {
    this.world = world;
    this.units.clear();
    this.shots.clear();
    this.buildings.clear();
    this.fresh = true;
    this.newMatch = world.mode === 'match' && world.time < 1;
    this.heat = 0;
    this.busy = this.busyAt = 0;
    takeCue(); // ordrar som spelet självt gav när matchen skapades hörs inte
  }

  /** Körs varje bildruta, innan händelselistan töms. alpha = hur långt mellan två tickar bilden är. */
  frame(dt: number, alpha: number, paused: boolean): void {
    audio.hush(paused);
    const c = takeCue();
    if (c) sfx(c);
    this.halfW = camViewWidth() / 2;
    this.halfD = (this.halfW * window.innerHeight) / window.innerWidth / Math.sin(THREE.MathUtils.degToRad(settings.camPitch));
    this.frameNo++;
    this.heat = Math.max(0, this.heat - dt * 0.4);
    const clock = this.world.time - (1 - alpha) * TICK_SECONDS;
    this.watchBuildings();
    this.watchUnits(clock);
    this.watchShots();
    this.watchEvents();
    if (!paused) this.ambience(dt);
    this.fresh = false;
    if (this.newMatch && audio.has('start')) {
      this.newMatch = false;
      if (this.world.time < 20) sfx('start');
    }
  }

  // ---------- Avstånd ----------

  /** Hur starkt något hörs därifrån: fullt mitt i bild, svagare mot kanten, borta en bit utanför. */
  private loud(x: number, z: number): number {
    const dx = Math.abs(x - this.target.x);
    const dz = Math.abs(z - this.target.z);
    const out = Math.hypot(Math.max(0, dx - this.halfW), Math.max(0, dz - this.halfD));
    const reach = settings.soundReach;
    if (out > reach) return 0;
    const edge = Math.min(1, Math.hypot(dx / this.halfW, dz / this.halfD));
    const near = 1 - 0.35 * edge * edge;
    // Utzoomat är man längre ifrån allt.
    const zoom = Math.min(1.15, Math.max(0.6, Math.sqrt(13 / this.halfW)));
    return near * zoom * (out > 0 ? (1 - out / reach) ** 1.5 : 1);
  }

  private at(name: string, x: number, z: number, gain = 1, rate = 1, delay = 0): boolean {
    const l = this.loud(x, z) * gain;
    if (l < 0.02) return false;
    return sfx(name, { gain: l, pan: Math.max(-0.75, Math.min(0.75, ((x - this.target.x) / this.halfW) * 0.65)), rate, delay });
  }

  /**
   * Ett slag med ett verktyg. Ju fler som arbetar i bild, desto svagare hörs varje slag, så att tio byggare
   * låter som ett arbetslag och inte tio gånger starkare än en (⚙ Ljud → Många arbetar).
   */
  private tool(name: string, x: number, z: number, clock: number): void {
    const l = this.loud(x, z);
    const busy = this.busy * Math.exp(-Math.max(0, clock - this.busyAt));
    const gain = 1 / Math.sqrt(1 + (settings.soundCrowd / 100) * busy);
    this.busy = busy + l * l;
    this.busyAt = clock;
    this.at(name, x, z, gain);
  }

  // ---------- Enheter ----------

  private watchUnits(clock: number): void {
    const w = this.world;
    for (const u of w.units) {
      let t = this.units.get(u.id);
      const heard = u.owner === PLAYER || this.sees(u.x, u.z);
      if (!t) {
        t = {
          kind: u.kind, owner: u.owner, x: u.x, z: u.z, heard, carcass: u.carcass, inside: u.garrisonedIn !== null,
          attackAt: u.lastAttackAt, strike: null, workAt: u.lastWorkAt, hitAt: u.lastHitAt, rig: u.deploy, beat: 0, walked: Math.random(), seen: 0,
        };
        this.units.set(u.id, t);
        // Nytränad: kommer ut ur byggnaden (den som syns, alltså de egna).
        if (!this.fresh && u.owner === PLAYER && !isAnimal(u.kind) && !t.inside) this.at(UNIT_TYPES[u.kind].class === 'cavalry' ? 'rideOut' : readySound(u.kind), u.x, u.z, 0.8);
      }
      t.seen = this.frameNo;
      const moved = Math.hypot(u.x - t.x, u.z - t.z);
      // Farten från simuleringens senaste steg (bilden går oftare än simuleringen).
      const speed = Math.hypot(u.x - u.px, u.z - u.pz) / TICK_SECONDS;
      t.x = u.x;
      t.z = u.z;
      t.heard = heard;
      t.kind = u.kind;
      if (t.inside !== (u.garrisonedIn !== null)) {
        t.inside = u.garrisonedIn !== null;
        if (heard) this.at('door', u.x, u.z);
      }
      if (u.carcass !== t.carcass) {
        t.carcass = u.carcass;
        if (heard && u.carcass) this.fall(u.kind, u.x, u.z);
      }
      // Utanför hörhåll räcker det att hålla koll på vad som hänt.
      const audible = heard && !u.carcass && !t.inside && this.loud(u.x, u.z) > 0.02;
      this.watchStrike(u, t, audible);
      this.watchWork(u, t, clock, audible);
      if (audible && moved > 0.0005) this.watchSteps(u, t, moved, speed);
      if (u.deploy !== t.rig) {
        // Blidan ställs upp eller packas ihop: ett ljud när det börjar och ett halvvägs.
        if (audible && (t.rig === 0 || t.rig === 1 || t.rig < 0.5 !== u.deploy < 0.5)) this.at('rigUp', u.x, u.z);
        t.rig = u.deploy;
      }
      if (audible && w.time - u.healedAt < TICK_SECONDS * 1.5) this.at('heal', u.x, u.z);
      t.hitAt = u.lastHitAt;
    }
    for (const [id, t] of this.units) {
      if (t.seen === this.frameNo) continue;
      this.units.delete(id);
      // Djur blir kadaver och äts upp, resten som försvinner har fallit.
      if (t.heard && !t.carcass && !t.inside) this.fall(t.kind, t.x, t.z);
    }
  }

  private fall(kind: UnitKind, x: number, z: number): void {
    switch (UNIT_TYPES[kind].class) {
      case 'villager': this.at('deathVillager', x, z); break;
      case 'cavalry': this.at('horseDeath', x, z); break;
      case 'siege': case 'dummy': this.at('breakWood', x, z); break;
      case 'animal': this.at(kind === 'sheep' ? 'sheepDeath' : kind === 'boar' ? 'boarDeath' : 'deerDeath', x, z); break;
      default: this.at('deathMan', x, z);
    }
  }

  /** Närstrid: vapnet viner när slaget börjar och träffar när skadan landar. Skytte hörs på projektilen. */
  private watchStrike(u: Unit, t: UnitTrack, audible: boolean): void {
    const w = this.world;
    if (u.lastAttackAt !== t.attackAt) {
      t.attackAt = u.lastAttackAt;
      if (UNIT_TYPES[u.kind].projectileSpeed === undefined && u.swing) {
        t.strike = { at: u.swing.at, target: u.swing.targetId };
        if (audible) {
          if (u.kind === 'boar') this.at('boarAngry', u.x, u.z);
          else if (UNIT_TYPES[u.kind].class !== 'siege') this.at('swing', u.x, u.z, 1, 1, Math.max(0, u.swing.at - w.time - 0.2));
        }
      }
    }
    if (t.strike && w.time >= t.strike.at) {
      if (audible) {
        this.heat = Math.min(4, this.heat + 0.25);
        const wall = u.order.type === 'raze' ? w.producerById(t.strike.target) : undefined;
        if (UNIT_TYPES[u.kind].onlyStructures) this.at('ram', u.x, u.z);
        this.at(wall ? wallHit(wall.kind) : this.hitSound(u.kind, w.unitById(t.strike.target)?.kind ?? this.units.get(t.strike.target)?.kind), u.x, u.z);
      }
      t.strike = null;
    }
  }

  private hitSound(by: UnitKind, on: UnitKind | undefined): string {
    if (on) {
      const c = UNIT_TYPES[on].class;
      if (c === 'dummy' || c === 'siege') return 'hitWood';
      if (c === 'animal') return by === 'villager' ? 'butcher' : 'hitFlesh';
    }
    if (by === 'villager' || by === 'boar') return 'hitBlunt';
    if (by === 'spearman' || by === 'pikeman' || by === 'halberdier') return on && wearsMetal(on) && chance(0.4) ? 'hitMetal' : 'hitSpear';
    // Svärd mot svärd och rustning klingar, mot tyg och skinn låter det dovt. Ibland tar skölden emot.
    if (on && wearsMetal(on)) return chance(0.75) ? 'hitMetal' : 'hitWood';
    return chance(0.8) ? 'hitFlesh' : 'hitWood';
  }

  private watchWork(u: Unit, t: UnitTrack, clock: number, audible: boolean): void {
    if (u.kind !== 'villager') return;
    const w = this.world;
    const o = u.order;
    if ((o.type === 'build' || o.type === 'mend') && u.isBuilding) {
      // Samma klocka som hammaren i animationen (render/figures/human.ts), så att slaget hörs när det syns.
      const beat = ((clock + ((u.id * 0.618034) % 1) * 9) / 0.75) % 1;
      if (beat < t.beat && audible && w.time - u.lastWorkAt > 1.4) this.tool('hammer', u.x, u.z, clock);
      t.beat = beat;
      return;
    }
    if (u.lastWorkAt === t.workAt) return;
    t.workAt = u.lastWorkAt;
    if (!audible) return;
    if (o.type === 'farm') this.tool('hoe', u.x, u.z, clock);
    else if (o.type === 'hunt') this.tool('butcher', u.x, u.z, clock);
    else if (o.type === 'gather') {
      const n = w.nodes[o.nodeId];
      if (!n) return;
      this.tool(n.kind === 'tree' ? (n.felled ? 'chopLog' : 'chop') : n.kind === 'berries' ? 'forage' : n.resource === 'gold' ? 'mineGold' : 'mineStone', u.x, u.z, clock);
    }
  }

  /** Fötter, hovar och hjul: ett ljud per steglängd, i samma takt som benen rör sig. */
  private watchSteps(u: Unit, t: UnitTrack, moved: number, speed: number): void {
    const c = UNIT_TYPES[u.kind].class;
    let stride: number;
    let name: string;
    if (c === 'cavalry') {
      // Samma gångarter som i bilden (render/figures/quadruped.ts): galopp i full fart, annars trav eller skritt.
      const fast = speed > 3.2;
      name = fast ? 'gallop' : 'hoof';
      stride = fast ? 1.35 + 0.33 * speed : speed > 1.7 ? (1.5 + 0.3 * speed) / 2 : 1.45 / 2;
    } else if (c === 'siege') {
      name = 'wheels';
      stride = 1.5;
    } else if (u.kind === 'deer' || u.kind === 'boar') {
      if (speed < 1.2) return;
      name = 'hoof';
      stride = 1.8;
    } else if (c === 'animal' || c === 'dummy') return;
    else {
      name = c === 'infantry' ? 'march' : 'step';
      stride = (1.2 + 0.33 * speed) / 2;
    }
    t.walked += moved;
    if (t.walked < stride) return;
    t.walked %= stride;
    this.at(name, u.x, u.z, 1, c === 'animal' ? 1.25 : 1);
  }

  // ---------- Skott ----------

  private watchShots(): void {
    const w = this.world;
    /** Skott från samma byggnad i samma ögonblick är ett pilregn, inte tio pilar. */
    const salvos = new Map<string, { n: number; x: number; z: number }>();
    for (const p of w.projectiles) {
      let s = this.shots.get(p.id);
      if (!s) {
        s = { shooter: p.shooter, target: p.targetId, x: p.x, z: p.z, mode: p.mode, seen: 0 };
        this.shots.set(p.id, s);
        if (!this.fresh && (p.owner === PLAYER || this.sees(p.fromX, p.fromZ))) {
          this.heat = Math.min(4, this.heat + 0.15);
          if (p.shooter === 'cannon') this.at('cannon', p.fromX, p.fromZ);
          else if (p.shooterId < 0) {
            const key = `${p.fromX},${p.fromZ}`;
            const v = salvos.get(key);
            if (v) v.n++;
            else salvos.set(key, { n: 1, x: p.fromX, z: p.fromZ });
          } else this.at(this.shotSound(p.shooter), p.fromX, p.fromZ);
        }
      }
      s.x = p.x;
      s.z = p.z;
      s.seen = this.frameNo;
    }
    for (const v of salvos.values()) this.at(v.n > 2 ? 'volley' : 'bow', v.x, v.z);
    for (const [id, s] of this.shots) {
      if (s.seen === this.frameNo) continue;
      this.shots.delete(id);
      // Stenen har ett eget nedslag och bulten träffar på vägen: här är det pilar och spjut som nått fram.
      if (s.mode === 'ground' || s.mode === 'bolt' || !this.sees(s.x, s.z)) continue;
      const on = w.unitById(s.target)?.kind ?? this.units.get(s.target)?.kind;
      this.at(on && (wearsMetal(on) || UNIT_TYPES[on].class === 'siege') && chance(0.6) ? 'arrowMetal' : 'arrowHit', s.x, s.z);
    }
    // Ballistans bult: ett ljud för var och en den går igenom.
    const bolts = w.projectiles.filter((p) => p.mode === 'bolt');
    if (bolts.length) {
      for (const u of w.units) {
        if (w.time - u.lastHitAt > TICK_SECONDS * 1.5 || !this.sees(u.x, u.z)) continue;
        if (bolts.some((p) => p.owner !== u.owner && Math.hypot(p.x - u.x, p.z - u.z) < 1)) this.at('arrowHit', u.x, u.z, 1.2, 0.85);
      }
    }
    for (const im of w.impacts) {
      if (im.time <= this.lastImpact) continue;
      if (!this.fresh && this.sees(im.x, im.z)) this.at('stoneImpact', im.x, im.z);
    }
    this.lastImpact = w.impacts.reduce((m, i) => Math.max(m, i.time), this.fresh ? -1 : this.lastImpact);
  }

  private shotSound(kind: Projectile['shooter']): string {
    switch (kind) {
      case 'crossbowman': return 'crossbow';
      case 'scorpion': return 'ballista';
      case 'mangonel': return 'catapult';
      case 'trebuchet': return 'trebuchet';
      case 'skirmisher': case 'eliteSkirmisher': case 'villager': return 'javelin';
      default: return 'bow';
    }
  }

  // ---------- Byggnader ----------

  private watchBuildings(): void {
    const w = this.world;
    for (const b of w.buildings) {
      const x = midX(b);
      const z = midZ(b);
      const def = BUILDING_TYPES[b.kind];
      let t = this.buildings.get(b.id);
      if (!t) {
        t = { kind: b.kind, owner: b.owner, x, z, done: b.progress >= 1, open: false, seen: 0 };
        this.buildings.set(b.id, t);
      }
      t.seen = this.frameNo;
      const heard = b.owner === PLAYER || this.sees(x, z);
      if (!t.done && b.progress >= 1) {
        t.done = true;
        // Stadshuset har en egen fanfar. En lång mur ska inte låta som tjugo färdiga hus.
        if (heard && b.kind !== 'townCenter') this.at(def.wall || def.gate ? buildingSound(b.kind) : b.kind === 'farm' ? 'reseed' : 'built', x, z);
      }
      if (def.gate && t.done) {
        const open = !b.locked && w.units.some((u) => u.owner === b.owner && u.garrisonedIn === null && !u.carcass && u.hp > 0 && nearGate(b, u));
        if (open !== t.open) {
          t.open = open;
          if (heard && !this.fresh) this.at(open ? 'gateOpen' : 'gateClose', x, z);
        }
      }
    }
    for (const [id, t] of this.buildings) {
      if (t.seen === this.frameNo) continue;
      this.buildings.delete(id);
      if (!t.done || !(t.owner === PLAYER || this.sees(t.x, t.z))) continue;
      const def = BUILDING_TYPES[t.kind];
      // En åker som tagit slut har redan sagt till (farmExpired).
      if (t.kind === 'farm') continue;
      this.at(t.kind === 'palisade' || t.kind === 'palisadeGate' ? 'breakWood' : 'collapse', t.x, t.z, def.size > 1 ? 1 : 0.6, def.size > 1 ? 1 : 1.25);
    }
  }

  // ---------- Händelser ----------

  private watchEvents(): void {
    const w = this.world;
    for (const e of w.events) {
      switch (e.type) {
        case 'dropoff':
          if (e.owner === PLAYER || this.sees(e.x, e.z)) this.at({ wood: 'dropWood', food: 'dropFood', gold: 'dropGold', stone: 'dropStone' }[e.kind], e.x, e.z);
          break;
        case 'felled':
          if (e.owner === PLAYER || this.sees(e.x, e.z)) this.at('treeFall', e.x, e.z);
          break;
        case 'farmReseeded':
          if (e.owner === PLAYER) this.at('reseed', e.x, e.z);
          break;
        case 'farmExpired': case 'autoRallyMiss':
          if (e.owner === PLAYER) sfx('warning');
          break;
        case 'herdFound':
          if (e.owner === PLAYER) this.at('sheep', e.x, e.z, 1.6);
          break;
        // Allt under här gäller matchen. I stridslabbet är det ju meningen att man blir anfallen.
        case 'underAttack':
          if (e.owner === PLAYER && w.mode !== 'battle') sfx('attacked');
          break;
        case 'ageUp': sfx(e.owner === PLAYER ? 'ageUp' : 'enemyAge'); break;
        case 'researched': if (e.owner === PLAYER) sfx('researched'); break;
        case 'townCenterBuilt': if (e.owner === PLAYER) sfx('townCenterBuilt'); break;
        case 'relicPicked': if (e.owner === PLAYER) sfx('relic'); break;
        case 'relicStored': if (e.owner === PLAYER) sfx('relicStored'); break;
        case 'chant':
          if (e.owner === PLAYER || e.target === PLAYER || this.sees(e.x, e.z)) this.at('chant', e.x, e.z);
          break;
        case 'blast':
          if (e.owner === PLAYER || this.sees(e.x, e.z)) this.at('blast', e.x, e.z);
          break;
        case 'razed':
          // Andra byggnader hörs när de försvinner ur listan (watchBuildings). Stadshuset är ett objekt på kartan.
          if (e.kind === 'townCenter' && (e.owner === PLAYER || this.sees(e.x, e.z))) this.at('collapse', e.x, e.z, 1.3, 0.85);
          break;
        case 'converted':
          if (e.owner === PLAYER) sfx('converted');
          else if (e.from === PLAYER) sfx('convertedAway');
          break;
        case 'repairStopped': if (e.owner === PLAYER) sfx('warning'); break;
        case 'relicDropped': if (e.owner === PLAYER) sfx('relicLost'); break;
      }
    }
  }

  // ---------- Omgivning ----------

  private ambience(dt: number): void {
    // Mer vind uppifrån. Strid gör att fåglarna tystnar en stund.
    audio.setWind(Math.min(1, 0.55 + this.halfW / 45));
    const calm = this.heat < 0.6;
    this.nextBird -= calm ? dt : 0;
    this.nextCuckoo -= calm ? dt : 0;
    this.nextLeaves -= dt;
    this.nextAnimal -= dt;
    if (this.nextBird <= 0) {
      const tree = this.someTree();
      this.nextBird = tree ? between(2.5, 8) : between(6, 14);
      if (tree) this.at('bird', tree.x, tree.z, between(0.5, 1));
      else sfx('bird', { gain: between(0.2, 0.4), pan: between(-0.8, 0.8) });
    }
    if (this.nextCuckoo <= 0) {
      this.nextCuckoo = between(70, 160);
      sfx('cuckoo', { pan: between(-0.8, 0.8) });
    }
    if (this.nextLeaves <= 0) {
      const tree = this.someTree();
      this.nextLeaves = between(5, 12);
      if (tree) this.at('leaves', tree.x, tree.z);
    }
    if (this.nextAnimal <= 0) {
      this.nextAnimal = between(3, 9);
      const herd = this.world.units.filter((u) => (u.kind === 'sheep' || u.kind === 'boar') && !u.carcass && u.order.type === 'idle' && this.sees(u.x, u.z) && this.loud(u.x, u.z) > 0.3);
      const a = herd[Math.floor(Math.random() * herd.length)];
      if (a) this.at(a.kind, a.x, a.z, between(0.5, 0.9));
    }
  }

  /** Ett träd i eller nära bild som man har utforskat (några försök räcker: finns det skog träffar det). */
  private someTree(): { x: number; z: number } | null {
    const { nodes } = this.world;
    for (let i = 0; i < 60; i++) {
      const n = nodes[Math.floor(Math.random() * nodes.length)];
      if (!n || n.kind !== 'tree' || n.felled || n.amount <= 0) continue;
      if (Math.abs(n.tx - this.target.x) < this.halfW + 2 && Math.abs(n.tz - this.target.z) < this.halfD + 2 && this.world.isExplored(PLAYER, n.tx, n.tz)) return { x: n.tx + 0.5, z: n.tz + 0.5 };
    }
    return null;
  }
}
