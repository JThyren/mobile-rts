// Alla ljud i spelet, med namn, styrka och recept. Nytt ljud = en rad i någon av listorna.

import { Kit, finish, type Sig } from '../dsp';
import { CREATURES } from './creatures';
import { FIGHT } from './fight';
import { PLACES } from './places';
import { ALERTS, AMBIENCE, UI } from './signals';
import { WORK } from './work';
import type { SoundSpec } from './parts';

export type { SoundGroup, SoundSpec } from './parts';

export const SOUNDS: Record<string, SoundSpec> = { ...UI, ...ALERTS, ...WORK, ...FIGHT, ...CREATURES, ...PLACES, ...AMBIENCE };

/** Rubrikerna i provlyssningen. */
export const SOUND_LISTS: readonly { title: string; names: string[] }[] = [
  { title: 'Knappar och ordrar', names: Object.keys(UI) },
  { title: 'Varningar och fanfarer', names: Object.keys(ALERTS) },
  { title: 'Arbete', names: Object.keys(WORK) },
  { title: 'Strid', names: Object.keys(FIGHT) },
  { title: 'Djur och förflyttning', names: Object.keys(CREATURES) },
  { title: 'Byggnader', names: Object.keys(PLACES) },
  { title: 'Omgivning', names: Object.keys(AMBIENCE) },
];

/** Räknar fram en variant av ett ljud. Samma namn och nummer ger alltid samma ljud. */
export function render(name: string, variant: number): Sig {
  let seed = 7 + variant * 7919;
  for (let i = 0; i < name.length; i++) seed = (Math.imul(seed, 31) + name.charCodeAt(i)) | 0;
  const spec = SOUNDS[name];
  const k = new Kit(seed);
  const a = spec.make(k, variant);
  // Allt som händer ute på kartan får en kort svans av mark och träd, annars låter det som i ett skåp.
  const air = spec.air ?? (spec.group === 'work' || spec.group === 'fight' || spec.group === 'place' ? 0.09 : spec.group === 'move' ? 0.05 : 0);
  return finish(air ? k.room(a, 0.5, air, 1700) : a);
}
