// Kontextknappen ovanför joysticken. Tryck = order till korshåret.
// Håll inne = cirkelmeny med specialordrar (dra till ett val och släpp).

import { settings } from '../settings';
import type { Controller, SpecialOrder } from '../game/controller';
import { joyRect } from '../input/zones';

const RADIAL: { order: SpecialOrder; icon: string; label: string }[] = [
  { order: 'retreat', icon: '🏃', label: 'Reträtt' },
  { order: 'attackMove', icon: '🗡️', label: 'Anfall-gå' },
  { order: 'stop', icon: '✋', label: 'Stopp' },
];
const RADIAL_RADIUS = 96;

export class ContextButton {
  private readonly btn: HTMLButtonElement;
  private readonly icon: HTMLSpanElement;
  private readonly label: HTMLSpanElement;
  private readonly radial: HTMLDivElement;
  private pointerId: number | null = null;
  private timer = 0;
  private radialOpen = false;
  private radialItems: { el: HTMLDivElement; order: SpecialOrder; x: number; y: number }[] = [];
  private hot: SpecialOrder | null = null;

  constructor(host: HTMLElement, private readonly ctrl: Controller) {
    this.btn = document.createElement('button');
    this.btn.className = 'context-btn';
    this.icon = document.createElement('span');
    this.icon.className = 'icon';
    this.label = document.createElement('span');
    this.label.className = 'label';
    this.btn.append(this.icon, this.label);
    this.radial = document.createElement('div');
    this.radial.className = 'radial';
    host.append(this.radial, this.btn);

    this.btn.addEventListener('pointerdown', this.onDown);
    this.btn.addEventListener('pointermove', this.onMove);
    this.btn.addEventListener('pointerup', this.onUp);
    this.btn.addEventListener('pointercancel', this.onCancel);
  }

  update(): void {
    const ctx = this.ctrl.resolveContext();
    if (settings.controlScheme === 'direct') {
      // Direkt-läget: bara 🔨 vid byggplacering, nere till höger ur vägen för synen.
      this.btn.style.top = 'auto';
      this.btn.style.bottom = `max(16px, env(safe-area-inset-bottom))`;
    } else {
      this.btn.style.bottom = 'auto';
      this.btn.style.top = `${joyRect().y0 + 8}px`;
    }
    if (!ctx) {
      this.btn.style.display = 'none';
      if (this.radialOpen) this.closeRadial();
      return;
    }
    this.btn.style.display = 'flex';
    this.icon.textContent = ctx.icon;
    this.label.textContent = ctx.label;
    this.btn.classList.toggle('disabled', !!ctx.disabled);
    this.btn.classList.toggle('attack', ctx.kind === 'attack');
  }

  private onDown = (e: PointerEvent) => {
    e.preventDefault();
    if (this.pointerId !== null) return;
    this.pointerId = e.pointerId;
    this.btn.setPointerCapture(e.pointerId);
    this.btn.classList.add('pressed');
    const canRadial = !this.ctrl.ghost;
    if (canRadial) this.timer = window.setTimeout(() => this.openRadial(), settings.contextLongPress * 1000);
  };

  private onMove = (e: PointerEvent) => {
    if (e.pointerId !== this.pointerId || !this.radialOpen) return;
    let best: SpecialOrder | null = null;
    let bd = 48;
    for (const it of this.radialItems) {
      const d = Math.hypot(e.clientX - it.x, e.clientY - it.y);
      if (d < bd) {
        bd = d;
        best = it.order;
      }
    }
    if (best !== this.hot) {
      this.hot = best;
      for (const it of this.radialItems) it.el.classList.toggle('hot', it.order === best);
      if (best) navigator.vibrate?.(4);
    }
  };

  private onUp = (e: PointerEvent) => {
    if (e.pointerId !== this.pointerId) return;
    this.pointerId = null;
    clearTimeout(this.timer);
    this.btn.classList.remove('pressed');
    if (this.radialOpen) {
      const chosen = this.hot;
      this.closeRadial();
      if (chosen) this.ctrl.special(chosen);
      return;
    }
    this.ctrl.executeContext();
  };

  private onCancel = () => {
    this.pointerId = null;
    clearTimeout(this.timer);
    this.btn.classList.remove('pressed');
    this.closeRadial();
  };

  private openRadial(): void {
    this.radialOpen = true;
    navigator.vibrate?.(12);
    const r = this.btn.getBoundingClientRect();
    const ox = r.left + r.width / 2;
    const oy = r.top + r.height / 2;
    // Bågen går från rakt åt vänster till rakt nedåt-vänster/upp – bort från skärmkanten.
    const angles = [Math.PI * 0.85, Math.PI * 1.1, Math.PI * 1.35];
    RADIAL.forEach((item, i) => {
      const el = document.createElement('div');
      el.className = 'radial-item';
      el.innerHTML = `<span class="icon">${item.icon}</span><span class="label">${item.label}</span>`;
      const x = ox + Math.cos(angles[i]) * RADIAL_RADIUS;
      const y = oy + Math.sin(angles[i]) * RADIAL_RADIUS;
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
      this.radial.appendChild(el);
      this.radialItems.push({ el, order: item.order, x, y });
    });
    this.radial.style.display = 'block';
  }

  private closeRadial(): void {
    this.radialOpen = false;
    this.hot = null;
    this.radialItems = [];
    this.radial.innerHTML = '';
    this.radial.style.display = 'none';
  }
}
