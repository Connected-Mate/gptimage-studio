#!/usr/bin/env node
// GPT Image Studio presentation film, composed headless with Skia (@napi-rs/canvas) and piped
// as raw frames into ffmpeg-static. No browser renders the film: the app pictures are the real
// screen recordings made by capture.mjs (captures/), the type is Geist (the app's own font,
// @fontsource-variable/geist from the app's node_modules), the mark is public/favicon.svg,
// the colours are the site's (ember #ff9a52 on near-black #0a0a0a, light cards #faf9f7).
//
//   node render.mjs --lang fr                      -> renders/gptimage-studio-fr-16x9.mp4 (master)
//   node render.mjs --lang en --still 5,12.5       -> renders/still-en-5.00.png …
//   node render.mjs --lang fr --still 20 --jpg     -> JPEG still
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createCanvas, loadImage, GlobalFonts, Path2D } from '@napi-rs/canvas';
import ffmpeg from 'ffmpeg-static';
import { COPY } from './copy.mjs';
import { BEATS as B, DURATION, PLAY } from './beats.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const CAP = path.join(HERE, 'captures');
const OUT = path.join(HERE, 'renders');
const FPS = 30, W = 1920, H = 1080;

const args = {};
process.argv.slice(2).forEach((a, i, all) => {
  if (a.startsWith('--')) args[a.slice(2)] = all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true;
});
const LANG = args.lang || 'fr';
const T = COPY[LANG];
if (!T) throw new Error(`unknown --lang ${LANG}`);

// ---------- font: Geist, the app's own (variable, all weights) ----------
const fontDir = path.join(ROOT, 'node_modules/@fontsource-variable/geist/files');
if (!fs.existsSync(fontDir)) throw new Error('Geist not found: run `npm install` at the repo root first');
GlobalFonts.registerFromPath(path.join(fontDir, 'geist-latin-wght-normal.woff2'), 'Geist');
GlobalFonts.registerFromPath(path.join(fontDir, 'geist-latin-ext-wght-normal.woff2'), 'Geist Ext');
const FONT = 'Geist, "Geist Ext"';

// ---------- palette (site/_src/project.json theme) ----------
const C = { page: '#0a0a0a', ink: '#f4f4f4', muted: '#8f8f8f', card: '#faf9f7', cardInk: '#141414', line: 'rgba(255,255,255,0.12)', accent: '#ff9a52' };

// ---------- easing ----------
function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (t) => ((ax * t + bx) * t + cx) * t;
  const sy = (t) => ((ay * t + by) * t + cy) * t;
  const dx = (t) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) {
      const e = sx(t) - x, d = dx(t);
      if (Math.abs(e) < 1e-6 || Math.abs(d) < 1e-6) break;
      t -= e / d;
    }
    return sy(Math.min(1, Math.max(0, t)));
  };
}
const ease = { out: bezier(0.22, 1, 0.36, 1), inOut: bezier(0.65, 0, 0.35, 1), in: bezier(0.5, 0, 0.75, 0) };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, p) => a + (b - a) * p;
const prog = (t, a, b, fn = ease.out) => fn(clamp((t - a) / (b - a)));

// ---------- recordings ----------
const META = JSON.parse(fs.readFileSync(path.join(CAP, 'meta.json'), 'utf8'));
const VW = META.viewport.w, VH = META.viewport.h;
const R = Object.fromEntries(Object.entries(META.rects).map(([k, r]) => [k, { x: r.x, y: r.y, w: r.width, h: r.height }]));
const M = META.marks;
const INDEX = {};
for (const seg of ['ref', 'wb', 'fav', 'sheet']) INDEX[seg] = JSON.parse(fs.readFileSync(path.join(CAP, seg, 'index.json'), 'utf8'));
// the frame on screen at source time s: the last one painted at or before s
function frameAt(seg, s) {
  const ix = INDEX[seg];
  let lo = 0, hi = ix.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ix[mid].t <= s) lo = mid; else hi = mid - 1;
  }
  return `${seg}/${ix[lo].f}`;
}
const cache = new Map();
async function img(file) {
  if (cache.has(file)) return cache.get(file);
  const im = await loadImage(path.isAbsolute(file) ? file : path.join(CAP, file));
  cache.set(file, im);
  if (cache.size > 24) cache.delete(cache.keys().next().value);
  return im;
}
// film time -> { seg, s } (source time in that recording)
function playAt(t) {
  let i = PLAY.findIndex(([a, z]) => t >= a && t < z);
  if (i < 0) i = t < PLAY[0][0] ? 0 : PLAY.length - 1;
  const [a, z, seg, sa, sz] = PLAY[i];
  return { i, seg, s: lerp(sa, sz, clamp((t - a) / (z - a))) };
}
// film time of a source mark (inside the plays of that segment)
function filmOf(seg, s) {
  for (const [a, z, g, sa, sz] of PLAY) if (g === seg && s >= sa && s <= sz) return a + ((s - sa) / (sz - sa)) * (z - a);
  return -1;
}

// ---------- the screen card: the app, framed ----------
const CARD = { w: 1312, h: 820, x: (W - 1312) / 2, y: 214, r: 22 };
const FULL = { x: 0, y: 0, w: VW };
function camOn(r, pad = 40, minW = 560) {
  let w = Math.max(minW, r.w + pad * 2, (r.h + pad * 2) * (VW / VH));
  w = Math.min(w, VW);
  const h = w * (VH / VW);
  return { x: clamp(r.x + r.w / 2 - w / 2, 0, VW - w), y: clamp(r.y + r.h / 2 - h / 2, 0, VH - h), w };
}
const camLerp = (a, b, p) => ({ x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p), w: lerp(a.w, b.w, p) });

function rrect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function drawShot(ctx, im, cam, y, o) {
  const k = im.width / VW; // image px per CSS px
  ctx.globalAlpha = o;
  ctx.drawImage(im, cam.x * k, cam.y * k, cam.w * k, cam.w * (VH / VW) * k, CARD.x, y, CARD.w, CARD.h);
}
function drawCard(ctx, layers, cam, { o = 1, rise = 0 } = {}) {
  if (o <= 0) return;
  const y = CARD.y + rise;
  ctx.save();
  ctx.globalAlpha = o;
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 60;
  ctx.shadowOffsetY = 24;
  rrect(ctx, CARD.x, y, CARD.w, CARD.h, CARD.r);
  ctx.fillStyle = C.page;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.clip();
  for (const [im, lo] of layers) drawShot(ctx, im, cam, y, o * lo);
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = o;
  rrect(ctx, CARD.x + 0.5, y + 0.5, CARD.w - 1, CARD.h - 1, CARD.r);
  ctx.strokeStyle = C.line;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}
function toFrame(r, cam, rise = 0) {
  const k = CARD.w / cam.w;
  return { x: CARD.x + (r.x - cam.x) * k, y: CARD.y + rise + (r.y - cam.y) * k, w: r.w * k, h: r.h * k, k };
}
// ember ring where a real click happened (the headless browser paints no pointer)
function tap(ctx, r, cam, t, t0) {
  const p = clamp((t - t0) / 0.7);
  if (!r || t0 < 0 || p <= 0 || p >= 1) return;
  const f = toFrame(r, cam);
  ctx.save();
  ctx.globalAlpha = (1 - p) * 0.95;
  ctx.strokeStyle = C.accent;
  ctx.lineWidth = 4;
  const g = 5 + ease.out(p) * 14;
  rrect(ctx, f.x - g, f.y - g, f.w + g * 2, f.h + g * 2, 12 + g);
  ctx.stroke();
  ctx.restore();
}
// a steady ember outline (the new picture)
function outline(ctx, r, cam, o) {
  if (o <= 0) return;
  const f = toFrame(r, cam);
  ctx.save();
  ctx.globalAlpha = o;
  ctx.strokeStyle = C.accent;
  ctx.lineWidth = 4;
  rrect(ctx, f.x - 7, f.y - 7, f.w + 14, f.h + 14, 16);
  ctx.stroke();
  ctx.restore();
}

// ---------- text ----------
function line(ctx, str, x, y, { size = 56, weight = 600, color = C.ink, align = 'center', o = 1, rise = 0, track = -0.025 } = {}) {
  if (o <= 0.001) return;
  ctx.save();
  ctx.globalAlpha = o;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.letterSpacing = `${track * size}px`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y + rise);
  ctx.restore();
}
function headline(ctx, t, a, z, str, note) {
  const p = prog(t, a, a + 0.6);
  const q = prog(t, z - 0.35, z, ease.in);
  const o = p * (1 - q);
  line(ctx, str, W / 2, 126, { size: 56, o, rise: (1 - p) * 18 - q * 10 });
  if (note) {
    const p2 = prog(t, a + 0.15, a + 0.75);
    line(ctx, note, W / 2, 178, { size: 27, weight: 400, color: C.muted, o: p2 * (1 - q), rise: (1 - p2) * 14, track: -0.005 });
  }
}
function chip(ctx, str, cx, cy, o, { size = 30, accent = false } = {}) {
  if (o <= 0) return;
  ctx.save();
  ctx.globalAlpha = o;
  ctx.font = `500 ${size}px ${FONT}`;
  ctx.letterSpacing = `${-0.01 * size}px`;
  const w = ctx.measureText(str).width + size * 1.4;
  const h = size * 2;
  rrect(ctx, cx - w / 2, cy - h / 2, w, h, h / 2);
  ctx.fillStyle = accent ? C.accent : C.card;
  ctx.fill();
  ctx.fillStyle = C.cardInk;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, cx, cy + 1);
  ctx.restore();
}

// ---------- the mark: public/favicon.svg, drawn as vector on a light card (= icon-512.png) ----------
const SVG = fs.readFileSync(path.join(ROOT, 'public/favicon.svg'), 'utf8');
const MARK = [...SVG.matchAll(/<path d="([^"]+)"/g)].map((m) => new Path2D(m[1]));
function mark(ctx, cx, cy, size, o = 1) {
  if (o <= 0) return;
  ctx.save();
  ctx.globalAlpha = o;
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.shadowColor = 'rgba(255,154,82,0.28)';
  ctx.shadowBlur = size * 0.35;
  rrect(ctx, 0, 0, size, size, size * 0.23);
  ctx.fillStyle = C.card;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  const s = (size * 0.7) / 110;
  ctx.translate(size * 0.15 - 58 * s, size * 0.15 - 58 * s);
  ctx.scale(s, s);
  ctx.fillStyle = C.cardInk;
  for (const p of MARK) ctx.fill(p);
  ctx.restore();
}

// ---------- background: near-black, a slow ember glow that drifts and breathes ----------
function background(ctx, t) {
  ctx.fillStyle = C.page;
  ctx.fillRect(0, 0, W, H);
  const gx = W / 2 + Math.sin(t * 0.35) * 260, gy = 40 + Math.cos(t * 0.27) * 50;
  const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, 900);
  const a = 0.13 + 0.04 * Math.sin(t * 0.8);
  g.addColorStop(0, `rgba(255,154,82,${a})`);
  g.addColorStop(1, 'rgba(255,154,82,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

// ---------- cameras per beat (CSS px of the 1440x900 app) ----------
const camComposer = camOn({ x: 260, y: 740, w: 920, h: 150 }, 10, 680);
const camResult = camOn({ x: 0, y: 0, w: 880, h: 560 }, 0, 880);
const camNodes = camOn({ x: 560, y: 270, w: 680, h: 360 }, 20, 820);
function cameraAt(t) {
  if (t < B.ref.type) return FULL;
  if (t < B.gen.a) return camLerp(FULL, camComposer, prog(t, B.ref.type, B.ref.type + 0.8, ease.inOut));
  if (t < B.result.a) return camLerp(camComposer, FULL, prog(t, B.gen.a - 0.2, B.gen.a + 0.4, ease.inOut));
  if (t < B.wb.a) return camLerp(FULL, camResult, prog(t, B.result.a + 0.2, B.result.a + 1.2, ease.inOut));
  if (t < B.fav.a) {
    const added = filmOf('wb', M.wb.added + 0.3);
    if (t < added) return camLerp(camResult, FULL, prog(t, B.wb.a - 0.2, B.wb.a + 0.4, ease.inOut));
    const back = 20.6;
    if (t < back) return camLerp(FULL, camNodes, prog(t, added, added + 0.6, ease.inOut));
    return camLerp(camNodes, FULL, prog(t, back + 0.3, back + 1.2, ease.inOut));
  }
  return FULL;
}

// ---------- frame ----------
const TEAPOT = path.join(path.resolve(HERE, '../../..'), 'site/_src/video/captures/drag-teapot.png');
async function frame(ctx, t) {
  background(ctx, t);

  // 1. promise: mark, name, headline
  if (t < B.intro.z + 0.1) {
    const q = prog(t, B.intro.z - 0.45, B.intro.z, ease.in);
    const pi = prog(t, 0.1, 0.9);
    mark(ctx, W / 2, 360 - q * 30, 150 * (0.86 + 0.14 * pi), pi * (1 - q));
    line(ctx, T.name, W / 2, 560, { size: 92, o: prog(t, 0.35, 1.0) * (1 - q), rise: (1 - prog(t, 0.35, 1.0)) * 20 - q * 30, track: -0.04 });
    line(ctx, T.promise, W / 2, 650, { size: 46, weight: 500, o: prog(t, 0.8, 1.5) * (1 - q), rise: (1 - prog(t, 0.8, 1.5)) * 18 - q * 30 });
    line(ctx, T.tagline, W / 2, 712, { size: 29, weight: 400, color: C.muted, o: prog(t, 1.2, 1.9) * (1 - q), rise: -q * 30, track: -0.005 });
  }

  // 2. the app, on a card, from the first drag to the sticker sheet
  if (t >= B.ref.a && t < B.end.a + 0.4) {
    const now = playAt(t);
    const layers = [[await img(frameAt(now.seg, now.s)), 1]];
    // cross-fade where one recording hands over to the next
    const [pa] = PLAY[now.i];
    const prev = PLAY[now.i - 1];
    if (prev && prev[2] !== now.seg && t - pa < 0.4) {
      const k = (t - pa) / 0.4;
      layers.unshift([await img(frameAt(prev[2], prev[4])), 1]);
      layers[1][1] = ease.inOut(k);
    }
    const p = prog(t, B.ref.a, B.ref.a + 0.8);
    const q = prog(t, B.end.a - 0.3, B.end.a + 0.3, ease.in);
    const cam = cameraAt(t);
    drawCard(ctx, layers, cam, { o: p * (1 - q), rise: (1 - p) * 60 + q * 30 });

    // the dragged picture (Chrome paints no drag image headless): the real gallery file
    const dp = M.ref['drag-path'];
    const g0 = filmOf('ref', dp.a - 0.25), g1 = filmOf('ref', dp.a + dp.ms / 1000), gd = filmOf('ref', M.ref.drop);
    if (t >= g0 && t < gd + 0.3) {
      const pf = prog(t, filmOf('ref', dp.a), g1, ease.inOut);
      const pd = prog(t, gd, gd + 0.3, ease.in);
      const pu = prog(t, g0, g0 + 0.25);
      const at = { x: lerp(dp.from.x, dp.to.x, pf), y: lerp(dp.from.y, dp.to.y, pf), w: 0, h: 0 };
      const f = toFrame(at, cam);
      const shot = await img(TEAPOT);
      const w = 150 * f.k * (1 - pd * 0.5) * (0.9 + 0.1 * pu);
      ctx.save();
      ctx.globalAlpha = 0.92 * pu * (1 - pd);
      ctx.translate(f.x, f.y);
      ctx.rotate(-0.05 * pf);
      ctx.shadowColor = 'rgba(0,0,0,0.55)';
      ctx.shadowBlur = 30;
      ctx.shadowOffsetY = 12;
      rrect(ctx, -w / 2, -w / 2, w, w, 10);
      ctx.fillStyle = '#222';
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.clip();
      ctx.drawImage(shot, -w / 2, -w / 2, w, w);
      ctx.restore();
    }
    // clicks
    tap(ctx, R.generate, cam, t, filmOf('ref', M.ref.go) - 0.1);
    tap(ctx, R['wb-go'], cam, t, filmOf('wb', M.wb.go) - 0.1);
    for (const k of ['star-sticker', 'star-sage gr', 'star-orange ', 'star-lemon s']) tap(ctx, R[k], cam, t, filmOf('fav', M.fav[k]) - 0.1);
    tap(ctx, R['fav-toggle'], cam, t, filmOf('fav', M.fav.favs) - 0.1);
    tap(ctx, R['fav-download'], cam, t, filmOf('fav', M.fav.zip) - 0.1);
    tap(ctx, R['fav-sheet'], cam, t, filmOf('fav', M.fav.sheet) - 0.1);
    tap(ctx, R.export, cam, t, filmOf('sheet', M.sheet.pdf) - 0.1);
    // the new picture, first in the gallery
    outline(ctx, R['new-tile'], cam, prog(t, B.result.a + 0.6, B.result.a + 1.0) * (1 - prog(t, B.result.z - 0.3, B.result.z)));

    headline(ctx, t, B.ref.a + 0.3, B.ref.type, T.ref, T.refNote);
    headline(ctx, t, B.ref.type, B.ref.z, T.type);
    headline(ctx, t, B.gen.a, B.gen.z, T.gen, T.genNote);
    headline(ctx, t, B.result.a, B.result.z, T.result);
    headline(ctx, t, B.wb.a, B.wb.z, T.wb, T.wbNote);
    headline(ctx, t, B.fav.a, B.fav.zip, T.fav);
    headline(ctx, t, B.fav.zip, B.fav.z, T.zip);
    headline(ctx, t, B.sheet.a, B.sheet.z, T.sheet);
    // the wait is squeezed: say so, with a running bar
    for (const [a, z, , sa, sz] of PLAY) {
      const speed = (sz - sa) / (z - a);
      if (speed < 10 || t < a || t >= z) continue;
      const o = prog(t, a, a + 0.2) * (1 - prog(t, z - 0.2, z));
      chip(ctx, `×${Math.round(speed / 5) * 5}`, CARD.x + CARD.w - 50, CARD.y - 34, o, { size: 22, accent: true });
    }
  }

  // 3. end card
  if (t >= B.end.a) {
    const e = B.end.a;
    const pi = prog(t, e + 0.2, e + 0.9);
    mark(ctx, W / 2, 320, 140 * (0.86 + 0.14 * pi), pi);
    line(ctx, T.name, W / 2, 500, { size: 88, o: prog(t, e + 0.4, e + 1.0), rise: (1 - prog(t, e + 0.4, e + 1.0)) * 18, track: -0.04 });
    line(ctx, T.endLine, W / 2, 584, { size: 40, weight: 500, o: prog(t, e + 0.7, e + 1.3), rise: (1 - prog(t, e + 0.7, e + 1.3)) * 14 });
    const pu = prog(t, e + 1.0, e + 1.6);
    chip(ctx, T.url, W / 2, 690 + (1 - pu) * 14, pu, { size: 30, accent: true });
    line(ctx, T.endChips, W / 2, 800, { size: 28, weight: 400, color: C.muted, o: prog(t, e + 1.3, e + 1.9), track: -0.005 });
  }
}

// ---------- main ----------
// the dragged picture = the gallery tile itself, cut from the first frame of the recording
if (!fs.existsSync(TEAPOT)) {
  const first = await loadImage(path.join(CAP, frameAt('ref', 0)));
  const k = first.width / VW, r = R['teapot-tile'];
  const c = createCanvas(Math.round(r.w * k), Math.round(r.h * k));
  c.getContext('2d').drawImage(first, r.x * k, r.y * k, r.w * k, r.h * k, 0, 0, c.width, c.height);
  fs.writeFileSync(TEAPOT, c.toBuffer('image/png'));
}
fs.mkdirSync(OUT, { recursive: true });
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');

if (args.still != null) {
  for (const t of String(args.still).split(',').map(Number)) {
    await frame(ctx, t);
    const f = path.join(args.out || OUT, `still-${LANG}-${t.toFixed(2)}.${args.jpg ? 'jpg' : 'png'}`);
    fs.writeFileSync(f, args.jpg ? canvas.toBuffer('image/jpeg', Number(args.q || 90)) : canvas.toBuffer('image/png'));
    console.log(f);
  }
} else {
  const file = args.output || path.join(OUT, `gptimage-studio-${LANG}-16x9.mp4`);
  const ff = spawn(ffmpeg, [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', String(FPS), '-i', '-',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', '-profile:v', 'high',
    '-movflags', '+faststart', '-metadata', `title=GPT Image Studio (${LANG.toUpperCase()})`, file,
  ], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res, rej) => ff.on('close', (c) => (c === 0 ? res() : rej(new Error(`ffmpeg exited ${c}`)))));
  const n1 = Math.round(DURATION * FPS);
  const started = Date.now();
  for (let n = 0; n < n1; n++) {
    await frame(ctx, n / FPS);
    if (!ff.stdin.write(Buffer.from(canvas.data()))) await new Promise((r) => ff.stdin.once('drain', r));
    if (n % 150 === 0) process.stdout.write(`\r${LANG} frame ${n}/${n1}  ${((Date.now() - started) / 1000).toFixed(0)}s`);
  }
  ff.stdin.end();
  await done;
  console.log(`\n${file}`);
}
