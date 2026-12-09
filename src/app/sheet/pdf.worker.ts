import { buildSheetPdf } from './pdf.js';
import { loadImageBytes, MissingPicture } from './images';

/** Builds the sheet's PDF off the page, so a big sheet never freezes the editor. */
type Scope = { onmessage: ((event: MessageEvent) => void) | null; postMessage: (message: unknown, transfer?: Transferable[]) => void };
const scope = self as unknown as Scope;

scope.onmessage = async (event: MessageEvent) => {
  const { sheet, title } = event.data;
  try {
    const bytes = await buildSheetPdf(sheet, loadImageBytes, { title, onProgress: (fraction) => scope.postMessage({ type: 'progress', fraction }) });
    scope.postMessage({ type: 'done', bytes }, [bytes.buffer as ArrayBuffer]);
  } catch (error) {
    scope.postMessage({ type: 'error', message: error instanceof Error ? error.message : 'The PDF couldn’t be made.', url: error instanceof MissingPicture ? error.url : '' });
  }
};
