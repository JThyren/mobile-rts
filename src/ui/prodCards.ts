// Genvägskort för produktionsbyggnader (kasern, skyttebana och stall under snabbvalen 1–3, resten på raden under TC-kortet). Ett kort per sort som
// spelaren har en färdig byggnad av. Militära byggnader (kasern, skyttebana, stall) först och störst,
// sedan mindre kort för byggnader som bara forskar (smedja, akademi, kvarn, sågverk, gruvläger).
// Tryck = alla byggnader av sorten, tryck igen = en i taget (sedan alla igen), dubbeltryck = kameran dit.
// Ramen tänds i segment medan något tillverkas (den byggnad av sorten som har kommit längst).
// Ett militärt kort som står still visar 💤; 👥 blinkar när kön står still för att befolkningen är full.
// Är en militär byggnad markerad hamnar dess enheter på rad under korten, med början vid byggnadens kort (ägarens önskan,
// ⚙ Stadshus → Genvägskort: enheterna under kortet) i stället för i åtgärdsfältet.

import { settings } from '../settings';
import { AGE_INFO, BUILDING_TYPES, RESEARCHES, TECHS, TRAINS, UNIT_TYPES, canAfford, type BuildingKind, type ProducerKind, type UnitKind } from '../sim/defs';
import type { Controller } from '../game/controller';
import { costText } from './infoText';
import { onTap } from './tap';

/** Militära produktionsbyggnader (tränar enheter), i den ordning korten visas. */
const MILITARY = (Object.keys(TRAINS) as (keyof typeof TRAINS)[]).filter((k): k is BuildingKind => k !== 'townCenter');
/**
 * Visas den här byggnadens enheter under dess genvägskort (och inte i åtgärdsfältet)? Kortet finns så fort
 * spelaren har en färdig byggnad av sorten, och bara färdiga byggnader tränar.
 */
export function unitsUnderCard(kind: ProducerKind): boolean {
  return settings.prodCards && settings.prodCardUnits && (MILITARY as ProducerKind[]).includes(kind);
}
/** De här sitter under snabbvalen 1–3, i samma storlek som dem (ägarens önskan). Resten ligger på raden under TC-kortet. */
const TOP: BuildingKind[] = ['barracks', 'archery', 'stable'];
/** Så många kort får som mest plats bredvid arméknappen. */
export const TOP_CARDS = TOP.length;
/** Byggnader som bara forskar. Smedjan först (den hör till armén). */
const OTHER: BuildingKind[] = (['blacksmith', 'university', 'mill', 'lumber', 'mine'] as BuildingKind[]).filter((k) => RESEARCHES[k] && !MILITARY.includes(k));

const SEGMENTS = 12;
const PATH = 120;
const SEG = PATH / SEGMENTS;
const GAP = 2.2;
/** Ramens färg: blå för militära byggnader (som arméknappen), brun för de andra. */
const MIL_COLOR = '#3f7be0';
const ECO_COLOR = '#a0763a';

interface Card {
  kind: BuildingKind;
  military: boolean;
  /** Kortet och (för militära) raden med enheter under. */
  col: HTMLDivElement;
  units: HTMLDivElement;
  unitsKey: string;
  el: HTMLButtonElement;
  lit: SVGRectElement;
  idle: HTMLSpanElement;
  count: HTMLSpanElement;
  warn: HTMLSpanElement;
  badge: HTMLSpanElement;
  key: string;
}

export class ProdCards {
  /** Raden under TC-kortet. */
  readonly el: HTMLDivElement;
  /** Kasern, skyttebana och stall, bredvid arméknappen under snabbvalen. */
  readonly top: HTMLDivElement;
  private cards: Card[] = [];
  private lastTap = { kind: '' as string, at: -1e9 };

  constructor(private readonly ctrl: Controller) {
    this.el = document.createElement('div');
    this.el.className = 'prod-cards';
    this.top = document.createElement('div');
    this.top.className = 'prod-cards';
  }

  update(): void {
    if (!settings.prodCards) {
      this.el.style.display = 'none';
      this.top.style.display = 'none';
      return;
    }
    const kinds = [...MILITARY, ...(settings.prodCardsEco ? OTHER : [])].filter((k) => this.ctrl.ownBuildings(k).length > 0);
    this.top.style.display = kinds.some((k) => TOP.includes(k)) ? 'flex' : 'none';
    this.el.style.display = kinds.some((k) => !TOP.includes(k)) ? 'flex' : 'none';
    if (kinds.join(',') !== this.cards.map((c) => c.kind).join(',')) this.rebuild(kinds);
    const world = this.ctrl.world_();
    const shown = this.ctrl.shownStructureId();
    const pop = this.ctrl.pop();
    for (const c of this.cards) {
      const list = this.ctrl.ownBuildings(c.kind);
      let best = 0;
      let queued = 0;
      let housed = false;
      for (const b of list) {
        const st = world.queueOf(b.id);
        queued += st.queue.length;
        const first = st.queue[0];
        if (!first) continue;
        const time = first.unit ? UNIT_TYPES[first.unit].trainTime : TECHS[first.tech!].time;
        best = Math.max(best, st.progress / time);
        if (first.unit && pop.used >= pop.cap) housed = true;
      }
      const lit = queued ? Math.min(SEGMENTS, Math.floor(best * SEGMENTS)) : 0;
      const size = TOP.includes(c.kind) ? settings.sideBtnSize : c.military ? settings.prodCardSize : settings.prodCardEcoSize;
      const open = list.some((b) => b.id === shown);
      if (c.military) this.updateUnits(c, open ? shown : null);
      const all = open && list.length > 1 && this.ctrl.groupSelected();
      const at = list.findIndex((b) => b.id === shown);
      const key = `${lit}|${queued}|${housed}|${list.length}|${open}|${all}|${at}|${size}`;
      if (key === c.key) continue;
      c.key = key;
      c.el.style.setProperty('--tc-size', `${size}px`);
      c.el.classList.toggle('open', open);
      c.el.classList.toggle('idle', queued === 0);
      const dash: string[] = [];
      for (let i = 0; i < lit; i++) dash.push(`${SEG - GAP} ${GAP}`);
      dash.push(`0 ${PATH}`);
      c.lit.setAttribute('stroke-dasharray', dash.join(' '));
      c.idle.textContent = c.military && queued === 0 ? '💤' : '';
      // ×3 = antal av sorten (alla markerade eller inga), 2/3 = vilken som visas när man cyklar.
      c.count.textContent = list.length > 1 ? (open && !all ? `${at + 1}/${list.length}` : `×${list.length}`) : '';
      c.warn.textContent = housed ? '👥' : '';
      c.badge.textContent = queued > 1 ? String(queued) : '';
    }
  }

  /** Enhetsknapparna under kortet: byggs när byggnaden eller uppgraderingarna byts, läget uppdateras varje bild. */
  private updateUnits(c: Card, shownId: number | null): void {
    const world = this.ctrl.world_();
    const p = shownId !== null && unitsUnderCard(c.kind) ? this.ctrl.structure() : undefined;
    const units = p && p.done && p.kind === c.kind ? (TRAINS[c.kind] ?? []) : [];
    const key = units.length ? `${p!.id}|${world.techs[0].size}|${settings.prodUnitSize}` : '';
    // Alla av sorten markerade: ett tryck tränar en i varje, och siffran räknar kön i alla.
    const group = this.ctrl.selectedProducers().filter((q) => q.kind === c.kind);
    if (key !== c.unitsKey) {
      c.unitsKey = key;
      c.units.innerHTML = '';
      c.units.style.setProperty('--unit-size', `${settings.prodUnitSize}px`);
      for (const u of units) {
        // Med linjeuppgraderingen tränas den uppgraderade typen (namn och ikon därifrån).
        const d = UNIT_TYPES[world.trainKind(0, u)];
        const b = document.createElement('button');
        b.className = 'action-btn has-cost prod-unit';
        b.dataset.unit = u;
        b.setAttribute('aria-label', d.name);
        b.innerHTML = `<span class="icon">${d.icon}</span><span class="cost"></span><span class="badge"></span>`;
        onTap(b, () => this.ctrl.train(u), () => this.ctrl.showInfo({ type: 'unit', kind: world.trainKind(0, u) }));
        b.addEventListener('pointerdown', (e) => e.stopPropagation());
        c.units.appendChild(b);
      }
    }
    c.units.style.display = units.length ? 'flex' : 'none';
    if (!p || !units.length) return;
    const queues = group.map((q) => world.queueOf(q.id).queue);
    const stock = this.ctrl.stock();
    for (const b of c.units.querySelectorAll<HTMLElement>('.prod-unit')) {
      const u = b.dataset.unit as UnitKind;
      const n = queues.reduce((sum, q) => sum + q.filter((x) => x.unit === u).length, 0);
      const badge = b.querySelector<HTMLElement>('.badge')!;
      const txt = n ? String(n) : '';
      if (badge.textContent !== txt) badge.textContent = txt;
      const age = UNIT_TYPES[u].age;
      const lock = world.hasAge(0, age) ? null : `🔒 ${AGE_INFO[age].name.replace(/tiden$/, '')}`; // "🔒 Feodal" får plats
      b.classList.toggle('locked', !!lock);
      b.classList.toggle('poor', !lock && !canAfford(stock, UNIT_TYPES[u].cost));
      const cost = b.querySelector<HTMLElement>('.cost')!;
      const ct = lock ?? costText(UNIT_TYPES[u].cost);
      if (cost.textContent !== ct) cost.textContent = ct;
    }
  }

  private rebuild(kinds: BuildingKind[]): void {
    this.el.innerHTML = '';
    this.top.innerHTML = '';
    this.cards = kinds.map((kind) => {
      const military = MILITARY.includes(kind);
      const el = document.createElement('button');
      el.className = `tc-card prod-card ${military ? 'mil' : 'eco'}`;
      el.style.setProperty('--tc', military ? MIL_COLOR : ECO_COLOR);
      el.setAttribute('aria-label', BUILDING_TYPES[kind].name);
      el.innerHTML = `
        <svg viewBox="0 0 64 64" aria-hidden="true">
          <rect class="tc-track" x="3" y="3" width="58" height="58" rx="13" pathLength="${PATH}" stroke-dasharray="${SEG - GAP} ${GAP}" />
          <rect class="tc-lit" x="3" y="3" width="58" height="58" rx="13" pathLength="${PATH}" />
        </svg>
        <span class="icon">${BUILDING_TYPES[kind].icon}</span>
        <span class="tc-auto"></span>
        <span class="tc-rally prod-count"></span>
        <span class="tc-warn"></span>
        <span class="badge"></span>`;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.onTap(kind, e.timeStamp);
      });
      const col = document.createElement('div');
      col.className = 'prod-col';
      const units = document.createElement('div');
      units.className = 'prod-units';
      units.style.display = 'none';
      col.append(el, units);
      (TOP.includes(kind) ? this.top : this.el).appendChild(col);
      return {
        kind,
        military,
        col,
        units,
        unitsKey: '',
        el,
        lit: el.querySelector<SVGRectElement>('.tc-lit')!,
        idle: el.querySelector<HTMLSpanElement>('.tc-auto')!,
        count: el.querySelector<HTMLSpanElement>('.prod-count')!,
        warn: el.querySelector<HTMLSpanElement>('.tc-warn')!,
        badge: el.querySelector<HTMLSpanElement>('.badge')!,
        key: '',
      };
    });
  }

  private onTap(kind: BuildingKind, now: number): void {
    if (this.lastTap.kind === kind && now - this.lastTap.at < settings.tcDoubleTap) {
      // Dubbeltryck: kameran till byggnaden som första trycket markerade.
      this.lastTap.at = -1e9;
      this.ctrl.lookAtBuildingKind(kind);
      return;
    }
    this.lastTap = { kind, at: now };
    this.ctrl.openBuildingKind(kind);
  }
}

/** "60🍖 20🪙" – kompakt så att det får plats under ikonen. */
