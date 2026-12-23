// Bygger Three.js-objekt från simuleringens kartdata. Läser bara från GameMap,
// skriver aldrig tillbaka: rendering och simulering hålls isär.

import * as THREE from 'three';
import type { GameMap, MapObject } from '../sim/testMap';
import { heightAt } from '../sim/testMap';
import { hash2 } from '../sim/rng';
import type { Age } from '../sim/defs';
import { createBuilding } from './buildings';
import { NatureView, type NatureState } from './nature';
import { PALETTE } from './palette';

export interface WorldView {
  root: THREE.Group;
  grid: THREE.LineSegments;
  /** Ritar fyndigheterna som syns (träd som fälls, berg och buskar som minskar) efter hur mycket som finns kvar. */
  updateNodes(state: NatureState): void;
  /** Stadshusen byter utseende när ägaren avancerar (som i AoE2). */
  updateAges(ages: readonly Age[]): void;
  dispose(): void;
}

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

  // --- Fyndigheter ---
  const nature = new NatureView(map);
  root.add(nature.root);

  // --- Stadshus ---
  const tcs: { tc: MapObject; g: THREE.Group; age: Age }[] = [];
  let objectCount = map.objects.length;
  const placeTc = (tc: MapObject, age: Age): THREE.Group => {
    const g = createBuilding('townCenter', tc.owner, age).root;
    const cx = tc.tx + tc.size / 2;
    const cz = tc.tz + tc.size / 2;
    g.position.set(cx, heightAt(map, cx, cz), cz);
    root.add(g);
    return g;
  };
  for (const tc of map.objects) if (tc.kind === 'townCenter') tcs.push({ tc, g: placeTc(tc, 'dark'), age: 'dark' });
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

  return {
    root,
    grid,
    updateNodes: (state) => nature.sync(state),
    updateAges,
    dispose() {
      nature.dispose();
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
