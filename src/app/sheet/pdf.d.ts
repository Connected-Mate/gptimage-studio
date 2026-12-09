import type { SheetItem, SheetSettings } from './layout';

export function placement(cx: number, cy: number, w: number, h: number, rotation: number): { x: number; y: number; width: number; height: number; rotate: unknown };
export function buildSheetPdf(
  sheet: { settings: SheetSettings; pageCount: number; items: SheetItem[] },
  loadImage: (url: string) => Promise<Uint8Array>,
  options?: { onProgress?: (fraction: number) => void; title?: string }
): Promise<Uint8Array>;
