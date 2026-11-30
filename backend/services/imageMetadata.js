'use strict';

/**
 * Removes metadata from uploaded images without re-encoding them.
 *
 * Phone photos carry EXIF data, including the GPS position where the photo was taken — for a
 * second-hand marketplace that is usually the seller's home. Only the pixel data and what is
 * needed to display it correctly is kept:
 *   JPEG  keeps JFIF (APP0), ICC colour profile (APP2), Adobe colour transform (APP14) and the
 *         EXIF Orientation tag (rebuilt as a minimal EXIF block, so phone photos are not shown
 *         sideways); drops every other APPn segment (EXIF, XMP, IPTC, …) and comments.
 *   PNG   drops eXIf and all text/time chunks.
 *   WebP  drops EXIF and XMP chunks and clears their flags in the VP8X header.
 *
 * Malformed files throw AppError(400) instead of being stored half-parsed.
 */

const AppError = require('../middlewares/AppError');

const invalid = () => new AppError('The image file is damaged or not supported.', 400);

// ── JPEG ──────────────────────────────────────────────────────────────────────

const JPEG_KEEP_APP = new Set([0xe0, 0xe2, 0xee]); // APP0 JFIF, APP2 ICC, APP14 Adobe
const EXIF_HEADER = Buffer.from('Exif\0\0', 'binary');
const ORIENTATION_TAG = 0x0112;

/** Reads the Orientation tag (1–8) from an APP1 EXIF payload, or null. */
function readOrientation(payload) {
  if (payload.length < 14 || !payload.subarray(0, 6).equals(EXIF_HEADER)) return null;
  const tiff = payload.subarray(6);
  const order = tiff.toString('binary', 0, 2);
  if (order !== 'II' && order !== 'MM') return null;
  const le = order === 'II';
  const u16 = (o) => (le ? tiff.readUInt16LE(o) : tiff.readUInt16BE(o));
  const u32 = (o) => (le ? tiff.readUInt32LE(o) : tiff.readUInt32BE(o));

  const ifd0 = u32(4);
  if (ifd0 + 2 > tiff.length) return null;
  const count = u16(ifd0);
  for (let n = 0; n < count; n += 1) {
    const entry = ifd0 + 2 + n * 12;
    if (entry + 12 > tiff.length) return null;
    if (u16(entry) === ORIENTATION_TAG) {
      const value = u16(entry + 8);
      return value >= 1 && value <= 8 ? value : null;
    }
  }
  return null;
}

/** APP1 segment holding a big-endian TIFF with a single IFD entry: Orientation. */
function minimalExifSegment(orientation) {
  const tiff = Buffer.alloc(26);
  tiff.write('MM', 0, 'binary');
  tiff.writeUInt16BE(42, 2);
  tiff.writeUInt32BE(8, 4); // IFD0 offset
  tiff.writeUInt16BE(1, 8); // one entry
  tiff.writeUInt16BE(ORIENTATION_TAG, 10);
  tiff.writeUInt16BE(3, 12); // type SHORT
  tiff.writeUInt32BE(1, 14); // count
  tiff.writeUInt16BE(orientation, 18); // value (left-justified in the 4-byte field)
  tiff.writeUInt32BE(0, 22); // no next IFD

  const header = Buffer.from([0xff, 0xe1, 0, 0]);
  header.writeUInt16BE(2 + EXIF_HEADER.length + tiff.length, 2);
  return Buffer.concat([header, EXIF_HEADER, tiff]);
}

function stripJpeg(buf) {
  const out = [buf.subarray(0, 2)]; // SOI
  let orientation = null;
  let i = 2;

  while (i < buf.length) {
    if (buf[i] !== 0xff) throw invalid();
    // Markers may be preceded by any number of 0xFF fill bytes.
    while (i < buf.length && buf[i] === 0xff) i += 1;
    if (i >= buf.length) throw invalid();
    const marker = buf[i];
    const start = i - 1;
    i += 1;

    // Start of scan or end of image: everything from here on is image data.
    if (marker === 0xda || marker === 0xd9) {
      // The orientation block goes right after SOI/APP0, before the frame header.
      if (orientation && orientation !== 1) out.splice(firstNonApp0Index(out), 0, minimalExifSegment(orientation));
      out.push(buf.subarray(start));
      return Buffer.concat(out);
    }
    // Standalone markers have no length field.
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      out.push(buf.subarray(start, i));
      continue;
    }

    if (i + 2 > buf.length) throw invalid();
    const length = buf.readUInt16BE(i);
    const end = i + length;
    if (length < 2 || end > buf.length) throw invalid();
    const segment = buf.subarray(start, end);

    const isApp = marker >= 0xe0 && marker <= 0xef;
    if (marker === 0xe1) {
      orientation = orientation ?? readOrientation(buf.subarray(i + 2, end));
    } else if (marker === 0xfe || (isApp && !JPEG_KEEP_APP.has(marker))) {
      // Comment or metadata segment: dropped.
    } else {
      out.push(segment);
    }
    i = end;
  }
  throw invalid(); // no start-of-scan: truncated file
}

function firstNonApp0Index(parts) {
  // parts[0] is SOI; keep a JFIF APP0 first, as decoders expect it there.
  return parts.length > 1 && parts[1][0] === 0xff && parts[1][1] === 0xe0 ? 2 : 1;
}

// ── PNG ───────────────────────────────────────────────────────────────────────

const PNG_DROP = new Set(['eXIf', 'tEXt', 'iTXt', 'zTXt', 'tIME']);

function stripPng(buf) {
  const out = [buf.subarray(0, 8)];
  let i = 8;
  while (i < buf.length) {
    if (i + 8 > buf.length) throw invalid();
    const length = buf.readUInt32BE(i);
    const type = buf.toString('latin1', i + 4, i + 8);
    const end = i + 12 + length; // length + type + data + CRC
    if (end > buf.length) throw invalid();
    if (!PNG_DROP.has(type)) out.push(buf.subarray(i, end));
    i = end;
    if (type === 'IEND') return Buffer.concat(out);
  }
  throw invalid();
}

// ── WebP ──────────────────────────────────────────────────────────────────────

const WEBP_DROP = new Set(['EXIF', 'XMP ']);
const VP8X_EXIF_FLAG = 0x08;
const VP8X_XMP_FLAG = 0x04;

function stripWebp(buf) {
  if (buf.length < 12) throw invalid();
  const chunks = [];
  let i = 12;
  while (i < buf.length) {
    if (i + 8 > buf.length) throw invalid();
    const fourcc = buf.toString('latin1', i, i + 4);
    const size = buf.readUInt32LE(i + 4);
    const end = i + 8 + size + (size % 2); // chunks are padded to an even size
    if (end > buf.length + (size % 2)) throw invalid();
    if (!WEBP_DROP.has(fourcc)) {
      let chunk = buf.subarray(i, Math.min(end, buf.length));
      if (fourcc === 'VP8X' && size >= 1) {
        chunk = Buffer.from(chunk);
        chunk[8] &= ~(VP8X_EXIF_FLAG | VP8X_XMP_FLAG);
      }
      chunks.push(chunk);
    }
    i = end;
  }
  const body = Buffer.concat(chunks);
  const header = Buffer.from(buf.subarray(0, 12));
  header.writeUInt32LE(4 + body.length, 4); // RIFF size counts "WEBP" + chunks
  return Buffer.concat([header, body]);
}

// ── Entry point ───────────────────────────────────────────────────────────────

const STRIPPERS = { jpg: stripJpeg, png: stripPng, webp: stripWebp };

/**
 * @param {Buffer} buffer Image bytes
 * @param {'jpg'|'png'|'webp'} ext Type detected from the magic bytes
 * @returns {Buffer} The same image without metadata
 */
function stripImageMetadata(buffer, ext) {
  const strip = STRIPPERS[ext];
  if (!strip) throw invalid();
  try {
    return strip(buffer);
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw invalid(); // e.g. RangeError from a read past the end
  }
}

module.exports = { stripImageMetadata, readOrientation };
