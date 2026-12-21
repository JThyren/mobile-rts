// Tryck på en knapp som tål att tummen glider en bit (delas av åtgärdsfältet och genvägskorten).

/**
 * Tryck på en knapp: pointerdown + pointerup med fångad pekare, och tummen får glida en bit (iOS släpper
 * annars "click" när fingret rör sig det minsta, så små knappar kändes som om de hade liten träffyta).
 */
export function onTap(el: HTMLElement, act: () => void): void {
  let id: number | null = null;
  let sx = 0;
  let sy = 0;
  el.addEventListener('pointerdown', (e) => {
    id = e.pointerId;
    sx = e.clientX;
    sy = e.clientY;
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointerup', (e) => {
    if (e.pointerId !== id) return;
    id = null;
    if (Math.hypot(e.clientX - sx, e.clientY - sy) <= TAP_SLOP) act();
  });
  el.addEventListener('pointercancel', () => (id = null));
}
/** Så långt (px) tummen får glida på en knapp och ändå räknas som ett tryck. */
const TAP_SLOP = 28;
