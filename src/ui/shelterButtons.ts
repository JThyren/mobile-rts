// Ovanför varje eget skydd (stadshus, torn) med enheter inne: en knapp med antalet (och stadshusets pilar
// per salva) för att släppa ut alla, plus ⚒️ för att skicka tillbaka dem till sina senaste arbeten.

import { ICON } from '../sim/icons';
import type { CameraRig } from '../render/cameraRig';
import type { Controller } from '../game/controller';
import type { World } from '../sim/world';
import { heightAt } from '../sim/testMap';

const PLAYER = 0;

interface ShelterGroup {
  wrap: HTMLDivElement;
  outBtn: HTMLButtonElement;
  workBtn: HTMLButtonElement;
}

export class ShelterButtons {
  private readonly buttons = new Map<number, ShelterGroup>();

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
      let g = this.buttons.get(sh.id);
      if (!g) {
        g = this.create(sh.id);
        this.buttons.set(sh.id, g);
      }
      // Stadshus och torn: antal pilar per salva.
      const arrows = w.tcArrows(sh.id);
      const text = arrows > 0 ? `🛖 ${n} · ${ICON.arrows} ${arrows} ${ICON.leave}` : `🛖 ${n} ${ICON.leave}`;
      if (g.outBtn.textContent !== text) g.outBtn.textContent = text;
      g.workBtn.style.display = w.shelterHasWork(sh.id) ? 'flex' : 'none';
      const cx = sh.tx + sh.size / 2;
      const cz = sh.tz + sh.size / 2;
      const p = this.rig.worldToScreen(cx, heightAt(w.map, cx, cz) + 2.4 + sh.size * 0.6, cz);
      const onScreen = p.x > -40 && p.y > -40 && p.x < window.innerWidth + 40 && p.y < window.innerHeight + 40;
      g.wrap.style.display = onScreen ? 'flex' : 'none';
      g.wrap.style.left = `${p.x}px`;
      g.wrap.style.top = `${p.y}px`;
    }
    for (const [id, g] of this.buttons) {
      if (!alive.has(id)) {
        g.wrap.remove();
        this.buttons.delete(id);
      }
    }
  }

  private create(id: number): ShelterGroup {
    const wrap = document.createElement('div');
    wrap.className = 'shelter-group';
    const outBtn = document.createElement('button');
    outBtn.className = 'ungarrison';
    outBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.ctrl.ungarrison(id);
    });
    const workBtn = document.createElement('button');
    workBtn.className = 'ungarrison ungarrison-work';
    workBtn.textContent = '⚒️';
    workBtn.setAttribute('aria-label', 'Tillbaka till arbete');
    workBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.ctrl.ungarrisonToWork(id);
    });
    wrap.append(outBtn, workBtn);
    this.host.appendChild(wrap);
    return { wrap, outBtn, workBtn };
  }
}
