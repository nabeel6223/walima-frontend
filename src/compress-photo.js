const compressible = new Set(['image/jpeg', 'image/png', 'image/webp']);
const aborted = signal => { if (signal?.aborted) throw new DOMException('Compression cancelled', 'AbortError'); };
const ascii = bytes => String.fromCharCode(...bytes);

async function animated(file) {
  if (file.type === 'image/webp') {
    const bytes = new Uint8Array(await file.slice(0, 21).arrayBuffer());
    return ascii(bytes.slice(12, 16)) === 'VP8X' && Boolean(bytes[20] & 2);
  }
  if (file.type !== 'image/png') return false;
  // APNG announces animation before its first image-data chunk. Skip without decoding.
  let offset = 8;
  for (let count = 0; count < 1024 && offset + 8 <= file.size; count++) {
    const bytes = new Uint8Array(await file.slice(offset, offset + 8).arrayBuffer());
    const length = new DataView(bytes.buffer).getUint32(0);
    const type = ascii(bytes.slice(4, 8));
    if (type === 'acTL') return true;
    if (type === 'IDAT' || type === 'IEND') return false;
    if (offset + 12 + length > file.size) return true;
    offset += 12 + length;
  }
  return true; // Uncertain/truncated PNG: preserve the original.
}

export async function compressPhoto(file, { quality = 0.7, signal } = {}) {
  aborted(signal);
  if (!compressible.has(file.type) || !globalThis.createImageBitmap || !globalThis.document || await animated(file)) return file;
  if (!Number.isFinite(quality) || quality < 0 || quality > 1) quality = 0.7;
  let bitmap, canvas;
  try {
    // Very large compressed inputs can expand into excessive memory on guest phones.
    if (file.size > 32 * 1024 * 1024) return file;
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    aborted(signal);
    if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > 32_000_000) return file;
    canvas = document.createElement('canvas');
    canvas.width = bitmap.width; canvas.height = bitmap.height;
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.drawImage(bitmap, 0, 0);
    const outputType = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp';
    const blob = await new Promise(resolve => canvas.toBlob(resolve, outputType, quality));
    aborted(signal);
    if (!blob || blob.type !== outputType || !blob.size || blob.size >= file.size) return file;
    const extension = outputType === 'image/jpeg' ? 'jpg' : 'webp';
    const name = `${file.name.replace(/\.[^.]+$/, '')}.${extension}`;
    return new File([blob], name, { type: outputType, lastModified: file.lastModified });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    return file; // Unsupported decoder/encoder: upload the original rather than lose the memory.
  } finally {
    bitmap?.close();
    if (canvas) { canvas.width = 0; canvas.height = 0; }
  }
}
