// TC-kort vid vänsterkanten: ett kort per eget stadshus.
// Enkeltryck = stadshusets panel (enhetsmarkeringen ligger kvar), dubbeltryck = kameran till stadshuset (cyklar).
// Ramen är segmenterad: segmenten tänds när villagern blir klar, i samlingsplatsens färg
// (trä grön, sten grå, guld gul, mat röd, manuell punkt isblå). Dämpad när auto-produktionen är av.
// Färgen är aldrig enda kännetecknet: ikonen i hörnet visar resursen (🚩 för manuell punkt).

import { settings } from '../settings';
import { RESOURCES, UNIT_TYPES, TECHS, MANUAL_RALLY_COLOR, TOWN_CENTER_ICON, canAfford } from '../sim/defs';
import type { Controller } from '../game/controller';
import { PLAYER } from '../game/controller';

const SEGMENTS = 12;
/** Ramens längd i SVG-enheter (pathLength), delad i SEGMENTS lika delar med ett glapp i varje. */
const PATH = 120;
const SEG = PATH / SEGMENTS;
const GAP = 2.2;

interface Card {
  id: number;
  el: HTMLButtonElement;
  lit: SVGRectElement;
  track: SVGRectElement;
  rally: HTMLSpanElement;
  warn: HTMLSpanElement;
  badge: HTMLSpanElement;
  key: string;
}

export class TcCards {
  private readonly host: HTMLDivElement;
  private cards: Card[] = [];
  private lastTap = { id: 0, at: -1e9 };

  constructor(parent: HTMLElement, private readonly ctrl: Controller) {
    this.host = document.createElement('div');
    this.host.className = 'tc-cards';
    parent.appendChild(this.host);
  }

  update(): void {
    this.host.style.display = settings.tcCards ? 'flex' : 'none';
    if (!settings.tcCards) return;
    const world = this.ctrl.world_();
    const tcs = world.townCenters(PLAYER);
    if (tcs.map((t) => t.id).join(',') !== this.cards.map((c) => c.id).join(',')) this.rebuild(tcs.map((t) => t.id));
    const shown = this.ctrl.shownStructureId();
    const pop = this.ctrl.pop();
    for (const c of this.cards) {
      const st = world.queueOf(c.id);
      const color = st.rally ? MANUAL_RALLY_COLOR : st.autoRally ? RESOURCES[st.autoRally].color : null;
      const first = st.queue[0];
      const time = first ? (first.unit ? UNIT_TYPES[first.unit].trainTime : TECHS[first.tech!].time) : 1;
      const lit = first ? Math.min(SEGMENTS, Math.floor((st.progress / time) * SEGMENTS)) : 0;
      // Varför står auto still? 👥 = fullt (bygg hus), 🍖 = saknar mat.
      const warn = st.auto && !first ? (pop.used >= pop.cap ? '👥' : !canAfford(this.ctrl.stock(), UNIT_TYPES.villager.cost) ? '🍖' : '') : '';
      const rallyIcon = st.rally ? '🚩' : st.autoRally ? RESOURCES[st.autoRally].icon : '';
      const key = `${color}|${lit}|${st.auto}|${warn}|${rallyIcon}|${st.queue.length}|${shown === c.id}`;
      if (key === c.key) continue;
      c.key = key;
      const css = color === null ? '#ffffff' : `#${color.toString(16).padStart(6, '0')}`;
      c.el.style.setProperty('--tc', css);
      c.el.classList.toggle('off', !st.auto);
      c.el.classList.toggle('open', shown === c.id);
      c.el.style.setProperty('--dim', String(st.auto ? 1 : settings.rallyDim));
      // Manuell punkt: streckad ram (mönster utöver färgen).
      c.track.setAttribute('stroke-dasharray', st.rally ? `${SEG / 2 - GAP} ${GAP}` : `${SEG - GAP} ${GAP}`);
      const dash: string[] = [];
      for (let i = 0; i < lit; i++) dash.push(`${SEG - GAP} ${GAP}`);
      dash.push(`0 ${PATH}`);
      c.lit.setAttribute('stroke-dasharray', dash.join(' '));
      c.rally.textContent = rallyIcon;
      c.warn.textContent = warn;
      c.badge.textContent = st.queue.length > 1 ? String(st.queue.length) : '';
    }
  }

  private rebuild(ids: number[]): void {
    this.host.innerHTML = '';
    this.cards = ids.map((id) => {
      const el = document.createElement('button');
      el.className = 'tc-card';
      el.innerHTML = `
        <svg viewBox="0 0 64 64" aria-hidden="true">
          <rect class="tc-track" x="3" y="3" width="58" height="58" rx="13" pathLength="${PATH}" />
          <rect class="tc-lit" x="3" y="3" width="58" height="58" rx="13" pathLength="${PATH}" />
        </svg>
        <span class="icon">${TOWN_CENTER_ICON}</span>
        <span class="tc-auto">🔁</span>
        <span class="tc-rally"></span>
        <span class="tc-warn"></span>
        <span class="badge"></span>`;
      el.addEventListener('click', (e) => this.onTap(id, e.timeStamp));
      this.host.appendChild(el);
      return {
        id,
        el,
        lit: el.querySelector<SVGRectElement>('.tc-lit')!,
        track: el.querySelector<SVGRectElement>('.tc-track')!,
        rally: el.querySelector<HTMLSpanElement>('.tc-rally')!,
        warn: el.querySelector<HTMLSpanElement>('.tc-warn')!,
        badge: el.querySelector<HTMLSpanElement>('.badge')!,
        key: '',
      };
    });
  }

  private onTap(id: number, now: number): void {
    if (this.lastTap.id === id && now - this.lastTap.at < settings.tcDoubleTap) {
      // Dubbeltryck: kameran dit. Panelen från första trycket får stå kvar öppen.
      this.lastTap.at = -1e9;
      if (this.ctrl.shownStructureId() !== id) this.ctrl.openTownCenter(id);
      this.ctrl.cycleTownCenter(id);
      return;
    }
    this.lastTap = { id, at: now };
    this.ctrl.openTownCenter(id);
  }
}
