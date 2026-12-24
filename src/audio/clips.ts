// Inspelade ljud. Nästan allt i spelet räknas fram i kod, men en del läten låter bara rätt på riktigt.
// Källor och licenser: clips/README.md. Filerna läses i workern och går sedan genom samma recept som de andra ljuden.

import { SR, type Sig } from './dsp';
import sheep1 from './clips/sheep1.wav?url';
import sheep2 from './clips/sheep2.wav?url';
import sheep3 from './clips/sheep3.wav?url';
import sheep4 from './clips/sheep4.wav?url';
import sheep5 from './clips/sheep5.wav?url';

export const CLIPS = { sheep: [sheep1, sheep2, sheep3, sheep4, sheep5] } as const satisfies Record<string, readonly string[]>;
export type ClipName = keyof typeof CLIPS;

const loaded = new Map<string, Sig>();

/** Hämtar alla inspelningar. En fil som inte går att hämta hoppas över: då är det lätet tyst. */
export async function loadClips(read: (url: string) => Promise<ArrayBuffer> = async (url) => (await fetch(url)).arrayBuffer()): Promise<void> {
  await Promise.all(Object.entries(CLIPS).flatMap(([name, files]) => files.map(async (url, i) => {
    try {
      loaded.set(name + i, decodeWav(await read(url)));
    } catch (e) {
      console.warn('Ljudet gick inte att läsa:', name, i, e);
    }
  })));
}

/** Finns alla inspelningar av ljudet? */
export const hasClip = (name: ClipName): boolean => CLIPS[name].every((_, i) => loaded.has(name + i));

/** En egen kopia av inspelningen (recepten ändrar i den). */
export function clip(name: ClipName, variant: number): Sig {
  const a = loaded.get(name + (variant % CLIPS[name].length));
  if (!a) throw new Error(`Inspelningen ${name} är inte läst`);
  return a.slice() as Sig;
}

const STEPS = (() => {
  // Stegtabellen i IMA ADPCM: varje steg är cirka 10 % större än det förra.
  const t = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767];
  return Int32Array.from(t);
})();
const MOVE = [-1, -1, -1, -1, 2, 4, 6, 8];

/** WAV med IMA ADPCM (mono, 4 bitar per prov) till prov −1..1. En fjärdedel så stor som vanlig WAV och går att läsa överallt. */
export function decodeWav(file: ArrayBuffer): Sig {
  const v = new DataView(file);
  const tag = (o: number): string => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('inte en WAV-fil');
  let block = 0;
  for (let o = 12; o + 8 <= v.byteLength;) {
    const id = tag(o);
    const size = v.getUint32(o + 4, true);
    o += 8;
    if (id === 'fmt ') {
      if (v.getUint16(o, true) !== 0x11 || v.getUint16(o + 2, true) !== 1 || v.getUint32(o + 4, true) !== SR) throw new Error('ska vara IMA ADPCM, mono, 32 kHz');
      block = v.getUint16(o + 12, true);
    } else if (id === 'data' && block) return decodeBlocks(v, o, Math.min(size, v.byteLength - o), block);
    o += size + (size & 1);
  }
  throw new Error('inget ljud i filen');
}

function decodeBlocks(v: DataView, from: number, size: number, block: number): Sig {
  const blocks = Math.floor(size / block);
  // Varje block börjar med ett helt prov och stegets nummer, sedan två prov per byte (låga halvan först).
  const out: Sig = new Float32Array(blocks * (1 + (block - 4) * 2));
  let n = 0;
  for (let b = 0; b < blocks; b++) {
    const o = from + b * block;
    let x = v.getInt16(o, true);
    let step = Math.min(88, v.getUint8(o + 2));
    out[n++] = x / 32768;
    for (let i = 4; i < block; i++) {
      const byte = v.getUint8(o + i);
      for (const c of [byte & 15, byte >> 4]) {
        const s = STEPS[step];
        const d = (s >> 3) + (c & 4 ? s : 0) + (c & 2 ? s >> 1 : 0) + (c & 1 ? s >> 2 : 0);
        x = Math.max(-32768, Math.min(32767, c & 8 ? x - d : x + d));
        step = Math.max(0, Math.min(88, step + MOVE[c & 7]));
        out[n++] = x / 32768;
      }
    }
  }
  return out;
}
