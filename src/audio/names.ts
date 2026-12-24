// Vilket ljud som hör till vilken enhet och byggnad.

import { UNIT_TYPES, type BuildingKind, type UnitKind } from '../sim/defs';

/** Ljudet när en enhet blir markerad eller kommer ut ur sin byggnad. */
export function readySound(kind: UnitKind): string {
  if (kind === 'sheep') return 'sheep';
  switch (UNIT_TYPES[kind].class) {
    case 'villager': return 'cloth';
    case 'archer': return 'feather';
    case 'cavalry': return 'snort';
    case 'monk': return 'monk';
    case 'siege': return 'crew';
    default: return 'soldier';
  }
}

/** Ljudet när en byggnad markeras. */
export function buildingSound(kind: string): string {
  switch (kind) {
    case 'stable': return 'neigh';
    case 'stoneWall': case 'gate': return 'wall';
    case 'palisade': case 'palisadeGate': return 'palisade';
    default: return kind;
  }
}

/** Ljudet när ett närstridsvapen slår mot en byggnad: trä låter trä, sten låter sten. */
export const wallHit = (kind: BuildingKind): string =>
  kind === 'palisade' || kind === 'palisadeGate' || kind === 'house' || kind === 'lumber' || kind === 'mine' || kind === 'mill' || kind === 'farm' ? 'hitWood' : 'hitStone';
