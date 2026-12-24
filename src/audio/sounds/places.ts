// Byggnader: varje byggnad har ett eget ljud när man markerar den, plus bygge, rivning och portar.

import { hump, line, type Kit, type Sig } from '../dsp';
import { bell, coins, crumbs, drum, horn, mellow, metal, rustle, seq, softWood, stone, thud, whoosh, wood, woodModes, type SoundSpec } from './parts';

/** Svärd som dras ur skidan. */
export function draw(k: Kit): Sig {
  const s = 0.75;
  const a = k.empty(s);
  k.add(a, k.puff(0.2, line([[0, 2200], [0.18, 5200]]), line([[0, 6000], [0.18, 13000]]), hump(0, 0.2, 0.8)), 0, 0.5);
  const ring = metal(k, s, 1650, 0.6, 1.05, 0.02);
  return k.add(a, k.shape(ring, line([[0, 0.1], [0.1, 1], [s, 0.6]])), 0.08, 0.7);
}

/** Städet: hammaren slår, stålet sjunger. */
export function anvil(k: Kit): Sig {
  const f = 1395 * k.about(0.01);
  const a = k.strike(1, [[f, 0.53, 0.97], [f * 2.37, 1, 1], [f * 3.05, 0.8, 1.1], [f * 4.12, 0.5, 0.61], [f * 5.5, 0.3, 0.8]], 0.0015, 0.004);
  return k.add(a, k.crack(0.15, [[1180, 0.059, 1], [2830, 0.035, 0.9], [5900, 0.018, 0.8]]), 0, 1.1);
}

/** Kör: flera röster på "å", mjukt in och ut. */
export function choir(k: Kit, sec: number, notes: readonly number[], swell = 0.25): Sig {
  const a = k.empty(sec);
  for (const n of notes) {
    for (let i = 0; i < 2; i++) {
      const f = n * k.r(0.996, 1.004);
      const [ph, rate] = [k.r(0, 6), k.r(4.6, 6)];
      const v = k.voice(sec, (t) => f * (1 + 0.013 * Math.sin(rate * 6.28 * t + ph)), [[430, 55, 1], [1020, 140, 0.68], [2690, 220, 0.48], [3340, 270, 0.46]], { breath: 0.07, rough: 0.0055, tilt: 5600 });
      k.add(a, v, 0, 0.5);
    }
  }
  return k.shape(a, line([[0, 0], [sec * swell, 1], [sec * 0.6, 0.9], [sec, 0]], true));
}

/** Såg i trä: ett tag fram eller tillbaka. */
function saw(k: Kit, sec: number, up: boolean): Sig {
  const x = k.noise(sec);
  const f = line(up ? [[0, 1730], [sec, 1880]] : [[0, 1880], [sec, 1730]]);
  const a = k.filter(x.slice() as Sig, 'band', f, 2.6);
  k.add(a, k.filter(x, 'band', (t) => f(t) * 2.94, 2.6), 0, 0.31);
  return k.shape(a, (t) => (1 - 0.32 * (0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 100))) * hump(0, sec, 0.5, 1.5)(t));
}

/** Port eller dörr: gångjärnet gnisslar. */
function hinge(k: Kit, sec: number, up: boolean): Sig {
  return k.creak(sec, line(up ? [[0, 105], [sec * 0.6, 215], [sec, 170]] : [[0, 200], [sec, 120]]), [[610, 0.012, 1], [1560, 0.009, 0.8], [2800, 0.007, 0.5], [4900, 0.004, 0.4]], hump(0, sec, 0.45, 1), 0.16);
}

const bang = (k: Kit, size: number): Sig => k.add(k.add(wood(k, size, 1.2, 0.8), thud(k, 72, 0.16, 800), 0, 0.8), metal(k, 0.3, 1400, 0.1, 0.7), 0.012, 0.09);

export const PLACES: Record<string, SoundSpec> = {
  place: { label: 'Placera byggnad', group: 'ui', variants: 3, gain: -15, gap: 0.08, max: 2, bend: 0.05, make: (k) => seq(k, 0.5, [[0, 0.7, mellow(k, thud(k, 74, 0.14, 700), 1600)], [0, 0.8, softWood(k, 0.9, 1)], [k.r(0.08, 0.11), 0.55, softWood(k, 0.65, 1)]]) },
  built: {
    label: 'Bygget är klart', group: 'place', variants: 2, gain: -13, gap: 0.2, max: 2, bend: 0.02,
    make: (k) => {
      // Två sista slag och en varm klang i kvint.
      const a = k.empty(1.1);
      k.add(a, softWood(k, 0.75, 1), 0, 0.6);
      k.add(a, softWood(k, 0.65, 1), 0.14, 0.75);
      const bar = (f: number): Sig => k.strike(0.75, [[f, 0.6, 1], [f * 3.93, 0.12, 0.1]], 0.005, 0.001);
      k.add(a, bar(392), 0.3, 0.5);
      k.add(a, bar(587.3), 0.4, 0.6);
      return k.room(a, 0.5, 0.2);
    },
  },
  collapse: {
    label: 'Byggnad rivs', group: 'place', variants: 2, gain: -3, gap: 0.2, max: 2, bend: 0.05,
    make: (k) => {
      const a = k.empty(2);
      k.add(a, k.puff(1.7, 40, line([[0, 1500], [0.4, 2600], [1.7, 500]]), line([[0, 0], [0.12, 0.8], [0.5, 1], [1.7, 0]]), 'brown'), 0, 1.1);
      for (let i = 0; i < 13; i++) k.add(a, wood(k, k.r(0.4, 1.3), 1, 1.1), k.r(0, 0.95) ** 1.2, k.r(0.3, 0.85));
      for (let i = 0; i < 7; i++) k.add(a, stone(k, k.r(1.1, 2)), k.r(0.1, 1.2), k.r(0.15, 0.45));
      k.add(a, thud(k, 46, 0.5, 1200), 0.32, 1.2);
      k.add(a, k.creak(0.4, line([[0, 40], [0.4, 100]]), woodModes(0.6, 0.6), hump(0, 0.4, 0.6)), 0, 0.6);
      return k.add(a, crumbs(k, 1.7, 90, 1300, line([[0, 0.3], [0.5, 1], [1.7, 0]])), 0.1, 0.4);
    },
  },
  gateOpen: { label: 'Port öppnas', group: 'place', variants: 2, gain: -13, gap: 0.2, max: 2, bend: 0.06, make: (k) => k.add(k.add(k.empty(0.8), metal(k, 0.25, 1300, 0.09, 0.7), 0, 0.3), hinge(k, 0.3, true), 0.06, 0.5) },
  gateClose: { label: 'Port stängs', group: 'place', variants: 2, gain: -11, gap: 0.2, max: 2, bend: 0.06, make: (k) => k.add(k.add(k.empty(0.95), hinge(k, 0.24, false), 0, 0.4), bang(k, 0.95), 0.33, 1) },
  door: { label: 'Gå in i skydd', group: 'place', variants: 2, gain: -14, gap: 0.12, max: 2, bend: 0.06, make: (k) => k.add(k.add(k.empty(0.6), hinge(k, 0.16, true), 0, 0.4), bang(k, 0.6), 0.16, 0.9) },
  townBell: {
    label: 'Klockan ringer – sök skydd', group: 'alert', variants: 1, gain: -7, gap: 1.5, max: 1, bend: 0,
    make: (k) => k.room(seq(k, 2.7, [0, 0.36, 0.72, 1.08].map((t, i) => [t, i % 2 ? 0.8 : 1, bell(k, 1.8, i % 2 ? 655 : 674, 2.9)] as const)), 0.7, 0.18),
  },
  // --- Markera en byggnad ---
  townCenter: { label: 'Markera stadshuset', group: 'ui', variants: 2, gain: -11, gap: 0.15, max: 1, bend: 0.01, make: (k) => k.room(bell(k, 1.7, 587, 2.4, 0.25), 0.6, 0.15) },
  house: { label: 'Markera hus', group: 'ui', variants: 2, gain: -13, gap: 0.15, max: 1, bend: 0.04, make: (k) => seq(k, 0.6, [[0, 0.9, wood(k, 0.52, 0.9)], [0.13, 0.7, wood(k, 0.5, 0.9)], [0.24, 0.35, hinge(k, 0.24, true)]]) },
  mill: {
    label: 'Markera kvarn', group: 'ui', variants: 2, gain: -12, gap: 0.15, max: 1, bend: 0.04,
    make: (k) => {
      const a = k.puff(1.1, 260, 1300, (t) => hump(0, 1.1, 0.4, 1)(t) * (0.7 + 0.3 * Math.sin(t * 13)), 'pink');
      k.add(a, hinge(k, 0.26, true), 0.06, 0.3);
      k.add(a, hinge(k, 0.24, false), 0.5, 0.24);
      return k.add(k.add(a, wood(k, 0.7, 1), 0.18, 0.5), wood(k, 0.66, 1), 0.62, 0.45);
    },
  },
  lumber: { label: 'Markera sågverk', group: 'ui', variants: 2, gain: -13, gap: 0.15, max: 1, bend: 0.04, make: (k) => seq(k, 1.1, [[0, 1, saw(k, 0.34, true)], [0.38, 1, saw(k, 0.3, false)], [0.72, 0.9, saw(k, 0.33, true)]]) },
  mine: { label: 'Markera gruvläger', group: 'ui', variants: 2, gain: -12, gap: 0.15, max: 1, bend: 0.04, make: (k) => seq(k, 0.85, [[0, 0.9, k.add(stone(k, 1), metal(k, 0.4, 1900, 0.28), 0, 0.3)], [0.27, 0.7, k.add(stone(k, 1.1), metal(k, 0.4, 1850, 0.28), 0, 0.3)], [0.3, 0.3, crumbs(k, 0.5, 22, 1600, (t) => 1 - t / 0.5)]]) },
  farm: { label: 'Markera åker', group: 'ui', variants: 2, gain: -15, gap: 0.15, max: 1, bend: 0.05, make: (k) => rustle(k, 0.6, 420, hump(0, 0.6, 0.35)) },
  market: {
    label: 'Markera marknad', group: 'ui', variants: 2, gain: -13, gap: 0.15, max: 1, bend: 0.03,
    make: (k) => coins(k, 0.6),
  },
  barracks: { label: 'Markera kasern', group: 'ui', variants: 2, gain: -13, gap: 0.15, max: 1, bend: 0.03, make: draw },
  archery: {
    label: 'Markera skyttebana', group: 'ui', variants: 2, gain: -12, gap: 0.15, max: 1, bend: 0.04,
    make: (k) => {
      const a = k.empty(0.75);
      k.add(a, k.pluck(0.25, 140, 0.12, 0.6), 0, 0.8);
      k.add(a, whoosh(k, 0.26, 900, 3300, 1, 0.45), 0.01, 0.8);
      return k.add(a, k.add(wood(k, 0.6, 0.9), k.shape(k.strike(0.3, [[430, 0.2, 1], [880, 0.12, 0.5]], 0.001), (t) => 0.6 + 0.4 * Math.cos(t * 210)), 0, 0.6), 0.27, 0.8);
    },
  },
  blacksmith: { label: 'Markera smedja', group: 'ui', variants: 2, gain: -14, gap: 0.15, max: 1, bend: 0.01, make: (k) => seq(k, 1.45, [[0, 1, anvil(k)], [0.24, 0.35, anvil(k)], [0.45, 0.85, anvil(k)]]) },
  monastery: { label: 'Markera kloster', group: 'ui', variants: 2, gain: -12, gap: 0.3, max: 1, bend: 0, make: (k, v) => k.room(choir(k, 1.5, v ? [146.8, 220, 293.7] : [130.8, 196, 261.6]), 1, 0.35) },
  siegeWorkshop: { label: 'Markera belägringsverkstad', group: 'ui', variants: 2, gain: -11, gap: 0.15, max: 1, bend: 0.04, make: (k) => seq(k, 0.95, [[0, 0.8, saw(k, 0.3, true)], [0.36, 1, wood(k, 0.95, 1.2)], [0.56, 0.7, wood(k, 0.85, 1.1)], [0.4, 0.4, hinge(k, 0.22, true)]]) },
  university: { label: 'Markera akademi', group: 'ui', variants: 2, gain: -14, gap: 0.3, max: 1, bend: 0.01, make: (k) => k.room(k.add(seq(k, 1.2, [[0.12, 0.7, bell(k, 1, 698.5, 1, 0.3)], [0.3, 0.6, bell(k, 0.9, 1046.5, 0.9, 0.3)]]), rustle(k, 0.4, 60, (t) => 1 - t / 0.4), 0, 0.6), 0.8, 0.25) },
  bombardTower: { label: 'Markera kanontorn', group: 'ui', variants: 2, gain: -12, gap: 0.15, max: 1, bend: 0.03, make: (k) => k.room(seq(k, 0.8, [[0, 1, stone(k, 1.6)], [0.1, 0.7, metal(k, 0.5, 520, 0.3, 0.5)], [0.02, 0.9, thud(k, 62, 0.2, 700)]]), 0.5, 0.3, 2200) },
  tower: { label: 'Markera torn', group: 'ui', variants: 2, gain: -12, gap: 0.15, max: 1, bend: 0.03, make: (k) => k.room(seq(k, 0.6, [[0, 1, stone(k, 1.6)], [0.12, 0.6, stone(k, 1.35)], [0.02, 0.8, thud(k, 80, 0.12, 700)]]), 0.5, 0.3, 2200) },
  castle: { label: 'Markera borg', group: 'ui', variants: 2, gain: -10, gap: 0.3, max: 1, bend: 0.01, make: (k) => k.room(k.add(k.add(k.empty(1.1), horn(k, 0.95, 146.8, { bright: 0.75 })), drum(k, 70, 0.4), 0, 0.8), 0.9, 0.28) },
  wall: { label: 'Markera mur', group: 'ui', variants: 2, gain: -13, gap: 0.1, max: 1, bend: 0.04, make: (k) => seq(k, 0.35, [[0, 1, stone(k, 1.5)], [0.08, 0.5, stone(k, 1.3)]]) },
  palisade: { label: 'Markera palissad', group: 'ui', variants: 2, gain: -13, gap: 0.1, max: 1, bend: 0.04, make: (k) => seq(k, 0.35, [[0, 1, wood(k, 0.7, 1)], [0.08, 0.5, wood(k, 0.62, 1)]]) },
  lock: { label: 'Lås port', group: 'ui', variants: 1, gain: -12, gap: 0.1, max: 1, bend: 0.03, make: (k) => seq(k, 0.5, [[0, 0.8, metal(k, 0.3, 1150, 0.1, 0.8)], [0.09, 1, metal(k, 0.35, 900, 0.14, 0.8)], [0.09, 0.8, wood(k, 0.7, 0.8)]]) },
  crew: { label: 'Belägringsvapen gör sig redo', group: 'ui', variants: 3, gain: -13, gap: 0.2, max: 1, bend: 0.05, make: (k) => seq(k, 0.6, [[0, 1, wood(k, 0.85, 1)], [0.06, 0.35, hinge(k, 0.24, true)], [0.27, 0.7, wood(k, 0.65, 1)], [0.27, 0.1, metal(k, 0.2, 1300, 0.08)]]) },
};
