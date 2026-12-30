/**
 * Server-side avatar check. Browsers re-encode photos through a canvas, but the API
 * must not trust that: verify the bytes really are the declared JPEG/WebP and drop
 * metadata (EXIF GPS, XMP, comments) before the image is stored and shown to others.
 */

import { normalizeAvatarDataUrl } from "./avatar.js";

const JPEG_SOI = 0xd8;
const JPEG_EOI = 0xd9;
const JPEG_SOS = 0xda;
const JPEG_COM = 0xfe;

function isJpegMetadata(marker) {
  return (marker >= 0xe1 && marker <= 0xef) || marker === JPEG_COM;
}

/** @param {Buffer} buf */
function cleanJpeg(buf) {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== JPEG_SOI) return null;
  const parts = [buf.subarray(0, 2)];
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) return null;
    const marker = buf[i + 1];
    if (marker === 0xff) {
      i += 1;
      continue;
    }
    if (marker === JPEG_SOS) {
      const rest = buf.subarray(i);
      if (rest.length < 4 || rest[rest.length - 2] !== 0xff || rest[rest.length - 1] !== JPEG_EOI) {
        return null;
      }
      parts.push(rest);
      return Buffer.concat(parts);
    }
    if (marker === undefined || marker === JPEG_SOI || marker === JPEG_EOI || i + 4 > buf.length) {
      return null;
    }
    const len = buf.readUInt16BE(i + 2);
    if (len < 2 || i + 2 + len > buf.length) return null;
    if (!isJpegMetadata(marker)) parts.push(buf.subarray(i, i + 2 + len));
    i += 2 + len;
  }
  return null;
}

const WEBP_METADATA = new Set(["EXIF", "XMP "]);
const WEBP_IMAGE = new Set(["VP8 ", "VP8L"]);
const VP8X_EXIF_XMP_FLAGS = 0x08 | 0x04;

/** @param {Buffer} buf */
function cleanWebp(buf) {
  if (buf.length < 20) return null;
  if (buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WEBP") return null;
  if (buf.readUInt32LE(4) + 8 !== buf.length) return null;
  const chunks = [];
  let hasImage = false;
  let i = 12;
  while (i < buf.length) {
    if (i + 8 > buf.length) return null;
    const fourcc = buf.toString("ascii", i, i + 4);
    const size = buf.readUInt32LE(i + 4);
    const end = i + 8 + size + (size & 1);
    if (end > buf.length) return null;
    if (WEBP_IMAGE.has(fourcc)) hasImage = true;
    if (!WEBP_METADATA.has(fourcc)) {
      const copy = Buffer.from(buf.subarray(i, end));
      if (fourcc === "VP8X" && size >= 1) copy[8] &= ~VP8X_EXIF_XMP_FLAGS;
      chunks.push(copy);
    }
    i = end;
  }
  if (!hasImage) return null;
  const body = Buffer.concat([Buffer.from("WEBP", "ascii"), ...chunks]);
  const header = Buffer.alloc(8);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(body.length, 4);
  return Buffer.concat([header, body]);
}

/**
 * @param {unknown} raw
 * @returns {string | null} a metadata-free data URL, or null when the bytes do not match
 */
export function sanitizeAvatarDataUrl(raw) {
  const value = normalizeAvatarDataUrl(raw);
  if (!value) return null;
  const comma = value.indexOf(",");
  const mime = value.slice("data:".length, value.indexOf(";"));
  const bytes = Buffer.from(value.slice(comma + 1), "base64");
  const cleaned = mime === "image/jpeg" ? cleanJpeg(bytes) : mime === "image/webp" ? cleanWebp(bytes) : null;
  if (!cleaned) return null;
  return `data:${mime};base64,${cleaned.toString("base64")}`;
}
