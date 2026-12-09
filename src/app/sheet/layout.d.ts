export type PaperId = 'A5' | 'A4' | 'A3' | 'Letter';
export type Orientation = 'portrait' | 'landscape';
export type Rotation = 0 | 90 | 180 | 270;
export type LengthUnit = 'mm' | 'cm';

export type SheetSettings = {
  paper: PaperId;
  orientation: Orientation;
  /** Safe margin, mm. */
  margin: number;
  /** Spacing between stickers, mm. */
  gap: number;
  /** How far each picture reaches past its cut line, mm. */
  bleed: number;
  cutLines: boolean;
  columns: number;
  rows: number;
};

export type SheetImage = { url: string; thumbnailUrl?: string; name?: string; width: number; height: number; galleryItemId?: string };
export type Box = { x: number; y: number; w: number; h: number };
export type SheetItem = Box & { id: string; page: number; rotation: Rotation; image: SheetImage };
export type Placed = { items: SheetItem[]; pageCount: number };

export const papers: Record<PaperId, { w: number; h: number; label: string }>;
export const minDpi: number;
export const maxItems: number;
export const maxPages: number;
export const rotations: Rotation[];
export const gridPresets: ReadonlyArray<{ id: string; count: number; columns: number; rows: number }>;
export const defaultSettings: SheetSettings;

export function round(value: number, step?: number): number;
export function mmToPt(mm: number): number;
export function gridFor(preset: string, orientation: Orientation): { columns: number; rows: number };
export function presetOf(settings: SheetSettings): string;
export function pageSize(settings: SheetSettings): { w: number; h: number };
export function safeArea(settings: SheetSettings): Box;
export function gridCells(settings: SheetSettings): Box[];
export function aspectOf(image: Pick<SheetImage, 'width' | 'height'> | undefined, rotation?: number): number;
export function fitBox(aspect: number, cell: Box): Box;
export function overlaps(a: Box, b: Box, gap?: number): boolean;
export function arrangeInGrid(items: SheetItem[], settings: SheetSettings): Placed;
export function fitInside<T extends Box>(box: T, settings: SheetSettings): T;
export function packItems(items: SheetItem[], settings: SheetSettings): Placed;
export function freeSpot(items: SheetItem[], settings: SheetSettings, pageCount: number, w: number, h: number, options?: { scan?: boolean }): { page: number; x: number; y: number };
export function placeNew(items: SheetItem[], images: SheetImage[], settings: SheetSettings, pageCount: number, makeId: () => string): Placed;
export function duplicateItem(items: SheetItem[], settings: SheetSettings, pageCount: number, item: SheetItem, count: number, makeId: () => string): Placed;
export function rotateItem(item: SheetItem, settings: SheetSettings): SheetItem;
export function resizeTo(item: SheetItem, w: number, settings: SheetSettings): SheetItem;
export function clampToPage<T extends Box>(box: T, settings: SheetSettings): T;
export function snapBox(box: Box, settings: SheetSettings, others: Box[], reach?: number): { x: number; y: number; guideX: number | null; guideY: number | null };
export function printDpi(item: Pick<SheetItem, 'w' | 'h' | 'rotation' | 'image'>, bleed?: number): number;
export function sharpWidth(item: Pick<SheetItem, 'rotation' | 'image'>): number;
export function removePage(items: SheetItem[], pageCount: number, index: number): Placed;
export function outsideSafe(items: SheetItem[], settings: SheetSettings): Set<string>;
export function sheetFileName(date?: Date): string;
export function formatLength(mm: number, unit: LengthUnit): string;
