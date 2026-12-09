#!/usr/bin/env node
// One command for the film, once captures/ exists (node capture.mjs against a running studio):
//   cd site/_src/video && npm i && node make.mjs
//   1. renders FR + EN 1920x1080 masters with Skia (render.mjs) into renders/
//   2. encodes the web cuts (H.264 faststart + VP9), posters, captions, transcript into ../assets/
// Flags: --lang fr|en (one language only), --poster <seconds> (poster frame, default 22.9).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import ffmpeg from 'ffmpeg-static';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ASSETS = path.resolve(HERE, '../assets');
const RENDERS = path.join(HERE, 'renders');
const val = (f) => { const i = process.argv.indexOf(`--${f}`); return i > 0 ? process.argv[i + 1] : undefined; };
const LANGS = val('lang') ? [val('lang')] : ['fr', 'en'];
const POSTER = val('poster') || '22.9';

function run(cmd, args) {
  const r = spawnSync(cmd, args, { stdio: 'inherit', cwd: HERE });
  if (r.status !== 0) throw new Error(`${path.basename(cmd)} ${args.slice(0, 3).join(' ')} failed (${r.status})`);
}
const ff = (args) => run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...args]);

fs.mkdirSync(ASSETS, { recursive: true });
fs.mkdirSync(RENDERS, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gis-video-'));
try {
  for (const l of LANGS) {
    run('node', ['render.mjs', '--lang', l]);
    const master = path.join(RENDERS, `gptimage-studio-${l}-16x9.mp4`);
    const mp4 = path.join(ASSETS, `promo-${l}.mp4`);
    const webm = path.join(ASSETS, `promo-${l}.webm`);
    const log = path.join(tmp, `pass-${l}`);
    // H.264 High, 2-pass, faststart, no audio track (the film is silent)
    ff(['-i', master, '-c:v', 'libx264', '-preset', 'veryslow', '-b:v', '700k', '-pass', '1', '-passlogfile', log, '-an', '-f', 'mp4', '/dev/null']);
    ff(['-i', master, '-c:v', 'libx264', '-preset', 'veryslow', '-b:v', '700k', '-maxrate', '1800k', '-bufsize', '3600k', '-pass', '2', '-passlogfile', log,
      '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-movflags', '+faststart', '-an', mp4]);
    ff(['-i', master, '-c:v', 'libvpx-vp9', '-b:v', '640k', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '2', '-pass', '1', '-passlogfile', log + 'v', '-an', '-f', 'webm', '/dev/null']);
    ff(['-i', master, '-c:v', 'libvpx-vp9', '-b:v', '640k', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '2', '-pass', '2', '-passlogfile', log + 'v', '-an', webm]);
    // poster (also the still for prefers-reduced-motion): the whiteboard chain, 1280x720
    run('node', ['render.mjs', '--lang', l, '--still', POSTER, '--out', tmp]);
    const png = path.join(tmp, `still-${l}-${Number(POSTER).toFixed(2)}.png`);
    const poster = path.join(ASSETS, `poster-${l}.jpg`);
    let q = 4;
    do { ff(['-i', png, '-vf', 'scale=1280:720:flags=lanczos', '-q:v', String(q), poster]); q++; } while (fs.statSync(poster).size > 150000 && q < 20);
    for (const [f, max] of [[mp4, 4 * 1024 * 1024], [webm, 4 * 1024 * 1024], [poster, 150000]]) {
      if (fs.statSync(f).size > max) throw new Error(`too big: ${f}`);
    }
  }
  run('node', ['captions.mjs', ASSETS, path.join(HERE, 'transcript.json')]);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
for (const l of LANGS) for (const f of [`promo-${l}.mp4`, `promo-${l}.webm`, `poster-${l}.jpg`, `promo-${l}.vtt`]) {
  console.log(`${String(fs.statSync(path.join(ASSETS, f)).size).padStart(9)}  site/_src/assets/${f}`);
}
