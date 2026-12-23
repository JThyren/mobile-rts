// TC-kort vid vänsterkanten: ett stort kort för alla egna stadshus. Bredvid det två rader små knappar:
// överst lediga villagers och snabbvalen 1–3, underst (vid kortets nedre hörn) armén och genvägskorten
// för produktionsbyggnader (se prodCards.ts).
// Tryck = alla stadshus, sedan ett i taget (cyklar), dubbeltryck = kameran till stadshuset som visas.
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


const SEGMENTS = 12;
/** Ramens längd i SVG-enheter (pathLength), delad i SEGMENTS lika delar med ett glapp i varje. */
const PATH = 120;
const SEG = PATH / SEGMENTS;
const GAP = 2.2;
/** Så många snabbval finns som mest (⚙ Stadshus → Snabbval: antal knappar). */
const MAX_HOTKEYS = 4;
/** Där värderaden mitt på skärmen slutar, räknat från TC-kortets överkant (px, se .info-bars i style.css). */
const INFO_BAR_BOTTOM = 70;
/** Så långt (px) får tummen glida på ett snabbval och ändå räknas som ett tryck. */
const HOTKEY_SLOP = 28;

interface Card {
  el: HTMLButtonElement;
  lit: SVGRectElement;
  track: SVGRectElement;
  rally: HTMLSpanElement;
  warn: HTMLSpanElement;
  /** "×3" = antal stadshus, "2/3" = vilket som visas när man cyklar. */
  count: HTMLSpanElement;
  badge: HTMLSpanElement;
  key: string;
}

export class TcCards {
  private readonly wrap: HTMLDivElement;
  private readonly host: HTMLDivElement;
  /** Ett enda kort för alla stadshus (ägarens önskan). Finns inget stadshus syns inget kort. */
  private card: Card | null = null;
  private lastTapAt = -1e9;
  private readonly idle: IdleButton;
  private readonly army: ArmyButton;
  private readonly hotkeys: HotkeyButton[];
  private readonly prod: ProdCards;

  private mid = '';

  constructor(private readonly parent: HTMLElement, private readonly ctrl: Controller) {
    this.wrap = document.createElement('div');
    this.wrap.className = 'tc-wrap';
    this.host = document.createElement('div');
    this.host.className = 'tc-cards';
    this.idle = new IdleButton(ctrl);
    this.army = new ArmyButton(ctrl);
    this.prod = new ProdCards(ctrl);
    this.hotkeys = Array.from({ length: MAX_HOTKEYS }, (_, i) => new HotkeyButton(ctrl, i));
    // Till höger om TC-kortet: 💤 och snabbvalen överst, ⚔️ och genvägskorten under.
    const side = document.createElement('div');
    side.className = 'tc-side';
    const row = document.createElement('div');
    row.className = 'tc-row';
    row.append(this.idle.el, ...this.hotkeys.map((h) => h.el));
    const low = document.createElement('div');
    low.className = 'tc-low';
    low.append(this.army.el, this.prod.el);
    side.append(row, low);
    this.wrap.append(this.host, side);
    parent.appendChild(this.wrap);
  }

  update(): void {
    this.wrap.style.setProperty('--tc-size', `${settings.tcCardSize}px`);
    this.wrap.style.setProperty('--side-size', `${settings.sideBtnSize}px`);
    // Arméknappens nederkant i linje med TC-kortets (om kortet syns), och inget in under minikartan till höger.
    const tcShown = settings.tcCards && this.ctrl.world_().townCenters(PLAYER).length > 0;
    const lowTop = Math.max(settings.sideBtnSize + 8, tcShown ? settings.tcCardSize - settings.sideBtnSize : 0);
    this.wrap.style.setProperty('--low-top', `${lowTop}px`);
    // Genvägskorten börjar under raden med värden mitt på skärmen (de når in dit när man har många byggnader).
    this.wrap.style.setProperty('--cards-drop', `${Math.max(0, INFO_BAR_BOTTOM - lowTop)}px`);
    // Markeringstexten, värdena och notiserna centreras mellan snabbvalen och minikartan, så att de inte hamnar under knapparna.
    const small = (settings.idleButton ? 1 : 0) + Math.min(MAX_HOTKEYS, settings.hotkeySlots);
    const left = (tcShown ? settings.tcCardSize + 10 : 0) + small * (settings.sideBtnSize + 8);
    const right = settings.minimap ? settings.minimapSize + 12 : 0;
    const mid = `${left}|${right}`;
    if (mid !== this.mid) {
      this.mid = mid;
      const l = `max(10px, env(safe-area-inset-left)) + ${left}px`;
      const r = `max(10px, env(safe-area-inset-right)) + ${right}px`;
      this.parent.style.setProperty('--mid-x', `calc((${l} + 100vw - (${r})) / 2)`);
      this.parent.style.setProperty('--mid-w', `calc(100vw - (${l}) - (${r}))`);
    }
    this.wrap.style.setProperty('--right-clear', `${settings.minimap ? settings.minimapSize + 12 : 0}px`);
    this.idle.update();
    for (const h of this.hotkeys) h.update();
    this.army.update();
    this.prod.update();
    this.host.style.display = settings.tcCards ? 'flex' : 'none';
    if (!settings.tcCards) return;
    const world = this.ctrl.world_();
    const tcs = world.townCenters(PLAYER);
    if (!tcs.length) {
      if (this.card) this.host.innerHTML = '';
      this.card = null;
      return;
    }
    const c = (this.card ??= this.build());
    const shownIds = this.ctrl.shownStructureIds();
    const open = tcs.filter((t) => shownIds.includes(t.id));
    // Ett enskilt stadshus visas (man cyklar mellan dem): kortet visar just det. Annars alla tillsammans.
    const one = open.length === 1 ? open[0] : null;
    const list = one ? [one] : tcs;
    const pop = this.ctrl.pop();
    let best = 0;
    let queued = 0;
    let auto = false;
    let warn = '';
    const rallies = new Set<string>();
    let color: number | null = null;
    for (const t of list) {
      const st = world.queueOf(t.id);
      queued += st.queue.length;
      auto ||= st.auto;
      const first = st.queue[0];
      if (first) best = Math.max(best, st.progress / (first.unit ? UNIT_TYPES[first.unit].trainTime : TECHS[first.tech!].time));
      // Varför står auto still? 👥 = fullt (bygg hus), 🍖 = saknar mat.
      if (st.auto && !first && !warn) warn = pop.used >= pop.cap ? '👥' : !canAfford(this.ctrl.stock(), UNIT_TYPES.villager.cost) ? '🍖' : '';
      rallies.add(st.rally ? '🚩' : st.autoRally ? RESOURCES[st.autoRally].icon : '');
      if (color === null) color = st.rally ? MANUAL_RALLY_COLOR : st.autoRally ? RESOURCES[st.autoRally].color : null;
    }
    // Olika samlingsplatser: 🔀 och vit ram.
    const mixed = rallies.size > 1;
    const rallyIcon = mixed ? '🔀' : [...rallies][0];
    if (mixed) color = null;
    const manual = !mixed && rallyIcon === '🚩';
    const lit = queued ? Math.min(SEGMENTS, Math.floor(best * SEGMENTS)) : 0;
    const count = tcs.length > 1 ? (one ? `${tcs.indexOf(one) + 1}/${tcs.length}` : `×${tcs.length}`) : '';
    const key = `${color}|${lit}|${auto}|${warn}|${rallyIcon}|${queued}|${open.length > 0}|${count}`;
    if (key === c.key) return;
    c.key = key;
    const css = color === null ? '#ffffff' : `#${color.toString(16).padStart(6, '0')}`;
    c.el.style.setProperty('--tc', css);
    c.el.classList.toggle('off', !auto);
    c.el.classList.toggle('open', open.length > 0);
    c.el.style.setProperty('--dim', String(auto ? 1 : settings.rallyDim));
    // Manuell punkt: streckad ram (mönster utöver färgen).
    c.track.setAttribute('stroke-dasharray', manual ? `${SEG / 2 - GAP} ${GAP}` : `${SEG - GAP} ${GAP}`);
    const dash: string[] = [];
    for (let i = 0; i < lit; i++) dash.push(`${SEG - GAP} ${GAP}`);
    dash.push(`0 ${PATH}`);
    c.lit.setAttribute('stroke-dasharray', dash.join(' '));
    c.rally.textContent = rallyIcon;
    c.warn.textContent = warn;
    c.count.textContent = count;
    c.badge.textContent = queued > 1 ? String(queued) : '';
  }

  private build(): Card {
    this.host.innerHTML = '';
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
      <span class="tc-count"></span>
      <span class="badge"></span>`;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.onTap(e.timeStamp);
    });
    this.host.appendChild(el);
    return {
      el,
      lit: el.querySelector<SVGRectElement>('.tc-lit')!,
      track: el.querySelector<SVGRectElement>('.tc-track')!,
      rally: el.querySelector<HTMLSpanElement>('.tc-rally')!,
      warn: el.querySelector<HTMLSpanElement>('.tc-warn')!,
      count: el.querySelector<HTMLSpanElement>('.tc-count')!,
      badge: el.querySelector<HTMLSpanElement>('.badge')!,
      key: '',
    };
  }

  /**
   * Tryck: alla stadshus, sedan ett i taget (för att sätta olika samlingsplatser), sedan alla igen.
   * Dubbeltryck: kameran till stadshuset som visas (första trycket har redan bytt markering).
   */
  private onTap(now: number): void {
    if (now - this.lastTapAt < settings.tcDoubleTap) {
      this.lastTapAt = -1e9;
      this.ctrl.lookAtTownCenter();
      return;
    }
    this.lastTapAt = now;
    this.ctrl.openTownCenters();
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
      }, settings.idleHoldTime * 1000);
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
 * Arméknapp: tryck = markera alla egna soldater, dubbeltryck = markera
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

/**
 * Snabbval (grå knapp, ägarens önskan): håll inne med enheter markerade = de sparas på knappen.
 * Tryck = markera dem, dubbeltryck = också kameran dit. Trycket gäller när tummen lyfts, så att
 * markeringen finns kvar medan man håller. Visar vanligaste enheten och antalet som lever.
 */
class HotkeyButton {
  readonly el: HTMLButtonElement;
  private readonly icon: HTMLSpanElement;
  private readonly count: HTMLSpanElement;
  private pointer: number | null = null;
  private timer = 0;
  private lastTap = -1e9;
  private key = '';

  constructor(private readonly ctrl: Controller, private readonly slot: number) {
    this.el = document.createElement('button');
    this.el.className = 'idle-btn hotkey-btn';
    this.el.setAttribute('aria-label', `Snabbval ${slot + 1}`);
    this.el.innerHTML = `<span class="hold"></span><span class="icon"></span><span class="num">${slot + 1}</span><span class="badge"></span>`;
    this.icon = this.el.querySelector<HTMLSpanElement>('.icon')!;
    this.count = this.el.querySelector<HTMLSpanElement>('.badge')!;
    let sx = 0;
    let sy = 0;
    const stop = () => {
      this.pointer = null;
      window.clearTimeout(this.timer);
      this.el.classList.remove('holding');
    };
    this.el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      stop();
      this.pointer = e.pointerId;
      sx = e.clientX;
      sy = e.clientY;
      this.el.setPointerCapture(e.pointerId);
      // Inget markerat: då finns inget att spara, och även ett långt tryck är ett vanligt tryck.
      if (this.ctrl.selectedUnits().length === 0) return;
      this.el.style.setProperty('--hold', `${settings.hotkeyHoldTime}s`);
      this.el.classList.add('holding');
      this.timer = window.setTimeout(() => {
        stop();
        const units = this.ctrl.bindHotkey(this.slot);
        if (!units.length) return;
        this.lastTap = -1e9;
        notify(`Snabbval ${this.slot + 1}: ${describeUnits(units)}`);
        navigator.vibrate?.(20);
      }, settings.hotkeyHoldTime * 1000);
    });
    const slid = (e: PointerEvent) => Math.hypot(e.clientX - sx, e.clientY - sy) > HOTKEY_SLOP;
    this.el.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.pointer && slid(e)) stop();
    });
    this.el.addEventListener('pointerup', (e) => {
      if (e.pointerId !== this.pointer) return;
      stop();
      this.onTap(e.timeStamp);
    });
    this.el.addEventListener('pointercancel', stop);
  }

  private onTap(now: number): void {
    const n = this.slot + 1;
    const units = this.ctrl.hotkeyUnits(this.slot);
    if (units.length === 0) {
      notify(`Snabbval ${n} är tomt: markera enheter och håll inne knappen`);
      return;
    }
    const double = now - this.lastTap <= settings.doubleTapTime * 1000;
    this.lastTap = double ? -1e9 : now;
    if (this.ctrl.selectHotkey(this.slot, double) === 0) notify(`Snabbval ${n}: alla är inne i en byggnad`);
    else navigator.vibrate?.(8);
  }

  update(): void {
    const show = this.slot < settings.hotkeySlots;
    this.el.style.display = show ? 'block' : 'none';
    if (!show) return;
    const units = this.ctrl.hotkeyUnits(this.slot);
    const counts = new Map<string, number>();
    for (const u of units) counts.set(UNIT_TYPES[u.kind].icon, (counts.get(UNIT_TYPES[u.kind].icon) ?? 0) + 1);
    let icon = '';
    for (const [k, v] of counts) if (!icon || v > counts.get(icon)!) icon = k;
    const active = units.length > 0 && units.length === this.ctrl.selection.size && units.every((u) => this.ctrl.selection.has(u.id));
    const key = `${icon}|${units.length}|${active}`;
    if (key === this.key) return;
    this.key = key;
    this.icon.textContent = icon;
    this.count.textContent = units.length ? String(units.length) : '';
    this.el.classList.toggle('empty', units.length === 0);
    this.el.classList.toggle('active', active);
  }
}
