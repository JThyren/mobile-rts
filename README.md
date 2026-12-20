# Mobile RTS

Prototyp av ett RTS för mobil i liggande läge. Styrs med två tummar och ett fast korshår.

**Spela prototypen:** https://jthyren.github.io/mobile-rts/ (öppna på telefonen, liggande läge)

- Design och beslut: [`docs/design.md`](docs/design.md)
- Kugghjulet uppe till höger öppnar kontrollpanelen där allt som påverkar känslan kan justeras.
- På dator: WASD eller piltangenter flyttar kameran, mellanslag = order till korshåret, Esc = avbryt/avmarkera.

## Styrning

Flera styrsystem, väljs under ⚙ → Styrsystem.

**Direkt (standard)**
- **Höger tumme** i högra tredjedelen av skärmen: dra = flytta kartan (som Google Maps). Tryck där = markera/order som vanligt.
- **Två fingrar** drar kartan, förstärkt så att kameran rör sig längre än fingrarna Efter en tydlig snärt glider den vidare, ett tryck bromsar. Lugna justeringar stannar där du släpper. Skönast: låt ena tummen vila som ankare och styr med den andra – lyft och sätt ner styrtummen igen för att fortsätta.
- **Ett finger** som drar ritar en box (⚙ Markering → *Box: förstärkning* gör den större än tumrörelsen). En tom box ändrar inte markeringen – avmarkera med ⊘.
- **Tryck** på en egen enhet = markera, **dubbeltryck** = alla av den typen i bild.
- **Tryck på ett träd, en buske, guld eller sten** med villagers markerade = samla. De lämnar vid stadshuset eller närmaste kvarn/sågverk/gruvläger. Resurserna syns överst.
- **✕ ovanför ett bygge** = avbryt bygget (resurserna kommer tillbaka).
- **Styrsystemet Kantscroll** (⚙ → Styrsystem): håll ett finger vid skärmens kant så åker kameran rakt åt det hållet, i hörnen diagonalt (som i AoE2). Två fingrar panorerar då inte. I alla direkta lägen: dra spökbyggnaden mot kanten för att placera utanför bild.
- **Tryckdiagnos** (⚙ → Visning): infofältet visar vad senaste beröringen blev, t.ex. "tryck 90 ms → markera soldat".
- **Tryck** på marken = gå dit (enheterna lämnar en strid och ignorerar fiender på vägen). Tryck på en fiende = anfall. **Håll** på marken tills siktet dragits ihop = anfall-gå (håll på en fiende = anfall). Animationen kan bytas i ⚙ → Ordrar.
- **Hållning** (första knappen i soldatfältet): 🔥 Aggressiv jagar så länge laget ser fienden, 🛡️ Defensiv jagar en bit och går tillbaka, 🧱 Stå kvar rör sig inte men slår det som kommer inom räckhåll.
- **🎥 Följ** = kameran följer de markerade soldaterna. Panorera själv för att släppa.
- **Tryck på en egen byggnad** = markera den. **🗑️ Riv** två gånger river den (ofärdiga byggen ger tillbaka resurserna).
- **Producera:** tryck på stadshuset, kasernen, skyttebanan eller stallet och tryck på en enhet (smedjan: uppgraderingar, marknaden: köp och sälj). Kön syns ovanför fältet – tryck på en sak i kön för att ta bort den. Tryck på marken (eller en fyndighet) = samlingsplats. 👥 visar befolkningen; bygg hus när det är fullt.
- **Åkrar:** bygg en kvarn, sedan 🌱 Åker under Ekonomi. En bonde per åker; när den är slut sås den om för 60 trä.
- **Stadshuset:** 🔁 Auto tränar villagers av sig själv (en i taget). **Samlingsplats** sätts som en Gå-order med byggnaden markerad: tryck på kartan (korshår: joysticken eller box-ytan). På ett får, en fyndighet eller en åker börjar nya villagers jobba där direkt. **TC-kortet** uppe till vänster: ett tryck = markera stadshuset (markerade enheter avmarkeras), dubbeltryck = kameran till stadshuset. Linjen och kortets ram har resursens färg.
- **🛖 Skydd** (villagers): de springer in i stadshuset eller ett torn. Tryck på "🛖 n ⬆" ovanför byggnaden, eller markera byggnaden och tryck **⬆️ Släpp ut**, för att släppa ut dem.
- **Bygga:** markera villager → Ekonomi/Militär → byggnad → tryck där den ska stå (eller dra den och tryck 🔨). Hamnar den där den inte får stå hoppar den till närmaste lediga plats – ett sågverk som dras in i skogen fastnar mot skogskanten.
- **Match** (standard, ⚙ → Match): som i AoE2 – stadshus, 3 villagers och en spejare i mörka tiden. Avancera i stadshuset: feodaltiden kostar 500 mat och kräver 2 av kasern/kvarn/sågverk/gruvläger, borgtiden 800 mat + 200 guld och 2 av skyttebana/stall/smedja/marknad. Skyttebana och stall kräver en färdig kasern (som i AoE2). Låsta knappar visar 🔒 och vad som saknas. Epok och tid står under minikartan. **Dubbeltryck på en ledig villager** markerar alla lediga villagers i bild (på en som arbetar: bara den). **Träd** måste fällas först (två hugg) – det fällda trädet ligger kvar tills träet är slut, blockerar inte och försvinner om du bygger över det. **Reliker:** bygg ett kloster i borgtiden, träna en munk och tryck på en relik – munken bär den till klostret, och varje relik ger 1 guld/s. **Murar:** palissad (3 trä per ruta) och i borgtiden stenmur (5 sten per ruta) – tryck vid start och slut, raden däremellan läggs ut. **Portar:** palissadport (30 trä) och i borgtiden stenport (30 sten) – ställ den på muren; dina enheter går igenom (dörrarna öppnas), fiender inte. Markera porten → 🔒 Lås så kommer ingen igenom. Fällda träd i en skogsdunge går inte att bygga över (bara strögträd). **Åkrar i rad:** markera flera villagers och placera flera åkrar – alla bygger den första, en stannar och odlar, resten går vidare till nästa; blir det villagers över står de lediga. **Borgtiden:** uppgradera linjerna i kasern, skyttebana och stall (⬆ Långsvärdsman, Pikenerare, Armborstskytt, Elitkastare, Lätt ryttare) – alla enheter i linjen byter modell och värden direkt – och smedjans andra nivå. Byggnaderna och stadshuset byter utseende i varje epok. **Fler stadshus:** i borgtiden finns Stadshus i ekonomimenyn (275 trä + 100 sten) – när det är klart fungerar det som det första (villagers, avlämning, skydd, +5 👥, eget TC-kort). **Uppgraderingar i nivåer:** smedjan, sågverket, kvarnen, gruvlägret och stadshuset visar bara nästa nivå; det du redan har försvinner. *Sandlåda* ger den gamla starten med armé och träningsdockor.
- **Ny karta och startplats varje match** (120×120 rutor, ⚙ Karta → *Kartstorlek*), och **krigsdimma** som i AoE2: svart tills du utforskat, mörkt där ingen ser. Fiender och djur syns bara där du ser, och du bygger bara på mark du sett (⚙ Match → *Avslöja karta* för att slå av).
- **Får, hjortar och vildsvin:** 4 egna får står vid stadshuset; fler vilda får finns ute på kartan och blir dina när en enhet hittar dem – markera dem och för hem dem. Villager + tryck på ett får = 🔪 slakta, på hjort/vildsvin = 🏹 jaga, på ett kadaver = samla mat. Kadaver ruttnar. Rid upp bakom en hjort med spejaren för att driva den till stadshuset. Markerad spejare → **🧭 Autospana** så utforskar den kartan själv (närmast basen först) tills du ger den en order; ⚙ Stadshus → *Autospana med första spejaren* slår på det från start. Vildsvinet anfaller den som skjuter – lock hem det till stadshuset.
- **Minikartan** uppe till höger: tryck eller dra = kameran dit.
- **💤 Lediga villagers** (bredvid TC-kortet): tryck = nästa villager som står still och kameran dit, håll = alla lediga. Siffran visar hur många.
- **Testläge:** ⚙ → Match → Spelläge → Testläge. Oändliga resurser, allt man tränar och forskar (även epokerna) blir klart direkt, byggnader står färdiga direkt och inga byggnadskrav. Varje del går att slå av i ⚙ → Testläge.
- **⇧ Kö (som shift):** den lilla knappen under ⊘ Avmarkera när enheter är markerade. Tryck = kö på (lyser gult) – ordrar och byggen läggs sist i kön. Tryck igen = av.
- **Markera byggnader med korshåret:** sikta var som helst på byggnaden – även taket – och tryck, precis som med enheter. Boxen markerar bara enheter.
- **Genvägskort för produktionsbyggnader** (raden under 💤/⚔️): kasern, skyttebana och stall först och störst, sedan mindre kort för smedja, kvarn, sågverk och gruvläger. Tryck = markera byggnaden (igen = nästa av samma sort), dubbeltryck = kameran dit. Ramen tänds medan något tillverkas, 💤 = står still.
- **⚔️ Armé** (bredvid 💤): tryck = markera alla soldater, dubbeltryck = hoppa dit med kameran.
- **⊘ Avmarkera** (stor rund knapp vid vänster kant) syns när något är markerat.

**Joystick med fri box** (⚙ → Styrsystem)
- **Höger tumme:** joysticken nere till höger flyttar kameran. Ett snabbt tryck där = markera/order precis där tummen är.
- **Resten av skärmen:** som direkt på kartan – dra ett finger = box där fingret är, tryck = markera eller ge order dit. Inget korshår.

**Korshår + panorera med höger tumme** (⚙ → Styrsystem)
- **Höger tumme:** dra i högra tredjedelen av skärmen så följer kartan tummen (som Google Maps), en snärt får den att glida. Snabbt tryck där = order till korshåret (eller markera egen enhet/byggnad under tummen).
- **Vänster tumme och korshåret:** precis som Joystick med korshår nedan – box vid korshåret från box-ytan, tryck = order/markera vid korshåret, byggnader placeras vid korshåret.

**Joystick med korshår**
- **Höger tumme:** joystick flyttar kameran. Snabbt tryck på joystickytan = order till korshåret.
- **Åtgärdsfältet** (bygg, produktion, stadshusets knappar) ligger nere till vänster, ovanpå box-ytans nedre del (⚙ Visning → *Åtgärdsfältets plats* för den gamla platsen i mitten).
- **Placera byggnader med båda tummarna:** medan en byggnad placeras placerar ett tryck var som helst på vänstra halvan byggnaden vid korshåret (långsamt tryck och lite glid går bra), precis som högra tummens tryck.
- **Vänster tumme:** dra på box-ytan (ovanför knapparna) så ritas en box vid korshåret. Snabbt tryck = som joysticken: order (gå, anfall, samla …) till korshåret när något är markerat, annars markera det under korshåret. Dubbeltryck på en egen enhet = alla av sorten på skärmen.
- **Båda tummarna:** ett snabbt tryck rakt på en egen enhet eller byggnad markerar den (dubbeltryck på en enhet = alla av sorten).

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
