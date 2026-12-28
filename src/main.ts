import * as THREE from 'three';
import './style.css';
import { installIcons } from './ui/icons';
import { settings, camViewWidth, setSetting, onSettingChange, directScheme, joystickScheme, crossPanScheme, crosshairScheme } from './settings';
import { heightAt } from './sim/testMap';
import { World, TICK_SECONDS, type RevealMode } from './sim/world';
import { Ai, type AiLevel } from './sim/ai';
import { buildWorld, type WorldView } from './render/world';
import { buildingModelTop } from './render/buildings';
import { StructureFx } from './render/structureFx';
import { UnitsView } from './render/unitsView';
import { RallyLines } from './render/rallyLines';
import { CameraRig } from './render/cameraRig';
import { audio } from './audio/engine';
import { Director } from './audio/director';
import { cue, CueRank } from './audio/cues';
import { PALETTE } from './render/palette';
import { Joystick } from './input/joystick';
import { ThumbPan } from './input/thumbPan';
import { BoxSelect } from './input/boxSelect';
import { CrossHold } from './input/crossHold';
import { DirectTouch } from './input/directTouch';
import { Pause } from './ui/pause';
import { InfoPanel } from './ui/infoPanel';
import { readKeyboard, onKey } from './input/keyboard';
import { zoneAt, TAP_MAX_MOVE_PX, tapMaxSeconds, leftThumbAt } from './input/zones';
import { Controller } from './game/controller';
import { createControlPanel } from './ui/controlPanel';
import { ActionBar } from './ui/actionBar';
import { BuildingCancel } from './ui/buildingCancel';
import { ShelterButtons } from './ui/shelterButtons';
import { ResourceBar } from './ui/resourceBar';
import { FloatingText } from './ui/floatingText';
import { Hud } from './ui/hud';
import { TcCards } from './ui/tcCards';
import { Banner } from './ui/banner';
import { QueueHint } from './ui/queueHint';
import { Minimap } from './ui/minimap';
import { Waypoints } from './render/waypoints';
import { FogOfWar } from './render/fogOfWar';
import { AGE_INFO, TECHS, BUILDING_TYPES, isAnimal, type GameMode } from './sim/defs';
import {
  parseBattleSetup, brushHeight, paintTrees, eraseAt, placeBattleBuilding, type BattleSetup,
} from './sim/battle';
import { BattleLab } from './ui/battleLab';

const app = document.getElementById('app')!;
// Guldikonen: 🪙 (silvermynt på iPhone) ritas som en guldtacka i hela gränssnittet.
installIcons(document.body);

// --- Renderare ---
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setClearColor(PALETTE.sky);
renderer.shadowMap.enabled = settings.shadows;
renderer.shadowMap.type = THREE.PCFShadowMap; // skarpa skuggor
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(PALETTE.sky);

// Varmt dagsljus. Solen följer kameran så att skuggorna alltid är skarpa i bild.
scene.add(new THREE.HemisphereLight(0xfff4e0, 0x8f8462, 1.35));
const sun = new THREE.DirectionalLight(0xffe9c4, 2.4);
const SUN_OFFSET = new THREE.Vector3(-14, 26, 10);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0008;
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);

// --- Värld ---
/** Sant medan vi själva skriver ett nytt frö (så att det inte startar ännu en match). */
let seeding = false;
/**
 * Ny värld. fresh = en ny match: med "Ny karta varje match" slumpas ett nytt frö (som i AoE2:
 * ny karta och ny startplats varje gång). Fröet skrivs in i inställningarna så att det syns.
 */
// Stridslabbets uppställning (sparas i telefonen, så att den finns kvar efter en omladdning).
const BATTLE_KEY = 'mobile-rts.battle.v1';
let battleSetup: BattleSetup = parseBattleSetup(localStorage.getItem(BATTLE_KEY));
const newWorld = (fresh = true): World => {
  if (fresh && settings.randomMap && settings.gameMode !== 'sandbox' && settings.gameMode !== 'battle') {
    seeding = true;
    setSetting('mapSeed', 1 + Math.floor(Math.random() * 99999));
    seeding = false;
  }
  if (settings.gameMode === 'battle') {
    const w = new World(1, 'battle', battleSetup.size, battleSetup);
    w.ais = battleSetup.teams.map((t, o) => (t.ai ? new Ai(o, 'hard', true) : null));
    return w;
  }
  // Testläget är en vanlig match med fusk (world.cheats sätts varje bildruta).
  const w = new World(settings.mapSeed, (settings.gameMode === 'test' ? 'match' : settings.gameMode) as GameMode, settings.mapSize, null, settings.animalForestGap);
  w.reveal[0] = settings.revealMap as RevealMode;
  w.updateVisibility();
  setupAi(w);
  return w;
};

/** Datorns motståndare (spelare 1) i match och testläge. */
function setupAi(w: World): void {
  if (w.mode === 'battle') return; // stridslabbets lag styrs av uppställningen
  const level = settings.aiLevel as AiLevel | 'off';
  if (level === 'off' || settings.gameMode === 'sandbox') {
    w.ais[1] = null;
    return;
  }
  const ai = w.ais[1];
  if (ai instanceof Ai) ai.setLevel(level);
  else w.ais[1] = new Ai(1, level);
}
let world = newWorld();
let worldView: WorldView = buildWorld(world.map);
scene.add(worldView.root);
const unitsView = new UnitsView(world);
scene.add(unitsView.root);
const structureFx = new StructureFx(world);
scene.add(structureFx.root);
const rallyLines = new RallyLines(world);
scene.add(rallyLines.root);
const waypoints = new Waypoints(world);
scene.add(waypoints.root);
const fog = new FogOfWar(world);
unitsView.sees = (x, z) => fog.sees(x, z);
structureFx.sees = unitsView.sees;
structureFx.modelOf = (id) => (id < 0 ? worldView.townCenterModel(id) : unitsView.modelOf(id));
// Ljuden räknas fram vid sidan av när spelet har kommit igång.
window.setTimeout(() => audio.load(), 300);
// Alla knappar tickar till. Ger knappen en order eller öppnar något hörs det ljudet i stället.
window.addEventListener('pointerup', (e) => {
  if (e.target instanceof Element && e.target.closest('button, select, input[type=checkbox]')) cue('tap', CueRank.Tap);
}, { capture: true, passive: true });

/** Kameran börjar över spelarens stadshus (som i AoE2). */
const lookAtStart = () => {
  // Stridslabbet: mitt emellan lagen. Annars spelarens stadshus.
  const [a, b] = world.map.playerStarts;
  if (world.mode !== 'battle') {
    rig.lookAt(a.tx, a.tz + 0.5);
    return;
  }
  rig.lookAt((a.tx + b.tx) / 2, (a.tz + b.tz) / 2);
  // Panelen täcker högra delen: lagens mitt hamnar mitt i det som syns till vänster om den.
  const W = window.innerWidth;
  const H = window.innerHeight;
  const p0 = rig.screenToGround(W / 2, H / 2);
  const p1 = rig.screenToGround(W / 2 + 100, H / 2);
  if (!p0 || !p1) return;
  const shift = (Math.min(330, W * 0.46) + 8) / 2;
  rig.lookAt(rig.target.x + ((p1.x - p0.x) / 100) * shift, rig.target.z + ((p1.z - p0.z) / 100) * shift);
};
const rig = new CameraRig(world.map);
const director = new Director(rig.target, (x, z) => fog.sees(x, z));
director.setWorld(world);
lookAtStart();
const ctrl = new Controller(world, rig);
// Byggnader träffas på skärmen efter de riktiga modellernas höjd (tak och väggar, inte bara marken).
ctrl.structureTop = buildingModelTop;

function rebuildWorld(fresh = true, keepCamera = false): void {
  scene.remove(worldView.root);
  worldView.dispose();
  world = newWorld(fresh);
  worldView = buildWorld(world.map);
  worldView.grid.visible = settings.showGrid;
  scene.add(worldView.root);
  unitsView.setWorld(world);
  structureFx.setWorld(world);
  rallyLines.setWorld(world);
  waypoints.setWorld(world);
  ctrl.setWorld(world);
  pause.set(false);
  rig.setMap(world.map);
  fog.setWorld(world);
  if (!keepCamera) lookAtStart();
  floating.clear();
  banner.clear();
  director.setWorld(world);
  overlay.classList.toggle('mode-battle', world.mode === 'battle');
  lab.setVisible(world.mode === 'battle');
  if (world.mode === 'battle') {
    lab.setRunning(false);
    labStart = null;
  }
}

// Markerar rutan under korshåret.
const tileMarker = new THREE.LineLoop(
  new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3)),
  new THREE.LineBasicMaterial({ color: PALETTE.crosshairTile, transparent: true, opacity: 0.8 }),
);
scene.add(tileMarker);

// --- UI ---
const overlay = document.createElement('div');
overlay.className = 'overlay';
app.appendChild(overlay);

const touchLayer = document.createElement('div');
touchLayer.className = 'touch-layer';
overlay.appendChild(touchLayer);

const hud = new Hud(overlay);
// Snabbt tryck på joystickytan: rakt på en egen enhet = markera den (båda tummarna kan markera), annars order.
const joystick = new Joystick(touchLayer, (x, y, t) => {
  // Joystick med fri box: trycket gäller precis där tummen är (som ett tryck på kartan).
  if (joystickScheme()) ctrl.directTap(x, y, t);
  else if (!ctrl.selectUnderThumb(x, y, t)) ctrl.executeContext();
});
const box = new BoxSelect(touchLayer, rig, (x, y, t) => ctrl.beginBox(x, y, t));
// Korshår + panorera: höger tumme drar kartan; ett snabbt tryck gäller som joystickytans tryck.
const thumbPan = new ThumbPan(
  rig,
  (x, y, t) => {
    if (!ctrl.selectUnderThumb(x, y, t)) ctrl.executeContext();
  },
  () => ctrl.stopFollow(),
);
const direct = new DirectTouch(touchLayer, rig, ctrl);
// Korshårslägena: håll tummen stilla på box-ytan / panoreringsytan = anfall-gå till korshåret.
const crossHold = new CrossHold(touchLayer, ctrl);
const isDirect = directScheme;
// Flytande knappar över byggnader (avbryt bygge, släpp ut ur skydd): eget lager ovanför touch-lagret men under åtgärdsfältet och menyerna.
const cancelLayer = document.createElement('div');
cancelLayer.className = 'cancel-layer';
touchLayer.after(cancelLayer);
const buildingCancel = new BuildingCancel(cancelLayer, ctrl, rig, () => world);
const shelterButtons = new ShelterButtons(cancelLayer, ctrl, rig, () => world);
const floating = new FloatingText(cancelLayer, rig);
const resourceBar = new ResourceBar(overlay);
const actionBar = new ActionBar(overlay, ctrl);
const infoPanel = new InfoPanel(overlay, ctrl);
const tcCards = new TcCards(overlay, ctrl);
const banner = new Banner(overlay);
// ⇧ Kö vid vänster tumme medan den hålls (ordrar med höger tumme läggs i kön).
const queueHint = new QueueHint(touchLayer);
const minimap = new Minimap(overlay, rig, ctrl, () => world);
const pause = new Pause(overlay);
const panel = createControlPanel(overlay, {
  randomMap: () => setSetting('mapSeed', 1 + Math.floor(Math.random() * 99999)),
  newMatch: () => rebuildWorld(),
});

worldView.grid.visible = settings.showGrid;

// --- Stridslabbet ---
/** När striden startade (för tiden och hälsan i procent), null = uppställning. */
let labStart: { time: number; hp: [number, number]; end?: number } | null = null;
/** Uppställningen ändrades: världen byggs om (högst var 120:e ms medan man drar). */
let labDirty = false;
let labRebuiltAt = 0;
const lab = new BattleLab(overlay, () => battleSetup, {
  changed: () => {
    labDirty = true;
  },
  start: () => startBattle(),
  again: () => {
    rebuildWorld(false, true);
    startBattle();
  },
  edit: () => rebuildWorld(false, true),
});
lab.setVisible(world.mode === 'battle');
overlay.classList.toggle('mode-battle', world.mode === 'battle');

function saveBattle(): void {
  try {
    localStorage.setItem(BATTLE_KEY, JSON.stringify(battleSetup));
  } catch {
    // Fullt eller avstängt: uppställningen gäller bara den här gången.
  }
}

function startBattle(): void {
  if (labDirty) {
    labDirty = false;
    rebuildWorld(false, true);
  }
  lab.setRunning(true);
  labStart = { time: world.time, hp: [teamHp(0), teamHp(1)] };
}

const fighter = (u: { hp: number; kind: Parameters<typeof isAnimal>[0] }) => u.hp > 0 && !isAnimal(u.kind) && u.kind !== 'dummy';
function teamHp(owner: number): number {
  let s = 0;
  for (const u of world.units) if (u.owner === owner && fighter(u)) s += u.hp;
  return s;
}

/** Ett drag med ett verktyg på kartan (ett finger). */
interface LabStroke {
  id: number;
  ev: PointerEvent;
  startX: number;
  startY: number;
  moved: number;
  /** Höjden där draget började (Platta drar mot den). */
  level: number;
  last: { x: number; z: number } | null;
  /** När fingret sattes ner (ms). Verktyget väntar en stund: kommer ett andra finger är det en panorering. */
  t: number;
}
const STROKE_DELAY_MS = 80;
const strokeLive = (st: LabStroke, now: number) => st.moved > 6 || now - st.t > STROKE_DELAY_MS;
let stroke: LabStroke | null = null;
const labGround = new THREE.Vector3();

/** Verktyget på en punkt på kartan (träd, sudd, murar: längs linjen sedan förra punkten). */
function labApply(sx: number, sy: number, tap: boolean): void {
  const g = rig.screenToGround(sx, sy, labGround);
  if (!g) return;
  const tool = lab.tool;
  const s = battleSetup;
  const at = { x: g.x, z: g.z };
  const from = stroke?.last ?? at;
  // Steg längs linjen så att ett snabbt drag inte lämnar hål.
  const steps = Math.max(1, Math.ceil(Math.hypot(at.x - from.x, at.z - from.z) / 0.4));
  let changed = false;
  for (let i = 1; i <= steps; i++) {
    const x = from.x + ((at.x - from.x) * i) / steps;
    const z = from.z + ((at.z - from.z) * i) / steps;
    if (tool === 'trees') changed = paintTrees(s, x, z, lab.radius(), true) || changed;
    else if (tool === 'erase') changed = eraseAt(s, x, z, lab.radius()) || changed;
    else if (tool === 'build' && BUILDING_TYPES[lab.buildKind].wall) {
      changed = placeBattleBuilding(s, lab.buildKind, Math.floor(x), Math.floor(z), lab.team) || changed;
    }
  }
  if (tap && tool === 'build' && !BUILDING_TYPES[lab.buildKind].wall) {
    const size = BUILDING_TYPES[lab.buildKind].size;
    changed = placeBattleBuilding(s, lab.buildKind, Math.floor(at.x - size / 2 + 0.5), Math.floor(at.z - size / 2 + 0.5), lab.team);
  }
  if (tap && tool === 'anchor') {
    s.teams[lab.team].x = Math.min(s.size - 2, Math.max(2, at.x));
    s.teams[lab.team].z = Math.min(s.size - 2, Math.max(2, at.z));
    changed = true;
    lab.tool = 'none';
    lab.refresh();
  }
  if (stroke) stroke.last = at;
  if (changed) labDirty = true;
}

/** Höjdverktygen verkar så länge fingret ligger kvar (varje bildruta). */
function labHeightFrame(dt: number): void {
  if (!stroke || !lab.painting() || !strokeLive(stroke, performance.now())) return;
  const tool = lab.tool;
  if (tool !== 'raise' && tool !== 'lower' && tool !== 'flatten' && tool !== 'smooth') return;
  const g = rig.screenToGround(stroke.ev.clientX, stroke.ev.clientY, labGround);
  if (!g) return;
  brushHeight(battleSetup, g.x, g.z, lab.radius(), tool, dt * (tool === 'raise' || tool === 'lower' ? 1.4 : 1.2), stroke.level);
  labDirty = true;
}

// --- Inmatningsrouter: varje beröring tillhör den zon den började i ---
type Owner = 'joy' | 'pad' | 'map' | 'direct' | 'thumb' | 'place' | 'edit';
const owners = new Map<number, Owner>();
const mapTaps = new Map<number, { x: number; y: number; t: number; moved: number }>();
let lastPadTap = 0;

/** Vänster tumme som vilar på skärmen, eller null. */
const leftHold = () => (settings.leftHoldQueue ? (isDirect() ? direct.leftHold() : box.leftHold()) : null);
/** Håll vänster tumme = kö. lifted = pekaren som just lyfts (den håller inte längre). */
function syncQueue(lifted?: number): void {
  const h = leftHold();
  ctrl.queueHeld = !!h && h.id !== lifted && (ctrl.selection.size > 0 || !!ctrl.ghost);
}

touchLayer.addEventListener('pointerdown', (e) => {
  if (panel.isOpen()) return;
  syncQueue();
  // Stridslabbet: ett finger ritar med verktyget. Ett andra finger avbryter draget och panorerar (som vanligt).
  if (stroke && owners.get(stroke.id) === 'edit') {
    if (!isDirect()) return;
    const first = stroke;
    stroke = null;
    owners.set(first.id, 'direct');
    direct.down(first.ev);
    touchLayer.setPointerCapture(e.pointerId);
    owners.set(e.pointerId, 'direct');
    direct.down(e);
    return;
  }
  if (lab.painting() && (isDirect() || zoneAt(e.clientX, e.clientY) === 'map')) {
    touchLayer.setPointerCapture(e.pointerId);
    owners.set(e.pointerId, 'edit');
    const g = rig.screenToGround(e.clientX, e.clientY, labGround);
    stroke = { id: e.pointerId, ev: e, startX: e.clientX, startY: e.clientY, moved: 0, level: g ? heightAt(world.map, g.x, g.z) : 0, last: null, t: performance.now() };
    return;
  }
  if (joystickScheme() && zoneAt(e.clientX, e.clientY) === 'joy' && !joystick.active) {
    // Fri box: joystickytan nere till höger styr kameran, resten av skärmen är direkt.
    touchLayer.setPointerCapture(e.pointerId);
    owners.set(e.pointerId, 'joy');
    joystick.down(e);
    return;
  }
  if (isDirect()) {
    touchLayer.setPointerCapture(e.pointerId);
    owners.set(e.pointerId, 'direct');
    direct.down(e);
    return;
  }
  const zone = zoneAt(e.clientX, e.clientY);
  // Korshårslägena: medan en byggnad placeras placerar vänster tumme (hela vänstra halvan) vid korshåret.
  // Förlåtande: ingen tidsgräns och ingen box, bara en gräns för hur långt tummen får glida.
  if (ctrl.ghost && crosshairScheme() && settings.leftThumbPlace && zone !== 'joy' && e.clientX < window.innerWidth / 2) {
    touchLayer.setPointerCapture(e.pointerId);
    owners.set(e.pointerId, 'place');
    mapTaps.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp, moved: 0 });
    return;
  }
  if (zone === 'joy' && crossPanScheme()) {
    if (thumbPan.active) return;
    touchLayer.setPointerCapture(e.pointerId);
    owners.set(e.pointerId, 'thumb');
    thumbPan.down(e);
    return;
  }
  if (zone === 'joy' && joystick.active) return;
  if (zone === 'pad' && box.active) return;
  touchLayer.setPointerCapture(e.pointerId);
  owners.set(e.pointerId, zone);
  if (zone === 'joy') joystick.down(e);
  else if (zone === 'pad') {
    ctrl.queueUsed = false;
    box.down(e);
  } else mapTaps.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp, moved: 0 });
});

touchLayer.addEventListener('pointermove', (e) => {
  const o = owners.get(e.pointerId);
  if (o === 'edit' && stroke && stroke.id === e.pointerId) {
    stroke.ev = e;
    stroke.moved = Math.max(stroke.moved, Math.hypot(e.clientX - stroke.startX, e.clientY - stroke.startY));
    if (strokeLive(stroke, performance.now())) labApply(e.clientX, e.clientY, false);
    return;
  }
  if (o === 'direct') direct.move(e);
  else if (o === 'thumb') thumbPan.move(e);
  else if (o === 'joy') joystick.move(e);
  else if (o === 'pad') {
    // Har vänster tumme hållits för köade ordrar blir det ingen box av den.
    if (!ctrl.queueUsed) box.move(e);
  } else if (o === 'map' || o === 'place') {
    const t = mapTaps.get(e.pointerId);
    if (t) t.moved = Math.max(t.moved, Math.hypot(e.clientX - t.x, e.clientY - t.y));
  }
});

const onPointerEnd = (e: PointerEvent) => {
  const o = owners.get(e.pointerId);
  owners.delete(e.pointerId);
  syncQueue(e.pointerId);
  if (o === 'edit') {
    if (stroke && stroke.id === e.pointerId) {
      if (e.type === 'pointerup' && stroke.moved <= TAP_MAX_MOVE_PX * 1.5) labApply(e.clientX, e.clientY, true);
      stroke = null;
      labRebuiltAt = 0; // bygg om direkt när fingret lyfts
    }
    return;
  }
  if (o === 'direct') {
    direct.up(e);
    ctrl.setHover(null);
  } else if (o === 'thumb') {
    // Har tummen hållits till anfall-gå räknas lyftet inte som ett tryck.
    if (crossHold.release(e.pointerId)) thumbPan.reset();
    else thumbPan.up(e);
  } else if (o === 'joy') joystick.up(e);
  else if (o === 'pad') {
    const res = box.up(e);
    const held = crossHold.release(e.pointerId) || ctrl.queueUsed;
    // En påbörjad byggnad ligger kvar även om vänster tumme drar.
    if (!held && res.type === 'box' && !ctrl.ghost) ctrl.selectRect(res.rect);
    ctrl.setHover(null);
    if (!held && res.type === 'tap') {
      const now = e.timeStamp;
      ctrl.noteBoxTap(e.clientX, e.clientY, res.downAt, now);
      // Vänster tumme avmarkerar. Fanns inget att avmarkera markerar trycket under korshåret.
      if (ctrl.leftTap(e.clientX, e.clientY, now)) return;
      // Rakt på en egen enhet under tummen: markera den. Annars ytans vanliga tryck.
      if (ctrl.selectUnderThumb(e.clientX, e.clientY, now)) {
        lastPadTap = now;
        return;
      }
      if (settings.leftTapDeselect) ctrl.selectAtCrosshair(now);
      else if (settings.padTapAction === 'smart') {
        // Som joystickytan: order när något är markerat, annars markera under korshåret.
        ctrl.padTapSmart(now);
      } else if (settings.padTapAction === 'select') ctrl.selectAtCrosshair(now);
      else if (settings.padTapAction === 'deselect') ctrl.deselect();
      else if (now - lastPadTap < 350) ctrl.deselect();
      else ctrl.executeContext();
      lastPadTap = now;
    }
  } else if (o === 'place') {
    const t = mapTaps.get(e.pointerId);
    mapTaps.delete(e.pointerId);
    if (t && e.type === 'pointerup' && t.moved <= settings.leftThumbPlaceMove && ctrl.ghost) ctrl.executeContext();
  } else if (o === 'map') {
    const t = mapTaps.get(e.pointerId);
    mapTaps.delete(e.pointerId);
    if (t && e.type === 'pointerup' && t.moved <= TAP_MAX_MOVE_PX && (e.timeStamp - t.t) / 1000 <= tapMaxSeconds()) {
      if (!leftThumbAt(t.x) || !ctrl.leftTap(e.clientX, e.clientY, e.timeStamp)) ctrl.directTap(e.clientX, e.clientY, e.timeStamp);
    }
  }
};
touchLayer.addEventListener('pointerup', onPointerEnd);
touchLayer.addEventListener('pointercancel', onPointerEnd);

// Tangentbord (dator): mellanslag = order, Esc = avbryt/avmarkera.
onKey(' ', () => ctrl.executeContext());
onKey('p', () => world.mode !== 'battle' && pause.toggle());
onKey('escape', () => (ctrl.infoTopic ? (ctrl.infoTopic = null) : ctrl.ghost ? ctrl.cancelGhost() : ctrl.deselect()));

onSettingChange((key) => {
  switch (key) {
    case 'mapSeed':
      // Ett frö som spelaren skrev in (eller tärningen): spela just den kartan.
      if (!seeding) rebuildWorld(false);
      break;
    case 'gameMode':
      rebuildWorld();
      break;
    case 'aiLevel':
      setupAi(world);
      break;
    case 'mapSize':
      rebuildWorld(false);
      break;
    case 'revealMap':
      world.reveal[0] = settings.revealMap as RevealMode;
      world.updateVisibility();
      break;
    case 'controlScheme':
      owners.clear();
      direct.reset();
      thumbPan.reset();
      crossHold.reset();
      ctrl.cancelGhost();
      rig.stopGlide();
      break;
    case 'shadows':
      renderer.shadowMap.enabled = settings.shadows;
      scene.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | undefined;
        if (m) m.needsUpdate = true;
      });
      break;
    case 'pixelRatio':
    case 'camZoom':
    case 'camPitch':
      resize();
      break;
    case 'showGrid':
      worldView.grid.visible = settings.showGrid;
      break;
    default:
      joystick.refresh();
  }
});

// Hindra webbläsarens egna gester (zoom, scroll, långtrycksmeny).
for (const ev of ['gesturestart', 'gesturechange', 'contextmenu'] as const) {
  document.addEventListener(ev, (e) => e.preventDefault());
}
document.addEventListener('touchmove', (e) => {
  if (!(e.target as HTMLElement).closest('.panel, .lab-body, .info-sheet')) e.preventDefault();
}, { passive: false });

function resize(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, settings.pixelRatio));
  renderer.setSize(w, h);
  rig.resize(w, h);
  joystick.refresh();
}
window.addEventListener('resize', resize);
resize();
if (world.mode === 'battle') lookAtStart(); // nu när kameran har rätt bildformat

// --- Spelloop: simuleringen i fast takt, renderingen så ofta som möjligt ---
let lastFrame = performance.now();
const hit = new THREE.Vector3();
let simAcc = 0;

function frame(): void {
  const now = performance.now();
  const dt = Math.min((now - lastFrame) / 1000, 0.1);
  lastFrame = now;

  // Stridslabbet: ingen tid går medan man ställer upp, och striden kan pausas och snabbas upp.
  if (world.mode === 'battle') {
    labHeightFrame(dt);
    if (labDirty && !lab.running && now - labRebuiltAt > 120) {
      labDirty = false;
      labRebuiltAt = now;
      rebuildWorld(false, true);
      saveBattle();
    }
    if (lab.running && !lab.paused) simAcc += dt * lab.speed;
  } else if (!pause.active) simAcc += dt;
  // Tempo från inställningarna (multiplikatorer på fart, insamling, skada, bygge och träning).
  const tu = world.tuning;
  tu.move = settings.tempoMove;
  tu.gather = settings.tempoGather;
  tu.damage = settings.tempoDamage;
  tu.build = settings.tempoBuild;
  tu.crew = settings.buildCrew === 33 ? 1 / 3 : settings.buildCrew / 100;
  tu.train = settings.tempoTrain;
  world.autoReseed[0] = settings.farmAutoReseed;
  world.farmSpread[0] = settings.farmSpread;
  world.buildDropOff[0] = settings.buildDropOff;
  world.autoBuildRadius = settings.autoBuildRadius;
  if (world.mode !== 'battle') world.reveal[0] = settings.revealMap as RevealMode;
  world.animalTuning.carcassDecay = settings.carcassDecay;
  world.animalTuning.deerScare = settings.deerScareRadius;
  world.spotTuning.tree = settings.gatherSpotsTree;
  world.spotTuning.node = settings.gatherSpotsNode;
  world.spotTuning.carcass = settings.gatherSpotsCarcass;
  world.spotTuning.wait = settings.gatherWait;
  world.spotTuning.build = settings.buildReach;
  world.spotTuning.search = settings.gatherSearch;
  world.treeTuning.fellHits = settings.treeFellHits;
  world.treeTuning.chopSeconds = settings.treeChopTime;
  world.treeTuning.loneMax = settings.loneTreeMax;
  world.relicTuning.goldPerSecond = settings.relicGold;
  world.relicTuning.autoDeliver = settings.relicAutoDeliver;
  world.siegeTuning.splash = settings.siegeSplash;
  world.siegeTuning.friendlyFire = settings.siegeFriendlyFire;
  world.siegeTuning.pack = settings.trebuchetPack;
  world.siegeTuning.crewAttack = settings.ramCrewAttack;
  world.siegeTuning.crewSpeed = settings.ramCrewSpeed;
  world.structureTuning.enabled = settings.structureDamage;
  world.structureTuning.damage = settings.structureDamageRate;
  world.structureTuning.repair = settings.repairRate;
  world.structureTuning.autoRaze = settings.autoRaze;
  world.cannonTuning.damage = settings.cannonTowerDamage;
  world.cannonTuning.range = settings.cannonTowerRange;
  world.cannonTuning.reload = settings.cannonTowerReload;
  world.arrowsMiss = settings.arrowsMiss;
  world.monkTuning.range = settings.monkConvertRange;
  world.monkTuning.prayer = settings.monkPrayer;
  world.monkTuning.faith = settings.monkFaith;
  world.monkTuning.heal = settings.monkHeal;
  world.monkTuning.seek = settings.monkHealSeek;
  world.monkTuning.auto = settings.monkAutoConvert;
  world.shelterHeal = settings.shelterHeal;
  world.meleeTuning.strikeDelay = settings.meleeStrikeDelay;
  world.meleeTuning.stand = settings.meleeStand;
  world.meleeTuning.stick = settings.meleeStick;
  world.tcArrowTuning.max = settings.tcArrowsMax;
  world.tcArrowTuning.base = settings.tcArrowsBase;
  world.tcArrowTuning.damage = settings.tcArrowDamage;
  world.tcArrowTuning.range = settings.tcArrowRange;
  world.tcArrowTuning.reload = settings.tcArrowReload;
  world.towerArrowTuning.max = settings.towerArrowsMax;
  world.towerArrowTuning.base = settings.towerArrowsBase;
  world.towerArrowTuning.damage = settings.towerArrowDamage;
  world.towerArrowTuning.range = settings.towerArrowRange;
  world.towerArrowTuning.reload = settings.towerArrowReload;
  world.castleArrowTuning.max = settings.castleArrowsMax;
  world.castleArrowTuning.base = settings.castleArrowsBase;
  world.castleArrowTuning.damage = settings.castleArrowDamage;
  world.castleArrowTuning.range = settings.castleArrowRange;
  world.castleArrowTuning.reload = settings.castleArrowReload;
  world.aimTuning.patience = settings.aimPatience;
  world.cheats = settings.gameMode === 'test'
    ? { resources: settings.testResources, instant: settings.testInstant, build: settings.testBuild, noReqs: settings.testNoReqs }
    : null;
  world.popTuning.house = settings.housePop;
  world.popTuning.townCenter = settings.tcPop;
  world.popTuning.castle = settings.castlePop;
  while (simAcc >= TICK_SECONDS) {
    world.tick(TICK_SECONDS);
    simAcc -= TICK_SECONDS;
  }
  const alpha = simAcc / TICK_SECONDS;
  if (world.mode === 'battle') labStatus();

  const directMode = isDirect();
  overlay.classList.toggle('scheme-direct', directMode);
  overlay.classList.toggle('scheme-joystick', joystickScheme());
  overlay.classList.toggle('scheme-crosspan', crossPanScheme());
  overlay.classList.toggle('ui-compact', settings.compactButtons);
  const kb = readKeyboard();
  if (kb.magnitude > 0) ctrl.stopFollow();
  if (directMode) {
    if (joystickScheme()) {
      // Fri box: kameran styrs av joysticken som i korshårsläget (ingen glidning från två fingrar).
      const joy = panel.isOpen() ? { dirX: 0, dirY: 0, magnitude: 0 } : joystick.read();
      if (joy.magnitude > 0) ctrl.stopFollow();
      rig.update(dt, joy.magnitude > 0 ? joy : kb);
    } else if (kb.magnitude > 0) rig.update(dt, kb);
    else rig.glide(dt, settings.panFriction);
    direct.frame(dt, now);
  } else if (crossPanScheme()) {
    // Höger tumme drar kartan direkt (ThumbPan); här bara tangentbordet och glidningen efter en snärt.
    if (kb.magnitude > 0) rig.update(dt, kb);
    else rig.glide(dt, settings.panFriction);
  } else {
    const joy = panel.isOpen() ? { dirX: 0, dirY: 0, magnitude: 0 } : joystick.read();
    rig.update(dt, joy.magnitude > 0 ? joy : kb);
  }

  // Bara det spelaren känner till (krigsdimman, se sim/memory.ts).
  const known = world.memory[0].structures();
  worldView.updateTownCenters(known.filter((b) => b.id < 0));
  worldView.updateRoofs(world.units.filter((u) => u.garrisonedIn === null && world.canSeeUnit(0, u)), settings.tcRoofFade, dt);
  ctrl.update();
  // Följ-läget: kameran glider mjukt efter de följda enheterna.
  const follow = ctrl.followTarget();
  if (follow) {
    const tau = settings.followSmoothing;
    rig.followTo(follow.x, follow.z, tau <= 0 ? 1 : 1 - Math.exp(-dt / tau));
  }
  ctrl.setHover(directMode ? direct.draw() : box.draw());
  if (crosshairScheme()) crossHold.frame(now, [settings.leftHoldQueue ? null : box.holdCandidate(), crossPanScheme() ? thumbPan.holdCandidate() : null]);
  actionBar.update();
  infoPanel.update(now);
  pause.update(world.mode !== 'battle');
  tcCards.update();
  buildingCancel.update(now);
  director.frame(dt, alpha, world.mode === 'battle' ? lab.running && lab.paused : pause.active);
  // Stridslabbet: inga "Du blir anfallen!" (det är ju meningen).
  if (world.mode === 'battle') world.events.length = 0;
  banner.consume(world);
  floating.consume(world, now);
  banner.update(now);
  syncQueue();
  queueHint.update(ctrl.queueHeld ? leftHold() : null, now);
  touchLayer.classList.toggle('villager-box', ctrl.villagerBox);
  minimap.update(now);
  floating.update(now);
  resourceBar.update(world.stock[0], ctrl.pop());
  const ageRes = world.ageResearch(0);
  resourceBar.updateAge(
    (settings.gameMode === 'test' ? '🧪 Test · ' : '') + AGE_INFO[world.age[0]].name,
    world.time,
    ageRes ? { name: TECHS[ageRes.tech].name, progress: ageRes.progress } : undefined,
    settings.minimap,
  );
  // Det spelaren senast såg (krigsdimma): förbrukning utanför synen syns först när man spanar dit igen.
  worldView.updateNodes({
    camera: rig.camera, amounts: world.seenNodeAmount[0], felled: world.seenNodeFelled[0], visible: world.visible[0], nodes: world.nodes, buildings: known,
  });
  shelterButtons.update(alpha);

  // Solen och skuggkameran följer det man tittar på.
  sun.target.position.copy(rig.target);
  sun.position.copy(rig.target).add(SUN_OFFSET);
  const half = camViewWidth() * 0.85;
  const sc = sun.shadow.camera;
  if (sc.right !== half) {
    sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half;
    sc.near = 1; sc.far = 80;
    sc.updateProjectionMatrix();
  }

  rig.crosshairGroundPoint(hit);
  const tx = Math.min(world.map.size - 1, Math.max(0, Math.floor(hit.x)));
  const tz = Math.min(world.map.size - 1, Math.max(0, Math.floor(hit.z)));
  tileMarker.visible = !ctrl.ghost && !directMode;
  updateTileMarker(tx, tz);

  fog.update(dt, scene, now, true);
  unitsView.sync(alpha, ctrl.selection, ctrl.hover, rig.camera, ctrl.ghost, ctrl.pings, ctrl.shownStructureIds(), ctrl.inspectedId(), ctrl.aimedIds());
  structureFx.sync(alpha, rig.camera, ctrl.selection, ctrl.shownStructureIds(), ctrl.inspectedBuilding()?.id ?? null);
  rallyLines.sync(ctrl.shownStructureIds());
  waypoints.sync(ctrl.selection, queueHint.visible);
  hud.update(dt, { x: tx, z: tz, h: heightAt(world.map, tx + 0.5, tz + 0.5) }, settings.touchDebug ? direct.lastGesture : '');
  renderer.render(scene, rig.camera);
  requestAnimationFrame(frame);
}

/** Stridslabbets rad: kvar per lag, hälsa i procent av starten, tid och vem som vann. */
function labStatus(): void {
  const alive: [number, number] = [0, 0];
  for (const u of world.units) if ((u.owner === 0 || u.owner === 1) && fighter(u)) alive[u.owner]++;
  const hp: [number, number] = labStart ? [teamHp(0) / Math.max(1, labStart.hp[0]), teamHp(1) / Math.max(1, labStart.hp[1])] : [1, 1];
  let result: string | null = null;
  if (lab.running && labStart && (alive[0] === 0 || alive[1] === 0)) {
    labStart.end ??= world.time; // klockan stannar när striden är avgjord
    // Förluster i resurser (det enheterna kostade): så går det att se hur dyr segern var.
    const lost = `förluster 🔵 ${Math.round(world.killValue[1])} · 🟣 ${Math.round(world.killValue[0])} resurser`;
    if (alive[0] === 0 && alive[1] === 0) result = `Oavgjort · ${lost}`;
    else {
      const w = alive[0] > 0 ? 0 : 1;
      result = `${w === 0 ? '🔵 Blått' : '🟣 Lila'} lag vann · ${alive[w]} kvar (❤️${Math.round(hp[w] * 100)}%) · ${lost}`;
    }
  }
  const time = labStart ? (labStart.end ?? world.time) - labStart.time : 0;
  lab.updateStatus(alive, hp, time, result);
}

function updateTileMarker(tx: number, tz: number): void {
  const pos = tileMarker.geometry.getAttribute('position') as THREE.BufferAttribute;
  const corners = [[tx, tz], [tx + 1, tz], [tx + 1, tz + 1], [tx, tz + 1]];
  corners.forEach(([x, z], i) => pos.setXYZ(i, x, heightAt(world.map, x, z) + 0.04, z));
  pos.needsUpdate = true;
}

// Så att automatiska tester kan läsa spelets tillstånd.
(window as unknown as { __game: unknown }).__game = { get world() { return world; }, ctrl, rig, direct, audio, director };

requestAnimationFrame(frame);
