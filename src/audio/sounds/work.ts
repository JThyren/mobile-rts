// Arbete: yxa, hacka, hammare, åker, bär, slakt och lämnat byte.

import { hit, hump, line, type Kit, type Sig } from '../dsp';
import { coins, crumbs, mellow, rustle, seq, softWood, stone, thud, whoosh, wood, woodModes, type SoundSpec } from './parts';

// Arbetet hörs hela tiden, ofta från många på en gång: därför är slagen dova och ligger under striden i styrka.

/** Yxan i trä: stammens dova klang och lite flisor. */
function chop(k: Kit, size: number, ring: number): Sig {
  const a = k.empty(0.45);
  k.add(a, softWood(k, size, ring, 2500), 0, 1);
  k.add(a, k.thump(0.2, 170, 92, 0.02, 0.14), 0, 0.15);
  return k.add(a, crumbs(k, 0.3, 9, 1500, (t) => (1 - t / 0.3) ** 1.4), 0.04, 0.05);
}

/** Hackan mot berget: en dov knack. ring = hur mycket stålet klingar (guldet är ljusare). */
function pick(k: Kit, ring: number, size: number): Sig {
  const a = k.empty(0.5);
  k.add(a, mellow(k, stone(k, size), 2300), 0, 1);
  // Hackans spets sjunger till, svagt och utan de högsta tonerna.
  const f = k.r(1500, 1750);
  k.add(a, k.strike(0.4, [[f, 0.3, 1], [f * 1.52, 0.2, 0.45]], 0.004, 0.004), 0.002, 0.04 + ring * 0.08);
  return k.add(a, crumbs(k, 0.3, 10, 1300, (t) => (1 - t / 0.3) ** 1.4), 0.04, 0.05);
}

export const WORK: Record<string, SoundSpec> = {
  chop: { label: 'Hugga stående träd', group: 'work', variants: 5, gain: -13.5, gap: 0.08, max: 3, bend: 0.08, make: (k) => chop(k, k.r(0.85, 1.1), 1) },
  chopLog: { label: 'Kapa fällt träd', group: 'work', variants: 4, gain: -16, gap: 0.08, max: 3, bend: 0.08, make: (k) => chop(k, k.r(0.6, 0.75), 1.1) },
  mineStone: { label: 'Hacka sten', group: 'work', variants: 5, gain: -17, gap: 0.08, max: 3, bend: 0.07, make: (k) => pick(k, 0.1, k.r(1.1, 1.4)) },
  mineGold: { label: 'Hacka guld', group: 'work', variants: 5, gain: -17.5, gap: 0.08, max: 3, bend: 0.06, make: (k) => pick(k, 0.8, k.r(0.9, 1.1)) },
  hammer: {
    label: 'Hamra på ett bygge', group: 'work', variants: 5, gain: -17, gap: 0.08, max: 3, bend: 0.09,
    make: (k) => {
      // Träklubba mot en bjälke: ingen spik och inget stål.
      const a = k.empty(0.4);
      k.add(a, softWood(k, k.r(0.5, 0.68), 1.1, 2300), 0, 1);
      return k.add(a, k.thump(0.18, 200, 120, 0.02, 0.12), 0, 0.12);
    },
  },
  hoe: {
    label: 'Hacka på åkern', group: 'work', variants: 4, gain: -18.5, gap: 0.09, max: 3, bend: 0.08,
    make: (k) => {
      // Bladet i jorden: mjuk duns, sedan jord som skaver och smular.
      const a = k.empty(0.6);
      k.add(a, thud(k, 105, 0.045, 610, 0.009), 0, 0.28);
      k.add(a, k.puff(0.24, 875, 2500, hump(0, 0.24, 0.57, 1.9), 'pink'), 0.035, 1);
      k.add(a, crumbs(k, 0.4, 55, 2450, (t) => (1 - t / 0.4) ** 1.5), 0.035, 0.75);
      return mellow(k, k.add(a, rustle(k, 0.35, 50, hump(0, 0.35, 0.3)), 0.035, 0.12), 2000);
    },
  },
  forage: {
    label: 'Plocka bär', group: 'work', variants: 4, gain: -20, gap: 0.1, max: 3, bend: 0.08,
    make: (k) => {
      const a = rustle(k, 0.6, 130, hump(0, 0.6, 0.45));
      k.add(a, k.puff(0.55, 1500, 5200, hump(0, 0.55, 0.45), 'pink'), 0, 0.35);
      return mellow(k, k.add(a, k.strike(0.06, [[1050, 0.02, 1]], 0.004), k.r(0.2, 0.3), 0.15), 3000);
    },
  },
  butcher: {
    label: 'Slakta', group: 'work', variants: 3, gain: -20, gap: 0.1, max: 3, bend: 0.08,
    make: (k) => {
      // Kniven drar två gånger, mjukt.
      const a = k.empty(0.6);
      k.add(a, whoosh(k, 0.24, 1300, 3400, 1, 0.6), 0, 1);
      k.add(a, whoosh(k, 0.2, 1500, 3000, 1, 0.6), 0.27, 0.7);
      return mellow(k, k.add(a, thud(k, 120, 0.05, 700, 0.008), 0.18, 0.25), 2200);
    },
  },
  treeFall: {
    // Marken nås efter 0,8 s, precis som i bilden.
    label: 'Trädet faller', group: 'work', variants: 3, gain: -7, gap: 0.12, max: 3, bend: 0.05,
    make: (k) => {
      const a = k.empty(1.95);
      const fibre = woodModes(0.42, 0.55, 1.2);
      k.add(a, k.creak(0.62, line([[0, 60], [0.35, 110], [0.62, 190]]), fibre, line([[0, 0.45], [0.3, 0.8], [0.62, 0.25]]), 0.3), 0, 0.5);
      for (const t of [0.03, k.r(0.13, 0.2), k.r(0.27, 0.36)]) k.add(a, k.add(wood(k, k.r(0.35, 0.6), 0.7, 1.3), k.puff(0.05, 1200, 7000, hit(0.003, 0.03)), 0, 0.4), t, k.r(0.5, 0.9));
      k.add(a, k.puff(0.85, 350, line([[0, 900], [0.8, 3200]]), line([[0, 0], [0.4, 0.12], [0.78, 0.6], [0.85, 0]]), 'pink'), 0.0, 0.7);
      k.add(a, rustle(k, 1.35, 380, line([[0, 0.05], [0.45, 0.5], [0.6, 1], [0.8, 0.55], [1.35, 0]])), 0.22, 0.7);
      k.add(a, thud(k, 68, 0.3, 1100, 0.008), 0.8, 1.2);
      k.add(a, wood(k, 1.15, 1.1, 0.8), 0.8, 0.9);
      k.add(a, wood(k, 0.7, 1), 0.92, 0.45);
      return mellow(k, k.add(a, crumbs(k, 0.6, 16, 1300, (t) => (1 - t / 0.6) ** 1.4), 0.83, 0.15), 2400);
    },
  },
  dropWood: {
    label: 'Lämna trä', group: 'work', variants: 3, gain: -17, gap: 0.12, max: 2, bend: 0.06,
    make: (k) => seq(k, 0.6, [[0, 0.8, softWood(k, 0.9, 0.8)], [k.r(0.09, 0.13), 1, softWood(k, 0.7, 0.8)], [k.r(0.24, 0.3), 0.5, softWood(k, 0.75, 0.7)]]),
  },
  dropFood: {
    label: 'Lämna mat', group: 'work', variants: 3, gain: -18, gap: 0.12, max: 2, bend: 0.06,
    make: (k) => {
      const a = k.empty(0.45);
      k.add(a, thud(k, 95, 0.12, 700), 0, 1);
      k.add(a, k.creak(0.16, 90, woodModes(0.3, 0.3), hump(0, 0.16, 0.3)), 0.05, 0.25);
      return mellow(k, k.add(a, rustle(k, 0.26, 240, hump(0, 0.26, 0.2)), 0.02, 0.2), 2200);
    },
  },
  dropGold: {
    label: 'Lämna guld', group: 'work', variants: 3, gain: -20.5, gap: 0.12, max: 2, bend: 0.04,
    make: (k) => {
      const a = k.empty(0.8);
      k.add(a, thud(k, 130, 0.05, 1200), 0, 0.2);
      return mellow(k, k.add(a, coins(k), 0, 0.8), 3400, 0.003);
    },
  },
  dropStone: {
    label: 'Lämna sten', group: 'work', variants: 3, gain: -16.5, gap: 0.12, max: 2, bend: 0.06,
    make: (k) => mellow(k, seq(k, 0.6, [[0, 0.9, stone(k, 1.5)], [k.r(0.06, 0.09), 1, stone(k, 1.25)], [k.r(0.15, 0.2), 0.6, stone(k, 1.05)], [k.r(0.25, 0.32), 0.35, stone(k, 0.9)], [0, 0.6, thud(k, 85, 0.1, 500)]]), 1700),
  },
  reseed: {
    label: 'Åkern sås om', group: 'work', variants: 2, gain: -20, gap: 0.3, max: 2, bend: 0.05,
    make: (k) => mellow(k, k.add(rustle(k, 0.7, 320, hump(0, 0.7, 0.3)), whoosh(k, 0.4, 600, 1500, 0.9), 0.02, 0.35), 3000),
  },
};
