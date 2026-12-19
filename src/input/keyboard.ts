// WASD/piltangenter för att testa på dator. Inte en del av mobildesignen.

import type { MoveInput } from '../render/cameraRig';

const held = new Set<string>();
const handlers = new Map<string, () => void>();

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (!held.has(k)) handlers.get(k)?.();
  held.add(k);
});
window.addEventListener('keyup', (e) => held.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => held.clear());

/** Kör en funktion när en tangent trycks ner. */
export function onKey(key: string, fn: () => void): void {
  handlers.set(key.toLowerCase(), fn);
}

export function readKeyboard(): MoveInput {
  let x = 0;
  let y = 0;
  if (held.has('a') || held.has('arrowleft')) x -= 1;
  if (held.has('d') || held.has('arrowright')) x += 1;
  if (held.has('w') || held.has('arrowup')) y -= 1;
  if (held.has('s') || held.has('arrowdown')) y += 1;
  const len = Math.hypot(x, y);
  if (len === 0) return { dirX: 0, dirY: 0, magnitude: 0 };
  return { dirX: x / len, dirY: y / len, magnitude: 1 };
}
