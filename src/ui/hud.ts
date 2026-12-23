// Korshår, FPS, versions-id, tumzoner och vridskylt.

import { ICON } from '../sim/icons';
import { settings } from '../settings';
import { joyRect, padRect, type Rect } from '../input/zones';

declare const __BUILD_ID__: string;

export class Hud {
  private readonly info: HTMLDivElement;
  private readonly zones: HTMLDivElement;
  private readonly leftZone: HTMLDivElement;
  private readonly rightZone: HTMLDivElement;
  private frames = 0;
  private acc = 0;
  private fps = 0;

  constructor(host: HTMLElement) {
    const crosshair = document.createElement('div');
    crosshair.className = 'crosshair';
    host.appendChild(crosshair);

    this.info = document.createElement('div');
    this.info.className = 'hud-info';
    host.appendChild(this.info);

    this.zones = document.createElement('div');
    this.zones.className = 'zones';
    this.leftZone = document.createElement('div');
    this.leftZone.className = 'zone zone-left';
    this.leftZone.textContent = 'Box-yta';
    this.rightZone = document.createElement('div');
    this.rightZone.className = 'zone zone-right';
    this.rightZone.textContent = 'Joystick';
    this.zones.append(this.leftZone, this.rightZone);
    host.appendChild(this.zones);

    const rotate = document.createElement('div');
    rotate.className = 'rotate-hint';
    rotate.innerHTML = `<div>${ICON.rotate}</div><p>Vrid telefonen till liggande läge</p>`;
    host.appendChild(rotate);
  }

  update(dt: number, tile: { x: number; z: number; h: number }, debug = ''): void {
    this.frames++;
    this.acc += dt;
    if (this.acc >= 0.5) {
      this.fps = Math.round(this.frames / this.acc);
      this.frames = 0;
      this.acc = 0;
    }
    const parts: string[] = [];
    if (settings.showFps) parts.push(`${this.fps} fps`);
    parts.push(`ruta ${tile.x},${tile.z}`, `höjd ${tile.h.toFixed(1)}`, `v.${__BUILD_ID__}`);
    if (debug) parts.push(debug);
    this.info.textContent = parts.join(' · ');

    this.zones.style.display = settings.showZones ? 'block' : 'none';
    if (settings.showZones) {
      place(this.leftZone, padRect());
      place(this.rightZone, joyRect());
      this.rightZone.textContent = settings.controlScheme === 'crosspan' ? 'Panorera' : 'Joystick';
    }
  }
}

function place(el: HTMLElement, r: Rect): void {
  el.style.left = `${r.x0}px`;
  el.style.top = `${r.y0}px`;
  el.style.width = `${r.x1 - r.x0}px`;
  el.style.height = `${r.y1 - r.y0}px`;
}
