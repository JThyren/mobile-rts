// Färger och byggstenar för de tecknade ikonerna (src/ui/icons.ts och src/ui/iconArt.ts). Rutan är 32 × 32.

// Färger: mörk kontur, trä, stål, guld, sten.
export const O = '#3a2614';
export const WOOD = '#b07a3e';
export const WOOD_D = '#7a4c22';
export const WOOD_L = '#d2a468';
export const STEEL = '#c6ced6';
export const STEEL_D = '#87929e';
export const STEEL_L = '#4a525c';
export const GOLD = '#e8b830';
export const GOLD_L = '#ffe27a';
export const GOLD_D = '#8a6410';
export const STONE = '#b5b0a6';
export const STONE_D = '#77726a';
export const RED = '#c0392b';
export const RED_D = '#7a1d14';

export const svg = (body: string, vb = '0 0 32 32', px = 0) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}"${px ? ` width="${px}" height="${px}"` : ''}>${body}</svg>`;
/** En linje med mörk kontur runt (två streck på varandra). */
export const bar = (d: string, color: string, w: number, ow = 1.4) =>
  `<path d="${d}" fill="none" stroke="${O}" stroke-width="${w + ow * 2}" stroke-linecap="round" stroke-linejoin="round"/>` +
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
export const rot = (deg: number, body: string) => `<g transform="rotate(${deg} 16 16)">${body}</g>`;
export const f = (n: number) => +n.toFixed(2);

/** Svärd på höjden. */
export const swordV = () =>
  `<path d="M16 1 L17.7 4 V19 H14.3 V4Z" fill="${STEEL}" stroke="${STEEL_L}" stroke-width="1"/>` +
  `<path d="M16 3.5 V18" stroke="#fff" stroke-width="0.7" opacity="0.6"/>` +
  `<rect x="10.5" y="18.6" width="11" height="2.4" rx="1" fill="${GOLD}" stroke="${GOLD_D}" stroke-width="0.9"/>` +
  `<rect x="14.9" y="21" width="2.2" height="6" fill="${WOOD_D}" stroke="${O}" stroke-width="0.8"/>` +
  `<circle cx="16" cy="28.4" r="1.7" fill="${GOLD}" stroke="${GOLD_D}" stroke-width="0.9"/>`;

/** Hästhuvud från sidan (vänd åt vänster). */
export const HORSE = 'M22 4.5 L17 6.5 L11.5 10.5 L4.5 17.5 Q3 20 5 21.8 L7.8 23 Q10 23.3 11.5 21.8 L15.2 18.6 L17 21 L18.5 31 H31 L30.5 17 Q29.5 8.5 24 5.2Z';
