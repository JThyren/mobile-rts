// Meddelanden överst på skärmen: stor banderoll när man avancerar en epok (som i AoE2),
// små rader för klara uppgraderingar och låsta knappar.

import type { World } from '../sim/world';
import { AGE_INFO, BUILDING_TYPES, CONVERT_ICON, TECHS, RELIC_ICON, TOWN_CENTER_ICON } from '../sim/defs';
import { notices, notify } from '../game/notices';
import { settings } from '../settings';

const PLAYER = 0;
const SMALL_MS = 2200;

export class Banner {
  private readonly big: HTMLDivElement;
  private readonly list: HTMLDivElement;
  private bigUntil = 0;
  private readonly small: { el: HTMLDivElement; until: number }[] = [];

  constructor(host: HTMLElement) {
    this.big = document.createElement('div');
    this.big.className = 'age-banner';
    this.big.hidden = true;
    this.list = document.createElement('div');
    this.list.className = 'notice-list';
    host.append(this.big, this.list);
  }

  /** Läser simuleringens epok- och forskningshändelser (före FloatingText, som tömmer listan). */
  consume(world: World): void {
    for (const e of world.events) {
      if (e.type === 'depleted') continue;
      // Som i AoE2: alla får veta när någon avancerar (fiendens nya epok är viktig att känna till).
      if (e.type === 'ageUp' && e.owner !== PLAYER) {
        notify(`Fienden har avancerat till ${AGE_INFO[e.age].name.toLowerCase()}`);
        continue;
      }
      // En munk tog något från en.
      if (e.type === 'converted' && e.from === PLAYER && e.building) notify(`${CONVERT_ICON} Fienden omvände: ${BUILDING_TYPES[e.building].name.toLowerCase()}`);
      if (e.type === 'razed' && e.owner !== PLAYER && e.by === PLAYER && e.kind === 'townCenter') notify('💥 Fiendens stadshus är raserat!', true);
      if (e.owner !== PLAYER) continue;
      if (e.type === 'relicStored') {
        // Som i AoE2: varje relik i klostret ger guld hela tiden.
        const rate = world.relicTuning.goldPerSecond * e.count;
        notify(`${RELIC_ICON} ${e.count} ${e.count === 1 ? 'relik' : 'reliker'} i klostret – +${rate.toLocaleString('sv-SE')} 🪙/s`);
      } else if (e.type === 'townCenterBuilt') {
        notify(`${TOWN_CENTER_ICON} Nytt stadshus klart – +${world.popTuning.townCenter} 👥, avlämning och skydd`);
      } else if (e.type === 'underAttack') {
        // Som i AoE2: säg till när något av ens eget blir anfallet (högst var 20:e sekund).
        notify(e.convert ? `${CONVERT_ICON} En munk försöker omvända dina enheter!` : e.building ? '🔥 Dina byggnader anfalls!' : e.villager ? '⚔️ Dina villagers blir anfallna!' : '⚔️ Du blir anfallen!');
        navigator.vibrate?.([40, 40, 40]);
      } else if (e.type === 'razed' && e.by !== PLAYER) {
        // Murar faller tätt i en belägring: de syns på kartan, det räcker.
        const def = BUILDING_TYPES[e.kind];
        if (e.kind === 'townCenter') notify('🔥 Ditt stadshus är förstört!', true);
        else if (!def.wall && e.kind !== 'farm') notify(`🔥 Förstörd: ${def.name.toLowerCase()}`);
      } else if (e.type === 'ageUp') notify(`Du har avancerat till ${AGE_INFO[e.age].name.toLowerCase()}!`, true);
      else if (e.type === 'researched') {
        const up = TECHS[e.tech].upgrade;
        // Linjeuppgradering: säg hur många enheter som byttes ut.
        const n = up ? world.units.filter((u) => u.owner === PLAYER && u.kind === up.to).length : 0;
        notify(`${TECHS[e.tech].icon} ${TECHS[e.tech].name} klar${n ? ` – ${n} uppgraderade` : ''}`);
      }
    }
  }

  update(now: number): void {
    while (notices.length) {
      const n = notices.shift()!;
      if (n.big) {
        this.big.textContent = n.text;
        this.big.hidden = false;
        this.big.classList.remove('show');
        void this.big.offsetWidth; // starta om animationen
        this.big.classList.add('show');
        this.bigUntil = now + settings.ageBannerTime * 1000;
        navigator.vibrate?.([30, 60, 30]);
      } else {
        const el = document.createElement('div');
        el.className = 'notice';
        el.textContent = n.text;
        this.list.appendChild(el);
        this.small.push({ el, until: now + SMALL_MS });
        while (this.small.length > 3) this.small.shift()!.el.remove();
      }
    }
    if (!this.big.hidden && now > this.bigUntil) this.big.hidden = true;
    for (let i = this.small.length - 1; i >= 0; i--) {
      const s = this.small[i];
      const left = s.until - now;
      if (left <= 0) {
        s.el.remove();
        this.small.splice(i, 1);
      } else {
        s.el.style.opacity = String(Math.min(1, left / 400));
      }
    }
  }

  clear(): void {
    notices.length = 0;
    this.big.hidden = true;
    for (const s of this.small) s.el.remove();
    this.small.length = 0;
  }
}
