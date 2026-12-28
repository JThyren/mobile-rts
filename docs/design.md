# Designdokument – Mobile RTS

Levande dokument. Här samlas alla beslut så att inget försvinner mellan arbetspassen.
Status: **förproduktion / prototyp (M2a: resursinhämtning + hållningar, följ-läge, rivning)**. Senast uppdaterad: 2026-12-23.

---

## 1. Kärnkoncept

- Renodlat RTS för mobil i **liggande läge**, inspirerat av AoE2 i spelflöde och taktiskt djup.
- 4 resurser: **mat, trä, guld, sten**. Epokklättring. Tydligt sten-sax-påse-kontringssystem.
- Egen matematik, egna namn och ett strömlinjeformat enhetsträd för **10–15 minuters matcher**. Inget AoE2-material (namn, skript, grafik) kopieras.
- Behåll de strategiska besluten, designa bort det mekaniska pillet.
- **Först: 1v1.** Flottor kommer senare.

## 2. Styrning

Fem styrsystem finns och väljs i kontrollpanelen: Två fingrar (direkt), Kantscroll, Joystick med fri box, Korshår + panorera med höger tumme och Joystick med korshår. **Direkt** är standard sedan första testet på telefon (korshåret kändes inte bra).

### Direkt (standard)
- **Förstärkt box** (⚙ Markering → *Box: förstärkning*, 1–4×, standard 1×): boxens hörn flyttas en fast faktor längre än fingret – linjärt, ingen acceleration (acceleration kändes inte bra för panoreringen). Gäller alla styrsystem där man boxar med fingret direkt (inte korshåret, som har sin egen förstärkning).
- **Panorera med höger tumme, som Google Maps** (ägarens önskan): ett finger som drar i **högra tredjedelen** av skärmen flyttar kartan (förstärkt 2×, glider efter en snärt). Tryck i ytan markerar och ger order som vanligt; box dras i resten av skärmen. ⚙ Styrsystem → *Panorera med höger tumme* (bredd 0–50 %, 0 = av, och förstärkning). Två fingrar panorerar fortfarande också.
- **Riktning** (ägaren vill testa): ⚙ Styrsystem → *Panorering: riktning*. *Dra kartan* (standard, som Google Maps), *Omvänd* (tummen upp = kameran upp, även i sidled) eller *Omvänd bara upp och ner*. I de omvända blir rakt upp rakt upp var på skärmen tummen än är. Gäller höger tumme och två fingrar, även glidningen, i både Två fingrar och Korshår + panorera.
- **Två fingrar** på skärmen = panorering. Nyp ignoreras (zoomen ställs in i ⚙ Kamera). Glidning efteråt, ett tryck medan kartan glider bromsar bara.
- **Ankartumme** (ägarens favorit): en tumme vilar som ankare och den andra styr. Varje finger flyttar kartan med sin egen rörelse, inte mittpunkten. Ett finger som hållit sig inom en liten darrningsradie (inställning, standard 6 px) i 0,2 s är ett ankare, och dess darrningar flyttar inte kartan. Styr ett finger ensamt får det full fart; rör sig båda delar de på rörelsen (som förut). Styrtummen kan lyftas och sättas ner igen medan ankaret ligger kvar ("spärrhake"): en snärt ger glidning och glidningen stannar när tummen sätts ner igen.
- **Förstärkt panorering** (1:1 var för segt): kameran rör sig en fast faktor längre än fingret (standard 2,5×). Ett accelerationsläge testades och togs bort – det kändes inte bra.
- **Glidning bara efter en tydlig snärt.** Små justeringar (centrera över stadshuset, över en strid) ska stanna exakt där man släpper. Glidfarten mäts över fingrets senaste 0,1 s (aldrig kortare än 0,05 s), så ett ryck när tummen rullar av skärmen ger ingen fartstopp. Under "minsta snärt" (standard 800 px/s) blir det ingen glidning alls; annars startfart × styrka (0,7) med ett tak (50 rutor/s, cirka 10 rutor glidning).
- **Kantscroll är ett eget styrsystem** (⚙ → Styrsystem: Två fingrar / Kantscroll / Korshår). Kantscroll har samma tryck, box och ordrar som Två fingrar, men kameran styrs bara vid kanten – två fingrar panorerar inte (ett andra finger avbryter bara det första fingrets box). I Två fingrar finns ingen kantscroll. Spökbyggnaden scrollar vid kanten i båda. **Kantscroll**: håll ett finger stilla i kantzonen (50 px) i 0,15 s så åker kameran åt det hållet. Fortare ju närmare kanten, mjuk uppstart, en pil vid fingret visar riktningen. Riktning **som i AoE2 (standard)**: rakt åt kantens håll – nedre kanten = rakt ner, vänster = rakt åt vänster, aldrig lite snett beroende på var längs kanten fingret ligger. Diagonalt bara i hörnen (inom 90 px från den andra kanten, inställning "Hörnens storlek" – större än i AoE2 eftersom en tumme är mindre exakt än en muspekare). Alternativet fri riktning (från skärmens mitt mot fingret) finns kvar som inställning. Väntetiden gör att tryck och box från kanten fungerar som vanligt. Spökbyggnaden dras mot kanten → kartan scrollar, så man kan placera utanför bild. Finns parallellt med två-fingers-panoreringen; allt justerbart under "Kantscroll".
- **Ett finger som drar** ritar en box direkt på skärmen. En box som inte träffar några enheter ändrar inte markeringen; avmarkera med ett tryck med vänster tumme. Ett andra finger avbryter boxen och blir panorering.
- **Tryck** på egen enhet = markera. **Dubbeltryck** = alla egna enheter av samma typ som syns på skärmen. **Villagers (ägarens önskan):** dubbeltryck på en *ledig* villager markerar alla lediga villagers i bild; dubbeltryck på en villager som *arbetar* markerar bara den (inga andra). Gäller också korshårsläget (box-ytan och tummarna).
- **Tryck** på mark/fiende/egen byggnad under bygge = order (gå, anfall, bygg). Tryck på en egen byggnad (som inte ska byggas på) = markera den.
- **Tryck på marken = gå** (standard): enheterna lämnar en pågående strid och ignorerar fiender på vägen, så att de aldrig fastnar på fiender när man vill flytta dem. Framme slåss de igen enligt sin hållning.
- **Håll på marken = anfall-gå** (stridande enheter markerade), håll på en fiende = anfall. Dras fingret innan hålltiden (0,45 s) är slut blir det en box som vanligt; i kantzonen vinner kantscrollen. *Historik:* först en ring under fingret – ägaren gillade inte animationen (tummen skymde den). Sedan testades "tryck = anfall-gå, tryck bakom enheterna = reträtt" – det blev fel, man måste kunna tvinga fram en ren gå-order. Nu är håll tillbaka med ny animation som ritas runt/ovanför fingret, tre varianter i ⚙ (Animation för håll): **Sikte** (standard; fyra hörn dras ihop från utanför tummen mot fingret, ⚔️ ovanför, vitt → rött, helrött direkt över en fiende), **⚔️ ovanför fingret med stapel**, **stor ring runt tummen**. När ordern ges: kort "klick" (krymper och fladdrar ut) + röd markering på marken.
- Det smarta läget finns kvar som inställning (Tryck på marken: Smart): anfall-gå, men tryck mer än 95° bort från närmaste synliga fiende inom 10 rutor = reträtt. Anfall-gå-knappen och Reträtt-knappen är borttagna ur fältet.
- **Hållning (som i AoE2)**, knappen längst till vänster i soldatfältet visar markeringens hållning och öppnar en rad med tre val:
  - 🔥 **Aggressiv** (standard): aggro-radie 6 rutor. Förföljer fienden så länge **laget** ser den (någon egen enhet eller byggnad har den inom sin synvidd) – men synen i sig drar inte igång någon strid, bara aggro-radien.
  - 🛡️ **Defensiv**: aggro-radien är 55 % av den aggressiva. Förföljer högst 4 rutor från där jakten började och går sedan tillbaka dit (en vanlig gå-order, så att samma fiende inte drar iväg den igen).
  - 🧱 **Stå kvar**: flyttar sig aldrig på egen hand, slår fiender inom vapnets räckvidd. En uttrycklig order (tryck på fiende/mark) lyds som vanligt.
  - Synvidd: villager 4, soldat 6, spejare 8, stadshus och torn 8, andra byggnader 3, får 3. Synen styr förföljelsen och **krigsdimman** (se "Krigsdimma och utforskning").
- **🎥 Följ** (soldatfältet): kameran glider mjukt efter de markerade enheternas mittpunkt (mjukhet är en inställning). Följet slutar när man panorerar själv (två fingrar, kantscroll, tangentbord), trycker på knappen igen eller när alla följda enheter är döda.
- **Riv byggnad:** tryck på en egen byggnad → den markeras (vit ram på marken) och fältet visar 🗑️ Riv. Två tryck på Riv (första gör knappen röd, inom 2 s; går att stänga av). Ofärdig byggnad = som avbryt (allt tillbaka). Färdig = försvinner utan återbetalning, folk inne släpps ut, marken blir fri.
- **Sök skydd och Tillbaka till arbete** (villagers, 🛖 i fältet): villagers sparar sitt pågående arbete (och kö), springer till närmaste egna skydd med plats och går in – osynliga och osårbara. Skydd: stadshuset (15 platser), färdiga torn (5) och borgen (20). Fullt → nästa skydd med plats. **Medan villagern springer mot skyddet byts 🛖 Skydd i fältet direkt till ⚒️ Tillbaka till arbete** (grönmarkerad): ett tryck där skickar tillbaka den till sitt senaste arbete (samla, odla, jaga, bygga). Inne i skyddet visas både **⚒️ Tillbaka till arbete** och **⬆️ Släpp ut** i byggnadens fält, och ovanför skyddet visas "🛖 n/platser (· 🏹 a) ⬆" tillsammans med en snabb ⚒️-knapp för att skicka ut alla tillbaka till sina senaste arbeten. Senare: stadsklocka för alla villagers på en gång.
- **Stadshuset och torn skjuter pilar** (ägarens önskan, inspirerat av AoE2 DE, **ingen minsta räckvidd**):
  - **Stadshus:** en pil per villager inne, **högst 10 pilar** per salva (som i AoE2; höjt från 5), 0 utan någon inne (går att slå på). **8 skada** per pil (minus målets pilrustning, **skalas inte ner av stridstempot** – tidigare halverades 5 till 2,5 så att närstridare kunde stå under stadshuset länge). Räckvidd 6 rutor från väggen, en salva var 2:a s. Smedjans piluppgraderingar ger +1 skada och +1 synvidd per steg, men **ingen räckvidd** (som i AoE2 DE); krutlära ger +1 skada.
  - **Torn (färdiga):** skjuter **1 pil även tomt** plus en pil per villager inne, **högst 5 pilar** per salva. **8 skada** per pil (plus smedjans piluppgraderingar: +1 skada, +1 räckvidd och +1 synvidd per steg), räckvidd 8 rutor från väggen, synvidd 10, en salva var 2:a s. **Ingen minsta räckvidd** (ägarens önskan – skjuter ända intill väggen).
  - **Peka ut mål** (ägarens önskan: hoppa in i stadshuset med villagers och skjuta ner ett vildsvin): markera stadshuset, tornet eller borgen och **tryck på en fiende, ett vildsvin eller en hjort** (i korshårslägena: med korshåret på målet) = pilarna går dit först. Stadshuset kan göra det när någon är inne eller **på väg in**; är det tomt är ett tryck på ett djur en samlingsplats som förut. Djur går att peka ut inom räckhåll och 4 rutor utanför, längre bort är de också samlingsplats. Får är alltid samlingsplats. Är alla av en sort markerade (kortet) skjuter alla på målet.
    - Målet har röd ring och hälsostapel, och raden visar `🎯 Vildsvin 40/75`. **🏹 Fri eld** i fältet släpper målet. Dör målet väljer byggnaden själv igen (djur skjuts aldrig utan order).
    - Utom räckhåll: byggnaden minns målet i 15 s (⚙ Stadshus → *Utpekat mål*), skjuter på andra så länge och tar målet när det kommer nära.
    - Ett vildsvin som dör av pilar **behåller all mat** (som i AoE2 DE; i det gamla spelet försvann den). *Tillbaka till arbete* skickar jägaren direkt till köttet.
    - Borgen skjuter så många pilar som dödar målet, resten går till närmaste fiende.
  - Pilarna utgår från taket/torntoppen (nära byggnadens mitt) i båge ner mot närmaste synliga fiende (inte djur eller dockor), så att de alltid syns tydligt även när fienden står kloss intill väggen. Knappen ovanför skyddet visar antal inne och pilar per salva. Gäller båda spelarna. Alla värden justerbara i ⚙ Stadshus (inställningsversion 3 återställer gamla sparade stadshusvärden).
- **Avbryt bygge**: en liten ✕ svävar ovanför varje egen byggnad som inte är färdig. Tryck = bygget försvinner, marken blir fri och villagers som byggde går vidare till nästa bygge i kön. Valfritt skydd: två tryck (första gör knappen röd). Återbetalning av resurser när ekonomin finns (M2, förslag: 100 % som i AoE2).
- **Åtgärdsfältet sitter i nedre vänstra hörnet** (det satt mitt på vänsterkanten och skymde synen). Byggmenyn öppnas som en rad precis ovanför fältet; håll på Ekonomi/Militär och dra till byggnaden fungerar som förut. 🔨 (bekräfta placering) sitter nere till höger. Korshårsläget behåller den gamla placeringen.
- **Bygga:** spökbyggnaden börjar mitt på skärmen. Tryck där den ska stå, eller dra den med ett finger (den ritas en bit ovanför fingret) och bekräfta med 🔨.

### Joystick med fri box (alternativ)
Ägaren ville ha två varianter av joystickmodellen: den med korshår i mitten (nedan) och en där man boxar fritt med tummen exakt där den sätts ner.
- ⚙ Styrsystem → **Joystick med fri box**. Joysticken nere till höger (samma zon och inställningar som i korshårsläget) styr kameran. Inget korshår.
- Resten av skärmen fungerar som direkt på kartan: dra ett finger = box exakt där fingret är, tryck på egen enhet/byggnad = markera, tryck på mark/fiende/fyndighet = order dit, håll = anfall-gå, spökbyggnaden dras och placeras med fingret. Två fingrar panorerar inte.
- Ett snabbt tryck på joystickytan gäller också precis där tummen är (markera eller order dit).
- En box kan inte börja i joystickytan; gör ytan smalare (⚙ Joystick → *Joystickytans bredd*) om den tar för mycket plats.

### Korshår + panorera med höger tumme (alternativ)
Ägaren ville kombinera panoreringen med höger tumme (Google Maps) med korshårets markering och placering i ett eget styrsystem.
- ⚙ Styrsystem → **Korshår + panorera med höger tumme** (`crosspan`). Allt från korshårsläget gäller: box-ytan nere till vänster ritar boxen vid korshåret, tryck på box-ytan = order/markering vid korshåret, spökbyggnaden står vid korshåret och placeras med ett tryck, åtgärdsfältets placering och alla Markering-inställningar.
- **Ingen joystick.** Joystickytan ersätts av panoreringsytan: högra delen av skärmen i hela höjden (samma bredd som *Panorera med höger tumme: ytans bredd*, standard 33 %, minst 5 %). Dra = kartan följer tummen med *förstärkning* (standard 2×), en snärt ger glidning med samma glidinställningar som Två fingrar, ett tryck medan kartan glider bromsar bara.
- **Snabbt tryck i panoreringsytan** = som joystickytans tryck: egen enhet/byggnad under tummen markeras, annars order till korshåret.
- **Håll = anfall-gå** (ägarens önskan, som håll på marken i direkt-läget): med soldater markerade, håll tummen stilla på box-ytan eller i panoreringsytan tills animationen är klar (samma hålltid, 0,45 s, och samma animation, men ritad vid korshåret – dit ordern går). Står en fiende under korshåret blir det anfall. Ett snabbt tryck är som förut en Gå-order, och drar man tummen blir det box/panorering som vanligt. Gäller båda korshårslägena (i Joystick med korshår bara box-ytan). ⚙ Ordrar → *Håll på box-ytan = anfall-gå* (standard på).
- Två fingrar panorerar inte. Tryck mitt på kartan (mellan ytorna) följer korshårslägets inställning *Direkta tryck*.
- Kontrollpanelen visar panorerings-, glid- och korshårsinställningarna men inga joystickinställningar.

### Korshår (alternativ)
Nedan beskrivs korshårsmodellen, som finns kvar som val.

Grundregel: **vänster tumme väljer *vad*, höger tumme väljer *var*.**

### Kamera
- **Kamerazoom i inställningarna** (ägarens önskan, ersätter den låsta skalan): ⚙ Kamera → *Kamerazoom*, i procent där 100 % = 26 rutor på bredden (standard, samma vy som förut). **Lägsta zoom 50 %** (52 rutor, längst bort), **max zoom 200 %** (13 rutor, närmast). En tidigare sparad skala räknas om till närmaste zoom. Zoomen gäller alla styrsystem och ändras bara i kontrollpanelen, inte med nyp. Ingen rotation.
- **Fast korshår i skärmens mitt** = spelets markör. Man flyttar världen under korshåret.
- **Joystickens panoreringshastighet** (⚙ Joystick → *Panoreringshastighet*, 4–80 rutor/s, standard 28): ägaren ville kunna ställa in den. Joystickens läge, kurva och mjukhet ligger i samma sektion (flyttade från Kamera).
- **Kontrollpanelen visar bara det som gäller det valda styrsystemet:** två-fingers-panoreringen bara för Två fingrar, kantscrollen bara för Kantscroll, joystick, tumzoner och box-ytan bara för Korshår. Byts styrsystem uppdateras listan direkt.
- **Höger tumme: joystick** som styr kameran. Två lägen att testa (kontrollpanelen):
  - *Konstant hastighet* – bara riktningen räknas.
  - *Proportionell* – snabbare ju längre ut tummen dras (justerbar kurva).
- Flytande joystick (där tummen landar) eller fast position – testas.

### Markering
- **Vänster tumme ritar en box vid korshåret** från en egen yta på vänster sida (tummen behöver aldrig till mitten).
- Varianter att testa i kontrollpanelen (M1):
  - *Hörn:* ena hörnet på korshåret, dragriktningen ger motsatt hörn.
  - *Centrerad:* boxen växer symmetriskt runt korshåret.
  - *Förstärkning:* hur stor boxen blir per tumrörelse.
  - *Kombinerat med kameran:* boxens startpunkt låses i världen, så den växer när kameran flyttas.
  - *Soldatprioritet:* vid blandat urval väljs bara soldaterna (av/på).
- **Tryck på box-ytan = som joysticken** *(ersatt: vänster tumme avmarkerar, se nedan; gäller bara om det stängs av)*: ägaren ville kunna trycka *Gå* med både vänster och höger tumme. Är något markerat ger trycket order till korshåret, precis som ett tryck på joystickytan. Är inget markerat markeras det under korshåret: egen enhet (inom sikthjälpens radie) eller egen byggnad/stadshus/åker. **Dubbeltryck** på en egen enhet = alla av sorten på skärmen (första trycket markerar, andra väljer alla av sorten i stället för att ge order). För att tryck och box inte ska störa varandra måste tummen dras minst **20 px** (inställning) innan det blir en box. Gamla valen (tryck = markera / avmarkera / order) finns kvar.
- **Byggnader markeras med korshåret precis som enheter** (ägarens önskan): byggnaden räknas på hela sin modell, från foten till taket – inte bara rutorna på marken. Korshåret (eller ett tryck) på taket träffar alltså byggnaden, inte marken bakom den. Ligger flera byggnader över varandra på skärmen vinner den som står närmast kameran. Lite sikthjälp även här: inom 10 px från modellen räknas (⚙ Ordrar → *Sikthjälp för byggnader*). Samma träff gäller direkta tryck, tumtryck, samlingsplatsen och kontextknappen (Bygg/Odla/Lämna relik). Enheter går fortfarande före byggnaden de står framför. **Boxen markerar aldrig byggnader** – de markeras bara med tryck eller korshåret.
- **Inställningar med version:** sparade inställningar har ett versionsnummer. När en standard ändras med flit (som box-ytans tryck ovan) nollställs just den inställningen hos gamla sparningar, så att ägaren får den nya standarden utan att allt annat nollställs.
- **Enheter och byggnader markeras bara med korshåret** (ägarens önskan, gäller båda korshårslägena, ⚙ Markering → *Korshårsläget: markera bara med korshåret*, standard på): ett tryck på kartan eller med en tumme markerar aldrig en egen enhet eller byggnad som råkar ligga under fingret. Man markerar med korshåret (tryck på box- eller joystickytan) och enheter också med boxen. Trycket gäller i stället marken: order dit eller samlingsplats. Med inställningen på gäller punkterna nedan om tryck rakt på enheter och byggnader inte; landar tummen på något blir det ytans vanliga tryck (order till korshåret, eller markering under korshåret om inget är markerat).
- **Tryck rakt på en egen enhet markerar den med båda tummarna** *(bara med inställningen ovan avstängd)* (korshårsläget, ⚙ Markering, standard på): ett snabbt tryck på box-ytan *eller* joystickytan som landar på en egen enhet (inom 30 px från tummen) markerar den, dubbeltryck = alla av sorten på skärmen. **Byggnader också** (ägarens önskan): landar trycket på en egen byggnad eller ett stadshus markeras den, som med direkta tryck. Med villagers markerade gäller tryck på ofärdiga byggen och åkrar fortfarande villagerna, och med en byggnad markerad är en åker en samlingsplats. Landar trycket inte på en egen enhet gäller ytans vanliga tryck (box-ytan: markera under korshåret, joystickytan: order).
- **Dubbeltryck + box = bara villagers** (ägarens önskan: kunna springa undan med villagers medan soldaterna står kvar och slåss). **Bara när inget är markerat** (ägarens önskan) – är något markerat avmarkerar man först (tryck med vänster tumme). Då ger trycken ingen order, och en order följd av en vanlig box blir aldrig en villager-box av misstag. Dubbeltryck och dra direkt en box, så tar den bara villagers. Andra trycket får själv bli draget (tryck, tryck-och-dra) eller följas av ett tredje finger ner. Boxen ritas gul och streckad, med en kort dubbelvibration. Gäller alla styrsystem; i korshårslägena görs gesten på box-ytan. I panoreringsytan till höger panorerar draget som vanligt.
  - Tiden mellan trycken är samma som för andra dubbeltryck (0,35 s, ⚙ Styrsystem), och boxen måste börja inom 50 px från trycket. På/av i ⚙ Markering.
  - *Historik:* först en 👨‍🌾-knapp vid vänster kant (håll och boxa, tryck före eller efter boxen). Ägaren gillade den inte; borttagen. Sedan fungerade gesten även med något markerat och tog tillbaka tryckens order (`undoOrders`); ersatt av regeln ovan.
- **Vänster tumme avmarkerar, höger tumme ger order** (ägarens önskan, ersätter den stora ⊘-knappen, ⊘ i åtgärdsfältet och ⇧ Kö-knappen):
  - **Tryck med vänster tumme = avmarkera.** Vänster tumme är ett finger som sätts ner i skärmens vänstra del (35 %, inställning; i korshårslägena box-ytan). Spökbyggnaden, en väpnad order eller stadshuspanelen stängs först, enheterna är då kvar markerade. Är inget markerat markerar trycket som vanligt (egen enhet, dubbeltryck = alla av sorten).
  - **Håll vänster tumme och tryck med höger = köad order** (som shift i AoE2): gäller ordrar, insamling, byggen och placeringar. "⇧ Kö" visas ovanför tummen och vägpunkterna ritas. Man kan köa hur många som helst medan tummen hålls; när den lyfts är allt som vanligt och markeringen kvar. Håll höger tumme också = köad anfall-gå. **Drar** höger tumme panoreras kartan som vanligt (ankartummen fungerar alltså som förut).
  - Vänster tumme drar fortfarande boxen, och dubbeltryck + box fungerar från samma ställe.
  - Följder: att hålla vänster tumme ger inte längre anfall-gå (höger tumme gör det). I Joystick med korshår, där höger tumme ligger på joysticken, finns i stället knappen 🗡️ Anfall-gå. Vänster tumme placerar inte längre byggnader vid korshåret (går att slå på igen).
  - ⚙ Markering: *Vänster tumme: tryck = avmarkera*, *Håll vänster tumme = kö*, *Vänster tummes yta*. Stängs avmarkeringen av kommer ⊘ tillbaka i åtgärdsfältet.
- Alla knappar i åtgärdsfältet reagerar nu på tryck även om tummen glider upp till 28 px (iOS släppte annars trycket vid minsta rörelse, så de kändes som om de hade liten träffyta).
- ~~Expanderande markeringscirkel~~ – **struken**.

### Ordrar
- ~~Kontextknapp ovanför joysticken~~ – **borttagen** (ägaren: den fyllde ingen funktion, eftersom både joystickytan och box-ytan ger order med ett snabbt tryck). Ordern till korshåret är fortfarande kontextberoende (anfall över fiende, samla över fyndighet, gå över mark, placera spökbyggnaden, samlingsplats från en byggnad). Reträtt och anfall-gå finns i soldaternas åtgärdsfält, Stopp likaså.
- Snabbt tryck på joystickytan (utan dragning) = samma sak.
- ~~Långtryck på kontextknappen = cirkelmeny~~ – borttagen med knappen.
- Ordrar ges med höger tumme; vänster tumme avmarkerar och köar (se Markering).
- Kvittens: kort vibration + markering på marken.
- **Direkta tryck på kartan** finns som alternativ: tryck på egen enhet = markera, annars order dit.
- ~~⇧ Kö-knapp~~ – **borttagen** (ägarens önskan): kön är nu håll vänster tumme + tryck med höger, se Markering.
- Senare: formationsriktning (dra efter order), "klibbigt" korshår (svag sikthjälp).

### Ergonomi och layout
```
┌────────────────────────────────────────────────┐
│ ┌────┐[💤][1][2][3]  resurser          [meny]  │
│ │ TC │[⚔️][kas][sky][sta]          [minikarta] │
│ └────┘                                         │
│ [kloster][verkstad][borg][smedja]…             │
│                                     epok · tid  │
│                                                │
│                                                │
│                       ┼                        │
│                                                │
│   (åtgärdsfält)                                │
│   ┌──────────┐                    ┌──────────┐ │
│   │ box-yta  │                    │ joystick │ │
│   └──────────┘                    └──────────┘ │
└────────────────────────────────────────────────┘
```
- Det man gör ofta ligger i tummarnas bågar i de nedre hörnen. Sällan använt (minikarta, meny) ligger högre upp.
- **Minikarta** (byggd) uppe till höger under ⚙: terräng efter höjd, träd mörkgröna, bär/guld/sten i resursfärg, byggnader och enheter i lagfärg (markerade vita), kamerans synfält som vit fyrhörning. Dimman som i 3D: svart där man aldrig varit, mörkare där ingen ser. Fiender och djur syns bara där man ser (vilda djur som ljusa små prickar). Tryck eller dra på den = kameran dit. Rakt uppifrån med samma riktning som kameran (inte vriden som i AoE2, eftersom kameran inte vrids). Storlek och genomskinlighet i ⚙ Minikarta. Epok och matchtid står under minikartan.
- Håll knappar utanför Android/iOS systemgester vid kanterna.

### Stadshusets form: hus i hörnet, öppna tak och gård (ägarens önskan, som i AoE2)
- **4×4 rutor, men bara huset (2×2 i bakre vänstra hörnet) stoppar enheter.** Två öppna tak på stolpar går ut från huset, ett åt höger och ett framåt, och hörnet mot kameran är en öppen gård. Alla enheter (egna, fiender, djur) går fritt under taken och över gården. Det går inte att bygga där. `solid` i `src/sim/defs.ts`.
- **Inget borglikt:** inga tinnar, torn eller hörntorn (ägaren: såg ut som en borg i borg- och imperietiden). Mörka tiden timmer och halm · feodaltiden korsvirke med korsande gavlar · borgtiden stenbotten, korsvirke och tegel · imperietiden ljust stenhus med takkupor och stenpelare. Formen är densamma i alla epoker, så att de gångbara rutorna aldrig ändras. Huvudtaket och listen under vingtaken i lagfärg.
- **Taken tonas när någon som spelaren ser står under dem** (⚙ Visning → *Stadshusets tak när någon står under*, standard 0,1) och tonas tillbaka en halv sekund efter att den sista gått.
- **Tryck:** på taken eller huset = stadshuset. På gården eller marken som syns under taken = vanlig mark (gå dit). En enhet under taket träffas inom 24 px. En fiende där anfalls om man har enheter markerade.
- Avlämning, skydd och pilarnas räckvidd räknas från hela ytans kant som förut. Pilarna skjuts från huset. En mur som slutar mot taken har alltså en öppning där.

### Knapparna uppe till vänster: stadshuset, snabbval och armén
Kontrollgrupperna låg först under klockan till höger, där ägaren har tummen, och togs bort. Nu är de tillbaka som snabbval till vänster (ägarens önskan).
- **Layout** (ägarens önskan): ett **stort stadshuskort** (88 px, förut 62) med egen ikon (timrad hall med blått tak och fana, som modellen på kartan; ikonen används för stadshuset överallt). Till höger om det **små knappar i samma storlek som korten för resursbyggnader** (40 px, ⚙ Stadshus → *Små knappar bredvid TC-kortet*): överst 💤 och snabbvalen, under 💤 vid kortets nedre hörn ⚔️. Bredvid ⚔️, rakt under snabbvalen 1–3 och i samma storlek, sitter korten för **kasern, skyttebana och stall**. Övriga byggnaders kort har en egen rad under stadshuskortet, från vänsterkanten och åt höger (ägarens önskan).
- **Snabbval 1, 2, 3** (grå knappar, 0–4 i ⚙ Stadshus): **markera enheter och håll inne knappen 0,4 s** (inställning; knappen fylls medan man håller) = enheterna sparas där och ersätter det som låg där. **Tryck** = markera dem, **dubbeltryck** = också kameran dit. Knappen visar vanligaste enhetens ikon och antalet som lever; döda försvinner, tom = grå med bara siffran. Utan markering är också ett långt tryck ett vanligt tryck. Bara enheter, inte byggnader (de har egna kort). Töms vid ny match.
- Markeringstexten, värderaden och notiserna centreras mellan snabbvalen och minikartan. Genvägskorten radbryts innan de når minikartan.
- **⚔️ Arméknapp** under 💤 (samma storlek, blå ram och siffra = antal soldater). **Tryck** = markera alla egna soldater (spejare inräknad), **dubbeltryck** = markera och flytta kameran till den soldat som står närmast arméns mitt. Blek när det inte finns några soldater. Av/på i ⚙ Stadshus.
- **Genvägskort för produktionsbyggnader** (ägarens önskan, byggt): kasern, skyttebana och stall under snabbvalen (40 px), resten på en rad under stadshuskortet från vänsterkanten, ett kort per sorts byggnad som spelaren har en färdig byggnad av. På raden under: **militära byggnader först och störst** (kloster, belägringsverkstad – 52 px, blå ram); sedan mindre kort (40 px, brun ram) för byggnader som bara forskar: smedja, kvarn, sågverk, gruvläger. Marknad, hus, torn och åkrar har inga kort (de producerar inget). **Tryck = alla byggnader av sorten** (ändrat, ägarens önskan: tre skyttebanor → tre bågskyttar på ett tryck). Med alla markerade tränar ett tryck på en enhet **en i varje byggnad** (så många som resurserna räcker till), samlingsplatsen sätts för alla och alla får en ram på marken; siffran på enhetsknappen räknar kön i alla. Tryck igen = en byggnad i taget (kortet visar 1/3, 2/3 …, för att t.ex. sätta olika samlingsplatser), efter den sista markeras alla igen. Finns bara en avmarkeras den vid andra trycket. Uppgraderingar forskas i den första. Riv visas inte när alla är markerade (det gäller en byggnad). **Dubbeltryck** = kameran till byggnaden som visas. Ramen tänds i segment medan något tillverkas (den byggnad av sorten som kommit längst), siffran = antal i kö (när fler än ett), ×2 = antal byggnader av sorten. Militärt kort som står still: 💤 och blekare. 👥 blinkar när kön står still för att befolkningen är full. Den stora ⊘ Avmarkera sitter kvar under TC-kortet (raden börjar till höger om det). Inställningar i ⚙ Stadshus: av/på, av/på för de mindre korten, storlek för båda.
  - **Enheterna under kortet** (ägarens önskan): är en militär byggnad markerad (kasern, skyttebana, stall, kloster, belägringsverkstad – via kortet eller på kartan) hamnar dess enheter på rad under alla korten, med början vid byggnadens kort, så att inget annat kort täcks (först en kolumn, men den når ner i åtgärdsfältet på en telefon sedan korten flyttats ner): ikon, kostnad, antal i kö som märke, grå om det inte går att betala och "🔒 Feodal" om epoken saknas. Tryck = träna. Träningsknapparna försvinner då ur åtgärdsfältet; uppgraderingar, Riv och kön ligger kvar där. Stadshusets villager ligger kvar i fältet. ⚙ Stadshus → *Genvägskort: enheterna under kortet* (standard på, av = som förut) och *enhetsknapparnas storlek* (58 px).

### Släpp ut ur stadshuset
- Sitter villagers inne i stadshuset (eller ett torn) visar dess åtgärdsfält **⚒️ Tillbaka till arbete** (när någon har ett sparat arbete, skickar tillbaka dem dit) och **⬆️ Släpp ut** (släpper ut alla lediga).

## 3. Kontextberoende åtgärdsfält

3–4 fasta platser ovanför box-ytan. Positionerna är alltid desamma, innehållet byts efter markering.

| Markerat | Åtgärdsfält (vänster) | Kontextknapp (höger) |
|---|---|---|
| Villager | Ekonomi · Militär · Skydd / ⚒️ Tillbaka till arbete · Stopp | Samla / bygg / reparera / gå |
| Soldater | Hållning · 🎥 Följ · 🛖 Skydd (när det finns en borg) · Stopp (senare: Formation) | Anfall / anfall-gå |
| Byggnad | Producera · Forska · 🗑️ Riv. Stadshus: Villager · 🔁 Auto · ↩️ Stäng | Sätt rallypunkt (som en Gå-order) |
| Blandat | Soldaterna prioriteras | Som soldater |

## 4. Byggande

1. Markera villager.
2. Vänster tumme: tryck **Ekonomi** eller **Militär** → en **solfjäder** av byggnader fälls ut i tummens båge. Varje byggnad har alltid samma riktning (muskelminne). Låsta byggnader visas gråa.
3. Höger tumme: spökbyggnaden sitter på korshåret, snäpper mot rutnätet, grön/röd för giltig plats. Styr kameran för att flytta den.
4. Ett snabbt tryck på joystickytan eller box-ytan placerar. Villagers går och bygger.
   - **Vänster tumme placerar också vid korshåret** (ägarens önskan, gäller båda korshårslägena, ⚙ Byggande → *Vänster tumme placerar vid korshåret*, standard **av** sedan vänster tumme avmarkerar): medan en byggnad placeras placerar ett tryck var som helst på vänstra halvan byggnaden där korshåret är – samma som högra tummens tryck. Förlåtande: ingen tidsgräns och ingen box, tummen får glida upp till 40 px (inställning). Tidigare krävdes ett snabbt tryck (under 0,3 s och 20 px) på box-ytan, annars blev det en box, och ett tryck högre upp till vänster flyttade byggnaden till fingret i stället.
5. Spöket ligger kvar för fler av samma sort; ✕ med vänster tumme avslutar.
- Med direkta tryck: tryck på kartan eller dra från solfjädern.
- Direkt-läget: rad ovanför fältet (solfjädern blev trång i hörnet). Korshårsläget: solfjäder eller rad (inställning). Bygga utan att markera villager (närmaste lediga skickas)?
- **Snäpp till närmaste lediga plats** (byggt, ⚙ Byggande, standard på): hamnar spökbyggnaden där den inte får stå (i skogen, på en annan byggnad, på en fyndighet) flyttas den till närmaste plats där den får stå, inom 4 rutor (inställning). Avlämningsbyggnader dras mot sin resurs: platser som rör en fyndighet av rätt sort räknas 1,5 rutor närmare, så ett sågverk som dras in i skogen fastnar mot skogskanten och ett gruvläger mot guldet/stenen.
- **Fortsätt bygga nästa ofärdiga bygge automatiskt** (ägarens önskan, som i AoE2, ⚙ Byggande → *Fortsätt bygga nästa ofärdiga bygge inom*, standard 10 rutor, 0 = av): när en villager byggt klart en byggnad och inte har något annat i kön (eller en färdig åker den själv ska odla) fortsätter den automatiskt på närmaste egna ofärdiga nåbara bygge i närheten.
- **Återuppta ofärdiga åkrar och byggen:** med villagers markerade går en egen åker eller ett ofärdigt bygge direkt på markrutan före högre tak framför (t.ex. stadshus eller kvarn), och tryck på ett ofärdigt bygge (inkl. ofärdig åker) har samma snäva enhetsradie (12 px) som andra byggnader så att närstående villagers inte stjäl trycket.
- Idéer: föreslagna avlämningsplatser vid avlägsna fyndigheter; rader av byggnader (murar/åkrar) senare.

### Alldeles intill grunden (byggt – ägarens önskan)
- **Ingen bygger på avstånd.** Förr räckte villagern drygt en halv ruta. Nu går varje byggare fram till en **egen plats med kroppen mot grunden**: två platser per ruta längs sidorna och en snett intill varje hörn (hörnen bara när sidorna är fulla eller stängda, t.ex. en murbit inklämd i skogen). Åkrar går även att bygga från själva åkern. Samma sak när en byggnad **lagas**.
- Den som är framme står still, byggarna knuffar inte undan varandra.
- **Fullt runt bygget:** villagern tar nästa bygge i kön eller ett annat ofärdigt bygge i närheten med plats, annars väntar den strax bredvid tills en plats blir ledig. Den som är närmast får platsen före den som har långt kvar.
- ⚙ Byggande → *Avstånd till grunden när man bygger* (0). Avlämning och skydd har kvar sin gamla räckvidd.

### Flera byggare (byggt – ägarens önskan, som i AoE2)
- **Första villagern bygger i full takt, varje extra ger en tredjedel till.** Med *n* byggare blir tiden **3t ÷ (n + 2)**, där t är tiden för en villager. Källa: Fandoms wiki, *Villager (Age of Empires II)*. Förr var det helt rakt (dubbelt så många = dubbelt så fort).

| Byggare | 1 | 2 | 3 | 4 | 5 | 7 | 10 |
|---|---|---|---|---|---|---|---|
| Takt | 1× | 1,33× | 1,67× | 2× | 2,33× | 3× | 4× |
| Andel av tiden | 100 % | 75 % | 60 % | 50 % | 43 % | 33 % | 25 % |

- Det lönar sig alltså att dela upp byggarna på flera byggen, om inte en viss byggnad måste bli klar snabbt (borg, stadshus). Gäller alla byggnader, murar, åkrar och datorspelaren.
- **Reparation** har sin egen regel (också från AoE2): varje extra villager ger hälften så mycket som den första.
- Infobladet för en byggnad visar tiden för 1, 2, 3 och 5 byggare. ⚙ Tempo → *Varje extra byggare ger* (33 %).

### Enheter på byggplatsen (byggt – ägarens önskan, som i AoE2)
Förr flyttades de som stod på platsen direkt ut när en byggnad placerades. Nu:
- **Egna enheter och alla djur går själva därifrån** till närmaste fria ruta runt bygget och sprider ut sig. Deras order ligger kvar och återupptas när de är ute. Står byggaren själv på platsen går den ut och börjar sedan bygga.
- **Bygget väntar tills platsen är fri** (texten *väntar tills platsen är fri*). Grunden blockerar från början, så inga nya enheter går in.
- **Fiender går inte undan** (som i AoE2): står en fiende på platsen väntar bygget tills den har gått eller dött. Datorn väljer platser utan fiender på.
- Samma sak när en port låses med någon i. Bara kadaver och helt instängda enheter flyttas direkt.

## 5. Ekonomi och makro

### Grundloop (M2a – byggd)
1. Markera villagers, **tryck på en fyndighet** (träd, bärbuske, guld, sten). Kontextordern i korshårsläget visar 🪓/🫐/⛏️.
2. Villagern samlar tills händerna är fulla (**10**), går till **närmaste avlämning** som tar emot sorten, lämnar och går tillbaka. Lasten syns på ryggen i resursens färg, och "+10 🪵" stiger vid avlämningen.
3. **Avlämning:** stadshuset tar allt · Kvarn = mat · Sågverk = trä · Gruvläger = guld och sten.
4. **Fyndighet slut:** villagern väljer en likadan inom 7 rutor, men inte den som ligger närmast det gamla trädet (då kedjade de sig längs skogskanten bort från lägret och högg en lång gång in i skogen). I stället räknas poäng = avstånd till närmaste avlämning + 0,5 × gångavstånd + 2,5 per annan villager som redan samlar där, och lägst poäng vinner. Resultatet blir ett jämnt hygge närmast lägret där villagers sprider ut sig. Samma val används när en grupp får en samla-order (de två närmaste tar den tryckta fyndigheten, resten sprids ut) och när en byggare börjar samla efter att ha byggt en avlämning. I test med 5 villagers i 6 min: snittavståndet från fällda träd till lägret gick från 8,4 till 5,7 rutor, och trä från +910 till +1190. Finns ingen fyndighet lämnar villagern det den bär och blir ledig. Fällda träd blir stubbar och rutan blir fri. Berg och buskar krymper medan de töms.
   - **En villager per plats, i kontakt med resursen** (ägarens önskan: förr räckte de 0,8 rutor, så en andra rad kunde plocka över ryggen på den första och hur många som helst fick plats). Varje resurs har fasta platser runt sig: **två per fri sida** av ett träd, en buske, guld eller sten (högst 8, färre i en skogskant), **8 längs ett fällt träds stam**, **6 runt ett får eller en hjort**, **7 runt ett vildsvin**. Platsen väljs när villagern är 2,5 rutor bort (den som är närmast att gå till) och släpps när den går för att lämna.
   - **Fullt** (ägarens önskan): villagern letar först en ledig plats vid resursen, tar annars **en likadan inom 7 rutor med plats** (kadaver före levande får, så ett nytt får kan slaktas när det första är fullt). Är det fullt där också går den till en likadan längre bort, upp till 16 rutor (⚙ Tempo → *Fullt eller slut: letar en likadan inom*), men bara i utforskad mark där inga fiendesoldater syns. Samma sak när resursen tar slut och när en grupp skickas till ett ensamt träd. Djur letas bara inom 7 rutor. Finns ingen letar den 2 s till (⚙ Tempo → *Fullt runt resursen: letar så länge*) och **blir sedan ledig** (💤), eller går vidare till nästa order i kön. Förr väntade den på tur hur länge som helst. En villager som kommer tillbaka från avlämningen och har fått sin plats tagen gör likadant. Hellre en med plats gäller också när en grupp sprids ut och för samlingsplatsen.
   - **Aldrig stå och trycka** (ägarens önskan). En plats räknas som upptagen också när någon vid en resurs *intill* står där (två får bredvid varandra, buskar snett intill varandra): förr fick villagern en sådan plats och försökte tränga sig in hur länge som helst. Den som ändå inte kommer framåt på 0,6 s går förbi de egna enheterna i stället för att knuffas (gäller också på väg ut med last och för bönder). Hjälper inte det heller ger den upp efter 2 s till och tar en annan likadan. I test (6 kartor, 10 lägen) stod någon förr och tryckte i upp till 78 s, nu som längst 2,8 s.
   - **Runt, inte igenom:** ligger den närmaste lediga platsen bakom någon tar villagern hellre en som går att nå rakt fram, annars går den i en båge utanför dem som arbetar (om det finns fri mark).
   - Den som går till eller från sin plats trycker inte undan dem som arbetar, och den som väntar får flytta på sig. Åt vilket håll ett träd faller bestäms i simuleringen (fritt håll, inte över dem som hugger), så att platserna följer stammen.
   - Inställningar (⚙ Tempo): högst antal villagers per träd (8), per bärbuske/guld/sten (8) och per dött djur (7).
5. **Inringat träd** (mitt i skogen): villagern tar närmaste nåbara träd i stället.
6. **Bygger villagern en avlämning** och har inget mer i kön börjar den samla närmaste passande fyndighet (som i AoE2).
   - **Lasten lämnas när bygget är klart** (ägarens önskan): när en kvarn, ett sågverk, ett gruvläger, ett stadshus eller en **åker** blir färdig lämnar alla som byggde den det de bär, av vilken sort det än är (ved vid en åker går alltså bra). Den som fortfarande är på väg dit behåller sin last. Gäller även när en åker sås om, och för datorspelaren. Andra byggnader (hus, kasern …) tar inte emot något. ⚙ Byggande → *Lämna lasten när bygget är klart*.
7. Byter villagern resurssort släpps det den bar.
8. **Byggkostnader** betalas vid placering. Avbrutet bygge = **full återbetalning**. Byggmenyn visar kostnaden och gråar det man inte har råd med; spökbyggnaden blir röd med "saknar 10 🪵".
9. Markeringsraden visar vad villagers gör: "5 villagers – 🪵 3 · 🍖 2".

### Siffror (egna, första gissning – justeras efter test)
| | Värde |
|---|---|
| Startresurser (match, som AoE2) | 200 mat · 200 trä · 100 guld · 200 sten (sandlådan: 150 sten) |
| Bärkapacitet | 10 |
| Insamlingsfart vid fyndigheten (per s) | trä 0,85 · mat 0,75 · guld 0,75 · sten 0,7 |
| Fyndigheter | träd 80 · bärbuske 100 · guld 450 · sten 350 |
| Byggnadskostnader (som AoE2) | Hus 25 trä · Kvarn/Sågverk/Gruvläger 100 trä · Åker 60 trä · Kasern/Skyttebana/Stall/Marknad 175 trä · Smedja 150 trä · Torn 35 trä + 125 sten |

**Kostnader stämda mot AoE2** (ägaren pekade på AoE2-teknikträdet; jämfört mot teknikträdets öppna data): alla byggnader, enheter, uppgraderingar och epoker kostar som i AoE2 DE. Rättat: svärdsman 50 mat · 20 guld (var 60 mat), guld-/stenschakt 175 mat · 75 trä (var 200 · 100), torn 35 trä + 125 sten (var 25 trä). **Tiderna** är medvetet kortare än i AoE2 (ungefär hälften, och ⚙ Tempo skalar dem), eftersom matcherna ska vara 10–15 minuter. Värdena slås upp med skillen `.claude/skills/aoe2-techtree` (läser aoe2techtree.net:s öppna data från GitHub; den beskriver också omräkningen: kostnader lika, tider ~½, byggtider ~⅓, fart ~3×).

Uppmätt i simuleringen: en villager som hugger 9 rutor från stadshuset ger ca 0,5 trä/s (gångtiden inräknad), alltså ungefär 1,5× AoE2. Ett sågverk vid skogen höjer det. Målet "2–3× AoE2" nås troligen med kortare avstånd och snabbare villager-produktion – testas när produktionen finns.

### Nästa steg
- **M2b – produktion:** villagers tränas i stadshuset (förslag 50 mat, 12 s). **Befolkning:** stadshuset +15, hus +5, tak 100 – då får husen sin funktion.
  - ✅ Auto-produktion, smart auto-rally, TC-kort och färgkodning – byggt, se *Stadshuset: auto-produktion, smart samlingsplats och TC-kort* nedan.
- **M2c – mat och överblick:**
  - ✅ åkrar med automatisk omsådd (se *Åkrar* nedan) · kvar: rader av åkrar med ett drag på pekskärmen,
  - jakt och får,
  - indikator för lediga villagers (tryck = hoppa dit),
  - marknad (handel),
  - ✅ stadshus och torn skjuter pilar (se *Sök skydd och Tillbaka till arbete*).
- **Lagfärger** får inte krocka med resursfärgerna. Prototypen använder blå och lila.
- Tempo: ekonomin ca 2–3× snabbare än AoE2, troligen 3 epoker. Sätt måltider (t.ex. epok 2 vid 3:00).

### Testläge (byggt – ägarens önskan)
- För att testa ny mekanik utan att spela igenom en match: ⚙ → Match → Spelläge → **Testläge**. Det är en vanlig match (samma karta, start och dimma) där spelare 0 fuskar. Under minikartan står "🧪 Test · …".
- Vad som fuskas, var för sig i ⚙ → **Testläge** (alla på från start):
  - **Oändliga resurser och befolkning:** 99 999 av allt hela tiden, befolkningstak 200.
  - **Direkt träning och forskning:** det man lägger i kön blir klart direkt (en sak per tick), även epokerna – mörka tiden till imperietiden på några tryck. Stadshusets auto-produktion går i vanlig takt (annars fylls kartan med villagers), men står något eget i kön bakom auto-villagern blir den också klar direkt.
  - **Direkt bygge:** byggnader, murar och portar är färdiga när de placeras. Stäng av för att testa själva byggandet.
  - **Inga byggnadskrav:** epokerna kräver inga byggnader och t.ex. skyttebanan kräver ingen kasern. Epoklåsen finns kvar.
- Simuleringen får fusket som `world.cheats` (från inställningarna varje bildruta) och det gäller bara spelare 0, så den är fortfarande deterministisk.

### Matchen och epokerna (byggt – som i AoE2)
⚙ Match → *Spelläge*: **Match** (standard) eller **Sandlåda** (den gamla starten med armé och träningsdockor, i borgtiden så att allt går att prova, på den gamla testkartan utan dimma och djur). Byter man läge eller trycker 🏁 Ny match börjar en ny match. Med ⚙ Karta → *Ny karta varje match* (standard) får varje match en ny slumpad karta och startplats (se avsnitt 6). Fienden spelas av datorn (se *Motståndar-AI* nedan); med ⚙ Match → *Motståndare: Av*, och i sandlådan, står fiendens bas still som förut.
- **Start som i AoE2:** stadshus, 3 villagers, 1 spejare, 4 egna får bredvid stadshuset, 200 mat · 200 trä · 100 guld · 200 sten, mörka tiden. Kameran börjar över stadshuset. Allt utom det stadshuset och enheterna ser är svart. **Befolkning:** stadshuset +5, hus +5, tak 200 (sandlådan: stadshuset +15). Ägaren bad om 5 per hus som standard – båda är nu inställningar (⚙ Match → *Befolkning per hus / stadshus*), och placeringen av ett hus visar "Hus (+5 👥)". Djur räknas inte. Stadshuset har ingen samlingsplats från start – rallya till fåren själv (markera stadshuset, tryck på ett får).
- **Epokerna** forskas i stadshuset som en sak i kön (stoppar villager-produktionen så länge, som i AoE2). Stadshuset visar bara nästa epok. Kostnader som AoE2, tider ungefär halva AoE2:s (som enheterna) × tränings-tempot:

| Epok | Kostnad | Tid (före tempot) | Krav (två valfria färdiga byggnader, samma sort räknas) |
|---|---|---|---|
| Mörka tiden (I) | – | – | start |
| Feodaltiden (II) | 500 mat | 65 s | 2 av: kasern, kvarn, sågverk, gruvläger (hus och åkrar räknas inte) |
| Borgtiden (III) | 800 mat · 200 guld | 80 s | 2 av: skyttebana, stall, smedja, marknad |
| Imperietiden (IV) | 1000 mat · 800 guld | 95 s | 2 av borgtidens byggnader (kloster, belägringsverkstad, akademi), eller **en borg** (räcker ensam, som i AoE2) |

- **Vad som låses upp:** mörka tiden: hus, kvarn, åker, sågverk, gruvläger, kasern, villager, svärdsman. Feodaltiden: skyttebana och stall (**kräver en färdig kasern**, som i AoE2 – ägarens önskan; knappen visar "🔒 Kasern" och placeringen vägras), smedja, marknad, torn, spjutbärare, bågskytt, kastare, spejare (en spejare finns från start), smedjans uppgraderingar. Borgtiden: pansarryttare, linjeuppgraderingarna i kasern/skyttebana/stall och smedjans andra nivå (se *Borgtiden* nedan). Imperietiden: bland annat smedjans tredje nivå.
- **Låsta knappar** är grå med 🔒 och vad som saknas under namnet ("🔒 Feodaltiden", "🔒 Kvarn", "🔒 1/2 byggn."). Ett tryck visar en rad överst, t.ex. "Skyttebana: kräver feodaltiden".
- **Texter:** "Du har avancerat till feodaltiden!" som stor banderoll (tid i ⚙ Match). Under minikartan: "Mörka tiden · 3:12", och medan nästa epok forskas "Mörka tiden → Feodaltiden 45 % · 3:12" med en stapel. Klar uppgradering: "🛒 Skottkärra klar".
- **Uppgraderingar i nivåer, som i AoE2** (ägarens önskan; gäller smedjan, sågverk, kvarn, gruvläger och stadshuset): bara **nästa nivå** i varje kedja syns. Det man redan har visas inte (ingen grön ✓-knapp längre), och nivå 2 syns först när nivå 1 är klar – t.ex. Fjällbrynja → Ringbrynja. Saknas epoken visas nästa nivå låst ("🔒 Borgtiden"), så man ser vad som kommer. Epokerna visas som förut: bara nästa.
- **Ekonomiuppgraderingar** (kostnader och effekter som AoE2):

| Byggnad | Uppgradering | Epok | Kostnad | Tid | Effekt |
|---|---|---|---|---|---|
| Stadshus | 🧵 Vävstol | mörk | 50 guld | 13 s | villagers +15 hälsa, +1/+2 rustning (också de som redan finns) |
| Stadshus | 🛒 Skottkärra | feodal | 175 mat · 50 trä | 38 s | villagers +10 % fart, +25 % last |
| Stadshus | 🛞 Handkärra | borg (kräver skottkärra) | 300 mat · 200 trä | 28 s | +10 % fart, +50 % last |
| Sågverk | 🪓 Dubbelyxa | feodal | 100 mat · 50 trä | 13 s | +20 % trä |
| Sågverk | 🪚 Bågsåg | borg | 150 mat · 100 trä | 25 s | +20 % trä |
| Kvarn | 🐴 Bogträ | feodal | 75 mat · 75 trä | 10 s | +75 mat per åker (nya och omsådda) |
| Kvarn | 🪝 Tung plog | borg | 125 mat · 125 trä | 20 s | +125 mat per åker |
| Gruvläger | 🪙 Guldbrytning / 🪨 Stenbrytning | feodal | 100 mat · 75 trä | 15 s | +15 % guld / sten |
| Gruvläger | ⛏️ Guldschakt / 🧱 Stenschakt | borg | 175 mat · 75 trä | 38 s | +15 % guld / sten |

- Klostrets, akademins och borgens uppgraderingar: se *Kloster, munkar och reliker*, *Akademin* och *Borgen*.

### Last och knappen Lämna (byggt – ägarens önskan)
- **Lasten syns** när villagers är markerade: en villager visar `🎒7/10🪵` i värderaden, flera visar summan per resurs (`🎒4🍖 7🪵`). Infobladet har raderna *Bär nu* och *Orkar bära*.
- **📥 Lämna** (villagermenyn, med mängden under namnet, **syns bara när någon av de markerade bär resurser** – ägarens önskan –, alltid rakt ovanför Ekonomi vid vänsterkanten – ägarens önskan, längst till höger i raden satt den för långt in på skärmen): de markerade går till närmaste avlämning, lämnar allt och **fortsätter sedan med sin order**. Vid byte av resurs försvinner annars det de bär när de börjar på den nya sorten (som i AoE2).
- Knappen fungerar **före eller efter** den nya insamlingsordern. Den som var ledig blir ledig igen, och den som byggde bygger vidare. En annan ny order (gå, bygg, skydd) eller Stopp avbryter avlämningen, och lasten behålls.
- De som inte bär något, eller saknar avlämning, påverkas inte. Kan döljas i ⚙ Visning.

### Paus (byggt – ägarens önskan)
- **❚❚ bredvid ⚙** stannar matchen, även motståndaren (tangenten P på dator). Tryck igen eller på skylten *Pausat* längst ner för att fortsätta. En ny match startar alltid opausad.
- Kameran, markering och infobladet fungerar under pausen, och **ordrar går att ge** – de utförs när spelet fortsätter. Stridslabbet har egna pausknappar. Kan döljas i ⚙ Match.

### Kloster, munkar och reliker (byggt – som i AoE2)
- **Kloster** ⛪ (borgtiden, 175 trä, som i AoE2 DE, byggs från ekonomimenyn som där): tränar munkar och är borgtidsbyggnaden som räknas för imperietiden. Eget utseende: långhus i sten med tak i lagfärg, absid, klocktorn och runt fönster över porten. Får ett genvägskort bland de militära.
- **Munk** 🧙 (100 guld, 30 hälsa, långsam, slåss inte – som i AoE2). Omvänder fiender och helar egna (se nedan). Brun kåpa, rep i lagfärg, stav; bär reliken framför sig.
- **Reliker** 🏺 ligger på kartan: fem på matchkartan (en mitt på kartan och två speglade par långt från baserna, minst ~20 rutor, så att det är rättvist), tre i sandlådan. De syns när marken är utforskad, med ett pulserande sken, och som guldromber på minikartan. Blockerar inte.
- **Hämta:** markera munken och tryck på reliken (korshåret: sikta på den – kontexten blir "🏺 Hämta"). Bara munkar kan ta reliker, en i taget. Munken bär den själv till närmaste egna kloster (⚙ Ordrar → *Munken bär reliken till klostret själv*, standard på; av = munken står kvar med reliken). Tryck på ett eget kloster med en munk som bär en relik = ställ in den där (kontexten "⛪ Lämna").
- **Guld:** varje relik i ett färdigt kloster ger ägaren **1 guld/s** (⚙ Tempo → *Reliker: guld per sekund*). AoE2 DE ger 0,5 guld/s, men ekonomin här går ungefär dubbelt så fort (insamling, träning), så 1 guld/s ger samma vikt. Klostrets text visar antal reliker och guldet ("🏺 2 (+2 🪙/s)"); relikerna står på rad på klostrets trappa, och klostrets klocktorn får en gyllene vimpel med ett pulserande gyllene sken så länge minst en relik finns där (visas inte när klostret är tomt). En notis när en relik ställs in.
- **Dör munken** tappar den reliken där den står. **Rivs klostret** hamnar relikerna på marken bredvid.
- **Inte ännu:** stjäla reliker ur fiendens kloster (rivs klostret ligger de däremot på marken och går att ta).

**Omvändelse och helande** (byggt – ägarens önskan, som i AoE2 DE, uppslaget i Age of Empires-wikin):
- **Omvända:** markera munkar och tryck på en fiende (korshåret: sikta, kontexten blir *Omvänd*). Räckvidd 9 rutor. Munken ber en bön i taget; de första fyra gör ingenting, sedan har varje bön en chans, och den nionde lyckas alltid. Lyckas det byter enheten sida och färg och stannar. Spejarlinjen kräver 8–10 böner, byggnader 15–25. Flera munkar på samma mål ber var för sig, så det går fortare i snitt.
- **Tron:** efter en lyckad omvändelse är munken utmattad och måste vänta tills tron är tillbaka (guldstapeln över munken). Annan order avbryter bönen men kostar ingen tro.
- **Går inte att omvända:** stadshus, borg, kloster, murar, portar och åkrar. Belägringsvapen och andra byggnader kräver *Benådning*, munkar kräver *Botgöring*. Byggnader och blidor måste munken stå intill. Trycker man på något som är låst säger spelet vilken uppgradering som krävs.
- **Hela:** tryck på en sårad egen enhet, eller låt munken vara: lediga munkar går själva till sårade inom 7 rutor. 2,5 hälsa/s inom 4 rutor, varje munk till på samma enhet ger hälften. Belägringsvapen helas inte.
- **Enheter i skydd läker** också: 0,2 hälsa/s i stadshus och torn, dubbelt i borgen.
- **Tempot:** AoE2:s bön tar 1,25 s och tron 62 s. Här går enheter 2,5–3 gånger så fort, så bönen är 0,6 s (hel omvändelse 3–5,4 s) och tron 31 s, annars hinner allt fram till munken. Allt finns i ⚙ *Munkar*, också *Lediga munkar omvänder själva* (av, som i AoE2).
- **Avvikelse:** en omvänd enhet får den nya ägarens uppgraderingar. I AoE2 behåller den sina gamla.

| Uppgradering | AoE2:s namn | Epok | Kostnad | Tid | Effekt |
|---|---|---|---|---|---|
| 👣 Pilgrimssteg | Fervor | borg | 140 guld | 25 s | munkar +15 % fart |
| ✨ Välsignelse | Sanctity | borg | 175 guld | 30 s | munkar +15 hälsa |
| 🕊️ Benådning | Redemption | borg | 475 guld | 25 s | omvänder belägringsvapen och de flesta byggnader |
| 📿 Botgöring | Atonement | borg | 325 guld | 20 s | omvänder munkar |
| 🌿 Örtagård | Herbal Medicine | borg | 200 guld | 18 s | läkning i skydd ×6 |
| 🙏 Fromhet | Devotion | borg | 100 mat · 200 guld | 20 s | egna enheter tål en bön till |
| ☠️ Martyrskap | Heresy | borg | 1000 guld | 30 s | egna enheter dör i stället för att byta sida |
| 🛐 Orubblig tro | Faith | imperie (kräver Fromhet) | 550 mat · 750 guld | 30 s | fyra böner till |
| 📜 Handskrifter | Illumination | imperie | 120 guld | 33 s | tron tillbaka nästan dubbelt så fort |
| 📖 Boktryck | Block Printing | imperie | 200 guld | 28 s | +3 rutor räckvidd |
| 🔔 Klosterorden | Theocracy | imperie | 200 guld | 38 s | bara en av munkarna som omvände behöver vila |

### Fler stadshus (byggt – som i AoE2 DE)
- **Stadshus** 🏛️ i ekonomimenyn från **borgtiden**: 275 trä + 100 sten (som AoE2 DE), 4×4 rutor, byggtid 50 s (ungefär en tredjedel av AoE2:s 150 s, som de andra byggnaderna). Före borgtiden "🔒 Borgtiden".
- Medan det byggs är det ett vanligt bygge (stadshuset byggs bit för bit, Riv och ✕ fungerar). **När det är klart blir det ett stadshus precis som det från start:** tränar villagers, forskar, auto-produktion, avlämning för allt, skydd för 15, +5 befolkning (⚙ Match), sikt och ett eget TC-kort. Är bygget markerat följer markeringen med till stadshuset. Byggarna börjar samla närmaste resurs (som efter en avlämningsbyggnad). Notis: "🏛️ Nytt stadshus klart".
- Epokerna kan forskas i vilket stadshus som helst, men bara en gång åt gången. Stadshuset räknas inte som borgtidsbyggnad för imperietiden (som i AoE2).
- **Har man inget stadshus kvar** får man bygga ett i vilken epok som helst (som i AoE2 DE).
- Kommer senare: avståndsregel mellan stadshus.

### Byggnader kan rivas och lagas (byggt – behövdes för borgen, akademin och belägringen)
Alla byggnader och stadshus har hälsa och rustning som i AoE2 DE, per epok (`DURABILITY` i `src/sim/defs.ts`), t.ex. hus 550 → 900, kasern 1200 → 2100, stadshus 2400, borg 4800, stenmur 1080 → 1800. Av/på med ⚙ *Rivning och belägring → Byggnader kan förstöras*.
- **Riv:** markera soldater och tryck på fiendens byggnad (korshåret: sikta, *Riv*). Infanteri har lite bonus mot byggnader, pilar gör nästan ingenting, belägringsvapen mycket. När byggnaden är borta fortsätter gruppen på nästa inom 8 rutor.
- **Anfall-gå river också** det som ligger på vägen när inga fiender finns i närheten, och slår hål i en mur som stänger vägen (inställning). Hållningen gäller: *Stå kvar* river bara det som nås utan att flytta sig och går annars vidare.
- **Laga:** markera villagers och tryck på en skadad egen byggnad. 12,5 hälsa/s för den första, hälften så mycket för varje till. En hel lagning kostar hälften av byggnadens pris; stadshuset kostar bara trä (550 från noll).
- **Skadan syns på själva byggnaden** (ägarens önskan):
  - **Hål** i tak och väggar från ungefär 80 % hälsa: pannor och stenar lossnar, och innanför syns ett förkolnat mörker med avbrutna bjälkar. Fler hål öppnar sig och de växer ju mindre hälsa som är kvar (2 på en mur, 4 på ett hus, 8 på borgen). Stenar och damm rasar när ett hål slås upp, sot sprider sig uppåt och bråte ligger vid foten. Hålen ligger alltid på samma ställen på samma byggnad, bara där kameran ser dem, och försvinner när byggnaden lagas.
  - **Rök** ur hålen under 75 % hälsa. **Eld** under 50 %: lågor, gnistor och sken slår ut ur ett hål i taget tills hela byggnaden brinner.
  - I dimman ser byggnaden lika trasig ut som man såg den senast, utan eld.
  - Inställningar under ⚙ *Rivning och belägring*: *Rök och eld*, *Eldens storlek*, *Hål i skadade byggnader*. Brinner det på många ställen i bild ritas varje brand enklare.
  - Tekniskt: `src/render/buildings/wreck.ts` (hålen: lösa bitar tas bort ur nätet, stora ytor klipps i shadern) och `src/render/structureFx.ts` (eld, rök, ras). Rent utseende: simuleringen påverkas inte.
- **Syns också:** hälsostapel på skadade byggnader, dammoln och en pyrande rasruin när de faller. Notiser när något eget anfalls, förstörs eller omvänds.
- **Det som finns inne** släpps ut, köns kostnader betalas tillbaka och klostrets reliker hamnar på marken.
- Faller sista stadshuset fortsätter matchen. **Någon vinstskärm finns inte än.**
- Samtidigt rättat: tryck långt från basen kunde träffa det egna stadshuset, eftersom byggnader bakom kameran räknades med.

### Akademin (byggt – ägarens önskan, AoE2:s universitet)
**Akademi** i ekonomimenyn från borgtiden: 200 trä, 4×4 rutor, 20 s, räknas som borgtidsbyggnad för imperietiden. Tränar inget, bara uppgraderingar. Kostnader och effekter som AoE2 DE, tider halva:

| Uppgradering | AoE2:s namn | Epok | Kostnad | Tid | Effekt |
|---|---|---|---|---|---|
| 🎯 Siktlära | Ballistics | borg | 300 trä · 175 guld | 30 s | skott träffar också mål som rör sig |
| 🧱 Murarskrå → 📐 Byggmästare | Masonry → Architecture | borg → imperie | 150 mat · 175 trä → 300 mat · 200 trä | 25 / 35 s | byggnader +10 % hälsa, +1/+1 rustning, +3 mot belägring per steg |
| Vakttorn → Kastal | Guard Tower → Keep | borg → imperie | 100 mat · 250 trä → 500 mat · 350 trä | 15 / 38 s | tornen får 1500 → 2250 hälsa och mer skada, och byter utseende |
| ♨️ Hett beck | Murder Holes | borg | 200 mat · 100 sten | 18 s | torn och borgar +4 skada per pil mot dem som står intill väggen |
| Befäst mur | Fortified Wall | borg | 200 mat · 100 trä | 25 s | stenmur 3000 hälsa och 12/12 rustning, stenport 4000 |
| 🏗️ Trampkran | Treadmill Crane | borg | 200 trä · 50 sten | 10 s | bygger 20 % fortare |
| ⚗️ Krutlära | Chemistry | imperie | 300 mat · 200 guld | 50 s | +1 skada för allt som skjuter, blidor +10 % och glödande stenar; krävs för kanontorn |
| 🛠️ Krigsingenjörer | Siege Engineers | imperie | 500 mat · 600 trä | 23 s | belägringsvapen +1 räckvidd, +20 % mot byggnader |
| Skottgluggar | Arrowslits | imperie | 250 mat · 250 trä | 13 s | torn +1, vakttorn +2, kastal +3 skada |
| Kanontorn | Bombard Tower | imperie (kräver Krutlära) | 800 mat · 400 trä | 30 s | låser upp kanontornet |

- **Pilar kan missa** mål som rör sig tills Siktlära är klar, som i AoE2 (⚙ *Pilar kan missa mål som rör sig*). Den som står still träffas alltid.
- **Hett beck** är anpassat: i AoE2 tar det bort tornens minsta räckvidd, men här har tornen ingen (ägarens tidigare önskan).
- **Kanontorn:** 125 sten · 100 guld, 27 s, 120 skada på alla runt nedslaget var 6:e sekund, räckvidd 8. Smedjans piluppgraderingar och krutlära gäller också (som i AoE2). Siktar på det utpekade målet först, som de andra tornen.
- **Utelämnat:** glödgade kulor och kölhalning (Heated Shot, Careening med flera), de gäller bara skepp.

### Murar: palissad och stenmur (byggt – ägarens önskan, kostnader som i AoE2 DE)
- **Palissad** 🚧 (mörka tiden): 3 trä per ruta, 2 s byggtid per ruta. Spetsade stockar i rad med en tvärslå. Ikonen (ägarens önskan): ingen emoji passar, så 🚧 ritas i hela gränssnittet som en egen SVG – fem vässade trästörar med två tvärslåar (samma teknik som guldtackan, `src/ui/icons.ts`).
- **Stenmur** (**borgtiden** – ägarens val; i AoE2 kommer den redan i feodaltiden): 5 sten per ruta, 3 s per ruta. Murbitar med tinnar och en pelare (med lagfärg) i ändar, hörn och korsningar.
- Finns i byggmenyn under Militär. Kostnaden visas per ruta ("3🪵/ruta").
- **Villagers hittar alltid en ruta att bygga från om det finns någon** (fel som ägaren hittade: en mur längs skogen ville de inte bygga klart). Förr valde villagern den ruta runt bygget som låg närmast fågelvägen, och gick den inte att nå (en ficka bakom muren mot skogen, klippan eller kartkanten) gav den upp. Nu söker vägen till den närmaste rutan *som går att nå*, i en enda sökning. Går ingen sida att nå räcker villagern fram från ett hörn snett intill (gäller allt som villagers går till: bygge, avlämning, åker, skydd). Kvar som i AoE2: en bit som är helt instängd av träd går inte att bygga. Grunder blockerar fortfarande direkt när de läggs (i AoE2 först när bygget börjar).
- **Läggs ut med två tryck:** första trycket sätter startrutan, andra trycket slutrutan, och raden däremellan läggs ut. I korshårslägena siktar man med korshåret (båda tummarna placerar), i direkt-läget trycker man på kartan (eller drar spöket och trycker 🔨). Mellan trycken visar spöket hela raden: grön ruta = läggs ut, röd = går inte (träd, byggnad, fyndighet) eller pengarna räcker inte. Texten överst visar antal rutor och vad de kostar. ✕ Avbryt backar först startrutan, sedan stängs spöket. Spöket ligger kvar efter placeringen (nästa mur kan börja där den förra slutade – egen mur räknas som giltig start/slut och hoppas över).
- **Raden** dras i en 8-riktad linje (Bresenham) så att murar går att bygga rakt eller diagonalt utan sicksack (ägarens önskan). Enheter kan inte smita genom diagonala hörn (A* klipper aldrig hörn, och knuffning/flykt kontrollerar också hörn). **Läcka åtgärdad (ägaren såg fiender springa igenom där en palissad möter ett hus):** när ingen väg fanns gick jakt, kadaver och vägen till åkern sista biten rakt fram utan att kolla hinder – nu går de aldrig in i en blockerad ruta eller mellan två hörn som möts diagonalt. Närstridare slår inte heller längre igenom en mur eller diagonalt över ett hörn (skyttar skjuter fortfarande över murar, som i AoE2). Högst 40 rutor per utläggning. Rutor där muren inte får stå hoppas över, som i AoE2, och bara så många som spelaren har råd med läggs ut (betalas direkt, full återbetalning om bygget avbryts).
- Villagers bygger bitarna i ordning; alla markerade villagers hjälps åt. Varje bit är en egen byggnad (går att markera, avbryta och riva). Modellen kopplar ihop sig med grannbitarna av egen mur både rakt och diagonalt (diagonala kopplingar ritas bara där de angränsande sidorutorna är fria, så 90°-hörn förblir rena). En påbörjad mur syns som en utstakad remsa av trampad jord med pålar och rep, och växer stock för stock eller skift för skift. När muren dras visar spöket de riktiga murbitarna, med hörn och diagonaler.
- **Portar (byggt – som i AoE2):** 🚪 **Palissadport** (mörka tiden, 30 trä, 10 s) och 🚪 **Stenport** (borgtiden som stenmuren, 30 sten, 23 s) – kostnader som AoE2 DE, byggtid ~⅓. **En port är 4 rutor lång** (som i AoE2, ägarens önskan; förr var den en ruta): de två yttersta är stolpar eller torn, de två mittersta är öppningen. **Ställ den på din mur** så ersätter den de murbitar den hamnar på (som i AoE2; ofärdiga murbitar betalas tillbaka), eller på fri mark. Porten täcker rutan man siktar på, vrids själv längs muren – rakt eller diagonalt – och glider längs den så att den får plats, även in i ett hål på fyra rutor. **🔄 Vrid** väljer riktningen själv (t.ex. en port på fri mark innan muren finns). Texten säger hur många murbitar den ersätter. Portens form finns i `src/sim/gates.ts` (`size` är fortfarande 1, så använd `tilesOf`, `midX` och `midZ` för en byggnads yta och mitt).
  - **Egna enheter går igenom, fiender inte.** Rutnätet har ett värde per port: färdig och olåst = öppen bara för ägarens enheter (varje spelare letar väg i sitt eget rutnät, samma rutor). Djur och fiender går runt. Ett bygge som inte är klart blockerar.
  - **Lås** (som i AoE2): markera porten → 🔒 Lås / 🔓 Öppna. Låst = ingen går igenom, inte ens de egna; en järnbom med hänglås syns över dörrarna. Den som står i porten när den låses flyttas ut, och den som är på väg dit letar en ny väg.
  - **Dörrarna öppnas** när egna enheter är nära (inom ~1,5 rutor) och stängs efteråt. Palissadporten: två grova stolpar, tvärslå med vimpel och plankdörrar. Stenporten: två torn med spetsiga tak i lagfärg (syns även när muren går mot kameran), valv och dörrar med järnband.
  - Murar kopplar ihop sig med portar, och en ny mur kan börja vid en port.
- Murar och portar går att riva och laga (se *Byggnader kan rivas och lagas*). Befäst mur forskas i akademin.

### Fälla träd (byggt – som i AoE2)
Ägarens önskan: ett träd måste fällas innan det går att hugga trä, och fällda träd ska gå att bygga över (det finns ensamma träd utanför skogsbrynen som står i vägen).
- **Två hugg** (⚙ Tempo → *Fälla träd: antal hugg*, 1–6, och *tid per hugg*, standard 0,9 s × insamlingstempot): villagern hugger trädet stående och får inget trä förrän det fallit. Flera villagers på samma träd fäller det fortare.
- **Så ser det ut:** trädet skakar till för varje hugg, välter och slår i marken. Det faller helst åt ett håll där det är fritt, bort från dem som hugger och från andra träd. Stubben står kvar med årsringar och spån omkring. Det liggande trädet minskar i fyra steg efter hur mycket trä som är kvar: hel krona, halv krona, kvistad stam med kapade stockar, sista biten. När träet är slut syns bara stubben. Stubbar under byggnader ritas inte.
- **Fällt träd blockerar inte:** enheter går över det. **Ett fällt strögträd kan byggas över** – då försvinner trädet och träet som låg kvar (åkrar och murar också). Stående träd blockerar som förut.
- **Fällda träd i en skogsdunge kan inte byggas över** (ändrat – ägarens önskan): stammen ligger kvar tills träet är slut, och först då går det att bygga där. Vad som är en dunge räknas när kartan skapas: träd som rör varandra (även diagonalt) bildar en grupp, och en grupp med högst 3 träd räknas som strögträd (⚙ Byggande → *Bygga över fällda träd: högst så stor trädgrupp*, 0–10). På den genererade kartan är grupperna antingen enstaka träd eller dungar på 12+ träd, så gränsen är tydlig. Snäppningen hoppar över sådana rutor.
- Villagers väljer helst ett redan fällt träd när de letar nästa (poängtillägg 2 för stående träd), så de hugger färdigt innan de fäller nytt.
- Uppmätt: 3 villagers i 3 minuter ger 310 trä mot 330 utan fällning (fällningen kostar ca 6 %).

### Krigsdimma och utforskning (byggt – som i AoE2)
- **Tre lägen per ruta:** *outforskad* = svart, *utforskad* = mörk och nästan grå (terräng, träd, fyndigheter och byggnader syns som man såg dem), *synlig* = full färg. Kanterna tonas mjukt. Synligt är det någon egen enhet (också egna får), byggnad eller stadshus ser just nu; räknas om 5 gånger per sekund.
- Fiender, vilda får och pilar syns bara där man ser. De går inte att trycka på eller anfalla i dimman (en tryckning där blir en vanlig gå-order).
- **I dimman syns bara det man senast såg** (ägarens önskan, som i AoE2). Det gäller **allt**, både i 3D och på minikartan, och uppdateras först när en egen enhet eller byggnad ser platsen igen:
  - **Fyndigheter** (träd, guld, sten, bär): så mycket som fanns kvar då.
  - **Fiendens byggnader, åkrar och stadshus:** det som byggs i dimman syns inte alls. Ett bygge man såg står kvar halvfärdigt, en riven byggnad står kvar tills man ser platsen, och ny epok, uppgraderat utseende, hälsa, öppen port och reliker i kloster visas som de var. Det räcker att en ruta av byggnaden syns.
  - **Vildsvin, hjortar och deras kadaver:** ligger kvar där de senast sågs, med maten de hade då. Har de gått därifrån eller ätits upp märks det först när man är där.
  - **Reliker på marken:** ligger kvar där man hittade dem.
  - **Tryck avslöjar inget.** Man kan skicka enheter på det man minns: de går dit och ser efter (villagers slutar eller tar nästa i närheten, soldater anfall-går). Byggspöket blir inte rött av en okänd byggnad. Försöker man bygga där går villagers dit och en rad säger "Något är i vägen där i dimman". Det man minns är i vägen tills man har sett att det är borta.
  - Jägare följer fortfarande ett djur som springer ur sikte så länge det är inom 10 rutor.
  - **Datorn har samma regler** för fiendens byggnader och reliker.
  - Tekniskt: `src/sim/memory.ts` (`world.memory[spelare]`) för byggnader, djur och reliker, `seenNodeAmount`/`seenNodeFelled` för fyndigheter. Minnet skrivs över varje gång synen räknas om. **Allt som ritas eller går att trycka på ska läsas ur minnet, aldrig direkt ur `world.buildings`**, annars läcker det genom dimman.
- **Byggnader kan bara placeras på utforskad mark** (spökbyggnaden blir röd: "outforskad mark – spana dit först"). Snäppningen letar bara bland utforskade platser.
- **🧭 Autospaning** (som AoE2 DE:s auto-scout): markera en spejare → knappen **🧭 Autospana** först i åtgärdsfältet (lyser när den är på). Spejaren går då själv till närmaste outforskade mark som går att nå, med en dragning mot hemmet (poäng = avstånd från spejaren + 0,5 × avstånd från stadshuset), så att den först spanar runt basen och sedan i allt större ringar. Nytt mål väljs när den står still eller när målet blivit utforskat på vägen (var 10:e tick, mål på var 3:e ruta). Den slåss om hållningen säger det och fortsätter sedan. **En egen order stänger av den**; tryck 🧭 igen för att slå av. När allt som går att nå är utforskat stannar den och autospaningen slås av. ⚙ Stadshus → **Autospana med första spejaren** (av som standard) startar matchen med spejaren på autospaning. Test: efter 5 minuter är 68–81 % av kartan utforskad (2 % utan), och 99 % efter 25 minuter.
- ⚙ Match → **Avslöja karta** som AoE2:s lobbyval: *Normal* (standard), *Utforskad* (hela kartan syns men dimma där ingen ser), *Allt synligt*.
- Tekniskt: simuleringen har ett rutnät per spelare (utforskat/synligt). Renderingen lägger det i en textur som alla belysta material läser i sin shader (en patch via `onBeforeCompile`, också för träden som ritas med instancing). Markeringsringar, staplar, spökbyggnad och pingar påverkas inte.

### Får, jakt och vildsvin (byggt – som i AoE2)
| Djur | Hälsa | Mat | Beteende |
|---|---|---|---|
| 🐑 Får | 7 | 100 | Långsamt. Ingen äger det förrän en spelares enhet kommer inom 4 rutor – då blir det spelarens (halsband i lagfärg, "🐑 Får hittat!"). Ett ägt får byter ägare om en annan spelares enhet kommer nära och ägaren inte har någon enhet eller byggnad inom 4 rutor. Egna får går att markera (box tar dem bara om inget annat är i boxen) och flytta hem till stadshuset; fältet visar Följ, Stopp, Avmarkera. De ger syn. |
| 🦌 Hjort | 5 | 140 | Springer bort från enheter inom 2,6 rutor (inställning) och springer en bit när den träffas. **Spejaren kan driva hjorten**: rid upp bakom den så springer den åt andra hållet, ända till stadshuset (testat: från 16–21 rutor till 2–3 rutor). |
| 🐗 Vildsvin | 75 | 340 | Står still tills det anfalls. Då anfaller det den som träffade (7 skada var 2:a s) och följer efter högst 30 rutor. **Locka hem**: en villager skjuter på det och springer till stadshuset där fler villagers tar det. Vävstol (40 hälsa) hjälper. |

- **Jakt:** villager markerad + tryck på ett djur (också ett eget får) = 🔪 **Slakta** (får, i närstrid) eller 🏹/🐗 **Jaga** (hjort, vildsvin, med kastspjut på 2,5 rutors håll; 3 skada var 1,5 s). Kadaver = 🍖 **Samla mat**. Soldater markerade + tryck på ett levande vilt djur = anfall (soldater slaktar inte egna får).
- **Kadaver:** dött djur ligger kvar på sidan med all sin mat och **ruttnar 0,2 mat/s** (inställning ⚙ Djur och jakt). Villagers samlar 0,85 mat/s från får, 1 från hjort och vildsvin (× insamlingstempot), bär det till närmaste stadshus eller kvarn och går tillbaka. När kadavret är slut tar villagern nästa i närheten: först ett kadaver som redan ger mat (så att man inte slaktar alla får på en gång och låter dem ruttna), sedan ett eget får, sedan en hjort om det var hjort. Vildsvin tas aldrig av sig själv.
- **Smart samlingsplats 🍖** tar kadaver och egna får inom 9 rutor från stadshuset före åkrar och bär.

### Åkrar (byggt – som i AoE2)
Bärbuskarna tar slut, så åkrar är den hållbara maten.
- **Åker** 🌱 (Ekonomi): 3×3 rutor, **60 trä**, **kräver en färdig kvarn** (som i AoE2; grå i menyn och "Åker: kräver kvarn först" annars). Byggtid 6 s × byggtakten (15 s med standardtempot).
- **Går att gå över** – blockerar inte rutnätet (andra byggnader kan inte placeras på den). Med enheter markerade gäller ett tryck på åkern enheterna (villagers odlar, soldater går dit); med inget markerat markeras åkern (mat kvar, odlas/ledig, Riv).
- **175 mat**, **en bonde per åker**. Bonden går sakta runt mellan åkerns hörn och skördar 0,7 mat/s × insamlingstakten (ungefär som bärplockning), bär 10 till närmaste kvarn/stadshus och kommer tillbaka. Den som bygger åkern börjar odla den. Flera villagers på en åker: den närmaste tar den, resten tar lediga åkrar i närheten.
- **Omsådd** (som i AoE2 DE, inställning *Så om åkrar automatiskt*, standard på): när maten är slut kostar det 60 trä, åkern blir en grund igen och bonden bygger upp den och fortsätter. Räcker inte träet (eller omsådd är av) försvinner åkern och bonden tar en ledig åker i närheten eller blir ledig. Text stiger upp i båda fallen.
- **Åkrar i rad med flera villagers** (ägarens önskan, ⚙ Byggande → *Åkrar i rad: en villager stannar per åker*, standard på): markera t.ex. 4 villagers och placera 4 åkrar (spökbyggnaden ligger kvar). Alla bygger den första tillsammans; när den är klar stannar en och odlar den och resten går vidare till nästa åker i kön, och så vidare. Fler villagers än åkrar: de som blir över står lediga när alla åkrar är byggda (syns i 💤). Färre villagers än åkrar: den sista som bygger ensam går vidare genom kön och odlar den sista åkern; en åker i mitten kan då bli utan bonde. Av: alla bygger alla åkrar och bara den sista får en bonde (som förut).
- **Smart samlingsplats 🍖** väljer en ledig åker före bärbuskar.
- Modell: plöjd jord med fåror, sex rader vete som vajar och sjunker när åkern skördas, gärdsgård på två sidor, en vimpel i lagfärg på hörnstolpen och en korg med skördad säd. Åkern böjs efter marken. Under bygget ljus oplöjd jord. (En fågelskrämma i lagfärg provades men såg ut som en villager.)
- **Åkern följer marken** (ägaren hittade felet: i en sluttning lades åkern platt på den högsta punkten, som en platå eller balkong, och bonden hamnade under den). Nu böjs jorden, fårorna och slanorna efter markens trianglar (jorden är ett rutnät med halva rutor och en kjol i kanten), och varje strå står rakt på marken under sig. Vetet sjunker ner i jorden när åkern skördas i stället för att skalas. Spökåkern vid placering följer också marken.

### Tempo (inställningar under ⚙ Tempo)
Ägaren tyckte att allt gick för fort: insamling, gång, död och bygge. Alla fem är nu egna multiplikatorer på värdena i defs (simuleringen läser dem från `world.tuning`; samma värden ger samma förlopp):

| Inställning | Standard | Effekt (uppmätt) |
|---|---|---|
| Gånghastighet | 0,6× | svärdsman 2,4 → 1,44 rutor/s |
| Insamlingstakt | 0,55× | trä per villager 0,52 → 0,28/s (gången inräknad) |
| Skada i strid | 0,5× | svärdsman mot spjutbärare 9,7 → 19 s, spjutbärare mot spejare 3,4 → 8 s; kontringarna oförändrade |
| Byggtakt | 0,4× | hus 8 → 20 s (en villager; flera: se *Flera byggare*) |
| Tränings- och forskningstakt | 0,75× | villager 12 → 16 s |

Målet om 10–15 minuters matcher får stämmas av när epokerna finns.

### Appikonen (byggt – ägarens önskan)

- **Riddaren till häst med lyft svärd framför borgen i solnedgång** (ägaren tyckte att den gamla, en platt ritad stuga, var för enkel). Bilden är renderad ur **spelets egna modeller** (pansarryttaren och imperietidens borg), med blankare stål och solnedgångsljus. Riddaren är stor och borgen en dämpad lila siluett, så att motivet går att läsa även i 60 punkter på hemskärmen.
- Motivet ligger i `tools/icon/scene.ts` och bilderna (180, 192, 512) görs om med `node tools/icon/render.mjs`. Ändras modellerna mycket: kör om skriptet. **Byt filnamn när motivet ändras** (`index.html` och `manifest.webmanifest`), annars kan telefonen visa den gamla bilden ur sitt minne.
- Alla provbilder finns i `tools/icon/utkast/` (används inte i spelet).

### Ljud (byggt – ägarens önskan)
Allt som händer i spelet hörs: 111 ljud i 305 varianter. Nästan alla räknas fram i kod när spelet startar, precis som modellerna. **Fåret är inspelat** (ägaren tyckte att det framräknade bräket lät konstgjort): fem riktiga bräk, ca 80 kB, också i slaktljudet. Musik och röster som svarar med ord ingår inte.

- **Så låter vad:**
  - *Arbete:* yxa i stående och fällt träd, hacka i guld och sten, hammare på byggen, hacka på åkern, bär, slakt. Hugget hörs när verktyget träffar i bilden. Trädet knakar, faller och slår i marken samtidigt som i animationen. Lämnat trä, mat, guld och sten låter olika.
  - *Strid:* vapnet viner när slaget börjar och träffar när skadan landar. Ljudet beror på vem som slår och vem som träffas (svärd mot rustning, tyg, trä, spjut). Båge, armborst, kastspjut, ballista och katapult har egna skott och nedslag. Skott från samma byggnad på samma gång blir ett pilregn.
  - *Fallna:* soldat, villager, ryttare, belägringsvapen, får, hjort och vildsvin.
  - *Förflyttning:* steg, steg i rustning, hovar och knarrande hjul, i takt med benen.
  - *Markering och ordrar:* varje sorts enhet och byggnad svarar med sitt eget ljud (stall = gnägg, smedja = städ, sågverk = såg, kloster = kör). Order, anfallsorder, samlingsplats, kö, avbryt och "går inte" låter olika. Ett tryck ger ett ljud: det viktigaste vinner (`src/audio/cues.ts`).
  - *Varningar:* horn när man blir anfallen, fanfar vid ny epok, klar uppgradering, nytt stadshus, reliker, åker som tagit slut, fienden når en ny epok.
  - *Omgivning:* fåglar i träden, gök, vind och löv, får och vildsvin. Fåglarna tystnar när det slåss i närheten.
- **Arbetet låter mjukt** (ägarens önskan: bygge och skörd var för högt och för hårt, mest bygget). Hammaren är en träklubba mot en bjälke, utan stål och spik. Yxa, hacka, trädfall, lämnat byte, "placera byggnad" och "bygget är klart" har rundade anslag och nästan inget vasst över cirka 2,5 kHz. De ligger ungefär 4–8 dB svagare än förut, alltså klart under striden. **Nya arbetsljud byggs med `softWood` och `mellow`** (`src/audio/sounds/parts.ts`), inte med `wood` och `metal` rakt av.
- **Många som arbetar** låter som ett arbetslag, inte tio gånger starkare än en: varje slag dämpas ju fler slag som nyss hörts (⚙ Ljud → *Många arbetar: dämpa varje slag*, standard 30 %).
- **Bara det man ser hörs.** Fiender i krigsdimman är tysta. Ljud utanför bild tonar bort (⚙ Ljud → *Hörs utanför skärmen*, standard 6 rutor, 0 = bara i bild som i AoE2). Vänster och höger i bilden hörs åt rätt håll, och utzoomat låter allt lite svagare. Varningar hörs alltid.
- **Inställningar** (⚙ Ljud): av/på, volym, och egen volym för strid, arbete, steg, knappar, varningar och omgivning. **Provlyssna** spelar varje ljud för sig med namn, så att det går att säga vilket som ska ändras.
- **iPhone:** ljudet börjar vid första trycket (telefonens regel) och kommer tillbaka efter samtal eller appbyte. Ljudlösa läget på telefonen gäller, och spelarens egen musik fortsätter.
- **Paus** tystar världen men inte knapparna.
- **Teknik** (`src/audio/`): `dsp.ts` (byggstenar för syntes), `sounds/` (recepten – nytt ljud = en rad där), `worker.ts` (räknar fram ljuden vid sidan av spelet), `engine.ts` (uppspelning, högst 28 röster, viktiga ljud tar plats från oviktiga), `director.ts` (läser av världen varje bildruta). Simuleringen vet inget om ljud och är oförändrad. Uppmätt på datorn: cirka 25 MB minne, 0,5 ms per bildruta i en strid med 190 enheter, alla ljud klara inom 10 s från start (de vanligaste efter 4 s). Inte uppmätt på iPhone.
- **Inspelade ljud** ligger i `src/audio/clips/` med källa och licens per fil i `README.md` där (bara CC0: fritt, utan krav på namn). `src/audio/clips.ts` läser dem i workern, sedan går de genom samma recept, volym och provlyssning som de andra. Går en fil inte att hämta är just det lätet tyst.
- De framräknade ljuden är kontrollerade med mätningar och en automatisk ljudigenkännare, inte med öron. **Fårets gamla bräk fick höga poäng av igenkännaren men lät ändå fel**, så poängen säger bara vad ljudet liknar, inte om det låter äkta. Ägarens omdöme gäller: låter något konstgjort byts det mot en fri inspelning på samma sätt.

### Ikoner
- **Genomgång av alla ikoner** (ägarens önskan): varje ikon ska föreställa det den står för, och två olika saker ska inte ha samma ikon (en uppgradering delar ikon med enheten den ger). Passar en vanlig emoji behålls den, annars ritas en egen SVG. Tecknen finns i `src/sim/icons.ts` (`ICON`), bilderna i `src/ui/icons.ts`. **Ny enhet, byggnad eller uppgradering: rita en ikon där om ingen emoji passar.**
  - Villager (ägarens önskan, förut emojin 🧑‍🌾): bonden med halmhatt på kartan – blått hattband, ljusblå krage, blå tunika och yxa över axeln. Samma ikon på knappen för lediga, i resursraden, i kön och i infobladet.
  - Enheter: spjut, korsade pikar, armborst, kastspjut med sköld (elit: två), tunnhjälm (pansarryttare), munk i kåpa, katapult, ballista, halmdocka. Spejare 🐎, lätt ryttare 🏇.
  - Byggnader: väderkvarn, yxa i huggkubbe (sågverk), gruvvagn, marknadsstånd, hall med korsade svärd (kasern), måltavla (skyttebana), hästsko (stall), städ (smedja), hjul och hammare (belägringsverkstad), stentorn, stenmur, stenport, palissadport. Åker 🌾.
  - Uppgraderingar: epoker som sköld med II/III/IV, skottkärra, handkärra, plog, hacka eller gruvschakt med guld/sten, fyra olika rustningar, två hästpansar, pansarpil.
  - Relik = relikskrin i guld. Hållningen Stå kvar = ⚓.
  - Låsta byggnader i menyn har ljusare ikon, så att den syns mot den mörka knappen.
- Stadshuset har ikonen 🏛️. Borgen har 🏰.
- **Guld = guldtacka** (ägarens önskan: 🪙 ser ut som ett silvermynt på iPhone). Koden skriver fortfarande 🪙 överallt; `src/ui/icons.ts` byter varje 🪙 i gränssnittet mot en egen ritad guldtacka (SVG) och behåller tecknet dolt, så att texterna är oförändrade. Gäller resursraden, kostnader, flytande +10, marknaden och uppgraderingsknappar.

### Åtgärdsfältet som rutnät (standard)
Ägaren ville ha kommandona i ett rutnät längre ner på skärmen, och byggmenyn som i AoE2.
- **Rutnät** (5 kolumner × 56 px, inställningar *Rutnät: kolumner / rutstorlek*), nedersta raden fylls först så att det håller sig lågt; fler knappar staplas uppåt.
- **Fasta platser längst ner till höger:** ↩️ Stäng / ↩️ Tillbaka, och på byggsidorna växlingsknappen.
- **Ekonomi / Militär** byter rutnätets innehåll till byggnaderna (kostnad under namnet, grå om det inte går). Som i AoE2 DE: Ekonomi = hus, kvarn, åker, sågverk, gruvläger, smedja, marknad, kloster, stadshus; Militär = kasern, skyttebana, stall, torn, palissad, palissadport, stenmur, stenport (ägarens önskan). Knappen **🛡️ Militär ⇄ 🏠 Ekonomi** växlar mellan sidorna, ↩️ Tillbaka går till villagerns knappar. Val av byggnad → placering (✕ Avbryt), sedan tillbaka till grundknapparna.
- **Hållning** fungerar likadant: en sida med valen + Tillbaka.
- **Placering: nere till vänster i alla styrsystem** (ändrat: ägaren ville ha bygg- och produktionsvalen vid nedre vänstra kanten i stället för i mitten – all produktion på ett ställe, oavsett om det är en villager, stadshuset eller en annan byggnad som är markerad). I korshårsläget ligger knapparna ovanpå box-ytans nedre del; boxen dras och tryck görs ovanför dem. Den gamla platsen i mitten mellan box-ytan och joysticken finns kvar som val (⚙ Visning → *Åtgärdsfältets plats*).
- Ingen ⊘ Avmarkera i fältet: ett tryck med vänster tumme avmarkerar (knappen kommer tillbaka om det stängs av i ⚙ Markering).
- Kön ligger ovanför rutnätet. Den gamla raden med menyer ovanför finns kvar som val (*Åtgärdsfält*).

### Information: värden, uppgraderingar och bonusskada (byggt – ägarens önskan)
Ägaren tyckte att spelet var för informationsfattigt: det gick inte att se vad en uppgradering gör, vilka uppgraderingar fienden har eller vad de egna enheterna har för grundvärde och tillägg.
- **Värderaden** under markeringstexten: ❤️ hälsa, ⚔️ skada, 🛡️ rustning (närstrid/pilar), 🎯 räckvidd som **grundvärde+uppgradering** (`6+1`, som i AoE2, tillägget i grönt) och ⬆ antal klara uppgraderingar (`2/5`). Flera sorter markerade: tryck på sortens ikon för att byta. Byggnader som skjuter visar pilarnas värden.
- **Fiender:** ett tryck på en fiende, ett djur eller en fiendebyggnad med **inga egna enheter markerade** granskar den (röd ring, egen rad i lila). Med enheter markerade är trycket fortfarande **anfall**, och målet får sin rad samtidigt. I korshårslägena räcker det att sikta. Bara det spelaren faktiskt ser visas; går fienden in i dimman försvinner raden. Tryck på tom mark, en ny markering eller en annan order släpper den.
- **Infobladet** (tryck på raden): alla värden med summa, *Bonusskada* (vad den är bra mot), *Se upp för* (vem som har bonus mot den), uppgraderingarna ✓/○ med effekt, och med en fiende granskad *En mot en*: skada per träff, antal träffar och tid åt båda hållen. För en byggnad: vad den tränar och exakt vad varje uppgradering ändrar för varje enhet (`Svärdsman 6 → 7`). Bladet står till vänster om minikartan så att åtgärdsfältet går att använda, och spelet fortsätter under tiden.
- **Knapparna:** grön lapp med effekten (`+1⚔️`), och **håll på en knapp** (0,4 s) = infobladet för uppgraderingen, enheten eller byggnaden i stället för köp.
- Allt räknas ut ur simuleringens tabeller (`src/sim/unitInfo.ts`, `hitDamage` i `defs.ts` delas med striden), inga handskrivna siffror. Skadan visas före stridstempot; *En mot en* räknar med det.
- Inställningar under ⚙ Information.

### Knappstorlek
Ägaren tyckte att soldaternas knappar (hållning, följ …) täckte för mycket av skärmen. **Små knappar** (standard, ⚙ Visning): ikonen liten (12 px) bredvid namnet i ett smalt "piller" (30 px högt), raderna ovanför (hållning, samlingsplats) likadant och tätt packade. Kön är också mindre (TC-kortet har sin egen storlek, se Stadshuset). I den gamla rad-layouten i korshårsläget sitter fältet högt, så raderna och kön öppnas *under* fältet i stället för över (de krockade med TC-kortet och resursraden). Nästa steg om det fortfarande är för mycket: dölj ikonerna helt eller flytta fältet.

### Stadshuset: auto-produktion, smart samlingsplats och TC-kort (byggt – M2b del 2)
Idén från början: ekonomin ska kunna skötas med få tryck medan tummarna är upptagna med armén.
- **🔁 Auto-produktion** per stadshus (av/på i stadshusets fält, grön när den är på). Stadshuset köar en villager i taget när kön är tom, det finns plats i befolkningen och maten räcker – bara en åt gången så att resurser aldrig låses i kön. Manuellt köade saker går först. Inställning *Auto-produktion från start* (standard på).
- **Samlingsplats som en Gå-order (ändrat, ägarens önskan):** med en produktionsbyggnad eller stadshuset markerat sätts samlingsplatsen precis som man ger en Gå-order – tryck på kartan (direkt-läget), eller tryck på joystickytan / box-ytan i korshårsläget. På en fyndighet börjar nya villagers samla, på ett **får/djur/kadaver** slaktar eller jagar de det (som att rallya till fåren i AoE2; är det slut tar de nästa i närheten), på en ledig **åker** odlar de. Egna enheter och byggnader under korshåret markeras fortfarande. Däremot markerar tummen inte det som råkar ligga under den när en byggnad är markerad (korshårsläget): förut stal stadshuset eller ett får under höger tumme trycket, så att samlingsplatsen inte sattes.
- ~~📍 Smart samlingsplats~~ – **borttagen ur spelet** (ägaren ville sätta samlingsplatsen själv). Stadshuset börjar utan samlingsplats, så nya villagers står vid stadshuset tills man rallyar dem (som i AoE2). Beskrivningen nedan gäller den gamla funktionen, som finns kvar i simuleringen men inte går att välja: knappen öppnar en rad: 🍖 Mat · 🪵 Trä · 🪙 Guld · 🪨 Sten · ✕ Ingen. Nya villagers går till den bästa fyndigheten av sorten (samma poäng som insamlingen: nära avlämning, kort väg, ingen trängsel) inom **14 rutor** från stadshuset, och hoppar över fyndigheter med en **synlig fiendesoldat inom 6 rutor** ("säker radie"). Hittas inget står villagern kvar vid stadshuset och texten "Inget säkert 🪵 nära" stiger upp. Knappen visar valet (ikon + namn).
- **Manuell samlingsplats skriver över:** stadshuset markerat + tryck på marken/en fyndighet = manuell punkt (🚩). Väljer man en resurs i raden försvinner den manuella punkten; ✕ Ingen tar bort båda.
- **TC-kort** vid vänsterkanten, **ett kort för alla stadshus** (ändrat, ägarens önskan – förut ett kort per stadshus): stadshusets ikon med 🔁 i hörnet när auto är på, resursikonen (eller 🚩, 🔀 om stadshusen har olika samlingsplatser) nere till höger, siffra = antal i kö när det är fler än en, ×3 = antal stadshus. **Tryck = alla stadshus** (villagers tränas i alla, auto och samlingsplats gäller alla), **tryck igen = ett stadshus i taget** (kortet visar 1/3, 2/3 … och just det stadshusets samlingsplats och kö, för att sätta olika samlingsplatser), efter det sista alla igen – samma som genvägskorten. Enheter som var markerade avmarkeras. Samma gäller tryck direkt på en byggnad: står en egen enhet vid byggnaden måste trycket landa inom 12 px från enheten för att markera den, annars markeras byggnaden (villagers vid stadshuset stal förut trycket, så att de sedan gick till samlingsplatsen) (ändrat: ägaren ville inte att enheterna skulle ligga kvar markerade när en byggnad markeras – samma som tryck på en byggnad på kartan). **Dubbeltryck** flyttar kameran till stadshuset som visas (första trycket har redan gått vidare, så upprepade dubbeltryck går mellan stadshusen). Blinkande 👥 = auto står still för att befolkningen är full, 🍖 = maten räcker inte.
- **Större TC-kort** (ägaren: för litet att träffa): 88 px som standard (först 62; ⚙ Stadshus → *TC-kortets storlek*, 44–130). Kortet reagerar när tummen landar i stället för när den lyfts, så att tryck inte tappas när tummen glider.
- **💤 Lediga villagers** (som AoE2:s knapp), en liten knapp bredvid TC-kortet, överst. Röd siffra = antal villagers som står still; blek när ingen gör det. **Tryck** = nästa lediga villager och kameran dit (cyklar). **Håll** 0,25 s = alla lediga markeras (halverat från 0,5 s på ägarens önskan; tiden är en inställning). Av/på i ⚙ Stadshus.
- **Färgkodning** (rally-linje + kortets ram): trä grön · sten grå · guld gul · mat pastellröd · manuell punkt isblå. Ramen är **segmenterad** (12 delar) och delarna tänds när villagern tränas. Färgen är aldrig enda kännetecknet: kortet har resursikonen, linjen har en ikonbricka över fyndigheten, och manuell punkt är **streckad** med flagga. När auto är av dämpas linje och ram (inställning, standard 0,35×).
- **Rally-linjer** ritas som ett band på marken från byggnadens kant. Stadshusens syns alltid, andra byggnaders när de är markerade (inställning *Rally-linjer*).

### Produktion, enheter, smedja och marknad (byggt – M2b del 1)
- **Producera:** tryck på en egen byggnad eller på **stadshuset** → åtgärdsfältet visar vad den tränar/forskar med kostnad under namnet (gråat om det inte går att betala, siffra i hörnet = antal i kö). Betalas när det läggs i kön, som i AoE2. **Kön** syns som en rad ovanför fältet med en förloppsstapel; tryck på en sak i kön = ta bort den (pengarna tillbaka). Högst 10 i kö. Rivs byggnaden betalas kön tillbaka.
- **Samlingsplats:** med byggnaden markerad, tryck på marken = samlingsplats (vit flagga). Tryck på en fyndighet = nya villagers börjar samla där (bästa fyndigheten nära, se insamlingen). Utan samlingsplats kommer enheten ut på framsidan.
- **Befolkning:** 👥 använd/tak i resursraden (rött när fullt), och bredvid **antalet villagers** (villagerikonen, också de i skydd; går att stänga av under ⚙ Visning). Stadshuset +5 (sandlådan +15), hus +5, tak 200. Vid fullt väntar enheten i kön (texten säger "bygg hus"); forskning fortsätter.
- **Vad som tränas var:** stadshuset villager · kasern svärdsman, spjutbärare · skyttebana bågskytt, kastare · stall spejare, pansarryttare · belägringsverkstad katapult, ballista (borgtiden). Matchen startar med 3 villagers och 1 spejare, sandlådan med 5 villagers, 6 svärdsmän och 1 spejare.
- **Strid:** skada = max(1, skada − rustning) + klassbonus, × höjdbonus. Närstrid räknas mot närstridsrustning, pilar mot pilrustning. Bågskyttar skjuter pilar som flyger i en båge och träffar när de når fram (missar inte än). Stå kvar/defensiv-skyttar skjuter på allt inom räckvidd.
- **Närstrid mot enheter som rör sig** (ägarens önskan): närstridsenheter kunde inte träffa en fiende som gick, eftersom de stannade precis vid räckviddens kant och målet hann ur räckhåll innan slaget. Nu:
  - **Slaget fullföljs:** när en närstridsenhet når målet börjar slaget (utfallet syns), och skadan landar när slaget är klart, 0,2 s senare (⚙ Tempo → *Närstrid: slagets längd*), **även om målet hunnit ur räckhåll**. Dör anfallaren innan slaget landar blir det ingen skada. Slag som landar samma ögonblick träffar båda (två som slår varandra kan falla samtidigt). **Undantag:** hinner målet in i en byggnad (eller murbräcka) blir det ingen skada.
  - **Står stilla under slaget** (ägarens önskan): alla närstridare, också ryttare, villagers och vildsvin, står still från att slaget börjar tills animationen är klar, 0,65 s (⚙ Tempo → *Närstrid: står stilla under slaget*). Då hinner skyttar gå undan (kajta) mellan slagen. En ny order från spelaren bryter så fort skadan har landat. I ett test med en bågskytt som springer rakt bort i 16 s får svärdsmannen in 2 slag i stället för 4, spjutbäraren 3 i stället för 6 och pansarryttaren 8 i stället för 9.
  - **Rakt mot målet på nära håll:** inom 3 rutor och med fri väg går närstridsenheten rakt mot där målet står nu, ända fram till kontakt (förut gick den till där målet stod och stannade vid räckviddens kant).
  - **Följer målet mellan slagen** (⚙ Tempo → *Närstrid: följ målet mellan slagen*, standard på) när animationen är klar, i stället för att stå still tills den laddat om.
  - Resultat i ett test innan närstridare stod stilla under slaget (8 s, grupper som jagar fiender som springer): 6 svärdsmän mot 6 svärdsmän 2 → 6 träffar, 6 spjutbärare mot 6 bågskyttar 3 → 5. Jämnsnabba enheter kommer fortfarande inte ikapp ett mål som springer rakt bort (som i AoE2). Vanlig strid på stället är oförändrad.

| Enhet (egna namn) | Klass | Liv | Skada | Räckvidd | Rustning (närstrid/pil) | Fart | Kostnad | Tid | Epok |
|---|---|---|---|---|---|---|---|---|---|
| Villager | – | 25 | 3 | – | 0/0 | 2,3 | 50 mat | 12 s | mörk |
| Svärdsman | fotfolk | 50 | 6 | närstrid | 0/1 | 2,4 | 50 mat · 20 guld | 14 s | mörk |
| Spjutbärare | fotfolk | 45 | 3, **+14 mot ryttare** | 0,45 | 0/0 | 2,5 | 35 mat · 25 trä | 12 s | feodal |
| Bågskytt | skytt | 30 | 4 (pil) | 4 | 0/0 | 2,3 | 25 trä · 45 guld | 15 s | feodal |
| Kastare (mot-skytt) | skytt | 30 | 2 (spjut), **+3 mot skyttar** | 4 | 0/**3** | 2,4 | 25 mat · 35 trä (inget guld) | 14 s | feodal |
| Spejare | ryttare | 45 | 3 | närstrid | 0/2 | 3,8 (ser 8) | 80 mat | 15 s | feodal (en från start) |
| Pansarryttare (tung ryttare) | ryttare | 100 | 10 | närstrid | 2/2 | 3,3 | 60 mat · 75 guld | 24 s | borg |
| Murbräcka (AoE2:s battering ram) | belägring | 175 | 2, **+150 mot byggnader**, +40 mot belägring | närstrid | **−3**/180 | 1,8 (+0,1 per fotsoldat) | 160 trä · 75 guld | 18 s | borg |
| Katapult (AoE2:s mangonel) | belägring | 50 | 40 (närstrid) på ett område | 7, **minst 3** | 0/6 | 1,8 | 160 trä · 135 guld | 23 s | borg |
| Ballista (AoE2:s scorpion) | belägring | 40 | 11 (pil) på alla i banan | 7, **minst 2** | 0/7 | 1,9 | 75 trä · 75 guld | 15 s | borg |

Uppmätt (1 mot 1): spjutbärare slår spejare på ca 3 s · spejare slår bågskytt · svärdsman slår spjutbärare · svärdsman som når fram slår bågskytt. Kastare: 5 mot 5 bågskyttar vinner utan förluster (bågskyttens pil gör bara 1 i skada mot kastaren), men förlorar mot svärdsmän och spejare – billig mot-skytt utan guld, som i AoE2.
Pansarryttare: slår en svärdsman, en spjutbärare (på ca 8 s), två spejare och 3 mot 5 bågskyttar utan förluster – men två spjutbärare (halva kostnaden) slår den utan förluster.
- **Obalans att lösa:** bågskyttar förlorar mot svärdsmän även 5 mot 5, eftersom de inte backar undan ("kitar"). Förslag: skyttar backar automatiskt från närstridare inom ~1,5 rutor, eller bonus mot fotfolk.

- **Linjer som kommer med epokerna** (egna namn; borgtidens steg och kasernens steg i imperietiden är byggda, se *Borgtiden* och *Kasernen* nedan, övriga steg i sista epoken kommer senare):
  - Tunga ryttarlinjen: Pansarryttare (borg) → Kyrassiär (sista epoken) → Gardesryttare (sista epoken).
  - Ryttarlinjen: Spejare → (feodal: blir automatiskt en lite bättre spejare) → Lätt ryttare (borg) → Stormryttare (sista epoken).
  - Skyttelinjen: Bågskytt → Armborstskytt (borg) → Tung armborstskytt (sista epoken).
  - Kastarlinjen (mot-skytt): Kastare (feodal) → Elitkastare (borg) → Tungkastare (sista epoken). Räknas som skytt och får skyttarnas uppgraderingar i smedjan.
  - Spjutlinjen: Spjutbärare → Pikenerare (borg) → Hellebardiär (imperie, byggd).
  - Svärdslinjen: Svärdsman (mörk och feodal) → Långsvärdsman (borg) → två steg i imperietiden: Tvåhandssvärdsman → Mästersvärdsman (byggda).
- **Smedjan** (⚒️, 150 trä, byggtid 13 s = en tredjedel av AoE2:s 40 s, ekonomimenyn som i AoE2 DE, feodaltiden). **Fungerar som i AoE2 DE** (ägarens önskan):
  - **Tre nivåer, fem uppgraderingar per nivå:** feodaltiden (tabellen nedan), borgtiden och imperietiden (se *Borgtiden*). Varje nivå kräver den förra i samma kedja.
  - **Piluppgraderingarna** (fjäderpilar, pansarpilar, armskena) ger skyttar, torn, kanontorn och borgar +1 skada, +1 räckvidd och +1 synvidd var. Stadshuset får skadan och synvidden, inte räckvidden. Belägringsvapen, villagers och munkar påverkas inte av smedjan.
  - **Härdat stål, gjutjärn och damaskstål** gäller bara närstridsskada.
  - **Smedjan krävs för belägringsverkstaden**, men den som har haft en färdig smedja får bygga verkstaden även om smedjan rivs eller förstörs. Samma regel gäller alla byggnader som kräver en annan (t.ex. kasern → skyttebana).
  - Flera smedjor kan forska samtidigt på olika saker.
  - På knappen visas bara skada och räckvidd för pilarna (synvidden får inte plats), allt står i infobladet.
- Första nivån av uppgraderingarna (kostnader som AoE2, tider halva AoE2:s). En uppgradering i taget per byggnad, aldrig två gånger. Klar uppgradering försvinner ur menyn och nästa nivå tar dess plats (se *Uppgraderingar i nivåer*).

| Uppgradering | Effekt | Kostnad | Tid |
|---|---|---|---|
| ⚒️ Härdat stål | +1 närstridsskada fotfolk och ryttare | 150 mat | 25 s |
| 🥋 Fjällbrynja | +1/+1 rustning fotfolk | 100 mat | 20 s |
| 🐎 Hästpansar | +1/+1 rustning ryttare | 150 mat | 23 s |
| 🪶 Fjäderpilar | +1 skada, +1 räckvidd, +1 synvidd skyttar och torn | 100 mat · 50 guld | 15 s |
| 🧥 Vadderad jacka | +1/+1 rustning skyttar | 100 mat | 20 s |

### Borgtiden (byggt – som i AoE2 DE)
Ägaren ville att borgtiden ska fungera som i AoE2 DE: enheter uppgraderas i produktionsbyggnaden och **byter modell** (inte bara siffror som smedjans uppgraderingar), och byggnaderna byter utseende med epoken.
- **Linjeuppgraderingar** forskas i produktionsbyggnaden (knappen har ⬆ framför namnet). När den är klar **byter alla enheter i linjen typ** – ny modell, nytt namn, nya värden, också de som redan står ute (som i AoE2). Skadan en enhet tagit följer med: den får uppgraderingens extra hälsa, inte full hälsa. Byggnaden tränar sedan den nya typen (samma kostnad), också det som redan låg i kön. Klar uppgradering försvinner ur fältet. Spejarens autospaning fungerar också för lätt ryttare. Meddelande: "⚔️ Långsvärdsman klar – 6 uppgraderade".

| Uppgradering | Byggnad | Kostnad (AoE2 DE) | Tid | Ny enhet: liv, skada, räckvidd, rustning, annat |
|---|---|---|---|---|
| ⚔️ Långsvärdsman | kasern | 150 mat · 65 guld | 20 s | 60 · 9 · närstrid · 1/1 (svärdsman 50 · 6 · 0/1) |
| 🔱 Pikenerare | kasern | 160 mat · 90 guld | 18 s | 55 · 4, **+22 mot ryttare** · 0,55 · 0/0 (spjutbärare 45 · 3 +14) |
| 🏹 Armborstskytt | skyttebana | 125 mat · 75 guld | 18 s | 35 · 5 · 5 · 0/0, ser 8 (bågskytt 30 · 4 · 4) |
| 🎯 Elitkastare | skyttebana | 230 trä · 130 guld | 25 s | 35 · 3, **+4 mot skyttar** · 5 · 0/4 (kastare 30 · 2 +3 · 4 · 0/3) |
| 🐎 Lätt ryttare | stall | 150 mat · 50 guld | 23 s | 60 · 7 · närstrid · 0/2, fart 3,9, ser 10 (spejare 45 · 3) |

- Uppmätt (1 mot 1 om inget annat sägs): långsvärdsman slår svärdsman · pikenerare slår pansarryttare på ca 6 s · pansarryttare slår långsvärdsman · 5 armborstskyttar slår 5 bågskyttar utan förluster · 5 elitkastare slår 5 armborstskyttar utan förluster · 3 långsvärdsmän slår 5 armborstskyttar som inte backar (samma obalans som tidigare) · 2 lätta ryttare slår 3 armborstskyttar.
- **Kasernen** (ägarens önskan: som i AoE2 DE). Siffrorna är teknikträdets, tiderna ungefär halva. Långsvärdsmannens och pikenerarens pris följer nu också DE:s senaste (150 och 160 mat). DE har inte kvar *Supplies*, och örnkrigare hör till vissa civilisationer, så de finns inte här. AoE2:s Man-at-Arms i feodaltiden är med flit borttagen: svärdsmannen är grundmodellen där.

| Uppgradering | AoE2 DE | Epok | Kräver | Kostnad | Tid | Ger |
|---|---|---|---|---|---|---|
| Tvåhandssvärdsman | Two-Handed Swordsman | imperie | långsvärdsman | 200 mat · 100 guld | 23 s | 65 hälsa · 12 skada · 1/1 · +4 mot byggnader |
| Mästersvärdsman | Champion | imperie | tvåhandssvärdsman | 650 mat · 350 guld | 35 s | 70 hälsa · 14 skada · 1/1 · +4 mot byggnader |
| Hellebardiär | Halberdier | imperie | pikenerare | 300 mat · 600 guld | 25 s | 60 hälsa · 6 skada, **+32 mot ryttare** · 0/0 |
| 🔥 Mordbrand | Arson | feodal | – | 75 mat · 25 guld | 13 s | fotfolk +2 mot byggnader (här också murar och torn) |
| Väpnare | Squires | borg | – | 100 mat | 20 s | fotfolk går 10 % fortare |
| Vapenrock | Gambesons | borg | – | 50 mat · 100 guld | 13 s | hela svärdslinjen +1 rustning mot pilar |

  - Uppmätt utan smedja: mästersvärdsman slår tvåhandssvärdsman, långsvärdsman, pansarryttare och hellebardiär en mot en. Hellebardiären slår en pansarryttare på 4 s men förlorar mot två. Tre mästersvärdsmän slår tre livdrabanter.
  - Modeller: tvåhandssvärdsmannen har lång vapenrock i lagfärg, salad och svärdet mot axeln, ingen sköld. Mästaren har hel rustning med guldkanter, sluten hjälm med plym, mantel och vilar på svärdet. Hellebardiären har bröstharnesk, puffärmar, bred barett med fjäder och hellebard.
  - AI:n sparar till en linjeuppgradering när sex eller fler i armén har nytta av den (efter smedjan), och forskar kasernens tekniker när den har gott om fotfolk.
- **Smedjans andra nivå** (borgtiden, kräver första nivån, kostnader som AoE2 DE, tider halva):

| Uppgradering | Kräver | Effekt | Kostnad | Tid |
|---|---|---|---|---|
| 🔨 Gjutjärn | härdat stål | +1 närstridsskada fotfolk och ryttare | 220 mat · 120 guld | 38 s |
| ⛓️ Ringbrynja | fjällbrynja | +1/+1 rustning fotfolk | 200 mat · 100 guld | 28 s |
| 🛡️ Ringpansar för häst | hästpansar | +1/+1 rustning ryttare | 250 mat · 150 guld | 30 s |
| 🎯 Pansarpilar | fjäderpilar | +1 skada, +1 räckvidd, +1 synvidd skyttar och torn | 200 mat · 100 guld | 18 s |
| 🦺 Läderrustning | vadderad jacka | +1/+1 rustning skyttar | 150 mat · 150 guld | 28 s |

- **Smedjans tredje nivå** (imperietiden, kräver andra nivån, kostnader som AoE2 DE, tider halva, egna ikoner). Rustningarna ger dubbelt mot pilar:

| Uppgradering | AoE2 DE | Kräver | Effekt | Kostnad | Tid |
|---|---|---|---|---|---|
| Damaskstål | Blast Furnace | gjutjärn | **+2** närstridsskada fotfolk och ryttare | 275 mat · 225 guld | 50 s |
| Harnesk | Plate Mail Armor | ringbrynja | +1/+2 rustning fotfolk | 300 mat · 150 guld | 35 s |
| Hästharnesk | Plate Barding Armor | ringpansar för häst | +1/+2 rustning ryttare | 350 mat · 200 guld | 38 s |
| Armskena | Bracer | pansarpilar | +1 skada, +1 räckvidd, +1 synvidd skyttar och torn | 300 mat · 200 guld | 20 s |
| Brigantin | Ring Archer Armor | läderrustning | +1/+2 rustning skyttar | 250 mat · 250 guld | 35 s |

- **Egna modeller** för långsvärdsman, pikenerare, armborstskytt, elitkastare och lätt ryttare (se *Stil*). Modellen byts direkt när uppgraderingen blir klar.
- **Byggnaderna byter utseende med epoken** (alla spelarens byggnader på en gång, som i AoE2, och spökbyggnaden): *mörka tiden* timmerstockar och plank; *feodaltiden* kalkat korsvirke på stensockel; *borgtiden* huggen sten med hörnkedjor, tinnar och fanor med guldkant; *imperietiden* ljusare slät sten och guldknoppar. Taken är alltid i lagfärg så att ägaren syns uppifrån. **Storleken är densamma i alla epoker** (ägarens beslut): bredd, väggar, torn och takhöjd ändras aldrig, bara material, takform och detaljer; det enda som får sticka upp olika högt är flaggor och knoppar. Gäller även stadshuset och borgen.
- **Stadshuset** (ägarens önskan: likt AoE2:s stadshus): en kärnbyggnad med huvudtak i lagfärg, omgiven av en öppen veranda med ett lägre tak på stolpar. *Mörka tiden* timrad kärna, halmtak runt om och en liten takryttare; *feodaltiden* korsvirke med takkupor och spåntak; *borgtiden* sten, tegeltak, tinnar och ett centralt torn; *imperietiden* fyra hörntorn och ett torn med spetsigt tak. Framsidan är alltid vänd mot kameran, också motståndarens.
- **Kvar i borgtiden** (som i AoE2 DE): belägringsverkstadens belägringstorn (se *Belägringsverkstaden*), riddarlinjens hästbågskytt, stadshusets borgtidsteknik, murar och portar. När två av borgtidens byggnader finns låses imperietiden upp.

- **Marknaden** (som i AoE2): sälj eller köp mat/trä/sten i partier om 100 mot guld. Startpris 100 guld per parti, priserna gemensamma för alla spelare. Varje köp höjer priset med 6, varje försäljning sänker det med 6 (25–400). Säljer man får man 70 % av priset. Knapparna visar aktuell kurs, t.ex. "100→70🪙" och "100🪙→100".
- Enheternas modeller: se *Stil*. Smedjan (ägaren tyckte att den gamla såg ut som ett stort hus) är en öppen verkstad: en låg ässja i sten med hög kraftig skorsten och glödande eldstad, ett skjul i lagfärg, och framför det städ på en stubbe, slipsten, kylkar, kol och ett vapenställ med svärd, spjut och sköldar.

### Belägringsverkstaden (byggt – ägarens önskan, som i AoE2 DE)
- **Belägringsverkstad** 🛠️ i militärmenyn: borgtiden, 200 trä, **kräver smedja**, 4×4 rutor, byggtid 13 s (en tredjedel av AoE2:s 40 s). Räknas som borgtidsbyggnad för imperietiden (tillsammans med klostret). Får ett genvägskort bland de militära.
- **Vad AoE2 DE:s verkstad tränar** (uppslaget i teknikträdet): murbräcka, mangonel, scorpion och belägringstorn i borgtiden; i imperietiden förstärkt murbräcka → belägringsmurbräcka, onager → belägringsonager, tung scorpion och bombardkanon (kräver kemi). Epokerna kommer från egen kunskap om AoE2 DE, inte ur datan.
- **Byggt nu:** katapult och ballista som slåss mot enheter, och murbräckan som river. Kostnader som AoE2 DE, tider halva, fart ~3×, belägringsklass (smedjans uppgraderingar gäller inte).
  - **☄️ Katapult** (mangonel): skjuter en sten i en hög båge som landar **där målet stod** när den sköts – den som flyttar sig hinner undan. Skadar alla inom skaderadien (⚙ Belägring, standard 1 ruta): full skada i mitten, hälften i kanten. **Skadar egna också** (som i AoE2, går att slå av). Kan inte skjuta på fiender närmare än 3 rutor; de släpps och den tar en annan inom räckhåll. Armen slår upp när den skjuter och vevas tillbaka. Nedslaget syns som en dammpuff.
  - **🔩 Ballista** (scorpion): bulten flyger rakt till räckviddens slut (eller förbi målet) och skadar **varje fiende i banan** en gång. Inte egna. Minst 2 rutor.
  - Uppmätt: en sten mot 9 svärdsmän i klump träffade 7 (40 skada), två stenar dödade 6. En bult mot 5 bågskyttar i rad träffade alla fem. En svärdsman som når fram slår en katapult utan att skadas.
  - **Murbräcka** (ram, ägarens önskan: som på AoE2:s wiki). Tre steg, samma pris (160 trä · 75 guld, 18 s) i alla:

| | Epok | Liv | Mot byggnader | Mot belägring | Rustning | Stöten träffar | Uppgradering |
|---|---|---|---|---|---|---|---|
| Murbräcka | borg | 175 | 2 +150 | +40 | −3/180 | bara målet | – |
| Förstärkt murbräcka (capped) | imperie | 200 | 3 +160 | +50 | −2/190 | byggnader och belägringsvapen inom 1,5 rutor | 300 mat, 25 s |
| Belägringsmurbräcka (siege ram) | imperie | 270 | 4 +200 | +65 | −1/195 | inom 2 rutor | 1000 mat, 38 s, efter förstärkt |

    - En stöt var femte sekund. Slår **bara byggnader och belägringsvapen**. Anfaller gruppen en vanlig enhet följer den med dit. Ledig ger den sig på byggnader den ser (inte vid *Stå kvar*). Egna byggnader skadas inte.
    - **Pilar gör 1 i skada**, så den tar emot torns och borgars pilar åt armén. Närstrid gör extra skada: tre svärdsmän krossar den på cirka 10 s i AoE2-tempo.
    - **Sex platser** för fotfolk, skyttar till fots och villagers. Markera dem och **tryck på murbräckan** (går att slå av). Varje **fotsoldat** ger +10 mot byggnader och +0,1 fart (AoE2 +0,05; full går den lika fort som en svärdsman, som där). Skyttar och villagers är bara skyddade. Ingen läker inuti. En vimpel på taket visar att någon är inne, också för motståndaren. **Släpp ut** med knappen eller bubblan ovanför. Krossas eller omvänds den kliver alla ut oskadda.
    - Munkar måste stå intill för att omvända den (och ha benådning). Krigsingenjörer ger +20 % på grundbonusen men inte på fotfolkets tillägg.
    - Inställningar: ⚙ Belägring (skada och fart per fotsoldat, trycket).
    - Uppmätt i AoE2-tempo: en tom murbräcka river en kasern på 66 s, en full på 46 s. Tre river en borg på 51 s om ingen stör. En ensam hinner inte: borgens pilar krossar den på cirka en minut.
    - AI:n tränar 2–3 när den hittat fiendens byggnader, uppgraderar dem och skickar minst två mot borgar, torn och stadshus. Den lastar dem inte med fotfolk.
    - Modell: hudar över en trästomme och trubbig stock, plankor med järnband och järnhuvud, nitad järnplåt och spets. Banden runt taket är i lagfärg.
  - **Villagers lagar belägringsvapen** (som i AoE2, inte sprängaren): markera bara villagers och tryck på det skadade vapnet. En fjärdedel av takten för byggnader (3,1 liv/s, hälften per extra villager), högst halva priset.
- **Kvar:** **belägringstorn** (trupper över murar).

### Borgen (byggt – ägarens önskan, inspirerad av AoE2 DE)
- **Borg** 🏰 i militärmenyn: borgtiden, **650 sten**, **6×6 rutor** (AoE2 har 4×4; ägarens önskan: en ruta större åt varje håll och 50 % högre, så att den känns massig), byggtid 67 s (en tredjedel av AoE2:s 200 s), synvidd 11. Flera villagers bygger fortare.
- **Pilar** (AoE2 DE: 11 skada, räckvidd 8, var 2 s): **5 pilar tom**, plus en per villager eller skytt inne, högst 21. Smedjans piluppgraderingar gäller (+1 skada, +1 räckvidd, +1 synvidd per steg). Ingen minsta räckvidd, som torn och stadshus. Till skillnad från dem **delas salvan**: så många pilar som dödar den närmaste fienden, resten på nästa. Alla värden är inställningar (⚙ Stadshus → *Borg*).
- **Skydd för 20** (ägarens önskan, som i AoE2): villagers, fotfolk, skyttar, ryttare och munkar, men inte belägringsvapen. En munk som bär en relik får lämna den först. Med soldater markerade syns 🛖 **Skydd** i fältet när det finns en färdig borg, och de går in i närmaste borg med plats. Med korshåret på borgen är kontextknappen 🛖 **Gå in**. I direktläget markerar ett tryck borgen som förut, så att armén inte går in av misstag (⚙ Stadshus → *Tryck på borgen = gå in* ändrar det). Får inte alla plats går de närmaste in. Skyttar ger en pil var, precis som villagers. Knappen ovanför visar antal inne och platser. Släpp ut och Tillbaka till arbete fungerar som i stadshus och torn, som bara tar villagers (i AoE2 också fotfolk, skyttar och munkar). **+20 befolkning** (⚙ Match → *Befolkning per borg*).
- **Räknas ensam som de två byggnader** som krävs för imperietiden (som i AoE2).
- **📯 Värnplikt** (AoE2:s Conscription, imperietiden): 150 mat · 150 guld, 30 s. Kasern, skyttebana och stall tränar 33 % fortare.
- **Modell:** ringmur med tinnar och gångbana, fyra runda hörntorn med bred fot, porthus med fällgaller och en hög kärna med banér och tak i lagfärg. Imperietiden: ljusare sten och koniska tak med guldknopp på hörntornen, i samma storlek. 6,7 rutor hög med fanan. Murar, torn och kärna är cirka 1,5 gånger så stora som i den första modellen, men stenar och tinnar bara 1,2 gånger, så att den ser tung ut och inte förstorad (`CASTLE_SCALE`). Cirka 24 000 trianglar.
- Finns i stridslabbet. Får ett genvägskort. AI:n (normal och svår) sparar sten och bygger en borg i borgtiden från 36 villagers, och undviker att välja mål inom skotthåll för fiendens borg.
- Uppmätt: en tom borg mot 10 svärdsmän dödar alla på ca 18 s, 10 bågskyttar ca 10 s, 10 pansarryttare ca 45 s.
- **Hälsa 4800, rustning 8/11.** Motmedlen är blida, sprängare och katapulter; soldater biter knappt.
- **Tränar** (ägarens önskan, som i AoE2 DE med egna namn; tider halva):
  - **Drabant** (75 mat · 35 guld, 8 s, borgtiden): spelets unika enhet, efter förebild av AoE2:s huskarl. Snabbt infanteri med hög rustning mot pilar (0/6) och bonus mot skyttar. Blir **Livdrabant** (70 hälsa, 12 skada, 0/8) i imperietiden för 1200 mat · 550 guld.
  - **Sprängare** (petard: 65 mat · 20 guld, 13 s, borgtiden): spränger sig själv mot byggnader (500 bonusskada, 900 mot murar, 100 mot borgar).
  - **Blida** (trebuchet: 200 trä · 200 guld, 25 s, imperietiden): räckvidd 16, 200 skada och +250 mot byggnader, var 10:e sekund. Dålig träffsäkerhet mot enheter. **Två lägen som i AoE2** (ägarens önskan):
    - *Ihoppackad* är den en låg vagn på fyra hjul med timret surrat på flaket. Den åker men kan inte skjuta, och gör ingenting förrän den får en order. Rustning 2/8.
    - *Uppställd* står den direkt på marken utan hjul, med stödben, bock, arm och motvikt. Den kan inte flytta sig eller knuffas undan, och skjuter själv på byggnader inom räckhåll. Rustning 1/150 (visas i värderaden).
    - Uppställning och nedpackning tar 5 s var (⚙ inställning; i AoE2 ungefär 7,5 s enligt spelare). Den gör det själv: anfall = åk inom räckhåll och ställ upp, gå = packa ihop först. En påbörjad upp- eller nedpackning görs klar även om man trycker Stopp.
    - Knappen **🔧 Ställ upp / 📦 Packa ihop** gör det i förväg, på platsen där den står. Är några av de markerade ihoppackade ställs alla upp.
    - Stenen släpper när armen är på väg över (0,3 s), är en tredjedel mindre än förut (⚙ *Stenarnas storlek i luften*) och går i en lägre båge så att den syns hela vägen.
    - **Krutlära:** +10 % skada, både grundskadan och bonusen mot byggnader (AoE2 ger bara +1, som inte märks på 450). Blidans och katapultens stenar glöder med en svans av eld och gnistor vid nedslaget. En borg faller på 10 stenar i stället för 11.
- **Uppgraderingar** (imperietiden): 📯 Värnplikt (ovan), **Skyttegångar** (Hoardings, 400 mat · 400 trä: +21 % hälsa för borgar), **⛏️ Undergrävning** (Sappers, 400 mat · 200 trä: villagers +15 skada mot byggnader), **🕵️ Kunskapare** (Spies, 200 guld per fiendevillager: du ser allt fienden ser).
- **Kvar:** en unik teknik per civilisation (spelet har inga civilisationer).

### Militära byggnader – egna modeller (ägarens önskan)
Ägaren tyckte att kasern, skyttebana och stall såg nästan likadana ut. Nu har var och en en egen siluett:
- **Kasern:** långhus längst bak (port, sköldar i lagfärg på fasaden), ett fyrkantigt **vakttorn** med fana framme till vänster (trä med bröstvärn, tinnar i borgtiden), och en inhägnad **övningsgård** med halmdockor och ett vapenställ med spjut och sköld.
- **Skyttebana:** ett **öppet skjul** längs vänsterkanten med skärmtak i lagfärg, bågar på bakväggen och en tunna pilar, en skjutbänk, repslanor över banorna och **tre stora skottavlor** (halm, ring i lagfärg, rött i mitten, pilar i) vända mot kameran.
- **Stall:** en **ladugård med mansardtak** i lagfärg, stora dubbeldörrar med kryss och höglucka mot kameran, en **hage med en häst** (sadel i lagfärg), vattentråg och höbalar.
- **Belägringsverkstad:** en hög **öppen timmerhall** med en halvfärdig katapult inne, en **trampkran** med stort hjul och bom med en sten i repet, och framför en färdig ballista, stockar, stenkulor och ett reservhjul.
- Epokerna: väggarna följer epokens material, och fanan sitter där den passar (tornet, skjulets tak, ladans nock, hallens gavel).

### Motståndar-AI (byggt – ägarens önskan, skriptad som AoE2:s AI)
Ägaren frågade om förstärkningsinlärning; svaret blev en **skriptad AI först** (`src/sim/ai.ts`), med RL senare för smala delar (mikro, balans) om det behövs. AI:n spelar spelare 1 med **samma kommandon som spelaren** (`world.issue`) och ser **bara det dess enheter ser** (krigsdimma). Den vet två saker en människa också vet: kartan är spegelvänd (fiendens bas ligger mitt emot) och döda enheter är borta. Ingen `Math.random`: samma match blir samma spel.
- ⚙ Match → **Motståndare:** *Svår* (standard), *Normal*, *Lätt* eller *Av*. Går att byta mitt i matchen.
- **Ekonomi:** villagers hela tiden (stadshusens auto-produktion) upp till ett mål per epok (svår: 22/36/72/85). Andelar mat/trä/guld/sten efter epok och lager (mycket guld på lager = nästan ingen på guld). Lediga villagers får jobb, och var 6:e sekund flyttas två från en resurs med för många till en med för få. Mat: får vid stadshuset (spejaren hittar dem, AI:n driver hem dem), bär, sedan åkrar runt stadshus och kvarnar; en ny kvarn när åkrarna inte får plats. Sågverk vid tätaste skogen när närmsta tar slut, gruvläger vid guld och sten, hus i tid (marginal efter antal produktionsbyggnader), ekonomiuppgraderingar efter hur många som jobbar med något.
- **Budget:** turordningen är prioriteten (villagers → åkrar → hus → epok → avlämningar → militära byggnader → armé → uppgraderingar). Det som inte har råd **reserverar** sin kostnad så att det som kommer efter får vänta, men armén får alltid tränas upp till en minsta storlek per epok (och när basen anfalls).
- **Epoker:** feodal vid 19 villagers, borg vid 30, imperie vid 60 (svår). Byggnaderna som krävs byggs i tid.
- **Armé:** kasern, skyttebanor, stall, smedja, belägringsverkstad, kloster (munkar hämtar reliker), marknad (säljer överskott, köper mat/trä för guld som ligger) och fler stadshus i borgtiden. Enheterna **kontrar det den sett**: spjut mot ryttare, kastare mot skyttar, pansarryttare och armborst annars, katapulter mot klumpar; utan guld blir det spjut, kastare och spejare. Smedjans och linjernas uppgraderingar när det finns nog av klassen. Från borgtiden går smedjans nästa uppgradering **före fler soldater** när armén är stor nog och ingen anfaller, och datorn sparar till den (annars åt soldaterna upp allt och nivå 2 och 3 blev aldrig av).
- **Strid:** armén samlas framför basen. Anfall när styrkan (summa √(hälsa × skada/s)) är 1,3 × det den sett av fienden och över ett minimum per epok; mål är där flest fiendevillagers setts, annars stadshuset. Förstärkningar går efter, reträtt när gruppen förlorar lokalt (under 0,55) eller har tappat två tredjedelar. Anfalls basen går hela armén hem; villagers nära fienden söker skydd och går ut så fort ingen står nära byggnaden. En ensam spejare möts av tre villagers i stället.
- **Mikro (svår):** skyttar backar från långsammare närstridare direkt efter ett skott; katapulten siktar där flest fiender står tätt och inga egna, och backar från närstridare.
- **Svårighetsgrader:** *Normal* tänker hälften så ofta, har lägre villagermål och ingen mikro. *Lätt* tänker var 2:a sekund, har ett tak för armén (10 i feodaltiden, 20 i borgtiden), tidigaste epoker 8/18/30 min och kontrar inte.
- **AI mot AI** (utan grafik, ca 30 × realtid) användes för att trimma: med spelets tempo når *Svår* feodaltiden vid ~8,5 min, borgtiden vid ~18–21 och imperiet vid ~29; *Svår* slår *Normal* från båda sidor, *Normal* slår *Lätt*.
- Spelaren får veta när fienden avancerar (som i AoE2) och när något eget blir anfallet (⚔️, högst var 20:e sekund).
- **Byggnader, munkar och borgen:** AI:n minns fiendens byggnader den sett och river det som är kvar när inga villagers syns, bygger blidor mot borgar och torn (med eskort som väntar), lagar egna byggnader, bygger akademi och forskar dess och klostrets uppgraderingar när den har råd, tränar drabanter, och använder munkarna till att omvända dyra fiender och hela. Förlorar den sitt sista stadshus bygger den ett nytt.
- **Sparar till epoken:** när villagermålet är nått håller den en mindre armé tills epoken är betald. Förut kunde den fastna i feodaltiden. I standardtempot når *Svår* borgtiden vid ca 19–23 min.
- **Begränsning:** använder inte sprängare.

### Stridslabbet (byggt – ägarens önskan)
⚙ Match → *Spelläge: Stridslabb*. En egen liten karta (48×48) där man ställer upp två arméer, formar terrängen och trycker **▶ Starta** för att se hur en strid går och ser ut. Uppställningen är ren data (`src/sim/battle.ts`): världen byggs om från den vid varje ändring och vid **↺ Igen**, så samma strid går att köra om och om igen. Den sparas i telefonen (localStorage).
- **Panelen (🛠️ uppe till höger):**
  - *Arméer:* välj lag (🔵/🟣) och antal per enhetstyp (−, +, +5, högst 60 per typ). Enheterna ställs upp i rader vända mot fienden: fotfolk längst fram, sedan ryttare, skyttar, belägring och villagers. *📍 Flytta* flyttar lagets position med ett tryck på kartan. *Smedja:* ingen, nivå 1, 2 eller 3 (allt till och med den nivån). *🤖 Datorn styr:* laget anfaller med AI:ns mikro (skyttar backar, katapulter siktar). Av: blått lag står still tills du ger order (du styr som vanligt), lila står kvar och försvarar sig.
  - *Terräng:* pensel som höjer, sänker, plattar till (mot höjden där draget började) och jämnar, plus träd och sudd, liten eller stor. Färdiga terränger: slätt, kulle i mitten, höjd på ena sidan och pass genom skog.
  - *Bygg:* byggnaderna i valt lags färg, färdiga och gratis. Murar dras med fingret; en port sätts med ett tryck på muren och ersätter fyra murbitar.
- **På kartan:** medan ett verktyg är valt ritar ett finger; två fingrar panorerar som vanligt. Tryck på verktyget igen för vanlig styrning.
- **Striden:** ingen tid går medan man ställer upp. Under striden: kvar per lag och hälsa i procent av starten, tid, ❚❚ paus, hastighet ×½/×1/×2/×4. När ett lag är borta: vem som vann, hur många som är kvar och förlusterna i resurser för båda lagen.
- Labbet är i imperietiden (alla enheter finns), ingen krigsdimma, inga "Du blir anfallen!".

### Modeller för ekonomibyggnaderna
Alla har tak eller detaljer i lagfärg och en gård med redskap som visar vad byggnaden är till för (se *Stil*):
- **Hus:** stuga med skorsten, fönsterluckor, blomlåda, kryddland, vattentunna och vedhög. Vartannat hus är spegelvänt så att en by inte ser stämplad ut.
- **Kvarn:** runt torn (trä, senare sten) med konformat tak, fyra vingar i lagfärg som snurrar när den är klar, mjölsäckar och halm.
- **Sågverk:** öppet skjul, stockhög, sågbock med en stock och huggkubbe med yxa.
- **Gruvläger:** bod över en gruvöppning, gruvvagn med guld på räls, guld- och stenhögar.
- **Marknad:** handelshus och tre stånd med randiga markiser i lagfärg, kärra med säckar, matta, frukt och lådor.

**Under bygge** läggs alla byggnader bit för bit: marken och grunden först, sedan väggarna nedifrån och upp, takstolar, takpannor rad för rad och sist redskap och fanor. Runt om reses en byggnadsställning med gångplank och stege, som plockas ned mot slutet.

## 6. Kartgenerering (AoE2-principen, egen implementation)

Varje kartyp är ett **recept (data, inte kod)** som körs med ett frö. Samma frö = samma karta.

Pipeline:
1. **Spelarpositioner** – motsatta sidor i 1v1, med lite slump.
2. **Land som växer** – spelarområden och neutrala områden växer som oregelbundna fläckar.
3. **Höjd** – mjuka, låga kullar i Becastled-stil. **Höjd ger stridsbonus** (t.ex. mer skada/räckvidd uppifrån).
4. **Terräng** – skogsdungar, skogskant nära varje bas, jordfläckar. Minsta avstånd till TC.
5. **Vatten/klippor** – om kartypen har sådana.
6. **Vägkontroll** – alla spelare måste nå varandra; annars huggs en passage upp.
7. **Resurser** – identiskt startpaket per spelare (TC, villagers, spejare, får, bär, vildsvin, guld, sten på fasta avstånd), sedan neutrala resurser längre ut.
8. **Rättvisekontroll** – mät resurser inom radie, avstånd till skog m.m. För stor skillnad → nytt frö.

- Kartstorlek 1v1: **120 rutor** (ändrat från 70–90: ägaren tyckte kartan var för liten; 120 är ungefär AoE2:s minsta 1v1-karta). Det tar ~80 rutor mellan baserna.
- Genereras i en Web Worker, mål < 1 s på telefon.
- Kartyper att börja med: **Slätten** (öppen), **Storskogen** (tät skog, passager), **Floden** (flod med vadställen). Öar senare (kräver flottor).
- Kontrollpanelen: frö, generera om, kartyp, storlek, överlägg för områden/resurser/rättvisa.

**Byggt nu – "Slätten" (`src/sim/mapGen.ts`), används i matchen:**
- **120×120 rutor** (⚙ Karta → *Kartstorlek*, 80–160, ny karta när den ändras). **Slumpad startplats:** en slumpad vinkel runt mitten, 31–35 % av kartans storlek från mitten. Spelare 2 är spelare 1 speglad genom mitten (rättvist). Nytt frö varje match (⚙ Karta → *Ny karta varje match*, fröet visas och kan skrivas in för att spela samma karta igen). Fröet slumpas utanför simuleringen; simuleringen själv är deterministisk.
- Låga kullar från brus, platt kring baserna. Skog som på Arabia: utspridda dungar med öppen mark emellan (ändrat – ägaren ville inte ha skog runt hela kartkanten). Brus ger en mask med en fast andel skog (20 % av den fria marken), masken jämnas ut så att det blir samlade dungar i stället för tunna slingor, och plättar under 10 rutor tas bort. Ingen extra skog längs kanten; öppet kring baserna (10 rutor) och i mitten, en garanterad skogskant 10–18 rutor från varje bas, några strögträd nära stadshuset.
- **Resurser nuddar inte varandra** (ägarens önskemål): runt varje guld-, sten- och bärgrupp (och det neutrala guldet) ska alla rutor runt om, även diagonalt, vara fria – inga träd, ingen annan resurs. Generatorn försöker först hitta en sådan plats; går det inte efter många försök huggs de träd som skulle nudda gruppen bort. Kontrollerat på 200 frön × 88/120/160: 0 nuddande par (före: ~90 % av kartorna hade guld/sten/bär som nuddade skog).
- **Startpaket per spelare (samma avstånd från stadshuset för båda):**

| Vad | Antal | Avstånd (rutor) |
|---|---|---|
| Får (egna från start) | 4 | 4–5 |
| Bärbuskar | 6 | 7–9 |
| Guld | 7 | 9–12 |
| Sten | 5 | 10–13 |
| Får, vilda par | 2 × 2 | 13–20 |
| Vildsvin | 2 (minst 8 isär) | 14–19 |
| Hjortar | 3–4 i en flock | 16–22 |
| Guld (två fält) | 2 × 4 | 17–25 |
| Sten | 4 | 18–24 |
| Får, vilda par längre ut | 2 × 2 | 24–32 |
| Guld i mitten (neutralt) | 6 | mitten |
| *Bara på stora kartor (från 104):* | | |
| Guld | 5 | 28–36 |
| Sten | 4 | 30–38 |
| Guld | 5 | 36–44 |
| Får, vilda par | 2 × 2 | 34–44 |
| Hjortar | 3–4 i en flock | 28–38 |

- **Får och hjortar står fritt från skogen** (ägarens önskan): minst 3 rutor till närmaste skogsdunge (fler än 3 träd som rör varandra; ensamma träd räknas inte). Får flocken inte plats minskas avståndet stegvis. Inställning: ⚙ Karta → *Får och hjortar: avstånd till skogen*. Vildsvin påverkas inte. Kontrollerat på 100 frön per storlek: på 120 och 160 rutor alltid minst 3, på 88 rutor minst 2,1 (förr stod ungefär vart fjärde djur närmare än 1,5).
- **Vägkontroll:** allt (fyndigheter med en fri sida, djur) ska gå att nå från stadshuset, och spelarna ska nå varandra – annars huggs en 3 rutor bred passage upp. Testat med 200 frön vid 88, 120 och 160 rutor: 0 fel.
- 120×120: ~4000 träd, 62 guld, 26 sten, 32 får, 14 hjortar. Genereras på ~20 ms, 30 s simulering ~80 ms (på datorn).
- Den gamla testkartan (`src/sim/testMap.ts`, 80×80, fast) används bara i sandlådan.

## 7. Stil

- **Grundreferens: Becastled.** Varm, minimalistisk 3D utan texturer. Var utgångspunkten; enheter, byggnader, träd, fyndigheter och mark är numera mer detaljerade.
- **Enheterna är verklighetstrogna** (ägarens önskan). Stilen provades först på spejaren, ägaren godkände den och nu är **alla enheter** gjorda på samma sätt: villagers, fotfolk, skyttar, munk, ryttare, djur, katapult och ballista. Koden ligger i `src/render/figures/`.
  - *Modell:* riktiga proportioner i meter (hästar och djur i skala 0,41, människor 0,445 så att en ensam man syns på mobilen). En sammanhängande mjukt skuggad kropp med skelett i stället för lådor. Inga texturer, färg per hörn. Villagers finns i fyra utseenden (två män, två kvinnor), hästarna i tre färger, och ungefär hälften av hjortarna har horn.
  - *Lagfärg* på det som syns uppifrån: axelkrage, luva, tunika, schabrak, sköldar, vimplar. Fåren har ett märke på ryggen och halsband i ägarens färg.
  - *Gång:* fasen följer sträckan enheten gått och benen löses med invers kinematik, så att fötter och hovar står stilla mot marken. Hästar har skritt, trav och galopp efter farten. Mjuka svängar med lutning, följer sluttningar, lever när de står still.
  - *Arbete och strid:* händerna håller alltid i vapnet eller verktyget. Villagers har egna rörelser för yxa, hacka (guld, sten), jordhacka, hammare, bärplockning, slakt och kastspjut, och bär hem stockar, mat, guld eller sten synligt. Slag, skott och kast är tajmade så att träffen syns när skadan landar. Spjut och pikar dras in på nära håll så att de inte går rakt igenom motståndaren. Ryttare i strid håller lite åt vänster så att de möts med svärdssidan mot varandra.
  - *Pilar, kastspjut, bultar och stenar* har egna modeller med spets och styrfjädrar (`missiles.ts`), lite tjockare än i verkligheten.
  - *Prestanda:* ett ritanrop per enhet. Trianglar: soldater 2 200–2 700, villager 3 600, ryttare 5 200–5 700, djur 1 600–1 800, belägringsvapen 2 000–3 100. Enheter utanför bild animeras inte. 200 synliga enheter kostar cirka 2,3 ms per bild på datorn (animation och skelett). Inte uppmätt på iPhone.
- **Byggnaderna är detaljerade så att de passar enheterna** (ägarens önskan, alla byggnader). Koden ligger i `src/render/buildings/`.
  - *Material:* murar av enskilda stenar, plank och timmerstockar, korsvirke, takpannor, halm och spån lagda rad för rad, bågar och fönster med luckor. Små skillnader i ton mellan bitarna. Inga texturer, färg per hörn.
  - *Mått:* dörrar, fönster och redskap är anpassade till enheternas storlek. Tak och södra fasaden får mest detalj, för det är de som syns i kameran.
  - *Liv:* fanor och vete vajar, kvarnen snurrar, portar öppnas.
  - *Spöket* är den riktiga modellen, genomskinlig i grönt eller rött.
  - *Prestanda:* varje byggnad är ett enda nät (portar, kvarn och stall har några delar till) som delas mellan lika byggnader. En by med 27 byggnader gick från 1 325 till 137 ritanrop per bild; trianglarna ökade från 508 000 till 824 000. Vid epokbyte byts byggnaderna under några bildrutor så att det inte hackar. Trianglar: hus cirka 5 000, militära byggnader 5 000–10 000, stadshus 13 000–21 000, borg 24 000. Inte uppmätt på iPhone.
- **Träd, bärbuskar, guld och sten är detaljerade på samma sätt** (ägarens önskan). Koden ligger i `src/render/nature/`.
  - *Träd:* ek, gran och björk i flera varianter, var och en med egen storlek och ton. Granskog och lövskog ligger i olika delar av kartan, med inslag av de andra trädslagen, så att skogarna går att känna igen. Kronorna är lager av enskilda blad (granen: grenar i våningar) och svajar lite i vinden.
  - *Guld:* brunt berg med breda guldådror och klimpar. *Sten:* ljusgrå kantiga block med flak ovanpå. Blocken försvinner ett efter ett när man bryter (fem steg), i stället för att hela högen krymper.
  - *Bärbuskar:* lövbuskar med klasar av röda bär som blir färre (fem steg).
  - *Reliken* är ett förgyllt skrin med bågar, sadeltak och ädelstenar.
  - *Prestanda:* bara det som syns i bild läggs i ritlistorna (förut ritades hela kartans träd varje bild). Bredare vy än 34 rutor använder enklare modeller. Skuggorna ritas med stammen, kronans klot och en del av bladen. En tät skog i bild: 397 000 → 186 000 trianglar och 29 → 17 ritanrop, på en karta med 80 × 80 rutor. Med zoom 50 %: 415 000 → 292 000. På större karta blir skillnaden större, för kostnaden följer inte längre kartans storlek. Att lägga om listorna när kameran rör sig tar under 1 ms på datorn. Inte uppmätt på iPhone.
- **Marken är gräs, jord, skogsbotten och grus** (ägarens önskan, förut enfärgade rutor). Koden ligger i `src/render/ground.ts`.
  - *Vad som ligger var:* trampad jord kring startstadshusen, löv och barr under träden, grus kring guld och sten, slitna fläckar här och var, bar jord i branter. Gräset är frodigare i dalarna och torrare på kullarna. Allt räknas från kartan, så att terräng som målas i Stridslabb stämmer direkt.
  - *Övergångar:* gränserna är flikiga med en mörkare gräskant, i stället för raka rutor. Vill man se rutorna finns ⚙ Visning → *Visa rutnät*.
  - *Kullar* skuggas tydligare än i verkligheten, för höjd ger stridsbonus och ska synas.
  - *Kartkanten* tonar bort i svart som i AoE2 (förut en rak kant mot beige).
  - *Småsaker:* grästuvor, blommor (vita, gula, ljusrosa – aldrig bärens eller lagens färger), ormbunkar och småsten. Bara för ögat, inte under byggnader, och inte när kameran är långt ute. Går att stänga av (⚙ Visning → *Grästuvor, blommor och småsten*).
  - *Teknik:* två små texturer som räknas fram i kod (ett mönster med strån, jord och löv, och en karta över markens sort). Marken delas i bitar om 16 × 16 rutor så att bara det som syns ritas. Att räkna fram marken tar cirka 30 ms för en matchkarta och 2 ms i Stridslabb (på datorn), plus cirka 0,1 s en gång vid start för mönstret. En vy med stadshuset gick från 220 000 till 244 000 trianglar. Inte uppmätt på iPhone.
- Marken hålls dämpad så att enheter och rally-linjer poppar.
- Varmt trä och ljus sten, stark lagfärg på tak och fanor.
- Varmt dagsljus, skarpa skuggor.
- Inga bildfiler: färger i kod. Gemensam palett (`src/render/palette.ts`) för marken, egna paletter för enheter, byggnader och natur.
- Prototypen genererar modeller i kod. Riktiga modeller senare (Blender eller AI-verktyg), auto-riggade animationer.
- Läsbarhet: låga träd, träd blir genomskinliga när enheter eller korshåret är bakom dem (senare).

## 8. Teknik

- **TypeScript + Three.js + Vite**, körs i mobilens webbläsare. Publiceras automatiskt till GitHub Pages vid push till `main`.
- Senare: paketeras med **Capacitor** för Android/iOS (ger bl.a. riktig haptik – iOS Safari saknar vibration).
- **Simulering och rendering hålls isär.** `src/sim/` importerar aldrig Three.js eller DOM. Fast ticktakt, deterministisk slump (`src/sim/rng.ts`, aldrig `Math.random()` i simuleringen). Förbereder för multiplayer (lockstep) och replays.
- Alla justerbara värden ligger i `src/settings.ts` och syns automatiskt i kontrollpanelen.

## 9. Färdplan för prototypen

Mål: testa **kontrollkänslan**, inte spelet.

| Milstolpe | Innehåll | Status |
|---|---|---|
| **M0** | Testkarta i Becastled-stil, korshår, joystickkamera (konstant/proportionell), kontrollpanel, automatisk publicering | ✅ Byggd |
| **M1** | Enheter (soldater, villagers), box-select vid korshåret med varianter, kontextknapp + cirkelmeny, snabbt tryck på joystickytan, direkta tryck, träningsdockor, höjdbonus | ✅ Byggd |
| **M1b** | Direkt styrsystem: två-fingers-panorering med glidning, box med ett finger, dubbeltryck = alla av typen i bild, väpnade ordrar | ✅ Byggd – testas |
| **M2a** | Insamling och avlämning, resursrad, byggkostnader och återbetalning, fyndigheter som tar slut, modeller för ekonomibyggnaderna | ✅ Byggd – testas |
| **M2a+** | Hållningar (aggressiv/defensiv/stå kvar), lagets synvidd, håll = anfall-gå med ny animation (tre varianter), följ-läge, markera och riva byggnader | ✅ Byggd – testas |
| **M2b** | Produktion i byggnader och stadshus med kö och samlingsplats, befolkning (hus), fyra nya enheter (svärdsman, spjutbärare, bågskytt, spejare) med rustning/bonus och pilar, smedja, marknad · del 2: auto-produktion, smart samlingsplats med färgade rally-linjer, TC-kort | 🟡 Del 1 och 2 byggda – testas |
| **M2c** | Åkrar, jakt/får, lediga villagers, marknad | 🟡 Åkrar, får, hjortar, vildsvin och jakt byggda |
| **M2e** | AoE2-starten: slumpad karta och startplats varje match, krigsdimma med utforskning, får att hitta och föra hem, hjortar att driva med spejaren, vildsvin att locka, kadaver som ruttnar | 🟡 Byggd – testas |
| **M2d** | Match som i AoE2 (mörka tiden, 3 villagers + spejare), epoker med AoE2:s kostnader och byggnadskrav, låsta knappar, ekonomiuppgraderingar, minikarta, snäpp vid placering, stor avmarkera-knapp (kö-knappen togs bort igen) | 🟡 Byggd – testas |
| **M2f** | Större karta (120×120), kontrollgrupper (borttagna igen, ersatta av ⚔️ arméknapp), Släpp ut ur stadshuset, box-ytans tryck = order som joysticken | 🟡 Byggd – testas |
| **M2g** | Kostnader stämda mot AoE2, befolkning per hus som inställning, åtgärdsfältet nere till vänster i alla lägen, större TC-kort, knapp för lediga villagers, 🧭 autospaning för spejaren, styrsystemet Korshår + panorera med höger tumme | 🟡 Byggd – testas |
| **M2h** | Borgtiden som i AoE2 DE: linjeuppgraderingar i produktionsbyggnaderna (långsvärdsman, pikenerare, armborstskytt, elitkastare, lätt ryttare) som byter modell, smedjans andra och tredje nivå, byggnader och stadshus som byter utseende med epoken | 🟡 Byggd – testas · belägringsverkstad med murbräcka, katapult och ballista byggd · borg med drabant, sprängare och blida byggd · akademi byggd · munkar omvänder och helar · byggnader kan rivas och lagas · kvar: belägringstorn |
| **M2i** | Skriptad motståndar-AI med tre svårighetsgrader (ekonomi, epoker, kontringar, anfall/försvar/reträtt, mikro), varning när man blir anfallen | 🟡 Byggd – testas |
| **M2j** | Stridslabb: ställ upp arméer från en meny, forma terräng (höjd, träd), bygg och mura, starta, kör om | 🟡 Byggd – testas |
| **M3** | Åtgärdsfält, byggsolfjäder/rad, placering vid korshåret med snäpp, villagers bygger (kö vid flera placeringar) | 🟡 Första version byggd – testas (inga kostnader än) |
| **M4** | Riktig kartgenerator (recept, rättvisekontroll) | 🟡 Första kartypen (Slätten) byggd, recept och fler kartyper kvar |

## 10. Öppna frågor

- ~~Soldatprioritet stänger ute villagers~~ – löst med dubbeltryck + box (se 2, Markering).
- Multiplayer som mål, eller singleplayer mot AI först? (En skriptad AI finns nu.)
- Android eller iOS först?
- Varningar som går att trycka på (minikartan är byggd).
- ~~Kontrollgrupper~~ – byggda och borttagna; ⚔️ arméknapp markerar hela armén (se 2).
- Murar på pekskärm.
- Rättvisa mellan skärmstorlekar (ser en surfplatta mer?).
