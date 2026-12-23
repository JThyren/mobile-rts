// 👨‍🌾 Bara villagers (ägarens önskan): markera villagers med en box utan att soldaterna följer med,
// t.ex. för att springa undan med dem medan armén står kvar och slåss.
// - Håll inne medan en annan tumme boxar = boxen tar bara villagers.
// - Snabbt tryck = nästa box tar bara villagers (tryck igen = av).
// - Snabbt tryck efter en box som valde bort villagers (soldatprioriteten) = byt till dem.
// - Korshårslägena: dra från knappen = boxen vid korshåret, som från box-ytan, men bara villagers.

import { settings, crosshairScheme } from '../settings';
import { UNIT_TYPES } from '../sim/defs';
import type { World } from '../sim/world';
import type { Controller } from '../game/controller';
import { PLAYER } from '../game/controller';
import type { BoxSelect } from '../input/boxSelect';
import { TAP_MAX_MOVE_PX } from '../input/zones';
import { bottomOf, topOf, place } from './thumbButtons';

/** Längre än så är ett håll, inte ett tryck. Räknas på händelsernas egna tider, så att en seg bildruta inte gör ett tryck till ett håll. */
const TAP_MS = 350;

export class VillagerBoxButton {
  private readonly el: HTMLButtonElement;
  private readonly label: HTMLSpanElement;
  private readonly badge: HTMLSpanElement;
  /** Tummen på knappen. boxing = den drar boxen själv (korshårslägena). */
  private press: { ev: PointerEvent; moved: number; boxing: boolean; used: boolean } | null = null;

  constructor(host: HTMLElement, private readonly ctrl: Controller, private readonly box: BoxSelect, private readonly world: () => World) {
    this.el = document.createElement('button');
    this.el.className = 'thumb-btn villager-btn';
    this.el.setAttribute('aria-label', 'Boxa bara villagers');
    this.el.innerHTML = `<span class="icon">${UNIT_TYPES.villager.icon}</span><span class="label"></span><span class="badge"></span>`;
    this.label = this.el.querySelector<HTMLSpanElement>('.label')!;
    this.badge = this.el.querySelector<HTMLSpanElement>('.badge')!;
    host.append(this.el);
    this.el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.press) return;
      this.el.setPointerCapture(e.pointerId);
      this.press = { ev: e, moved: 0, boxing: false, used: false };
      this.ctrl.villagerBoxHeld = true;
      navigator.vibrate?.(6);
    });
    this.el.addEventListener('pointermove', (e) => {
      const p = this.press;
      if (!p || e.pointerId !== p.ev.pointerId) return;
      p.moved = Math.max(p.moved, Math.hypot(e.clientX - p.ev.clientX, e.clientY - p.ev.clientY));
      // Boxen börjar först när tummen dras, så att en stilla tumme på knappen inte räknas som ett håll (anfall-gå).
      if (!p.boxing && !p.used && p.moved >= settings.padBoxMin && crosshairScheme() && !this.box.active) {
        p.boxing = true;
        this.box.down(p.ev);
      }
      if (p.boxing) this.box.move(e);
    });
    const end = (e: PointerEvent) => {
      const p = this.press;
      if (!p || e.pointerId !== p.ev.pointerId) return;
      if (p.boxing) {
        const res = this.box.up(e);
        if (res.type === 'box') this.ctrl.selectRect(res.rect);
        this.ctrl.setHover(null);
      } else if (e.type === 'pointerup' && !p.used && p.moved <= TAP_MAX_MOVE_PX * 2 && e.timeStamp - p.ev.timeStamp <= TAP_MS) {
        this.ctrl.tapVillagerBox();
      }
      this.release();
    };
    this.el.addEventListener('pointerup', end);
    this.el.addEventListener('pointercancel', end);
  }

  private release(): void {
    this.press = null;
    this.ctrl.villagerBoxHeld = false;
  }

  update(): void {
    // En box ritades medan knappen hölls: då är det inte ett tryck när den släpps.
    if (this.press && this.ctrl.hover.size > 0) this.press.used ||= !this.press.boxing;
    const w = this.world();
    // Stridslabbets uppställning (klockan står på 0): ingen att boxa än.
    const setup = w.mode === 'battle' && w.time === 0;
    let show =
      settings.villagerBoxButton && !setup && !this.ctrl.ghost && w.units.some((u) => u.owner === PLAYER && u.kind === 'villager' && u.garrisonedIn === null && u.hp > 0);
    const size = settings.villagerBoxSize;
    let center = settings.villagerBoxY * window.innerHeight;
    let shift = 0;
    // Medan tummen håller knappen står den still, även om fältet under den ändras.
    if (this.press) return this.paint();
    if (show) {
      // Ovanför åtgärdsfältet. Når den då upp till ⊘ eller ⇧ hamnar den bredvid dem.
      const top = (settings.tcCards ? Math.max(bottomOf('.tc-cards'), bottomOf('.tc-row')) : bottomOf('.tc-wrap')) + 8;
      const bottom = Math.min(topOf('.overlay .action-bar'), topOf('.queue-row')) - 8;
      center = Math.min(Math.max(center, top + size / 2), bottom - size / 2);
      if (center - size / 2 < top) show = false;
      for (const sel of ['.deselect-btn', '.queue-btn']) {
        const el = document.querySelector<HTMLElement>(sel);
        if (!el || el.style.display === 'none') continue;
        const r = el.getBoundingClientRect();
        if (r.bottom + 4 > center - size / 2 && r.top - 4 < center + size / 2) shift = Math.max(shift, r.right);
      }
    }
    this.el.style.left = shift ? `${shift + 8}px` : '';
    place(this.el, show, size, center);
    if (!show) this.ctrl.villagerBoxArmed = false;
    this.paint();
  }

  private paint(): void {
    const n = this.press || this.ctrl.villagerBoxArmed ? 0 : this.ctrl.leftOutVillagers().length;
    this.el.classList.toggle('on', this.ctrl.villagerBox);
    this.el.classList.toggle('swap', n > 0);
    const badge = n ? String(n) : '';
    if (this.badge.textContent !== badge) this.badge.textContent = badge;
    const label = n ? 'Byt till' : this.ctrl.villagerBox ? 'Boxa!' : 'Villagers';
    if (this.label.textContent !== label) this.label.textContent = label;
  }
}
