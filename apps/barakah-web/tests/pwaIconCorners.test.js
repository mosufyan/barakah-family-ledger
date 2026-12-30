import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { inflateSync } from "node:zlib";

const publicDir = join(dirname(fileURLToPath(import.meta.url)), "../public");

/** Minimal PNG reader: returns { width, height, rgba: Uint8Array } for 8-bit RGB and RGBA PNGs. */
function readPngRgba(buf) {
  if (buf[0] !== 0x89 || buf.toString("ascii", 1, 4) !== "PNG") {
    throw new Error("Not a PNG");
  }
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idat = [];
  while (offset < buf.length) {
    const len = buf.readUInt32BE(offset);
    const type = buf.toString("ascii", offset + 4, offset + 8);
    const data = buf.subarray(offset + 8, offset + 8 + len);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === "IDAT") {
      idat.push(data);
    } else if (type === "IEND") {
      break;
    }
    offset += 12 + len;
  }
  if (bitDepth !== 8 || colorType !== 6 && colorType !== 2) {
    throw new Error(`Unsupported PNG format depth=${bitDepth} colorType=${colorType}`);
  }
  const inflated = inflateSync(Buffer.concat(idat));
  const channels = colorType === 6 ? 4 : 3;
  const stride = width * channels;
  const rgba = new Uint8Array(stride * height);
  let src = 0;
  for (let y = 0; y < height; y++) {
    const filter = inflated[src++];
    const row = inflated.subarray(src, src + stride);
    src += stride;
    const dest = y * stride;
    if (filter === 0) {
      rgba.set(row, dest);
    } else if (filter === 1) {
      for (let i = 0; i < stride; i++) {
        const left = i >= channels ? rgba[dest + i - channels] : 0;
        rgba[dest + i] = (row[i] + left) & 255;
      }
    } else if (filter === 2) {
      for (let i = 0; i < stride; i++) {
        const up = y > 0 ? rgba[dest - stride + i] : 0;
        rgba[dest + i] = (row[i] + up) & 255;
      }
    } else if (filter === 3) {
      for (let i = 0; i < stride; i++) {
        const left = i >= channels ? rgba[dest + i - channels] : 0;
        const up = y > 0 ? rgba[dest - stride + i] : 0;
        rgba[dest + i] = (row[i] + Math.floor((left + up) / 2)) & 255;
      }
    } else if (filter === 4) {
      for (let i = 0; i < stride; i++) {
        const left = i >= channels ? rgba[dest + i - channels] : 0;
        const up = y > 0 ? rgba[dest - stride + i] : 0;
        const upLeft = y > 0 && i >= channels ? rgba[dest - stride + i - channels] : 0;
        const p = left + up - upLeft;
        const pa = Math.abs(p - left);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - upLeft);
        const pr = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
        rgba[dest + i] = (row[i] + pr) & 255;
      }
    } else {
      throw new Error(`Unsupported PNG filter ${filter}`);
    }
  }
  if (channels === 4) return { width, height, rgba };
  return { width, height, rgba: Uint8Array.from({ length: width * height * 4 }, (_, i) => (i % 4 === 3 ? 255 : rgba[(i >> 2) * 3 + (i % 4)])) };
}

function cornerPixels({ width, height, rgba }) {
  const at = (x, y) => {
    const i = (y * width + x) * 4;
    return [rgba[i], rgba[i + 1], rgba[i + 2], rgba[i + 3]];
  };
  return [at(0, 0), at(width - 1, 0), at(0, height - 1), at(width - 1, height - 1)];
}

function isNearWhite([r, g, b]) {
  return r > 240 && g > 240 && b > 240;
}

describe("PWA icon corners", () => {
  for (const file of [
    "pwa-192x192.png",
    "pwa-512x512.png",
    "pwa-maskable-512x512.png",
    "apple-touch-icon.png",
  ]) {
    it(`${file} fills its corners with the logo's teal for OS masks`, () => {
      const png = readPngRgba(readFileSync(join(publicDir, file)));
      for (const px of cornerPixels(png)) {
        expect(isNearWhite(px)).toBe(false);
        expect(px[3]).toBe(255);
        // From #17595C to #072A2E
        expect(px[1]).toBeGreaterThan(px[0]);
        expect(px[2]).toBeGreaterThan(px[0]);
      }
    });
  }

  it("favicon.svg uses a full-bleed rect (no rounded plate leaving gaps)", () => {
    const svg = readFileSync(join(publicDir, "favicon.svg"), "utf8");
    expect(svg).toMatch(/<rect[^>]*width="1024"[^>]*height="1024"[^>]*fill=/);
    expect(svg).not.toMatch(/<rect[^>]*width="1024"[^>]*rx=/);
  });
});
