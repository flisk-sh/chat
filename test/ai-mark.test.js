import { expect, test } from 'bun:test';
import { AI_SOURCE, hasMark, markDataUrl, markImage, markMp4, markVideoParts } from '../src/ai-mark.js';

const text = (b) => new TextDecoder('latin1').decode(b);
// The smallest valid JPEG and PNG, made by hand.
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9]);
const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));

test('a JPEG carries the IPTC digital source type as XMP, right after the start marker, and still starts and ends as a JPEG', () => {
  const out = markImage(JPEG);
  expect([out[0], out[1]]).toEqual([0xff, 0xd8]);
  expect([out[2], out[3]]).toEqual([0xff, 0xe1]); // APP1
  expect(text(out)).toContain('http://ns.adobe.com/xap/1.0/');
  expect(text(out)).toContain(AI_SOURCE);
  expect([out.at(-2), out.at(-1)]).toEqual([0xff, 0xd9]);
  const len = (out[4] << 8) | out[5];
  expect(out[2 + 2 + len]).toBe(0xff); // the next segment starts where the length says
  expect(out[2 + 2 + len + 1]).toBe(0xe0); // the original JFIF header
});

test('a PNG gets an iTXt chunk with a valid length and CRC, after IHDR', () => {
  const out = markImage(PNG);
  expect(out.slice(0, 8)).toEqual(PNG.slice(0, 8));
  const at = 33; // after the signature and the 25-byte IHDR chunk
  const len = new DataView(out.buffer).getUint32(at);
  expect(text(out.slice(at + 4, at + 8))).toBe('iTXt');
  expect(text(out.slice(at + 8, at + 8 + len))).toContain('XML:com.adobe.xmp');
  expect(hasMark(out)).toBe(true);
  expect(out.slice(33 + 12 + len)).toEqual(PNG.slice(33)); // the rest of the picture is untouched
  // CRC of type + data
  let c = 0xffffffff;
  for (const b of out.slice(at + 4, at + 8 + len)) { c ^= b; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; }
  expect(new DataView(out.buffer).getUint32(at + 8 + len)).toBe((c ^ 0xffffffff) >>> 0);
});

test('an mp4 gets a uuid box at the end, with the XMP packet; marking twice changes nothing', () => {
  const mp4 = Uint8Array.from([0, 0, 0, 8, 0x66, 0x72, 0x65, 0x65]); // an empty "free" box
  const out = markMp4(mp4);
  expect(out.slice(0, 8)).toEqual(mp4);
  const size = new DataView(out.buffer).getUint32(8);
  expect(8 + size).toBe(out.length);
  expect(text(out.slice(12, 16))).toBe('uuid');
  expect(text(out)).toContain(AI_SOURCE);
  expect(markMp4(out)).toBe(out);
  expect(markImage(markImage(JPEG))).toEqual(markImage(JPEG));
});

test('data URLs and video parts are marked; WebP and other formats come back unchanged', () => {
  const b64 = (u) => btoa(String.fromCharCode(...u));
  expect(markDataUrl(`data:image/jpeg;base64,${b64(JPEG)}`)).not.toBe(`data:image/jpeg;base64,${b64(JPEG)}`);
  expect(hasMark(Uint8Array.from(atob(markDataUrl(`data:image/png;base64,${b64(PNG)}`).split(',')[1]), (c) => c.charCodeAt(0)))).toBe(true);
  expect(markDataUrl('data:image/webp;base64,AAAA')).toBe('data:image/webp;base64,AAAA');
  expect(markDataUrl('not a data url')).toBe('not a data url');
  const parts = [b64(Uint8Array.from([1, 2, 3])), b64(Uint8Array.from([4, 5]))];
  const marked = markVideoParts(parts);
  expect(marked[0]).toBe(parts[0]);
  expect(Uint8Array.from(atob(marked[1]), (c) => c.charCodeAt(0)).slice(0, 2)).toEqual(Uint8Array.from([4, 5]));
  expect(atob(marked[1])).toContain(AI_SOURCE);
});
