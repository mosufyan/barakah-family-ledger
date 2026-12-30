/** Max characters for a stored data-URL avatar (≈70–80 KiB image). */
export const AVATAR_MAX_CHARS = 96 * 1024;

const ALLOWED = /^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/]+=*$/;

/**
 * Two-letter initials from display name, else email local-part, else "FL".
 * @param {{ name?: string, email?: string } | null | undefined} member
 */
export function memberInitials(member) {
  const name = String(member?.name || "")
    .trim()
    .replace(/\s+/g, " ");
  if (name) {
    const parts = name.split(" ").filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    const token = parts[0];
    return (token.slice(0, 2) || "FL").toUpperCase();
  }
  const local = String(member?.email || "")
    .split("@")[0]
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim();
  if (!local) return "FL";
  const bits = local.split(/\s+/).filter(Boolean);
  if (bits.length >= 2) {
    return (bits[0][0] + bits[1][0]).toUpperCase();
  }
  return (bits[0].slice(0, 2) || "FL").toUpperCase();
}

/**
 * Accept only jpeg/webp data URLs under AVATAR_MAX_CHARS. No SVG/http.
 * @param {unknown} raw
 * @returns {string | null}
 */
export function normalizeAvatarDataUrl(raw) {
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  if (!value || value.length > AVATAR_MAX_CHARS) return null;
  if (!ALLOWED.test(value)) return null;
  return value;
}
