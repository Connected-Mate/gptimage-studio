import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

process.env.HEISS_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "heiss-sheets-"));
const { cleanSheet, createSheet, deleteSheet, getSheet, listSheets, renameSheet, saveSheet, sheetLimits } = await import("./sheets.js");

const item = (id, extra = {}) => ({ id, page: 0, x: 5, y: 5, w: 50, h: 50, rotation: 0, image: { url: `/comfy/view?filename=${id}.png&subfolder=gptimage&type=output`, name: `${id}.png`, width: 1024, height: 1024 }, ...extra });

test("a sheet is created on A4 portrait, four to a page, and read back", () => {
  const sheet = createSheet({ name: "  Stickers   octobre " });
  assert.equal(sheet.name, "Stickers octobre");
  assert.equal(sheet.revision, 1);
  assert.equal(sheet.pageCount, 1);
  assert.deepEqual(sheet.items, []);
  assert.deepEqual(sheet.settings, { paper: "A4", orientation: "portrait", margin: 5, gap: 5, bleed: 0, cutLines: false, columns: 2, rows: 2 });
  assert.ok(listSheets().some((entry) => entry.id === sheet.id && entry.itemCount === 0 && entry.pageCount === 1));
  assert.deepEqual(getSheet(sheet.id), sheet);
});

test("saving keeps pictures in millimetres, rotation and settings, and bumps the revision", () => {
  const sheet = createSheet({ name: "Order" });
  const saved = saveSheet(sheet.id, {
    name: "Order",
    pageCount: 2,
    settings: { paper: "A3", orientation: "landscape", margin: 8, gap: 3, bleed: 2, cutLines: true, columns: 3, rows: 3 },
    items: [item("a", { w: 50.04, h: 49.96 }), item("b", { page: 1, rotation: 90 })]
  }, sheet.revision);
  assert.equal(saved.revision, 2);
  assert.equal(saved.settings.paper, "A3");
  assert.equal(saved.settings.cutLines, true);
  assert.deepEqual(saved.items.map((entry) => [entry.id, entry.page, entry.w, entry.h, entry.rotation]), [["a", 0, 50, 50, 0], ["b", 1, 50, 50, 90]]);
  assert.equal(getSheet(sheet.id).items.length, 2);
});

test("a stale save is refused with the sheet as it is now", () => {
  const sheet = createSheet({ name: "Shared" });
  saveSheet(sheet.id, { items: [item("a")] }, 1);
  assert.throws(() => saveSheet(sheet.id, { items: [] }, 1), (error) => error.status === 409 && error.sheet.items.length === 1);
  assert.equal(getSheet(sheet.id).items.length, 1);
});

test("nothing from Hidden, another site or a script URL is kept, and ids stay unique", () => {
  const sheet = cleanSheet({
    items: [
      item("ok"),
      item("ok"),
      item("site", { image: { url: "https://evil.example/a.png" } }),
      item("vault", { image: { url: "/api/vault/media/abc" } }),
      item("js", { image: { url: "javascript:alert(1)" } }),
      item("bad id with spaces")
    ]
  });
  assert.deepEqual(sheet.items.map((entry) => entry.id), ["ok"]);
});

test("bad values are bounded instead of kept", () => {
  const sheet = cleanSheet({
    name: "x".repeat(500),
    pageCount: 9999,
    settings: { paper: "A0", orientation: "sideways", margin: -4, gap: 1e9, bleed: "nope", columns: 0, rows: 99 },
    items: [item("a", { page: 5000, x: 1e30, w: 0, h: Infinity, rotation: 45 })]
  });
  assert.equal(sheet.name.length, sheetLimits.name);
  assert.equal(sheet.pageCount, sheetLimits.pages);
  assert.deepEqual(sheet.settings, { paper: "A4", orientation: "portrait", margin: 0, gap: 50, bleed: 0, cutLines: false, columns: 1, rows: 12 });
  const [entry] = sheet.items;
  assert.equal(entry.page, sheetLimits.pages - 1);
  assert.equal(entry.x, 2000);
  assert.equal(entry.w, 2);
  assert.equal(entry.h, 50);
  assert.equal(entry.rotation, 0);
});

test("a picture can't sit on a page the sheet doesn't have", () => {
  assert.equal(cleanSheet({ pageCount: 2, items: [item("a", { page: 7 })] }).items[0].page, 1);
});

test("too many pictures are capped", () => {
  const items = Array.from({ length: sheetLimits.items + 20 }, (_, index) => item(`n${index}`));
  assert.equal(cleanSheet({ items }).items.length, sheetLimits.items);
});

test("rename and delete, and a deleted sheet stays gone", () => {
  const sheet = createSheet({ name: "Old" });
  assert.equal(renameSheet(sheet.id, "  New name ").name, "New name");
  assert.throws(() => renameSheet(sheet.id, "   "), (error) => error.status === 400);
  deleteSheet(sheet.id);
  assert.equal(getSheet(sheet.id), null);
  assert.ok(!listSheets().some((entry) => entry.id === sheet.id));
  assert.throws(() => saveSheet(sheet.id, {}, 1), (error) => error.status === 404);
  assert.throws(() => deleteSheet(sheet.id), (error) => error.status === 404);
  assert.equal(getSheet("../../etc/passwd"), null);
});

test("a corrupt sheet file falls back to its last good copy", () => {
  const sheet = createSheet({ name: "Fragile" });
  saveSheet(sheet.id, { items: [item("a")] }, 1);
  saveSheet(sheet.id, { items: [item("a"), item("b")] }, 2);
  fs.writeFileSync(path.join(process.env.HEISS_DATA_DIR, "sheets", `${sheet.id}.json`), "{ half a fi");
  assert.equal(getSheet(sheet.id).items.length, 1);
});
