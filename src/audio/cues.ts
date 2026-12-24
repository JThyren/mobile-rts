// Ljud som spelaren själv orsakar (knappar, markering, ordrar). Kontrollen ropar ut dem här och regissören spelar
// det viktigaste en gång per bildruta, så att ett tryck på en knapp som ger en order hörs som ett ljud, inte tre.

/** Hur viktigt ljudet är när flera kommer på samma gång. */
export const enum CueRank {
  Tap,
  Menu,
  Select,
  Order,
  Error,
}

let next: { name: string; rank: CueRank } | null = null;

export function cue(name: string, rank: CueRank): void {
  if (!next || rank >= next.rank) next = { name, rank };
}

export function takeCue(): string | null {
  const c = next;
  next = null;
  return c ? c.name : null;
}
