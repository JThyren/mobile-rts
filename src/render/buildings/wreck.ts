// Skadade byggnader: hål där pannor och stenar har lossnat, ett mörkt och förkolnat inre med avbrutna bjälkar,
// sot runt hålen och bråte vid foten. Hålen hamnar på det kameran ser av byggnaden (tak och framsida) och
// ligger på samma ställen hela tiden: de öppnar sig en i taget och växer ju mindre hälsa som är kvar.

import * as THREE from 'three';
import { Mason, smooth, windy, WIND, type Built, type V3 } from './mason';
import { P, YARD, blend } from './parts';

/** Flest hål på en byggnad (shadern har lika många platser). */
const MAX_HOLES = 8;
/** Så skadad (0..1) måste byggnaden vara för att första och sista hålet ska öppna sig. */
const FIRST = 0.2;
const LAST = 0.84;
/** Skadan delas i så många steg: byggnaden ritas om bara när den går över till nästa. */
const STEPS = 16;
/** Riktningen mot kameran (den vrids aldrig): snett uppifrån, framifrån. */
const VIEW = new THREE.Vector3(0, 0.82, 0.57);

/** Ett hål i modellens koordinater. */
export interface Wound {
  x: number;
  y: number;
  z: number;
  /** Riktningen ut från ytan. */
  n: THREE.Vector3;
  /** Färgen på det som satt där (pannor, sten, plankor). */
  color: THREE.Color;
  /** Radien nu och som störst. */
  r: number;
  full: number;
  /** Skadan då hålet öppnar sig. */
  from: number;
}

// ---------- Var hålen kan hamna ----------

interface Bits {
  /** Mitten på varje bit, och bitens längsta mått. */
  at: Float32Array;
  size: Float32Array;
}
interface Spot {
  p: V3;
  n: THREE.Vector3;
  color: THREE.Color;
}

const bitsOf = new WeakMap<Built, Bits>();
function bits(b: Built): Bits {
  let r = bitsOf.get(b);
  if (r) return r;
  const n = b.times.length;
  const pos = b.geometry.getAttribute('position').array;
  const idx = b.geometry.index!.array;
  r = { at: new Float32Array(n * 3), size: new Float32Array(n) };
  for (let i = 0, k = 0; i < n; i++) {
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (; k < b.ends[i]; k++) {
      for (let a = 0; a < 3; a++) {
        const v = pos[idx[k] * 3 + a];
        if (v < lo[a]) lo[a] = v;
        if (v > hi[a]) hi[a] = v;
      }
    }
    for (let a = 0; a < 3; a++) r.at[i * 3 + a] = (lo[a] + hi[a]) / 2;
    r.size[i] = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  }
  bitsOf.set(b, r);
  return r;
}

/** Bitarna som syns från kameran, en per liten ruta i bilden: där kan ett hål slås upp. */
function visibleSpots(all: readonly Built[], top: number): Spot[] {
  const CELL = 0.2;
  const best = new Map<number, { b: Built; i: number; near: number }>();
  for (const b of all) {
    const { at, size } = bits(b);
    for (let i = 0; i < size.length; i++) {
      // Bara väggar och tak (inte grunden och redskapen på gården), och inget nere vid marken.
      if (b.times[i] < 0.02 || b.times[i] > 0.9 || size[i] > 0.9) continue;
      const [x, y, z] = [at[i * 3], at[i * 3 + 1], at[i * 3 + 2]];
      if (y < Math.max(0.32, top * 0.2)) continue;
      const near = y * VIEW.y + z * VIEW.z;
      const key = Math.round(x / CELL) * 4096 + Math.round((y * VIEW.z - z * VIEW.y) / CELL);
      const cur = best.get(key);
      if (!cur || near > cur.near) best.set(key, { b, i, near });
    }
  }
  const spots = new Map<number, Spot>();
  for (const [key, { b, i }] of best) {
    const { at } = bits(b);
    spots.set(key, { p: [at[i * 3], at[i * 3 + 1], at[i * 3 + 2]], ...surface(b, i) });
  }
  // Bara där det finns vägg eller tak runt om: inte på stolpar, redskap och hörn, där hålet skulle hänga i luften.
  const solid = (need: number): Spot[] => [...spots].filter(([key, s]) => {
    let flat = 0;
    for (const dx of [-2, -1, 0, 1, 2]) for (const dy of [-2, -1, 0, 1, 2]) {
      const o = spots.get(key + dx * 4096 + dy);
      if (o && o !== s && Math.abs(s.n.x * (o.p[0] - s.p[0]) + s.n.y * (o.p[1] - s.p[1]) + s.n.z * (o.p[2] - s.p[2])) < 0.16) flat++;
    }
    return flat >= need;
  }).map(([, s]) => s);
  for (const need of [18, 13, 8]) {
    const found = solid(need);
    if (found.length >= 16) return found;
  }
  return [...spots.values()];
}

/** Ytans riktning (den del av biten som vetter mot kameran) och färg. */
function surface(b: Built, i: number): { n: THREE.Vector3; color: THREE.Color } {
  const pos = b.geometry.getAttribute('position');
  const col = b.geometry.getAttribute('color');
  const idx = b.geometry.index!.array;
  const n = new THREE.Vector3();
  const [p, q, r] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const from = i ? b.ends[i - 1] : 0;
  for (let k = from; k < b.ends[i]; k += 3) {
    p.fromBufferAttribute(pos, idx[k]);
    q.fromBufferAttribute(pos, idx[k + 1]).sub(p);
    r.fromBufferAttribute(pos, idx[k + 2]).sub(p);
    q.cross(r);
    if (q.dot(VIEW) > 0) n.add(q);
  }
  if (n.lengthSq() < 1e-12) n.set(0, 0.6, 0.8);
  return { n: n.normalize(), color: new THREE.Color(col.getX(idx[from]), col.getY(idx[from]), col.getZ(idx[from])) };
}

/** Byggnadens hål, samma varje gång för samma byggnad: utspridda över det som syns. */
function placeWounds(spots: readonly Spot[], size: number, small: boolean, seed: number): Wound[] {
  const k = new Mason(seed * 7 + 3);
  const n = Math.min(MAX_HOLES, spots.length, small ? 2 : Math.round(2.4 + size * 0.85));
  const full = small ? 0.27 : 0.2 + size * 0.09;
  const out: Wound[] = [];
  for (let i = 0; i < n; i++) {
    let pick: Spot | null = null;
    let score = -Infinity;
    // Bäst av några slumpade platser: långt från de andra hålen.
    for (let t = 0; t < 10; t++) {
      const s = spots[Math.floor(k.rnd() * spots.length)];
      let gap = 3;
      for (const o of out) gap = Math.min(gap, Math.hypot(o.x - s.p[0], o.y - s.p[1], o.z - s.p[2]) / full);
      const v = gap + k.rnd() * 0.5;
      if (v > score) [score, pick] = [v, s];
    }
    if (!pick || (out.length && score < 1.3)) break;
    const [x, y, z] = pick.p;
    out.push({ x, y, z, n: pick.n, color: pick.color, r: 0, full: full * (0.8 + 0.4 * k.rnd()), from: FIRST + ((LAST - FIRST) * i) / Math.max(1, n - 1) });
  }
  return out;
}

// ---------- Materialet ----------

interface WreckUniforms {
  uHoles: { value: THREE.Vector4[] };
  /** Hur skadad byggnaden är (sotet) och hur mycket det glöder i den. */
  uHurt: { value: number };
  uGlow: { value: number };
}
const newUniforms = (): WreckUniforms => ({
  uHoles: { value: Array.from({ length: MAX_HOLES }, () => new THREE.Vector4(0, 0, 0, 0)) },
  uHurt: { value: 0 },
  uGlow: { value: 0 },
});

const WRECK_HEAD = `
varying vec3 vWreck;
uniform vec4 uHoles[${MAX_HOLES}];
uniform float uHurt;
uniform float uGlow;
uniform float uWind;
float wreckHash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
float wreckNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(wreckHash(i), wreckHash(i + vec3(1, 0, 0)), f.x), mix(wreckHash(i + vec3(0, 1, 0)), wreckHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(wreckHash(i + vec3(0, 0, 1)), wreckHash(i + vec3(1, 0, 1)), f.x), mix(wreckHash(i + vec3(0, 1, 1)), wreckHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}`;

const WRECK_COLOR = `
  // Avståndet till närmaste hål först (billigt): bruset räknas bara där det behövs.
  float wRim = 9.0;
  float wNear = 9.0;
  for (int i = 0; i < ${MAX_HOLES}; i++) {
    vec4 h = uHoles[i];
    if (h.w <= 0.0) break;
    vec3 q = vWreck - h.xyz;
    wRim = min(wRim, length(q) / h.w);
    // Sotet sträcker sig uppåt från hålet.
    q.y *= q.y > 0.0 ? 0.45 : 0.95;
    wNear = min(wNear, length(q) / h.w);
  }
  float wNoise = 0.5;
  float wSoot = 0.0;
  if (wNear < 2.6) {
    wNoise = wreckNoise(vWreck * 4.5 + 40.0);
    // Hålets kant följer små klossar, som om stenarna brutits av en och en.
    wRim += (wreckHash(floor(vWreck * vec3(9.0, 13.0, 9.0)) + 60.0) - 0.5) * 0.24 + (wNoise - 0.5) * 0.4;
    if (wRim < 0.82) discard;
    wSoot = 1.0 - smoothstep(0.7, 2.15, wNear + (wNoise - 0.5) * 0.9);
  }
  #ifdef FLIP_SIDED
    bool wInside = true;
  #else
    bool wInside = !gl_FrontFacing;
  #endif
  if (!wInside) {
    float wGrime = smoothstep(0.1, 0.9, sin(vWreck.x * 2.3 + sin(vWreck.z * 2.9) * 1.4) * sin(vWreck.y * 2.7 + sin(vWreck.x * 1.7) * 1.6)) * uHurt;
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.1, 0.085, 0.075), clamp(wSoot * (0.6 + 0.35 * uHurt) + wGrime * 0.45, 0.0, 0.94));
  } else {
    // Insidan: förkolnat mörker.
    diffuseColor.rgb = vec3(0.05, 0.037, 0.028) * (0.5 + wNoise);
  }`;

const WRECK_GLOW = `
  if (uGlow > 0.0 && wNear < 3.0) {
    float fl = 0.72 + 0.18 * sin(uWind * 9.0 + vWreck.x * 4.0) + 0.1 * sin(uWind * 17.0 + vWreck.y * 7.0);
    totalEmissiveRadiance += uGlow * fl * (!wInside
      ? vec3(1.0, 0.2, 0.02) * (smoothstep(1.06, 0.83, wRim) * 0.55 + wSoot * wSoot * 0.03)
      : vec3(0.7, 0.13, 0.015) * smoothstep(2.6, 0.8, wRim) * smoothstep(0.3, 0.85, wNoise) * 0.7);
  }`;

/** Byggnadsmaterialet med hål, sot och glöd. Förlagan får krigsdimman och delas av alla skadade byggnader. */
const WRECK_MATERIAL = windy(new THREE.MeshLambertMaterial({ vertexColors: true, shadowSide: THREE.DoubleSide }));
{
  const sway = WRECK_MATERIAL.onBeforeCompile;
  WRECK_MATERIAL.onBeforeCompile = (s, renderer) => {
    sway.call(WRECK_MATERIAL, s, renderer);
    Object.assign(s.uniforms, newUniforms());
    s.uniforms.uWind = WIND;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWreck;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWreck = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>${WRECK_HEAD}`)
      .replace('#include <color_fragment>', `#include <color_fragment>${WRECK_COLOR}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>${WRECK_GLOW}`);
  };
  WRECK_MATERIAL.userData.shaderKey = 'wreck';
  WRECK_MATERIAL.customProgramCacheKey = () => 'wreck';
}

/** Ett material per skadad byggnad: samma shader som förlagan (med dimman), egna hål. */
function wreckMaterial(own: WreckUniforms, side: THREE.Side, ghost = false): THREE.MeshLambertMaterial {
  // noFog = dimman ska inte läggas på en gång till: den följer med förlagan.
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side, shadowSide: THREE.DoubleSide, transparent: ghost, depthWrite: !ghost, userData: { noFog: true } });
  m.onBeforeCompile = (s, renderer) => {
    WRECK_MATERIAL.onBeforeCompile(s, renderer);
    Object.assign(s.uniforms, own);
  };
  m.customProgramCacheKey = () => WRECK_MATERIAL.customProgramCacheKey();
  return m;
}

const HIDDEN = new THREE.MeshBasicMaterial({ visible: false });

/** Materialen för en osynlig triangel som ritas de första bildrutorna, så att shadrarna är färdiga före första träffen. */
export const wreckPrimers = (): THREE.Material[] => [WRECK_MATERIAL, wreckMaterial(newUniforms(), THREE.BackSide)];

// ---------- Vraket ----------

/** Delar som hålen slås i: stommen och taken man kan gå under. */
export interface WreckPart {
  mesh: THREE.Mesh;
  built: Built;
}

export class Wreck {
  wounds: Wound[] = [];
  /** Utsidan, och insidan som bara ritas runt hålen. */
  readonly materials: THREE.Material[];
  private uniforms = newUniforms();
  private junk: THREE.Mesh | null = null;
  private step = 0;
  private cut = false;

  constructor(private root: THREE.Object3D, private parts: readonly WreckPart[], private solid: THREE.Material, private size: number, small: boolean, private seed: number, spots: readonly Spot[]) {
    this.materials = [wreckMaterial(this.uniforms, THREE.FrontSide), wreckMaterial(this.uniforms, THREE.BackSide)];
    this.wounds = placeWounds(spots, size, small, seed);
  }

  /** Nya genomskinliga material med samma hål, för ett tak som någon står under (båda sidorna i ett svep). */
  ghost(): THREE.Material[] {
    return [wreckMaterial(this.uniforms, THREE.DoubleSide, true), HIDDEN];
  }

  glow(v: number): void {
    this.uniforms.uGlow.value = v;
  }

  /** Skadan 0..1. Utan holes (inställningen av) räknas bara platserna fram, så att elden har någonstans att brinna. */
  set(hurt: number, holes: boolean): void {
    const step = Math.ceil(hurt * STEPS);
    if (step === this.step && holes === this.cut) return;
    this.step = step;
    this.cut = holes;
    const d = step / STEPS;
    for (const w of this.wounds) w.r = d < w.from ? 0 : w.full * (0.5 + 0.5 * smooth(0, 0.34, d - w.from));
    if (!holes) {
      this.restore();
      return;
    }
    const open = this.wounds.filter((w) => w.r > 0);
    this.uniforms.uHoles.value.forEach((h, i) => (open[i] ? h.set(open[i].x, open[i].y, open[i].z, open[i].r) : h.set(0, 0, 0, 0)));
    this.uniforms.uHurt.value = smooth(0.1, 0.9, d);
    for (const p of this.parts) this.carve(p, open);
    this.dropJunk();
    if (open.length) {
      this.junk = new THREE.Mesh(junkGeometry(open, d, this.size, this.seed), this.solid);
      this.junk.castShadow = this.junk.receiveShadow = true;
      this.root.add(this.junk);
    }
  }

  /** Tar bort de bitar som sitter där hålen är. Stora ytor (väggens stomme, takets underlag) klipps i shadern i stället. */
  private carve(p: WreckPart, open: readonly Wound[]): void {
    const { geometry } = p.built;
    if (p.mesh.geometry === geometry) {
      const g = new THREE.BufferGeometry();
      for (const [name, attr] of Object.entries(geometry.attributes)) g.setAttribute(name, attr);
      // Plats för utsidan och, efter den, de bitar vars insida kan synas.
      const all = geometry.index!.array as Uint16Array | Uint32Array;
      g.setIndex(new THREE.BufferAttribute(all instanceof Uint32Array ? new Uint32Array(all.length * 2) : new Uint16Array(all.length * 2), 1));
      g.boundingBox = geometry.boundingBox;
      g.boundingSphere = geometry.boundingSphere;
      p.mesh.geometry = g;
      p.mesh.material = this.materials;
    }
    const { at, size } = bits(p.built);
    const from = geometry.index!.array;
    const to = p.mesh.geometry.index!;
    const { times, ends } = p.built;
    const inside: number[] = [];
    let n = 0;
    for (let i = 0, a = 0; i < ends.length; a = ends[i++]) {
      const [x, y, z] = [at[i * 3], at[i * 3 + 1], at[i * 3 + 2]];
      // Lite slump per bit, så att kanten blir ojämn. Marken under byggnaden är alltid hel.
      const reach = 0.86 + 0.3 * (((i * 7919) % 97) / 97);
      let gone = false;
      let seen = false;
      for (const w of open) {
        const d = Math.sqrt((x - w.x) ** 2 + (y - w.y) ** 2 + (z - w.z) ** 2);
        if (times[i] > 0 && size[i] < w.r * 1.7 && d < w.r * reach) gone = true;
        if (d - size[i] * 0.6 < w.r * (size[i] < 0.4 ? 1.3 : 2.4)) seen = true;
      }
      if (gone) continue;
      if (seen) inside.push(i);
      for (let k = a; k < ends[i]; k++) to.array[n++] = from[k];
    }
    let m = n;
    for (const i of inside) for (let k = i ? ends[i - 1] : 0; k < ends[i]; k++) to.array[m++] = from[k];
    to.needsUpdate = true;
    const g = p.mesh.geometry;
    g.clearGroups();
    g.addGroup(0, n, 0);
    g.addGroup(n, m - n, 1);
    g.setDrawRange(0, m);
  }

  private dropJunk(): void {
    if (!this.junk) return;
    this.root.remove(this.junk);
    this.junk.geometry.dispose();
    this.junk = null;
  }

  private restore(): void {
    this.dropJunk();
    for (const p of this.parts) {
      if (p.mesh.geometry === p.built.geometry) continue;
      // Hörnen delas med ritningen: bara den egna indexlistan får försvinna.
      const g = p.mesh.geometry;
      for (const name of Object.keys(g.attributes)) g.deleteAttribute(name);
      g.dispose();
      p.mesh.geometry = p.built.geometry;
      p.mesh.material = this.solid;
    }
  }

  dispose(): void {
    this.restore();
    for (const m of this.materials) m.dispose();
  }
}

const spotCache = new WeakMap<Built, Spot[]>();
/** Platserna räknas ut en gång per ritning och delas av alla likadana byggnader. */
export function spotsOf(all: readonly Built[], top: number): Spot[] {
  let s = spotCache.get(all[0]);
  if (!s) spotCache.set(all[0], (s = visibleSpots(all, top)));
  return s;
}

/** Avbrutna, förkolnade bjälkar i hålen, och det som har rasat ned vid byggnadens fot. */
function junkGeometry(open: readonly Wound[], d: number, size: number, seed: number): THREE.BufferGeometry {
  const k = new Mason(seed * 13 + 5);
  k.ground = 0;
  const up = new THREE.Vector3(0, 1, 0);
  const half = size / 2 - 0.08;
  open.forEach((w, i) => {
    // Eget slumpfrö per hål: bjälkarna ligger kvar när nästa hål öppnar sig.
    const h = new Mason(seed * 13 + i * 101 + 9);
    const c = new THREE.Vector3(w.x, w.y, w.z);
    const { n } = w;
    const rise = up.clone().addScaledVector(n, -n.y);
    if (rise.lengthSq() < 0.05) rise.set(0, 0, -1).addScaledVector(n, n.z);
    rise.normalize();
    const side = new THREE.Vector3().crossVectors(rise, n).normalize();
    const { r } = w;
    const thick = Math.min(0.085, 0.045 + r * 0.05);
    const at = (a: number, b: number, inn: number): V3 => c.clone().addScaledVector(side, a * r).addScaledVector(rise, b * r).addScaledVector(n, -inn).toArray() as V3;
    const count = r > 0.45 ? 4 : r > 0.25 ? 3 : 2;
    for (let j = 0; j < count; j++) {
      const a = ((j + 0.5) / count) * 1.7 - 0.85 + (h.rnd() - 0.5) * 0.25;
      const wide = Math.sqrt(Math.max(0.1, 1 - a * a));
      const [low, high, tilt] = [h.rnd(), h.rnd(), (h.rnd() - 0.5) * 0.5];
      const color = h.tint(P.soot, 0.3);
      // Några går hela vägen, de flesta är av på mitten.
      if (j === 1 && r < 0.4) k.beam(at(a, -1.15 * wide, 0.07), at(a + tilt * 0.3, 1.15 * wide, 0.07), thick, thick, color, n.toArray() as V3);
      else {
        k.beam(at(a, -1.12 * wide, 0.07), at(a + tilt, -0.7 * wide + low * 0.7, 0.1 * h.rnd() - 0.04), thick, thick, color, n.toArray() as V3);
        k.beam(at(a, 1.12 * wide, 0.07), at(a - tilt * 0.6, 0.85 * wide - high * 0.5, 0.06), thick * 0.9, thick * 0.9, color, n.toArray() as V3);
      }
    }
    if (r > 0.2) k.beam(at(-1.05, -0.3 + 0.5 * h.rnd(), 0.14), at(0.1 + 0.9 * h.rnd(), 0.1 * h.rnd() - 0.2, 0.16), thick, thick, h.tint(P.soot, 0.3), n.toArray() as V3);
    // Bråten: rasar utåt (mot kameran när hålet är i taket) och stannar på byggnadens egen mark.
    const out = new THREE.Vector2(n.x, Math.max(n.z, Math.abs(n.x) > 0.6 ? 0 : 0.5)).normalize();
    const reach = Math.min(1.1, 0.3 + w.y * 0.35);
    const [bx, bz] = [clamp(w.x + out.x * reach, half), clamp(w.z + out.y * reach, half)];
    const chips = Math.round((6 + r * 20) * (0.5 + d * 0.6));
    const scorched = blend(w.color, P.field, 0.35).multiplyScalar(0.72);
    for (let j = 0; j < chips; j++) {
      const a = h.rnd() * 6.283;
      const far = Math.sqrt(h.rnd()) * (0.16 + r * 0.75);
      const [x, z] = [clamp(bx + Math.cos(a) * far, half + 0.05), clamp(bz + Math.sin(a) * far, half + 0.05)];
      const s = 0.05 + h.rnd() * (0.05 + r * 0.09);
      const heap = Math.max(0, 1 - far / (0.2 + r * 0.7)) * 0.1;
      if (h.rnd() < 0.72) k.box(x, YARD - 0.02 + heap * h.rnd(), z, s * 1.4, s * 0.45, s * 0.95, h.tint(h.rnd() < 0.45 ? P.soot : scorched, 0.3), { ry: h.rnd() * 3, taper: 0.8 });
      else {
        const [t, len] = [h.rnd() * 6.283, 0.14 + h.rnd() * 0.22];
        k.beam([x, YARD + 0.02 + heap, z], [clamp(x + Math.cos(t) * len, half + 0.05), YARD + 0.03 + h.rnd() * 0.12, clamp(z + Math.sin(t) * len, half + 0.05)], 0.045, 0.04, h.tint(h.rnd() < 0.6 ? P.soot : P.timber, 0.2));
      }
    }
  });
  return k.build().geometry;
}

const clamp = (v: number, m: number): number => Math.max(-m, Math.min(m, v));
