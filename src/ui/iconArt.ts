// Teckningarna som ersätter emojis och typsnittstecken i gränssnittet: resurser, värden, ordrar, knappar,
// hållningar, djur och stridslabbet. Samma stil som i icons.ts: ruta 32 × 32, mörk kontur, platta färger
// och en ljus dager. Få och stora former, för de flesta visas i 14–24 px.

import type { IconName } from '../sim/icons';
import { GOLD, GOLD_D, GOLD_L, HORSE, O, RED, RED_D, STEEL, STEEL_D, STEEL_L, STONE, STONE_D, WOOD, WOOD_D, WOOD_L, bar, f, rot, swordV } from './iconKit';

const SKIN = '#e8bd94';
const CREAM = '#f7eeda';
const BLUE = '#3f6fc4';
const BLUE_L = '#86abea';
const GREEN = '#6fa544';
const GREEN_D = '#3f6a24';
const STRAW = '#e3c069';
const EARTH = '#8a6238';

/** Yta med kontur. */
const p = (d: string, fill: string, line = O, w = 1.3) => `<path d="${d}" fill="${fill}" stroke="${line}" stroke-width="${w}" stroke-linejoin="round"/>`;
/** Streck utan kontur. */
const l = (d: string, color: string, w = 1) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const c = (x: number, y: number, r: number, fill: string, line = O, w = 1.3) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${line}" stroke-width="${w}"/>`;
const e = (x: number, y: number, rx: number, ry: number, fill: string, line = O, w = 1.3) =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${line}" stroke-width="${w}"/>`;
const r = (x: number, y: number, w: number, h: number, fill: string, rx = 0, line = O, sw = 1.3) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${line}" stroke-width="${sw}"/>`;
const dot = (x: number, y: number, rad: number, fill = O) => `<circle cx="${x}" cy="${y}" r="${rad}" fill="${fill}"/>`;
const at = (x: number, y: number, s: number, body: string) => `<g transform="translate(${x} ${y}) scale(${s})">${body}</g>`;
const turn = (deg: number, x: number, y: number, body: string) => `<g transform="rotate(${deg} ${x} ${y})">${body}</g>`;
/** Spegla i sidled. */
const flip = (body: string) => `<g transform="translate(32 0) scale(-1 1)">${body}</g>`;

/** Sköld med spets nedtill. */
const shield = (fill: string, light: string) =>
  p('M16 2.5 Q21 5 27.5 5 V15 C27.5 22.5 22 27.5 16 30.5 C10 27.5 4.5 22.5 4.5 15 V5 Q11 5 16 2.5Z', STEEL, STEEL_L, 1.4) +
  `<path d="M16 6 Q20 7.8 24.5 8 V15 C24.5 20.6 20.6 24.6 16 27 C11.4 24.6 7.5 20.6 7.5 15 V8 Q12 7.8 16 6Z" fill="${fill}"/>` +
  `<path d="M16 6 V27 C11.4 24.6 7.5 20.6 7.5 15 V8 Q12 7.8 16 6Z" fill="${light}" opacity="0.45"/>`;

/** Stock med årsringar mot betraktaren; stammen går snett bakåt. */
function log(x: number, y: number, rad: number, dx: number, dy: number): string {
  const n = Math.hypot(dx, dy);
  const nx = (-dy / n) * rad;
  const ny = (dx / n) * rad;
  const pt = (a: number, b: number) => `${f(a)} ${f(b)}`;
  return (
    p(`M${pt(x + nx, y + ny)} L${pt(x + dx + nx, y + dy + ny)} A${rad} ${rad} 0 0 0 ${pt(x + dx - nx, y + dy - ny)} L${pt(x - nx, y - ny)}Z`, WOOD_D) +
    l(`M${pt(x + dx * 0.45 - nx * 0.35, y + dy * 0.45 - ny * 0.35)} L${pt(x + dx * 0.95 - nx * 0.35, y + dy * 0.95 - ny * 0.35)}`, '#a56d38', 1.3) +
    c(x, y, rad, '#efcf98') +
    `<circle cx="${x}" cy="${y}" r="${f(rad * 0.5)}" fill="none" stroke="${WOOD}" stroke-width="1.1"/>`
  );
}

/** Överkropp med huvud; hår eller huva i egen färg. */
const bust = (tunic: string, hood: string) =>
  p('M3.5 30 C3.5 22.5 8 20 14 20 C20 20 24.5 22.5 24.5 30Z', tunic) +
  c(14, 13, 6.2, SKIN) +
  p('M7.3 14 C6 6.5 9.5 4.5 14 4.5 C18.5 4.5 22 6.5 20.7 14 C18.5 10.6 9.5 10.6 7.3 14Z', hood);

/** Rund pil: en båge och en spets. */
const arcArrow = (color: string) => bar('M7 18.5 A9.2 9.2 0 1 1 13.5 25', color, 3, 1.3) + p('M2 17.5 L7.5 24.5 L12.2 16.5Z', color);

const arrowUp = (fill: string, line: string) => p('M16 3 L28.5 16.5 H21 V28.5 H11 V16.5 H3.5Z', fill, line, 1.6);

/** Pil på höjden med röda fjädrar. */
const arrowV = () =>
  bar('M16 8 V28', WOOD_L, 1.6, 1.1) +
  p('M16 1 L19 9 H13Z', STEEL, STEEL_L, 1) +
  p('M15.4 21 L11.8 24 V30 L15.4 27Z M16.6 21 L20.2 24 V30 L16.6 27Z', RED, RED_D, 0.8);

const horseHead = (coat: string, mane: string) =>
  p('M20.5 6 L21.8 0.8 L24.3 5.2Z', coat, O, 1.1) +
  p(HORSE, coat) +
  p('M22 4.5 C27 4 31.5 10 31 21 L27.5 23.5 L28 17 L25 17.5 L26 12 L23 11.5Z', mane, O, 1) +
  l('M9 13.5 L13.2 20 M13.8 9.5 L18 19.5 M11 17 L16 14.5', WOOD_D, 1.4) +
  dot(17.6, 11.2, 1.3) +
  dot(5.8, 19.6, 0.9);

/** Hammare på höjden. */
const hammerV = () => bar('M16 10 V30', WOOD, 2.6, 1.2) + p('M7.5 3 H22 L25.5 5.8 V8.5 L22 11.5 H7.5 Q6.5 7 7.5 3Z', STEEL, STEEL_L, 1.3) + l('M9.5 5.4 H21', '#fff', 1.2);

/** Yxa på höjden: ett eller två blad. */
const axeV = (blades: 1 | 2) => {
  const blade = p('M17 6 L25 2.2 Q30 9.5 25 17 L17 13Z', STEEL, STEEL_L, 1.3) + l('M25.2 4.6 Q28 9.5 25.2 14.6', '#fff', 1.3);
  return (blades === 2 ? flip(blade) : '') + bar('M16 3.5 V30', WOOD, 2.6, 1.2) + blade + (blades === 1 ? r(13.4, 6.4, 5, 6.4, STEEL_D, 0.6, STEEL_L, 1) : r(13, 6.4, 6, 6.4, STEEL_D, 0.6, STEEL_L, 1));
};

/** Kryss med runda ändar. */
const cross = (color: string) => bar('M7.5 7.5 L24.5 24.5 M24.5 7.5 L7.5 24.5', color, 4.2, 1.5);

/** Pilen i stridslabbets terrängverktyg. */
const small = (d: string, fill: string) => p(d, fill, O, 1.2);

const teamShield = (fill: string, light: string) =>
  p('M4 4 H28 V15 C28 22.5 22 27.5 16 30.5 C10 27.5 4 22.5 4 15Z', fill, O, 1.8) + `<path d="M6 6 H16 V28 C11 25.4 6 21 6 15Z" fill="${light}" opacity="0.6"/>`;

/** Svängd vimpel på stång. */
const banner = (x: number, fill: string) => bar(`M${x} 30 V3`, WOOD, 1.8, 1.1) + p(`M${x + 1.4} 4 H${x + 13} L${x + 9.6} 9 L${x + 13} 14 H${x + 1.4}Z`, fill);

export const ART = {
  // ---- Resurser ----
  food:
    bar('M18.5 18.5 L25 25', CREAM, 3.6, 1.3) +
    c(24.6, 28, 2.5, CREAM) + c(28, 24.6, 2.5, CREAM) + `<path d="M22 22 L26.5 26.5" stroke="${CREAM}" stroke-width="3.6"/>` +
    p('M4.5 7 C8.5 1.5 17 1.8 21.3 7.6 C24.8 12.4 24.2 18.6 21.4 21.4 C18.6 24.2 11.8 23.8 7 19.8 C2 15.6 1.5 11 4.5 7Z', '#b4532c') +
    l('M7 11 C8.5 7.3 12 5.8 15 6.6', '#f0a070', 2.4) +
    l('M12 19.4 C15 20.8 18 20.6 19.6 19', '#7f3318', 1.4),
  wood: log(12.5, 13, 5, 12, -6) + log(8, 22.5, 5, 12, -6) + log(18, 24.5, 5, 10, -5),
  gold:
    // Guldtacka snett ovanifrån.
    p('M8 10 H24 L29 22 H3Z', GOLD, GOLD_D, 1.2) +
    `<path d="M8 10 H24 L26 15 H6Z" fill="${GOLD_L}"/>` +
    p('M3 22 H29 V25 H3Z', '#b8860b', GOLD_D, 1.2) +
    l('M10 12 H17', '#fff6c8', 1.6),
  stone:
    p('M15.5 27.5 L17 17 L23 12.5 L29 17.5 L30.5 27.5Z', '#9a958b') +
    `<path d="M17.6 17.3 L23 13.4 L24.4 20 L18 21.6Z" fill="#c2bdb3"/>` +
    p('M1.8 28.5 L4 15 L11 7 L18.5 11.5 L21 28.5Z', STONE) +
    `<path d="M4.9 15.4 L11.1 8.2 L13 17.4 L5 20.6Z" fill="#dcd8cf"/>` +
    l('M13 17.4 L18 12.2 M13 17.4 L14.4 28', STONE_D, 1.1),

  // ---- Värden ----
  health:
    p('M16 28.8 C4.5 20.2 2 14.8 3 10 C4.2 4.2 12.4 2.8 16 9.2 C19.6 2.8 27.8 4.2 29 10 C30 14.8 27.5 20.2 16 28.8Z', '#d23a2c', RED_D, 1.5) +
    l('M7.2 12.6 Q7 9 10.4 8.4', '#ffb3a4', 2.4),
  attack: at(-4.5, -4.5, 1.28, rot(-45, swordV()) + rot(45, swordV())),
  armor: shield(BLUE, BLUE_L) + `<path d="M16 6 V27 M7.5 14 H24.5" stroke="${GOLD}" stroke-width="2"/>`,
  range:
    // Pil över en mätsticka.
    bar('M4 11 H24', WOOD_L, 2, 1.2) +
    p('M31 11 L22.5 6 V16Z', STEEL, STEEL_L, 1.2) +
    p('M9 9.8 L6 5.5 H1 L4 9.8Z M9 12.2 L6 16.5 H1 L4 12.2Z', RED, RED_D, 1) +
    r(1, 20.6, 30, 9, '#f0dfb0', 1) + l('M6 21.4 V25 M11 21.4 V27 M16 21.4 V25 M21 21.4 V27 M26 21.4 V25', O, 1.5),
  arrows: rot(45, at(-3.4, 5.4, 0.74, arrowV()) + at(11.8, 5.4, 0.74, arrowV()) + at(3, -0.6, 0.8, arrowV())),
  hourglass:
    p('M8 5 H24 C24 12 19 13.5 19 16 C19 18.5 24 20 24 27 H8 C8 20 13 18.5 13 16 C13 13.5 8 12 8 5Z', '#e9f1f4') +
    `<path d="M10.5 9.5 H21.5 C20.4 12.4 17.2 13.6 16 15.6 C14.8 13.6 11.6 12.4 10.5 9.5Z M9.8 26 C10.4 22.6 14 21.6 16 20 C18 21.6 21.6 22.6 22.2 26Z" fill="${STRAW}"/>` +
    l('M16 15 V21', '#c99a34', 1.2) +
    r(5.5, 1.8, 21, 3.6, WOOD, 1.2) + r(5.5, 26.6, 21, 3.6, WOOD, 1.2),
  speed:
    l('M1.5 9 H8 M0.8 15 H7 M1.5 21 H6.5', O, 2) +
    p('M11.5 3 H21 L21.5 15.5 C22 18.5 29.5 18.5 30.5 23.5 V26 H10.5 L11.5 17Z', '#a5682f') +
    p('M10.2 26 H30.6 V29 H10.2Z', '#4a2c14') +
    r(10.6, 2, 11.2, 4, WOOD_L, 1.2) +
    l('M16 11 H21 M16 14.5 H21.4', CREAM, 1.3),
  sight:
    p('M1.2 16 Q16 1.5 30.8 16 Q16 30.5 1.2 16Z', '#fffaf0', O, 1.8) +
    c(16, 16, 6.6, '#3f86c4', O, 1.4) + dot(16, 16, 3.2, '#1b1410') + dot(18.3, 13.6, 1.5, '#fff'),
  carry:
    p('M11 9.5 C2.5 16 1.5 29.5 8 29.5 H24 C30.5 29.5 29.5 16 21 9.5Z', '#cfa468') +
    p('M11 9.5 L7.6 3.2 Q12 5.2 16 3 Q20 5.2 24.4 3.2 L21 9.5Z', '#e2c08a') +
    l('M10.5 9.8 H21.5', RED, 2.4) +
    l('M7.6 19 Q7 24 9.4 26.4', '#efd6a8', 1.8),
  population: at(10.5, -1.5, 0.82, bust(BLUE, '#5b3a1e')) + at(-0.8, 2.6, 0.94, bust('#a8482f', '#d9a441')),

  // ---- Enheter och djur ----
  villager:
    p('M4 31 C4 24 8.5 21.5 16 21.5 C23.5 21.5 28 24 28 31Z', '#4f7d9e') +
    p('M12 21.5 L16 27 L20 21.5Z', CREAM, O, 1) +
    c(16, 15.4, 6.4, SKIN) +
    dot(13.6, 15.8, 0.9) + dot(18.4, 15.8, 0.9) + l('M13.8 18.8 Q16 20.4 18.2 18.8', O, 1) +
    p('M9.4 10.5 C9.4 4 12.5 1.8 16 1.8 C19.5 1.8 22.6 4 22.6 10.5Z', STRAW) +
    e(16, 11, 13, 3, STRAW) + l('M9.8 8.6 Q16 10.6 22.2 8.6', RED, 1.8),
  swordsman:
    rot(42, at(-0.6, -0.8, 1.04, swordV())) +
    c(10.6, 21.4, 8.6, '#a8642f', O, 1.4) + `<circle cx="10.6" cy="21.4" r="6" fill="none" stroke="#e0a866" stroke-width="1.6"/>` + c(10.6, 21.4, 2.4, STEEL, STEEL_L, 1),
  longswordsman:
    // Bandad sköld i rött och stål med ett långt svärd över.
    at(-1.2, 1.6, 0.92, p('M16 2.5 Q22 5 28 5 V15 C28 22.5 22 27.5 16 30.5 C10 27.5 4 22.5 4 15 V5 Q10 5 16 2.5Z', RED, O, 1.6) + l('M16 4.6 V28 M5.4 13.4 H26.6', STEEL, 2.8) + l('M7.4 8 V11', '#f08a7c', 1.8)) +
    rot(45, at(-2.4, -2.4, 1.15, swordV())),
  archer:
    rot(-45,
      l('M12 2 L6.5 16 L12 30', CREAM, 1.2) +
      bar('M12 2 C15 5 22 9 22 16 C22 23 15 27 12 30', WOOD, 2.6, 1.2) +
      bar('M5 16 H25', WOOD_L, 1.5, 1) + p('M31 16 L24 12.8 V19.2Z', STEEL, STEEL_L, 1) +
      p('M8.5 15 L6 11.8 H2.4 L4.8 15Z M8.5 17 L6 20.2 H2.4 L4.8 17Z', RED, RED_D, 0.8)),
  scout: horseHead('#a8683a', '#4a2c14'),
  lightCavalry:
    bar('M4.5 31 L15 1.5', WOOD_L, 1.7, 1.1) + p('M15.8 0.5 L16.6 6 L12.4 4.6Z', STEEL, STEEL_L, 0.9) +
    p('M12.4 6.6 L1.5 5.6 L4.4 9.4 L0.6 12.6 L10.2 13Z', RED, RED_D, 1) +
    at(4.6, 5, 0.84, horseHead('#d9d2c6', '#8d867a')),
  sheep:
    bar('M12 22 V29 M22 22 V29', '#4a3c32', 2, 1) +
    `<g fill="${CREAM}" stroke="${O}" stroke-width="2.8"><circle cx="13" cy="12.5" r="5"/><circle cx="19.5" cy="11.5" r="5.4"/><circle cx="25" cy="15" r="4.8"/><circle cx="24" cy="20" r="4.6"/><circle cx="17.5" cy="20.5" r="5"/><circle cx="12" cy="18.5" r="4.6"/></g>` +
    `<g fill="${CREAM}"><circle cx="13" cy="12.5" r="5"/><circle cx="19.5" cy="11.5" r="5.4"/><circle cx="25" cy="15" r="4.8"/><circle cx="24" cy="20" r="4.6"/><circle cx="17.5" cy="20.5" r="5"/><circle cx="12" cy="18.5" r="4.6"/><rect x="12" y="12" width="12" height="9"/></g>` +
    l('M17 13.5 Q19 15.5 21 13.5 M19.5 18.5 Q21.5 20.5 23.5 18.5', '#cdbf9f', 1.4) +
    p('M3.5 12 C6 9 11 10.5 11.5 14 C12 18 9.5 22 6 21.5 C2.5 21 1.8 15 3.5 12Z', '#5a483c') +
    p('M9.5 11.5 L14.2 10.4 L12.4 14.8Z', '#5a483c', O, 1.1) + dot(6.4, 15, 1.1, '#fff'),
  deer:
    bar('M12.5 13 C9 11 5.5 9 5 2.5 M7.6 9.2 L2.4 7 M10 11.6 L10.6 5 M19.5 13 C23 11 26.5 9 27 2.5 M24.4 9.2 L29.6 7 M22 11.6 L21.4 5', '#d9b98a', 1.8, 1) +
    p('M11 15.5 L4 13.4 Q4.8 18.6 11 19Z M21 15.5 L28 13.4 Q27.2 18.6 21 19Z', '#a8683a') +
    p('M16 11.5 C21 11.5 22.2 15 21.2 19 C20.4 23 19.6 30 16 30 C12.4 30 11.6 23 10.8 19 C9.8 15 11 11.5 16 11.5Z', '#b97742') +
    `<path d="M13.4 23 C13.8 27 14.6 29 16 29 C17.4 29 18.2 27 18.6 23 Q16 21.4 13.4 23Z" fill="#efd9b8"/>` +
    e(16, 26.8, 2, 1.5, O, O, 0.4) + dot(13, 18, 1.2) + dot(19, 18, 1.2),
  boar:
    p('M6 10 L3.5 2.5 L12 6 L14 2.5 L16 5 L18 2.5 L20 6 L28.5 2.5 L26 10Z', '#3f2c20') +
    p('M16 5.5 C25 5.5 28.5 11 27.5 17 C26.6 23 22.5 30 16 30 C9.5 30 5.4 23 4.5 17 C3.5 11 7 5.5 16 5.5Z', '#70503a') +
    e(16, 22.5, 6.2, 4.8, '#c9927a') + dot(13.8, 22.5, 1.4) + dot(18.2, 22.5, 1.4) +
    p('M9.5 25.5 C6 25 4.6 21.5 5.4 17.5 C7 20.4 8.6 21.4 10.4 21.6Z M22.5 25.5 C26 25 27.4 21.5 26.6 17.5 C25 20.4 23.4 21.4 21.6 21.6Z', '#fffaf0', O, 1.1) +
    dot(10.8, 13.8, 1.5) + dot(21.2, 13.8, 1.5) + l('M8.4 10.8 L12.6 12.2 M23.6 10.8 L19.4 12.2', O, 1.6),

  // ---- Byggnader ----
  house:
    r(21.5, 4.5, 4, 9, STONE, 0.4) +
    p('M5.5 29.5 V15 L16 6 L26.5 15 V29.5Z', '#f0dfb8') +
    l('M6 21 H26 M10 21 V29 M22 21 V29', WOOD_D, 1.7) +
    r(12.8, 20.6, 6.4, 8.9, WOOD_D, 0.4) + dot(17.6, 25.4, 0.8, GOLD) +
    r(13.4, 13, 5.2, 4.6, '#ffd873', 0.4, O, 1.1) +
    p('M1.5 17 L16 3 L30.5 17 L27.6 19.8 L16 8.6 L4.4 19.8Z', '#d8a94c') + l('M8 13.2 L10 15 M12.4 9 L14 10.6 M24 13.2 L22 15 M19.6 9 L18 10.6', '#8f6722', 1.1),
  farm:
    // Vete över plöjda fåror.
    p('M1 31 L5 21.5 H27 L31 31Z', EARTH) + l('M9 22.4 L6.6 30.4 M14 22.4 L13 30.4 M18 22.4 L19 30.4 M23 22.4 L25.4 30.4', '#5f3f1f', 1.4) +
    [[8.5, 3], [16, 0.6], [23.5, 3]].map(([x, y]) =>
      l(`M${x} ${y + 6} V24`, O, 3) + l(`M${x} ${y + 6} V24`, '#c99a34', 1.4) +
      p(`M${x} ${y} C${x + 3.4} ${y + 2.4} ${x + 3.8} ${y + 9} ${x} ${y + 13} C${x - 3.8} ${y + 9} ${x - 3.4} ${y + 2.4} ${x} ${y}Z`, '#f0c348', GOLD_D, 1.2) +
      l(`M${x} ${y + 2.6} V${y + 12} M${x - 2.2} ${y + 4.4} L${x} ${y + 6} L${x + 2.2} ${y + 4.4} M${x - 2.4} ${y + 7.6} L${x} ${y + 9.2} L${x + 2.4} ${y + 7.6}`, '#a87a1c', 0.9)).join(''),
  monastery:
    // Långhus med blått tak och klocktorn, som modellen på kartan.
    p('M12 30 V17 H29.5 V30Z', '#e9dfc8') + p('M10.5 18.5 L15 10.5 H28 L31.2 18.5Z', BLUE) + l('M16 12.4 H24', BLUE_L, 1.4) +
    p('M18 30 V24.5 Q21 21 24 24.5 V30Z', WOOD_D, O, 1.1) +
    r(3, 11.5, 9, 18.5, '#f3ead4') + p('M4.8 19 V15.8 Q7.5 12.8 10.2 15.8 V19Z', '#3b2a1c', O, 0.8) + p('M5.9 18.4 Q6.2 15 7.5 15 Q8.8 15 9.1 18.4Z', GOLD, GOLD_D, 0.7) +
    p('M1.6 12 L7.5 4 L13.4 12Z', BLUE) + l('M7.5 0.8 V5 M5.6 2.4 H9.4', GOLD_D, 2.2) + l('M7.5 0.8 V5 M5.6 2.4 H9.4', GOLD, 1.1),
  keep:
    // Borg: hög kärna med blått tak mellan två runda hörntorn.
    p('M10 14 V7 H22 V14Z', STONE) + p('M9 7.6 L16 0.8 L23 7.6Z', BLUE) +
    p('M8 30 V14 H24 V30Z', '#c9c4ba') + `<g fill="#c9c4ba" stroke="${O}" stroke-width="1.1"><rect x="10.4" y="11" width="3" height="3.4"/><rect x="14.6" y="11" width="3" height="3.4"/><rect x="18.8" y="11" width="3" height="3.4"/></g>` +
    p('M12 30 V22.5 Q16 17.5 20 22.5 V30Z', '#2a211a') + l('M14.6 21 V30 M17.4 21 V30 M12.4 25.5 H19.6', '#a08c6c', 1) +
    ['1.5', '22.5'].map((x) => r(+x, 13.5, 8, 16.5, STONE) + r(+x - 0.7, 11.6, 9.4, 3, STONE) + `<g fill="${STONE}" stroke="${O}" stroke-width="1"><rect x="${+x - 0.7}" y="8.6" width="2.4" height="3"/><rect x="${+x + 2.8}" y="8.6" width="2.4" height="3"/><rect x="${+x + 6.3}" y="8.6" width="2.4" height="3"/></g>` + r(+x + 3.2, 18.4, 1.6, 4.6, O, 0.6, O, 0.3)).join(''),

  // ---- Uppgraderingar ----
  loom:
    p('M7.5 9 H24.5 V23.5 H7.5Z', CREAM, O, 1) + `<rect x="7.5" y="15.5" width="17" height="8" fill="${RED}"/><path d="M7.5 18.2 H24.5 M7.5 21 H24.5" stroke="${GOLD}" stroke-width="1.2"/>` +
    l('M10.4 9 V15 M13.2 9 V15 M16 9 V15 M18.8 9 V15 M21.6 9 V15', '#a8926a', 1) +
    bar('M5 30 V4 M27 30 V4', WOOD, 2.6, 1.2) + bar('M2.5 7 H29.5 M4 25.5 H28', WOOD_L, 2.4, 1.2),
  doubleBitAxe: rot(32, axeV(2)),
  bowSaw:
    bar('M4 24 C4 9 13 3.5 28 5', WOOD, 3, 1.3) +
    p('M3 22.5 L27 3 L30.4 7 L28.2 6.8 L27.8 9.2 L25.4 9 L25 11.4 L22.6 11.2 L22.2 13.6 L19.8 13.4 L19.4 15.8 L17 15.6 L16.6 18 L14.2 17.8 L13.8 20.2 L11.4 20 L11 22.4 L8.6 22.2 L8.2 24.6 L6 26Z', STEEL, STEEL_L, 1.1) +
    bar('M4.5 24 L2.8 28.5', WOOD_L, 2.6, 1.1),
  horseCollar:
    // Häst med bogträ om halsen.
    horseHead('#b98a5a', '#5a3a1e') +
    l('M15.4 21.5 Q22 30.5 31.4 21.5', O, 7.6) + l('M15.4 21.5 Q22 30.5 31.4 21.5', '#b8372a', 5) + l('M17 22.4 Q22.4 28.4 29.6 22.6', '#f08a7c', 1.3) +
    c(23.2, 26.4, 2.4, GOLD, GOLD_D, 1.1),
  forging:
    // Glödande klinga på städet.
    p('M4 18.5 H23 Q26 18.5 30 17 Q28 22 22.6 22 L20 23 V25.5 L24 28 V30.5 H8 V28 L12 25.5 V23 L9 22 Q5.5 21 4 18.5Z', '#4c535b', '#1f2326', 1.3) + l('M5.4 19.4 H23', '#8d98a3', 1.2) +
    bar('M2.5 14.6 H8', WOOD_D, 2.4, 1.1) +
    p('M8 12.4 H25.5 L30 14.6 L25.5 16.8 H8Z', '#ff8a2a', '#9c3510', 1.2) + l('M10 14.6 H25', '#ffe08a', 1.5) +
    l('M13 9 L11.4 4.6 M18 8.4 V2.6 M23 9 L25 4.6', '#ff9d2e', 2),
  ironCasting:
    // Degel som häller smält järn i en form.
    p('M2.5 5.5 L16 2 L19.4 13.4 Q11 17.6 5.8 14.6Z', '#5b626a', '#1f2326', 1.3) + p('M4 6.8 L16.2 3.6 L17 6.2 L4.8 9.4Z', '#ffb03a', '#9c3510', 1) +
    `<path d="M17.6 7.6 C22 9 22.6 14 22.4 23" fill="none" stroke="#9c3510" stroke-width="4.4" stroke-linecap="round"/><path d="M17.6 7.6 C22 9 22.6 14 22.4 23" fill="none" stroke="#ffb03a" stroke-width="2.4" stroke-linecap="round"/>` +
    p('M9 21.5 H31 L29 30 H11Z', '#8d8577') + p('M12.4 22.6 H27.6 L26.6 26 H13.4Z', '#ff8a2a', '#9c3510', 1.1) + l('M15 24 H22', '#ffe08a', 1.3),
  fletching:
    p('M28.5 2 C17 2.5 8 9 6.6 20 L10 23.6 C21 22 28 14 28.5 2Z', CREAM) +
    `<path d="M28.5 2 L8.4 21.8 L10 23.6 C21 22 28 14 28.5 2Z" fill="${RED}" opacity="0.9"/>` +
    l('M26 4.6 L3 29', O, 2.4) + l('M26 4.6 L3 29', WOOD_L, 1) + l('M20 5.4 V10.6 M14.6 8.8 V16 M26.4 11 H20 M22.6 16.6 H14.6', O, 1),
  conscription:
    p('M30 4.5 C23 6 21.4 14 14 16.4 C9.5 17.8 6 16.6 3.4 18.6 L2 22.4 L5 25 C13 27.5 23 24.6 27 17 C28.8 13.4 29 9.4 31 6.6Z', '#ead7a8') +
    `<path d="M28.4 13 C24.4 21 15 24.4 5.6 23.4 L5 25 C13 27.5 23 24.6 27 17Z" fill="#b89a5a"/>` +
    e(3.4, 21.8, 2.2, 3.6, '#5a3a1a') + l('M10.4 17.4 L11.6 25.6 M20 13 L25 19.8', GOLD_D, 3) + l('M10.4 17.4 L11.6 25.6 M20 13 L25 19.8', GOLD, 1.5) +
    l('M11 17.6 C11 8 18 6 22.4 13', RED, 1.5),

  // ---- Hållningar ----
  aggressive:
    p('M16 1.5 C17.6 7.5 28 11 27.4 20.4 C27 27 22 31 16 31 C10 31 5 27 4.6 20.4 C4.3 15 8.8 13 9.4 8 C12 9.4 12.8 11.6 13.2 13.4 C15.4 10.4 16.4 6.4 16 1.5Z', '#dd4a1e', RED_D, 1.5) +
    `<path d="M16.4 11.5 C17 16 23.4 17.4 22.8 23 C22.4 27 19.4 28.8 16 28.8 C12.6 28.8 9.4 26.8 9.2 22.8 C9 19.6 11.4 18.4 12 15.6 C13.6 16.6 14 17.6 14.4 18.8 C15.8 16.8 16.6 14.6 16.4 11.5Z" fill="#ffb52e"/>` +
    `<path d="M16 20 C17 23 19 23.6 18.6 26 C18.3 27.8 17.4 28.6 16 28.6 C14.6 28.6 13.4 27.6 13.4 26 C13.4 24 15.4 23 16 20Z" fill="#fff1b0"/>`,
  standGround:
    // Hög sköld nedstucken i marken, med ett spjut bredvid.
    bar('M25.5 28 V8', WOOD, 1.8, 1.1) + p('M25.5 0.8 L28 8 L25.5 10 L23 8Z', STEEL, STEEL_L, 1) +
    p('M4.5 5 Q12.5 1 20.5 5 V28 H4.5Z', BLUE, O, 1.5) + `<path d="M6 6 Q9 4.6 12.5 4.4 V27 H6Z" fill="${BLUE_L}" opacity="0.5"/>` +
    `<path d="M12.5 3 V28" stroke="${GOLD}" stroke-width="2.4"/>` + c(12.5, 14.5, 3, GOLD, GOLD_D, 1.1) +
    p('M0.8 31 Q3 25 9 26.4 Q16 24 22 26.4 Q29 25 31.2 31Z', EARTH),
  stances:
    bar('M16 4 V28 M9 29 H23', WOOD, 2, 1.1) + bar('M4 8.5 H28', GOLD, 1.8, 1.1) + l('M5 9 L2 19 M5 9 L8 19 M27 9 L24 19 M27 9 L30 19', O, 1.1) +
    p('M0.8 19 H9.2 Q8.6 24 5 24 Q1.4 24 0.8 19Z M22.8 19 H31.2 Q30.6 24 27 24 Q23.4 24 22.8 19Z', GOLD, GOLD_D, 1.2) + c(16, 4.4, 2, GOLD, GOLD_D, 1.1),

  // ---- Ordrar ----
  build: rot(42, hammerV()),
  work: at(1.6, 2, 0.9, rot(-42, axeV(1)) + rot(42, bar('M16 5 V30', WOOD, 2.4, 1.2) + bar('M5.5 10 Q16 0.5 26.5 10', STEEL, 2.8, 1.2))),
  axe: rot(38, axeV(1)),
  berries:
    p('M15 12 C8 13 3.5 9.5 3 3.5 C10 2 15 5.5 15.6 11Z', GREEN, GREEN_D) + p('M17 11 C17.6 5 22.5 2 29 4 C28.4 10 23.5 13 17 11Z', '#8cc255', GREEN_D) +
    c(9.4, 17.6, 5.4, '#a5254f') + c(22.4, 17.4, 5.4, '#a5254f') + c(16, 24.6, 5.8, '#c43563') +
    l('M6.8 16 Q7.4 14.4 9 14.4 M19.8 15.8 Q20.4 14.2 22 14.2 M13 23 Q13.6 21 15.6 21', '#ffb8cc', 1.7),
  butcher:
    bar('M4 28.5 L11.5 21', WOOD, 4, 1.3) + dot(6.6, 26, 0.9, CREAM) +
    p('M10 19 L22.5 4 Q27 2.5 30 6.5 Q28 17 15.5 24.5Z', STEEL, STEEL_L, 1.4) + l('M28 8 Q25.4 15.6 16.4 21.8', '#fff', 1.6),
  move:
    p('M8.5 3.5 H19.5 L20 15.5 C20.5 18.8 28.8 18.5 30 23.8 V26 H7 L8.5 17Z', '#a5682f') +
    p('M6.6 25.6 H30.2 V29.2 H12.6 V27.8 L11 29.2 H6.6Z', '#4a2c14') +
    r(7.2, 2, 13.6, 4.6, WOOD_L, 1.4) + l('M14 11 H19.4 M14 14.8 H20', CREAM, 1.5) + l('M10.6 9.4 L9.8 17', '#d3955a', 1.8),
  attackMove:
    // Svärd och en röd pil framåt.
    at(3.4, -2.6, 0.95, rot(45, swordV())) + bar('M15.5 27.5 H25.5', RED, 2.8, 1.2) + p('M23.5 22 L31.2 27.5 L23.5 31.6Z', RED, O, 1.2),
  retreat: bar('M7 30.5 V3', WOOD, 2.2, 1.2) + p('M8.4 4 C13 0.8 17 7.4 21.6 5 C24.4 3.6 26.6 4 29 5 V18.4 C25.6 17 23.4 17 20.8 18.4 C16.4 20.6 13 14.4 8.4 17.4Z', '#fffdf6', O, 1.5) + l('M14 6.6 V14.6 M21.6 8.6 V15.6', '#cfc6b2', 1.3),
  rally: p('M2 30.5 Q8.5 25.4 15 30.5Z', EARTH) + bar('M8.5 28.5 V3', WOOD, 2.2, 1.2) + p('M10 3.6 L29.5 6.4 L23.6 11 L28.6 16.4 L10 17Z', RED, RED_D, 1.4) + l('M12.4 6.8 L20.6 7.8', '#f08a7c', 1.8),
  pin: e(16, 28.6, 6, 2, '#000', 'none', 0).replace('fill="#000"', 'fill="#000" opacity="0.25"') + p('M16 28.8 C13.6 22.4 6 18.4 6 11.4 A10 10 0 0 1 26 11.4 C26 18.4 18.4 22.4 16 28.8Z', RED, RED_D, 1.5) + c(16, 11.4, 3.9, CREAM, RED_D, 1.2),
  demolish:
    // Rasad mur och en slägga.
    p('M1.5 30.5 V17.5 L6 15.5 L8 19.5 L12 18.5 L14.4 23.5 L19 22.5 L21.4 26 L29.5 27 V30.5Z', STONE) + l('M2 22.6 H9 M9 22.6 V26.6 M2 26.6 H16 M5 26.6 V30 M12.4 26.6 V30', STONE_D, 1.2) +
    p('M22 20.6 L25.4 18.8 L27.4 21.6 L24.4 23.6Z', STONE, O, 1) + dot(18.6, 18, 1.1, STONE_D) +
    at(8, -0.6, 0.74, rot(-52, hammerV())),
  erase:
    bar('M28 3 L17 15.4', WOOD, 2.4, 1.2) + p('M14.2 12.4 L20.4 18 C18.8 24 14.4 28.4 7.6 31 L1.6 25 C7.6 23 11.6 19 14.2 12.4Z', STRAW) +
    l('M15.4 17.8 L6.6 27.8 M12.6 17 L4.6 25.2 M17.6 19.8 L10 28.8', '#a5802e', 1.1) + l('M13.2 14.8 L18.4 19.6', RED, 2.2),
  stop:
    // Uppsträckt handske.
    `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M10.6 17 V7.6 M15 16 V4.6 M19.4 16 V5.4 M23.6 17 V9.4 M10.6 22 L5 16.6" stroke="${O}" stroke-width="6.4"/></g>` +
    p('M8.4 16 H25.8 V21 Q25.6 25.4 22.6 27 V29 H11.6 V27 Q8.6 24.6 8.4 20Z', RED, O, 2.4) +
    `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M10.6 18 V7.6 M15 18 V4.6 M19.4 18 V5.4 M23.6 18 V9.4 M11 22.4 L5 16.6" stroke="#d9503f" stroke-width="3.8"/></g>` +
    `<path d="M9.4 17 H25 V21 Q24.6 25 22 26.4 H12 Q9.6 24 9.4 20Z" fill="#d9503f"/>` + l('M12.8 9 V17 M17.2 7 V17 M21.5 9.6 V17', RED_D, 0.9) + r(10.2, 26.4, 13.6, 4.2, STEEL, 1, STEEL_L, 1.2),
  dropOff:
    // Pil ned i en korg.
    p('M12.4 1.5 H19.6 V9.5 H25 L16 18.6 L7 9.5 H12.4Z', GREEN, GREEN_D, 1.4) + l('M14.4 3.8 V10', '#b8e08a', 1.6) +
    p('M2 16.5 H30 L26.8 30.5 H5.2Z', WOOD) + l('M4 21 H28 M4.8 25.6 H27.2 M10 17.4 L11.4 30 M16 17.4 V30 M22 17.4 L20.6 30', WOOD_D, 1.3) + r(1, 14.8, 30, 3.8, WOOD_L, 1.4) ,
  shelter: r(5, 13, 22, 17.4, '#5a4632', 0.6) + at(5.9, 10.6, 0.66, bust('#4f7d9e', '#d9a441')) + p('M1 16.4 L16 2 L31 16.4 L27.6 19.4 L16 8.6 L4.4 19.4Z', '#c0803e') + l('M7 13.4 L9 15.4 M12.4 8.2 L14 10 M25 13.4 L23 15.4 M19.6 8.2 L18 10', WOOD_D, 1.2),
  leave: p('M2 30 V10 Q9.5 -1 17 10 V30Z', STONE) + p('M5 30 V11.4 Q9.5 4.6 14 11.4 V30Z', '#2a211a', O, 1) + p('M9.5 15.4 H20 V9.6 L31 19 L20 28.4 V22.6 H9.5Z', GREEN, GREEN_D, 1.5) + l('M11.6 17.6 H21', '#b8e08a', 1.5),
  auto: `${arcHalf()}<g transform="rotate(180 16 16)">${arcHalf()}</g>`,
  mixed: bar('M16 28 V20 C16 13 7 14 7 7 M16 20 C16 13 25 14 25 7', BLUE, 3, 1.3) + p('M1.8 9 L7 1.5 L12.2 9Z M19.8 9 L25 1.5 L30.2 9Z', BLUE),
  idle: bar('M3.5 17.5 H14 L3.5 29 H14', BLUE_L, 2.8, 1.4) + bar('M17 5 H27 L17 16.5 H27', '#c3d8fb', 2.6, 1.4) + bar('M22.4 22.4 H28.4 L22.4 29 H28.4', BLUE_L, 1.6, 1.2),
  follow:
    // Kikare.
    rot(-32, r(1.5, 13, 8, 6, WOOD_D, 1) + r(8.5, 11.6, 9, 8.8, '#8f5528', 1) + r(17, 10, 12.4, 12, '#a5682f', 1) + r(7.4, 11, 2.6, 10, GOLD, 0.6, GOLD_D, 1.1) + r(16, 9.4, 2.6, 13.2, GOLD, 0.6, GOLD_D, 1.1) + r(27, 8.8, 3.6, 14.4, GOLD, 1, GOLD_D, 1.1) + l('M20.6 12.6 H25', '#d99a5c', 1.6)),
  explore:
    c(16, 16, 14, GOLD, GOLD_D, 1.6) + c(16, 16, 10.6, CREAM, GOLD_D, 1.1) + l('M16 7 V8.6 M16 23.4 V25 M7 16 H8.6 M23.4 16 H25', O, 1.6) +
    rot(35, p('M16 7.4 L19 16 H13Z', RED, RED_D, 0.9) + p('M16 24.6 L19 16 H13Z', STEEL, STEEL_L, 0.9)) + dot(16, 16, 1.4),
  lock: bar('M9.6 15 V10.4 A6.4 6.4 0 0 1 22.4 10.4 V15', STEEL, 3, 1.3) + r(5, 14.4, 22, 15.4, GOLD, 2.4, GOLD_D, 1.6) + l('M7.8 17.4 H18', GOLD_L, 1.8) + c(16, 20.8, 2.4, O, O, 0.4) + l('M16 21.6 V25.6', O, 2.4),
  unlock: bar('M9.6 15 V9.2 A5.8 5.8 0 0 1 21.2 9.2 V9.8', STEEL, 3, 1.3) + r(5, 14.4, 22, 15.4, GOLD, 2.4, GOLD_D, 1.6) + l('M7.8 17.4 H18', GOLD_L, 1.8) + c(16, 20.8, 2.4, O, O, 0.4) + l('M16 21.6 V25.6', O, 2.4),
  back: bar('M11 10.5 H19 A7.4 7.4 0 0 1 19 25.3 H9', GOLD, 3.4, 1.4) + p('M2.4 10.5 L12.4 2.8 V18.2Z', GOLD, O, 1.4),
  deselect:
    `<circle cx="16" cy="16" r="11.6" fill="none" stroke="${O}" stroke-width="6"/><circle cx="16" cy="16" r="11.6" fill="none" stroke="#fffdf6" stroke-width="3.2"/>` + at(6.6, 6.6, 0.5875, cross('#d9503f')),
  queue:
    // Vägpunkter efter varandra.
    l('M5.5 26 L13 17.4 L20.6 20.4 L25 11', O, 3.4) + l('M5.5 26 L13 17.4 L20.6 20.4 L25 11', CREAM, 1.4) +
    c(5.5, 26, 3.9, '#fffdf6', O, 1.4) + c(13, 17.4, 3.9, '#fffdf6', O, 1.4) + c(20.6, 20.8, 3.9, '#fffdf6', O, 1.4) + bar('M25 13 V2', WOOD, 1.4, 1) + p('M25.8 2.4 L31.6 4.8 L25.8 7.6Z', RED, RED_D, 1),
  upgrade: arrowUp(GOLD, GOLD_D) + l('M8.4 14.4 L16 6.2', GOLD_L, 2),
  economy:
    p('M4 25 V12.5 L13.5 4.5 L23 12.5 V25Z', '#f0dfb8') + r(10.4, 16, 6, 9, WOOD_D, 0.4) + p('M0.8 14.4 L13.5 2 L26.2 14.4 L23.6 17 L13.5 7.2 L3.4 17Z', '#d8a94c') +
    [29, 25.6, 22.2].map((y) => e(23, y, 7.6, 2.9, GOLD, GOLD_D, 1.3)).join('') + e(23, 21.6, 4.4, 1.4, GOLD_L, GOLD_D, 0.7),
  military: at(-4.5, -4.5, 1.28, rot(-45, swordV()) + rot(45, swordV())) + at(4.5, 6, 0.72, shield(RED, '#f08a7c')),

  // ---- Fältet och kartan ----
  sprout: p('M4 30.5 Q16 21.5 28 30.5Z', EARTH) + bar('M16 26 C16 20 16 17 16 13', GREEN, 2, 1.1) + p('M16 15 C9 16 4 12 3.4 5 C10.6 4 15.8 8 16 15Z', '#8cc255', GREEN_D) + p('M16 18 C16.4 10.6 21.4 7 28.6 8 C28 15 23 19 16 18Z', GREEN, GREEN_D),
  tree: r(13.4, 23, 5.2, 8, WOOD_D, 0.6) + p('M16 1 L24.6 12 H21 L28 21 H4 L11 12 H7.4Z', GREEN, GREEN_D, 1.6) + p('M4 21 H28 L30 25.4 H2Z', '#578a35', GREEN_D, 1.4) + l('M13.6 7.6 L10.6 11.4 M10.4 16 L7.8 19.4', '#b8e08a', 1.6),
  raise: p('M1 30.5 C8 29.5 9.6 17.5 16 17.5 C22.4 17.5 24 29.5 31 30.5Z', GREEN, GREEN_D, 1.4) + small('M16 1.5 L23 9.4 H18.8 V15 H13.2 V9.4 H9Z', GOLD),
  lower: p('M0.8 17 H8.5 C9.5 27 22.5 27 23.5 17 H31.2 V30.5 H0.8Z', EARTH, O, 1.4) + l('M0.8 17 H8.2 M23.8 17 H31.2', GREEN, 3) + small('M16 21.5 L23 13.6 H18.8 V3 H13.2 V13.6 H9Z', GOLD),
  flatten: r(1, 20, 30, 10, EARTH, 0.6) + l('M1.6 20.4 H30.4', GREEN, 3.4) + small('M1.6 11 L8.6 5 V8.8 H23.4 V5 L30.4 11 L23.4 17 V13.2 H8.6 V17Z', GOLD),
  smooth: bar('M2 11 C6.6 4 11 4 16 11 C21 18 25.4 18 30 11', GREEN, 3, 1.3) + bar('M2 23.6 C6.6 19.4 11 19.4 16 23.6 C21 27.8 25.4 27.8 30 23.6', '#8cc255', 3, 1.3),

  // ---- System ----
  close: cross('#d9503f'),
  check: bar('M5.5 17 L12.5 24.5 L26.5 7.5', GREEN, 4.4, 1.5),
  ring: `<circle cx="16" cy="16" r="9.5" fill="none" stroke="#8a7a5e" stroke-width="2.6"/>`,
  play: p('M8 3.5 L27.5 16 L8 28.5Z', '#fffdf6', O, 2.2) + l('M11 24 L22.6 16.6', '#cfc6b2', 1.8),
  pause: r(5.5, 4, 7.6, 24, GOLD, 1.6, O, 1.9) + r(18.9, 4, 7.6, 24, GOLD, 1.6, O, 1.9) + l('M8 7 V20 M21.4 7 V20', GOLD_L, 1.6),
  gear: at(0.8, 0.8, 0.95, gear()),
  fullscreen: bar('M4.5 11.5 V4.5 H11.5 M20.5 4.5 H27.5 V11.5 M27.5 20.5 V27.5 H20.5 M11.5 27.5 H4.5 V20.5', GOLD, 3, 1.3),
  reset: arcArrow(GOLD),
  dice: p('M16 2 L29 8.4 V23 L16 30 L3 23 V8.4Z', CREAM, O, 1.6) + `<path d="M16 15.4 L29 8.4 V23 L16 30Z" fill="#d9c9a4"/><path d="M16 15.4 L3 8.4 V23 L16 30Z" fill="#ece0c4"/>` + l('M3 8.4 L16 15.4 L29 8.4 M16 15.4 V30', O, 1.3) +
    e(16, 8.6, 2.4, 1.3, RED, 'none', 0) + e(7.4, 14.8, 1.3, 1.9, O, 'none', 0) + e(11.8, 23.4, 1.3, 1.9, O, 'none', 0) + e(20.4, 17.6, 1.2, 1.8, O, 'none', 0) + e(22.6, 20.4, 1.2, 1.8, O, 'none', 0) + e(24.9, 22.6, 1.2, 1.8, O, 'none', 0),
  newMatch: at(5.4, 6, 0.66, turn(26, 16, 30, banner(16, RED)) + flip(turn(26, 16, 30, banner(16, BLUE)))),
  test: p('M12.6 3 V12 L4.4 26 Q3.4 30 7.4 30 H24.6 Q28.6 30 27.6 26 L19.4 12 V3Z', '#eaf3f5', O, 1.6) + `<path d="M9.6 19.6 H22.4 L26 26 Q26.4 28.4 24.4 28.4 H7.6 Q5.6 28.4 6 26Z" fill="${GREEN}"/>` + dot(13, 24, 1.5, '#d5f0b4') + dot(18.6, 22.4, 1.1, '#d5f0b4') + r(10.6, 1.6, 10.8, 3.2, WOOD_L, 1.2),
  info: c(16, 16, 13.4, BLUE, O, 1.8) + dot(16, 9.4, 2.4, '#fff') + `<path d="M12.6 14 H18 V22.4 H20 V25 H12.4 V22.4 H14.4 V16.6 H12.6Z" fill="#fff"/>`,
  rotate:
    // Telefon som vrids från stående till liggande.
    r(2.4, 2.4, 11.6, 19, '#5d5348', 2) + `<rect x="4.6" y="5" width="7.2" height="12.6" rx="0.6" fill="#cdbfa6"/>` +
    r(9, 18, 21, 12, '#3a3226', 2) + `<rect x="12.2" y="20.2" width="13.6" height="7.6" rx="0.6" fill="#8fc7e8"/>` + dot(28, 24, 0.8, '#cdbfa6') +
    bar('M17.5 5.4 Q24.6 5.6 25.2 11', GREEN, 2.4, 1.2) + p('M20.8 10.6 L25.4 16.6 L29.6 10.2Z', GREEN),
  pointer: p('M3.5 5 L29.5 16 L3.5 27 L9.5 16Z', CREAM, O, 2),

  design:
    // Ritning av ett torn, och en penna.
    r(1.8, 4, 25, 23, BLUE, 1.4, O, 1.6) + l('M4 10.5 H24.6 M4 17 H24.6 M4 23 H24.6 M10 6 V25 M18.6 6 V25', BLUE_L, 0.7) +
    l('M8.4 23.4 V11.6 H7 V7.6 H9.8 V9.4 H12.2 V7.6 H14.8 V9.4 H17.2 V7.6 H20 V11.6 H18.6 V17', '#fff', 1.7) +
    p('M27.4 9.4 L31 13 L19.4 24.6 L14.2 26.2 L15.8 21Z', GOLD, O, 1.4) + p('M14.2 26.2 L15.3 22.7 L17.7 25.1Z', O, O, 0.6) + p('M25.2 11.6 L27.4 9.4 L31 13 L28.8 15.2Z', '#e58a7c', O, 1.2),
  headphones:
    bar('M5.5 21 V16 A10.5 10.5 0 0 1 26.5 16 V21', STEEL, 2.6, 1.3) + r(2.6, 17.4, 7, 11.4, RED, 2.6, O, 1.5) + r(22.4, 17.4, 7, 11.4, RED, 2.6, O, 1.5) + l('M5 20 V25.4 M24.8 20 V25.4', '#f08a7c', 1.6),

  // ---- Stridslabbet ----
  tools: rot(-42, swordV()) + rot(42, hammerV()),
  teamBlue: teamShield(BLUE, BLUE_L),
  teamPurple: teamShield('#8a4bbf', '#c79be8'),
  computer:
    // Hjälm med kugghjul: datorn styr.
    p('M6 12 C6 4.5 10 2 16 2 C22 2 26 4.5 26 12 V27 Q16 31.5 6 27Z', STEEL, STEEL_L, 1.6) + `<path d="M20.4 2.8 C24 4 25.2 7 25.2 12 V26.4 Q23 27.6 20.4 28.2Z" fill="${STEEL_D}" opacity="0.55"/>` +
    r(8.4, 11, 15.2, 5, '#1e2329', 1.4, '#1e2329', 0.6) + dot(12.2, 13.5, 1.7, '#ffcf3a') + dot(19.8, 13.5, 1.7, '#ffcf3a') + at(10.4, 17.4, 0.35, gear()),
  player: p('M3.5 25 L2 8 L9.6 15 L16 4 L22.4 15 L30 8 L28.5 25Z', GOLD, GOLD_D, 1.6) + r(3.4, 23.6, 25.2, 5, GOLD, 1, GOLD_D, 1.5) + dot(16, 26.1, 1.7, RED) + dot(9, 26.1, 1.3, BLUE) + dot(23, 26.1, 1.3, BLUE) + c(2.4, 7.6, 1.7, GOLD_L, GOLD_D, 1) + c(16, 3.6, 1.9, GOLD_L, GOLD_D, 1) + c(29.6, 7.6, 1.7, GOLD_L, GOLD_D, 1) + l('M7 19.6 L6.4 14.6', GOLD_L, 1.6),
  edit: p('M29.5 2 C19 3 11 9.4 9 19.4 L12 22.4 C22 20.6 28.6 12.6 29.5 2Z', '#a9c6f2', O, 1.6) + l('M27 4.6 L5 27.5', O, 1.8) + l('M20.4 7.2 L21 10.6 M15 11.4 L15.6 16 M25.6 11.4 L21.4 10.6 M21.4 16.8 L15.8 16', '#5f86c4', 1.2) + l('M3 30 Q10 27.4 14 29.4 T25 28.8', '#2f4f8f', 2.2),
} satisfies Partial<Record<IconName, string>>;

/** Halva rundpilen (auto): båge över ovansidan med spets åt höger. */
function arcHalf(): string {
  return bar('M5.2 15 A10.8 10.8 0 0 1 23.2 8', GREEN, 3, 1.3) + p('M20.4 13.4 L29.6 13.8 L27.4 3.6Z', GREEN, O, 1.3);
}

/** Kugghjul i järn. */
function gear(): string {
  let teeth = '';
  for (let i = 0; i < 8; i++) teeth += `<rect x="12.9" y="1.4" width="6.2" height="8" rx="1.2" transform="rotate(${i * 45} 16 16)"/>`;
  return (
    `<g fill="${STEEL_D}" stroke="${O}" stroke-width="2.6" stroke-linejoin="round">${teeth}<circle cx="16" cy="16" r="10"/></g>` +
    `<g fill="${STEEL_D}">${teeth}<circle cx="16" cy="16" r="10"/></g>` +
    `<circle cx="16" cy="16" r="7.6" fill="${STEEL}"/>` +
    c(16, 16, 4, CREAM, O, 1.6)
  );
}
