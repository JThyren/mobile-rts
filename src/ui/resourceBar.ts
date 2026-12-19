// Resursraden överst: mat, trä, guld, sten med ikon och färgkodning.

import { RESOURCES, RESOURCE_KINDS, type Stock } from '../sim/defs';

export class ResourceBar {
  private readonly el: HTMLDivElement;
  private readonly values = new Map<string, HTMLSpanElement>();
  private last = '';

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
    host.appendChild(this.el);
  }

  update(stock: Stock): void {
    const key = RESOURCE_KINDS.map((k) => Math.floor(stock[k])).join(',');
    if (key === this.last) return;
    this.last = key;
    for (const k of RESOURCE_KINDS) this.values.get(k)!.textContent = String(Math.floor(stock[k]));
  }
}
