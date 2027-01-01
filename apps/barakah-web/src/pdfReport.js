import { applyDeferredStyles, deferInlineStyles } from "./cspStyles.js";
import { APP_BRAND } from "./brand.js";
import { homeMetrics, showIn, yearMetrics } from "./calc.js";
import { MONEY } from "./countries.js";
import { homeName, homesOf, kindFor, knownRate, listFor, placesOf, rateFor, ratesSaid } from "./homes.js";
import { categoryMeta } from "./categories.js";
import { dashboardFigures } from "./figures.js";
import {
  categoryBreakdown,
  fixedBudgetStatus,
  homeColor,
  insightNarrative,
  MOST_CHANGE,
  moneyAllocation,
  topDrivers,
  wealthMix,
  yearOverYear,
} from "./insights.js";
import { coverStyles, renderCoverHtml } from "./pdfCover.js";

function esc(str = "") {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** Only allow hex / rgb(a) colors into inline style attributes (portfolio-style hardening). */
export function safeCssColor(value, fallback = "#6B7FA8") {
  const raw = String(value || "").trim();
  if (/^#[0-9a-fA-F]{3,8}$/.test(raw)) return raw;
  if (/^rgba?\(\s*[\d.\s%,]+\)$/.test(raw)) return raw;
  return fallback;
}

/** CSP for printable PDF HTML — no scripts, no plugins, no navigations. */
export function pdfDocumentCsp() {
  return [
    "default-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "script-src 'none'",
    "style-src 'unsafe-inline'",
    "img-src data:",
    "font-src data:",
  ].join("; ");
}

export function normalizePdfExportOpts(opts = {}) {
  const currency = MONEY.has(opts.currency) ? opts.currency : "USD";
  const theme = opts.theme === "dark" ? "dark" : "light";
  const density = ["ultra", "compact", "executive", "relaxed", "editorial"].includes(opts.density)
    ? opts.density
    : "executive";
  const accent = PDF_ACCENTS[opts.accent] ? opts.accent : "teal";
  const scope = ["latest", "all", "range", "compare"].includes(opts.scope) ? opts.scope : "latest";
  return {
    ...opts,
    currency,
    theme,
    density,
    accent,
    scope,
    sections: normalizePdfSections(opts.sections),
  };
}

/** An exchange rate as it is printed: four decimals at most, as in the CSV and Excel files. */
const rateWords = (rate) => String(Number((Number(rate) || 0).toFixed(4)));

function badge(v) {
  if (v == null || !Number.isFinite(v)) return "";
  if (Math.abs(v) < 0.5) return `<span class="badge">no change</span>`;
  return `<span class="badge ${v >= 0 ? "up" : "down"}">${v >= 0 ? "▲" : "▼"} ${Math.abs(v).toFixed(0)}%</span>`;
}

/** Resolve which years to include in a PDF export. */
export function resolvePdfYears(state, opts = {}) {
  const all = Object.keys(state.years || {}).sort();
  if (!all.length) return [];
  const scope = opts.scope || "latest";
  if (scope === "all") return all;
  if (scope === "range") {
    const from = String(opts.fromYear || all[0]);
    const to = String(opts.toYear || all[all.length - 1]);
    const lo = from <= to ? from : to;
    const hi = from <= to ? to : from;
    return all.filter((y) => y >= lo && y <= hi);
  }
  if (scope === "compare") {
    const a = String(opts.yearA || all[Math.max(0, all.length - 2)]);
    const b = String(opts.yearB || all[all.length - 1]);
    return [a, b].filter((y, i, arr) => state.years[y] && arr.indexOf(y) === i);
  }
  const latest = String(opts.yearId || state.activeYear || all[all.length - 1]);
  return state.years[latest] ? [latest] : [all[all.length - 1]];
}

/**
 * Years for YoY / trajectory charts on a focus-year page: past through focus only.
 * @param {object} state
 * @param {string} yearId
 * @returns {string[]}
 */
export function yearsThroughFocus(state, yearId) {
  const focus = String(yearId || "");
  return Object.keys(state.years || {})
    .sort()
    .filter((y) => y <= focus);
}

function scopeTitle(years, opts) {
  const scope = opts.scope || "latest";
  if (scope === "all") return "All years report";
  if (scope === "range") return `Report ${years[0]}–${years[years.length - 1]}`;
  if (scope === "compare") return `Compare ${years[0]} vs ${years[1] || years[0]}`;
  return `${years[0]} Annual Report`;
}

function polar(cx, cy, r, angleDeg) {
  const a = ((angleDeg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
}

/** Donut / pie chart matching dashboard spend & allocation charts. */
function svgDonut(segments, { size = 140, hole = 0.55 } = {}) {
  const total = segments.reduce((s, x) => s + Math.max(0, Number(x.v) || 0), 0) || 1;
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.42;
  const ri = r * hole;
  let angle = 0;
  const paths = segments
    .filter((s) => (Number(s.v) || 0) > 0)
    .map((s) => {
      const sweep = (Math.max(0, Number(s.v) || 0) / total) * 360;
      const start = angle;
      const end = angle + Math.max(sweep, 0.01);
      angle = end;
      const large = sweep > 180 ? 1 : 0;
      const [x1, y1] = polar(cx, cy, r, start);
      const [x2, y2] = polar(cx, cy, r, end);
      const [x3, y3] = polar(cx, cy, ri, end);
      const [x4, y4] = polar(cx, cy, ri, start);
      return `<path d="M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} L ${x3} ${y3} A ${ri} ${ri} 0 ${large} 0 ${x4} ${y4} Z" fill="${s.c}"/>`;
    })
    .join("");
  return `<svg class="donut" viewBox="0 0 ${size} ${size}" aria-hidden="true">${paths}</svg>`;
}

/** Horizontal category bars (India by category). */
function svgHBars(items, { width = 320, rowH = 22, theme = "light" } = {}) {
  const max = Math.max(1, ...items.map((i) => Math.abs(Number(i.v) || 0)));
  const h = Math.max(rowH * items.length + 8, 40);
  const labelFill = theme === "dark" ? "#9aafb4" : "#5d7078";
  const valueFill = theme === "dark" ? "#e8f0ee" : "#0d3f42";
  // The longest bar stops before the widest amount, so no amount is cut off.
  const room = Math.max(40, ...items.map((i) => String(i.amt || "").length * 5.2)) + 14;
  const bars = items
    .map((item, i) => {
      const y = 8 + i * rowH;
      const w = Math.max(4, ((Math.abs(Number(item.v) || 0) / max) * (width - 110 - room)));
      return `
        <text x="0" y="${y + 12}" font-size="9" fill="${labelFill}">${esc(String(item.label).slice(0, 18))}</text>
        <rect x="110" y="${y}" width="${w}" height="12" rx="4" fill="${item.c || "#2a9d8f"}"/>
        <text x="${118 + w}" y="${y + 11}" font-size="8.5" fill="${valueFill}">${esc(item.amt || "")}</text>`;
    })
    .join("");
  return `<svg class="hbar-chart" viewBox="0 0 ${width} ${h}" aria-hidden="true">${bars}</svg>`;
}

function svgGroupedBars(years, series, theme = "light") {
  const n = years.length || 1;
  const groupW = 100 / n;
  const barW = groupW / (series.length + 1.2);
  const labelFill = theme === "dark" ? "#9aafb4" : "#5d7078";
  const max = Math.max(
    1,
    ...series.flatMap((s) => s.values.map((v) => Math.abs(Number(v) || 0)))
  );
  const bars = years
    .map((_, yi) => {
      const gx = yi * groupW + 2;
      return series
        .map((s, si) => {
          const v = Number(s.values[yi]) || 0;
          const h = Math.max(1.5, (Math.abs(v) / max) * 68);
          const x = gx + barW * (si + 0.35);
          const y = 80 - h;
          return `<rect x="${x}" y="${y}" width="${barW * 0.8}" height="${h}" fill="${s.color}" rx="1.2"/>`;
        })
        .join("");
    })
    .join("");
  const labels = years
    .map((year, yi) => {
      const x = yi * groupW + groupW / 2;
      return `<text x="${x}" y="94" text-anchor="middle" font-size="4" fill="${labelFill}">${esc(year)}</text>`;
    })
    .join("");
  const legend = series
    .map(
      (s, i) =>
        `<rect x="${2 + i * 16.5}" y="2" width="3" height="3" fill="${s.color}" rx="0.5"/><text x="${6.2 + i * 16.5}" y="4.8" font-size="3.1" fill="${labelFill}">${esc(s.label)}</text>`
    )
    .join("");
  return `<svg class="yoy-chart" viewBox="0 0 100 98" aria-hidden="true">${legend}${bars}${labels}</svg>`;
}

function svgLineChart(years, series, theme = "light") {
  const n = Math.max(years.length, 1);
  const max = Math.max(
    1,
    ...series.flatMap((s) => s.values.map((v) => Math.abs(Number(v) || 0)))
  );
  const labelFill = theme === "dark" ? "#9aafb4" : "#5d7078";
  const plotL = 6;
  const plotR = 96;
  const plotT = 12;
  const plotB = 82;
  const xAt = (i) => plotL + (n === 1 ? (plotR - plotL) / 2 : (i / (n - 1)) * (plotR - plotL));
  const yAt = (v) => plotB - (Math.abs(Number(v) || 0) / max) * (plotB - plotT);
  const lines = series
    .map((s) => {
      const pts = s.values.map((v, i) => `${xAt(i)},${yAt(v)}`).join(" ");
      const dots = s.values
        .map((v, i) => `<circle cx="${xAt(i)}" cy="${yAt(v)}" r="1.4" fill="${s.color}"/>`)
        .join("");
      return `<polyline fill="none" stroke="${s.color}" stroke-width="1.6" points="${pts}"/>${dots}`;
    })
    .join("");
  const labels = years
    .map((y, i) => `<text x="${xAt(i)}" y="92" text-anchor="middle" font-size="4" fill="${labelFill}">${esc(y)}</text>`)
    .join("");
  const legend = series
    .map(
      (s, i) =>
        `<rect x="${4 + i * 28}" y="2" width="3" height="3" fill="${s.color}" rx="0.5"/><text x="${8.5 + i * 28}" y="4.8" font-size="3.2" fill="${labelFill}">${esc(s.label)}</text>`
    )
    .join("");
  return `<svg class="yoy-chart" viewBox="0 0 100 98" aria-hidden="true">${legend}${lines}${labels}</svg>`;
}

export const PDF_ACCENTS = {
  teal: { brand: "#0d3f42", accent: "#2a9d8f", warm: "#b8893d" },
  coral: { brand: "#7a2e22", accent: "#c45c48", warm: "#d4a04a" },
  gold: { brand: "#5c4518", accent: "#b8893d", warm: "#2a9d8f" },
  slate: { brand: "#1e3a40", accent: "#3d7a9a", warm: "#b8893d" },
};

export const PDF_SECTION_KEYS = [
  ["cover", "Cover"],
  ["snapshot", "Dashboard snapshot"],
  ["rates", "Rates and giving"],
  ["countries", "Each country"],
  ["charts", "Charts & comparisons"],
  ["ledger", "Every transaction"],
  ["comparison", "Selected-years page"],
];

export const PDF_DENSITY_OPTIONS = [
  ["ultra", "Ultra-dense", "Tight 1–2 page feel"],
  ["compact", "Compact", "Tighter margins"],
  ["executive", "Executive", "Balanced (default)"],
  ["relaxed", "Relaxed", "Generous spacing"],
  ["editorial", "Editorial", "Wide showcase"],
];

export const PDF_PRESETS = {
  summary: {
    label: "Summary",
    hint: "Cover + snapshot",
    sections: { cover: true, snapshot: true, rates: true, countries: false, charts: false, ledger: false, comparison: false },
    density: "compact",
  },
  executive: {
    label: "Executive",
    hint: "Snapshot + charts",
    sections: { cover: true, snapshot: true, rates: true, countries: true, charts: true, ledger: false, comparison: true },
    density: "executive",
  },
  full: {
    label: "Full report",
    hint: "Everything",
    sections: { cover: true, snapshot: true, rates: true, countries: true, charts: true, ledger: true, comparison: true },
    density: "executive",
  },
  ledger: {
    label: "Transactions only",
    hint: "Every transaction",
    sections: { cover: true, snapshot: false, rates: false, countries: false, charts: false, ledger: true, comparison: false },
    density: "compact",
  },
  rates: true, countries: true, charts: {
    label: "Charts focus",
    hint: "Visuals + compare",
    sections: { cover: true, snapshot: false, charts: true, ledger: false, comparison: true },
    density: "relaxed",
  },
};

export function normalizePdfSections(sections) {
  const out = {
    cover: true,
    snapshot: true,
    rates: true,
    countries: true,
    charts: true,
    ledger: true,
    comparison: true,
  };
  if (!sections || typeof sections !== "object") return out;
  for (const key of Object.keys(out)) {
    if (key in sections) out[key] = Boolean(sections[key]);
  }
  if (!Object.values(out).some(Boolean)) out.cover = true;
  return out;
}

function densityCss(density = "executive") {
  const d = String(density || "executive");
  if (d === "ultra") {
    return `
    body[data-pdf-density="ultra"] .page{padding:4px 2px 0}
    body[data-pdf-density="ultra"] .page-hero{margin-bottom:6px;padding-bottom:4px}
    body[data-pdf-density="ultra"] .page-hero h2{font-size:15px}
    body[data-pdf-density="ultra"] .stat{padding:7px 9px}
    body[data-pdf-density="ultra"] .stat .v{font-size:12px}
    body[data-pdf-density="ultra"] .block{margin-top:6px}
    body[data-pdf-density="ultra"] h2{margin:8px 0 4px;font-size:12px}
    body[data-pdf-density="ultra"] th,td{padding:4px 6px}
    body[data-pdf-density="ultra"] .cover{padding:10px 12px 8px}
    body[data-pdf-density="ultra"] .glance{gap:5px;margin:6px 0 2px}
    body[data-pdf-density="ultra"] .chart-card{padding:7px 9px;margin-top:5px}`;
  }
  if (d === "compact") {
    return `
    body[data-pdf-density="compact"] .page{padding:6px 3px 0}
    body[data-pdf-density="compact"] .page-hero h2{font-size:16px}
    body[data-pdf-density="compact"] .stat{padding:8px 10px}
    body[data-pdf-density="compact"] h2{margin:10px 0 6px;font-size:13px}
    body[data-pdf-density="compact"] th,td{padding:5px 7px}
    body[data-pdf-density="compact"] .cover{padding:12px 14px 10px}`;
  }
  if (d === "relaxed") {
    return `
    body[data-pdf-density="relaxed"] .page{padding:14px 8px 0}
    body[data-pdf-density="relaxed"] .page-hero{margin-bottom:16px}
    body[data-pdf-density="relaxed"] .page-hero h2{font-size:20px}
    body[data-pdf-density="relaxed"] .stat{padding:14px 16px}
    body[data-pdf-density="relaxed"] .stat .v{font-size:16px}
    body[data-pdf-density="relaxed"] h2{margin:18px 0 10px;font-size:15px}
    body[data-pdf-density="relaxed"] th,td{padding:9px 10px}
    body[data-pdf-density="relaxed"] .cover{padding:22px 24px 16px}`;
  }
  if (d === "editorial") {
    return `
    body[data-pdf-density="editorial"] .page{padding:18px 12px 0}
    body[data-pdf-density="editorial"] .page-hero h2{font-size:22px}
    body[data-pdf-density="editorial"] .stat{padding:16px 18px}
    body[data-pdf-density="editorial"] .stat .v{font-size:17px}
    body[data-pdf-density="editorial"] h2{margin:22px 0 12px;font-size:16px}
    body[data-pdf-density="editorial"] th,td{padding:10px 12px;line-height:1.55}
    body[data-pdf-density="editorial"] .cover{padding:28px 30px 20px}
    body[data-pdf-density="editorial"] .muted{font-size:12px;line-height:1.55}`;
  }
  return "";
}

/** @param {"light"|"dark"} [theme] */
function pdfStyles(theme = "light", { density = "executive", accent = "teal" } = {}) {
  const dark = theme === "dark";
  const pal = PDF_ACCENTS[accent] || PDF_ACCENTS.teal;
  const ink = dark ? "#e8f0ee" : "#12222a";
  const brand = dark ? "#e8f0ee" : pal.brand;
  const accentColor = pal.accent;
  const warm = pal.warm;
  const muted = dark ? "#9aafb4" : "#5d7078";
  const soft = dark ? "#7a9096" : "#8a9aa1";
  const line = dark ? "#2a4a4e" : "#e2e8e6";
  const lineSoft = dark ? "#1e383c" : "#eef2f1";
  const card = dark ? "#0f2c30" : "#fff";
  const cardAlt = dark ? "#0c2428" : "#f8fbfa";
  const thBg = dark ? "#0a1f22" : "#f3f7f6";
  const bodyBg = dark ? "#071618" : "#fff";
  const screenBg = dark ? "#041012" : "#e8eeec";
  return `
  @page { size: A4; margin: 10mm; }
  *{box-sizing:border-box}
  html,body{-webkit-print-color-adjust:exact;print-color-adjust:exact}
  body{font-family:Georgia,"Times New Roman",serif;color:${ink};margin:0;line-height:1.45;background:${bodyBg};--pdf-accent:${accentColor};--pdf-warm:${warm};--pdf-brand:${brand}}
  ${coverStyles(theme, pal)}
  .page{padding:8px 4px 0;page-break-before:always;break-before:page;min-height:0}
  .page-hero{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid ${dark ? accentColor : pal.brand}}
  .page-hero h2{margin:0;border:0;padding:0;font-size:18px;color:${brand}}
  .muted{font-size:11px;color:${muted};margin:0}
  h2{font-size:14px;margin:14px 0 8px;padding:0 0 4px 10px;border-left:3px solid ${warm};color:${brand};break-after:avoid}
  ${densityCss(density)}
  .grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  .grid.three{grid-template-columns:1fr 1fr 1fr}
  .stat{border:1px solid ${line};border-radius:12px;padding:10px 12px;background:linear-gradient(180deg,${card},${cardAlt});break-inside:avoid}
  .stat .l{font-size:9px;text-transform:uppercase;letter-spacing:.06em;color:${muted}}
  .stat .v{font-size:14px;margin-top:3px;color:${brand};font-weight:600;overflow-wrap:anywhere}
  .badge{font-size:9px;margin-left:5px;padding:2px 5px;border-radius:999px;font-weight:600}
  .badge.up{background:${dark ? "#143528" : "#e5f4ec"};color:${dark ? "#7dcea0" : "#1f6b4f"}}
  .badge.down{background:${dark ? "#3a1f1a" : "#f8e8e4"};color:${dark ? "#f0a090" : "#b54a38"}}
  .glance{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 4px}
  .glance.five .glance-item{flex-basis:17%}
  .grid>.chart-card:last-child:nth-child(odd){grid-column:1/-1}
  .row-note{display:block;font-size:9px;color:${soft}}
  .dial{display:flex;align-items:center;gap:10px}.dial svg{width:44px;height:44px;flex:none}
  .block>h3{margin:0 0 4px;font-size:13px;color:${brand}}
  .glance-item{flex:1 1 22%;min-width:0;border:1px solid ${line};border-radius:10px;padding:8px 10px;background:${cardAlt};break-inside:avoid}
  .glance-item .l{font-size:9px;text-transform:uppercase;letter-spacing:.05em;color:${muted}}
  .glance-item .v{font-size:13px;font-weight:600;color:${brand};margin-top:2px}
  .glance-item .s{font-size:9px;color:${soft};margin-top:2px}
  table{width:100%;border-collapse:collapse;font-size:11px;border:1px solid ${line};border-radius:10px;margin-top:6px;break-inside:auto;page-break-inside:auto}
  thead{display:table-header-group}
  tbody{display:table-row-group}
  tr{break-inside:avoid;page-break-inside:avoid}
  th,td{padding:7px 8px;border-bottom:1px solid ${lineSoft};text-align:left;vertical-align:top}
  tr:last-child td{border-bottom:0}
  th{font-size:9px;text-transform:uppercase;letter-spacing:.04em;color:${muted};background:${thBg}}
  td.n,th.n{text-align:right;font-variant-numeric:tabular-nums}
  .swatch{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px}
  .chart-card{border:1px solid ${line};border-radius:12px;padding:10px 12px;background:${card};break-inside:avoid;margin-top:8px}
  .chart-card h3{margin:0 0 4px;font-size:12px;color:${brand}}
  .chart-card .muted{margin-bottom:6px}
  .donut{width:120px;height:120px;display:block;margin:4px auto;max-width:100%}
  .hbar-chart{width:100%;max-width:380px;height:auto;display:block;margin-top:4px}
  .yoy-chart{width:100%;max-width:100%;height:200px;display:block;margin:4px 0;background:${cardAlt};border:1px solid ${lineSoft};border-radius:10px}
  .table-scroll{display:block;width:100%;max-width:100%;overflow-x:visible}
  .chart-row{display:grid;grid-template-columns:140px 1fr;gap:10px;align-items:center}
  .legend-row{display:flex;flex-wrap:wrap;gap:8px;font-size:10px;color:${muted};margin-top:4px}
  /* Keep small cards together; let long ledger tables flow across pages so we don't leave blank sheets. */
  .block{break-inside:auto;page-break-inside:auto}
  .block.keep{break-inside:avoid;page-break-inside:avoid}
  .ledger-block h2{break-after:avoid;page-break-after:avoid}
  @media screen{
    body{background:${screenBg};padding:18px 12px 36px}
    /* Preview sheets match printed A4 (including @page margins as inner padding). */
    .cover,.page{
      width:210mm;max-width:100%;
      min-height:297mm;margin:0 auto 18px;
      box-shadow:0 14px 40px rgba(20,36,40,${dark ? ".45" : ".12"});
    }
    .cover{
      height:297mm;max-height:297mm;padding:10mm;
      border-radius:6px;overflow:hidden;
    }
    .page{
      background:${card};padding:10mm;border-radius:6px;
      border:1px solid ${line};
    }
  }
  /* Narrow iframe / phone preview — stack grids; scroll wide tables inside the page. */
  @media screen and (max-width:720px){
    body{padding:10px 6px 24px}
    .cover,.page{width:100%;min-height:0;margin:0 auto 12px;overflow-x:hidden}
    .cover{height:auto;max-height:none;padding:12px}
    .page{padding:12px}
    .grid,.grid.three{grid-template-columns:1fr;gap:8px}
    .glance-item,.glance.five .glance-item{flex-basis:45%}
    .chart-row{grid-template-columns:1fr;justify-items:center}
    .donut{width:100px;height:100px}
    .legend-row{justify-content:center}
    .page-hero{flex-direction:column;align-items:flex-start}
    .yoy-chart{height:160px;max-width:100%}
    .table-scroll{
      overflow-x:auto;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain;
      max-width:100%;border:1px solid ${line};border-radius:10px;background:${cardAlt};
    }
    .table-scroll > table{width:max-content;min-width:100%;margin-top:0;border:0}
    .table-scroll th,.table-scroll td{white-space:nowrap}
  }
  @media screen and (max-width:420px){
    .stat .v{font-size:13px}
    .glance-item,.glance.five .glance-item{flex-basis:100%}
  }
  @media print{
    body{background:${bodyBg}}
    .page{box-shadow:none;border:0;border-radius:0}
    .table-scroll{overflow:visible;border:0;background:transparent}
    .table-scroll > table{width:100%;min-width:0}
    .table-scroll th,.table-scroll td{white-space:normal}
  }`;
}

/** Wrap every table so phone previews can scroll sideways without clipping the page. */
function withScrollableTables(html) {
  return String(html || "")
    .replaceAll("<table>", '<div class="table-scroll"><table>')
    .replaceAll("</table>", "</table></div>");
}

function yearDashboardHtml(state, yearId, currency, theme = "light", sections = null) {
  const year = state.years[yearId];
  if (!year) return "";
  const sec = normalizePdfSections(sections);
  const m = yearMetrics(year);
  const yoy = yearOverYear(state, yearId);
  const { usa, india, more: others } = placesOf(state);
  const rates = ratesSaid(state, year);
  // One country's categories are drawn: India's, or without India those of the country with the most spent.
  const lead = india ? "IN" : [...(usa ? ["US"] : []), ...others].reduce((most, x) => (homeMetrics(m, x).expenseUsd > homeMetrics(m, most).expenseUsd ? x : most));
  const cats = categoryBreakdown(year, lead, state.customCategories);
  const drivers = topDrivers(year, 12);
  // A category the household added has its own name and colour; without this it reads "Other".
  const named = (country, id) => categoryMeta(kindFor(country, "expense"), id, "other", state.customCategories);
  const alloc = moneyAllocation(year);
  const wealth = wealthMix(year);
  const fixed = fixedBudgetStatus(state, yearId);
  const show = showIn(currency, year);
  const fromUsd = show.usd;
  const fromInr = (n) => show.from("IN", n);
  const unit = currency;
  const toDashUsd = show.value;
  const more = others.map((x) => ({ ...homeMetrics(m, x), rate: knownRate(year, x), name: homeName(x), color: homeColor(state, x) }));
  const places = homesOf(state).map((x) => esc(homeName(x)));
  const given = (id) => [
    ...(india ? [`India ${fromInr(m[`${id}Inr`])}`] : []),
    ...(usa ? [`USA ${fromUsd(m[`${id}Usa`])}`] : []),
    ...more.map((x) => `${esc(x.name)} ${show.from(x.country, x.giving[id])}`),
  ].join(" · ");
  const insight = insightNarrative(state, yearId);

  // Charts & year-comparison tables must not peek past the page's focus year
  // (e.g. a 2025 One-year PDF should not plot 2026/2027).
  const chartYears = yearsThroughFocus(state, yearId);
  const metrics = chartYears.map((y) => ({ y, ...yearMetrics(state.years[y]) }));
  const yoySeries = [
    {
      label: "Expenses",
      color: "#c45c48",
      values: metrics.map((x) =>
        toDashUsd(x.spendPool)
      ),
    },
    { label: "Savings", color: "#2a8f6a", values: metrics.map((x) => toDashUsd(x.savings)) },
  ];
  const trendSeries = [
    { label: "Savings", color: "#2a8f6a", values: metrics.map((x) => toDashUsd(x.savings)) },
    { label: "Investments", color: "#1a6b6e", values: metrics.map((x) => toDashUsd(x.investPool)) },
    { label: "Net savings", color: "#3d7a9a", values: metrics.map((x) => toDashUsd(x.net)) },
  ];

  const spendSegs = [
    ...(usa ? [{ v: m.usa, c: "#c45c48", label: "USA" }] : []),
    ...(india ? [{ v: m.indiaUsd, c: "#d4a04a", label: "India" }] : []),
    ...more.map((x) => ({ v: x.expenseUsd, c: x.color, label: x.name })),
  ];
  const givingSegs = [
    { v: m.zakatUsd, c: "#6b4f8a", label: "Zakat" },
    { v: m.sadaqahUsd, c: "#8a6a4a", label: "Sadaqah" },
    { v: m.mosqueUsd, c: "#8a6ab0", label: "Mosque" },
    { v: m.fitrahUsd, c: "#9b7ac4", label: "Fitrah" },
    { v: m.donationsUsd, c: "#a88bcf", label: "Donations" },
  ];
  const allocSegs = alloc.map((a) => ({ v: a.amount, c: a.color, label: a.label }));
  const wealthSegs = wealth.map((a) => ({ v: a.amount, c: a.color, label: a.label }));
  const catBars = cats.map((c) => ({
    label: c.meta.label,
    v: lead === "IN" && currency === "INR" ? c.amount : show.value(c.amount / rateFor(year, lead)),
    c: c.meta.color,
    amt: `${show.from(lead, c.amount)} · ${c.share}`,
  }));

  const itemsRows = (year.items || [])
    .slice()
    .sort((a, b) => (Number(b.amount) || 0) - (Number(a.amount) || 0))
    .map((item) => {
      const cat = named("IN", item.category);
      return `<tr><td>${esc(item.label || "—")}</td><td>${esc(cat.label)}</td><td class="n">${fromInr(item.amount)}</td></tr>`;
    })
    .join("");

  const incomeRows = (year.income || [])
    .map((item) => `<tr><td>${esc(item.label || "—")}</td><td class="n">${fromInr(item.amount)}</td></tr>`)
    .join("");

  const indiaFixedRows = (year.indiaFixed || [])
    .map((item) => {
      const monthly = Number(item.amount) || 0;
      return `<tr><td>${esc(item.label || "—")}</td><td class="n">${fromInr(monthly)}</td><td class="n">${fromInr(monthly * 12)}</td></tr>`;
    })
    .join("");

  // The USA's fixed costs are kept by the year, every other country's by the month.
  const usaFixedRows = (year.usaFixed || [])
    .map((item) => {
      const yearly = Number(item.amount) || 0;
      return `<tr><td>${esc(item.label || "—")}</td><td class="n">${fromUsd(yearly / 12)}</td><td class="n">${fromUsd(yearly)}</td></tr>`;
    })
    .join("");

  const usaItemsRows = (year.usaItems || [])
    .slice()
    .sort((a, b) => (Number(b.amount) || 0) - (Number(a.amount) || 0))
    .map((item) => `<tr><td>${esc(item.label || "—")}</td><td>${esc(named("US", item.category).label)}</td><td class="n">${fromUsd(item.amount)}</td></tr>`)
    .join("");

  const usaIncomeRows = (year.usaIncome || [])
    .map((item) => `<tr><td>${esc(item.label || "—")}</td><td class="n">${fromUsd(item.amount)}</td></tr>`)
    .join("");

  const investRows = (list, money) => (list || [])
    .map((item) => `<tr><td>${esc(item.label || "—")}</td><td class="n">${money(item.amount)}</td></tr>`)
    .join("");
  const investBlock = (name, list, money) => `
    <div class="block ledger-block">
      <h2>${name} investments (${(list || []).length})</h2>
      <table>
        <thead><tr><th>Item</th><th class="n">Amount</th></tr></thead>
        <tbody>${investRows(list, money) || `<tr><td colspan="2">No investments</td></tr>`}</tbody>
      </table>
    </div>`;

  const catTableRows = cats.length
    ? cats
        .map(
          (c) =>
            `<tr><td><span class="swatch" style="background:${safeCssColor(named("IN", c.id).color)}"></span>${esc(named("IN", c.id).label)}</td><td class="n">${fromInr(c.amount)}</td><td class="n">${c.share}</td></tr>`
        )
        .join("")
    : `<tr><td colspan="3">No India expenses yet</td></tr>`;

  const snapshotPage = `
  <section class="page" data-pdf-block="snapshot">
    <div class="page-hero">
      <div>
        <h2>${esc(year.label)} · Household dashboard</h2>
        <p class="muted">Amounts in ${unit}${rates.length ? ` · Exchange rate ${rates.join(", ")}` : ""}</p>
      </div>
      <p class="muted" style="max-width:34ch">${esc(insight)}</p>
    </div>

    <div class="grid three block">
      <div class="stat"><div class="l">Total income</div><div class="v">${fromUsd(m.incomePool)} ${badge(yoy?.incomePct)}</div></div>
      <div class="stat"><div class="l">Total expenses</div><div class="v">${fromUsd(m.spendPool)} ${badge(yoy?.spentPct)}</div></div>
      <div class="stat"><div class="l">Total savings</div><div class="v">${fromUsd(m.savings)} ${badge(yoy?.savingsPct)}</div></div>
      <div class="stat"><div class="l">Total investments</div><div class="v">${fromUsd(m.investPool)} ${badge(yoy?.investPct)}</div></div>
      <div class="stat"><div class="l">Total zakat</div><div class="v">${fromUsd(m.zakatUsd)} ${badge(yoy?.zakatPct)}</div></div>
      <div class="stat"><div class="l">Net cash</div><div class="v">${fromUsd(m.net)} ${badge(yoy?.netPct)}</div></div>
    </div>

    <div class="glance block">
      ${usa ? `<div class="glance-item"><div class="l">USA expenses</div><div class="v">${fromUsd(m.usa)}</div><div class="s">USA books</div></div>
      ` : ""}${india ? `<div class="glance-item"><div class="l">India expenses</div><div class="v">${fromUsd(m.indiaUsd)}</div><div class="s">India books</div></div>
      ` : ""}${more.map((x) => `<div class="glance-item"><div class="l">${esc(x.name)} expenses</div><div class="v">${fromUsd(x.expenseUsd)}</div>${x.rate ? `<div class="s">At ${rateWords(x.rate)} to $1</div>` : ""}</div>`).join("")}
      <div class="glance-item"><div class="l">Zakat</div><div class="v">${fromUsd(m.zakatUsd)}</div><div class="s">${given("zakat")}</div></div>
      <div class="glance-item"><div class="l">Sadaqah</div><div class="v">${fromUsd(m.sadaqahUsd)}</div><div class="s">${given("sadaqah")}</div></div>
      <div class="glance-item"><div class="l">Mosque</div><div class="v">${fromUsd(m.mosqueUsd)}</div><div class="s">${given("mosque")}</div></div>
      <div class="glance-item"><div class="l">Fitrah</div><div class="v">${fromUsd(m.fitrahUsd)}</div><div class="s">${given("fitrah")}</div></div>
      <div class="glance-item"><div class="l">Donations</div><div class="v">${fromUsd(m.donationsUsd)}</div><div class="s">${given("donations")}</div></div>
      <div class="glance-item"><div class="l">Giving total</div><div class="v">${fromUsd(m.givingUsd)}</div><div class="s">Zakat + Sadaqah + Mosque + Fitrah + Donations</div></div>
    </div>

    <div class="grid block">
      <div class="chart-card">
        <h3>Spend mix · ${unit}</h3>
        <p class="muted">${places.join(" · ")}</p>
        <div class="chart-row">
          ${svgDonut(spendSegs)}
          <div class="legend-row" style="flex-direction:column;gap:6px">
            ${usa ? `<span><span class="swatch" style="background:#c45c48"></span>USA ${fromUsd(m.usa)}</span>
            ` : ""}${india ? `<span><span class="swatch" style="background:#d4a04a"></span>India ${fromUsd(m.indiaUsd)}</span>
            ` : ""}${more.map((x) => `<span><span class="swatch" style="background:${x.color}"></span>${esc(x.name)} ${fromUsd(x.expenseUsd)}</span>`).join("")}
          </div>
        </div>
      </div>
      <div class="chart-card">
        <h3>Giving · ${unit}</h3>
        <p class="muted">Zakat · Sadaqah · Mosque · Fitrah · Donations</p>
        <div class="chart-row">
          ${m.givingUsd > 0 ? svgDonut(givingSegs) : `<p class="muted">No giving lines yet.</p>`}
          <div class="legend-row" style="flex-direction:column;gap:6px">
            <span><span class="swatch" style="background:#6b4f8a"></span>Zakat ${fromUsd(m.zakatUsd)}</span>
            <span><span class="swatch" style="background:#8a6a4a"></span>Sadaqah ${fromUsd(m.sadaqahUsd)}</span>
            <span><span class="swatch" style="background:#8a6ab0"></span>Mosque ${fromUsd(m.mosqueUsd)}</span>
            <span><span class="swatch" style="background:#9b7ac4"></span>Fitrah ${fromUsd(m.fitrahUsd)}</span>
            <span><span class="swatch" style="background:#a88bcf"></span>Donations ${fromUsd(m.donationsUsd)}</span>
          </div>
        </div>
      </div>
      <div class="chart-card">
        <h3>Where money goes · ${unit}</h3>
        <p class="muted">Expenses · savings · investments</p>
        <div class="chart-row">
          ${svgDonut(allocSegs)}
          <div class="legend-row" style="flex-direction:column;gap:6px">
            ${alloc.map((a) => `<span><span class="swatch" style="background:${safeCssColor(a.color)}"></span>${esc(a.label)} ${fromUsd(a.amount)}</span>`).join("") || "<span>No data</span>"}
          </div>
        </div>
      </div>
    </div>

    <div class="grid block">
      <div class="chart-card">
        <h3>${esc(homeName(lead))} by category · ${unit}</h3>
        <p class="muted">Largest buckets this year</p>
        ${catBars.length ? svgHBars(catBars, { theme }) : `<p class="muted">No categorised ${esc(homeName(lead))} expenses yet.</p>`}
      </div>
      <div class="chart-card">
        <h3>Wealth mix · ${unit}</h3>
        <p class="muted">Savings &amp; investment stack</p>
        <div class="chart-row">
          ${svgDonut(wealthSegs, { hole: 0.5 })}
          <div class="legend-row" style="flex-direction:column;gap:6px">
            ${wealth.map((a) => `<span><span class="swatch" style="background:${safeCssColor(a.color)}"></span>${esc(a.label)} ${fromUsd(a.amount)}</span>`).join("") || "<span>No data</span>"}
          </div>
        </div>
      </div>
    </div>
  </section>`;

  // The Dashboard's own cards, from the same figures as its page, so the two can never differ.
  const dash = dashboardFigures(state, yearId, currency);
  const RATE_COLORS = { "savings-rate": "#2a8f6a", "expense-rate": "#c45c48", "invest-rate": "#7b5cc4", "giving-rate": "#b8893d" };
  const plainChange = (x) => (x.change == null ? "" : `<div class="s">${Math.abs(x.change) < 0.5 ? "no change" : `${x.change > 0 ? "up" : "down"} ${Math.abs(x.change).toFixed(0)}%`}</div>`);
  const dial = (x) => {
    const part = Math.max(0, Math.min(100, parseFloat(x.value) || 0));
    return `<div class="glance-item dial"><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15.9" fill="none" stroke="${theme === "dark" ? "#24474b" : "#e3ecea"}" stroke-width="3.6"/>${part > 0 ? `<circle cx="18" cy="18" r="15.9" fill="none" stroke="${RATE_COLORS[x.id]}" stroke-width="3.6" stroke-dasharray="${part} 100" transform="rotate(-90 18 18)"/>` : ""}</svg><div><div class="l">${esc(x.label)}</div><div class="v">${esc(x.value)}</div>${plainChange(x)}</div></div>`;
  };
  const ratesBlocks = `
    <div class="block"><h3>Out of everything earned</h3><div class="glance">${dash.rates.map(dial).join("")}</div></div>
    <div class="block"><h3>Giving · ${unit}</h3><div class="glance five">${dash.giving.map((x) => `<div class="glance-item"><div class="l">${esc(x.label)}</div><div class="v">${esc(x.value)}</div>${plainChange(x)}</div>`).join("")}</div></div>`;
  const spentHomes = dash.homes.filter((x) => x.categories.length);
  const countryBlocks = `
    <div class="grid block">${spentHomes.map((x) => `
      <div class="chart-card">
        <h3>Most spent in ${esc(x.inName)} · ${unit}</h3>
        ${svgHBars(x.categories.map((c) => ({ label: c.label, v: c.amount, c: safeCssColor(c.color), amt: c.value })), { theme })}
      </div>`).join("")}</div>
    <div class="grid block">${spentHomes.filter((x) => dash.biggestBy[x.id]?.length).map((x) => `
      <div class="chart-card">
        <h3>Biggest in ${esc(x.inName)}, by category</h3>
        <table><tbody>${dash.biggestBy[x.id].map((c) => `<tr><td><span class="swatch" style="background:${safeCssColor(c.color)}"></span>${esc(c.name)}${c.lines[0].name === "Added in Family" ? "" : `<span class="row-note">${esc(c.lines[0].name)}</span>`}</td><td class="n">${esc(c.lines[0].value)}</td></tr>`).join("")}</tbody></table>
      </div>`).join("")}</div>`;
  const homesPage = `
  <section class="page" data-pdf-block="dashboard">
    <div class="page-hero">
      <div>
        <h2>${esc(year.label)} · ${sec.rates ? "Rates and giving" : "Each country"}</h2>
        <p class="muted">${esc(dash.previousYear ? `Changes are since ${dash.previousYear}` : "Shares are of everything earned")} · ${unit}</p>
      </div>
    </div>
    ${sec.rates ? ratesBlocks : ""}${sec.countries ? countryBlocks : ""}
  </section>`;

  const chartsPage = `
  <section class="page" data-pdf-block="charts">
    <div class="page-hero">
      <div>
        <h2>${esc(year.label)} · Charts &amp; comparisons</h2>
        <p class="muted">Year-over-year, trajectory, categories, and drivers · ${unit}</p>
      </div>
    </div>

    <div class="grid block">
      <div class="chart-card">
        <h3>Year-over-year · ${unit}</h3>
        <p class="muted">Total expenses (${places.join(" + ")}) &amp; savings</p>
        ${svgGroupedBars(chartYears, yoySeries, theme)}
      </div>
      <div class="chart-card">
        <h3>Savings trajectory · ${unit}</h3>
        <p class="muted">Savings · investments · net savings</p>
        ${svgLineChart(chartYears, trendSeries, theme)}
      </div>
    </div>

    ${india ? `<div class="block">
      <h2>Category mix (India)</h2>
      <table>
        <thead><tr><th>Category</th><th class="n">Amount</th><th class="n">Share</th></tr></thead>
        <tbody>${catTableRows}</tbody>
      </table>
    </div>

    <div class="block">
      <h2>Top India transactions</h2>
      <table>
        <thead><tr><th>#</th><th>Item</th><th>Category</th><th class="n">Amount</th><th class="n">%</th></tr></thead>
        <tbody>
          ${
            drivers.length
              ? drivers
                  .map(
                    (d, i) =>
                      `<tr><td>${i + 1}</td><td>${esc(d.label)}</td><td>${esc(named("IN", d.categoryId).label)}</td><td class="n">${fromInr(d.amount)}</td><td class="n">${d.share}</td></tr>`
                  )
                  .join("")
              : `<tr><td colspan="5">No items yet</td></tr>`
          }
        </tbody>
      </table>
    </div>

    ` : ""}${[...(year.usaItems?.length ? [{ country: "US", name: "USA" }] : []), ...more].map((x) => {
      const top = topDrivers(year, 12, x.country);
      return `<div class="block">
      <h2>Category mix (${esc(x.name)})</h2>
      <table>
        <thead><tr><th>Category</th><th class="n">Amount</th><th class="n">Share</th></tr></thead>
        <tbody>${categoryBreakdown(year, x.country, state.customCategories).map((c) => `<tr><td><span class="swatch" style="background:${safeCssColor(named(x.country, c.id).color)}"></span>${esc(named(x.country, c.id).label)}</td><td class="n">${show.from(x.country, c.amount)}</td><td class="n">${c.share}</td></tr>`).join("") || `<tr><td colspan="3">No ${esc(x.name)} expenses yet</td></tr>`}</tbody>
      </table>
    </div>
    <div class="block">
      <h2>Top ${esc(x.name)} transactions</h2>
      <table>
        <thead><tr><th>#</th><th>Item</th><th>Category</th><th class="n">Amount</th><th class="n">%</th></tr></thead>
        <tbody>${top.map((d, i) => `<tr><td>${i + 1}</td><td>${esc(d.label)}</td><td>${esc(named(x.country, d.categoryId).label)}</td><td class="n">${show.from(x.country, d.amount)}</td><td class="n">${d.share}</td></tr>`).join("") || `<tr><td colspan="5">No items yet</td></tr>`}</tbody>
      </table>
    </div>`;
    }).join("")}
    <div class="block">
      <h2>Savings &amp; investments</h2>
      <table>
        <tbody>
          ${usa ? `<tr><td>USA income</td><td class="n">${fromUsd(m.usaIncomeUsd)}</td></tr>
          <tr><td>USA net (income − expenses)</td><td class="n">${fromUsd(m.usaSavings)}</td></tr>
          ` : ""}${india ? `<tr><td>India income</td><td class="n">${fromInr(m.incomeInr)}</td></tr>
          <tr><td>India net (income − expenses)</td><td class="n">${fromUsd(m.indiaSavings)}</td></tr>
          ` : ""}${more.map((x) => `<tr><td>${esc(x.name)} income</td><td class="n">${show.from(x.country, x.income)}</td></tr><tr><td>${esc(x.name)} net (income − expenses)</td><td class="n">${fromUsd(x.savings)}</td></tr><tr><td>${esc(x.name)} investments</td><td class="n">${show.from(x.country, x.invest)}</td></tr>`).join("")}
          <tr><td>Total savings</td><td class="n">${fromUsd(m.savings)}</td></tr>
          ${india ? `<tr><td>India fixed investments</td><td class="n">${fromInr(m.indiaInvestInr)}</td></tr>
          ` : ""}${usa ? `<tr><td>USA fixed investments</td><td class="n">${fromUsd(m.usaInvest)}</td></tr>
          ` : ""}<tr><td>Investments total</td><td class="n">${fromUsd(m.investPool)}</td></tr>
          <tr><td>Net cash</td><td class="n">${fromUsd(m.net)}</td></tr>${india ? `
          <tr><td>India fixed schedule</td><td class="n">${fromInr(fixed.annual)}/yr · booked ${fromInr(fixed.booked)}</td></tr>` : ""}
        </tbody>
      </table>
    </div>

    <div class="block">
      <h2>Year comparison · ${unit}</h2>
      <table>
        <thead><tr><th>Year</th>${usa ? `<th class="n">USA expenses</th>` : ""}${india ? `<th class="n">India expenses</th>` : ""}${more.map((x) => `<th class="n">${esc(x.name)} expenses</th>`).join("")}<th class="n">Zakat</th><th class="n">Sadaqah</th><th class="n">Savings</th><th class="n">Investments</th><th class="n">Net savings</th></tr></thead>
        <tbody>
          ${metrics
            .map(
              (c) =>
                `<tr><td>${esc(c.y)}</td>${[...(usa ? [c.usa] : []), ...(india ? [c.indiaUsd] : []), ...more.map((x) => homeMetrics(c, x.country).expenseUsd), c.zakatUsd, c.sadaqahUsd, c.savings, c.investPool, c.net].map((n) => `<td class="n">${showIn(currency, state.years[c.y]).usd(n)}</td>`).join("")}</tr>`
            )
            .join("")}
        </tbody>
      </table>
    </div>
  </section>`;

  const ledgerPage = `
  <section class="page" data-pdf-block="ledger">
    <div class="page-hero">
      <div>
        <h2>${esc(year.label)} · Every transaction</h2>
        <p class="muted">Expenses, income, investments and fixed costs in ${places.join(", ")} · ${unit}</p>
      </div>
    </div>

    ${india ? `<div class="block ledger-block">
      <h2>All India expenses (${(year.items || []).length})</h2>
      <table>
        <thead><tr><th>Item</th><th>Category</th><th class="n">Amount</th></tr></thead>
        <tbody>${itemsRows || `<tr><td colspan="3">No expenses</td></tr>`}</tbody>
      </table>
    </div>

    <div class="block ledger-block">
      <h2>India income (${(year.income || []).length})</h2>
      <table>
        <thead><tr><th>Item</th><th class="n">Amount</th></tr></thead>
        <tbody>${incomeRows || `<tr><td colspan="2">No income rows</td></tr>`}</tbody>
      </table>
    </div>

    ${investBlock("India", year.indiaInvestItems, fromInr)}

    <div class="block ledger-block">
      <h2>India fixed monthly</h2>
      <table>
        <thead><tr><th>Item</th><th class="n">Monthly</th><th class="n">Annual</th></tr></thead>
        <tbody>${indiaFixedRows || `<tr><td colspan="3">No India fixed costs</td></tr>`}</tbody>
      </table>
    </div>

    ` : ""}${usa ? `<div class="block ledger-block">
      <h2>USA expenses (${(year.usaItems || []).length})</h2>
      <table>
        <thead><tr><th>Item</th><th>Category</th><th class="n">Amount</th></tr></thead>
        <tbody>${usaItemsRows || `<tr><td colspan="3">No expenses</td></tr>`}</tbody>
      </table>
    </div>

    <div class="block ledger-block">
      <h2>USA income (${(year.usaIncome || []).length})</h2>
      <table>
        <thead><tr><th>Item</th><th class="n">Amount</th></tr></thead>
        <tbody>${usaIncomeRows || `<tr><td colspan="2">No income rows</td></tr>`}</tbody>
      </table>
    </div>

    ${investBlock("USA", year.usaInvestItems, fromUsd)}

    <div class="block ledger-block">
      <h2>USA fixed yearly (${(year.usaFixed || []).length})</h2>
      <table>
        <thead><tr><th>Item</th><th class="n">Monthly</th><th class="n">Annual</th></tr></thead>
        <tbody>${usaFixedRows || `<tr><td colspan="3">No USA fixed costs</td></tr>`}</tbody>
      </table>
    </div>
    ` : ""}${more.map((x) => {
      const cells = (item) => `<td>${esc(item.label || "—")}</td>`;
      const own = (n) => `<td class="n">${show.from(x.country, n)}</td>`;
      const table = (type, title, heads, row) => {
        const list = listFor(year, x.country, type);
        return `<div class="block ledger-block"><h2>${esc(x.name)} ${title} (${list.length})</h2><table><thead><tr>${heads}</tr></thead><tbody>${list.map((i) => `<tr>${row(i)}</tr>`).join("") || `<tr><td colspan="3">Nothing yet</td></tr>`}</tbody></table></div>`;
      };
      return table("expense", "expenses", `<th>Item</th><th>Category</th><th class="n">Amount</th>`, (i) => `${cells(i)}<td>${esc(named(x.country, i.category).label)}</td>${own(i.amount)}`)
        + table("income", "income", `<th>Item</th><th class="n">Amount</th>`, (i) => cells(i) + own(i.amount))
        + investBlock(esc(x.name), listFor(year, x.country, "invest"), (n) => show.from(x.country, n))
        + table("fixed", "fixed monthly", `<th>Item</th><th class="n">Monthly</th><th class="n">Annual</th>`, (i) => cells(i) + own(i.amount) + own((Number(i.amount) || 0) * 12));
    }).join("")}
  </section>`;

  return `${sec.snapshot ? snapshotPage : ""}${sec.rates || sec.countries ? homesPage : ""}${sec.charts ? chartsPage : ""}${sec.ledger ? ledgerPage : ""}`;
}

function comparisonHtml(state, years, currency, opts = {}) {
  if (years.length < 2 && opts.scope !== "compare") return "";
  const list = years.length ? years : Object.keys(state.years).sort();
  if (list.length < 2) return "";
  const metrics = list.map((y) => ({ y, ...yearMetrics(state.years[y]), show: showIn(currency, state.years[y]) }));
  const unit = currency;
  const { usa, india, more } = placesOf(state);
  const series = [
    ...(usa ? [{ label: "USA exp", color: "#c45c48", values: metrics.map((x) => x.show.value(x.usa)) }] : []),
    ...(india ? [{ label: "India exp", color: "#d4a04a", values: metrics.map((x) => x.show.value(x.indiaUsd)) }] : []),
    ...more.map((c) => ({ label: `${homeName(c)} exp`, color: homeColor(state, c), values: metrics.map((x) => x.show.value(homeMetrics(x, c).expenseUsd)) })),
    { label: "Zakat", color: "#6b4f8a", values: metrics.map((x) => x.show.value(x.zakatUsd)) },
    { label: "Sadaqah", color: "#8a6a4a", values: metrics.map((x) => x.show.value(x.sadaqahUsd)) },
    { label: "Savings", color: "#2a8f6a", values: metrics.map((x) => x.show.value(x.savings)) },
    { label: "Invest", color: "#1a6b6e", values: metrics.map((x) => x.show.value(x.investPool)) },
    { label: "Net", color: "#5b4d8a", values: metrics.map((x) => x.show.value(x.net)) },
  ];

  let deltaBlock = "";
  if (opts.scope === "compare" && metrics.length === 2) {
    const [a, b] = metrics;
    const delta = (cur, prev) => {
      const change = prev === 0 ? (cur ? 100 : 0) : ((cur - prev) / prev) * 100;
      return Math.abs(change) >= MOST_CHANGE ? null : change;
    };
    const rows = [
      ...(usa ? [["USA expenses", a.usa, b.usa, delta(b.usa, a.usa)]] : []),
      ...(india ? [["India expenses", a.indiaUsd, b.indiaUsd, delta(b.indiaUsd, a.indiaUsd)]] : []),
      ...more.map((x) => [`${esc(homeName(x))} expenses`, homeMetrics(a, x).expenseUsd, homeMetrics(b, x).expenseUsd, delta(homeMetrics(b, x).expenseUsd, homeMetrics(a, x).expenseUsd)]),
      ["Zakat", a.zakatUsd, b.zakatUsd, delta(b.zakatUsd, a.zakatUsd)],
      ["Sadaqah", a.sadaqahUsd, b.sadaqahUsd, delta(b.sadaqahUsd, a.sadaqahUsd)],
      ["Total savings", a.savings, b.savings, delta(b.savings, a.savings)],
      ["Investments", a.investPool, b.investPool, delta(b.investPool, a.investPool)],
      ["Net savings", a.net, b.net, delta(b.net, a.net)],
    ];
    deltaBlock = `
      <div class="block">
        <h2>Side-by-side comparison</h2>
        <table>
          <thead><tr><th>Metric</th><th class="n">${esc(a.y)}</th><th class="n">${esc(b.y)}</th><th class="n">Change</th></tr></thead>
          <tbody>
            ${rows
              .map(
                ([label, av, bv, pct]) =>
                  `<tr><td>${label}</td><td class="n">${a.show.usd(av)}</td><td class="n">${b.show.usd(bv)}</td><td class="n">${badge(pct)}</td></tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>`;
  }

  return `
  <section class="page">
    <div class="page-hero">
      <div>
        <h2>Selected years · ${unit}</h2>
        <p class="muted">${esc(list.join(" · "))}</p>
      </div>
    </div>
    <div class="chart-card block">
      <h3>Comparison chart</h3>
      ${svgGroupedBars(list, series)}
    </div>
    ${deltaBlock}
  </section>`;
}

/**
 * Build printable PDF parts (markup + CSS).
 * Parent app CSP uses style-src 'self' (no unsafe-inline), which inherits into
 * srcdoc iframes and strips <style> tags — callers must apply `css` via CSSOM
 * (`applyPdfDocumentStyles`) when mounting into a preview/print frame.
 *
 * @param {object} state
 * @param {string|object} yearIdOrOpts year id or {
 *   currency, scope, yearId, fromYear, toYear, yearA, yearB,
 *   theme, density, accent, sections
 * }
 * @returns {{ theme: string, density: string, accent: string, title: string, css: string, bodyHtml: string }}
 */
export function buildPdfDocument(state, yearIdOrOpts = {}) {
  const raw =
    typeof yearIdOrOpts === "string" || typeof yearIdOrOpts === "number"
      ? { yearId: String(yearIdOrOpts), scope: "latest", currency: "USD" }
      : { scope: "latest", currency: "USD", ...yearIdOrOpts };
  const opts = normalizePdfExportOpts(raw);

  const { currency, theme, density, accent, sections } = opts;
  const years = resolvePdfYears(state, opts);
  const focusId = years[years.length - 1] || String(state.activeYear || "");
  const focus = state.years[focusId];
  const m = focus ? yearMetrics(focus) : { usa: 0, indiaUsd: 0, savings: 0, investPool: 0, fx: 1, more: [] };
  const show = showIn(currency, focus);
  const when = new Date().toLocaleString("en-US", { dateStyle: "long", timeStyle: "short" });
  const title = scopeTitle(years, opts);
  const unit = currency;
  const { usa, india, both, more } = placesOf(state);
  // With both, the cover names the other countries that have lists in the year.
  const others = both ? m.more : more.map((x) => homeMetrics(m, x));

  const chipsHtml = [
    `<span class="love-chip"><strong>Years</strong> ${esc(years.join(", ") || "—")}</span>`,
    `<span class="love-chip"><strong>Currency</strong> ${unit}</span>`,
    ...(usa ? [`<span class="love-chip"><strong>USA</strong> ${show.usd(m.usa)}</span>`] : []),
    ...(india ? [`<span class="love-chip"><strong>India</strong> ${show.usd(m.indiaUsd)}</span>`] : []),
    ...others.map((x) => `<span class="love-chip"><strong>${esc(homeName(x.country))}</strong> ${show.usd(x.expenseUsd)}</span>`),
    `<span class="love-chip"><strong>Savings</strong> ${show.usd(m.savings)}</span>`,
    `<span class="love-chip"><strong>Invest</strong> ${show.usd(m.investPool)}</span>`,
    ...ratesSaid(state, focus).map((said) => `<span class="love-chip"><strong>Rate</strong> ${said}</span>`),
  ].join("");

  const cover = sections.cover
    ? renderCoverHtml({
        title: esc(title),
        unit,
        yearsLabel: esc(years.join(", ") || "—"),
        when: esc(when),
        brand: esc(APP_BRAND),
        places: [...(india ? ["India"] : []), ...(usa ? ["USA"] : []), ...others.map((x) => esc(homeName(x.country)))],
        ...(both ? {} : { tag: "One niyyah — every amount kept clear, shared, and safe for our family." }),
        chipsHtml,
      })
    : "";

  const yearPages = years
    .map((y) => yearDashboardHtml(state, y, currency, theme, sections))
    .join("\n");
  const comparePage = sections.comparison ? comparisonHtml(state, years, currency, opts) : "";

  return {
    theme,
    density,
    accent,
    title,
    css: pdfStyles(theme, { density, accent }),
    bodyHtml: withScrollableTables(`${cover}
  ${yearPages}
  ${comparePage}`),
  };
}

/**
 * Serialize PDF document HTML.
 * @param {{ theme: string, density: string, accent: string, title: string, css: string, bodyHtml: string }} doc
 * @param {{ includeStyle?: boolean, mountId?: string }} [opts] includeStyle=false for iframe mounts under parent CSP
 */
export function serializePdfHtml(doc, { includeStyle = true, mountId = "" } = {}) {
  const styleBlock = includeStyle ? `<style>${doc.css}</style>\n` : "";
  const mountAttr = mountId
    ? ` data-pdf-mount="${esc(mountId)}"`
    : "";
  return `<!doctype html>
<html data-theme="${doc.theme}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta http-equiv="Content-Security-Policy" content="${pdfDocumentCsp()}" />
<meta name="referrer" content="no-referrer" />
<meta name="robots" content="noindex,nofollow" />
<title>${esc(APP_BRAND)} — ${esc(doc.title)} · Confidential</title>
${styleBlock}</head>
<body data-pdf-density="${esc(doc.density)}" data-pdf-accent="${esc(doc.accent)}"${mountAttr}>
  ${doc.bodyHtml}
</body>
</html>`;
}

/** Drop @page for constructed stylesheets / screen preview (print still uses full CSS). */
export function cssForFramePreview(css) {
  return String(css || "")
    .replace(/@page\s*[^{]*\{[^}]*\}/g, "")
    .trim();
}

/**
 * Apply PDF CSS inside a sandboxed preview/print frame.
 * Parent CSP blocks <style> in srcdoc; try constructed sheets, then a blob stylesheet
 * link (style-src must allow blob:).
 * @param {Document | null | undefined} targetDoc
 * @param {string} css
 * @returns {Promise<boolean>}
 */
export async function applyPdfDocumentStyles(targetDoc, css) {
  if (!targetDoc?.defaultView || !css) return false;
  const win = targetDoc.defaultView;
  const screenCss = cssForFramePreview(css);

  const tryAdopted = (text) => {
    try {
      const sheet = new win.CSSStyleSheet();
      sheet.replaceSync(text);
      targetDoc.adoptedStyleSheets = [sheet];
      return true;
    } catch {
      return false;
    }
  };

  if (tryAdopted(css) || tryAdopted(screenCss)) return true;

  // Fallback: <link> to a blob: stylesheet (allowed when style-src includes blob:).
  try {
    const blob = new Blob([screenCss || css], { type: "text/css" });
    const href = URL.createObjectURL(blob);
    const prev = targetDoc.querySelector("link[data-pdf-frame-css]");
    if (prev) {
      const oldHref = prev.getAttribute("href");
      prev.remove();
      if (oldHref?.startsWith("blob:")) URL.revokeObjectURL(oldHref);
    }
    const link = targetDoc.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.pdfFrameCss = "1";
    const loaded = new Promise((resolve) => {
      link.addEventListener("load", () => resolve(true), { once: true });
      link.addEventListener("error", () => resolve(false), { once: true });
      // Some engines apply blob CSS without firing load.
      win.setTimeout(() => resolve(true), 80);
    });
    targetDoc.head.appendChild(link);
    return await loaded;
  } catch {
    return false;
  }
}

/**
 * Mount a PDF document into an iframe using srcdoc + CSP-safe styles.
 * Frame must use sandbox allowing same-origin (no scripts needed).
 * @param {HTMLIFrameElement} frame
 * @param {object} state
 * @param {object} [opts]
 * @returns {Promise<boolean>}
 */
export function loadPdfDocumentIntoFrame(frame, state, opts = {}) {
  if (!frame) return Promise.resolve(false);
  return loadReportIntoFrame(frame, serializePdfHtml(buildPdfDocument(state, opts)));
}

/** Shows a finished report, one made by `buildPdfHtml`, in a sandboxed frame. */
export function loadReportIntoFrame(frame, report) {
  // Unique mount id so we never style a stale about:blank / previous srcdoc doc.
  const mountId = `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  let css = "";
  const html = deferInlineStyles(
    report
      .replace(/<style>([\s\S]*?)<\/style>/g, (_, rules) => ((css += rules), ""))
      .replace("<body", `<body data-pdf-mount="${mountId}"`)
  );
  return new Promise((resolve) => {
    let settled = false;
    let attempts = 0;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      frame.removeEventListener("load", onLoad);
      resolve(ok);
    };
    const applyToReadyDoc = () => {
      const target = frame.contentDocument;
      // Must match THIS mount — old preview markup also has .cover / data-pdf-density.
      if (target?.body?.getAttribute("data-pdf-mount") !== mountId) return false;
      applyDeferredStyles(target);
      void applyPdfDocumentStyles(target, css).then((ok) => finish(ok));
      return true;
    };
    const onLoad = () => {
      if (applyToReadyDoc()) return;
      attempts += 1;
      if (attempts < 12) {
        window.setTimeout(() => {
          if (!settled) applyToReadyDoc() || onLoad();
        }, 16 * Math.min(attempts, 6));
      } else {
        finish(false);
      }
    };
    frame.addEventListener("load", onLoad);
    frame.srcdoc = html;
    if (frame.contentDocument?.readyState === "complete") {
      queueMicrotask(onLoad);
    }
  });
}

/**
 * Build printable PDF HTML (includes <style> for standalone / download use).
 * Prefer `loadPdfDocumentIntoFrame` for in-app preview & print iframes.
 */
export function buildPdfHtml(state, yearIdOrOpts = {}) {
  return serializePdfHtml(buildPdfDocument(state, yearIdOrOpts), {
    includeStyle: true,
  });
}

/** Opens the print window for a finished report, where it can be saved as a PDF. */
export async function printReport(html) {
  // Same-origin sandbox so CSSOM can apply PDF styles under parent style-src 'self'.
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-modals allow-same-origin");
  frame.setAttribute("title", "Barakah PDF print");
  frame.setAttribute("referrerpolicy", "no-referrer");
  Object.assign(frame.style, { position: "fixed", right: "0", bottom: "0", width: "0", height: "0", border: "0", opacity: "0", pointerEvents: "none" });
  document.body.appendChild(frame);
  if (!(await loadReportIntoFrame(frame, html))) {
    frame.remove();
    return false;
  }
  return new Promise((resolve) => {
    window.setTimeout(() => {
      let opened = true;
      try {
        frame.contentWindow.focus();
        frame.contentWindow.print();
      } catch {
        opened = false;
      }
      resolve(opened);
      window.setTimeout(() => frame.remove(), 1500);
    }, 120);
  });
}
