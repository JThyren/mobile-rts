// Renderar appikonen till public/icons. Kör från repots rot: node tools/icon/render.mjs
// Kräver Playwright med Chromium (finns i molnmiljön, ingår inte i projektets beroenden).

import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const BIG = 2048;
const SIZES = [180, 192, 512];
const OUT = 'public/icons';

const server = await createServer({ configFile: false, base: '/', server: { port: 5198 }, logLevel: 'warn' });
await server.listen();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error(e.message));
  await page.goto(`${server.resolvedUrls.local[0]}tools/icon/index.html?size=${BIG}`);
  await page.waitForSelector('body[data-done]', { timeout: 50000 });
  mkdirSync(OUT, { recursive: true });
  for (const size of SIZES) {
    const url = await page.evaluate((s) => {
      // Halveras stegvis, så att varje pixel är ett medelvärde och kanterna blir rena.
      let c = document.querySelector('canvas');
      while (c.width > s) {
        const w = Math.max(s, c.width / 2);
        const n = document.createElement('canvas');
        n.width = n.height = w;
        const g = n.getContext('2d');
        g.imageSmoothingQuality = 'high';
        g.drawImage(c, 0, 0, w, w);
        c = n;
      }
      return c.toDataURL('image/png');
    }, size);
    writeFileSync(`${OUT}/knight-${size}.png`, Buffer.from(url.split(',')[1], 'base64'));
  }
} finally {
  await browser.close();
  await server.close();
}
