/**
 * Shared field validation for auth / invite / access forms.
 * Keep rules central so every route enforces the same bar.
 */

const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

/** Text for a log or an error: an email address in it is taken out. */
export const withoutEmails = (text) => String(text ?? "").replace(/[^\s<>"'(),;:]+@[^\s<>"'(),;:]+/g, "[email]");

/** @returns {{ ok: true, email: string } | { ok: false, message: string }} */
export function validateEmail(raw, { required = true } = {}) {
  // Text only: ["a@b.co"] would otherwise read as the address inside it.
  // The same form an email is stored and looked up in (lib/personal.js).
  const email = (typeof raw === "string" ? raw : "")
    .trim()
    .normalize("NFKC")
    .toLowerCase();
  if (!email) {
    return required ? { ok: false, message: "Enter a valid email" } : { ok: true, email: "" };
  }
  if (email.length > 200) return { ok: false, message: "Email is too long" };
  if (!email.includes("@") || !EMAIL_RE.test(email) || /\s/.test(email)) {
    return { ok: false, message: "Enter a valid email" };
  }
  return { ok: true, email };
}

/**
 * Market-standard password bar for a family ledger:
 * length, no leading/trailing space traps, reject common empties.
 * @returns {{ ok: true } | { ok: false, message: string }}
 */
export function validatePassword(raw, { min = 8, max = 128 } = {}) {
  const password = String(raw ?? "");
  if (password.length < min) {
    return { ok: false, message: `Password must be at least ${min} characters` };
  }
  if (password.length > max) {
    return { ok: false, message: "Password is too long" };
  }
  if (password.trim().length === 0) {
    return { ok: false, message: "Password cannot be only spaces" };
  }
  return { ok: true };
}

/** @returns {{ ok: true, name: string } | { ok: false, message: string }} */
export function validateName(raw, { required = false, max = 80 } = {}) {
  const name = String(raw || "").trim();
  if (!name) {
    return required
      ? { ok: false, message: "Enter a name" }
      : { ok: true, name: "" };
  }
  if (name.length > max) return { ok: false, message: "Name is too long" };
  return { ok: true, name };
}

/** Hex token shape used for invite / reset / bootstrap secrets. */
export function validateToken(raw, { min = 16, max = 128 } = {}) {
  const token = String(raw || "").trim();
  if (!token) return { ok: false, message: "Token required" };
  if (token.length < min || token.length > max) {
    return { ok: false, message: "Token is invalid" };
  }
  if (!/^[A-Za-z0-9_-]+$/.test(token)) {
    return { ok: false, message: "Token is invalid" };
  }
  return { ok: true, token };
}
