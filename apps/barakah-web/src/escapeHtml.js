const SAFE = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** Escape text for HTML text nodes and for quoted attributes. */
export function escapeHtml(str = "") {
  return String(str).replace(/[&<>"']/g, (c) => SAFE[c]);
}

/** Attribute values, including option values built from ledger year keys. */
export function escapeAttr(str = "") {
  return escapeHtml(str);
}
