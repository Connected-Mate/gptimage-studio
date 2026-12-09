// Copies/derives web assets from site/_src/assets into site/assets (idempotent).
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const SITE = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const SRC = path.join(SITE, '_src/assets');
const OUT = path.join(SITE, 'assets');
fs.mkdirSync(OUT, { recursive: true });
const files = fs.existsSync(SRC) ? fs.readdirSync(SRC) : [];
const manifest = {};

const newer = (a, b) => !fs.existsSync(b) || fs.statSync(a).mtimeMs > fs.statSync(b).mtimeMs;

// Screenshots: shot-*.{png,webp,jpg} -> <name>.webp/.jpg (1600w) + <name>@2x.webp (2880w when big enough)
const shots = {};
for (const f of files) {
  const m = f.match(/^(shot-[\w-]+)\.(png|webp|jpe?g)$/i);
  if (!m || /-phone$/.test(m[1])) continue;
  const prev = shots[m[1]];
  if (!prev || /png/i.test(m[2])) shots[m[1]] = f; // prefer the PNG master
}
for (const [name, f] of Object.entries(shots)) {
  const src = path.join(SRC, f);
  const meta = await sharp(src).metadata();
  const w1 = Math.min(1600, meta.width);
  const h1 = Math.round(meta.height * (w1 / meta.width));
  const outs = { webp: path.join(OUT, `${name}.webp`), jpg: path.join(OUT, `${name}.jpg`) };
  if (newer(src, outs.webp)) await sharp(src).resize(w1).webp({ quality: 82 }).toFile(outs.webp);
  if (newer(src, outs.jpg)) await sharp(src).resize(w1).flatten({ background: '#0a0a0a' }).jpeg({ quality: 82, mozjpeg: true }).toFile(outs.jpg);
  let x2 = null;
  if (meta.width >= 2400) {
    x2 = path.join(OUT, `${name}@2x.webp`);
    const w2 = Math.min(2880, meta.width);
    if (newer(src, x2)) await sharp(src).resize(w2).webp({ quality: 78 }).toFile(x2);
  }
  manifest[name] = { w: w1, h: h1, x2: !!x2, ratio: meta.width / meta.height };
}

// Icon -> favicons
const icon = files.find((f) => /^icon-512\.png$/i.test(f));
if (icon) {
  const src = path.join(SRC, icon);
  for (const [n, s] of [['icon-512.png', 512], ['icon-192.png', 192], ['apple-touch-icon.png', 180], ['favicon-32.png', 32]]) {
    const o = path.join(OUT, n);
    if (newer(src, o)) await sharp(src).resize(s, s).png().toFile(o);
  }
  manifest.icon = true;
}

// Video, posters, captions, transcript: copy as-is
for (const f of files) {
  if (/^(promo-(fr|en)\.(mp4|webm|vtt)|poster-(fr|en)\.jpg)$/i.test(f)) {
    const o = path.join(OUT, f);
    if (newer(path.join(SRC, f), o)) fs.copyFileSync(path.join(SRC, f), o);
    manifest[f] = true;
  }
}
// A fresh clone keeps only the published copies (the big masters stay out of git): count those too.
for (const f of ['promo-fr.mp4', 'promo-fr.webm', 'promo-fr.vtt', 'promo-en.mp4', 'promo-en.webm', 'promo-en.vtt', 'poster-fr.jpg', 'poster-en.jpg']) {
  if (fs.existsSync(path.join(OUT, f))) manifest[f] = true;
}
const tr = path.join(SRC, 'video/transcript.json');
if (fs.existsSync(tr)) manifest.transcript = JSON.parse(fs.readFileSync(tr, 'utf8'));

// gptimage mascot (small, for the companion block)
// Taken from a gptimage clone next to this repo (or GPTIMAGE_MASCOT); skipped if absent.
const mascot = process.env.GPTIMAGE_MASCOT || path.resolve(SRC, '../../../gptimage/assets/mascot.png');
const mo = path.join(OUT, 'gptimage-mascot.webp');
if (fs.existsSync(mascot)) {
  if (newer(mascot, mo)) await sharp(mascot).resize(192, 192).webp({ quality: 85 }).toFile(mo);
  const mj = path.join(OUT, 'gptimage-mascot.png');
  if (newer(mascot, mj)) await sharp(mascot).resize(192, 192).png({ palette: true }).toFile(mj);
  manifest.mascot = true;
} else if (fs.existsSync(mo)) manifest.mascot = true;

fs.writeFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(JSON.stringify(Object.keys(manifest)));
