// Gemensam platt färgpalett (Becastled-anda: varm, dämpad mark, starka lagfärger).
// Mark, minikarta och lagfärger. Byggnader, enheter och natur har egna paletter.

export const PALETTE = {
  sky: 0x000000, // utanför kartan: svart, som outforskad mark
  groundLow: 0x9db163, // minikartan: dalar …
  groundHigh: 0xc6b973, // … och kullar
  grassLush: 0x86a555, // frodigt gräs
  grassDry: 0xb5b068, // torrare gräs, mest på kullarna
  dirt: 0xb7a27c, // trampad jord kring baser
  forestFloor: 0x7d7448, // löv och barr under träden
  gravel: 0xa89a80, // kring guld och sten
  grid: 0x5b6640,
  treeLeafDark: 0x4b7640, // skogen på minikartan (träden, bergen och bären har egna färger i src/render/nature)
  wood: 0xc6955f,
  woodDark: 0x9c6f44,
  stoneLight: 0xe0d8c7,
  crosshairTile: 0xffffff,
} as const;

// Lagfärger valda för att INTE krocka med resursfärgerna
// (grön = trä, grå = sten, gul = guld, pastellröd = mat).
export const TEAM_COLORS = [0x3f6fd8, 0x9a4fc9] as const;
