// Djur och förflyttning: läten, hovar, steg och hjul.

import { hump, line, type Kit, type Sig } from '../dsp';
import { crumbs, metal, rustle, throat, thud, whoosh, wood, type SoundSpec, type Throat } from './parts';

const SHEEP: Throat = {
  sec: 0.83, pitch: 395, curve: [0.96, 0.95, 1, 0.65], rate: 11.6, fm: 0.065, am: 0.22, from: 0.05,
  tube: [[870, 0.29], [2150, 0.68], [2750, 0.72], [3470, 0.7]], width: 0.18, open: [0.46, 1.02, 0.28],
  breath: 0.23, rough: 0.004, tilt: 7500, attack: 0.055, hold: 0.54, sustain: 0.41,
};
const HORSE: Throat = {
  sec: 1.7, pitch: 1255, curve: [0.56, 0.96, 0.85, 0.79], rate: 9.5, fm: 0.046, am: 0.58, from: 0.08,
  tube: [[710, 0.56], [2960, 0.95], [3780, 0.38], [6400, 0.39]], width: 0.26, open: [0.62, 1.05, 0.055],
  breath: 0.22, rough: 0.018, tilt: 7000, attack: 0.08, hold: 0.9, sustain: 0.45,
};
const DEER: Throat = {
  sec: 0.62, pitch: 505, curve: [0.7, 0.94, 0.95, 0.8], rate: 13.4, fm: 0.018, am: 0.48, from: 0.14,
  tube: [[890, 0.75], [1900, 1], [3200, 0.97], [3800, 0.4]], width: 0.13, open: [0.42, 1, 0.28],
  breath: 0.22, rough: 0.015, tilt: 8500, attack: 0.08, hold: 0.85, sustain: 0.56,
};
const BOAR: Throat = {
  sec: 0.7, pitch: 1090, curve: [1.04, 0.98, 0.84, 0.76], rate: 9.6, fm: 0.044, am: 0.5, from: 0.34,
  tube: [[1180, 1], [2200, 0.95], [3980, 0.95], [4400, 0.36]], width: 0.16, open: [0.54, 0.95, 0.32],
  breath: 0.06, rough: 0.077, tilt: 3600, attack: 0.2, hold: 0.7, sustain: 0.6,
};

const baa = (k: Kit, v: number): Sig => throat(k, SHEEP, [1, 0.9, 1.12, 1.02][v % 4], [0.83, 0.95, 0.7, 1.05][v % 4]);
const neigh = (k: Kit, v: number, long: number): Sig => throat(k, HORSE, [1, 0.94, 1.05][v % 3], [1.65, 1.8, 1.5][v % 3] * long);

/** Frustning: luft genom fladdrande läppar. */
function blow(k: Kit, sec: number): Sig {
  const a = k.noise(sec, 'pink');
  const out = k.empty(sec);
  for (const [f, g] of [[215, 1], [1180, 0.42], [3700, 0.42]] as const) k.add(out, k.filter(a.slice() as Sig, 'band', f, 2.98), 0, g);
  let ph = 0;
  let amp = 1;
  let last = 0;
  return k.shape(out, (t) => {
    const before = ph;
    ph = (ph + (t - last) * 41 * (1 + 0.55 * t)) % 1;
    last = t;
    if (ph < before) amp = 1 - 0.78 * k.rnd();
    const flap = ph < 0.41 ? Math.sin((Math.PI * ph) / 0.41) : 0;
    return (0.22 + 0.78 * flap * amp) * hump(0, sec, 0.44, 0.85)(t);
  });
}

/** Vildsvinets grymtningar: korta, sträva och djupa. */
function grunt(k: Kit, sec: number, pitch: number): Sig {
  const a = k.voice(sec, line([[0, pitch * 1.15], [sec * 0.3, pitch * 1.3], [sec, pitch * 0.75]], true), [[330, 130, 1], [780, 190, 0.8], [1500, 300, 0.5], [2500, 420, 0.35]], { breath: 0.5, rough: 0.1, tilt: 4200 });
  return k.shape(a, hump(0, sec, 0.3, 1));
}

/** En hov mot marken: ihåligt klapp med en dov duns under. */
function hoof(k: Kit): Sig {
  const a = k.empty(0.17);
  const f = 930 * k.r(0.93, 1.07);
  k.add(a, thud(k, 122, 0.075, 700, 0.0015), 0, 0.13);
  k.add(a, k.crack(0.16, [[f, 0.068, 1], [f * 1.8, 0.016, 0.82], [f * 5.3, 0.01, 0.08]], 3), 0, 1.2);
  return k.add(a, crumbs(k, 0.1, 5, 1700, (t) => 1 - t / 0.1), 0.01, 0.1);
}

function step(k: Kit): Sig {
  const a = k.empty(0.4);
  const foot = (t: number, g: number): void => {
    k.add(a, thud(k, 115, 0.11, 560, 0.0053), t, g * 0.92);
    k.add(a, k.grains(0.24, (u) => 75 * (1 - u / 0.24), () => {
      const lo = 1250 * k.r(0.6, 1.6);
      const s = k.r(0.005, 0.03);
      return k.puff(s, lo, lo * 1.45, hump(0, s, 0.3));
    }, (u) => (1 - u / 0.24) ** 2.3), t + 0.004, g * 0.53);
    k.add(a, k.puff(0.07, 1230, 3100, hump(0, 0.07, 0.35, 1.2), 'pink'), t, g * 0.2);
  };
  // Hälen först, sedan tårna.
  foot(0, 1);
  foot(0.098, 0.14);
  return a;
}

export const CREATURES: Record<string, SoundSpec> = {
  sheep: { label: 'Får', group: 'ambience', variants: 4, gain: -11, gap: 0.25, max: 2, bend: 0.06, make: baa },
  sheepDeath: { label: 'Får slaktas', group: 'fight', variants: 2, gain: -13, gap: 0.2, max: 2, bend: 0.05, make: (k, v) => {
    const a = k.empty(0.75);
    k.add(a, k.shape(baa(k, v + 2), line([[0, 1], [0.24, 1], [0.34, 0]])));
    return k.add(a, thud(k, 85, 0.13, 700), 0.36, 0.3);
  } },
  boar: { label: 'Vildsvin grymtar', group: 'ambience', variants: 3, gain: -12, gap: 0.3, max: 2, bend: 0.08, make: (k) => {
    const a = k.empty(0.75);
    k.add(a, grunt(k, k.r(0.16, 0.22), k.r(82, 104)), 0, 1);
    k.add(a, grunt(k, k.r(0.12, 0.17), k.r(88, 112)), k.r(0.27, 0.33), 0.8);
    return k.rnd() < 0.5 ? a : k.add(a, grunt(k, 0.13, k.r(78, 96)), 0.54, 0.6);
  } },
  boarAngry: { label: 'Vildsvin anfaller', group: 'fight', variants: 3, gain: -9, gap: 0.25, max: 2, bend: 0.07, make: (k, v) => {
    const s = k.r(0.4, 0.55);
    return k.add(k.add(k.empty(s + 0.3), throat(k, BOAR, [0.72, 0.8, 0.66][v % 3], s)), grunt(k, 0.22, 95), s - 0.03, 0.9);
  } },
  boarDeath: { label: 'Vildsvin faller', group: 'fight', variants: 2, gain: -9, gap: 0.25, max: 2, bend: 0.05, make: (k, v) => {
    const a = k.empty(1.1);
    k.add(a, throat(k, BOAR, v ? 1.05 : 0.95, 0.6));
    k.add(a, grunt(k, 0.26, 78), 0.5, 0.8);
    return k.add(a, thud(k, 75, 0.2, 800), 0.72, 0.4);
  } },
  deerDeath: { label: 'Hjort faller', group: 'fight', variants: 2, gain: -12, gap: 0.25, max: 2, bend: 0.06, make: (k, v) => {
    const a = k.empty(0.95);
    k.add(a, throat(k, DEER, v ? 1.06 : 0.94, 0.5));
    return k.add(a, thud(k, 80, 0.16, 800), 0.5, 0.35);
  } },
  neigh: { label: 'Häst gnäggar', group: 'place', variants: 3, gain: -12, gap: 0.5, max: 1, bend: 0.05, make: (k, v) => neigh(k, v, 1) },
  horseDeath: { label: 'Ryttare faller', group: 'fight', variants: 3, gain: -9, gap: 0.15, max: 2, bend: 0.06, make: (k, v) => {
    const a = k.empty(1.35);
    k.add(a, neigh(k, v, 0.45));
    k.add(a, thud(k, 70, 0.26, 900), 0.6, 0.55);
    k.add(a, thud(k, 90, 0.16, 900), 0.78, 0.3);
    for (let i = 0; i < 3; i++) k.add(a, metal(k, 0.35, k.r(1000, 1900), 0.16, 0.7), 0.58 + i * 0.09, 0.07);
    return a;
  } },
  snort: { label: 'Häst frustar', group: 'ui', variants: 3, gain: -13, gap: 0.3, max: 1, bend: 0.07, make: (k) => blow(k, k.r(0.68, 0.8)) },
  gallop: { label: 'Galopp', group: 'move', variants: 5, gain: -14, gap: 0.07, max: 4, bend: 0.08, make: (k) => {
    // Tre hovslag i följd: da-da-dum. Ett ljud per galoppsprång.
    const a = k.empty(0.42);
    const w = k.r(0.08, 0.09);
    k.add(a, hoof(k), 0, 0.42);
    k.add(a, hoof(k), w, 0.52);
    return k.add(a, hoof(k), w * 2.06, 1);
  } },
  hoof: { label: 'Häst skrittar', group: 'move', variants: 5, gain: -18, gap: 0.07, max: 3, bend: 0.08, make: (k) => k.add(k.add(k.empty(0.4), hoof(k), 0, 1), hoof(k), k.r(0.2, 0.24), 0.75) },
  step: { label: 'Fotsteg', group: 'move', variants: 6, gain: -24, gap: 0.07, max: 3, bend: 0.1, make: step },
  march: { label: 'Steg i rustning', group: 'move', variants: 6, gain: -25, gap: 0.075, max: 3, bend: 0.08, make: (k) => k.add(k.add(k.empty(0.3), step(k)), k.grains(0.12, 60, () => metal(k, 0.12, k.r(2600, 4200), 0.05, 0.7), (t) => 1 - t / 0.13), 0.015, 0.16) },
  wheels: { label: 'Hjul som knarrar', group: 'move', variants: 4, gain: -15, gap: 0.25, max: 2, bend: 0.07, make: (k) => {
    // Hjulen mullrar över marken, axeln gnisslar till och stommen skakar.
    const s = 0.85;
    const a = k.puff(s, 160, 900, hump(0, s, 0.5, 1), 'pink');
    const f = k.r(110, 150);
    k.add(a, k.creak(0.22, line([[0, f], [0.12, f * 1.7], [0.22, f * 1.2]]), [[610, 0.012, 1], [1560, 0.009, 0.8], [2800, 0.007, 0.5]], hump(0, 0.22), 0.16), k.r(0.1, 0.4), 0.3);
    k.add(a, wood(k, 0.8, 0.8), k.r(0.05, 0.25), 0.6);
    k.add(a, wood(k, 0.65, 0.8), k.r(0.35, 0.6), 0.4);
    return k.add(a, crumbs(k, s, 34, 1500, hump(0, s)), 0, 0.35);
  } },
  rideOut: { label: 'Ryttare rider ut', group: 'place', variants: 2, gain: -10, gap: 0.3, max: 1, bend: 0.04, make: (k, v) => {
    const a = k.empty(1.3);
    k.add(a, neigh(k, v, 0.55));
    for (const t of [0.42, 0.52, 0.62, 0.84, 0.94, 1.04]) k.add(a, hoof(k), t, t > 0.8 ? 0.3 : 0.5);
    return a;
  } },
  feather: { label: 'Skyttar gör sig redo', group: 'ui', variants: 3, gain: -13, gap: 0.2, max: 1, bend: 0.06, make: (k) => {
    // Bågen spänns: strängen knarrar, pilen läggs an.
    const a = k.empty(0.55);
    k.add(a, k.creak(0.24, line([[0, 120], [0.24, 260]]), [[720, 0.012, 1], [1500, 0.009, 0.8], [2600, 0.006, 0.5]], hump(0, 0.24, 0.7), 0.14), 0.09, 0.45);
    k.add(a, wood(k, 0.26, 0.5), 0, 0.5);
    return k.add(a, whoosh(k, 0.22, 900, 2600, 1), 0.03, 0.5);
  } },
  cloth: { label: 'Villager gör sig redo', group: 'ui', variants: 4, gain: -14, gap: 0.12, max: 2, bend: 0.07, make: (k) => {
    const a = k.empty(0.3);
    k.add(a, wood(k, k.r(0.36, 0.48), 0.8, 0.8), 0, 0.8);
    k.add(a, wood(k, k.r(0.3, 0.38), 0.7, 0.8), k.r(0.075, 0.095), 0.55);
    return k.add(a, rustle(k, 0.22, 170, hump(0, 0.22, 0.3)), 0, 0.3);
  } },
};
