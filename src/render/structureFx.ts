// Det som händer med byggnader och runt munkar, ovanpå själva modellerna: hälsostaplar på skadade byggnader,
// elden som slår ut ur hålen (lågor, gnistor, sken och rök), stenar som faller när ett hål öppnar sig, dammet när
// en byggnad rasar och bråten efteråt, ljuset runt den som omvänds eller helas, och munkens tro. Läser bara simuleringens tillstånd – inget sparas mellan bildrutorna.

import { GATE_DIR, covers, midX, midZ } from '../sim/gates';
import * as THREE from 'three';
import { BUILDING_TYPES, type BuildingKind } from '../sim/defs';
import { heightAt } from '../sim/testMap';
import { RUIN_SECONDS, type Ruin, type World } from '../sim/world';
import { settings } from '../settings';
import { structureHeight } from './footprint';
import { stoneHeight } from './stonePath';
import { BUILDING_MATERIAL, WIND, buildingModelTop, wreckPrimers, type BuildingModel } from './buildings';
import { Mason } from './buildings/mason';
import { P } from './buildings/parts';

const PLAYER = 0;
/** Andel av hälsan när röken och elden börjar. */
const SMOKE_AT = 0.75;
const FIRE_AT = 0.5;
/** Så länge visas stapeln efter en träff även om byggnaden nästan är hel. */
const HIT_SECONDS = 4;
const COLLAPSE_SECONDS = 1.8;
/** Så länge faller stenarna när ett hål slås upp. */
const BURST_SECONDS = 1.3;

/** Ett moln av likadana små bilder som alltid vänder sig mot kameran, ritade i ett svep. */
class Sprites {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private m = new THREE.Matrix4();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();
  private c = new THREE.Color();

  constructor(private max: number, geo: THREE.BufferGeometry, material: THREE.Material, order: number) {
    this.mesh = new THREE.InstancedMesh(geo, material, max);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.setColorAt(0, this.c.set(0xffffff));
    this.mesh.count = 0;
  }
  /** Bildrutor kvar som ritas även utan innehåll, så att shadern är färdig innan den behövs. */
  private warm = 3;
  begin(): void {
    this.n = 0;
  }
  /** d = djupet (för stenbitar), eller hur upplyst röken är av elden. */
  add(x: number, y: number, z: number, w: number, h: number, q: THREE.Quaternion, r: number, g: number, b: number, d = 1): void {
    if (this.n >= this.max || w <= 0) return;
    this.mesh.setMatrixAt(this.n, this.m.compose(this.p.set(x, y, z), q, this.s.set(w, h, d)));
    this.mesh.setColorAt(this.n, this.c.setRGB(r, g, b));
    this.n++;
  }
  end(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0 || this.warm-- > 0;
    if (!this.n) return;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}

const flat = (opacity: number): THREE.MeshBasicMaterial =>
  new THREE.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false, userData: { noFog: true } });

/**
 * Bilder mot kameran med egen shader. Djupet räknas som om de stod pull rutor närmare kameran, så att en låga
 * i ett hål inte skärs av taket den slår ut ur (men göms ändå av det som står längre fram).
 * vData är instansens färg: där ligger slumpfrö, styrka och ljushet i stället.
 */
function spriteShader(pull: number, body: string, blending: THREE.Blending = THREE.NormalBlending): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: WIND },
    transparent: true,
    depthWrite: false,
    blending,
    userData: { noFog: true },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vData;
      varying float vLit;
      void main() {
        vUv = uv;
        vData = instanceColor;
        vLit = length(instanceMatrix[2].xyz);
        vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        mv.z += ${pull.toFixed(2)};
        vec4 near = projectionMatrix * mv;
        gl_Position.z = near.z / near.w * gl_Position.w;
      }`,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vData;
      varying float vLit;
      uniform float uTime;
      float hash(vec2 p) {
        vec3 q = fract(vec3(p.xyx) * 0.1031);
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        ${body}
        #include <colorspace_fragment>
      }`,
  });
}

/** Eldslåga: brus som strömmar uppåt formar tungor som slickar och släpper. vData = (slumpfrö, styrka, –). */
const FLAME = `
  float s = vData.x * 61.0;
  float t = uTime + vData.x * 9.0;
  float y = vUv.y;
  float x = vUv.x * 2.0 - 1.0;
  x += (noise(vec2(y * 1.7 - t * 1.5, s)) - 0.5) * y * 1.5;
  float n = noise(vec2(x * 2.3 + s, y * 2.2 - t * 2.3)) * 0.55 + noise(vec2(x * 5.2 - s, y * 4.6 - t * 4.1)) * 0.45;
  float width = 0.78 * smoothstep(-0.1, 0.2, y) * pow(max(0.0, 1.0 - y * 0.94), 0.62) + 0.02;
  float heat = (1.0 - abs(x) / width) * 0.8 + (n - 0.55) * (1.2 + y * 1.8) - y * 0.2;
  heat = heat * smoothstep(1.0, 0.8, y) * (0.72 + 0.28 * vData.y);
  float a = smoothstep(0.02, 0.1, heat);
  if (a < 0.01) discard;
  vec3 col = mix(vec3(0.42, 0.03, 0.004), vec3(0.95, 0.13, 0.008), smoothstep(0.06, 0.18, heat));
  col = mix(col, vec3(1.0, 0.31, 0.018), smoothstep(0.24, 0.36, heat));
  col = mix(col, vec3(1.0, 0.58, 0.07), smoothstep(0.46, 0.6, heat));
  col = mix(col, vec3(1.0, 0.86, 0.38), smoothstep(0.72, 0.9, heat));
  gl_FragColor = vec4(col, a * 0.96);
`;

/** Rökmoln: knöligt, ljusare upptill, och upplyst underifrån av elden (vLit). vData = (slumpfrö, ljushet, täthet). */
const SMOKE = `
  vec2 p = vUv * 2.0 - 1.0;
  if (dot(p, p) > 1.6) discard;
  float s = vData.x * 47.0;
  float turn = s + uTime * 0.25;
  vec2 q = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * p;
  float n = noise(q * 1.9 + s) * 0.62 + noise(q * 4.3 - s) * 0.38;
  float r = length(p) + (n - 0.5) * 0.85;
  float a = smoothstep(0.92, 0.45, r) * vData.z;
  if (a < 0.01) discard;
  float light = 0.6 + 0.75 * smoothstep(-0.7, 0.8, p.y * 0.75 - p.x * 0.35 + (n - 0.5) * 1.1);
  vec3 col = vec3(1.0, 0.97, 0.94) * vData.y * light + vec3(0.75, 0.17, 0.02) * vLit * smoothstep(0.5, -0.9, p.y) * n;
  gl_FragColor = vec4(col, a);
`;

/** Skenet från elden på väggar och mark. vData = färgen. */
const LIGHT = `
  float d = max(0.0, 1.0 - length(vUv * 2.0 - 1.0));
  gl_FragColor = vec4(vData * d * d, 1.0);
`;

/** Samma slumptal varje gång för samma sak (0..1). */
const hash = (a: number, b: number): number => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const frac = (v: number): number => v - Math.floor(v);

const BAR = new THREE.PlaneGeometry(1, 1);

/** Mjukt moln: vitt i mitten som tonar ut mot kanten. */
function softDisc(): THREE.DataTexture {
  const n = 32;
  const px = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const d = Math.hypot((i % n) - 15.5, Math.floor(i / n) - 15.5) / 16;
    const a = Math.max(0, 1 - d) ** 0.8;
    px.set([255, 255, 255, Math.round(255 * Math.min(1, a * 1.35))], i * 4);
  }
  const t = new THREE.DataTexture(px, n, n);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

const emberMaterial = (): THREE.MeshBasicMaterial => {
  const m = flat(1);
  m.map = softDisc();
  m.blending = THREE.AdditiveBlending;
  return m;
};

/** Ett ställe där det ryker och brinner: foten på lågan och hålets radie. */
interface Hearth {
  x: number;
  y: number;
  z: number;
  r: number;
}

export class StructureFx {
  readonly root = new THREE.Group();
  private light = new Sprites(140, new THREE.PlaneGeometry(1, 1), spriteShader(1, LIGHT, THREE.AdditiveBlending), 4);
  private smoke = new Sprites(520, new THREE.PlaneGeometry(1.5, 1.5), spriteShader(0.5, SMOKE), 5);
  private fire = new Sprites(360, new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), spriteShader(0.6, FLAME), 6);
  private sparks = new Sprites(300, new THREE.PlaneGeometry(1, 1), flat(1), 7);
  private chips = new Sprites(260, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), 0);
  private glow = new Sprites(160, new THREE.OctahedronGeometry(0.5, 0), flat(0.9), 6);
  /** Skenet runt glödande stenar. */
  private ember = new Sprites(260, new THREE.PlaneGeometry(1, 1), emberMaterial(), 7);
  private bars = new Sprites(300, BAR, new THREE.MeshBasicMaterial({ depthTest: false, transparent: true, userData: { noFog: true } }), 12);
  private rings: THREE.Mesh[] = [];
  private rubble = new Map<Ruin, THREE.Mesh>();
  /** Hålens storlek när byggnaden senast syntes, och det som just nu rasar ur nya hål. */
  private opened = new Map<number, number[]>();
  private bursts: { x: number; y: number; z: number; nx: number; nz: number; floor: number; r: number; at: number; seed: number; color: THREE.Color }[] = [];
  /** Brinner det på många ställen i bild ritas varje brand enklare (1 = allt). */
  private detail = 1;
  private burning = 0;
  private view = new THREE.Frustum();
  private viewMatrix = new THREE.Matrix4();
  private ball = new THREE.Sphere();
  /** Byggnadens modell: elden slår ut ur dess hål. */
  modelOf: (id: number) => BuildingModel | undefined = () => undefined;
  /** Fog of war (som i UnitsView). */
  sees: ((x: number, z: number) => boolean) | null = null;

  private primer: THREE.Mesh;
  private facing = new THREE.Quaternion();
  private frames = 0;

  private get layers(): Sprites[] {
    return [this.light, this.smoke, this.fire, this.sparks, this.chips, this.glow, this.ember, this.bars];
  }

  constructor(private world: World) {
    for (const s of this.layers) this.root.add(s.mesh);
    // Osynlig triangel med de skadade byggnadernas material: shadern är klar före första träffen, och får krigsdimman.
    const g = new THREE.BufferGeometry();
    for (const [name, n] of [['position', 3], ['normal', 3], ['color', 3], ['wave', 4]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(new Float32Array(3 * n), n));
    g.addGroup(0, 3, 0);
    g.addGroup(0, 3, 1);
    this.primer = new THREE.Mesh(g, wreckPrimers());
    this.primer.frustumCulled = false;
    this.primer.receiveShadow = true;
    this.root.add(this.primer);
  }

  setWorld(world: World): void {
    this.world = world;
    for (const m of this.rubble.values()) this.dropRubble(m);
    this.rubble.clear();
    this.opened.clear();
    this.bursts = [];
  }

  /** Glödande stenar (krutlära): ett sken runt stenen, en svans av eld efter den och gnistor när den slår ner. */
  private embers(alpha: number, time: number, q: THREE.Quaternion, seen: (x: number, z: number) => boolean): void {
    const w = this.world;
    for (const p of w.projectiles) {
      if (!p.hot || p.wait) continue;
      const x = p.px + (p.x - p.px) * alpha;
      const z = p.pz + (p.z - p.pz) * alpha;
      if (p.owner !== PLAYER && !seen(x, z)) continue;
      const size = settings.stoneSize;
      const y = stoneHeight(w.map, p, x, z);
      this.ember.add(x, y, z, 0.85 * size, 0.85 * size, q, 0.95, 0.42, 0.1);
      const gone = Math.hypot(x - p.fromX, z - p.fromZ);
      const [ux, uz] = gone > 0.01 ? [(x - p.fromX) / gone, (z - p.fromZ) / gone] : [0, 0];
      const tail = Math.min(gone, 1.7);
      for (let i = 1; i <= 12; i++) {
        const k = i / 12;
        const back = tail * k;
        const [tx, tz] = [x - ux * back, z - uz * back];
        const r = (0.42 - 0.3 * k) * size * (0.8 + 0.4 * hash(p.id + i, Math.floor(time * 20)));
        this.ember.add(tx, stoneHeight(w.map, p, tx, tz), tz, r, r, q, 0.9 * (1 - k * 0.75), 0.4 * (1 - k) ** 1.5, 0.06 * (1 - k));
      }
    }
    for (const im of w.impacts) {
      const t = time - im.time;
      if (!im.hot || t < 0 || t > 0.8 || !seen(im.x, im.z)) continue;
      const k = t / 0.8;
      // Träffar stenen en byggnad slår gnistorna upp ur taket i stället för att gömmas därinne.
      const roof = [...w.structures()].some((s) => covers(s, Math.floor(im.x), Math.floor(im.z)) && !BUILDING_TYPES[s.kind].walkable) ? 1.3 : 0;
      const y = heightAt(w.map, im.x, im.z) + roof;
      const flash = Math.max(0, 1 - t / 0.3);
      this.ember.add(im.x, y + 0.25, im.z, 1.6 * flash, 1.6 * flash, q, 1, 0.55, 0.15);
      for (let i = 0; i < 12; i++) {
        const a = hash(i, im.time) * Math.PI * 2;
        const v = 0.6 + 1.1 * hash(i + 7, im.time);
        const up = 2.2 + 2 * hash(i + 19, im.time);
        const s = 0.2 * (1 - k);
        this.ember.add(im.x + Math.cos(a) * v * t, y + 0.15 + Math.max(0, up * t - 4.5 * t * t), im.z + Math.sin(a) * v * t, s, s, q, 1, 0.5 * (1 - k), 0.08);
      }
    }
  }

  private dropRubble(m: THREE.Mesh): void {
    this.root.remove(m);
    m.geometry.dispose();
  }

  sync(alpha: number, camera: THREE.Camera, selection: ReadonlySet<number>, structures: readonly number[], inspected: number | null): void {
    const w = this.world;
    const time = w.time;
    const q = camera.quaternion;
    this.facing.copy(q);
    for (const s of this.layers) s.begin();
    this.primer.visible = this.frames++ < 3;
    this.detail = Math.min(1, 16 / Math.max(1, this.burning));
    this.burning = 0;
    this.view.setFromProjectionMatrix(this.viewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const seen = (x: number, z: number) => !this.sees || this.sees(x, z);
    this.embers(alpha, time, q, seen);

    for (const s of w.structures()) {
      if (!s.done) continue;
      const model = this.modelOf(s.id);
      const { hp, max, at } = w.structureHp(s.id);
      const f = hp / max;
      const shown = structures.includes(s.id) || s.id === inspected;
      if (f >= 1 && !(shown && inspected === s.id)) continue;
      const x = midX(s);
      const z = midZ(s);
      // Räcker att en ruta av byggnaden syns, precis som för hålen (se sim/memory.ts).
      if (s.owner !== PLAYER && !w.memory[PLAYER].structure(s.id)?.inSight) {
        model?.glow(0);
        this.opened.delete(s.id);
        continue;
      }
      const y = structureHeight(w.map, s);
      const top = s.kind === 'farm' ? 0.2 : buildingModelTop(s.kind, w.age[s.owner] ?? 'dark');
      const small = BUILDING_TYPES[s.kind].wall || BUILDING_TYPES[s.kind].gate;
      // Murar visar stapeln en stund efter träffen (annars blir en skadad ringmur en lång rad staplar).
      if (shown || time - at < HIT_SECONDS || (!small && f < 1)) this.bar(x, y + Math.min(top, s.kind === 'castle' ? 4.2 : 2.6) + 0.35, z, s.gateAxis ? 1.2 : small ? 0.62 : Math.max(0.9, s.size * 0.42), f, q);
      if (s.kind === 'farm') continue;
      if (model && settings.structureHoles) this.watch(s.id, model, x, y, z, time);
      this.ball.center.set(x, y + top * 0.6, z);
      this.ball.radius = s.size + 2.5;
      if (this.view.intersectsSphere(this.ball)) this.burn(s.id, this.hearths(s.id, model, s.gateAxis ? 2.4 : s.size, x, y, z, top), f, time, q, model);
    }

    this.monks(alpha, time, q, selection, seen);
    this.syncRubble(time, q, seen);
    this.fall(time);
    for (const s of this.layers) s.end();
  }

  private bar(x: number, y: number, z: number, width: number, f: number, q: THREE.Quaternion, color: readonly [number, number, number] | null = null, h = 0.1): void {
    const right = RIGHT.set(1, 0, 0).applyQuaternion(q);
    this.bars.add(x, y, z, width + 0.05, h + 0.05, q, 0.024, 0.019, 0.014);
    const shift = (-width * (1 - f)) / 2;
    const [r, g, b] = color ?? (f < 0.35 ? [0.745, 0.117, 0.069] : f < 0.65 ? [0.83, 0.52, 0.1] : [0.198, 0.651, 0.147]);
    this.bars.add(x + right.x * shift, y + right.y * shift, z + right.z * shift, Math.max(0.01, width * f), h, q, r, g, b);
  }

  /** Platserna där det kan brinna: hålen i modellen, annars (bråten efter en byggnad) slumpade platser. */
  private hearths(id: number, model: BuildingModel | undefined, size: number, x: number, y: number, z: number, top: number): Hearth[] {
    if (model?.wounds.length) {
      const [c, s] = [Math.cos(model.root.rotation.y), Math.sin(model.root.rotation.y)];
      return model.wounds.map((w) => ({ x: x + w.x * c + w.z * s, y: y + w.y - w.full * 0.35, z: z - w.x * s + w.z * c, r: w.full }));
    }
    const n = Math.max(1, Math.round(0.7 + size * 0.7));
    const spread = size * 0.32;
    return Array.from({ length: n }, (_, i) => ({
      x: x + (hash(id, i) - 0.5) * 2 * spread, y: y + top * 0.62 * (0.45 + 0.55 * hash(id, i + 57)), z: z + (hash(id, i + 31) - 0.5) * 2 * spread, r: 0.16 + size * 0.06,
    }));
  }

  /** Rök, och sedan eld, ur ett hål i taget: fler och högre ju mindre hälsa som är kvar. */
  private burn(id: number, hearths: readonly Hearth[], f: number, time: number, q: THREE.Quaternion, model?: BuildingModel): void {
    const on = settings.structureFire && f < SMOKE_AT;
    model?.glow(on ? Math.min(1, Math.max(0, (FIRE_AT + 0.05 - f) * 4)) : 0);
    if (!on) return;
    const big = settings.fireSize;
    const hurt = 1 - f / SMOKE_AT;
    const smoking = Math.min(hearths.length, 1 + Math.floor(hurt * hearths.length));
    for (let i = 0; i < smoking; i++) {
      const h = hearths[i];
      this.burning++;
      const seed = hash(id, i + 11);
      // Elden tar fäste i ett hål till för var femte del hälsa som försvinner.
      const heat = Math.min(1, Math.max(0, (FIRE_AT - f - i * (0.42 / hearths.length)) * 9));
      const r = h.r * big * (0.66 + 0.34 * hurt);
      if (heat > 0) {
        const flick = 0.85 + 0.1 * Math.sin(time * 11 + seed * 40) + 0.05 * Math.sin(time * 23 + seed * 90);
        const glow = 0.17 * heat * flick;
        this.light.add(h.x, h.y + r * 0.7, h.z, r * 6, r * 5, q, glow, glow * 0.3, glow * 0.045);
        // En hög låga i mitten och tre lägre runt om, var och en med egen rytm.
        const tongues = this.detail > 0.6 ? 4 : 3;
        for (let k = 0; k < tongues; k++) {
          const a = hash(id + k, i + 71);
          const side = k === 0 ? (a - 0.5) * 0.4 : (k - 2) * 0.72 + (a - 0.5) * 0.4;
          const tall = (k === 0 ? 3.1 : 1.35 + 0.8 * a) * (0.9 + 0.1 * Math.sin(time * (3.1 + a * 2) + k * 2 + seed * 9));
          this.fire.add(h.x + side * r, h.y - (k ? 0.1 * r : 0), h.z + (k ? 0.12 : 0) * r, r * (k === 0 ? 2 : 1.35) * (0.5 + 0.5 * heat), r * tall * heat, q, frac(seed + k * 0.37), heat, 0);
        }
        for (let k = 0; k < Math.ceil(5 * this.detail); k++) {
          const speed = 0.5 + 0.35 * hash(id, i * 7 + k);
          const turn = time * speed + hash(id + 5, i * 7 + k);
          const life = frac(turn);
          const own = hash(Math.floor(turn), i * 7 + k + id);
          const s = (0.032 + 0.03 * own) * (1 - life * 0.6) * Math.min(1, life * 8) * heat;
          this.sparks.add(h.x + (own - 0.5) * r * 1.6 + life * life * 0.7 + Math.sin(time * 5 + k * 2 + own * 6) * 0.09, h.y + r + life * (1.2 + r * 2.2), h.z + (hash(k, own * 50) - 0.5) * r, s * 0.8, s * 1.5, q, 1, 0.5 - 0.38 * life, 0.09 * (1 - life));
        }
      }
      // Röken: tät och svart ur elden, tunn och grå där det bara pyr. Den stiger, växer och driver med vinden.
      const puffs = Math.max(4, Math.round((heat > 0.3 ? 8 : 5) * this.detail));
      for (let k = 0; k < puffs; k++) {
        const life = frac(time * 0.27 + k / puffs + seed);
        const grow = (0.6 + 2.2 * life) * (heat > 0 ? 1 : 0.7);
        const size = Math.max(0.2, r) * grow * 1.25;
        const thick = Math.min(1, life * 5) * Math.min(1, (1 - life) * 1.7) * (heat > 0 ? 0.78 : 0.46);
        const tone = heat > 0 ? 0.03 + 0.09 * life : 0.15 + 0.16 * life;
        const sway = Math.sin(life * 5 + seed * 20) * 0.12;
        this.smoke.add(h.x + sway + life * life * 1.1, h.y + r * (heat > 0 ? 1.5 : 0.5) + life * (1.9 + r * 3.4), h.z - life * 0.2, size, size, q, frac(seed + k * 0.29), tone, thick, heat * Math.max(0, 1 - life * 3.2));
      }
    }
  }

  /** Märker när ett hål öppnar sig eller växer och låter det rasa. */
  private watch(id: number, model: BuildingModel, x: number, y: number, z: number, time: number): void {
    const now = model.wounds.map((w) => w.r);
    const before = this.opened.get(id);
    this.opened.set(id, now);
    // Första gången byggnaden syns (eller efter dimman) finns hålen redan där.
    if (!before) return;
    const [c, s] = [Math.cos(model.root.rotation.y), Math.sin(model.root.rotation.y)];
    model.wounds.forEach((w, i) => {
      if (w.r <= (before[i] ?? 0) + 0.004 || this.bursts.length > 24) return;
      this.bursts.push({
        x: x + w.x * c + w.z * s, y: y + w.y, z: z - w.x * s + w.z * c, nx: w.n.x * c + w.n.z * s, nz: -w.n.x * s + w.n.z * c,
        floor: y, r: before[i] ? w.r * 0.6 : w.r, at: time, seed: id * 7 + i * 3 + Math.round(w.r * 50), color: w.color,
      });
    });
  }

  /** Stenar och plankor som ramlar ur nya hål, med ett dammoln. */
  private fall(time: number): void {
    this.bursts = this.bursts.filter((b) => time - b.at < BURST_SECONDS && time >= b.at);
    for (const b of this.bursts) {
      const t = time - b.at;
      const n = Math.round(6 + b.r * 20);
      for (let i = 0; i < n; i++) {
        const [p, u, v] = [hash(b.seed, i), hash(b.seed, i + 40), hash(b.seed, i + 80)];
        const s = (0.05 + 0.09 * p) * (0.7 + b.r) * Math.min(1, (BURST_SECONDS - t) * 4);
        const px = b.x + (u - 0.5) * b.r * 1.4 + (b.nx * 0.9 + (u - 0.5) * 1.5) * t;
        const pz = b.z + (v - 0.5) * b.r * 0.8 + (Math.max(b.nz, 0) * 0.9 + (v - 0.3) * 1.1) * t;
        const py = Math.max(b.floor + s * 0.4 + 0.05, b.y + (p - 0.5) * b.r + (0.5 + 1.6 * v) * t - 5.2 * t * t);
        SPIN.set((u * 9 + p * 5) * t, p * 6 + v * 5 * t, v * 7 * t);
        const shade = 0.55 + 0.5 * v;
        this.chips.add(px, py, pz, s * 1.5, s * 0.8, TURN.setFromEuler(SPIN), b.color.r * shade, b.color.g * shade, b.color.b * shade, s);
      }
      const k = t / BURST_SECONDS;
      for (let i = 0; i < 5; i++) {
        const [u, v] = [hash(b.seed, i + 7), hash(b.seed, i + 17)];
        const s = b.r * (1.3 + 1.6 * k) * (0.7 + 0.6 * u);
        this.smoke.add(b.x + (u - 0.5) * b.r * 2 + b.nx * 0.5 * k, b.y - k * 0.5 + (v - 0.5) * b.r, b.z + 0.2 + Math.max(b.nz, 0) * 0.6 * k, s, s, this.facing, u, 0.3 + 0.12 * v, 0.55 * (1 - k) ** 1.5, 0);
      }
    }
  }

  /** Munkarna: ringen under den som omvänds, gnistor över den som helas, och trons stapel över egna munkar. */
  private monks(alpha: number, time: number, q: THREE.Quaternion, selection: ReadonlySet<number>, seen: (x: number, z: number) => boolean): void {
    const w = this.world;
    let ring = 0;
    const chant = (x: number, y: number, z: number, size: number, own: boolean): void => {
      if (ring >= this.rings.length) {
        const m = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 28).rotateX(-Math.PI / 2), flat(0.8));
        m.renderOrder = 3;
        this.rings.push(m);
        this.root.add(m);
      }
      const m = this.rings[ring++];
      const k = frac(time * 0.9);
      m.visible = true;
      m.position.set(x, y + 0.05, z);
      m.scale.setScalar(size * (1.25 - 0.6 * k));
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.color.setHex(own ? 0xffe08a : 0xff8a6a);
      mat.opacity = 0.85 * Math.min(1, k * 4) * (1 - k * 0.6);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + time * 1.7;
        const up = frac(time * 0.8 + i / 6);
        this.glow.add(x + Math.cos(a) * size * 0.75, y + 0.15 + up * (0.6 + size * 0.7), z + Math.sin(a) * size * 0.75, 0.09 * (1 - up), 0.13 * (1 - up), q, 1, own ? 0.75 : 0.3, own ? 0.25 : 0.14);
      }
    };
    for (const u of w.units) {
      if (u.garrisonedIn !== null || u.hp <= 0) continue;
      const monk = u.kind === 'monk';
      const healed = time - u.healedAt < 0.4;
      const prayed = time - u.prayedAt < 0.4;
      if (!monk && !healed && !prayed) continue;
      if (u.owner !== PLAYER && !seen(u.x, u.z)) continue;
      const x = u.px + (u.x - u.px) * alpha;
      const z = u.pz + (u.z - u.pz) * alpha;
      const y = heightAt(w.map, x, z);
      if (prayed) chant(x, y, z, 0.62, u.owner !== PLAYER);
      if (healed) for (let i = 0; i < 4; i++) {
        const up = frac(time * 0.75 + i / 4 + hash(u.id, i));
        const a = hash(u.id, i + 5) * 6.28;
        const s = 0.13 * Math.sin(up * Math.PI);
        // Små plustecken: en stående och en liggande gnista.
        this.glow.add(x + Math.cos(a) * 0.24, y + 0.3 + up * 0.75, z + Math.sin(a) * 0.24, s * 0.36, s, q, 0.32, 0.95, 0.42);
        this.glow.add(x + Math.cos(a) * 0.24, y + 0.3 + up * 0.75, z + Math.sin(a) * 0.24, s, s * 0.36, q, 0.32, 0.95, 0.42);
      }
      // Tron: guldstapel tills munken kan omvända igen.
      if (monk && u.owner === PLAYER && (u.faith < 1 || selection.has(u.id)) && settings.monkFaithBar) this.bar(x, y + 1.06, z, 0.6, u.faith, q, u.faith < 1 ? [0.5, 0.33, 0.06] : [1, 0.72, 0.16], 0.055);
    }
    for (const u of w.units) {
      if (u.kind !== 'monk' || u.order.type !== 'convert' || !u.order.prayed || u.garrisonedIn !== null) continue;
      const s = w.unitById(u.order.targetId) ? undefined : w.producerById(u.order.targetId);
      if (s && (u.owner === PLAYER || s.owner === PLAYER)) chant(midX(s), structureHeight(w.map, s), midZ(s), s.size * 0.72, u.owner === PLAYER);
    }
    for (; ring < this.rings.length; ring++) this.rings[ring].visible = false;
  }

  /** Bråten där byggnaden stod: dammet lägger sig, högen ryker och sjunker till slut ner i marken. */
  private syncRubble(time: number, q: THREE.Quaternion, seen: (x: number, z: number) => boolean): void {
    const w = this.world;
    for (const [r, m] of this.rubble) if (!w.ruins.includes(r)) {
      this.dropRubble(m);
      this.rubble.delete(r);
    }
    for (const r of w.ruins) {
      const x = midX(r);
      const z = midZ(r);
      let m = this.rubble.get(r);
      const vis = seen(x, z);
      if (!m) {
        if (!vis) continue;
        m = new THREE.Mesh(rubbleGeometry(r), BUILDING_MATERIAL);
        m.castShadow = m.receiveShadow = true;
        this.rubble.set(r, m);
        this.root.add(m);
      }
      const y = structureHeight(w.map, r);
      const age = time - r.time;
      const left = RUIN_SECONDS - age;
      m.position.set(x, y - (left < 6 ? (1 - left / 6) * 0.6 : 0), z);
      if (!vis) continue;
      if (age < COLLAPSE_SECONDS) {
        const k = age / COLLAPSE_SECONDS;
        const size = r.gateAxis ? 2.6 : r.size;
        const n = Math.round(8 + size * 9);
        for (let i = 0; i < n; i++) {
          const a = hash(i, r.tx + r.tz) * 6.283;
          const d = size * (0.18 + 0.52 * hash(i, 3) * (0.4 + k));
          const s = (0.35 + 0.75 * hash(i, 9)) * (0.5 + size * 0.17) * (0.5 + k) * Math.min(1, (1 - k) * 2.2);
          const c = 0.36 + 0.2 * hash(i, 13);
          this.smoke.add(x + Math.cos(a) * d, y + 0.2 + hash(i, 21) * size * 0.45 * (1 - k * 0.35), z + Math.sin(a) * d, s, s, q, hash(i, 5), c * 0.8, 0.5, 0);
        }
      } else if (left > 14 && settings.structureFire) {
        const id = r.tx * 97 + r.tz;
        // Bråten pyr och brinner ut.
        const f = Math.min(0.62, FIRE_AT - 0.12 + (age / RUIN_SECONDS) * 0.4);
        this.burn(id, this.hearths(id, undefined, r.gateAxis ? 2.4 : r.size, x, y - 0.1, z, 0.35), f, time, q);
      }
    }
  }
}

const RIGHT = new THREE.Vector3();
const SPIN = new THREE.Euler();
const TURN = new THREE.Quaternion();

/** En hög av stenar, plankor och bjälkar som passar byggnadens storlek och material. */
function rubbleGeometry(r: Ruin): THREE.BufferGeometry {
  const k = new Mason(r.tx * 31 + r.tz * 7 + r.size);
  const wood: BuildingKind[] = ['palisade', 'palisadeGate', 'house', 'lumber', 'mine', 'mill'];
  const stony = !wood.includes(r.kind);
  const half = r.size / 2 - 0.12;
  // Porten är en rad på fyra rutor: högen dras ut längs den.
  const row = r.gateAxis ? GATE_DIR[r.gateAxis] : null;
  const n = row ? 45 : Math.round(10 + r.size * r.size * 5);
  for (let i = 0; i < n; i++) {
    const a = k.rnd() * 6.283;
    const d = Math.sqrt(k.rnd()) * half;
    const lift = Math.max(0, 1 - d / half) * 0.2 * r.size * 0.45;
    const along = row ? k.rnd() * 3.2 - 1.6 : 0;
    const [x, z] = [Math.cos(a) * d + along * (row?.[0] ?? 0), Math.sin(a) * d + along * (row?.[1] ?? 0)];
    if (k.rnd() < (stony ? 0.68 : 0.25)) {
      const s = 0.1 + k.rnd() * 0.16;
      k.box(x, lift * k.rnd() - 0.02, z, s * 1.4, s, s * 1.1, k.tint(stony ? P.stone : P.field, 0.25), { ry: k.rnd() * 3 });
    } else {
      const L = 0.3 + k.rnd() * 0.55;
      const t = k.rnd() * 6.283;
      k.beam([x, 0.03 + lift, z], [x + Math.cos(t) * L, 0.04 + lift * 0.3 + k.rnd() * 0.22, z + Math.sin(t) * L], 0.07, 0.06, k.tint(k.rnd() < 0.4 ? P.soot : P.timber, 0.2));
    }
  }
  return k.build().geometry;
}
