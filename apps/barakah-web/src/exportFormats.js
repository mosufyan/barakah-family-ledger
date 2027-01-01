import { APP_BRAND } from "./brand.js";
import { homeMetrics, yearMetrics } from "./calc.js";
import { MONEY, currencyOf } from "./countries.js";
import { homeName, kindFor, knownRate, listFor, placesOf } from "./homes.js";
import { categoryBreakdown, expenseRate, givingRate, investRate, savingsRate, topDrivers } from "./insights.js";
import { categoryMeta } from "./categories.js";
import { wholeData, yearData } from "./barakahData.js";

/**
 * One CSV cell. A figure we worked out stays a number, minus sign and all. Words someone typed
 * that begin the way a formula does get a quote mark in front, so a spreadsheet shows them and runs nothing.
 */
function csvEscape(value) {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  const raw = String(value ?? "").replace(/\r?\n/g, " ");
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(neutralized) || neutralized !== raw || neutralized.startsWith("'")) {
    return `"${neutralized.replaceAll('"', '""')}"`;
  }
  return neutralized;
}

function rowsToCsv(rows) {
  return rows.map((row) => row.map(csvEscape).join(",")).join("\n");
}

function xmlEscape(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function buildExportTables(state, yearId) {
  const year = state.years[yearId];
  const m = yearMetrics(year);
  const { usa, india, more } = placesOf(state);
  /** Rows or cells about the USA or India, only in a household that has it. */
  const inUsa = (...rows) => (usa ? rows : []);
  const inIndia = (...rows) => (india ? rows : []);
  const cats = categoryBreakdown(year, "IN", state.customCategories);
  const drivers = topDrivers(year, 20);
  const compare = Object.keys(state.years)
    .sort()
    .map((y) => ({ y, ...yearMetrics(state.years[y]) }));

  const summary = [
    ["Section", "Field", "Value"],
    ["Brand", "App", APP_BRAND],
    ["Year", "Label", year.label],
    ...inIndia(["Exchange rate", "₹ per $1", Number(Number(m.fx || 0).toFixed(4))]),
    ...inUsa(["Snapshot", "USA expenses ($)", m.usa]),
    ...inIndia(
      ["Snapshot", "India expenses (₹)", Number(m.indiaInr.toFixed(2))],
      ["Snapshot", "India expenses ($)", Number(m.indiaUsd.toFixed(2))],
    ),
    ["Snapshot", "Zakat ($)", m.zakatUsd],
    ["Snapshot", "Sadaqah ($)", m.sadaqahUsd],
    ["Snapshot", "Mosque ($)", m.mosqueUsd],
    ["Snapshot", "Fitrah ($)", m.fitrahUsd],
    ["Snapshot", "Donations ($)", m.donationsUsd],
    ["Snapshot", "Giving total ($)", m.givingUsd],
    ...[["Savings rate (%)", savingsRate(year)], ["Expense rate (%)", expenseRate(year)], ["Investment rate (%)", investRate(year)], ["Giving rate (%)", givingRate(year)]]
      .filter(([, value]) => value !== null).map(([name, value]) => ["Rates", name, value]),
    ...inUsa(["Snapshot", "USA income ($)", m.usaIncomeUsd], ["Snapshot", "USA net ($)", m.usaSavings]),
    ...inIndia(["Snapshot", "India income ($)", Number(m.incomeUsd.toFixed(2))], ["Snapshot", "India net ($)", m.indiaSavings]),
    ["Snapshot", "Total savings ($)", m.savings],
    ...inIndia(["Investments", "India invest (₹)", m.indiaInvestInr], ["Investments", "India invest ($)", m.indiaInvestUsd]),
    ...inUsa(["Investments", "USA invest ($)", m.usaInvest]),
    ["Investments", "Investments total ($)", m.investPool],
    ["Investments", "Net cash ($)", m.net],
    ...inIndia(["Income", "India income (₹)", Number(m.incomeInr.toFixed(2))], ["Income", "India income ($)", Number(m.incomeUsd.toFixed(2))]),
    ...more.flatMap((country) => {
      const [h, rate] = [homeMetrics(m, country), knownRate(year, country)];
      const [name, sign] = [homeName(country), MONEY.get(currencyOf(country)).symbol.trim()];
      const two = (n) => Number(n.toFixed(2));
      return [
        ...(rate ? [["Exchange rate", `${sign} per $1`, rate]] : []),
        ...[["Income", "income"], ["Snapshot", "expenses"], ["Investments", "invest"]].flatMap(([section, what]) => {
          const [own, dollars] = { income: [h.income, h.incomeUsd], expenses: [h.expense, h.expenseUsd], invest: [h.invest, h.investUsd] }[what];
          return [[section, `${name} ${what} (${sign})`, two(own)], [section, `${name} ${what} ($)`, two(dollars)]];
        }),
        ["Snapshot", `${name} net ($)`, h.savings],
      ];
    }),
  ];

  // The USA and India have their own two columns. Any other country adds the amount as it was typed.
  const own = (country, item) => (more.length ? [MONEY.get(currencyOf(country)).code, Number(item.amount) || 0] : []);
  // Fixed expenses are monthly plans, so they are not part of the totals.
  const lists = [
    ["Expense", "India", "expense", year.items],
    ["Income", "India", "income", year.income],
    ["Investment", "India", "india-invest", year.indiaInvestItems],
    ["Fixed (monthly)", "India", "india-fixed", year.indiaFixed],
    ["Expense", "USA", "usa-expense", year.usaItems],
    ["Income", "USA", "usa-income", year.usaIncome],
    ["Investment", "USA", "usa-invest", year.usaInvestItems],
    // The Fixed page counts the USA's costs by the year and every other country's by the month.
    ["Fixed (yearly)", "USA", "usa-fixed", year.usaFixed],
    ...more.flatMap((country) => [["Expense", "expense"], ["Income", "income"], ["Investment", "invest"], ["Fixed (monthly)", "fixed"]]
      .map(([name, type]) => [name, homeName(country), kindFor(country, type), listFor(year, country, type), country])),
  ];
  const expenses = [
    ["Type", "Country", "Label", "Category", ...inIndia("Amount (₹)"), "Amount ($)", ...(more.length ? ["Currency", "Amount in it"] : [])],
    ...lists.flatMap(([type, country, kind, items, code = country === "India" ? "IN" : "US"]) =>
      (items || []).map((item) => {
        const amt = Number(item.amount) || 0;
        const [rupees, dollars] = code === "IN" ? [amt, amt / m.fx] : [(amt / homeMetrics(m, code).rate) * m.fx, amt / homeMetrics(m, code).rate];
        return [
          type,
          country,
          item.label,
          categoryMeta(kind, item.category, "other", state.customCategories).label,
          ...inIndia(Number(rupees.toFixed(2))),
          Number(dollars.toFixed(2)),
          ...own(code, item),
        ];
      })
    ),
  ];

  const categories = [
    ["Category", "Amount (₹)", "Share"],
    ...cats.map((c) => [categoryMeta("expense", c.id, "other", state.customCategories).label, Number(c.amount.toFixed(2)), c.share]),
  ];

  const topItems = [
    ["#", "Item", "Category", "Amount (₹)", "Share"],
    ...drivers.map((d, i) => [
      i + 1,
      d.label,
      categoryMeta("expense", d.categoryId, "other", state.customCategories).label,
      Number(d.amount.toFixed(2)),
      d.share,
    ]),
  ];

  const yoy = [
    [
      "Year",
      ...inUsa("USA ($)"),
      ...inIndia("India ($)"),
      ...more.map((x) => `${homeName(x)} ($)`),
      "Zakat ($)",
      "Sadaqah ($)",
      "Savings ($)",
      "Investments ($)",
      "Net ($)",
    ],
    ...compare.map((c) => [
      c.y,
      ...inUsa(c.usa),
      ...inIndia(Number(c.indiaUsd.toFixed(2))),
      ...more.map((x) => Number(homeMetrics(c, x).expenseUsd.toFixed(2))),
      c.zakatUsd,
      c.sadaqahUsd,
      c.savings,
      c.investPool,
      c.net,
    ]),
  ];

  /** The same two lists for the USA and every other country, in its own money. */
  const others = [...(year.usaItems?.length ? ["US"] : []), ...more].map((country) => {
    const sign = MONEY.get(currencyOf(country)).symbol.trim();
    const named = (id) => categoryMeta(kindFor(country, "expense"), id, "other", state.customCategories).label;
    return {
      name: homeName(country),
      categories: [["Category", `Amount (${sign})`, "Share"], ...categoryBreakdown(year, country, state.customCategories).map((c) => [named(c.id), Number(c.amount.toFixed(2)), c.share])],
      topItems: [["#", "Item", "Category", `Amount (${sign})`, "Share"], ...topDrivers(year, 20, country).map((d, i) => [i + 1, d.label, named(d.categoryId), Number(d.amount.toFixed(2)), d.share])],
    };
  });

  // Sums of typed amounts carry binary crumbs (3114.5600000000004): every figure leaves as money, rates as rates.
  const tidy = (rows) => rows.map((row) => row.map((cell) => (typeof cell === "number" && Number.isFinite(cell) ? Number(cell.toFixed(row[0] === "Exchange rate" ? 4 : 2)) : cell)));
  return {
    summary: tidy(summary), expenses: tidy(expenses), categories: tidy(categories), topItems: tidy(topItems), yoy: tidy(yoy), year, india,
    others: others.map((o) => ({ ...o, categories: tidy(o.categories), topItems: tidy(o.topItems) })),
  };
}

/** Multi-section CSV (Excel-friendly). */
export function buildCsvExport(state, yearId) {
  const t = buildExportTables(state, yearId);
  const blocks = [
    ["# Summary"],
    ...t.summary,
    [],
    ["# Transactions"],
    ...t.expenses,
    [],
    ...(t.india ? [["# Category mix"], ...t.categories, [], ["# Top India transactions"], ...t.topItems, []] : []),
    ...t.others.flatMap((x) => [[`# Category mix, ${x.name}`], ...x.categories, [], [`# Top ${x.name} items`], ...x.topItems, []]),
    ["# Year comparison (USD)"],
    ...t.yoy,
  ];
  // The mark at the start tells Excel the file is UTF-8; without it ₹ opens as "â‚¹".
  return `\uFEFF${rowsToCsv(blocks)}`;
}

/** The workbook's sheets as [name, rows] pairs. */
export function buildExcelSheets(state, yearId) {
  const t = buildExportTables(state, yearId);
  return [
    ["Summary", t.summary],
    ["Transactions", t.expenses],
    ...(t.india ? [["Categories", t.categories], ["Top items", t.topItems]] : []),
    ...t.others.flatMap((x) => [[`Categories ${x.name}`.slice(0, 31), x.categories], [`Top ${x.name}`.slice(0, 31), x.topItems]]),
    ["Year comparison", t.yoy],
    // Last, so people see their figures first; Barakah reads this page to bring the year back in.
    yearData(state, yearId),
  ];
}

/**
 * All of Barakah in one workbook: each year's summary and transactions, the person's Daily as a
 * table any app can read, and the data page that brings it all back in.
 * @param {object} state the ledger
 * @param {{ book?: object|null, rows?: (string|number)[][] }} daily the Daily book and its table rows
 */
export function buildWholeSheets(state, { book = null, rows = [] } = {}) {
  const ids = Object.keys(state.years).sort();
  const about = [
    ["Barakah", "Everything in one file"],
    ["Made", new Date().toISOString().slice(0, 10)],
    ["Years", ids.join(", ")],
    ["Daily transactions", book ? book.entries.length : 0],
    ["To bring it back", "Open Barakah, then Reports and backup, then Import, and choose this file."],
    ["Keep it safe", "Anyone with this file can read it. Keep it somewhere private, or use Share securely."],
  ];
  const years = ids.flatMap((id) => {
    const t = buildExportTables(state, id);
    return [[`${id} Summary`, t.summary], [`${id} Transactions`, t.expenses]];
  });
  return [["About", about], ...years, ...(book && rows.length ? [["Daily", rows]] : []), wholeData(state, book)];
}

/** Compact HTML preview for CSV / Excel export studio pane. */
export function buildSheetPreviewHtml(state, yearId, kind = "csv") {
  const t = buildExportTables(state, yearId);
  const categories = (t.india ? t.categories : t.others[0]?.categories) || [];
  const sections =
    kind === "excel"
      ? [
          ["Summary", t.summary],
          ["Transactions", t.expenses.slice(0, 9)],
          ["Categories", categories],
          ["Year comparison", t.yoy],
        ]
      : [
          ["Summary", t.summary.slice(0, 10)],
          ["Transactions", t.expenses.slice(0, 8)],
          ["Category mix", categories.slice(0, 8)],
          ["Year comparison", t.yoy],
        ];

  const cellText = (c) => {
    if (typeof c === "number" && Number.isFinite(c)) {
      const rounded = Math.abs(c) >= 1000 ? c.toFixed(2) : Number(c.toPrecision(8));
      return String(rounded);
    }
    return String(c ?? "");
  };
  const blocks = sections
    .map(([title, rows]) => {
      if (!rows?.length) return "";
      const head = rows[0] || [];
      const body = rows.slice(1, 8);
      const colCount = Math.max(head.length, ...body.map((r) => r.length), 1);
      const wide = colCount >= 5 ? "1" : "0";
      const thead = `<thead><tr>${head
        .map((c) => `<th scope="col">${xmlEscape(c)}</th>`)
        .join("")}</tr></thead>`;
      const tbody = `<tbody>${body
        .map((row) => {
          const cells = Array.from({ length: colCount }, (_, i) => row[i]);
          return `<tr>${cells
            .map((c) => `<td>${xmlEscape(cellText(c))}</td>`)
            .join("")}</tr>`;
        })
        .join("")}</tbody>`;
      return `<section class="sheet-block"><h4>${xmlEscape(title)}</h4><div class="sheet-table-scroll" tabindex="0" role="region" aria-label="${xmlEscape(title)} table (scroll sideways for more columns)"><table data-cols="${colCount}" data-wide="${wide}">${thead}${tbody}</table></div></section>`;
    })
    .join("");

  return `<div class="sheet-preview-inner" data-sheet-kind="${xmlEscape(kind)}">${blocks}</div>`;
}

export function downloadBlob(content, filename, mime) {
  const blob =
    content instanceof Blob
      ? content
      : new Blob([content], { type: mime || "application/octet-stream" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  // Firefox and Safari may still be reading a large file: let it finish before the copy is let go.
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}
