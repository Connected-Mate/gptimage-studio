/**
 * The link with gptimage (https://github.com/Connected-Mate/gptimage), the
 * companion that gives Claude Code the same image generation. Each one lives
 * without the other: the link is one shared, append-only file,
 *
 *   ~/.gptimage/history.jsonl   (the folder moves with GPTIMAGE_HOME)
 *
 * one JSON object per line:
 *   {"v":1,"ts":"<ISO8601>","source":"gptimage"|"studio","prompt":"…",
 *    "path":"<absolute png path>","size":"<WxH>"|null,"references":["<abs path>",…]}
 *
 * The studio adds a "studio" line for each image it makes, only when that
 * folder already exists (a studio on its own creates nothing outside its own
 * folders), and brings images made from Claude Code ("gptimage" lines) into
 * its gallery as copies, so the originals stay where they are. Lines that do
 * not parse, and files that are gone, are skipped without a word.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { dataDir, gallery, replaceGalleryJob } from "./gallery-store.js";
import { gptOutputDir, gptViewUrl } from "./gptimage.js";
import { readJsonFile, writeJsonFile } from "./json-store.js";
import { saveUploadedReference } from "./reference-assets.js";
import { loadSharp } from "./sharp-loader.js";

export function gptimageHome() {
  return process.env.GPTIMAGE_HOME ? path.resolve(process.env.GPTIMAGE_HOME) : path.join(os.homedir(), ".gptimage");
}

export function historyPath() {
  return path.join(gptimageHome(), "history.jsonl");
}

/** Is gptimage set up on this computer (its folder is there)? */
export function gptimageLinked() {
  try {
    return fs.statSync(gptimageHome()).isDirectory();
  } catch {
    return false;
  }
}

/** One history line, newline included. Exported for tests. */
export function historyLine({ source = "studio", prompt = "", file, width = 0, height = 0, references = [], ts = new Date().toISOString() }) {
  return `${JSON.stringify({
    v: 1,
    ts,
    source,
    prompt: String(prompt || ""),
    path: path.resolve(file),
    size: width && height ? `${width}x${height}` : null,
    references: references.filter(Boolean).map((item) => path.resolve(item))
  })}\n`;
}

/**
 * Adds a "studio" line for a finished image. Nothing happens when gptimage
 * is not set up here. One append of one whole line; the file is never
 * rewritten. Resolves to whether a line was written.
 */
export function appendStudioHistory(entry) {
  if (!gptimageLinked()) return false;
  try {
    fs.appendFileSync(historyPath(), historyLine({ ...entry, source: "studio" }));
    return true;
  } catch (error) {
    console.warn(`  [HEISS] Couldn’t add to the gptimage history: ${error.message}`);
    return false;
  }
}

/** The valid entries in some history text; anything malformed is skipped. Exported for tests. */
export function parseHistory(text = "") {
  const entries = [];
  for (const line of String(text).split("\n")) {
    if (!line.trim()) continue;
    try {
      const entry = JSON.parse(line);
      if (!entry || typeof entry !== "object" || typeof entry.path !== "string" || !path.isAbsolute(entry.path)) continue;
      if (entry.source !== "gptimage" && entry.source !== "studio") continue;
      entries.push({
        ts: typeof entry.ts === "string" && !Number.isNaN(Date.parse(entry.ts)) ? entry.ts : "",
        source: entry.source,
        prompt: typeof entry.prompt === "string" ? entry.prompt : "",
        path: entry.path,
        size: typeof entry.size === "string" ? entry.size : null,
        references: Array.isArray(entry.references) ? entry.references.filter((item) => typeof item === "string" && path.isAbsolute(item)) : []
      });
    } catch { /* a malformed line */ }
  }
  return entries;
}

const importedPath = path.join(dataDir, "gptimage-imported.json");
let imported = null;
function importedKeys() {
  if (!imported) {
    try {
      imported = new Set(readJsonFile(importedPath)?.keys || []);
    } catch {
      imported = new Set();
    }
  }
  return imported;
}
function rememberImported(key) {
  importedKeys().add(key);
  try {
    writeJsonFile(importedPath, { version: 1, keys: [...importedKeys()] });
  } catch (error) {
    console.warn(`  [HEISS] Couldn’t save the gptimage import list: ${error.message}`);
  }
}

const entryKey = (entry) => crypto.createHash("sha256").update(`${entry.ts}\n${entry.path}`).digest("hex").slice(0, 24);
const isPng = (file) => /\.png$/i.test(file);

function readFileIfThere(file) {
  try {
    return fs.statSync(file).isFile() ? fs.readFileSync(file) : null;
  } catch {
    return null;
  }
}

/** Kept copies of an image's references, so "Use these settings" brings them back. Missing ones are skipped. */
async function keepReferences(files) {
  const kept = [];
  for (const [index, file] of files.slice(0, 6).entries()) {
    const buffer = readFileIfThere(file);
    if (!buffer) continue;
    try {
      const asset = await saveUploadedReference({ buffer, name: path.basename(file) }, { source: "run" });
      kept.push({ slot: index ? `reference_${index + 1}` : "reference", assetId: asset.id, name: asset.name });
    } catch { /* not an image the studio reads */ }
  }
  return kept;
}

/**
 * Brings in images made from Claude Code that the gallery has not seen.
 * Each is copied into the studio's own image folder; deleting it here never
 * touches the original. Resolves to how many came in.
 */
export async function importGptimageHistory() {
  const text = (() => {
    try {
      return fs.readFileSync(historyPath(), "utf8");
    } catch {
      return "";
    }
  })();
  if (!text) return 0;
  const keys = importedKeys();
  const sharp = await loadSharp();
  let added = 0;
  for (const entry of parseHistory(text)) {
    if (entry.source !== "gptimage" || !isPng(entry.path)) continue;
    const key = entryKey(entry);
    const jobId = `gptimage-${key}`;
    if (keys.has(key) || gallery.some((item) => item.jobId === jobId)) continue;
    const buffer = readFileIfThere(entry.path);
    if (!buffer) continue;
    const meta = sharp ? await sharp(buffer).metadata().catch(() => ({})) : {};
    const name = `claude-code-${key.slice(0, 10)}.png`;
    fs.writeFileSync(path.join(gptOutputDir(), name), buffer);
    const createdAt = entry.ts || new Date().toISOString();
    const prompt = entry.prompt || "Image from Claude Code";
    const referenceAssets = await keepReferences(entry.references);
    const width = Number(meta.width || 0);
    const height = Number(meta.height || 0);
    replaceGalleryJob(jobId, [{
      id: jobId,
      jobId,
      index: 0,
      url: gptViewUrl(name),
      filename: name,
      type: "image",
      status: "done",
      completedAt: createdAt,
      width,
      height,
      model: "gpt-image",
      prompt,
      negative: "",
      origin: "gptimage"
    }], { kind: "image", prompt, model: "gpt-image", width, height, createdAt, referenceAssets, startImageId: referenceAssets[0]?.assetId || "", startImageName: referenceAssets[0]?.name || "" }, new Map());
    rememberImported(key);
    added += 1;
  }
  if (added) console.log(`  [HEISS] Added ${added} image${added === 1 ? "" : "s"} made from Claude Code.`);
  return added;
}

let watching = null;

/** Looks at the history at start-up and whenever it changes; quiet while gptimage is not here. */
export function startGptimageLink({ intervalMs = 5_000 } = {}) {
  if (watching) return watching;
  let last = "";
  let busy = false;
  const tick = async () => {
    if (busy) return;
    let stamp = "";
    try {
      const stat = fs.statSync(historyPath());
      stamp = `${stat.size}:${stat.mtimeMs}`;
    } catch {
      return;
    }
    if (stamp === last) return;
    busy = true;
    try {
      await importGptimageHistory();
      last = stamp;
    } catch (error) {
      console.warn(`  [HEISS] Skipped the gptimage history: ${error.message}`);
    } finally {
      busy = false;
    }
  };
  setTimeout(tick, 2_000).unref?.();
  watching = setInterval(tick, intervalMs);
  watching.unref?.();
  return watching;
}
