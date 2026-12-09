import { PDFDocument, clip, cmyk, degrees, endPath, popGraphicsState, pushGraphicsState, rectangle } from "pdf-lib";
import { mmToPt, pageSize } from "./layout.js";

/**
 * The sticker sheet as a print-ready PDF: every page at its exact paper size,
 * each picture embedded once at its full resolution (PNG keeps its
 * transparency) and drawn at its size in millimetres, turned as on screen.
 * With bleed on, a picture reaches that far past its cut line (clipped to
 * it); with cut lines on, a hairline 100% magenta rectangle marks each cut,
 * the colour print shops read as the cut path. No print dialog involved.
 *
 * `loadImage(url)` gives a picture's bytes as PNG or JPEG: the browser fetches
 * the original and converts anything else (WebP) to PNG first.
 */

const isPng = (bytes) => bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
const isJpeg = (bytes) => bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;

export const cutColor = cmyk(0, 1, 0, 0);
export const cutWidth = 0.25;

/**
 * Where to put a picture's corner so that, turned `rotation` degrees clockwise,
 * it fills a `w`×`h` box centred at (cx, cy), in PDF points (y up).
 */
export function placement(cx, cy, w, h, rotation) {
  const quarter = rotation % 180 !== 0;
  const width = quarter ? h : w;
  const height = quarter ? w : h;
  const angle = (-rotation * Math.PI) / 180;
  const cos = Math.round(Math.cos(angle) * 1e9) / 1e9;
  const sin = Math.round(Math.sin(angle) * 1e9) / 1e9;
  return {
    x: cx - (cos * width / 2 - sin * height / 2),
    y: cy - (sin * width / 2 + cos * height / 2),
    width,
    height,
    rotate: degrees(-rotation)
  };
}

export async function buildSheetPdf(sheet, loadImage, { onProgress, title = "Sticker sheet" } = {}) {
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  doc.setCreator("GPT Image Studio");
  doc.setProducer("GPT Image Studio");
  doc.setCreationDate(new Date());
  const { settings } = sheet;
  const size = pageSize(settings);
  const pageW = mmToPt(size.w);
  const pageH = mmToPt(size.h);
  const bleed = mmToPt(settings.bleed || 0);
  const embedded = new Map();
  const urls = [...new Set(sheet.items.map((item) => item.image.url))];
  let done = 0;
  for (const url of urls) {
    const bytes = await loadImage(url);
    let image;
    if (isPng(bytes)) image = await doc.embedPng(bytes);
    else if (isJpeg(bytes)) image = await doc.embedJpg(bytes);
    else throw new Error("One picture isn’t a PNG or JPEG the PDF can hold.");
    embedded.set(url, image);
    done += 1;
    onProgress?.(done / urls.length);
  }
  for (let index = 0; index < sheet.pageCount; index += 1) {
    const page = doc.addPage([pageW, pageH]);
    const items = sheet.items.filter((item) => item.page === index);
    for (const item of items) {
      const image = embedded.get(item.image.url);
      const x = mmToPt(item.x);
      const w = mmToPt(item.w);
      const h = mmToPt(item.h);
      const top = pageH - mmToPt(item.y);
      const bottom = top - h;
      // Bleed grows the picture evenly past the cut line, then trims it to the bleed box.
      const grow = bleed ? Math.max((w + 2 * bleed) / w, (h + 2 * bleed) / h) : 1;
      if (bleed) page.pushOperators(pushGraphicsState(), rectangle(x - bleed, bottom - bleed, w + 2 * bleed, h + 2 * bleed), clip(), endPath());
      page.drawImage(image, placement(x + w / 2, bottom + h / 2, w * grow, h * grow, item.rotation || 0));
      if (bleed) page.pushOperators(popGraphicsState());
    }
    if (settings.cutLines) {
      for (const item of items) {
        page.drawRectangle({ x: mmToPt(item.x), y: pageH - mmToPt(item.y) - mmToPt(item.h), width: mmToPt(item.w), height: mmToPt(item.h), borderColor: cutColor, borderWidth: cutWidth });
      }
    }
  }
  return doc.save();
}
