import { apiFetch, apiJson, ApiError } from '../api';
import type { GalleryItem, ReferenceAsset } from '../types';
import type { LengthUnit, SheetImage, SheetItem, SheetSettings } from './layout';

/**
 * Sticker sheets (server/sheets.js): what the server keeps, how to reach it,
 * and the small per-device choices (last sheet open, mm or cm).
 */

export type StoredSheet = { id: string; name: string; createdAt: string; updatedAt: string; revision: number; settings: SheetSettings; pageCount: number; items: SheetItem[] };
export type SheetSummary = { id: string; name: string; updatedAt: string; createdAt: string; itemCount: number; pageCount: number };
export type SheetPayload = Pick<StoredSheet, 'name' | 'settings' | 'pageCount' | 'items'>;

const json = (body: unknown) => ({ headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

export class SheetConflict extends Error {
  constructor(readonly sheet: StoredSheet) {
    super('This sheet changed on another device.');
    this.name = 'SheetConflict';
  }
}

export const sheetApi = {
  list: () => apiJson<{ sheets: SheetSummary[] }>('/api/sheets').then((data) => data.sheets || []),
  get: (id: string) => apiJson<{ sheet: StoredSheet }>(`/api/sheets/${encodeURIComponent(id)}`).then((data) => data.sheet),
  create: (name: string) => apiJson<{ sheet: StoredSheet }>('/api/sheets', { method: 'POST', ...json({ name }) }).then((data) => data.sheet),
  rename: (id: string, name: string) => apiJson<{ sheet: StoredSheet }>(`/api/sheets/${encodeURIComponent(id)}`, { method: 'PATCH', ...json({ name }) }).then((data) => data.sheet),
  remove: (id: string) => apiJson(`/api/sheets/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  /** Resolves to the saved sheet, or rejects with a SheetConflict carrying the sheet as it is now. */
  async save(id: string, sheet: SheetPayload, baseRevision: number, { keepalive = false } = {}) {
    let response: Response;
    try {
      response = await apiFetch(`/api/sheets/${encodeURIComponent(id)}`, { method: 'PUT', keepalive, ...json({ sheet, baseRevision }) });
    } catch {
      throw new Error('Can’t reach the studio. Your sheet will save when it’s back.');
    }
    const data = await response.json().catch(() => ({}));
    if (response.status === 409 && data.sheet) throw new SheetConflict(data.sheet);
    if (!response.ok) throw new ApiError(typeof data.error === 'string' ? data.error : 'Couldn’t save the sheet', response.status, '');
    return data.sheet as StoredSheet;
  }
};

export const summaryOf = (sheet: StoredSheet): SheetSummary => ({ id: sheet.id, name: sheet.name, updatedAt: sheet.updatedAt, createdAt: sheet.createdAt, itemCount: sheet.items.length, pageCount: sheet.pageCount });

/** The small preview the gallery already makes, for the screen; the PDF always takes the original. */
export const thumbFor = (url: string) => (url.startsWith('/comfy/view?') ? url.replace('/comfy/view?', '/comfy/thumb?') : url);

export function imageFromGallery(item: GalleryItem): SheetImage | null {
  if (item.type !== 'image' || item.status !== 'done' || !item.url || item.privateVault) return null;
  return { url: item.url, thumbnailUrl: item.thumbnailUrl || thumbFor(item.url), name: (item.prompt || item.filename || '').slice(0, 120), width: item.width || 0, height: item.height || 0, galleryItemId: item.id };
}

export function imageFromAsset(asset: ReferenceAsset): SheetImage | null {
  const url = asset.url || `/api/reference-assets/${encodeURIComponent(asset.id)}/media`;
  if (asset.source === 'vault' || asset.privacyDomain === 'vault') return null;
  return { url, thumbnailUrl: asset.thumbnailUrl || url, name: asset.name, width: asset.width || 0, height: asset.height || 0 };
}

export type GalleryPage = { items: SheetImage[]; nextCursor: string; hasMore: boolean };

/** A page of finished pictures from the gallery, favourites only when asked. */
export async function galleryImages({ favorites = false, cursor = '', limit = 60, signal }: { favorites?: boolean; cursor?: string; limit?: number; signal?: AbortSignal } = {}): Promise<GalleryPage> {
  const search = new URLSearchParams({ type: 'image', includeFailed: '0', limit: String(limit) });
  if (favorites) search.set('favorites', '1');
  if (cursor) search.set('cursor', cursor);
  const page = await apiJson<{ items: GalleryItem[]; nextCursor?: string; hasMore?: boolean }>(`/api/gallery?${search}`, { signal });
  const items: SheetImage[] = [];
  for (const item of page.items || []) {
    // A stacked run stands in for its pictures.
    const inner = (item as GalleryItem & { bundle?: { items?: GalleryItem[] } }).bundle?.items;
    for (const one of inner?.length ? inner : [item]) {
      const image = imageFromGallery(one);
      if (image && (!favorites || one.favorite || item.favorite)) items.push(image);
    }
  }
  return { items, nextCursor: page.nextCursor || '', hasMore: Boolean(page.hasMore) };
}

/** Every favourite, page after page (capped, so a huge gallery can't hang it). */
export async function allFavorites(cap = 500) {
  const found: SheetImage[] = [];
  let cursor = '';
  for (let round = 0; round < 20 && found.length < cap; round += 1) {
    const page = await galleryImages({ favorites: true, cursor, limit: 100 });
    found.push(...page.items);
    if (!page.hasMore || !page.nextCursor) break;
    cursor = page.nextCursor;
  }
  return found.slice(0, cap);
}

const lastSheetKey = 'heiss-ui:sheet';
const unitKey = 'heiss-ui:sheet-unit';
export function rememberedSheet() {
  try { return localStorage.getItem(lastSheetKey) || ''; } catch { return ''; }
}
export function rememberSheet(id: string) {
  try { if (id) localStorage.setItem(lastSheetKey, id); else localStorage.removeItem(lastSheetKey); } catch { /* the newest sheet opens next time */ }
}
export function rememberedUnit(): LengthUnit {
  try { return localStorage.getItem(unitKey) === 'mm' ? 'mm' : 'cm'; } catch { return 'cm'; }
}
export function rememberUnit(unit: LengthUnit) {
  try { localStorage.setItem(unitKey, unit); } catch { /* back to cm next time */ }
}

export function newItemId() {
  const random = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID().slice(0, 12) : Math.random().toString(36).slice(2, 14);
  return `st-${random}`;
}
