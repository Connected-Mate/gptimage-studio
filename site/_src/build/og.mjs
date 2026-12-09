// Renders the two 1200×630 social cards (assets/og.jpg, assets/og-en.jpg) from og.html.
// Needs Playwright's Chromium (any local install; set PLAYWRIGHT_MODULE to its index.mjs).
// Images and the font are inlined as data URLs, so no local server is needed.
import fs from 'node:fs';
import path from 'node:path';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const SITE = path.resolve(HERE, '../..');
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const S = JSON.parse(fs.readFileSync(path.join(SITE, '_src/project.json'), 'utf8'));
const data = (f, type) => `data:${type};base64,${fs.readFileSync(path.join(SITE, f)).toString('base64')}`;

const tpl = fs.readFileSync(path.join(HERE, 'og.html'), 'utf8')
  .replace('http://localhost:8765/assets/fonts/geist-latin-wght-normal.woff2', data('assets/fonts/geist-latin-wght-normal.woff2', 'font/woff2'))
  .replace('http://localhost:8765/assets/shot-gallery.webp', data('assets/shot-gallery.webp', 'image/webp'));
const iconFile = 'assets/icon-192.png';
const icon = fs.existsSync(path.join(SITE, iconFile)) ? `<img src="${data(iconFile, 'image/png')}" alt="">` : '';

const b = await chromium.launch();
for (const [lang, out] of [['fr', 'og.jpg'], ['en', 'og-en.jpg']]) {
  const w = S.headline[lang].split(' ');
  const h1 = w.slice(0, -2).join(' ') + ' <span>' + w.slice(-2).join(' ') + '</span>';
  const html = tpl.replace('%%H1%%', h1).replace('%%BADGE%%', S.badge[lang]).replace('%%ICON%%', icon);
  const p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await p.setContent(html, { waitUntil: 'load' });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: path.join(SITE, 'assets', out), type: 'jpeg', quality: 88 });
  await p.close();
}
await b.close();
console.log('og done, icon:', Boolean(icon));
