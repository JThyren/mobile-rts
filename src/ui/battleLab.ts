// Stridslabbets panel: ställ upp lagen, forma terrängen, bygg, tryck Starta. Själva ritandet på kartan
// sker i main.ts (inmatningen), här finns bara knapparna och läget (vilket verktyg, vilket lag, går striden).

import { UNIT_TYPES, BUILDING_TYPES, type BuildingKind, type UnitKind } from '../sim/defs';
import { ICON } from '../sim/icons';
import { BATTLE_UNITS, BATTLE_BUILDINGS, TERRAIN_PRESETS, applyPreset, type BattleSetup, type TerrainPreset } from '../sim/battle';

export type LabTool = 'none' | 'raise' | 'lower' | 'flatten' | 'smooth' | 'trees' | 'erase' | 'build' | 'anchor';
type Tab = 'army' | 'terrain' | 'build';

const TEAM = [
  { icon: '🔵', name: 'Blått lag' },
  { icon: '🟣', name: 'Lila lag' },
];

const TOOLS: { tool: LabTool; icon: string; name: string; help: string }[] = [
  { tool: 'raise', icon: '⛰️', name: 'Höj', help: 'Dra på kartan för att bygga en kulle' },
  { tool: 'lower', icon: '🕳️', name: 'Sänk', help: 'Dra på kartan för att sänka marken' },
  { tool: 'flatten', icon: '➖', name: 'Platta', help: 'Dra: marken blir lika hög som där du började' },
  { tool: 'smooth', icon: '〰️', name: 'Jämna', help: 'Dra för att runda av kanter' },
  { tool: 'trees', icon: '🌲', name: 'Träd', help: 'Dra för att plantera en trädlinje' },
  { tool: 'erase', icon: '🧽', name: 'Sudda', help: 'Dra för att ta bort träd och byggnader' },
];

/** Hjälptexten för verktyget (visas nere på skärmen medan det är valt). */
export function toolHelp(tool: LabTool, kind: BuildingKind, team: number): string {
  if (tool === 'build') {
    const d = BUILDING_TYPES[kind];
    return `${d.icon} ${d.name} (${TEAM[team].name.toLowerCase()}): ${d.wall ? 'dra för att bygga muren' : 'tryck där den ska stå'}`;
  }
  if (tool === 'anchor') return `📍 Tryck där ${TEAM[team].name.toLowerCase()} ska stå`;
  const t = TOOLS.find((x) => x.tool === tool);
  return t ? `${t.icon} ${t.help}` : '';
}

export interface LabCallbacks {
  /** Uppställningen ändrades (världen byggs om). */
  changed(): void;
  start(): void;
  /** Samma strid en gång till. */
  again(): void;
  /** Tillbaka till uppställningen. */
  edit(): void;
}

export class BattleLab {
  readonly root: HTMLDivElement;
  private readonly panel: HTMLDivElement;
  private readonly body: HTMLDivElement;
  private readonly toggle: HTMLButtonElement;
  private readonly bar: HTMLDivElement;
  private readonly hint: HTMLDivElement;
  private readonly info: HTMLDivElement;
  private readonly result: HTMLDivElement;
  private readonly buttons: HTMLDivElement;
  private infoHtml = '';
  private tab: Tab = 'army';
  team = 0;
  tool: LabTool = 'none';
  buildKind: BuildingKind = 'palisade';
  bigBrush = false;
  running = false;
  speed = 1;
  paused = false;
  private open = true;
  private statusKey = '';

  constructor(host: HTMLElement, readonly setup: () => BattleSetup, private readonly cb: LabCallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'lab';
    this.toggle = document.createElement('button');
    this.toggle.className = 'lab-toggle';
    this.toggle.textContent = '🛠️';
    this.toggle.title = 'Stridslabb';
    this.toggle.onclick = () => this.setOpen(!this.open);
    this.panel = document.createElement('div');
    this.panel.className = 'lab-panel';
    this.body = document.createElement('div');
    this.body.className = 'lab-body';
    this.panel.append(this.body);
    this.bar = document.createElement('div');
    this.bar.className = 'lab-bar';
    this.info = document.createElement('div');
    this.info.className = 'lab-info';
    this.result = document.createElement('div');
    this.result.className = 'lab-result';
    this.result.hidden = true;
    this.buttons = document.createElement('div');
    this.buttons.className = 'lab-buttons';
    this.bar.append(this.info, this.result, this.buttons);
    this.hint = document.createElement('div');
    this.hint.className = 'lab-hint';
    this.root.append(this.bar, this.toggle, this.panel, this.hint);
    host.append(this.root);
    this.render();
  }

  setVisible(on: boolean): void {
    this.root.hidden = !on;
  }

  /** Ritar verktyget på kartan just nu? (Annars gäller vanlig styrning.) */
  painting(): boolean {
    return !this.root.hidden && !this.running && this.tool !== 'none';
  }

  /** Penselns radie i rutor. */
  radius(): number {
    if (this.tool === 'trees' || this.tool === 'erase') return this.bigBrush ? 1.6 : 0.5;
    return this.bigBrush ? 6 : 3.2;
  }

  setOpen(on: boolean): void {
    this.open = on;
    this.panel.hidden = !on;
    this.toggle.classList.toggle('on', on);
  }

  /** Striden startar/slutar (anropas av main.ts). */
  setRunning(on: boolean): void {
    this.running = on;
    this.paused = false;
    if (on) {
      this.setOpen(false);
      this.tool = 'none';
    } else this.setOpen(true);
    this.statusKey = '';
    this.render();
  }

  /** Raden högst upp: lagens styrka och tiden, och knapparna för striden. */
  updateStatus(alive: [number, number], hp: [number, number], time: number, result: string | null): void {
    const m = Math.floor(time / 60);
    const s = Math.floor(time % 60).toString().padStart(2, '0');
    const team = (i: number) => `<span class="lab-team lab-team-${i}">${TEAM[i].icon} ${alive[i]}${this.running ? ` <small>❤️${Math.round(hp[i] * 100)}%</small>` : ''}</span>`;
    const info = `${team(0)}<span class="lab-time">${this.running ? `⏱ ${m}:${s}` : 'mot'}</span>${team(1)}`;
    if (info !== this.infoHtml) {
      this.infoHtml = info;
      this.info.innerHTML = info;
    }
    this.result.hidden = !result;
    if ((result ?? '') !== this.result.textContent) this.result.textContent = result ?? '';
    // Knapparna byggs bara om när läget ändras (annars kan ett tryck hamna mellan två ombyggnader).
    const key = `${this.running}|${this.paused}|${this.speed}`;
    if (key === this.statusKey) return;
    this.statusKey = key;
    const btns = this.buttons;
    btns.innerHTML = '';
    const btn = (label: string, on: () => void, cls = '') => {
      const b = document.createElement('button');
      b.className = `lab-btn ${cls}`;
      b.textContent = label;
      b.onclick = on;
      btns.append(b);
    };
    if (!this.running) btn('▶ Starta', () => this.cb.start(), 'lab-go');
    else {
      btn(this.paused ? '▶' : '❚❚', () => {
        this.paused = !this.paused;
        this.statusKey = '';
      });
      btn(`×${this.speed === 0.5 ? '½' : this.speed}`, () => {
        const steps = [0.5, 1, 2, 4];
        this.speed = steps[(steps.indexOf(this.speed) + 1) % steps.length];
        this.statusKey = '';
      });
      btn('↺ Igen', () => this.cb.again());
      btn('✏️ Redigera', () => this.cb.edit());
    }
  }

  private setTool(tool: LabTool): void {
    this.tool = this.tool === tool && tool !== 'build' ? 'none' : tool;
    this.render();
  }

  private render(): void {
    const setup = this.setup();
    this.hint.textContent = this.painting() ? `${toolHelp(this.tool, this.buildKind, this.team)} · två fingrar flyttar kameran` : '';
    this.hint.hidden = !this.painting();
    const b = this.body;
    const scroll = b.scrollTop;
    b.innerHTML = '';
    queueMicrotask(() => (b.scrollTop = scroll));
    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = '', parent: HTMLElement = b) => {
      const e = document.createElement(tag);
      e.className = cls;
      if (text) e.textContent = text;
      parent.append(e);
      return e;
    };
    const button = (parent: HTMLElement, label: string, on: () => void, active = false, cls = '') => {
      const x = el('button', `lab-chip ${cls}${active ? ' on' : ''}`, label, parent);
      x.onclick = on;
      return x;
    };

    const head = el('div', 'lab-head');
    el('div', 'lab-title', '⚔️ Stridslabb', head);
    button(head, '✕', () => this.setOpen(false), false, 'lab-close');

    const tabs = el('div', 'lab-tabs');
    for (const [t, label] of [['army', '⚔️ Arméer'], ['terrain', '⛰️ Terräng'], ['build', '🏠 Bygg']] as [Tab, string][]) {
      button(tabs, label, () => {
        this.tab = t;
        if (t === 'terrain' && (this.tool === 'build' || this.tool === 'anchor')) this.tool = 'none';
        if (t !== 'terrain' && t !== 'build' && this.tool !== 'anchor') this.tool = 'none';
        this.render();
      }, this.tab === t);
    }

    if (this.tab !== 'terrain') {
      const teams = el('div', 'lab-row lab-teams');
      TEAM.forEach((t, i) => button(teams, `${t.icon} ${t.name}`, () => {
        this.team = i;
        if (this.tool === 'anchor') this.tool = 'none';
        this.render();
      }, this.team === i, `lab-team-btn-${i}`));
    }

    if (this.tab === 'army') {
      const team = setup.teams[this.team];
      const opts = el('div', 'lab-row lab-opts');
      button(opts, team.ai ? '🤖 Datorn styr' : this.team === 0 ? '🎮 Du styr' : '⚓ Står kvar', () => {
        team.ai = !team.ai;
        this.changed();
      }, team.ai);
      button(opts, '📍 Flytta', () => this.setTool('anchor'), this.tool === 'anchor');
      button(opts, `${ICON.erase} Töm`, () => {
        team.units = {};
        this.changed();
      });
      const smith = el('div', 'lab-row lab-opts');
      el('span', 'lab-label', `${BUILDING_TYPES.blacksmith.icon} Smedja`, smith);
      for (const lvl of [0, 1, 2] as const) {
        button(smith, ['Ingen', 'Nivå 1', 'Nivå 2'][lvl], () => {
          team.smith = lvl;
          this.changed();
        }, team.smith === lvl);
      }
      const total = BATTLE_UNITS.reduce((s, k) => s + (team.units[k] ?? 0), 0);
      el('div', 'lab-help', `${total} enheter · ${team.ai ? 'anfaller med datorns mikro när striden startar' : this.team === 0 ? 'står still tills du ger order' : 'står kvar och försvarar sig'}`);
      const list = el('div', 'lab-units');
      for (const k of BATTLE_UNITS) this.unitRow(list, team.units, k);
    } else if (this.tab === 'terrain') {
      const tools = el('div', 'lab-grid');
      for (const t of TOOLS) button(tools, `${t.icon} ${t.name}`, () => this.setTool(t.tool), this.tool === t.tool);
      const size = el('div', 'lab-row lab-opts');
      el('span', 'lab-label', 'Pensel', size);
      button(size, 'Liten', () => {
        this.bigBrush = false;
        this.render();
      }, !this.bigBrush);
      button(size, 'Stor', () => {
        this.bigBrush = true;
        this.render();
      }, this.bigBrush);
      el('div', 'lab-help', 'Tryck på verktyget igen för att styra kameran och enheterna som vanligt.');
      el('div', 'lab-sub', 'Börja från');
      const presets = el('div', 'lab-grid');
      for (const [p, name] of Object.entries(TERRAIN_PRESETS) as [TerrainPreset, string][]) {
        button(presets, name, () => {
          applyPreset(setup, p);
          this.changed();
        });
      }
    } else {
      const grid = el('div', 'lab-grid');
      for (const k of BATTLE_BUILDINGS) {
        const d = BUILDING_TYPES[k];
        button(grid, `${d.icon} ${d.name}`, () => {
          this.buildKind = k;
          this.setTool('build');
        }, this.tool === 'build' && this.buildKind === k);
      }
      el('div', 'lab-help', 'Byggnaderna är färdiga och gratis, i det valda lagets färg. Murar och portar: dra med fingret. Portar sätts på en mur.');
      button(el('div', 'lab-row'), '🗑️ Riv alla byggnader', () => {
        setup.buildings = [];
        this.changed();
      });
    }
  }

  private unitRow(list: HTMLElement, units: Partial<Record<UnitKind, number>>, k: UnitKind): void {
    const d = UNIT_TYPES[k];
    const row = document.createElement('div');
    row.className = 'lab-unit';
    const n = units[k] ?? 0;
    row.classList.toggle('has', n > 0);
    const name = document.createElement('span');
    name.className = 'lab-unit-name';
    name.textContent = `${d.icon} ${d.name}`;
    const count = document.createElement('span');
    count.className = 'lab-count';
    count.textContent = String(n);
    const set = (v: number) => {
      const c = Math.max(0, Math.min(60, v));
      if (c) units[k] = c;
      else delete units[k];
      this.changed();
    };
    const mk = (label: string, on: () => void) => {
      const b = document.createElement('button');
      b.className = 'lab-step';
      b.textContent = label;
      b.onclick = on;
      return b;
    };
    row.append(name, mk('−', () => set(n - 1)), count, mk('+', () => set(n + 1)), mk('+5', () => set(n + 5)));
    list.append(row);
  }

  /** Något i panelen ändrade uppställningen. */
  private changed(): void {
    this.cb.changed();
    this.render();
  }

  /** Efter ett drag på kartan (t.ex. ankaret flyttat): panelen visar det nya läget. */
  refresh(): void {
    this.render();
  }
}
