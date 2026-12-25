// A phone photo is 3 to 6 MB, so a few pages of homework did not fit. Big photos are made smaller here, before they are attached
// (docs/adr/0008).
import {MAX_TOTAL_BYTES} from './attach.js';
import {isHeicFile} from './heic.js';

export const PHOTO_MAX_BYTES = 900_000; // one photo; the server shows a model nothing above about 1 MB
export const PHOTO_BUDGET = 3_000_000; // all photos of one message
export const PHOTO_KEEP = 250_000; // what every slot that is still free keeps for a page to come
const LONG_SIDE = 2600;
const SHRINKABLE = /^image\/(jpeg|png|webp)$/;
// An iPhone may hand over a HEIC photo. No model reads it, but Safari can open it, so it always becomes a JPEG there.
const canShrink = (f) => SHRINKABLE.test(f.type || '') || isHeicFile(f);

// How many bytes each of the `picking` photos may use, when `used` bytes are attached and `free` slots are left after this pick.
export function photoShare({used, picking, free}) {
  const room = PHOTO_BUDGET - used - free * PHOTO_KEEP;
  return Math.round(Math.max(PHOTO_KEEP, Math.min(PHOTO_MAX_BYTES, room / Math.max(1, picking))));
}

const toJpeg = (canvas, quality) => new Promise((res) => canvas.toBlob(res, 'image/jpeg', quality));

// A JPEG of at most `max` bytes (or the smallest one it can make), as a File. The same file when it is small enough already, has
// transparent parts, or cannot be opened by this browser.
export async function shrinkPhoto(file, max) {
  if (!canShrink(file) || (file.size <= max && !isHeicFile(file))) return file;
  let bmp;
  try { bmp = await createImageBitmap(file); } catch (e) { return file; }
  try {
    const canvas = document.createElement('canvas');
    const g = canvas.getContext('2d', {willReadFrequently: true});
    let side = Math.min(LONG_SIDE, Math.max(bmp.width, bmp.height)), best = null;
    for (let round = 0; round < 5; round++) {
      const k = side / Math.max(bmp.width, bmp.height);
      canvas.width = Math.max(1, Math.round(bmp.width * k)); canvas.height = Math.max(1, Math.round(bmp.height * k));
      g.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      if (round === 0 && file.type !== 'image/jpeg') {
        const px = g.getImageData(0, 0, canvas.width, canvas.height).data;
        for (let i = 3; i < px.length; i += 4) if (px[i] < 250) return file;
      }
      // Less quality first: on a page of text that costs less than fewer pixels.
      for (const q of [0.82, 0.68, 0.55]) {
        const b = await toJpeg(canvas, q);
        if (!b) return file;
        if (!best || b.size < best.size) best = b;
        if (b.size <= max) return new File([b], file.name.replace(/\.\w+$/, '') + '.jpg', {type: 'image/jpeg'});
      }
      side = Math.round(side * 0.8);
    }
    return best && (best.size < file.size || isHeicFile(file)) ? new File([best], file.name.replace(/\.\w+$/, '') + '.jpg', {type: 'image/jpeg'}) : file;
  } finally { bmp.close?.(); }
}

// Every photo of a pick made to fit. `have` is what is attached, `slots` how many files a message takes. Other files stay as they are.
export async function shrinkPicked(have, picked, slots) {
  const taken = picked.filter((f) => canShrink(f) || f.size <= MAX_TOTAL_BYTES).slice(0, Math.max(0, slots - have.length));
  const photos = taken.filter(canShrink);
  const used = have.reduce((n, f) => n + (/^image\//.test(f.type || '') ? f.size || 0 : 0), 0);
  const max = photoShare({used, picking: photos.length, free: slots - have.length - taken.length});
  const out = [];
  for (const f of picked) out.push(photos.includes(f) ? await shrinkPhoto(f, max) : f);
  return out;
}
