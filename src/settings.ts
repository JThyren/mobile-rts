// Alla justerbara värden samlas här. Kontrollpanelen byggs automatiskt från listan,
// och värdena sparas i webbläsaren så att de finns kvar efter omladdning.
// Ny inställning = lägg till en rad i SETTINGS, inget mer.

export type SettingDef =
  | { key: string; section: string; label: string; type: 'range'; min: number; max: number; step: number; default: number; unit?: string; help?: string }
  | { key: string; section: string; label: string; type: 'number'; default: number; help?: string }
  | { key: string; section: string; label: string; type: 'toggle'; default: boolean; help?: string }
  | { key: string; section: string; label: string; type: 'select'; options: { value: string; label: string }[]; default: string; help?: string };

export const SETTINGS = [
  // --- Styrsystem ---
  {
    key: 'controlScheme', section: 'Styrsystem', label: 'Styrsystem', type: 'select', default: 'direct',
    options: [
      { value: 'direct', label: 'Panorera med höger tumme (som Google Maps) eller två fingrar, ett finger boxar' },
      { value: 'edge', label: 'Kantscroll (som AoE2): håll vid kanten, ett finger boxar' },
      { value: 'crosshair', label: 'Joystick med korshår: box och ordrar vid korshåret i mitten' },
      { value: 'crosspan', label: 'Korshår + panorera med höger tumme: box och ordrar vid korshåret, höger tumme drar kartan som Google Maps' },
      { value: 'joystick', label: 'Joystick med fri box: boxa och tryck exakt där tummen är' },
    ],
    help: 'Två fingrar, Kantscroll och Joystick med fri box har samma tryck, box och ordrar som direkt på kartan – bara kameran skiljer. I Kantscroll och fri box panorerar två fingrar inte; i fri box styr joysticken nere till höger kameran. Korshår + panorera med höger tumme fungerar som korshårsläget, men höger tumme drar kartan i högra delen av skärmen i stället för en joystick.',
  },
  { key: 'thumbPanZone', section: 'Styrsystem', label: 'Panorera med höger tumme: ytans bredd', type: 'range', min: 0, max: 0.5, step: 0.01, default: 0.33, help: 'Som Google Maps: dra ett finger i högra delen av skärmen så följer kartan fingret. Andel av skärmens bredd från höger kant (0 = av, då ritar ett finger box överallt). Tryck i ytan markerar och ger order som vanligt. Box dras i resten av skärmen.' },
  { key: 'thumbPanGain', section: 'Styrsystem', label: 'Panorera med höger tumme: förstärkning', type: 'range', min: 1, max: 5, step: 0.1, default: 2, unit: '×', help: 'Kameran flyttas så här många gånger längre än tummen. 1 = kartan följer tummen exakt.' },
  { key: 'panGain', section: 'Styrsystem', label: 'Panorering: förstärkning', type: 'range', min: 1, max: 6, step: 0.1, default: 2.5, unit: '×', help: 'Kameran flyttas så här många gånger längre än fingret. 1 = kartan följer fingret exakt.' },
  {
    key: 'panDirection', section: 'Styrsystem', label: 'Panorering: riktning', type: 'select', default: 'map',
    options: [
      { value: 'map', label: 'Dra kartan (som Google Maps)' },
      { value: 'camera', label: 'Omvänd: tummen upp = kameran upp' },
      { value: 'cameraY', label: 'Omvänd bara upp och ner' },
    ],
    help: 'Dra kartan: kartan följer tummen, så kameran åker åt andra hållet. Omvänd: kameran åker dit du drar. Gäller höger tumme och två fingrar, även när kartan glider efteråt. Joysticken och kantscroll påverkas inte.',
  },
  { key: 'panInertia', section: 'Styrsystem', label: 'Kartan glider efter panorering', type: 'toggle', default: true, help: 'Direkt-läget. Ett tryck när kartan glider bromsar bara.' },
  { key: 'glideMinSpeed', section: 'Styrsystem', label: 'Glidning: minsta snärt', type: 'range', min: 0, max: 2500, step: 50, default: 800, unit: 'px/s', help: 'Fingret måste röra sig minst så här snabbt när det lyfts för att kartan ska glida. Lugna justeringar (t.ex. centrera över stadshuset) stannar exakt där du släpper.' },
  { key: 'glideStrength', section: 'Styrsystem', label: 'Glidning: styrka', type: 'range', min: 0.2, max: 1.5, step: 0.05, default: 0.7, unit: '×', help: 'Glidningens starthastighet jämfört med hur fort kartan rörde sig när fingret lyftes.' },
  { key: 'glideMaxSpeed', section: 'Styrsystem', label: 'Glidning: högsta fart', type: 'range', min: 10, max: 150, step: 5, default: 50, unit: 'rutor/s', help: 'Tak för glidningen, så att en snabb snärt aldrig skickar kameran över halva kartan.' },
  { key: 'panFriction', section: 'Styrsystem', label: 'Hur snabbt glidningen stannar', type: 'range', min: 1, max: 12, step: 0.5, default: 5 },
  { key: 'panAnchorSlop', section: 'Styrsystem', label: 'Ankartumme: tillåten darrning', type: 'range', min: 0, max: 20, step: 1, default: 6, unit: 'px', help: 'En tumme som vilat en kort stund räknas som ankare: dess små rörelser inom denna radie flyttar inte kartan. Den andra tummen styr då ensam med full fart.' },
  { key: 'doubleTapTime', section: 'Styrsystem', label: 'Dubbeltryck: max tid mellan trycken', type: 'range', min: 0.2, max: 0.6, step: 0.05, default: 0.35, unit: 's', help: 'Dubbeltryck på en egen enhet markerar alla av samma typ som syns på skärmen.' },
  { key: 'ghostOffset', section: 'Styrsystem', label: 'Spökbyggnad ovanför fingret', type: 'range', min: 0, max: 140, step: 5, default: 70, unit: 'px', help: 'Direkt-läget: när du drar spökbyggnaden hamnar den så här högt ovanför fingret, så att fingret inte skymmer.' },

  // --- Ljud ---
  { key: 'soundOn', section: 'Ljud', label: 'Ljud', type: 'toggle', default: true, help: 'Telefonens ljudlösa läge gäller också: hörs inget, kolla knappen på sidan. Din egen musik fortsätter spela.' },
  { key: 'soundVolume', section: 'Ljud', label: 'Volym', type: 'range', min: 0, max: 100, step: 5, default: 70, unit: '%' },
  { key: 'soundFight', section: 'Ljud', label: 'Strid', type: 'range', min: 0, max: 100, step: 5, default: 100, unit: '%', help: 'Vapen, skott, träffar och fallna.' },
  { key: 'soundWork', section: 'Ljud', label: 'Arbete och byggnader', type: 'range', min: 0, max: 100, step: 5, default: 90, unit: '%', help: 'Hugg, hackor, hammare, lämnat byte, färdiga byggen och portar.' },
  { key: 'soundCrowd', section: 'Ljud', label: 'Många arbetar: dämpa varje slag', type: 'range', min: 0, max: 100, step: 5, default: 30, unit: '%', help: 'Ju fler som hugger och hamrar i bild, desto svagare hörs varje slag. 0 = alla slag lika starka.' },
  { key: 'soundMove', section: 'Ljud', label: 'Steg, hovar och hjul', type: 'range', min: 0, max: 100, step: 5, default: 80, unit: '%' },
  { key: 'soundUi', section: 'Ljud', label: 'Knappar, markering och ordrar', type: 'range', min: 0, max: 100, step: 5, default: 90, unit: '%' },
  { key: 'soundAlerts', section: 'Ljud', label: 'Varningar och fanfarer', type: 'range', min: 0, max: 100, step: 5, default: 100, unit: '%', help: 'Horn när du blir anfallen, ny epok, klar uppgradering, reliker.' },
  { key: 'soundAmbience', section: 'Ljud', label: 'Fåglar, vind och djur', type: 'range', min: 0, max: 100, step: 5, default: 80, unit: '%' },
  { key: 'soundReach', section: 'Ljud', label: 'Hörs utanför skärmen', type: 'range', min: 0, max: 20, step: 1, default: 6, unit: 'rutor', help: 'Ljuden tonar bort så här långt utanför bilden. 0 = bara det som syns hörs, som i AoE2.' },

  // --- Kantscroll (styrsystemet Kantscroll; spökbyggnaden scrollar vid kanten i båda direkt-lägena) ---
  { key: 'edgeWidth', section: 'Kantscroll', label: 'Kantzonens bredd', type: 'range', min: 20, max: 120, step: 2, default: 50, unit: 'px' },
  { key: 'edgeDelay', section: 'Kantscroll', label: 'Väntetid innan kameran åker', type: 'range', min: 0, max: 0.6, step: 0.05, default: 0.15, unit: 's', help: 'Så att ett snabbt tryck vid kanten fortfarande markerar, och en box kan dras från kanten.' },
  { key: 'edgeSpeed', section: 'Kantscroll', label: 'Fart', type: 'range', min: 5, max: 80, step: 1, default: 24, unit: 'rutor/s', help: 'Farten längst ut vid kanten. Vid kantzonens inre gräns är den hälften.' },
  { key: 'edgeRamp', section: 'Kantscroll', label: 'Uppstart', type: 'range', min: 0, max: 1, step: 0.05, default: 0.25, unit: 's', help: 'Hur lång tid det tar att nå full fart, så att kameran inte rycker igång.' },
  {
    // Ny nyckel (var edgeDirection) så att AoE2-läget blir standard även om gamla inställningar finns sparade.
    key: 'edgeDir', section: 'Kantscroll', label: 'Riktning', type: 'select', default: 'axis',
    options: [
      { value: 'axis', label: 'Som AoE2: rakt åt kantens håll, hörn = diagonalt' },
      { value: 'free', label: 'Fri: från skärmens mitt mot fingret' },
    ],
  },
  { key: 'edgeCorner', section: 'Kantscroll', label: 'Hörnens storlek', type: 'range', min: 20, max: 200, step: 5, default: 90, unit: 'px', help: 'AoE2-läget: så här nära ett hörn (längs kanten) blir det diagonalt. Annars går kameran rakt åt kantens håll.' },
  { key: 'edgeGhost', section: 'Kantscroll', label: 'Scrolla när spökbyggnaden dras mot kanten', type: 'toggle', default: true },

  // --- Kamera ---
  { key: 'camZoom', section: 'Kamera', label: 'Kamerazoom', type: 'range', min: 50, max: 200, step: 5, default: 100, unit: '%', help: 'Dra åt höger = närmare, åt vänster = längre bort. Lägsta zoom 50 % (52 rutor på bredden), standard 100 % (26 rutor), max zoom 200 % (13 rutor).' },
  { key: 'camPitch', section: 'Kamera', label: 'Kameravinkel', type: 'range', min: 35, max: 85, step: 1, default: 55, unit: '°' },

  // --- Joystick ---
  {
    key: 'camMode', section: 'Joystick', label: 'Joystick-läge (korshår)', type: 'select', default: 'proportional',
    options: [
      { value: 'constant', label: 'Konstant hastighet' },
      { value: 'proportional', label: 'Snabbare ju längre ut' },
    ],
    help: 'Konstant: bara riktningen räknas. Proportionell: hastigheten följer hur långt ut du drar.',
  },
  { key: 'camMaxSpeed', section: 'Joystick', label: 'Panoreringshastighet', type: 'range', min: 4, max: 80, step: 1, default: 28, unit: 'rutor/s', help: 'Hur fort kameran åker när joysticken är helt utdragen. Högre = snabbare.' },
  { key: 'camCurve', section: 'Joystick', label: 'Kurva (proportionell)', type: 'range', min: 0.5, max: 3, step: 0.1, default: 1.6, help: '1 = linjär. Högre = långsamt nära mitten, snabbt längst ut.' },
  { key: 'camSmoothing', section: 'Joystick', label: 'Mjukhet', type: 'range', min: 0, max: 0.4, step: 0.01, default: 0.08, unit: 's', help: 'Hur lång tid kameran tar att nå full fart och att stanna. 0 = direkt.' },
  {
    key: 'joyPlacement', section: 'Joystick', label: 'Placering', type: 'select', default: 'floating',
    options: [
      { value: 'floating', label: 'Flytande (där tummen landar)' },
      { value: 'fixed', label: 'Fast position' },
    ],
  },
  { key: 'joyRadius', section: 'Joystick', label: 'Radie', type: 'range', min: 30, max: 120, step: 1, default: 60, unit: 'px' },
  { key: 'joyDeadzone', section: 'Joystick', label: 'Dödzon', type: 'range', min: 0, max: 0.5, step: 0.01, default: 0.12, help: 'Andel av radien där inget händer.' },
  { key: 'joyZoneWidth', section: 'Joystick', label: 'Joystickytans bredd', type: 'range', min: 0.25, max: 0.6, step: 0.01, default: 0.4, help: 'Andel av skärmens bredd, räknat från höger kant.' },
  { key: 'joyHaptics', section: 'Joystick', label: 'Vibration vid start', type: 'toggle', default: true, help: 'Fungerar bara på Android.' },

  { key: 'joyTapOrder', section: 'Joystick', label: 'Snabbt tryck på joystickytan = order', type: 'toggle', default: true },

  // --- Zoner ---
  { key: 'zoneHeight', section: 'Zoner', label: 'Tumzonernas höjd', type: 'range', min: 0.3, max: 1, step: 0.01, default: 0.7, help: 'Andel av skärmens höjd, räknat nerifrån. Gäller både box-ytan och joystickytan. Ovanför zonerna fungerar direkta tryck.' },
  { key: 'padWidth', section: 'Zoner', label: 'Box-ytans bredd', type: 'range', min: 0.2, max: 0.5, step: 0.01, default: 0.36, help: 'Andel av skärmens bredd, räknat från vänster kant.' },

  // --- Markering ---
  { key: 'directBoxGain', section: 'Markering', label: 'Box: förstärkning', type: 'range', min: 1, max: 4, step: 0.1, default: 1, unit: '×', help: 'Boxens hörn flyttas så här många gånger längre än fingret – jämnt, ingen acceleration. 1 = boxen följer fingret exakt. Högre = stora boxar med en kort tumrörelse.' },
  {
    key: 'boxMode', section: 'Markering', label: 'Box-läge', type: 'select', default: 'corner',
    options: [
      { value: 'corner', label: 'Hörn: ena hörnet på korshåret' },
      { value: 'centered', label: 'Centrerad: växer runt korshåret' },
    ],
  },
  { key: 'boxGain', section: 'Markering', label: 'Förstärkning', type: 'range', min: 1, max: 5, step: 0.1, default: 2.5, help: 'Hur många pixlar boxen växer per pixel tummen rör sig.' },
  { key: 'boxWorldAnchor', section: 'Markering', label: 'Lås boxens start i världen', type: 'toggle', default: true, help: 'Hörn-läget: startpunkten sitter fast på marken, så boxen växer när du flyttar kameran med höger tumme.' },
  { key: 'doubleTapVillagerBox', section: 'Markering', label: 'Dubbeltryck + box = bara villagers', type: 'toggle', default: true, help: 'Med inget markerat: dubbeltryck och dra direkt en box. Den tar bara villagers, soldaterna i den lämnas i fred. Boxen blir gul och streckad. Är något markerat, avmarkera först (tryck med vänster tumme). Hur snabbt det måste gå: Styrsystem → Dubbeltryck: max tid mellan trycken.' },
  { key: 'boxSoldierPriority', section: 'Markering', label: 'Prioritera soldater', type: 'toggle', default: true, help: 'Om boxen innehåller både soldater och villagers väljs bara soldaterna.' },
  {
    key: 'padTapAction', section: 'Markering', label: 'Snabbt tryck på box-ytan', type: 'select', default: 'smart',
    options: [
      { value: 'smart', label: 'Som joysticken: order (Gå) när något är markerat, annars markera under korshåret' },
      { value: 'select', label: 'Markera det under korshåret' },
      { value: 'deselect', label: 'Avmarkera' },
      { value: 'order', label: 'Ge order (dubbeltryck avmarkerar)' },
    ],
    help: 'Gäller bara när Vänster tumme: tryck = avmarkera är av. Korshårsläget. Standard: vänster tumme ger order (Gå, Anfall, Samla …) precis som ett tryck på joystickytan, så båda tummarna kan ge order; utan markering markerar trycket det under korshåret. Ett tryck rakt på en egen enhet markerar den alltid. "Markera": trycket markerar alltid det under korshåret.',
  },
  { key: 'thumbTapSelect', section: 'Markering', label: 'Korshårsläget: tryck på enhet/byggnad markerar (båda tummarna)', type: 'toggle', default: true, help: 'Ett snabbt tryck rakt på en egen enhet eller byggnad markerar den, både på box-ytan och joystickytan (med villagers markerade gäller tryck på ofärdiga byggen och åkrar villagerna). Dubbeltryck markerar alla av samma sort på skärmen. Annars gäller ytornas vanliga tryck.' },
  { key: 'crosshairOnlySelect', section: 'Markering', label: 'Korshårsläget: markera bara med korshåret', type: 'toggle', default: true, help: 'Tryck på kartan eller med tummarna markerar aldrig en enhet eller byggnad som råkar ligga under fingret – bara korshåret markerar (tryck på box- eller joystickytan), och boxen markerar enheter. Trycket gäller i stället marken (order eller samlingsplats). Av = som förut.' },
  { key: 'leftTapDeselect', section: 'Markering', label: 'Vänster tumme: tryck = avmarkera', type: 'toggle', default: true, help: 'Ett snabbt tryck med vänster tumme (skärmens vänstra del, i korshårslägena box-ytan) avmarkerar i stället för att ge order. Spökbyggnaden eller stadshuspanelen stängs först. Är inget markerat markerar trycket som vanligt. Ordrar ges med höger tumme. Av = båda tummarna ger order, och ⊘ Avmarkera finns i åtgärdsfältet.' },
  { key: 'leftHoldQueue', section: 'Markering', label: 'Håll vänster tumme = kö (som shift)', type: 'toggle', default: true, help: 'Håll vänster tumme stilla på skärmens vänstra del och tryck med höger: ordrar, byggen och placeringar läggs sist i kön, som shift i AoE2. "⇧ Kö" syns vid tummen. Drar höger tumme panoreras kartan som vanligt.' },
  { key: 'leftThumbZone', section: 'Markering', label: 'Vänster tummes yta: bredd', type: 'range', min: 0.15, max: 0.5, step: 0.01, default: 0.35, help: 'Andel av skärmens bredd från vänster kant där ett tryck räknas som vänster tumme. I korshårslägena gäller box-ytans bredd.' },
  { key: 'padBoxMin', section: 'Markering', label: 'Box-ytan: minsta drag för en box', type: 'range', min: 6, max: 60, step: 2, default: 20, unit: 'px', help: 'Tummen måste dras minst så här långt för att det ska bli en box. Kortare = ett tryck (markera under korshåret).' },

  // --- Ordrar ---
  { key: 'tapMaxTime', section: 'Ordrar', label: 'Max tid för ett snabbt tryck', type: 'range', min: 0.15, max: 0.6, step: 0.05, default: 0.3, unit: 's', help: 'Gäller tryck på joystickytan, box-ytan och kartan. Längre = tryck som varar längre räknas ändå som tryck.' },
  { key: 'buildingAimAssist', section: 'Ordrar', label: 'Sikthjälp för byggnader', type: 'range', min: 0, max: 40, step: 2, default: 10, unit: 'px', help: 'Hur nära byggnadens modell (tak och väggar, inte bara marken) korshåret eller trycket får vara för att markera den.' },
  { key: 'aimAssist', section: 'Ordrar', label: 'Sikthjälp (radie runt korshåret)', type: 'range', min: 0, max: 80, step: 2, default: 36, unit: 'px', help: 'Hur nära korshåret en fiende måste vara för att räknas som mål.' },
  {
    // Ny nyckel (var groundTapMode, groundTap, groundOrder) så att den nya standarden gäller även om gamla inställningar finns sparade.
    key: 'groundTapOrder', section: 'Ordrar', label: 'Tryck på marken (soldater)', type: 'select', default: 'move',
    help: 'Gå: enheterna lämnar en strid och ignorerar fiender på vägen – håll för anfall-gå. Smart: anfall-gå, men trycker du bakom enheterna (bort från närmaste fiende) blir det reträtt.',
    options: [
      { value: 'move', label: 'Gå (ignorera fiender) – håll = anfall-gå' },
      { value: 'smart', label: 'Smart (anfall-gå, reträtt bakåt)' },
      { value: 'attackMove', label: 'Alltid anfall-gå' },
    ],
  },
  { key: 'holdAttack', section: 'Ordrar', label: 'Håll på marken = anfall-gå', type: 'toggle', default: true, help: 'Direkt-läget, när soldater är markerade. Håll fingret stilla tills animationen är klar. Håller du på en fiende blir det anfall.' },
  { key: 'holdAttackTime', section: 'Ordrar', label: 'Hålltid för anfall-gå', type: 'range', min: 0.25, max: 1, step: 0.05, default: 0.45, unit: 's', help: 'Drar du fingret innan dess blir det en box som vanligt. Gäller också håll på box-ytan i korshårslägena.' },
  { key: 'crossHoldAttack', section: 'Ordrar', label: 'Håll på box-ytan = anfall-gå', type: 'toggle', default: true, help: 'Med Håll vänster tumme = kö på gäller det bara panoreringsytan; i Joystick med korshår finns i stället knappen Anfall-gå. Korshårslägena, när soldater är markerade: håll tummen stilla på box-ytan (eller i panoreringsytan i Korshår + panorera) tills animationen vid korshåret är klar = anfall-gå till korshåret. Står en fiende under korshåret blir det anfall. Ett snabbt tryck är som förut en vanlig Gå-order.' },
  {
    key: 'holdStyle', section: 'Ordrar', label: 'Animation för håll', type: 'select', default: 'lockon',
    help: 'Ritas runt eller ovanför fingret så att tummen inte skymmer den.',
    options: [
      { value: 'lockon', label: 'Sikte (hörn som dras ihop)' },
      { value: 'swords', label: '⚔️ ovanför fingret med stapel' },
      { value: 'ring', label: 'Ring (stor, runt tummen)' },
    ],
  },
  { key: 'retreatAngle', section: 'Ordrar', label: 'Smart: reträttvinkel', type: 'range', min: 45, max: 150, step: 5, default: 95, unit: '°', help: 'Smart tryck: pekar trycket mer än så här många grader bort från närmaste fiende blir det reträtt. 90° = allt bakom enheterna.' },
  { key: 'retreatEnemyRadius', section: 'Ordrar', label: 'Smart: fiender inom', type: 'range', min: 4, max: 20, step: 1, default: 10, unit: 'rutor', help: 'Bara fiender som laget ser och som är så här nära gruppen räknas. Inga fiender nära = alltid anfall-gå.' },
  { key: 'followSmoothing', section: 'Ordrar', label: 'Följ-läge: mjukhet', type: 'range', min: 0, max: 1, step: 0.05, default: 0.25, unit: 's', help: '🎥 Följ: hur mjukt kameran glider efter enheterna. 0 = låst på dem. Panorerar du själv slutar följet.' },
  { key: 'directTaps', section: 'Ordrar', label: 'Direkta tryck på kartan', type: 'toggle', default: true, help: 'Tryck ovanför tumzonerna: egen enhet = markera, fiende = anfall, mark = gå dit.' },
  { key: 'waypointLines', section: 'Ordrar', label: 'Visa köade ordrar', type: 'toggle', default: true, help: 'Linjer och prickar från markerade enheter genom deras köade mål.' },
  { key: 'orderHaptics', section: 'Ordrar', label: 'Vibration vid order', type: 'toggle', default: true, help: 'Fungerar bara på Android.' },

  // --- Byggande ---
  { key: 'cancelButtons', section: 'Byggande', label: 'Avbryt-knapp ovanför byggen', type: 'toggle', default: true, help: 'En liten ✕ svävar ovanför varje egen byggnad som inte är färdig.' },
  { key: 'cancelConfirm', section: 'Byggande', label: 'Avbryt kräver två tryck', type: 'toggle', default: false, help: 'Första trycket gör knappen röd, andra trycket (inom 2 s) avbryter. Skydd mot misstag.' },
  {
    key: 'buildMenuStyle', section: 'Byggande', label: 'Byggmeny (korshårsläget)', type: 'select', default: 'fan', help: 'I direkt-läget är byggmenyn alltid en rad ovanför åtgärdsfältet.',
    options: [
      { value: 'fan', label: 'Solfjäder' },
      { value: 'grid', label: 'Rad med knappar' },
    ],
  },
  { key: 'deleteConfirm', section: 'Byggande', label: 'Riv kräver två tryck', type: 'toggle', default: true, help: 'Markera en egen byggnad och tryck 🗑️ Riv. Första trycket gör knappen röd, andra (inom 2 s) river.' },
  { key: 'ghostSnap', section: 'Byggande', label: 'Snäpp till närmaste lediga plats', type: 'toggle', default: true, help: 'Hamnar spökbyggnaden där den inte får stå (i skogen, på en annan byggnad) flyttas den till närmaste plats där den får stå. Avlämningsbyggnader (sågverk, gruvläger, kvarn) dras helst mot sin resurs.' },
  { key: 'ghostSnapRadius', section: 'Byggande', label: 'Snäpp: sök inom', type: 'range', min: 1, max: 8, step: 1, default: 4, unit: 'rutor' },
  { key: 'farmSpread', section: 'Byggande', label: 'Åkrar i rad: en villager stannar per åker', type: 'toggle', default: true, help: 'Placerar du flera åkrar med flera villagers markerade bygger alla den första tillsammans. En stannar och odlar den, resten går vidare till nästa åker. Blir det villagers över står de lediga när alla åkrar är byggda.' },
  { key: 'buildReach', section: 'Byggande', label: 'Avstånd till grunden när man bygger', type: 'range', min: 0, max: 0.5, step: 0.05, default: 0, unit: 'rutor', help: '0 = villagers står alldeles intill grunden när de bygger och lagar. Högre = de stannar en bit ifrån.' },
  { key: 'buildDropOff', section: 'Byggande', label: 'Lämna lasten när bygget är klart', type: 'toggle', default: true, help: 'Bygger villagers en kvarn, ett sågverk, ett gruvläger, ett stadshus eller en åker lämnar de allt de bär direkt när den är klar, oavsett sort. Av: lasten behålls och går förlorad om de börjar samla något annat.' },
  { key: 'autoBuildRadius', section: 'Byggande', label: 'Fortsätt bygga nästa ofärdiga bygge inom', type: 'range', min: 0, max: 20, step: 1, default: 10, unit: 'rutor', help: 'När en villager byggt klart en byggnad fortsätter den automatiskt på närmaste egna ofärdiga bygge inom så här många rutor (som i AoE2). 0 = av.' },
  { key: 'leftThumbPlace', section: 'Byggande', label: 'Vänster tumme placerar vid korshåret', type: 'toggle', default: false, help: 'Av = vänster tumme avbryter placeringen (som avmarkera), höger tumme placerar. På: Korshårslägena: medan du placerar en byggnad placerar ett tryck var som helst på vänstra halvan byggnaden där korshåret är (som högra tummen). Trycket får vara långsamt och glida lite – det blir ingen box.' },
  { key: 'leftThumbPlaceMove', section: 'Byggande', label: 'Vänster tumme: får glida', type: 'range', min: 10, max: 80, step: 5, default: 40, unit: 'px', help: 'Glider tummen längre än så räknas det inte som ett tryck (ingen placering).' },
  { key: 'ghostRepeat', section: 'Byggande', label: 'Fortsätt placera samma byggnad', type: 'toggle', default: true, help: 'Spökbyggnaden ligger kvar efter placering tills du trycker ✕.' },

  // --- Tempo ---
  { key: 'tempoMove', section: 'Tempo', label: 'Gånghastighet', type: 'range', min: 0.2, max: 1.5, step: 0.05, default: 0.6, unit: '×', help: 'Alla enheters fart. 1 = de ursprungliga värdena (snabbare än AoE2).' },
  { key: 'treeFellHits', section: 'Tempo', label: 'Fälla träd: antal hugg', type: 'range', min: 1, max: 6, step: 1, default: 2, help: 'Ett träd måste fällas innan det går att hugga trä (som i AoE2). Det fällda trädet ligger kvar och blockerar inte. Stod det för sig självt försvinner det om man bygger över det (se Byggande).' },
  { key: 'loneTreeMax', section: 'Byggande', label: 'Bygga över fällda träd: högst så stor trädgrupp', type: 'range', min: 0, max: 10, step: 1, default: 3, unit: 'träd', help: 'Ett fällt träd som stod för sig självt (eller i en grupp med högst så många träd) försvinner om du bygger över det. Fällda träd i en skogsdunge ligger kvar tills träet är slut och går inte att bygga över. 0 = inga fällda träd går att bygga över.' },
  { key: 'relicGold', section: 'Tempo', label: 'Reliker: guld per sekund', type: 'range', min: 0.25, max: 3, step: 0.25, default: 1, unit: '🪙/s', help: 'Per relik i ett kloster. AoE2 DE ger 0,5 guld/s, men ekonomin här går ungefär dubbelt så fort, så 1 ger samma vikt.' },
  { key: 'relicAutoDeliver', section: 'Ordrar', label: 'Munken bär reliken till klostret själv', type: 'toggle', default: true, help: 'När munken tagit upp en relik går den direkt till närmaste kloster. Av: munken stannar med reliken tills du trycker på klostret.' },
  { key: 'treeChopTime', section: 'Tempo', label: 'Fälla träd: tid per hugg', type: 'range', min: 0.2, max: 3, step: 0.1, default: 0.9, unit: 's', help: 'Före insamlingstempot. Flera villagers på samma träd fäller det fortare.' },
  { key: 'tempoGather', section: 'Tempo', label: 'Insamlingstakt', type: 'range', min: 0.2, max: 1.5, step: 0.05, default: 0.55, unit: '×' },
  { key: 'gatherSpotsTree', section: 'Tempo', label: 'Villagers per träd (högst)', type: 'range', min: 1, max: 8, step: 1, default: 8, help: 'Varje villager står på en egen plats intill trädet, två per fri sida. Är det fullt tar den ett annat i närheten.' },
  { key: 'gatherSpotsNode', section: 'Tempo', label: 'Villagers per bärbuske, guld och sten (högst)', type: 'range', min: 1, max: 8, step: 1, default: 8, help: 'Två per fri sida.' },
  { key: 'gatherSpotsCarcass', section: 'Tempo', label: 'Villagers per dött djur (högst)', type: 'range', min: 1, max: 7, step: 1, default: 7, help: 'Det får plats 6 runt ett får eller en hjort och 7 runt ett vildsvin.' },
  { key: 'gatherWait', section: 'Tempo', label: 'Fullt runt resursen: letar så länge', type: 'range', min: 0, max: 10, step: 0.5, default: 2, unit: 's', help: 'Är alla platser upptagna, eller går det inte att komma fram, tar villagern en likadan resurs i närheten. Finns ingen letar den så här länge efter en plats och blir sedan ledig (💤).' },
  { key: 'gatherSearch', section: 'Tempo', label: 'Fullt eller slut: letar en likadan inom', type: 'range', min: 7, max: 30, step: 1, default: 16, unit: 'rutor', help: 'Villagern tar helst en likadan resurs inom 7 rutor. Är det fullt där också går den så här långt, men bara dit du redan har utforskat och där inga fiendesoldater syns.' },
  { key: 'tempoDamage', section: 'Tempo', label: 'Skada i strid', type: 'range', min: 0.2, max: 1.5, step: 0.05, default: 0.5, unit: '×', help: 'Lägre = enheter tål mer och striderna tar längre tid. Kontringarna är desamma.' },
  { key: 'meleeStrikeDelay', section: 'Tempo', label: 'Närstrid: slagets längd', type: 'range', min: 0, max: 0.6, step: 0.05, default: 0.2, unit: 's', help: 'Tid från att ett närstridsslag börjar tills skadan landar. Slaget fullföljs alltid: skadan landar även om målet hunnit gå ur räckhåll. 0 = skadan direkt.' },
  { key: 'meleeStand', section: 'Tempo', label: 'Närstrid: står stilla under slaget', type: 'range', min: 0, max: 1.5, step: 0.05, default: 0.65, unit: 's', help: 'Så länge står en närstridare stilla från att slaget börjar, så att skyttar hinner undan mellan slagen. 0,65 = hela animationen. Skadan räknas ändå, även om målet går, men inte om det hinner in i en byggnad.' },
  { key: 'meleeStick', section: 'Tempo', label: 'Närstrid: följ målet mellan slagen', type: 'toggle', default: true, help: 'När slaget är klart går närstridsenheten efter ett mål som rör sig i stället för att stå still, så att den hinner slå igen.' },
  { key: 'tempoBuild', section: 'Tempo', label: 'Byggtakt', type: 'range', min: 0.2, max: 1.5, step: 0.05, default: 0.4, unit: '×', help: '0,4 = ett hus tar 20 s för en villager (i stället för 8 s).' },
  { key: 'buildCrew', section: 'Tempo', label: 'Varje extra byggare ger', type: 'range', min: 0, max: 100, step: 1, default: 33, unit: '%', help: 'Jämfört med den första byggaren. 33 % som i AoE2: två bygger 1,33 gånger så fort, fyra dubbelt så fort. 100 % = dubbelt så många bygger dubbelt så fort.' },
  { key: 'tempoTrain', section: 'Tempo', label: 'Tränings- och forskningstakt', type: 'range', min: 0.2, max: 1.5, step: 0.05, default: 0.75, unit: '×', help: '0,75 = en villager tar 16 s.' },

  // --- Rivning och belägring ---
  { key: 'structureDamage', section: 'Rivning och belägring', label: 'Byggnader kan förstöras', type: 'toggle', default: true, help: 'Som i AoE2: alla byggnader och stadshus har hälsa och kan rivas av fienden och lagas av villagers. Av = byggnader går inte att skada (som förut).' },
  { key: 'structureDamageRate', section: 'Rivning och belägring', label: 'Skada mot byggnader', type: 'range', min: 0.25, max: 4, step: 0.25, default: 1, unit: '×', help: '1 = samma skada per slag som i AoE2 DE. Högre = byggnader rivs snabbare.' },
  { key: 'repairRate', section: 'Rivning och belägring', label: 'Lagning: takt', type: 'range', min: 0.25, max: 4, step: 0.25, default: 1, unit: '×', help: '1 = en villager lagar 12,5 hälsa per sekund (som i AoE2 DE), en till ger hälften så mycket till. En hel lagning kostar hälften av vad byggnaden kostade.' },
  { key: 'autoRaze', section: 'Rivning och belägring', label: 'Anfall-gå river byggnader', type: 'toggle', default: true, help: 'När inga fiender finns i närheten river soldaterna fiendens byggnader på vägen, fortsätter på nästa i närheten, och slår sig igenom murar som stänger vägen. Av = de river bara det du pekar på.' },
  { key: 'arrowsMiss', section: 'Rivning och belägring', label: 'Pilar kan missa mål som rör sig', type: 'toggle', default: true, help: 'Som i AoE2: pilarna siktar på platsen där målet stod, tills Siktlära är framforskad i akademin. Den som står still träffas alltid. Av = pilar träffar alltid.' },
  { key: 'trebuchetPack', section: 'Rivning och belägring', label: 'Blida: tid att ställa upp och packa ihop', type: 'range', min: 0, max: 12, step: 0.5, default: 5, unit: 's', help: 'Uppställd skjuter blidan men kan inte flytta sig. Ihoppackad åker den men kan inte skjuta. Samma tid åt båda hållen.' },
  { key: 'stoneSize', section: 'Rivning och belägring', label: 'Stenarnas storlek i luften', type: 'range', min: 0.5, max: 2, step: 0.05, default: 1, unit: '×', help: 'Katapultens och blidans stenar. Påverkar bara utseendet.' },
  { key: 'cannonTowerDamage', section: 'Rivning och belägring', label: 'Kanontorn: skada per skott', type: 'range', min: 20, max: 200, step: 5, default: 120, help: 'AoE2 DE: 120. Skalas inte ner av stridstempot.' },
  { key: 'cannonTowerRange', section: 'Rivning och belägring', label: 'Kanontorn: räckvidd', type: 'range', min: 4, max: 14, step: 0.5, default: 8, unit: 'rutor' },
  { key: 'cannonTowerReload', section: 'Rivning och belägring', label: 'Kanontorn: tid mellan skotten', type: 'range', min: 1, max: 10, step: 0.5, default: 6, unit: 's' },
  { key: 'structureFire', section: 'Rivning och belägring', label: 'Rök och eld på skadade byggnader', type: 'toggle', default: true },
  { key: 'fireSize', section: 'Rivning och belägring', label: 'Eldens storlek', type: 'range', min: 0.5, max: 2, step: 0.1, default: 1, unit: '×', help: 'Lågor, gnistor och rök på skadade byggnader.' },
  { key: 'structureHoles', section: 'Rivning och belägring', label: 'Hål i skadade byggnader', type: 'toggle', default: true, help: 'Pannor och stenar lossnar, väggar och tak får hål med förkolnade bjälkar, sot och bråte. Fler och större hål ju mindre hälsa som är kvar.' },

  // --- Munkar ---
  { key: 'monkConvertRange', section: 'Munkar', label: 'Omvändning: räckvidd', type: 'range', min: 3, max: 15, step: 0.5, default: 9, unit: 'rutor', help: 'AoE2 DE: 9. Boktryck ger 3 till.' },
  { key: 'monkPrayer', section: 'Munkar', label: 'Omvändning: tid per bön', type: 'range', min: 0.2, max: 1.5, step: 0.05, default: 0.6, unit: 's', help: 'En fiende omvänds efter 5–9 böner (slumpen avgör när). 0,6 = 3–5,5 sekunder.' },
  { key: 'monkFaith', section: 'Munkar', label: 'Tro: tid tills munken kan omvända igen', type: 'range', min: 5, max: 90, step: 1, default: 31, unit: 's', help: 'AoE2 DE: 62 s, men tempot här är ungefär dubbelt. Handskrifter gör det snabbare.' },
  { key: 'monkHeal', section: 'Munkar', label: 'Läkning: hälsa per sekund', type: 'range', min: 0.5, max: 10, step: 0.5, default: 2.5, unit: '/s' },
  { key: 'monkHealSeek', section: 'Munkar', label: 'Läkning: ledig munk hjälper sårade inom', type: 'range', min: 0, max: 15, step: 1, default: 7, unit: 'rutor', help: '0 = munken helar bara den du pekar på.' },
  { key: 'monkAutoConvert', section: 'Munkar', label: 'Lediga munkar omvänder själva', type: 'toggle', default: false, help: 'Som i AoE2: av. Då omvänder munken bara det du pekar på. På: en ledig munk börjar omvända fiender som kommer inom räckhåll.' },
  { key: 'monkFaithBar', section: 'Munkar', label: 'Visa trons stapel över munken', type: 'toggle', default: true, help: 'En smal guldstapel ovanför hälsan: full = munken kan omvända.' },
  { key: 'shelterHeal', section: 'Munkar', label: 'Läkning i skydd', type: 'range', min: 0, max: 2, step: 0.05, default: 0.2, unit: '/s', help: 'Enheter som söker skydd i stadshus och torn läker så här fort (dubbelt i borgen). Örtagård i klostret gör det sex gånger snabbare.' },

  // --- Stadshus ---
  { key: 'farmAutoReseed', section: 'Stadshus', label: 'Så om åkrar automatiskt', type: 'toggle', default: true, help: 'När en åker är slut sås den om för 60 trä och bonden bygger upp den igen (som i AoE2 DE). Räcker inte träet, eller är detta av, försvinner åkern.' },
  { key: 'tcAutoStart', section: 'Stadshus', label: 'Auto-produktion från start', type: 'toggle', default: true, help: 'Stadshuset tränar villagers automatiskt (en i taget när kön är tom, det finns mat och plats). Slå av/på per stadshus med 🔁 Auto. Gäller nästa nya spel.' },
  { key: 'tcArrowsMax', section: 'Stadshus', label: 'Pilar: högst så många per salva', type: 'range', min: 0, max: 15, step: 1, default: 10, help: 'Stadshuset skjuter en pil per villager som söker skydd inne (som i AoE2), upp till så här många. Villagers utöver taket skyddas bara. 0 = stadshuset skjuter aldrig.' },
  { key: 'tcArrowsBase', section: 'Stadshus', label: 'Pilar: utan någon inne', type: 'range', min: 0, max: 3, step: 1, default: 0, help: 'Pilar per salva även när ingen är inne. Räknas in i taket.' },
  { key: 'tcArrowDamage', section: 'Stadshus', label: 'Pilar: skada per pil', type: 'range', min: 1, max: 20, step: 1, default: 8, help: 'Före målets pilrustning (skalas inte ner av stridstempot). Ingen minsta räckvidd.' },
  { key: 'tcArrowRange', section: 'Stadshus', label: 'Pilar: räckvidd', type: 'range', min: 3, max: 10, step: 0.5, default: 6, unit: 'rutor', help: 'Räknat från stadshusets vägg (ingen minsta räckvidd). AoE2: 6.' },
  { key: 'tcArrowReload', section: 'Stadshus', label: 'Pilar: tid mellan salvorna', type: 'range', min: 0.5, max: 4, step: 0.1, default: 2, unit: 's', help: 'AoE2: 2 s.' },
  { key: 'towerArrowsMax', section: 'Stadshus', label: 'Torn: högst så många pilar per salva', type: 'range', min: 0, max: 10, step: 1, default: 5, help: 'Färdiga torn skjuter även utan någon inne, plus en pil per villager inne upp till taket. 0 = torn skjuter aldrig.' },
  { key: 'towerArrowsBase', section: 'Stadshus', label: 'Torn: pilar utan någon inne', type: 'range', min: 0, max: 3, step: 1, default: 1, help: 'Pilar per salva från ett tomt torn (som i AoE2: 1). Räknas in i taket.' },
  { key: 'towerArrowDamage', section: 'Stadshus', label: 'Torn: skada per pil', type: 'range', min: 1, max: 20, step: 1, default: 8, help: 'Före målets pilrustning och smedjans piluppgraderingar (skalas inte ner av stridstempot). Ingen minsta räckvidd.' },
  { key: 'towerArrowRange', section: 'Stadshus', label: 'Torn: räckvidd', type: 'range', min: 4, max: 12, step: 0.5, default: 8, unit: 'rutor', help: 'Räknat från tornets vägg, före smedjans piluppgraderingar (ingen minsta räckvidd). AoE2: 8.' },
  { key: 'towerArrowReload', section: 'Stadshus', label: 'Torn: tid mellan salvorna', type: 'range', min: 0.5, max: 4, step: 0.1, default: 2, unit: 's', help: 'AoE2: 2 s.' },
  { key: 'castleArrowsMax', section: 'Stadshus', label: 'Borg: högst så många pilar per salva', type: 'range', min: 0, max: 25, step: 1, default: 21, help: 'Borgen skjuter även tom, plus en pil per villager inne upp till taket. AoE2: 21. 0 = borgen skjuter aldrig.' },
  { key: 'castleArrowsBase', section: 'Stadshus', label: 'Borg: pilar utan någon inne', type: 'range', min: 0, max: 10, step: 1, default: 5, help: 'AoE2: 5. Räknas in i taket.' },
  { key: 'castleArrowDamage', section: 'Stadshus', label: 'Borg: skada per pil', type: 'range', min: 1, max: 25, step: 1, default: 11, help: 'Före målets pilrustning och smedjans piluppgraderingar (skalas inte ner av stridstempot). AoE2: 11.' },
  { key: 'castleArrowRange', section: 'Stadshus', label: 'Borg: räckvidd', type: 'range', min: 4, max: 14, step: 0.5, default: 8, unit: 'rutor', help: 'Räknat från borgens vägg, före smedjans piluppgraderingar (ingen minsta räckvidd). AoE2: 8.' },
  { key: 'castleArrowReload', section: 'Stadshus', label: 'Borg: tid mellan salvorna', type: 'range', min: 0.5, max: 4, step: 0.1, default: 2, unit: 's', help: 'AoE2: 2 s.' },
  { key: 'aimPatience', section: 'Stadshus', label: 'Utpekat mål: minns så länge utom räckhåll', type: 'range', min: 0, max: 60, step: 5, default: 15, unit: 's', help: 'Markera ett stadshus med villagers inne, ett torn eller en borg och tryck på en fiende, ett vildsvin eller en hjort = pilarna går dit först. Är målet utom räckhåll väntar byggnaden så här länge på att det kommer nära och skjuter på andra så länge.' },
  { key: 'tcCardSize', section: 'Stadshus', label: 'TC-kortets storlek', type: 'range', min: 44, max: 130, step: 2, default: 88, unit: 'px' },
  { key: 'sideBtnSize', section: 'Stadshus', label: 'Små knappar bredvid TC-kortet', type: 'range', min: 32, max: 64, step: 2, default: 40, unit: 'px', help: 'Lediga villagers, armén, snabbvalen och korten för kasern, skyttebana och stall.' },
  { key: 'hotkeySlots', section: 'Stadshus', label: 'Snabbval: antal knappar', type: 'range', min: 0, max: 4, step: 1, default: 3, help: 'De grå knapparna 1, 2, 3 bredvid lediga villagers. Markera enheter och håll inne en knapp = enheterna sparas där. Tryck = markera dem, dubbeltryck = också kameran dit. 0 = inga.' },
  { key: 'hotkeyHoldTime', section: 'Stadshus', label: 'Snabbval: hur länge man håller för att spara', type: 'range', min: 0.2, max: 1, step: 0.05, default: 0.4, unit: 's' },
  { key: 'idleButton', section: 'Stadshus', label: 'Knapp för lediga villagers', type: 'toggle', default: true, help: 'Bredvid TC-kortet. Tryck = nästa lediga villager och kameran dit, håll inne = alla lediga. Siffran visar hur många som står still.' },
  { key: 'autoScoutStart', section: 'Stadshus', label: 'Autospana med första spejaren', type: 'toggle', default: false, help: 'Spejaren du börjar med går själv runt och utforskar kartan från start, närmast basen först. En egen order stänger av det. Knappen 🧭 Autospana på markerad spejare slår på det igen.' },
  { key: 'idleHoldTime', section: 'Stadshus', label: 'Lediga villagers: hur länge man håller för alla', type: 'range', min: 0.15, max: 0.8, step: 0.05, default: 0.25, unit: 's', help: 'Håll inne knappen så här länge för att markera alla lediga. Släpper du tidigare blir det nästa lediga villager. Blir det alla fast du bara ville trycka: öka tiden.' },
  { key: 'armyButton', section: 'Stadshus', label: 'Arméknapp', type: 'toggle', default: true, help: 'Under knappen för lediga villagers, vid TC-kortets nedre hörn. Tryck = markera alla soldater, dubbeltryck = markera och flytta kameran dit.' },
  { key: 'tcCards', section: 'Stadshus', label: 'TC-kort vid skärmkanten', type: 'toggle', default: true, help: 'Ett kort per stadshus till vänster. Ett tryck markerar stadshuset (markerade enheter avmarkeras), dubbeltryck flyttar kameran till stadshuset (cyklar om du har flera).' },
  { key: 'prodCards', section: 'Stadshus', label: 'Genvägskort för produktionsbyggnader', type: 'toggle', default: true, help: 'Ett kort per sorts byggnad du har: kasern, skyttebana och stall under snabbvalen, resten på raden under TC-kortet. Tryck = markera byggnaden (tryck igen = nästa av samma sort), dubbeltryck = kameran dit. Ramen tänds medan något tillverkas, 💤 = står still.' },
  { key: 'prodCardsEco', section: 'Stadshus', label: 'Genvägskort: även smedja, akademi, kvarn, sågverk, gruvläger', type: 'toggle', default: true, help: 'Mindre kort efter de militära.' },
  { key: 'prodCardSize', section: 'Stadshus', label: 'Genvägskort: kloster, belägringsverkstad och borg', type: 'range', min: 36, max: 80, step: 2, default: 52, unit: 'px' },
  { key: 'prodCardUnits', section: 'Stadshus', label: 'Genvägskort: enheterna under kortet', type: 'toggle', default: true, help: 'När en kasern, skyttebana, stall m.fl. är markerad hamnar dess enheter på rad under genvägskorten (i stället för i åtgärdsfältet). Uppgraderingar, Riv och kön ligger kvar i fältet.' },
  { key: 'prodUnitSize', section: 'Stadshus', label: 'Genvägskort: enhetsknapparnas storlek', type: 'range', min: 40, max: 84, step: 2, default: 58, unit: 'px' },
  { key: 'prodCardEcoSize', section: 'Stadshus', label: 'Genvägskort: övriga byggnader', type: 'range', min: 28, max: 70, step: 2, default: 40, unit: 'px' },
  { key: 'tcDoubleTap', section: 'Stadshus', label: 'TC-kort: dubbeltryck inom', type: 'range', min: 200, max: 700, step: 25, default: 350, unit: 'ms' },
  { key: 'tcCameraOffset', section: 'Stadshus', label: 'TC-kort: kamerans förskjutning', type: 'range', min: -6, max: 6, step: 0.5, default: 0, unit: 'rutor', help: 'Var stadshuset hamnar när kameran hoppar dit. Negativt = stadshuset längre ner på skärmen.' },
  {
    key: 'rallyLines', section: 'Stadshus', label: 'Rally-linjer', type: 'select', default: 'always',
    options: [
      { value: 'always', label: 'Stadshus alltid, andra när markerade' },
      { value: 'selected', label: 'Bara markerad byggnad' },
    ],
    help: 'Linje från byggnaden till samlingsplatsen. Färg efter resurs: trä grön, sten grå, guld gul, mat röd, manuell punkt isblå (streckad). Ikon i slutet.',
  },
  { key: 'rallyDim', section: 'Stadshus', label: 'Rally-linje när auto är av', type: 'range', min: 0.1, max: 1, step: 0.05, default: 0.35, unit: '×', help: 'Linjen och kortets ram dämpas så här mycket när auto-produktionen är av.' },

  // --- Visning ---
  {
    key: 'actionLayout', section: 'Visning', label: 'Åtgärdsfält', type: 'select', default: 'grid',
    options: [
      { value: 'grid', label: 'Rutnät längst ner (som AoE2)' },
      { value: 'row', label: 'Rad med menyer ovanför (gamla)' },
    ],
    help: 'Rutnät: Ekonomi/Militär, hållning och samlingsplats byter innehållet i rutnätet. Tillbaka och växla Ekonomi ⇄ Militär sitter längst ner till höger.',
  },
  {
    key: 'crossBarPlace', section: 'Visning', label: 'Åtgärdsfältets plats (korshårsläget)', type: 'select', default: 'left',
    options: [
      { value: 'left', label: 'Nere till vänster (som i direkt-läget)' },
      { value: 'middle', label: 'I mitten mellan box-ytan och joysticken (gamla)' },
    ],
    help: 'Nere till vänster: all produktion och alla byggval på samma ställe vid vänster kant. Knapparna ligger ovanpå box-ytan; dra boxen eller tryck ovanför dem.',
  },
  { key: 'tcRoofFade', section: 'Visning', label: 'Stadshusets tak när någon står under', type: 'range', min: 0, max: 1, step: 0.05, default: 0.1, help: 'Så mycket syns taket när en enhet är under det. 0 = taket försvinner, 1 = tonas aldrig.' },
  { key: 'dropButton', section: 'Visning', label: 'Knappen Lämna (villagers)', type: 'toggle', default: true, help: '📥 Lämna: markerade villagers går till närmaste avlämning med det de bär och fortsätter sedan. Syns bara när någon av dem bär något. Tryck på den när du byter resurs, före eller efter den nya ordern, så går inget förlorat.' },
  { key: 'gridCols', section: 'Visning', label: 'Rutnät: kolumner', type: 'range', min: 3, max: 7, step: 1, default: 5 },
  { key: 'gridCell', section: 'Visning', label: 'Rutnät: rutstorlek', type: 'range', min: 40, max: 76, step: 2, default: 56, unit: 'px' },
  { key: 'compactButtons', section: 'Visning', label: 'Små knappar', type: 'toggle', default: true, help: 'Mindre knappar och ikoner i åtgärdsfältet, köraden och TC-kortet så att de täcker mindre av kartan. Av = de gamla stora knapparna.' },
  { key: 'villagerCount', section: 'Visning', label: 'Visa antal villagers', type: 'toggle', default: true, help: 'Överst, bredvid befolkningen: hur många villagers du har, också de som står i skydd.' },
  { key: 'showFps', section: 'Visning', label: 'Visa FPS', type: 'toggle', default: true },
  { key: 'showZones', section: 'Visning', label: 'Visa tumzoner', type: 'toggle', default: false },
  { key: 'touchDebug', section: 'Visning', label: 'Visa tryckdiagnos', type: 'toggle', default: false, help: 'Visar i infofältet uppe till vänster vad senaste beröringen tolkades som (tryck, box, håll, kant …) och vad trycket gjorde. Bra för att hitta fel.' },
  { key: 'showGrid', section: 'Visning', label: 'Visa rutnät', type: 'toggle', default: false },
  { key: 'groundDecor', section: 'Visning', label: 'Grästuvor, blommor och småsten', type: 'toggle', default: true, help: 'Småsaker på marken, bara för ögat. Av = lugnare mark och lite snabbare.' },
  { key: 'shadows', section: 'Visning', label: 'Skuggor', type: 'toggle', default: true },
  { key: 'pixelRatio', section: 'Visning', label: 'Max upplösning (pixel ratio)', type: 'range', min: 0.75, max: 3, step: 0.25, default: 2, help: 'Lägre = snabbare och svalare telefon.' },

  // --- Match ---
  {
    key: 'gameMode', section: 'Match', label: 'Spelläge', type: 'select', default: 'match',
    options: [
      { value: 'match', label: 'Match: mörka tiden, 3 villagers och spejare (som AoE2)' },
      { value: 'sandbox', label: 'Sandlåda: armé, träningsdockor, borgtiden' },
      { value: 'test', label: 'Testläge: som en match, men oändliga resurser och allt går direkt' },
      { value: 'battle', label: 'Stridslabb: ställ upp två arméer, forma terrängen och tryck Starta' },
    ],
    help: 'Byter du läge startar en ny match. I match och testläge spelar datorn fienden (se Motståndare); i sandlådan står fienden still. Stridslabbet har en egen panel (🛠️).',
  },
  {
    key: 'aiLevel', section: 'Match', label: 'Motståndare', type: 'select', default: 'hard',
    options: [
      { value: 'hard', label: 'Svår: snabb ekonomi, kontrar din armé, backar skyttar och siktar med katapulter' },
      { value: 'normal', label: 'Normal: bra ekonomi och kontringar, men långsammare och utan mikro' },
      { value: 'easy', label: 'Lätt: liten armé, sena epoker, kontrar inte' },
      { value: 'off', label: 'Av: fienden står still (som förut)' },
    ],
    help: 'Datorns motståndare spelar med samma regler och ser bara det dess enheter ser. Kan bytas mitt i matchen.',
  },
  {
    key: 'revealMap', section: 'Match', label: 'Avslöja karta', type: 'select', default: 'normal',
    options: [
      { value: 'normal', label: 'Normal: svart tills du utforskat (som AoE2)' },
      { value: 'explored', label: 'Utforskad: hela kartan syns, men dimma där ingen ser' },
      { value: 'all', label: 'Allt synligt: ingen dimma' },
    ],
    help: 'Byggnader kan bara placeras på mark du har utforskat. Fiender och djur syns bara där någon av dina enheter eller byggnader ser.',
  },
  // --- Testläge (gäller bara spelläget Testläge) ---
  { key: 'testResources', section: 'Testläge', label: 'Oändliga resurser och befolkning', type: 'toggle', default: true, help: 'Bara i spelläget Testläge: 99 999 av allt hela tiden och befolkningstak 200.' },
  { key: 'testInstant', section: 'Testläge', label: 'Direkt träning och forskning', type: 'toggle', default: true, help: 'Enheter, uppgraderingar och epoker blir klara direkt (en i taget i kön).' },
  { key: 'testBuild', section: 'Testläge', label: 'Direkt bygge', type: 'toggle', default: true, help: 'Byggnader och murar är färdiga när de placeras. Stäng av för att testa själva byggandet.' },
  { key: 'testNoReqs', section: 'Testläge', label: 'Inga byggnadskrav', type: 'toggle', default: true, help: 'Epokerna kräver inga byggnader och t.ex. skyttebanan kräver ingen kasern. Epoklåsen finns kvar – avancera i stadshuset (det går direkt).' },
  { key: 'pauseButton', section: 'Match', label: 'Pausknapp', type: 'toggle', default: true, help: '❚❚ bredvid ⚙. Matchen och motståndaren står still, men du kan titta runt, läsa information och ge ordrar som utförs när du fortsätter. På dator: tangenten P.' },
  { key: 'ageBannerTime', section: 'Match', label: 'Epok-banderoll', type: 'range', min: 1, max: 8, step: 0.5, default: 4, unit: 's' },
  { key: 'housePop', section: 'Match', label: 'Befolkning per hus', type: 'range', min: 1, max: 15, step: 1, default: 5, unit: '👥', help: 'Som i AoE2: ett hus ger plats för 5 (taket är 200).' },
  { key: 'tcPop', section: 'Match', label: 'Befolkning per stadshus', type: 'range', min: 0, max: 20, step: 1, default: 5, unit: '👥', help: 'Som i AoE2: stadshuset ger plats för 5. Sandlådan ger 10 extra.' },
  { key: 'castlePop', section: 'Match', label: 'Befolkning per borg', type: 'range', min: 0, max: 40, step: 5, default: 20, unit: '👥', help: 'Som i AoE2: en borg ger plats för 20.' },

  // --- Information (värden, uppgraderingar, bonusskada) ---
  { key: 'infoBar', section: 'Information', label: 'Värderad under resurserna', type: 'toggle', default: true, help: 'Visar hälsa, skada, rustning och räckvidd för det som är markerat: grundvärde plus uppgradering (6+1). En fiende du trycker på får en egen rad i lagets färg. Tryck på raden för hela bladet.' },
  { key: 'infoSize', section: 'Information', label: 'Textstorlek', type: 'range', min: 10, max: 18, step: 1, default: 12, unit: 'px', help: 'Både raden och infobladet.' },
  { key: 'infoAim', section: 'Information', label: 'Visa fienden under korshåret', type: 'toggle', default: true, help: 'Korshårslägena: sikta på en fiende så visas dess värden, utan att trycka.' },
  { key: 'infoTechTags', section: 'Information', label: 'Effekt på uppgraderingsknapparna', type: 'toggle', default: true, help: 'En liten grön lapp på knappen, t.ex. +1 ⚔️ eller +20 % 🪵.' },
  { key: 'infoHold', section: 'Information', label: 'Håll på en knapp = information', type: 'range', min: 0, max: 1, step: 0.05, default: 0.4, unit: 's', help: 'Håll på en uppgradering, enhet eller byggnad i menyerna så visas vad den gör i stället för att den köps. 0 = av.' },

  // --- Djur och jakt ---
  { key: 'carcassDecay', section: 'Djur och jakt', label: 'Kadaver ruttnar', type: 'range', min: 0, max: 1, step: 0.05, default: 0.2, unit: 'mat/s', help: 'Ett dödat djur förlorar så här mycket mat per sekund (som i AoE2). Slakta ett får i taget och låt flera villagers dela på det.' },
  { key: 'deerScareRadius', section: 'Djur och jakt', label: 'Hjortar flyr inom', type: 'range', min: 1, max: 5, step: 0.1, default: 2.6, unit: 'rutor', help: 'Hjortar springer bort från enheter som kommer så här nära. Rid upp bakom en hjort med spejaren för att driva den till stadshuset.' },

  // --- Belägring ---
  { key: 'siegeSplash', section: 'Belägring', label: 'Katapultstenens skaderadie', type: 'range', min: 0.3, max: 2.5, step: 0.1, default: 1, unit: 'rutor', help: 'Stenen landar där målet stod när den sköts och skadar alla inom radien: full skada i mitten, hälften i kanten. Står trupperna tätt träffas många.' },
  { key: 'ramCrewAttack', section: 'Belägring', label: 'Murbräcka: skada per fotsoldat inuti', type: 'range', min: 0, max: 40, step: 1, default: 10, help: 'Extra skada mot byggnader för varje fotsoldat i murbräckan (AoE2: 10). Skyttar och villagers är bara skyddade.' },
  { key: 'ramCrewSpeed', section: 'Belägring', label: 'Murbräcka: fart per fotsoldat inuti', type: 'range', min: 0, max: 0.4, step: 0.02, default: 0.1, unit: 'rutor/s', help: 'Extra fart för varje fotsoldat. Med sex inuti går den lika fort som en svärdsman, som i AoE2.' },
  { key: 'castleTapEnter', section: 'Stadshus', label: 'Tryck på borgen = gå in', type: 'toggle', default: false, help: 'Med soldater, munkar eller villagers markerade: ett tryck på en egen borg skickar in dem i stället för att markera borgen. Av = använd 🛖 Skydd i fältet. Med korshåret går det alltid.' },
  { key: 'ramTapBoard', section: 'Belägring', label: 'Tryck på murbräckan = kliv in', type: 'toggle', default: true, help: 'Med fotfolk, skyttar eller villagers markerade: ett tryck på en egen murbräcka med plats låter dem kliva in. Av = trycket markerar murbräckan.' },
  { key: 'siegeFriendlyFire', section: 'Belägring', label: 'Katapulten skadar egna', type: 'toggle', default: true, help: 'Som i AoE2: egna enheter nära nedslaget skadas också. Skjut inte in i en strid där de egna står.' },

  // --- Minikarta ---
  { key: 'minimap', section: 'Minikarta', label: 'Visa minikarta', type: 'toggle', default: true, help: 'Uppe till höger. Tryck eller dra på den för att flytta kameran.' },
  { key: 'minimapSize', section: 'Minikarta', label: 'Storlek', type: 'range', min: 80, max: 220, step: 5, default: 120, unit: 'px' },
  { key: 'minimapOpacity', section: 'Minikarta', label: 'Genomskinlighet', type: 'range', min: 0.4, max: 1, step: 0.05, default: 0.9 },

  // --- Karta ---
  { key: 'randomMap', section: 'Karta', label: 'Ny karta varje match', type: 'toggle', default: true, help: 'Varje ny match får en ny slumpad karta och en ny startplats (som i AoE2). Fröet nedan visar vilken; slå av och skriv in ett frö för att spela samma karta igen.' },
  { key: 'mapSize', section: 'Karta', label: 'Kartans storlek', type: 'range', min: 80, max: 160, step: 8, default: 120, unit: 'rutor', help: 'Matchens karta, rutor per sida. 120 är som AoE2:s karta för två spelare. Ändrar du startar en ny match på samma frö.' },
  { key: 'animalForestGap', section: 'Karta', label: 'Får och hjortar: avstånd till skogen', type: 'range', min: 0, max: 6, step: 0.5, default: 3, unit: 'rutor', help: 'Så mycket fri mark ska det vara mellan djuren och närmaste skogsdunge när kartan skapas (gäller nästa karta). Får de inte plats läggs de lite närmare. Vildsvin påverkas inte.' },
  { key: 'mapSeed', section: 'Karta', label: 'Frö', type: 'number', default: 1234, help: 'Samma frö ger alltid samma karta och startplats.' },
] as const satisfies readonly SettingDef[];

type Defs = typeof SETTINGS;
type ValueOf<D> = D extends { type: 'range' | 'number' } ? number : D extends { type: 'toggle' } ? boolean : string;
export type Settings = { [D in Defs[number] as D['key']]: ValueOf<D> };
export type SettingKey = keyof Settings;

/**
 * Inställningar som bara gäller vissa styrsystem. Kontrollpanelen visar dem bara när ett av dem är valt
 * (direct = två fingrar, edge = kantscroll, crosshair = joystick + korshår). Saknas = gäller alla.
 */
const D = ['direct'];
/** Panorering med höger tumme: Två fingrar och Korshår + panorera. */
const DP = ['direct', 'crosspan'];
/** Korshår + panorera med höger tumme. */
const P = ['crosspan'];
const E = ['edge'];
const C = ['crosshair'];
const J = ['crosshair', 'joystick'];
const DEJ = ['direct', 'edge', 'joystick'];
export const SETTING_SCHEMES: Partial<Record<SettingKey, string[]>> = {
  directBoxGain: DEJ, leftThumbZone: DEJ, thumbPanZone: DP, thumbPanGain: DP, panGain: D, panDirection: DP, panInertia: DP, glideMinSpeed: DP, glideStrength: DP, glideMaxSpeed: DP, panFriction: DP, panAnchorSlop: D,
  ghostOffset: DEJ, edgeGhost: DEJ, holdAttack: DEJ, crossHoldAttack: [...C, ...P],
  edgeWidth: E, edgeDelay: E, edgeSpeed: E, edgeRamp: E, edgeDir: E, edgeCorner: E,
  camMode: J, camMaxSpeed: J, camCurve: J, camSmoothing: J,
  joyPlacement: J, joyRadius: J, joyDeadzone: J, joyZoneWidth: J, joyHaptics: J, joyTapOrder: J,
  zoneHeight: [...J, ...P], padWidth: [...C, ...P],
  boxMode: [...C, ...P], boxGain: [...C, ...P], boxWorldAnchor: [...C, ...P], padTapAction: [...C, ...P], thumbTapSelect: [...C, ...P], crosshairOnlySelect: [...C, ...P], padBoxMin: [...C, ...P],
  leftThumbPlace: [...C, ...P], leftThumbPlaceMove: [...C, ...P],
  aimAssist: [...C, ...P], infoAim: [...C, ...P], buildingAimAssist: [...C, ...P], directTaps: [...C, ...P], crossBarPlace: [...C, ...P], showZones: [...J, ...P],
};

/** Ska inställningen synas med det valda styrsystemet? */
export function settingRelevant(key: SettingKey): boolean {
  const only = SETTING_SCHEMES[key];
  return !only || only.includes(settings.controlScheme as string);
}

const STORAGE_KEY = 'mobile-rts.settings.v1';
/**
 * Sparade inställningar har ett versionsnummer. När ett standardvärde ändras med flit läggs
 * inställningen här, så att den återställs en gång hos den som har en äldre sparning.
 */
/** Så många rutor syns på skärmens bredd vid 100 % zoom. */
const ZOOM_100_TILES = 26;
const SETTINGS_VERSION = 5;
const RESET_AT_VERSION: Record<number, string[]> = {
  // Vänster tumme ger order igen (box-ytans tryck).
  2: ['padTapAction'],
  // Stadshuset gör mer skada och skjuter upp till 10 pilar (som i AoE2).
  3: ['tcArrowsMax', 'tcArrowDamage'],
  // Vänster tumme avmarkerar (också medan en byggnad placeras), höger tumme placerar.
  4: ['leftThumbPlace'],
  // Större stadshuskort, med små knappar bredvid.
  5: ['tcCardSize'],
};

function defaults(): Settings {
  const out: Record<string, unknown> = {};
  for (const d of SETTINGS) out[d.key] = d.default;
  return out as Settings;
}

function load(): Settings {
  const s = defaults();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw) as Record<string, unknown>;
      const ver = typeof saved._v === 'number' ? saved._v : 1;
      for (let v = ver + 1; v <= SETTINGS_VERSION; v++) for (const k of RESET_AT_VERSION[v] ?? []) delete saved[k];
      // Den tidigare av/på-inställningen Omvänd panorering ersattes av riktningen.
      if (saved.panInvert === true && saved.panDirection === undefined) saved.panDirection = 'camera';
      // Skalan sparades förut som rutor på bredden: räkna om till zoom, så att vyn blir densamma.
      if (saved.camZoom === undefined && typeof saved.camViewWidth === 'number' && saved.camViewWidth > 0) {
        saved.camZoom = Math.min(200, Math.max(50, Math.round((ZOOM_100_TILES * 100) / saved.camViewWidth / 5) * 5));
      }
      for (const d of SETTINGS) {
        const v = saved[d.key];
        if (v !== undefined && typeof v === typeof d.default) (s as Record<string, unknown>)[d.key] = v;
      }
    }
  } catch {
    // trasig sparning: kör på standardvärden
  }
  return s;
}

type Listener = (key: SettingKey) => void;
const listeners = new Set<Listener>();

/** Läs fritt: settings.camMaxSpeed. Skriv via setSetting så att lyssnare får veta. */
export const settings: Settings = load();

export function setSetting<K extends SettingKey>(key: K, value: Settings[K]): void {
  settings[key] = value;
  save();
  for (const l of listeners) l(key);
}

function save(): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...settings, _v: SETTINGS_VERSION }));
}
// Sparar med det nya versionsnumret direkt, så att en återställning bara görs en gång.
if (localStorage.getItem(STORAGE_KEY)) save();

export function resetSettings(): void {
  const d = defaults();
  for (const k of Object.keys(d) as SettingKey[]) (settings as Record<string, unknown>)[k] = d[k];
  localStorage.removeItem(STORAGE_KEY);
  for (const k of Object.keys(d) as SettingKey[]) for (const l of listeners) l(k);
}

export function onSettingChange(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Rutor synliga på skärmens bredd med den valda zoomen. */
export const camViewWidth = (): number => (ZOOM_100_TILES * 100) / settings.camZoom;
/** Korshårslägena: Joystick med korshår och Korshår + panorera med höger tumme. */
export const crosshairScheme = (): boolean => settings.controlScheme === 'crosshair' || settings.controlScheme === 'crosspan';
/** Korshår + panorera med höger tumme: som korshårsläget men höger tumme drar kartan (ingen joystick). */
export const crossPanScheme = (): boolean => settings.controlScheme === 'crosspan';
/** Styrsystemen med direkta tryck på kartan (Två fingrar, Kantscroll och Joystick med fri box). */
export const directScheme = (): boolean => !crosshairScheme();
/** Joystick med fri box: direkta tryck och box där tummen är, kameran med joysticken nere till höger. */
export const joystickScheme = (): boolean => settings.controlScheme === 'joystick';
/** Panoreringens riktning i sidled och upp/ner: 1 = kartan följer fingret, -1 = kameran följer fingret. */
export const panSignX = (): number => (settings.panDirection === 'camera' ? -1 : 1);
export const panSignZ = (): number => (settings.panDirection === 'map' ? 1 : -1);
/**
 * Omvänd riktning mäts mitt på skärmen, så att rakt upp blir rakt upp var tummen än är (perspektivet
 * drar annars snett vid kanterna). När kartan dras ska den följa fingret exakt, och då mäts det vid fingret.
 */
export const panShiftX = (x: number): number => (settings.panDirection === 'map' ? 0 : window.innerWidth / 2 - x);
/** Bara Två fingrar panorerar med två fingrar. */
export const twoFingerPan = (): boolean => settings.controlScheme === 'direct';
/** Kantscroll-styrsystemet: kameran styrs vid kanten, två fingrar panorerar inte. */
export const edgeScheme = (): boolean => settings.controlScheme === 'edge';
