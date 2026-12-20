// TC-kort vid vänsterkanten: ett kort per eget stadshus, och bredvid det knapparna för lediga villagers och armén
// (under dem genvägskorten för produktionsbyggnader, se prodCards.ts).
// Enkeltryck = markera stadshuset (markerade enheter avmarkeras), dubbeltryck = kameran till stadshuset (cyklar).
// Korten reagerar när tummen landar (inte när den lyfts), så att trycket inte tappas om tummen glider.
// Ramen är segmenterad: segmenten tänds när villagern blir klar, i samlingsplatsens färg
// (trä grön, sten grå, guld gul, mat röd, manuell punkt isblå). Dämpad när auto-produktionen är av.
// Färgen är aldrig enda kännetecknet: ikonen i hörnet visar resursen (🚩 för manuell punkt).

import { settings } from '../settings';
import { RESOURCES, UNIT_TYPES, TECHS, MANUAL_RALLY_COLOR, TOWN_CENTER_ICON, canAfford } from '../sim/defs';
import type { Controller } from '../game/controller';
import { PLAYER, describeUnits } from '../game/controller';
import { notify } from '../game/notices';
import { ProdCards } from './prodCards';

/** Håll inne så länge på knappen för lediga villagers = alla lediga. */
const HOLD_MS = 500;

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
  private readonly wrap: HTMLDivElement;
  private readonly host: HTMLDivElement;
  private cards: Card[] = [];
  private lastTap = { id: 0, at: -1e9 };
  private readonly idle: IdleButton;
  private readonly army: ArmyButton;
  private readonly prod: ProdCards;

  constructor(parent: HTMLElement, private readonly ctrl: Controller) {
    this.wrap = document.createElement('div');
    this.wrap.className = 'tc-wrap';
    this.host = document.createElement('div');
    this.host.className = 'tc-cards';
    this.idle = new IdleButton(ctrl);
    this.army = new ArmyButton(ctrl);
    this.prod = new ProdCards(ctrl);
    // Till höger om TC-korten: raden med 💤/⚔️ och under den genvägskorten för produktionsbyggnader.
    const side = document.createElement('div');
    side.className = 'tc-side';
    const row = document.createElement('div');
    row.className = 'tc-row';
    row.append(this.idle.el, this.army.el);
    side.append(row, this.prod.el);
    this.wrap.append(this.host, side);
    parent.appendChild(this.wrap);
  }

  update(): void {
    this.wrap.style.setProperty('--tc-size', `${settings.tcCardSize}px`);
    this.idle.update();
    this.army.update();
    this.prod.update();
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
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.onTap(id, e.timeStamp);
      });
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

/**
 * Knapp för lediga villagers (som i AoE2). Tryck = nästa lediga villager och kameran dit (cyklar),
 * håll inne = alla lediga. Siffran visar hur många som står still; knappen är blek när ingen gör det.
 */
class IdleButton {
  readonly el: HTMLButtonElement;
  private readonly count: HTMLSpanElement;
  private holdTimer: number | null = null;
  private key = '';

  constructor(private readonly ctrl: Controller) {
    this.el = document.createElement('button');
    this.el.className = 'idle-btn';
    this.el.innerHTML = `<span class="icon">${UNIT_TYPES.villager.icon}</span><span class="zzz">💤</span><span class="badge"></span>`;
    this.count = this.el.querySelector<HTMLSpanElement>('.badge')!;
    const cancel = () => {
      if (this.holdTimer !== null) clearTimeout(this.holdTimer);
      this.holdTimer = null;
    };
    this.el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!this.ctrl.nextIdleVillager()) {
        notify('Inga lediga villagers');
        return;
      }
      navigator.vibrate?.(8);
      cancel();
      this.holdTimer = window.setTimeout(() => {
        this.holdTimer = null;
        const n = this.ctrl.selectAllIdleVillagers();
        if (n > 1) notify(`${n} lediga villagers markerade`);
        navigator.vibrate?.(15);
      }, HOLD_MS);
    });
    this.el.addEventListener('pointerup', cancel);
    this.el.addEventListener('pointercancel', cancel);
    this.el.addEventListener('pointerleave', cancel);
  }

  update(): void {
    this.el.style.display = settings.idleButton ? 'block' : 'none';
    if (!settings.idleButton) return;
    const n = this.ctrl.idleVillagers().length;
    const key = String(n);
    if (key === this.key) return;
    this.key = key;
    this.count.textContent = n > 0 ? String(n) : '';
    this.el.classList.toggle('none', n === 0);
  }
}

/**
 * Arméknapp (ersätter kontrollgrupperna): tryck = markera alla egna soldater, dubbeltryck = markera
 * och flytta kameran till armén. Siffran visar hur många soldater det finns; blek när det inte finns några.
 */
class ArmyButton {
  readonly el: HTMLButtonElement;
  private readonly count: HTMLSpanElement;
  private lastTap = -1e9;
  private key = '';

  constructor(private readonly ctrl: Controller) {
    this.el = document.createElement('button');
    this.el.className = 'idle-btn army-btn';
    this.el.innerHTML = '<span class="icon">⚔️</span><span class="badge"></span>';
    this.count = this.el.querySelector<HTMLSpanElement>('.badge')!;
    this.el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const double = e.timeStamp - this.lastTap <= settings.doubleTapTime * 1000;
      this.lastTap = double ? -1e9 : e.timeStamp;
      const army = this.ctrl.armyUnits();
      if (army.length === 0) {
        notify('Ingen armé');
        return;
      }
      this.ctrl.selectArmy(double);
      if (!double) notify(`Armé: ${describeUnits(army)}`);
      navigator.vibrate?.(8);
    });
  }

  update(): void {
    this.el.style.display = settings.armyButton ? 'block' : 'none';
    if (!settings.armyButton) return;
    const army = this.ctrl.armyUnits();
    const selected = army.length > 0 && army.every((u) => this.ctrl.selection.has(u.id));
    const key = `${army.length}|${selected}`;
    if (key === this.key) return;
    this.key = key;
    this.count.textContent = army.length > 0 ? String(army.length) : '';
    this.el.classList.toggle('none', army.length === 0);
    this.el.classList.toggle('active', selected);
  }
}
