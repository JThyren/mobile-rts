// Kontrollgrupper (som Ctrl+1 / 1 / 1 1 i AoE2), anpassade för tummen:
// - Tryck på en tom plats med något markerat = spara gruppen.
// - Tryck på en sparad grupp = markera den. Dubbeltryck = markera och flytta kameran dit.
// - Håll inne = spara om med det som är markerat (inget markerat = töm).
// Platserna ligger till höger under klockan (eller till vänster, inställning).

import { settings } from '../settings';
import { UNIT_TYPES, BUILDING_TYPES, TOWN_CENTER_ICON, type UnitKind } from '../sim/defs';
import type { Controller } from '../game/controller';
import { notify } from '../game/notices';

interface Slot {
  el: HTMLButtonElement;
  icon: HTMLSpanElement;
  count: HTMLSpanElement;
  key: string;
}

export class ControlGroups {
  private readonly host: HTMLDivElement;
  private slots: Slot[] = [];
  private holdTimer: number | null = null;
  private held = false;
  private lastTap = { i: -1, at: -1e9 };

  constructor(parent: HTMLElement, private readonly ctrl: Controller) {
    this.host = document.createElement('div');
    this.host.className = 'control-groups';
    parent.appendChild(this.host);
  }

  private rebuild(n: number): void {
    this.host.innerHTML = '';
    this.slots = [];
    for (let i = 0; i < n; i++) {
      const el = document.createElement('button');
      el.className = 'group-slot';
      const num = document.createElement('span');
      num.className = 'num';
      num.textContent = String(i + 1);
      const icon = document.createElement('span');
      icon.className = 'icon';
      const count = document.createElement('span');
      count.className = 'count';
      el.append(num, icon, count);
      this.bind(el, i);
      this.host.appendChild(el);
      this.slots.push({ el, icon, count, key: '' });
    }
  }

  private bind(el: HTMLButtonElement, i: number): void {
    const cancel = () => {
      if (this.holdTimer !== null) clearTimeout(this.holdTimer);
      this.holdTimer = null;
    };
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // pekaren finns inte längre (t.ex. syntetiska händelser i tester)
      }
      this.held = false;
      cancel();
      this.holdTimer = window.setTimeout(() => {
        // Håll inne: spara om (eller töm).
        this.holdTimer = null;
        this.held = true;
        notify(this.ctrl.assignGroup(i));
        navigator.vibrate?.([10, 30, 10]);
      }, settings.groupHoldTime * 1000);
    });
    el.addEventListener('pointerup', (e) => {
      e.preventDefault();
      const wasHold = this.held;
      cancel();
      this.held = false;
      if (wasHold) return;
      this.tap(i, e.timeStamp);
    });
    el.addEventListener('pointercancel', () => {
      cancel();
      this.held = false;
    });
  }

  private tap(i: number, now: number): void {
    const { units, structure } = this.ctrl.groupMembers(i);
    if (units.length === 0 && !structure) {
      // Tom plats: spara det som är markerat.
      if (this.ctrl.selection.size > 0 || this.ctrl.shownStructureId() !== null) {
        notify(this.ctrl.assignGroup(i));
        navigator.vibrate?.(8);
      } else {
        notify(`Grupp ${i + 1}: markera något och tryck här för att spara`);
      }
      this.lastTap = { i: -1, at: -1e9 };
      return;
    }
    const double = this.lastTap.i === i && now - this.lastTap.at <= settings.doubleTapTime * 1000;
    this.ctrl.recallGroup(i, double || settings.groupJumpOnTap);
    this.lastTap = double ? { i: -1, at: -1e9 } : { i, at: now };
    navigator.vibrate?.(6);
  }

  update(): void {
    const n = settings.controlGroups;
    this.host.style.display = n > 0 ? 'grid' : 'none';
    if (n <= 0) return;
    if (this.slots.length !== n) this.rebuild(n);
    const size = settings.groupSize;
    this.host.style.setProperty('--slot', `${size}px`);
    this.host.style.gridTemplateColumns = `repeat(${Math.min(n, settings.groupColumns)}, ${size}px)`;
    // Höger: under klockan (som står under minikartan). Vänster: under stadshuskorten.
    const left = settings.groupSide === 'left';
    const anchor = document.querySelector<HTMLElement>(left ? '.tc-cards' : '.age-clock');
    const r = anchor && anchor.offsetParent ? anchor.getBoundingClientRect() : null;
    const top = r && r.height > 0 ? r.bottom + 8 : 70;
    this.host.style.top = `${top}px`;
    this.host.classList.toggle('left', left);

    const selected = this.ctrl.selection;
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      const { units, structure } = this.ctrl.groupMembers(i);
      let icon = '';
      let count = '';
      if (units.length > 0) {
        const counts = new Map<UnitKind, number>();
        for (const u of units) counts.set(u.kind, (counts.get(u.kind) ?? 0) + 1);
        const top = [...counts].sort((a, b) => b[1] - a[1])[0][0];
        icon = UNIT_TYPES[top].icon;
        count = units.length > 1 ? String(units.length) : '';
      } else if (structure) {
        icon = structure.kind === 'townCenter' ? TOWN_CENTER_ICON : BUILDING_TYPES[structure.kind].icon;
      }
      const active =
        (units.length > 0 && units.every((u) => selected.has(u.id) || u.garrisonedIn !== null) && units.some((u) => selected.has(u.id))) ||
        (!!structure && this.ctrl.shownStructureId() === structure.id);
      const key = `${icon}|${count}|${active}`;
      if (key === s.key) continue;
      s.key = key;
      s.icon.textContent = icon;
      s.count.textContent = count;
      s.el.classList.toggle('empty', !icon);
      s.el.classList.toggle('active', active);
    }
  }
}
