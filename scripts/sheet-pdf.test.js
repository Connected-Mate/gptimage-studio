import assert from "node:assert/strict";
import test from "node:test";
import { inflateSync } from "node:zlib";
import { PDFArray, PDFDocument, PDFName, PDFRawStream } from "pdf-lib";
import sharp from "sharp";
import { defaultSettings } from "../src/app/sheet/layout.js";
import { buildSheetPdf, placement } from "../src/app/sheet/pdf.js";

// A 1024×1536 PNG, transparent but for a red disc, like a sticker cut-out.
const sticker = await sharp({ create: { width: 1024, height: 1536, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([{ input: Buffer.from('<svg width="1024" height="1536"><circle cx="512" cy="768" r="400" fill="red"/></svg>'), top: 0, left: 0 }])
  .png().toBuffer();
const photo = await sharp({ create: { width: 640, height: 480, channels: 3, background: { r: 20, g: 120, b: 200 } } }).jpeg().toBuffer();
const files = { "/s.png": new Uint8Array(sticker), "/p.jpg": new Uint8Array(photo) };
const load = async (url) => files[url];
const item = (id, extra = {}) => ({ id, page: 0, x: 5, y: 5, w: 50, h: 75, rotation: 0, image: { url: "/s.png", width: 1024, height: 1536 }, ...extra });

/** Every image the PDF holds: size and whether it carries an alpha mask. */
function imagesOf(doc) {
  const found = [];
  for (const [, object] of doc.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream)) continue;
    const dict = object.dict;
    if (dict.get(PDFName.of("Subtype")) !== PDFName.of("Image")) continue;
    found.push({ width: dict.get(PDFName.of("Width")).asNumber(), height: dict.get(PDFName.of("Height")).asNumber(), smask: Boolean(dict.get(PDFName.of("SMask"))), filter: String(dict.get(PDFName.of("Filter"))) });
  }
  return found;
}

test("A4 pages at exact size, each picture embedded once at full resolution with its transparency", async () => {
  const sheet = { settings: { ...defaultSettings }, pageCount: 2, items: [item("a"), item("b", { x: 60 }), item("c", { page: 1 }), item("d", { page: 1, x: 60, image: { url: "/p.jpg", width: 640, height: 480 }, w: 64, h: 48 })] };
  const bytes = await buildSheetPdf(sheet, load);
  const doc = await PDFDocument.load(bytes);
  assert.equal(doc.getPageCount(), 2);
  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    assert.equal(width.toFixed(2), "595.28");
    assert.equal(height.toFixed(2), "841.89");
  }
  // The alpha masks are images of their own; what counts is the pictures they belong to.
  const main = imagesOf(doc).filter((image) => image.smask || image.filter.includes("DCT"));
  // The sticker twice on page one and once on page two is still one image; plus the JPEG.
  assert.equal(main.length, 2);
  assert.ok(main.some((image) => image.width === 1024 && image.height === 1536 && image.smask));
  assert.ok(main.some((image) => image.width === 640 && image.height === 480 && image.filter.includes("DCT")));
  assert.equal(doc.getTitle(), "Sticker sheet");
});

test("landscape A3, cut lines and bleed export", async () => {
  const sheet = { settings: { ...defaultSettings, paper: "A3", orientation: "landscape", cutLines: true, bleed: 2 }, pageCount: 1, items: [item("a", { rotation: 90, w: 75, h: 50 })] };
  const doc = await PDFDocument.load(await buildSheetPdf(sheet, load));
  const { width, height } = doc.getPage(0).getSize();
  assert.equal(width.toFixed(2), "1190.55");
  assert.equal(height.toFixed(2), "841.89");
  const contents = doc.getPage(0).node.Contents();
  const streams = contents instanceof PDFArray ? contents.asArray().map((ref) => doc.context.lookup(ref)) : [contents];
  const content = streams.map((stream) => inflateSync(stream.getContents()).toString("latin1")).join("\n");
  assert.ok(/0 1 0 0 K/.test(content), "a 100% magenta stroke for the cut line");
  assert.ok(/\bW\b/.test(content), "the bleed is clipped");
});

test("an empty sheet is one blank page", async () => {
  const doc = await PDFDocument.load(await buildSheetPdf({ settings: { ...defaultSettings }, pageCount: 1, items: [] }, load));
  assert.equal(doc.getPageCount(), 1);
});

test("a picture that isn't PNG or JPEG is refused with a plain reason", async () => {
  await assert.rejects(buildSheetPdf({ settings: { ...defaultSettings }, pageCount: 1, items: [item("a", { image: { url: "/webp", width: 1, height: 1 } })] }, async () => new Uint8Array([82, 73, 70, 70, 0, 0])), /PNG or JPEG/);
});

test("placement turns a picture about its own centre to fill the box", () => {
  const check = (rotation, w, h) => {
    const place = placement(100, 200, w, h, rotation);
    const angle = (-rotation * Math.PI) / 180;
    const corners = [[0, 0], [place.width, 0], [0, place.height], [place.width, place.height]].map(([u, v]) => [place.x + u * Math.cos(angle) - v * Math.sin(angle), place.y + u * Math.sin(angle) + v * Math.cos(angle)]);
    const xs = corners.map(([x]) => x);
    const ys = corners.map(([, y]) => y);
    assert.ok(Math.abs(Math.min(...xs) - (100 - w / 2)) < 1e-6 && Math.abs(Math.max(...xs) - (100 + w / 2)) < 1e-6, `x at ${rotation}`);
    assert.ok(Math.abs(Math.min(...ys) - (200 - h / 2)) < 1e-6 && Math.abs(Math.max(...ys) - (200 + h / 2)) < 1e-6, `y at ${rotation}`);
  };
  for (const rotation of [0, 90, 180, 270]) check(rotation, 60, 40);
});
