// Minikarta uppe till höger: terräng, fyndigheter, byggnader, enheter och kamerans synfält.
// Tryck eller dra på den för att flytta kameran dit. Dimman som i 3D: svart där spelaren aldrig
// varit, mörkare där ingen ser just nu. Fiender och djur syns bara där spelaren ser. Kartan ses rakt uppifrån med samma riktning
// som kameran (norr = bort från spelaren), så att det som är uppåt på minikartan är uppåt på skärmen.

import { tilesOf } from '../sim/gates';
import type { World } from '../sim/world';
import type { CameraRig } from '../render/cameraRig';
import type { Controller } from '../game/controller';
import { settings } from '../settings';
import { RESOURCES, isAnimal } from '../sim/defs';
import { PALETTE, TEAM_COLORS } from '../render/palette';

const hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;
/** Fyndigheternas lager ritas om så här ofta (ms) – de krymper långsamt. */
const NODE_REFRESH_MS = 1000;
/** Dimman på minikartan ritas om så här ofta (ms). */
const FOG_REFRESH_MS = 200;
/** Spelaren vid den här skärmen. */
const PLAYER = 0;

export class Minimap {
  private readonly canvas: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D;
  /** Terräng och fyndigheter (ritas sällan). */
  private readonly base: HTMLCanvasElement;
  private baseWorld: World | null = null;
  private baseAt = 0;
  private pointer: number | null = null;
  /** Dimman: en pixel per ruta, skalas upp mjukt. */
  private readonly fog: HTMLCanvasElement;
  private fogAt = 0;
  private fogWorld: World | null = null;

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
    this.fog = document.createElement('canvas');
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
    // Som spelaren senast såg dem: en gruva som tömts i dimman syns tills man spanar dit igen.
    const seen = world.seenNodeAmount[PLAYER];
    for (const node of world.nodes) {
      if (!node || seen[node.id] <= 0) continue;
      b.fillStyle = node.kind === 'tree' ? hex(PALETTE.treeLeafDark) : hex(RESOURCES[node.resource].color);
      const s = node.kind === 'tree' ? 1 : 1.6;
      b.fillRect((node.tx + 0.5 - s / 2) * k, (node.tz + 0.5 - s / 2) * k, s * k, s * k);
    }
  }

  /** Dimman som bild: svart (outforskat), halvsvart (utforskat), genomskinligt (syns). */
  private drawFog(world: World): void {
    const n = world.map.size;
    if (this.fog.width !== n) this.fog.width = this.fog.height = n;
    const f = this.fog.getContext('2d')!;
    const img = f.createImageData(n, n);
    const exp = world.explored[PLAYER];
    const vis = world.visible[PLAYER];
    for (let i = 0; i < n * n; i++) img.data[i * 4 + 3] = vis[i] ? 0 : exp[i] ? 120 : 255;
    f.putImageData(img, 0, 0);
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
      if (b.gateAxis) for (const t of tilesOf(b)) g.fillRect(t.x * k, t.z * k, k, k);
      else g.fillRect(b.tx * k, b.tz * k, b.size * k, b.size * k);
    }
    g.globalAlpha = 1;

    // Dimman över terräng och byggnader.
    if (this.fogWorld !== world || now - this.fogAt > FOG_REFRESH_MS) {
      this.drawFog(world);
      this.fogWorld = world;
      this.fogAt = now;
    }
    g.imageSmoothingEnabled = true;
    g.drawImage(this.fog, 0, 0, px, px);

    // Enheter: prickar i lagfärg, markerade vita. Fiender och vilda får bara där spelaren ser;
    // utforskade hjortar och vildsvin syns även i dimman (lite dämpade), precis som i 3D-vyn.
    // Djur utan ägare (vilda får, hjortar, vildsvin) ljusa och mindre; kadaver syns inte.
    const r = Math.max(1.5 * dpr, k * 0.7);
    for (const u of world.units) {
      if (u.garrisonedIn !== null || u.carcass) continue;
      if (!world.canSeeUnit(PLAYER, u)) continue;
      const wild = u.owner < 0;
      const inSight = u.owner === PLAYER || world.visibleTo(PLAYER, u.x, u.z);
      g.globalAlpha = inSight ? 1 : 0.55;
      g.fillStyle = this.ctrl.selection.has(u.id) ? '#ffffff' : wild ? '#efe6cf' : hex(TEAM_COLORS[u.owner] ?? 0x888888);
      const rr = wild || isAnimal(u.kind) ? r * 0.75 : r;
      g.fillRect(u.x * k - rr / 2, u.z * k - rr / 2, rr, rr);
    }
    g.globalAlpha = 1;

    // Reliker: guldfärgade romber med mörk kant där spelaren har utforskat (som i AoE2).
    // Burna reliker syns bara när bäraren syns; reliker i kloster ritas inte (klostret syns ju).
    const rr = Math.max(2.5 * dpr, k * 1.4);
    for (const rel of world.relics) {
      if (rel.monastery !== null) continue;
      const tx = Math.floor(rel.x);
      const tz = Math.floor(rel.z);
      if (rel.carrier !== null ? !world.visibleTo(PLAYER, rel.x, rel.z) && world.unitById(rel.carrier)?.owner !== PLAYER : !world.isExplored(PLAYER, tx, tz)) continue;
      g.save();
      g.translate(rel.x * k, rel.z * k);
      g.rotate(Math.PI / 4);
      g.fillStyle = '#e3b53e';
      g.strokeStyle = '#3a2a10';
      g.lineWidth = Math.max(1, dpr);
      g.fillRect(-rr / 2, -rr / 2, rr, rr);
      g.strokeRect(-rr / 2, -rr / 2, rr, rr);
      g.restore();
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
