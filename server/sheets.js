import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { cleanMediaUrl } from "./boards.js";
import { dataDir } from "./gallery-store.js";
import { readJsonFile, removeJsonFile, writeJsonFile } from "./json-store.js";

/**
 * Sticker sheets, in data/sheets/<id>.json: pages of a real paper size with
 * pictures laid out on them in millimetres, ready to export as a PDF for a
 * print shop (src/app/sheet/). One file per sheet, like the whiteboards.
 *
 * The browser owns the layout; this checks shape and bounds and keeps the
 * file. Every save names the revision it started from, so two devices editing
 * the same sheet can't silently overwrite each other (a stale save gets 409
 * and the sheet as it is now).
 *
 * Nothing from Hidden is ever kept here: a sheet file is plain text in the
 * open data folder.
 */

const folder = () => path.join(dataDir, "sheets");
const fileFor = (id) => path.join(folder(), `${id}.json`);

export const sheetLimits = { sheets: 200, items: 2000, pages: 200, name: 60, text: 240 };
/** Paper sizes in millimetres, portrait. */
export const sheetPapers = { A5: [148, 210], A4: [210, 297], A3: [297, 420], Letter: [215.9, 279.4] };
export const sheetRotations = [0, 90, 180, 270];

const idPattern = /^[\w-]{1,64}$/;
const cleanId = (value) => (idPattern.test(String(value ?? "")) ? String(value) : "");
const text = (value, max = sheetLimits.text) => String(value ?? "").slice(0, max);
const finite = (value, fallback = 0, min = -1e7, max = 1e7) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};
// A tenth of a millimetre is finer than any print shop cuts.
const mm = (value, fallback, min, max) => Math.round(finite(value, fallback, min, max) * 10) / 10;
const isHiddenRef = (value) => /^vault:/.test(String(value || "")) || /^\/api\/vault\//.test(String(value || ""));

export function cleanSheetName(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, sheetLimits.name);
}

export function cleanSettings(value = {}) {
  const raw = value && typeof value === "object" ? value : {};
  return {
    paper: Object.hasOwn(sheetPapers, raw.paper) ? raw.paper : "A4",
    orientation: raw.orientation === "landscape" ? "landscape" : "portrait",
    margin: mm(raw.margin, 5, 0, 50),
    gap: mm(raw.gap, 5, 0, 50),
    bleed: mm(raw.bleed, 0, 0, 10),
    cutLines: Boolean(raw.cutLines),
    columns: Math.round(finite(raw.columns, 2, 1, 12)),
    rows: Math.round(finite(raw.rows, 2, 1, 12))
  };
}

function cleanImage(value = {}) {
  const raw = value && typeof value === "object" ? value : {};
  const url = cleanMediaUrl(raw.url);
  if (!url || isHiddenRef(raw.assetId)) return null;
  return {
    url,
    thumbnailUrl: cleanMediaUrl(raw.thumbnailUrl) || url,
    name: text(raw.name),
    width: Math.round(finite(raw.width, 0, 0, 100000)),
    height: Math.round(finite(raw.height, 0, 0, 100000)),
    ...(raw.galleryItemId && !isHiddenRef(raw.galleryItemId) ? { galleryItemId: text(raw.galleryItemId, 2048) } : {})
  };
}

function cleanItem(value, pageCount) {
  if (!value || typeof value !== "object") return null;
  const id = cleanId(value.id);
  const image = cleanImage(value.image);
  if (!id || !image) return null;
  return {
    id,
    page: Math.round(finite(value.page, 0, 0, pageCount - 1)),
    x: mm(value.x, 0, -1000, 2000),
    y: mm(value.y, 0, -1000, 2000),
    w: mm(value.w, 50, 2, 2000),
    h: mm(value.h, 50, 2, 2000),
    rotation: sheetRotations.includes(Number(value.rotation)) ? Number(value.rotation) : 0,
    image
  };
}

/** A sheet as it is kept: known settings, pictures from the studio only, every one on a page that exists. */
export function cleanSheet(value, { id, createdAt, revision } = {}) {
  const raw = value && typeof value === "object" ? value : {};
  const pageCount = Math.round(finite(raw.pageCount, 1, 1, sheetLimits.pages));
  const seen = new Set();
  const items = (Array.isArray(raw.items) ? raw.items : [])
    .map((item) => cleanItem(item, pageCount))
    .filter((item) => item && !seen.has(item.id) && seen.add(item.id))
    .slice(0, sheetLimits.items);
  const now = new Date().toISOString();
  return {
    id: id || cleanId(raw.id),
    name: cleanSheetName(raw.name) || "Sticker sheet",
    createdAt: createdAt || text(raw.createdAt, 40) || now,
    updatedAt: now,
    revision: Number.isInteger(revision) ? revision : Math.max(0, Math.round(finite(raw.revision, 0, 0, 1e12))),
    settings: cleanSettings(raw.settings),
    pageCount,
    items
  };
}

function readSheetFile(id) {
  if (!cleanId(id)) return null;
  try {
    const sheet = readJsonFile(fileFor(id));
    return sheet && typeof sheet === "object" && sheet.id === id ? sheet : null;
  } catch {
    return null;
  }
}

export function listSheets() {
  let names = [];
  try {
    names = fs.readdirSync(folder()).filter((name) => /^[\w-]{1,64}\.json$/.test(name));
  } catch {
    return [];
  }
  return names
    .map((name) => readSheetFile(name.slice(0, -5)))
    .filter(Boolean)
    .map((sheet) => ({ id: sheet.id, name: sheet.name, updatedAt: sheet.updatedAt, createdAt: sheet.createdAt, itemCount: sheet.items?.length || 0, pageCount: sheet.pageCount || 1 }))
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
}

export function getSheet(id) {
  return readSheetFile(id);
}

export function createSheet({ name } = {}) {
  if (listSheets().length >= sheetLimits.sheets) throw Object.assign(new Error(`You can keep up to ${sheetLimits.sheets} sheets. Delete one first.`), { status: 409 });
  const id = crypto.randomUUID();
  const sheet = cleanSheet({ name: cleanSheetName(name) || "Sticker sheet" }, { id, revision: 1 });
  writeJsonFile(fileFor(id), sheet, { compact: true });
  return sheet;
}

/**
 * Saves a sheet. `baseRevision` is the revision the browser last had: when
 * someone else saved since, nothing is written and the error carries the
 * sheet as it is now (status 409), so the browser can show that instead.
 */
export function saveSheet(id, value, baseRevision) {
  const current = readSheetFile(id);
  if (!current) throw Object.assign(new Error("That sheet is gone. It may have been deleted on another device."), { status: 404 });
  if (baseRevision !== undefined && baseRevision !== null && Number(baseRevision) !== current.revision) {
    throw Object.assign(new Error("This sheet changed on another device."), { status: 409, sheet: current });
  }
  const sheet = cleanSheet(value, { id, createdAt: current.createdAt, revision: current.revision + 1 });
  writeJsonFile(fileFor(id), sheet, { compact: true });
  return sheet;
}

export function renameSheet(id, name) {
  const current = readSheetFile(id);
  if (!current) throw Object.assign(new Error("That sheet is gone."), { status: 404 });
  const clean = cleanSheetName(name);
  if (!clean) throw Object.assign(new Error("Give the sheet a name."), { status: 400 });
  const sheet = { ...current, name: clean, updatedAt: new Date().toISOString(), revision: current.revision + 1 };
  writeJsonFile(fileFor(id), sheet, { compact: true });
  return sheet;
}

export function deleteSheet(id) {
  if (!readSheetFile(id)) throw Object.assign(new Error("That sheet is gone."), { status: 404 });
  removeJsonFile(fileFor(id));
  return { ok: true };
}
