// Åtgärdsfältet: i direkt-läget i nedre vänstra hörnet (ur vägen för synen), i korshårsläget ovanför box-ytan. Innehållet byts efter vad som är markerat,
// men platserna är alltid desamma. Ekonomi/Militär öppnar byggmenyn (solfjäder eller rad).

import { settings } from '../settings';
import {
  BUILDINGS_BY_CATEGORY, BUILDING_TYPES, RESOURCES, RESOURCE_KINDS, STANCES, STANCE_LIST, canAfford, missing,
  type BuildingCategory, type BuildingKind, type Cost, type Stance,
} from '../sim/defs';
import type { ActionMode, Controller } from '../game/controller';
import { padRect } from '../input/zones';

interface Slot {
  id?: string;
  icon: string;
  label: string;
  category?: BuildingCategory;
  action?: () => void;
}

const FAN_SPREAD = (124 * Math.PI) / 180;
/** Avstånd mellan byggnaderna i raden ovanför fältet. */
const ROW_SPACING = 78;
const FAN_MIN_RADIUS = 118;
const FAN_ITEM_SPACING = 70;
const PICK_RADIUS = 44;

export class ActionBar {
  private readonly bar: HTMLDivElement;
  private readonly menu: HTMLDivElement;
  private readonly summary: HTMLDivElement;
  private mode: ActionMode | null = null;
  private openCategory: BuildingCategory | null = null;
  private items: { el: HTMLButtonElement; kind: BuildingKind; x: number; y: number }[] = [];
  private dragPointer: number | null = null;
  private dragOrigin = { x: 0, y: 0 };
  private highlighted: BuildingKind | null = null;
  /** Hållningsraden är öppen. */
  private stanceOpen = false;
  /** Riv: första trycket gjordes då (två-tryck-skydd). */
  private deleteArmedAt = -1;

  constructor(host: HTMLElement, private readonly ctrl: Controller) {
    this.bar = document.createElement('div');
    this.bar.className = 'action-bar';
    this.menu = document.createElement('div');
    this.menu.className = 'build-menu';
    this.summary = document.createElement('div');
    this.summary.className = 'selection-summary';
    host.append(this.bar, this.menu, this.summary);
  }

  update(): void {
    const mode = this.ctrl.actionMode();
    if (mode !== this.mode) {
      this.mode = mode;
      this.deleteArmedAt = -1;
      this.closeMenu();
      this.render();
    }
    this.bar.style.left = `max(12px, env(safe-area-inset-left))`;
    if (settings.controlScheme === 'direct') {
      this.bar.style.top = 'auto';
      this.bar.style.bottom = `max(12px, env(safe-area-inset-bottom))`;
    } else {
      this.bar.style.bottom = 'auto';
      this.bar.style.top = `${padRect().y0 + 8}px`;
    }
    const now = performance.now();
    if (this.deleteArmedAt >= 0 && now - this.deleteArmedAt > 2000) this.deleteArmedAt = -1;
    for (const b of this.bar.querySelectorAll<HTMLElement>('[data-id]')) {
      const id = b.dataset.id;
      const on = id === 'follow' ? this.ctrl.following !== null : id === 'delete' ? this.deleteArmedAt >= 0 : id === 'stance' ? this.stanceOpen : id === this.ctrl.armed;
      b.classList.toggle(id === 'delete' ? 'confirm' : 'armed', on);
    }
    // Hållningsknappen visar markeringens hållning.
    const stanceBtn = this.bar.querySelector<HTMLElement>('[data-id="stance"]');
    if (stanceBtn) {
      const st = this.ctrl.stance();
      const icon = st ? STANCES[st].icon : '⚖️';
      const label = st ? STANCES[st].name : 'Blandad';
      const iconEl = stanceBtn.querySelector('.icon')!;
      const labelEl = stanceBtn.querySelector('.label')!;
      if (iconEl.textContent !== icon) iconEl.textContent = icon;
      if (labelEl.textContent !== label) labelEl.textContent = label;
      if (this.stanceOpen) for (const el of this.menu.querySelectorAll<HTMLElement>('[data-stance]')) el.classList.toggle('hot', el.dataset.stance === st);
    }
    const s = this.ctrl.selectionSummary();
    const direct = settings.controlScheme === 'direct';
    // Byggmenyn: gråa byggnader som inte går att betala just nu.
    const stock = this.ctrl.stock();
    for (const it of this.items) it.el.classList.toggle('poor', !canAfford(stock, BUILDING_TYPES[it.kind].cost));
    if (this.ctrl.ghost) {
      const g = this.ctrl.ghost;
      const name = BUILDING_TYPES[g.kind].name;
      if (!g.affordable) this.summary.textContent = `${name}: saknar ${costText(missing(stock, BUILDING_TYPES[g.kind].cost))}`;
      else this.summary.textContent = direct ? `${name}: tryck där den ska stå, eller dra den och tryck 🔨` : `Placera: ${name}`;
    } else if (this.deleteArmedAt >= 0) {
      this.summary.textContent = 'Tryck 🗑️ igen för att riva';
    } else if (this.ctrl.armed) {
      const what = this.ctrl.armed === 'retreat' ? 'Reträtt' : 'Anfall-gå';
      this.summary.textContent = direct ? `${what}: tryck på kartan` : `${what}: sikta och tryck`;
    } else {
      this.summary.textContent = s;
    }
    this.summary.style.display = this.summary.textContent ? 'block' : 'none';
  }

  private slots(): Slot[] {
    switch (this.mode) {
      case 'villager':
        return [
          { icon: '🏠', label: 'Ekonomi', category: 'eco' },
          { icon: '🛡️', label: 'Militär', category: 'mil' },
          { icon: '🛖', label: 'Skydd', action: () => this.ctrl.seekShelter() },
          { icon: '✋', label: 'Stopp', action: () => this.ctrl.special('stop') },
          { icon: '⊘', label: 'Avmarkera', action: () => this.ctrl.deselect() },
        ];
      case 'soldier':
        return [
          { id: 'stance', icon: '🔥', label: 'Aggressiv', action: () => this.toggleStanceMenu() },
          { id: 'follow', icon: '🎥', label: 'Följ', action: () => this.ctrl.toggleFollow() },
          { icon: '✋', label: 'Stopp', action: () => this.ctrl.special('stop') },
          { icon: '⊘', label: 'Avmarkera', action: () => this.ctrl.deselect() },
        ];
      case 'building':
        return [
          { id: 'delete', icon: '🗑️', label: 'Riv', action: () => this.onDelete() },
          { icon: '⊘', label: 'Avmarkera', action: () => this.ctrl.deselect() },
        ];
      case 'ghost':
        return [{ icon: '✕', label: 'Avbryt', action: () => this.ctrl.cancelGhost() }];
      default:
        return [];
    }
  }

  private render(): void {
    this.bar.innerHTML = '';
    for (const slot of this.slots()) {
      const b = document.createElement('button');
      b.className = 'action-btn';
      if (slot.id) b.dataset.id = slot.id;
      b.innerHTML = `<span class="icon">${slot.icon}</span><span class="label">${slot.label}</span>`;
      if (slot.category) {
        const cat = slot.category;
        b.addEventListener('pointerdown', (e) => this.onCategoryDown(e, b, cat));
        b.addEventListener('pointermove', (e) => this.onCategoryMove(e));
        b.addEventListener('pointerup', (e) => this.onCategoryUp(e));
        b.addEventListener('pointercancel', () => (this.dragPointer = null));
      } else if (slot.action) {
        const act = slot.action;
        b.addEventListener('click', act);
      }
      this.bar.appendChild(b);
    }
  }

  private onDelete(): void {
    const now = performance.now();
    if (settings.deleteConfirm && this.deleteArmedAt < 0) {
      this.deleteArmedAt = now;
      navigator.vibrate?.(10);
      return;
    }
    this.deleteArmedAt = -1;
    this.ctrl.deleteSelectedBuilding();
  }

  // --- Hållning: en rad med tre val ovanför fältet ---

  private toggleStanceMenu(): void {
    if (this.stanceOpen) {
      this.closeMenu();
      return;
    }
    this.closeMenu();
    this.stanceOpen = true;
    const barRect = this.bar.getBoundingClientRect();
    STANCE_LIST.forEach((st: Stance, i) => {
      const def = STANCES[st];
      const el = document.createElement('button');
      el.className = 'build-item stance-item';
      el.dataset.stance = st;
      el.innerHTML = `<span class="icon">${def.icon}</span><span class="label">${def.name}</span>`;
      el.style.left = `${barRect.left + 31 + i * ROW_SPACING}px`;
      el.style.top = `${barRect.top - 48}px`;
      el.addEventListener('click', () => {
        this.ctrl.setStance(st);
        this.closeMenu();
      });
      this.menu.appendChild(el);
    });
    this.menu.style.display = 'block';
  }

  // --- Byggmeny: tryck för att öppna, eller håll och dra till en byggnad och släpp ---

  private onCategoryDown(e: PointerEvent, btn: HTMLButtonElement, cat: BuildingCategory): void {
    e.preventDefault();
    if (this.openCategory === cat) {
      this.closeMenu();
      return;
    }
    this.openMenu(btn, cat);
    this.dragPointer = e.pointerId;
    btn.setPointerCapture(e.pointerId);
    navigator.vibrate?.(6);
  }

  private onCategoryMove(e: PointerEvent): void {
    if (e.pointerId !== this.dragPointer) return;
    const moved = Math.hypot(e.clientX - this.dragOrigin.x, e.clientY - this.dragOrigin.y);
    let best: BuildingKind | null = null;
    if (moved > 30) {
      let bd = PICK_RADIUS;
      for (const it of this.items) {
        const d = Math.hypot(e.clientX - it.x, e.clientY - it.y);
        if (d < bd) {
          bd = d;
          best = it.kind;
        }
      }
    }
    if (best !== this.highlighted) {
      this.highlighted = best;
      for (const it of this.items) it.el.classList.toggle('hot', it.kind === best);
      if (best) navigator.vibrate?.(4);
    }
  }

  private onCategoryUp(e: PointerEvent): void {
    if (e.pointerId !== this.dragPointer) return;
    this.dragPointer = null;
    if (this.highlighted) this.choose(this.highlighted);
    // annars: menyn står kvar öppen så att man kan trycka på en byggnad
  }

  private openMenu(btn: HTMLButtonElement, cat: BuildingCategory): void {
    this.closeMenu();
    this.openCategory = cat;
    btn.classList.add('open');
    this.bar.classList.add('menu-open');
    const r = btn.getBoundingClientRect();
    const ox = r.left + r.width / 2;
    const oy = r.top + r.height / 2;
    this.dragOrigin = { x: ox, y: oy };
    const kinds = BUILDINGS_BY_CATEGORY[cat];
    // Fältet längst ner (direkt-läget): byggnaderna i en rad precis ovanför fältet, nära tummen.
    const bottom = settings.controlScheme === 'direct';
    const fan = !bottom && settings.buildMenuStyle === 'fan';
    const barRect = this.bar.getBoundingClientRect();

    kinds.forEach((kind, i) => {
      const def = BUILDING_TYPES[kind];
      const el = document.createElement('button');
      el.className = 'build-item';
      el.innerHTML = `<span class="icon">${def.icon}</span><span class="label">${def.name}</span><span class="cost">${costText(def.cost)}</span>`;
      let x: number;
      let y: number;
      if (fan) {
        // Bågen öppnar sig åt höger, mot skärmens mitt. Samma byggnad hamnar alltid i samma riktning.
        const n = kinds.length;
        const spread = n === 1 ? 0 : FAN_SPREAD * Math.min(1, (n - 1) / 4);
        const radius = n === 1 ? FAN_MIN_RADIUS : Math.max(FAN_MIN_RADIUS, ((n - 1) * FAN_ITEM_SPACING) / spread);
        const a = n === 1 ? 0 : -spread / 2 + (spread * i) / (n - 1);
        x = ox + Math.cos(a) * radius;
        y = Math.min(window.innerHeight - 36, Math.max(36, oy + Math.sin(a) * radius));
      } else if (bottom) {
        x = barRect.left + 31 + i * ROW_SPACING;
        y = barRect.top - 48;
      } else {
        x = 40 + i * 72;
        y = r.top - 48;
      }
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
      el.addEventListener('click', () => this.choose(kind));
      this.menu.appendChild(el);
      this.items.push({ el, kind, x, y });
    });
    this.menu.style.display = 'block';
  }

  private choose(kind: BuildingKind): void {
    this.closeMenu();
    this.ctrl.startGhost(kind);
    navigator.vibrate?.(10);
  }

  private closeMenu(): void {
    this.openCategory = null;
    this.stanceOpen = false;
    this.highlighted = null;
    this.items = [];
    this.menu.innerHTML = '';
    this.menu.style.display = 'none';
    this.bar.querySelectorAll('.open').forEach((el) => el.classList.remove('open'));
    this.bar.classList.remove('menu-open');
  }
}

/** "40🪵 120🪨" – kompakt så att det får plats i byggmenyns knappar. */
function costText(cost: Cost): string {
  return RESOURCE_KINDS.filter((k) => cost[k])
    .map((k) => `${cost[k]}${RESOURCES[k].icon}`)
    .join(' ');
}
