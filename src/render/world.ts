// Bygger Three.js-objekt från simuleringens kartdata. Läser bara från GameMap,
// skriver aldrig tillbaka: rendering och simulering hålls isär.

import * as THREE from 'three';
import type { GameMap, MapObject } from '../sim/testMap';
import type { Age } from '../sim/defs';
import { createBuilding, type BuildingModel } from './buildings';
import { footprintHeight } from './footprint';
import { Ground } from './ground';
import { NatureView, type NatureState } from './nature';
import { PALETTE } from './palette';

/** Hur fort stadshusens tak tonar (per sekund) och hur länge de förblir tonade efter att den sista gått. */
const ROOF_FADE = 4;
const ROOF_HOLD = 0.5;

export interface WorldView {
  root: THREE.Group;
  grid: THREE.LineSegments;
  /** Ritar fyndigheterna som syns (träd som fälls, berg och buskar som minskar) efter hur mycket som finns kvar. */
  updateNodes(state: NatureState): void;
  /** Stadshusen byter utseende när ägaren avancerar (som i AoE2). */
  updateAges(ages: readonly Age[]): void;
  /** Stadshusens tak tonas ned till opacity när någon av enheterna står under dem. */
  updateRoofs(units: readonly { x: number; z: number }[], opacity: number, dt: number): void;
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
  const tcs: { tc: MapObject; g: BuildingModel; age: Age; under: number[] }[] = [];
  let objectCount = map.objects.length;
  const placeTc = (tc: MapObject, age: Age): BuildingModel => {
    const g = createBuilding('townCenter', tc.owner, age);
    const cx = tc.tx + tc.size / 2;
    const cz = tc.tz + tc.size / 2;
    g.root.position.set(cx, footprintHeight(map, tc.tx, tc.tz, tc.size), cz);
    root.add(g.root);
    return g;
  };
  for (const tc of map.objects) if (tc.kind === 'townCenter') tcs.push({ tc, g: placeTc(tc, 'dark'), age: 'dark', under: [0, 0] });
  const updateAges = (ages: readonly Age[]) => {
    // Nya stadshus (färdigbyggda under matchen) läggs till på kartan.
    for (const o of map.objects.slice(objectCount)) {
      if (o.kind === 'townCenter') tcs.push({ tc: o, g: placeTc(o, ages[o.owner] ?? 'dark'), age: ages[o.owner] ?? 'dark', under: [0, 0] });
    }
    objectCount = map.objects.length;
    // Förstörda stadshus försvinner.
    for (let i = tcs.length - 1; i >= 0; i--) {
      if (tcs[i].tc.kind === 'townCenter') continue;
      root.remove(tcs[i].g.root);
      tcs[i].g.dispose();
      tcs.splice(i, 1);
    }
    for (const t of tcs) {
      const age = ages[t.tc.owner] ?? 'dark';
      if (age === t.age) continue;
      root.remove(t.g.root);
      t.g.dispose();
      t.g = placeTc(t.tc, age);
      t.age = age;
    }
  };

  const updateRoofs = (units: readonly { x: number; z: number }[], opacity: number, dt: number) => {
    for (const t of tcs) {
      const h = t.tc.size / 2;
      // Taken: 0 = till höger om huset, 1 = framför det. Enheter strax bakom skyms också (kameran ser snett uppifrån).
      const at = [[t.tc.tx + h, t.tc.tz], [t.tc.tx, t.tc.tz + h]];
      at.forEach(([x, z], i) => {
        const hit = units.some((u) => u.x > x && u.x < x + h && u.z > z - (i ? 0 : 0.8) && u.z < z + h);
        // Tonar inte tillbaka direkt, så att taket inte blinkar när villagers passerar.
        t.under[i] = hit ? ROOF_HOLD : Math.max(0, t.under[i] - dt);
      });
      t.g.fadeRoofs(t.under.map((s) => (s > 0 ? opacity : 1)), dt * ROOF_FADE);
    }
  };

  return {
    root,
    grid,
    updateNodes: (state) => nature.sync(state),
    updateAges,
    updateRoofs,
    dispose() {
      nature.dispose();
      for (const t of tcs) t.g.dispose();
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
