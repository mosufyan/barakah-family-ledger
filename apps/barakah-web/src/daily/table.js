/**
 * Reads transactions another app exported as a table of text (CSV), and writes the same kind of file.
 * The iPhone app has the same rules in DailyImport.swift: change both together.
 */
import { COUNTRIES, digitsOf, MONEY } from "../countries.js";
import { today, validDay } from "./day.js";
import { ICONS } from "./icons.js";
import { INVESTING, NOTE_MOST, categoryOf, groupOf, newId, TYPES, usualCategory, usualWallet, walletOf } from "./book.js";

/** Exact names first, then parts of names. */
export const FIELDS = {
  date: ["Date", ["date", "transaction date", "day", "time"]],
  amount: ["Amount", ["amount", "sum", "value", "price", "total"]],
  type: ["Expense or income", ["type", "transaction type", "kind"]],
  category: ["Category", ["category", "category name", "subcategory"]],
  group: ["Category group", ["head category", "main category", "category group", "parent category", "group"]],
  note: ["Note", ["note", "notes", "description", "memo", "comment", "title", "name"]],
  wallet: ["Wallet", ["wallet", "account", "from wallet", "from account", "wallet name", "account name", "from"]],
  to: ["To wallet", ["to wallet", "to account", "transfer to", "destination", "to"]],
  toAmount: ["To amount", ["to amount", "amount received", "received"]],
  currency: ["Currency", ["currency", "currency code"]],
};
export const IMPORT_MAX_BYTES = 8_000_000;

export function readTable(given) {
  const text = given.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const top = text.split("\n", 1)[0];
  const comma = [",", ";", "\t"].reduce((best, c) => (top.split(c).length > top.split(best).length ? c : best));
  const table = [];
  let [row, cell, quoted] = [[], "", false];
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === comma || c === "\n") {
      row.push(cell);
      cell = "";
      if (c === "\n") {
        table.push(row);
        row = [];
      }
    } else cell += c;
  }
  if (cell || row.length) table.push([...row, cell]);
  return table;
}

function guessColumns(heads) {
  const names = heads.map((h) => h.toLowerCase().replaceAll("_", " ").trim());
  const found = {};
  for (const exact of [true, false]) {
    for (const [field, [, words]] of Object.entries(FIELDS)) {
      for (const word of words) {
        if (found[field] !== undefined) break;
        const place = names.findIndex((name, i) => !Object.values(found).includes(i) && (exact ? name === word : word.length > 3 && name.includes(word)));
        if (place >= 0) found[field] = place;
      }
    }
  }
  return found;
}

/** The three numbers of 12/20/2026, 20.12.26 or 2026-12-20. */
function numbers(text) {
  const parts = /^[\d/.-]*/.exec(plainDigits(text).trim())[0].split(/[/.-]/).filter(Boolean).map(Number);
  if (parts.length !== 3) return null;
  // 20.12.26 means 2026.
  return [parts[0], parts[1], parts[0] <= 31 && parts[2] < 100 ? 2000 + parts[2] : parts[2]];
}
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
export function readDay(text, dayFirst) {
  const found = numbers(text);
  if (found) {
    const [a, b, c] = found;
    return a > 31 ? validDay(a, b, c) : dayFirst ? validDay(c, b, a) : validDay(c, a, b);
  }
  const worded = /^(?:[a-z]+, )?(?:([a-z]{3,9}) (\d{1,2}),? (\d{4})|(\d{1,2}) ([a-z]{3,9}) (\d{4}))$/i.exec(text.trim());
  if (!worded) return null;
  const month = MONTHS.indexOf((worded[1] || worded[5]).slice(0, 3).toLowerCase()) + 1;
  return month ? validDay(Number(worded[3] || worded[6]), month, Number(worded[2] || worded[4])) : null;
}

/** Digits of other scripts (٣, ३, ３) and the Arabic decimal and thousands marks, as 0-9, "." and ",". */
const DIGIT_STARTS = [0x660, 0x6f0, 0x966, 0x9e6, 0xa66, 0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xe50, 0xff10];
export function plainDigits(text) {
  return text.replace(/\P{ASCII}/gu, (c) => {
    const code = c.codePointAt(0);
    const start = DIGIT_STARTS.find((from) => code >= from && code < from + 10);
    return start !== undefined ? String(code - start) : c === "\u066b" ? "." : c === "\u066c" ? "," : c;
  });
}

/** 1,234,567 or India's 12,34,567: every group after the first is three digits, or twos and a last three. */
const grouped = (groups) => /^\d{1,3}$/.test(groups[0]) && (groups.slice(1).every((g) => g.length === 3) || (groups.at(-1).length === 3 && groups.slice(1, -1).every((g) => g.length === 2)));

/** A bank writes money out as "1,200.00 DR" and money in as "50,000.00 CR". */
const bankSide = (text) => ({ cr: "credit", dr: "debit" })[/\d\s*(cr|dr)\.?\s*$/i.exec(plainDigits(text))?.[1].toLowerCase()] ?? "";

/**
 * "$1,234.50", "-1.234,50", "(12.00)", "₹1,20,000", "1 234,50 kr". Null for anything that is not plainly
 * one amount, such as 1e12, 1.2.3, 12abc34 or a date: a guess there would put wrong money in a wallet.
 */
export function readAmount(given) {
  // India's "500/-" and "500,-" mean exactly 500: the mark after the number is not a minus.
  const text = plainDigits(given).trim().replace(/(?<=\d)[/,.][-–−]$/, "");
  const [before, after] = [/^\D*/.exec(text)[0], /\D*$/.exec(text)[0]];
  const minus = bankSide(text) === "debit" || /[-–−]/.test(before) || /^\s*[-–−]/.test(after) || (before.includes("(") && after.includes(")"));
  // Words and signs around the number: a currency, a minus, brackets, "CR". "Rs." ends in a dot of its own.
  let from = /^\D*/.exec(text)[0].length;
  if (/[.,]/.test(text[from - 1] ?? "") && !/\p{L}/u.test(text[from - 2] ?? "")) from -= 1;
  const digits = text.slice(from).replace(/\D*$/, "").replace(/(?<=\d)[ \u00a0\u202f'’](?=\d{3}(?!\d)|\d{2}[ \u00a0\u202f'’]\d)/g, "");
  if (!/^[.,]?\d[\d.,]*$/.test(digits)) return null;
  const last = Math.max(digits.lastIndexOf("."), digits.lastIndexOf(","));
  let plain = digits;
  if (last >= 0) {
    const mark = digits[last];
    const other = mark === "." ? "," : ".";
    const whole = digits.slice(0, last);
    if (whole.includes(other)) {
      // Both marks: the last one is the decimal point, and comes once.
      if (whole.includes(mark) || !grouped(whole.split(other))) return null;
      plain = `${whole.replaceAll(other, "")}.${digits.slice(last + 1)}`;
    } else if (whole.includes(mark)) {
      // One mark, more than once, splits thousands: 1,234,567 or 1.234.567
      if (!grouped(digits.split(mark))) return null;
      plain = digits.replaceAll(mark, "");
    } else if (mark === "," && digits.length - last - 1 === 3 && grouped(digits.split(mark))) plain = digits.replace(",", "");
    else plain = digits.replace(",", ".");
  }
  if (!/\d/.test(plain) || !Number.isFinite(Number(plain))) return null;
  return minus ? -Number(plain) : Number(plain);
}

/**
 * The text of a chosen file. Excel saves "Unicode text" as UTF-16, with or without its mark at the start,
 * and older bank exports use Windows letters.
 */
export function fileText(bytes) {
  const marked = bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le" : bytes[0] === 0xfe && bytes[1] === 0xff ? "utf-16be" : null;
  // Without the mark: plain letters in UTF-16 have a zero as every second byte.
  const head = bytes.subarray(0, 400);
  const zeros = (odd) => head.filter((b, i) => i % 2 === odd && b === 0).length;
  const wide = marked ?? (head.length >= 4 && zeros(1) > head.length * 0.3 && zeros(0) === 0 ? "utf-16le" : head.length >= 4 && zeros(0) > head.length * 0.3 && zeros(1) === 0 ? "utf-16be" : null);
  try {
    return new TextDecoder(wide ?? "utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** What a file holds and which column is what. The person can correct every guess. */
export function readImport(text) {
  const [first, ...rest] = readTable(text);
  if (!first || first.length < 2 || !rest.length) throw new Error("This file has no table of transactions in it. Export a CSV file and choose that.");
  const heads = first.map((h) => h.trim());
  const rows = rest.filter((row) => row.some((cell) => cell.trim()));
  const columns = guessColumns(heads);
  const slashed = columns.date === undefined ? [] : rows.map((row) => numbers(row[columns.date] ?? "")).filter((n) => n && n[0] <= 31 && n[2] > 31);
  const dayFirst = slashed.some((n) => n[0] > 12);
  return { heads, rows, columns, dayFirst, dayUnsure: slashed.length > 0 && !dayFirst && !slashed.some((n) => n[1] > 12) };
}

/** A number as the iPhone writes it, because the entry's id is made from it. */
function numberText(value) {
  if (Number.isInteger(value)) return `${value}.0`;
  return value < 1e-4 ? value.toExponential().replace(/e-(\d)$/, "e-0$1") : String(value);
}
/** The same words always give the same id (FNV-1a). */
export function hash(text) {
  let sum = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(text)) sum = ((sum ^ BigInt(byte)) * 0x100000001b3n) & 0xffffffffffffffffn;
  return sum.toString(36);
}
const same = (sensitivity) => {
  const collator = new Intl.Collator("en", { sensitivity });
  return (a, b) => collator.compare(a, b) === 0;
};
const [sameName, sameLetters] = [same("accent"), same("base")];

/** "IN" or "India", as its code. */
function countryNamed(text) {
  const said = text.trim().toLowerCase();
  if (!said) return "";
  return COUNTRIES.has(said.toUpperCase()) ? said.toUpperCase() : [...COUNTRIES.values()].find((c) => c.name.toLowerCase() === said || c.short.toLowerCase() === said)?.code ?? "";
}

/** An entry some import made, by the shape of its id. */
export const wasImported = (entry) => /^i[0-9a-z]+-\d+$/.test(entry.id);

/**
 * Puts every row into a copy of the book. Importing the same file again adds nothing twice.
 * A row whose type is "Wallet" describes a wallet: its amount is what was in it before its first entry,
 * and the columns "Wallet kind", "In net worth", "Archived", "Colour" and "Icon" say the rest.
 * With `file.replace`, entries from earlier imports that this file does not have are taken out.
 */
/**
 * @param {string} [now] today, for a later-dated row: Buddy's export says which of those were
 * scheduled, and the rest were added with "Add now", so they are already in the wallets.
 */
export function importInto(file, start, now = today()) {
  const book = structuredClone(start);
  const result = { book, added: 0, known: 0, newWallets: [], newCategories: [], setUp: [], removed: 0, skipped: [], shortened: 0 };
  // This import's own label, on every entry it adds and in the list of earlier imports.
  const tag = newId();
  const madeBy = { wallets: [], categories: [] };
  const cut = (text, most) => [...text].slice(0, most).join("");
  // A note too long to keep is shortened, and counted so the person is told before anything is added.
  const cutNote = (text) => {
    // By whole characters, and never more than the server counts: an emoji counts as two there.
    let kept = cut(text, NOTE_MOST);
    while (kept.length > NOTE_MOST) kept = cut(kept, [...kept].length - 1);
    if (kept !== text) result.shortened += 1;
    return kept;
  };
  const good = [];
  const described = [];
  const place = (head) => file.heads.findIndex((h) => h.toLowerCase() === head);
  const [kindAt, worthAt, archivedAt, countryAt, investAt, colourAt, iconAt] = ["wallet kind", "in net worth", "archived", "country", "investment", "colour", "icon"].map(place);
  const colourAt2 = colourAt >= 0 ? colourAt : place("color");
  const scheduledAt = place("scheduled");
  file.rows.forEach((row, i) => {
    const cell = (field) => (row[file.columns[field] ?? -1] ?? "").trim();
    const skip = (reason) => result.skipped.push({ row: i + 2, reason });
    if (cell("type").toLowerCase() === "wallet") {
      const opening = cell("amount") ? readAmount(cell("amount")) : 0;
      if (!cell("wallet")) return skip("A wallet without a name");
      if (opening === null || Math.abs(opening) > 1e12) return skip("No amount");
      const says = (at) => (row[at] ?? "").trim().toLowerCase();
      return described.push({ name: cell("wallet"), currency: cell("currency").toUpperCase(), country: countryNamed(row[countryAt] ?? ""), opening, kind: says(kindAt), inNetWorth: says(worthAt) !== "no", archived: says(archivedAt) === "yes", color: /^#[0-9a-f]{6}$/.test(says(colourAt2)) ? says(colourAt2).toUpperCase() : undefined, icon: ICONS.find((name) => name === says(iconAt)), invest: [...INVESTING].find(([id, label]) => [id, label.toLowerCase()].includes(says(investAt)))?.[0] });
    }
    const date = readDay(cell("date"), file.dayFirst);
    if (!date) return skip("No date");
    const amount = readAmount(cell("amount"));
    if (amount === null || Math.abs(amount) > 1e12) return skip("No amount");
    const money = cell("currency").toUpperCase();
    const currency = MONEY.has(money) ? money : money.includes("INR") || cell("amount").includes("₹") ? "INR" : money.includes("USD") || cell("amount").includes("$") ? "USD" : start.settings.currency;
    return good.push({ number: i + 2, date, amount, currency, type: cell("type").toLowerCase() || bankSide(cell("amount")), category: cell("category"), group: cell("group"), note: cutNote(cell("note")), wallet: cell("wallet"), to: cell("to"), toAmount: cell("toAmount") ? readAmount(cell("toAmount")) : null,
      addedNow: scheduledAt >= 0 && date > now && !["yes", "true", "1"].includes((row[scheduledAt] ?? "").trim().toLowerCase()) });
  });

  const known = (name) => book.categories.find((c) => sameLetters(c.name, name));
  const walletFor = (given, currency) => {
    const usual = usualWallet(book);
    if (!given && usual?.currency === currency) return usual.id;
    const name = cut(given || "Imported", 60);
    const list = book.wallets.filter((w) => sameName(w.name, name));
    const found = list.find((w) => w.currency === currency) || (file.columns.currency === undefined ? list[0] : null);
    if (found) return found.id;
    const made = { id: newId(), name, kind: "spending", icon: "creditcard.fill", color: "#3D7A9A", currency, opening: 0, inNetWorth: true, archived: false };
    book.wallets.push(made);
    result.newWallets.push(name);
    madeBy.wallets.push(made.id);
    return made.id;
  };
  const categoryFor = (row, type) => {
    // Whatever another app called it, a transfer is a transfer.
    if (type === "transfer") return usualCategory(book, type);
    if (!row.category) return usualCategory(book, type);
    const found = known(row.category);
    if (found) return found.id;
    const flow = type === "transfer" ? "savings" : type;
    let group = book.groups.find((g) => g.type === flow && sameName(g.name, row.group))?.id;
    if (!group && row.group && book.groups.length < 60) {
      group = newId();
      book.groups.push({ id: group, name: cut(row.group, 60), color: "#6B7FA8", type: flow });
    }
    const made = { id: newId(), name: cut(row.category, 60), group: group ?? groupOf(book, usualCategory(book, type))?.id ?? book.groups[0]?.id ?? "misc", icon: "tag.fill" };
    book.categories.push(made);
    result.newCategories.push(made.name);
    madeBy.categories.push(made.id);
    return made.id;
  };

  for (const row of described) {
    const currency = MONEY.has(row.currency) ? row.currency : start.settings.currency;
    const wallet = walletOf(book, walletFor(row.name, currency));
    Object.assign(wallet, { opening: row.opening, inNetWorth: row.inNetWorth, archived: row.archived });
    if (["spending", "cash", "savings", "investing", "retirement", "children", "debt", "other"].includes(row.kind)) wallet.kind = row.kind;
    if (row.country) wallet.country = row.country;
    if (row.invest) wallet.invest = row.invest;
    if (row.color) wallet.color = row.color;
    if (row.icon) wallet.icon = row.icon;
    result.setUp.push(wallet.name);
  }

  const seen = new Set();
  const already = new Set(start.entries.map((e) => e.id));
  const times = new Map();
  const add = (row, type, back) => {
    const entry = { id: "", type, amount: Math.abs(row.amount), wallet: walletFor(row.wallet, row.currency) };
    if (type === "transfer") {
      // One row names the wallet it goes to, which may be in another currency.
      const named = !back && row.to ? book.wallets.filter((w) => sameName(w.name, cut(row.to, 60))) : [];
      entry.to = named.length === 1 ? named[0].id : walletFor(back?.wallet ?? row.to, back?.currency ?? row.currency);
      if (back && back.currency !== row.currency) entry.toAmount = Math.abs(back.amount);
      else if (!back && row.toAmount && walletOf(book, entry.to)?.currency !== walletOf(book, entry.wallet)?.currency) entry.toAmount = Math.abs(row.toAmount);
    }
    const key = `${row.date}|${numberText(entry.amount)}|${type}|${entry.wallet}|${entry.to ?? ""}|${row.category}|${row.note}`;
    times.set(key, (times.get(key) || 0) + 1);
    Object.assign(entry, { id: `i${hash(key)}-${times.get(key)}`, category: categoryFor(row, type), note: row.note, date: row.date });
    seen.add(entry.id);
    if (already.has(entry.id)) result.known += 1;
    else {
      book.entries.push({ ...entry, ...(row.addedNow ? { now: true } : {}), imp: tag });
      result.added += 1;
    }
  };

  const signed = good.some((row) => row.amount < 0);
  const halves = [];
  for (const row of good) {
    const is = (...words) => words.some((word) => row.type.includes(word));
    if (is("transfer") || row.to) {
      if (row.to && row.to !== row.wallet) add(row, "transfer");
      else halves.push(row);
    } else if (is("income", "deposit") || row.type === "credit") add(row, "income");
    else if (is("expense", "spend") || row.type === "debit") add(row, "expense");
    else if (signed) add(row, row.amount < 0 ? "expense" : "income");
    else add(row, groupOf(book, known(row.category)?.id)?.type === "income" ? "income" : "expense");
  }
  // Some apps write a transfer as two rows, one leaving and one arriving.
  while (halves.length) {
    const out = halves.shift();
    const other = halves.findIndex((x) => x.date === out.date && x.wallet !== out.wallet && x.amount < 0 !== out.amount < 0 && (x.currency !== out.currency || Math.abs(x.amount) === Math.abs(out.amount)));
    if (other < 0) result.skipped.push({ row: out.number, reason: "A transfer without its other wallet" });
    else {
      const [back] = halves.splice(other, 1);
      if (out.amount < 0) add(out, "transfer", back);
      else add(back, "transfer", out);
    }
  }
  if (file.replace) {
    const kept = book.entries.filter((e) => seen.has(e.id) || !wasImported(e));
    result.removed = book.entries.length - kept.length;
    book.entries = kept;
    const used = new Set([...book.entries, ...book.bills].flatMap((e) => [e.wallet, e.to]));
    book.wallets = book.wallets.filter((w) => w.name !== "Imported" || w.opening || used.has(w.id) || w.id === book.settings.wallet);
    const still = new Set(book.entries.map((e) => e.imp));
    book.imports = (book.imports ?? []).filter((x) => still.has(x.id));
  }
  result.skipped.sort((a, b) => a.row - b.row);
  if (result.added || madeBy.wallets.length) {
    const name = cut([...String(file.name || "A file")].map((c) => (c < " " ? " " : c)).join(""), 80);
    book.imports = [...(book.imports ?? []), { id: tag, name, at: Math.floor(Date.now() / 1000), added: result.added, ...madeBy }].slice(-50);
  }
  return result;
}

/** Imports made before each one was labelled, kept under one name. */
export const BEFORE = "before";

/** Every earlier import, newest first, with how many of its transactions are still there. */
export function importsOf(book) {
  const left = new Map();
  for (const e of book.entries) if (wasImported(e)) left.set(e.imp ?? BEFORE, (left.get(e.imp ?? BEFORE) ?? 0) + 1);
  const list = (book.imports ?? []).map((x) => ({ ...x, left: left.get(x.id) ?? 0 })).reverse();
  return left.get(BEFORE) ? [...list, { id: BEFORE, name: "Imports from before this list", at: 0, added: left.get(BEFORE), left: left.get(BEFORE), wallets: [], categories: [] }] : list;
}

/**
 * Takes out one import: its transactions, and the wallets and categories it made that nothing else uses.
 * Typed entries, other imports and copies from Barakah stay as they are.
 */
export function removeImport(start, id) {
  const book = structuredClone(start);
  const record = (book.imports ?? []).find((x) => x.id === id) ?? { wallets: [], categories: [] };
  const theirs = (e) => wasImported(e) && (id === BEFORE ? !e.imp : e.imp === id);
  const before = book.entries.length;
  book.entries = book.entries.filter((e) => !theirs(e));
  const busy = [...book.entries, ...book.bills];
  const usedWallets = new Set([...busy.flatMap((e) => [e.wallet, e.to]), book.settings.wallet]);
  const usedCategories = new Set([...busy.map((e) => e.category), book.settings.expenseCategory, book.settings.incomeCategory, book.settings.transferCategory, ...book.budget.sections.flatMap((s) => s.lines.map((l) => l.category))]);
  const wallets = new Set(record.wallets.filter((w) => !usedWallets.has(w)));
  const categories = new Set(record.categories.filter((c) => !usedCategories.has(c)));
  book.wallets = book.wallets.filter((w) => !wallets.has(w.id));
  book.categories = book.categories.filter((c) => !categories.has(c.id));
  book.imports = (book.imports ?? []).filter((x) => x.id !== id);
  return { book, removed: before - book.entries.length, wallets: wallets.size, categories: categories.size };
}

/** The same kind of file, for a spreadsheet or another app. */
/**
 * The rows of a Daily export. With `wallets`, each wallet comes first, in its order, with everything
 * the importer needs to set it up the same: kind, net worth, archive, country, colour, icon and investment.
 */
export function tableRows(book, entries, { wallets = [], now = today() } = {}) {
  const fixed = (amount, wallet) => amount.toFixed(Math.max(2, digitsOf(walletOf(book, wallet)?.currency)));
  const key = (e) => `${e.date} ${e.id}`;
  const more = wallets.length > 0;
  const head = ["Date", "Type", "Amount", "Currency", "Category", "Category group", "Wallet", "To wallet", "To amount", "Note", ...(more ? ["Wallet kind", "In net worth", "Archived", "Country", "Colour", "Icon", "Investment"] : [])];
  const yes = (on) => (on ? "yes" : "no");
  // Only when something dated later was added now: "Scheduled" tells an import which of those wait for their day.
  const timed = entries.some((e) => e.now === true);
  if (timed) head.push("Scheduled");
  const when = (e) => (!timed ? [] : [e.now === true ? "no" : e.date > now ? "yes" : ""]);
  const described = wallets.map((w) => ["", "Wallet", fixed(w.opening, w.id), w.currency, "", "", w.name, "", "", "", w.kind, yes(w.inNetWorth), yes(w.archived), w.country ?? "", w.color, w.icon, w.invest ? INVESTING.get(w.invest) ?? "" : "", ...(timed ? [""] : [])]);
  const lines = [...entries].sort((a, b) => (key(a) < key(b) ? -1 : 1)).map((e) => [
    e.date, TYPES[e.type], (e.type === "income" ? "" : "-") + fixed(e.amount, e.wallet), walletOf(book, e.wallet)?.currency ?? "",
    categoryOf(book, e.category)?.name ?? "", groupOf(book, e.category)?.name ?? "", walletOf(book, e.wallet)?.name ?? "", walletOf(book, e.to)?.name ?? "",
    e.toAmount ? fixed(e.toAmount, e.to) : "", e.note ?? "", ...(more ? ["", "", "", "", "", "", ""] : []), ...when(e),
  ]);
  return [head, ...described, ...lines];
}

export function writeTable(book, entries, options) {
  const cell = (value) => {
    const text = String(value ?? "");
    // A spreadsheet would run a cell that starts like a formula; amounts are written by us and stay numbers.
    const safe = /^[=+@\t\r]/.test(text) || (/^-/.test(text) && !/^-\d+(\.\d+)?$/.test(text)) ? `'${text}` : text;
    return /[,"\n\r;]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
  };
  return `${tableRows(book, entries, options).map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`;
}
