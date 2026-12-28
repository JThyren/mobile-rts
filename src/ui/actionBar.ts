// Åtgärdsfältet. Standard: ett rutnät i nedre vänstra hörnet (som AoE2:s kommandorutnät) – Ekonomi/Militär,
// hållning och samlingsplats byter rutnätets innehåll (en "sida"), med Tillbaka och en växlingsknapp
// Ekonomi ⇄ Militär i fasta rutor längst ner till höger. Alternativ (inställning): den gamla raden där
// Ekonomi/Militär öppnar byggmenyn (solfjäder eller rad) och hållning/samlingsplats en rad ovanför.

import { tilesOf } from '../sim/gates';
import { settings, directScheme } from '../settings';
import { cue, CueRank } from '../audio/cues';
import {
  BUILDINGS_BY_CATEGORY, BUILDING_TYPES, RESOURCES, STANCES, STANCE_LIST, canAfford, missing,
  UNIT_TYPES, TECHS, TRAINS, RESEARCHES, TRADEABLES, TRADE_AMOUNT, AGE_INFO, AGE_UP_BUILDINGS, AGES, ageIndex, marketBuyPrice, marketSellPrice,
  type BuildingCategory, type BuildingKind, type Cost, type Stance, type Tradeable, type ResourceKind, type TechId, type UnitKind,
} from '../sim/defs';
import type { World } from '../sim/world';
import type { ActionMode, Controller } from '../game/controller';
import { padRect, joyRect } from '../input/zones';
import { unitsUnderCard } from './prodCards';
import { onTap } from './tap';
import { costText, techTag } from './infoText';

interface Slot {
  id?: string;
  icon: string;
  label: string;
  /** Kostnad som visas under namnet (gråas om den inte går att betala). */
  cost?: Cost;
  category?: BuildingCategory;
  action?: () => void;
  /** Rutnätet: fast plats längst ner till höger (Tillbaka, växla, Avmarkera). */
  pin?: boolean;
  /** Rutnätet: fast plats längst till vänster i en egen rad ovanför de andra (Lämna, ovanför Ekonomi). */
  above?: boolean;
}

/** En sida i rutnätet som ersätter grundknapparna. */
type Page = 'eco' | 'mil' | 'stance' | 'rally';

const CATEGORY_LABEL: Record<BuildingCategory, { icon: string; label: string }> = {
  eco: { icon: '🏠', label: 'Ekonomi' },
  mil: { icon: '🛡️', label: 'Militär' },
};

const gridLayout = (): boolean => settings.actionLayout === 'grid';


/** Kort låstext på knappen (under namnet), t.ex. "🔒 Feodaltiden". Null = inte låst. */
function lockLabel(world: World, what: { building?: BuildingKind; unit?: UnitKind; tech?: TechId }): string | null {
  const owner = 0;
  if (what.building) {
    const d = BUILDING_TYPES[what.building];
    if (!world.buildingLock(owner, what.building)) return null;
    if (!world.hasAge(owner, d.age)) return `🔒 ${AGE_INFO[d.age!].name}`;
    if (!world.hasRequirement(owner, what.building)) return `🔒 ${BUILDING_TYPES[d.requires!].name}`;
    return `🔒 ${BUILDING_TYPES.university.name}`;
  }
  if (what.unit) {
    const a = UNIT_TYPES[what.unit].age;
    return world.hasAge(owner, a) ? null : `🔒 ${AGE_INFO[a].name}`;
  }
  const t = TECHS[what.tech!];
  if (!world.techLock(owner, what.tech!)) return null;
  if (t.advance) {
    const prev = AGES[ageIndex(t.advance) - 1];
    if (!world.hasAge(owner, prev)) return `🔒 ${AGE_INFO[prev].name}`;
    if (AGE_UP_BUILDINGS[prev].length === 0) return '🔒 kommer senare';
    const { have, need } = world.ageUpBuildings(owner);
    return `🔒 ${have}/${need} byggn.`;
  }
  if (!world.hasAge(owner, t.age)) return `🔒 ${AGE_INFO[t.age!].name}`;
  return t.requiresTech ? `🔒 ${TECHS[t.requiresTech].name}` : '🔒';
}

/**
 * Rutnätets plats och kolumner. Nere till vänster (standard, i alla styrsystem – all produktion på ett ställe).
 * Korshårsläget kan i stället ha det nere i mitten mellan box-ytan och joysticken, med så många kolumner
 * som får plats (minst 3).
 */
function gridPlacement(): { cols: number; left: number | null } {
  if (directScheme() || settings.crossBarPlace !== 'middle') return { cols: settings.gridCols, left: null };
  const cell = settings.gridCell + 4;
  const x0 = padRect().x1 + 6;
  const x1 = joyRect().x0 - 6;
  const cols = Math.max(3, Math.min(settings.gridCols, Math.floor((x1 - x0 + 4) / cell)));
  const width = cols * cell - 4;
  return { cols, left: Math.max(x0, (x0 + x1) / 2 - width / 2) };
}

const FAN_SPREAD = (124 * Math.PI) / 180;
/** Avstånd mellan byggnaderna i raden ovanför fältet. */
const ROW_SPACING = 78;

/** Mått för raderna ovanför fältet (kompakta knappar är mindre). */
function rowMetrics(): { spacing: number; half: number; up: number; queueUp: number } {
  return settings.compactButtons ? { spacing: 0, half: 0, up: 22, queueUp: 34 } : { spacing: ROW_SPACING, half: 31, up: 48, queueUp: 50 };
}
const FAN_MIN_RADIUS = 118;
const FAN_ITEM_SPACING = 70;
const PICK_RADIUS = 44;

export class ActionBar {
  private readonly bar: HTMLDivElement;
  private readonly menu: HTMLDivElement;
  /** Rutnätets kolumner just nu (se render). */
  private cols = 5;
  private readonly summary: HTMLDivElement;
  private mode: ActionMode | null = null;
  /** Vad fältet ritades för (läge + markerad byggnad), så att det ritas om när byggnaden byts. */
  private renderKey = '';
  private readonly queueRow: HTMLDivElement;
  private queueKey = '';
  private openCategory: BuildingCategory | null = null;
  private items: { el: HTMLButtonElement; kind: BuildingKind; x: number; y: number }[] = [];
  private dragPointer: number | null = null;
  private dragOrigin = { x: 0, y: 0 };
  private highlighted: BuildingKind | null = null;
  /** Hållningsraden är öppen. */
  private stanceOpen = false;
  /** Stadshusets resursrad (smart samlingsplats) är öppen. */
  private rallyOpen = false;
  /** Riv: första trycket gjordes då (två-tryck-skydd). */
  private deleteArmedAt = -1;
  /** Rutnätets öppna sida (null = grundknapparna för markeringen). */
  private page: Page | null = null;
  private baseKey = '';

  constructor(host: HTMLElement, private readonly ctrl: Controller) {
    this.bar = document.createElement('div');
    this.bar.className = 'action-bar';
    this.menu = document.createElement('div');
    this.menu.className = 'build-menu';
    this.summary = document.createElement('div');
    this.summary.className = 'selection-summary';
    this.queueRow = document.createElement('div');
    this.queueRow.className = 'queue-row';
    host.append(this.bar, this.menu, this.summary, this.queueRow);
  }

  update(): void {
    const mode = this.ctrl.actionMode();
    const p = mode === 'building' ? this.ctrl.structure() : undefined;
    // Epoken ingår: stadshuset visar bara nästa epok, så knapparna byts när man avancerar.
    const age = this.ctrl.world_().age[0];
    const inside = p ? this.ctrl.world_().garrisoned(p.id).length > 0 : false;
    const base = `${mode}|${p ? `${p.id}:${p.done}:${inside}:${this.ctrl.selectedProducers().length}` : ''}|${this.ctrl.peekBuilding !== null}|${settings.actionLayout}|${gridPlacement().cols}|${age}`;
    // Ny markering: tillbaka till grundknapparna.
    if (base !== this.baseKey) {
      this.baseKey = base;
      this.page = null;
    }
    // Antal klara uppgraderingar ingår: en linjeuppgradering byter knappen (långsvärdsman i stället för svärdsman).
    // Portens lås byter knappen (🔒 Lås / 🔓 Öppna). Söker villagern skydd byts Skydd mot Tillbaka till arbete.
    const seeking = mode === 'villager' && this.ctrl.villagersSeekingShelter();
    const shelterWork = !!p && this.ctrl.world_().shelterHasWork(p.id);
    const key = `${base}|${this.page}|${this.ctrl.world_().techs[0].size}|${settings.infoTechTags}|${settings.dropButton}|${this.ctrl.building()?.locked ? 'låst' : ''}|${seeking}|${shelterWork}|${mode === 'building' && this.ctrl.aiming()}|${!!this.ctrl.ghost?.gateAxis}|${mode === 'soldier' && this.ctrl.loadedRams().length > 0}|${mode === 'soldier' ? this.ctrl.deployUp() : ''}|${mode === 'soldier' && this.ctrl.canTakeCover()}`;
    if (key !== this.renderKey) {
      this.renderKey = key;
      this.mode = mode;
      this.deleteArmedAt = -1;
      this.closeMenu();
      this.render();
    }
    const grid = gridLayout();
    const place = gridPlacement();
    this.bar.style.left = grid && place.left !== null ? `${place.left}px` : `max(12px, env(safe-area-inset-left))`;
    this.bar.classList.toggle('grid', grid);
    if (grid) {
      this.bar.style.setProperty('--cols', String(this.cols));
      this.bar.style.setProperty('--cell', `${settings.gridCell}px`);
    }
    if (directScheme() || grid) {
      this.bar.style.top = 'auto';
      this.bar.style.bottom = `max(12px, env(safe-area-inset-bottom))`;
    } else {
      this.bar.style.bottom = 'auto';
      this.bar.style.top = `${padRect().y0 + 8}px`;
    }
    this.updateProduction();
    const now = performance.now();
    if (this.deleteArmedAt >= 0 && now - this.deleteArmedAt > 2000) this.deleteArmedAt = -1;
    for (const b of this.bar.querySelectorAll<HTMLElement>('[data-id]')) {
      const id = b.dataset.id;
      if (id === 'auto') {
        b.classList.toggle('on', !!p && this.ctrl.world_().queueOf(p.id).auto);
        continue;
      }
      if (id === 'dropOff') {
        const load = costText(this.ctrl.carriedBy(this.ctrl.selectedUnits()));
        const el = b.querySelector('.cost')!;
        // Syns bara när någon markerad bär något (ägarens önskan). Döljs på plats: fältet byggs inte om mitt i ett tryck.
        b.style.display = load ? '' : 'none';
        if (load && el.textContent !== load) el.textContent = load;
        b.classList.toggle('on', this.ctrl.droppingOff());
        continue;
      }
      if (id === 'backToWork') {
        b.classList.add('on');
        continue;
      }
      const on =
        id === 'follow' ? this.ctrl.following !== null
        : id === 'delete' ? this.deleteArmedAt >= 0
        : id === 'stance' ? this.stanceOpen || this.page === 'stance'
        : id === 'rally' ? this.rallyOpen || this.page === 'rally'
        : id === 'autoScout' ? this.ctrl.scoutsAutoScouting()
        : id === this.ctrl.armed;
      b.classList.toggle(id === 'delete' ? 'confirm' : 'armed', on);
    }
    // Samlingsknappen visar vart nya villagers går.
    const rallyBtn = this.bar.querySelector<HTMLElement>('[data-id="rally"]') ?? (this.page === 'rally' ? this.bar : null);
    if (rallyBtn && p) {
      const st = this.ctrl.world_().queueOf(p.id);
      const icon = st.rally ? '🚩' : st.autoRally ? RESOURCES[st.autoRally].icon : '📍';
      const label = st.rally ? 'Punkt' : st.autoRally ? RESOURCES[st.autoRally].name : 'Samling';
      if (rallyBtn !== this.bar) {
        const iconEl = rallyBtn.querySelector('.icon')!;
        const labelEl = rallyBtn.querySelector('.label')!;
        if (iconEl.textContent !== icon) iconEl.textContent = icon;
        if (labelEl.textContent !== label) labelEl.textContent = label;
      }
      if (this.rallyOpen || this.page === 'rally') {
        for (const el of document.querySelectorAll<HTMLElement>('[data-res]')) {
          el.classList.toggle('hot', el.dataset.res === (st.autoRally ?? (st.rally ? '' : 'none')));
        }
      }
    }
    // Hållningsknappen visar markeringens hållning.
    const stanceBtn = this.bar.querySelector<HTMLElement>('[data-id="stance"]');
    if (this.page === 'stance') {
      const st = this.ctrl.stance();
      for (const el of this.bar.querySelectorAll<HTMLElement>('[data-stance]')) el.classList.toggle('hot', el.dataset.stance === st);
    }
    if (stanceBtn) {
      const st = this.ctrl.stance();
      const icon = st ? STANCES[st].icon : '⚖️';
      const label = st ? STANCES[st].name : 'Blandad';
      const iconEl = stanceBtn.querySelector('.icon')!;
      const labelEl = stanceBtn.querySelector('.label')!;
      if (iconEl.textContent !== icon) iconEl.textContent = icon;
      if (labelEl.textContent !== label) labelEl.textContent = label;
      if (this.stanceOpen) for (const el of this.menu.querySelectorAll<HTMLElement>('[data-stance]')) el.classList.toggle('hot', el.dataset.stance === st);
    }
    const s = this.ctrl.selectionSummary();
    const direct = directScheme();
    // Byggmenyn: gråa byggnader som inte går att betala just nu.
    const stock = this.ctrl.stock();
    const world = this.ctrl.world_();
    for (const it of this.items) {
      const ok = canAfford(stock, BUILDING_TYPES[it.kind].cost) && !world.buildingLock(0, it.kind);
      it.el.classList.toggle('poor', !ok);
    }
    for (const b of this.bar.querySelectorAll<HTMLElement>('[data-build]')) {
      const kind = b.dataset.build as BuildingKind;
      const lock = lockLabel(world, { building: kind });
      b.classList.toggle('locked', !!lock);
      b.classList.toggle('poor', !lock && !canAfford(stock, BUILDING_TYPES[kind].cost));
      const cost = b.querySelector('.cost');
      const txt = lock ?? costText(BUILDING_TYPES[kind].cost) + (BUILDING_TYPES[kind].wall ? '/ruta' : '');
      if (cost && cost.textContent !== txt) cost.textContent = txt;
    }
    if (this.ctrl.ghost) {
      const g = this.ctrl.ghost;
      // Huset visar hur mycket befolkningsplats det ger.
      const name = BUILDING_TYPES[g.kind].name + (g.kind === 'house' ? ` (+${settings.housePop} 👥)` : g.kind === 'castle' ? ` (+${settings.castlePop} 👥)` : '');
      if (g.missingReq) this.summary.textContent = `${name}: ${g.missingReq.toLowerCase()}`;
      else if (!g.affordable) this.summary.textContent = `${name}: saknar ${costText(missing(stock, BUILDING_TYPES[g.kind].cost))}`;
      else if (g.unexplored) this.summary.textContent = `${name}: outforskad mark – spana dit först`;
      else if (BUILDING_TYPES[g.kind].wall) {
        // Mur: två tryck (start och slut). Visar hur många rutor och vad de kostar.
        const plan = this.ctrl.wallPlan();
        const n = plan?.count ?? 0;
        this.summary.textContent = !g.wallStart
          ? `${name}: tryck där muren börjar`
          : `${name}: tryck där den slutar · ${n} ${n === 1 ? 'ruta' : 'rutor'} · ${costText(plan?.cost ?? {})}` +
            (plan && plan.count < plan.total ? ` · ${plan.total - plan.count} går inte` : '');
      } else if (BUILDING_TYPES[g.kind].gate) {
        // Port: ställs på en egen mur (ersätter murbitarna) eller på fri mark.
        const n = tilesOf({ tx: g.tx, tz: g.tz, size: 1, gateAxis: g.gateAxis }).filter((t) => this.ctrl.world_().ownWallAt(t.x, t.z)).length;
        this.summary.textContent = `${name} (4 rutor): ${n ? `på muren – ersätter ${n} ${n === 1 ? 'murbit' : 'murbitar'}` : 'ställ den i en mur'}${direct ? ', tryck där den ska stå' : ''}`;
      } else this.summary.textContent = direct ? `${name}: tryck där den ska stå, eller dra den och tryck 🔨` : `Placera: ${name}`;
    } else if (this.deleteArmedAt >= 0) {
      this.summary.textContent = 'Tryck 🗑️ igen för att riva';
    } else if (this.ctrl.armed) {
      const what = this.ctrl.armed === 'retreat' ? 'Reträtt' : 'Anfall-gå';
      this.summary.textContent = direct ? `${what}: tryck på kartan` : `${what}: sikta och tryck`;
    } else {
      this.summary.textContent = s;
    }
    this.summary.style.display = this.summary.textContent ? 'block' : 'none';
  }

  /** Byter sida i rutnätet (null = grundknapparna). */
  private setPage(page: Page | null): void {
    this.page = page;
    navigator.vibrate?.(6);
    cue(page ? 'open' : 'close', CueRank.Menu);
  }

  /** Rutnätets sidor: byggnader (med växling Ekonomi ⇄ Militär), hållning, samlingsplats. Tillbaka sist. */
  private pageSlots(page: Page): Slot[] {
    const back: Slot = { icon: '↩️', label: 'Tillbaka', pin: true, action: () => this.setPage(null) };
    switch (page) {
      case 'eco':
      case 'mil': {
        const other: BuildingCategory = page === 'eco' ? 'mil' : 'eco';
        const out: Slot[] = BUILDINGS_BY_CATEGORY[page].map((k) => ({
          id: `build:${k}`, icon: BUILDING_TYPES[k].icon, label: this.ctrl.world_().structureName(0, k), cost: BUILDING_TYPES[k].cost, action: () => this.choose(k),
        }));
        out.push({ id: 'toggleCat', icon: CATEGORY_LABEL[other].icon, label: CATEGORY_LABEL[other].label, pin: true, action: () => this.setPage(other) });
        out.push(back);
        return out;
      }
      case 'stance':
        return [
          ...STANCE_LIST.map((st): Slot => ({
            id: `stance:${st}`, icon: STANCES[st].icon, label: STANCES[st].name,
            action: () => {
              this.ctrl.setStance(st);
              this.setPage(null);
            },
          })),
          back,
        ];
      case 'rally':
        return [
          ...(['food', 'wood', 'gold', 'stone'] as ResourceKind[]).map((r): Slot => ({
            id: `res:${r}`, icon: RESOURCES[r].icon, label: RESOURCES[r].name,
            action: () => {
              this.ctrl.setAutoRally(r);
              this.setPage(null);
            },
          })),
          { id: 'res:none', icon: '✕', label: 'Ingen', action: () => { this.ctrl.setAutoRally(null); this.setPage(null); } },
          back,
        ];
    }
  }

  private slots(): Slot[] {
    const grid = gridLayout();
    if (grid && this.page) return this.pageSlots(this.page);
    // Vänster tummes tryck avmarkerar: knappen behövs bara när det är avstängt.
    const deselect: Slot[] = settings.leftTapDeselect ? [] : [{ icon: '⊘', label: 'Avmarkera', pin: true, action: () => this.ctrl.deselect() }];
    switch (this.mode) {
      case 'villager':
        return [
          grid ? { icon: '🏠', label: 'Ekonomi', action: () => this.setPage('eco') } : { icon: '🏠', label: 'Ekonomi', category: 'eco' },
          grid ? { icon: '🛡️', label: 'Militär', action: () => this.setPage('mil') } : { icon: '🛡️', label: 'Militär', category: 'mil' },
          this.ctrl.villagersSeekingShelter()
            ? { id: 'backToWork', icon: '⚒️', label: 'Tillbaka till arbete', action: () => this.ctrl.backToWork() }
            : { id: 'shelter', icon: '🛖', label: 'Skydd', action: () => this.ctrl.seekShelter() },
          { icon: '✋', label: 'Stopp', action: () => this.ctrl.special('stop') },
          // Lämna det de bär (vid byte av resurs försvinner det annars). Mängden står under namnet.
          ...(settings.dropButton ? [{ id: 'dropOff', icon: '📥', label: 'Lämna', cost: {}, above: true, action: () => this.ctrl.dropOff() }] : []),
          ...deselect,
        ];
      case 'soldier':
        return [
          ...(this.ctrl.selectedScouts().length > 0
            ? [{ id: 'autoScout', icon: '🧭', label: 'Autospana', action: () => this.ctrl.toggleAutoScout() }]
            : []),
          ...(this.ctrl.loadedRams().length > 0 ? [{ id: 'unload', icon: '⬆️', label: 'Släpp ut', action: () => this.ctrl.unloadRams() }] : []),
          // Blidor: ställ upp i förväg eller packa ihop. De gör det också själva när de får en order.
          ...(this.ctrl.deployUp() !== null
            ? [{ id: 'deploy', icon: this.ctrl.deployUp() ? '🔧' : '📦', label: this.ctrl.deployUp() ? 'Ställ upp' : 'Packa ihop', action: () => this.ctrl.toggleDeploy() }]
            : []),
          { id: 'stance', icon: '🔥', label: 'Aggressiv', action: () => (grid ? this.setPage('stance') : this.toggleStanceMenu()) },
          { id: 'follow', icon: '🎥', label: 'Följ', action: () => this.ctrl.toggleFollow() },
          // Borgen tar in soldater, ryttare och munkar.
          ...(this.ctrl.canTakeCover() ? [{ id: 'shelter', icon: '🛖', label: 'Skydd', action: () => this.ctrl.takeCover() }] : []),
          { icon: '✋', label: 'Stopp', action: () => this.ctrl.special('stop') },
          // Joystick med korshår: vänster tummes håll är kö, så anfall-gå har en knapp här.
          ...(settings.controlScheme === 'crosshair' && settings.leftHoldQueue
            ? [{ id: 'attackMove', icon: '🗡️', label: 'Anfall-gå', action: () => this.ctrl.arm('attackMove') }]
            : []),
          ...deselect,
        ];
      case 'herd':
        // Egna får: flytta dem (tryck på marken), följ eller stoppa.
        return [
          { id: 'follow', icon: '🎥', label: 'Följ', action: () => this.ctrl.toggleFollow() },
          { icon: '✋', label: 'Stopp', action: () => this.ctrl.special('stop') },
          ...deselect,
        ];
      case 'building': {
        const p = this.ctrl.structure();
        const out: Slot[] = [];
        if (p?.done) {
          // Militära byggnader: enheterna sitter under byggnadens genvägskort i stället (se prodCards.ts).
          for (const u of unitsUnderCard(p.kind) ? [] : TRAINS[p.kind] ?? []) {
            // Med linjeuppgraderingen tränas den uppgraderade typen (namn och ikon därifrån).
            const d = UNIT_TYPES[this.ctrl.world_().trainKind(0, u)];
            out.push({ id: `train:${u}`, icon: d.icon, label: d.name, cost: d.cost, action: () => this.ctrl.train(u) });
          }
          const next = this.ctrl.world_().nextAge(0);
          for (const t of RESEARCHES[p.kind] ?? []) {
            const d = TECHS[t];
            // Epoker: bara nästa (som i AoE2). I sista epoken ingen.
            if (d.advance && d.advance !== next) continue;
            // Tekniknivåer som i AoE2: det vi redan har försvinner (en klar linjeuppgradering syns redan på
            // träningsknappen), och nästa nivå visas först när föregående är klar. Bara nästa nivå i varje
            // kedja syns alltså – med epoklås om epoken saknas.
            const have = this.ctrl.world_().techs[0];
            if (!d.advance && have.has(t)) continue;
            if (d.requiresTech && !have.has(d.requiresTech)) continue;
            out.push({ id: `tech:${t}`, icon: d.icon, label: d.upgrade ? `⬆ ${d.name}` : d.name, cost: this.ctrl.world_().techCost(0, t), action: () => this.ctrl.research(t) });
          }
          if (p.kind === 'market') {
            for (const r of TRADEABLES) out.push({ id: `sell:${r}`, icon: RESOURCES[r].icon, label: 'Sälj', cost: {}, action: () => this.ctrl.trade(r, 'sell') });
            for (const r of TRADEABLES) out.push({ id: `buy:${r}`, icon: RESOURCES[r].icon, label: 'Köp', cost: {}, action: () => this.ctrl.trade(r, 'buy') });
          }
        }
        // Enheter inne (stadshus, torn): tillbaka till arbetet (återupptar senaste jobbet) och släpp ut.
        if (p && this.ctrl.world_().garrisoned(p.id).length > 0) {
          if (this.ctrl.world_().shelterHasWork(p.id)) {
            out.push({ id: 'backToWork', icon: '⚒️', label: 'Tillbaka till arbete', action: () => this.ctrl.ungarrisonToWork(p.id) });
          }
          out.push({ id: 'ungarrison', icon: '⬆️', label: 'Släpp ut', action: () => this.ctrl.ungarrison(p.id) });
        }
        // Byggnaden skjuter på ett utpekat mål: låt den välja själv igen.
        if (this.ctrl.aiming()) out.push({ id: 'freeFire', icon: '🏹', label: 'Fri eld', action: () => this.ctrl.freeFire() });
        if (p?.kind === 'townCenter' && p.done) {
          out.push({ id: 'auto', icon: '🔁', label: 'Auto', action: () => this.ctrl.toggleAuto() });
          // Samlingsplatsen sätts som en Gå-order (tryck på kartan / joysticken med stadshuset markerat).
          // Den smarta auto-samlingsplatsen (📍 välj resurs) är borttagen.
        }
        // Port: lås / öppna (som i AoE2).
        const gb = this.ctrl.building();
        if (gb && gb.progress >= 1 && BUILDING_TYPES[gb.kind].gate) {
          out.push({ id: 'gateLock', icon: gb.locked ? '🔓' : '🔒', label: gb.locked ? 'Öppna' : 'Lås', action: () => this.ctrl.toggleGateLock() });
        }
        // Riv gäller en byggnad: inte när alla av sorten är markerade.
        if (p && (p.kind !== 'townCenter' || !p.done) && !this.ctrl.groupSelected()) out.push({ id: 'delete', icon: '🗑️', label: 'Riv', action: () => this.onDelete() });
        // Öppnad från TC-kortet med enheter markerade: ⊘ stänger bara panelen.
        if (this.ctrl.peekBuilding !== null) out.push({ icon: '↩️', label: 'Stäng', pin: true, action: () => this.ctrl.closePanel() });
        else out.push(...deselect);
        return out;
      }
      case 'ghost':
        return [
          { icon: '✕', label: 'Avbryt', action: () => this.ctrl.cancelGhost() },
          ...(this.ctrl.ghost?.gateAxis ? [{ icon: '🔄', label: 'Vrid', action: () => this.ctrl.turnGate() }] : []),
        ];
      default:
        return [];
    }
  }

  private render(): void {
    this.bar.innerHTML = '';
    const slots = this.slots();
    // Klostret har många uppgraderingar och munken under sitt kort: hellre en kolumn till än en tredje rad som hamnar under kortet.
    const place = gridPlacement();
    const p = this.mode === 'building' ? this.ctrl.structure() : undefined;
    const wide = !!p && unitsUnderCard(p.kind) && place.left === null && slots.length > place.cols * 2;
    this.cols = wide ? Math.ceil(slots.length / 2) : place.cols;
    const cells = gridLayout() ? gridCells(slots, this.cols) : null;
    slots.forEach((slot, i) => {
      const b = document.createElement('button');
      b.className = 'action-btn';
      if (cells) {
        b.style.gridRow = String(cells[i].row);
        b.style.gridColumn = String(cells[i].col);
      }
      if (slot.id) b.dataset.id = slot.id;
      if (slot.id?.startsWith('build:')) b.dataset.build = slot.id.slice(6);
      if (slot.id?.startsWith('stance:')) b.dataset.stance = slot.id.slice(7);
      if (slot.id?.startsWith('res:')) {
        const r = slot.id.slice(4);
        b.dataset.res = r;
        b.classList.add('rally-item');
        if (r !== 'none') b.style.setProperty('--res', `#${RESOURCES[r as ResourceKind].color.toString(16).padStart(6, '0')}`);
      }
      b.innerHTML = `<span class="icon">${slot.icon}</span><span class="label">${slot.label}</span>`;
      if (slot.cost) {
        b.classList.add('has-cost');
        b.insertAdjacentHTML('beforeend', `<span class="cost">${costText(slot.cost)}</span><span class="badge"></span>`);
      }
      if (slot.id?.startsWith('tech:') && settings.infoTechTags) {
        const tag = techTag(slot.id.slice(5) as TechId, true);
        if (tag) b.insertAdjacentHTML('beforeend', `<span class="eff">${tag}</span>`);
      }
      if (slot.category) {
        const cat = slot.category;
        b.addEventListener('pointerdown', (e) => this.onCategoryDown(e, b, cat));
        b.addEventListener('pointermove', (e) => this.onCategoryMove(e));
        b.addEventListener('pointerup', (e) => this.onCategoryUp(e));
        b.addEventListener('pointercancel', () => (this.dragPointer = null));
      } else if (slot.action) {
        onTap(b, slot.action, this.infoFor(slot));
      }
      this.bar.appendChild(b);
    });
  }

  /** Långt tryck på en knapp: vad uppgraderingen, enheten eller byggnaden gör. */
  private infoFor(slot: Slot): (() => void) | undefined {
    const [what, id] = (slot.id ?? '').split(':');
    if (what === 'tech') return () => this.ctrl.showInfo({ type: 'tech', id: id as TechId });
    if (what === 'train') return () => this.ctrl.showInfo({ type: 'unit', kind: this.ctrl.world_().trainKind(0, id as UnitKind) });
    if (what === 'build') return () => this.ctrl.showInfo({ type: 'building', kind: id as BuildingKind });
    return undefined;
  }

  /** Byggnadens knappar och kö: kostnad, antal i kö, klar forskning, marknadspriser. */
  private updateProduction(): void {
    const p = this.mode === 'building' ? this.ctrl.structure() : undefined;
    const world = this.ctrl.world_();
    const st = p ? world.queueOf(p.id) : null;
    const stock = this.ctrl.stock();
    if (p && st) {
      for (const b of this.bar.querySelectorAll<HTMLElement>('[data-id]')) {
        const [kind, what] = (b.dataset.id ?? '').split(':');
        const cost = b.querySelector('.cost');
        const badge = b.querySelector<HTMLElement>('.badge');
        if (kind === 'train') {
          // Alla av sorten markerade (t.ex. alla stadshus): kön i alla räknas.
          const n = this.ctrl.selectedProducers().reduce((sum, q) => sum + world.queueOf(q.id).queue.filter((x) => x.unit === what).length, 0);
          if (badge) badge.textContent = n ? String(n) : '';
          const lock = lockLabel(world, { unit: what as UnitKind });
          b.classList.toggle('locked', !!lock);
          b.classList.toggle('poor', !lock && !canAfford(stock, UNIT_TYPES[what as UnitKind].cost));
          const txt = lock ?? costText(UNIT_TYPES[what as UnitKind].cost);
          if (cost && cost.textContent !== txt) cost.textContent = txt;
        } else if (kind === 'tech') {
          const id = what as TechId;
          const done = world.techs[0].has(id);
          const queued = st.queue.some((q) => q.tech === id);
          const lock = done || queued ? null : lockLabel(world, { tech: id });
          b.classList.toggle('done', done);
          b.classList.toggle('locked', !!lock);
          b.classList.toggle('poor', !done && !queued && !lock && !canAfford(stock, world.techCost(0, id)));
          if (badge) badge.textContent = done ? '✓' : queued ? '⏳' : '';
          const txt = done ? 'klar' : lock ?? costText(world.techCost(0, id));
          if (cost && cost.textContent !== txt) cost.textContent = txt;
        } else if (kind === 'sell' || kind === 'buy') {
          const r = what as Tradeable;
          const price = world.marketPrices[r];
          const txt = kind === 'sell' ? `${TRADE_AMOUNT}→${marketSellPrice(price)}🪙` : `${marketBuyPrice(price)}🪙→${TRADE_AMOUNT}`;
          if (cost && cost.textContent !== txt) cost.textContent = txt;
          b.classList.toggle('poor', kind === 'sell' ? stock[r] < TRADE_AMOUNT : stock.gold < marketBuyPrice(price));
        }
      }
    }
    // Kön ovanför fältet: tryck på en sak = ta bort den (pengarna tillbaka).
    const queue = st?.queue ?? [];
    const qkey = queue.map((q) => q.unit ?? q.tech).join(',');
    if (qkey !== this.queueKey) {
      this.queueKey = qkey;
      this.queueRow.innerHTML = '';
      queue.forEach((q, i) => {
        const el = document.createElement('button');
        el.className = 'queue-item';
        el.innerHTML = `<span class="icon">${q.unit ? UNIT_TYPES[world.trainKind(0, q.unit)].icon : TECHS[q.tech!].icon}</span><span class="qbar"></span>`;
        onTap(el, () => this.ctrl.cancelQueue(i));
        this.queueRow.appendChild(el);
      });
    }
    this.queueRow.style.display = queue.length ? 'flex' : 'none';
    if (queue.length && st) {
      const r = this.bar.getBoundingClientRect();
      this.queueRow.style.left = `${r.left}px`;
      // Fältet längst ner (direkt-läget): kön ovanför. Korshårsläget: fältet sitter högt, kön under.
      this.queueRow.style.top = directScheme() || gridLayout() ? `${r.top - rowMetrics().queueUp}px` : `${r.bottom + 8}px`;
      const first = queue[0];
      const time = first.unit ? UNIT_TYPES[world.trainKind(0, first.unit)].trainTime : TECHS[first.tech!].time;
      const bar = this.queueRow.querySelector<HTMLElement>('.qbar');
      if (bar) bar.style.width = `${Math.min(100, (st.progress / time) * 100)}%`;
    }
  }

  private onDelete(): void {
    const now = performance.now();
    if (settings.deleteConfirm && this.deleteArmedAt < 0) {
      this.deleteArmedAt = now;
      navigator.vibrate?.(10);
      return;
    }
    this.deleteArmedAt = -1;
    this.ctrl.deleteSelectedBuilding();
  }

  // --- Hållning: en rad med tre val ovanför fältet ---

  private toggleStanceMenu(): void {
    if (this.stanceOpen) {
      this.closeMenu();
      return;
    }
    this.closeMenu();
    this.stanceOpen = true;
    const barRect = this.bar.getBoundingClientRect();
    const m = rowMetrics();
    STANCE_LIST.forEach((st: Stance, i) => {
      const def = STANCES[st];
      const el = document.createElement('button');
      el.className = 'build-item stance-item';
      el.dataset.stance = st;
      el.innerHTML = `<span class="icon">${def.icon}</span><span class="label">${def.name}</span>`;
      el.style.left = `${barRect.left + m.half + i * m.spacing}px`;
      el.style.top = `${directScheme() ? barRect.top - m.up : barRect.bottom + m.up}px`;
      el.addEventListener('click', () => {
        this.ctrl.setStance(st);
        this.closeMenu();
      });
      this.menu.appendChild(el);
    });
    this.menu.style.display = 'block';
    this.packRow(barRect.left);
  }

  /** Små knappar: raden ovanför/under fältet har olika breda knappar – lägg dem tätt efter varandra. */
  private packRow(left: number): void {
    if (!settings.compactButtons) return;
    let x = left;
    for (const el of this.menu.querySelectorAll<HTMLElement>('.stance-item')) {
      el.style.left = `${x}px`;
      x += el.offsetWidth + 5;
    }
  }

  // --- Stadshusets samlingsplats: en rad med resurserna (smart auto-samlingsplats) ---

  // --- Byggmeny: tryck för att öppna, eller håll och dra till en byggnad och släpp ---

  private onCategoryDown(e: PointerEvent, btn: HTMLButtonElement, cat: BuildingCategory): void {
    e.preventDefault();
    if (this.openCategory === cat) {
      this.closeMenu();
      return;
    }
    this.openMenu(btn, cat);
    this.dragPointer = e.pointerId;
    btn.setPointerCapture(e.pointerId);
    navigator.vibrate?.(6);
  }

  private onCategoryMove(e: PointerEvent): void {
    if (e.pointerId !== this.dragPointer) return;
    const moved = Math.hypot(e.clientX - this.dragOrigin.x, e.clientY - this.dragOrigin.y);
    let best: BuildingKind | null = null;
    if (moved > 30) {
      let bd = PICK_RADIUS;
      for (const it of this.items) {
        const d = Math.hypot(e.clientX - it.x, e.clientY - it.y);
        if (d < bd) {
          bd = d;
          best = it.kind;
        }
      }
    }
    if (best !== this.highlighted) {
      this.highlighted = best;
      for (const it of this.items) it.el.classList.toggle('hot', it.kind === best);
      if (best) navigator.vibrate?.(4);
    }
  }

  private onCategoryUp(e: PointerEvent): void {
    if (e.pointerId !== this.dragPointer) return;
    this.dragPointer = null;
    if (this.highlighted) this.choose(this.highlighted);
    // annars: menyn står kvar öppen så att man kan trycka på en byggnad
  }

  private openMenu(btn: HTMLButtonElement, cat: BuildingCategory): void {
    this.closeMenu();
    this.openCategory = cat;
    btn.classList.add('open');
    this.bar.classList.add('menu-open');
    const r = btn.getBoundingClientRect();
    const ox = r.left + r.width / 2;
    const oy = r.top + r.height / 2;
    this.dragOrigin = { x: ox, y: oy };
    const kinds = BUILDINGS_BY_CATEGORY[cat];
    // Fältet längst ner (direkt-läget): byggnaderna i en rad precis ovanför fältet, nära tummen.
    const bottom = directScheme();
    const fan = !bottom && settings.buildMenuStyle === 'fan';
    const barRect = this.bar.getBoundingClientRect();

    kinds.forEach((kind, i) => {
      const def = BUILDING_TYPES[kind];
      const el = document.createElement('button');
      el.className = 'build-item';
      el.innerHTML = `<span class="icon">${def.icon}</span><span class="label">${def.name}</span><span class="cost">${costText(def.cost)}${def.wall ? '/ruta' : ''}</span>`;
      let x: number;
      let y: number;
      if (fan) {
        // Bågen öppnar sig åt höger, mot skärmens mitt. Samma byggnad hamnar alltid i samma riktning.
        const n = kinds.length;
        const spread = n === 1 ? 0 : FAN_SPREAD * Math.min(1, (n - 1) / 4);
        const radius = n === 1 ? FAN_MIN_RADIUS : Math.max(FAN_MIN_RADIUS, ((n - 1) * FAN_ITEM_SPACING) / spread);
        const a = n === 1 ? 0 : -spread / 2 + (spread * i) / (n - 1);
        x = ox + Math.cos(a) * radius;
        y = Math.min(window.innerHeight - 36, Math.max(36, oy + Math.sin(a) * radius));
      } else if (bottom) {
        // Byggnaderna är runda knappar (52 px när knapparna är små).
        const c = settings.compactButtons;
        x = barRect.left + (c ? 26 : 31) + i * (c ? 58 : ROW_SPACING);
        y = barRect.top - (c ? 34 : 48);
      } else {
        x = 40 + i * 72;
        y = r.top - 48;
      }
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
      el.addEventListener('click', () => this.choose(kind));
      this.menu.appendChild(el);
      this.items.push({ el, kind, x, y });
    });
    this.menu.style.display = 'block';
  }

  private choose(kind: BuildingKind): void {
    this.closeMenu();
    this.ctrl.startGhost(kind);
    navigator.vibrate?.(10);
  }

  private closeMenu(): void {
    this.openCategory = null;
    this.stanceOpen = false;
    this.rallyOpen = false;
    this.highlighted = null;
    this.items = [];
    this.menu.innerHTML = '';
    this.menu.style.display = 'none';
    this.bar.querySelectorAll('.open').forEach((el) => el.classList.remove('open'));
    this.bar.classList.remove('menu-open');
  }
}

/**
 * Rutnätets platser (rad räknad uppifrån i CSS-griden). Allt hålls så lågt som möjligt: nedersta raden
 * fylls först, fästa knappar (Tillbaka, växla, Avmarkera) sitter alltid längst till höger i nedersta raden,
 * och fler knappar än som får plats staplas uppåt.
 */
function gridCells(slots: Slot[], cols: number): { row: number; col: number }[] {
  const pinned = slots.filter((s) => s.pin).length;
  const above = slots.filter((s) => s.above).length;
  const low = Math.max(1, Math.ceil((slots.length - above) / cols));
  const rows = low + (above ? 1 : 0);
  const free: { r: number; c: number }[] = [];
  for (let r = 0; r < low; r++) for (let c = 0; c < cols; c++) if (!(r === 0 && c >= cols - pinned)) free.push({ r, c });
  let fi = 0;
  let pi = 0;
  let ai = 0;
  return slots.map((s) => {
    const cell = s.above ? { r: low, c: ai++ } : s.pin ? { r: 0, c: cols - pinned + pi++ } : free[fi++];
    return { row: rows - cell.r, col: cell.c + 1 };
  });
}
