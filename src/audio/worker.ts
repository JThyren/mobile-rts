// Räknar fram alla ljud vid sidan av spelet, så att bilden inte hackar medan det pågår.

import { SR } from './dsp';
import { SOUNDS, render } from './sounds';

export interface RenderedSound {
  name: string;
  variant: number;
  rate: number;
  data: Float32Array<ArrayBuffer>;
}

/** names = ljuden i den ordning de behövs. Första varianten av alla kommer först, sedan resten. */
self.onmessage = (e: MessageEvent<string[]>) => {
  const most = Math.max(...e.data.map((n) => SOUNDS[n].variants));
  for (let v = 0; v < most; v++) {
    for (const name of e.data) {
      if (v >= SOUNDS[name].variants) continue;
      const data = render(name, v);
      self.postMessage({ name, variant: v, rate: SR, data } satisfies RenderedSound, { transfer: [data.buffer] });
    }
  }
  self.postMessage(null);
};
