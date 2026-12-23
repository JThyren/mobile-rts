// Bygger ett sammanhängande nät med skelett: rör, lemmar och lådor med färg och benvikter per hörn.
// Alla enheter (människor, ryttare, djur, belägringsvapen) byggs med det här, i meter och med +z framåt.

import * as THREE from 'three';

export type V3 = [number, number, number];
export type Weights = [string, number][];
export type ColorFn = (x: number, y: number, z: number) => THREE.Color;
export type WeightFn = (x: number, y: number, z: number) => Weights;
type WeightAmount = (x: number, y: number, z: number) => number;

export const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const mix = (a: THREE.Color, b: THREE.Color, t: number): THREE.Color => a.clone().lerp(b, Math.max(0, Math.min(1, t)));

/** Kedja av ben längs en riktning: vikterna går mjukt från det ena benet till nästa vid varje gräns. */
export const chain = (bones: string[], cuts: [number, number][], v: number): Weights => {
  const out: Weights = [];
  let rest = 1;
  for (let i = 0; i < bones.length; i++) {
    const next = i < cuts.length ? smooth(cuts[i][0], cuts[i][1], v) : 0;
    out.push([bones[i], rest * (1 - next)]);
    rest *= next;
  }
  return out.filter((w) => w[1] > 0.001);
};

export class Mesher {
  /** Läggs till på alla hörn: delar (vapen, verktyg) kan ritas runt sitt eget origo. */
  origin: V3 = [0, 0, 0];
  private pos: number[] = [];
  private col: number[] = [];
  private si: number[] = [];
  private sw: number[] = [];
  private idx: number[] = [];
  /** Hörn vars normal ska dras mot en given riktning (så att bog och lår smälter ihop med bålen). */
  private soft: [number, V3, number][] = [];

  constructor(private bones: Record<string, number>) {}

  soften(from: number, dir: (x: number, y: number, z: number) => V3, amount: WeightAmount): void {
    for (let i = from; i < this.count; i++) {
      const [x, y, z] = [this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]];
      const a = amount(x, y, z);
      if (a > 0) this.soft.push([i, dir(x, y, z), a]);
    }
  }

  /** Flyttar och vrider allt som ritats sedan hörnet `from`. */
  place(from: number, matrix: THREE.Matrix4): void {
    const v = new THREE.Vector3();
    for (let i = from; i < this.count; i++) {
      v.set(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]).applyMatrix4(matrix);
      this.pos[i * 3] = v.x;
      this.pos[i * 3 + 1] = v.y;
      this.pos[i * 3 + 2] = v.z;
    }
  }

  get count(): number {
    return this.pos.length / 3;
  }

  vert(p: V3, color: THREE.Color, w: Weights): number {
    this.pos.push(p[0] + this.origin[0], p[1] + this.origin[1], p[2] + this.origin[2]);
    this.col.push(color.r, color.g, color.b);
    const top = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = top.reduce((s, x) => s + x[1], 0) || 1;
    for (let i = 0; i < 4; i++) {
      this.si.push(top[i] ? this.bones[top[i][0]] : 0);
      this.sw.push(top[i] ? top[i][1] / sum : 0);
    }
    return this.pos.length / 3 - 1;
  }

  /** Stänger ett rör av ringar (alla med lika många hörn). Vänder trianglarna så att de pekar utåt. */
  private skin(rings: number[][]): void {
    const tris: number[] = [];
    const n = rings[0].length;
    for (let r = 0; r + 1 < rings.length; r++) {
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const [a, b, c, d] = [rings[r][i], rings[r][j], rings[r + 1][i], rings[r + 1][j]];
        tris.push(a, b, c, b, d, c);
      }
    }
    for (const [ring, flip] of [[rings[0], true], [rings[rings.length - 1], false]] as const) {
      for (let i = 1; i + 1 < n; i++) tris.push(ring[0], flip ? ring[i + 1] : ring[i], flip ? ring[i] : ring[i + 1]);
    }
    // Volymens tecken avgör åt vilket håll trianglarna pekar.
    let vol = 0;
    const p = (i: number): THREE.Vector3 => new THREE.Vector3(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]);
    const o = p(rings[0][0]);
    for (let i = 0; i < tris.length; i += 3) {
      const [a, b, c] = [p(tris[i]).sub(o), p(tris[i + 1]).sub(o), p(tris[i + 2]).sub(o)];
      vol += a.dot(b.cross(c));
    }
    if (vol < 0) for (let i = 0; i < tris.length; i += 3) [tris[i + 1], tris[i + 2]] = [tris[i + 2], tris[i + 1]];
    this.idx.push(...tris);
  }

  /** Rör av ellipser: varje ring har mitt, halvaxel u (vinkel 0) och v (vinkel 90°). wide > 0 = bredast på −u-sidan. */
  tube(rings: { c: V3; u: V3; v: V3; wide?: number; grow?: (angle: number) => number }[], seg: number, color: ColorFn, weight: WeightFn): void {
    this.skin(rings.map(({ c, u, v, wide = 0, grow }) => {
      const ring: number[] = [];
      for (let i = 0; i < seg; i++) {
        const t = (i / seg) * Math.PI * 2;
        const k = grow ? grow(t > Math.PI ? Math.PI * 2 - t : t) : 1;
        const cu = Math.cos(t) * k;
        const cv = Math.sin(t) * (1 - wide * Math.cos(t)) * k;
        const p: V3 = [c[0] + u[0] * cu + v[0] * cv, c[1] + u[1] * cu + v[1] * cv, c[2] + u[2] * cu + v[2] * cv];
        ring.push(this.vert(p, color(...p), weight(...p)));
      }
      return ring;
    }));
  }

  /** Rund lem genom punkterna [x, y, z, radie], ev. tillplattad (flat = djup i sidled/framåt). */
  limb(pts: [number, number, number, number][], seg: number, color: THREE.Color | ColorFn, weight: string | WeightFn, flat = 1): void {
    const col: ColorFn = color instanceof THREE.Color ? () => color : color;
    const w: WeightFn = typeof weight === 'string' ? () => [[weight, 1]] : weight;
    const P = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    this.tube(pts.map((p, i) => {
      const dir = P[Math.min(P.length - 1, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize();
      const ref = Math.abs(dir.x) > 0.8 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
      const u = ref.sub(dir.clone().multiplyScalar(ref.dot(dir))).normalize();
      const v = dir.clone().cross(u);
      return { c: [p[0], p[1], p[2]], u: u.multiplyScalar(p[3] * flat).toArray() as V3, v: v.multiplyScalar(p[3]).toArray() as V3 };
    }), seg, col, w);
  }

  /** Rör av färdiga tvärsnitt (alla med lika många punkter). */
  loft(rings: V3[][], color: ColorFn, weight: WeightFn): void {
    this.skin(rings.map((r) => r.map((p) => this.vert(p, color(...p), weight(...p)))));
  }

  /** Låda med raka kanter (platta sidor), ev. vriden. Mitten i c, mått s (bredd, höjd, djup). */
  box(c: V3, s: V3, color: THREE.Color, weight: string | WeightFn, rot: V3 = [0, 0, 0]): void {
    const w: WeightFn = typeof weight === 'string' ? () => [[weight, 1]] : weight;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot));
    const g = new THREE.BoxGeometry(...s);
    const pos = g.getAttribute('position');
    const at: number[] = [];
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyQuaternion(q);
      const p: V3 = [v.x + c[0], v.y + c[1], v.z + c[2]];
      at.push(this.vert(p, color, w(...p)));
    }
    for (const i of g.index!.array) this.idx.push(at[i]);
    g.dispose();
  }

  /** Ellipsoid (huvud, knogar, stenar). */
  ball(c: V3, r: V3, seg: number, color: THREE.Color | ColorFn, weight: string | WeightFn): void {
    const col: ColorFn = color instanceof THREE.Color ? () => color : color;
    const w: WeightFn = typeof weight === 'string' ? () => [[weight, 1]] : weight;
    const n = Math.max(3, Math.round(seg * 0.6));
    this.tube(Array.from({ length: n + 1 }, (_, i) => {
      const a = lerp(0.12, Math.PI - 0.12, i / n);
      return { c: [c[0], c[1] - Math.cos(a) * r[1], c[2]] as V3, u: [0, 0, Math.sin(a) * r[2]] as V3, v: [Math.sin(a) * r[0], 0, 0] as V3 };
    }), seg, col, w);
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    const nrm = g.getAttribute('normal');
    const n = new THREE.Vector3();
    for (const [i, d, a] of this.soft) {
      n.fromBufferAttribute(nrm, i).lerp(new THREE.Vector3(...d).normalize(), a).normalize();
      nrm.setXYZ(i, n.x, n.y, n.z);
    }
    return g;
  }
}
