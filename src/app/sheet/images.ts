/**
 * A picture's original bytes for the PDF, as PNG or JPEG: fetched from the
 * studio (the full file, never the screen preview), anything else (WebP)
 * redrawn to PNG with its transparency. Works in a worker and on the page.
 */

const isPng = (bytes: Uint8Array) => bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
const isJpeg = (bytes: Uint8Array) => bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;

export class MissingPicture extends Error {
  constructor(readonly url: string, readonly status: number) {
    super(status === 404 ? 'A picture on the sheet is gone from the gallery.' : 'A picture on the sheet couldn’t be loaded.');
    this.name = 'MissingPicture';
  }
}

async function toPng(blob: Blob): Promise<Uint8Array> {
  const bitmap = await createImageBitmap(blob);
  try {
    if (typeof OffscreenCanvas !== 'undefined') {
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
      return new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer());
    }
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!png) throw new Error('This browser couldn’t convert a picture for the PDF.');
    return new Uint8Array(await png.arrayBuffer());
  } finally {
    bitmap.close();
  }
}

export async function loadImageBytes(url: string): Promise<Uint8Array> {
  let response: Response;
  try {
    response = await fetch(url, { headers: { 'X-HEISS': '1' }, credentials: 'same-origin' });
  } catch {
    throw new MissingPicture(url, 0);
  }
  if (!response.ok) throw new MissingPicture(url, response.status);
  const blob = await response.blob();
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (isPng(bytes) || isJpeg(bytes)) return bytes;
  try {
    return await toPng(blob);
  } catch {
    throw new MissingPicture(url, 415);
  }
}
