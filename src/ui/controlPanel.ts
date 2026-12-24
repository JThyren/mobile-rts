// Inställningarna. Kugghjulet uppe till höger öppnar spelarens korta meny (playerMenu.ts). Därifrån går
// en knapp till Speldesign, där resten av SETTINGS byggs automatiskt, ett hopfällt avsnitt per område.

import { audio } from '../audio/engine';
import { SOUNDS, SOUND_LISTS } from '../audio/sounds';
import { cue, CueRank } from '../audio/cues';
import { ICON } from '../sim/icons';
import { SETTINGS, settings, setSetting, resetSettings, onSettingChange, settingRelevant, type SettingDef, type SettingKey } from '../settings';
import { PLAYER_KEYS, PLAYER_MENU, type PlayerRow } from './playerMenu';

/** Sätt till false när spelet släpps: då försvinner knappen till Speldesign. */
const SHOW_DESIGN_MENU = true;

/** Avsnitten som används oftast ligger först i Speldesign, resten i samma ordning som i SETTINGS. */
const DESIGN_FIRST = ['Match', 'Testläge', 'Karta', 'Tempo'];

const DEFS = new Map((SETTINGS as readonly SettingDef[]).map((d) => [d.key as SettingKey, d]));

export interface PanelActions {
  randomMap(): void;
  /** Starta om med samma karta och spelläge. */
  newMatch(): void;
}

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.className = className;
  if (text) el.textContent = text;
  return el;
}

function makeButton(text: string, onClick: () => void, className = 'panel-button'): HTMLButtonElement {
  const b = make('button', className, text);
  b.addEventListener('click', (e) => {
    e.preventDefault();
    onClick();
  });
  return b;
}

export function createControlPanel(host: HTMLElement, actions: PanelActions): { isOpen(): boolean } {
  const button = make('button', 'panel-toggle', '⚙');
  button.setAttribute('aria-label', 'Inställningar');

  const panel = make('div', 'panel');
  panel.hidden = true;

  const header = make('div', 'panel-header');
  const back = makeButton(ICON.back, () => show('player'), 'panel-close');
  back.setAttribute('aria-label', 'Tillbaka till inställningarna');
  const heading = make('strong', '');
  const toDesign = makeButton(`${ICON.design} Speldesign`, () => show('design'), 'panel-design');
  const close = makeButton('✕', () => setOpen(false), 'panel-close');
  close.setAttribute('aria-label', 'Stäng');
  header.append(back, heading, toDesign, close);

  // Två sidor med var sin rullning, så att man kommer tillbaka till samma ställe.
  const playerBody = make('div', 'panel-body panel-player');
  const designBody = make('div', 'panel-body');
  panel.append(header, playerBody, designBody);

  const updaters = new Map<SettingKey, () => void>();
  // Rader och avsnitt som döljs när inställningen inte gäller det valda styrsystemet.
  const rows: { key: SettingKey; el: HTMLElement }[] = [];
  const groups: { el: HTMLElement; keys: SettingKey[] }[] = [];

  /** En rad för inställningen. I spelarens meny kan namn, hjälp och val ha kortare texter. */
  const makeRow = (key: SettingKey, short?: PlayerRow): HTMLElement => {
    const def = DEFS.get(key)!;
    const row = make('label', 'panel-row');
    const title = make('div', 'panel-label');
    const valueEl = make('span', 'panel-value');
    title.append(short?.label ?? def.label, valueEl);
    row.appendChild(title);
    const anySettings = settings as Record<string, unknown>;

    if (def.type === 'range') {
      const input = document.createElement('input');
      input.type = 'range';
      input.min = String(def.min);
      input.max = String(def.max);
      input.step = String(def.step);
      input.addEventListener('input', () => setSetting(key, Number(input.value) as never));
      row.appendChild(input);
      updaters.set(key, () => {
        const v = anySettings[key] as number;
        input.value = String(v);
        const decimals = def.step < 1 ? String(def.step).split('.')[1].length : 0;
        valueEl.textContent = `${v.toFixed(decimals)}${def.unit ? ' ' + def.unit : ''}`;
      });
    } else if (def.type === 'number') {
      const input = document.createElement('input');
      input.type = 'number';
      input.inputMode = 'numeric';
      input.addEventListener('change', () => {
        const v = Math.floor(Number(input.value));
        if (Number.isFinite(v)) setSetting(key, v as never);
      });
      row.appendChild(input);
      updaters.set(key, () => (input.value = String(anySettings[key])));
    } else if (def.type === 'toggle') {
      row.classList.add('panel-row-toggle');
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.addEventListener('change', () => setSetting(key, input.checked as never));
      title.prepend(input);
      updaters.set(key, () => (input.checked = anySettings[key] as boolean));
    } else {
      const select = document.createElement('select');
      for (const o of def.options) {
        const opt = document.createElement('option');
        opt.value = o.value;
        opt.textContent = short?.options?.[o.value] ?? o.label;
        select.appendChild(opt);
      }
      select.addEventListener('change', () => setSetting(key, select.value as never));
      row.appendChild(select);
      updaters.set(key, () => (select.value = anySettings[key] as string));
    }

    const help = short ? short.help : def.help;
    if (help) row.appendChild(make('div', 'panel-help', help));
    rows.push({ key, el: row });
    return row;
  };
  const newMatch = () => makeButton('🏁 Ny match', () => actions.newMatch());

  // --- Spelarens meny ---
  for (const sec of PLAYER_MENU) {
    const box = make('section', '');
    box.append(make('h3', '', sec.title), ...sec.rows.map((r) => makeRow(r.key, r)));
    if (sec.more) {
      const more = make('details', 'panel-more');
      more.append(make('summary', '', sec.more.title), ...sec.more.rows.map((r) => makeRow(r.key, r)));
      box.appendChild(more);
    }
    if (sec.rows.some((r) => r.key === 'aiLevel')) box.appendChild(newMatch());
    playerBody.appendChild(box);
    groups.push({ el: box, keys: sec.rows.map((r) => r.key) });
  }

  // --- Speldesign: spelläget överst (byts ofta), sedan ett hopfällt avsnitt per område ---
  designBody.append(makeRow('gameMode'), newMatch());
  const sections = new Map<string, SettingKey[]>(DESIGN_FIRST.map((t) => [t, []]));
  for (const [key, def] of DEFS) {
    if (PLAYER_KEYS.has(key) || key === 'gameMode') continue;
    if (!sections.has(def.section)) sections.set(def.section, []);
    sections.get(def.section)!.push(key);
  }
  for (const [title, keys] of sections) {
    const box = make('details', 'panel-section');
    box.appendChild(make('summary', '', title));
    for (const key of keys) {
      box.appendChild(makeRow(key));
      if (key === 'soundReach') box.appendChild(soundList());
      if (key === 'mapSeed') box.appendChild(makeButton('🎲 Slumpa ny karta', () => actions.randomMap()));
    }
    designBody.appendChild(box);
    groups.push({ el: box, keys });
  }

  // --- Knappar längst ner på sidorna ---
  const canFull = !!document.documentElement.requestFullscreen;
  const fs = makeButton(canFull ? '⛶ Fullskärm' : '⛶ Fullskärm (stöds inte här – lägg till på hemskärmen)', () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
  });
  fs.disabled = !canFull;
  const reset = (label: string, question: string, keys: () => SettingKey[]) =>
    makeButton(`↺ ${label}`, () => {
      if (confirm(question)) resetSettings(keys());
    }, 'panel-button panel-button-danger');
  playerBody.append(
    make('h3', '', 'Övrigt'),
    fs,
    reset('Återställ inställningarna', 'Återställa inställningarna i den här menyn till standard?', () => [...PLAYER_KEYS]),
  );
  designBody.append(
    reset('Återställ speldesignen', 'Återställa allt under Speldesign till standard?', () => [...DEFS.keys()].filter((k) => !PLAYER_KEYS.has(k))),
  );

  const refreshVisible = () => {
    for (const r of rows) r.el.style.display = settingRelevant(r.key) ? '' : 'none';
    for (const g of groups) g.el.style.display = g.keys.some(settingRelevant) ? '' : 'none';
  };
  updaters.forEach((u) => u());
  refreshVisible();
  onSettingChange((k) => {
    updaters.get(k)?.();
    if (k === 'controlScheme') refreshVisible();
  });

  const show = (page: 'player' | 'design') => {
    const design = page === 'design';
    heading.textContent = design ? 'Speldesign' : 'Inställningar';
    back.hidden = !design;
    toDesign.hidden = design || !SHOW_DESIGN_MENU;
    playerBody.hidden = design;
    designBody.hidden = !design;
  };
  const setOpen = (open: boolean) => {
    cue(open ? 'open' : 'close', CueRank.Menu);
    if (open) show('player');
    panel.hidden = !open;
    button.hidden = open;
  };
  button.addEventListener('click', () => setOpen(true));

  host.append(button, panel);
  return { isOpen: () => !panel.hidden };
}

/**
 * Provlyssning: alla ljud i spelet, ett per knapp (ett tryck till = nästa variant). Så går det att säga
 * precis vilket ljud som ska ändras.
 */
function soundList(): HTMLElement {
  const box = document.createElement('details');
  box.className = 'sound-list';
  const head = document.createElement('summary');
  head.textContent = `🎧 Provlyssna alla ljud (${Object.keys(SOUNDS).length})`;
  box.appendChild(head);
  // Knapparna skapas först när listan öppnas.
  box.addEventListener('toggle', () => {
    if (!box.open || box.childElementCount > 1) return;
    for (const list of SOUND_LISTS) {
      const title = document.createElement('div');
      title.className = 'sound-list-title';
      title.textContent = list.title;
      const grid = document.createElement('div');
      grid.className = 'sound-list-grid';
      for (const name of list.names) {
        const b = document.createElement('div');
        b.className = 'sound-list-item';
        b.setAttribute('role', 'button');
        const { label, variants } = SOUNDS[name];
        const count = document.createElement('small');
        count.textContent = variants > 1 ? `${variants} varianter` : '';
        b.append(label, count);
        b.addEventListener('click', () => {
          const v = audio.preview(name);
          if (v < 0) count.textContent = settings.soundOn ? 'räknas fram…' : 'ljudet är avstängt';
          else if (variants > 1) count.textContent = `variant ${v + 1} av ${variants}`;
          for (const el of box.querySelectorAll('.on')) el.classList.remove('on');
          b.classList.add('on');
        });
        grid.appendChild(b);
      }
      box.append(title, grid);
    }
  });
  return box;
}
