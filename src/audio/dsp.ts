// Byggklossar för ljud som räknas fram i kod: brus, filter, resonans, röst, sträng och efterklang.
// Inga ljudfiler och inget WebAudio här, så allt går att köra i en worker (och i Node för provlyssning).

import { createRng } from '../sim/rng';

/** Samplingstakt för alla framräknade ljud. */
export const SR = 32000;
export type Sig = Float32Array<ArrayBuffer>;

const TAU = Math.PI * 2;
export const clamp = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Decibel till faktor. */
export const db = (x: number): number => 10 ** (x / 20);

/** Ett värde, eller ett värde som ändras med tiden (sekunder). */
export type Curve = number | ((t: number) => number);
const at = (c: Curve, t: number): number => (typeof c === 'number' ? c : c(t));

/** Linje genom punkter [tid, värde], rak utanför. smooth = mjuka övergångar. */
export function line(points: readonly (readonly [number, number])[], smooth = false): (t: number) => number {
  return (t) => {
    if (t <= points[0][0]) return points[0][1];
    for (let i = 1; i < points.length; i++) {
      const [t1, v1] = points[i];
      if (t > t1) continue;
      const [t0, v0] = points[i - 1];
      let k = (t - t0) / (t1 - t0 || 1);
      if (smooth) k = k * k * (3 - 2 * k);
      return v0 + (v1 - v0) * k;
    }
    return points[points.length - 1][1];
  };
}

/** Slagets kurva: snabb upp (attack s), sedan avklingning till −60 dB på decay s. */
export const hit = (attack: number, decay: number): ((t: number) => number) => (t) =>
  (t < 0 ? 0 : t < attack ? t / attack : Math.exp((-6.9 * (t - attack)) / decay));
/** Mjuk puckel mellan a och b med toppen vid top (0..1). */
export const hump = (a: number, b: number, top = 0.5, pow = 1.6): ((t: number) => number) => (t) => {
  const k = (t - a) / (b - a);
  if (k <= 0 || k >= 1) return 0;
  const u = k < top ? k / top : (1 - k) / (1 - top);
  return Math.sin((u * Math.PI) / 2) ** pow;
};

/** [frekvens Hz, avklingning s till −60 dB, styrka] */
export type Mode = readonly [number, number, number];

/** Verktygslåda med egen slump: samma frö ger alltid samma ljud. */
export class Kit {
  readonly rnd: () => number;

  constructor(seed: number) {
    this.rnd = createRng(seed);
  }

  r(a: number, b: number): number {
    return a + (b - a) * this.rnd();
  }

  /** Slumpad faktor kring 1: about(0.1) = 0,9–1,1. */
  about(d: number): number {
    return 1 + this.r(-d, d);
  }

  empty(sec: number): Sig {
    return new Float32Array(Math.ceil(sec * SR));
  }

  /** Lägger b ovanpå a, från tiden time. */
  add(a: Sig, b: Sig, time = 0, gain = 1): Sig {
    const o = Math.max(0, Math.round(time * SR));
    const n = Math.min(b.length, a.length - o);
    for (let i = 0; i < n; i++) a[o + i] += b[i] * gain;
    return a;
  }

  shape(a: Sig, e: Curve): Sig {
    if (typeof e === 'number') for (let i = 0; i < a.length; i++) a[i] *= e;
    else for (let i = 0; i < a.length; i++) a[i] *= e(i / SR);
    return a;
  }

  /** Brus: vitt, rosa (−3 dB/oktav) eller brunt (−6 dB/oktav). */
  noise(sec: number, color: 'white' | 'pink' | 'brown' = 'white'): Sig {
    const a = this.empty(sec);
    const { rnd } = this;
    if (color === 'white') for (let i = 0; i < a.length; i++) a[i] = rnd() * 2 - 1;
    else if (color === 'brown') {
      let y = 0;
      for (let i = 0; i < a.length; i++) a[i] = (y = y * 0.997 + (rnd() * 2 - 1) * 0.08) * 1.6;
    } else {
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < a.length; i++) {
        const w = rnd() * 2 - 1;
        b0 = 0.99765 * b0 + w * 0.099046;
        b1 = 0.963 * b1 + w * 0.2965164;
        b2 = 0.57 * b2 + w * 1.0526913;
        a[i] = (b0 + b1 + b2 + w * 0.1848) * 0.28;
      }
    }
    return a;
  }

  /** Filter i två poler (ändrar a). Frekvensen får glida med tiden. */
  filter(a: Sig, type: 'low' | 'high' | 'band' | 'peak', freq: Curve, q = 0.7, gainDb = 0): Sig {
    let [b0, b1, b2, a1, a2] = [0, 0, 0, 0, 0];
    const set = (f0: number): void => {
      const w = (TAU * clamp(f0, 15, SR * 0.46)) / SR;
      const c = Math.cos(w);
      const al = Math.sin(w) / (2 * q);
      let n: number[];
      if (type === 'low') n = [(1 - c) / 2, 1 - c, (1 - c) / 2, 1 + al, -2 * c, 1 - al];
      else if (type === 'high') n = [(1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + al, -2 * c, 1 - al];
      else if (type === 'band') n = [al, 0, -al, 1 + al, -2 * c, 1 - al];
      else {
        const A = 10 ** (gainDb / 40);
        n = [1 + al * A, -2 * c, 1 - al * A, 1 + al / A, -2 * c, 1 - al / A];
      }
      [b0, b1, b2, a1, a2] = [n[0] / n[3], n[1] / n[3], n[2] / n[3], n[4] / n[3], n[5] / n[3]];
    };
    if (typeof freq === 'number') set(freq);
    let [x1, x2, y1, y2] = [0, 0, 0, 0];
    for (let i = 0; i < a.length; i++) {
      if (typeof freq !== 'number' && i % 32 === 0) set(freq(i / SR));
      const x = a[i];
      const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1;
      x1 = x;
      y2 = y1;
      y1 = y;
      a[i] = y;
    }
    return a;
  }

  /** Filtrerat brus med egen kurva: det mesta som viner, prasslar och dunsar. */
  puff(sec: number, low: Curve, high: Curve, env: Curve, color: 'white' | 'pink' | 'brown' = 'white'): Sig {
    const a = this.noise(sec, color);
    this.filter(a, 'high', low);
    this.filter(a, 'low', high);
    return this.shape(a, env);
  }

  /**
   * En kropp som slås an: varje svängning är en dämpad ton. Anslaget är ett kort brus (contact s),
   * så att tonerna inte börjar exakt lika – det är det som skiljer trä och sten från ett pip.
   */
  strike(sec: number, modes: readonly Mode[], contact = 0.002, detune = 0.03): Sig {
    const out = this.empty(sec);
    const n = Math.max(2, Math.round(contact * SR));
    const push = new Float32Array(n);
    for (let i = 0; i < n; i++) push[i] = (0.55 + 0.45 * (this.rnd() * 2 - 1)) * Math.sin((Math.PI * (i + 0.5)) / n);
    for (const [f0, t60, amp] of modes) {
      const f = f0 * this.about(detune);
      if (f > SR * 0.45) continue;
      const w = (TAU * f) / SR;
      const rad = Math.exp(-6.9 / (t60 * this.about(detune * 2) * SR));
      const c1 = 2 * rad * Math.cos(w);
      const c2 = -rad * rad;
      const g = (amp * Math.sin(w) * 2) / Math.sqrt(n);
      let y1 = 0;
      let y2 = 0;
      const end = Math.min(out.length, Math.ceil(t60 * 1.4 * SR) + n);
      for (let i = 0; i < end; i++) {
        const y = (i < n ? push[i] * g : 0) + c1 * y1 + c2 * y2;
        y2 = y1;
        y1 = y;
        out[i] += y;
      }
    }
    return out;
  }

  /**
   * Bredbandigt slag: brus i flera band som klingar av olika fort (ljust fortast). Så låter det mesta
   * som slår i något – rena toner ensamma låter som en trumma. bands = [mitt Hz, avklingning s, styrka].
   */
  crack(sec: number, bands: readonly Mode[], q = 1.1, attack = 0.0006): Sig {
    const out = this.empty(sec);
    for (const [f, t60, amp] of bands) {
      const a = this.noise(Math.min(sec, t60 * 1.3 + 0.01));
      this.filter(a, 'band', f * this.about(0.08), q);
      const e = hit(attack, t60);
      for (let i = 0; i < a.length && i < out.length; i++) out[i] += a[i] * e(i / SR) * amp;
    }
    return out;
  }

  /** Dovt slag: en ton som faller i höjd (mark, kropp, trumma). */
  thump(sec: number, from: number, to: number, drop: number, decay: number): Sig {
    const a = this.empty(sec);
    let ph = 0;
    for (let i = 0; i < a.length; i++) {
      const t = i / SR;
      ph += (TAU * (to + (from - to) * Math.exp(-t / drop))) / SR;
      a[i] = Math.sin(ph) * Math.min(1, t / 0.002) * Math.exp((-6.9 * t) / decay);
    }
    return a;
  }

  /** Ton med övertoner. harmonics(n, t) = övertonens styrka. */
  tone(sec: number, freq: Curve, harmonics: (n: number, t: number) => number, count: number): Sig {
    const a = this.empty(sec);
    const amp = new Float32Array(count + 1);
    let ph = this.r(0, TAU);
    for (let i = 0; i < a.length; i++) {
      const t = i / SR;
      const f = at(freq, t);
      ph += (TAU * f) / SR;
      if (i % 64 === 0) for (let n = 1; n <= count; n++) amp[n] = f * n < SR * 0.45 ? harmonics(n, t) : 0;
      let y = 0;
      for (let n = 1; n <= count; n++) if (amp[n]) y += amp[n] * Math.sin(ph * n);
      a[i] = y;
    }
    return a;
  }

  /**
   * Röst: en pulskälla (stämband) med ojämn tonhöjd, genom resonanser (munnens form).
   * formants = [frekvens, bredd, styrka]. breath = andel luft, rough = hur sträv.
   */
  voice(sec: number, pitch: Curve, formants: readonly (readonly [Curve, number, number])[], o: { breath?: number; rough?: number; tilt?: number } = {}): Sig {
    const { breath = 0.1, rough = 0.01, tilt = 3000 } = o;
    const src = this.empty(sec);
    let ph = 0;
    let wob = 0;
    let gain = 1;
    let next = 1;
    let prev = 0;
    for (let i = 0; i < src.length; i++) {
      const f = Math.max(20, at(pitch, i / SR)) * (1 + wob);
      ph += f / SR;
      if (ph >= 1) {
        // Ny puls: tonhöjd och styrka varierar lite varje gång.
        ph -= 1;
        wob = wob * 0.6 + this.r(-rough, rough);
        next = 1 - this.rnd() * Math.min(0.8, rough * 7);
      }
      gain += (next - gain) * 0.05;
      // Stämbanden öppnas mjukt och stängs tvärt. Derivatan ger den skarpa klangen med många övertoner.
      const open = 0.6;
      const puls = ph < open ? Math.sin((Math.PI * ph) / open) ** 2 * (ph / open) ** 1.5 : 0;
      src[i] = ((puls - prev) * SR) / (f * 9) * gain + (this.rnd() * 2 - 1) * breath * (0.25 + puls);
      prev = puls;
    }
    this.filter(src, 'low', tilt, 0.6);
    const out = this.empty(sec);
    for (const [f, width, amp] of formants) {
      const b = src.slice() as Sig;
      const mid = at(f, sec / 2);
      this.filter(b, 'band', f, mid / width);
      this.add(out, b, 0, amp);
    }
    return this.add(out, src, 0, 0.12);
  }

  /** Knäppt sträng. bright 0..1 = hur ljus, t60 = hur länge den ringer. */
  pluck(sec: number, freq: number, t60: number, bright: number): Sig {
    const a = this.empty(sec);
    const n = Math.max(2, Math.round(SR / freq));
    const line_ = new Float32Array(n);
    let low = 0;
    for (let i = 0; i < n; i++) line_[i] = low = lerp(low, this.rnd() * 2 - 1, bright);
    const keep = Math.exp(-6.9 / (t60 * freq));
    let last = 0;
    for (let i = 0, p = 0; i < a.length; i++) {
      const x = line_[p];
      a[i] = x;
      last = lerp(last, x, 0.45 + 0.5 * bright);
      line_[p] = last * keep;
      p = p + 1 === n ? 0 : p + 1;
    }
    return a;
  }

  /** Många små korn (löv, grus, mynt): make bygger ett korn, density(t) = korn per sekund. */
  grains(sec: number, density: Curve, make: () => Sig, level: Curve = 1): Sig {
    const out = this.empty(sec);
    let t = 0;
    for (;;) {
      const d = Math.max(0.5, at(density, t));
      t += -Math.log(1 - this.rnd() * 0.999) / d;
      if (t >= sec) return out;
      this.add(out, make(), t, at(level, t) * this.r(0.35, 1));
    }
  }

  /**
   * Knarr: trä (eller rep) som hakar och släpper många gånger i sekunden. rate = släpp per sekund,
   * jitter = hur ojämnt. modes = träets egna toner.
   */
  creak(sec: number, rate: Curve, modes: readonly Mode[], env: Curve, jitter = 0.06): Sig {
    const push = this.empty(sec);
    let t = 0.004;
    while (t < sec - 0.01) {
      const i = Math.floor(t * SR);
      const g = this.r(0.6, 1) * at(env, t);
      push[i] += g;
      push[i + 1] -= g * 0.6;
      t += (1 / Math.max(4, at(rate, t))) * this.about(jitter);
    }
    const out = this.empty(sec);
    for (const [f, t60, amp] of modes) {
      const w = (TAU * f * this.about(0.012)) / SR;
      const rad = Math.exp(-6.9 / (t60 * SR));
      const c1 = 2 * rad * Math.cos(w);
      const c2 = -rad * rad;
      const g = amp * Math.sin(w) * 2;
      let y1 = 0;
      let y2 = 0;
      for (let i = 0; i < out.length; i++) {
        const y = push[i] * g + c1 * y1 + c2 * y2;
        y2 = y1;
        y1 = y;
        out[i] += y;
      }
    }
    return out;
  }

  /** Efterklang. sec = längd, wet = styrka, tone = hur mörk svansen är (Hz). Ger ett längre ljud. */
  room(a: Sig, sec: number, wet: number, tone = 3500): Sig {
    const out = this.empty(a.length / SR + sec);
    out.set(a);
    const tail = this.empty(out.length / SR);
    for (const d of [0.0297, 0.0371, 0.0411, 0.0437, 0.0533]) {
      const n = Math.round(d * SR);
      const g = 10 ** ((-3 * d) / sec);
      const mem = new Float32Array(n);
      const k = 1 - Math.exp((-TAU * tone) / SR);
      let lp = 0;
      for (let i = 0, p = 0; i < tail.length; i++) {
        const y = mem[p];
        lp += (y - lp) * k;
        mem[p] = (i < a.length ? a[i] : 0) + lp * g;
        tail[i] += y;
        p = p + 1 === n ? 0 : p + 1;
      }
    }
    for (const d of [0.0051, 0.0017]) {
      const n = Math.round(d * SR);
      const mem = new Float32Array(n);
      for (let i = 0, p = 0; i < tail.length; i++) {
        const y = mem[p];
        const x = tail[i] + y * 0.6;
        mem[p] = x;
        tail[i] = y - x * 0.6;
        p = p + 1 === n ? 0 : p + 1;
      }
    }
    return this.add(out, tail, 0, wet * 0.3);
  }

  /** Mjuk överstyrning: rundar topparna och ger mer kropp. */
  drive(a: Sig, k: number): Sig {
    const m = peak(a) || 1;
    for (let i = 0; i < a.length; i++) a[i] = Math.tanh((a[i] / m) * k);
    return a;
  }

  /** Sömlös slinga: slutet tonas över i början (över fade sekunder). */
  loop(a: Sig, fade: number): Sig {
    const n = Math.round(fade * SR);
    const out = a.slice(0, a.length - n) as Sig;
    for (let i = 0; i < n; i++) {
      const k = i / n;
      out[i] = a[i] * Math.sqrt(k) + a[a.length - n + i] * Math.sqrt(1 - k);
    }
    return out;
  }
}

export function peak(a: Sig): number {
  let m = 0;
  for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i]));
  return m;
}

/**
 * Upplevd styrka: högsta medelnivån under 60 ms, med basen nedtonad (örat – och telefonens
 * högtalare – hör den sämre) och diskanten lite upplyft.
 */
export function loudness(a: Sig): number {
  const n = Math.round(0.06 * SR);
  const k = new Kit(1);
  const b = a.slice() as Sig;
  k.filter(b, 'high', 180, 0.6);
  k.filter(b, 'peak', 2800, 0.7, 4);
  let sum = 0;
  let max = 0;
  for (let i = 0; i < b.length; i++) {
    sum += b[i] * b[i];
    if (i >= n) sum -= b[i - n] * b[i - n];
    if (sum > max) max = sum;
  }
  return Math.sqrt(max / n);
}

/** Alla ljud görs lika starka (styrkan i spelet sätts per ljud), utan knäpp i början och slutet. */
export function finish(a: Sig, target = 0.16): Sig {
  const k = new Kit(1);
  k.filter(a, 'high', 35, 0.7);
  // Kapa tystnaden på slutet.
  const floor = peak(a) * 0.0012;
  let end = a.length;
  while (end > SR * 0.03 && Math.abs(a[end - 1]) < floor) end--;
  const out = a.slice(0, Math.min(a.length, end + 200)) as Sig;
  const g = target / (loudness(out) || 1);
  for (let i = 0; i < out.length; i++) {
    // Topparna rundas av över 0,7 så att korta slag inte klipper.
    const x = out[i] * g;
    const m = Math.abs(x);
    out[i] = m < 0.7 ? x : Math.sign(x) * (0.7 + 0.28 * Math.tanh((m - 0.7) / 0.28));
  }
  const fin = Math.min(out.length, 30);
  const fout = Math.min(out.length, 400);
  for (let i = 0; i < fin; i++) out[i] *= i / fin;
  for (let i = 0; i < fout; i++) out[out.length - 1 - i] *= i / fout;
  return out;
}
