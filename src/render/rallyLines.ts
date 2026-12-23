// Rally-linjer: ett band på marken från byggnaden till samlingsplatsen, med en ikon i slutet.
// Färg efter resurs (trä grön, sten grå, guld gul, mat röd); manuell punkt isblå, streckad och med flagga.
// Stadshusens linjer syns alltid (inställning) och dämpas när auto-produktionen är av.

import * as THREE from 'three';
import { settings } from '../settings';
import { RESOURCES, MANUAL_RALLY_COLOR, type ResourceKind } from '../sim/defs';
import { heightAt } from '../sim/testMap';
import type { Producer, World } from '../sim/world';
import { iconUrl } from '../ui/icons';
import { PALETTE } from './palette';

const PLAYER = 0;
const WIDTH = 0.13;
const STEP = 0.25;
const DASH = 0.45;
const LIFT = 0.07;
/** Hur ofta auto-samlingsplatsens fyndighet räknas om (sekunder, spelets tid). */
const AUTO_REFRESH = 0.5;

interface LineObj {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  sprite: THREE.Sprite;
  flag: THREE.Group;
  flagMat: THREE.MeshBasicMaterial;
  key: string;
  used: boolean;
}

const textures = new Map<string, THREE.Texture>();

/** Ikon på en rund bricka i resursens färg. */
function iconTexture(icon: string, color: number): THREE.Texture {
  const k = `${icon}|${color}`;
  let t = textures.get(k);
  if (t) return t;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.beginPath();
  g.arc(64, 64, 56, 0, Math.PI * 2);
  g.fillStyle = 'rgba(255,250,240,0.92)';
  g.fill();
  g.lineWidth = 10;
  g.strokeStyle = `#${color.toString(16).padStart(6, '0')}`;
  g.stroke();
  const tex = (t = new THREE.CanvasTexture(c));
  t.colorSpace = THREE.SRGBColorSpace;
  // Teckningen läses in i bakgrunden; brickan syns tom tills den är klar (någon bildruta).
  const url = iconUrl(icon);
  if (url) {
    const img = new Image();
    img.onload = () => {
      g.drawImage(img, 26, 26, 76, 76);
      tex.needsUpdate = true;
    };
    img.src = url;
  }
  textures.set(k, t);
  return t;
}

export class RallyLines {
  readonly root = new THREE.Group();
  private lines = new Map<number, LineObj>();
  private autoCache = new Map<number, { at: number; res: ResourceKind; pos: { x: number; z: number } | null }>();

  constructor(private world: World) {}

  setWorld(world: World): void {
    this.world = world;
    this.autoCache.clear();
  }

  sync(shownIds: readonly number[]): void {
    const world = this.world;
    for (const l of this.lines.values()) l.used = false;
    const show: Producer[] = [];
    if (settings.rallyLines === 'always') show.push(...world.townCenters(PLAYER));
    for (const id of shownIds) {
      if (show.some((p) => p.id === id)) continue;
      const p = world.producerById(id);
      if (p && p.owner === PLAYER) show.push(p);
    }
    for (const p of show) {
      const st = world.queueOf(p.id);
      let target: { x: number; z: number; color: number; icon: string; manual: boolean } | null = null;
      if (st.rally) {
        target = { x: st.rally.x, z: st.rally.z, color: MANUAL_RALLY_COLOR, icon: '🚩', manual: true };
      } else if (st.autoRally) {
        const n = this.autoTarget(p.id, st.autoRally);
        if (n) target = { x: n.x, z: n.z, color: RESOURCES[st.autoRally].color, icon: RESOURCES[st.autoRally].icon, manual: false };
      }
      if (!target) continue;
      const l = this.lineFor(p.id);
      l.used = true;
      const key = `${p.tx},${p.tz},${p.size}|${target.x.toFixed(2)},${target.z.toFixed(2)}|${target.manual}`;
      if (key !== l.key) {
        l.key = key;
        l.mesh.geometry.dispose();
        l.mesh.geometry = this.ribbon(p, target.x, target.z, target.manual);
      }
      // Stadshus: dämpad när auto-produktionen är av. Andra byggnader har ingen auto.
      const dim = p.kind === 'townCenter' && !st.auto ? settings.rallyDim : 1;
      const selected = shownIds.includes(p.id);
      l.mat.color.setHex(target.color);
      l.mat.opacity = (selected ? 0.95 : 0.7) * dim;
      const y = heightAt(world.map, target.x, target.z);
      l.flag.visible = target.manual;
      l.sprite.visible = !target.manual;
      if (target.manual) {
        l.flag.position.set(target.x, y, target.z);
        l.flag.rotation.y = Math.sin(world.time * 2 + p.id) * 0.25;
        l.flagMat.opacity = Math.max(0.35, dim);
      } else {
        const tex = iconTexture(target.icon, target.color);
        if (l.sprite.material.map !== tex) {
          l.sprite.material.map = tex;
          l.sprite.material.needsUpdate = true;
        }
        l.sprite.material.opacity = Math.max(0.35, dim);
        l.sprite.position.set(target.x, y + 1.25 + Math.sin(world.time * 3 + p.id) * 0.06, target.z);
      }
    }
    for (const [id, l] of this.lines) {
      l.mesh.visible = l.used;
      if (!l.used) {
        l.sprite.visible = false;
        l.flag.visible = false;
      }
      if (!l.used && !world.producerById(id)) {
        this.root.remove(l.mesh, l.sprite, l.flag);
        l.mesh.geometry.dispose();
        this.lines.delete(id);
      }
    }
  }

  /** Fyndigheten nästa villager skulle gå till, omräknad högst varannan halvsekund. */
  private autoTarget(id: number, res: ResourceKind): { x: number; z: number } | null {
    const c = this.autoCache.get(id);
    if (c && c.res === res && Math.abs(this.world.time - c.at) < AUTO_REFRESH) return c.pos;
    const pos = this.world.autoRallyTarget(id) ?? null;
    this.autoCache.set(id, { at: this.world.time, res, pos });
    return pos;
  }

  private lineFor(id: number): LineObj {
    let l = this.lines.get(id);
    if (l) return l;
    const mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    mesh.renderOrder = 3;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
    sprite.scale.set(0.75, 0.75, 1);
    sprite.renderOrder = 6;
    const flagMat = new THREE.MeshBasicMaterial({ color: MANUAL_RALLY_COLOR, transparent: true });
    const flag = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.9, 4).translate(0, 0.45, 0), new THREE.MeshLambertMaterial({ color: PALETTE.woodDark }));
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.22, 0.32).translate(0, 0.75, 0.16), flagMat);
    pole.castShadow = true;
    cloth.castShadow = true;
    flag.add(pole, cloth);
    this.root.add(mesh, sprite, flag);
    l = { mesh, mat, sprite, flag, flagMat, key: '', used: false };
    this.lines.set(id, l);
    return l;
  }

  /** Band på marken från byggnadens kant till målet. Streckat för manuell punkt. */
  private ribbon(p: Producer, tx: number, tz: number, dashed: boolean): THREE.BufferGeometry {
    const map = this.world.map;
    const cx = p.tx + p.size / 2;
    const cz = p.tz + p.size / 2;
    const dx = tx - cx;
    const dz = tz - cz;
    const len = Math.hypot(dx, dz);
    const geo = new THREE.BufferGeometry();
    if (len < 0.1) return geo;
    const ux = dx / len;
    const uz = dz / len;
    // Börja vid byggnadens kant (där bandet lämnar fotavtrycket).
    const half = p.size / 2 + 0.1;
    const tEdge = Math.min(Math.abs(ux) > 1e-6 ? half / Math.abs(ux) : Infinity, Math.abs(uz) > 1e-6 ? half / Math.abs(uz) : Infinity);
    const start = Math.min(tEdge, len);
    const end = Math.max(start, len - 0.35);
    const nx = -uz * (WIDTH / 2);
    const nz = ux * (WIDTH / 2);
    const pos: number[] = [];
    for (let t = start; t < end; t += STEP) {
      const t2 = Math.min(end, t + STEP);
      if (dashed && Math.floor((t - start) / DASH) % 2 === 1) continue;
      const ax = cx + ux * t, az = cz + uz * t;
      const bx = cx + ux * t2, bz = cz + uz * t2;
      const ay = heightAt(map, ax, az) + LIFT;
      const by = heightAt(map, bx, bz) + LIFT;
      pos.push(
        ax + nx, ay, az + nz, ax - nx, ay, az - nz, bx + nx, by, bz + nz,
        bx + nx, by, bz + nz, ax - nx, ay, az - nz, bx - nx, by, bz - nz,
      );
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    return geo;
  }
}
