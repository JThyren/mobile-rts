// Delar som flera ljud använder: trä, sten, metall, mynt, löv och dunsar.

import type { ClipName } from '../clips';
import { hit, hump, line, type Kit, type Mode, type Sig } from '../dsp';

/** Vilken sorts ljud det är: styr volymen i kontrollpanelen. */
export type SoundGroup = 'work' | 'fight' | 'move' | 'place' | 'ui' | 'alert' | 'ambience';

export interface SoundSpec {
  /** Namn i provlyssningen (⚙ Ljud). */
  label: string;
  group: SoundGroup;
  /** Antal varianter som växlas slumpvis, så att det inte låter som en maskin. */
  variants: number;
  /** Styrka i dB jämfört med de andra ljuden. */
  gain: number;
  /** Minsta tid mellan två likadana ljud (s) och flest samtidigt. */
  gap?: number;
  max?: number;
  /** Hur mycket tonhöjden varierar från gång till gång (andel). */
  bend?: number;
  /** Rummets svans (0 = torrt). Utomhusljud får en kort, svag svans av sig själva. */
  air?: number;
  /** Receptet bygger på en inspelning, som måste vara läst först. */
  clip?: ClipName;
  make(k: Kit, variant: number): Sig;
}

/** Träkropp: size 1 = tjock stam, 0.5 = planka, 0.25 = pinne. ring = hur länge den klingar. */
export function woodModes(size: number, ring = 1, bright = 1): Mode[] {
  const f = 190 / size ** 0.9;
  return [
    [f, 0.13 * ring, 1], [f * 1.72, 0.1 * ring, 0.8], [f * 2.61, 0.085 * ring, 0.62 * bright], [f * 3.9, 0.06 * ring, 0.45 * bright],
    [f * 5.4, 0.045 * ring, 0.3 * bright], [f * 7.7, 0.03 * ring, 0.2 * bright],
  ];
}

interface Impact {
  /** Grundton. */
  f: number;
  /** Bruset: hur länge, hur mycket kortare uppåt, styrka per band och hur smala banden är. */
  noise: number;
  thin: number;
  slope: number;
  q: number;
  /** Tonerna: hur länge, styrka per oktav och avstånd mellan dem. */
  ring: number;
  tilt: number;
  spread: number;
  /** Anslaget i sekunder. Under några millisekunder låter det som ett skott i stället för ett slag. */
  attack: number;
  /** Brusets styrka jämfört med tonerna. */
  mix: number;
}

/** Slag mot något hårt: brus i fem band formade av föremålets storlek, plus tolv korta, ojämna toner. */
export function impact(k: Kit, o: Impact): Sig {
  const sec = Math.max(o.noise, o.ring) * 1.5 + 0.1;
  const a = k.empty(sec);
  k.add(a, k.crack(sec, [0.8, 1.7, 3.4, 6.5, 12].map((r, i) => [o.f * r, o.noise / (1 + i * o.thin), 2 ** (o.slope * i)] as const), o.q, o.attack), 0, o.mix);
  const modes: Mode[] = [];
  let f = o.f;
  for (let i = 0; i < 13 && f < 9000; i++) {
    modes.push([f, o.ring / (1 + i * 0.2), k.r(0.4, 1) * 2 ** (o.tilt * Math.log2(f / o.f))]);
    f *= k.r(o.spread, o.spread * 1.22);
  }
  return k.add(a, k.strike(sec, modes, 0.0005 + o.attack * 0.4, 0.03));
}

/**
 * Slag mot trä. size 1 = tjock stam, 0.5 = planka, 0.25 = pinne. ring = hur länge det klingar,
 * bright = hur mycket smäll jämfört med duns.
 */
export const wood = (k: Kit, size: number, ring = 1, bright = 1): Sig =>
  impact(k, { f: 285 / size ** 0.8, noise: 0.12 * ring, thin: 1, slope: 0.19 + 0.35 * Math.log2(bright), q: 1.12, ring: 0.07 * ring, tilt: 0.08, spread: 1.29, attack: 0.0038, mix: 1.5 });

/**
 * Mjukt slag mot trä: som en träklubba. Långsammare anslag och nästan inget över cut Hz, så att det går att höra
 * hundratals gånger utan att skära i öronen (ägaren tyckte att bygge och skörd lät för hårt).
 */
export function softWood(k: Kit, size: number, ring = 1, cut = 2300): Sig {
  const a = impact(k, { f: 330 / size ** 0.8, noise: 0.13 * ring, thin: 1.1, slope: -0.1, q: 1, ring: 0.1 * ring, tilt: -0.25, spread: 1.33, attack: 0.008, mix: 1.1 });
  return mellow(k, a, cut);
}

/** Tar bort det vassa: två mjuka filter i följd över cut Hz, och en rundad början. */
export function mellow(k: Kit, a: Sig, cut: number, attack = 0.006): Sig {
  k.filter(a, 'low', cut, 0.6);
  k.filter(a, 'low', cut * 1.5, 0.6);
  return k.shape(a, (t) => (t < attack ? Math.sin((t / attack) * (Math.PI / 2)) ** 2 : 1));
}

/** Sten mot sten: hårda, korta toner högt upp. */
export const stone = (k: Kit, size: number): Sig =>
  impact(k, { f: 666 / size, noise: 0.1, thin: 0.25, slope: -0.05, q: 0.85, ring: 0.13, tilt: -0.55, spread: 1.31, attack: 0.0048, mix: 0.8 });

/** Metall: ojämnt fördelade toner. size 1 = svärdsklinga, t60 = hur länge den ringer. */
export function metal(k: Kit, sec: number, freq: number, t60: number, bright = 1, contact = 0.0008): Sig {
  const ratios = [1, 1.52, 2.09, 2.76, 3.41, 4.23, 5.18, 6.31, 7.6];
  const modes: Mode[] = [];
  ratios.forEach((r, i) => {
    const amp = (0.55 + 0.45 * k.rnd()) * bright ** (i * 0.5) / (1 + i * 0.22);
    const f = freq * r * k.about(0.035);
    // Två nästan lika toner svävar mot varandra, som i en riktig klinga.
    modes.push([f, t60 / (1 + i * 0.28), amp], [f * k.r(1.004, 1.012), t60 / (1.15 + i * 0.3), amp * 0.6]);
  });
  return k.strike(sec, modes, contact, 0.004);
}

/** Ett mynt som slår mot andra mynt. */
export function coin(k: Kit): Sig {
  const f = k.r(2600, 4200);
  const t = 0.25 * k.r(0.6, 1.3);
  const a = k.strike(0.36, [[f, t, 1], [f * 1.69, t * 0.8, 0.42], [f * 1.9, t * 0.6, 0.53], [f * 3.41, t * 0.4, 0.72]], 0.0004, 0.05);
  return k.add(a, k.puff(0.02, 4000, 14000, hit(0.0003, 0.008)), 0, 0.74);
}
/** En näve mynt som rasslar. */
export const coins = (k: Kit, sec = 0.45): Sig => k.grains(sec, line([[0, 70], [sec, 10]]), () => coin(k), line([[0, 1], [sec, 0.37]]));

/** Ett löv eller en kvist som skaver. */
export function leaf(k: Kit): Sig {
  const lo = k.r(2200, 5200);
  const s = k.r(0.004, 0.018);
  return k.puff(s * 2.5, lo, lo * k.r(1.5, 2.6), hump(0, s * 2.5, 0.3));
}

/** Prasslande löv: density = löv per sekund. */
export const rustle = (k: Kit, sec: number, density: number, env: (t: number) => number): Sig => k.grains(sec, density, () => leaf(k), env);

/** Smulor av jord, grus eller flis. */
export function crumbs(k: Kit, sec: number, count: number, pitch: number, env: (t: number) => number): Sig {
  return k.grains(sec, count / sec, () => {
    const f = pitch * k.r(0.6, 1.9);
    return k.strike(0.04, [[f, k.r(0.008, 0.028), 1], [f * 1.7, 0.012, 0.6]], 0.0006, 0.05);
  }, env);
}

/** Kropp eller säck som faller på mark: mest brus, så att det hörs även i telefonens lilla högtalare. */
export function thud(k: Kit, low: number, decay: number, soft = 900, attack = 0.006): Sig {
  const a = k.crack(decay + 0.12, [[low * 1.3, decay, 1.5], [low * 2.6, decay * 0.85, 1.5], [low * 5, decay * 0.6, 1.1], [soft * 0.8, decay * 0.45, 0.7], [soft * 1.8, decay * 0.2, 0.3]], 0.8, attack);
  return k.add(a, k.thump(decay + 0.12, low * 1.9, low, 0.02, decay), 0, 0.35);
}

/** Något som viner genom luften: brus som sveper upp och ner i tonhöjd. */
export function whoosh(k: Kit, sec: number, from: number, top: number, q = 1, peakAt = 0.7, open = 3): Sig {
  const a = k.noise(sec, 'pink');
  const f = (t: number): number => from + (top - from) * hump(-0.02, sec * 1.15, peakAt, 1.3)(t);
  k.filter(a, 'band', f, q);
  k.filter(a, 'low', (t) => f(t) * open, 0.7);
  return k.shape(a, hump(0, sec, peakAt, 2));
}

/** Kyrkklocka: hum, prim, ters, kvint, nominal och övertonerna ovanför. */
export function bell(k: Kit, sec: number, freq: number, t60: number, soft = 0): Sig {
  // Kyrkklockans klang sitter i de höga deltonerna; hum och prim hörs svagt under.
  const modes: Mode[] = [];
  for (const r of [0.5, 1, 1.183, 1.506, 2, 2.51, 2.66, 3.01, 3.6, 4.17, 5.43, 6.8, 8.2, 9.8, 11.6, 13.7]) {
    const amp = r < 1 ? 0.1 + 0.3 * soft : r < 1.9 ? 0.4 + 0.5 * soft : 1.9 * r ** (-0.1 - 2 * soft);
    const t = t60 * r ** -0.64;
    modes.push([freq * r, t, amp], [freq * r * 1.0041, t * 0.9, amp * 0.6]);
  }
  return k.strike(sec, modes, 0.0026 + soft * 0.003, 0);
}

/** Horn (lur av horn eller mässing): klangen öppnar sig när tonen blåses starkare. */
export function horn(k: Kit, sec: number, freq: number, o: { attack?: number; bright?: number; scoop?: number; release?: number } = {}): Sig {
  const { attack = 0.07, bright = 1, scoop = 0.06, release = 0.14 } = o;
  const blow = (t: number): number => Math.min(1, t / attack) * Math.min(1, Math.max(0, sec - t) / release);
  const wob = k.r(0, 6);
  const pitch = (t: number): number => freq * (1 - scoop * Math.exp(-t / 0.035)) * (1 + 0.0035 * Math.sin(t * 33 + wob) * Math.min(1, t * 2.5));
  const a = k.tone(sec, pitch, (n, t) => {
    const b = blow(t);
    const reach = 1.2 + 5.5 * b * bright;
    return (b ** 0.8 * Math.exp(-(n - 1) / reach)) / (1 + 0.12 * n);
  }, 18);
  k.filter(a, 'peak', 520, 1.1, 5);
  k.filter(a, 'peak', 1350, 1.3, 4);
  const air = k.puff(sec, 400, 2600, (t) => blow(t) * (0.03 + 0.12 * Math.exp(-t / 0.05)));
  return k.add(a, air, 0, 1);
}

/** Trumma med skinn: ton som faller, skinnets övertoner och klubbans duns. */
export function drum(k: Kit, freq: number, decay: number, snap = 0.5): Sig {
  const a = k.thump(decay + 0.1, freq * 1.7, freq, 0.03, decay);
  k.add(a, k.strike(decay + 0.1, [[freq * 1.59, decay * 0.5, 0.5], [freq * 2.14, decay * 0.4, 0.35], [freq * 2.65, decay * 0.3, 0.25], [freq * 3.6, decay * 0.2, 0.2]], 0.004, 0.01), 0, 0.8);
  return k.add(a, k.puff(0.08, 300, 2400, hit(0.0008, 0.05)), 0, snap);
}

/** Flera ljud i följd: [tid, styrka, ljud]. */
export function seq(k: Kit, sec: number, parts: readonly (readonly [number, number, Sig])[]): Sig {
  const out = k.empty(sec);
  for (const [t, g, s] of parts) k.add(out, s, t, g);
  return out;
}

/**
 * Strupe och mun hos ett djur eller en människa. Måtten är intrimmade mot en ljudigenkännare,
 * så att fåret känns igen som ett får och gnägget som ett gnägg.
 */
export interface Throat {
  /** Längd (s), tonhöjd (Hz) och tonhöjdens kurva: start, snart efter, mitten, slutet. */
  sec: number;
  pitch: number;
  curve: readonly [number, number, number, number];
  /** Darr: takt (Hz), hur mycket tonhöjden och styrkan darrar, när det börjar (andel). */
  rate: number;
  fm: number;
  am: number;
  from: number;
  /** Munnens fyra resonanser: frekvens, styrka. width = bredd (andel). */
  tube: readonly (readonly [number, number])[];
  width: number;
  /** Hur öppen munnen är i början och slutet, och när den är helt öppen (andel). */
  open: readonly [number, number, number];
  breath: number;
  rough: number;
  tilt: number;
  /** Anslag och uthållning (andelar av längden), och styrkan där. */
  attack: number;
  hold: number;
  sustain: number;
}

export function throat(k: Kit, p: Throat, pitch = 1, sec = p.sec): Sig {
  const s = sec;
  const lag = k.r(-0.01, 0.015);
  const wob = (t: number): number => Math.sin(Math.PI * 2 * p.rate * t);
  const deep = line([[0, 0], [p.from * s, 1], [s, 1]]);
  const curve = line([[0, p.curve[0]], [0.12 * s, p.curve[1]], [0.5 * s, p.curve[2]], [s, p.curve[3]]], true);
  const mouth = line([[0, p.open[0]], [p.open[2] * s, 1], [s, p.open[1]]], true);
  const [t1, t2, t3, t4] = p.tube;
  const a = k.voice(s, (t) => p.pitch * pitch * curve(t) * (1 + p.fm * wob(t) * deep(t)), [
    [(t) => t1[0] * mouth(t), t1[0] * p.width + 60, t1[1]],
    [(t) => t2[0] * (0.6 + 0.4 * mouth(t)), t2[0] * p.width * 0.7 + 60, t2[1]],
    [t3[0], t3[0] * p.width * 0.6 + 80, t3[1]],
    [t4[0], t4[0] * p.width * 0.5 + 100, t4[1]],
  ], p);
  k.shape(a, (t) => 1 - p.am * deep(t) * (0.5 - 0.5 * wob(t + lag)));
  return k.shape(a, line([[0, 0], [p.attack * s, 1], [p.hold * s, p.sustain], [s, 0]], true));
}
