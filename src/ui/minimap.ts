// Minikarta uppe till höger: terräng, fyndigheter, byggnader, enheter och kamerans synfält.
// Tryck eller dra på den för att flytta kameran dit. Kartan ses rakt uppifrån med samma riktning
// som kameran (norr = bort från spelaren), så att det som är uppåt på minikartan är uppåt på skärmen.

import type { World } from '../sim/world';
import type { CameraRig } from '../render/cameraRig';
import type { Controller } from '../game/controller';
import { settings } from '../settings';
import { RESOURCES } from '../sim/defs';
import { PALETTE, TEAM_COLORS } from '../render/palette';

const hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;
/** Fyndigheternas lager ritas om så här ofta (ms) – de krymper långsamt. */
const NODE_REFRESH_MS = 1000;

export class Minimap {
  private readonly canvas: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D;
  /** Terräng och fyndigheter (ritas sällan). */
  private readonly base: HTMLCanvasElement;
  private baseWorld: World | null = null;
  private baseAt = 0;
  private pointer: number | null = null;

  constructor(
    host: HTMLElement,
    private readonly rig: CameraRig,
    private readonly ctrl: Controller,
    private readonly getWorld: () => World,
  ) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'minimap';
    this.g = this.canvas.getContext('2d')!;
    this.base = document.createElement('canvas');
    host.appendChild(this.canvas);

    this.canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.pointer = e.pointerId;
      this.canvas.setPointerCapture(e.pointerId);
      this.jump(e);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.pointer) this.jump(e);
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId === this.pointer) this.pointer = null;
    };
    this.canvas.addEventListener('pointerup', end);
    this.canvas.addEventListener('pointercancel', end);
  }

  /** Flytta kameran till punkten på minikartan. */
  private jump(e: PointerEvent): void {
    const r = this.canvas.getBoundingClientRect();
    const size = this.getWorld().map.size;
    const x = ((e.clientX - r.left) / r.width) * size;
    const z = ((e.clientY - r.top) / r.height) * size;
    this.ctrl.stopFollow();
    this.rig.stopGlide();
    this.rig.lookAt(Math.max(0, Math.min(size, x)), Math.max(0, Math.min(size, z)));
  }

  private drawBase(world: World, px: number): void {
    const map = world.map;
    const n = map.size;
    this.base.width = this.base.height = px;
    const b = this.base.getContext('2d')!;
    const k = px / n;
    // Terräng: färg efter höjd (som marken i 3D).
    const lo = PALETTE.groundLow;
    const hi = PALETTE.groundHigh;
    const mix = (t: number) => {
      const ch = (s: number) => Math.round(((lo >> s) & 255) * (1 - t) + ((hi >> s) & 255) * t);
      return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
    };
    for (let z = 0; z < n; z++) {
      for (let x = 0; x < n; x++) {
        const h = map.heights[z * (n + 1) + x];
        b.fillStyle = mix(Math.max(0, Math.min(1, h / 2.2)));
        b.fillRect(x * k, z * k, k + 0.5, k + 0.5);
      }
    }
    // Fyndigheter: träd mörkgröna, övriga i resursens färg.
    for (const node of world.nodes) {
      if (!node || node.amount <= 0) continue;
      b.fillStyle = node.kind === 'tree' ? hex(PALETTE.treeLeafDark) : hex(RESOURCES[node.resource].color);
      const s = node.kind === 'tree' ? 1 : 1.6;
      b.fillRect((node.tx + 0.5 - s / 2) * k, (node.tz + 0.5 - s / 2) * k, s * k, s * k);
    }
  }

  update(now: number): void {
    const show = settings.minimap;
    this.canvas.style.display = show ? 'block' : 'none';
    if (!show) return;
    const world = this.getWorld();
    const css = settings.minimapSize;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const px = Math.round(css * dpr);
    if (this.canvas.width !== px) {
      this.canvas.width = this.canvas.height = px;
      this.baseWorld = null;
    }
    this.canvas.style.width = this.canvas.style.height = `${css}px`;
    this.canvas.style.opacity = String(settings.minimapOpacity);
    if (this.baseWorld !== world || now - this.baseAt > NODE_REFRESH_MS) {
      this.drawBase(world, px);
      this.baseWorld = world;
      this.baseAt = now;
    }
    const g = this.g;
    const k = px / world.map.size;
    g.drawImage(this.base, 0, 0);

    // Byggnader och stadshus i lagfärg (ofärdiga ljusare).
    for (const o of world.map.objects) {
      if (o.kind !== 'townCenter') continue;
      g.fillStyle = hex(TEAM_COLORS[o.owner] ?? 0x888888);
      g.fillRect(o.tx * k, o.tz * k, o.size * k, o.size * k);
      g.strokeStyle = '#fff';
      g.lineWidth = Math.max(1, k * 0.3);
      g.strokeRect(o.tx * k, o.tz * k, o.size * k, o.size * k);
    }
    for (const b of world.buildings) {
      g.globalAlpha = b.kind === 'farm' ? 0.55 : b.progress < 1 ? 0.6 : 1;
      g.fillStyle = b.kind === 'farm' ? hex(PALETTE.dirt) : hex(TEAM_COLORS[b.owner] ?? 0x888888);
      g.fillRect(b.tx * k, b.tz * k, b.size * k, b.size * k);
    }
    g.globalAlpha = 1;

    // Enheter: prickar i lagfärg, markerade vita.
    const r = Math.max(1.5 * dpr, k * 0.7);
    for (const u of world.units) {
      if (u.garrisonedIn !== null) continue;
      g.fillStyle = this.ctrl.selection.has(u.id) ? '#ffffff' : hex(TEAM_COLORS[u.owner] ?? 0x888888);
      g.fillRect(u.x * k - r / 2, u.z * k - r / 2, r, r);
    }

    // Kamerans synfält: skärmens hörn projicerade på marken.
    const w = window.innerWidth;
    const h = window.innerHeight;
    const corners: [number, number][] = [[0, 0], [w, 0], [w, h], [0, h]];
    const pts = corners.map(([sx, sy]) => this.rig.screenToGround(sx, sy));
    if (pts.every((p) => p)) {
      g.beginPath();
      pts.forEach((p, i) => (i === 0 ? g.moveTo(p!.x * k, p!.z * k) : g.lineTo(p!.x * k, p!.z * k)));
      g.closePath();
      g.strokeStyle = 'rgba(255,255,255,0.95)';
      g.lineWidth = 1.5 * dpr;
      g.stroke();
    }
  }
}
