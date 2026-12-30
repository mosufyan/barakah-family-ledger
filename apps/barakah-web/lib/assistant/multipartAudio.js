export const VOICE_AUDIO_MAX_BYTES = 3 * 1024 * 1024;
export const VOICE_AUDIO_FIELD = "audio";

const ALLOWED_MIME = new Set([
  "audio/webm",
  "audio/wav",
  "audio/wave",
  "audio/x-wav",
  "audio/ogg",
  "audio/mpeg",
  "audio/mp3",
  "audio/mp4",
  "audio/m4a",
  "audio/x-m4a",
  "video/webm",
]);

function normalizeMime(raw) {
  return String(raw || "")
    .split(";")[0]
    .trim()
    .toLowerCase();
}

export function isAllowedAudioMime(mimeType) {
  const m = normalizeMime(mimeType);
  return ALLOWED_MIME.has(m);
}

/** Identify the container from magic bytes. Client MIME alone is not trusted. */
export function sniffAudioContainer(buf) {
  if (!buf || buf.length < 12) return "";
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return "audio/webm";
  }
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WAVE") {
    return "audio/wav";
  }
  if (buf.toString("ascii", 0, 4) === "OggS") return "audio/ogg";
  if (buf.toString("ascii", 0, 3) === "ID3") return "audio/mpeg";
  if (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) return "audio/mpeg";
  if (buf.toString("ascii", 4, 8) === "ftyp") return "audio/mp4";
  return "";
}

/**
 * @param {Request} request
 * @param {{ maxBytes?: number, fieldName?: string }} [options]
 */
export async function parseMultipartAudioFromRequest(request, options = {}) {
  const maxBytes = options.maxBytes ?? VOICE_AUDIO_MAX_BYTES;
  const fieldName = options.fieldName ?? VOICE_AUDIO_FIELD;
  const contentType = request.headers.get("content-type") || "";
  if (!/multipart\/form-data/i.test(contentType)) {
    throw new Error("That recording could not be read. Try again.");
  }

  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader != null && contentLengthHeader !== "") {
    const contentLength = Number(contentLengthHeader);
    if (Number.isFinite(contentLength) && contentLength > maxBytes) {
      throw new Error("That recording is too long. Keep it short.");
    }
  }

  const form = await request.formData();
  /** @type {Record<string, string>} */
  const fields = {};
  for (const [name, value] of form.entries()) {
    if (typeof value === "string") {
      fields[name.slice(0, 64)] = value.slice(0, 4000);
    }
  }

  const file = form.get(fieldName);
  if (!(file instanceof Blob)) {
    throw new Error("No recording came through. Try again.");
  }

  const buf = Buffer.from(await file.arrayBuffer());
  if (!buf.length) {
    throw new Error("No recording came through. Try again.");
  }
  if (buf.length > maxBytes) {
    throw new Error("That recording is too long. Keep it short.");
  }

  const declaredMime = normalizeMime(file.type);
  const sniffed = sniffAudioContainer(buf);
  if (!sniffed) {
    throw new Error("That kind of recording cannot be used. Try again.");
  }
  if (declaredMime && !isAllowedAudioMime(declaredMime)) {
    throw new Error("That kind of recording cannot be used. Try again.");
  }
  const mimeType = sniffed;

  const filename =
    file instanceof File && file.name
      ? String(file.name).slice(0, 120)
      : `utterance.webm`;

  return { buffer: buf, mimeType: mimeType || "audio/webm", filename, fields };
}