import { describe, expect, it } from "vitest";
import { sanitizeAvatarDataUrl } from "../lib/avatarSanitize.js";

const tinyJpegB64 =
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAn/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAGfAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAQUCf//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQMBAT8Bf//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQIBAT8Bf//Z";
const tinyWebpB64 = "UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA=";

function segment(marker, payload) {
  const len = payload.length + 2;
  return Buffer.concat([Buffer.from([0xff, marker, len >> 8, len & 0xff]), payload]);
}

function chunk(fourcc, payload) {
  const size = Buffer.alloc(4);
  size.writeUInt32LE(payload.length);
  const pad = payload.length % 2 ? Buffer.from([0]) : Buffer.alloc(0);
  return Buffer.concat([Buffer.from(fourcc, "ascii"), size, payload, pad]);
}

function riff(chunks) {
  const body = Buffer.concat([Buffer.from("WEBP", "ascii"), ...chunks]);
  const size = Buffer.alloc(4);
  size.writeUInt32LE(body.length);
  return Buffer.concat([Buffer.from("RIFF", "ascii"), size, body]);
}

describe("sanitizeAvatarDataUrl", () => {
  it("keeps clean jpeg and webp images unchanged", () => {
    const jpeg = `data:image/jpeg;base64,${tinyJpegB64}`;
    const webp = `data:image/webp;base64,${tinyWebpB64}`;
    expect(sanitizeAvatarDataUrl(jpeg)).toBe(jpeg);
    expect(sanitizeAvatarDataUrl(webp)).toBe(webp);
  });

  it("strips EXIF (GPS) and comment segments from jpeg", () => {
    const clean = Buffer.from(tinyJpegB64, "base64");
    const exif = segment(0xe1, Buffer.from("Exif\0\0GPSLatitude=37.77", "latin1"));
    const comment = segment(0xfe, Buffer.from("secret note", "latin1"));
    const dirty = Buffer.concat([clean.subarray(0, 20), exif, comment, clean.subarray(20)]);
    const out = sanitizeAvatarDataUrl(`data:image/jpeg;base64,${dirty.toString("base64")}`);
    expect(out).toBe(`data:image/jpeg;base64,${tinyJpegB64}`);
  });

  it("strips EXIF and XMP chunks from webp", () => {
    const clean = Buffer.from(tinyWebpB64, "base64");
    const vp8 = clean.subarray(12);
    const vp8x = Buffer.from([0x0c, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const dirty = riff([
      chunk("VP8X", vp8x),
      vp8,
      chunk("EXIF", Buffer.from("GPSLatitude=37.77", "latin1")),
      chunk("XMP ", Buffer.from("<x:xmpmeta/>", "latin1")),
    ]);
    const out = sanitizeAvatarDataUrl(`data:image/webp;base64,${dirty.toString("base64")}`);
    const bytes = Buffer.from(out.split(",")[1], "base64");
    expect(bytes.toString("latin1")).not.toMatch(/GPSLatitude|xmpmeta|EXIF|XMP /);
    expect(bytes.readUInt32LE(4)).toBe(bytes.length - 8);
    expect(bytes[20] & 0x0c).toBe(0);
  });

  it("rejects bytes that are not the declared image type", () => {
    expect(sanitizeAvatarDataUrl(`data:image/jpeg;base64,${tinyWebpB64}`)).toBeNull();
    expect(sanitizeAvatarDataUrl(`data:image/webp;base64,${tinyJpegB64}`)).toBeNull();
    const html = Buffer.from("<script>alert(1)</script>").toString("base64");
    expect(sanitizeAvatarDataUrl(`data:image/jpeg;base64,${html}`)).toBeNull();
  });

  it("rejects truncated or malformed images", () => {
    const clean = Buffer.from(tinyJpegB64, "base64");
    const cut = clean.subarray(0, 40).toString("base64");
    expect(sanitizeAvatarDataUrl(`data:image/jpeg;base64,${cut}`)).toBeNull();
    const bad = Buffer.from(tinyWebpB64, "base64");
    bad.writeUInt32LE(9999, 16);
    expect(sanitizeAvatarDataUrl(`data:image/webp;base64,${bad.toString("base64")}`)).toBeNull();
  });

  it("still rejects svg and oversized input", () => {
    expect(sanitizeAvatarDataUrl("data:image/svg+xml;base64,PHN2Zy8+")).toBeNull();
    expect(sanitizeAvatarDataUrl(`data:image/jpeg;base64,${"A".repeat(200 * 1024)}`)).toBeNull();
  });
});
