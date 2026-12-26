// Krigsdimmans minne: vad en spelare vet om kartan just nu. Det spelaren ser är färskt, allt annat är som det såg ut
// när det senast syntes (som i AoE2). Allt som ritas eller går att trycka på ska läsas härifrån, aldrig direkt ur
// world.buildings, annars syns saker genom dimman. Fyndigheterna har sitt eget minne (world.seenNodeAmount).

import { solidPart, structureLevel, type Age, type TechId } from './defs';
import { covers, tilesOf, type Footprint } from './gates';
import type { Building, Unit, World } from './world';

const NO_TECHS: ReadonlySet<TechId> = new Set<TechId>();

/** En byggnad (eller ett stadshus, negativt id) som spelaren känner till. */
export interface KnownStructure extends Building {
  done: boolean;
  /** Ägarens epok när den syntes (styr utseendet). */
  age: Age;
  /** Uppgraderat utseende när den syntes (tornets nivå, befäst mur, skyttegångar). */
  level: number;
  /** Reliker i klostret när det syntes. */
  relics: number;
  hp: number;
  maxHp: number;
  /** false = står i dimman, så som den såg ut senast. Den kan vara riven eller färdigbyggd sedan dess. */
  inSight: boolean;
}

/** En relik på marken, där spelaren senast såg den. */
export interface KnownRelic {
  id: number;
  x: number;
  z: number;
}

/** Vilda djur som ligger kvar på kartan i utforskad dimma (får göms, som i AoE2). */
const lingers = (u: Unit): boolean => u.kind === 'boar' || u.kind === 'deer';

export class Memory {
  private readonly seenStructures = new Map<number, KnownStructure>();
  private readonly seenAnimals = new Map<number, Unit>();
  private readonly seenRelics = new Map<number, KnownRelic>();
  /** Listorna räknas om högst en gång per ändring i världen. */
  private structureList: { at: number; list: KnownStructure[] } | null = null;
  private unitList: { at: number; list: Unit[] } | null = null;

  constructor(private readonly world: World, private readonly owner: number) {}

  // ---------- Minnas ----------

  /**
   * Skriver över minnet med allt som syns just nu, och glömmer det som visade sig vara borta.
   * all = allt på kartan, vid matchens början (inställningen Avslöja karta: utforskad).
   */
  remember(all = false): void {
    const w = this.world;
    const fresh = new Set<number>();
    for (const b of this.actual()) {
      if (b.owner === this.owner || !(all || this.seesAny(b))) continue;
      if (!this.seenStructures.has(b.id)) this.forgetUnder(b);
      this.noteStructure(b);
      fresh.add(b.id);
    }
    for (const [id, m] of this.seenStructures) {
      if (fresh.has(id)) continue;
      // Platsen syns men byggnaden är borta, eller så är den vår nu.
      if (this.seesAny(m) || w.buildingById(id)?.owner === this.owner) this.seenStructures.delete(id);
    }

    fresh.clear();
    for (const u of w.units) {
      if (!lingers(u) || u.owner === this.owner || !(all || w.visibleTo(this.owner, u.x, u.z))) continue;
      this.seenAnimals.set(u.id, { ...u, px: u.x, pz: u.z, path: [], queue: [], order: { type: 'idle' }, fleeFrom: null, remembered: true });
      fresh.add(u.id);
    }
    for (const [id, m] of this.seenAnimals) if (!fresh.has(id) && w.visibleTo(this.owner, m.x, m.z)) this.seenAnimals.delete(id);

    fresh.clear();
    for (const r of w.relics) {
      if (r.carrier !== null || r.monastery !== null || !(all || w.visibleTo(this.owner, r.x, r.z))) continue;
      this.noteRelic(r);
      fresh.add(r.id);
    }
    for (const [id, m] of this.seenRelics) if (!fresh.has(id) && w.visibleTo(this.owner, m.x, m.z)) this.seenRelics.delete(id);
  }

  /** Byggnaden syns (eller spelaren vet om den ändå, t.ex. när den nyss omvändes). */
  noteStructure(b: Building): void {
    this.seenStructures.set(b.id, this.describe(b, false));
  }

  noteRelic(r: KnownRelic): void {
    this.seenRelics.set(r.id, { id: r.id, x: r.x, z: r.z });
  }

  // ---------- Det spelaren vet ----------

  /** Alla byggnader och stadshus spelaren känner till: de egna och de som syns som de är, resten ur minnet. */
  structures(): readonly KnownStructure[] {
    const at = this.world.revision;
    if (this.structureList?.at === at) return this.structureList.list;
    const list: KnownStructure[] = [];
    const listed = new Set<number>();
    for (const b of this.actual()) {
      if (b.owner !== this.owner && !this.seesAny(b)) continue;
      list.push(this.describe(b, true));
      listed.add(b.id);
    }
    for (const m of this.seenStructures.values()) {
      if (listed.has(m.id) || this.seesAny(m)) continue;
      if (tilesOf(m).some((t) => this.world.isExplored(this.owner, t.x, t.z))) list.push(m);
    }
    this.structureList = { at, list };
    return list;
  }

  structure(id: number): KnownStructure | undefined {
    return this.structures().find((b) => b.id === id);
  }

  /** Känd byggnad (inte stadshus) på rutan. */
  buildingAt(tx: number, tz: number): KnownStructure | undefined {
    return this.structures().find((b) => b.id >= 0 && covers(b, tx, tz));
  }

  /** Känt stadshus vars hus (inte gården) står på rutan. */
  townCenterAt(tx: number, tz: number): KnownStructure | undefined {
    return this.structures().find((b) => b.id < 0 && covers(solidPart(b), tx, tz));
  }

  /**
   * Alla enheter, där vilda djur i dimman är utbytta mot minnet av dem (Unit.remembered). Vilka av de andra som syns
   * avgör world.canSeeUnit, som förut.
   */
  units(): readonly Unit[] {
    const w = this.world;
    if (this.unitList?.at === w.revision) return this.unitList.list;
    const list = w.units.filter((u) => !lingers(u) || w.canSeeUnit(this.owner, u));
    const live = new Set(list.map((u) => u.id));
    for (const m of this.seenAnimals.values()) if (!live.has(m.id) && !w.visibleTo(this.owner, m.x, m.z)) list.push(m);
    this.unitList = { at: w.revision, list };
    return list;
  }

  /** Enheten så som spelaren känner till den. */
  unit(id: number): Unit | undefined {
    return this.lostAnimal(id) ?? this.units().find((u) => u.id === id);
  }

  /** Minnet av ett vilt djur som inte syns just nu (och som kan ha flyttat sig eller ätits upp). */
  lostAnimal(id: number): Unit | undefined {
    const m = this.seenAnimals.get(id);
    if (!m) return undefined;
    const u = this.world.unitById(id);
    if (u && this.world.canSeeUnit(this.owner, u)) return undefined;
    return this.world.visibleTo(this.owner, m.x, m.z) ? undefined : m;
  }

  /** Reliker på marken som spelaren har hittat. */
  relics(): KnownRelic[] {
    const w = this.world;
    const out: KnownRelic[] = [];
    for (const r of w.relics) {
      if (r.carrier === null && r.monastery === null && w.visibleTo(this.owner, r.x, r.z)) {
        out.push({ id: r.id, x: r.x, z: r.z });
        continue;
      }
      const m = this.seenRelics.get(r.id);
      if (m && !w.visibleTo(this.owner, m.x, m.z) && w.isExplored(this.owner, Math.floor(m.x), Math.floor(m.z))) out.push(m);
    }
    return out;
  }

  // ---------- Hjälpare ----------

  /** Allt som faktiskt står på kartan, stadshusen som färdiga byggnader med negativt id. */
  private *actual(): Generator<Building> {
    const { objects } = this.world.map;
    for (let i = 0; i < objects.length; i++) {
      const o = objects[i];
      if (o.kind === 'townCenter') yield { id: -(i + 1), kind: 'townCenter', owner: o.owner, tx: o.tx, tz: o.tz, size: o.size, progress: 1 };
    }
    yield* this.world.buildings;
  }

  private describe(b: Building, inSight: boolean): KnownStructure {
    const w = this.world;
    const { hp, max } = w.hpOf(b);
    let relics = 0;
    if (b.kind === 'monastery') for (const r of w.relics) if (r.monastery === b.id) relics++;
    return { ...b, done: b.progress >= 1, age: w.age[b.owner] ?? 'dark', level: structureLevel(b.kind, w.techs[b.owner] ?? NO_TECHS), relics, hp, maxHp: max, inSight };
  }

  private seesAny(r: Footprint): boolean {
    return tilesOf(r).some((t) => this.world.isVisible(this.owner, t.x, t.z));
  }

  /** Något nytt står där: det vi mindes på samma plats finns inte längre. */
  private forgetUnder(r: Footprint): void {
    const tiles = tilesOf(r);
    for (const [id, m] of this.seenStructures) if (tiles.some((t) => covers(m, t.x, t.z))) this.seenStructures.delete(id);
  }
}
