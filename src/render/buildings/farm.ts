// Åkern: plöjd jord med fåror, rader av vete, gärdsgård på två sidor och en vimpel i lagfärg.
// Byggs platt och böjs sedan efter marken (drapeFarm), så att den följer kullar i stället för att bli en balkong.

import * as THREE from 'three';
import type { World } from '../../sim/world';
import { TEAM_COLORS } from '../palette';
import { Mason, windy, type Built, type V3 } from './mason';
import { P, blend, flag, mul, teamOf } from './parts';

const SOIL = new THREE.MeshLambertMaterial({ vertexColors: true });
/** Innan jorden är plöjd (under bygget): torrare och ljusare. */
const UNPLOWED = new THREE.MeshLambertMaterial({ vertexColors: true, color: new THREE.Color(1.5, 1.45, 1.4) });
const CROPS = windy(new THREE.MeshLambertMaterial({ vertexColors: true }));

let plan: Map<number, { soil: Built; crops: Built; fence: Built }> | null = null;

export class FarmModel {
  readonly root = new THREE.Group();
  private soil: THREE.Mesh;
  private crops: THREE.Mesh;
  private fence: THREE.Mesh;

  constructor(size: number, owner: number, private map: World['map'], private cx: number, private cz: number, baseY: number) {
    plan ??= new Map();
    let p = plan.get(owner);
    if (!p) plan.set(owner, (p = draw(size, owner)));
    this.soil = new THREE.Mesh(this.drape(p.soil, baseY), SOIL);
    this.crops = new THREE.Mesh(this.drape(p.crops, baseY), CROPS);
    this.fence = new THREE.Mesh(this.drape(p.fence, baseY), CROPS);
    for (const m of [this.soil, this.crops, this.fence]) m.receiveShadow = true;
    this.crops.castShadow = this.fence.castShadow = true;
    this.root.add(this.soil, this.crops, this.fence);
  }

  /** p = bygget, food = hur mycket mat som är kvar (0..1): säden sjunker när den skördas. */
  setState(p: number, food: number): void {
    this.soil.material = p < 1 ? UNPLOWED : SOIL;
    this.crops.visible = p >= 1;
    this.fence.visible = p >= 0.5;
    // Sjunker ned i jorden (inte skalas: stråna står på olika höjd när åkern följer en sluttning).
    this.crops.position.y = -0.42 * (1 - Math.max(0, Math.min(1, food)));
  }

  dispose(): void {
    for (const m of [this.soil, this.crops, this.fence]) m.geometry.dispose();
  }

  /** Kopia av nätet där varje hörn följer markens höjd (strån, stolpar och vimpeln flyttas som helheter). */
  private drape(b: Built, baseY: number): THREE.BufferGeometry {
    const g = b.geometry.clone();
    const pos = g.getAttribute('position');
    const nrm = g.getAttribute('normal');
    const n = new THREE.Vector3();
    const h = (x: number, z: number) => groundHeight(this.map, this.cx + x, this.cz + z);
    for (let i = 0; i < pos.count; i++) {
      const [ax, az] = [b.anchors[i * 2], b.anchors[i * 2 + 1]];
      pos.setY(i, pos.getY(i) + h(ax, az) - baseY);
      // Jorden (inte det som står rakt) lutar som marken, så att ljuset stämmer.
      if (ax !== b.geometry.getAttribute('position').getX(i)) continue;
      const [gx, gz] = [(h(ax + 0.2, az) - h(ax - 0.2, az)) / 0.4, (h(ax, az + 0.2) - h(ax, az - 0.2)) / 0.4];
      n.set(nrm.getX(i) - gx * nrm.getY(i), nrm.getY(i), nrm.getZ(i) - gz * nrm.getY(i)).normalize();
      nrm.setXYZ(i, n.x, n.y, n.z);
    }
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

function draw(size: number, owner: number): { soil: Built; crops: Built; fence: Built } {
  const w = size - 0.1;
  const top = 0.06;
  const t = teamOf(TEAM_COLORS[owner]);

  // --- Jorden: linjer på hela och halva rutor plus kanterna, samma diagonal som marken ---
  const s = new Mason(11);
  s.ground = 0;
  const half = w / 2;
  const lines = [-half];
  for (let v = Math.ceil(-half * 2) / 2; v < half; v += 0.5) if (v > -half + 0.02 && v < half - 0.02) lines.push(v);
  lines.push(half);
  const earth = new THREE.Color(0x86633f);
  const n = lines.length;
  const tone = Array.from({ length: n * n }, () => s.tint(earth, 0.12));
  const p = (i: number, j: number, y = top): V3 => [lines[i], y, lines[j]];
  for (let j = 0; j + 1 < n; j++) for (let i = 0; i + 1 < n; i++) {
    const c = (a: number, b: number) => tone[b * n + a];
    s.poly([p(i, j), p(i, j + 1), p(i + 1, j)], [c(i, j), c(i, j + 1), c(i + 1, j)]);
    s.poly([p(i + 1, j), p(i, j + 1), p(i + 1, j + 1)], [c(i + 1, j), c(i, j + 1), c(i + 1, j + 1)]);
  }
  // En kjol runt kanten, så att det inte blir en springa under jorden i sluttningar.
  const rim = mul(earth, 0.7);
  for (let i = 0; i + 1 < n; i++) {
    s.poly([p(i, n - 1, -0.12), p(i + 1, n - 1, -0.12), p(i + 1, n - 1), p(i, n - 1)], rim);
    s.poly([p(i + 1, 0, -0.12), p(i, 0, -0.12), p(i, 0), p(i + 1, 0)], rim);
    s.poly([p(n - 1, i + 1, -0.12), p(n - 1, i, -0.12), p(n - 1, i), p(n - 1, i + 1)], rim);
    s.poly([p(0, i, -0.12), p(0, i + 1, -0.12), p(0, i + 1), p(0, i)], rim);
  }
  // Tiltor: låga åsar längs z, med mörka fåror emellan.
  const rows = 7;
  const seg = 12;
  const rowX = (r: number) => -half + 0.28 + (r * (w - 0.56)) / (rows - 1);
  const len = w - 0.24;
  for (let r = 0; r < rows; r++) {
    const x = rowX(r);
    for (let i = 0; i < seg; i++) {
      const [z0, z1] = [-len / 2 + (len * i) / seg, -len / 2 + (len * (i + 1)) / seg];
      const [hi, lo] = [s.tint(mul(earth, 1.12), 0.08), s.tint(mul(earth, 0.66), 0.08)];
      const h = 0.045;
      s.poly([[x - 0.14, top + 0.002, z0], [x - 0.14, top + 0.002, z1], [x, top + h, z1], [x, top + h, z0]], [lo, lo, hi, hi]);
      s.poly([[x + 0.14, top + 0.002, z1], [x + 0.14, top + 0.002, z0], [x, top + h, z0], [x, top + h, z1]], [lo, lo, hi, hi]);
    }
  }

  // --- Vetet: tuvor av strån med ax. Kameran vrids aldrig, så stråna är platta och vända mot den ---
  const c = new Mason(23);
  c.ground = 0;
  const wheat = new THREE.Color(0xdcb756);
  const stalk = new THREE.Color(0xa9ab55);
  const per = 11;
  for (let r = 0; r < rows; r++) {
    for (let i = 0; i < per; i++) {
      const x = rowX(r) + (c.rnd() - 0.5) * 0.07;
      const z = -len / 2 + 0.12 + ((len - 0.24) * (i + (r % 2) * 0.4)) / (per - 0.6);
      if (r === 0 && i === 0) continue; // här står korgen
      c.anchored(x, z, () => {
        for (let k = 0; k < 3; k++) {
          const h = 0.3 + c.rnd() * 0.09;
          const [bx, bz] = [x + (k - 1) * 0.05, z + (c.rnd() - 0.5) * 0.08];
          const [tx, tz] = [bx + (k - 1) * 0.035 + (c.rnd() - 0.5) * 0.03, bz + (c.rnd() - 0.5) * 0.05];
          const [g0, g1] = [c.tint(mul(stalk, 0.75), 0.1), c.tint(blend(stalk, wheat, 0.5), 0.1)];
          c.poly([[bx - 0.013, 0.05, bz], [bx + 0.013, 0.05, bz], [tx + 0.009, h, tz], [tx - 0.009, h, tz]], [g0, g0, g1, g1]);
          const gold = c.tint(wheat, 0.13);
          c.at(tx, h - 0.03, tz, c.rnd(), () => c.lathe([[0.014, 0], [0.036, 0.06], [0.026, 0.14], [0, 0.22]], 4, (l) => mul(gold, l ? 1.05 : 0.8)));
        }
      });
    }
  }

  // --- Gärdsgård längs bakkanten och vänsterkanten ---
  const f = new Mason(31);
  f.ground = 0;
  const posts = 6;
  for (const side of [0, 1]) {
    for (let i = 0; i <= posts; i++) {
      const v = -half + (w * i) / posts;
      const [x, z] = side ? [-half, v] : [v, -half];
      f.anchored(x, z, () => f.box(x, -0.12, z, 0.055, 0.42 + f.rnd() * 0.05, 0.055, f.tint(P.timber, 0.14), { taper: 0.75, ry: f.rnd() }));
      if (i === posts) continue;
      for (const y of [0.13, 0.25]) {
        // Slanorna delas på mitten så att de kan böjas efter marken.
        for (const q of [0, 0.5]) {
          const at = (u: number): V3 => (side ? [-half + 0.02, y, -half + (w * (i + u)) / posts] : [-half + (w * (i + u)) / posts, y, -half + 0.02]);
          f.beam(at(q - 0.02), at(q + 0.52), 0.035, 0.028, f.tint(P.plank, 0.14), [0, 1, 0]);
        }
      }
    }
  }
  // Vimpel i lagfärg på hörnstolpen, och en korg med skördad säd vid gärdsgården.
  f.anchored(-half, -half, () => flag(f, -half, 0.1, -half, t, { pole: 0.62, w: 0.3, h: 0.17, pennant: true }));
  const [bx, bz] = [rowX(0) + 0.04, -len / 2 + 0.1];
  f.anchored(bx, bz, () => f.at(bx, top, bz, 0.3, () => {
    f.lathe([[0.075, 0], [0.105, 0.11], [0.112, 0.12]], 9, (_, k) => mul(P.rope, k % 2 ? 0.85 : 1), { cap: P.dark });
    for (let k = 0; k < 9; k++) f.at((f.rnd() - 0.5) * 0.1, 0.09, (f.rnd() - 0.5) * 0.1, k, () => f.lathe([[0.01, 0], [0.03, 0.05], [0.02, 0.11], [0, 0.15]], 4, f.tint(wheat, 0.12)));
  }));
  return { soil: s.build(), crops: c.build(), fence: f.build() };
}

/** Markens höjd som den ritas: två trianglar per ruta (inte bilinjärt), så att åkern ligger exakt på den. */
function groundHeight(map: World['map'], x: number, z: number): number {
  const n = map.size + 1;
  const cx = Math.min(map.size - 1e-6, Math.max(0, x));
  const cz = Math.min(map.size - 1e-6, Math.max(0, z));
  const x0 = Math.floor(cx);
  const z0 = Math.floor(cz);
  const fx = cx - x0;
  const fz = cz - z0;
  const h00 = map.heights[z0 * n + x0];
  const h10 = map.heights[z0 * n + x0 + 1];
  const h01 = map.heights[(z0 + 1) * n + x0];
  const h11 = map.heights[(z0 + 1) * n + x0 + 1];
  if (fx + fz <= 1) return h00 + (h10 - h00) * fx + (h01 - h00) * fz;
  return h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz);
}
