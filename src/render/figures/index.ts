// Vilken modell varje enhetstyp har.

import type * as THREE from 'three';
import type { UnitKind } from '../../sim/defs';
import type { Figure } from './figure';
import { Animal } from './animals';
import { Horseman } from './horse';
import { Human } from './human';
import { Machine } from './machines';

/** Skapar enhetens modell. carcass = ett dött djur som ligger kvar, relic = munkens relikmodell. */
export function createFigure(kind: UnitKind, owner: number, teamHex: number | undefined, id: number, carcass = false, relic: THREE.Object3D | null = null): Figure {
  switch (kind) {
    case 'scout': case 'lightCavalry': case 'knight':
      return new Horseman(kind, owner, teamHex!, id);
    case 'villager': case 'swordsman': case 'longswordsman': case 'twoHandedSwordsman': case 'champion': case 'spearman': case 'pikeman': case 'halberdier':
    case 'archer': case 'crossbowman': case 'skirmisher': case 'eliteSkirmisher': case 'monk':
    case 'drabant': case 'eliteDrabant': case 'petard':
      return new Human(kind, owner, teamHex!, id, relic);
    case 'sheep': case 'deer': case 'boar':
      return new Animal(kind, owner, teamHex, id, carcass);
    case 'mangonel': case 'scorpion': case 'trebuchet': case 'dummy': case 'ram': case 'cappedRam': case 'siegeRam':
      return new Machine(kind, owner, teamHex!);
  }
}
