// Tumknappar vid vänster kant: stor Avmarkera-knapp som syns medan något är markerat, och under
// den en liten ⇧ Kö-knapp (som shift i AoE2) medan enheter är markerade. Kö-knappen var borttagen
// en gång för att den låg där vänster tumme trycker; nu är den liten och sitter tätt mot kanten.

import { settings } from '../settings';
import type { Controller } from '../game/controller';

export class ThumbButtons {
  private readonly deselect: HTMLButtonElement;
  private readonly queue: HTMLButtonElement;

  constructor(host: HTMLElement, private readonly ctrl: Controller) {
    this.deselect = document.createElement('button');
    this.deselect.className = 'thumb-btn deselect-btn';
    this.deselect.innerHTML = '<span class="icon">⊘</span><span class="label">Avmarkera</span>';
    host.append(this.deselect);

    this.queue = document.createElement('button');
    this.queue.className = 'thumb-btn queue-btn';
    this.queue.innerHTML = '<span class="icon">⇧</span><span class="label">Kö</span>';
    host.append(this.queue);
    // Växlar: på = ordrar och byggen läggs sist i kön (som att hålla shift).
    this.queue.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.ctrl.queueHeld = !this.ctrl.queueHeld;
      navigator.vibrate?.(this.ctrl.queueHeld ? [8, 30, 8] : 8);
    });

    // Avmarkera på pointerdown: direkt, och missas inte om tummen glider lite.
    this.deselect.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (this.ctrl.ghost) this.ctrl.cancelGhost();
      else if (this.ctrl.peekBuilding !== null) this.ctrl.closePanel();
      else this.ctrl.deselect();
      navigator.vibrate?.(8);
    });
  }

  update(): void {
    const h = window.innerHeight;
    const hasSel = this.ctrl.selection.size > 0 || this.ctrl.structure() !== undefined;
    const size = settings.deselectSize;
    let show = settings.deselectButton && hasSel;
    let center = settings.deselectY * h;
    if (show) {
      // Mellan TC-korten ovanför och åtgärdsfältet nedanför. Får den inte plats göms den
      // (rutnätet har en egen Avmarkera).
      // Genvägskorten sitter till höger om TC-kortet (inte ovanför knappen) och räknas inte, utom när
      // TC-korten är av – då börjar raden vid vänsterkanten.
      const top = (settings.tcCards ? Math.max(bottomOf('.tc-cards'), bottomOf('.tc-row')) : bottomOf('.tc-wrap')) + 8;
      const bottom = Math.min(topOf('.overlay .action-bar'), topOf('.queue-row')) - 8;
      center = Math.max(center, top + size / 2);
      if (center + size / 2 > bottom) center = bottom - size / 2;
      if (center - size / 2 < top) show = false;
    }
    place(this.deselect, show, size, center);

    // Kö-knappen: under avmarkera-knappen (eller där den skulle sitta), bara med enheter markerade.
    const q = settings.queueButtonSize;
    const units = this.ctrl.selection.size > 0;
    let qShow = settings.queueButton && units;
    let qCenter = (show ? center + size / 2 : settings.deselectY * h) + 8 + q / 2;
    if (qShow) {
      const top = (settings.tcCards ? Math.max(bottomOf('.tc-cards'), bottomOf('.tc-row')) : bottomOf('.tc-wrap')) + 8;
      const bottom = Math.min(topOf('.overlay .action-bar'), topOf('.queue-row')) - 6;
      qCenter = Math.max(qCenter, top + q / 2);
      if (qCenter + q / 2 > bottom) {
        // Får den inte plats under: bredvid avmarkera-knappen.
        qCenter = show ? center : bottom - q / 2;
        this.queue.style.left = show ? `calc(max(6px, env(safe-area-inset-left)) + ${size + 8}px)` : '';
      } else this.queue.style.left = '';
      if (qCenter - q / 2 < top) qShow = false;
    }
    place(this.queue, qShow, q, qCenter);
    this.queue.classList.toggle('on', this.ctrl.queueHeld);
  }
}

/** Underkanten på ett synligt element (0 om det inte syns). */
export function bottomOf(sel: string): number {
  const el = document.querySelector<HTMLElement>(sel);
  if (!el || el.offsetParent === null) return 0;
  return el.getBoundingClientRect().bottom;
}

/** Överkanten på ett synligt element med innehåll som ligger vid vänster kant (skärmhöjden annars). */
export function topOf(sel: string): number {
  const el = document.querySelector<HTMLElement>(sel);
  if (!el || el.offsetParent === null || el.childElementCount === 0) return window.innerHeight;
  const r = el.getBoundingClientRect();
  return r.left < window.innerWidth * 0.25 ? r.top : window.innerHeight;
}

export function place(el: HTMLElement, show: boolean, size: number, centerY: number): void {
  el.style.display = show ? 'flex' : 'none';
  if (!show) return;
  el.style.width = el.style.height = `${size}px`;
  el.style.top = `${centerY - size / 2}px`;
  el.style.fontSize = `${Math.round(size * 0.36)}px`;
}
