import { buildSheetPdf } from './pdf.js';
import { loadImageBytes, MissingPicture } from './images';
import type { SheetItem, SheetSettings } from './layout';

export class ExportProblem extends Error {
  constructor(message: string, readonly url = '') {
    super(message);
    this.name = 'ExportProblem';
  }
}

type Input = { settings: SheetSettings; pageCount: number; items: SheetItem[] };

/** On the page, when workers aren't there (an old browser, a strict setting). */
async function inline(sheet: Input, title: string, onProgress: (fraction: number) => void) {
  try {
    return await buildSheetPdf(sheet, loadImageBytes, { title, onProgress });
  } catch (error) {
    throw new ExportProblem(error instanceof Error ? error.message : 'The PDF couldn’t be made.', error instanceof MissingPicture ? error.url : '');
  }
}

/** The sheet as PDF bytes, built in a worker; `signal` stops it. */
export function makeSheetPdf(sheet: Input, { title, onProgress, signal }: { title: string; onProgress: (fraction: number) => void; signal?: AbortSignal }): Promise<Uint8Array> {
  let worker: Worker;
  try {
    worker = new Worker(new URL('./pdf.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    return inline(sheet, title, onProgress);
  }
  return new Promise<Uint8Array>((resolve, reject) => {
    let started = false;
    const stop = () => { worker.terminate(); reject(new DOMException('Stopped', 'AbortError')); };
    signal?.addEventListener('abort', stop, { once: true });
    const finish = () => { signal?.removeEventListener('abort', stop); worker.terminate(); };
    worker.onmessage = (event) => {
      started = true;
      const data = event.data;
      if (data.type === 'progress') onProgress(data.fraction);
      else if (data.type === 'done') { finish(); resolve(data.bytes); }
      else if (data.type === 'error') { finish(); reject(new ExportProblem(data.message, data.url)); }
    };
    // A worker that can't even load: make it here instead.
    worker.onerror = (event) => {
      event.preventDefault();
      finish();
      if (started) reject(new ExportProblem('The PDF couldn’t be made.'));
      else inline(sheet, title, onProgress).then(resolve, reject);
    };
    worker.postMessage({ sheet: { settings: sheet.settings, pageCount: sheet.pageCount, items: sheet.items }, title });
  });
}

/** Hands the file to the browser's downloads, named for the print shop. */
export function downloadPdf(bytes: Uint8Array, fileName: string) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
