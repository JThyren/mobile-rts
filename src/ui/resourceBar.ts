// Resursraden överst: mat, trä, guld, sten med ikon och färgkodning, sedan befolkningen och hur många av dem som är villagers.

import { RESOURCES, RESOURCE_KINDS, UNIT_TYPES, type Stock } from '../sim/defs';
import { settings } from '../settings';

export class ResourceBar {
  private readonly el: HTMLDivElement;
  private readonly values = new Map<string, HTMLSpanElement>();
  private last = '';
  private readonly pop: HTMLDivElement;
  private readonly age: HTMLDivElement;
  private lastAge = '';

  constructor(host: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'resource-bar';
    for (const k of RESOURCE_KINDS) {
      const r = RESOURCES[k];
      const item = document.createElement('div');
      item.className = `res res-${k}`;
      item.style.setProperty('--res', `#${r.color.toString(16).padStart(6, '0')}`);
      item.innerHTML = `<span class="res-icon">${r.icon}</span>`;
      const v = document.createElement('span');
      v.className = 'res-value';
      item.appendChild(v);
      this.values.set(k, v);
      this.el.appendChild(item);
    }
    // Befolkning: använd / tak. Blir röd när det är fullt.
    this.pop = document.createElement('div');
    this.pop.className = 'res res-pop';
    this.pop.style.setProperty('--res', '#8fb7e0');
    this.pop.innerHTML = `<span class="res-icon">👥</span><span class="res-value"></span><span class="res-vills"><span class="res-icon">${UNIT_TYPES.villager.icon}</span><span class="vill-value"></span></span>`;
    this.el.appendChild(this.pop);
    // Epok och matchens klocka (som i AoE2), med stapel medan nästa epok forskas.
    this.age = document.createElement('div');
    this.age.className = 'age-clock';
    this.age.innerHTML = '<span class="age-text"></span><span class="age-bar"></span>';
    host.append(this.el, this.age);
  }

  /** Epok, klocka och ev. pågående epokuppgradering (progress 0..1). */
  updateAge(ageName: string, seconds: number, research?: { name: string; progress: number }, underMinimap = false): void {
    // Under minikartan (uppe till höger) när den syns, annars under resursraden.
    this.age.classList.toggle('under-minimap', underMinimap);
    this.age.style.top = underMinimap ? `calc(max(8px, env(safe-area-inset-top)) + ${48 + settings.minimapSize + 10}px)` : '';
    const m = Math.floor(seconds / 60);
    const sec = Math.floor(seconds % 60);
    const clock = `${m}:${String(sec).padStart(2, '0')}`;
    const text = research ? `${ageName} → ${research.name} ${Math.floor(research.progress * 100)} % · ${clock}` : `${ageName} · ${clock}`;
    if (text !== this.lastAge) {
      this.lastAge = text;
      this.age.querySelector('.age-text')!.textContent = text;
    }
    const bar = this.age.querySelector<HTMLElement>('.age-bar')!;
    bar.style.width = research ? `${research.progress * 100}%` : '0';
  }

  update(stock: Stock, pop: { used: number; cap: number; villagers: number }): void {
    const key = RESOURCE_KINDS.map((k) => Math.floor(stock[k])).join(',') + `|${pop.used}/${pop.cap}/${settings.villagerCount ? pop.villagers : ''}`;
    if (key === this.last) return;
    this.last = key;
    for (const k of RESOURCE_KINDS) this.values.get(k)!.textContent = String(Math.floor(stock[k]));
    this.pop.querySelector('.res-value')!.textContent = `${pop.used}/${pop.cap}`;
    const vills = this.pop.querySelector<HTMLElement>('.res-vills')!;
    vills.style.display = settings.villagerCount ? '' : 'none';
    vills.querySelector('.vill-value')!.textContent = String(pop.villagers);
    this.pop.classList.toggle('full', pop.used >= pop.cap);
  }
}
