// A machine-readable mark on what chat's AI drew or made (EU AI Act Article 50(2); gel ADR 0020 rule 7, chat ADR 0005).
// The mark is XMP metadata with the IPTC digital source type "trainedAlgorithmicMedia", written into the file itself:
//   JPEG  an APP1 segment      PNG  an iTXt chunk      MP4  a top-level uuid box (the XMP box that Adobe tools and exiftool read)
// It is plain metadata: not C2PA, not signed, and a re-encode or a screenshot drops it. C2PA needs a signing certificate and a
// manifest library that fit neither this Worker's size nor our key handling, so that is left to its own decision (ADR 0005).
// WebP is not marked here (its XMP chunk needs the extended RIFF header); those pictures only carry the x-ai-generated header.
export const AI_SOURCE = 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia';
const enc = new TextEncoder();
const PACKET = enc.encode(
  '<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">' +
  `<rdf:Description rdf:about="" xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" Iptc4xmpExt:DigitalSourceType="${AI_SOURCE}"/>` +
  '</rdf:RDF></x:xmpmeta><?xpacket end="w"?>');

const join = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};
const u32 = (n) => new Uint8Array([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);

let CRC;
function crc32(bytes) {
  if (!CRC) CRC = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  let c = 0xffffffff;
  for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const isJpeg = (b) => b.length > 4 && b[0] === 0xff && b[1] === 0xd8;
const isPng = (b) => b.length > 33 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;

// Bytes of a picture with the mark in them; the same bytes when it is another format or already marked.
export function markImage(bytes) {
  if (hasMark(bytes)) return bytes;
  if (isJpeg(bytes)) {
    const header = enc.encode('http://ns.adobe.com/xap/1.0/\0');
    const len = 2 + header.length + PACKET.length;
    return join(bytes.subarray(0, 2), new Uint8Array([0xff, 0xe1, len >> 8, len & 255]), header, PACKET, bytes.subarray(2));
  }
  if (isPng(bytes)) {
    const data = join(enc.encode('XML:com.adobe.xmp'), new Uint8Array([0, 0, 0, 0, 0]), PACKET); // keyword, flags, language, translated keyword
    const type = enc.encode('iTXt');
    const chunk = join(u32(data.length), type, data, u32(crc32(join(type, data))));
    const ihdrEnd = 8 + 4 + 4 + 13 + 4; // signature, length, "IHDR", its 13 bytes, crc
    return join(bytes.subarray(0, ihdrEnd), chunk, bytes.subarray(ihdrEnd));
  }
  return bytes;
}

// A video (mp4) with the mark appended as a uuid box, which players ignore and metadata tools read.
export function markMp4(bytes) {
  if (hasMark(bytes)) return bytes;
  const uuid = new Uint8Array([0xbe, 0x7a, 0xcf, 0xcb, 0x97, 0xa9, 0x42, 0xe8, 0x9c, 0x71, 0x99, 0x94, 0x91, 0xe3, 0xaf, 0xac]);
  return join(bytes, u32(8 + 16 + PACKET.length), enc.encode('uuid'), uuid, PACKET);
}

const MARK = enc.encode(AI_SOURCE);
export function hasMark(bytes) {
  outer: for (let i = 0; i <= bytes.length - MARK.length; i++) {
    for (let j = 0; j < MARK.length; j++) if (bytes[i + j] !== MARK[j]) continue outer;
    return true;
  }
  return false;
}

const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const b64 = (bytes) => { let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(bin); };

// A "data:image/...;base64,..." picture, marked. A format that cannot be marked comes back as it was.
export function markDataUrl(dataUrl) {
  const m = /^data:(image\/(?:jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl));
  if (!m) return dataUrl;
  try { return `data:${m[1]};base64,${b64(markImage(unb64(m[2])))}`; } catch { return dataUrl; }
}

// The base64 parts of a video (saveVideo): the last part gets the box, so the parts still join into one valid file.
export function markVideoParts(parts) {
  if (!Array.isArray(parts) || !parts.length) return parts;
  try {
    const last = parts.length - 1;
    return [...parts.slice(0, last), b64(markMp4(unb64(parts[last])))];
  } catch { return parts; }
}
