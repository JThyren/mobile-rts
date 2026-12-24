// Arbete: yxa, hacka, hammare, åker, bär, slakt och lämnat byte.

import { hit, hump, line, type Kit, type Sig } from '../dsp';
import { coins, crumbs, metal, rustle, seq, stone, thud, whoosh, wood, woodModes, type SoundSpec } from './parts';

/** Yxan i trä: bettet, stammens dova klang och flisor som flyger. */
function chop(k: Kit, size: number, ring: number): Sig {
  const a = k.empty(0.42);
  k.add(a, wood(k, size, ring), 0, 1);
  k.add(a, k.thump(0.2, 190, 88, 0.018, 0.13), 0, 0.2);
  return k.add(a, crumbs(k, 0.3, 12, 2700, (t) => (1 - t / 0.3) ** 1.4), 0.03, 0.16);
}

/** Hackan mot berget. ring = hur mycket stålet klingar (guldet är hårdare och ljusare). */
function pick(k: Kit, ring: number, size: number): Sig {
  const a = k.empty(0.5);
  k.add(a, stone(k, size), 0, 1);
  // Hackans spets sjunger till.
  const f = k.r(2750, 3150);
  k.add(a, k.strike(0.45, [[f, 0.4, 1], [f * 1.52, 0.32, 0.8], [f * 2.09, 0.24, 0.7], [f * 2.76, 0.2, 0.5]], 0.0012, 0.004), 0, 0.07 + ring * 0.09);
  return k.add(a, crumbs(k, 0.3, 12, 2300, (t) => (1 - t / 0.3) ** 1.4), 0.03, 0.12);
}

export const WORK: Record<string, SoundSpec> = {
  chop: { label: 'Hugga stående träd', group: 'work', variants: 5, gain: -7, gap: 0.05, max: 5, bend: 0.07, make: (k) => chop(k, k.r(0.85, 1.1), 1) },
  chopLog: { label: 'Kapa fällt träd', group: 'work', variants: 4, gain: -8, gap: 0.05, max: 5, bend: 0.07, make: (k) => chop(k, k.r(0.55, 0.7), 1.25) },
  mineStone: { label: 'Hacka sten', group: 'work', variants: 5, gain: -10, gap: 0.05, max: 5, bend: 0.06, make: (k) => pick(k, 0.15, k.r(0.95, 1.25)) },
  mineGold: { label: 'Hacka guld', group: 'work', variants: 5, gain: -10, gap: 0.05, max: 5, bend: 0.05, make: (k) => pick(k, 0.9, k.r(0.75, 0.95)) },
  hammer: {
    label: 'Hamra på ett bygge', group: 'work', variants: 5, gain: -9, gap: 0.05, max: 5, bend: 0.06,
    make: (k) => {
      const a = k.empty(0.34);
      k.add(a, wood(k, k.r(0.45, 0.6), 0.9, 1.15), 0, 1);
      k.add(a, metal(k, 0.2, k.r(2500, 3100), 0.09, 0.8), 0, 0.16);
      return a;
    },
  },
  hoe: {
    label: 'Hacka på åkern', group: 'work', variants: 4, gain: -14, gap: 0.07, max: 3, bend: 0.08,
    make: (k) => {
      // Bladet i jorden: mjuk duns, sedan jord som skaver och smular.
      const a = k.empty(0.6);
      k.add(a, thud(k, 105, 0.045, 610, 0.009), 0, 0.28);
      k.add(a, k.puff(0.24, 875, 2500, hump(0, 0.24, 0.57, 1.9), 'pink'), 0.035, 1);
      k.add(a, crumbs(k, 0.4, 55, 2450, (t) => (1 - t / 0.4) ** 1.5), 0.035, 0.75);
      return k.add(a, rustle(k, 0.35, 50, hump(0, 0.35, 0.3)), 0.035, 0.25);
    },
  },
  forage: {
    label: 'Plocka bär', group: 'work', variants: 4, gain: -16, gap: 0.09, max: 3, bend: 0.08,
    make: (k) => {
      const a = rustle(k, 0.6, 130, hump(0, 0.6, 0.45));
      k.add(a, k.puff(0.55, 1500, 5200, hump(0, 0.55, 0.45), 'pink'), 0, 0.35);
      return k.add(a, k.strike(0.06, [[1250, 0.02, 1], [2100, 0.015, 0.6]], 0.002), k.r(0.2, 0.3), 0.2);
    },
  },
  butcher: {
    label: 'Slakta', group: 'work', variants: 3, gain: -16, gap: 0.09, max: 3, bend: 0.08,
    make: (k) => {
      // Kniven drar två gånger, mjukt.
      const a = k.empty(0.6);
      k.add(a, whoosh(k, 0.24, 1300, 3400, 1, 0.6), 0, 1);
      k.add(a, whoosh(k, 0.2, 1500, 3000, 1, 0.6), 0.27, 0.7);
      return k.add(a, thud(k, 120, 0.05, 700, 0.008), 0.18, 0.2);
    },
  },
  treeFall: {
    // Marken nås efter 0,8 s, precis som i bilden.
    label: 'Trädet faller', group: 'work', variants: 3, gain: -4, gap: 0.12, max: 3, bend: 0.05,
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
      return k.add(a, crumbs(k, 0.6, 22, 1700, (t) => (1 - t / 0.6) ** 1.4), 0.83, 0.3);
    },
  },
  dropWood: {
    label: 'Lämna trä', group: 'work', variants: 3, gain: -11, gap: 0.12, max: 2, bend: 0.06,
    make: (k) => seq(k, 0.6, [[0, 0.8, wood(k, 0.8, 0.8, 0.8)], [k.r(0.09, 0.13), 1, wood(k, 0.6, 0.8, 0.8)], [k.r(0.24, 0.3), 0.5, wood(k, 0.65, 0.7, 0.8)]]),
  },
  dropFood: {
    label: 'Lämna mat', group: 'work', variants: 3, gain: -13, gap: 0.12, max: 2, bend: 0.06,
    make: (k) => {
      const a = k.empty(0.45);
      k.add(a, thud(k, 95, 0.12, 700), 0, 1);
      k.add(a, k.creak(0.16, 90, woodModes(0.3, 0.3), hump(0, 0.16, 0.3)), 0.05, 0.25);
      return k.add(a, rustle(k, 0.26, 240, hump(0, 0.26, 0.2)), 0.02, 0.35);
    },
  },
  dropGold: {
    label: 'Lämna guld', group: 'work', variants: 3, gain: -14, gap: 0.12, max: 2, bend: 0.04,
    make: (k) => {
      const a = k.empty(0.8);
      k.add(a, thud(k, 130, 0.05, 1200), 0, 0.2);
      return k.add(a, coins(k), 0, 0.8);
    },
  },
  dropStone: {
    label: 'Lämna sten', group: 'work', variants: 3, gain: -12, gap: 0.12, max: 2, bend: 0.06,
    make: (k) => seq(k, 0.6, [[0, 0.9, stone(k, 1.5)], [k.r(0.06, 0.09), 1, stone(k, 1.25)], [k.r(0.15, 0.2), 0.6, stone(k, 1.05)], [k.r(0.25, 0.32), 0.35, stone(k, 0.9)], [0, 0.6, thud(k, 85, 0.1, 500)]]),
  },
  reseed: {
    label: 'Åkern sås om', group: 'work', variants: 2, gain: -15, gap: 0.3, max: 2, bend: 0.05,
    make: (k) => k.add(rustle(k, 0.7, 320, hump(0, 0.7, 0.3)), whoosh(k, 0.4, 600, 1500, 0.9), 0.02, 0.35),
  },
};
