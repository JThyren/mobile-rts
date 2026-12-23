// Muraren: bygger en hel byggnad som ett enda nät med färg per hörn (ett ritanrop per byggnad).
// Allt läggs som bitar (en sten, en planka, en takpanna) med en byggtid 0..1, så att byggnaden
// kan resas bit för bit under bygget genom att bara en del av nätet ritas.

import * as THREE from 'three';
import { Mesher } from '../figures/mesher';

export type V3 = [number, number, number];
/** base = grund (syns direkt), wall = väggar nedifrån och upp, frame = takstolar, roof = tak, prop = redskap sist. */
export type Phase = 'base' | 'wall' | 'frame' | 'roof' | 'prop';

/** När under bygget varje fas börjar och slutar. */
const SPAN: Record<Phase, [number, number]> = { base: [0, 0], wall: [0.04, 0.6], frame: [0.6, 0.7], roof: [0.7, 0.9], prop: [0.88, 0.98] };

interface Piece {
  phase: Phase;
  /** Bitens lägsta höjd, avgör ordningen inom fasen. */
  y: number;
  idx: number[];
}

export interface Built {
  geometry: THREE.BufferGeometry;
  /** Bitarna i byggordning: tiden då biten läggs och var i indexlistan den slutar. */
  times: Float32Array;
  ends: Uint32Array;
  /** Punkten (x, z) som avgör höjden för varje hörn när modellen böjs efter marken. */
  anchors: Float32Array;
}

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);

export class Mason {
  phase: Phase = 'wall';
  /** Skuggning mot marken: 0 = ingen (golv och jord), 1 = full (väggar mörknar nedtill). */
  ground = 1;
  /** Höjden som räknas som mark för skuggningen. */
  floor = 0;
  private pos: number[] = [];
  private nrm: number[] = [];
  private col: number[] = [];
  private wave: number[] = [];
  private waves = false;
  /** Ankare per hörn (x, z) när hela saken ska flyttas lika mycket när modellen böjs efter marken. */
  private anchors: number[] = [];
  private anchor: [number, number] | null = null;
  private pieces: Piece[] = [];
  private open: Piece | null = null;
  private m = new THREE.Matrix4();
  private stack: THREE.Matrix4[] = [];
  private seed: number;

  constructor(seed = 1) {
    this.seed = (seed * 2654435761) >>> 0 || 1;
  }

  /** Slump 0..1, samma varje gång för samma byggnad. */
  rnd(): number {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return ((this.seed >>> 8) & 0xffff) / 0x10000;
  }

  /** Färgen med lite slumpad ljushet (varje sten, planka och panna får sin egen ton). */
  tint(color: THREE.Color, amount = 0.14): THREE.Color {
    const k = 1 + (this.rnd() - 0.5) * 2 * amount;
    const warm = (this.rnd() - 0.5) * amount * 0.35;
    return new THREE.Color(color.r * k * (1 + warm), color.g * k, color.b * k * (1 - warm));
  }

  /** Ritar i ett eget koordinatsystem: flyttat till (x, y, z) och vridet ry runt lodlinjen. */
  at(x: number, y: number, z: number, ry: number, draw: () => void, scale = 1): void {
    this.in(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z).multiply(new THREE.Matrix4().makeScale(scale, scale, scale)), draw);
  }

  in(matrix: THREE.Matrix4, draw: () => void): void {
    this.stack.push(this.m);
    this.m = this.m.clone().multiply(matrix);
    draw();
    this.m = this.stack.pop()!;
  }

  /** Allt som ritas inuti blir en enda bit (dyker upp samtidigt under bygget). */
  piece(draw: () => void): void {
    if (this.open) return draw();
    this.open = { phase: this.phase, y: Infinity, idx: [] };
    draw();
    this.pieces.push(this.open);
    this.open = null;
  }

  /** Allt som ritas inuti följer marken vid (x, z) som en helhet (står rakt även i en sluttning). */
  anchored(x: number, z: number, draw: () => void): void {
    this.anchor = [x, z];
    draw();
    this.anchor = null;
  }

  during(phase: Phase, draw: () => void): void {
    const before = this.phase;
    this.phase = phase;
    draw();
    this.phase = before;
  }

  private vert(p: V3, n: THREE.Vector3, c: THREE.Color, wave?: [V3, number]): number {
    const v = new THREE.Vector3(...p).applyMatrix4(this.m);
    const nn = n.clone().transformDirection(this.m);
    const k = this.ground > 0 && v.y > -0.05 ? 1 - this.ground * 0.32 * (1 - smooth(0, 0.42, v.y - this.floor)) : 1;
    this.pos.push(v.x, v.y, v.z);
    this.anchors.push(this.anchor?.[0] ?? v.x, this.anchor?.[1] ?? v.z);
    this.nrm.push(nn.x, nn.y, nn.z);
    this.col.push(c.r * k, c.g * k, c.b * k);
    if (wave) {
      const d = new THREE.Vector3(...wave[0]).transformDirection(this.m).multiplyScalar(Math.hypot(...wave[0]));
      this.wave.push(d.x, d.y, d.z, wave[1]);
      this.waves = true;
    } else this.wave.push(0, 0, 0, 0);
    if (v.y < this.open!.y) this.open!.y = v.y;
    return this.pos.length / 3 - 1;
  }

  /** Platt månghörning (moturs sett utifrån). En färg eller en per hörn. */
  poly(pts: V3[], color: THREE.Color | THREE.Color[], normals?: THREE.Vector3[]): void {
    this.piece(() => {
      let n = normals?.[0];
      if (!n) {
        const [a, b, c] = pts.map((p) => new THREE.Vector3(...p));
        n = b.sub(a).cross(c.sub(a));
        for (let i = 3; n.lengthSq() < 1e-12 && i < pts.length; i++) n = new THREE.Vector3(...pts[2]).sub(a).cross(new THREE.Vector3(...pts[i]).sub(a));
        if (n.lengthSq() < 1e-14) return;
        n.normalize();
      }
      const at = pts.map((p, i) => this.vert(p, normals?.[i] ?? n!, Array.isArray(color) ? color[i] : color));
      for (let i = 1; i + 1 < at.length; i++) this.open!.idx.push(at[0], at[i], at[i + 1]);
    });
  }

  /** Låda med mitten i (x, z) och underkanten på y. taper = hur stor överdelen är (1 = rak). */
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: THREE.Color, o: { ry?: number; taper?: number; bottom?: boolean; top?: THREE.Color } = {}): void {
    const { ry = 0, taper = 1, bottom = false } = o;
    this.piece(() => this.at(x, y, z, ry, () => {
      const [a, b] = [w / 2, d / 2];
      const [c, e] = [a * taper, b * taper];
      this.poly([[-a, 0, b], [a, 0, b], [c, h, e], [-c, h, e]], color);
      this.poly([[a, 0, -b], [-a, 0, -b], [-c, h, -e], [c, h, -e]], color);
      this.poly([[a, 0, b], [a, 0, -b], [c, h, -e], [c, h, e]], color);
      this.poly([[-a, 0, -b], [-a, 0, b], [-c, h, e], [-c, h, -e]], color);
      this.poly([[-c, h, e], [c, h, e], [c, h, -e], [-c, h, -e]], o.top ?? color);
      if (bottom) this.poly([[-a, 0, -b], [a, 0, -b], [a, 0, b], [-a, 0, b]], color);
    }));
  }

  /** Bjälke från p till q: w tvärs över och d på djupet (up avgör vad som är djup). */
  beam(p: V3, q: V3, w: number, d: number, color: THREE.Color, up: V3 = [0, 0, 1]): void {
    const a = new THREE.Vector3(...p);
    const dir = new THREE.Vector3(...q).sub(a);
    const len = dir.length();
    if (len < 1e-5) return;
    dir.normalize();
    let z = new THREE.Vector3(...up);
    if (Math.abs(z.dot(dir)) > 0.98) z = new THREE.Vector3(1, 0, 0);
    const x = new THREE.Vector3().crossVectors(dir, z).normalize();
    z = new THREE.Vector3().crossVectors(x, dir);
    this.in(new THREE.Matrix4().makeBasis(x, dir, z).setPosition(a), () => this.box(0, 0, 0, w, len, d, color, { bottom: true }));
  }

  /**
   * Svarvad form: profil av [radie, höjd] nedifrån och upp, rundad runt (seg) och platt i höjdled.
   * Lock på ändarna där radien inte är noll.
   */
  lathe(profile: [number, number][], seg: number, color: THREE.Color | ((i: number, k: number) => THREE.Color), o: { flat?: boolean; cap?: THREE.Color; bottom?: boolean } = {}): void {
    this.piece(() => {
      const cAt = (i: number, k: number) => (color instanceof THREE.Color ? color : color(i, k));
      const ring = (r: number, y: number, k: number): V3 => [Math.sin((k / seg) * Math.PI * 2) * r, y, Math.cos((k / seg) * Math.PI * 2) * r];
      for (let i = 0; i + 1 < profile.length; i++) {
        const [r0, y0] = profile[i];
        const [r1, y1] = profile[i + 1];
        const slope = new THREE.Vector2(y1 - y0, r0 - r1).normalize();
        for (let k = 0; k < seg; k++) {
          const nAt = (j: number) => {
            const a = ((o.flat ? k + 0.5 : j) / seg) * Math.PI * 2;
            return new THREE.Vector3(Math.sin(a) * slope.x, slope.y, Math.cos(a) * slope.x);
          };
          const [n0, n1] = [nAt(k), nAt(k + 1)];
          const c = cAt(i, k);
          if (r1 < 1e-4) this.poly([ring(r0, y0, k), ring(r0, y0, k + 1), [0, y1, 0]], c, [n0, n1, n0.clone().add(n1).normalize()]);
          else if (r0 < 1e-4) this.poly([[0, y0, 0], ring(r1, y1, k + 1), ring(r1, y1, k)], c, [n0.clone().add(n1).normalize(), n1, n0]);
          else this.poly([ring(r0, y0, k), ring(r0, y0, k + 1), ring(r1, y1, k + 1), ring(r1, y1, k)], c, [n0, n1, n1, n0]);
        }
      }
      const [rt, yt] = profile[profile.length - 1];
      if (rt > 1e-4) this.poly(Array.from({ length: seg }, (_, k) => ring(rt, yt, k)), o.cap ?? cAt(profile.length - 2, 0));
      const [rb, yb] = profile[0];
      if (o.bottom && rb > 1e-4) this.poly(Array.from({ length: seg }, (_, k) => ring(rb, yb, -k)), o.cap ?? cAt(0, 0));
    });
  }

  /** Rund stång från p till q med radien r (och r2 i andra änden). */
  rod(p: V3, q: V3, r: number, seg: number, color: THREE.Color, o: { r2?: number; cap?: THREE.Color } = {}): void {
    const a = new THREE.Vector3(...p);
    const dir = new THREE.Vector3(...q).sub(a);
    const len = dir.length();
    if (len < 1e-5) return;
    const m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, dir.normalize())).setPosition(a);
    this.in(m, () => this.lathe([[r, 0], [o.r2 ?? r, len]], seg, color, { cap: o.cap, bottom: true }));
  }

  /** Klot eller ellipsoid. */
  ball(x: number, y: number, z: number, r: number | V3, color: THREE.Color, seg = 7, flat = false): void {
    const [rx, ry, rz] = typeof r === 'number' ? [r, r, r] : r;
    const n = Math.max(3, Math.round(seg * 0.55));
    const m = new THREE.Matrix4().makeScale(rx, ry, rz).setPosition(x, y, z);
    this.in(m, () => this.lathe(Array.from({ length: n + 1 }, (_, i) => {
      const a = (i / n) * Math.PI;
      return [Math.sin(a) < 1e-6 ? 0 : Math.sin(a), -Math.cos(a)] as [number, number];
    }), seg, color, { flat }));
  }

  /** Kantig sten: en sned låda med lite oregelbundna hörn. */
  rock(x: number, y: number, z: number, r: number, color: THREE.Color): void {
    this.piece(() => this.at(x, y, z, this.rnd() * 6, () => {
      const j = () => 0.75 + this.rnd() * 0.4;
      const n = 6;
      const low = Array.from({ length: n }, (_, k) => [Math.sin((k / n) * 6.283) * r * j(), 0, Math.cos((k / n) * 6.283) * r * j()] as V3);
      const mid = low.map(([a, , c]) => [a * 1.05 * j(), r * (0.45 + this.rnd() * 0.25), c * 1.05 * j()] as V3);
      const top: V3 = [r * 0.15 * (this.rnd() - 0.5), r * (1.05 + this.rnd() * 0.25), r * 0.15 * (this.rnd() - 0.5)];
      for (let k = 0; k < n; k++) {
        const l = (k + 1) % n;
        const c = this.tint(color, 0.08);
        this.poly([low[k], low[l], mid[l]], c);
        this.poly([low[k], mid[l], mid[k]], c);
        this.poly([mid[k], mid[l], top], this.tint(color, 0.08));
      }
    }));
  }

  /**
   * Tyg i vinden: ett rutnät w × h från övre vänstra hörnet (längs x och nedåt), synligt från båda håll.
   * loose(u, v) = hur mycket tyget rör sig (0 vid stången), shape(u) = höjdens andel längs u (vimplar smalnar av).
   */
  cloth(w: number, h: number, nx: number, ny: number, color: (u: number, v: number) => THREE.Color, loose: (u: number, v: number) => number, shape: (u: number) => number = () => 1): void {
    this.piece(() => {
      for (let i = 0; i < nx; i++) {
        for (let j = 0; j < ny; j++) {
          const cor = [[i, j + 1], [i + 1, j + 1], [i + 1, j], [i, j]].map(([a, b]) => [a / nx, b / ny] as [number, number]);
          const c = color((i + 0.5) / nx, (j + 0.5) / ny);
          for (const side of [1, -1]) {
            const n = new THREE.Vector3(0, 0, side);
            const at = (side > 0 ? cor : [...cor].reverse()).map(([u, v]) => {
              const s = shape(u);
              return this.vert([u * w, -h * (0.5 + (v - 0.5) * s), side * 0.004], n, c, [[0, 0, loose(u, v)], u * 0.9 + v * 0.35]);
            });
            this.open!.idx.push(at[0], at[1], at[2], at[0], at[2], at[3]);
          }
        }
      }
    });
  }

  /** Ritar med enheternas byggsats (vapen, sköldar) och lägger in resultatet här. */
  figure(scale: number, draw: (m: Mesher) => void): void {
    const mesher = new Mesher(new Proxy({}, { get: () => 0 }) as Record<string, number>);
    draw(mesher);
    const g = mesher.build();
    const [p, n, c] = ['position', 'normal', 'color'].map((k) => g.getAttribute(k));
    this.piece(() => this.in(new THREE.Matrix4().makeScale(scale, scale, scale), () => {
      const base = this.pos.length / 3;
      for (let i = 0; i < p.count; i++) {
        this.vert([p.getX(i), p.getY(i), p.getZ(i)], new THREE.Vector3(n.getX(i), n.getY(i), n.getZ(i)), new THREE.Color(c.getX(i), c.getY(i), c.getZ(i)));
      }
      for (const i of g.index!.array) this.open!.idx.push(base + i);
    }));
    g.dispose();
  }

  /** Högsta punkten för en fas (byggnadsställningens höjd). */
  top(phase: Phase): number {
    let y = 0;
    for (const p of this.pieces) if (p.phase === phase) for (const i of p.idx) y = Math.max(y, this.pos[i * 3 + 1]);
    return y;
  }

  build(): Built {
    const range = new Map<Phase, [number, number]>();
    for (const p of this.pieces) {
      const r = range.get(p.phase) ?? [Infinity, -Infinity];
      range.set(p.phase, [Math.min(r[0], p.y), Math.max(r[1], p.y)]);
    }
    const timed = this.pieces.filter((p) => p.idx.length).map((p) => {
      const [lo, hi] = range.get(p.phase)!;
      const [a, b] = SPAN[p.phase];
      return { t: a + (b - a) * (hi > lo ? (p.y - lo) / (hi - lo) : 0), idx: p.idx };
    });
    timed.sort((a, b) => a.t - b.t);
    const n = timed.reduce((s, p) => s + p.idx.length, 0);
    const count = this.pos.length / 3;
    const index = count > 65535 ? new Uint32Array(n) : new Uint16Array(n);
    const times = new Float32Array(timed.length);
    const ends = new Uint32Array(timed.length);
    let k = 0;
    timed.forEach((p, i) => {
      for (const v of p.idx) index[k++] = v;
      times[i] = p.t;
      ends[i] = k;
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    // Normaler och vajning i 8 bitar, färger i 16: hälften så mycket minne som flyttal.
    g.setAttribute('normal', new THREE.BufferAttribute(pack(this.nrm, 3, Int8Array, 127), 4, true));
    g.setAttribute('color', new THREE.BufferAttribute(pack(this.col, 3, Uint16Array, 65535), 4, true));
    if (this.waves) g.setAttribute('wave', new THREE.BufferAttribute(pack(this.wave, 4, Int8Array, 127), 4, true));
    g.setIndex(new THREE.BufferAttribute(index, 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return { geometry: g, times, ends, anchors: new Float32Array(this.anchors) };
  }
}

function pack<T extends Int8Array | Uint16Array>(from: number[], size: number, type: new (n: number) => T, max: number): T {
  const n = from.length / size;
  const out = new type(n * 4);
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) out[i * 4 + k] = k < size ? Math.round(Math.max(max === 127 ? -1 : 0, Math.min(1, from[i * size + k])) * max) : max;
  return out;
}

export function smooth(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Tiden för flaggornas vajning (delas av alla byggnader). */
export const WIND = { value: 0 };

/** Gör att tyget i ett material vajar (hörn med attributet wave). */
export function windy<T extends THREE.Material>(material: T): T {
  material.onBeforeCompile = (s) => {
    s.uniforms.uWind = WIND;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWind;\nattribute vec4 wave;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += wave.xyz * 0.16 * sin(uWind * 4.2 - wave.w * 7.0 + modelMatrix[3].x * 1.7);');
  };
  material.userData.shaderKey = 'windy';
  material.customProgramCacheKey = () => 'windy';
  return material;
}

export { X, Y };
