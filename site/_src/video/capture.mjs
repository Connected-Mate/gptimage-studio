#!/usr/bin/env node
// Records the REAL GPT Image Studio, headless, for the presentation film and the site screenshots.
//   node capture.mjs [--url http://localhost:8811/] [--only gallery,ref,wb,fav]
// Needs a running studio with a few images in its gallery and a signed-in ChatGPT (Codex).
// It makes exactly two real images: a reference edit from the prompt bar, and a whiteboard run.
//
// Each segment is a Chrome screencast (CDP Page.startScreencast): JPEG frames stamped with
// the time they were painted, so the film replays the app at its real speed.
// Writes captures/<segment>/NNNNN.jpg + captures/<segment>/index.json, captures/meta.json
// (marks = when each action happened, rects = where things are on screen, in CSS px), and
// captures/shots/*.png (the site screenshots, 1440x900 at 2x).
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, 'captures');
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const URL = arg('url', 'http://localhost:8811/');
const ONLY = arg('only', 'gallery,ref,wb,fav,sheet').split(',');
const VW = 1440, VH = 900, DPR = 2;

const PROMPT_EDIT = 'Same teapot, in a sage green glaze';
const PROMPT_BOARD = 'Turn this teapot into a cute sticker with a thick white border';

function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const base = path.join(os.homedir(), 'Library/Caches/ms-playwright');
  const dirs = fs.existsSync(base) ? fs.readdirSync(base).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse() : [];
  for (const d of dirs) {
    const p = path.join(base, d, 'chrome-headless-shell-mac-arm64/chrome-headless-shell');
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

fs.mkdirSync(path.join(OUT, 'shots'), { recursive: true });
const metaFile = path.join(OUT, 'meta.json');
const meta = fs.existsSync(metaFile) ? JSON.parse(fs.readFileSync(metaFile, 'utf8')) : {};
Object.assign(meta, { viewport: { w: VW, h: VH, dpr: DPR }, marks: meta.marks || {}, rects: meta.rects || {}, segs: meta.segs || {} });
const save = () => fs.writeFileSync(metaFile, JSON.stringify(meta, null, 2));

const browser = await chromium.launch({ executablePath: findChrome() });
const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: DPR, colorScheme: 'dark', acceptDownloads: true, locale: 'en-US' });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.error('page error:', e.message));
const cdp = await ctx.newCDPSession(page);
const wait = (ms) => page.waitForTimeout(ms);

// ---------- screencast recorder ----------
let rec = null;
cdp.on('Page.screencastFrame', async ({ data, sessionId, metadata }) => {
  cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  if (!rec) return;
  const f = `${String(rec.frames.length).padStart(5, '0')}.jpg`;
  fs.writeFileSync(path.join(rec.dir, f), Buffer.from(data, 'base64'));
  rec.frames.push({ t: +(metadata.timestamp - rec.t0).toFixed(3), f });
});
async function start(name) {
  const dir = path.join(OUT, name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  rec = { name, dir, frames: [], t0: Date.now() / 1000 };
  meta.marks[name] = {};
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: VW * 1.5, maxHeight: VH * 1.5, everyNthFrame: 1 });
  console.log('rec', name);
}
async function stop() {
  await cdp.send('Page.stopScreencast');
  await wait(200);
  fs.writeFileSync(path.join(rec.dir, 'index.json'), JSON.stringify(rec.frames));
  meta.segs[rec.name] = { frames: rec.frames.length, dur: +(Date.now() / 1000 - rec.t0).toFixed(3), scale: 1.5 };
  console.log('stop', rec.name, rec.frames.length, 'frames', meta.segs[rec.name].dur, 's');
  rec = null;
  save();
}
const mark = (k) => { meta.marks[rec.name][k] = +(Date.now() / 1000 - rec.t0).toFixed(3); };
async function rect(key, loc) {
  const b = await loc.first().boundingBox({ timeout: 4000 }).catch(() => null);
  if (!b) console.warn('no rect for', key);
  else meta.rects[key] = b;
  return b;
}
// a pointer path, logged so the film can draw what the headless browser doesn't paint
async function glide(key, from, to, ms = 900, steps = 30) {
  meta.marks[rec.name][`${key}-path`] = { a: +(Date.now() / 1000 - rec.t0).toFixed(3), from, to, ms };
  for (let i = 1; i <= steps; i++) {
    const p = i / steps, e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    await page.mouse.move(from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e);
    await wait(ms / steps);
  }
}
const shot = async (name) => { await page.screenshot({ path: path.join(OUT, 'shots', `${name}.png`) }); console.log('shot', name); };
const centre = (b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
const park = () => page.mouse.move(VW - 4, 300);

await page.goto(URL, { waitUntil: 'networkidle' });
await wait(2000);
const stars = () => page.locator('button[aria-label="Star"], button[aria-label="Unstar"]').count();

// ---------- gallery: the filled studio ----------
if (ONLY.includes('gallery')) {
  await park();
  await start('gallery');
  await wait(1500);
  await stop();
  await rect('composer', page.locator('.composer, [class*="composer"]').filter({ has: page.getByRole('textbox', { name: 'Prompt', exact: true }) }));
}

// ---------- ref: a gallery picture dropped on the prompt bar, a prompt, a real image ----------
if (ONLY.includes('ref')) {
  const before = await stars();
  const tile = page.getByRole('button', { name: /ceramic teapot/i }).first();
  const tb = await rect('teapot-tile', tile);
  const prompt = page.getByRole('textbox', { name: 'Prompt', exact: true });
  const pb = await rect('prompt', prompt);
  await start('ref');
  await wait(600);
  const from = centre(tb), to = { x: pb.x + pb.width * 0.45, y: pb.y + pb.height / 2 };
  await page.mouse.move(from.x, from.y);
  await wait(400);
  mark('grab');
  await page.mouse.down();
  await glide('drag', from, to, 1100);
  await wait(500);
  mark('drop');
  await page.mouse.up();
  await page.locator('.ref-stack-thumb, .ref-thumb').first().waitFor({ timeout: 15000 });
  mark('attached');
  await park();
  await wait(900);
  await rect('refs', page.locator('.ref-stack-thumb, .ref-thumb').first());
  await prompt.click();
  mark('type');
  await page.keyboard.type(PROMPT_EDIT, { delay: 60 });
  mark('typed');
  await wait(600);
  await rect('composer-bar', page.locator('form, [class*="composer"]').filter({ has: prompt }).last());
  await shot('references');
  const go = page.getByRole('button', { name: 'Generate', exact: true }).last();
  await rect('generate', go);
  await go.click();
  mark('go');
  await park();
  const t0 = Date.now();
  while ((await stars()) <= before) {
    if (Date.now() - t0 > 240000) throw new Error('reference edit did not finish in 4 min');
    await wait(500);
  }
  mark('done');
  await wait(3000);
  await stop();
  await rect('new-tile', page.getByRole('button', { name: /sage green/i }).first());
  save();
}

// ---------- wb: whiteboard, image linked to a prompt node, generate ----------
if (ONLY.includes('wb')) {
  // a clean prompt bar for what follows
  for (const x of await page.locator('button[aria-label^="Remove reference"]').all()) await x.click({ force: true }).catch(() => {});
  await page.getByRole('textbox', { name: 'Prompt', exact: true }).fill('');
  // nothing open over the gallery (viewer, menus)
  for (let i = 0; i < 3 && (await page.locator('[aria-label="Image viewer"]').count()); i++) { await page.keyboard.press('Escape'); await wait(400); }
  await park();
  await wait(800);
  await start('wb');
  await wait(500);
  mark('open');
  await page.getByRole('button', { name: 'Open the whiteboard' }).click();
  await page.locator('.react-flow').waitFor();
  await wait(1200);
  mark('pick');
  await page.getByRole('button', { name: 'Add from the gallery' }).click();
  await wait(900);
  await page.locator('.wb-picker-item[title*="sage"]').first().click();
  await wait(500);
  await page.getByRole('button', { name: /^Add 1$/ }).click();
  mark('added');
  await wait(1400);
  await page.getByRole('button', { name: 'New prompt', exact: true }).click();
  mark('prompt');
  await wait(1200);
  const src = await page.locator('.react-flow__node-image .react-flow__handle.source').first().boundingBox();
  const dst = await page.locator('.react-flow__node-generate .wb-handle.is-refs').first().boundingBox();
  await page.mouse.move(centre(src).x, centre(src).y);
  await page.mouse.down();
  mark('link');
  await glide('link', centre(src), centre(dst), 900);
  await page.mouse.up();
  mark('linked');
  await wait(700);
  await page.locator('.react-flow__node-generate textarea').click();
  mark('type');
  await page.keyboard.type(PROMPT_BOARD, { delay: 50 });
  mark('typed');
  await wait(500);
  await rect('wb-go', page.locator('.wb-go'));
  await page.locator('.wb-go').click();
  mark('go');
  await park();
  const t0 = Date.now();
  while ((await page.locator('.react-flow__node-image').count()) < 2 || (await page.locator('.wb-generate.is-running').count())) {
    if (Date.now() - t0 > 240000) throw new Error('whiteboard run did not finish in 4 min');
    await wait(500);
  }
  mark('done');
  await wait(1200);
  await page.locator('.wb-icon[aria-label="Fit everything"]').click();
  mark('fit');
  await wait(1800);
  // deselect so no node is highlighted
  await page.mouse.click(40, VH / 2);
  await wait(600);
  await shot('whiteboard');
  await stop();
  await page.getByRole('button', { name: 'Back to the gallery' }).click();
  await wait(1500);
}

// ---------- fav: star, favourites filter, zip, sticker sheet, PDF ----------
if (ONLY.includes('fav')) {
  await park();
  await start('fav');
  await wait(500);
  for (const name of [/sticker with a thick white/i, /sage green/i, /orange cat sticker/i, /lemon slice/i]) {
    const tile = page.getByRole('button', { name }).first();
    if (!(await tile.count())) { console.warn('no tile', name); continue; }
    await tile.hover();
    await wait(350);
    const card = tile.locator('xpath=ancestor::*[.//button[@aria-label="Star" or @aria-label="Unstar"]][1]');
    const star = card.locator('button[aria-label="Star"]').first();
    if (await star.count()) { await rect(`star-${String(name).slice(1, 8)}`, star); await star.click(); mark(`star-${String(name).slice(1, 8)}`); }
    await wait(450);
  }
  await park();
  await wait(500);
  mark('search');
  await page.getByRole('button', { name: 'Search the gallery' }).first().click();
  await wait(700);
  await rect('fav-toggle', page.getByRole('button', { name: 'Only favorites' }));
  await page.getByRole('button', { name: 'Only favorites' }).click();
  mark('favs');
  await wait(1400);
  await rect('fav-download', page.getByRole('link', { name: 'Download all favorites as a folder' }));
  await rect('fav-sheet', page.getByRole('button', { name: 'Put all favorites on the sticker sheet' }));
  await rect('search-bar', page.locator('.gallery-search, [class*="gallery-search"]').first());
  await shot('favourites');
  const dl = page.waitForEvent('download', { timeout: 30000 }).catch(() => null);
  await page.getByRole('link', { name: 'Download all favorites as a folder' }).click();
  mark('zip');
  const zip = await dl;
  if (zip) { meta.zip = { name: zip.suggestedFilename() }; await zip.delete().catch(() => {}); }
  await wait(1500);
  await page.getByRole('button', { name: 'Put all favorites on the sticker sheet' }).click();
  mark('sheet');
  await page.locator('[data-sheet]').waitFor();
  await wait(2600);
  await wait(1200);
  await stop();
  await page.getByRole('button', { name: 'Back to the gallery' }).click().catch(() => {});
  await wait(1200);
  await page.keyboard.press('Escape');
}


// ---------- sheet: the favourites on the sticker sheet, 9 per page (over 300 dpi, no soft-print warning), PDF ----------
if (ONLY.includes('sheet')) {
  await page.getByRole('button', { name: 'Open the sticker sheet' }).click();
  await page.locator('[data-sheet]').waitFor();
  await wait(1500);
  await park();
  await start('sheet');
  await wait(600);
  if (!(await page.locator('.sh-setup').count()) || !(await page.locator('.sh-setup.is-open, .sh-setup').first().isVisible())) {
    await page.getByRole('button', { name: 'Page setup' }).click();
    await wait(500);
  }
  await rect('preset-9', page.getByRole('radio', { name: '9 per page' }));
  await page.getByRole('radio', { name: '9 per page' }).click();
  mark('preset');
  await wait(1600);
  // nothing selected: the page reads as it will print
  const deselect = page.getByRole('button', { name: 'Deselect' });
  if (await deselect.count()) await deselect.first().click();
  await park();
  // let the layout toast go before the still
  await page.getByText(/Laid out/).waitFor({ state: 'hidden', timeout: 9000 }).catch(() => {});
  await wait(800);
  await shot('sheet');
  await rect('export', page.locator('.sh-export'));
  const pdf = page.waitForEvent('download', { timeout: 60000 }).catch(() => null);
  await page.locator('.sh-export').click();
  mark('pdf');
  const anyway = page.getByRole('button', { name: 'Export anyway' });
  if (await anyway.isVisible({ timeout: 1500 }).catch(() => false)) { console.warn('soft-print warning shown'); await anyway.click(); }
  const file = await pdf;
  if (file) { meta.pdf = { name: file.suggestedFilename() }; await file.delete().catch(() => {}); }
  mark('pdf-done');
  await wait(2000);
  await stop();
  await page.getByRole('button', { name: 'Back to the gallery' }).click().catch(() => {});
  await wait(1000);
}

// ---------- the final gallery still (all images, prompt bar empty) ----------
await page.goto(URL, { waitUntil: 'networkidle' });
await wait(2500);
await park();
await shot('gallery');
save();
await browser.close();
console.log('ok');
