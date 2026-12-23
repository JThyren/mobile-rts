// Marken: gräs, jord, skogsbotten och grus som går mjukt över i varandra.
//
// Två små texturer räknas fram i kod (inga bildfiler):
//  * DETALJ – grässtrån, jord och löv i ett mönster som upprepas var femte ruta. Delas av alla kartor.
//  * KARTAN – vad marken består av på varje ställe (två punkter per ruta), räknat från kartans träd, gruvor,
//    baser och höjder. Skuggningen (shadern) blandar sorterna och låter mönstret bestämma var kanten går, så att
//    gränsen mellan gräs och jord blir flikig i stället för suddig.

import * as THREE from 'three';
import type { GameMap } from '../sim/testMap';
import { heightAt } from '../sim/testMap';
import { createRng, hash2, valueNoise } from '../sim/rng';
import { PALETTE } from './palette';

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// ---------- Detaljmönstret ----------

const PX = 512;
/** Så många rutor täcker mönstret innan det upprepas. */
const PERIOD = 5;

let detail: THREE.DataTexture | null = null;

/** R = grässtrån, G = jord med småsten, B = löv och barr, A = mjuka moln (styr kanterna). Allt kring 0,5. */
function detailTexture(): THREE.DataTexture {
  if (detail) return detail;
  const rnd = createRng(4711);
  const W = PX - 1;
  // Moln som går ihop i kanterna: brus i grovt rutnät med mjuk interpolation.
  const cloud = (cells: number, seed: number): Float32Array => {
    const out = new Float32Array(PX * PX);
    const k = cells / PX;
    for (let y = 0; y < PX; y++) {
      const fy = y * k, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < PX; x++) {
        const fx = x * k, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx);
        const x1 = (x0 + 1) % cells, y1 = (y0 + 1) % cells;
        const a = hash2(x0, y0, seed), b = hash2(x1, y0, seed), c = hash2(x0, y1, seed), d = hash2(x1, y1, seed);
        out[y * PX + x] = a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
      }
    }
    return out;
  };
  const [c1, c2, c3] = [cloud(9, 1), cloud(23, 2), cloud(61, 3)];
  const height = new Float32Array(PX * PX);
  const grass = new Float32Array(PX * PX);
  const soil = new Float32Array(PX * PX);
  const litter = new Float32Array(PX * PX);
  for (let i = 0; i < height.length; i++) {
    height[i] = 0.5 + (c1[i] - 0.5) * 0.7 + (c2[i] - 0.5) * 0.55 + (c3[i] - 0.5) * 0.3;
    grass[i] = 0.36 + (c2[i] - 0.5) * 0.2;
    soil[i] = 0.5 + (c1[i] - 0.5) * 0.22 + (c2[i] - 0.5) * 0.2 + (c3[i] - 0.5) * 0.22 + (rnd() - 0.5) * 0.07;
    litter[i] = 0.4 + (c2[i] - 0.5) * 0.25 + (c3[i] - 0.5) * 0.2;
  }
  // Grässtrån. Kameran vrids aldrig, så stråna ritas uppåt på skärmen (−z): mörka vid roten, ljusa i spetsen.
  const blades = 10500;
  for (let i = 0; i < blades; i++) {
    // Uppifrån och ned, så att de främre stråna täcker rötterna på de bakre.
    const y = Math.floor(((i + rnd()) / blades) * PX);
    const x = Math.floor(rnd() * PX);
    const clump = height[y * PX + x];
    const len = 7 + rnd() * 9 + clump * 5;
    const lean = (hash2(x >> 5, y >> 5, 9) - 0.5) * 0.9 + (rnd() - 0.5) * 0.7;
    const tone = 0.5 + (clump - 0.5) * 0.35 + (rnd() - 0.5) * 0.3;
    for (let s = 0; s < len; s++) {
      const t = s / len;
      const px = Math.round(x + lean * s * (0.4 + 0.6 * t));
      const v = tone * (0.62 + 0.62 * t);
      const wide = t < 0.55 ? 2 : 1;
      for (let w = 0; w < wide; w++) grass[((y - s) & W) * PX + ((px + w) & W)] = v * (w ? 0.9 : 1);
    }
  }
  // Småsten i jorden: ljus ovansida, mörk skugga nedanför.
  for (let i = 0; i < 240; i++) {
    const [x, y] = [rnd() * PX, rnd() * PX];
    const r = 1.6 + rnd() ** 2 * 4.5;
    const v = 0.56 + rnd() * 0.22;
    for (let dy = -Math.ceil(r); dy <= r + 2; dy++) for (let dx = -Math.ceil(r); dx <= r + 1; dx++) {
      const at = (Math.floor(y + dy) & W) * PX + (Math.floor(x + dx) & W);
      const d = Math.hypot(dx, dy * 1.25) / r;
      if (d < 1) soil[at] = v - (dy / r) * 0.12;
      else if (Math.hypot(dx - 1, dy * 1.25 - 1.6) / r < 1) soil[at] -= 0.15;
    }
  }
  // Löv och kvistar i skogen.
  for (let i = 0; i < 2100; i++) {
    const [x, y, a] = [rnd() * PX, rnd() * PX, rnd() * Math.PI];
    const twig = i % 9 === 0;
    const [len, wid] = twig ? [9 + rnd() * 9, 0.8] : [3.2 + rnd() * 2.6, 1.5 + rnd() * 0.9];
    const v = twig ? 0.3 : 0.38 + rnd() * 0.42;
    const [ca, sa] = [Math.cos(a), Math.sin(a)];
    const m = Math.ceil(len);
    for (let dy = -m; dy <= m; dy++) for (let dx = -m; dx <= m; dx++) {
      const u = (dx * ca + dy * sa) / len, w = (dy * ca - dx * sa) / (wid * (twig ? 1 : 1.15 - Math.abs(u)));
      if (Math.abs(u) < 1 && Math.abs(w) < 1) litter[(Math.floor(y + dy) & W) * PX + (Math.floor(x + dx) & W)] = v * (Math.abs(w) < 0.3 ? 0.88 : 1);
    }
  }
  const data = new Uint8Array(PX * PX * 4);
  [grass, soil, litter, height].forEach((ch, k) => {
    // Medelvärdet ska vara 0,5: på håll jämnas mönstret ut utan att marken byter ton.
    let sum = 0;
    for (const v of ch) sum += v;
    const off = 0.5 - sum / ch.length;
    for (let i = 0; i < ch.length; i++) data[i * 4 + k] = Math.max(0, Math.min(255, (ch[i] + off) * 255));
  });
  detail = new THREE.DataTexture(data, PX, PX, THREE.RGBAFormat, THREE.UnsignedByteType);
  detail.wrapS = detail.wrapT = THREE.RepeatWrapping;
  detail.magFilter = THREE.LinearFilter;
  detail.minFilter = THREE.LinearMipmapLinearFilter;
  detail.generateMipmaps = true;
  detail.anisotropy = 4;
  detail.needsUpdate = true;
  return detail;
}

// ---------- Vad marken består av ----------

/** Hur starkt kullarna skuggas (0,5 = som i verkligheten). */
const RELIEF = 1.5;

/** Punkter per ruta i kartans marktextur. */
const RES = 2;

export interface Soil {
  /** Andel trampad jord, skogsbotten, torrt gräs och grus (0..1). */
  dirt: number;
  forest: number;
  dry: number;
  gravel: number;
}

export class Ground {
  readonly root = new THREE.Group();
  private readonly data: Uint8Array;
  private readonly n: number;
  private readonly splat: THREE.DataTexture;
  private readonly chunks: THREE.BufferGeometry[] = [];

  constructor(private map: GameMap) {
    this.n = map.size * RES;
    this.data = this.survey();
    this.splat = new THREE.DataTexture(this.data, this.n, this.n, THREE.RGBAFormat, THREE.UnsignedByteType);
    this.splat.magFilter = this.splat.minFilter = THREE.LinearFilter;
    this.splat.generateMipmaps = false;
    this.splat.needsUpdate = true;
    UNIFORMS.gDetail.value = detailTexture();
    UNIFORMS.gSplat.value = this.splat;
    UNIFORMS.gSize.value = map.size;
    this.build();
  }

  /** Vad marken består av i en punkt (för grästuvor, blommor och småsten). */
  at(x: number, z: number): Soil {
    const c = (v: number) => Math.max(0, Math.min(this.n - 1, Math.floor(v * RES)));
    const i = (c(z) * this.n + c(x)) * 4;
    const d = this.data;
    return { dirt: d[i] / 255, forest: d[i + 1] / 255, dry: d[i + 2] / 255, gravel: d[i + 3] / 255 };
  }

  dispose(): void {
    for (const g of this.chunks) g.dispose();
    this.splat.dispose();
  }

  private survey(): Uint8Array {
    const { map, n } = this;
    const forest = new Float32Array(n * n);
    const gravel = new Float32Array(n * n);
    const stamp = (to: Float32Array, x: number, z: number, r: number, v: number) => {
      const m = Math.ceil(r * RES);
      const [cx, cz] = [x * RES - 0.5, z * RES - 0.5];
      for (let j = Math.max(0, Math.ceil(cz - m)); j <= Math.min(n - 1, cz + m); j++) {
        for (let i = Math.max(0, Math.ceil(cx - m)); i <= Math.min(n - 1, cx + m); i++) {
          const d = Math.hypot(i - cx, j - cz) / (r * RES);
          if (d < 1) to[j * n + i] += v * (1 - d * d) ** 2;
        }
      }
    };
    for (const o of map.objects) {
      if (o.kind === 'tree') stamp(forest, o.tx + 0.5, o.tz + 0.5, 1.9, 0.42);
      else if (o.kind === 'gold' || o.kind === 'stone') stamp(gravel, o.tx + 0.5, o.tz + 0.5, 1.5, 0.75);
    }
    const starts = map.bare ? [] : map.playerStarts;
    const out = new Uint8Array(n * n * 4);
    const byte = (v: number) => Math.max(0, Math.min(255, v * 255));
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const [x, z] = [(i + 0.5) / RES, (j + 0.5) / RES];
        const k = j * n + i;
        const h = heightAt(map, x, z);
        const slope = Math.hypot(heightAt(map, x + 0.5, z) - heightAt(map, x - 0.5, z), heightAt(map, x, z + 0.5) - heightAt(map, x, z - 0.5));
        const wide = valueNoise(x / 12, z / 12, 31);
        const fine = valueNoise(x / 4.3, z / 4.3, 32);
        // Slitna fläckar här och var, bar jord i branter och trampad mark kring stadshusen.
        let dirt = 0.85 * smooth(0.74, 0.9, valueNoise(x / 5.5, z / 5.5, 33) * 0.8 + fine * 0.25) + 0.5 * smooth(0.34, 0.6, slope);
        for (const s of starts) dirt = Math.max(dirt, 0.95 * (1 - smooth(2.6, 7.2, Math.hypot(x - s.tx, z - s.tz) + (fine - 0.5) * 3.4)));
        const f = Math.min(1, forest[k]);
        out[k * 4] = byte(dirt * (1 - f * 0.7));
        out[k * 4 + 1] = byte(f);
        out[k * 4 + 2] = byte(0.06 + wide * 0.34 + fine * 0.16 + 0.6 * Math.min(1, h / 1.7) - f * 0.25);
        out[k * 4 + 3] = byte(gravel[k]);
      }
    }
    return out;
  }

  /** Nätet i bitar om 16 × 16 rutor (bara de som syns ritas), med en kant utanför kartan som tonar bort. */
  private build(): void {
    const { map } = this;
    const { size } = map;
    const n = size + 1;
    const h = (x: number, z: number) => map.heights[Math.max(0, Math.min(size, z)) * n + Math.max(0, Math.min(size, x))];
    const nrm = new THREE.Vector3();
    const CH = 16;
    const M = 5;
    const add = (xs: number[], zs: number[]) => {
      const [w, d] = [xs.length, zs.length];
      const pos = new Float32Array(w * d * 3);
      const nor = new Float32Array(w * d * 3);
      const idx: number[] = [];
      let p = 0;
      for (let j = 0; j < d; j++) {
        for (let i = 0; i < w; i++) {
          const [x, z] = [xs[i], zs[j]];
          pos.set([x, h(x, z), z], p);
          // Lutningen överdrivs lite i ljuset, så att kullarna syns (höjd ger stridsbonus).
          nrm.set((h(x - 1, z) - h(x + 1, z)) * RELIEF, 1, (h(x, z - 1) - h(x, z + 1)) * RELIEF).normalize();
          nor.set([nrm.x, nrm.y, nrm.z], p);
          p += 3;
          if (i + 1 < w && j + 1 < d) {
            const a = j * w + i;
            idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
          }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      g.setIndex(idx);
      this.chunks.push(g);
      const mesh = new THREE.Mesh(g, MATERIAL);
      mesh.receiveShadow = true;
      this.root.add(mesh);
    };
    const line = (a: number) => {
      const out: number[] = [];
      if (a === 0) out.push(-M);
      for (let i = a; i <= Math.min(size, a + CH); i++) out.push(i);
      if (a + CH >= size) out.push(size + M);
      return out;
    };
    for (let z = 0; z < size; z += CH) for (let x = 0; x < size; x += CH) add(line(x), line(z));
  }
}

// ---------- Skuggningen ----------

const col = (hex: number) => ({ value: new THREE.Color(hex) });
const UNIFORMS = {
  gDetail: { value: null as THREE.Texture | null }, gSplat: { value: null as THREE.Texture | null }, gSize: { value: 1 },
  gLush: col(PALETTE.grassLush), gDry: col(PALETTE.grassDry), gDirt: col(PALETTE.dirt), gLitter: col(PALETTE.forestFloor), gGravel: col(PALETTE.gravel),
};

/** Ett material för alla kartor (bara en visas åt gången): i Stridslabb byggs marken om vid varje penseldrag. */
const MATERIAL = groundMaterial();

function groundMaterial(): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial();
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, UNIFORMS);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGround;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = position.xz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vGround;
        uniform sampler2D gDetail; uniform sampler2D gSplat; uniform float gSize;
        uniform vec3 gLush; uniform vec3 gDry; uniform vec3 gDirt; uniform vec3 gLitter; uniform vec3 gGravel;`)
      .replace('#include <color_fragment>', /* glsl */ `
        {
          vec4 d = texture2D(gDetail, vGround / ${PERIOD.toFixed(1)});
          // Samma mönster en gång till, större och vridet, så att upprepningen inte syns.
          vec4 e = texture2D(gDetail, mat2(0.8, 0.6, -0.6, 0.8) * vGround / 17.0);
          vec4 s = texture2D(gSplat, (vGround + (vec2(d.a, e.a) - 0.5) * 0.7) / gSize);
          float h = d.a * 0.65 + e.a * 0.35 - 0.5;
          vec3 c = mix(gLush, gDry, clamp(s.b + (e.a - 0.5) * 0.5, 0.0, 1.0)) * (0.72 + 0.56 * d.r);
          c = mix(c, gLitter * (0.62 + 0.76 * d.b), 0.88 * smoothstep(0.38, 0.72, s.g + h * 0.6));
          // Gräskanten mot jorden är lite mörkare, som om gräset stod högre.
          float edge = s.r + h * 0.8 + (d.r - 0.5) * 0.22;
          float dirt = smoothstep(0.46, 0.58, edge);
          c *= 1.0 - 0.2 * smoothstep(0.26, 0.48, edge);
          c = mix(c, gDirt * (0.66 + 0.68 * d.g), 0.94 * dirt);
          c = mix(c, gGravel * (0.6 + 0.8 * d.g), 0.9 * smoothstep(0.42, 0.66, s.a + h * 0.7));
          // Utanför kartan tonar marken bort i svart (som i AoE2).
          vec2 o = max(-vGround, vGround - gSize);
          c *= 1.0 - smoothstep(0.0, 1.6, max(o.x, o.y) + h * 1.2);
          diffuseColor.rgb = c;
        }`);
  };
  m.userData.shaderKey = 'ground';
  m.customProgramCacheKey = () => 'ground';
  return m;
}
