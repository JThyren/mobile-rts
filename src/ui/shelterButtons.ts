// Ovanför varje eget skydd (stadshus, torn) med enheter inne: en knapp med antalet (och stadshusets pilar
// per salva). Tryck = släpp ut alla.

import type { CameraRig } from '../render/cameraRig';
import type { Controller } from '../game/controller';
import type { World } from '../sim/world';
import { heightAt } from '../sim/testMap';

const PLAYER = 0;

export class ShelterButtons {
  private readonly buttons = new Map<number, HTMLButtonElement>();

  constructor(
    private readonly host: HTMLElement,
    private readonly ctrl: Controller,
    private readonly rig: CameraRig,
    private readonly world: () => World,
  ) {}

  update(): void {
    const w = this.world();
    const alive = new Set<number>();
    for (const sh of w.shelters()) {
      if (sh.owner !== PLAYER) continue;
      const n = w.garrisoned(sh.id).length;
      if (n === 0) continue;
      alive.add(sh.id);
      let el = this.buttons.get(sh.id);
      if (!el) {
        el = this.create(sh.id);
        this.buttons.set(sh.id, el);
      }
      // Stadshuset: antal pilar per salva (en per villager inne, upp till taket).
      const arrows = w.tcArrows(sh.id);
      const text = arrows > 0 ? `🛖 ${n} · 🏹 ${arrows} ⬆` : `🛖 ${n} ⬆`;
      if (el.textContent !== text) el.textContent = text;
      const cx = sh.tx + sh.size / 2;
      const cz = sh.tz + sh.size / 2;
      const p = this.rig.worldToScreen(cx, heightAt(w.map, cx, cz) + 2.4 + sh.size * 0.6, cz);
      const onScreen = p.x > -40 && p.y > -40 && p.x < window.innerWidth + 40 && p.y < window.innerHeight + 40;
      el.style.display = onScreen ? 'flex' : 'none';
      el.style.left = `${p.x}px`;
      el.style.top = `${p.y}px`;
    }
    for (const [id, el] of this.buttons) {
      if (!alive.has(id)) {
        el.remove();
        this.buttons.delete(id);
      }
    }
  }

  private create(id: number): HTMLButtonElement {
    const el = document.createElement('button');
    el.className = 'ungarrison';
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.ctrl.ungarrison(id);
    });
    this.host.appendChild(el);
    return el;
  }
}
