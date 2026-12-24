// Appikonens motiv: riddaren till häst med lyft svärd framför borgen i solnedgång.
// Allt är spelets egna modeller, med blankare stål och mjukare ljus än i spelet.
// Körs bara av render.mjs, aldrig i spelet. Öppna sidan i "npx vite" för att se den under arbetet.

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { createBuilding } from '../../src/render/buildings';
import { createFigure } from '../../src/render/figures';
import { FIGURE_MATERIAL } from '../../src/render/figures/figure';
import { TEAM_COLORS } from '../../src/render/palette';

const SIZE = Number(new URLSearchParams(location.search).get('size') ?? 1024);
/** Solens plats i bilden (0..1). */
const SUN = [0.33, 0.46];
/** Himlens färger, från solen och utåt. */
const SKY: [number, string][] = [[0, '#fff3c4'], [0.1, '#ffd56a'], [0.26, '#fb9a3c'], [0.42, '#d9553f'], [0.6, '#7a3a78'], [0.8, '#2f2f78'], [1, '#141f52']];
/** Diset som gör borgen till en lila siluett, så att den ljusa hjälmen syns mot den. */
const HAZE = 0x54407e;

// ---------- Himlen ----------

function sky(g: CanvasRenderingContext2D): void {
  const [sx, sy] = [SUN[0] * SIZE, SUN[1] * SIZE];
  const glow = g.createRadialGradient(sx, sy, 0, sx, sy, SIZE * 0.957);
  for (const [t, color] of SKY) glow.addColorStop(t, color);
  g.fillStyle = glow;
  g.fillRect(0, 0, SIZE, SIZE);
  const ray = g.createRadialGradient(sx, sy, SIZE * 0.04, sx, sy, SIZE * 0.88);
  ray.addColorStop(0, 'rgba(255,240,180,0.8)');
  ray.addColorStop(0.45, 'rgba(255,200,110,0.34)');
  ray.addColorStop(1, 'rgba(255,150,90,0.08)');
  g.fillStyle = ray;
  const rays = 16;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2 + 0.13;
    const w = 0.075 + 0.03 * Math.sin(i * 2.4);
    g.beginPath();
    g.moveTo(sx, sy);
    for (const s of [-w, w]) g.lineTo(sx + Math.cos(a + s) * SIZE * 1.5, sy + Math.sin(a + s) * SIZE * 1.5);
    g.fill();
  }
}

/** Mörkare i hörnen, så att blicken hamnar på riddaren. */
function vignette(g: CanvasRenderingContext2D): void {
  const v = g.createRadialGradient(SIZE / 2, SIZE / 2, SIZE * 0.42, SIZE / 2, SIZE / 2, SIZE * 0.78);
  v.addColorStop(0, 'rgba(12,14,40,0)');
  v.addColorStop(1, 'rgba(12,14,40,0.5)');
  g.fillStyle = v;
  g.fillRect(0, 0, SIZE, SIZE);
}

// ---------- Modellerna ----------

const renderer = new THREE.WebGLRenderer({ alpha: true, preserveDrawingBuffer: true });
renderer.setSize(SIZE, SIZE);
renderer.setClearColor(0, 0);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(HAZE, 5, 19);

/** Blankt stål: det grå i figurens hörnfärger speglar solen och kvällshimlen, tyg och päls gör det inte. */
function polish(): void {
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x2c3c66);
  const wall = (color: number, power: number, x: number, y: number, z: number, w: number, h: number): void => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    env.add(m);
  };
  wall(0xffffff, 7, 4, 6, 6, 5, 5);
  wall(0xffb050, 9, -8, 1, -2, 5, 9);
  wall(0x86a8ff, 2.4, 8, 2, 0, 5, 8);
  wall(0x40331f, 1, 0, -6, 0, 24, 24);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(env, 0.03).texture;
  scene.environmentIntensity = 0.8;
  FIGURE_MATERIAL.roughness = 0.5;
  FIGURE_MATERIAL.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <metalnessmap_fragment>', `
      float top = max(vColor.r, max(vColor.g, vColor.b));
      float low = min(vColor.r, min(vColor.g, vColor.b));
      float steel = (1.0 - smoothstep(0.16, 0.3, (top - low) / max(top, 0.001))) * smoothstep(0.06, 0.14, top);
      float metalnessFactor = 0.85 * steel;
      roughnessFactor = mix(roughnessFactor, 0.3, steel);`);
  };
}

function knight(): void {
  const f = createFigure('knight', 0, TEAM_COLORS[0], 3);
  // Galopp i 44 steg: då är hästens huvud högt och täcket ligger slätt.
  for (let i = 0; i <= 44; i++) {
    f.update({
      x: 0, z: i / 10, facing: 0, time: i / 60, slope: 0, sinceAttack: 99, strike: 0.35, cooldown: 1, cooldownTotal: 2, fighting: false, sinceHit: 99,
      job: null, working: false, sinceWork: 99, carry: 0, carryKind: null, relic: false,
    });
  }
  // Svärdet lyfts högt, fritt från hjälmen, och ansiktet vänds mot betraktaren.
  const b = (f as unknown as { rig: { bones: Record<string, THREE.Object3D> } }).rig.bones;
  b.arm.rotation.set(-2.5, 0, -0.3);
  b.rider.rotation.set(0.02, -0.1, 0);
  b.weapon.rotation.x = 0.72 + 2.5 - 0.02;
  b.weapon.scale.set(1.2, 1.04, 1.2);
  b.rhead.rotation.set(0, 0.35, 0);
  const g = new THREE.Group();
  g.add(f.root);
  g.rotation.y = -0.6;
  g.scale.setScalar(1.6);
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true; });
  scene.add(g);
}

function castle(): void {
  const { root } = createBuilding('castle', 0, 'imperial');
  root.position.set(4.6, -0.6, -11);
  root.rotation.y = -0.35;
  root.scale.setScalar(1.5);
  scene.add(root);
}

polish();
knight();
castle();

// ---------- Ljus, kamera och bild ----------

scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x8a7448, 1.25));
const key = new THREE.DirectionalLight(0xffdba8, 3);
key.position.set(5, 6, 8);
key.castShadow = true;
key.shadow.mapSize.set(4096, 4096);
Object.assign(key.shadow.camera, { left: -9, right: 9, bottom: -9, top: 9, near: 0.5, far: 40 });
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.012;
// Kvällssolen snett bakifrån ger guldkanten.
const rim = new THREE.DirectionalLight(0xffc070, 6);
rim.position.set(-7, 4, -5);
scene.add(key, rim);

const cam = new THREE.PerspectiveCamera(12, 1, 0.1, 200);
cam.position.set(-0.8, 1.4, 6.6);
cam.lookAt(-0.14, 1.83, 0);

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(SIZE, SIZE, { samples: 4, type: THREE.HalfFloatType }));
composer.addPass(new RenderPass(scene, cam));
const ao = new GTAOPass(scene, cam, SIZE, SIZE);
ao.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1.4, thickness: 1, scale: 1.3, samples: 16 });
ao.blendIntensity = 0.9;
composer.addPass(ao);
composer.addPass(new OutputPass());
composer.render();

const out = document.createElement('canvas');
out.width = out.height = SIZE;
const g = out.getContext('2d')!;
sky(g);
g.drawImage(renderer.domElement, 0, 0);
vignette(g);
document.body.appendChild(out);
document.body.dataset.done = '1';
