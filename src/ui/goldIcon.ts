// Egna ikoner där emojin inte passar: 🪙 ritas som ett silvermynt på iPhone (byts mot en guldtacka),
// och det finns ingen emoji för en palissad (🚧 byts mot en trämur av vässade störar). Texten finns kvar
// i ett dolt span, så textContent är oförändrat – koden som jämför texter (kostnader, köer) och alla
// ställen som skriver emojin fungerar som förut.

/** Guldtacka snett ovanifrån: ljus ovansida, guldfärgad framsida, mörkare kortsida. */
const BAR_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 24">
<path d="M8 6 L24 6 L29 18 L3 18 Z" fill="#e8b830" stroke="#8a6410" stroke-width="1.2" stroke-linejoin="round"/>
<path d="M8 6 L24 6 L26 11 L6 11 Z" fill="#ffe27a"/>
<path d="M3 18 L29 18 L29 21 L3 21 Z" fill="#b8860b" stroke="#8a6410" stroke-width="1.2" stroke-linejoin="round"/>
<path d="M10 8 L17 8" stroke="#fff6c8" stroke-width="1.6" stroke-linecap="round"/>
</svg>`;

/**
 * Palissad: fem vässade trästörar (lite olika höga, som riktiga stockar) hopbundna med två tvärslåar,
 * snett framifrån med skugga på högra sidan av varje stör.
 */
const PALISADE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 30">
<g stroke="#4a2c10" stroke-width="1.1" stroke-linejoin="round">
<path d="M1.5 28 V8 L4.25 2.5 L7 8 V28 Z" fill="#b07a3e"/>
<path d="M7.5 28 V6.5 L10.25 1 L13 6.5 V28 Z" fill="#c08848"/>
<path d="M13.5 28 V7.5 L16.25 2 L19 7.5 V28 Z" fill="#b07a3e"/>
<path d="M19.5 28 V6 L22.25 0.8 L25 6 V28 Z" fill="#c08848"/>
<path d="M25.5 28 V8.5 L28.25 3 L31 8.5 V28 Z" fill="#b07a3e"/>
</g>
<g fill="#7a4a1c" opacity="0.55">
<path d="M5 9 L7 8 V28 H5 Z"/><path d="M11 7.5 L13 6.5 V28 H11 Z"/><path d="M17 8.5 L19 7.5 V28 H17 Z"/>
<path d="M23 7 L25 6 V28 H23 Z"/><path d="M29 9.5 L31 8.5 V28 H29 Z"/>
</g>
<g stroke="#4a2c10" stroke-width="1.1" fill="#8a5a28">
<rect x="0.8" y="11.5" width="30.4" height="3.2" rx="1"/>
<rect x="0.8" y="20.5" width="30.4" height="3.2" rx="1"/>
</g>
</svg>`;

const svgUrl = (svg: string) => `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;

/** Emojin som byts, klassen och bilden (bredd och höjd i em). */
const ICONS = [
  { glyph: '🪙', cls: 'gold-icon', url: svgUrl(BAR_SVG), w: 1.2, h: 0.95, v: -0.1 },
  { glyph: '🚧', cls: 'palisade-icon', url: svgUrl(PALISADE_SVG), w: 1.1, h: 1.05, v: -0.15 },
];
const SKIP = `${ICONS.map((i) => `.${i.cls}`).join(', ')}, input, textarea, script, style`;

function injectStyle(): void {
  const style = document.createElement('style');
  style.textContent = ICONS.map((i) => `
.${i.cls} {
  display: inline-block;
  width: ${i.w}em;
  height: ${i.h}em;
  vertical-align: ${i.v}em;
  background: ${i.url} center / contain no-repeat;
}
.${i.cls} > span { display: none; }`).join('\n');
  document.head.appendChild(style);
}

const hasGlyph = (text: string) => ICONS.some((i) => text.includes(i.glyph));

/** Byt emojierna i en textnod mot de egna ikonerna (om den inte redan sitter i en). */
function wrapText(node: Text): void {
  const parent = node.parentElement;
  if (!parent || parent.closest(SKIP)) return;
  const text = node.data;
  if (!hasGlyph(text)) return;
  const frag = document.createDocumentFragment();
  let rest = text;
  while (rest) {
    // Nästa emoji som ska bytas (den som kommer först i texten).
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
    el.className = icon.cls;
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
export function installGoldIcon(root: HTMLElement = document.body): void {
  injectStyle();
  scan(root);
  new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'characterData') scan(r.target);
      else for (const n of r.addedNodes) scan(n);
    }
  }).observe(root, { childList: true, subtree: true, characterData: true });
}
