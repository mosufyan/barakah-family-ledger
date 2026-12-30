/** Shared product name shown in the app shell, PDF, and share pack. */
export const APP_BRAND = "Barakah Family Ledger";
export const APP_BRAND_SHORT = "Barakah";
/** Same asset as the PWA / tab icon — used wherever the old “FL” text mark lived. */
export const APP_ICON_SRC = "./pwa-192x192.png";

/**
 * The logo: a pointed window with a lattice, and the sun rising behind it. No words or letters,
 * so it reads the same in every language. scripts/make-logo.mjs draws the icons from it.
 */
export const BRAND_LOGO = {
  frame: "M270 860V470C270 330 390 250 512 160C634 250 754 330 754 470V860Z",
  opening: "M300 830V470C300 340 400 270 512 190C624 270 724 340 724 470V830Z",
  /** The lattice: upright bars, then crossing ones, inside the opening. */
  bars: [...Array(7)].map((_, i) => 300 + i * 70),
  rails: [...Array(9)].map((_, i) => 240 + i * 72),
};

const shade = (id, x, y, X, Y, [from, to]) =>
  `<linearGradient id="${id}" x1="${x}" y1="${y}" x2="${X}" y2="${Y}" gradientUnits="userSpaceOnUse"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>`;
const COLORS = { page: ["#17595C", "#072A2E"], frame: ["#FFEBB0", "#E5AC3C"], dawn: ["#FFB39C", "#DE5F46"], sun: ["#FFEBB0", "#E5AC3C"], night: "#0B3A3E", lattice: "#F3C969" };

/**
 * The logo as it looks everywhere: the window on its teal tile. Square to the edges for icons
 * that the system cuts itself, or with its own round corners inside a page.
 * @param {{ round?: boolean, size?: number, colors?: typeof COLORS, className?: string }} [opts]
 */
export function brandTile({ round = true, size = 1, colors = COLORS, className = "" } = {}) {
  const { frame, opening, bars, rails } = BRAND_LOGO;
  const lines = [...bars.map((x) => `M${x} 180V840`), ...rails.map((y) => `M280 ${y}H744`)].join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" role="img" aria-label="Barakah"${className ? ` class="${className}"` : ""}>
  <defs>${shade("logo-page", 0, 0, 0, 1024, colors.page)}${shade("logo-frame", 0, 160, 0, 860, colors.frame)}${shade("logo-dawn", 0, 570, 0, 900, colors.dawn)}${shade("logo-sun", 0, 690, 0, 900, colors.sun)}<clipPath id="logo-opening"><path d="${opening}"/></clipPath></defs>
  <rect width="1024" height="1024"${round ? ' rx="230"' : ""} fill="url(#logo-page)"/>${round ? '<rect x="7" y="7" width="1010" height="1010" rx="223" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="14"/>' : ""}
  <g transform="translate(512 512) scale(${size}) translate(-512 -510)"><path fill="url(#logo-frame)" d="${frame}"/><g clip-path="url(#logo-opening)"><rect x="270" y="160" width="484" height="700" fill="${colors.night}"/><circle cx="512" cy="900" r="330" fill="url(#logo-dawn)" opacity=".85"/><circle cx="512" cy="900" r="210" fill="url(#logo-sun)"/><path d="${lines}" stroke="${colors.lattice}" stroke-width="12" stroke-opacity=".55" fill="none"/></g></g>
</svg>`;
}

/**
 * Brand logo mark (the window of light on its teal tile).
 * Used on landing, app chrome, and PWA install surfaces.
 * @param {{ className?: string, alt?: string, size?: number }} [opts]
 */
export function brandMarkHtml({ className = "", alt = APP_BRAND, size = 44 } = {}) {
  const extra = String(className || "")
    .replace(/[^a-zA-Z0-9_\-\s]/g, "")
    .trim()
    .slice(0, 80);
  const px = Math.max(28, Math.min(120, Number(size) || 44));
  // Size via stylesheet class (CSP forbids style="" without unsafe-inline).
  const sizeClass = `brand-mark--${px}`;
  const cls = ["brand-mark", sizeClass, extra].filter(Boolean).join(" ");
  return `<span class="${cls}">
    <img class="brand-mark-icon" src="${APP_ICON_SRC}" width="${px}" height="${px}" alt="${alt}" decoding="async" />
  </span>`;
}
