/**
 * Reads transactions another app exported as a table of text (CSV), and writes the same kind of file.
 * The iPhone app has the same rules in DailyImport.swift: change both together.
 */
import { LIMITS } from "../limits.js";
import { COUNTRIES, digitsOf, MONEY } from "../countries.js";
import { today, validDay } from "./day.js";
import { COLORS, ICONS } from "./icons.js";
import { GREY, HOLDS_CASH, INVESTING, KINDS, NOTE_MOST, categoryOf, coins, countsBy, exchange, freshBook, groupOf, newId, putInBy, TYPES, usualCategory, usualWallet, walletOf } from "./book.js";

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
  toCurrency: ["To currency", ["to currency", "currency received"]],
  currency: ["Currency", ["currency", "currency code"]],
};
export const IMPORT_MAX_BYTES = 8_000_000;
/** The most a book can hold, the same as the server keeps (lib/dailyBook.js). */
export const DAILY_MOST = { entries: LIMITS.transactions, wallets: LIMITS.wallets, categories: LIMITS.categories, groups: 60, bytes: LIMITS.dailyBytes };

/**
 * A spreadsheet runs a cell that starts like a formula, so such words get a ' in front in a CSV file
 * (OWASP), and words that already start with ' before such a sign get one more. Reading takes one off,
 * so what comes back is exactly what was typed. A plain negative number needs nothing.
 */
const FORMULA = "[=+\\-@\\t\\r\\n\uFF1D\uFF0B\uFF0D\uFF20]";
const [RISKY, GUARDED] = [new RegExp(`^'*${FORMULA}`), new RegExp(`^'(?='*${FORMULA})`)];
export const guard = (text) => (RISKY.test(text) && !/^-\d+(\.\d+)?$/.test(text) ? `'${text}` : text);
export const unguard = (text) => text.replace(GUARDED, "");

/** The text without its mark, with one kind of line break and without Excel's own "sep=;" line, and what splits its cells. */
function opened(given) {
  const plain = given.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const said = /^"?sep=(.)"?[,;\t]*\n/i.exec(plain);
  const text = said ? plain.slice(said[0].length) : plain;
  const top = text.split("\n", 1)[0];
  return { text, comma: said && ",;\t".includes(said[1]) ? said[1] : [",", ";", "\t"].reduce((best, c) => (top.split(c).length > top.split(best).length ? c : best)) };
}

export function readTable(given) {
  const { text, comma } = opened(given);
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

/** How banks name the two columns money goes out and comes in by, and the balance after each line. */
const [OUT, IN, LEFT] = [/\b(debits?|withdrawals?|withdrawn|(paid|money) out)\b/i, /\b(credits?|deposits?|(paid|money) in)\b/i, /\bbalance\b/i];

/**
 * A bank's file often has money out in one column and money in in another. They become one amount, and whether it is
 * an expense or income. A line with both or neither keeps no amount, so it is left out and shown, never guessed.
 */
function joinSides(heads, rows) {
  const names = heads.map((h) => h.replaceAll("_", " "));
  const only = (side, other) => {
    const places = names.flatMap((name, i) => (side.test(name) && !other.test(name) && !LEFT.test(name) ? [i] : []));
    return places.length === 1 ? places[0] : -1;
  };
  const [out, into] = [only(OUT, IN), only(IN, OUT)];
  if (out < 0 || into < 0 || names.some((name) => /^\s*amount\s*$/i.test(name))) return null;
  // "Credit card" and "Debit card" are kinds of card, not sides: every line of a pair holds an amount or nothing.
  if (rows.some((row) => [out, into].some((i) => !/^[^\p{L}]*(\p{L}{1,3}\.?)?[^\p{L}]*(cr|dr)?\.?\s*$/iu.test(row[i] ?? "")))) return null;
  const has = (cell) => /[1-9]/.test(plainDigits(cell ?? ""));
  const bare = (cell) => cell.replace(/^\s*[-–−]/, "").replace(/\s*(cr|dr)\.?\s*$/i, "").replace(/^\s*\((.*)\)\s*$/, "$1").trim();
  return {
    out, into,
    heads: heads.map((h, i) => (i === out ? "Amount" : i === into ? "Expense or income" : h)),
    rows: rows.map((row) => {
      const [paid, got] = [has(row[out]), has(row[into])];
      const next = [...row];
      next[out] = paid === got ? "" : bare(row[paid ? out : into]);
      next[into] = paid === got ? "" : paid ? "expense" : "income";
      return next;
    }),
  };
}

function guessColumns(heads) {
  const names = heads.map((h) => h.toLowerCase().replaceAll("_", " ").trim());
  const found = {};
  for (const exact of [true, false]) {
    for (const [field, [, words]] of Object.entries(FIELDS)) {
      for (const word of words) {
        if (found[field] !== undefined) break;
        const place = names.findIndex((name, i) => !Object.values(found).includes(i) && (exact ? name === word : word.length > 3 && name.includes(word) && !(field === "amount" && (OUT.test(name) || IN.test(name) || LEFT.test(name)))));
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
  const plain = plainDigits(text).trim();
  // A real date in an Excel file is a count of days since the end of 1899.
  if (/^\d{5}(\.\d+)?$/.test(plain) && plain >= 20_000 && plain < 80_000) return new Date(Date.UTC(1899, 11, 30 + Math.floor(plain))).toISOString().slice(0, 10);
  // Excel also writes 15-Mar-26.
  const worded = /^(?:[a-z]+, )?(?:([a-z]{3,9}) (\d{1,2}),? (\d{4})|(\d{1,2})[ -]([a-z]{3,9})[ -](\d{4}|\d{2}))$/i.exec(plain);
  if (!worded) return null;
  const month = MONTHS.indexOf((worded[1] || worded[5]).slice(0, 3).toLowerCase()) + 1;
  const year = Number(worded[3] || worded[6]);
  return month ? validDay(year < 100 ? 2000 + year : year, month, Number(worded[2] || worded[4])) : null;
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
 * `decimal` is the file's own decimal mark, when the rest of the file shows it: "12,500" is twelve and a half dinars there.
 */
export function readAmount(given, decimal = "") {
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
    } else if (decimal === "," && mark === "." && grouped(digits.split(mark))) plain = digits.replace(".", "");
    else if (decimal !== "," && mark === "," && digits.length - last - 1 === 3 && grouped(digits.split(mark))) plain = digits.replace(",", "");
    else plain = digits.replace(",", ".");
  }
  if (!/\d/.test(plain) || !Number.isFinite(Number(plain))) return null;
  return minus ? -Number(plain) : Number(plain);
}

/**
 * "," when a file writes its decimals with a comma, as Excel does in much of Europe: some amount shows it
 * ("12,50") and none shows the opposite ("12.50" or "1,234.50").
 */
function decimalOf(cells) {
  const seen = (...signs) => cells.some((c) => signs.some((sign) => sign.test(c)));
  return seen(/\d,\d{1,2}(?!\d|,)/, /\d,\d{4,}/, /\.\d{3},\d/) && !seen(/\d\.\d{1,2}(?!\d|\.)/, /\d\.\d{4,}/, /,\d{2,3}[.,]\d/) ? "," : "";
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
  if (/^\s*[{[]\s*"/.test(text.slice(0, 200))) throw new Error("This is a backup, with no table of transactions in it. Open Reports and backup, then Import, to bring it back.");
  if (/^\uFEFF?"?# Summary/.test(text)) throw new Error("This is the CSV of a whole year from Reports, which is for reading: it has no table of transactions Barakah can bring back. Use that year's Excel file, or a backup.");
  if (!first || first.length < 2 || !rest.length) throw new Error("This file has no table of transactions in it. Export a CSV file and choose that.");
  let heads = first.map((h) => h.trim());
  // Row numbers as a spreadsheet shows them, empty rows counted.
  const kept = rest.map((row, i) => [row, i + 2]).filter(([row]) => row.some((cell) => cell.trim()));
  let rows = kept.map(([row]) => row);
  const lines = kept.map(([, line]) => line);
  const sides = joinSides(heads, rows);
  if (sides) ({ heads, rows } = sides);
  const columns = { ...guessColumns(heads), ...(sides ? { amount: sides.out, type: sides.into } : {}) };
  const dates = columns.date === undefined ? [] : rows.map((row) => row[columns.date] ?? "");
  const slashed = dates.map(numbers).filter((n) => n && n[0] <= 31 && n[2] > 31);
  const [mustDay, mustMonth] = [slashed.some((n) => n[0] > 12), slashed.some((n) => n[1] > 12)];
  const dayUnsure = slashed.length > 0 && !mustDay && !mustMonth;
  // Dots, and semicolons between cells, are how places that write the day first save a file.
  const semicolons = opened(text).comma === ";";
  return { heads, rows, lines, columns, semicolons, dayFirst: mustDay || (dayUnsure && (semicolons || dates.some((d) => /^\s*\d{1,2}\./.test(d)))), dayUnsure };
}

/**
 * Why a chosen file cannot be Daily's, by how it starts: a PDF or a picture is for reading only.
 * @param {Uint8Array} bytes @returns {string} nothing when it may be a table
 */
export function wrongFile(bytes) {
  const starts = (...codes) => codes.every((code, i) => bytes[i] === code);
  if (starts(0x25, 0x50, 0x44, 0x46)) return "A PDF is for reading and printing only. To bring transactions in, export a CSV or Excel file and choose that.";
  if (starts(0x89, 0x50, 0x4e, 0x47) || starts(0xff, 0xd8, 0xff) || starts(0x47, 0x49, 0x46, 0x38)) return "A photo is for looking at only. To bring transactions in, export a CSV or Excel file and choose that.";
  if (starts(0xd0, 0xcf, 0x11, 0xe0)) return "This is a locked or very old Excel file. If Barakah locked it, open Reports and backup, then Import. If not, save it again as .xlsx or CSV.";
  return "";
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

/** One of several: "taxes" is "tax", "movies" is "movie", "groceries" is "grocery". */
function single(w) {
  if (w === "buses") return "bus";
  if (w.length > 4 && w.endsWith("ies")) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && w.endsWith("ie")) return `${w.slice(0, -2)}y`;
  if (w.length > 4 && /(x|z|ss|sh|ch)es$/.test(w)) return w.slice(0, -2);
  return w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w;
}
/** "Food & drinks" and "Food and drink", or "Hair cut" and "Haircuts", read the same. */
const wordsOf = (name) => name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w && w !== "and").map(single);
export const nameKey = (name) => wordsOf(name).join("");

/** What other apps call the groups every book starts with. */
const GROUP_WORDS = {
  home: "housing home house household", food: "food fooddrink fooddining dining", transport: "transport transportation autotransport",
  life: "lifestyle", fun: "entertainment leisure", giving: "giving charity donation", misc: "misc miscellaneou miscellaneous other general uncategorized",
  income: "income", savings: "saving transfer",
};
/** The first word that fits gives a new category its icon. A whole word fits, or its beginning where a * says so: "Business" is no bus. */
const ICON_WORDS = [
  ["restaurant dining lunch dinner", "fork.knife"], ["grocer* food supermarket*", "basket.fill"], ["coffee cafe", "cup.and.saucer.fill"],
  ["uber taxi cab lyft", "car.fill"], ["fuel petrol", "fuelpump.fill"], ["bus train metro transport* transit", "tram.fill"], ["flight airline airfare", "airplane"], ["travel* trip visa", "suitcase.fill"],
  ["phone* telephone* mobile", "phone.fill"], ["internet wifi broadband", "wifi"], ["tv television cable", "tv.fill"], ["electric* utilit*", "bolt.fill"], ["insurance", "umbrella.fill"], ["service repair*", "wrench.adjustable.fill"],
  ["baby child* kid family", "figure.and.child.holdinghands"], ["pharmac* medicine*", "pills.fill"], ["doctor dentist* dental", "stethoscope"], ["health* medical*", "cross.case.fill"],
  ["workout gym fitness cardio", "dumbbell.fill"], ["hair*", "scissors"], ["cloth* shoe", "tshirt.fill"], ["school education* tuition*", "graduationcap.fill"], ["subscription* streaming", "play.rectangle.fill"], ["entertainment movy cinema", "popcorn.fill"],
  ["zakat mosque", "moon.stars.fill"], ["donation* charity* sadaqah", "heart.fill"], ["gift*", "gift.fill"], ["cashback card", "creditcard.fill"], ["refund*", "arrow.uturn.backward"], ["tax", "building.columns.fill"],
  ["stock* share crypto* invest*", "chart.line.uptrend.xyaxis"], ["saving*", "banknote.fill"], ["salary* work business*", "briefcase.fill"], ["car", "car.fill"], ["rent house* housing home mortgage*", "house.fill"], ["shop*", "cart.fill"],
].map(([words, icon]) => [words.split(" "), icon]);
const fitsWord = (word, w) => (word.endsWith("*") ? w.startsWith(word.slice(0, -1)) : w === word);
export const iconFor = (name) => ICON_WORDS.find(([words]) => wordsOf(name).some((w) => words.some((word) => fitsWord(word, w))))?.[1] ?? "tag.fill";

/** "IN" or "India", as its code. */
function countryNamed(text) {
  const said = text.trim().toLowerCase();
  if (!said) return "";
  return COUNTRIES.has(said.toUpperCase()) ? said.toUpperCase() : [...COUNTRIES.values()].find((c) => c.name.toLowerCase() === said || c.short.toLowerCase() === said)?.code ?? "";
}

/** A colour no group has yet, never slate, so two groups can be told apart in the ring. */
const freshColor = (book) => {
  const list = Object.keys(COLORS).filter((c) => c !== GREY);
  return list.find((c) => !book.groups.some((g) => g.color.toUpperCase() === c)) ?? list[book.groups.length % list.length];
};

/** An entry some import made, by the shape of its id. */
export const wasImported = (entry) => /^i[0-9a-z]+-\d+$/.test(entry.id);

const cut = (text, most) => [...text].slice(0, most).join("");
/** As much as the server takes, by whole characters: it counts an emoji as two. */
const fit = (text, most) => {
  let kept = cut(text, most);
  while (kept.length > most) kept = cut(kept, [...kept].length - 1);
  return kept;
};
/** A name as it is compared: "CASH" is "Cash". */
const fold = (name) => name.normalize("NFC").toLowerCase();
/** The currency a cell names, by code, symbol or name. Null when it names one Barakah does not know. */
function currencyNamed(text) {
  const said = text.toUpperCase();
  if (MONEY.has(said)) return said;
  if (said.includes("INR") || said === "₹") return "INR";
  if (said.includes("USD") || said === "$") return "USD";
  return [...MONEY.values()].find((m) => m.symbol.trim().toUpperCase() === said || m.name.toUpperCase() === said)?.code ?? null;
}

/**
 * Puts every row into a copy of the book. Importing the same file again adds nothing twice, even into the
 * book it was exported from: a row that says the same as a typed entry is that entry, each one once, so
 * two coffees on one day stay two.
 * A row whose type is "Wallet" describes a wallet: its amount is what was in it before its first entry, or
 * as its Date began. "Group" and "Category" rows do the same for those. Only what this import makes is set
 * up from them: a wallet already here is never changed.
 * With `file.replace`, entries from earlier imports that this file does not have are taken out.
 * @param {string} [now] today, for a later-dated row: Buddy's export says which of those were
 * scheduled, and the rest were added with "Add now", so they are already in the wallets.
 * @param {{ rates?: object | number, keep?: Iterable<string> }} [more] today's rates, for a transfer that
 * does not say what arrived; and ids of entries that are in the file but were left out of its rows because
 * they are already here.
 */
export function importInto(file, start, now = today(), { rates, keep = [] } = {}) {
  const book = structuredClone(start);
  const result = { book, added: 0, known: 0, newWallets: [], newCategories: [], setUp: [], removed: 0, skipped: [], shortened: 0, full: "" };
  // This import's own label, on every entry it adds and in the list of earlier imports.
  const tag = newId();
  const madeBy = { wallets: [], categories: [], groups: [], openings: [] };
  const good = [];
  const described = [];
  const looks = [];
  const place = (head) => file.heads.findIndex((h) => h.toLowerCase() === head);
  const at = Object.fromEntries(["wallet kind", "in net worth", "archived", "country", "investment", "colour", "color", "icon", "goal", "cash in it", "category kind", "left out of budget", "scheduled", "put in", "updated"].map((head) => [head, place(head)]));
  const { amount: amountAt, toAmount: toAmountAt, currency: currencyAt } = file.columns;
  let decimal = decimalOf(file.rows.flatMap((row) => [row[amountAt] ?? "", row[toAmountAt] ?? ""]));
  // Dinars alone, "12,500" in every row, show no decimal mark; semicolons between cells do.
  if (!decimal && file.semicolons && !file.rows.some((row) => /\d\.\d/.test(row[amountAt] ?? "")) && file.rows.some((row) => digitsOf((row[currencyAt] ?? "").trim().toUpperCase()) === 3)) decimal = ",";
  const amountIn = (text) => {
    const amount = readAmount(text, decimal);
    return amount !== null && Math.abs(amount) <= 1e12 ? amount : null;
  };
  file.rows.forEach((row, i) => {
    const number = file.lines?.[i] ?? i + 2;
    const cell = (field) => (row[file.columns[field] ?? -1] ?? "").trim();
    const words = (field) => unguard(cell(field));
    const extra = (head) => (row[at[head]] ?? "").trim();
    const says = (head) => extra(head).toLowerCase();
    const skip = (reason) => result.skipped.push({ row: number, reason });
    const shown = (text) => `"${cut(text, 40)}"`;
    const type = cell("type").toLowerCase();
    const money = cell("currency");
    const currency = money ? currencyNamed(money) : cell("amount").includes("₹") ? "INR" : cell("amount").includes("$") ? "USD" : start.settings.currency;
    if ((type === "group" || type === "category") && !cell("date")) {
      const kind = says("category kind");
      if (!words(type === "group" ? "group" : "category")) return skip(`${type === "group" ? "Category group" : "Category"} is empty. Give it a name, or take this row out.`);
      return looks.push({ row: type, name: fit(words("category"), 60), group: fit(words("group"), 60), type: ["expense", "income", "savings"].includes(kind) ? kind : "expense", hidden: says("archived") === "yes",
        color: /^#[0-9a-f]{6}$/.test(says("colour") || says("color")) ? (says("colour") || says("color")).toUpperCase() : "", icon: ICONS.find((name) => name === extra("icon")) });
    }
    if (currency === null) return skip(`Currency: ${shown(money)} is not one Barakah knows. Use three letters, like USD or INR.`);
    if (type === "wallet") {
      const opening = cell("amount") ? amountIn(cell("amount")) : 0;
      if (!cell("wallet")) return skip("Wallet is empty. Give this wallet a name.");
      if (opening === null) return skip(`Amount: ${shown(cell("amount"))} is not an amount. Write a plain number, like 42.50.`);
      const color = says("colour") || says("color");
      const part = (head) => (extra(head) ? amountIn(extra(head)) : null);
      return described.push({ name: words("wallet"), currency, country: countryNamed(extra("country")), opening, day: readDay(cell("date"), file.dayFirst), kind: says("wallet kind"), inNetWorth: says("in net worth") !== "no", archived: says("archived") === "yes",
        color: /^#[0-9a-f]{6}$/.test(color) ? color.toUpperCase() : undefined, icon: ICONS.find((name) => name === says("icon") || name === extra("icon")), invest: [...INVESTING].find(([id, label]) => [id, label.toLowerCase()].includes(says("investment")))?.[0], goal: part("goal"), cash: part("cash in it"), start: part("put in"), valuedOn: readDay(extra("updated"), file.dayFirst) });
    }
    const date = readDay(cell("date"), file.dayFirst);
    if (!date) return skip(file.columns.date === undefined ? "No Date column is chosen. Choose it under Columns." : cell("date") ? `Date: ${shown(cell("date"))} is not a day Barakah can read. Write it like 2026-03-15.` : "Date is empty. Write a day like 2026-03-15.");
    const amount = amountIn(cell("amount"));
    if (amount === null) return skip(amountAt === undefined ? "No Amount column is chosen. Choose it under Columns." : cell("amount") ? `Amount: ${shown(cell("amount"))} is not an amount. Write a plain number, like 42.50.` : "Amount is empty. Write a plain number, like 42.50.");
    const moves = type.includes("transfer") || Boolean(cell("to"));
    const toAmount = moves && cell("toAmount") ? amountIn(cell("toAmount")) : 0;
    if (toAmount === null) return skip(`To amount: ${shown(cell("toAmount"))} is not an amount. Write a plain number, like 42.50, or leave it empty.`);
    const toCurrency = moves && cell("toCurrency") ? currencyNamed(cell("toCurrency")) : "";
    if (toCurrency === null) return skip(`To currency: ${shown(cell("toCurrency"))} is not one Barakah knows. Use three letters, like USD or INR.`);
    // A note too long to keep is shortened, and counted so the person is told before anything is added.
    const note = fit(words("note"), NOTE_MOST);
    if (note !== words("note")) result.shortened += 1;
    return good.push({ number, date, amount, currency, type: type || bankSide(cell("amount")), category: words("category"), group: words("group"), note, wallet: words("wallet"), to: words("to"), toAmount: Math.abs(toAmount), toCurrency,
      off: says("left out of budget") === "yes", addedNow: at.scheduled >= 0 && date > now && !["yes", "true", "1"].includes(says("scheduled")) });
  });

  /* ---------- Wallets ---------- */

  let names = null;
  /** Wallets already here, by the name a file gives them. */
  const named = (name) => {
    names ??= [...walletNames(book)].map(([id, label]) => [fold(label), walletOf(book, id)]);
    return names.filter(([label]) => label === fold(name)).map(([, wallet]) => wallet);
  };
  const walletFor = (given, currency) => {
    const usual = usualWallet(book);
    if (!given && usual?.currency === currency) return usual.id;
    const name = fit(given || "Imported", 60);
    const list = named(name);
    const found = list.find((w) => w.currency === currency) || (file.columns.currency === undefined ? list[0] : null);
    if (found) return found.id;
    const made = { id: newId(), name, kind: "spending", icon: "creditcard.fill", color: "#3D7A9A", currency, opening: 0, inNetWorth: true, archived: false };
    book.wallets.push(made);
    names = null;
    result.newWallets.push(name);
    madeBy.wallets.push(made.id);
    return made.id;
  };
  /** The wallet a one-row transfer goes to, never the one it leaves. Nothing when the row names no other. */
  const arrivesIn = (row, from) => {
    if (row.toCurrency) {
      const id = fold(row.to) === fold(row.wallet) && row.toCurrency === row.currency ? from : walletFor(row.to, row.toCurrency);
      return id === from ? null : id;
    }
    const list = named(fit(row.to, 60)).filter((w) => w.id !== from);
    if (!list.length) return fold(row.to) === fold(row.wallet) ? null : walletFor(row.to, row.currency);
    // Two of one name: a different amount arriving says it is the one in another currency.
    const crossed = row.toAmount > 0 && row.toAmount !== Math.abs(row.amount);
    return (list.find((w) => (w.currency !== row.currency) === crossed) ?? list[0]).id;
  };

  /* ---------- Groups and categories ---------- */

  const usual = freshBook();
  const typeOf = (c) => book.groups.find((g) => g.id === c.group)?.type;
  const nameOfGroup = (c) => book.groups.find((g) => g.id === c.group)?.name ?? "";
  /** One every book starts with, that nobody has changed yet. */
  const untouched = (c) => {
    const first = categoryOf(usual, c.id);
    return Boolean(first && first.name === c.name && first.group === c.group && first.icon === c.icon && !c.removed);
  };
  const addGroup = (name, color, type) => {
    const id = newId();
    book.groups.push({ id, name: fit(name, 60), color: color || freshColor(book), type });
    madeBy.groups.push(id);
    return id;
  };
  const addCategory = (name, group, icon, hidden = false) => {
    const made = { id: newId(), name: fit(name, 60), group, icon, ...(hidden ? { removed: true } : {}) };
    book.categories.push(made);
    result.newCategories.push(made.name);
    madeBy.categories.push(made.id);
    return made.id;
  };
  const ready = new Map();
  const lookKey = (name, group) => `${fold(name)}|${fold(group)}`;
  for (const look of looks.filter((x) => x.row === "group")) {
    const here = book.groups.find((g) => g.type === look.type && sameName(g.name, look.group));
    const first = here && usual.groups.find((g) => g.id === here.id);
    if (!here) {
      if (book.groups.length < DAILY_MOST.groups) addGroup(look.group, look.color, look.type);
    } else if (look.color && first?.color === here.color) here.color = look.color;
  }
  const inUse = new Set([...start.entries, ...start.bills].map((e) => e.category));
  const taken = new Set();
  // Those already in the group they name go first, so one that is new in another group never takes them.
  const settled = (look) => book.categories.some((c) => fold(c.name) === fold(look.name) && typeOf(c) === look.type && sameName(nameOfGroup(c), look.group));
  const inOrder = looks.filter((x) => x.row === "category").map((look) => [look, settled(look)]);
  for (const [look] of [...inOrder.filter(([, yes]) => yes), ...inOrder.filter(([, yes]) => !yes)]) {
    const group = book.groups.find((g) => g.type === look.type && sameName(g.name, look.group))?.id ?? (look.group ? addGroup(look.group, look.color, look.type) : usualCategoryGroup(book, look.type));
    const list = book.categories.filter((c) => fold(c.name) === fold(look.name) && typeOf(c) === look.type);
    let here = list.find((c) => c.group === group && !taken.has(c.id));
    // The one every book starts with, moved or hidden in the file's book, unless it is already in use here.
    here ??= list.find((c) => untouched(c) && !inUse.has(c.id) && !taken.has(c.id));
    if (here && untouched(here)) {
      Object.assign(here, { name: look.name, group, icon: look.icon ?? here.icon });
      if (look.hidden && !inUse.has(here.id)) here.removed = true;
    }
    // Moved to another group since: it stays where it is now.
    here ??= list.find((c) => !taken.has(c.id) && !madeBy.categories.includes(c.id));
    const id = here?.id ?? addCategory(look.name, group, look.icon ?? iconFor(look.name), look.hidden);
    taken.add(id);
    ready.set(lookKey(look.name, look.group), [...(ready.get(lookKey(look.name, look.group)) ?? []), id]);
  }

  const known = (name) => book.categories.find((c) => sameLetters(c.name, name));
  const asked = new Map();
  const findCategory = (row, type) => {
    const fits = (c) => typeOf(c) === type;
    const pick = (list) => list.find(fits) ?? list[0];
    const said = (ready.get(lookKey(row.category, row.group)) ?? []).map((id) => categoryOf(book, id));
    // The same name in the same group is the same category, whichever way the money went.
    const exact = pick(said) ?? (row.group ? pick(book.categories.filter((c) => sameName(c.name, row.category) && sameName(nameOfGroup(c), row.group))) : undefined);
    if (exact) return exact.id;
    // An expense called Refund is not income: only a group of its own kind will do.
    const alike = book.categories.filter((c) => fits(c) && sameLetters(c.name, row.category));
    const found = alike.find((c) => sameName(c.name, row.category)) ?? alike[0]
      ?? book.categories.find((c) => fits(c) && !c.removed && nameKey(row.category) && nameKey(c.name) === nameKey(row.category));
    if (found) return found.id;
    const groups = book.groups.filter((g) => g.type === type);
    // Another app's "Transportation" belongs in Transport, not in a second group beside it.
    const wanted = nameKey(row.group);
    const usualGroup = Object.keys(GROUP_WORDS).find((id) => GROUP_WORDS[id].split(" ").includes(wanted));
    let group = (groups.find((g) => sameName(g.name, row.group)) ?? (wanted && groups.find((g) => nameKey(g.name) === wanted))
      ?? (usualGroup && groups.find((g) => g.id === (type === "income" ? "income" : usualGroup))))?.id;
    if (!group && row.group && book.groups.length < DAILY_MOST.groups) group = addGroup(row.group, "", type);
    // One that newer books start with keeps the icon it has there.
    const starter = usual.categories.find((c) => sameName(c.name, row.category) && usual.groups.find((g) => g.id === c.group)?.type === type);
    return addCategory(row.category, group ?? usualCategoryGroup(book, type), starter?.icon ?? iconFor(row.category));
  };
  const categoryFor = (row, type) => {
    // Whatever another app called it, a transfer is a transfer.
    if (type === "transfer" || !row.category) return usualCategory(book, type);
    const key = JSON.stringify([type, row.category, row.group]);
    if (!asked.has(key)) asked.set(key, findCategory(row, type));
    return asked.get(key);
  };

  /* ---------- Each wallet the file describes ---------- */

  const madeHere = new Set();
  const opensOn = new Map();
  const imported = new Set((start.imports ?? []).flatMap((x) => x.wallets));
  for (const row of described) {
    const before = book.wallets.length;
    const wallet = walletOf(book, walletFor(row.name, row.currency));
    if (book.wallets.length > before) madeHere.add(wallet.id);
    if (row.day) opensOn.set(wallet.id, row.day);
    if (!madeHere.has(wallet.id)) {
      // One an earlier import made starts where this file says, when this file takes that import's place.
      if (file.replace && imported.has(wallet.id)) opensOn.set(wallet.id, { day: row.day, opening: row.opening, start: row.start });
      continue;
    }
    Object.assign(wallet, { opening: row.opening, inNetWorth: row.inNetWorth, archived: row.archived });
    if (Object.hasOwn(KINDS, row.kind)) wallet.kind = row.kind;
    if (row.country) wallet.country = row.country;
    if (row.invest) wallet.invest = row.invest;
    if (row.color) wallet.color = row.color;
    if (row.icon) wallet.icon = row.icon;
    if (row.goal > 0) wallet.goal = row.goal;
    if (row.cash !== null && row.cash >= 0) wallet.cash = row.cash;
    // What the file does not say stays unknown.
    if (HOLDS_CASH.includes(wallet.kind)) for (const part of ["start", "valuedOn"]) if (row[part] !== null) wallet[part] = row[part];
    if (row.day) madeBy.openings.push({ wallet: wallet.id, by: 0, day: row.day });
    if (!result.setUp.includes(wallet.name)) result.setUp.push(wallet.name);
  }

  /* ---------- Transactions ---------- */

  const planned = [];
  const times = new Map();
  const add = (row, type, back, to) => {
    const entry = { id: "", type, amount: Math.abs(row.amount), wallet: walletFor(row.wallet, row.currency) };
    if (type === "transfer") {
      entry.to = to ?? walletFor(back.wallet, back.currency);
      const [from, into] = [entry.wallet, entry.to].map((id) => walletOf(book, id).currency);
      if (back && back.currency !== row.currency) entry.toAmount = Math.abs(back.amount);
      else if (!back && row.toAmount && (from !== into || row.toAmount !== entry.amount)) entry.toAmount = row.toAmount;
      // Without what arrived, 100 dollars must not be read as 100 rupees: it is worked out now, and kept.
      else if (from !== into) entry.toAmount = converted(rates, row.date, now, entry.amount, from, into);
    }
    const key = `${row.date}|${numberText(entry.amount)}|${type}|${entry.wallet}|${entry.to ?? ""}|${row.category}|${row.note}`;
    times.set(key, (times.get(key) || 0) + 1);
    entry.id = `i${hash(key)}-${times.get(key)}`;
    planned.push([row, entry]);
  };

  const signed = good.some((row) => row.amount < 0);
  const halves = [];
  for (const row of good) {
    const is = (...words) => words.some((word) => row.type.includes(word));
    if (is("transfer") || row.to) {
      const to = row.to ? arrivesIn(row, walletFor(row.wallet, row.currency)) : null;
      if (to) add(row, "transfer", null, to);
      else halves.push(row);
    } else if (is("income", "deposit") || row.type === "credit") add(row, "income");
    else if (is("expense", "spend") || row.type === "debit") add(row, "expense");
    else if (signed) add(row, row.amount < 0 ? "expense" : "income");
    else add(row, groupOf(book, known(row.category)?.id)?.type === "income" ? "income" : "expense");
  }
  // Some apps write a transfer as two rows, one leaving and one arriving.
  while (halves.length) {
    const out = halves.shift();
    const other = halves.findIndex((x) => x.date === out.date && (x.wallet !== out.wallet || x.currency !== out.currency) && x.amount < 0 !== out.amount < 0 && (x.currency !== out.currency || Math.abs(x.amount) === Math.abs(out.amount)));
    if (other < 0) result.skipped.push({ row: out.number, reason: "To wallet is empty, and no other row shows where this transfer arrived. Name the wallet it went to." });
    else {
      const [back] = halves.splice(other, 1);
      if (out.amount < 0) add(out, "transfer", back);
      else add(back, "transfer", out);
    }
  }

  const seen = new Set(keep);
  const already = new Set(start.entries.map((e) => e.id));
  for (const [, entry] of planned) if (already.has(entry.id)) seen.add(entry.id);
  // Entries already here that no row has claimed by its id, by what they say.
  const same = (e) => `${e.date}|${amountText(e.amount)}|${e.type}|${e.wallet}|${e.to ?? ""}|${unguard(e.note.normalize("NFC").replaceAll("\r\n", "\n").trim())}`;
  const waiting = new Map();
  for (const e of start.entries) if (!seen.has(e.id)) waiting.set(same(e), [...(waiting.get(same(e)) ?? []), e]);
  const older = new Map();
  // What reached another wallet, as it is kept.
  const reached = (e) => e.toAmount ?? e.amount;
  for (const [row, entry] of planned) {
    // One already here keeps the category it was given since, and brings no empty category back.
    if (already.has(entry.id)) {
      result.known += 1;
      continue;
    }
    const list = waiting.get(same({ ...entry, date: row.date, note: row.note })) ?? [];
    const twin = list.findIndex((e) => entry.type === "transfer" || !row.category || nameKey(categoryOf(start, e.category)?.name ?? "") === nameKey(row.category) || fold(categoryOf(start, e.category)?.name ?? "") === fold(row.category));
    if (twin >= 0) {
      seen.add(list.splice(twin, 1)[0].id);
      result.known += 1;
      continue;
    }
    Object.assign(entry, { category: categoryFor(row, entry.type), note: row.note, date: row.date });
    book.entries.push({ ...entry, ...(row.off ? { off: true } : {}), ...(row.addedNow ? { now: true } : {}), imp: tag });
    seen.add(entry.id);
    result.added += 1;
    const moved = (id, by) => older.set(id, [...(older.get(id) ?? []), [row.date, by, putInBy(book, entry, id, reached)]]);
    moved(entry.wallet, entry.type === "income" ? entry.amount : -entry.amount);
    if (entry.type === "transfer") moved(entry.to, entry.toAmount ?? entry.amount);
  }
  if (file.replace) {
    const kept = book.entries.filter((e) => seen.has(e.id) || !wasImported(e));
    result.removed = book.entries.length - kept.length;
    book.entries = kept;
  }
  for (const [id, says] of opensOn) {
    if (madeHere.has(id)) continue;
    const wallet = walletOf(book, id);
    let [by, put] = [0, 0];
    let day = says;
    if (typeof says === "object") {
      day = says.day;
      // What the file says was in it that day, less what is here from before then.
      const before = book.entries.filter((e) => day && e.date < day).reduce((sum, e) => sum + (e.wallet === id ? (e.type === "income" ? e.amount : -e.amount) : 0) + (e.to === id ? e.toAmount ?? e.amount : 0), 0);
      by = says.opening - before - wallet.opening;
      if (wallet.start != null && says.start !== null) put = says.start - book.entries.filter((e) => day && e.date < day).reduce((sum, e) => sum + putInBy(book, e, id, reached), 0) - wallet.start;
      if (Math.abs(by) < 1e-9 && Math.abs(put) < 1e-9) continue;
      result.setUp.push(wallet.name);
    } else {
      // An earlier import set it up as of a later day. Older entries were already in that figure, so they come off it.
      const known = (start.imports ?? []).flatMap((x) => x.openings ?? []).filter((x) => x.wallet === id).map((x) => x.day).sort()[0];
      if (!known || day >= known || !result.added) continue;
      const early = (older.get(id) ?? []).filter(([date]) => date < known);
      by = -early.reduce((sum, [, amount]) => sum + amount, 0);
      if (wallet.start != null) put = -early.reduce((sum, [, , amount]) => sum + amount, 0);
    }
    wallet.opening = coins(wallet.currency, wallet.opening + by);
    put = coins(wallet.currency, put);
    if (put) wallet.start = coins(wallet.currency, wallet.start + put);
    if (day) madeBy.openings.push({ wallet: id, by: coins(wallet.currency, by), day, ...(put ? { start: put } : {}) });
  }
  if (file.replace) {
    const used = new Set([...book.entries, ...book.bills].flatMap((e) => [e.wallet, e.to]));
    book.wallets = book.wallets.filter((w) => w.name !== "Imported" || w.opening || used.has(w.id) || w.id === book.settings.wallet);
    const still = new Set(book.entries.map((e) => e.imp));
    book.imports = (book.imports ?? []).filter((x) => still.has(x.id));
  }
  result.skipped.sort((a, b) => a.row - b.row);
  if (result.added || madeBy.wallets.length || madeBy.categories.length) {
    const name = fit([...String(file.name || "A file")].map((c) => (c < " " ? " " : c)).join(""), 80);
    const { groups, openings, ...rest } = madeBy;
    book.imports = [...(book.imports ?? []), { id: tag, name, at: Math.floor(Date.now() / 1000), added: result.added, ...rest, ...(groups.length ? { groups } : {}), ...(openings.length ? { openings } : {}) }].slice(-50);
  }
  result.full = tooFull(book);
  return result;
}

const usualCategoryGroup = (book, type) => (type === "savings" ? book.groups.find((g) => g.type === "savings") : groupOf(book, usualCategory(book, type)))?.id ?? book.groups[0]?.id ?? "misc";

/** Why a book is more than the server keeps, in words for the preview. Nothing when it fits. */
function tooFull(book) {
  for (const [part, words] of [["entries", "transactions"], ["wallets", "wallets"], ["categories", "categories"], ["groups", "category groups"]]) {
    if (book[part].length > DAILY_MOST[part]) return `Daily holds up to ${DAILY_MOST[part].toLocaleString("en-US")} ${words}, and this would make ${book[part].length.toLocaleString("en-US")}. Export a shorter time, or take rows out of the file.`;
  }
  // Counting letters takes a moment, so only a book that could be near the limit is counted.
  if (book.entries.length > 2000 && new TextEncoder().encode(JSON.stringify(book)).length > DAILY_MOST.bytes) return "This is more than Daily can hold. Export a shorter time, or take rows out of the file.";
  return "";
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
  // What this import took off a wallet's start, for entries older than it knew, goes back with them.
  for (const x of record.openings ?? []) {
    const wallet = walletOf(book, x.wallet);
    if (wallet && x.by) wallet.opening = coins(wallet.currency, wallet.opening - x.by);
    if (wallet?.start != null && x.start) wallet.start = coins(wallet.currency, wallet.start - x.start);
  }
  const wallets = new Set(record.wallets.filter((w) => !usedWallets.has(w)));
  const categories = new Set(record.categories.filter((c) => !usedCategories.has(c)));
  book.wallets = book.wallets.filter((w) => !wallets.has(w.id));
  book.categories = book.categories.filter((c) => !categories.has(c.id));
  const groups = new Set((record.groups ?? []).filter((g) => !book.categories.some((c) => c.group === g)));
  book.groups = book.groups.filter((g) => !groups.has(g.id));
  book.imports = (book.imports ?? []).filter((x) => x.id !== id);
  return { book, removed: before - book.entries.length, wallets: wallets.size, categories: categories.size };
}

/** Every column of a Barakah file, always all of them and in this order. IMPORT_COLUMNS says what each one means. */
export const COLUMNS = [
  "Date", "Type", "Amount", "Currency", "Category", "Category group", "Wallet", "To wallet", "To amount", "To currency", "Note", "Left out of budget",
  "Wallet kind", "In net worth", "Archived", "Country", "Colour", "Icon", "Investment", "Goal", "Cash in it", "Category kind", "Scheduled", "Put in", "Updated",
];

/** An amount with its currency's decimals, and more only when it has more, so it reads back as the same number. */
function amountText(amount, digits = 2) {
  for (let places = Math.max(2, digits); places < 8; places += 1) {
    const text = amount.toFixed(places);
    if (Math.abs(Number(text) - amount) < 1e-9) return text;
  }
  return amount.toFixed(8);
}

/** What moved between two currencies, at the rate of its day: a finished month's own average, otherwise today's. */
const converted = (rates, date, now, amount, from, to) => {
  const month = date.slice(0, 7) < now.slice(0, 7) && typeof rates === "object" ? rates?.months?.[date.slice(0, 7)] : null;
  return coins(to, exchange(month ? { ...rates, ...month } : rates, amount, from, to));
};

/**
 * Each wallet's name in a file, by its id. Two wallets in one currency with the same name would become one
 * when the file comes back, so the second is "Cash (2)".
 */
function walletNames(book) {
  const [names, used] = [new Map(), new Set()];
  const key = (name, wallet) => `${fold(name)}|${wallet.currency}`;
  for (const wallet of book.wallets) {
    let { name } = wallet;
    for (let n = 2; used.has(key(name, wallet)); n += 1) name = `${fit(wallet.name, 60 - ` (${n})`.length)} (${n})`;
    used.add(key(name, wallet));
    names.set(wallet.id, name);
  }
  return names;
}

/**
 * The rows of a Daily export, the same on the iPhone (DailySums.tableRows).
 * With `wallets`, rows that describe each wallet come first, in order, then each group and category that is
 * not one every book starts with. `from` is the first day in the file: a wallet's row then says what was in it
 * as that day began, so a file of one month brings the right balance back.
 * @param {{ wallets?: object[], now?: string, from?: string, rates?: object | number }} [options]
 */
export function tableRows(book, entries, { wallets = [], now = today(), from = "", rates } = {}) {
  const money = (id) => walletOf(book, id)?.currency;
  const names = walletNames(book);
  const line = (cells) => COLUMNS.map((name) => cells[name] ?? "");
  const yes = (on) => (on ? "yes" : "no");
  const before = new Map(wallets.map((w) => [w.id, w.opening]));
  const put = new Map(wallets.filter((w) => w.start != null).map((w) => [w.id, w.start]));
  if (from) {
    const add = (id, amount) => before.has(id) && before.set(id, before.get(id) + amount);
    for (const e of book.entries) {
      if (e.date >= from || !countsBy(e, now)) continue;
      add(e.wallet, e.type === "income" ? e.amount : -e.amount);
      const arrived = () => e.toAmount ?? converted(rates, e.date, now, e.amount, money(e.wallet), money(e.to));
      if (e.type === "transfer" && e.to) add(e.to, arrived());
      for (const id of new Set([e.wallet, e.to])) if (put.has(id)) put.set(id, put.get(id) + putInBy(book, e, id, arrived));
    }
  }
  const described = wallets.map((w) => line({
    Date: from, Type: "Wallet", Amount: amountText(from ? coins(w.currency, before.get(w.id)) : w.opening, digitsOf(w.currency)), Currency: w.currency, Wallet: names.get(w.id) ?? w.name,
    "Wallet kind": w.kind, "In net worth": yes(w.inNetWorth), Archived: yes(w.archived), Country: w.country, Colour: w.color, Icon: w.icon, Investment: INVESTING.get(w.invest),
    Goal: w.goal === undefined ? "" : amountText(w.goal, digitsOf(w.currency)), "Cash in it": w.cash === undefined ? "" : amountText(w.cash, digitsOf(w.currency)),
    "Put in": put.has(w.id) ? amountText(coins(w.currency, put.get(w.id)), digitsOf(w.currency)) : "", Updated: w.valuedOn,
  }));
  if (wallets.length) {
    const start = freshBook();
    const first = (id) => start.groups.find((g) => g.id === id);
    const sameGroup = (g) => g && first(g.id)?.name === g.name && first(g.id).type === g.type;
    for (const g of book.groups) if (!sameGroup(g) || first(g.id).color !== g.color) described.push(line({ Type: "Group", "Category group": g.name, Colour: g.color, "Category kind": g.type }));
    const groupIn = (c) => book.groups.find((g) => g.id === c.group);
    const changed = (c) => {
      const usual = categoryOf(start, c.id);
      return !(usual?.name === c.name && usual.group === c.group && usual.icon === c.icon && !c.removed && sameGroup(groupIn(c)));
    };
    // An "Other" of one's own next to the usual "Other": both are written, so neither is taken for the other.
    const shared = new Set(book.categories.filter(changed).map((c) => fold(c.name)));
    for (const c of book.categories) {
      if (!shared.has(fold(c.name))) continue;
      const group = groupIn(c);
      described.push(line({ Type: "Category", Category: c.name, "Category group": group?.name, "Category kind": group?.type, Icon: c.icon, Archived: yes(c.removed) }));
    }
  }
  // By day, and within a day in the book's own order.
  const lines = entries.map((e, i) => [e, i]).sort(([a, i], [b, j]) => (a.date < b.date ? -1 : a.date > b.date ? 1 : i - j)).map(([e]) => line({
    Date: e.date, Type: TYPES[e.type], Amount: (e.type === "income" ? "" : "-") + amountText(e.amount, digitsOf(money(e.wallet))), Currency: money(e.wallet),
    Category: categoryOf(book, e.category)?.name, "Category group": groupOf(book, e.category)?.name, Wallet: names.get(e.wallet),
    "To wallet": names.get(e.to), "To amount": e.toAmount ? amountText(e.toAmount, digitsOf(money(e.to))) : "", "To currency": e.to ? money(e.to) : "", Note: e.note,
    "Left out of budget": e.off ? "yes" : "", Scheduled: e.now === true ? "no" : e.date > now ? "yes" : "",
  }));
  return [COLUMNS, ...described, ...lines];
}

/** The same rows as a CSV file (RFC 4180): commas, quotes where they are needed, and Windows line ends. */
export function writeTable(book, entries, options) {
  const cell = (value) => {
    const safe = guard(String(value ?? ""));
    return /[,"\n\r;\t\u2028\u2029]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
  };
  return `${tableRows(book, entries, options).map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`;
}

/**
 * What each column means, for the Import page. The iPhone lists the same (DailyImport.guide).
 * [name, "Needed" or who needs it, what it means, an example, icon, colour]
 */
export const IMPORT_COLUMNS = [
  ["Date", "Needed", "The day it happened. On a Wallet row: the day its starting balance is for.", "2026-03-15", "calendar", "#3D7A9A"],
  ["Amount", "Needed", "How much, in the wallet's own currency. Money out has a minus when there is no Type.", "-42.50", "banknote.fill", "#2FB79A"],
  ["Type", "", "Expense, Income or Transfer. Barakah's own file also has Wallet, Group and Category rows, which set those up.", "Expense", "tag.fill", "#8C6BB8"],
  ["Currency", "", "Three letters. Left out, it is your usual currency.", "USD", "percent", "#C27A2C"],
  ["Wallet", "", "Where the money came from or went to. A new one is made for you.", "Checking", "creditcard.fill", "#4F8FBF"],
  ["Category", "", "What it was for. A new one is made for you.", "Groceries", "basket.fill", "#5F9A46"],
  ["Category group", "", "The group the category belongs to.", "Food and drinks", "chart.pie.fill", "#E0664C"],
  ["Note", "", "Anything that helps you remember it, up to 200 characters.", "Weekly shop", "doc.text.fill", "#DDA033"],
  ["To wallet", "Transfers only", "The wallet the money went to.", "Savings", "arrow.left.arrow.right", "#5B63A8"],
  ["To amount", "Transfers between currencies", "What arrived, in the other wallet's currency. Left out, Barakah works it out from that day's rate.", "8300.00", "arrow.down.circle.fill", "#2FB79A"],
  ["To currency", "Transfers between currencies", "The other wallet's currency.", "INR", "percent", "#C75F93"],
  ["Left out of budget", "", "yes for one that should not count in the budget.", "yes", "chart.bar.fill", "#E0664C"],
  ["Scheduled", "Later dates only", "yes waits for its day. no counts in the wallet now.", "yes", "lock.fill", "#8C6BB8"],
  ["Wallet kind", "Wallet rows", `${Object.keys(KINDS).join(", ")}.`, "savings", "wallet.pass.fill", "#3D7A9A"],
  ["In net worth", "Wallet rows", "yes or no.", "yes", "chart.line.uptrend.xyaxis", "#5F9A46"],
  ["Archived", "Wallet and Category rows", "yes for a wallet put away, or a hidden category.", "no", "shippingbox.fill", "#8A6A4F"],
  ["Country", "Wallet rows", "Two letters, or the country's name.", "US", "map.fill", "#2FB79A"],
  ["Colour", "Wallet and Group rows", "The colour it is shown in.", "#4F8FBF", "paintpalette.fill", "#C75F93"],
  ["Icon", "Wallet and Category rows", "The name of its picture in Barakah.", "gift.fill", "star.fill", "#DDA033"],
  ["Investment", "Wallet rows", "What an investments wallet holds.", "ETFs", "chart.line.uptrend.xyaxis", "#5B63A8"],
  ["Goal", "Wallet rows", "How much you want to have in it.", "5000.00", "star.fill", "#2FB79A"],
  ["Cash in it", "Wallet rows", "How much of an investments wallet is cash.", "250.00", "banknote.fill", "#C27A2C"],
  ["Category kind", "Group and Category rows", "expense, income or savings.", "expense", "chart.pie.fill", "#4F8FBF"],
  ["Put in", "Wallet rows", "What you had put into an investments wallet before its first transaction here.", "4000.00", "plus", "#5F9A46"],
  ["Updated", "Wallet rows", "The day you last typed what an investments wallet is worth.", "2026-03-15", "calendar", "#3D7A9A"],
];

/** A made-up file with every kind of row, to fill in or to look at. It imports as it is. */
export const SAMPLE = `${[
  COLUMNS.join(","),
  "2026-03-01,Wallet,1000.00,USD,,,Sample checking,,,,,,spending,yes,no,US,#4F8FBF,creditcard.fill,,,,,,,",
  "2026-03-01,Wallet,250.00,USD,,,Sample savings,,,,,,savings,yes,no,US,#2FB79A,banknote.fill,,5000.00,,,,,",
  "2026-03-01,Wallet,0.00,INR,,,Sample India,,,,,,spending,yes,no,IN,#DDA033,building.columns.fill,,,,,,,",
  "2026-03-01,Income,3000.00,USD,Salary,Income,Sample checking,,,,March pay,,,,,,,,,,,,,,",
  "2026-03-02,Expense,-42.50,USD,Groceries,Food and drinks,Sample checking,,,,\"Weekly shop, with fruit\",,,,,,,,,,,,,,",
  "2026-03-04,Income,12.00,USD,Refund,Income,Sample checking,,,,Returned a lamp,,,,,,,,,,,,,,",
  "2026-03-05,Transfer,-500.00,USD,Transfer,Savings and transfers,Sample checking,Sample savings,,USD,To savings,,,,,,,,,,,,,,",
  "2026-03-06,Transfer,-100.00,USD,Transfer,Savings and transfers,Sample checking,Sample India,8300.00,INR,Sent home,,,,,,,,,,,,,,",
  "2026-03-07,Expense,-60.00,USD,Gifts given,Lifestyle,Sample checking,,,,Not in the budget,yes,,,,,,,,,,,,,",
].join("\r\n")}\r\n`;
