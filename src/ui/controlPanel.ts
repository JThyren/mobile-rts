// Kontrollpanelen byggs automatiskt från SETTINGS. Öppnas med kugghjulet uppe till höger.

import { audio } from '../audio/engine';
import { SOUNDS, SOUND_LISTS } from '../audio/sounds';
import { cue, CueRank } from '../audio/cues';
import { SETTINGS, settings, setSetting, resetSettings, onSettingChange, settingRelevant, type SettingDef, type SettingKey } from '../settings';

export interface PanelActions {
  randomMap(): void;
  /** Starta om med samma karta och spelläge. */
  newMatch(): void;
}

export function createControlPanel(host: HTMLElement, actions: PanelActions): { isOpen(): boolean } {
  const button = document.createElement('button');
  button.className = 'panel-toggle';
  button.textContent = '⚙';
  button.setAttribute('aria-label', 'Kontrollpanel');

  const panel = document.createElement('div');
  panel.className = 'panel';
  panel.hidden = true;

  const header = document.createElement('div');
  header.className = 'panel-header';
  header.innerHTML = '<strong>Kontrollpanel</strong>';
  const close = document.createElement('button');
  close.textContent = '✕';
  close.className = 'panel-close';
  header.appendChild(close);
  panel.appendChild(header);

  const body = document.createElement('div');
  body.className = 'panel-body';
  panel.appendChild(body);

  const updaters = new Map<SettingKey, () => void>();
  let currentSection = '';
  // Rader och rubriker som döljs när inställningen inte gäller det valda styrsystemet.
  const rows: { key: SettingKey; el: HTMLElement }[] = [];
  const sections: { h: HTMLElement; keys: SettingKey[] }[] = [];

  for (const def of SETTINGS as readonly SettingDef[]) {
    if (def.section !== currentSection) {
      currentSection = def.section;
      const h = document.createElement('h3');
      h.textContent = def.section;
      body.appendChild(h);
      sections.push({ h, keys: [] });
    }
    sections[sections.length - 1].keys.push(def.key as SettingKey);
    const row = document.createElement('label');
    row.className = 'panel-row';
    const title = document.createElement('div');
    title.className = 'panel-label';
    const valueEl = document.createElement('span');
    valueEl.className = 'panel-value';
    title.append(def.label, valueEl);
    row.appendChild(title);

    const key = def.key as SettingKey;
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
        valueEl.textContent = `${v.toFixed(decimals)}${'unit' in def && def.unit ? ' ' + def.unit : ''}`;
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
        opt.textContent = o.label;
        select.appendChild(opt);
      }
      select.addEventListener('change', () => setSetting(key, select.value as never));
      row.appendChild(select);
      updaters.set(key, () => (select.value = anySettings[key] as string));
    }

    if (def.help) {
      const help = document.createElement('div');
      help.className = 'panel-help';
      help.textContent = def.help;
      row.appendChild(help);
    }
    body.appendChild(row);
    rows.push({ key, el: row });

    if (key === 'gameMode') {
      const nm = document.createElement('button');
      nm.className = 'panel-button';
      nm.textContent = '🏁 Ny match';
      nm.addEventListener('click', (e) => {
        e.preventDefault();
        actions.newMatch();
      });
      body.appendChild(nm);
    }
    if (key === 'soundReach') body.appendChild(soundList());
    if (key === 'mapSeed') {
      const rnd = document.createElement('button');
      rnd.className = 'panel-button';
      rnd.textContent = '🎲 Slumpa ny karta';
      rnd.addEventListener('click', (e) => {
        e.preventDefault();
        actions.randomMap();
      });
      body.appendChild(rnd);
    }
  }

  const h = document.createElement('h3');
  h.textContent = 'Övrigt';
  body.appendChild(h);

  const fs = document.createElement('button');
  fs.className = 'panel-button';
  fs.textContent = '⛶ Fullskärm';
  fs.addEventListener('click', () => {
    const el = document.documentElement;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
  });
  if (!document.documentElement.requestFullscreen) {
    fs.disabled = true;
    fs.textContent = '⛶ Fullskärm (stöds inte här – lägg till på hemskärmen)';
  }
  body.appendChild(fs);

  const reset = document.createElement('button');
  reset.className = 'panel-button panel-button-danger';
  reset.textContent = '↺ Återställ alla inställningar';
  reset.addEventListener('click', () => {
    if (confirm('Återställa alla inställningar till standard?')) resetSettings();
  });
  body.appendChild(reset);

  const refreshVisible = () => {
    for (const r of rows) r.el.style.display = settingRelevant(r.key) ? '' : 'none';
    for (const sec of sections) sec.h.style.display = sec.keys.some(settingRelevant) ? '' : 'none';
  };
  const refreshAll = () => {
    updaters.forEach((u) => u());
    refreshVisible();
  };
  refreshAll();
  onSettingChange((k) => {
    updaters.get(k)?.();
    if (k === 'controlScheme') refreshVisible();
  });

  const setOpen = (open: boolean) => {
    cue(open ? 'open' : 'close', CueRank.Menu);
    panel.hidden = !open;
    button.hidden = open;
  };
  button.addEventListener('click', () => setOpen(true));
  close.addEventListener('click', () => setOpen(false));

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
