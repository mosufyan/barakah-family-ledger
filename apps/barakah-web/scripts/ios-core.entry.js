/**
 * The calculations the iPhone app runs, so its totals and edits match the website.
 * Bundled by scripts/build-ios-core.mjs into apps/barakah-ios.
 * Values cross into Swift as JSON text.
 */
import { fromWhere, linesTogether } from "../src/together.js";
import { categorySections, compareWords, linePeriod, lineSymbol, lineTitle, looseWords, yearCompare } from "../src/yearList.js";
import { periodName } from "../src/daily/send.js";
import { applyWriteIntent, txnListForKind } from "../lib/assistant/ledgerWrite.js";
import { writeRiskForIntent } from "../src/assistant/confirmCard.js";
import { moneyIn } from "../src/calc.js";
import { VOICE_LOCALE_IDS, listPublicVoiceLocales } from "../lib/assistant/voiceLocales.js";
import { categoriesForKind, categoryMeta, guessCategoryForKind, OFFERED_BUCKETS } from "../src/categories.js";
import { dashboardFigures, ratesLine, ratesPage, rateWords, SEARCH_RATES_OVER, totalFigures } from "../src/figures.js";
import { GOLD_KARATS, isMetalZakatCategory, metalFinalAmount, percentOfLiveRate, rateForKarat, zakatMetal } from "../src/metals.js";
import { buildCsvExport, buildExcelSheets, buildWholeSheets } from "../src/exportFormats.js";
import { bringYears, importPlan, readData } from "../src/barakahData.js";
import { pageAsCsv, readWorkbook } from "../src/readWorkbook.js";
import { fromB64, lockWorkbook, openWorkbook, toB64 } from "../src/officeLock.js";
import { tableRows } from "../src/daily/table.js";
import { activityList } from "../src/activity.js";
import { filterNewTxnLines, formatTxnDate, normalizeState, nowTimestamp, pushAudit, txnLineDate } from "../src/model.js";
import { buildPdfHtml } from "../src/pdfReport.js";
import { reportFigures, reportPage, reportPicture, reportSheets, spanName } from "../src/daily/report.js";
import { MONEY, countryName, currencyOf, flagOf } from "../src/countries.js";
import { MOST_HOMES, currenciesOf, fixedRates, homeName, homesOf, inHome, isHome, kindFor, kindParts, listFor, rateFor, rateIn, setListFor, targetFor, yearsWith } from "../src/homes.js";
import { pickedWallets, sharedWorth } from "../src/daily/familyInvest.js";
import { addPickedInvestments, canPickInvest, investCandidates, investChosen, investMonths, investPicks, pickedNote, setInvestSource } from "../src/yearInvest.js";
import { canFetchLiveFx } from "../src/fx.js";
import { plainLists } from "../src/pages.js";
import { copiedBefore } from "../src/daily/copied.js";
import { oldCategories } from "../src/daily/oldCategories.js";
import { oldFixed } from "../src/daily/oldFixed.js";
import { applyDailySend, fromDaily, planDailySends, waitingSends } from "../src/daily/send.js";
import { firstGuide } from "../src/guide/first.js";
import { LIMIT_LINES, RULE_LINES } from "../src/limits.js";
import { GIVEN_ROLES, roleChangeNote, roleChart, ROLE_IDS, ROLES } from "../src/roles.js";
import { findGuides, guidesFor } from "../src/guides.js";
import { priorYearsWithLines } from "../src/bringFromPrior.js";
import { AFTER_TAX, ISLAMIC_MONTHS, islamicName, nextZakatDue, NISAB_STANDARDS, normalizeZakatRules, zakatFillsItself, ZAKAT_GROUPS } from "../src/zakat.js";
import { canFreezeZakat, copyFromLastYear, copyOffer, freezeAsk, freezeZakat, frozenSaid, letFrozenGo, dropMetal, priceMetals, settleCarried, ZAKAT_FROZEN, zakatCurrencies, zakatInvestNotes, zakatSavingsSaid, zakatSheetOf, zakatTwiceNote, zakatYearsNote, zakatYearsOf, zakatYearsToSave } from "../src/zakatYear.js";
import { zakatNotes } from "../src/zakatNotes.js";
import { daysBetween, today as todayIs } from "../src/daily/day.js";

let state = null;
let applied = null;
let locking = null;

/** The iPhone's own cipher, given as base64 in and out. */
function nativeCipher() {
  const native = globalThis.NativeCipher;
  if (!native) throw new Error("No cipher.");
  // An empty answer means the cipher failed; stopping beats writing a broken file.
  const sure = (text, size) => {
    const bytes = fromB64(text);
    if (bytes.length !== size) throw new Error("The cipher failed.");
    return bytes;
  };
  return {
    random: (n) => sure(native.random(n), n),
    sha512: (bytes) => sure(native.sha512(toB64(bytes)), 64),
    hmac512: (key, bytes) => sure(native.hmac512(toB64(key), toB64(bytes)), 64),
    aes: (key, iv, bytes, lock) => sure(native.aes(toB64(key), toB64(iv), toB64(bytes), lock), bytes.length),
    spin: (salt, password, count) => sure(native.spin(toB64(salt), toB64(password), count), 64),
  };
}

/** Where most people live, for a country with more than one time. Any other has its only one. */
const ZONES = {
  US: "America/Los_Angeles", IN: "Asia/Kolkata", CA: "America/Toronto", AU: "Australia/Sydney", BR: "America/Sao_Paulo", MX: "America/Mexico_City", RU: "Europe/Moscow", CN: "Asia/Shanghai",
  ID: "Asia/Jakarta", ES: "Europe/Madrid", PT: "Europe/Lisbon", NZ: "Pacific/Auckland", CL: "America/Santiago", EC: "America/Guayaquil", KZ: "Asia/Almaty", MY: "Asia/Kuala_Lumpur", UA: "Europe/Kyiv", DE: "Europe/Berlin", AR: "America/Argentina/Buenos_Aires", CD: "Africa/Kinshasa", UZ: "Asia/Tashkent", VN: "Asia/Ho_Chi_Minh", TR: "Europe/Istanbul", CY: "Asia/Nicosia",
};
function zoneOf(country) {
  if (ZONES[country]) return ZONES[country];
  try {
    const place = new Intl.Locale(`und-${country}`);
    const zones = place.getTimeZones?.() ?? place.timeZones ?? [];
    return zones.length === 1 ? zones[0] : "";
  } catch {
    return "";
  }
}

/** One dollar in the household's other money, or in dollars for that money. */
const besideOf = (country, year, amount) => {
  // An estimate in the other money, so whole units only.
  if (currencyOf(country) !== "USD") return moneyIn("USD")(Math.round(amount / rateFor(year, country)));
  const other = homesOf(state).map(currencyOf).find((x) => x !== "USD");
  return other ? moneyIn(other)(Math.round(amount * rateIn(year, other))) : "";
};
/** The same for a total of every country, shown in one of the household's moneys. */
const besideTogether = (year, amount, shown) => {
  const other = shown === "USD" ? homesOf(state).map(currencyOf).find((x) => x !== "USD") : "USD";
  return other ? moneyIn(other)(Math.round((amount / rateIn(year, shown)) * rateIn(year, other))) : "";
};
const rounded = (rate) => Number(Number(rate).toPrecision(6));
const sum = (rows) => rows.reduce((total, r) => total + (Number(r.amount) || 0), 0);


/** What the iPhone's own pages also show: what each country saved, and gold and silver each by themselves. */
function savingsMore(said, sheet, year, money) {
  if (!said) return null;
  const shown = sheet.displayCurrency, rateOf = (code) => (code === "USD" ? 1 : year.zakatFrozen ? year.zakatFrozen.rates?.[code] || 1 : rateIn(year, code));
  const savedBy = sheet.savings.homes.map(({ country, currency, flow }) => {
    const kept = (flow.in || 0) - (flow.out || 0);
    return { country, name: homeName(country), flag: flagOf(country), value: moneyIn(currency)(kept), other: currency === shown ? "" : money((kept / rateOf(currency)) * (shown === "USD" ? 1 : sheet.fx)) };
  });
  const metal = (id) => money(sheet.rows.filter((r) => zakatMetal(r.category) === id).reduce((s, r) => s + r.counted, 0));
  return { ...said, fresh: { ...said.fresh, savedBy }, metals: { ...said.metals, gold: metal("gold"), silver: metal("silver") } };
}

globalThis.LedgerCore = {
  load(json) {
    state = normalizeState(JSON.parse(json));
    return JSON.stringify({ years: Object.keys(state.years).sort().reverse(), activeYear: state.activeYear });
  },

  ledger: () => JSON.stringify(state),

  /** The same low, medium or high as the website's cards. */
  risk: (action) => JSON.stringify(writeRiskForIntent({ action })),

  years: () => JSON.stringify({ years: Object.keys(state.years).sort().reverse(), activeYear: state.activeYear }),

  dashboard: (yearId, currency) => JSON.stringify(dashboardFigures(state, yearId, currency)),

  /** One country's lines, or every country's together when `country` is "", in `shown` money. */
  transactions(yearId, country, type, shown = "USD") {
    const every = country === "";
    const kind = kindFor(every ? homesOf(state)[0] : country, type);
    const year = state.years[yearId];
    const listed = (id) => (every ? linesTogether(state, id, type, shown) : txnListForKind(kind, state.years[id]) || []);
    const rows = listed(yearId);
    const money = moneyIn(every ? shown : currencyOf(country));
    const kinds = new Map(rows.map((r) => [r.id, r]));
    const place = (r) => (every ? ` ${flagOf(kinds.get(r.id)?.home)}` : "");
    const total = sum(rows);
    const target = every ? 0 : targetFor(year, country);
    // This year beside the one before, in the same words as the website.
    const id = Number(yearId);
    const earlier = listed(String(id - 1));
    const now = new Date();
    const c = yearCompare(rows, earlier, { year: id, thisYear: now.getFullYear(), thisMonth: now.getMonth() + 1 });
    const words = (x) => money(Math.round(x));
    return JSON.stringify({
      kind,
      dash: rows.length || earlier.length ? {
        year: id, monthly: c.monthly, months: c.months, before: c.before, unfinished: c.unfinished,
        compare: compareWords(c, id, words), loose: looseWords(c, id, words),
        total: words(c.total), totalBefore: c.totalBefore ? words(c.totalBefore) : "", gap: c.gap, change: `${c.gap > 0 ? "+" : ""}${words(c.gap)}`,
        parts: c.parts.map((p) => ({ name: p.name, now: p.now, before: p.before, nowText: words(p.now), beforeText: words(p.before) })),
      } : null,
      // A home that chooses its investments: they are added or picked here, and changed like any typed line.
      chosen: type === "invest" && !every && canPickInvest(state, country, yearId),
      // The kinds that can be added by hand: null is every one of them.
      pickKinds: type === "invest" && !every && !investChosen(state, country) ? investPicks(state, country, yearId) : null,
      // What people chose to show of their investments' worth, this year only. Never in a total.
      worth: type === "invest" && !every && Number(yearId) === new Date().getFullYear() ? sharedWorth(state, country, yearId) : [],
      target: type === "invest" && !every ? { amount: target, month: money(target), year: money(target * 12) } : null,
      total: money(total),
      otherTotal: every ? besideTogether(year, total, shown) : besideOf(country, year, total),
      categories: categoriesForKind(kind, state.customCategories).map((c) => ({
        id: c.id, label: c.label, icon: c.icon || "", symbol: lineSymbol(null, c.id), color: c.color || "#7A868C",
      })),
      rows: rows.map((r) => {
        const meta = categoryMeta(r.kind || kind, r.category, "other", state.customCategories);
        return {
          ...(every ? { kind: r.kind, country: r.home, flag: flagOf(r.home), ownAmount: r.ownAmount, from: fromWhere(r, currencyOf(r.home) === shown && r.ownAmount === r.amount ? "" : `${moneyIn(currencyOf(r.home))(r.ownAmount)}${type === "fixed" && r.home !== "US" ? " a month" : ""}`) } : {}),
          id: r.id, label: r.label || "", amount: Number(r.amount) || 0, value: money(Number(r.amount) || 0),
          category: r.category || "", shownAs: meta.id, categoryLabel: meta.label, icon: meta.icon || "", color: meta.color || "",
          fromDaily: fromDaily(r),
          // Drawn like Daily on the iPhone too: Daily's icon, the name without the month, a section a month.
          symbol: lineSymbol(r, meta.id), title: lineTitle(r), period: linePeriod(r),
          periodName: linePeriod(r).length === 7 ? periodName(linePeriod(r)) : linePeriod(r) ? `Whole of ${linePeriod(r)}` : "",
          date: txnLineDate(r) ? formatTxnDate(txnLineDate(r)) : "",
        };
      }),
      // By category, as in Daily's breakdown: groups, their categories, and each category's months.
      groups: categorySections(rows, (r) => {
        const meta = categoryMeta(r.kind || kind, r.category, "other", state.customCategories);
        return { name: meta.label, color: meta.color || "" };
      }).map((g, gi) => ({
        id: `g${gi}`, name: g.name, tint: g.tint, total: money(g.total), share: g.share,
        cats: g.cats.map((c, ci) => ({ id: `g${gi}c${ci}`, name: c.name, symbol: c.symbol, total: money(c.total), rows: c.rows.map((r) => ({ id: r.id, name: `${r.name}${place(r)}`, value: money(r.amount) })), typed: c.typed.map((r) => ({ id: r.id, name: `Added in Family${place(r)}`, value: money(r.amount) })) })),
      })),
    });
  },

  /** Transfers in your Daily that may be investments, to tick. */
  investOffer(yearId, country, bookJson, today) {
    const kind = kindFor(country, "invest");
    const money = moneyIn(currencyOf(country));
    const offer = investCandidates(JSON.parse(bookJson), country, String(yearId), today, txnListForKind(kind, state.years[yearId]) || [], pickedWallets(state, JSON.parse(bookJson), country, yearId));
    return JSON.stringify(offer.map((c) => ({ ...c, value: money(c.amount), dateName: formatTxnDate(c.date) })));
  },
  /** Picked lines whose transfer changed or went in Daily since, by id. */
  investNotes(yearId, country, bookJson) {
    const book = JSON.parse(bookJson);
    const list = txnListForKind(kindFor(country, "invest"), state.years[yearId]) || [];
    return JSON.stringify(Object.fromEntries(list.filter((x) => x.source).map((x) => [x.id, pickedNote(x, book) || "Picked from Daily"])));
  },

  /** The total of only the entries on screen, when a search or category is chosen. */
  subtotal(yearId, country, amount, shown = "USD") {
    if (country === "") return JSON.stringify({ total: moneyIn(shown)(amount), otherTotal: besideTogether(state.years[yearId], amount, shown) });
    return JSON.stringify({ total: moneyIn(currencyOf(country))(amount), otherTotal: besideOf(country, state.years[yearId], amount) });
  },

  zakat(yearId, currency) {
    const year = state.years[yearId];
    const { available, selected } = zakatYearsOf(state, yearId);
    const sheet = zakatSheetOf(state, yearId, currency);
    // A frozen year has only the money it was frozen with.
    const money = moneyIn(sheet.displayCurrency);
    const own = (row) => row.carried || (row.manual && (year.zakatAssets || []).find((a) => a.id === row.id)) || {};
    return JSON.stringify({
      due: money(sheet.due),
      total: money(sheet.total),
      owesNothing: !(sheet.due > 0),
      own: money(sheet.own),
      debts: sheet.debtsUsd > 0 ? money(sheet.debts) : "",
      nisab: sheet.nisabUsd > 0 ? money(sheet.nisab) : "",
      belowNisab: sheet.belowNisab,
      hasLand: sheet.landDueUsd > 0,
      rules: sheet.rules || { nisab: "", standard: "hanafi", pricePerGram: 0, pricedOn: "", solar: false, longTerm: 100 },
      // Zakat already given this year, from lines in the Zakat category.
      paid: sheet.paidUsd > 0 ? money(sheet.paid) : "",
      left: money(sheet.left),
      over: !sheet.frozen?.settled && sheet.overUsd > 0 ? money(sheet.over) : "",
      currency: sheet.displayCurrency,
      currencies: zakatCurrencies(state, yearId),
      yearsNote: zakatYearsNote(state, yearId),
      savings: savingsMore(zakatSavingsSaid(state, yearId, sheet), sheet, year, money),
      // For somebody asked to say yes before anybody has: the notes do not exist yet, but these words do.
      privateNote: zakatNotes({ said: {}, sheet, usd: {}, money }).private,
      investBy: sheet.savings ? (sheet.savings.by === "put" ? "invested" : "worth") : sheet.rules?.investBy || "invested",
      investNotes: zakatInvestNotes(state, sheet),
      twiceNote: zakatTwiceNote(sheet),
      rateNote: rateWords(state, yearId, "zakat"),
      canFreeze: canFreezeZakat(state, yearId),
      freeze: freezeAsk(state, yearId, currency, todayIs().slice(0, 4)),
      frozen: frozenSaid(state, yearId, currency),
      copy: copyOffer(state, yearId),
      nisabGrams: sheet.nisabGrams,
      standards: Object.entries(NISAB_STANDARDS).map(([id, w]) => ({ id, label: `${w.name}: ${w.gold} g gold, ${w.silver} g silver`, gold: w.gold, silver: w.silver })),
      islamicMonths: ISLAMIC_MONTHS,
      next: (() => {
        const next = sheet.rules?.due ? nextZakatDue(sheet.rules.due, todayIs()) : null;
        return next ? { on: next.on, islamic: islamicName(next.islamic), days: daysBetween(todayIs(), next.on) } : null;
      })(),
      groups: ZAKAT_GROUPS,
      years: available.map((id) => ({ id, counted: selected.includes(id) })),
      karats: GOLD_KARATS.map((k) => ({ id: String(k.id), label: k.label })),
      assets: sheet.rows.map((row) => {
        const saved = own(row);
        return {
          id: row.id || "",
          category: row.category,
          label: row.label,
          icon: row.icon || "",
          color: row.color || "",
          value: money(row.amount),
          share: sheet.total > 0 ? row.amount / sheet.total : 0,
          manual: row.manual,
          metal: isMetalZakatCategory(row.category),
          group: row.group,
          rule: row.rule,
          owed: row.owed,
          rate100: Math.round(row.rate * 100),
          counts: row.counts,
          ownCounts: row.ownCounts,
          counted: money(row.counted),
          country: row.country || "",
          currency: row.currency,
          // What was typed, in the currency it was typed in.
          amount: row.carried ? Number(row.carried.amount) || 0 : row.manual ? Number(sheet.frozen ? row.typed : saved.amount) || 0 : row.amountUsd,
          notes: String(saved.notes || ""),
          grams: Number(saved.grams) || 0,
          newGrams: Number(saved.newGrams) || 0,
          ownPrice: saved.ownPrice === true,
          // Gold or silver of an earlier year, which saving turns into this year's own.
          carried: Boolean(row.carried),
          rate: Number(saved.liveRatePerGram) || 0,
          // No adjusted rate means the whole price, whatever the stored percentage says:
          // an empty one is read back as 0.
          percent: saved.adjustedRatePerGram == null ? 100 : saved.adjustPercent || (percentOfLiveRate(saved.liveRatePerGram, saved.adjustedRatePerGram) ?? 100),
          karat: String(saved.karat || "24"),
          fills: zakatFillsItself(row.category),
          afterTax: AFTER_TAX.has(row.category),
          taxPct: saved.taxPct ?? null,
          penaltyPct: saved.penaltyPct ?? null,
        };
      }),
    });
  },

  total: (yearId) => JSON.stringify(totalFigures(state, yearId)),
  /** The page "Currencies and rates" at one year, and the line in Family that opens it. */
  rates(yearId, owner) {
    const page = ratesPage(state, yearId, owner);
    return JSON.stringify({ ...page, line: ratesLine(state, yearId), words: rateWords(state, yearId), search: page.rates.length > SEARCH_RATES_OVER });
  },

  /** Ledger changes with what the server sent (sign-ins, security, sharing), as the role allows. */
  activity: (serverJson = "[]", role = "", me = "") => {
    let server = [];
    try {
      const parsed = JSON.parse(String(serverJson || "[]"));
      if (Array.isArray(parsed)) server = parsed;
    } catch {
      server = [];
    }
    return JSON.stringify(activityList({ audit: state.audit || [], server, role: String(role || ""), me: String(me || "") })
      .map((e) => ({ kind: e.kind, at: String(e.at), message: plainLists(e.message), by: e.ledger ? e.by : "", mine: e.mine })));
  },

  /** The categories someone added, which are the only ones that can be removed. */
  customCategories: () =>
    JSON.stringify(
      OFFERED_BUCKETS.map((type) => ({
        type,
        rows: (state.customCategories?.[type] || []).map((c) => ({ id: c.id, label: c.label, icon: c.icon || "", symbol: lineSymbol({ label: c.label }, c.id), color: c.color || "#7A868C" })),
      }))
    ),

  /** Family's own categories that this Daily does not have. */
  oldCategories: (bookJson) => JSON.stringify(oldCategories(state, JSON.parse(bookJson))),

  /** Family's old fixed costs that this Daily could repeat instead. */
  oldFixed: (bookJson, today) => JSON.stringify(oldFixed(state, JSON.parse(bookJson), today)),

  /** Earlier years with entries of this kind, newest first. */
  earlier(yearId, kind) {
    const money = moneyIn(currencyOf(kindParts(kind).country));
    return JSON.stringify(
      priorYearsWithLines(state.years, yearId, kind, txnListForKind)
        .reverse()
        .map(({ id }) => {
          const list = txnListForKind(kind, state.years[id]);
          const fresh = new Set(filterNewTxnLines(list, txnListForKind(kind, state.years[yearId])).importable);
          return {
            id,
            rows: list.map((r) => ({
              id: String(r.id), label: r.label || "", value: money(Number(r.amount) || 0), here: !fresh.has(r),
            })),
          };
        })
    );
  },

  languages: () => JSON.stringify(listPublicVoiceLocales(VOICE_LOCALE_IDS).map(({ id, label }) => ({ id, label, icon: "" }))),

  csv: (yearId) => buildCsvExport(state, yearId),
  excel: (yearId) => JSON.stringify(buildExcelSheets(state, yearId).map(([name, rows]) => ({ name, rows }))),
  pdf: (options) => buildPdfHtml(state, JSON.parse(options)),
  /** All of Barakah in one workbook's pages: every year, the person's Daily, and the data page. */
  wholeExcel(bookJson) {
    const book = bookJson ? JSON.parse(bookJson) : null;
    const rows = book ? tableRows(book, book.entries, { wallets: book.wallets }) : [];
    return JSON.stringify(buildWholeSheets(state, { book, rows }).map(([name, rows]) => ({ name, rows })));
  },
  /**
   * Reads an Excel file, given as base64. Answers what it holds: Barakah data (years, and Daily for a
   * whole file) with a plan of what would come in, or else its pages as CSV for the Daily import.
   */
  readExcel(base64) {
    try {
      const bytes = fromB64(base64);
      const pages = readWorkbook(bytes);
      const data = readData(pages);
      if (data) return JSON.stringify({ kind: data.kind, made: data.made, plan: importPlan(state, data), daily: data.daily });
      return JSON.stringify({ kind: "pages", pages: pages.map(([name, rows]) => ({ name, csv: pageAsCsv(rows) })) });
    } catch (error) {
      return JSON.stringify({ kind: "problem", problem: error?.readable ? error.message : "Barakah could not read this file." });
    }
  },
  /** A Daily book as the table its import reads, wallets first. */
  dailyTable(json) {
    const book = JSON.parse(json);
    return pageAsCsv(tableRows(book, book.entries, { wallets: book.wallets ?? [] }));
  },
  /**
   * Locks or opens an Excel file with a password, the way Excel does. The iPhone gives the cipher
   * (CryptoKit) as NativeCipher; the answer is read with lockResult once this call returns.
   */
  lockExcel(base64, password) {
    locking = null;
    void lockWorkbook(fromB64(base64), password, nativeCipher())
      .then((file) => (locking = { ok: true, file: toB64(file) }))
      .catch((error) => (locking = { ok: false, problem: error?.readable ? error.message : "The file could not be locked." }));
  },
  openExcel(base64, password) {
    locking = null;
    void openWorkbook(fromB64(base64), password, nativeCipher())
      .then((file) => (locking = { ok: true, file: toB64(file) }))
      .catch((error) => (locking = { ok: false, problem: error?.readable ? error.message : "Barakah could not open this file." }));
  },
  lockResult: () => JSON.stringify(locking || { ok: false, problem: "The file could not be locked." }),

  /** The ledger with the chosen years from a file readExcel read, and what changed. The loaded copy stays as it is. */
  bringYears(base64, json) {
    const bytes = fromB64(base64);
    const data = readData(readWorkbook(bytes));
    if (!data) throw new Error("This file has no Barakah data.");
    const { years, replace } = JSON.parse(json);
    // Works on a copy: the new ledger is saved like a restored backup, which checks it again.
    const done = bringYears(state, data, { years, replace: Boolean(replace) });
    const { ownerPassHash: _hash, ...ledger } = done.state;
    return JSON.stringify({ added: done.added, replaced: done.replaced, kept: done.kept, ledger });
  },

  /** Gold is quoted as pure gold, so other karats are worth their share of it. */
  metal(category, pureRate, karat, grams, percent) {
    const rate = zakatMetal(category) === "gold" ? rateForKarat(pureRate, karat) : pureRate;
    const adjusted = Number(((rate * percent) / 100).toFixed(4));
    return JSON.stringify({ rate, adjusted, amount: metalFinalAmount({ grams, liveRatePerGram: rate, adjustedRatePerGram: adjusted }) });
  },

  guess(label, kind) {
    let id = guessCategoryForKind(label, kind);
    // The same choice the form starts with.
    if ((!id || id === "other") && kind.includes("fixed")) id = "fixed";
    const meta = categoryMeta(kind, id, "other", state.customCategories);
    return JSON.stringify({ id: meta.id, label: meta.label, icon: meta.icon || "" });
  },

  /** What sending Daily's totals would change, to confirm first. */
  dailyPlan: (json) => JSON.stringify(planDailySends(state, JSON.parse(json).asks)),
  /** Entries copied into Daily before, so a send replaces them. */
  dailyCopied(json) {
    const { ids, country, year } = JSON.parse(json);
    return JSON.stringify(copiedBefore(state, ids, country, year));
  },
  /** The countries of the yearly pages, and the money their totals can be shown in. */
  homes: () => JSON.stringify({
    most: MOST_HOMES,
    homes: homesOf(state).map((id) => ({ id, name: homeName(id), inName: inHome(id), flag: flagOf(id), currency: currencyOf(id), zone: zoneOf(id), years: yearsWith(state, id) })),
    currencies: currenciesOf(state).map((id) => ({ id, name: MONEY.get(id).name, symbol: MONEY.get(id).symbol.trim() })),
  }),
  /** The assistant's short names for lists, in words. */
  plain: (text) => plainLists(text),
  /** Each finished year's own rates, for Daily's totals. */
  fixedRates: (thisYear) => JSON.stringify(fixedRates(state, Number(thisYear))),
  rate: (yearId, currency) => JSON.stringify({ rate: rateIn(state.years[yearId], currency) }),
  /** The years that "Keep Barakah up to date" wants someone to check first. */
  dailyWaiting: (json) => JSON.stringify([...new Set(waitingSends(state, JSON.parse(json).asks).map((x) => `${countryName(x.country)} ${x.period}`))]),

  /** Daily's PDF page, picture or spreadsheet pages, the same as the website's. */
  dailyReport(json) {
    const { kind, book, rates: now, months = {}, years = {}, country, today, start, end, only = [], show = {} } = JSON.parse(json);
    // The same rates as on the screen: today's, each ended month's, and those set for a year.
    const rates = Object.defineProperties({ ...now }, { months: { value: months, enumerable: false }, years: { value: years, enumerable: false } });
    const figures = reportFigures(book, rates, today, { start, end }, country, { only });
    if (kind === "excel") return JSON.stringify(reportSheets(figures, show).map(([name, rows]) => ({ name, rows })));
    if (kind === "pdf") return reportPage(figures, show);
    return JSON.stringify(reportPicture(figures, { ...show, mode: kind }));
  },

  /** How to use the app: only what this person's role can do. `typed` narrows it down. */
  guides: (role, typed, homes) => JSON.stringify(findGuides(guidesFor("ios", role, Array.isArray(homes) ? homes : []), typed)),
  /** Roles, rules and limits, in the website's words. */
  goodToKnow: () => JSON.stringify({ roles: ROLE_IDS.map((id) => ({ id, ...ROLES[id], given: GIVEN_ROLES.includes(id), lines: roleChart(id) })), given: GIVEN_ROLES, limits: LIMIT_LINES, rules: RULE_LINES }),
  roleChangeNote: (from, to, name) => roleChangeNote(from, to, name),
  firstGuide: (page, canEdit) => firstGuide(page, canEdit),

  dailySpanName: (start, end) => spanName({ start, end }).replaceAll(",", ""),

  /** The same checks and edits as the website's assistant; changes the loaded copy only. */
  apply(intentJson) {
    applied = null;
    const intent = JSON.parse(intentJson);
    if (intent.action === "restore") {
      const backup = intent.payload.ledger;
      const years = backup?.years;
      if (!years || typeof years !== "object" || Array.isArray(years) || !Object.keys(years).length) {
        applied = { ok: false, message: "That file is not a Barakah backup." };
        return;
      }
      const { ownerPassHash: _local, ...ledger } = backup;
      const before = state;
      state = letFrozenGo(normalizeState(ledger), before);
      pushAudit(state, "Restored backup");
      applied = { ok: true, message: "Restored backup" };
      return;
    }
    if (intent.action === "invest_source") {
      const { country, chosen } = intent.payload;
      if (!homesOf(state).includes(country)) return void (applied = { ok: false, message: "That country is not one of yours." });
      setInvestSource(state, country, Boolean(chosen), { listFor, setListFor, fromDaily });
      const message = chosen ? `${homeName(country)} investments are now chosen in Family` : `${homeName(country)} investments come from Daily again`;
      pushAudit(state, message);
      applied = { ok: true, message };
      return;
    }
    if (intent.action === "invest_pick") {
      const { country, ids, book, today } = intent.payload;
      const year = state.years[intent.yearId];
      if (!year || !canPickInvest(state, country, intent.yearId)) return void (applied = { ok: false, message: "Investments here come from Daily." });
      const kind = kindFor(country, "invest");
      const list = txnListForKind(kind, year);
      const offer = investCandidates(book, country, String(intent.yearId), today, list, pickedWallets(state, book, country, intent.yearId));
      const added = addPickedInvestments(list, offer, ids, { allowed: new Set(categoriesForKind(kind, state.customCategories).map((c) => c.id)), stamp: nowTimestamp() });
      if (!added) return void (applied = { ok: false, message: "Tick at least one." });
      const message = `Picked ${added === 1 ? "1 investment" : `${added} investments`} from Daily for ${homeName(country)} ${intent.yearId}`;
      pushAudit(state, message);
      applied = { ok: true, message };
      return;
    }
    if (intent.action === "invest_add") {
      const { country, label, amount, category, month, repeat, today } = intent.payload;
      const year = state.years[intent.yearId];
      const kind = kindFor(country, "invest");
      const allowed = new Set(categoriesForKind(kind, state.customCategories).map((c) => c.id));
      const name = String(label || "").trim().slice(0, 160);
      const money = Math.round(Number(amount) * 100) / 100;
      if (!year || !canPickInvest(state, country, intent.yearId)) return void (applied = { ok: false, message: "Investments here come from Daily." });
      if (!name || !(money > 0) || money > 1e12) return void (applied = { ok: false, message: "Type a description and an amount above zero." });
      const stamp = nowTimestamp();
      const lines = investMonths(intent.yearId, today, month, repeat).map((m, i) => ({
        id: `inv-${Date.now().toString(36)}${i.toString(36)}${Math.random().toString(36).slice(2, 8)}`, label: name, amount: money,
        category: allowed.has(category) ? category : "other", period: `${intent.yearId}-${String(m).padStart(2, "0")}`, createdAt: stamp, updatedAt: stamp,
      }));
      txnListForKind(kind, year).push(...lines);
      const message = `Added ${homeName(country)} investment: ${name}${lines.length > 1 ? `, ${lines.length} months` : ""}`;
      pushAudit(state, message);
      applied = { ok: true, message };
      return;
    }
    if (intent.action === "daily_send") {
      applied = applyDailySend(state, intent.payload);
      return;
    }
    if (intent.action === "homes") {
      const before = homesOf(state);
      const { homes, rates = {} } = intent.payload;
      state.homes = [...new Set(homes.filter(isHome))].slice(0, MOST_HOMES);
      // A new country starts with today's rate in this year and later ones. Earlier years are typed on Total.
      const added = new Set(homesOf(state).filter((x) => !before.includes(x)).map(currencyOf).filter((x) => x !== "USD" && x !== "INR"));
      for (const [id, year] of Object.entries(state.years)) {
        if (!canFetchLiveFx(id) || year.fxFrozen) continue;
        for (const code of added) if (rates[code] > 0 && !year.rates?.[code]) year.rates = { ...year.rates, [code]: rounded(rates[code]) };
      }
      pushAudit(state, `Countries: ${homesOf(state).map(homeName).join(", ")}`);
      applied = { ok: true, message: "Countries changed" };
      return;
    }
    if (intent.action === "rates") {
      const year = state.years[intent.yearId];
      if (year.fxFrozen) return void (applied = { ok: false, message: "The exchange rates are fixed for this year." });
      const mine = new Set(currenciesOf(state));
      const given = Object.entries(intent.payload.rates).filter(([code, rate]) => mine.has(code) && code !== "USD" && code !== "INR" && Number.isFinite(rate) && rate > 0);
      year.rates = { ...year.rates, ...Object.fromEntries(given.map(([code, rate]) => [code, rounded(rate)])) };
      if (canFetchLiveFx(intent.yearId) && intent.payload.typed) year.fxFrozen = true;
      pushAudit(state, `Exchange rates ${intent.yearId}: ${given.map(([code, rate]) => `${rounded(rate)} ${code}`).join(", ")} for $1`);
      applied = { ok: true, message: "Exchange rates saved" };
      return;
    }
    if (/^zakat_(?:freeze|unfreeze|copy|rules|years|prices)$/.test(intent.action) && !state.years[intent.yearId]) return void (applied = { ok: false, message: "Year not found" });
    if (/^zakat_(?:copy|rules|years|prices)$/.test(intent.action) && state.years[intent.yearId].zakatFrozen) return void (applied = { ok: false, message: ZAKAT_FROZEN(intent.yearId) });
    if (intent.action === "zakat_freeze") {
      const problem = freezeZakat(state, intent.yearId, { settled: intent.payload?.settled === true, today: intent.payload?.today || todayIs() });
      if (problem) return void (applied = { ok: false, message: problem });
      pushAudit(state, `Froze Zakat for ${intent.yearId}${intent.payload?.settled === true ? ", counted as fully given" : ""}`);
      applied = { ok: true, message: `Zakat for ${intent.yearId} is frozen` };
      return;
    }
    if (intent.action === "zakat_unfreeze") {
      state.years[intent.yearId].zakatFrozen = null;
      pushAudit(state, `Unfroze Zakat for ${intent.yearId}`);
      applied = { ok: true, message: `Zakat for ${intent.yearId} can change again` };
      return;
    }
    if (intent.action === "zakat_copy") {
      applied = copyFromLastYear(state, intent.yearId, intent.payload);
      if (applied.ok) pushAudit(state, `Zakat ${intent.yearId}: ${applied.message.toLowerCase()}`);
      return;
    }
    if (intent.action === "zakat_prices") {
      applied = priceMetals(state, intent.yearId, intent.payload?.prices);
      return;
    }
    if (intent.action === "zakat_rules") {
      const { investBy, newMoney } = state.years[intent.yearId].zakatRules || {};
      state.years[intent.yearId].zakatRules = normalizeZakatRules({ ...(investBy ? { investBy } : {}), ...(newMoney ? { newMoney } : {}), ...intent.payload });
      applied = { ok: true, message: "Zakat rules changed" };
      return;
    }
    if (intent.action === "zakat_years") {
      const year = state.years[intent.yearId];
      const { available } = zakatYearsOf(state, intent.yearId);
      // The usual years also follow years added later, as on the website.
      year.zakatPriorYearIds = zakatYearsToSave(intent.yearId, intent.payload.ids, available);
      applied = { ok: true, message: "Zakat years changed" };
      return;
    }
    if (/^zakat_asset_(?:add|edit|delete)$/.test(intent.action) && isMetalZakatCategory(intent.payload?.category) && !state.years[intent.yearId]?.zakatFrozen) {
      settleCarried(state, intent.yearId, intent.payload.category);
      if (intent.action === "zakat_asset_delete" && dropMetal(state, intent.yearId, intent.payload.id)) {
        pushAudit(state, `Deleted zakat asset: ${intent.payload.category}`);
        return void (applied = { ok: true, message: "Deleted" });
      }
    }
    applyWriteIntent(state, intent).then(
      (res) => {
        if (res.ok) state = res.ledger;
        // 401(k), IRA and crypto have their own rows, so a new "Investments" value leaves them out, as on the website.
        if (res.ok && intent.action === "zakat_asset_add") {
          for (const row of state.years[intent.yearId]?.zakatAssets ?? []) if (row.category === "investments") row.apart = true;
        }
        applied = { ok: res.ok, message: res.ok ? res.summary : res.error };
      },
      () => (applied = { ok: false, message: "That change could not be made." })
    );
  },
  /** Read after `apply` returns: the engine finishes pending work in between. */
  applyResult: () => JSON.stringify(applied || { ok: false, message: "That change could not be made." }),
};
