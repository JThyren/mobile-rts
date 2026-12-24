// Räknar fram alla ljud vid sidan av spelet, så att bilden inte hackar medan det pågår.

import { hasClip, loadClips } from './clips';
import { SR } from './dsp';
import { SOUNDS, render } from './sounds';

export interface RenderedSound {
  name: string;
  variant: number;
  rate: number;
  data: Float32Array<ArrayBuffer>;
}

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/** names = ljuden i den ordning de behövs. Första varianten av alla kommer först, sedan resten. */
self.onmessage = async (e: MessageEvent<string[]>) => {
  const playable = (n: string): boolean => {
    const { clip } = SOUNDS[n];
    return !clip || hasClip(clip);
  };
  const send = (names: string[]): void => {
    const most = Math.max(0, ...names.map((n) => SOUNDS[n].variants));
    for (let v = 0; v < most; v++) {
      for (const name of names) {
        if (v >= SOUNDS[name].variants) continue;
        const data = render(name, v);
        self.postMessage({ name, variant: v, rate: SR, data } satisfies RenderedSound, { transfer: [data.buffer] });
      }
    }
  };
  // Inspelningarna hämtas först, men ett segt nät får inte hålla upp de andra ljuden: då kommer de sist.
  const clips = loadClips();
  await Promise.race([clips, wait(1200)]);
  const late = e.data.filter((n) => !playable(n));
  send(e.data.filter((n) => !late.includes(n)));
  await clips;
  send(late.filter(playable));
  self.postMessage(null);
};
