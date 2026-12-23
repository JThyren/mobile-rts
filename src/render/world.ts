// Bygger Three.js-objekt från simuleringens kartdata. Läser bara från GameMap,
// skriver aldrig tillbaka: rendering och simulering hålls isär.

import * as THREE from 'three';
import type { GameMap, MapObject } from '../sim/testMap';
import { heightAt } from '../sim/testMap';
import type { Age } from '../sim/defs';
import { createBuilding } from './buildings';
import { Ground } from './ground';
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
  const ground = track(new Ground(map));
  root.add(ground.root);

  // --- Rutnät (av som standard) ---
  const grid = new THREE.LineSegments(
    track(buildGridGeometry(map)),
    track(new THREE.LineBasicMaterial({ color: PALETTE.grid, transparent: true, opacity: 0.35 })),
  );
  root.add(grid);

  // --- Fyndigheter ---
  const nature = new NatureView(map, ground);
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
