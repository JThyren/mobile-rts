// Gemensam platt färgpalett (Becastled-anda: varm, dämpad mark, starka lagfärger).
// Inga texturer. Allt färgsätts härifrån.

export const PALETTE = {
  sky: 0xf2e6cf,
  groundLow: 0xa9b878, // dämpad salviagrön
  groundHigh: 0xc4c486, // ljusare, gulare på kullar
  dirt: 0xcdb78d, // trampad jord kring baser
  grid: 0x5b6640,
  treeLeaf: 0x5d8a48,
  treeLeafDark: 0x4b7640,
  treeTrunk: 0x7a5636,
  rock: 0x9c978c,
  stone: 0xb9b5ab,
  gold: 0xe3b53e,
  bush: 0x557f43,
  berry: 0xe08a86, // pastellröd = mat
  wood: 0xc6955f,
  woodDark: 0x9c6f44,
  stoneLight: 0xe0d8c7,
  crosshairTile: 0xffffff,
} as const;

// Lagfärger valda för att INTE krocka med resursfärgerna
// (grön = trä, grå = sten, gul = guld, pastellröd = mat).
export const TEAM_COLORS = [0x3f6fd8, 0x9a4fc9] as const;
