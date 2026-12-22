// Genvägskort för produktionsbyggnader (raden under 💤/⚔️ uppe till vänster). Ett kort per sort som
// spelaren har en färdig byggnad av. Militära byggnader (kasern, skyttebana, stall) först och störst,
// sedan mindre kort för byggnader som bara forskar (borg, smedja, kvarn, sågverk, gruvläger).
// Tryck = markera byggnaden (tryck igen = nästa av samma sort), dubbeltryck = kameran dit.
// Ramen tänds i segment medan något tillverkas (den byggnad av sorten som har kommit längst).
// Ett militärt kort som står still visar 💤; 👥 blinkar när kön står still för att befolkningen är full.

import { settings } from '../settings';
import { BUILDING_TYPES, RESEARCHES, TECHS, TRAINS, UNIT_TYPES, type BuildingKind } from '../sim/defs';
import type { Controller } from '../game/controller';

/** Militära produktionsbyggnader (tränar enheter), i den ordning korten visas. */
const MILITARY = (Object.keys(TRAINS) as (keyof typeof TRAINS)[]).filter((k): k is BuildingKind => k !== 'townCenter');
/** Byggnader som bara forskar. Smedjan först (den hör till armén). */
const OTHER: BuildingKind[] = (['castle', 'blacksmith', 'mill', 'lumber', 'mine'] as BuildingKind[]).filter((k) => RESEARCHES[k] && !MILITARY.includes(k));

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
  el: HTMLButtonElement;
  lit: SVGRectElement;
  idle: HTMLSpanElement;
  count: HTMLSpanElement;
  warn: HTMLSpanElement;
  badge: HTMLSpanElement;
  key: string;
}

export class ProdCards {
  readonly el: HTMLDivElement;
  private cards: Card[] = [];
  private lastTap = { kind: '' as string, at: -1e9 };

  constructor(private readonly ctrl: Controller) {
    this.el = document.createElement('div');
    this.el.className = 'prod-cards';
  }

  update(): void {
    if (!settings.prodCards) {
      this.el.style.display = 'none';
      return;
    }
    const kinds = [...MILITARY, ...(settings.prodCardsEco ? OTHER : [])].filter((k) => this.ctrl.ownBuildings(k).length > 0);
    this.el.style.display = kinds.length ? 'flex' : 'none';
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
      const size = c.military ? settings.prodCardSize : settings.prodCardEcoSize;
      const open = list.some((b) => b.id === shown);
      const key = `${lit}|${queued}|${housed}|${list.length}|${open}|${size}`;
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
      c.count.textContent = list.length > 1 ? `×${list.length}` : '';
      c.warn.textContent = housed ? '👥' : '';
      c.badge.textContent = queued > 1 ? String(queued) : '';
    }
  }

  private rebuild(kinds: BuildingKind[]): void {
    this.el.innerHTML = '';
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
      this.el.appendChild(el);
      return {
        kind,
        military,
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
