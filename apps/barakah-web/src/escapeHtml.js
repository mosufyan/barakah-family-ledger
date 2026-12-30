/** Escape text for HTML text nodes and for double-quoted attributes. */
export function escapeHtml(str = "") {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** Attribute values, including option values built from ledger year keys. */
export function escapeAttr(str = "") {
  return escapeHtml(str);
}
