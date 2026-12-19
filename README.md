# Mobile RTS

Prototyp av ett RTS för mobil i liggande läge. Styrs med två tummar och ett fast korshår.

**Spela prototypen:** https://jthyren.github.io/mobile-rts/ (öppna på telefonen, liggande läge)

- Design och beslut: [`docs/design.md`](docs/design.md)
- Kugghjulet uppe till höger öppnar kontrollpanelen där allt som påverkar känslan kan justeras.
- På dator: WASD eller piltangenter flyttar kameran, mellanslag = order till korshåret, Esc = avbryt/avmarkera.

## Styrning (M1)

- **Höger tumme:** joystick flyttar kameran. Snabbt tryck på joystickytan = order till korshåret.
- **Vänster tumme:** dra på box-ytan (nere till vänster) så ritas en box vid korshåret. Snabbt tryck = avmarkera.
- **Kontextknappen** (ovanför joysticken): tryck = order (gå, anfall-gå, anfall, bygg, placera). Håll inne = cirkelmeny med reträtt, anfall-gå och stopp.
- **Direkta tryck** ovanför tumzonerna: egen enhet = markera, fiende = anfall, mark = gå dit.
- **Bygga:** markera villager → Ekonomi/Militär → välj byggnad → sikta med korshåret → tryck på hammaren.

## Utveckling

```bash
npm install
npm run dev      # utvecklingsserver (nås även från telefonen på samma nätverk)
npm run build    # typkontroll + produktionsbygge till dist/
```

Varje push till `main` publiceras automatiskt till GitHub Pages.

## Struktur

```
src/
  sim/       spellogik och kartdata – ingen Three.js, ingen DOM, deterministisk
  render/    Three.js: värld, kamera, färgpalett
  input/     joystick, tangentbord
  ui/        korshår, HUD, kontrollpanel
  settings.ts  alla justerbara värden (kontrollpanelen byggs härifrån)
```
