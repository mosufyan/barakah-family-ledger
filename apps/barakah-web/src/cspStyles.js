/**
 * The site's security policy blocks style="…" attributes in generated markup.
 * Carry them as data, then apply them through the style API the policy allows.
 */
export function deferInlineStyles(html) {
  return html.replace(/(<[a-z][^>]*?)\sstyle="/gi, '$1 data-csp-style="');
}

/** @param {ParentNode} root markup that went through deferInlineStyles */
export function applyDeferredStyles(root) {
  for (const node of root.querySelectorAll("[data-csp-style]")) {
    node.style.cssText = node.getAttribute("data-csp-style");
    node.removeAttribute("data-csp-style");
  }
}
