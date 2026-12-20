// Guldikonen: 🪙 ritas som ett silvermynt på iPhone, så varje 🪙 i gränssnittet byts mot en guldtacka
// (egen SVG). Texten finns kvar i ett dolt span, så textContent är oförändrat – koden som jämför
// texter (kostnader, köer) och alla ställen som skriver 🪙 fungerar som förut.

const GOLD = '🪙';

/** Guldtacka snett ovanifrån: ljus ovansida, guldfärgad framsida, mörkare kortsida. */
const BAR_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 24">
<path d="M8 6 L24 6 L29 18 L3 18 Z" fill="#e8b830" stroke="#8a6410" stroke-width="1.2" stroke-linejoin="round"/>
<path d="M8 6 L24 6 L26 11 L6 11 Z" fill="#ffe27a"/>
<path d="M3 18 L29 18 L29 21 L3 21 Z" fill="#b8860b" stroke="#8a6410" stroke-width="1.2" stroke-linejoin="round"/>
<path d="M10 8 L17 8" stroke="#fff6c8" stroke-width="1.6" stroke-linecap="round"/>
</svg>`;

const BAR_URL = `url("data:image/svg+xml;utf8,${encodeURIComponent(BAR_SVG)}")`;

function injectStyle(): void {
  const style = document.createElement('style');
  style.textContent = `
.gold-icon {
  display: inline-block;
  width: 1.2em;
  height: 0.95em;
  vertical-align: -0.1em;
  background: ${BAR_URL} center / contain no-repeat;
}
.gold-icon > span { display: none; }`;
  document.head.appendChild(style);
}

/** Byt 🪙 i en textnod mot guldtackor (om den inte redan sitter i en). */
function wrapText(node: Text): void {
  const parent = node.parentElement;
  if (!parent || parent.closest('.gold-icon, input, textarea, script, style')) return;
  const text = node.data;
  if (!text.includes(GOLD)) return;
  const frag = document.createDocumentFragment();
  const parts = text.split(GOLD);
  parts.forEach((part, i) => {
    if (part) frag.appendChild(document.createTextNode(part));
    if (i < parts.length - 1) {
      const icon = document.createElement('span');
      icon.className = 'gold-icon';
      const hidden = document.createElement('span');
      hidden.textContent = GOLD;
      icon.appendChild(hidden);
      frag.appendChild(icon);
    }
  });
  parent.replaceChild(frag, node);
}

function scan(root: Node): void {
  if (root.nodeType === Node.TEXT_NODE) {
    wrapText(root as Text);
    return;
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const found: Text[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if ((n as Text).data.includes(GOLD)) found.push(n as Text);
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
