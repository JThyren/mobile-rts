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
      const dBase = map.bare ? Infinity : Math.min(...map.playerStarts.map((s) => Math.hypot(x + 0.5 - s.tx, z + 0.5 - s.tz)));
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
 * Stadshuset i AoE2-anda (egen modell, inget kopierat): en kärnbyggnad mitt på en låg plattform, omgiven av
 * en öppen veranda där ett lägre tak vilar på stolpar runt om, fanor i lagfärg under takfoten och ett
 * huvudtak i lagfärg. Det växer med epoken:
 * - mörka tiden: timrad kärna, stolpar av rundvirke, halmtak runt om;
 * - feodaltiden: stenfot, kalkat korsvirke med en utkragad övervåning, spåntak;
 * - borgtiden: sten, pelare med valvband, tegeltak och ett centralt torn med krenelering;
 * - imperietiden: högre torn med spira och guldknopp, fyra hörntorn på kärnan.
 *
 * Geometrin slås ihop per färg (få ritanrop). Väggar och tak märks som i byggnaderna i unitsView,
 * så att ett stadshus under bygge får byggnadsställningar och taket kommer sist.
 */
export function buildTownCenter(owner: number, age: Age, track: <T extends { dispose(): void }>(x: T) => T): THREE.Group {
  const g = new THREE.Group();
  const team = TEAM_COLORS[owner] ?? 0xffffff;
  const a = ageIndex(age);
  type Tag = 'wall' | 'roof' | '';
  const parts = new Map<string, { color: number; tag: Tag; geos: THREE.BufferGeometry[] }>();
  const put = (geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, tag: Tag = 'wall', ry = 0) => {
    if (ry) geo.rotateY(ry);
    geo.translate(x, y, z);
    const key = `${color}:${tag}`;
    let p = parts.get(key);
    if (!p) parts.set(key, (p = { color, tag, geos: [] }));
    p.geos.push(geo.index ? geo.toNonIndexed() : geo);
    if (geo.index) geo.dispose();
  };
  /** Låda med underkanten på y. */
  const box = (w: number, h: number, d: number, color: number, x: number, y: number, z: number, tag: Tag = 'wall', ry = 0) =>
    put(new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z, tag, ry);
  const cyl = (rt: number, rb: number, h: number, seg: number, color: number, x: number, y: number, z: number, tag: Tag = 'wall') =>
    put(new THREE.CylinderGeometry(rt, rb, h, seg), color, x, y + h / 2, z, tag);
  /** Valmat tak (fyrsidigt) från halvbredden lo vid y till halvbredden hi högre upp (hi = 0 ger en pyramid). */
  const hip = (lo: number, hi: number, h: number, color: number, y: number, x = 0, z = 0) =>
    put(new THREE.CylinderGeometry(hi * Math.SQRT2, lo * Math.SQRT2, h, 4, 1), color, x, y + h / 2, z, 'roof', Math.PI / 4);
  /** Tinnar längs kanten på en kvadrat med halvbredden r. */
  const crenels = (r: number, y: number, n: number, color: number, s = 0.18) => {
    for (let i = 0; i < n; i++) {
      const t = -r + s / 2 + (i * (2 * r - s)) / (n - 1);
      for (const [x, z] of [[t, -r], [t, r], [-r, t], [r, t]]) box(s, s, s, color, x, y, z);
    }
  };
  /** Fyra sidor runt mitten: anropar f med (x, z, vridning) för en punkt t längs sidan på avståndet r. */
  const sides = (r: number, f: (x: number, z: number, ry: number) => void) => {
    f(0, r, 0);
    f(0, -r, Math.PI);
    f(r, 0, Math.PI / 2);
    f(-r, 0, -Math.PI / 2);
  };

  // Epokens material.
  const stone = 0xd6cdbb;
  const stoneDark = 0x8e8576;
  const stoneImp = 0xe6dcc6;
  const plaster = 0xf0e4c8;
  const door = 0x6e4a2c;
  const opening = 0x3b2a1c;
  const skirtColor = [0xd3b062, 0x8b5e3c, 0xb5583b, 0x9c4632][a]; // halm, spån, tegel, mörkt tegel
  const wallColor = [PALETTE.wood, plaster, stone, stoneImp][a];
  // Samma stomme och höjd i alla epoker (ägarens önskan): bara material och form på detaljerna byts.
  const floor = 0.28;
  const postH = 1.05;
  const eave = floor + postH;
  const P = 1.72; // verandans stolpar
  const core = 1.1; // kärnans halvbredd
  const skirtH = 0.55;
  const skirtTop = eave + skirtH;

  // --- Plattform: stenfot ned i marken (för sluttningar) och golv ---
  box(3.9, 0.9 + floor - 0.06, 3.9, a >= 2 ? PALETTE.stone : PALETTE.stoneLight, 0, -0.9, 0);
  box(3.76, 0.06, 3.76, a >= 2 ? stoneDark : PALETTE.woodDark, 0, floor - 0.06, 0);
  if (a >= 1) box(1.3, floor * 0.5, 0.35, a >= 2 ? PALETTE.stone : PALETTE.stoneLight, 0, 0, 2.05); // trappsteg

  // --- Veranda: stolpar runt om och en bjälke under takfoten ---
  const postAt = [-P, -P / 3, P / 3, P];
  for (const x of postAt) {
    for (const z of [-P, P]) {
      for (const [px, pz] of [[x, z], [z, x]]) {
        if (Math.abs(px) < P && Math.abs(pz) < P) continue;
        if (a === 0) cyl(0.075, 0.085, postH, 6, PALETTE.treeTrunk, px, floor, pz);
        else if (a === 1) box(0.15, postH, 0.15, PALETTE.woodDark, px, floor, pz);
        else {
          // Stenpelare med kapitäl.
          box(0.26, postH, 0.26, a === 3 ? stoneImp : stone, px, floor, pz);
          box(0.34, 0.1, 0.34, stoneDark, px, floor, pz);
          box(0.34, 0.1, 0.34, stoneDark, px, eave - 0.32, pz);
        }
      }
    }
  }
  // Bjälkar (trä) eller valvband (sten) mellan stolparna.
  const beamH = a >= 2 ? 0.24 : 0.12;
  const beamColor = a >= 2 ? (a === 3 ? stoneImp : stone) : PALETTE.woodDark;
  sides(P, (x, z, ry) => box(2 * P + 0.15, beamH, 0.16, beamColor, x, eave - beamH, z, 'wall', ry));
  if (a >= 2) {
    // Valv: en stenbåge i varje fack mellan pelarna, upp mot valvbandet.
    const r = P / 3 - 0.13;
    sides(P, (x, z, ry) => {
      const c = Math.cos(ry);
      const sn = Math.sin(ry);
      for (const t of [-2 * P / 3, 0, 2 * P / 3]) {
        put(new THREE.TorusGeometry(r, 0.07, 4, 8, Math.PI), beamColor, x + t * c, eave - beamH - r, z - t * sn, 'wall', ry);
      }
    });
  }

  // --- Lägre tak runt om (verandans tak) ---
  hip(2.02, core + 0.02, skirtH, skirtColor, eave);
  if (a === 0) {
    // Halmen har en tjock kant.
    box(4.08, 0.1, 4.08, 0xbf9a50, 0, eave - 0.05, 0, 'roof');
  }

  // --- Fanor i lagfärg under takfoten, mitt på varje sida ---
  const bannerH = [0.5, 0.55, 0.65, 0.75][a];
  sides(P + 0.1, (x, z, ry) => {
    box(0.42, bannerH, 0.04, team, x, eave - beamH - bannerH, z, 'roof', ry);
    if (a >= 2) box(0.46, 0.06, 0.05, PALETTE.gold, x, eave - beamH - bannerH, z, 'roof', ry);
  });

  // --- Kärnan ---
  const coreTop = [2.5, 1.95, 2.1, 2.1][a]; // taken är olika höga: med dem blir alla lika höga
  box(2 * core, coreTop - floor, 2 * core, wallColor, 0, floor, 0);
  // Port och fönster på framsidan (+z) och på sidorna.
  box(0.62, 0.9, 0.06, a >= 2 ? opening : door, 0, floor, core);
  if (a >= 2) put(new THREE.CylinderGeometry(0.31, 0.31, 0.06, 10, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2), opening, 0, floor + 0.9, core); // rundbåge över porten
  for (const [x, z, ry] of [[core, 0, Math.PI / 2], [-core, 0, -Math.PI / 2], [0, -core, Math.PI]] as const) {
    box(0.34, 0.42, 0.06, opening, x, floor + 0.4, z, 'wall', ry);
  }

  if (a === 0) {
    // Timrad kärna: mörka stockvarv och knutar som sticker ut i hörnen.
    for (let y = skirtTop - 0.05; y < coreTop - 0.1; y += 0.2) box(2 * core + 0.04, 0.05, 2 * core + 0.04, PALETTE.woodDark, 0, y, 0);
    for (const [x, z] of [[-core, -core], [core, -core], [-core, core], [core, core]]) box(0.18, coreTop - skirtTop, 0.18, PALETTE.treeTrunk, x, skirtTop, z);
    hip(core + 0.26, 0, 1.05, team, coreTop);
    // Rökhål / takryttare.
    box(0.36, 0.3, 0.36, PALETTE.woodDark, 0, coreTop + 0.8, 0);
    hip(0.3, 0, 0.3, team, coreTop + 1.1);
  } else if (a === 1) {
    // Korsvirke: knutar på kärnan och en utkragad övervåning med stolpar och snedsträvor.
    for (const [x, z] of [[-core, -core], [core, -core], [-core, core], [core, core]]) box(0.14, coreTop - floor, 0.14, PALETTE.woodDark, x, floor, z);
    const up = 1.25;
    const upTop = coreTop + 0.8;
    box(2 * up + 0.08, 0.12, 2 * up + 0.08, PALETTE.woodDark, 0, coreTop - 0.06, 0);
    box(2 * up, upTop - coreTop, 2 * up, plaster, 0, coreTop, 0);
    box(2 * up + 0.06, 0.1, 2 * up + 0.06, PALETTE.woodDark, 0, upTop - 0.1, 0);
    sides(up + 0.01, (x, z, ry) => {
      const c = Math.cos(ry);
      const s = Math.sin(ry);
      for (const t of [-up, -up / 3, up / 3, up]) box(0.1, upTop - coreTop, 0.04, PALETTE.woodDark, x + t * c, coreTop, z - t * s, 'wall', ry);
      // Snedsträvor i mittfacken.
      const len = Math.hypot((2 * up) / 3, upTop - coreTop);
      const brace = new THREE.BoxGeometry(0.08, len, 0.04).rotateZ(Math.atan2((2 * up) / 3, upTop - coreTop));
      put(brace, PALETTE.woodDark, x, coreTop + (upTop - coreTop) / 2, z, 'wall', ry);
      box(0.3, 0.28, 0.05, opening, x + (2 * up / 3) * c, coreTop + 0.25, z - (2 * up / 3) * s, 'wall', ry);
      box(0.3, 0.28, 0.05, opening, x - (2 * up / 3) * c, coreTop + 0.25, z + (2 * up / 3) * s, 'wall', ry);
    });
    hip(up + 0.16, 0, 1.1, team, upTop);
    box(0.08, 0.25, 0.08, PALETTE.woodDark, 0, upTop + 1.05, 0);
  } else {
    // Sten: krenelering runt kärnan, lågt tak i lagfärg och ett centralt torn.
    const sc = a === 3 ? stoneImp : stone;
    box(2 * core + 0.12, 0.12, 2 * core + 0.12, stoneDark, 0, coreTop - 0.12, 0);
    crenels(core, coreTop, 6, sc);
    hip(core - 0.05, 0.62, 0.38, team, coreTop);
    const tw = 0.55;
    const towerTop = 3.1;
    box(2 * tw, towerTop - coreTop, 2 * tw, sc, 0, coreTop, 0);
    box(2 * tw + 0.14, 0.14, 2 * tw + 0.14, stoneDark, 0, towerTop - 0.14, 0);
    crenels(tw + 0.02, towerTop, 4, sc, 0.17);
    sides(tw + 0.005, (x, z, ry) => box(0.12, 0.42, 0.04, opening, x, towerTop - 0.62, z, 'wall', ry)); // skottgluggar
    if (a === 2) {
      hip(tw + 0.12, 0, 1.0, team, towerTop + 0.05);
    } else {
      // Imperietiden: spira med guldknopp och fyra hörntorn på kärnan.
      hip(tw + 0.12, 0, 1.2, team, towerTop + 0.05);
      put(new THREE.OctahedronGeometry(0.14, 0), PALETTE.gold, 0, towerTop + 1.27, 0, 'roof');
      box(2 * tw + 0.02, 0.07, 2 * tw + 0.02, PALETTE.gold, 0, towerTop - 0.2, 0);
      for (const [x, z] of [[-core, -core], [core, -core], [-core, core], [core, core]]) {
        cyl(0.26, 0.29, coreTop + 0.45 - skirtTop + 0.3, 8, sc, x, skirtTop - 0.3, z);
        cyl(0.31, 0.31, 0.1, 8, stoneDark, x, coreTop + 0.35, z);
        put(new THREE.ConeGeometry(0.33, 0.6, 8), team, x, coreTop + 0.45 + 0.3, z, 'roof');
      }
    }
  }

  // --- Flaggstång högst upp ---
  const top = new THREE.Box3();
  for (const p of parts.values()) for (const geo of p.geos) {
    geo.computeBoundingBox();
    top.union(geo.boundingBox!);
  }
  const poleY = top.max.y - (a === 3 ? 0.25 : 0.12);
  const poleH = [1.2, 1.1, 1.0, 0.75][a];
  cyl(0.045, 0.045, poleH, 5, PALETTE.woodDark, 0, poleY, 0, 'roof');
  const fw = a >= 2 ? 0.8 : 0.6;
  const fh = a >= 2 ? 0.46 : 0.36;
  box(fw, fh, 0.04, team, fw / 2, poleY + poleH - fh - 0.04, 0, 'roof');

  for (const p of parts.values()) {
    const mesh = new THREE.Mesh(track(mergeGeometries(p.geos)), track(lambert(p.color)));
    for (const geo of p.geos) geo.dispose();
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (p.tag === 'wall') {
      mesh.userData.wall = true;
      mesh.userData.finalMat = mesh.material;
    } else if (p.tag === 'roof') mesh.userData.roof = true;
    g.add(mesh);
  }
  return g;
}
