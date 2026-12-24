// Små etiketter som stiger och tonar bort över kartan, t.ex. "+10 🪵" när en villager lämnar resurser.

import type { CameraRig } from '../render/cameraRig';
import type { World } from '../sim/world';
import { BUILDING_TYPES, CONVERT_ICON, RESOURCES, FARM_RESEED_COST, RELIC_ICON, TOWN_CENTER_ICON, UNIT_TYPES } from '../sim/defs';
import { settings } from '../settings';
import { heightAt } from '../sim/testMap';

const LIFE_MS = 1100;
const PLAYER = 0;

interface Floater {
  el: HTMLDivElement;
  x: number;
  y: number;
  z: number;
  born: number;
}

export class FloatingText {
  private items: Floater[] = [];

  constructor(private readonly host: HTMLElement, private readonly rig: CameraRig) {}

  /** Läser simuleringens händelser och tömmer listan. */
  consume(world: World, now: number): void {
    for (const e of world.events) {
      // Epoker och uppgraderingar visas av Banner (läser listan före denna).
      if (e.type === 'depleted' || e.type === 'felled' || e.type === 'ageUp' || e.type === 'researched' || e.type === 'chant' || e.type === 'blast' || e.type === 'cannon') continue;
      // Det som hände någon annans byggnader visas när spelaren låg bakom eller blev av med något till en munk.
      const mine = e.owner === PLAYER || (e.type === 'razed' && e.by === PLAYER) || (e.type === 'converted' && e.from === PLAYER);
      if (!mine) continue;
      const el = document.createElement('div');
      el.className = 'floater';
      if (e.type === 'dropoff') el.textContent = `+${Math.round(e.amount)} ${RESOURCES[e.kind].icon}`;
      else if (e.type === 'farmReseeded') el.textContent = `🌱 Omsådd −${FARM_RESEED_COST.wood}${RESOURCES.wood.icon}`;
      else if (e.type === 'farmExpired') {
        el.textContent = settings.farmAutoReseed ? `Åkern är slut – ${FARM_RESEED_COST.wood}${RESOURCES.wood.icon} för omsådd saknas` : 'Åkern är slut';
        el.classList.add('warn');
      } else if (e.type === 'herdFound') {
        el.textContent = '🐑 Får hittat!';
      } else if (e.type === 'relicPicked') {
        el.textContent = `${RELIC_ICON} Relik upptagen`;
      } else if (e.type === 'relicStored') {
        el.textContent = `${RELIC_ICON} Relik i klostret`;
      } else if (e.type === 'townCenterBuilt') {
        el.textContent = `${TOWN_CENTER_ICON} Stadshus klart`;
      } else if (e.type === 'relicDropped') {
        el.textContent = `${RELIC_ICON} Reliken tappades`;
        el.classList.add('warn');
      } else if (e.type === 'underAttack') {
        el.textContent = e.convert ? `${CONVERT_ICON} En munk omvänder!` : e.building ? '🔥 Byggnaden anfalls!' : '⚔️ Anfall!';
        el.classList.add('warn');
      } else if (e.type === 'razed') {
        // Rev man den själv (Riv) behövs ingen text.
        if (e.by === e.owner) continue;
        el.textContent = e.owner === PLAYER ? `🔥 ${BUILDING_TYPES[e.kind].name} förstörd` : `💥 ${BUILDING_TYPES[e.kind].name} raserad!`;
        if (e.owner === PLAYER) el.classList.add('warn');
      } else if (e.type === 'converted') {
        const what = e.unit ? UNIT_TYPES[e.unit].name : e.building ? BUILDING_TYPES[e.building].name : '';
        el.textContent = e.died ? `${what} dog hellre` : e.owner === PLAYER ? `${CONVERT_ICON} ${what} omvänd!` : `${CONVERT_ICON} ${what} omvändes`;
        if (e.owner !== PLAYER) el.classList.add('warn');
      } else if (e.type === 'repairStopped') {
        el.textContent = 'Lagningen stannade: resurserna är slut';
        el.classList.add('warn');
      } else {
        // Auto-samlingsplatsen hittade ingen säker fyndighet: villagern står kvar vid stadshuset.
        el.textContent = `Inget säkert ${RESOURCES[e.resource].icon} nära`;
        el.classList.add('warn');
      }
      this.host.appendChild(el);
      this.items.push({ el, x: e.x, y: heightAt(world.map, e.x, e.z) + 0.9, z: e.z, born: now });
    }
    world.events.length = 0;
  }

  update(now: number): void {
    this.items = this.items.filter((f) => {
      const t = (now - f.born) / LIFE_MS;
      if (t >= 1) {
        f.el.remove();
        return false;
      }
      const p = this.rig.worldToScreen(f.x, f.y, f.z);
      f.el.style.left = `${p.x}px`;
      f.el.style.top = `${p.y - t * 28}px`;
      f.el.style.opacity = String(t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3);
      return true;
    });
  }

  clear(): void {
    for (const f of this.items) f.el.remove();
    this.items = [];
  }
}
