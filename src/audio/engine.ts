// Ljudmotorn: spelar upp de framräknade ljuden med WebAudio.
//
// iPhone: ljudet får starta först när man har rört skärmen, och pausas när appen läggs åt sidan eller någon
// ringer. Därför försöker motorn komma igång igen vid varje beröring. Läget "ambient" gör att spelarens egen
// musik fortsätter och att telefonens ljudlösa läge gäller.

import { settings, onSettingChange } from '../settings';
import { db } from './dsp';
import { SOUNDS, type SoundGroup } from './sounds';
import type { RenderedSound } from './worker';

export interface PlayOptions {
  /** Styrka 0..1 (avstånd). */
  gain?: number;
  /** Vänster/höger −1..1. */
  pan?: number;
  /** Tonhöjd (1 = som den är). */
  rate?: number;
  /** Vänta så här många sekunder. */
  delay?: number;
}

/** Inställningen som styr varje grupp. */
const GROUP_VOLUME: Record<SoundGroup, () => number> = {
  work: () => settings.soundWork,
  fight: () => settings.soundFight,
  move: () => settings.soundMove,
  place: () => settings.soundWork,
  ui: () => settings.soundUi,
  alert: () => settings.soundAlerts,
  ambience: () => settings.soundAmbience,
};

/** Viktigare ljud tar plats från mindre viktiga när alla röster är upptagna. */
const RANK: Record<SoundGroup, number> = { alert: 5, ui: 4, fight: 3, place: 3, work: 2, ambience: 1, move: 0 };
const MAX_VOICES = 28;
const HEAVY = new Set(['wind', 'ageUp', 'enemyAge', 'relicStored', 'cuckoo']);

interface Voice {
  name: string;
  rank: number;
  gain: number;
  ends: number;
  src: AudioBufferSourceNode;
  out: GainNode;
}

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private groups = new Map<SoundGroup, GainNode>();
  private buffers = new Map<string, AudioBuffer[]>();
  private voices: Voice[] = [];
  private last = new Map<string, { at: number; variant: number }>();
  private wind: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private worker: Worker | null = null;
  /** Spelet är pausat eller appen dold: världens ljud tystnar, knapparna hörs. */
  private hushed = false;
  /** För tester och film: får veta allt som spelas. */
  log: ((e: { name: string; variant: number; at: number; gain: number; pan: number; rate: number }) => void) | null = null;

  constructor() {
    // pointerup/touchend: på iPhone räknas inte pointerdown som en beröring som får starta ljud.
    const wake = () => this.wake();
    for (const ev of ['pointerup', 'touchend', 'click', 'keydown'] as const) window.addEventListener(ev, wake, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) void this.ctx.suspend().catch(() => {});
      else if (settings.soundOn) void this.ctx.resume().catch(() => {});
    });
    onSettingChange((k) => {
      if (!k.startsWith('sound')) return;
      if (k === 'soundOn') this.wake();
      this.volumes();
    });
  }

  /** Börjar räkna fram ljuden (innan man rört skärmen, så att de finns när ljudet får starta). */
  load(): void {
    if (this.worker || this.buffers.size || !settings.soundOn || typeof AudioBuffer === 'undefined') return;
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    this.worker = worker;
    worker.onmessage = (e: MessageEvent<RenderedSound | null>) => {
      if (!e.data) {
        worker.terminate();
        this.worker = null;
        return;
      }
      const { name, variant, rate, data } = e.data;
      const b = new AudioBuffer({ length: data.length, numberOfChannels: 1, sampleRate: rate });
      b.copyToChannel(data, 0);
      let list = this.buffers.get(name);
      if (!list) this.buffers.set(name, (list = []));
      list[variant] = b;
      if (name === 'wind') this.startWind();
    };
    // De tunga och långa sist, så att det som hörs hela tiden finns först.
    worker.postMessage(Object.keys(SOUNDS).sort((a, b) => Number(HEAVY.has(a)) - Number(HEAVY.has(b))));
  }

  /** Finns ljudet, och får det höras? */
  has(name: string): boolean {
    return this.ready && this.buffers.has(name);
  }

  get ready(): boolean {
    return !!this.ctx && this.ctx.state === 'running' && settings.soundOn;
  }

  /** För tester: ljudens beskrivningar. */
  readonly specs = SOUNDS;

  /** Hur många ljud som är framräknade (för tester). */
  get loaded(): number {
    let n = 0;
    for (const b of this.buffers.values()) n += b.filter(Boolean).length;
    return n;
  }

  /** Anropas vid varje beröring: startar ljudet första gången, och igen om telefonen har pausat det. */
  private wake(): void {
    if (!settings.soundOn) {
      if (this.ctx?.state === 'running') void this.ctx.suspend().catch(() => {});
      return;
    }
    this.load();
    if (!this.ctx) {
      try {
        this.create();
      } catch {
        return; // Ljud stöds inte här: spelet fungerar ändå.
      }
    }
    if (this.ctx!.state !== 'running') void this.ctx!.resume().catch(() => {});
  }

  private create(): void {
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
    if (session) session.type = 'ambient';
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    this.ctx = ctx;
    this.master = ctx.createGain();
    // Många ljud på en gång trycks ihop i stället för att spraka.
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -14;
    limit.knee.value = 10;
    limit.ratio.value = 6;
    limit.attack.value = 0.004;
    limit.release.value = 0.16;
    this.master.connect(limit).connect(ctx.destination);
    for (const g of Object.keys(GROUP_VOLUME) as SoundGroup[]) {
      const n = ctx.createGain();
      n.connect(this.master);
      this.groups.set(g, n);
    }
    this.volumes();
    this.startWind();
  }

  private volumes(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(settings.soundOn ? (settings.soundVolume / 100) ** 1.6 * 2 : 0, t, 0.03);
    for (const [g, n] of this.groups) {
      const quiet = this.hushed && g !== 'ui' && g !== 'alert' ? 0 : 1;
      n.gain.setTargetAtTime((GROUP_VOLUME[g]() / 100) ** 1.6 * quiet, t, 0.06);
    }
  }

  /** Tystar världen (paus) men inte knapparna. */
  hush(on: boolean): void {
    if (on === this.hushed) return;
    this.hushed = on;
    this.volumes();
  }

  private startWind(): void {
    const b = this.buffers.get('wind')?.[0];
    if (!b || !this.ctx || this.wind) return;
    const src = this.ctx.createBufferSource();
    src.buffer = b;
    src.loop = true;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    src.connect(gain).connect(this.groups.get('ambience')!);
    src.start();
    this.wind = { src, gain };
  }

  /** Vindens styrka 0..1 (mer uppe på höjden och utzoomat). */
  setWind(level: number): void {
    if (this.wind && this.ctx) this.wind.gain.gain.setTargetAtTime(level * db(SOUNDS.wind.gain), this.ctx.currentTime, 0.8);
  }

  /** Spelar ett ljud. Ger false om det inte hördes (avstängt, för tätt inpå det förra, eller för många). */
  play(name: string, o: PlayOptions = {}): boolean {
    const { ctx } = this;
    const spec = SOUNDS[name];
    const list = this.buffers.get(name);
    if (!spec || !ctx || !this.ready || !list) return false;
    const delay = o.delay ?? 0;
    const at = ctx.currentTime + delay;
    const gain = (o.gain ?? 1) * db(spec.gain);
    if (gain < 0.004 || GROUP_VOLUME[spec.group]() === 0) return false;
    const prev = this.last.get(name);
    if (prev && Math.abs(at - prev.at) < (spec.gap ?? 0.04)) return false;
    this.voices = this.voices.filter((v) => v.ends > ctx.currentTime);
    // För många av samma sort: det nya ljudet får bara plats om det är starkare än det svagaste.
    const same = this.voices.filter((v) => v.name === name);
    if (same.length >= (spec.max ?? 3) && !this.steal(same, gain, RANK[spec.group])) return false;
    if (this.voices.length >= MAX_VOICES && !this.steal(this.voices, gain, RANK[spec.group])) return false;

    // En annan variant än förra gången, och lite olika tonhöjd.
    const have = list.length;
    let variant = Math.floor(Math.random() * have);
    if (have > 1 && variant === prev?.variant) variant = (variant + 1) % have;
    const buffer = list[variant] ?? list[0];
    if (!buffer) return false;
    this.last.set(name, { at, variant });
    const bend = spec.bend ?? 0.05;
    const rate = (o.rate ?? 1) * (1 + (Math.random() * 2 - 1) * bend);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    const out = ctx.createGain();
    out.gain.value = gain;
    const pan = Math.max(-1, Math.min(1, o.pan ?? 0));
    if (pan) {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      src.connect(out).connect(p).connect(this.groups.get(spec.group)!);
    } else src.connect(out).connect(this.groups.get(spec.group)!);
    src.start(at);
    this.voices.push({ name, rank: RANK[spec.group], gain, ends: at + buffer.duration / rate, src, out });
    this.log?.({ name, variant, at, gain, pan, rate });
    return true;
  }

  /** Provlyssning i kontrollpanelen: nästa variant av ljudet, oberoende av gruppernas volym. Ger vilken variant det blev. */
  preview(name: string): number {
    const { ctx } = this;
    const list = this.buffers.get(name)?.filter(Boolean);
    if (!ctx || !list?.length) return -1;
    this.sample?.src.stop();
    const variant = this.sample?.name === name ? (this.sample.variant + 1) % list.length : 0;
    const src = ctx.createBufferSource();
    src.buffer = list[variant];
    const out = ctx.createGain();
    // Svaga ljud lyfts lite, annars går de inte att bedöma ett och ett. Vinden är lång: några sekunder räcker.
    out.gain.value = db(Math.max(-14, SOUNDS[name].gain));
    src.connect(out).connect(this.master);
    src.start(0, 0, 5);
    this.sample = { name, variant, src };
    return variant;
  }
  private sample: { name: string; variant: number; src: AudioBufferSourceNode } | null = null;

  /** Tystar den svagaste rösten om den nya är viktigare eller starkare. */
  private steal(from: Voice[], gain: number, rank: number): boolean {
    let worst: Voice | null = null;
    for (const v of from) if (!worst || v.rank < worst.rank || (v.rank === worst.rank && v.gain < worst.gain)) worst = v;
    if (!worst || worst.rank > rank || (worst.rank === rank && worst.gain * 1.15 >= gain)) return false;
    const t = this.ctx!.currentTime;
    worst.out.gain.setTargetAtTime(0, t, 0.012);
    worst.src.stop(t + 0.06);
    this.voices.splice(this.voices.indexOf(worst), 1);
    return true;
  }
}

export const audio = new AudioEngine();
/** Ljud i gränssnittet (knappar, meddelanden): samma styrka oavsett var kameran är. */
export const sfx = (name: string, o?: PlayOptions): boolean => audio.play(name, o);
