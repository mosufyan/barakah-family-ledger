/**
 * What is inside every file the yearly "Reports and backup" page makes: the figures, the money
 * signs, the page breaks of the PDF, and that a locked backup opens again.
 * The household here is made up and never saved: the ledger the page loads is handed to it by the
 * test, and anything the page tries to save is kept by the test instead of the server.
 */
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LEDGER } from "./household.js";
import { expect, openApp, openPlace, openTab, signedIn } from "./fixtures.js";
import { pdfPages } from "./pdfText.js";
import { openBackup, readBackup } from "../src/backupLock.js";
import { readData } from "../src/barakahData.js";
import { inr, usd } from "../src/calc.js";
import { freshBook } from "../src/daily/book.js";
import { webCipher } from "../src/officeCipher.js";
import { isLocked, openWorkbook } from "../src/officeLock.js";
import { PDF_DENSITY_OPTIONS, buildPdfHtml } from "../src/pdfReport.js";
import { readWorkbook, unzip, utf8 } from "../src/readWorkbook.js";

signedIn.setTimeout(60_000);
const PASSWORD = "a long pass phrase";
const [RUPEES, DIRHAMS] = [92.42, 3.6725];
/** Words a spreadsheet would run as a formula if a file let it. */
const RISKY = ['=HYPERLINK("http://x","y")', "+cmd", "@SUM(1)", "-2+3"];
const BAD = /undefined|NaN|null|Infinity|\d\.\d{5,}|[₹$]-/;

/** Downloads are kept outside the repo, and thrown away afterwards. */
let folder;
signedIn.beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), "barakah-export-contents-"));
});
signedIn.afterAll(async () => {
  await rm(folder, { recursive: true, force: true });
});

const item = (id, label, amount, category = "other") => ({ id, label, amount, category, date: "" });

/** The made-up household with a third country, more spent than earned, and risky labels. */
function threeHomes({ many = 0 } = {}) {
  const ledger = structuredClone(LEDGER);
  ledger.homes = ["US", "IN", "AE"];
  const year = ledger.years["2026"];
  year.rates = { AED: DIRHAMS };
  year.usaItems.push(item("2026-u9", "House deposit", 250000, "housing"), item("2026-u8", RISKY[1], 20.25));
  year.items.push(item("2026-i9", RISKY[0], 431295.47, "shopping"));
  year.indiaInvestItems.push(item("2026-v9", RISKY[2], 1200));
  year.more = {
    AE: {
      expense: [item("2026-a1", "Dubai rent", 48000.55), item("2026-a2", RISKY[3], 120.1)],
      income: [item("2026-a3", "Dubai pay", 20000, "income")],
      invest: [item("2026-a4", "Sukuk", 5000)],
      fixed: [item("2026-a5", "Dubai wifi", 310, "fixed")],
      monthlyInvest: 0,
    },
  };
  // Enough rows, some of them tall, for the PDF to run over many sheets.
  // A label may be 200 letters at most: these are that long, the tallest rows there can be.
  const tall = "with a description as long as a label may be so that it wraps over as many lines of the table as any row ever can and the row is as tall as rows get which is what a page break could cut in two if nothing stopped it".slice(0, 183).replace(/ $/, "s");
  for (let n = 0; n < many; n += 1) {
    const mark = String(n).padStart(3, "0");
    year.items.push(item(`2026-b${mark}`, n % 4 ? `Bazaar B${mark}` : `Bazaar B${mark} ${tall} E${mark}`, 1000.5 + n, "shopping"));
    year.more.AE.expense.push(item(`2026-d${mark}`, n % 3 ? `Souk S${mark}` : `Souk S${mark} ${tall} T${mark}`, 480.55 + n));
  }
  return ledger;
}

/** The page loads `ledger` and its saves stay in the test: the shared household is never touched. */
async function useLedger(page, ledger) {
  const saved = [];
  await page.route("**/api/ledger", async (route) => {
    const method = route.request().method();
    if (method === "PUT") {
      saved.push(route.request().postDataJSON());
      return route.fulfill({ json: { ok: true, updatedAt: new Date().toISOString() } });
    }
    if (method !== "GET") return route.continue();
    const response = await route.fetch();
    return route.fulfill({ response, json: { ...(await response.json()), ledger: saved.at(-1)?.ledger ?? ledger } });
  });
  // An empty Daily of its own, so what other tests add to Daily cannot move these figures.
  const book = freshBook();
  await page.route("**/api/daily**", async (route) => {
    const method = route.request().method();
    if (method === "GET") return route.fulfill({ json: { ok: true, book, updatedAt: "2026-12-01T00:00:00.000Z" } });
    if (method === "PUT") return route.fulfill({ json: { ok: true, updatedAt: new Date().toISOString() } });
    return route.continue();
  });
  return saved;
}

/** What the yearly figures should be, added up here from the typed amounts and nothing else. */
function sums(ledger, id = "2026") {
  const year = ledger.years[id];
  const total = (list) => (list || []).reduce((all, row) => all + row.amount, 0);
  const more = year.more?.AE;
  const uae = more ? { income: total(more.income) / DIRHAMS, expenses: total(more.expense) / DIRHAMS, invest: total(more.invest) / DIRHAMS } : { income: 0, expenses: 0, invest: 0 };
  const usa = { income: total(year.usaIncome), expenses: total(year.usaItems), invest: total(year.usaInvestItems) };
  const india = { income: total(year.income) / RUPEES, expenses: total(year.items) / RUPEES, invest: total(year.indiaInvestItems) / RUPEES };
  const income = usa.income + india.income + uae.income;
  const expenses = usa.expenses + india.expenses + uae.expenses;
  const invest = usa.invest + india.invest + uae.invest;
  // Each country's net is kept to the cent and the total is their sum, so the lines a reader sees add up.
  const cents = (n) => Math.round(n * 100) / 100;
  const savings = cents(cents(usa.income - usa.expenses) + cents(cents(india.income) - cents(india.expenses)) + cents(uae.income - uae.expenses));
  return { usa, india, uae, income, expenses, invest, savings, net: cents(savings - invest), zakat: total(year.items.filter((row) => row.category === "zakat")) / RUPEES };
}

/** The six figures at the top of the Dashboard, as the page words them. */
async function shownOnPage(page) {
  await openTab(page, "dashboard");
  const amount = (words) => page.locator(`.d-row:has(.d-row-words:text-is("${words}")) .d-amount`).first().innerText();
  await expect(page.locator(".d-big strong")).toHaveText(/\d/);
  return {
    income: await amount("Income"), expenses: await amount("Expenses"), savings: await amount("Savings"),
    invest: await amount("Investments"), zakat: await amount("Zakat"), net: await page.locator(".d-big strong").innerText(),
  };
}

/** Opens the export studio from Settings and picks an option, on a phone too, where the options fold away. */
async function openStudio(page) {
  await openPlace(page, "settings/backup");
  await page.locator('[data-action="export-menu"]').click();
  const sheet = page.locator(".export-sheet");
  await expect(sheet).toBeVisible();
  return sheet;
}
async function choose(sheet, name, value) {
  const chip = sheet.locator("label.export-chip", { has: sheet.page().locator(`input[name="${name}"][value="${value}"]`) });
  if (!(await chip.isVisible())) await sheet.locator("[data-export-controls-toggle]").click();
  await chip.click();
  await expect(sheet.locator(`input[name="${name}"][value="${value}"]`)).toBeChecked();
}

/** Downloads one kind of file from the studio into the scratch folder and gives back its bytes. */
async function download(page, kind, name) {
  const sheet = await openStudio(page);
  await choose(sheet, "export-format", kind);
  const go = sheet.locator("[data-export-go]");
  await expect(go).toHaveText(kind === "csv" ? "Download CSV" : "Download Excel");
  const [file] = await Promise.all([page.waitForEvent("download"), go.click()]);
  expect(file.suggestedFilename()).toBe(`barakah-2026.${kind === "csv" ? "csv" : "xlsx"}`);
  const path = join(folder, `${signedIn.info().project.name}-${name}-${file.suggestedFilename()}`);
  await file.saveAs(path);
  await expect(sheet).toHaveCount(0);
  return readFile(path);
}

/** Reads CSV the way a spreadsheet does: quotes, doubled quotes, commas inside quotes. */
function parseCsv(text) {
  const rows = [[""]];
  let quoted = false;
  const add = (letter) => (rows.at(-1)[rows.at(-1).length - 1] += letter);
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted && c === '"' && text[i + 1] === '"') [, i] = [add('"'), i + 1];
    else if (c === '"') quoted = !quoted;
    else if (!quoted && c === ",") rows.at(-1).push("");
    else if (!quoted && c === "\n") rows.push([""]);
    else add(c);
  }
  return rows;
}
/** The CSV's blocks by their "# Name" line. */
function csvSections(rows) {
  const all = new Map();
  let name = "";
  for (const row of rows) {
    if (row.length === 1 && row[0].startsWith("# ")) all.set((name = row[0].slice(2)), []);
    else if (row.some((cell) => cell !== "")) all.get(name).push(row);
  }
  return all;
}

/** Checks one Summary table, whichever file it came from, against the page and the plain sums. */
function checkSummary(rows, ledger, shown) {
  const figure = (field) => {
    const row = rows.find((r) => r[1] === field);
    expect(row, field).toBeTruthy();
    expect(typeof row[2], field).toBe("number");
    return row[2];
  };
  const want = sums(ledger);
  const cents = (n) => Math.round(n * 100) / 100;
  expect(figure("₹ per $1")).toBe(RUPEES);
  expect(figure("USA expenses ($)")).toBe(cents(want.usa.expenses));
  expect(figure("USA income ($)")).toBe(cents(want.usa.income));
  expect(figure("India expenses (₹)")).toBe(cents(want.india.expenses * RUPEES));
  expect(figure("India expenses ($)")).toBe(cents(want.india.expenses));
  expect(figure("India income (₹)")).toBe(cents(want.india.income * RUPEES));
  expect(figure("India invest (₹)")).toBe(cents(want.india.invest * RUPEES));
  expect(figure("USA invest ($)")).toBe(cents(want.usa.invest));
  expect(figure("Zakat ($)")).toBe(cents(want.zakat));
  expect(figure("Total savings ($)")).toBe(cents(want.savings));
  expect(figure("Investments total ($)")).toBe(cents(want.invest));
  expect(figure("Net cash ($)")).toBe(cents(want.net));
  expect(figure("USA net ($)")).toBe(cents(want.usa.income - want.usa.expenses));
  expect(figure("India net ($)")).toBe(cents(cents(want.india.income) - cents(want.india.expenses)));
  if (ledger.years["2026"].more) {
    expect(figure("AED per $1")).toBe(DIRHAMS);
    expect(figure("UAE expenses (AED)")).toBe(cents(want.uae.expenses * DIRHAMS));
    expect(figure("UAE expenses ($)")).toBe(cents(want.uae.expenses));
    expect(figure("UAE income ($)")).toBe(cents(want.uae.income));
    expect(figure("UAE invest ($)")).toBe(cents(want.uae.invest));
    expect(figure("UAE net ($)")).toBe(cents(want.uae.income - want.uae.expenses));
  }
  // The page rounds to whole dollars; the file keeps the cents.
  expect(shown.income).toBe(usd(Math.round(want.income)));
  expect(usd(Math.round(figure("USA expenses ($)") + figure("India expenses ($)") + (want.uae.expenses ? figure("UAE expenses ($)") : 0)))).toBe(shown.expenses);
  expect(usd(Math.round(figure("Total savings ($)")))).toBe(shown.savings);
  expect(usd(Math.round(figure("Investments total ($)")))).toBe(shown.invest);
  expect(usd(Math.round(figure("Zakat ($)")))).toBe(shown.zakat);
  expect(usd(Math.round(figure("Net cash ($)")))).toBe(shown.net);
}

/** Every typed line of the year is in the Transactions table once, with its own amount. */
function checkTransactions(rows, ledger) {
  const year = ledger.years["2026"];
  const more = year.more?.AE;
  const lists = [
    ["Expense", "India", year.items, RUPEES], ["Income", "India", year.income, RUPEES], ["Investment", "India", year.indiaInvestItems, RUPEES], ["Fixed (monthly)", "India", year.indiaFixed, RUPEES],
    ["Expense", "USA", year.usaItems, 1], ["Income", "USA", year.usaIncome, 1], ["Investment", "USA", year.usaInvestItems, 1], ["Fixed (yearly)", "USA", year.usaFixed, 1],
    ...(more ? [["Expense", "UAE", more.expense, DIRHAMS], ["Income", "UAE", more.income, DIRHAMS], ["Investment", "UAE", more.invest, DIRHAMS], ["Fixed (monthly)", "UAE", more.fixed, DIRHAMS]] : []),
  ];
  const cents = (n) => Math.round(n * 100) / 100;
  expect(rows[0].slice(0, 6)).toEqual(["Type", "Country", "Label", "Category", "Amount (₹)", "Amount ($)"]);
  expect(rows.length - 1).toBe(lists.reduce((n, [, , list]) => n + list.length, 0));
  for (const [type, country, list, rate] of lists) {
    for (const typed of list) {
      const row = rows.find((r) => r[0] === type && r[1] === country && String(r[2]).replace(/^'/, "") === typed.label);
      expect(row, `${type} ${country} ${typed.label}`).toBeTruthy();
      expect(row[5]).toBe(cents(typed.amount / rate));
      expect(row[4]).toBe(cents((typed.amount / rate) * RUPEES));
      if (more) expect(row.slice(6)).toEqual([{ India: "INR", USA: "USD", UAE: "AED" }[country], typed.amount]);
    }
  }
}

/** The year comparison has each year's own sums. */
function checkYears(rows, ledger) {
  const cents = (n) => Math.round(n * 100) / 100;
  expect(rows.slice(1).map((r) => String(r[0]))).toEqual(["2024", "2025", "2026"]);
  const at = (name) => rows[0].indexOf(name);
  for (const row of rows.slice(1)) {
    const want = sums(ledger, String(row[0]));
    expect(row[at("USA ($)")]).toBe(cents(want.usa.expenses));
    expect(row[at("India ($)")]).toBe(cents(want.india.expenses));
    expect(row[at("Savings ($)")]).toBe(cents(want.savings));
    expect(row[at("Investments ($)")]).toBe(cents(want.invest));
    expect(row[at("Net ($)")]).toBe(cents(want.net));
    if (at("UAE ($)") > 0) expect(row[at("UAE ($)")]).toBe(cents(want.uae.expenses));
  }
}

/** CSV cells as a spreadsheet types them: a plain number is a number, anything else is words. */
const typed = (rows) => rows.map((row) => row.map((cell) => (/^-?\d+(\.\d+)?$/.test(cell) ? Number(cell) : cell)));

function checkCsv(bytes, ledger, shown) {
  // The mark that tells Excel this is UTF-8, so ₹ does not open as "â‚¹".
  expect(bytes.subarray(0, 3).toString("hex")).toBe("efbbbf");
  const text = bytes.toString("utf8").slice(1);
  expect(text).not.toMatch(BAD);
  const raw = parseCsv(text);
  // Nothing a spreadsheet would run: a cell may start with a sign only when it is a plain number.
  for (const cell of raw.flat()) if (/^[=+\-@\t\r]/.test(cell)) expect(cell).toMatch(/^-\d+(\.\d{1,2})?$/);
  const parts = csvSections(typed(raw));
  expect([...parts.keys()].slice(0, 2)).toEqual(["Summary", "Transactions"]);
  expect(parts.has("Year comparison (USD)")).toBe(true);
  checkSummary(parts.get("Summary"), ledger, shown);
  checkTransactions(parts.get("Transactions"), ledger);
  checkYears(parts.get("Year comparison (USD)"), ledger);
  return { text, parts };
}

function checkExcel(bytes, ledger, shown) {
  expect(bytes.subarray(0, 4).toString("hex")).toBe("504b0304");
  const pages = readWorkbook(bytes);
  const page = (name) => pages.find(([n]) => n === name)[1];
  expect(pages.map(([n]) => n).slice(0, 4)).toEqual(["Summary", "Transactions", "Categories", "Top items"]);
  expect(pages.at(-1)[0]).toBe("Barakah data");
  checkSummary(page("Summary"), ledger, shown);
  checkTransactions(page("Transactions"), ledger);
  checkYears(page("Year comparison"), ledger);
  for (const [name, rows] of pages.slice(0, -1)) expect(JSON.stringify(rows), name).not.toMatch(BAD);
  // No cell holds a formula: words are inline text, and only numbers are bare.
  for (const [name, open] of unzip(bytes)) {
    if (!name.startsWith("xl/worksheets/")) continue;
    const xml = utf8(open());
    expect(xml).not.toMatch(/<f[\s>/]/);
    for (const [, attrs, inner] of xml.matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) if (!/t="inlineStr"/.test(attrs)) expect(inner).toMatch(/^<v>-?\d+(\.\d{1,4})?<\/v>$/);
  }
  // The last page brings the year back exactly as it was typed.
  const back = readData(pages);
  expect(back.kind).toBe("year");
  const lines = (year) => [year.items, year.income, year.usaItems, year.usaIncome, year.indiaInvestItems, year.usaInvestItems, year.indiaFixed, year.usaFixed, ...Object.values(year.more?.AE ?? {}).filter(Array.isArray)].flat().map((row) => [row.id, row.label, row.amount]);
  expect(lines(back.ledger.years["2026"])).toEqual(lines(ledger.years["2026"]));
  return pages;
}

signedIn("the CSV and Excel files hold the figures the page shows", async ({ page }) => {
  await useLedger(page, LEDGER);
  await openApp(page);
  const shown = await shownOnPage(page);
  expect(shown.net).toBe(usd(Math.round(sums(LEDGER).net)));

  const { parts } = checkCsv(await download(page, "csv", "plain"), LEDGER, shown);
  // The category shares of India's spending add up to all of it.
  const mix = parts.get("Category mix");
  expect(mix.slice(1).reduce((all, row) => all + row[1], 0)).toBeCloseTo(sums(LEDGER).india.expenses * RUPEES, 2);
  expect(mix.slice(1).reduce((all, row) => all + parseFloat(row[2]), 0)).toBeCloseTo(100, 0);
  expect(parts.get("Top India transactions")[1].slice(1, 4)).toEqual(["Flights home for the whole family with a very long description", "Travel & visa", 412345.5]);

  // And so do the USA's, in dollars.
  const usa = parts.get("Category mix, USA");
  expect(usa[0]).toEqual(["Category", "Amount ($)", "Share"]);
  expect(usa.slice(1).reduce((all, row) => all + row[1], 0)).toBeCloseTo(sums(LEDGER).usa.expenses, 2);

  const pages = checkExcel(await download(page, "excel", "plain"), LEDGER, shown);
  // Both files say the same thing, cell for cell.
  const cells = (rows) => rows.map((row) => row.map(String));
  expect(cells(pages[0][1])).toEqual(cells(parts.get("Summary")));
  expect(cells(pages[1][1])).toEqual(cells(parts.get("Transactions")));
  expect(cells(pages.find(([n]) => n === "Categories")[1])).toEqual(cells(mix));
});

signedIn("three countries, a year in the red and formula-like labels come out right in CSV and Excel", async ({ page }) => {
  const ledger = threeHomes();
  await useLedger(page, ledger);
  await openApp(page);
  const shown = await shownOnPage(page);
  // More was spent than earned: the page says so with the minus before the dollar sign.
  expect(shown.savings).toMatch(/^-\$[\d,]+$/);

  const csv = await download(page, "csv", "three");
  const { text, parts } = checkCsv(csv, ledger, shown);
  // A negative figure is a number in the file, not words with a quote mark in front.
  expect(text).toMatch(/\nSnapshot,Total savings \(\$\),-\d+(\.\d{1,2})?\n/);
  expect(text).toMatch(/\nInvestments,Net cash \(\$\),-\d+(\.\d{1,2})?\n/);
  expect(text).not.toMatch(/'-\d+(\.\d+)?"/);
  // Typed words that look like a formula get a quote mark in front, so nothing runs.
  const labels = parts.get("Transactions").map((row) => row[2]);
  for (const risky of RISKY) expect(labels).toContain(`'${risky}`);
  // The third country has its own tables, in its own money.
  expect(parts.get("Category mix, UAE")[0]).toEqual(["Category", "Amount (AED)", "Share"]);
  expect(parts.get("Top UAE items")[1].slice(1, 4)).toEqual(["Dubai rent", "Other", 48000.55]);
  expect(parts.get("Year comparison (USD)")[0]).toContain("UAE ($)");
  // The largest amount keeps its cents; grouping is for people, not for a file a spreadsheet reads.
  expect(text).toContain(`,431295.47,${(431295.47 / RUPEES).toFixed(2)},INR,431295.47`);

  const pages = checkExcel(await download(page, "excel", "three"), ledger, shown);
  expect(pages.map(([n]) => n)).toEqual(["Summary", "Transactions", "Categories", "Top items", "Categories USA", "Top USA", "Categories UAE", "Top UAE", "Year comparison", "Barakah data"]);
  // In Excel the words are kept exactly as typed, as text.
  const words = pages[1][1].map((row) => row[2]);
  for (const risky of RISKY) expect(words).toContain(risky);
  expect(pages[0][1].find((row) => row[1] === "Total savings ($)")[2]).toBeLessThan(0);
});

/** Hands back what the page gave the browser's print window: the report's words, rows and styles. */
async function printedReport(page, go) {
  await page.evaluate(() => {
    const take = (frame) => () => {
      const doc = frame.contentDocument;
      const plain = doc.body.cloneNode(true);
      plain.querySelectorAll("svg").forEach((svg) => svg.remove());
      // Words of neighbouring cells stay apart, as they are on paper.
      const text = (el) => {
        const walk = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        const parts = [];
        while (walk.nextNode()) parts.push(walk.currentNode.nodeValue);
        return parts.join(" ").replace(/\s+/g, " ").trim();
      };
      window.printed = {
        html: doc.documentElement.outerHTML,
        css: [...doc.adoptedStyleSheets].flatMap((sheet) => [...sheet.cssRules].map((rule) => rule.cssText)).join("\n"),
        words: text(plain),
        headings: [...plain.querySelectorAll("h2, h3")].map(text),
        heads: [...plain.querySelectorAll("thead")].map(text),
        stats: [...plain.querySelectorAll(".stat")].map((stat) => [text(stat.querySelector(".l")), text(stat.querySelector(".v"))]),
        tables: [...plain.querySelectorAll(".block, .chart-card")].filter((block) => block.querySelector(":scope > h2, :scope > h3") && block.querySelector("table"))
          .map((block) => [text(block.querySelector("h2, h3")), [...block.querySelectorAll("tbody tr")].map((row) => [...row.cells].map(text))]),
      };
    };
    new MutationObserver(() => {
      const frame = document.querySelector('iframe[title="Barakah PDF print"]');
      // Each time the frame loads its window is new, so the print window is replaced each time.
      if (frame && !frame.dataset.watched) frame.addEventListener("load", () => (frame.contentWindow.print = take(frame)));
      if (frame) frame.dataset.watched = "1";
    }).observe(document.body, { childList: true });
  });
  await go();
  await expect.poll(() => page.evaluate(() => Boolean(window.printed))).toBe(true);
  return page.evaluate(() => window.printed);
}

signedIn("the PDF report has the right figures, rupees grouped the Indian way, and clean page breaks", async ({ page, browser }) => {
  const ledger = threeHomes({ many: 48 });
  expect(ledger.years["2026"].items.at(-4).label).toHaveLength(200);
  const want = sums(ledger);
  await useLedger(page, ledger);
  await openApp(page);
  const shown = await shownOnPage(page);
  const sheet = await openStudio(page);
  await choose(sheet, "export-currency", "INR");
  if (!(await sheet.locator('[data-pdf-preset="full"]').isVisible())) await sheet.locator("[data-export-controls-toggle]").click();
  await sheet.locator('[data-pdf-preset="full"]').click();
  await expect(sheet.locator('[data-pdf-section="ledger"]')).toBeChecked();
  const go = sheet.locator("[data-export-go]");
  await expect(go).toHaveText("Generate / Print PDF");
  const report = await printedReport(page, () => go.click());

  // The words: nothing broken, and every rupee amount grouped 3 then 2s with no decimals or exactly two.
  expect(report.words).not.toMatch(BAD);
  const rupees = report.words.match(/-?₹[\d,.]*\d/g);
  expect(rupees.length).toBeGreaterThan(200);
  for (const amount of rupees) expect(amount).toMatch(/^-?₹(\d{1,2},)*\d{1,3}(\.\d\d)?$/);
  expect(report.words).toContain("₹4,31,295.47");
  expect(report.words).toContain("Exchange rate ₹92.42 for $1");

  // The headline figures are the plain sums, and the same as the page shows in whole dollars.
  const stat = Object.fromEntries(report.stats.map(([label, value]) => [label, value.split(" ")[0]]));
  expect(stat).toMatchObject({
    "Total income": inr(want.income * RUPEES), "Total expenses": inr(want.expenses * RUPEES), "Total savings": inr(want.savings * RUPEES),
    "Total investments": inr(want.invest * RUPEES), "Total zakat": inr(want.zakat * RUPEES), "Net cash": inr(want.net * RUPEES),
  });
  expect(stat["Total savings"]).toMatch(/^-₹/);
  const dollars = (words) => usd(Math.round(Number(words.replace(/[₹,]/g, "")) / RUPEES));
  expect([dollars(stat["Total income"]), dollars(stat["Total expenses"]), dollars(stat["Total savings"]), dollars(stat["Total investments"]), dollars(stat["Net cash"])])
    .toEqual([shown.income, shown.expenses, shown.savings, shown.invest, shown.net]);

  // Every typed line is listed once, each country's in the money chosen.
  const table = (name) => report.tables.find(([heading]) => heading.startsWith(name))?.[1];
  const year = ledger.years["2026"];
  const listed = (name, list, rate, column) => {
    const rows = table(name);
    expect(rows, name).toBeTruthy();
    expect(rows.length, name).toBe(list.length);
    for (const typedRow of list) expect(rows.find((row) => row[0] === typedRow.label)?.[column], `${name}: ${typedRow.label}`).toBe(inr((typedRow.amount / rate) * RUPEES));
  };
  listed("All India expenses", year.items, RUPEES, 2);
  listed("India income", year.income, RUPEES, 1);
  listed("USA expenses", year.usaItems, 1, 2);
  listed("USA income", year.usaIncome, 1, 1);
  listed("UAE expenses", year.more.AE.expense, DIRHAMS, 2);
  listed("UAE income", year.more.AE.income, DIRHAMS, 1);
  listed("India investments", year.indiaInvestItems, RUPEES, 1);
  listed("USA investments", year.usaInvestItems, 1, 1);
  listed("UAE investments", year.more.AE.invest, DIRHAMS, 1);
  // The USA's fixed costs are by the year, every other country's by the month.
  expect(table("USA fixed yearly")).toEqual([["Internet", inr((70 / 12) * RUPEES), inr(70 * RUPEES)]]);
  expect(table("India fixed monthly")).toEqual([["House maintenance", "₹2,850", "₹34,200"]]);
  expect(table("UAE fixed monthly")).toEqual([["Dubai wifi", inr((310 / DIRHAMS) * RUPEES), inr(((310 * 12) / DIRHAMS) * RUPEES)]]);
  // Typed words that look like a formula are only ever words here.
  for (const risky of RISKY) expect(report.words).toContain(risky);

  // Printed for real, as A4 sheets, in a page of its own.
  const context = await browser.newContext();
  const paper = await context.newPage();
  await paper.setContent(report.html.replace("</head>", `<style>${report.css}</style></head>`));
  const pdf = await paper.pdf({ preferCSSPageSize: true, printBackground: true, path: join(folder, `${signedIn.info().project.name}-report.pdf`) });
  await context.close();
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  const sheets = pdfPages(pdf);
  expect(sheets.length).toBeGreaterThan(8);
  const squash = (words) => words.replace(/\s+/g, "").toUpperCase();
  const where = (mark) => sheets.flatMap((one, n) => (one.lines.some((line) => squash(line.text).includes(mark)) ? [n] : []));
  // The rupee sign and the grouping reach the paper.
  expect(where("₹4,31,295.47").length).toBeGreaterThan(0);
  expect(sheets.map((one) => one.lines.map((line) => line.text).join("\n")).join("\n")).not.toMatch(/undefined|NaN|null|Infinity/);

  // No row is cut in two: a tall row's first and last words, and its amount, are on one sheet.
  let tallRows = 0;
  for (const [start, end, list, rate] of [["B", "E", year.items, RUPEES], ["S", "T", year.more.AE.expense, DIRHAMS]]) {
    for (const row of list) {
      const mark = /[BS](\d{3})/.exec(row.label)?.[1];
      if (!mark || !row.label.includes(`${end}${mark}`)) continue;
      tallRows += 1;
      const amount = squash(inr((row.amount / rate) * RUPEES));
      // The first 12 of India's are also in the top list of the charts page, so a mark may be on two sheets. The biggest of each
      // category is on "Each country" as well, in whole rupees as on the Dashboard.
      const whole = squash(`₹${Math.round((row.amount / rate) * RUPEES).toLocaleString("en-IN")}`);
      const [first, last, money] = [where(`${start}${mark}WITH`), where(`${end}${mark}`), [...where(amount), ...where(whole)]];
      expect(first.length, row.label).toBeGreaterThan(0);
      expect(last, row.label).toEqual(first);
      for (const n of first) expect(money, row.label).toContain(n);
    }
  }
  expect(tallRows).toBe(12 + 16);

  // No heading is left alone at the foot of a sheet, with or without its table's header row.
  const heads = new Set([...report.headings, ...report.heads].map(squash));
  expect(sheets.filter((one) => one.lines.some((line) => heads.has(squash(line.text)))).length).toBeGreaterThan(5);
  for (const [n, one] of sheets.entries()) {
    expect(one.lines.length, `sheet ${n + 1} is not empty`).toBeGreaterThan(0);
    expect(heads.has(squash(one.lines.at(-1).text)), `sheet ${n + 1} ends with "${one.lines.at(-1).text}"`).toBe(false);
    // Nothing is printed past the foot of the sheet or above its head.
    for (const line of one.lines) expect(line.y > 20 && line.y < one.height - 20, `sheet ${n + 1}: ${line.text}`).toBe(true);
  }
});

signedIn("no layout of the PDF leaves a heading alone at the foot of a sheet, however long the lists are", async ({ browser }) => {
  const context = await browser.newContext();
  const paper = await context.newPage();
  const squash = (words) => words.replace(/&amp;/g, "&").replace(/<[^>]+>/g, "").replace(/\s+/g, "").toUpperCase();
  let printed = 0;
  for (const [density] of PDF_DENSITY_OPTIONS) {
    for (const many of [0, 9, 23, 37]) {
      // The longest lists also go out as every year at once, with the comparison page.
      const html = buildPdfHtml(threeHomes({ many }), { scope: many === 37 ? "all" : "latest", yearId: "2026", currency: "INR", density });
      const heads = new Set([...html.matchAll(/<h[23][^>]*>([^]*?)<\/h[23]>/g), ...html.matchAll(/<thead>([^]*?)<\/thead>/g)].map((found) => squash(found[1])));
      await paper.setContent(html);
      const sheets = pdfPages(await paper.pdf({ preferCSSPageSize: true, printBackground: true }));
      expect(sheets.length, `${density} ${many}`).toBeGreaterThan(many === 37 ? 12 : 4);
      for (const [n, one] of sheets.entries()) {
        const last = one.lines.at(-1)?.text ?? "";
        expect(last, `${density}, ${many} more rows: sheet ${n + 1} is empty`).not.toBe("");
        expect(heads.has(squash(last)), `${density}, ${many} more rows: sheet ${n + 1} ends with "${last}"`).toBe(false);
      }
      printed += 1;
    }
  }
  expect(printed).toBe(20);
  await context.close();
});

/** Saves "Everything" from Settings as one kind of locked file, and gives back the download. */
async function saveEverything(page, kind) {
  await openPlace(page, "settings/backup");
  await page.getByRole("button", { name: "Everything", exact: true }).click();
  const dialog = page.locator("dialog.secure-share");
  await dialog.getByRole("radio", { name: new RegExp(kind) }).check();
  await dialog.getByLabel("Password for this file").fill(PASSWORD);
  await dialog.getByLabel("The same password again").fill(PASSWORD);
  const [file] = await Promise.all([page.waitForEvent("download"), dialog.getByRole("button", { name: "Export" }).click()]);
  await expect(dialog).toHaveCount(0);
  const path = join(folder, `${signedIn.info().project.name}-${file.suggestedFilename()}`);
  await file.saveAs(path);
  return { name: file.suggestedFilename(), bytes: await readFile(path) };
}

const amounts = (ledger) => Object.fromEntries(Object.entries(ledger.years).map(([id, year]) => [id, [year.items, year.income, year.usaItems, year.usaIncome, year.indiaInvestItems, year.usaInvestItems, year.indiaFixed, year.usaFixed, ...Object.values(year.more?.AE ?? {}).filter(Array.isArray)].flat().map((row) => [row.id, row.label, row.amount])]));

signedIn("a locked Barakah backup holds every year, opens with its password only, and comes back whole", async ({ page }) => {
  const ledger = threeHomes();
  const saved = await useLedger(page, ledger);
  await openApp(page);
  const { name, bytes } = await saveEverything(page, "Locked Barakah file");
  const text = bytes.toString("utf8");
  // Nothing of the household can be read in the file.
  for (const word of ["Dubai", "Salary", "years", "431295", "HYPERLINK"]) expect(text).not.toContain(word);
  const { locked } = readBackup(text);
  await expect(openBackup(locked, "not the password")).rejects.toThrow("That password does not open this backup");
  await expect(openBackup(locked, PASSWORD.toUpperCase())).rejects.toThrow("That password does not open this backup");
  const inside = await openBackup(locked, PASSWORD);
  expect(amounts(inside.ledger)).toEqual(amounts(ledger));
  expect(inside.ledger.years["2026"].rates).toEqual({ AED: DIRHAMS });
  expect(inside.ledger.homes).toEqual(["US", "IN", "AE"]);
  // A file someone changed does not open at all.
  const changed = { ...locked, data: locked.data.slice(0, 40) + (locked.data[40] === "A" ? "B" : "A") + locked.data.slice(41) };
  await expect(openBackup(changed, PASSWORD)).rejects.toThrow("or the file is damaged");

  // Through the app's own import: the wrong password is refused, the right one brings every figure back.
  const before = saved.length;
  await page.locator('[data-action="restore"]').setInputFiles({ name, mimeType: "application/json", buffer: bytes });
  const dialog = page.locator("dialog.secure-share");
  await dialog.getByLabel("Password for this file").fill("not the password");
  await dialog.getByRole("button", { name: "Open" }).click();
  await expect(dialog.getByRole("alert")).toContainText("does not open this backup");
  expect(saved.length).toBe(before);
  await dialog.getByLabel("Password for this file").fill(PASSWORD);
  await dialog.getByRole("button", { name: "Open" }).click();
  await expect(dialog.getByText("2024, 2025, 2026", { exact: false })).toBeVisible();
  const box = dialog.locator('[name="ledger"]');
  if (!(await box.isChecked())) await box.check();
  await dialog.getByRole("button", { name: "Replace" }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => saved.length).toBeGreaterThan(before);
  expect(amounts(saved.at(-1).ledger)).toEqual(amounts(ledger));
  // And the page shows the same figures it did.
  expect((await shownOnPage(page)).net).toBe(usd(Math.round(sums(ledger).net)));
});

signedIn("a locked Excel backup holds the same figures as the year's own file, and only its password opens it", async ({ page }) => {
  const ledger = threeHomes();
  const saved = await useLedger(page, ledger);
  await openApp(page);
  const shown = await shownOnPage(page);
  const { name, bytes } = await saveEverything(page, "Locked Excel");
  expect(name).toMatch(/^Barakah locked \d{4}-\d\d-\d\d\.xlsx$/);
  expect(isLocked(bytes)).toBe(true);
  for (const word of ["Dubai", "Salary", "Barakah data", "HYPERLINK"]) expect(bytes.includes(Buffer.from(word))).toBe(false);
  await expect(openWorkbook(bytes, "not the password", webCipher)).rejects.toThrow("That password is not right for this file.");
  const pages = readWorkbook(await openWorkbook(bytes, PASSWORD, webCipher));
  const names = pages.map(([n]) => n);
  expect(names).toEqual(["About", "2024 Summary", "2024 Transactions", "2025 Summary", "2025 Transactions", "2026 Summary", "2026 Transactions", "Daily", "Barakah data"]);
  const page2026 = (what) => pages.find(([n]) => n === `2026 ${what}`)[1];
  checkSummary(page2026("Summary"), ledger, shown);
  checkTransactions(page2026("Transactions"), ledger);
  for (const [n, rows] of pages.slice(0, -1)) expect(JSON.stringify(rows), n).not.toMatch(BAD);
  const back = readData(pages);
  expect(back.kind).toBe("whole");
  expect(amounts(back.ledger)).toEqual(amounts(ledger));

  // Through the app's own import.
  await page.locator('[data-action="restore"]').setInputFiles({ name, mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: bytes });
  const dialog = page.locator("dialog.secure-share");
  await dialog.getByLabel("Password for this file").fill("not the password");
  await dialog.getByRole("button", { name: "Open" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("That password is not right for this file.");
  await dialog.getByLabel("Password for this file").fill(PASSWORD);
  await dialog.getByRole("button", { name: "Open" }).click();
  for (const id of ["2024", "2025", "2026"]) await expect(dialog.getByRole("checkbox", { name: new RegExp(id) })).toBeVisible();
  const before = saved.length;
  await dialog.getByRole("checkbox", { name: /2026/ }).check();
  await dialog.getByRole("button", { name: "Bring in" }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => saved.length).toBeGreaterThan(before);
  expect(amounts(saved.at(-1).ledger)).toEqual(amounts(ledger));
});
