// Spelarens inställningar: det första man ser när man trycker på ⚙. Kort och utan utvecklarord.
// Allt i SETTINGS som inte står här hamnar automatiskt under Speldesign (controlPanel.ts), så en ny
// inställning syns för spelaren först när den läggs till i den här listan.

import type { SettingKey } from '../settings';

export interface PlayerRow {
  key: SettingKey;
  /** Kortare namn än i Speldesign. */
  label?: string;
  /** Hjälptexten i SETTINGS är skriven för utveckling, så här visas bara den som står här. */
  help?: string;
  /** Kortare namn på valen. */
  options?: Record<string, string>;
}

export interface PlayerSection {
  title: string;
  rows: PlayerRow[];
  /** Rader som ligger hopfällda sist i avsnittet. */
  more?: { title: string; rows: PlayerRow[] };
}

export const PLAYER_MENU: PlayerSection[] = [
  {
    title: 'Kamera och styrning',
    rows: [
      { key: 'camZoom' },
      {
        key: 'controlScheme', label: 'Styrning',
        options: {
          direct: 'Dra kartan',
          edge: 'Kantscroll',
          crosshair: 'Joystick + korshår',
          crosspan: 'Dra kartan + korshår',
          joystick: 'Joystick + fri box',
        },
      },
      { key: 'panDirection', label: 'Riktning när du drar kartan', options: { map: 'Kartan följer tummen', camera: 'Omvänd', cameraY: 'Omvänd bara upp och ner' } },
      // Farten heter samma sak för spelaren, men är olika inställningar beroende på styrningen.
      { key: 'thumbPanGain', label: 'Kamerans fart' },
      { key: 'edgeSpeed', label: 'Kamerans fart' },
      { key: 'camMaxSpeed', label: 'Kamerans fart' },
      { key: 'panInertia', label: 'Kartan glider vidare när du släpper' },
    ],
  },
  {
    title: 'Match',
    rows: [
      { key: 'aiLevel', options: { hard: 'Svår', normal: 'Normal', easy: 'Lätt', off: 'Av (fienden står still)' }, help: 'Kan bytas mitt i matchen.' },
      { key: 'revealMap', label: 'Kartan', options: { normal: 'Outforskad', explored: 'Utforskad, dimma', all: 'Allt synligt' } },
    ],
  },
  {
    title: 'Ljud',
    rows: [
      { key: 'soundOn' },
      { key: 'soundVolume' },
    ],
    more: {
      title: 'Volym för olika ljud',
      rows: [{ key: 'soundFight' }, { key: 'soundWork' }, { key: 'soundMove' }, { key: 'soundUi' }, { key: 'soundAlerts' }, { key: 'soundAmbience' }],
    },
  },
  {
    title: 'Hjälp i spelet',
    rows: [
      { key: 'autoScoutStart', label: 'Första spejaren utforskar själv', help: 'Gäller nästa match.' },
      { key: 'farmAutoReseed', help: 'Kostar 60 trä per åker.' },
      { key: 'holdAttack', label: 'Håll på marken = Anfall-gå' },
      { key: 'crossHoldAttack', label: 'Håll = Anfall-gå' },
      { key: 'leftHoldQueue', label: 'Håll vänster tumme = lägg ordrar i kö' },
      { key: 'deleteConfirm' },
      { key: 'orderHaptics', label: 'Vibration', help: 'Fungerar bara på Android.' },
    ],
  },
  {
    title: 'Skärmen',
    rows: [
      { key: 'compactButtons' },
      { key: 'infoSize', label: 'Textstorlek i informationen' },
      { key: 'minimapSize', label: 'Minikartans storlek' },
      { key: 'shadows' },
      { key: 'groundDecor' },
      { key: 'pixelRatio', label: 'Skärpa', help: 'Lägre = snabbare och svalare telefon.' },
    ],
  },
];

const rowsOf = (s: PlayerSection): PlayerRow[] => [...s.rows, ...(s.more?.rows ?? [])];
export const PLAYER_KEYS: ReadonlySet<SettingKey> = new Set(PLAYER_MENU.flatMap(rowsOf).map((r) => r.key));
