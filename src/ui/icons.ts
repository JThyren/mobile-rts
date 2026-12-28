// Egna ikoner där det inte finns någon passande emoji. Tecknet (emoji eller ett tecken ur
// src/sim/icons.ts) byts mot en tecknad bild överallt i gränssnittet. Texten finns kvar i ett dolt
// span, så textContent är oförändrat – koden som jämför texter (kostnader, köer) fungerar som förut.
// 🪙 byts mot en guldtacka (iPhone ritar ett silvermynt) och 🚧 mot en palissad (det finns ingen
// emoji för en trämur).

import { ICON, type IconName } from '../sim/icons';

// Färger: mörk kontur, trä, stål, guld, sten.
const O = '#3a2614';
const WOOD = '#b07a3e';
const WOOD_D = '#7a4c22';
const WOOD_L = '#d2a468';
const STEEL = '#c6ced6';
const STEEL_D = '#87929e';
const STEEL_L = '#4a525c';
const GOLD = '#e8b830';
const GOLD_L = '#ffe27a';
const GOLD_D = '#8a6410';
const STONE = '#b5b0a6';
const STONE_D = '#77726a';
const RED = '#c0392b';
const RED_D = '#7a1d14';

const svg = (body: string, vb = '0 0 32 32') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}">${body}</svg>`;
/** En linje med mörk kontur runt (två streck på varandra). */
const bar = (d: string, color: string, w: number, ow = 1.4) =>
  `<path d="${d}" fill="none" stroke="${O}" stroke-width="${w + ow * 2}" stroke-linecap="round" stroke-linejoin="round"/>` +
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const rot = (deg: number, body: string) => `<g transform="rotate(${deg} 16 16)">${body}</g>`;
const f = (n: number) => +n.toFixed(2);

// ---- Vapen ----

/** Spjut på höjden, spetsen uppåt (vrids på plats). */
const spearV = (head: 'leaf' | 'pike', from = 10) =>
  bar(`M16 ${from} V30.5`, WOOD, 2) +
  (head === 'leaf'
    ? `<path d="M16 0.8 C19.4 4.5 19.4 8.5 16 12.5 C12.6 8.5 12.6 4.5 16 0.8Z" fill="${STEEL}" stroke="${STEEL_L}" stroke-width="1.1"/>` +
      `<path d="M16 2.6 V11" stroke="#fff" stroke-width="0.8" opacity="0.6"/>`
    : `<path d="M16 0.4 L18 9 L16 11.5 L14 9Z" fill="${STEEL}" stroke="${STEEL_L}" stroke-width="1"/>`) +
  `<rect x="14.6" y="11.6" width="2.8" height="2.4" rx="0.5" fill="${STEEL_D}" stroke="${STEEL_L}" stroke-width="0.8"/>`;

/** Kastspjut på höjden: tunt skaft och liten trekantig spets. */
const javelinV = () =>
  bar('M16 8.5 V30', WOOD_L, 1.5, 1.1) + `<path d="M16 1 L18.3 9 H13.7Z" fill="${STEEL}" stroke="${STEEL_L}" stroke-width="0.9"/>`;

/** Rund sköld (flätad, med järnbuckla). */
const roundShield = (cx: number, cy: number, r: number, fill: string, rim: string) =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="${O}" stroke-width="1.3"/>` +
  `<circle cx="${cx}" cy="${cy}" r="${f(r * 0.7)}" fill="none" stroke="${rim}" stroke-width="1.2"/>` +
  `<circle cx="${cx}" cy="${cy}" r="${f(r * 0.26)}" fill="${STEEL}" stroke="${STEEL_L}" stroke-width="0.9"/>`;

/** Svärd på höjden. */
const swordV = () =>
  `<path d="M16 1 L17.7 4 V19 H14.3 V4Z" fill="${STEEL}" stroke="${STEEL_L}" stroke-width="1"/>` +
  `<path d="M16 3.5 V18" stroke="#fff" stroke-width="0.7" opacity="0.6"/>` +
  `<rect x="10.5" y="18.6" width="11" height="2.4" rx="1" fill="${GOLD}" stroke="${GOLD_D}" stroke-width="0.9"/>` +
  `<rect x="14.9" y="21" width="2.2" height="6" fill="${WOOD_D}" stroke="${O}" stroke-width="0.8"/>` +
  `<circle cx="16" cy="28.4" r="1.7" fill="${GOLD}" stroke="${GOLD_D}" stroke-width="0.9"/>`;

/** Tvåhandssvärd på höjden: lång klinga, bred parerstång och plats för två händer. */
const greatswordV = (guard = STEEL_D, edge = STEEL_L) =>
  `<path d="M16 -4 L18.3 -0.4 V18 H13.7 V-0.4Z" fill="${STEEL}" stroke="${edge}" stroke-width="1.1"/><path d="M16 -1 V17" stroke="#fff" stroke-width="0.9" opacity="0.65"/>` +
  `<path d="M8.6 17.2 Q16 20.4 23.4 17.2 L23.8 19.6 Q16 22.4 8.2 19.6Z" fill="${guard}" stroke="${O}" stroke-width="1"/>` +
  `<rect x="14.6" y="20.8" width="2.8" height="11" rx="0.6" fill="#8c2b22" stroke="${O}" stroke-width="0.9"/><path d="M14.8 24 H17.2 M14.8 27 H17.2 M14.8 30 H17.2" stroke="${O}" stroke-width="0.7"/>` +
  `<circle cx="16" cy="33.4" r="2.2" fill="${guard}" stroke="${O}" stroke-width="1"/>`;
/** Hellebard på höjden: spets, yxblad åt höger och hake åt vänster. */
const halberdV = () =>
  bar('M16 8 V33', WOOD, 2, 1.1) +
  `<path d="M16 -3.4 L18 6.4 H14Z" fill="${STEEL}" stroke="${STEEL_L}" stroke-width="1"/>` +
  `<path d="M16.8 7.2 L20 6.6 L26.4 3.6 Q29 10 26.4 16.6 L20 13.4 L16.8 12.8Z" fill="${STEEL}" stroke="${STEEL_L}" stroke-width="1.1" stroke-linejoin="round"/><path d="M26 5.4 Q27.6 10 26 14.8" fill="none" stroke="#fff" stroke-width="1" opacity="0.7"/>` +
  `<path d="M15.2 7.6 L7.6 10.4 L15.2 12.4Z" fill="${STEEL_D}" stroke="${STEEL_L}" stroke-width="1.1" stroke-linejoin="round"/>` +
  `<rect x="14.4" y="6.4" width="3.2" height="7.4" rx="0.6" fill="${STEEL_D}" stroke="${O}" stroke-width="0.9"/>`;

/** Trähjul med ekrar. */
function wheel(cx: number, cy: number, r: number, spokes: number): string {
  let s = '';
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI;
    const dx = Math.cos(a) * r;
    const dy = Math.sin(a) * r;
    s += `M${f(cx - dx)} ${f(cy - dy)} L${f(cx + dx)} ${f(cy + dy)} `;
  }
  return (
    `<path d="${s}" stroke="${O}" stroke-width="2.4"/><path d="${s}" stroke="${WOOD}" stroke-width="1.1"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${O}" stroke-width="3.6"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${WOOD_D}" stroke-width="1.6"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${f(r * 0.22 + 0.6)}" fill="${WOOD_D}" stroke="${O}" stroke-width="1"/>`
  );
}

/** Litet hjul (vagnar): massivt med nav. */
const smallWheel = (cx: number, cy: number, r: number, fill = '#6b4422') =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="${O}" stroke-width="1.2"/>` +
  `<circle cx="${cx}" cy="${cy}" r="${f(r * 0.6)}" fill="none" stroke="${WOOD}" stroke-width="1"/>` +
  `<circle cx="${cx}" cy="${cy}" r="1" fill="${O}"/>`;

// ---- Malm ----

const ORE = {
  gold: { fill: GOLD, line: GOLD_D, hi: GOLD_L },
  stone: { fill: STONE, line: STONE_D, hi: '#e2ded6' },
};
const nugget = (pts: string, k: keyof typeof ORE) =>
  `<path d="M${pts}Z" fill="${ORE[k].fill}" stroke="${ORE[k].line}" stroke-width="1.1" stroke-linejoin="round"/>`;

/** Hacka och en hög malm (guld- och stenbrytning). */
const pickaxeOre = (k: keyof typeof ORE) =>
  bar('M5 29 L22.8 6.2', WOOD, 1.9) +
  bar('M13.5 6 Q23 1 29.5 13', STEEL, 2.4, 1.2) +
  nugget('16.5 28 L18.5 22.5 L23.5 21 L26.5 24 L25.5 29 L19.5 30.5', k) +
  nugget('24 30 L26.5 25 L30.5 25.5 L31.3 30.3 L27.5 31.5', k) +
  `<path d="M19.6 23.6 L22.8 22.6" stroke="${ORE[k].hi}" stroke-width="1.2" stroke-linecap="round"/>`;

/** Gruvschakt i en kulle med malm framför (guld- och stenschakt). */
const shaftOre = (k: keyof typeof ORE) =>
  `<path d="M0.5 29 Q4 13 16 9.5 Q28 13 31.5 29Z" fill="#9c8462" stroke="${O}" stroke-width="1.2"/>` +
  `<path d="M9.5 29 V17.5 Q16 13 22.5 17.5 V29Z" fill="#1e1610"/>` +
  `<rect x="8" y="16" width="2.6" height="13.2" fill="${WOOD}" stroke="${O}" stroke-width="1"/>` +
  `<rect x="21.4" y="16" width="2.6" height="13.2" fill="${WOOD}" stroke="${O}" stroke-width="1"/>` +
  `<rect x="6.5" y="13.8" width="19" height="3" rx="0.6" fill="${WOOD_D}" stroke="${O}" stroke-width="1"/>` +
  `<path d="M12.5 29 L11 31.5 M19.5 29 L21 31.5" stroke="${STEEL_D}" stroke-width="1.1"/>` +
  nugget('1.5 31.5 L3.5 26.5 L8 25.8 L10.5 28.5 L9.5 31.5', k) +
  nugget('22 31.5 L24 27 L28.5 26.5 L31 29 L30.5 31.5', k);

// ---- Rustningar ----

const TORSO = 'M10 4.5 L13.5 3 Q16 6.5 18.5 3 L22 4.5 L28 9.5 L25 14.5 L22.5 12.5 V27.5 Q16 29.5 9.5 27.5 V12.5 L7 14.5 L4 9.5Z';

/** Ett plagg (bål med korta ärmar) med ett mönster ovanpå. */
const armor = (fill: string, pattern: string, extra = '') =>
  `<defs><clipPath id="c"><path d="${TORSO}"/></clipPath>${pattern}</defs>` +
  `<path d="${TORSO}" fill="${fill}"/>` +
  `<g clip-path="url(#c)"><rect width="32" height="32" fill="url(#p)"/><rect x="19" width="13" height="32" fill="#000" opacity="0.13"/>${extra}</g>` +
  `<path d="${TORSO}" fill="none" stroke="${O}" stroke-width="1.3" stroke-linejoin="round"/>`;

const SCALES = (line: string) =>
  `<pattern id="p" width="4" height="3.2" patternUnits="userSpaceOnUse">` +
  `<path d="M0 0 Q2 3.6 4 0 M-2 1.6 Q0 5.2 2 1.6 M2 1.6 Q4 5.2 6 1.6" fill="none" stroke="${line}" stroke-width="0.7"/></pattern>`;
const RINGS = (line: string) =>
  `<pattern id="p" width="2.6" height="2.6" patternUnits="userSpaceOnUse">` +
  `<circle cx="1.3" cy="1.3" r="0.85" fill="none" stroke="${line}" stroke-width="0.55"/></pattern>`;

/** Hästhuvud från sidan med pansar (fjäll eller ringar) och en pannplåt i stål. */
const HORSE = 'M22 4.5 L17 6.5 L11.5 10.5 L4.5 17.5 Q3 20 5 21.8 L7.8 23 Q10 23.3 11.5 21.8 L15.2 18.6 L17 21 L18.5 31 H31 L30.5 17 Q29.5 8.5 24 5.2Z';
const barding = (fill: string, pattern: string) =>
  `<defs><clipPath id="c"><path d="${HORSE}"/></clipPath>${pattern}</defs>` +
  `<path d="M20.5 6 L21.8 0.8 L24.3 5.2Z" fill="${WOOD_D}" stroke="${O}" stroke-width="1" stroke-linejoin="round"/>` +
  `<path d="${HORSE}" fill="${fill}"/>` +
  `<g clip-path="url(#c)"><rect width="32" height="32" fill="url(#p)"/><path d="M24 4 Q31 12 31 31 H27 Q27 14 22 5Z" fill="#000" opacity="0.15"/></g>` +
  `<path d="${HORSE}" fill="none" stroke="${O}" stroke-width="1.3" stroke-linejoin="round"/>` +
  `<path d="M20.5 6.8 L13 11.5 L6 18.5 L8.6 20.8 L15.4 15 L22 9.4Z" fill="${STEEL}" stroke="${STEEL_L}" stroke-width="0.9" stroke-linejoin="round"/>` +
  `<circle cx="18" cy="11.6" r="1.3" fill="${O}"/>` +
  `<circle cx="6.2" cy="20.6" r="0.8" fill="${O}"/>` +
  `<path d="M22.5 5.5 Q26 1 29.5 3 Q27 4.5 25 7Z" fill="${RED}" stroke="${RED_D}" stroke-width="0.8"/>`;

// ---- Epoker: sköld med romersk siffra ----

function ageShield(color: string, numeral: 'II' | 'III' | 'IV'): string {
  const I = (cx: number) => `<rect x="${f(cx - 1.3)}" y="10" width="2.6" height="10.5"/>`;
  const glyphs =
    numeral === 'II'
      ? I(13.6) + I(18.4)
      : numeral === 'III'
        ? I(11.4) + I(16) + I(20.6)
        : I(10.6) + '<path d="M13.4 10 H16.2 L18.1 17.2 L20 10 H22.8 L19.6 20.5 H16.6Z"/>';
  const x0 = numeral === 'II' ? 10.8 : numeral === 'III' ? 8.6 : 7.8;
  const x1 = 32 - x0;
  return (
    `<path d="M4.5 3.5 H27.5 V14 C27.5 22 21.8 27 16 30.5 C10.2 27 4.5 22 4.5 14Z" fill="${color}" stroke="${O}" stroke-width="1.4" stroke-linejoin="round"/>` +
    `<path d="M7 6 H25 V14 C25 20.6 20.4 24.9 16 27.6 C11.6 24.9 7 20.6 7 14Z" fill="none" stroke="${GOLD}" stroke-width="1.2"/>` +
    `<g fill="#fff0bd" stroke="${GOLD_D}" stroke-width="0.6">${glyphs}` +
    `<rect x="${x0}" y="8.8" width="${f(x1 - x0)}" height="1.5"/><rect x="${x0}" y="20.3" width="${f(x1 - x0)}" height="1.5"/></g>`
  );
}

// ---- Väderkvarn ----

function windmill(): string {
  const hx = 16;
  const hy = 12;
  let sails = '';
  for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const n = Math.SQRT1_2;
    const ux = dx * n;
    const uy = dy * n;
    const px = -uy;
    const py = ux;
    const p = (a: number, b: number) => `${f(hx + ux * a + px * b)} ${f(hy + uy * a + py * b)}`;
    sails += `<path d="M${p(3.5, 0)} L${p(12, 0)} L${p(12, 3.4)} L${p(3.5, 3.4)}Z" fill="#f3ead6" stroke="${O}" stroke-width="0.9" stroke-linejoin="round"/>`;
    sails += `<path d="M${p(6.3, 0)} L${p(6.3, 3.4)} M${p(9.2, 0)} L${p(9.2, 3.4)}" stroke="${WOOD}" stroke-width="0.7"/>`;
    sails += bar(`M${p(1, 0)} L${p(12.8, 0)}`, WOOD_D, 0.9, 0.6);
  }
  return (
    `<path d="M10.5 31 L13 15 H19 L21.5 31Z" fill="#e6d2a8" stroke="${O}" stroke-width="1.2" stroke-linejoin="round"/>` +
    `<path d="M14.5 31 V26 Q16 23.8 17.5 26 V31Z" fill="${WOOD_D}" stroke="${O}" stroke-width="0.8"/>` +
    `<circle cx="16" cy="20.8" r="1.1" fill="${O}"/>` +
    `<path d="M11.8 16 L16 9.5 L20.2 16Z" fill="#a0412d" stroke="${O}" stroke-width="1.2" stroke-linejoin="round"/>` +
    sails +
    `<circle cx="${hx}" cy="${hy}" r="1.6" fill="${WOOD_D}" stroke="${O}" stroke-width="1"/>`
  );
}

// ---- Palissad ----

/** En vässad trästör. */
const stake = (x: number, top: number, fill: string) =>
  `<path d="M${x} 28 V${top + 5.5} L${f(x + 2.75)} ${top} L${f(x + 5.5)} ${top + 5.5} V28 Z" fill="${fill}" stroke="#4a2c10" stroke-width="1.1" stroke-linejoin="round"/>` +
  `<path d="M${f(x + 3.5)} ${top + 6.5} L${f(x + 5.5)} ${top + 5.5} V28 H${f(x + 3.5)} Z" fill="#7a4a1c" opacity="0.55"/>`;

const PALISADE_SVG = svg(
  stake(1.5, 2.5, '#b07a3e') + stake(7.5, 1, '#c08848') + stake(13.5, 2, '#b07a3e') + stake(19.5, 0.8, '#c08848') + stake(25.5, 3, '#b07a3e') +
    `<g stroke="#4a2c10" stroke-width="1.1" fill="#8a5a28"><rect x="0.8" y="11.5" width="30.4" height="3.2" rx="1"/><rect x="0.8" y="20.5" width="30.4" height="3.2" rx="1"/></g>`,
  '0 0 32 30',
);

/** Guldtacka snett ovanifrån: ljus ovansida, guldfärgad framsida, mörkare kortsida. */
const BAR_SVG = svg(
  `<path d="M8 6 L24 6 L29 18 L3 18 Z" fill="#e8b830" stroke="#8a6410" stroke-width="1.2" stroke-linejoin="round"/>` +
    `<path d="M8 6 L24 6 L26 11 L6 11 Z" fill="#ffe27a"/>` +
    `<path d="M3 18 L29 18 L29 21 L3 21 Z" fill="#b8860b" stroke="#8a6410" stroke-width="1.2" stroke-linejoin="round"/>` +
    `<path d="M10 8 L17 8" stroke="#fff6c8" stroke-width="1.6" stroke-linecap="round"/>`,
  '0 0 32 24',
);

// ---- Borgen och akademin ----

/** Skäggyxa på höjden, bladet åt höger. */
const axeV = (edge = STEEL) =>
  bar('M16 3 V30', WOOD, 2, 1.1) +
  `<path d="M16.6 3.6 L21 2.6 Q28.6 7 26.4 17.2 Q22.4 14 20.6 11.2 L16.6 11Z" fill="${edge}" stroke="${STEEL_L}" stroke-width="1.1" stroke-linejoin="round"/>` +
  `<path d="M22.6 4.8 Q26.6 8.6 25.4 14.6" fill="none" stroke="#fff" stroke-width="1" opacity="0.7"/>`;
/** Stor rund sköld i fält, med buckla. */
const bigShield = (cx: number, cy: number, r: number, boss: string) =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#3f6fc4" stroke="${O}" stroke-width="1.5"/>` +
  `<path d="M${cx} ${cy} V${f(cy - r + 0.9)} A${f(r - 0.9)} ${f(r - 0.9)} 0 0 1 ${f(cx + r - 0.9)} ${cy}Z M${cx} ${cy} V${f(cy + r - 0.9)} A${f(r - 0.9)} ${f(r - 0.9)} 0 0 1 ${f(cx - r + 0.9)} ${cy}Z" fill="#f3ead6"/>` +
  `<circle cx="${cx}" cy="${cy}" r="${f(r - 1.2)}" fill="none" stroke="${boss === GOLD ? GOLD_D : STEEL_L}" stroke-width="1.1"/>` +
  `<circle cx="${cx}" cy="${cy}" r="${f(r * 0.3)}" fill="${boss}" stroke="${O}" stroke-width="1"/>`;
/** Murstenar i ett rektangulärt fält. */
const bricks = (x: number, y: number, w: number, h: number, rows: number) => {
  let d = '';
  for (let i = 0; i < rows; i++) {
    const [y0, y1] = [y + (h * i) / rows, y + (h * (i + 1)) / rows];
    if (i) d += `M${f(x)} ${f(y0)} H${f(x + w)} `;
    for (let j = 1; j < 3; j++) { const px = x + (w * (j - (i % 2) * 0.5)) / 2.5; d += `M${f(px)} ${f(y0)} V${f(y1)} `; }
  }
  return `<path d="${d}" stroke="${STONE_D}" stroke-width="0.8" fill="none"/>`;
};

// ---- Alla egna ikoner ----

const DRAWN: Record<IconName, string> = {
  university:
    // Pelarhall med kupol och en uppslagen bok framför.
    `<path d="M16 0.8 V4" stroke="${O}" stroke-width="1.2"/><path d="M9 10.5 Q9 3.8 16 3.8 Q23 3.8 23 10.5Z" fill="#6fa592" stroke="${O}" stroke-width="1.2"/>` +
    `<path d="M12.6 10 Q12.4 5.6 16 4.2 M19.4 10 Q19.6 5.6 16 4.2" stroke="#3f6f60" stroke-width="0.8" fill="none"/>` +
    `<rect x="3.6" y="10.4" width="24.8" height="3.4" fill="${STONE}" stroke="${O}" stroke-width="1.1"/>` +
    `<rect x="5" y="13.8" width="22" height="12" fill="#4a3a2c"/>` +
    `<g fill="#ded8cc" stroke="${O}" stroke-width="1"><rect x="4.6" y="13.8" width="3.4" height="12"/><rect x="24" y="13.8" width="3.4" height="12"/></g>` +
    `<rect x="2.4" y="25.4" width="27.2" height="5" fill="${STONE}" stroke="${O}" stroke-width="1.1"/>` +
    `<path d="M16 18.4 Q12.6 15.4 7.6 16.6 V27 Q12.6 25.8 16 28.6 Q19.4 25.8 24.4 27 V16.6 Q19.4 15.4 16 18.4Z" fill="#fbf5e6" stroke="${O}" stroke-width="1.3" stroke-linejoin="round"/>` +
    `<path d="M16 18.4 V28.4 M9.8 19.4 Q12.4 19 14.2 20.2 M9.8 22.2 Q12.4 21.8 14.2 23 M22.2 19.4 Q19.6 19 17.8 20.2 M22.2 22.2 Q19.6 21.8 17.8 23" stroke="${WOOD_D}" stroke-width="0.9" fill="none"/>`,
  cannonTower:
    `<path d="M7 31 L8.6 12 H23.4 L25 31Z" fill="${STONE}" stroke="${O}" stroke-width="1.3" stroke-linejoin="round"/>` + bricks(9, 12.5, 14, 18, 4) +
    `<path d="M7.9 20 H24.1 M7.4 27 H24.6" stroke="#4b4f54" stroke-width="1.7"/>` +
    `<path d="M6 12 V6.6 H10 V8.8 H14 V6.6 H18 V8.8 H22 V6.6 H26 V12Z" fill="${STONE}" stroke="${O}" stroke-width="1.2" stroke-linejoin="round"/>` +
    `<circle cx="16" cy="23.4" r="5.4" fill="#17130f" stroke="${O}" stroke-width="1"/><circle cx="16" cy="23.4" r="3.9" fill="#4b4f54" stroke="#8d98a3" stroke-width="1"/><circle cx="16" cy="23.4" r="2" fill="#0d0b09"/>` +
    `<path d="M16 5.6 L17.2 2.8 L19.8 2.6 L18 0.6 L14.8 0.5 L12.4 2.4 L14.8 3Z" fill="#ff9a3c" stroke="#a83a12" stroke-width="0.8" stroke-linejoin="round"/>`,
  drabant: rot(24, `<g transform="translate(5 -1)">${axeV()}</g>`) + bigShield(12, 19.5, 10.4, STEEL),
  eliteDrabant:
    rot(30, `<g transform="translate(3 -1.5)">${axeV(GOLD_L)}</g>`) + `<g transform="translate(32 0) scale(-1 1)">${rot(30, `<g transform="translate(3 -1.5)">${axeV(GOLD_L)}</g>`)}</g>` +
    bigShield(16, 21, 9.4, GOLD) +
    `<path d="M10.4 10.4 L9.4 3.4 L13 6.4 L16 1.6 L19 6.4 L22.6 3.4 L21.6 10.4Z" fill="${GOLD}" stroke="${GOLD_D}" stroke-width="1.1" stroke-linejoin="round"/><circle cx="16" cy="8" r="1.1" fill="${RED}"/>`,
  petard:
    `<path d="M20 8.5 Q21 3.5 25.6 4.8" fill="none" stroke="${O}" stroke-width="2.6" stroke-linecap="round"/><path d="M20 8.5 Q21 3.5 25.6 4.8" fill="none" stroke="#e8d8b0" stroke-width="1.2" stroke-linecap="round"/>` +
    `<path d="M26.4 0.6 L27.4 3.2 L30.6 2.8 L28.6 5.2 L30.4 8 L27.2 7.2 L25.4 9.6 L25 6.4 L22.4 4.8 L25.4 3.8Z" fill="#ffb13c" stroke="#c2410c" stroke-width="0.9" stroke-linejoin="round"/>` +
    `<path d="M6.5 9 Q16 6 25.5 9 Q28.6 19 25.5 29 Q16 32 6.5 29 Q3.4 19 6.5 9Z" fill="${WOOD}" stroke="${O}" stroke-width="1.4"/>` +
    `<ellipse cx="16" cy="9.2" rx="9.4" ry="2.5" fill="${WOOD_L}" stroke="${O}" stroke-width="1.1"/><circle cx="19.8" cy="9" r="1.2" fill="${O}"/>` +
    `<path d="M11.4 11.4 Q9.8 20 11.4 30 M16 11.8 V30.6 M20.6 11.4 Q22.2 20 20.6 30" stroke="${WOOD_D}" stroke-width="0.9" fill="none"/>` +
    `<path d="M5.2 14.4 Q16 17.4 26.8 14.4 M5.2 24 Q16 27 26.8 24" stroke="#3b3f44" stroke-width="2.2" fill="none"/>`,
  trebuchet:
    `<rect x="2" y="26" width="28" height="3.6" rx="0.8" fill="${WOOD}" stroke="${O}" stroke-width="1.2"/>` +
    bar('M10 26.5 L17 9.5 L24 26.5', WOOD, 2, 1.1) + bar('M12.6 20.5 H21.4', WOOD_D, 1.5, 0.9) +
    bar('M23.4 14.6 L4.6 2.8', WOOD_L, 2.2, 1.2) +
    `<path d="M4.4 2.6 Q1.6 6.6 3 10.4" fill="none" stroke="${O}" stroke-width="1.2"/><circle cx="3.6" cy="12" r="2.7" fill="${STONE}" stroke="${O}" stroke-width="1.1"/>` +
    `<path d="M20.4 14.8 H28.6 L27.6 22.6 H21.4Z" fill="${WOOD_D}" stroke="${O}" stroke-width="1.2" stroke-linejoin="round"/><path d="M21 17.4 H28" stroke="${STEEL_D}" stroke-width="1.3"/>` +
    `<circle cx="17" cy="10.6" r="1.6" fill="${STEEL}" stroke="${O}" stroke-width="0.9"/>` ,
  fortWall:
    `<rect x="0.8" y="11" width="30.4" height="19.5" fill="${STONE}" stroke="${O}" stroke-width="1.4"/>` + bricks(1.4, 11.6, 29.2, 18.4, 4) +
    `<g fill="${STONE}" stroke="${O}" stroke-width="1.2"><rect x="0.8" y="4.4" width="7" height="6.8"/><rect x="12.5" y="4.4" width="7" height="6.8"/><rect x="24.2" y="4.4" width="7" height="6.8"/></g>` +
    `<path d="M1 15.6 H31 M1 25.4 H31" stroke="#3b3f44" stroke-width="2.6"/><g fill="#9aa3ab"><circle cx="5" cy="15.6" r="0.9"/><circle cx="16" cy="15.6" r="0.9"/><circle cx="27" cy="15.6" r="0.9"/><circle cx="5" cy="25.4" r="0.9"/><circle cx="16" cy="25.4" r="0.9"/><circle cx="27" cy="25.4" r="0.9"/></g>`,
  keep:
    `<path d="M16 0.6 V6" stroke="${O}" stroke-width="1.1"/><path d="M16.3 0.8 L23 2.6 L16.3 4.4Z" fill="${GOLD}" stroke="${GOLD_D}" stroke-width="0.7"/>` +
    `<rect x="7.4" y="11" width="17.2" height="20" fill="${STONE}" stroke="${O}" stroke-width="1.3"/>` + bricks(7.8, 11.4, 16.4, 19, 4) +
    `<path d="M9.8 11 V6.4 H13 V8.4 H19 V6.4 H22.2 V11Z" fill="${STONE}" stroke="${O}" stroke-width="1.1" stroke-linejoin="round"/>` +
    `<g stroke="${O}" stroke-width="1.1" stroke-linejoin="round"><path d="M3.4 8.6 H10.6 V17 L7 20 L3.4 17Z" fill="#cbc6bb"/><path d="M21.4 8.6 H28.6 V17 L25 20 L21.4 17Z" fill="#cbc6bb"/><path d="M2.6 8.8 L7 2.6 L11.4 8.8Z" fill="#3f6fc4"/><path d="M20.6 8.8 L25 2.6 L29.4 8.8Z" fill="#3f6fc4"/></g>` +
    `<path d="M13 31 V25.6 Q16 22 19 25.6 V31Z" fill="${WOOD_D}" stroke="${O}" stroke-width="1"/><path d="M16 14 V19.4" stroke="${O}" stroke-width="1.7" stroke-linecap="round"/>`,
  arrowslit:
    `<rect x="1" y="1" width="30" height="30" rx="1.4" fill="${STONE}" stroke="${O}" stroke-width="1.4"/>` + bricks(1.8, 1.8, 28.4, 28.4, 5) +
    `<path d="M16 5 V27 M11 15.6 H21" stroke="#d8d2c6" stroke-width="7.4" stroke-linecap="round"/><path d="M16 5 V27 M11 15.6 H21" stroke="#17130f" stroke-width="3.8" stroke-linecap="round"/>` +
    bar('M15.6 16.6 L28 28.4', WOOD_L, 1.5, 0.9) + `<path d="M31 31 L24.8 29.4 L29.2 25Z" fill="${STEEL}" stroke="${STEEL_L}" stroke-width="0.9" stroke-linejoin="round"/>`,
  hoardings:
    `<rect x="6" y="16" width="20" height="15" fill="${STONE}" stroke="${O}" stroke-width="1.3"/>` + bricks(6.4, 16.4, 19.2, 14.4, 3) +
    bar('M7 21 L3.6 16.6', WOOD_D, 1.5, 0.9) + bar('M25 21 L28.4 16.6', WOOD_D, 1.5, 0.9) +
    `<rect x="2" y="8.4" width="28" height="8" fill="${WOOD}" stroke="${O}" stroke-width="1.3"/><path d="M6 8.6 V16.2 M10 8.6 V16.2 M14 8.6 V16.2 M18 8.6 V16.2 M22 8.6 V16.2 M26 8.6 V16.2" stroke="${WOOD_D}" stroke-width="0.8"/>` +
    `<g fill="#17130f"><rect x="7.2" y="10.6" width="1.7" height="3.8"/><rect x="15.2" y="10.6" width="1.7" height="3.8"/><rect x="23.2" y="10.6" width="1.7" height="3.8"/></g>` +
    `<path d="M0.8 8.8 L6 1.8 H26 L31.2 8.8Z" fill="${WOOD_L}" stroke="${O}" stroke-width="1.3" stroke-linejoin="round"/><path d="M4.4 5 H27.8 M9 2 L6 8.6 M16 2 V8.6 M23 2 L26 8.6" stroke="${WOOD}" stroke-width="0.9"/>`,
  convert:
    `<g stroke="${GOLD}" stroke-width="2" stroke-linecap="round"><path d="M16 0.9 V3 M7 4.4 L8.8 6.2 M25 4.4 L23.2 6.2 M3.4 12.4 H6 M28.6 12.4 H26 M7 20.4 L8.8 18.6 M25 20.4 L23.2 18.6"/></g>` +
    bar('M16 16.5 V31', WOOD, 2, 1.1) +
    `<circle cx="16" cy="12.4" r="6.6" fill="none" stroke="${O}" stroke-width="4.4"/><circle cx="16" cy="12.4" r="6.6" fill="none" stroke="${GOLD}" stroke-width="2.2"/>` +
    `<path d="M16 6.4 V18.4 M10 12.4 H22" stroke="${O}" stroke-width="3.6"/><path d="M16 6.6 V18.2 M10.2 12.4 H21.8" stroke="${GOLD_L}" stroke-width="1.8"/>`,
  greatsword: rot(40, `<g transform="translate(1.6 1.4) scale(0.9)">${greatswordV()}</g>`),
  champion:
    `<path d="M9 5.4 Q-0.6 15 6.6 24.6 Q10.4 29 16 29.4 Q21.6 29 25.4 24.6 Q32.6 15 23 5.4" fill="none" stroke="${GOLD_D}" stroke-width="1.6"/>` +
    [[6.6, 7.6, -30], [4, 12.4, -8], [3.8, 17.8, 14], [6, 22.8, 38], [10.4, 27, 62]].map(([x, y, a]) =>
      [x, 32 - x].map((cx, i) => `<ellipse cx="${cx}" cy="${y}" rx="2.1" ry="3.5" transform="rotate(${i ? -a : a} ${cx} ${y})" fill="${GOLD}" stroke="${GOLD_D}" stroke-width="0.9"/>`).join('')).join('') +
    `<g transform="translate(3.7 3.4) scale(0.77)">${greatswordV(GOLD, STEEL_L)}</g>`,
  halberd: rot(32, `<g transform="translate(1 2) scale(0.92)">${halberdV()}</g>`),
  squires:
    `<path d="M12.4 3.4 H22.6 V17.6 Q23.4 19.6 27 20.8 Q30.4 22 30.4 25.4 V26.4 H12.4Z" fill="#8a5a30" stroke="${O}" stroke-width="1.4" stroke-linejoin="round"/>` +
    `<rect x="11.6" y="2.6" width="11.8" height="4.6" rx="1" fill="#c08a50" stroke="${O}" stroke-width="1.2"/><path d="M12 26 H30.6 V29 H18.6 L17.8 27.8 V29.4 H12Z" fill="#4a2c14" stroke="${O}" stroke-width="1.1" stroke-linejoin="round"/>` +
    `<path d="M12.6 15.4 H22.4" stroke="${GOLD}" stroke-width="2"/><path d="M8.4 9 H2.6 M8.4 16 H2.2 M8.4 23 H2.6" stroke="${O}" stroke-width="3.6" stroke-linecap="round"/><path d="M8.4 9 H2.6 M8.4 16 H2.2 M8.4 23 H2.6" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>`,
  gambeson: armor(
    '#3f6fc4',
    `<pattern id="p" width="3.6" height="32" patternUnits="userSpaceOnUse"><path d="M1.8 0 V32" stroke="#1f3f7a" stroke-width="0.9"/></pattern>`,
    `<path d="M16 3 V31" stroke="#f3ead6" stroke-width="1.5"/>` + [9, 14, 25].map((y) => `<circle cx="16" cy="${y}" r="1.1" fill="${GOLD}" stroke="${GOLD_D}" stroke-width="0.6"/>`).join('') + `<rect x="8" y="18.4" width="16" height="2.8" fill="#5a3517"/>`,
  ),
  spear: rot(40, spearV('leaf')),
  pikes: rot(-40, spearV('pike', 9)) + rot(40, spearV('pike', 9)),
  crossbow:
    bar('M3 14.5 Q16 4 29 14.5', '#6b4422', 2.4, 1) +
    `<rect x="14.4" y="9.5" width="3.2" height="21" rx="1.2" fill="${WOOD}" stroke="${O}" stroke-width="1.2"/>` +
    `<path d="M3.6 14.5 L16 19.5 L28.4 14.5" fill="none" stroke="#efe6cc" stroke-width="1"/>` +
    `<path d="M16 4.5 V19.5" stroke="${STEEL_L}" stroke-width="1.4"/>` +
    `<path d="M16 1.2 L18 5.5 H14Z" fill="${STEEL}" stroke="${STEEL_L}" stroke-width="0.8"/>` +
    `<path d="M17.6 22.5 Q20.5 24 19 27" fill="none" stroke="${O}" stroke-width="1.2" stroke-linecap="round"/>`,
  javelin: roundShield(10.5, 20.5, 8, '#a0602d', '#e0a866') + rot(38, javelinV()),
  javelins: rot(-36, javelinV()) + rot(36, javelinV()) + roundShield(16, 21.5, 7.5, '#a0602d', '#e0a866'),
  // Som halmhattsbonden på kartan: hatt med blått band, ljusblå krage över blå tunika, och yxan över axeln.
  villager:
    bar('M20.6 30.5 L27.2 7.6', WOOD, 1.8, 1) +
    `<path d="M24.6 6.4 L27.6 7.2 Q31.6 5.2 31.2 14.6 Q29 11.8 26 12.2 L23.2 11.4Z" fill="${STEEL}" stroke="${STEEL_L}" stroke-width="1.1" stroke-linejoin="round"/><path d="M30.2 8.4 Q30.8 10.6 30.4 12.6" fill="none" stroke="#fff" stroke-width="0.9" opacity="0.8"/>` +
    `<path d="M2.4 31.4 Q2.6 23.6 8 21.6 H20 Q25.4 23.6 25.6 31.4Z" fill="#3560bd" stroke="${O}" stroke-width="1.4" stroke-linejoin="round"/>` +
    `<path d="M10.6 17 H17.4 V22 H10.6Z" fill="#c98f63"/>` +
    `<path d="M6 21.4 Q10 19 11.2 20.4 Q14 23.6 16.8 20.4 Q18 19 22 21.4 Q23.6 24 22.4 25.4 Q14 29.4 5.6 25.4 Q4.4 24 6 21.4Z" fill="#7fa2ea" stroke="${O}" stroke-width="1.2" stroke-linejoin="round"/>` +
    `<path d="M8 11 V14.4 Q8.4 20.6 14 20.8 Q19.6 20.6 20 14.4 V11Z" fill="#e8b98f" stroke="${O}" stroke-width="1.2"/>` +
    `<path d="M8 11.4 H20 V13.2 Q14 14.8 8 13.2Z" fill="#a8733f" opacity="0.55"/>` +
    `<circle cx="11.4" cy="15" r="0.95" fill="${O}"/><circle cx="16.6" cy="15" r="0.95" fill="${O}"/><path d="M11.8 17.9 Q14 19.3 16.2 17.9" fill="none" stroke="${O}" stroke-width="0.9" stroke-linecap="round"/>` +
    `<ellipse cx="14" cy="9.8" rx="12.9" ry="3.7" fill="#e6c56c" stroke="${O}" stroke-width="1.3"/>` +
    `<path d="M7.6 9.2 Q7.6 1.2 14 1.2 Q20.4 1.2 20.4 9.2 Q14 11.6 7.6 9.2Z" fill="#f0d480" stroke="${O}" stroke-width="1.2"/>` +
    `<path d="M7.7 6.8 Q14 9 20.3 6.8 L20.4 9.2 Q14 11.6 7.6 9.2Z" fill="#3f6fd8" stroke="${O}" stroke-width="0.8"/>` +
    `<path d="M10.4 5.6 Q10.8 3.2 13 2.7" fill="none" stroke="#fff3c4" stroke-width="1.1" stroke-linecap="round"/>`,
  knight:
    `<path d="M16 4.8 C13 2 15.5 -0.5 20.5 0.8 C25.5 2 27.5 5 29.5 9.5 C25.5 6.2 21 4.4 16 4.8Z" fill="${RED}" stroke="${RED_D}" stroke-width="0.9"/>` +
    `<path d="M7.5 9 Q7.5 4.5 16 4.5 Q24.5 4.5 24.5 9 V25 Q16 30 7.5 25Z" fill="${STEEL}" stroke="${STEEL_L}" stroke-width="1.3"/>` +
    `<path d="M20.5 4.9 Q24.5 5.6 24.5 9 V25 Q22.6 26.4 20.5 27.2Z" fill="${STEEL_D}" opacity="0.5"/>` +
    `<rect x="14.8" y="4.8" width="2.4" height="22.8" fill="${STEEL_D}" stroke="${STEEL_L}" stroke-width="0.7"/>` +
    `<rect x="9" y="12.4" width="14" height="2.8" rx="0.9" fill="#1e2329"/>` +
    `<g fill="#1e2329"><circle cx="11" cy="19.5" r="0.8"/><circle cx="11" cy="22.5" r="0.8"/><circle cx="21" cy="19.5" r="0.8"/><circle cx="21" cy="22.5" r="0.8"/></g>`,
  monk:
    bar('M26.5 4 V30.5', WOOD, 1.5, 1) +
    `<path d="M16 3.5 C10.5 3.5 9.5 8 9.5 11.5 C9.5 14 8.5 16 7 19 L5.5 30.5 H26.5 L25 19 C23.5 16 22.5 14 22.5 11.5 C22.5 8 21.5 3.5 16 3.5Z" fill="#8b5a2b" stroke="${O}" stroke-width="1.2" stroke-linejoin="round"/>` +
    `<ellipse cx="16" cy="11.8" rx="4.3" ry="5.1" fill="#3a2414"/>` +
    `<ellipse cx="16" cy="13" rx="3" ry="3.5" fill="#e2b48c"/>` +
    `<path d="M9.2 20.5 Q16 23 22.8 20.5" fill="none" stroke="#e3c68a" stroke-width="1.3"/>` +
    `<path d="M16 21.8 V27.5" stroke="#e3c68a" stroke-width="1.2"/>` +
    `<circle cx="25.2" cy="17" r="1.6" fill="#e2b48c" stroke="${O}" stroke-width="0.8"/>`,
  // Murbräckorna: tak på hjul och en stock som sticker ut till höger. Hudar, plankor med järnhuvud, järnplåt med spets.
  ram:
    `<rect x="4" y="17.4" width="24" height="5" rx="2.4" fill="${WOOD_L}" stroke="${O}" stroke-width="1.2"/><path d="M25.2 17.6 V22.2" stroke="${WOOD_D}" stroke-width="1.6"/>` +
    `<rect x="3.6" y="22" width="19" height="3.6" rx="0.8" fill="${WOOD}" stroke="${O}" stroke-width="1.2"/>` +
    `<path d="M5.6 6.4 H18.6 L23.6 18.4 H1.4Z" fill="#8a5f38" stroke="${O}" stroke-width="1.4" stroke-linejoin="round"/>` +
    `<path d="M4 11.6 L9.4 12.6 L13.4 11.4 L20.6 12.4 M9.8 6.8 L9 18 M15.4 6.8 L16.8 18" fill="none" stroke="#5f3d20" stroke-width="1.1"/>` +
    smallWheel(8, 26.6, 3.8) + smallWheel(18.6, 26.6, 3.8),
  cappedRam:
    `<rect x="4" y="17.2" width="20" height="5" rx="1" fill="${WOOD_L}" stroke="${O}" stroke-width="1.2"/>` +
    `<path d="M22.6 16.2 H26.6 Q31 16.8 31 19.8 Q31 22.8 26.6 23.4 H22.6Z" fill="${STEEL}" stroke="${O}" stroke-width="1.3" stroke-linejoin="round"/><path d="M25 16.4 V23.2" stroke="${STEEL_D}" stroke-width="1.2"/>` +
    `<rect x="3.6" y="22" width="18" height="3.6" rx="0.8" fill="${WOOD}" stroke="${O}" stroke-width="1.2"/>` +
    `<path d="M5.6 6 H18 L22.6 18 H1.4Z" fill="${WOOD_L}" stroke="${O}" stroke-width="1.4" stroke-linejoin="round"/>` +
    `<path d="M4.6 9 H19.2 M3.4 12 H20.3 M2.4 15 H21.4" stroke="${WOOD_D}" stroke-width="1"/><path d="M8.2 6.4 L6.2 17.6 M15.6 6.4 L18 17.6" stroke="${STEEL_L}" stroke-width="1.7"/>` +
    smallWheel(7.6, 26.6, 3.8) + smallWheel(18, 26.6, 3.8),
  siegeRam:
    `<rect x="4" y="17.2" width="18" height="5" rx="1" fill="${WOOD_L}" stroke="${O}" stroke-width="1.2"/>` +
    `<path d="M21.4 15.4 L25 14.8 L31.4 19.7 L25 24.6 L21.4 24Z" fill="${STEEL}" stroke="${O}" stroke-width="1.3" stroke-linejoin="round"/><path d="M22 19.7 H30" stroke="${STEEL_D}" stroke-width="1.1"/>` +
    `<rect x="3.6" y="22" width="17.4" height="3.6" rx="0.8" fill="${WOOD}" stroke="${O}" stroke-width="1.2"/>` +
    `<path d="M5.6 5.6 H17.6 L22 18 H1.4Z" fill="${STEEL_D}" stroke="${O}" stroke-width="1.4" stroke-linejoin="round"/>` +
    `<path d="M3.8 11.4 H19.4 M9.4 6 L7.8 17.6 M14 6 L15.4 17.6" stroke="${STEEL_L}" stroke-width="1.2"/>` +
    [[7, 8.4], [11.6, 8.4], [16.2, 8.4], [5, 14.8], [11.6, 14.8], [18.4, 14.8]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="0.9" fill="#eef2f5"/>`).join('') +
    smallWheel(7.4, 26.6, 3.8) + smallWheel(17.6, 26.6, 3.8),
  mangonel:
    `<rect x="3" y="19" width="26" height="4" rx="1" fill="${WOOD}" stroke="${O}" stroke-width="1.2"/>` +
    bar('M15 19.5 L19 9.5 L23 19.5', WOOD, 2, 1.1) +
    bar('M21.5 19 L7 7', WOOD_L, 2.2, 1.2) +
    `<circle cx="21.5" cy="19.2" r="2" fill="#d9c08a" stroke="${O}" stroke-width="0.9"/>` +
    `<path d="M2.6 6.5 Q3 11 7.6 10.4 Q10.8 9.6 10.2 6Z" fill="${WOOD_D}" stroke="${O}" stroke-width="1.1" stroke-linejoin="round"/>` +
    `<circle cx="6.4" cy="4.8" r="2.7" fill="${STONE}" stroke="${STONE_D}" stroke-width="1"/>` +
    smallWheel(9, 25.5, 4.2) +
    smallWheel(23, 25.5, 4.2),
  scorpion:
    bar('M14 16.5 L7 30.5 M14 16.5 L21 30.5 M14 16.5 V30.5', WOOD_D, 1.6, 1) +
    `<rect x="3" y="12.5" width="22" height="3.6" rx="1" fill="${WOOD}" stroke="${O}" stroke-width="1.2"/>` +
    bar('M21 2.5 Q28.5 14.3 21 26', '#6b4422', 2.4, 1) +
    `<path d="M21.6 3.3 L9 14.3 L21.6 25.3" fill="none" stroke="#efe6cc" stroke-width="0.9"/>` +
    `<path d="M8 14.3 H28" stroke="${STEEL_L}" stroke-width="1.5"/>` +
    `<path d="M31.2 14.3 L27 12.2 V16.4Z" fill="${STEEL}" stroke="${STEEL_L}" stroke-width="0.8"/>` +
    `<path d="M9 14.3 L6.8 12 M9 14.3 L6.8 16.6" stroke="${RED}" stroke-width="1.3" stroke-linecap="round"/>`,
  dummy:
    `<rect x="8.5" y="28.2" width="15" height="2.8" rx="1" fill="${WOOD}" stroke="${O}" stroke-width="1"/>` +
    `<rect x="14.8" y="16" width="2.4" height="12.5" fill="${WOOD_D}" stroke="${O}" stroke-width="1"/>` +
    `<rect x="3.5" y="12.6" width="25" height="2.8" rx="1.3" fill="${WOOD}" stroke="${O}" stroke-width="1"/>` +
    `<rect x="9.5" y="10.5" width="13" height="12.5" rx="4" fill="#d9b45a" stroke="${O}" stroke-width="1.2"/>` +
    `<path d="M11 21.5 l1 -2 M21 21.5 l-1 -2 M12 12.5 l1 1.5" stroke="#a8822e" stroke-width="0.9"/>` +
    `<circle cx="16" cy="16.8" r="3.4" fill="#fff"/><circle cx="16" cy="16.8" r="2.4" fill="${RED}"/><circle cx="16" cy="16.8" r="1" fill="#fff"/>` +
    `<circle cx="16" cy="6.2" r="4.6" fill="#d9b45a" stroke="${O}" stroke-width="1.2"/>` +
    `<path d="M13.5 5.2 l1.6 1.6 M15.1 5.2 l-1.6 1.6 M16.9 5.2 l1.6 1.6 M18.5 5.2 l-1.6 1.6" stroke="${O}" stroke-width="0.8"/>` +
    `<rect x="13" y="10" width="6" height="1.6" fill="#8a6430" stroke="${O}" stroke-width="0.6"/>`,
  feudal: ageShield('#2f6db5', 'II'),
  castle: ageShield('#b03a2e', 'III'),
  imperial: ageShield('#6a3d9a', 'IV'),
  wheelbarrow:
    bar('M19 17.5 L30 13.5', WOOD_D, 1.4, 1) +
    bar('M18.5 19 L21 27', WOOD_D, 1.3, 1) +
    `<path d="M2.5 10.5 H23.5 L20.5 19 H8 Z" fill="${WOOD}" stroke="${O}" stroke-width="1.2" stroke-linejoin="round"/>` +
    `<path d="M4.5 14 H21.8" stroke="${WOOD_D}" stroke-width="0.9"/>` +
    smallWheel(8.5, 24.5, 5),
  handCart:
    bar('M20 17.5 L31 21', WOOD_D, 1.4, 1) +
    `<rect x="1.5" y="7" width="21" height="10.5" rx="1" fill="${WOOD}" stroke="${O}" stroke-width="1.2"/>` +
    `<path d="M2 10.5 H22 M2 14 H22" stroke="${WOOD_D}" stroke-width="0.9"/>` +
    `<rect x="1.5" y="5" width="21" height="2.4" rx="0.8" fill="${WOOD_L}" stroke="${O}" stroke-width="1"/>` +
    wheel(12, 22.5, 7.5, 3),
  heavyPlow:
    `<path d="M1.5 29 Q10 26 18 28.3 T31.5 27.5 V31.5 H1.5Z" fill="#7a5230"/>` +
    bar('M28.5 3 L19.5 18 M24.5 4 L17 17', WOOD, 1.3, 1) +
    bar('M4 13.5 L21 18', WOOD, 2, 1.2) +
    bar('M10 15.5 L11 24', STEEL, 1.2, 1) +
    `<path d="M13 18 L22 18.5 L23 23 Q19 26.5 11 26.5 L8.5 25.5 Q13 23 13 18Z" fill="${STEEL}" stroke="${STEEL_L}" stroke-width="1.1" stroke-linejoin="round"/>` +
    smallWheel(4.8, 20.5, 4),
  goldMining: pickaxeOre('gold'),
  stoneMining: pickaxeOre('stone'),
  goldShaft: shaftOre('gold'),
  stoneShaft: shaftOre('stone'),
  scaleMail: armor('#c9974a', SCALES('#6e4b1c')),
  chainMail: armor('#bfc8d1', RINGS('#55606b')),
  paddedArmor: armor(
    '#e6d6b2',
    `<pattern id="p" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0 0 L5 5 M5 0 L0 5" stroke="#a8926a" stroke-width="0.8"/></pattern>`,
  ),
  leatherArmor: armor(
    '#9a5f2e',
    `<pattern id="p" width="32" height="6" patternUnits="userSpaceOnUse"><path d="M0 3 H32" stroke="#e0b77a" stroke-width="0.7" stroke-dasharray="1.1 1.1"/></pattern>`,
    `<rect x="8" y="19.5" width="16" height="2.8" fill="#4a2a10"/><rect x="14.4" y="19" width="3.2" height="3.8" rx="0.5" fill="none" stroke="${GOLD}" stroke-width="1"/>`,
  ),
  scaleBarding: barding('#c9974a', SCALES('#6e4b1c')),
  chainBarding: barding('#bfc8d1', RINGS('#55606b')),
  damaskSteel:
    `<path d="M4 31 Q-0.5 23 5 17.5 Q5.5 21 8 21.5 Q6.5 14 12.5 9.5 Q12 14.5 15.5 16.5 Q17.5 13.5 17 10.5 Q23.5 16 21.5 23 Q24 22.5 24.5 20 Q28 26 24 31Z" fill="#e2601f" stroke="#7a2508" stroke-width="1"/>` +
    `<path d="M8.5 31 Q6 26 10 22 Q11 25 13.5 25 Q14 21 16.5 19.5 Q19.5 25 18.5 31Z" fill="${GOLD_L}"/>` +
    rot(
      40,
      `<path d="M13.6 21.5 V4.5 L16 0.6 L18.4 4.5 V21.5Z" fill="${STEEL}" stroke="${O}" stroke-width="1.3" stroke-linejoin="round"/>` +
        `<path d="M14.6 19.5 Q17.6 17.5 14.8 15.2 Q17.6 13 14.8 10.8 Q17.4 8.6 15 6.4 M17.4 19 Q15.2 17.2 17.5 14.9 Q15.2 12.8 17.5 10.4" fill="none" stroke="#5c6875" stroke-width="0.8"/>` +
        `<rect x="10.4" y="21.3" width="11.2" height="2.6" rx="1.1" fill="${GOLD}" stroke="${O}" stroke-width="1"/>` +
        `<rect x="14.7" y="23.8" width="2.6" height="5" fill="${WOOD_D}" stroke="${O}" stroke-width="0.9"/><circle cx="16" cy="29.8" r="1.7" fill="${GOLD}" stroke="${O}" stroke-width="0.9"/>`,
    ),
  // Harnesk: blanka plåtar med bröstkant, bukband och nitar.
  plateMail: armor(
    '#e3e9f0',
    `<pattern id="p" width="32" height="32" patternUnits="userSpaceOnUse"/>`,
    `<path d="M16 4 V20" stroke="#8b98a6" stroke-width="1.1"/><path d="M8 19.6 Q16 23 24 19.6 M8 23.4 Q16 26.6 24 23.4 M8 27 Q16 30 24 27" fill="none" stroke="#6b7886" stroke-width="1.2"/>` +
      `<path d="M10.5 8 Q9.6 13 11.5 17.5" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>` +
      `<path d="M10 5.5 Q16 11 22 5.5" fill="none" stroke="${GOLD}" stroke-width="1.5"/>`,
  ),
  plateBarding: barding(
    '#e3e9f0',
    `<pattern id="p" width="32" height="5.2" patternUnits="userSpaceOnUse" patternTransform="rotate(-24)"><path d="M0 0.6 H32" stroke="#6b7886" stroke-width="1.1"/><path d="M0 1.9 H32" stroke="#fff" stroke-width="0.8"/></pattern>`,
  ),
  // Armskena i läder: underarm med skena, spännen och bågsträngen bredvid.
  bracer:
    `<path d="M28.5 1.5 Q32.5 16 28.5 30.5" fill="none" stroke="${WOOD}" stroke-width="2"/><path d="M28.5 1.5 V30.5" stroke="#efe6cc" stroke-width="0.9"/>` +
    `<path d="M8.4 1.5 H16.4 Q18 4.5 17 7.5 L16.4 9 H8 Q6 5 8.4 1.5Z" fill="#e3b48c" stroke="${O}" stroke-width="1.2" stroke-linejoin="round"/>` +
    `<path d="M7.2 25.5 L8.6 31 H17 L18.4 25.5Z" fill="#e3b48c" stroke="${O}" stroke-width="1.2" stroke-linejoin="round"/>` +
    `<path d="M7 7.5 H17.6 L20 26 Q12.6 29 4.6 26Z" fill="#8a4f24" stroke="${O}" stroke-width="1.3" stroke-linejoin="round"/>` +
    `<path d="M10.8 9.5 H15.4 L16.6 24.6 Q12.8 25.8 9.4 24.6Z" fill="${STEEL}" stroke="${STEEL_L}" stroke-width="0.8"/>` +
    `<path d="M6.4 12.4 H18.3 M5.4 20.6 H19.3" stroke="#3d210c" stroke-width="2"/>` +
    `<g fill="none" stroke="${GOLD}" stroke-width="1"><rect x="11.2" y="10.9" width="3.4" height="3"/><rect x="11" y="19.1" width="3.6" height="3"/></g>`,
  brigandine: armor(
    '#8f2f33',
    `<pattern id="p" width="4.6" height="4.4" patternUnits="userSpaceOnUse"><circle cx="1.3" cy="1.2" r="0.85" fill="${GOLD_L}"/><circle cx="3.6" cy="3.4" r="0.85" fill="${GOLD_L}"/></pattern>`,
    `<path d="M16 3 V31" stroke="#4d1417" stroke-width="1.3"/>`,
  ),
  bodkinArrow: rot(
    45,
    bar('M16 9 V29.5', WOOD_L, 1.5, 1.1) +
      `<path d="M16 0.3 L17.5 9.5 H14.5Z" fill="${STEEL}" stroke="${STEEL_L}" stroke-width="0.8"/>` +
      `<rect x="14.9" y="9" width="2.2" height="2.6" fill="${STEEL_D}" stroke="${STEEL_L}" stroke-width="0.6"/>` +
      `<path d="M15.6 22 L12.2 25 V30.5 L15.6 27.5Z M16.4 22 L19.8 25 V30.5 L16.4 27.5Z" fill="${RED}" stroke="${RED_D}" stroke-width="0.7"/>`,
  ),
  mill: windmill(),
  lumber:
    `<path d="M5.5 18 V27.5 Q16 32 26.5 27.5 V18" fill="${WOOD_D}" stroke="${O}" stroke-width="1.2"/>` +
    `<path d="M9 21.5 V28.5 M14 22.5 V30 M19.5 22.5 V30 M23.5 21.5 V28.5" stroke="#5a3415" stroke-width="0.9"/>` +
    `<ellipse cx="16" cy="18" rx="10.5" ry="3.8" fill="#dcb47e" stroke="${O}" stroke-width="1.2"/>` +
    `<ellipse cx="16" cy="18" rx="6.2" ry="2.1" fill="none" stroke="#b08350" stroke-width="0.8"/>` +
    `<ellipse cx="16" cy="18" rx="2.4" ry="0.8" fill="none" stroke="#b08350" stroke-width="0.8"/>` +
    bar('M14.5 15 L27.5 3', WOOD, 1.8, 1.1) +
    `<path d="M8.2 9.3 L15.5 12.4 L15.8 18.2 L8.4 17 Q6.6 13.2 8.2 9.3Z" fill="${STEEL}" stroke="${STEEL_L}" stroke-width="1" stroke-linejoin="round"/>` +
    `<path d="M8.6 10.8 Q7.6 13.3 8.8 15.8" fill="none" stroke="#fff" stroke-width="0.8" opacity="0.7"/>`,
  mine:
    `<path d="M1 30 H31" stroke="${O}" stroke-width="1.6"/>` +
    nugget('5 13.5 Q6.5 8 10.5 8.6 L14 10.5 L15 13.5', 'stone') +
    nugget('20 13.5 L22 9.5 Q25.5 8 27 13.5', 'stone') +
    nugget('12.5 13.5 L14.5 7.5 Q18.5 4.5 21.5 8.5 L22.5 13.5', 'gold') +
    `<path d="M16 8 L18.5 7" stroke="${GOLD_L}" stroke-width="1.2" stroke-linecap="round"/>` +
    `<path d="M3.5 13 H28.5 L26 25.5 H6Z" fill="#7d6a55" stroke="${O}" stroke-width="1.2" stroke-linejoin="round"/>` +
    `<path d="M4.4 17.5 H27.6" stroke="${STEEL_D}" stroke-width="1.4"/>` +
    `<g fill="${O}"><circle cx="8" cy="21.5" r="0.7"/><circle cx="16" cy="21.5" r="0.7"/><circle cx="24" cy="21.5" r="0.7"/></g>` +
    smallWheel(10, 26.8, 2.9, '#555') +
    smallWheel(22, 26.8, 2.9, '#555'),
  market:
    `<rect x="5.5" y="9" width="2.2" height="12" fill="${WOOD_D}" stroke="${O}" stroke-width="0.9"/>` +
    `<rect x="24.3" y="9" width="2.2" height="12" fill="${WOOD_D}" stroke="${O}" stroke-width="0.9"/>` +
    `<path d="M3 4 H29 L30.5 11 H1.5Z" fill="#fff4e0" stroke="${O}" stroke-width="1.2" stroke-linejoin="round"/>` +
    `<path d="M7.3 4 H12.5 L12.7 11 H6.4Z M17.5 4 H22.7 L23.8 11 H18Z" fill="${RED}"/>` +
    `<path d="M1.5 11 Q3.8 14 6.4 11 Q9.5 14 12.7 11 Q15.4 14 18 11 Q20.9 14 23.8 11 Q27.2 14 30.5 11" fill="#fff4e0" stroke="${O}" stroke-width="1.1"/>` +
    `<path d="M3 4 H29 L30.5 11 H1.5Z" fill="none" stroke="${O}" stroke-width="1.2" stroke-linejoin="round"/>` +
    `<circle cx="10.5" cy="17.3" r="2.4" fill="${RED}" stroke="${O}" stroke-width="0.8"/>` +
    `<circle cx="15.8" cy="17.3" r="2.4" fill="${GOLD}" stroke="${O}" stroke-width="0.8"/>` +
    `<path d="M19 19.5 Q19.5 14.5 21.5 14.5 Q23.5 14.5 24 19.5Z" fill="#a0c060" stroke="${O}" stroke-width="0.8"/>` +
    `<rect x="4" y="19.5" width="24" height="10.5" rx="1" fill="${WOOD}" stroke="${O}" stroke-width="1.2"/>` +
    `<path d="M4.5 23 H27.5 M4.5 26.5 H27.5" stroke="${WOOD_D}" stroke-width="0.9"/>`,
  barracks:
    `<rect x="4" y="13" width="24" height="17.5" fill="#e0c896" stroke="${O}" stroke-width="1.2"/>` +
    `<path d="M4.6 28 H27.4" stroke="${WOOD}" stroke-width="2.4"/>` +
    `<path d="M1 14.5 L16 2 L31 14.5 L28.5 16.5 L16 6.5 L3.5 16.5Z" fill="#a0412d" stroke="${O}" stroke-width="1.2" stroke-linejoin="round"/>` +
    `<path d="M6 14.6 L16 6.6 L26 14.6Z" fill="${WOOD}" stroke="${O}" stroke-width="0.8"/>` +
    `<g transform="translate(3.6 7.2) scale(0.78)">${rot(-42, swordV())}${rot(42, swordV())}</g>`,
  archery:
    bar('M9.5 30.5 L13 21 M22.5 30.5 L19 21', WOOD_D, 1.6, 1) +
    `<circle cx="15" cy="14" r="11" fill="#f4ecd8" stroke="${O}" stroke-width="1.3"/>` +
    `<circle cx="15" cy="14" r="8" fill="${RED}"/><circle cx="15" cy="14" r="5" fill="#f4ecd8"/><circle cx="15" cy="14" r="2.4" fill="${RED}"/>` +
    bar('M16 13 L28.5 1.5', WOOD_L, 1.2, 0.9) +
    `<path d="M27 3 L25.5 0.3 M27 3 L29.7 4.5 M25 4.8 L23.5 2.1 M25 4.8 L27.7 6.3" stroke="${RED}" stroke-width="1.4" stroke-linecap="round"/>`,
  stable:
    `<path d="M9 28 L7.8 16.5 A8.2 8.2 0 0 1 24.2 16.5 L23 28" fill="none" stroke="${O}" stroke-width="7.6"/>` +
    `<path d="M9 28 L7.8 16.5 A8.2 8.2 0 0 1 24.2 16.5 L23 28" fill="none" stroke="#9aa3ad" stroke-width="5"/>` +
    `<path d="M9.2 26 L8.2 16.6 A7.8 7.8 0 0 1 12 10.2" fill="none" stroke="#d6dce2" stroke-width="1.1"/>` +
    `<g fill="${O}"><circle cx="8.5" cy="23" r="0.8"/><circle cx="8.3" cy="17.5" r="0.8"/><circle cx="10.8" cy="11.6" r="0.8"/><circle cx="21.2" cy="11.6" r="0.8"/><circle cx="23.7" cy="17.5" r="0.8"/><circle cx="23.5" cy="23" r="0.8"/></g>`,
  blacksmith:
    `<rect x="9.5" y="26.5" width="13" height="5" fill="${WOOD_D}" stroke="${O}" stroke-width="1.2"/>` +
    `<path d="M3 14 H22 Q25 14 29.5 12.5 Q27.5 17 22 17.5 L20 18.5 V22 L24 25 V27.5 H8 V25 L12 22 V18.5 L8 17.5 Q4.5 16.5 3 14Z" fill="#4c535b" stroke="#1f2326" stroke-width="1.2" stroke-linejoin="round"/>` +
    `<path d="M4 14.7 H22" stroke="#8d98a3" stroke-width="1.1"/>` +
    bar('M12.5 6 L27 11.5', WOOD, 1.8, 1.1) +
    `<path d="M10.5 0.6 L14.9 2.2 L11.7 10.6 L7.3 9Z" fill="${STEEL}" stroke="${STEEL_L}" stroke-width="1" stroke-linejoin="round"/>`,
  siegeWorkshop:
    wheel(13.5, 18.5, 10, 4) +
    bar('M7 30.5 L24.5 9', WOOD, 1.8, 1.1) +
    `<path d="M20.6 5.9 L23.8 1.9 L31.5 8.2 L28.3 12.2Z" fill="${WOOD_D}" stroke="${O}" stroke-width="1.2" stroke-linejoin="round"/>` +
    `<path d="M20.6 5.9 L23.8 1.9 M28.3 12.2 L31.5 8.2" stroke="${STEEL_D}" stroke-width="1.6"/>`,
  tower:
    `<path d="M16 1 V8" stroke="${O}" stroke-width="1"/><path d="M16 1 L22 2.8 L16 4.6Z" fill="${RED}" stroke="${RED_D}" stroke-width="0.7"/>` +
    `<path d="M10 30.5 L11.5 11 H20.5 L22 30.5Z" fill="${STONE}" stroke="${O}" stroke-width="1.2" stroke-linejoin="round"/>` +
    `<path d="M11.2 15.5 H20.8 M10.9 20 H21.1 M10.5 25 H21.5 M14 11 V15.5 M18.5 15.5 V20 M13 20 V25 M17 25 V30.5" stroke="${STONE_D}" stroke-width="0.8"/>` +
    `<rect x="8.5" y="8" width="15" height="3.5" fill="${STONE}" stroke="${O}" stroke-width="1.1"/>` +
    `<g fill="${STONE}" stroke="${O}" stroke-width="1"><rect x="8.5" y="4.5" width="3.6" height="3.5"/><rect x="19.9" y="4.5" width="3.6" height="3.5"/></g>` +
    `<rect x="15.2" y="15.8" width="1.6" height="4.6" rx="0.6" fill="${O}"/>` +
    `<path d="M14 30.5 V27 Q16 24.5 18 27 V30.5Z" fill="${WOOD_D}" stroke="${O}" stroke-width="0.8"/>`,
  stoneWall:
    `<rect x="1" y="12" width="30" height="17.5" fill="${STONE}" stroke="${O}" stroke-width="1.2"/>` +
    `<g fill="${STONE}" stroke="${O}" stroke-width="1"><rect x="1" y="7" width="4.6" height="5"/><rect x="9.5" y="7" width="4.6" height="5"/><rect x="18" y="7" width="4.6" height="5"/><rect x="26.4" y="7" width="4.6" height="5"/></g>` +
    `<path d="M1.6 17.8 H30.4 M1.6 23.6 H30.4 M8 12.5 V17.8 M16 12.5 V17.8 M24 12.5 V17.8 M4 17.8 V23.6 M12 17.8 V23.6 M20 17.8 V23.6 M28 17.8 V23.6 M8 23.6 V29 M16 23.6 V29 M24 23.6 V29" stroke="${STONE_D}" stroke-width="0.9"/>` +
    `<rect x="1" y="26" width="30" height="3.5" fill="#000" opacity="0.1"/>`,
  gate:
    `<rect x="1.5" y="9" width="29" height="20.5" fill="${STONE}" stroke="${O}" stroke-width="1.2"/>` +
    `<g fill="${STONE}" stroke="${O}" stroke-width="1"><rect x="1.5" y="4.5" width="4.4" height="4.5"/><rect x="9.6" y="4.5" width="4.4" height="4.5"/><rect x="18" y="4.5" width="4.4" height="4.5"/><rect x="26.1" y="4.5" width="4.4" height="4.5"/></g>` +
    `<path d="M2 14 H9.5 M22.5 14 H30 M2 19.5 H8.6 M23.4 19.5 H30 M2 25 H8.6 M23.4 25 H30 M5.5 9.5 V14 M26.5 9.5 V14 M4.5 14 V19.5 M27.5 14 V19.5 M5.5 19.5 V25 M26.5 19.5 V25" stroke="${STONE_D}" stroke-width="0.9"/>` +
    `<path d="M9.5 29.5 V19 Q16 11 22.5 19 V29.5Z" fill="#2a211a" stroke="${O}" stroke-width="1.1"/>` +
    `<path d="M12 16.5 V29.5 M14.7 14.8 V29.5 M17.3 14.8 V29.5 M20 16.5 V29.5 M10 20.5 H22 M10 25 H22" stroke="#8a7a62" stroke-width="1.1"/>`,
  palisadeGate:
    stake(0.8, 2.5, '#b07a3e') + stake(6.1, 1.2, '#c08848') + stake(20.4, 1, '#c08848') + stake(25.7, 2.6, '#b07a3e') +
    `<g stroke="#4a2c10" stroke-width="1.1" fill="#8a5a28"><rect x="0.4" y="11.5" width="11.6" height="3.2" rx="1"/><rect x="0.4" y="20.5" width="11.6" height="3.2" rx="1"/>` +
    `<rect x="20" y="11.5" width="11.6" height="3.2" rx="1"/><rect x="20" y="20.5" width="11.6" height="3.2" rx="1"/></g>` +
    `<rect x="11.6" y="8.5" width="8.8" height="19.5" fill="#9a6a34" stroke="#4a2c10" stroke-width="1.1"/>` +
    `<path d="M16 8.5 V28 M13.8 9 V27.5 M18.2 9 V27.5" stroke="#6b4422" stroke-width="0.8"/>` +
    `<path d="M12 11 H20 M12 25.5 H20 M12.3 25.2 L19.7 11.3" stroke="#5a3415" stroke-width="1.6"/>` +
    `<rect x="10.4" y="5.2" width="11.2" height="3.4" rx="1" fill="#8a5a28" stroke="#4a2c10" stroke-width="1.1"/>`,
  townCenter:
    // Fana, övre hall med blått tak, brett nedre tak i trä och en öppen stolphall på stenfot (som modellen på kartan).
    `<path d="M16 0.6 V6" stroke="${O}" stroke-width="1.2" stroke-linecap="round"/><path d="M16.4 0.7 L23 2.3 L16.4 4.1Z" fill="${GOLD}" stroke="${GOLD_D}" stroke-width="0.7" stroke-linejoin="round"/>` +
    `<rect x="9.5" y="11.5" width="13" height="5.5" fill="#f0dfb8" stroke="${O}" stroke-width="1.1"/>` +
    `<path d="M12.8 12 V16.5 M19.2 12 V16.5" stroke="${WOOD_D}" stroke-width="1.2"/>` +
    `<path d="M11.8 5 H20.2 L25.6 12.4 H6.4Z" fill="#3f6fc4" stroke="${O}" stroke-width="1.3" stroke-linejoin="round"/>` +
    `<path d="M12.6 6 H15 L11 11.6 H8.4Z" fill="#7fa6ea" opacity="0.75"/>` +
    `<rect x="4.2" y="22" width="23.6" height="7" fill="#4a2f18"/>` +
    `<path d="M12.4 29 V24.6 Q16 21.8 19.6 24.6 V29Z" fill="#f6c667" stroke="${O}" stroke-width="0.9"/>` +
    `<g fill="${WOOD}" stroke="${O}" stroke-width="1"><rect x="3.4" y="21.5" width="2.8" height="7.6"/><rect x="9.2" y="21.5" width="2.8" height="7.6"/><rect x="20" y="21.5" width="2.8" height="7.6"/><rect x="25.8" y="21.5" width="2.8" height="7.6"/></g>` +
    `<path d="M7.4 16 H24.6 L31 22.6 H1Z" fill="${WOOD_L}" stroke="${O}" stroke-width="1.3" stroke-linejoin="round"/>` +
    `<path d="M10.6 16.6 L7.2 22 M16 16.6 V22 M21.4 16.6 L24.8 22" stroke="${WOOD}" stroke-width="1"/>` +
    `<rect x="1.6" y="28.8" width="28.8" height="2.6" rx="0.6" fill="${STONE}" stroke="${O}" stroke-width="1.1"/>`,
  relic:
    `<rect x="14.9" y="1.5" width="2.2" height="7.5" fill="${GOLD}" stroke="${GOLD_D}" stroke-width="0.8"/>` +
    `<rect x="12.3" y="3.6" width="7.4" height="2.2" fill="${GOLD}" stroke="${GOLD_D}" stroke-width="0.8"/>` +
    `<path d="M3.5 15.5 L8 9 H24 L28.5 15.5Z" fill="${GOLD_L}" stroke="${GOLD_D}" stroke-width="1.2" stroke-linejoin="round"/>` +
    `<rect x="5" y="15.5" width="22" height="12" rx="0.8" fill="${GOLD}" stroke="${GOLD_D}" stroke-width="1.2"/>` +
    `<path d="M11.5 16 V27 M20.5 16 V27" stroke="${GOLD_D}" stroke-width="0.9"/>` +
    `<circle cx="16" cy="21.5" r="2.6" fill="${RED}" stroke="${GOLD_D}" stroke-width="0.8"/>` +
    `<circle cx="8.2" cy="21.5" r="1.5" fill="#2f6db5" stroke="${GOLD_D}" stroke-width="0.6"/>` +
    `<circle cx="23.8" cy="21.5" r="1.5" fill="#2f6db5" stroke="${GOLD_D}" stroke-width="0.6"/>` +
    `<rect x="6" y="27.5" width="3" height="2.5" fill="${GOLD_D}"/><rect x="23" y="27.5" width="3" height="2.5" fill="${GOLD_D}"/>`,
};

const svgUrl = (s: string) => `url("data:image/svg+xml;utf8,${encodeURIComponent(s)}")`;

/** Tecknet som byts, klassen och bilden (bredd, höjd och lodrät förskjutning i em). */
interface IconDef {
  glyph: string;
  cls: string;
  url: string;
  w: number;
  h: number;
  v: number;
}

const ICONS: IconDef[] = [
  { glyph: '🪙', cls: 'gold-icon', url: svgUrl(BAR_SVG), w: 1.2, h: 0.95, v: -0.1 },
  { glyph: '🚧', cls: 'palisade-icon', url: svgUrl(PALISADE_SVG), w: 1.1, h: 1.05, v: -0.15 },
  ...(Object.keys(DRAWN) as IconName[]).map((k) => ({
    glyph: ICON[k],
    cls: `ic-${k}`,
    url: svgUrl(svg(DRAWN[k])),
    w: 1.2,
    h: 1.2,
    v: -0.22,
  })),
];

/** Bilden för ett tecken (för galleriet och tester). */
export function iconUrl(glyph: string): string | null {
  return ICONS.find((i) => i.glyph === glyph)?.url ?? null;
}

const SKIP = `.ic, input, textarea, script, style, option`;

function injectStyle(): void {
  const style = document.createElement('style');
  style.textContent =
    `.ic { display: inline-block; background-position: center; background-size: contain; background-repeat: no-repeat; }\n.ic > span { display: none; }\n` +
    ICONS.map((i) => `.${i.cls} { width: ${i.w}em; height: ${i.h}em; vertical-align: ${i.v}em; background-image: ${i.url}; }`).join('\n');
  document.head.appendChild(style);
}

const hasGlyph = (text: string) => ICONS.some((i) => text.includes(i.glyph));

/** Byt tecknen i en textnod mot ikonerna (om den inte redan sitter i en). */
function wrapText(node: Text): void {
  const parent = node.parentElement;
  if (!parent || parent.closest(SKIP)) return;
  const text = node.data;
  if (!hasGlyph(text)) return;
  const frag = document.createDocumentFragment();
  let rest = text;
  while (rest) {
    // Nästa tecken som ska bytas (det som kommer först i texten).
    let at = -1;
    let icon = ICONS[0];
    for (const i of ICONS) {
      const k = rest.indexOf(i.glyph);
      if (k >= 0 && (at < 0 || k < at)) {
        at = k;
        icon = i;
      }
    }
    if (at < 0) {
      frag.appendChild(document.createTextNode(rest));
      break;
    }
    if (at > 0) frag.appendChild(document.createTextNode(rest.slice(0, at)));
    const el = document.createElement('span');
    el.className = `ic ${icon.cls}`;
    const hidden = document.createElement('span');
    hidden.textContent = icon.glyph;
    el.appendChild(hidden);
    frag.appendChild(el);
    rest = rest.slice(at + icon.glyph.length);
  }
  parent.replaceChild(frag, node);
}

function scan(root: Node): void {
  if (root.nodeType === Node.TEXT_NODE) {
    wrapText(root as Text);
    return;
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const found: Text[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if (hasGlyph((n as Text).data)) found.push(n as Text);
  for (const t of found) wrapText(t);
}

/** Startar bytet för allt under roten, också text som skrivs senare. */
export function installIcons(root: HTMLElement = document.body): void {
  injectStyle();
  scan(root);
  new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'characterData') scan(r.target);
      else for (const n of r.addedNodes) scan(n);
    }
  }).observe(root, { childList: true, subtree: true, characterData: true });
}
