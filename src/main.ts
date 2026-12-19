import * as THREE from 'three';
import './style.css';
import { settings, setSetting, onSettingChange } from './settings';
import { generateTestMap, heightAt, type GameMap } from './sim/testMap';
import { buildWorld, type WorldView } from './render/world';
import { CameraRig } from './render/cameraRig';
import { PALETTE } from './render/palette';
import { Joystick } from './input/joystick';
import { readKeyboard } from './input/keyboard';
import { createControlPanel } from './ui/controlPanel';
import { Hud } from './ui/hud';

const app = document.getElementById('app')!;

// --- Renderare ---
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setClearColor(PALETTE.sky);
renderer.shadowMap.enabled = settings.shadows;
renderer.shadowMap.type = THREE.PCFShadowMap; // skarpa skuggor
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(PALETTE.sky);

// Varmt dagsljus. Solen följer kameran så att skuggorna alltid är skarpa i bild.
const hemi = new THREE.HemisphereLight(0xfff4e0, 0x8f8462, 1.35);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe9c4, 2.4);
const SUN_OFFSET = new THREE.Vector3(-14, 26, 10);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0008;
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);

// --- Karta och värld ---
let map: GameMap = generateTestMap(settings.mapSeed);
let world: WorldView = buildWorld(map);
scene.add(world.root);

const rig = new CameraRig(map);
const start = map.playerStarts[0];
rig.lookAt(start.tx, start.tz);

function rebuildMap(): void {
  scene.remove(world.root);
  world.dispose();
  map = generateTestMap(settings.mapSeed);
  world = buildWorld(map);
  world.grid.visible = settings.showGrid;
  scene.add(world.root);
  rig.setMap(map);
  rig.lookAt(map.playerStarts[0].tx, map.playerStarts[0].tz);
}

// Markerar rutan under korshåret (blir snäpp-ruta för byggnader senare).
const tileMarker = new THREE.LineLoop(
  new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3)),
  new THREE.LineBasicMaterial({ color: PALETTE.crosshairTile, transparent: true, opacity: 0.8 }),
);
scene.add(tileMarker);

// --- UI och inmatning ---
const overlay = document.createElement('div');
overlay.className = 'overlay';
app.appendChild(overlay);

const touchLayer = document.createElement('div');
touchLayer.className = 'touch-layer';
overlay.appendChild(touchLayer);

const joystick = new Joystick(touchLayer);
const hud = new Hud(overlay);
const panel = createControlPanel(overlay, {
  randomMap: () => setSetting('mapSeed', 1 + Math.floor(Math.random() * 99999)),
});

world.grid.visible = settings.showGrid;

onSettingChange((key) => {
  switch (key) {
    case 'mapSeed':
      rebuildMap();
      break;
    case 'shadows':
      renderer.shadowMap.enabled = settings.shadows;
      scene.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | undefined;
        if (m) m.needsUpdate = true;
      });
      break;
    case 'pixelRatio':
      resize();
      break;
    case 'showGrid':
      world.grid.visible = settings.showGrid;
      break;
    case 'camViewWidth':
    case 'camPitch':
      resize();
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
  if (!(e.target as HTMLElement).closest('.panel')) e.preventDefault();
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

// --- Spelloop ---
const clock = new THREE.Clock();
const hit = new THREE.Vector3();

function frame(): void {
  const dt = Math.min(clock.getDelta(), 0.1);

  const joy = panel.isOpen() ? { dirX: 0, dirY: 0, magnitude: 0 } : joystick.read();
  const input = joy.magnitude > 0 ? joy : readKeyboard();
  rig.update(dt, input);

  // Solen och skuggkameran följer det man tittar på.
  sun.target.position.copy(rig.target);
  sun.position.copy(rig.target).add(SUN_OFFSET);
  const half = settings.camViewWidth * 0.85;
  const sc = sun.shadow.camera;
  if (sc.right !== half) {
    sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half;
    sc.near = 1; sc.far = 80;
    sc.updateProjectionMatrix();
  }

  rig.crosshairGroundPoint(hit);
  const tx = Math.min(map.size - 1, Math.max(0, Math.floor(hit.x)));
  const tz = Math.min(map.size - 1, Math.max(0, Math.floor(hit.z)));
  updateTileMarker(tx, tz);

  hud.update(dt, { x: tx, z: tz, h: heightAt(map, tx + 0.5, tz + 0.5) });
  renderer.render(scene, rig.camera);
  requestAnimationFrame(frame);
}

function updateTileMarker(tx: number, tz: number): void {
  const pos = tileMarker.geometry.getAttribute('position') as THREE.BufferAttribute;
  const corners = [[tx, tz], [tx + 1, tz], [tx + 1, tz + 1], [tx, tz + 1]];
  corners.forEach(([x, z], i) => pos.setXYZ(i, x, heightAt(map, x, z) + 0.04, z));
  pos.needsUpdate = true;
}

requestAnimationFrame(frame);
