/**
 * Apply CSS custom properties / declarations that must not live in HTML
 * style="" attributes under a CSP without 'unsafe-inline'.
 *
 * Markup uses data-css="--var:value;property:value" (semicolon-separated).
 * CSSOM writes are not blocked by style-src.
 *
 * @param {ParentNode} [root=document]
 */
export function applyDataCss(root = document) {
  if (!root?.querySelectorAll) return;
  root.querySelectorAll("[data-css]").forEach((el) => {
    const raw = el.getAttribute("data-css") || "";
    for (const part of raw.split(";")) {
      const idx = part.indexOf(":");
      if (idx < 0) continue;
      const prop = part.slice(0, idx).trim();
      const val = part.slice(idx + 1).trim();
      if (!prop || !val) continue;
      try {
        el.style.setProperty(prop, val);
      } catch {
        /* ignore invalid declarations */
      }
    }
  });
}
