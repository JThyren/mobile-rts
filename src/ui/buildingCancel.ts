// Flytande ✕ ovanför varje egen byggnad som inte är färdig. Tryck = avbryt bygget.
// Med "Avbryt kräver två tryck" blir knappen röd efter första trycket och avbryter vid andra.

import { settings } from '../settings';
import type { CameraRig } from '../render/cameraRig';
import type { Controller } from '../game/controller';
import type { World } from '../sim/world';
import { heightAt } from '../sim/testMap';

const PLAYER = 0;
/** Hur länge knappen står kvar i "tryck igen"-läget (ms). */
const CONFIRM_MS = 2000;

interface CancelBtn {
  el: HTMLButtonElement;
  armedAt: number;
}

export class BuildingCancel {
  private readonly buttons = new Map<number, CancelBtn>();

  constructor(
    private readonly host: HTMLElement,
    private readonly ctrl: Controller,
    private readonly rig: CameraRig,
    private readonly world: () => World,
  ) {}

  update(now: number): void {
    const w = this.world();
    const alive = new Set<number>();
    if (settings.cancelButtons) {
      for (const b of w.buildings) {
        if (b.owner !== PLAYER || b.progress >= 1) continue;
        alive.add(b.id);
        let btn = this.buttons.get(b.id);
        if (!btn) {
          btn = this.create(b.id);
          this.buttons.set(b.id, btn);
        }
        // Ovanför byggets förloppsmätare.
        const cx = b.tx + b.size / 2;
        const cz = b.tz + b.size / 2;
        const p = this.rig.worldToScreen(cx, heightAt(w.map, cx, cz) + 2.1 + b.size * 0.5, cz);
        const onScreen = p.x > -20 && p.y > -20 && p.x < window.innerWidth + 20 && p.y < window.innerHeight + 20;
        btn.el.style.display = onScreen ? 'flex' : 'none';
        btn.el.style.left = `${p.x}px`;
        btn.el.style.top = `${p.y}px`;
        const armed = btn.armedAt > 0 && now - btn.armedAt < CONFIRM_MS;
        if (!armed) btn.armedAt = 0;
        btn.el.classList.toggle('armed', armed);
      }
    }
    for (const [id, btn] of this.buttons) {
      if (!alive.has(id)) {
        btn.el.remove();
        this.buttons.delete(id);
      }
    }
  }

  private create(id: number): CancelBtn {
    const el = document.createElement('button');
    el.className = 'cancel-build';
    el.textContent = '✕';
    const btn: CancelBtn = { el, armedAt: 0 };
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (settings.cancelConfirm && btn.armedAt === 0) {
        btn.armedAt = performance.now();
        return;
      }
      this.ctrl.cancelBuilding(id);
    });
    this.host.appendChild(el);
    return btn;
  }
}
