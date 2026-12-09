/**
 * Sticker sheet geometry (Sheet.tsx, pdf.js): everything in millimetres, from
 * the top-left corner of a page, as the print shop measures it. Plain
 * functions with no DOM, so scripts/sheet-layout.test.js checks them in Node.
 */

/** Paper sizes in millimetres, portrait (server/sheets.js keeps the same list). */
export const papers = {
  A5: { w: 148, h: 210, label: "A5" },
  A4: { w: 210, h: 297, label: "A4" },
  A3: { w: 297, h: 420, label: "A3" },
  Letter: { w: 215.9, h: 279.4, label: "Letter" }
};

/** Below this, a picture looks soft once printed. */
export const minDpi = 300;
export const maxItems = 2000;
export const maxPages = 200;
export const rotations = [0, 90, 180, 270];
const snapReach = 2;

/** How many to a page: columns × rows in portrait; landscape turns the grid with the paper. */
export const gridPresets = [
  { id: "1", count: 1, columns: 1, rows: 1 },
  { id: "2", count: 2, columns: 1, rows: 2 },
  { id: "4", count: 4, columns: 2, rows: 2 },
  { id: "6", count: 6, columns: 2, rows: 3 },
  { id: "9", count: 9, columns: 3, rows: 3 },
  { id: "12", count: 12, columns: 3, rows: 4 }
];

export const defaultSettings = { paper: "A4", orientation: "portrait", margin: 5, gap: 5, bleed: 0, cutLines: false, columns: 2, rows: 2 };

export const round = (value, step = 0.1) => Math.round(value / step) * step;
const tidy = (value) => Math.round(value * 10) / 10;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function mmToPt(mm) {
  return (mm * 72) / 25.4;
}

/** A grid preset as columns × rows for this paper's orientation. */
export function gridFor(preset, orientation) {
  const found = gridPresets.find((entry) => entry.id === String(preset)) || gridPresets[2];
  return orientation === "landscape" ? { columns: found.rows, rows: found.columns } : { columns: found.columns, rows: found.rows };
}

/** Which preset these columns × rows are, or "custom". */
export function presetOf(settings) {
  const match = gridPresets.find((entry) => {
    const grid = gridFor(entry.id, settings.orientation);
    return grid.columns === settings.columns && grid.rows === settings.rows;
  });
  return match ? match.id : "custom";
}

export function pageSize(settings) {
  const paper = papers[settings.paper] || papers.A4;
  return settings.orientation === "landscape" ? { w: paper.h, h: paper.w } : { w: paper.w, h: paper.h };
}

/** Inside the safe margin: where stickers are meant to go. */
export function safeArea(settings) {
  const page = pageSize(settings);
  const margin = clamp(settings.margin || 0, 0, Math.min(page.w, page.h) / 2 - 5);
  return { x: margin, y: margin, w: page.w - 2 * margin, h: page.h - 2 * margin };
}

/** The cells of the page grid, left to right then top to bottom. */
export function gridCells(settings) {
  const area = safeArea(settings);
  const columns = clamp(Math.round(settings.columns || 1), 1, 12);
  const rows = clamp(Math.round(settings.rows || 1), 1, 12);
  const gap = clamp(settings.gap || 0, 0, 50);
  const w = Math.max(2, (area.w - gap * (columns - 1)) / columns);
  const h = Math.max(2, (area.h - gap * (rows - 1)) / rows);
  const cells = [];
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) cells.push({ x: area.x + column * (w + gap), y: area.y + row * (h + gap), w, h });
  }
  return cells;
}

/** Width over height of a picture as it sits on the page, turned or not. */
export function aspectOf(image, rotation = 0) {
  const ratio = image && image.width > 0 && image.height > 0 ? image.width / image.height : 1;
  return rotation % 180 === 0 ? ratio : 1 / ratio;
}

/** The biggest box of this shape inside `cell`, centred. */
export function fitBox(aspect, cell) {
  let w = cell.w;
  let h = w / aspect;
  if (h > cell.h) { h = cell.h; w = h * aspect; }
  return { x: tidy(cell.x + (cell.w - w) / 2), y: tidy(cell.y + (cell.h - h) / 2), w: tidy(w), h: tidy(h) };
}

export const overlaps = (a, b, gap = 0) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;

/** One cell per picture, in order, as many pages as that takes: "4 per page" and the like. */
export function arrangeInGrid(items, settings) {
  const cells = gridCells(settings);
  const placed = items.map((item, index) => ({
    ...item,
    page: Math.floor(index / cells.length),
    ...fitBox(aspectOf(item.image, item.rotation), cells[index % cells.length])
  }));
  return { items: placed, pageCount: clamp(Math.ceil(items.length / cells.length) || 1, 1, maxPages) };
}

/** Keeps a box no bigger than the safe area, shape kept. */
export function fitInside(box, settings) {
  const area = safeArea(settings);
  if (box.w <= area.w + 0.05 && box.h <= area.h + 0.05) return box;
  const scale = Math.min(area.w / box.w, area.h / box.h);
  return { ...box, w: tidy(box.w * scale), h: tidy(box.h * scale) };
}

/**
 * Lays pictures in rows at the size each one already has, in order, spacing
 * between them, a new page whenever one doesn't fit: what "Tidy up" and
 * "Apply this size to all" do. Pictures bigger than the page are shrunk to fit.
 */
export function packItems(items, settings) {
  const area = safeArea(settings);
  const gap = clamp(settings.gap || 0, 0, 50);
  let page = 0;
  let x = area.x;
  let y = area.y;
  let rowHeight = 0;
  const placed = [];
  for (const item of items) {
    const box = fitInside(item, settings);
    if (x > area.x && x + box.w > area.x + area.w + 0.05) { x = area.x; y += rowHeight + gap; rowHeight = 0; }
    if (y > area.y && y + box.h > area.y + area.h + 0.05) { page += 1; x = area.x; y = area.y; rowHeight = 0; }
    placed.push({ ...item, w: box.w, h: box.h, page, x: tidy(x), y: tidy(y) });
    x += box.w + gap;
    rowHeight = Math.max(rowHeight, box.h);
  }
  return { items: placed, pageCount: clamp(page + 1, 1, maxPages) };
}

/**
 * Where a w×h picture goes without covering another: the first free grid
 * cell, then (with `scan`) the first free spot anywhere on each page; a new
 * page past the last. New pictures keep to the grid, so "4 per page" stays four.
 */
export function freeSpot(items, settings, pageCount, w, h, { scan = true } = {}) {
  const area = safeArea(settings);
  const gap = clamp(settings.gap || 0, 0, 50);
  const cells = gridCells(settings);
  for (let page = 0; page < pageCount; page += 1) {
    const here = items.filter((item) => item.page === page);
    for (const cell of cells) {
      const box = fitBox(w / h, cell);
      if (Math.abs(box.w - w) < 0.2 && !here.some((item) => overlaps(item, box, gap - 0.05))) return { page, x: box.x, y: box.y };
    }
    if (!scan) continue;
    const step = 2;
    for (let y = area.y; y + h <= area.y + area.h + 0.05; y += step) {
      for (let x = area.x; x + w <= area.x + area.w + 0.05; x += step) {
        const box = { x, y, w, h };
        if (!here.some((item) => overlaps(item, box, gap - 0.05))) return { page, x: tidy(x), y: tidy(y) };
      }
    }
  }
  return { page: pageCount, x: area.x, y: area.y };
}

/** New pictures sized to one grid cell, each in the first free place; pages are added as needed. */
export function placeNew(items, images, settings, pageCount, makeId) {
  const cell = gridCells(settings)[0];
  let next = [...items];
  let pages = pageCount;
  for (const image of images) {
    if (next.length >= maxItems) break;
    const box = fitBox(aspectOf(image, 0), cell);
    const spot = freeSpot(next, settings, pages, box.w, box.h, { scan: false });
    if (spot.page >= maxPages) break;
    pages = Math.max(pages, spot.page + 1);
    next = [...next, { id: makeId(), page: spot.page, x: spot.x, y: spot.y, w: box.w, h: box.h, rotation: 0, image }];
  }
  return { items: next, pageCount: pages };
}

/** `count` copies of one picture, same size and turn, each in a free place. */
export function duplicateItem(items, settings, pageCount, item, count, makeId) {
  let next = [...items];
  let pages = pageCount;
  for (let index = 0; index < count && next.length < maxItems; index += 1) {
    const spot = freeSpot(next, settings, pages, item.w, item.h);
    if (spot.page >= maxPages) break;
    pages = Math.max(pages, spot.page + 1);
    next = [...next, { ...item, id: makeId(), page: spot.page, x: spot.x, y: spot.y }];
  }
  return { items: next, pageCount: pages };
}

/** A picture turned a quarter clockwise about its centre, kept on the page. */
export function rotateItem(item, settings) {
  const cx = item.x + item.w / 2;
  const cy = item.y + item.h / 2;
  const turned = { ...item, rotation: (item.rotation + 90) % 360, w: item.h, h: item.w, x: tidy(cx - item.h / 2), y: tidy(cy - item.w / 2) };
  return clampToPage(fitInside(turned, settings), settings);
}

/** Exactly `w` wide (mm), height from its shape, centred where it was. */
export function resizeTo(item, w, settings) {
  const aspect = aspectOf(item.image, item.rotation);
  const page = pageSize(settings);
  const width = clamp(w, 2, page.w);
  let next = { ...item, w: tidy(width), h: tidy(width / aspect) };
  if (next.h > page.h) next = { ...next, h: tidy(page.h), w: tidy(page.h * aspect) };
  return { ...next, x: tidy(item.x + (item.w - next.w) / 2), y: tidy(item.y + (item.h - next.h) / 2) };
}

/** Keeps a box on its page; a box as big as the page sits at its corner. */
export function clampToPage(box, settings) {
  const page = pageSize(settings);
  return { ...box, x: tidy(clamp(box.x, 0, Math.max(0, page.w - box.w))), y: tidy(clamp(box.y, 0, Math.max(0, page.h - box.h))) };
}

/**
 * A dragged box pulled onto nearby guides (the safe margin, the page's
 * middle, other pictures' edges and their spacing) when within reach.
 */
export function snapBox(box, settings, others, reach = snapReach) {
  const page = pageSize(settings);
  const area = safeArea(settings);
  const gap = settings.gap || 0;
  const xs = [area.x, area.x + area.w, page.w / 2];
  const ys = [area.y, area.y + area.h, page.h / 2];
  for (const other of others) {
    xs.push(other.x, other.x + other.w, other.x - gap, other.x + other.w + gap);
    ys.push(other.y, other.y + other.h, other.y - gap, other.y + other.h + gap);
  }
  const pull = (start, size, lines) => {
    let best = null;
    for (const line of lines) {
      for (const edge of [start, start + size / 2, start + size]) {
        const d = line - edge;
        if (Math.abs(d) <= reach && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, line };
      }
    }
    return best;
  };
  const sx = pull(box.x, box.w, xs);
  const sy = pull(box.y, box.h, ys);
  return {
    x: tidy(box.x + (sx ? sx.d : 0)),
    y: tidy(box.y + (sy ? sy.d : 0)),
    guideX: sx ? sx.line : null,
    guideY: sy ? sy.line : null
  };
}

/** How sharp a picture prints at its size on paper, bleed included: pixels per inch. */
export function printDpi(item, bleed = 0) {
  const width = item.image?.width || 0;
  const height = item.image?.height || 0;
  if (!width || !height) return 0;
  const across = item.rotation % 180 === 0 ? width : height;
  const down = item.rotation % 180 === 0 ? height : width;
  return Math.round(Math.min(across / ((item.w + 2 * bleed) / 25.4), down / ((item.h + 2 * bleed) / 25.4)));
}

/** The widest this picture can print at 300 dpi, in mm. */
export function sharpWidth(item) {
  const across = item.rotation % 180 === 0 ? item.image?.width : item.image?.height;
  return across ? tidy((across / minDpi) * 25.4) : 0;
}

/** Pictures on page `index` go; later pages move up one. */
export function removePage(items, pageCount, index) {
  if (pageCount <= 1) return { items: items.filter((item) => item.page !== index), pageCount: 1 };
  return {
    items: items.filter((item) => item.page !== index).map((item) => (item.page > index ? { ...item, page: item.page - 1 } : item)),
    pageCount: pageCount - 1
  };
}

/** Pictures that reach past the page edge or into the safe margin, by id. */
export function outsideSafe(items, settings) {
  const area = safeArea(settings);
  const out = new Set();
  for (const item of items) {
    if (item.x < area.x - 0.05 || item.y < area.y - 0.05 || item.x + item.w > area.x + area.w + 0.05 || item.y + item.h > area.y + area.h + 0.05) out.add(item.id);
  }
  return out;
}

/** planche-stickers-2026-10-29.pdf, in local time. */
export function sheetFileName(date = new Date()) {
  return `planche-stickers-${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}.pdf`;
}

/** Millimetres as people read them: "50 mm" or "5 cm". */
export function formatLength(mm, unit) {
  if (unit === "cm") return `${tidy(mm / 10).toLocaleString(undefined, { maximumFractionDigits: 2 })} cm`;
  return `${tidy(mm).toLocaleString(undefined, { maximumFractionDigits: 1 })} mm`;
}
