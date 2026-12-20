// Tumknapp vid vänster kant: stor Avmarkera-knapp som syns medan något är markerat.
// (Kö-knappen som shift i AoE2 är borttagen – den var i vägen för vänster tumme.)

import { settings } from '../settings';
import type { Controller } from '../game/controller';

export class ThumbButtons {
  private readonly deselect: HTMLButtonElement;

  constructor(host: HTMLElement, private readonly ctrl: Controller) {
    this.deselect = document.createElement('button');
    this.deselect.className = 'thumb-btn deselect-btn';
    this.deselect.innerHTML = '<span class="icon">⊘</span><span class="label">Avmarkera</span>';
    host.append(this.deselect);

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
  }
}

/** Underkanten på ett synligt element (0 om det inte syns). */
function bottomOf(sel: string): number {
  const el = document.querySelector<HTMLElement>(sel);
  if (!el || el.offsetParent === null) return 0;
  return el.getBoundingClientRect().bottom;
}

/** Överkanten på ett synligt element med innehåll som ligger vid vänster kant (skärmhöjden annars). */
function topOf(sel: string): number {
  const el = document.querySelector<HTMLElement>(sel);
  if (!el || el.offsetParent === null || el.childElementCount === 0) return window.innerHeight;
  const r = el.getBoundingClientRect();
  return r.left < window.innerWidth * 0.25 ? r.top : window.innerHeight;
}

function place(el: HTMLElement, show: boolean, size: number, centerY: number): void {
  el.style.display = show ? 'flex' : 'none';
  if (!show) return;
  el.style.width = el.style.height = `${size}px`;
  el.style.top = `${centerY - size / 2}px`;
  el.style.fontSize = `${Math.round(size * 0.36)}px`;
}
