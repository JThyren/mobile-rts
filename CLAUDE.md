# Instruktioner för det här repot

- Mobil-RTS i TypeScript + Three.js + Vite. Design och alla beslut: `docs/design.md`. Läs den först och uppdatera den när ett beslut fattas eller ändras.
- Ägaren skriver svenska och testar på sin telefon via GitHub Pages. All text i spelet och kodkommentarer är på svenska.
- `src/sim/` får aldrig importera Three.js eller DOM och får aldrig använda `Math.random()` – använd `src/sim/rng.ts`. Simuleringen ska vara deterministisk.
- Allt som påverkar spelkänslan ska vara en inställning i `src/settings.ts` så att det kan justeras i kontrollpanelen på telefonen.
- Kör `npm run build` (typkontroll + bygge) innan commit. Testa gärna i headless Chromium med mobil-emulering och touch.
- Push till `main` publiceras automatiskt till https://jthyren.github.io/mobile-rts/.
