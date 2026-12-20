// Bygger Three.js-objekt från simuleringens kartdata. Läser bara från GameMap,
// skriver aldrig tillbaka: rendering och simulering hålls isär.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GameMap, MapObject } from '../sim/testMap';
import { heightAt } from '../sim/testMap';
import { hash2 } from '../sim/rng';
import { NODE_TYPES, ageIndex, type Age, type NodeKind } from '../sim/defs';
import { PALETTE, TEAM_COLORS } from './palette';

export interface WorldView {
  root: THREE.Group;
  grid: THREE.LineSegments;
  /** Uppdaterar fyndigheterna (krymper, försvinner, stubbar) efter hur mycket som finns kvar. */
  updateNodes(amounts: Float32Array, felled?: Uint8Array): void;
  /** Stadshusen byter utseende när ägaren avancerar (som i AoE2). */
  updateAges(ages: readonly Age[]): void;
  dispose(): void;
}

/** En del av en fyndighets modell, ritad som en instans i en InstancedMesh. */
interface NodePart {
  mesh: THREE.InstancedMesh;
  index: number;
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  scale: number;
  /**
   * body = krymper med mängden, detail = försvinner först (bär, guldklimpar), stump = syns när trädet är fällt
   * eller slut, fallen = det fällda trädet som ligger på marken (krymper med träet som är kvar).
   */
  role: 'body' | 'detail' | 'stump' | 'fallen';
}

const lambert = (color: number) => new THREE.MeshLambertMaterial({ color, flatShading: true });

export function buildWorld(map: GameMap): WorldView {
  const root = new THREE.Group();
  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x);

  // --- Mark ---
  const ground = new THREE.Mesh(track(buildGroundGeometry(map)), track(new THREE.MeshLambertMaterial({ vertexColors: true })));
  ground.receiveShadow = true;
  root.add(ground);

  // --- Rutnät (av som standard) ---
  const grid = new THREE.LineSegments(
    track(buildGridGeometry(map)),
    track(new THREE.LineBasicMaterial({ color: PALETTE.grid, transparent: true, opacity: 0.35 })),
  );
  root.add(grid);

  // --- Objekt, grupperade per sort och ritade med instancing ---
  const byKind = new Map<string, MapObject[]>();
  for (const o of map.objects) {
    const list = byKind.get(o.kind) ?? [];
    list.push(o);
    byKind.set(o.kind, list);
  }

  // Objektets index i map.objects (= fyndighetens id i simuleringen) och dess delar.
  const indexOf = new Map<MapObject, number>();
  map.objects.forEach((o, i) => indexOf.set(o, i));
  const parts = new Map<number, NodePart[]>();
  const m = new THREE.Matrix4();
  const tmpScale = new THREE.Vector3();

  const addInstanced = (
    geo: THREE.BufferGeometry, mat: THREE.Material, list: MapObject[], yOffset = 0, jitter = 0.18,
    role: NodePart['role'] = 'body',
  ) => {
    const mesh = new THREE.InstancedMesh(track(geo), track(mat), list.length);
    const up = new THREE.Vector3(0, 1, 0);
    list.forEach((o, i) => {
      const jx = (hash2(o.tx, o.tz, 11) - 0.5) * jitter * 2;
      const jz = (hash2(o.tx, o.tz, 23) - 0.5) * jitter * 2;
      const x = o.tx + 0.5 + jx;
      const z = o.tz + 0.5 + jz;
      const q = new THREE.Quaternion().setFromAxisAngle(up, o.rot);
      const pos = new THREE.Vector3(x, heightAt(map, x, z) + yOffset * o.scale, z);
      const sc = role === 'stump' || role === 'fallen' ? 0 : o.scale;
      m.compose(pos, q, tmpScale.setScalar(sc));
      mesh.setMatrixAt(i, m);
      const id = indexOf.get(o)!;
      const list2 = parts.get(id) ?? [];
      list2.push({ mesh, index: i, pos, quat: q, scale: o.scale, role });
      parts.set(id, list2);
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
  };

  const trees = byKind.get('tree') ?? [];
  if (trees.length) {
    const canopy = mergeGeometries([
      new THREE.ConeGeometry(0.62, 1.0, 6).translate(0, 0.85, 0),
      new THREE.ConeGeometry(0.48, 0.85, 6).translate(0, 1.4, 0),
    ]);
    // Två nyanser av löv, så skogen inte blir en platt matta.
    const light = trees.filter((o) => hash2(o.tx, o.tz, 5) > 0.45);
    const dark = trees.filter((o) => hash2(o.tx, o.tz, 5) <= 0.45);
    if (light.length) addInstanced(canopy.clone(), lambert(PALETTE.treeLeaf), light);
    if (dark.length) addInstanced(canopy, lambert(PALETTE.treeLeafDark), dark);
    addInstanced(new THREE.CylinderGeometry(0.1, 0.14, 0.45, 5).translate(0, 0.22, 0), lambert(PALETTE.treeTrunk), trees);
    // Stubbe som syns när trädet är fällt eller slut.
    addInstanced(new THREE.CylinderGeometry(0.12, 0.15, 0.14, 6).translate(0, 0.07, 0), lambert(PALETTE.treeTrunk), trees, 0, 0.18, 'stump');
    // Fällt träd: stammen ligger på marken med kronan i ena änden (åt trädets slumpade håll).
    addInstanced(new THREE.CylinderGeometry(0.1, 0.13, 0.75, 6).rotateZ(Math.PI / 2).translate(0.42, 0.12, 0), lambert(PALETTE.treeTrunk), trees, 0, 0.18, 'fallen');
    const fallenCrown = mergeGeometries([
      new THREE.ConeGeometry(0.42, 0.7, 6).rotateZ(-Math.PI / 2).translate(1.05, 0.3, 0),
      new THREE.ConeGeometry(0.32, 0.55, 6).rotateZ(-Math.PI / 2).translate(1.45, 0.26, 0),
    ]).scale(0.85, 0.7, 0.85);
    if (light.length) addInstanced(fallenCrown.clone(), lambert(PALETTE.treeLeaf), light, 0, 0.18, 'fallen');
    if (dark.length) addInstanced(fallenCrown, lambert(PALETTE.treeLeafDark), dark, 0, 0.18, 'fallen');
  }

  const gold = byKind.get('gold') ?? [];
  if (gold.length) {
    addInstanced(new THREE.DodecahedronGeometry(0.42, 0).scale(1, 0.7, 1).translate(0, 0.2, 0), lambert(PALETTE.rock), gold, 0, 0.1);
    addInstanced(new THREE.OctahedronGeometry(0.22, 0).translate(0.1, 0.45, 0.05), lambert(PALETTE.gold), gold, 0, 0.1, 'detail');
  }

  const stone = byKind.get('stone') ?? [];
  if (stone.length) {
    addInstanced(new THREE.DodecahedronGeometry(0.45, 0).scale(1, 0.75, 1).translate(0, 0.22, 0), lambert(PALETTE.stone), stone, 0, 0.1);
  }

  const berries = byKind.get('berries') ?? [];
  if (berries.length) {
    addInstanced(new THREE.IcosahedronGeometry(0.42, 0).scale(1, 0.75, 1).translate(0, 0.3, 0), lambert(PALETTE.bush), berries, 0, 0.1);
    const dots = mergeGeometries([
      new THREE.IcosahedronGeometry(0.1, 0).translate(0.22, 0.5, 0.12),
      new THREE.IcosahedronGeometry(0.1, 0).translate(-0.18, 0.45, 0.2),
      new THREE.IcosahedronGeometry(0.1, 0).translate(0.02, 0.62, -0.18),
    ]);
    addInstanced(dots, lambert(PALETTE.berry), berries, 0, 0.1, 'detail');
  }

  const tcs: { tc: MapObject; g: THREE.Group; age: Age }[] = [];
  let objectCount = map.objects.length;
  const placeTc = (tc: MapObject, age: Age): THREE.Group => {
    const g = buildTownCenter(tc.owner, age, track);
    const cx = tc.tx + tc.size / 2;
    const cz = tc.tz + tc.size / 2;
    g.position.set(cx, heightAt(map, cx, cz), cz);
    g.rotation.y = tc.owner === 1 ? Math.PI : 0;
    root.add(g);
    return g;
  };
  for (const tc of byKind.get('townCenter') ?? []) tcs.push({ tc, g: placeTc(tc, 'dark'), age: 'dark' });
  const updateAges = (ages: readonly Age[]) => {
    // Nya stadshus (färdigbyggda under matchen) läggs till på kartan.
    for (const o of map.objects.slice(objectCount)) {
      if (o.kind === 'townCenter') tcs.push({ tc: o, g: placeTc(o, ages[o.owner] ?? 'dark'), age: ages[o.owner] ?? 'dark' });
    }
    objectCount = map.objects.length;
    for (const t of tcs) {
      const age = ages[t.tc.owner] ?? 'dark';
      if (age === t.age) continue;
      root.remove(t.g);
      t.g = placeTc(t.tc, age);
      t.age = age;
    }
  };

  // --- Fyndigheter som minskar ---
  const kindOf = map.objects.map((o) => o.kind);
  const last = new Float32Array(map.objects.length).fill(-1);
  const lastFelled = new Uint8Array(map.objects.length);
  const updateNodes = (amounts: Float32Array, felled?: Uint8Array) => {
    const dirty = new Set<THREE.InstancedMesh>();
    for (const [id, ps] of parts) {
      const a = amounts[id];
      const f = felled?.[id] ?? 0;
      if (a === last[id] && f === lastFelled[id]) continue;
      last[id] = a;
      lastFelled[id] = f;
      const full = NODE_TYPES[kindOf[id] as NodeKind].amount;
      const frac = Math.max(0, Math.min(1, a / full));
      const gone = a <= 0;
      for (const p of ps) {
        let k: number;
        if (p.role === 'stump') k = gone || f ? 1 : 0;
        else if (p.role === 'fallen') k = f && !gone ? 0.55 + 0.45 * frac : 0;
        else if (gone || f) k = 0;
        // Träd står kvar i full storlek tills de fällts; berg och buskar krymper.
        else if (p.role === 'detail') k = 0.35 + 0.65 * frac;
        else k = kindOf[id] === 'tree' ? 1 : 0.6 + 0.4 * frac;
        m.compose(p.pos, p.quat, tmpScale.setScalar(p.scale * k));
        p.mesh.setMatrixAt(p.index, m);
        dirty.add(p.mesh);
      }
    }
    for (const mesh of dirty) mesh.instanceMatrix.needsUpdate = true;
  };

  return {
    root,
    grid,
    updateNodes,
    updateAges,
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}

function buildGroundGeometry(map: GameMap): THREE.BufferGeometry {
  // En ruta = två trianglar med egen färg (platt skuggning, varje ruta får sin ton).
  const { size } = map;
  const n = size + 1;
  const pos = new Float32Array(size * size * 6 * 3);
  const col = new Float32Array(size * size * 6 * 3);
  const low = new THREE.Color(PALETTE.groundLow);
  const high = new THREE.Color(PALETTE.groundHigh);
  const dirt = new THREE.Color(PALETTE.dirt);
  const c = new THREE.Color();
  let p = 0;
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const h00 = map.heights[z * n + x];
      const h10 = map.heights[z * n + x + 1];
      const h01 = map.heights[(z + 1) * n + x];
      const h11 = map.heights[(z + 1) * n + x + 1];
      const avg = (h00 + h10 + h01 + h11) / 4;
      c.copy(low).lerp(high, Math.min(1, avg / 1.6));
      const dBase = Math.min(...map.playerStarts.map((s) => Math.hypot(x + 0.5 - s.tx, z + 0.5 - s.tz)));
      if (dBase < 6) c.lerp(dirt, (1 - dBase / 6) * 0.65);
      const v = (hash2(x, z, 99) - 0.5) * 0.05;
      c.offsetHSL(0, 0, v);
      // Tri 1: (x,z) (x,z+1) (x+1,z)   Tri 2: (x+1,z) (x,z+1) (x+1,z+1)
      const verts = [
        [x, h00, z], [x, h01, z + 1], [x + 1, h10, z],
        [x + 1, h10, z], [x, h01, z + 1], [x + 1, h11, z + 1],
      ];
      for (const [vx, vy, vz] of verts) {
        pos[p] = vx; pos[p + 1] = vy; pos[p + 2] = vz;
        col[p] = c.r; col[p + 1] = c.g; col[p + 2] = c.b;
        p += 3;
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildGridGeometry(map: GameMap): THREE.BufferGeometry {
  const { size } = map;
  const n = size + 1;
  const pts: number[] = [];
  const lift = 0.03;
  for (let z = 0; z <= size; z++) {
    for (let x = 0; x < size; x++) {
      pts.push(x, map.heights[z * n + x] + lift, z, x + 1, map.heights[z * n + x + 1] + lift, z);
    }
  }
  for (let x = 0; x <= size; x++) {
    for (let z = 0; z < size; z++) {
      pts.push(x, map.heights[z * n + x] + lift, z, x, map.heights[(z + 1) * n + x] + lift, z + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return geo;
}

const tcTop = new Map<Age, number>();

/** Stadshusmodellens höjd över marken (för att träffa den på skärmen). */
export function townCenterModelTop(age: Age): number {
  let top = tcTop.get(age);
  if (top === undefined) {
    top = new THREE.Box3().setFromObject(buildTownCenter(0, age, (x) => x)).max.y;
    tcTop.set(age, top);
  }
  return top;
}

/**
 * Stadshuset i epokens stil: mörka tiden trä, feodaltiden kalkat korsvirke med stenfot och knutar,
 * borgtiden sten med krenelering och fyra hörntorn med spiror i lagfärg.
 */
export function buildTownCenter(owner: number, age: Age, track: <T extends { dispose(): void }>(x: T) => T): THREE.Group {
  const g = new THREE.Group();
  const team = TEAM_COLORS[owner] ?? 0xffffff;
  const add = (geo: THREE.BufferGeometry, color: number, y: number) => {
    const mesh = new THREE.Mesh(track(geo), track(lambert(color)));
    mesh.position.y = y;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
    return mesh;
  };
  const a = ageIndex(age);
  const stone = 0xd6cdbb;
  const stoneDark = 0x8e8576;
  add(new THREE.BoxGeometry(3.7, a >= 1 ? 0.55 : 0.4, 3.7), a >= 2 ? PALETTE.stone : PALETTE.stoneLight, a >= 1 ? 0.27 : 0.2); // stenfot
  const wall = a >= 2 ? stone : a === 1 ? 0xefe4c9 : PALETTE.wood;
  add(new THREE.BoxGeometry(2.9, 1.3, 2.9), wall, 1.05); // vägg
  if (a === 1) {
    // Korsvirke: mörka knutar i hörnen och en bjälke mitt på väggen.
    for (const [x, z] of [[-1.45, -1.45], [1.45, -1.45], [-1.45, 1.45], [1.45, 1.45]]) {
      add(new THREE.BoxGeometry(0.16, 1.3, 0.16), PALETTE.woodDark, 1.05).position.set(x, 1.05, z);
    }
    add(new THREE.BoxGeometry(2.96, 0.1, 2.96), PALETTE.woodDark, 1.1);
  }
  add(new THREE.BoxGeometry(3.05, 0.18, 3.05), a >= 2 ? stoneDark : PALETTE.woodDark, 1.75); // takfot
  if (a >= 2) {
    // Krenelering runt takfoten och fyra hörntorn med spiror.
    for (let i = 0; i < 8; i++) {
      const t = -1.35 + (i * 2.7) / 7;
      for (const [x, z] of [[t, -1.45], [t, 1.45], [-1.45, t], [1.45, t]]) add(new THREE.BoxGeometry(0.2, 0.2, 0.2), stone, 1.94).position.set(x, 1.94, z);
    }
    for (const [x, z] of [[-1.55, -1.55], [1.55, -1.55], [-1.55, 1.55], [1.55, 1.55]]) {
      add(new THREE.CylinderGeometry(0.34, 0.38, 2.3, 8), stone, 1.55).position.set(x, 1.55, z);
      add(new THREE.ConeGeometry(0.44, 0.7, 8), team, 3.05).position.set(x, 3.05, z);
    }
  }
  const roof = add(new THREE.ConeGeometry(2.25, 1.5, 4), team, 2.55); // tak i lagfärg
  roof.rotation.y = Math.PI / 4;
  const poleH = a >= 2 ? 1.8 : 1.3;
  add(new THREE.CylinderGeometry(0.05, 0.05, poleH, 5), PALETTE.woodDark, 3.25 + poleH / 2); // flaggstång
  const flag = add(new THREE.BoxGeometry(a >= 2 ? 0.85 : 0.6, a >= 2 ? 0.5 : 0.38, 0.04), team, 3.25 + poleH - 0.25);
  flag.position.x = a >= 2 ? 0.42 : 0.3;
  return g;
}
