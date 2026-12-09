#!/usr/bin/env node
// Site screenshots and icon, from the real captures (captures/shots/, made by capture.mjs)
// and the app's own mark (public/favicon.svg). Uses sharp from the app's node_modules.
//   node shots.mjs   -> ../assets/shot-*.{png,webp,jpg}, ../assets/icon-512.png
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const sharp = createRequire(path.join(ROOT, 'package.json'))('sharp');
const SHOTS = path.join(HERE, 'captures/shots');
const ASSETS = path.resolve(HERE, '../assets');
fs.mkdirSync(ASSETS, { recursive: true });

const list = [
  ['gallery', 'shot-gallery'],
  ['references', 'shot-references'],
  ['whiteboard', 'shot-whiteboard'],
  ['sheet', 'shot-sheet'],
  ['favourites', 'shot-favourites'],
  ['gallery-phone', 'shot-gallery-phone'],
];
for (const [src, out] of list) {
  const file = path.join(SHOTS, `${src}.png`);
  if (!fs.existsSync(file)) { console.warn('missing', file); continue; }
  const img = () => sharp(file).resize({ width: 2880, withoutEnlargement: true });
  await img().png({ compressionLevel: 9, palette: false }).toFile(path.join(ASSETS, `${out}.png`));
  let q = 82, webp;
  do { webp = await img().webp({ quality: q, effort: 6 }).toBuffer(); q -= 4; } while (webp.length > 300 * 1024 && q > 50);
  fs.writeFileSync(path.join(ASSETS, `${out}.webp`), webp);
  await img().jpeg({ quality: 82, mozjpeg: true }).toFile(path.join(ASSETS, `${out}.jpg`));
  for (const ext of ['png', 'webp', 'jpg']) console.log(String(fs.statSync(path.join(ASSETS, `${out}.${ext}`)).size).padStart(9), `${out}.${ext}`);
}

// icon: the app's mark exactly as public/favicon.png draws it (black on white), at 512 px
const svg = fs.readFileSync(path.join(ROOT, 'public/favicon.svg'), 'utf8').replace(/<style>.*?<\/style>/s, '<style>path{fill:#000}</style>');
await sharp(Buffer.from(svg), { density: 512 / 110 * 72 }).resize(448, 448).flatten({ background: '#ffffff' }).extend({ top: 32, bottom: 32, left: 32, right: 32, background: '#ffffff' }).png().toFile(path.join(ASSETS, 'icon-512.png'));
console.log(String(fs.statSync(path.join(ASSETS, 'icon-512.png')).size).padStart(9), 'icon-512.png');
