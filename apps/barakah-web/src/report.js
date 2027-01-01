import { APP_BRAND, APP_BRAND_SHORT } from "./brand.js";
import { homeMetrics, showIn, yearMetrics } from "./calc.js";
import { homeName, placesOf, ratesSaid } from "./homes.js";
import {
  categoryBreakdown,
  expenseRate,
  givingRate,
  homeColor,
  insightNarrative,
  investRate,
  moneyAllocation,
  savingsRate,
  topDrivers,
  wealthMix,
  yearOverYear,
} from "./insights.js";

function _esc(str = "") {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
void _esc;

/** Faceless boy silhouette — white thobe, kufi, light skin (no facial features). */
function _svgBoyKurta() {
  return `<svg class="fig-svg" viewBox="0 0 72 150" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <ellipse class="fig-shadow" cx="36" cy="144" rx="18" ry="4" fill="rgba(20,36,40,.12)"/>
    <g class="fig-body">
      <g class="fig-arm fig-arm-l"><path d="M18 72c-3 10-3 22-1 30 1 2 3 2 4 0l4-20V72H18z" fill="#f7f2e8"/></g>
      <g class="fig-arm fig-arm-r"><path d="M54 72h-8v10l4 20c1 2 3 2 4 0 2-8 2-20 0-30z" fill="#f7f2e8"/></g>
      <path d="M22 68c0-3 5-8 14-8s14 5 14 8v52c0 3-3 5-7 5H29c-4 0-7-2-7-5V68z" fill="#f7f2e8"/>
      <path d="M24 70h24v5H24z" fill="#c9a227" opacity=".65"/>
      <path d="M28 78h16M30 86h12M30 94h12" stroke="#d8c9a6" stroke-width=".9" stroke-linecap="round" opacity=".85"/>
      <g class="fig-leg fig-leg-l"><path d="M26 118h8v22c0 2-2 4-4 4s-4-2-4-4v-22z" fill="#1a3a3c"/><path d="M24 136h10v4H24z" fill="#3d2a1a"/></g>
      <g class="fig-leg fig-leg-r"><path d="M38 118h8v22c0 2-2 4-4 4s-4-2-4-4v-22z" fill="#1a3a3c"/><path d="M38 136h10v4H38z" fill="#3d2a1a"/></g>
      <circle cx="36" cy="38" r="15" fill="#f0d2bc"/>
      <ellipse cx="36" cy="24" rx="15" ry="8" fill="#1f1a18"/>
      <path d="M21 28c1-2 7-5 15-5s14 3 15 5c-3-5-9-8-15-8s-12 3-15 8z" fill="#2a2420"/>
    </g>
  </svg>`;
}

/** Faceless girl silhouette — teal abaya & hijab, light skin (no facial features). */
function _svgGirlHijab() {
  return `<svg class="fig-svg" viewBox="0 0 72 150" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <ellipse class="fig-shadow" cx="36" cy="144" rx="18" ry="4" fill="rgba(20,36,40,.12)"/>
    <g class="fig-body">
      <g class="fig-arm fig-arm-l"><path d="M16 78c-1 10 0 22 2 30 1 2 3 2 4 0l3-16V78H16z" fill="#0d3f42"/></g>
      <g class="fig-arm fig-arm-r"><path d="M56 78h-9v14l3 16c1 2 3 2 4 0 2-8 3-20 2-30z" fill="#0d3f42"/></g>
      <path d="M18 76c2-5 9-10 18-10s16 5 18 10v42c0 6-8 12-18 12s-18-6-18-12V76z" fill="#0d3f42"/>
      <path d="M22 80h28" stroke="#c9a227" stroke-width="1.2" stroke-linecap="round" opacity=".75"/>
      <path d="M24 90h24M26 100h20" stroke="#1a5558" stroke-width="1" opacity=".45"/>
      <path d="M26 128h20v12c0 2-4 4-10 4s-10-2-10-4v-12z" fill="#0a3336"/>
      <circle cx="36" cy="42" r="14" fill="#f0d2bc"/>
      <path d="M18 40c0-15 10-26 18-26s18 11 18 26c0 3-1 6-3 8-2-11-8-17-15-17s-13 6-15 17c-2-2-3-5-3-8z" fill="#145054"/>
      <path d="M22 48c2 13 8 20 14 20s12-7 14-20c-4 7-9 11-14 11s-10-4-14-11z" fill="#0d3f42"/>
      <path d="M24 36c4-2 8-3 12-3s8 1 12 3" fill="none" stroke="#c9a227" stroke-width="1" opacity=".55"/>
    </g>
  </svg>`;
}

function _svgHome(label, accent) {
  return `<svg class="home-svg" viewBox="0 0 88 78" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <path d="M8 36L44 8l36 28v34H8V36z" fill="#fff" stroke="${accent}" stroke-width="2"/>
    <path d="M8 36L44 8l36 28" fill="${accent}" opacity=".18"/>
    <rect x="36" y="44" width="16" height="26" rx="2" fill="${accent}"/>
    <rect x="16" y="42" width="12" height="10" rx="1.5" fill="#d4e4e2"/>
    <rect x="60" y="42" width="12" height="10" rx="1.5" fill="#d4e4e2"/>
    <text x="44" y="30" text-anchor="middle" fill="${accent}" font-size="9" font-family="Georgia,serif" font-weight="700">${label}</text>
  </svg>`;
}

function _svgMeetHeart() {
  return `<svg class="meet-heart-svg" viewBox="0 0 100 90" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs>
      <linearGradient id="mhg" x1="20%" y1="10%" x2="80%" y2="90%">
        <stop offset="0%" stop-color="#ff8a9a"/><stop offset="50%" stop-color="#e2556f"/><stop offset="100%" stop-color="#b8324a"/>
      </linearGradient>
      <radialGradient id="mhglow" cx="40%" cy="35%" r="60%">
        <stop offset="0%" stop-color="#ffe0e6" stop-opacity=".95"/><stop offset="100%" stop-color="#e2556f" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <circle cx="50" cy="44" r="40" fill="url(#mhglow)"/>
    <path fill="url(#mhg)" d="M50 78C22 58 12 44 12 30c0-10 8-18 18-18 7 0 12 3 20 11 8-8 13-11 20-11 10 0 18 8 18 18 0 14-10 28-38 48z"/>
    <path fill="rgba(255,255,255,.3)" d="M28 28c-4 1-8 5-8 10 0 2 1 3 1 5 3-8 8-13 16-15-3 0-6 0-9 0z"/>
  </svg>`;
}

function yoyLabel(v) {
  if (v == null || !Number.isFinite(v)) return "";
  const sign = v >= 0 ? "+" : "";
  return ` (${sign}${v.toFixed(0)}% YoY)`;
}

/** Same sections as the PDF export, as plain text for Share / copy. */
export function buildShareText(state, yearId, currency = "USD") {
  const year = state.years[yearId];
  const m = yearMetrics(year);
  const yoy = yearOverYear(state, yearId);
  const drivers = topDrivers(year, 10);
  const compare = Object.keys(state.years)
    .sort()
    .map((y) => ({ y, ...yearMetrics(state.years[y]) }));
  const when = new Date().toLocaleString("en-US", {
    dateStyle: "long",
    timeStyle: "short",
  });
  const unit = currency;
  const show = showIn(currency, year);
  const fromUsd = show.usd;
  const fromInr = (n) => show.from("IN", n);
  const { usa, india, both, more } = placesOf(state);
  const rates = ratesSaid(state, year, both ? String : undefined);
  // India's categories, or without India those of each country there is.
  const mixes = india ? ["IN"] : [...(usa ? ["US"] : []), ...more];

  const lines = [
    APP_BRAND,
    `${year.label} Annual Report`,
    `Confidential · for family members only`,
    `Prepared ${when}${rates.length ? ` · Exchange rate ${rates.join(", ")}` : ""} · shown in ${unit}`,
    ``,
    `— Executive snapshot —`,
    ...(usa ? [`USA expenses: ${fromUsd(m.usa)}${yoyLabel(yoy?.usaPct)}`] : []),
    ...(india ? [`India expenses: ${fromInr(m.indiaInr)}${yoyLabel(yoy?.indiaPct)}`] : []),
    ...more.map((x) => `${homeName(x)} expenses: ${show.from(x, homeMetrics(m, x).expense)}${yoyLabel(yoy?.homes[x].expense)}`),
    `Zakat: ${fromUsd(m.zakatUsd)}${yoyLabel(yoy?.zakatPct)}`,
    `Sadaqah: ${fromUsd(m.sadaqahUsd)}${yoyLabel(yoy?.sadaqahPct)}`,
    `Mosque: ${fromUsd(m.mosqueUsd)}${yoyLabel(yoy?.mosquePct)}`,
    `Fitrah: ${fromUsd(m.fitrahUsd)}${yoyLabel(yoy?.fitrahPct)}`,
    `Donations: ${fromUsd(m.donationsUsd)}${yoyLabel(yoy?.donationsPct)}`,
    `Giving total: ${fromUsd(m.givingUsd)}${yoyLabel(yoy?.givingPct)}`,
    `Total savings: ${fromUsd(m.savings)}${yoyLabel(yoy?.savingsPct)}`,
    ``,
    `— Savings & investments —`,
    ...(usa ? [`USA savings (income − expenses): ${fromUsd(m.usaSavings)}`] : []),
    ...(india ? [`India fixed investments: ${fromInr(m.indiaInvestInr)}`] : []),
    ...(usa ? [`USA fixed investments: ${fromUsd(m.usaInvest)}`] : []),
    ...more.map((x) => `${homeName(x)} savings: ${fromUsd(homeMetrics(m, x).savings)}, investments: ${show.from(x, homeMetrics(m, x).invest)}`),
    `Investments total: ${fromUsd(m.investPool)}${yoyLabel(yoy?.investPct)}`,
    `Net cash: ${fromUsd(m.net)}`,
  ];

  for (const country of mixes) {
    const cats = categoryBreakdown(year, country, state.customCategories).slice(0, 8);
    lines.push(``, `— Category mix (${homeName(country)}) —`, ...(cats.length ? cats.map((c) => `${c.meta.label}: ${show.from(country, c.amount)} (${c.share})`) : ["(none yet)"]));
  }

  if (india) {
    lines.push(``, `— Top India transactions —`, ...(drivers.length ? drivers.map((d, i) => `${i + 1}. ${d.label}: ${fromInr(d.amount)} (${d.share})`) : ["(none yet)"]));
  }

  for (const country of [...(year.usaItems?.length ? ["US"] : []), ...more]) {
    const top = topDrivers(year, 10, country);
    lines.push(``, `— Top ${homeName(country)} transactions —`, ...(top.length ? top.map((d, i) => `${i + 1}. ${d.label}: ${show.from(country, d.amount)} (${d.share})`) : ["(none yet)"]));
  }

  lines.push(``, `— Year comparison (${unit}) —`);
  lines.push(`Year | ${usa ? "USA expenses | " : ""}${india ? "India expenses | " : ""}${more.map((x) => `${homeName(x)} expenses | `).join("")}Zakat | Sadaqah | Savings | Investments | Net savings`);
  compare.forEach((c) => {
    const own = showIn(currency, state.years[c.y]).usd;
    lines.push([c.y, ...(usa ? [own(c.usa)] : []), ...(india ? [own(c.indiaUsd)] : []), ...more.map((x) => own(homeMetrics(c, x).expenseUsd)), own(c.zakatUsd), own(c.sadaqahUsd), own(c.savings), own(c.investPool), own(c.net)].join(" | "));
  });

  lines.push(``, `— ${APP_BRAND} —`);
  return lines.join("\n");
}

export {
  applyPdfDocumentStyles,
  buildPdfDocument,
  buildPdfHtml,
  loadPdfDocumentIntoFrame,
  normalizePdfExportOpts,
  normalizePdfSections,
  pdfDocumentCsp,
  PDF_ACCENTS,
  PDF_DENSITY_OPTIONS,
  PDF_PRESETS,
  PDF_SECTION_KEYS,
  resolvePdfYears,
  safeCssColor,
  serializePdfHtml,
} from "./pdfReport.js";

/**
 * Photo card for sharing / download.
 * Full mode packs ~A4 of ledger data and crops trailing empty canvas.
 * @param {"summary"|"full"} mode
 */
export function drawShareCard(canvas, state, yearId, mode = "summary", currency = "USD") {
  const year = state.years[yearId];
  const m = yearMetrics(year);
  const yoy = yearOverYear(state, yearId);
  const isFull = mode === "full";
  const alloc = moneyAllocation(year);
  const wealth = wealthMix(year);
  const narrative = insightNarrative(state, yearId);
  const compareYears = Object.keys(state.years)
    .sort()
    .slice(-4)
    .map((y) => ({ y, ...yearMetrics(state.years[y]) }));

  const w = 1080;
  // Draw at 2x so the card stays sharp on a phone screen and in the saved photo.
  const scale = 2;
  // Tall buffer, then crop to content so Photo · Full has no empty teal void.
  const bufH = isFull ? 2800 : 1400;
  const unit = currency;
  const show = showIn(currency, year);
  const fromUsd = show.usd;
  const fromInr = (n) => show.from("IN", n);
  const { usa, india, both, more: others } = placesOf(state);
  const more = others.map((x) => ({ ...homeMetrics(m, x), name: homeName(x), color: homeColor(state, x) }));
  const rates = ratesSaid(state, year, both ? String : undefined);
  // The lists are for the country with the most spent, as there is room for one.
  const listed = more.reduce((most, x) => (x.expenseUsd > homeMetrics(m, most).expenseUsd ? x.country : most), india ? "IN" : usa ? "US" : others[0]);
  const drivers = topDrivers(year, isFull ? 10 : 3, listed);
  const cats = categoryBreakdown(year, listed, state.customCategories).slice(0, isFull ? 8 : 4);

  const buf = document.createElement("canvas");
  buf.width = w * scale;
  buf.height = bufH * scale;
  const ctx = buf.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.scale(scale, scale);

  const paintBg = (height) => {
    const grad = ctx.createLinearGradient(0, 0, w, height);
    grad.addColorStop(0, "#0b3a3d");
    grad.addColorStop(0.55, "#145054");
    grad.addColorStop(1, "#1a3a3c");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, height);
    ctx.fillStyle = "rgba(243,230,207,0.1)";
    ctx.beginPath();
    ctx.arc(980, 80, 220, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(40, height - 40, 160, 0, Math.PI * 2);
    ctx.fill();
  };
  paintBg(bufH);

  const wrapLines = (text, maxWidth, font) => {
    ctx.font = font;
    const words = String(text || "")
      .split(/\s+/)
      .filter(Boolean);
    const lines = [];
    let line = "";
    words.forEach((word) => {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width <= maxWidth) line = next;
      else {
        if (line) lines.push(line);
        line = word;
      }
    });
    if (line) lines.push(line);
    return lines;
  };

  const drawStackBars = (items, top, title) => {
    if (!items.length) return top;
    ctx.fillStyle = "#f3e6cf";
    ctx.font = "600 20px Sora, sans-serif";
    ctx.fillText(title, 64, top + 28);
    let yy = top + 48;
    const total = items.reduce((s, it) => s + (Number(it.amount) || 0), 0) || 1;
    const barW = w - 128;
    items.forEach((it) => {
      const pct = Math.max(0.04, (Number(it.amount) || 0) / total);
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      roundRect(ctx, 64, yy, barW, 36, 12);
      ctx.fill();
      ctx.fillStyle = it.color || "#d4a04a";
      roundRect(ctx, 64, yy, Math.max(18, barW * pct), 36, 12);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "600 16px Sora, sans-serif";
      ctx.fillText(String(it.label), 78, yy + 24);
      const amt = fromUsd(it.amount);
      const aw = ctx.measureText(amt).width;
      ctx.fillText(amt, w - 64 - aw - 14, yy + 24);
      yy += 48;
    });
    return yy + 8;
  };

  // Header
  ctx.fillStyle = "#f3e6cf";
  ctx.font = "600 24px Sora, sans-serif";
  ctx.fillText(APP_BRAND_SHORT.toUpperCase(), 64, 78);
  ctx.fillStyle = "#ffffff";
  ctx.font = "600 68px Newsreader, Georgia, serif";
  ctx.fillText(String(year.label), 64, 152);
  ctx.fillStyle = "rgba(255,255,255,0.72)";
  ctx.font = "400 22px Sora, sans-serif";
  ctx.fillText(
    `${isFull ? "Full household summary" : "Annual snapshot"} · ${[...(india ? ["India"] : []), ...(usa ? ["USA"] : []), ...more.map((x) => x.name)].join(" + ")} · ${unit}`,
    64,
    192
  );

  const metricRows = [
    ...(usa ? [["USA expenses", fromUsd(m.usa), yoy?.usaPct, "#c45c48"]] : []),
    ...(india ? [["India expenses", fromUsd(Number(m.indiaUsd.toFixed(0))), yoy?.indiaPct, "#d4a04a"]] : []),
    ...more.map((x) => [`${x.name} expenses`, fromUsd(Number(x.expenseUsd.toFixed(0))), yoy?.homes[x.country].expense, x.color]),
    ["Zakat", fromUsd(m.zakatUsd), yoy?.zakatPct, "#6b4f8a"],
    ["Sadaqah", fromUsd(m.sadaqahUsd), yoy?.sadaqahPct, "#8a6a4a"],
    ...(isFull
      ? [
          ["Mosque", fromUsd(m.mosqueUsd), yoy?.mosquePct, "#7a5f9a"],
          ["Fitrah", fromUsd(m.fitrahUsd), yoy?.fitrahPct, "#9b7ac4"],
          ["Donations", fromUsd(m.donationsUsd), yoy?.donationsPct, "#a88bcf"],
          ["Giving total", fromUsd(m.givingUsd), yoy?.givingPct, "#6b4f8a"],
        ]
      : []),
    ["Total savings", fromUsd(m.savings), yoy?.savingsPct, "#2a8f6a"],
    ["Investments", fromUsd(Number(m.investPool.toFixed(0))), yoy?.investPct, "#1a6b6e"],
    ["Net cash", fromUsd(m.net), yoy?.netPct, "#5a8f7a"],
  ];

  const gridTop = 230;
  const colGap = 20;
  const colW = (w - 128 - colGap) / 2;
  const cardH = isFull ? 118 : 152;
  const rowGap = 14;
  metricRows.forEach((row, i) => {
    const col = i % 2;
    const r = Math.floor(i / 2);
    const x = 64 + col * (colW + colGap);
    const yCard = gridTop + r * (cardH + rowGap);
    ctx.fillStyle = "rgba(255,255,255,0.1)";
    roundRect(ctx, x, yCard, colW, cardH, 20);
    ctx.fill();
    ctx.fillStyle = row[3];
    roundRect(ctx, x, yCard, 8, cardH, 4);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.68)";
    ctx.font = "600 15px Sora, sans-serif";
    ctx.fillText(String(row[0]).toUpperCase(), x + 26, yCard + 32);
    ctx.fillStyle = "#ffffff";
    const amt = String(row[1]);
    ctx.font =
      amt.length > 13
        ? "600 28px Newsreader, Georgia, serif"
        : "600 34px Newsreader, Georgia, serif";
    ctx.fillText(amt, x + 26, yCard + 72);
    if (Number.isFinite(row[2])) {
      ctx.fillStyle = row[2] >= 0 ? "#9ddec0" : "#f0b4a8";
      ctx.font = "600 15px Sora, sans-serif";
      ctx.fillText(`${row[2] >= 0 ? "▲" : "▼"} ${Math.abs(row[2]).toFixed(0)}% YoY`, x + 26, yCard + 100);
    }
  });

  let y = gridTop + Math.ceil(metricRows.length / 2) * (cardH + rowGap) + 12;

  // Glance chips (full)
  if (isFull) {
    const chips = [
      // The Dashboard's four rates, in its words, then what the money was changed at.
      ...[["Savings rate", savingsRate], ["Expense rate", expenseRate], ["Invest rate", investRate], ["Giving rate", givingRate]]
        .map(([name, of]) => { const value = of(year); return [name, value == null ? "—" : `${value.toFixed(0)}%`]; }),
      ...(both ? [["Exchange rate", rates[0]]] : []),
      // One dollar in each of the household's own currencies, four to a row.
      ...(both ? [] : rates.map((said) => ["One dollar", said.replace(" for $1", "")])),
    ];
    const chipGap = 14;
    const chipW = (w - 128 - chipGap * 3) / 4;
    chips.forEach((chip, i) => {
      if (i && i % 4 === 0) y += 92;
      const x = 64 + (i % 4) * (chipW + chipGap);
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      roundRect(ctx, x, y, chipW, 78, 16);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.font = "600 14px Sora, sans-serif";
      ctx.fillText(chip[0].toUpperCase(), x + 16, y + 30);
      ctx.fillStyle = "#ffffff";
      ctx.font = "600 22px Newsreader, Georgia, serif";
      ctx.fillText(String(chip[1]).slice(0, 14), x + 16, y + 58);
    });
    y += 98;
  }

  // Spend mix bar
  const spendTotal = m.spendPool || 1;
  const barX = 64;
  const barW = w - 128;
  const barH = 26;
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  roundRect(ctx, barX, y, barW, barH, 13);
  ctx.fill();
  let sx = barX;
  [
    ...(usa ? [{ v: m.usa, c: "#c45c48" }] : []),
    ...(india ? [{ v: m.indiaUsd, c: "#d4a04a" }] : []),
    ...more.map((x) => ({ v: x.expenseUsd, c: x.color })),
  ].forEach((s) => {
    const sw = Math.max(4, (s.v / spendTotal) * barW);
    ctx.fillStyle = s.c;
    roundRect(ctx, sx, y, sw, barH, 10);
    ctx.fill();
    sx += sw;
  });
  y += barH + 26;
  ctx.fillStyle = "rgba(255,255,255,0.72)";
  ctx.font = "500 16px Sora, sans-serif";
  ctx.fillText(
    `Spend mix${usa ? ` · USA ${fromUsd(m.usa)}` : ""}${india ? ` · India ${fromUsd(Number(m.indiaUsd.toFixed(0)))}` : ""}${more.map((x) => ` · ${x.name} ${fromUsd(Number(x.expenseUsd.toFixed(0)))}`).join("")}`,
    64,
    y
  );
  y += 22;
  ctx.fillText(
    `Giving · Zakat ${fromUsd(m.zakatUsd)} · Sadaqah ${fromUsd(m.sadaqahUsd)} · Mosque ${fromUsd(m.mosqueUsd)}`,
    64,
    y
  );
  y += 22;
  ctx.fillText(
    `Fitrah ${fromUsd(m.fitrahUsd)} · Donations ${fromUsd(m.donationsUsd)} · Giving total ${fromUsd(m.givingUsd)}`,
    64,
    y
  );
  y += 28;

  if (isFull) {
    y = drawStackBars(alloc, y, "WHERE MONEY GOES");
    y = drawStackBars(wealth, y, "WEALTH MIX");
  }

  // Detail panels — size to content, not a fixed empty box
  const panelGap = 20;
  const panelW = (w - 128 - panelGap) / 2;
  const rowH = 38;
  const panelPad = 78;
  const leftRows = Math.max(drivers.length, 1);
  const rightRows = Math.max(cats.length, 1);
  const panelH = panelPad + Math.max(leftRows, rightRows) * rowH + 16;
  const panelTop = y;

  ctx.fillStyle = "rgba(255,255,255,0.08)";
  roundRect(ctx, 64, panelTop, panelW, panelH, 20);
  ctx.fill();
  ctx.fillStyle = "#f3e6cf";
  ctx.font = "600 18px Sora, sans-serif";
  ctx.fillText(`TOP ${homeName(listed).toUpperCase()} ITEMS`, 88, panelTop + 40);
  let ly = panelTop + 74;
  if (!drivers.length) {
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.font = "400 18px Sora, sans-serif";
    ctx.fillText(`No ${homeName(listed)} items yet`, 88, ly);
  } else {
    drivers.forEach((d, i) => {
      ctx.fillStyle = "rgba(255,255,255,0.8)";
      ctx.font = "400 18px Sora, sans-serif";
      ctx.fillText(`${i + 1}. ${d.label}`.slice(0, 30), 88, ly);
      ctx.fillStyle = "#ffffff";
      ctx.font = "600 18px Sora, sans-serif";
      const amt = show.from(listed, d.amount);
      ctx.fillText(amt, 64 + panelW - 28 - ctx.measureText(amt).width, ly);
      ly += rowH;
    });
  }

  ctx.fillStyle = "rgba(255,255,255,0.08)";
  roundRect(ctx, 64 + panelW + panelGap, panelTop, panelW, panelH, 20);
  ctx.fill();
  ctx.fillStyle = "#f3e6cf";
  ctx.font = "600 18px Sora, sans-serif";
  ctx.fillText("CATEGORY MIX", 64 + panelW + panelGap + 24, panelTop + 40);
  let ry = panelTop + 74;
  if (!cats.length) {
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.font = "400 18px Sora, sans-serif";
    ctx.fillText("Add expenses to see mix", 64 + panelW + panelGap + 24, ry);
  } else {
    cats.forEach((c) => {
      ctx.fillStyle = c.meta.color || "#d4a04a";
      ctx.beginPath();
      ctx.arc(64 + panelW + panelGap + 34, ry - 5, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.8)";
      ctx.font = "400 18px Sora, sans-serif";
      ctx.fillText(`${c.meta.label} · ${c.share}`.slice(0, 28), 64 + panelW + panelGap + 50, ry);
      ctx.fillStyle = "#ffffff";
      ctx.font = "600 18px Sora, sans-serif";
      const amt = show.from(listed, c.amount);
      ctx.fillText(amt, 64 + panelW * 2 + panelGap - 28 - ctx.measureText(amt).width, ry);
      ry += rowH;
    });
  }
  y = panelTop + panelH + 20;

  if (isFull) {
    // Savings / invest breakdown rows
    const detailRows = [
      ...(usa ? [["USA savings", fromUsd(m.usaSavings)], ["USA invest", fromUsd(m.usaInvest)]] : []),
      ...(india ? [["India invest", fromInr(m.indiaInvestInr)]] : []),
      ...more.map((x) => [`${x.name} invest`, show.from(x.country, x.invest)]),
    ];
    const tall = 168 + Math.max(0, Math.ceil(detailRows.length / 2) - 2) * 42;
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    roundRect(ctx, 64, y, w - 128, tall, 20);
    ctx.fill();
    ctx.fillStyle = "#f3e6cf";
    ctx.font = "600 18px Sora, sans-serif";
    ctx.fillText("SAVINGS & INVESTMENTS", 88, y + 36);
    detailRows.forEach((row, i) => {
      const col = i % 2;
      const r = Math.floor(i / 2);
      const x = 88 + col * ((w - 176) / 2);
      const yy = y + 68 + r * 42;
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.font = "500 16px Sora, sans-serif";
      ctx.fillText(row[0], x, yy);
      ctx.fillStyle = "#ffffff";
      ctx.font = "600 20px Newsreader, Georgia, serif";
      // Long INR amounts: shrink slightly so they stay on one line in the card.
      const val = String(row[1]);
      ctx.font = val.length > 12 ? "600 17px Newsreader, Georgia, serif" : "600 20px Newsreader, Georgia, serif";
      ctx.fillText(val, x, yy + 26);
    });
    y += tall;

    // Year comparison
    if (compareYears.length) {
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      const tableH = 56 + compareYears.length * 40;
      roundRect(ctx, 64, y, w - 128, tableH, 20);
      ctx.fill();
      ctx.fillStyle = "#f3e6cf";
      ctx.font = "600 18px Sora, sans-serif";
      ctx.fillText(`YEAR COMPARISON · ${unit}`, 88, y + 34);
      ctx.fillStyle = "rgba(255,255,255,0.45)";
      ctx.font = "600 13px Sora, sans-serif";
      // There is room for two countries: the USA and India, or the household's first two.
      const two = both ? ["US", "IN"] : [...(india ? ["IN"] : []), ...(usa ? ["US"] : []), ...others].slice(0, 2);
      const heads = ["Year", ...two.map(homeName), "Savings", "Invest", "Net"];
      const cols = [88, ...[180, 340].slice(0, two.length), 520, 700, 880];
      heads.forEach((hLabel, i) => ctx.fillText(hLabel.toUpperCase(), cols[i], y + 58));
      compareYears.forEach((c, idx) => {
        const yy = y + 90 + idx * 36;
        const own = showIn(unit, state.years[c.y]).usd;
        const vals = [c.y, ...two.map((x) => own(homeMetrics(c, x).expenseUsd)), own(c.savings), own(c.investPool), own(c.net)];
        ctx.fillStyle = idx % 2 ? "rgba(255,255,255,0.9)" : "rgba(255,255,255,0.75)";
        ctx.font = "500 16px Sora, sans-serif";
        vals.forEach((v, i) => ctx.fillText(String(v).slice(0, 14), cols[i], yy));
      });
      y += tableH + 18;
    }

    // Narrative
    if (narrative) {
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      const lines = wrapLines(narrative, w - 176, "400 18px Sora, sans-serif");
      const boxH = 52 + lines.length * 28;
      roundRect(ctx, 64, y, w - 128, boxH, 18);
      ctx.fill();
      ctx.fillStyle = "#f3e6cf";
      ctx.font = "600 16px Sora, sans-serif";
      ctx.fillText("INSIGHT", 88, y + 32);
      ctx.fillStyle = "rgba(255,255,255,0.82)";
      ctx.font = "400 18px Sora, sans-serif";
      lines.forEach((line, i) => ctx.fillText(line, 88, y + 62 + i * 28));
      y += boxH + 16;
    }
  }

  // Footer tight under content — crop away unused canvas (no empty teal slab)
  y += 8;
  const footH = 56;
  // Full cards crop to content; summary keeps a stable share-card height floor.
  const finalH = isFull ? y + footH + 48 : Math.max(y + footH + 48, 1100);
  canvas.width = w * scale;
  canvas.height = finalH * scale;
  const out = canvas.getContext("2d");
  out.imageSmoothingEnabled = true;
  out.imageSmoothingQuality = "high";
  out.drawImage(buf, 0, 0, w * scale, finalH * scale, 0, 0, w * scale, finalH * scale);
  out.scale(scale, scale);

  const footY = finalH - 72;
  out.fillStyle = "rgba(0,0,0,0.22)";
  roundRect(out, 64, footY, w - 128, footH, 16);
  out.fill();
  out.fillStyle = "#f3e6cf";
  out.font = "600 20px Sora, sans-serif";
  out.fillText(APP_BRAND, 88, footY + 36);
  out.fillStyle = "rgba(255,255,255,0.68)";
  out.font = "400 18px Sora, sans-serif";
  const withRates = `Rate ${rates.join(", ")}  ·  Confidential`;
  // Many currencies do not fit beside the name.
  const right = rates.length && (both || out.measureText(withRates).width < 620) ? withRates : "Confidential";
  out.fillText(right, w - 88 - out.measureText(right).width, footY + 36);
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}
