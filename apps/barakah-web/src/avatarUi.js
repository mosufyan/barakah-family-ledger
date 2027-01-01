import { memberInitials, normalizeAvatarDataUrl } from "../lib/avatar.js";
import { escapeAttr, escapeHtml } from "./escapeHtml.js";

/** How many colours style.css has for initials (.avatar--tint-0 and on). */
export const AVATAR_TINTS = 8;

/** The same person has the same colour everywhere, whatever order people are listed in. */
export function avatarTint(member) {
  let sum = 0;
  for (const letter of String(member?.id || member?.email || member?.name || "")) sum = (sum * 31 + letter.codePointAt(0)) >>> 0;
  // Mixed before it is cut to a few colours, or ids that differ only a little all come out the same.
  return (Math.imul(sum, 0x9e3779b1) >>> 16) % AVATAR_TINTS;
}

/**
 * Circular avatar HTML: photo when present, else initials.
 * @param {{ name?: string, email?: string, avatarData?: string|null, role?: string }} member
 * @param {{ className?: string, size?: "sm"|"md", labelled?: boolean }} [opts]
 */
export function avatarHtml(member, opts = {}) {
  const size = opts.size === "sm" ? "avatar--sm" : "avatar--md";
  const className = ["avatar", size, opts.className || ""].filter(Boolean).join(" ");
  const role = String(member?.role || "").trim();
  const label = role
    ? `${member?.name || member?.email || "Member"} · ${role}`
    : member?.name || member?.email || "Member";
  const labelled = opts.labelled !== false;
  const labelAttrs = labelled
    ? ` title="${escapeAttr(label)}" role="img" aria-label="${escapeAttr(label)}"`
    : ` title="${escapeAttr(label)}" aria-hidden="true"`;
  const photo = normalizeAvatarDataUrl(member?.avatarData || null);
  if (photo) {
    return `<span class="${escapeAttr(className)}"${labelAttrs}><img class="avatar-img" src="${escapeAttr(photo)}" alt="" width="40" height="40" decoding="async" /></span>`;
  }
  const initials = memberInitials(member);
  return `<span class="${escapeAttr(className)} avatar--initials avatar--tint-${avatarTint(member)}"${labelAttrs}><span class="avatar-initials" aria-hidden="true">${escapeHtml(initials)}</span></span>`;
}

/**
 * Center-crop and resize an image File to a jpeg data URL under the avatar cap.
 * @param {File|Blob} file
 * @param {{ maxEdge?: number, quality?: number }} [opts]
 * @returns {Promise<string|null>}
 */
export async function fileToAvatarDataUrl(file, opts = {}) {
  if (!file || !String(file.type || "").startsWith("image/")) return null;
  const maxEdge = opts.maxEdge || 256;
  const quality = opts.quality ?? 0.85;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return null;
  const side = Math.min(bitmap.width, bitmap.height);
  const sx = Math.floor((bitmap.width - side) / 2);
  const sy = Math.floor((bitmap.height - side) / 2);
  const edge = Math.min(maxEdge, side);
  const canvas = document.createElement("canvas");
  canvas.width = edge;
  canvas.height = edge;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close?.();
    return null;
  }
  ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, edge, edge);
  bitmap.close?.();
  let q = quality;
  for (let i = 0; i < 5; i += 1) {
    const dataUrl = canvas.toDataURL("image/jpeg", q);
    const ok = normalizeAvatarDataUrl(dataUrl);
    if (ok) return ok;
    q *= 0.75;
  }
  return null;
}
