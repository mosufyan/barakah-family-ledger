const UNLOCK_KEY = "family-ledger-owner-unlock";
const UNLOCK_META_KEY = "family-ledger-owner-unlock-meta";
const SALT = "family-ledger-v1-owner-pin";

/** Absolute owner unlock lifetime (ms). */
export const OWNER_SESSION_TTL_MS = 4 * 60 * 60 * 1000;
/** Idle timeout — unlock expires after this with no activity (ms). */
export const OWNER_SESSION_IDLE_MS = 30 * 60 * 1000;

async function sha256Hex(text) {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function hashOwnerPin(pin) {
  const cleaned = String(pin || "").trim();
  if (cleaned.length < 4) {
    throw new Error("PIN must be at least 4 characters");
  }
  return sha256Hex(`${SALT}:${cleaned}`);
}

function readMeta() {
  try {
    const raw = sessionStorage.getItem(UNLOCK_META_KEY);
    if (!raw) return null;
    const meta = JSON.parse(raw);
    if (!meta || typeof meta !== "object") return null;
    return meta;
  } catch {
    return null;
  }
}

function writeMeta(meta) {
  try {
    sessionStorage.setItem(UNLOCK_META_KEY, JSON.stringify(meta));
  } catch {}
}

export function clearOwnerUnlock() {
  try {
    sessionStorage.removeItem(UNLOCK_KEY);
    sessionStorage.removeItem(UNLOCK_META_KEY);
  } catch {}
}

export function markOwnerUnlocked(passHash) {
  const now = Date.now();
  try {
    sessionStorage.setItem(UNLOCK_KEY, passHash);
    writeMeta({ hash: passHash, unlockedAt: now, lastActiveAt: now });
  } catch {}
}

/** Refresh idle timer while the owner session is valid. */
export function touchOwnerSession(passHash) {
  if (!passHash) return;
  const meta = readMeta();
  if (!meta || meta.hash !== passHash) return;
  if (!isOwnerSessionUnlocked(passHash)) return;
  writeMeta({ ...meta, lastActiveAt: Date.now() });
}

/**
 * @returns {"ok"|"missing"|"mismatch"|"expired_absolute"|"expired_idle"}
 */
export function ownerSessionStatus(passHash) {
  if (!passHash) return "ok";
  try {
    const stored = sessionStorage.getItem(UNLOCK_KEY);
    if (!stored) return "missing";
    if (stored !== passHash) return "mismatch";
    const meta = readMeta();
    const now = Date.now();
    if (!meta || meta.hash !== passHash) {
      // Legacy unlock without meta — treat as valid but stamp meta now.
      writeMeta({ hash: passHash, unlockedAt: now, lastActiveAt: now });
      return "ok";
    }
    if (now - Number(meta.unlockedAt || 0) > OWNER_SESSION_TTL_MS) {
      return "expired_absolute";
    }
    if (now - Number(meta.lastActiveAt || 0) > OWNER_SESSION_IDLE_MS) {
      return "expired_idle";
    }
    return "ok";
  } catch {
    return "missing";
  }
}

export function isOwnerSessionUnlocked(passHash) {
  const status = ownerSessionStatus(passHash);
  if (status === "ok") return true;
  if (status === "expired_absolute" || status === "expired_idle" || status === "mismatch") {
    clearOwnerUnlock();
  }
  return false;
}

/** True when the current visitor can edit (owner + unlocked session if PIN set). */
export function canEdit(state) {
  if (state.role !== "owner") return false;
  return isOwnerSessionUnlocked(state.ownerPassHash);
}

/** Lock edits / log out of owner mode for this browser tab. */
export function logoutOwner(state) {
  clearOwnerUnlock();
  if (state) state.role = "viewer";
}
