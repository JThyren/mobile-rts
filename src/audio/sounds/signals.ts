// Gränssnittet, varningar och omgivningen.

import { hump, line, type Kit, type Sig } from '../dsp';
import { bell, coin, coins, drum, horn, rustle, seq, thud, whoosh, wood, type SoundSpec } from './parts';
import { anvil, choir } from './places';

/** Litet trätick: knapparnas ljud. */
const tick = (k: Kit, f: number, decay = 0.035): Sig => k.strike(0.09, [[f, decay, 1], [f * 2.32, decay * 0.7, 0.5], [f * 4.1, decay * 0.45, 0.22]], 0.0012, 0.01);
/** Mjuk trästav (som en marimba). */
const bar = (k: Kit, f: number, t60 = 0.4): Sig => k.strike(t60 * 1.3, [[f, t60, 1], [f * 3.95, t60 * 0.3, 0.25], [f * 9.2, t60 * 0.1, 0.08]], 0.0018, 0.001);

export const UI: Record<string, SoundSpec> = {
  tap: { label: 'Knapp', group: 'ui', variants: 3, gain: -19, gap: 0.03, max: 3, bend: 0.03, make: (k) => tick(k, k.r(820, 880)) },
  open: { label: 'Öppna meny', group: 'ui', variants: 2, gain: -18, gap: 0.05, max: 2, bend: 0.02, make: (k) => seq(k, 0.16, [[0, 0.7, tick(k, 660)], [0.055, 1, tick(k, 930)]]) },
  close: { label: 'Stäng meny, avmarkera', group: 'ui', variants: 2, gain: -20, gap: 0.05, max: 2, bend: 0.02, make: (k) => seq(k, 0.16, [[0, 0.8, tick(k, 880)], [0.055, 0.9, tick(k, 620)]]) },
  order: { label: 'Order', group: 'ui', variants: 3, gain: -15, gap: 0.05, max: 2, bend: 0.03, make: (k) => k.add(wood(k, 0.42, 0.55, 0.7), thud(k, 135, 0.05, 700), 0, 0.5) },
  orderAttack: { label: 'Anfallsorder', group: 'ui', variants: 2, gain: -9, gap: 0.08, max: 2, bend: 0.03, make: (k) => seq(k, 0.6, [[0, 0.8, drum(k, 96, 0.2, 0.6)], [0.13, 1, drum(k, 78, 0.3, 0.6)]]) },
  rally: { label: 'Samlingsplats', group: 'ui', variants: 2, gain: -14, gap: 0.08, max: 2, bend: 0.03, make: (k) => k.add(k.add(wood(k, 0.5, 0.7), whoosh(k, 0.16, 500, 1100, 0.9), 0.05, 0.4), whoosh(k, 0.14, 600, 1200, 0.9), 0.16, 0.25) },
  queued: { label: 'Lagt i kö', group: 'ui', variants: 2, gain: -16, gap: 0.04, max: 3, bend: 0.02, make: (k) => seq(k, 0.35, [[0, 0.8, bar(k, 440, 0.16)], [0.06, 0.9, bar(k, 587.3, 0.2)]]) },
  cancel: { label: 'Avbryt', group: 'ui', variants: 1, gain: -16, gap: 0.05, max: 2, bend: 0.02, make: (k) => seq(k, 0.35, [[0, 0.9, bar(k, 493.9, 0.16)], [0.07, 0.9, bar(k, 369.9, 0.2)]]) },
  error: { label: 'Går inte', group: 'ui', variants: 1, gain: -11, gap: 0.15, max: 1, bend: 0, make: (k) => {
    const dull = (f: number): Sig => k.filter(k.strike(0.2, [[f, 0.14, 1], [f * 1.06, 0.12, 0.8], [f * 2.4, 0.05, 0.3]], 0.003, 0.002), 'low', 1300);
    return seq(k, 0.36, [[0, 1, dull(196)], [0.12, 1, dull(185)]]);
  } },
  trade: { label: 'Köpa och sälja', group: 'ui', variants: 3, gain: -13, gap: 0.05, max: 2, bend: 0.03, make: (k) => coins(k, 0.3) },
  soldier: { label: 'Fotsoldat gör sig redo', group: 'ui', variants: 3, gain: -15, gap: 0.15, max: 1, bend: 0.05, make: (k) => {
    const a = k.empty(0.4);
    k.add(a, thud(k, 110, 0.06, 900), 0, 0.6);
    k.add(a, wood(k, 0.5, 0.6, 0.8), 0, 0.5);
    return k.add(a, k.grains(0.2, 42, () => k.strike(0.16, [[k.r(1900, 3600), 0.09, 1], [k.r(3700, 5200), 0.06, 0.6]], 0.0006), (t) => 1 - t / 0.22), 0.01, 0.42);
  } },
  monk: { label: 'Munk gör sig redo', group: 'ui', variants: 2, gain: -14, gap: 0.3, max: 1, bend: 0.01, make: (k) => k.room(bell(k, 0.9, 1046, 0.9, 0.2), 0.5, 0.2) },
};

export const ALERTS: Record<string, SoundSpec> = {
  attacked: {
    label: 'Du blir anfallen', group: 'alert', variants: 1, gain: -3, gap: 2, max: 1, bend: 0,
    make: (k) => {
      const a = k.empty(1.35);
      k.add(a, horn(k, 0.2, 293.7, { attack: 0.03, bright: 1.25 }), 0, 0.9);
      k.add(a, horn(k, 0.95, 440, { attack: 0.04, bright: 1.35, release: 0.35 }), 0.2, 1);
      k.add(a, horn(k, 0.95, 293.7, { attack: 0.05, bright: 1, release: 0.35 }), 0.2, 0.45);
      return k.room(a, 1, 0.22);
    },
  },
  ageUp: {
    label: 'Ny epok', group: 'alert', variants: 1, gain: -1, gap: 3, max: 1, bend: 0,
    make: (k) => {
      // Fanfar: d–d–a och ett öppet slutackord, med pukor och klockor.
      const [d, fis, aa, dd, fiss] = [146.8, 185, 220, 293.7, 370];
      const a = k.empty(3.3);
      const call = (t: number, s: number, notes: readonly number[], b: number): void => notes.forEach((f, i) => k.add(a, horn(k, s, f, { attack: 0.045, bright: b, release: Math.min(0.6, s * 0.35) }), t + i * 0.004, i === notes.length - 1 ? 0.75 : 0.5));
      call(0, 0.24, [d, aa, dd], 1);
      call(0.27, 0.13, [d, aa, dd], 1);
      call(0.42, 0.42, [d, aa, dd, 440], 1.15);
      call(0.9, 2.1, [d, fis, aa, dd, fiss, 587.3], 1.35);
      for (const [t, g] of [[0, 0.8], [0.27, 0.5], [0.42, 0.8], [0.72, 0.4], [0.81, 0.55], [0.9, 1.1]] as const) k.add(a, drum(k, 73.4, 0.6, 0.4), t, g);
      k.add(a, bell(k, 2.2, 587.3, 2.4, 0.2), 0.9, 0.5);
      k.add(a, bell(k, 2, 880, 2, 0.2), 1.1, 0.3);
      k.add(a, k.puff(2, 3500, 13000, line([[0, 0], [0.02, 1], [0.4, 0.45], [2, 0]])), 0.9, 0.12);
      return k.room(a, 1.5, 0.28);
    },
  },
  enemyAge: { label: 'Fienden når en ny epok', group: 'alert', variants: 1, gain: -8, gap: 3, max: 1, bend: 0, make: (k) => k.filter(k.room(seq(k, 1.9, [[0, 0.8, horn(k, 0.6, 146.8, { bright: 0.7 })], [0.62, 1, horn(k, 1.2, 174.6, { bright: 0.8, release: 0.6 })], [0, 0.8, drum(k, 62, 0.6)], [0.62, 0.8, drum(k, 62, 0.7)]]), 1.6, 0.55, 2000), 'low', 2200) },
  researched: { label: 'Uppgradering klar', group: 'alert', variants: 1, gain: -9, gap: 0.3, max: 1, bend: 0, make: (k) => k.room(seq(k, 1.4, [[0, 0.8, anvil(k)], [0.17, 0.7, bar(k, 587.3, 0.7)], [0.27, 0.7, bar(k, 740, 0.7)], [0.37, 0.9, bar(k, 880, 0.9)]]), 0.8, 0.22) },
  townCenterBuilt: { label: 'Nytt stadshus klart', group: 'alert', variants: 1, gain: -7, gap: 1, max: 1, bend: 0, make: (k) => k.room(seq(k, 2.4, [[0, 1, bell(k, 1.8, 523.3, 2)], [0.34, 0.9, bell(k, 1.8, 659.3, 2)], [0.68, 1, bell(k, 1.7, 784, 2)]]), 0.9, 0.2) },
  relic: { label: 'Relik upptagen', group: 'alert', variants: 1, gain: -9, gap: 0.5, max: 1, bend: 0, make: (k) => k.room(k.add(k.add(choir(k, 1.5, [196, 293.7]), bell(k, 1.4, 1174.7, 1.3, 0.2), 0.05, 0.25), bell(k, 1.2, 1568, 1.1, 0.2), 0.2, 0.18), 1.2, 0.4) },
  relicStored: { label: 'Relik i klostret', group: 'alert', variants: 1, gain: -7, gap: 0.5, max: 1, bend: 0, make: (k) => k.room(k.add(k.add(choir(k, 2.1, [146.8, 220, 293.7, 370], 0.25), bell(k, 2, 587.3, 2.2, 0.15), 0.1, 0.4), k.grains(0.5, 24, () => coin(k), 0.7), 0.5, 0.18), 1.4, 0.4) },
  relicLost: { label: 'Reliken tappades', group: 'alert', variants: 1, gain: -8, gap: 0.5, max: 1, bend: 0, make: (k) => k.room(seq(k, 1.6, [[0, 1, choir(k, 0.8, [220, 261.6], 0.12)], [0.55, 1, choir(k, 1, [174.6, 207.7], 0.15)], [0, 0.5, thud(k, 80, 0.15, 900)]]), 1.2, 0.35) },
  converted: { label: 'Du omvände en fiende', group: 'alert', variants: 1, gain: -7, gap: 0.5, max: 1, bend: 0, make: (k) => k.room(k.add(k.add(choir(k, 1.8, [196, 246.9, 293.7, 392], 0.2), bell(k, 1.6, 784, 1.8, 0.15), 0.05, 0.4), bell(k, 1.5, 1174.7, 1.5, 0.15), 0.22, 0.3), 1.2, 0.35) },
  convertedAway: { label: 'En av dina omvändes', group: 'alert', variants: 1, gain: -6, gap: 0.5, max: 1, bend: 0, make: (k) => k.room(k.add(k.add(choir(k, 1.8, [146.8, 174.6, 207.7], 0.2), bell(k, 1.6, 233, 2, 0.1), 0.02, 0.6), drum(k, 58, 0.6), 0, 0.7), 1.2, 0.35) },
  warning: { label: 'Åkern är slut, ingen resurs nära', group: 'alert', variants: 1, gain: -12, gap: 0.6, max: 1, bend: 0, make: (k) => seq(k, 0.7, [[0, 0.8, bar(k, 440, 0.3)], [0.15, 0.9, bar(k, 349.2, 0.45)]]) },
  start: { label: 'Matchen börjar', group: 'alert', variants: 1, gain: -6, gap: 2, max: 1, bend: 0, make: (k) => k.room(seq(k, 2.1, [[0, 0.8, horn(k, 0.5, 146.8)], [0, 0.8, drum(k, 73.4, 0.5)], [0.5, 1, horn(k, 1.5, 220, { bright: 1.1, release: 0.6 })], [0.5, 0.5, horn(k, 1.5, 146.8, { bright: 0.9, release: 0.6 })], [0.5, 0.9, drum(k, 73.4, 0.7)]]), 1.2, 0.28) },
};

/** Fågel: en rad korta visslingar. [tid, längd, från Hz, till Hz, styrka] */
function song(k: Kit, sec: number, notes: readonly (readonly [number, number, number, number, number])[], buzz = 0): Sig {
  const a = k.empty(sec);
  for (const [t, len, f0, f1, g] of notes) {
    const rate = buzz ? k.r(70, 110) : 0;
    const n = k.tone(len, (u) => (f0 + (f1 - f0) * (u / len)) * (1 + (buzz ? buzz * Math.sin(u * rate * 6.28) : 0)), (h) => [0, 1, 0.07, 0.03][h], 3);
    k.add(a, k.shape(n, hump(0, len, 0.35, 0.9)), t, g);
  }
  return a;
}

export const AMBIENCE: Record<string, SoundSpec> = {
  wind: {
    label: 'Vind', group: 'ambience', variants: 1, gain: -23, max: 1, bend: 0,
    make: (k) => {
      const s = 14;
      const [p1, p2] = [k.r(0, 6), k.r(0, 6)];
      // Byarna går jämnt upp i 12 s, så att slingan sluter sig.
      const gust = (t: number): number => 0.5 + 0.28 * Math.sin((t * 6.283 * 2) / 12 + p1) + 0.2 * Math.sin((t * 6.283 * 7) / 12 + p2);
      const a = k.noise(s, 'pink');
      k.filter(a, 'high', 420);
      k.filter(a, 'low', 2400, 0.7);
      k.shape(a, (t) => 0.5 + 0.25 * gust(t));
      // Det svaga vinandet i byarna, och löven.
      const howl = k.noise(s, 'pink');
      k.filter(howl, 'band', (t) => 380 + 420 * gust(t), 6);
      k.add(a, k.shape(howl, (t) => 0.25 + gust(t)), 0, 0.8);
      const high = k.noise(s, 'pink');
      k.filter(high, 'band', (t) => 820 + 620 * gust(t + 0.7), 9);
      k.add(a, k.shape(high, (t) => gust(t) ** 1.5), 0, 0.8);
      const leaves = k.noise(s, 'white');
      k.filter(leaves, 'band', 3000, 0.6);
      k.add(a, k.shape(leaves, (t) => 0.16 * gust(t) ** 1.5));
      return k.loop(a, 2);
    },
  },
  bird: {
    label: 'Fågelsång', group: 'ambience', variants: 6, gain: -21, gap: 0.4, max: 2, bend: 0.07,
    make: (k, v) => {
      const n: [number, number, number, number, number][] = [];
      if (v === 0) {
        // Talgoxe: ti-ta ti-ta ti-ta.
        for (let i = 0; i < 4; i++) n.push([i * 0.32, 0.12, 4700, 4550, 1], [i * 0.32 + 0.15, 0.13, 3550, 3450, 0.9]);
        return song(k, 1.4, n);
      }
      if (v === 1) {
        // Koltrast: lugna flöjttoner.
        let t = 0;
        for (let i = 0; i < 6; i++) {
          const f = k.r(1700, 2700);
          const len = k.r(0.09, 0.24);
          n.push([t, len, f, f * k.r(0.8, 1.22), k.r(0.7, 1)]);
          t += len + k.r(0.02, 0.08);
        }
        n.push([t, 0.12, 4200, 5600, 0.35], [t + 0.13, 0.1, 5200, 4100, 0.3]);
        return song(k, t + 0.35, n);
      }
      if (v === 2) {
        // Bofink: snabb fallande drill med knorr på slutet.
        for (let i = 0; i < 11; i++) n.push([i * 0.085, 0.06, 5200 - i * 190, 4100 - i * 170, 0.5 + i * 0.04]);
        n.push([0.96, 0.1, 2600, 4300, 1], [1.07, 0.13, 4300, 2500, 0.9]);
        return song(k, 1.3, n);
      }
      if (v === 3) {
        // Gråsparv: enstaka kvitter.
        for (let i = 0; i < 4; i++) n.push([i * k.r(0.2, 0.26), 0.07, k.r(4300, 5100), k.r(3300, 3900), k.r(0.6, 1)]);
        return song(k, 1.2, n, 0.05);
      }
      if (v === 4) {
        // Gransångare: silt-salt.
        for (let i = 0; i < 6; i++) n.push([i * 0.23, 0.09, i % 2 ? 4000 : 4900, i % 2 ? 3700 : 4500, 0.9]);
        return song(k, 1.5, n);
      }
      // Rödhake: höga, porlande toner.
      let t = 0;
      for (let i = 0; i < 12; i++) {
        const f = k.r(3200, 6400);
        const len = k.r(0.035, 0.11);
        n.push([t, len, f, f * k.r(0.75, 1.3), k.r(0.4, 1)]);
        t += len + k.r(0.005, 0.04);
      }
      return song(k, t + 0.1, n);
    },
  },
  cuckoo: { label: 'Gök långt bort', group: 'ambience', variants: 1, gain: -25, gap: 5, max: 1, bend: 0.02, make: (k) => {
    const a = song(k, 2.7, [0, 1.25].flatMap((t) => [[t, 0.17, 700, 690, 0.9], [t + 0.36, 0.26, 560, 548, 1]] as [number, number, number, number, number][]));
    return k.room(k.filter(a, 'low', 1500), 1.4, 0.5, 1500);
  } },
  leaves: { label: 'Löv i vinden', group: 'ambience', variants: 3, gain: -26, gap: 1, max: 1, bend: 0.1, make: (k) => {
    const s = k.r(1.6, 2.4);
    const a = rustle(k, s, 240, hump(0, s, 0.45));
    return k.add(a, k.puff(s, 1500, 5200, hump(0, s, 0.45), 'pink'), 0, 0.3);
  } },
};
