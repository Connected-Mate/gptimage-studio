import assert from "node:assert/strict";
import test from "node:test";
import {
  arrangeInGrid, aspectOf, clampToPage, defaultSettings, duplicateItem, freeSpot, gridCells, gridFor, maxPages, mmToPt,
  outsideSafe, overlaps, packItems, pageSize, placeNew, presetOf, printDpi, removePage, resizeTo, rotateItem, safeArea,
  sharpWidth, sheetFileName, snapBox
} from "../src/app/sheet/layout.js";

const a4 = { ...defaultSettings };
const square = { url: "/comfy/view?filename=a.png", width: 1024, height: 1024 };
const tall = { url: "/comfy/view?filename=t.png", width: 1024, height: 1536 };
let n = 0;
const makeId = () => `s${++n}`;
const item = (extra = {}) => ({ id: makeId(), page: 0, x: 5, y: 5, w: 50, h: 50, rotation: 0, image: square, ...extra });
const noOverlapOnEachPage = (items, gap = 0) => {
  for (const a of items) for (const b of items) if (a !== b && a.page === b.page) assert.ok(!overlaps(a, b, gap - 0.06), `${a.id} overlaps ${b.id}`);
};

test("paper sizes are exact in millimetres and points, and landscape swaps them", () => {
  assert.deepEqual(pageSize(a4), { w: 210, h: 297 });
  assert.deepEqual(pageSize({ ...a4, orientation: "landscape" }), { w: 297, h: 210 });
  assert.deepEqual(pageSize({ ...a4, paper: "A3" }), { w: 297, h: 420 });
  assert.equal(mmToPt(210).toFixed(2), "595.28");
  assert.equal(mmToPt(297).toFixed(2), "841.89");
  assert.equal(mmToPt(215.9).toFixed(1), "612.0");
});

test("four to a page by default: a 2×2 grid inside the safe margin with the spacing between", () => {
  const cells = gridCells(a4);
  assert.equal(cells.length, 4);
  assert.deepEqual(cells[0], { x: 5, y: 5, w: 97.5, h: 141 });
  assert.equal(cells[1].x, 107.5);
  assert.equal(cells[3].y + cells[3].h, 292);
  assert.equal(presetOf(a4), "4");
  assert.deepEqual(gridFor("6", "landscape"), { columns: 3, rows: 2 });
  assert.equal(presetOf({ ...a4, columns: 5, rows: 1 }), "custom");
});

test("arranging fills each cell in turn and flows onto new pages", () => {
  const items = Array.from({ length: 40 }, () => item());
  const placed = arrangeInGrid(items, a4);
  assert.equal(placed.pageCount, 10);
  assert.deepEqual(placed.items.map((entry) => entry.page).slice(0, 9), [0, 0, 0, 0, 1, 1, 1, 1, 2]);
  assert.ok(placed.items.every((entry) => entry.w === 97.5 && entry.h === 97.5));
  noOverlapOnEachPage(placed.items);
  assert.equal(arrangeInGrid([], a4).pageCount, 1);
});

test("a picture keeps its shape in its cell, turned or not", () => {
  assert.equal(aspectOf(tall, 0), 1024 / 1536);
  assert.equal(aspectOf(tall, 90), 1536 / 1024);
  const [placed] = arrangeInGrid([item({ image: tall })], a4).items;
  assert.ok(Math.abs(placed.w / placed.h - 1024 / 1536) < 0.01);
});

test("new pictures keep to the grid: four to a page even when a wide one leaves room", () => {
  const wide = { url: "/w.png", width: 1536, height: 864 };
  const state = placeNew([], [wide, square, square, square, square], a4, 1, makeId);
  assert.deepEqual(state.items.map((entry) => entry.page), [0, 0, 0, 0, 1]);
});

test("new pictures take free cells first, then a new page", () => {
  let state = { items: [], pageCount: 1 };
  state = placeNew(state.items, [square, square, square, square, square], a4, state.pageCount, makeId);
  assert.equal(state.pageCount, 2);
  assert.deepEqual(state.items.map((entry) => entry.page), [0, 0, 0, 0, 1]);
  noOverlapOnEachPage(state.items, a4.gap);
});

test("packing keeps each size, wraps rows, adds pages, and never overlaps", () => {
  const items = Array.from({ length: 40 }, () => item({ w: 50, h: 50 }));
  const packed = packItems(items, a4);
  // 200 mm wide with 5 mm spacing: three 50 mm stickers a row, five rows a page.
  assert.equal(packed.items.filter((entry) => entry.page === 0).length, 15);
  assert.equal(packed.pageCount, 3);
  noOverlapOnEachPage(packed.items, a4.gap);
  const area = safeArea(a4);
  assert.ok(packed.items.every((entry) => entry.x >= area.x && entry.y >= area.y && entry.x + entry.w <= area.x + area.w + 0.05 && entry.y + entry.h <= area.y + area.h + 0.05));
});

test("a sticker bigger than the page is shrunk to fit, shape kept", () => {
  const [big] = packItems([item({ w: 400, h: 400 })], a4).items;
  assert.equal(big.w, 200);
  assert.equal(big.h, 200);
});

test("exact size: 5 cm wide gives 5 cm tall for a square, shape kept for a tall one", () => {
  const sized = resizeTo(item({ w: 97.5, h: 97.5 }), 50, a4);
  assert.equal(sized.w, 50);
  assert.equal(sized.h, 50);
  const tallSized = resizeTo(item({ image: tall, w: 40, h: 60 }), 50, a4);
  assert.equal(tallSized.h, 75);
  // Never taller than the paper.
  const huge = resizeTo(item({ image: tall }), 1000, a4);
  assert.ok(huge.h <= 297 && Math.abs(huge.w / huge.h - 1024 / 1536) < 0.01);
});

test("turning a quarter swaps width and height about the centre and stays on the page", () => {
  const turned = rotateItem(item({ image: tall, x: 20, y: 20, w: 40, h: 60 }), a4);
  assert.equal(turned.rotation, 90);
  assert.deepEqual([turned.w, turned.h, turned.x, turned.y], [60, 40, 10, 30]);
  const edge = rotateItem(item({ image: tall, x: 0, y: 0, w: 40, h: 60 }), a4);
  assert.ok(edge.x >= 0 && edge.y >= 0);
  assert.equal(rotateItem(rotateItem(rotateItem(rotateItem(item(), a4), a4), a4), a4).rotation, 0);
});

test("duplicates land in free places, adding pages when full", () => {
  const first = item({ w: 97.5, h: 97.5 });
  const state = duplicateItem([first], a4, 1, first, 6, makeId);
  assert.equal(state.items.length, 7);
  // A 97.5 mm square: two across and two down (the third row would need 302.5 mm).
  assert.equal(state.pageCount, 2);
  noOverlapOnEachPage(state.items, a4.gap);
  assert.ok(state.items.every((entry) => entry.w === 97.5));
});

test("free spots never go past the page limit", () => {
  const spot = freeSpot([], a4, 0, 50, 50);
  assert.deepEqual(spot, { page: 0, x: 5, y: 5 });
  const full = placeNew([], Array.from({ length: maxPages * 4 + 10 }, () => square), a4, 1, makeId);
  assert.equal(full.pageCount, maxPages);
});

test("print sharpness: a 1024 px picture is sharp at 5 cm, soft over a whole page, turning counts", () => {
  assert.equal(printDpi(item({ w: 50, h: 50 })), 520);
  assert.ok(printDpi(item({ w: 200, h: 200 })) < 300);
  assert.equal(printDpi(item({ w: 50, h: 50 }), 3), Math.round(1024 / (56 / 25.4)));
  const turned = item({ image: { ...tall }, rotation: 90, w: 75, h: 50 });
  assert.equal(printDpi(turned), 520);
  assert.equal(sharpWidth(item()), 86.7);
  assert.equal(printDpi(item({ image: { url: "/x", width: 0, height: 0 } })), 0);
});

test("snapping pulls onto the safe margin, the middle and a neighbour's spacing, only within reach", () => {
  const near = snapBox({ x: 6.2, y: 40, w: 50, h: 50 }, a4, []);
  assert.equal(near.x, 5);
  assert.equal(near.guideX, 5);
  const middle = snapBox({ x: 79.2, y: 40, w: 50, h: 50 }, a4, []);
  assert.equal(middle.x, 80);
  const neighbour = snapBox({ x: 61, y: 120, w: 50, h: 50 }, a4, [{ x: 5, y: 5, w: 50, h: 50 }]);
  assert.equal(neighbour.x, 60);
  const far = snapBox({ x: 30, y: 30, w: 31, h: 31 }, a4, []);
  assert.deepEqual([far.x, far.guideX], [30, null]);
});

test("boxes stay on the page; ones in the margin are flagged", () => {
  assert.deepEqual(clampToPage({ x: -10, y: 290, w: 50, h: 50 }, a4), { x: 0, y: 247, w: 50, h: 50 });
  const inside = item({ x: 5, y: 5 });
  const margin = item({ x: 2, y: 5 });
  assert.deepEqual([...outsideSafe([inside, margin], a4)], [margin.id]);
});

test("removing a page drops its pictures and moves later ones up", () => {
  const items = [item({ page: 0 }), item({ page: 1 }), item({ page: 2 })];
  const after = removePage(items, 3, 1);
  assert.equal(after.pageCount, 2);
  assert.deepEqual(after.items.map((entry) => entry.page), [0, 1]);
  assert.deepEqual(removePage([item({ page: 0 })], 1, 0), { items: [], pageCount: 1 });
});

test("the file is named for the day", () => {
  assert.equal(sheetFileName(new Date(2026, 9, 29, 23, 59)), "planche-stickers-2026-10-29.pdf");
  assert.equal(sheetFileName(new Date(2026, 0, 3)), "planche-stickers-2026-01-03.pdf");
});
