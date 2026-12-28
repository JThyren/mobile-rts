// Information om det man tittar på (ägarens önskan: spelet var för infofattigt).
//  - Värderaden under resursraden: hälsa, skada, rustning och räckvidd som grundvärde + uppgradering ("6+1"),
//    och hur många uppgraderingar som är klara. En rad för det egna, en i lagets färg för fienden man granskar.
//  - Infobladet: tryck på raden, eller håll på en knapp. Alla värden, bonusskada åt båda hållen, uppgraderingarna
//    med vad de gör, och hur en strid mellan det markerade och fienden går.
// Trycket hanteras med delegering, eftersom innehållet ritas om medan hälsan ändras.

import { settings } from '../settings';
import {
  AGE_UP_BUILDINGS, BUILDING_TYPES, CARRY_CAPACITY, CONVERT_ICON, GATHER_RATE, HEAL_RANGE, RELIC_ICON, RESEARCHES, RESOURCES, RESOURCE_KINDS, TECHS,
  TOWN_CENTER_GARRISON, TRAINS, UNIT_TYPES, buildingBonus, buildingSight, isAnimal, repairPrice, structureStats, unitStats,
  type BuildingKind, type Cost, type ProducerKind, type TechId, type UnitKind,
} from '../sim/defs';
import { ageName, bonusAgainst, duel, kindsOfClass, techEffects, techsFor } from '../sim/unitInfo';
import type { Unit, World } from '../sim/world';
import { PLAYER, type Controller, type InfoTopic } from '../game/controller';
import { CLASS_NAME, costText, effectLines, num, ruleLines, techTag, unitName } from './infoText';

const NO_TECHS: ReadonlySet<TechId> = new Set<TechId>();
/** Så ofta (ms) texterna räknas om. */
const REFRESH_MS = 150;
/** Så långt (px) fingret får glida för att räknas som ett tryck. */
const SLOP = 14;

/** Grundvärde + uppgradering: "6+1". Tillägget i grönt. */
const plus = (base: number, now: number, d = 1): string => {
  const up = now - base;
  return Math.abs(up) < 1e-9 ? num(base, d) : `${num(base, d)}<b class="up">${up > 0 ? '+' : '−'}${num(Math.abs(up), d)}</b>`;
};
/** Som plus, men med summan efter: "6+1 = 7". */
const plusSum = (base: number, now: number, d = 1): string =>
  Math.abs(now - base) < 1e-9 ? num(base, d) : `${plus(base, now, d)} = <b>${num(now, d)}</b>`;

const row = (label: string, value: string): string => `<div class="info-row"><span>${label}</span><span>${value}</span></div>`;
const section = (title: string, body: string): string => (body ? `<h4>${title}</h4>${body}` : '');

export class InfoPanel {
  private readonly bars: HTMLDivElement;
  private readonly sheet: HTMLDivElement;
  private barsHtml = '';
  private sheetHtml = '';
  private at = -1e9;
  /** Enhetstypen som visas när flera sorter är markerade. */
  private picked: UnitKind | null = null;
  /** Tidigare blad när man trycker sig vidare inne i bladet (‹). */
  private stack: InfoTopic[] = [];
  private shown: InfoTopic | null = null;

  constructor(private readonly host: HTMLElement, private readonly ctrl: Controller) {
    this.bars = document.createElement('div');
    this.bars.className = 'info-bars';
    this.sheet = document.createElement('div');
    this.sheet.className = 'info-sheet';
    this.sheet.hidden = true;
    host.append(this.bars, this.sheet);
    for (const el of [this.bars, this.sheet]) this.listen(el);
  }

  /** Tryck på något med data-act. Handlingen läses när fingret sätts ner, så att en omritning inte tappar trycket. */
  private listen(el: HTMLElement): void {
    let down: { id: number; x: number; y: number; act: string } | null = null;
    el.addEventListener('pointerdown', (e) => {
      const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
      down = act ? { id: e.pointerId, x: e.clientX, y: e.clientY, act } : null;
    });
    el.addEventListener('pointerup', (e) => {
      if (down && down.id === e.pointerId && Math.hypot(e.clientX - down.x, e.clientY - down.y) <= SLOP) this.act(down.act);
      down = null;
    });
    el.addEventListener('pointercancel', () => (down = null)); // bladet rullas
  }

  private act(act: string): void {
    const [what, arg] = act.split(':');
    const c = this.ctrl;
    if (what === 'close') c.infoTopic = null;
    else if (what === 'back') this.shown = c.infoTopic = this.stack.pop() ?? null;
    else if (what === 'pick') this.picked = arg as UnitKind;
    else if (what === 'selection' || what === 'enemy') c.showInfo({ type: what });
    else {
      // Vidare inne i bladet: kom ihåg var vi var.
      if (c.infoTopic) this.stack.push(c.infoTopic);
      this.shown = what === 'tech' ? { type: 'tech', id: arg as TechId } : { type: 'unit', kind: arg as UnitKind };
      c.showInfo(this.shown);
    }
    this.at = -1e9;
  }

  update(now: number): void {
    if (this.ctrl.infoTopic !== this.shown) {
      // Öppnat eller stängt utifrån.
      this.shown = this.ctrl.infoTopic;
      this.stack = [];
      this.at = -1e9;
    }
    if (now - this.at < REFRESH_MS) return;
    this.at = now;
    const sheet = this.shown ? this.renderSheet(this.shown) : '';
    if (this.shown && !sheet) this.ctrl.infoTopic = null; // det som visades finns inte längre
    if (sheet !== this.sheetHtml) {
      const same = this.sheetHtml !== '' && this.sheet.dataset.topic === JSON.stringify(this.shown);
      const top = same ? this.sheet.scrollTop : 0;
      this.sheetHtml = sheet;
      this.sheet.dataset.topic = JSON.stringify(this.shown);
      this.sheet.innerHTML = sheet;
      this.sheet.hidden = !sheet;
      this.host.classList.toggle('info-open', !!sheet);
      this.sheet.scrollTop = top;
    }
    const bars = settings.infoBar && !sheet ? this.renderBars() : '';
    if (bars !== this.barsHtml) {
      this.barsHtml = bars;
      this.bars.innerHTML = bars;
      // Varningarna ("Du blir anfallen!") hamnar under raden.
      this.host.style.setProperty('--info-h', bars ? `${this.bars.offsetHeight + 10}px` : '0px');
    }
    const size = `${settings.infoSize}px`;
    if (this.bars.style.fontSize !== size) this.bars.style.fontSize = this.sheet.style.fontSize = size;
    // Bladet står till vänster om minikartan.
    const right = settings.minimap ? `${settings.minimapSize + 12}px` : '56px';
    if (this.sheet.style.getPropertyValue('--right') !== right) this.sheet.style.setProperty('--right', right);
  }

  // ---------- Vad som visas ----------

  private get world(): World {
    return this.ctrl.world_();
  }

  /** De markerade enheternas sorter, flest först. */
  private kinds(): { kind: UnitKind; units: Unit[] }[] {
    if (this.ctrl.peekBuilding !== null) return [];
    const by = new Map<UnitKind, Unit[]>();
    for (const u of this.ctrl.selectedUnits()) by.set(u.kind, [...(by.get(u.kind) ?? []), u]);
    return [...by].map(([kind, units]) => ({ kind, units })).sort((a, b) => b.units.length - a.units.length);
  }

  /** Sorten som visas: den man valt, annars den man har flest av. */
  private current(): { kind: UnitKind; units: Unit[] } | undefined {
    const all = this.kinds();
    return all.find((k) => k.kind === this.picked) ?? all[0];
  }

  // ---------- Värderaden ----------

  private renderBars(): string {
    if (this.ctrl.ghost) return '';
    let html = '';
    const cur = this.current();
    if (cur) {
      const others = this.kinds().length > 1
        ? this.kinds().map((k) => `<button class="info-kind${k.kind === cur.kind ? ' on' : ''}" data-act="pick:${k.kind}">${UNIT_TYPES[k.kind].icon}</button>`).join('')
        : '';
      html += this.unitBar(cur.kind, PLAYER, cur.units.length === 1 ? cur.units[0] : undefined, 'selection', others);
    } else {
      const p = this.ctrl.structure();
      const b = this.ctrl.building();
      if (p && (!b || b.progress >= 1)) html += this.buildingBar(p.kind, PLAYER, 'selection', p.id);
    }
    const foe = this.ctrl.inspected();
    if (foe) html += this.unitBar(foe.kind, foe.owner, foe, 'enemy', '');
    else {
      const fb = this.ctrl.inspectedBuilding();
      if (fb) html += this.buildingBar(fb.kind, fb.owner, 'enemy', fb.id);
    }
    return html;
  }

  private unitBar(kind: UnitKind, owner: number, unit: Unit | undefined, act: string, chips: string): string {
    const d = UNIT_TYPES[kind];
    const parts = [`❤️${this.hpText(kind, owner, unit)}`, ...this.fightParts(kind, owner, unit)];
    if (kind === 'villager') {
      // Vad de bär just nu: en villager "7/10🪵", flera summan per resurs "23🪵 8🍖".
      const units = unit ? [unit] : this.current()?.units ?? [];
      const load = costText(this.ctrl.carriedBy(units));
      parts.push(`🎒${unit ? `${unit.carryKind ? Math.floor(unit.carry + 1e-6) : 0}/${plus(CARRY_CAPACITY, this.world.carryCap(Math.max(0, owner)))}${load && unit.carryKind ? RESOURCES[unit.carryKind].icon : ''}` : load || '0'}`);
    }
    if (d.food && unit) parts.push(`${RESOURCES.food.icon}${Math.ceil(unit.carcass ? unit.food : d.food)}`);
    const n = this.techCount(kind, owner);
    if (n) parts.push(`⬆${n}`);
    // De egna står redan i markeringstexten ovanför; fiendens namn behövs här.
    const name = owner === PLAYER ? d.icon : `${d.icon} ${d.name}`;
    return `<div class="info-bar ${teamClass(owner)}">${chips}<button class="info-main" data-act="${act}">${chips ? '' : `<span>${name}</span>`}${parts.map((p) => `<span>${p}</span>`).join('')}<i>ℹ</i></button></div>`;
  }

  /** Skada, rustning och räckvidd som korta delar. */
  private fightParts(kind: UnitKind, owner: number, unit?: Unit): string[] {
    const up = unit && unit.deploy >= 1 ? UNIT_TYPES[kind].deployedArmor : undefined; // uppställd blida
    const b = unitStats(kind, NO_TECHS);
    const s = this.world.stats(owner, kind);
    const out: string[] = [];
    if (b.damage > 0) out.push(`⚔️${plus(b.damage, s.damage)}`);
    if (up) out.push(`🛡️${up.melee}/${up.pierce}`);
    else if (!isAnimal(kind)) out.push(`🛡️${plus(b.meleeArmor, s.meleeArmor)}/${plus(b.pierceArmor, s.pierceArmor)}`);
    if (b.range >= 1) out.push(`🎯${plus(b.range, s.range)}`);
    return out;
  }

  private hpText(kind: UnitKind, owner: number, unit?: Unit): string {
    const base = UNIT_TYPES[kind].hp;
    const max = this.world.stats(owner, kind).hp;
    return unit ? `${Math.ceil(unit.hp)}/${plus(base, max)}` : plus(base, max);
  }

  /** "2/5" klara uppgraderingar, eller tomt om det inte finns några för enheten. */
  private techCount(kind: UnitKind, owner: number): string {
    if (owner < 0) return '';
    const all = techsFor(kind);
    const have = this.world.techs[owner] ?? NO_TECHS;
    return all.length ? `${all.filter((t) => have.has(t)).length}/${all.length}` : '';
  }

  /** Fiendens byggnad i dimman: hälsan den hade när den senast syntes. */
  private healthOf(id: number, owner: number): { hp: number; max: number } {
    const k = owner === PLAYER ? undefined : this.world.memory[PLAYER].structure(id);
    return k ? { hp: k.hp, max: k.maxHp } : this.world.structureHp(id);
  }

  private buildingBar(kind: ProducerKind, owner: number, act: string, id: number): string {
    const d = BUILDING_TYPES[kind];
    const a = this.world.arrowInfo(owner, kind);
    const h = this.healthOf(id, owner);
    const st = this.world.structureStats(owner, kind);
    const parts: string[] = [`❤️${num(Math.ceil(h.hp), 0)}${h.hp < h.max ? `/${num(h.max, 0)}` : ''}`, `🛡️${st.meleeArmor}/${st.pierceArmor}`];
    if (a) parts.push(`⚔️${plus(a.damage, a.damage + a.upDamage)}`, `🎯${plus(a.range, a.range + a.upRange)}`);
    // Byggnader som skjuter har redan fyra värden: då får inte ordet plats på en liten telefon.
    const what = owner !== PLAYER || a ? '' : RESEARCHES[kind]?.length ? 'Uppgraderingar' : TRAINS[kind]?.length ? 'Enheter' : 'Info';
    if (what) parts.push(what);
    return `<div class="info-bar ${teamClass(owner)}"><button class="info-main" data-act="${act}"><span>${d.icon}${owner === PLAYER ? '' : ` ${this.world.structureName(owner, kind)}`}</span>${parts.map((p) => `<span>${p}</span>`).join('')}<i>ℹ</i></button></div>`;
  }

  // ---------- Infobladet ----------

  private renderSheet(topic: InfoTopic): string {
    switch (topic.type) {
      case 'tech':
        return this.frame(PLAYER, `${TECHS[topic.id].icon} ${TECHS[topic.id].name}`, '', this.techBody(topic.id, true));
      case 'unit':
        return this.unitSheet(topic.kind, PLAYER);
      case 'building':
        return this.buildingSheet(topic.kind, PLAYER);
      case 'selection': {
        const cur = this.current();
        if (cur) return this.unitSheet(cur.kind, PLAYER, cur.units.length === 1 ? cur.units[0] : undefined, true);
        const p = this.ctrl.structure();
        return p ? this.buildingSheet(p.kind, PLAYER, p.id) : '';
      }
      case 'enemy': {
        const foe = this.ctrl.inspected();
        if (foe) return this.unitSheet(foe.kind, foe.owner, foe);
        const b = this.ctrl.inspectedBuilding();
        return b ? this.buildingSheet(b.kind, b.owner, b.id) : '';
      }
    }
  }

  private frame(owner: number, title: string, sub: string, body: string): string {
    const back = this.stack.length ? '<button class="info-nav" data-act="back">‹</button>' : '';
    return `<div class="info-head ${teamClass(owner)}">${back}<div><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</div><button class="info-nav" data-act="close">✕</button></div><div class="info-body">${body}</div>`;
  }

  private unitSheet(kind: UnitKind, owner: number, unit?: Unit, own = false): string {
    const w = this.world;
    const d = UNIT_TYPES[kind];
    const b = unitStats(kind, NO_TECHS);
    const s = w.stats(owner, kind);
    const whose = owner === PLAYER ? '' : owner < 0 ? 'Vilt djur' : 'Fiende';
    const type = d.damage > 0 && !isAnimal(kind) ? (d.attackType === 'melee' ? 'närstridsskada' : 'pilskada') : '';
    const sub = [whose, isAnimal(kind) ? '' : CLASS_NAME[d.class].one, type].filter(Boolean).join(' · ');

    let body = '';
    const kinds = own ? this.kinds() : [];
    if (kinds.length > 1) {
      body += `<div class="info-kinds">${kinds.map((k) => `<button class="info-kind${k.kind === kind ? ' on' : ''}" data-act="pick:${k.kind}">${UNIT_TYPES[k.kind].icon} ${k.units.length}</button>`).join('')}</div>`;
    }

    // Värden: grund + uppgradering = summa.
    let stats = row('❤️ Hälsa', `${unit ? `${Math.ceil(unit.hp)} av ` : ''}${plusSum(b.hp, s.hp)}`);
    if (b.damage > 0) stats += row('⚔️ Skada', plusSum(b.damage, s.damage));
    if (!isAnimal(kind)) {
      stats += row('🛡️ Mot närstrid', plusSum(b.meleeArmor, s.meleeArmor));
      stats += row('🛡️ Mot pilar', plusSum(b.pierceArmor, s.pierceArmor));
    }
    if (b.damage > 0) {
      stats += row('🎯 Räckvidd', b.range < 1 ? 'närstrid' : `${plusSum(b.range, s.range)}${d.minRange ? ` (minst ${d.minRange})` : ''}`);
      stats += row('⏱️ Anfaller var', `${num(d.cooldown)} s`);
    }
    if (s.speed > 0) stats += row('🏃 Fart, rutor/s', plusSum(b.speed * w.tuning.move, (own && unit && d.carries ? w.speedOf(unit) : s.speed) * w.tuning.move, 2));
    stats += row('👁️ Synvidd', plusSum(b.sight, s.sight));
    if (kind === 'monk' && owner >= 0) {
      const range = w.convertRange(owner);
      stats += row(`${CONVERT_ICON} Omvänder inom`, `${plusSum(w.monkTuning.range, range)} rutor`);
      stats += row('🙏 Tron tillbaka efter', `${num(w.faithSeconds(owner))} s`);
      if (unit) stats += row('🙏 Tro just nu', unit.faith >= 1 ? 'full' : `${Math.floor(unit.faith * 100)} %`);
      stats += row('💚 Helar', `${num(w.monkTuning.heal)}/s inom ${HEAL_RANGE} rutor`);
    }
    const inside = unit && d.carries ? w.riders(unit).length : 0;
    if (d.carries && own && unit) stats += row('🛖 Inuti', `${inside} av ${d.carries}`);
    const raze = d.vsBuildings || d.vsWalls ? this.razeText(kind, Math.max(0, owner)) + (own && unit && w.crewAttack(unit) ? ` <b class="up">+${w.crewAttack(unit)}</b>` : '') : '';
    if (raze) stats += row('🏠 Mot byggnader', raze);
    if (d.food) stats += row(`${RESOURCES.food.icon} Mat`, String(Math.ceil(unit?.carcass ? unit.food : d.food)));
    if (kind === 'villager' && owner >= 0) {
      const load = costText(this.ctrl.carriedBy(unit ? [unit] : own ? this.current()?.units ?? [] : []));
      if (unit || own) stats += row('🎒 Bär nu', load || 'inget');
      stats += row('🎒 Orkar bära', plusSum(CARRY_CAPACITY, w.carryCap(owner)));
      for (const r of RESOURCE_KINDS) {
        const f = GATHER_RATE[r] * w.tuning.gather * 60;
        stats += row(`${RESOURCES[r].icon} ${r === 'food' ? 'bär ' : ''}per minut`, plusSum(Math.round(f), Math.round(f * w.gatherMult(owner, r)), 0));
      }
    }
    body += `<div class="info-grid">${stats}</div>`;
    if (d.splash) body += `<p>Stenen skadar alla inom ${num(w.siegeTuning.splash)} ${w.siegeTuning.splash === 1 ? 'ruta' : 'rutor'}${w.siegeTuning.friendlyFire ? ', även egna' : ''}. Hälften i kanten.</p>`;
    if (d.passThrough) body += '<p>Bulten går igenom leden och skadar alla fiender på vägen.</p>';
    if (kind === 'monk') {
      body += `<p>Slåss inte. Tryck på en fiende = omvänd: efter några böner byter den sida. Sedan måste munken vila tills tron är tillbaka (guldstapeln). Tryck på en egen sårad enhet = hela den, och lediga munkar helar sårade i närheten själva.</p>`;
      body += `<p>Hämtar reliker ${RELIC_ICON} till klostret, som ger guld.</p>`;
    }
    if (d.deploys) body += `<p>Åker ihoppackad och kan då inte skjuta. Uppställd står den still. Att ställa upp eller packa ihop tar ${num(w.siegeTuning.pack)} s. Den gör det själv när den får en order, eller med knappen 🔧 Ställ upp / 📦 Packa ihop. Uppställd skjuter den själv på byggnader inom räckhåll. Uppställd biter pilar nästan inte alls, men svärd och ryttare desto mer. Träffar sällan enheter – gjord för byggnader.</p>`;
    if (d.carries) {
      body += `<p>River byggnader och belägringsvapen men kan inte slå vanliga enheter. Pilar biter knappt, men närstrid gör extra skada – skydda den.</p>`;
      body += `<p>${d.carries} fotsoldater, skyttar eller villagers får plats: markera dem och tryck på murbräckan. Varje fotsoldat ger +${num(w.siegeTuning.crewAttack)} mot byggnader och gör den snabbare. Alla kommer ut oskadda om den krossas.</p>`;
      if (d.blast) body += `<p>Stöten skadar alla byggnader inom ${num(d.blast)} rutor, t.ex. flera murbitar på en gång.</p>`;
    }
    if (owner === PLAYER && d.class === 'siege' && !d.explodes) body += '<p>Skadad? Markera villagers och tryck på den, så lagar de den.</p>';
    if (d.explodes) body += '<p>Spränger sig själv mot byggnader och murar. Klarar en stenport på två, men nästan inget mot en borg.</p>';
    const loose = !d.deploys && !d.splash && !d.passThrough && b.range >= 1 && d.class !== 'monk';
    if (loose && w.arrowsMiss) body += w.techs[owner]?.has('ballistics') ? '<p>Siktlära: pilarna träffar också mål som rör sig.</p>' : `<p>Pilarna siktar där målet står och missar ofta den som rör sig, tills ${TECHS.ballistics.name.toLowerCase()} är klar i akademin.</p>`;

    if (!isAnimal(kind) && kind !== 'dummy') {
      body += this.duelBody(kind, owner);
      // Bonusskada åt båda hållen.
      const gives = Object.entries(d.bonus ?? {}).map(([c, n]) => {
        const vs = c as keyof typeof CLASS_NAME;
        return row(`<b class="up">+${n}</b> mot ${CLASS_NAME[vs].vs}`, kindsOfClass(vs).map((k) => UNIT_TYPES[k].icon).join(' '));
      }).join('');
      const takes = bonusAgainst(kind).map((x) => row(unitName(x.kind), `<b class="down">+${x.bonus}</b> mot den här`)).join('');
      if (d.damage > 0) body += section('Bonusskada', gives || '<p>Ingen – slår lika hårt mot alla.</p>');
      body += section('Se upp för', takes || '<p>Ingen enhet har bonus mot den här.</p>');
      body += this.techList(kind, owner);
      if (owner === PLAYER && d.trainTime && !own) body += section('Träna', row(costText(d.cost), `${num(this.trainSeconds(kind), 0)} s`));
    }
    if (d.damage > 0 && w.tuning.damage !== 1) {
      body += `<p class="info-note">Stridstempot är ${num(w.tuning.damage, 2)}×: varje träff tar ${num(w.tuning.damage, 2)} hälsa per skadepoäng. Skada = skadan minus målets rustning (minst 1) plus bonus.</p>`;
    }
    const title = `${unitName(kind)}`;
    return this.frame(owner, title, sub, body);
  }

  /** Det markerade mot fienden man granskar: skada per träff och hur många träffar som krävs. */
  private duelBody(kind: UnitKind, owner: number): string {
    const foe = this.ctrl.inspected();
    const mine = this.current();
    if (!foe || foe.owner < 0 || !mine || isAnimal(mine.kind)) return '';
    if (owner === PLAYER ? kind !== mine.kind : kind !== foe.kind) return '';
    const w = this.world;
    const text = (a: UnitKind, ao: number, b: UnitKind, bo: number, cls: string): string => {
      const r = duel(a, w.techs[ao] ?? NO_TECHS, b, w.techs[bo] ?? NO_TECHS, w.tuning.damage);
      const label = `${UNIT_TYPES[a].icon} → ${UNIT_TYPES[b].icon}`;
      if (!r) return row(label, 'slåss inte');
      return row(label, `<b class="${cls}">${num(r.perHit)}</b> per träff · ${r.hits} ${r.hits === 1 ? 'träff' : 'träffar'} · ${num(r.seconds, 0)} s`);
    };
    return section('En mot en, full hälsa', text(mine.kind, PLAYER, foe.kind, foe.owner, 'up') + text(foe.kind, foe.owner, mine.kind, PLAYER, 'down'));
  }

  /** Enhetens uppgraderingar: klara först med ✓, sedan de som saknas. */
  private techList(kind: UnitKind, owner: number): string {
    const all = techsFor(kind);
    if (!all.length || owner < 0) return '';
    const have = this.world.techs[owner] ?? NO_TECHS;
    const line = (id: TechId): string => {
      const t = TECHS[id];
      const effect = t.upgrade ? `${UNIT_TYPES[t.upgrade.from].name} → ${UNIT_TYPES[t.upgrade.to].name}` : techTag(id);
      const missing = have.has(id) ? '' : ` <small>${ageName(t.age)}</small>`;
      return `<div class="info-row info-link${have.has(id) ? '' : ' off'}" data-act="tech:${id}"><span>${have.has(id) ? '✓' : '○'} ${t.icon} ${t.name}${missing}</span><span>${effect}</span></div>`;
    };
    const done = all.filter((t) => have.has(t));
    return section(`Uppgraderingar: ${done.length} av ${all.length} klara`, [...done, ...all.filter((t) => !have.has(t))].map(line).join(''));
  }

  private trainSeconds(kind: UnitKind): number {
    const at = (Object.keys(TRAINS) as ProducerKind[]).find((b) => TRAINS[b]!.some((k) => this.world.trainKind(PLAYER, k) === kind || k === kind));
    return UNIT_TYPES[kind].trainTime / (this.world.tuning.train * (at ? this.world.trainMult(PLAYER, at) : 1));
  }

  /** Skada per slag mot ett hus och en stenmur (före byggnadens rustning), för vapen som är bra mot byggnader. */
  private razeText(kind: UnitKind, owner: number): string {
    const [b, s] = [unitStats(kind, NO_TECHS), this.world.stats(owner, kind)];
    const techs = this.world.techs[owner] ?? NO_TECHS;
    const now = s.damage + buildingBonus(kind, techs, 'house');
    return plusSum(b.damage + buildingBonus(kind, NO_TECHS, 'house'), now, 0);
  }

  /** Vad en uppgradering gör, för spelaren just nu. full = eget blad (annars en del av byggnadens blad). */
  private techBody(id: TechId, full: boolean): string {
    const w = this.world;
    const t = TECHS[id];
    const have = w.techs[PLAYER];
    const e = techEffects(id, have, w.age[PLAYER]);
    const heal = w.shelterHeal * (have.has('herbalMedicine') && id !== 'herbalMedicine' ? TECHS.herbalMedicine.shelterHeal ?? 1 : 1);
    const rules = ruleLines(id, { faith: w.monkTuning.faith, convertRange: w.monkTuning.range, shelterHeal: heal });
    let html = [...effectLines(e, w.tuning), ...rules].map((l) => `<div class="info-row"><span>${l.label}</span><span>${l.text}</span></div>`).join('');
    if (e.unlocks) {
      const list = (names: string[]): string => names.join(', ');
      if (e.unlocks.buildings.length) html += row('Byggnader', list(e.unlocks.buildings.map((b) => `${BUILDING_TYPES[b].icon} ${BUILDING_TYPES[b].name}`)));
      if (e.unlocks.units.length) html += row('Enheter', list(e.unlocks.units.map(unitName)));
      if (e.unlocks.techs.length) html += row('Uppgraderingar', list(e.unlocks.techs.map((x) => `${TECHS[x].icon} ${TECHS[x].name}`)));
      const prev = t.age ?? 'dark';
      html += row('Kräver', `två av: ${AGE_UP_BUILDINGS[prev].map((b) => BUILDING_TYPES[b].name.toLowerCase()).join(', ')}${prev === 'castle' ? ' (borgen räcker ensam)' : ''}`);
    }
    if (!full) return html;
    html += section('Kostnad', row(costText(w.techCost(PLAYER, id)), have.has(id) ? '✓ klar' : `${num(t.time / w.tuning.train, 0)} s`));
    const needs = [t.age ? ageName(t.age) : '', t.requiresTech ? TECHS[t.requiresTech].name : ''].filter(Boolean);
    if (needs.length && !t.advance) html += row('Kräver', needs.join(' och '));
    return html;
  }

  private buildingSheet(kind: ProducerKind, owner: number, id?: number): string {
    const w = this.world;
    const d = BUILDING_TYPES[kind as BuildingKind];
    const have = w.techs[owner] ?? NO_TECHS;
    let body = '';
    const name = w.structureName(owner, kind);
    // Hälsa och rustning: grundvärdet i epoken + uppgraderingarna.
    const st = w.structureStats(owner, kind);
    const base = structureStats(kind, w.age[owner] ?? 'dark', NO_TECHS);
    const h = id !== undefined ? this.healthOf(id, owner) : undefined;
    body += section('Hälsa', row('❤️ Hälsa', `${h && h.hp < h.max ? `${num(Math.ceil(h.hp), 0)} av ` : ''}${plusSum(base.hp, st.hp, 0)}`) +
      row('🛡️ Mot närstrid / pilar', `${plus(base.meleeArmor, st.meleeArmor)} / ${plus(base.pierceArmor, st.pierceArmor)}`) +
      (owner === PLAYER && h && h.hp < h.max ? row('🔧 Laga', `${costText(repairCost(kind, 1 - h.hp / h.max)) || '–'} – markera villagers och tryck på byggnaden`) : ''));
    const a = w.arrowInfo(owner, kind);
    if (a) {
      body += section(kind === 'bombardTower' ? 'Kanon' : 'Pilar', row(kind === 'bombardTower' ? '⚔️ Skada per skott' : '⚔️ Skada per pil', plusSum(a.damage, a.damage + a.upDamage)) + row('🎯 Räckvidd', plusSum(a.range, a.range + a.upRange)) +
        (kind === 'bombardTower' ? row('💣 Kula', 'träffar alla runt nedslaget') : row('🏹 Pilar per salva', `${a.base ? `${a.base} + ` : ''}en per villager${kind === 'castle' ? ' eller skytt' : ''} inne, högst ${a.max}`)) + row('⏱️ Skjuter var', `${num(a.reload)} s`) + (owner === PLAYER ? row('👆 Välj mål', 'markera och tryck på en fiende, ett vildsvin eller en hjort') : ''));
    }
    let facts = '';
    const pop = kind === 'house' ? w.popTuning.house : kind === 'townCenter' ? w.popTuning.townCenter : kind === 'castle' ? w.popTuning.castle : 0;
    if (pop) facts += row('👥 Befolkning', `+${pop}`);
    const room = kind === 'townCenter' ? TOWN_CENTER_GARRISON : d.garrison;
    if (room) facts += row('🛖 Plats i skydd', kind === 'castle' ? `${room}: villagers, soldater, ryttare och munkar` : `${room} villagers`);
    if (d.dropoff) facts += row('Villagers lämnar', d.dropoff.map((r) => `${RESOURCES[r].icon} ${RESOURCES[r].name}`).join(', '));
    if (kind === 'farm') facts += row(`${RESOURCES.food.icon} Mat per åker`, num(w.farmFood(Math.max(0, owner))));
    if (kind === 'monastery') facts += row(`${RELIC_ICON} Varje relik`, `+${num(w.relicTuning.goldPerSecond)} ${RESOURCES.gold.icon}/s`);
    if (kind === 'market') facts += row('Handel', 'köp och sälj resurser mot guld');
    if (d.gate) facts += row('Port', '4 rutor lång, släpper bara igenom dina enheter');
    if (d.wall) facts += row('Mur', 'stänger vägen för alla enheter');
    facts += row('👁️ Synvidd', plusSum(buildingSight(kind, NO_TECHS), buildingSight(kind, w.techs[owner] ?? NO_TECHS)));
    const facts2 = section('Byggnaden', facts);

    // Fiendens byggnader: bara det man ser utifrån.
    if (owner !== PLAYER) return this.frame(owner, `${d.icon} ${name}`, 'Fiendens byggnad', body + facts2);

    const units = (TRAINS[kind] ?? []).map((k) => w.trainKind(owner, k)).map((k) =>
      `<div class="info-block info-link" data-act="unit:${k}"><div class="info-row"><span><b>${unitName(k)}</b></span><span>${costText(UNIT_TYPES[k].cost)} ›</span></div><div class="info-parts">❤️${plus(UNIT_TYPES[k].hp, w.stats(owner, k).hp)} ${this.fightParts(k, owner).join(' ')}</div></div>`).join('');
    body += section('Tränar', units);
    // Klara sist, och epoker bara den som är näst på tur.
    const next = w.nextAge(PLAYER);
    const techs = (RESEARCHES[kind] ?? []).filter((id) => !TECHS[id].advance || TECHS[id].advance === next);
    body += section('Uppgraderingar', [...techs.filter((t) => !have.has(t)), ...techs.filter((t) => have.has(t))].map((id) => {
      const t = TECHS[id];
      const state = have.has(id) ? '✓ klar' : `${w.hasAge(PLAYER, t.age) ? '' : `🔒 ${ageName(t.age)} · `}${costText(w.techCost(PLAYER, id))}`;
      return `<div class="info-block${have.has(id) ? ' done' : ''}"><div class="info-row"><span><b>${t.icon} ${t.name}</b></span><span>${state}</span></div>${this.techBody(id, false)}</div>`;
    }).join(''));
    body += facts2;
    const needs = [d.age ? ageName(d.age) : '', d.requires ? BUILDING_TYPES[d.requires].name : '', d.requiresTech ? `uppgraderingen ${TECHS[d.requiresTech].name.toLowerCase()}` : ''].filter(Boolean).join(' och ');
    body += section('Bygga', row(costText(d.cost) + (d.wall ? ' per ruta' : ''), `${num(d.buildTime / w.tuning.build, 0)} s med en villager`) + row('Fler byggare', [2, 3, 5].map((n) => `${n}: ${num(d.buildTime / w.tuning.build / (1 + (n - 1) * w.tuning.crew), 0)} s`).join(' · ')) + (needs ? row('Kräver', needs) : ''));
    return this.frame(owner, `${d.icon} ${name}`, '', body);
  }
}

/** Fiendens rad och blad har lagets färg i kanten, vilt är brunt. */
const teamClass = (owner: number): string => (owner === PLAYER ? 'mine' : owner < 0 ? 'wild' : 'foe');

/** Vad en lagning kostar när andelen `hurt` av hälsan är borta. */
function repairCost(kind: BuildingKind, hurt: number): Cost {
  return Object.fromEntries(Object.entries(repairPrice(kind)).map(([k, v]) => [k, Math.ceil(v * hurt)])) as Cost;
}
