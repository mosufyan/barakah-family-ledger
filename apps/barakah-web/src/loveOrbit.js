/** Shared heart-in-rings orbit used on landing, auth, app shell, and PDF cover. */

import { brandTile } from "./brand.js";

function escText(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function escClass(value = "") {
  return String(value)
    .replace(/[^a-zA-Z0-9_\-\s]/g, "")
    .trim()
    .slice(0, 80);
}

/**
 * @param {{ size?: "hero"|"mini"|"badge", title?: string, className?: string }} [opts]
 */
export function heartOrbitHtml({
  size = "mini",
  title = "Shared households",
  className = "",
} = {}) {
  const sizeClass =
    size === "hero" ? "love-orbit-hero" : size === "badge" ? "love-orbit-badge" : "love-orbit-mini";
  const showTitle = size !== "badge" && size !== "mini";
  const extra = escClass(className);
  const safeTitle = escText(title);
  return `
  <div class="love-orbit ${sizeClass}${extra ? ` ${extra}` : ""}" aria-hidden="true">
    <div class="love-orbit-track"></div>
    <div class="love-orbit-track love-orbit-track-2"></div>
    <div class="love-orbit-ring"></div>
    <div class="love-orbit-ring love-orbit-ring-2"></div>
    <div class="love-orbit-ring love-orbit-ring-3"></div>
    <span class="love-orbit-dot-wrap love-orbit-i-0"><span class="love-orbit-dot"></span></span>
    <span class="love-orbit-dot-wrap love-orbit-i-1"><span class="love-orbit-dot"></span></span>
    <span class="love-orbit-dot-wrap love-orbit-i-2"><span class="love-orbit-dot"></span></span>
    <span class="love-orbit-dot-wrap love-orbit-i-3"><span class="love-orbit-dot"></span></span>
    <span class="love-orbit-dot-wrap love-orbit-i-4"><span class="love-orbit-dot"></span></span>
    <span class="love-orbit-dot-wrap love-orbit-i-5"><span class="love-orbit-dot"></span></span>
    <span class="love-orbit-dot-wrap love-orbit-dot-wrap-outer love-orbit-i-0"><span class="love-orbit-dot love-orbit-dot-ember"></span></span>
    <span class="love-orbit-dot-wrap love-orbit-dot-wrap-outer love-orbit-i-2"><span class="love-orbit-dot love-orbit-dot-ember"></span></span>
    <span class="love-orbit-dot-wrap love-orbit-dot-wrap-outer love-orbit-i-4"><span class="love-orbit-dot love-orbit-dot-ember"></span></span>
    <div class="love-orbit-core">
      <div class="love-orbit-mark">
        <span class="love-orbit-pulse"></span>
        <span class="love-orbit-pulse love-orbit-pulse-delay"></span>
        ${brandTile({ className: "love-orbit-heart" })}
      </div>
      ${showTitle ? `<p class="love-orbit-title">${safeTitle}</p>` : ""}
    </div>
  </div>`;
}
