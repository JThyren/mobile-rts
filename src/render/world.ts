// Bygger Three.js-objekt från simuleringens kartdata. Läser bara från GameMap,
// skriver aldrig tillbaka: rendering och simulering hålls isär.

import * as THREE from 'three';
import type { GameMap } from '../sim/testMap';
import { settings } from '../settings';
import type { Age } from '../sim/defs';
import { createBuilding, type BuildingModel } from './buildings';
import { footprintHeight } from './footprint';
import { Ground } from './ground';
import { NatureView, type NatureState } from './nature';
import { PALETTE } from './palette';

/** Hur fort stadshusens tak tonar (per sekund) och hur länge de förblir tonade efter att den sista gått. */
const ROOF_FADE = 4;
const ROOF_HOLD = 0.5;

export interface TownCenterLook {
  id: number;
  tx: number;
  tz: number;
  size: number;
  owner: number;
  age: Age;
  hp: number;
  maxHp: number;
}

export interface WorldView {
  root: THREE.Group;
  grid: THREE.LineSegments;
  /** Ritar fyndigheterna som syns (träd som fälls, berg och buskar som minskar) efter hur mycket som finns kvar. */
  updateNodes(state: NatureState): void;
  /** Stadshusen spelaren känner till, med epoken de hade när de senast syntes (de byter utseende när ägaren avancerar). */
  updateTownCenters(known: readonly TownCenterLook[]): void;
  townCenterModel(id: number): BuildingModel | undefined;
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
  const tcs: { tc: TownCenterLook; g: BuildingModel; under: number[] }[] = [];
  const placeTc = (tc: TownCenterLook): BuildingModel => {
    const g = createBuilding('townCenter', tc.owner, tc.age);
    g.root.position.set(tc.tx + tc.size / 2, footprintHeight(map, tc.tx, tc.tz, tc.size), tc.tz + tc.size / 2);
    root.add(g.root);
    return g;
  };
  const updateTownCenters = (known: readonly TownCenterLook[]) => {
    for (let i = tcs.length - 1; i >= 0; i--) {
      if (known.some((k) => k.id === tcs[i].tc.id)) continue;
      root.remove(tcs[i].g.root);
      tcs[i].g.dispose();
      tcs.splice(i, 1);
    }
    for (const k of known) {
      let t = tcs.find((x) => x.tc.id === k.id);
      const look = { id: k.id, tx: k.tx, tz: k.tz, size: k.size, owner: k.owner, age: k.age, hp: k.hp, maxHp: k.maxHp };
      if (!t) tcs.push((t = { tc: look, g: placeTc(look), under: [0, 0] }));
      else if (t.tc.age !== k.age || t.tc.owner !== k.owner) {
        root.remove(t.g.root);
        t.g.dispose();
        t.tc = look;
        t.g = placeTc(look);
      }
      // Hålen följer hälsan (i dimman: den hälsa man såg senast).
      t.g.setProgress(1);
      t.g.setDamage(1 - k.hp / k.maxHp, -k.id * 31, settings.structureHoles);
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
    updateTownCenters,
    townCenterModel: (id) => tcs.find((t) => t.tc.id === id)?.g,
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
