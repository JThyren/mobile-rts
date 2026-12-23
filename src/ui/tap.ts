// Tryck på en knapp som tål att tummen glider en bit (delas av åtgärdsfältet och genvägskorten).

import { settings } from '../settings';

/**
 * Tryck på en knapp: pointerdown + pointerup med fångad pekare, och tummen får glida en bit (iOS släpper
 * annars "click" när fingret rör sig det minsta, så små knappar kändes som om de hade liten träffyta).
 * hold = vad ett långt tryck gör i stället (⚙ Information → Håll på en knapp). Då räknas lyftet inte som ett tryck.
 */
export function onTap(el: HTMLElement, act: () => void, hold?: () => void): void {
  let id: number | null = null;
  let sx = 0;
  let sy = 0;
  let timer = 0;
  const stop = () => {
    id = null;
    window.clearTimeout(timer);
  };
  el.addEventListener('pointerdown', (e) => {
    stop();
    id = e.pointerId;
    sx = e.clientX;
    sy = e.clientY;
    el.setPointerCapture(e.pointerId);
    if (hold && settings.infoHold > 0) {
      timer = window.setTimeout(() => {
        stop();
        hold();
      }, settings.infoHold * 1000);
    }
  });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerId === id && Math.hypot(e.clientX - sx, e.clientY - sy) > TAP_SLOP) window.clearTimeout(timer);
  });
  el.addEventListener('pointerup', (e) => {
    if (e.pointerId !== id) return;
    stop();
    if (Math.hypot(e.clientX - sx, e.clientY - sy) <= TAP_SLOP) act();
  });
  el.addEventListener('pointercancel', stop);
}
/** Så långt (px) tummen får glida på en knapp och ändå räknas som ett tryck. */
const TAP_SLOP = 28;
