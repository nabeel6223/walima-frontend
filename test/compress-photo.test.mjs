import test from 'node:test';
import assert from 'node:assert/strict';
import { compressPhoto } from '../src/compress-photo.js';

function mockBrowser(t, { blobSize = 20, outputType, width = 1200, height = 800, failDecode = false, onEncode } = {}) {
  const oldDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const oldBitmap = Object.getOwnPropertyDescriptor(globalThis, 'createImageBitmap');
  const state = { closed: false, draws: 0, calls: [], decodes: 0 };
  const canvas = { width: 0, height: 0, getContext() { return { drawImage() { state.draws++; } }; }, toBlob(callback, type, quality) {
    state.calls.push({ type, quality, width: this.width, height: this.height });
    onEncode?.(); callback(new Blob([new Uint8Array(blobSize)], { type: outputType || type }));
  } };
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: () => canvas } });
  Object.defineProperty(globalThis, 'createImageBitmap', { configurable: true, value: async () => { state.decodes++; if (failDecode) throw new Error('Unsupported decoder'); return { width, height, close() { state.closed = true; } }; } });
  t.after(() => {
    if (oldDocument) Object.defineProperty(globalThis, 'document', oldDocument); else delete globalThis.document;
    if (oldBitmap) Object.defineProperty(globalThis, 'createImageBitmap', oldBitmap); else delete globalThis.createImageBitmap;
  });
  return { state, canvas };
}
const photo = (type = 'image/jpeg', name = 'memory.jpeg') => new File([new Uint8Array(100)], name, { type, lastModified: 123 });
test('encodes JPEG at 0.7 quality, retains dimensions, matches filename/MIME, and releases resources', async t => {
  const { state, canvas } = mockBrowser(t);
  const original = photo(); const result = await compressPhoto(original);
  assert.equal(result.type, 'image/jpeg'); assert.equal(result.name, 'memory.jpg');
  assert.equal(result.size, 20); assert.equal(result.lastModified, 123); assert.equal(original.size, 100);
  assert.deepEqual(state.calls[0], { type: 'image/jpeg', quality: 0.7, width: 1200, height: 800 });
  assert.equal(state.closed, true); assert.equal(canvas.width, 0); assert.equal(canvas.height, 0);
});
test('keeps the original if encoding makes it larger or uses an unsupported format', async t => {
  const { state } = mockBrowser(t, { blobSize: 150 }); const original = photo();
  assert.equal(await compressPhoto(original), original); assert.equal(state.closed, true);
});
test('preserves animated formats and videos without decoding', async t => {
  const { state } = mockBrowser(t);
  for (const type of ['image/gif', 'image/heic', 'video/mp4']) { const file = photo(type); assert.equal(await compressPhoto(file), file); }
  const animatedWebp = new Uint8Array(100); animatedWebp.set(new TextEncoder().encode('VP8X'), 12); animatedWebp[20] = 2;
  const webp = new File([animatedWebp], 'animated.webp', { type: 'image/webp' });
  assert.equal(await compressPhoto(webp), webp);
  const animatedPng = new Uint8Array(100); new DataView(animatedPng.buffer).setUint32(8, 8); animatedPng.set(new TextEncoder().encode('acTL'), 12);
  const png = new File([animatedPng], 'animated.png', { type: 'image/png' }); assert.equal(await compressPhoto(png), png);
  assert.equal(state.decodes, 0);
});
test('converts static PNG to WebP at configured quality without flattening the canvas', async t => {
  const { state } = mockBrowser(t);
  const pngBytes = new Uint8Array(100); pngBytes.set(new TextEncoder().encode('IDAT'), 12);
  const result = await compressPhoto(new File([pngBytes], 'memory.png', { type: 'image/png' }), { quality: 0.7 });
  assert.equal(result.type, 'image/webp'); assert.equal(result.name, 'memory.webp');
  assert.equal(state.calls[0].quality, 0.7); assert.equal(state.draws, 1);
});
test('falls back to the original on decode failure or excessive image dimensions', async t => {
  mockBrowser(t, { failDecode: true }); const original = photo();
  assert.equal(await compressPhoto(original), original);
});
test('skips oversized pixel buffers and closes the bitmap', async t => {
  const { state } = mockBrowser(t, { width: 8000, height: 8000 }); const original = photo();
  assert.equal(await compressPhoto(original), original); assert.equal(state.calls.length, 0); assert.equal(state.closed, true);
});
test('cancellation prevents returning a prepared upload and releases image resources', async t => {
  const controller = new AbortController();
  const { state, canvas } = mockBrowser(t, { onEncode: () => controller.abort() });
  await assert.rejects(compressPhoto(photo(), { signal: controller.signal }), error => error.name === 'AbortError');
  assert.equal(state.closed, true); assert.equal(canvas.width, 0);
  await assert.rejects(compressPhoto(photo(), { signal: controller.signal }), error => error.name === 'AbortError');
});
