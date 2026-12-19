// Alla justerbara värden samlas här. Kontrollpanelen byggs automatiskt från listan,
// och värdena sparas i webbläsaren så att de finns kvar efter omladdning.
// Ny inställning = lägg till en rad i SETTINGS, inget mer.

export type SettingDef =
  | { key: string; section: string; label: string; type: 'range'; min: number; max: number; step: number; default: number; unit?: string; help?: string }
  | { key: string; section: string; label: string; type: 'number'; default: number; help?: string }
  | { key: string; section: string; label: string; type: 'toggle'; default: boolean; help?: string }
  | { key: string; section: string; label: string; type: 'select'; options: { value: string; label: string }[]; default: string; help?: string };

export const SETTINGS = [
  // --- Kamera ---
  {
    key: 'camMode', section: 'Kamera', label: 'Joystick-läge', type: 'select', default: 'proportional',
    options: [
      { value: 'constant', label: 'Konstant hastighet' },
      { value: 'proportional', label: 'Snabbare ju längre ut' },
    ],
    help: 'Konstant: bara riktningen räknas. Proportionell: hastigheten följer hur långt ut du drar.',
  },
  { key: 'camMaxSpeed', section: 'Kamera', label: 'Maxhastighet', type: 'range', min: 4, max: 80, step: 1, default: 28, unit: 'rutor/s' },
  { key: 'camCurve', section: 'Kamera', label: 'Kurva (proportionell)', type: 'range', min: 0.5, max: 3, step: 0.1, default: 1.6, help: '1 = linjär. Högre = långsamt nära mitten, snabbt längst ut.' },
  { key: 'camSmoothing', section: 'Kamera', label: 'Mjukhet', type: 'range', min: 0, max: 0.4, step: 0.01, default: 0.08, unit: 's', help: 'Hur lång tid kameran tar att nå full fart och att stanna. 0 = direkt.' },
  { key: 'camViewWidth', section: 'Kamera', label: 'Låst skala: rutor synliga på bredden', type: 'range', min: 12, max: 50, step: 1, default: 26, help: 'Låses i det färdiga spelet. Här för att hitta rätt värde.' },
  { key: 'camPitch', section: 'Kamera', label: 'Kameravinkel', type: 'range', min: 35, max: 85, step: 1, default: 55, unit: '°' },

  // --- Joystick ---
  {
    key: 'joyPlacement', section: 'Joystick', label: 'Placering', type: 'select', default: 'floating',
    options: [
      { value: 'floating', label: 'Flytande (där tummen landar)' },
      { value: 'fixed', label: 'Fast position' },
    ],
  },
  { key: 'joyRadius', section: 'Joystick', label: 'Radie', type: 'range', min: 30, max: 120, step: 1, default: 60, unit: 'px' },
  { key: 'joyDeadzone', section: 'Joystick', label: 'Dödzon', type: 'range', min: 0, max: 0.5, step: 0.01, default: 0.12, help: 'Andel av radien där inget händer.' },
  { key: 'joyZoneWidth', section: 'Joystick', label: 'Joystickytans bredd', type: 'range', min: 0.25, max: 0.6, step: 0.01, default: 0.45, help: 'Andel av skärmens bredd, räknat från höger kant.' },
  { key: 'joyHaptics', section: 'Joystick', label: 'Vibration vid start', type: 'toggle', default: true, help: 'Fungerar bara på Android.' },

  // --- Visning ---
  { key: 'showFps', section: 'Visning', label: 'Visa FPS', type: 'toggle', default: true },
  { key: 'showZones', section: 'Visning', label: 'Visa tumzoner', type: 'toggle', default: false },
  { key: 'showGrid', section: 'Visning', label: 'Visa rutnät', type: 'toggle', default: false },
  { key: 'shadows', section: 'Visning', label: 'Skuggor', type: 'toggle', default: true },
  { key: 'pixelRatio', section: 'Visning', label: 'Max upplösning (pixel ratio)', type: 'range', min: 0.75, max: 3, step: 0.25, default: 2, help: 'Lägre = snabbare och svalare telefon.' },

  // --- Karta ---
  { key: 'mapSeed', section: 'Karta', label: 'Frö', type: 'number', default: 1234, help: 'Samma frö ger alltid samma karta.' },
] as const satisfies readonly SettingDef[];

type Defs = typeof SETTINGS;
type ValueOf<D> = D extends { type: 'range' | 'number' } ? number : D extends { type: 'toggle' } ? boolean : string;
export type Settings = { [D in Defs[number] as D['key']]: ValueOf<D> };
export type SettingKey = keyof Settings;

const STORAGE_KEY = 'mobile-rts.settings.v1';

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
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  for (const l of listeners) l(key);
}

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
