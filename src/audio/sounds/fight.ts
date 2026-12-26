// Strid: slag, skott, träffar, nedslag och fallna.

import { hit, hump, line, type Kit, type Sig } from '../dsp';
import { bell, crumbs, impact, metal, seq, stone, throat, thud, whoosh, wood, woodModes, type SoundSpec, type Throat } from './parts';
import { choir } from './places';

const MAN: Throat = {
  sec: 0.56, pitch: 208, curve: [0.76, 1.03, 1.1, 0.52], rate: 7.1, fm: 0.003, am: 0.09, from: 0.28,
  tube: [[850, 0.2], [1470, 1], [2850, 0.6], [3950, 0.75]], width: 0.123, open: [0.55, 1.03, 0.08],
  breath: 0.4, rough: 0.059, tilt: 5800, attack: 0.047, hold: 0.88, sustain: 0.47,
};
const WOMAN: Throat = {
  sec: 0.5, pitch: 512, curve: [0.79, 1, 1.08, 0.59], rate: 6.2, fm: 0.003, am: 0.01, from: 0.1,
  tube: [[845, 0.8], [1230, 0.89], [3170, 0.94], [3870, 0.66]], width: 0.253, open: [0.65, 1.02, 0.19],
  breath: 0.38, rough: 0.043, tilt: 3300, attack: 0.24, hold: 0.9, sustain: 0.85,
};

/** Någon faller: ropet, sedan kroppen och utrustningen mot marken. */
function fallen(k: Kit, voice: Sig, gear: number): Sig {
  const a = k.empty(1.2);
  k.add(a, voice, 0, 1);
  const t = k.r(0.46, 0.54);
  k.add(a, thud(k, 90, 0.14, 700, 0.006), t, 0.3);
  k.add(a, k.puff(0.2, 500, 2600, hump(0, 0.2, 0.2)), t, 0.1);
  if (gear > 0) for (let i = 0; i < 3; i++) k.add(a, metal(k, 0.3, k.r(900, 1700), 0.14, 0.7), t + 0.03 + i * k.r(0.05, 0.09), gear * k.r(0.04, 0.09));
  return a;
}

/** Klinga mot klinga eller rustning: två stål som sjunger, ett kort skrap och dunsen bakom. */
function clang(k: Kit, v: number): Sig {
  const blade = (f: number): Sig => k.strike(0.8, [1, 1.79, 1.97, 3, 4.13, 4.9].flatMap((r, i) => {
    const q = f * r * k.about(0.03);
    const t = 0.66 / (1 + i * 0.05);
    const g = (0.6 + 0.4 * k.rnd()) * 2 ** (-0.15 * i);
    return [[q, t, g], [q * k.r(1.004, 1.012), t * 0.9, g * 0.6]] as const;
  }), 0.0019, 0.03);
  const f = [1330, 1210, 1450, 1270, 1390][v % 5] * k.about(0.03);
  const a = k.empty(0.9);
  k.add(a, blade(f), 0, 1);
  k.add(a, blade(f * k.r(1.44, 1.54)), 0.016, 0.42);
  k.add(a, k.puff(0.15, 2700, 9000, hump(0, 0.15, 0.2)), 0.016, 0.38);
  return k.add(a, k.crack(0.15, [[500, 0.05, 1], [1100, 0.04, 0.8], [2600, 0.02, 0.6]]), 0, 0.8);
}

export const FIGHT: Record<string, SoundSpec> = {
  swing: { label: 'Vapnet viner', group: 'fight', variants: 4, gain: -19, gap: 0.05, max: 4, bend: 0.12, make: (k) => whoosh(k, k.r(0.24, 0.31), 870, k.r(2900, 3500)) },
  hitMetal: { label: 'Svärd mot rustning', group: 'fight', variants: 5, gain: -10, gap: 0.045, max: 6, bend: 0.08, make: clang },
  hitFlesh: {
    label: 'Svärd mot oskyddad', group: 'fight', variants: 4, gain: -10, gap: 0.045, max: 5, bend: 0.08,
    make: (k) => {
      const a = k.empty(0.3);
      k.add(a, thud(k, 115, 0.08, 1300, 0.006), 0, 0.9);
      k.add(a, k.puff(0.13, 1300, line([[0, 7000], [0.1, 3000]]), hump(0, 0.13, 0.25)), 0, 0.5);
      return k.add(a, metal(k, 0.2, 2100, 0.09, 0.8), 0, 0.08);
    },
  },
  hitSpear: {
    label: 'Spjut som stöter', group: 'fight', variants: 4, gain: -10, gap: 0.045, max: 5, bend: 0.08,
    make: (k) => {
      const a = k.empty(0.32);
      k.add(a, wood(k, k.r(0.33, 0.42), 0.9, 0.8), 0, 0.7);
      k.add(a, thud(k, 110, 0.07, 1200, 0.006), 0, 0.6);
      return k.add(a, metal(k, 0.22, k.r(1700, 2200), 0.12, 0.8), 0.002, 0.16);
    },
  },
  hitBlunt: {
    label: 'Villager slår', group: 'fight', variants: 3, gain: -12, gap: 0.05, max: 4, bend: 0.08,
    make: (k) => k.add(thud(k, 125, 0.08, 900, 0.007), wood(k, 0.5, 0.7, 0.8), 0, 0.6),
  },
  hitWood: {
    label: 'Slag mot trä (vapen, docka)', group: 'fight', variants: 4, gain: -10, gap: 0.045, max: 4, bend: 0.08,
    make: (k) => k.add(wood(k, k.r(0.5, 0.75), 1.1), crumbs(k, 0.2, 7, 2300, (t) => 1 - t / 0.2), 0.03, 0.2),
  },
  bow: {
    label: 'Bågskott', group: 'fight', variants: 5, gain: -12, gap: 0.04, max: 6, bend: 0.08,
    make: (k) => {
      const a = k.empty(0.36);
      // Strängen slår mot bågen, bågen klickar till och pilen viner iväg.
      k.add(a, k.pluck(0.22, k.r(132, 158), 0.06, 0.4), 0, 0.13);
      k.add(a, k.crack(0.12, [[640, 0.026, 1], [1470, 0.016, 0.7], [3200, 0.008, 0.4]]), 0, 0.13);
      k.add(a, whoosh(k, 0.33, 510, 720, 2.2, 0.6, 1.3), 0.012, 1);
      return k.add(a, k.puff(0.24, 3600, 12000, hump(0, 0.24, 0.4, 1.3)), 0.01, 0.075);
    },
  },
  crossbow: {
    label: 'Armborst', group: 'fight', variants: 4, gain: -11, gap: 0.04, max: 5, bend: 0.06,
    make: (k) => {
      const a = k.empty(0.36);
      // Nöten släpper, strängen slår i bågen och pilen är borta.
      k.add(a, impact(k, { f: k.r(390, 460), noise: 0.1, thin: 0.11, slope: -0.13, q: 1.9, ring: 0.035, tilt: -0.24, spread: 1.08, attack: 0.0009, mix: 0.62 }), 0, 1);
      k.add(a, k.pluck(0.2, k.r(90, 102), 0.08, 0.4), 0, 0.42);
      return k.add(a, whoosh(k, 0.3, 650, 1450, 2.4, 0.6, 2.9), 0.003, 0.4);
    },
  },
  javelin: { label: 'Kastspjut', group: 'fight', variants: 4, gain: -15, gap: 0.05, max: 4, bend: 0.1, make: (k) => k.add(whoosh(k, 0.34, 420, k.r(1500, 1900), 1.2, 0.55, 2.4), wood(k, 0.3, 0.5, 0.5), 0.01, 0.12) },
  volley: {
    label: 'Pilregn från torn och borg', group: 'fight', variants: 3, gain: -9, gap: 0.1, max: 3, bend: 0.05,
    make: (k) => {
      const a = k.empty(0.6);
      for (let i = 0; i < 6; i++) k.add(a, FIGHT.bow.make(k, i), k.r(0, 0.13), k.r(0.5, 1));
      return a;
    },
  },
  arrowHit: {
    label: 'Pil som träffar', group: 'fight', variants: 5, gain: -14, gap: 0.04, max: 5, bend: 0.1,
    make: (k) => {
      const a = k.empty(0.26);
      k.add(a, impact(k, { f: k.r(225, 260), noise: 0.14, thin: 0.26, slope: -0.06, q: 1.9, ring: 0.05, tilt: -0.3, spread: 1.34, attack: 0.0055, mix: 1.4 }), 0, 0.9);
      // Skaftet dallrar.
      return k.add(a, k.shape(k.strike(0.24, [[480, 0.12, 1], [910, 0.08, 0.6], [1650, 0.05, 0.4]], 0.0012), (t) => 0.6 + 0.4 * Math.cos(t * 260)), 0, 0.2);
    },
  },
  arrowMetal: { label: 'Pil mot rustning', group: 'fight', variants: 4, gain: -15, gap: 0.04, max: 4, bend: 0.1, make: (k) => k.add(k.add(metal(k, 0.3, k.r(2000, 2700), 0.16, 0.85), k.puff(0.03, 3000, 12000, hit(0.002, 0.012)), 0, 0.4), wood(k, 0.28, 0.6), 0, 0.5) },
  ballista: {
    label: 'Ballistan skjuter', group: 'fight', variants: 3, gain: -6, gap: 0.08, max: 3, bend: 0.05,
    make: (k) => {
      const a = k.empty(0.75);
      k.add(a, k.pluck(0.5, 62, 0.22, 0.75), 0, 1);
      k.add(a, wood(k, 0.9, 1, 0.8), 0, 0.8);
      k.add(a, wood(k, 0.55, 1), 0.035, 0.6);
      k.add(a, metal(k, 0.25, 1500, 0.12, 0.7), 0.005, 0.12);
      return k.add(a, whoosh(k, 0.5, 600, 2100, 1.1, 0.35, 2.4), 0.02, 0.75);
    },
  },
  ram: {
    label: 'Murbräckans stock', group: 'fight', variants: 3, gain: -6, gap: 0.08, max: 3, bend: 0.06,
    make: (k) => {
      const a = k.empty(0.7);
      // En dov, tung stöt: stocken i väggen, och sedan ramen som knakar till när den svänger tillbaka.
      k.add(a, thud(k, 62, 0.26, 700, 0.007), 0, 1);
      k.add(a, wood(k, 1.4, 1.1, 0.7), 0, 0.8);
      k.add(a, wood(k, 0.8, 1), 0.05, 0.3);
      return k.add(a, k.creak(0.34, line([[0, 34], [0.34, 58]]), woodModes(0.6, 0.6), line([[0, 0], [0.12, 0.6], [0.34, 0]])), 0.3, 0.3);
    },
  },
  catapult: {
    label: 'Katapulten skjuter', group: 'fight', variants: 3, gain: -4, gap: 0.08, max: 3, bend: 0.05,
    make: (k) => {
      const a = k.empty(1.05);
      k.add(a, k.creak(0.14, line([[0, 60], [0.14, 170]]), woodModes(0.5, 0.5), line([[0, 0.4], [0.14, 1]])), 0, 0.5);
      // Armen slår i bommen efter 0,13 s, som i bilden.
      k.add(a, thud(k, 74, 0.2, 900, 0.006), 0.13, 1);
      k.add(a, wood(k, 1.3, 1.2, 0.75), 0.13, 1);
      k.add(a, wood(k, 0.7, 1.1), 0.2, 0.45);
      k.add(a, k.creak(0.3, line([[0, 55], [0.3, 24]]), woodModes(0.55, 0.6), line([[0, 0.7], [0.3, 0]])), 0.24, 0.35);
      return k.add(a, whoosh(k, 0.75, 260, 1000, 1, 0.4, 2.4), 0.12, 0.9);
    },
  },
  stoneImpact: {
    label: 'Katapultstenen slår ner', group: 'fight', variants: 3, gain: -2, gap: 0.08, max: 3, bend: 0.06,
    make: (k) => {
      const a = k.empty(1.3);
      k.add(a, thud(k, 62, 0.42, 1300, 0.007), 0, 1.4);
      k.add(a, k.puff(0.6, 120, line([[0, 6500], [0.12, 2200], [0.6, 700]]), hit(0.006, 0.35)), 0, 0.8);
      k.add(a, stone(k, 1.9), 0, 0.9);
      for (let i = 0; i < 5; i++) k.add(a, stone(k, k.r(0.9, 1.7)), k.r(0.12, 0.6), k.r(0.12, 0.35));
      return k.add(a, crumbs(k, 1, 55, 1300, (t) => (1 - t) ** 1.8), 0.06, 0.42);
    },
  },
  trebuchet: {
    label: 'Blidan skjuter', group: 'fight', variants: 2, gain: -3, gap: 0.2, max: 2, bend: 0.04,
    make: (k) => {
      const a = k.empty(1.9);
      // Sprinten slås ut, motvikten faller, armen viner och hela bocken gungar efteråt.
      k.add(a, metal(k, 0.25, 900, 0.14, 0.6), 0, 0.3);
      k.add(a, k.creak(0.34, line([[0, 34], [0.34, 120]]), woodModes(0.9, 0.7), line([[0, 0.4], [0.34, 1]])), 0.02, 0.9);
      k.add(a, whoosh(k, 0.95, 160, 760, 1, 0.42, 2.2), 0.12, 1.1);
      k.add(a, thud(k, 52, 0.4, 700, 0.01), 0.34, 1.3);
      k.add(a, wood(k, 1.8, 1.3, 0.6), 0.36, 0.9);
      for (let i = 0; i < 3; i++) k.add(a, k.creak(0.36, line([[0, 48], [0.36, 26]]), woodModes(0.95, 0.7), hump(0, 0.36, 0.4)), 0.62 + i * 0.4, 0.4 - i * 0.12);
      return a;
    },
  },
  rigUp: {
    label: 'Blidan ställs upp eller packas ihop', group: 'fight', variants: 3, gain: -11, gap: 0.3, max: 2, bend: 0.05,
    make: (k) => {
      const a = k.empty(1.5);
      // Rep som sträcks, timmer som reses och en kil som slås fast.
      for (let i = 0; i < 2; i++) k.add(a, k.creak(0.5, line([[0, 30 + i * 8], [0.5, 58]]), woodModes(0.85, 0.7), hump(0, 0.5, 0.5)), i * 0.5, 0.6);
      k.add(a, wood(k, 1.5, 1, 0.8), 0.42, 0.7);
      for (let i = 0; i < 2; i++) k.add(a, wood(k, k.r(0.6, 0.8), 1, 1.1), 0.95 + i * 0.24, 0.55);
      return a;
    },
  },
  cannon: {
    label: 'Kanontornet skjuter', group: 'fight', variants: 3, gain: 0, gap: 0.12, max: 2, bend: 0.05,
    make: (k) => {
      const a = k.empty(1.6);
      k.add(a, k.puff(0.05, 900, 9000, hit(0.0004, 0.02)), 0, 1);
      k.add(a, thud(k, 46, 0.55, 1500, 0.002), 0, 1.7);
      k.add(a, k.puff(1.3, 60, line([[0, 5200], [0.1, 1500], [1.3, 260]]), hit(0.002, 0.42)), 0.005, 1.2);
      return k.add(a, metal(k, 0.5, 420, 0.3, 0.5), 0.01, 0.2);
    },
  },
  blast: {
    label: 'Krutfatet exploderar', group: 'fight', variants: 2, gain: 1, gap: 0.12, max: 2, bend: 0.05,
    make: (k) => {
      const a = k.empty(2.1);
      k.add(a, k.puff(0.06, 700, 8000, hit(0.0004, 0.03)), 0, 1);
      k.add(a, thud(k, 38, 0.8, 1300, 0.002), 0, 1.9);
      k.add(a, k.puff(1.7, 45, line([[0, 4800], [0.16, 1300], [1.7, 180]]), hit(0.003, 0.6)), 0.005, 1.5);
      for (let i = 0; i < 6; i++) k.add(a, wood(k, k.r(0.4, 1.1), 1), k.r(0.15, 0.9), k.r(0.12, 0.4));
      return k.add(a, crumbs(k, 1.4, 60, 1200, (t) => (1 - t / 1.4) ** 1.6), 0.2, 0.4);
    },
  },
  hitStone: {
    label: 'Vapen mot mur', group: 'fight', variants: 4, gain: -11, gap: 0.05, max: 4, bend: 0.1,
    make: (k) => {
      const a = k.empty(0.4);
      k.add(a, metal(k, 0.25, k.r(1500, 2300), 0.09, 0.7), 0, 0.5);
      k.add(a, stone(k, k.r(0.8, 1.2)), 0, 0.9);
      return k.add(a, crumbs(k, 0.3, 12, 2200, (t) => 1 - t / 0.32), 0.03, 0.35);
    },
  },
  chant: {
    label: 'Munken ber', group: 'fight', variants: 2, gain: -8, gap: 1.2, max: 2, bend: 0.01,
    make: (k, v) => k.room(choir(k, 2.6, v ? [146.8, 220, 261.6] : [130.8, 196, 246.9], 0.35), 1.2, 0.4),
  },
  heal: {
    label: 'Munken helar', group: 'fight', variants: 3, gain: -19, gap: 0.9, max: 1, bend: 0.03,
    make: (k, v) => k.room(seq(k, 1, [[0, 0.7, bell(k, 0.8, [784, 880, 988][v % 3], 0.8, 0.4)], [0.12, 0.6, bell(k, 0.8, [1175, 1319, 1175][v % 3], 0.8, 0.4)]]), 0.8, 0.3),
  },
  deathMan: {
    label: 'Soldat faller', group: 'fight', variants: 5, gain: -10, gap: 0.09, max: 3, bend: 0.06,
    make: (k, v) => fallen(k, throat(k, MAN, [1, 0.88, 1.12, 0.94, 1.05][v % 5], [0.58, 0.52, 0.62, 0.55, 0.5][v % 5]), 1),
  },
  deathVillager: {
    label: 'Villager faller', group: 'fight', variants: 4, gain: -11, gap: 0.09, max: 3, bend: 0.06,
    make: (k, v) => fallen(k, throat(k, v % 2 ? WOMAN : MAN, [1.06, 0.95, 0.92, 1.05][v % 4], [0.52, 0.55, 0.5, 0.5][v % 4]), 0),
  },
  breakWood: {
    label: 'Belägringsvapen går sönder', group: 'fight', variants: 3, gain: -5, gap: 0.12, max: 2, bend: 0.05,
    make: (k) => {
      const a = k.empty(1.2);
      for (let i = 0; i < 7; i++) k.add(a, k.add(wood(k, k.r(0.35, 1), 1, 1.2), k.puff(0.04, 1200, 7000, hit(0.0003, 0.025)), 0, 0.7), i === 0 ? 0 : k.r(0.03, 0.55), i === 0 ? 1 : k.r(0.3, 0.8));
      k.add(a, k.creak(0.35, line([[0, 90], [0.35, 30]]), woodModes(0.45, 0.6), line([[0, 0.8], [0.35, 0]])), 0.02, 0.6);
      k.add(a, thud(k, 60, 0.3, 1000), 0.3, 1);
      return k.add(a, crumbs(k, 0.7, 30, 1800, (t) => (1 - t / 0.7) ** 1.5), 0.15, 0.35);
    },
  },
};
