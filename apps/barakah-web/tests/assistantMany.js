/**
 * Three made-up households with twelve people and seven kinds of book, and plain sums over them.
 * Nothing here comes from the app's own calculations: a wrong total there cannot hide. All names and amounts are made up.
 */
export const TODAY = "2026-12-16"; // a Wednesday
export const YEARS = [2024, 2025, 2026];
/** What a dollar buys: each year's own rate, and today's, far enough apart that the wrong one shows. */
export const RATES = { 2024: { INR: 80, GBP: 0.8 }, 2025: { INR: 88, GBP: 0.7 }, 2026: { INR: 95, GBP: 0.75 } };
export const LIVE = { INR: 90, GBP: 0.78 };
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const MONEY_OF = { US: "USD", IN: "INR", GB: "GBP" };
export const PLACE = { US: "the USA", IN: "India", GB: "the UK" };
export const p2 = (n) => String(n).padStart(2, "0");
export const cents = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

/* ---------- The people ---------- */

const person = (home, role, kind, name, home0, size, more = {}) => ({ key: `${home}-${role}`, id: `many-${home}-${role}`, household: home, role, kind, name, home: home0, money: MONEY_OF[home0], homes: kind === "multi" ? ["US", "IN", "GB"] : [home0], size, ...more });
export const PEOPLE = Object.fromEntries([
  person("a", "owner", "plain", "Olive Stone", "US", 1, { once: ["2026-08-19", 2400, "shopping", "Sofa"], holds: { bank: 9000, rainy: 6500 } }),
  person("a", "editor", "multi", "Eman Reed", "US", 0.7, { once: ["2026-09-08", 1900, "shopping", "Laptop"], holds: { bank: 4200, rainy: 1500 } }),
  person("a", "contributor", "irregular", "Cyrus Lane", "IN", 12, { once: ["2026-07-21", 40000, "shopping", "Fridge"], holds: { bank: 52000, rainy: 20000 } }),
  person("a", "viewer", "new", "Vera Moss", "US", 1.3, { holds: { bank: 3100, rainy: 800 } }),
  person("b", "owner", "over", "Omar Field", "US", 0.9, { holds: { bank: 1400, rainy: 600 } }),
  person("b", "editor", "debts", "Edith Marsh", "US", 1.1, { once: ["2026-10-09", 2100, "flight", "Umrah tickets"], holds: { bank: 5200, rainy: 3000 } }),
  person("b", "contributor", "empty", "Caleb Dunn", "US", 1),
  person("b", "viewer", "plain", "Violet Hart", "US", 1.6, { once: ["2026-06-11", 3900, "shopping", "Sofa bed"], holds: { bank: 30500, rainy: 21000 } }),
  person("c", "owner", "new", "Oscar Vale", "US", 0.8, { holds: { bank: 1800, rainy: 300 } }),
  person("c", "editor", "over", "Elsie Thorn", "GB", 0.6, { holds: { bank: 700, rainy: 400 } }),
  person("c", "contributor", "debts", "Clara Finch", "IN", 14, { once: ["2026-09-23", 45000, "shopping", "Washing machine"], holds: { bank: 61000, rainy: 34000 } }),
  person("c", "viewer", "multi", "Victor Snow", "US", 1.4, { once: ["2026-07-15", 3300, "shopping", "Dining table"], holds: { bank: 8800, rainy: 7000 } }),
].map((p) => [p.key, p]));
export const WHO = Object.keys(PEOPLE);
export const HOUSEHOLDS = ["a", "b", "c"];
export const FULL = WHO.filter((w) => PEOPLE[w].kind !== "empty");
/** Long enough a book to look back over. */
export const LONG = FULL.filter((w) => PEOPLE[w].kind !== "new");
/** Everybody's Daily counts in Family but a viewer's. */
export const feeds = (household) => WHO.filter((w) => PEOPLE[w].household === household && PEOPLE[w].role !== "viewer");
export const homesOf = (household) => [...new Set(["US", ...feeds(household).flatMap((w) => PEOPLE[w].homes)])];

const FIRST = { plain: "2024-01", multi: "2024-01", irregular: "2025-01", debts: "2024-01", over: "2024-07", new: "2026-11", empty: "2099-01" };
export const firstMonth = (w) => FIRST[PEOPLE[w].kind];
/** What a freelancer is paid, month after month. */
const GIGS = [7500, 1800, 0, 11500, 4600, 2500];
const PAY = { plain: 6000, multi: 6000, irregular: 0, debts: 5200, over: 2700, new: 4400 };

function entriesOf(w) {
  const { kind, size, once } = PEOPLE[w];
  if (kind === "empty") return [];
  const out = [], s = (amount) => cents(amount * size);
  let n = 0;
  const put = (date, amount, category, note = "", type = "expense", wallet = "bank", more = {}) => {
    if (amount > 0 && (date <= TODAY || more.later)) out.push({ id: `m-${w}-${n++}`, date, type, amount, category, wallet, note, ...(more.to ? { to: more.to } : {}) });
  };
  for (const y of YEARS) for (let m = 1; m <= 12; m += 1) {
    const key = `${y}-${p2(m)}`;
    if (key < FIRST[kind]) continue;
    const d = (day) => `${key}-${p2(day)}`, age = y - 2024;
    if (kind === "irregular") put(d(4), s(GIGS[(y * 12 + m) % 6]), "income", "Freelance", "income");
    else put(d(1), s(PAY[kind] + (kind === "over" ? 0 : 400 * age)), "salary", "", "income");
    put(d(2), s(1500 + 100 * age), "rent");
    for (const day of [3, 10, 17, 24]) put(d(day), s(80 + 10 * (m % 3) + 5 * age), "groceries", day === 10 ? "Costco" : "");
    for (const day of [5, 14, 22]) put(d(day), s(40 + 5 * (m % 4)), "restaurant");
    for (const day of [6, 13, 20, 27]) put(d(day), s(5), "coffee");
    put(d(8), s(45 + m), "fuel");
    put(d(7), s(30 + m), "electricity");
    put(d(9), s(60), "internet");
    put(d(9), s(38), "phone");
    put(d(11), s(15.5), "subscriptions", "Netflix");
    put(d(11), s(11), "subscriptions", "Spotify");
    put(d(12), s(50), "sadaqah");
    if (m % 2 === 0) { put(d(18), s(60), "shopping"); put(d(4), s(35), "health"); } else put(d(6), s(48), "clothes");
    if (m === 4 || m === 10) put(d(4), s(400), "education");
    if (m === 3 && kind !== "over") put(d(20), s(1000 + 100 * age), "zakat");
    if (kind === "over") { put(d(19), s(480 + 10 * (m % 5)), "travel"); put(d(21), s(260), "clothes"); }
    if (["plain", "multi", "debts"].includes(kind)) put(d(13), s(20 + m), "dividends", "", "income");
    if (kind !== "over") put(d(15), s(200), "transfer", "", "transfer", "bank", { to: "rainy" });
    if (["plain", "multi", "debts"].includes(kind)) put(d(15), s(400), "transfer", "", "transfer", "bank", { to: "brokerage" });
    if (kind === "debts") {
      put(d(15), s(150), "transfer", "", "transfer", "bank", { to: "pension" });
      put(d(16), s(250), "transfer", "", "transfer", "bank", { to: "loan" });
      put(d(16), s(80), "transfer", "", "transfer", "bank", { to: "card" });
    }
    if (kind === "multi") {
      const r = (amount) => Math.round(amount * size);
      put(d(5), r(25000), "income", "Flat in Pune", "income", "india");
      put(d(7), r(2000 + 100 * (m % 5)), "electricity", "", "expense", "india");
      put(d(9), r(4000), "groceries", "Reliance", "expense", "india");
      if (m === 4 || m === 10) put(d(4), r(30000), "education", "", "expense", "india");
      put(d(6), r(300), "income", "Room let", "income", "uk");
      put(d(8), r(60 + 5 * (m % 4)), "groceries", "Tesco", "expense", "uk");
      put(d(14), r(25), "transit", "", "expense", "uk");
    }
  }
  put("2026-12-15", s(22.5), "taxi", "Airport taxi");
  put("2026-12-16", s(18.75), "restaurant", "Lunch with friends");
  put("2026-11-19", s(77.7), "gifts", `Zq${w.replace("-", "")}secret`);
  if (once) put(...once);
  // Not yet: it is in no total and no forecast until its day comes.
  put("2026-12-28", s(155), "groceries", "Party food", "expense", "bank", { later: true });
  return out;
}
export const ENTRIES = Object.fromEntries(WHO.map((w) => [w, entriesOf(w)]));

/** id, name, kind and money of each wallet. A debt is held as an amount below zero. */
export function walletsOf(w) {
  const { kind, money, home } = PEOPLE[w];
  if (kind === "empty") return [];
  return [["bank", "Everyday bank", "spending", money, home], ["rainy", "Rainy day fund", "savings", money, home],
    ...(["plain", "multi", "debts"].includes(kind) ? [["brokerage", "Brokerage", "investing", money, home]] : []),
    ...(kind === "debts" ? [["pension", "Pension pot", "retirement", money, home], ["loan", "Car loan", "debt", money, home], ["card", "Credit card", "debt", money, home]] : []),
    ...(kind === "multi" ? [["india", "India bank", "spending", "INR", "IN"], ["uk", "UK bank", "spending", "GBP", "GB"]] : [])];
}
const flowOf = (w, id) => ENTRIES[w].filter((e) => e.date <= TODAY).reduce((s, e) => s + (e.wallet === id ? (e.type === "income" ? e.amount : -e.amount) : 0) + (e.to === id ? e.amount : 0), 0);
const ENDS = { brokerage: 21000, pension: 34000, loan: -8200, card: -1900 };
/** What a wallet holds today. The opening amount is worked back from it, so each person's savings are a sensible size. */
export function balance(w, id) {
  const { holds, size } = PEOPLE[w];
  if (id === "india") return 140000 * size;
  if (id === "uk") return 900 * size;
  return holds[id] ?? cents(ENDS[id] * size);
}

export function bookOf(w, fresh) {
  if (PEOPLE[w].kind === "empty") return fresh;
  fresh.wallets = walletsOf(w).map(([id, name, kind, currency, country]) => ({ id, name, kind, currency, country, icon: "creditcard.fill", color: "#3D7A9A", opening: cents(balance(w, id) - flowOf(w, id)), inNetWorth: true, archived: false }));
  fresh.entries = structuredClone(ENTRIES[w]);
  fresh.settings.currency = PEOPLE[w].money;
  return fresh;
}

export const GOLD = 9350, CASH = 24500, GRAM = 85;
export function typedLedger(household) {
  const year = (y) => ({
    id: String(y), label: String(y), summary: { fxRate: RATES[y].INR }, rates: { GBP: RATES[y].GBP }, fxFrozen: y < 2026,
    zakatRules: { nisab: "gold", standard: "hanafi", pricePerGram: GRAM, pricedOn: "2026-12-01" },
    zakatAssets: [
      { id: `${y}-gold`, category: "gold", label: "Gold jewellery", grams: 110, karat: "24", liveRatePerGram: GRAM, amount: GOLD, currency: "USD", country: "US", manual: true },
      { id: `${y}-cash`, category: "cash", label: "Cash at home", amount: CASH, currency: "USD", country: "US", manual: true },
    ],
  });
  return { homes: homesOf(household), activeYear: "2026", onboardingDone: true, years: Object.fromEntries(YEARS.map((y) => [y, year(y)])) };
}

/* ---------- Plain sums ---------- */

const buys = (code, rates) => (code === "USD" ? 1 : rates[code]);
export const turned = (amount, from, to, rates) => (from === to ? amount : (amount / buys(from, rates)) * buys(to, rates));
export const placeOf = (w, wallet) => (wallet === "india" ? "IN" : wallet === "uk" ? "GB" : PEOPLE[w].home);
const inside = (e, f, t) => e.date >= f && e.date <= t && e.date <= TODAY;
const added = (list, into, { type = "expense", from = "2024-01-01", to = TODAY, cat = null, home = "", note = "", without = [] }) => {
  const cats = cat && [].concat(cat);
  let sum = 0;
  for (const w of list) for (const e of ENTRIES[w]) {
    const place = placeOf(w, e.wallet);
    if (e.type !== type || !inside(e, from, to) || (cats && !cats.includes(e.category)) || (home && place !== home) || (note && e.note !== note) || without.includes(e.note)) continue;
    sum += turned(e.amount, MONEY_OF[place], into, RATES[e.date.slice(0, 4)]);
  }
  return sum;
};
/** One person's transactions, in their own money or that of the country asked about. */
export const mine = (w, q = {}) => added([w], q.home ? MONEY_OF[q.home] : PEOPLE[w].money, q);
/** The household's, in dollars or the money of the country asked about. */
export const ours = (household, q = {}) => added(feeds(household), q.home ? MONEY_OF[q.home] : "USD", q);

const GROWS = ["brokerage", "pension"];
export const invested = (w, from = "2024-01-01", to = TODAY) => ENTRIES[w].filter((e) => GROWS.includes(e.to) && inside(e, from, to)).reduce((s, e) => s + e.amount, 0);
export const oursInvested = (household, y, home = "") => feeds(household).filter((w) => !home || PEOPLE[w].home === home).reduce((s, w) => s + turned(invested(w, `${y}-01-01`, `${y}-12-31`), PEOPLE[w].money, home ? MONEY_OF[home] : "USD", RATES[y]), 0);

const heldBy = (w, kinds) => walletsOf(w).filter(([, , kind]) => kinds.includes(kind)).reduce((s, [id, , , money]) => s + turned(balance(w, id), money, PEOPLE[w].money, LIVE), 0);
export const netWorth = (w) => heldBy(w, ["spending", "savings", "investing", "retirement", "debt"]);
/** Money that is there when it is needed: not invested, not owed. */
export const readyMoney = (w) => heldBy(w, ["spending", "cash", "savings"]);
export const owed = (w) => -heldBy(w, ["debt"]) || 0;

/* ---------- Months ---------- */

export const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
export const month = (y, m) => [`${y}-${p2(m)}-01`, `${y}-${p2(m)}-${p2(lastDay(y, m))}`];
export const year = (y) => [`${y}-01-01`, `${y}-12-31`];
export const back = (days) => new Date(Date.parse(TODAY) - days * 86400000).toISOString().slice(0, 10);
export const addMonths = (key, n) => { const at = Number(key.slice(0, 4)) * 12 + Number(key.slice(5, 7)) - 1 + n; return `${Math.floor(at / 12)}-${p2((at % 12) + 1)}`; };
export const spanOf = (key) => month(Number(key.slice(0, 4)), Number(key.slice(5, 7)));
export const nameOf = (key) => `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;
export const keysFrom = (from, count) => Array.from({ length: count }, (_, i) => addMonths(from, i));
/** The last whole months somebody has, the running one left out. */
export const whole = (count, first = "2024-01", end = "2026-11") => keysFrom(addMonths(end, 1 - count), count).filter((k) => k >= first);
export const sixOf = (w) => whole(6, firstMonth(w));
const each = (keys, sum) => keys.reduce((s, k) => s + sum(...spanOf(k)), 0) / (keys.length || 1);
/**
 * A usual month: the average of the last whole months, without what was put in above to be unusual. Which purchase or month that
 * is comes from this file, never from the app's own way of finding it: each person's one big purchase, and in Family's totals
 * November for household c, when a new member's pay and spending were first added.
 */
const APART = { c: ["2026-11"] };
export const usual = (w, q = {}, keys = sixOf(w)) => each(keys, (from, to) => mine(w, { ...q, from, to, without: PEOPLE[w].once ? [PEOPLE[w].once[3]] : [] }));
export const usualInvested = (w, keys = sixOf(w)) => each(keys, (from, to) => invested(w, from, to));
export const usualLeft = (w) => usual(w, { type: "income" }) - usual(w);
const familyFirst = (household) => feeds(household).filter((w) => PEOPLE[w].kind !== "empty").map(firstMonth).sort()[0];
export const familyMonths = (household, count = 6) => whole(count, familyFirst(household));
/** Months somebody names are all counted. Without any, the usual six are, less the one put in to be unusual. */
export const usualOurs = (household, q = {}, keys = familyMonths(household).filter((k) => !APART[household]?.includes(k))) => each(keys, (from, to) => ours(household, { ...q, from, to }));
export const monthlyMine = (w, keys, q = {}) => each(keys, (from, to) => mine(w, { ...q, from, to }));
/** Family keeps investments for the whole year, so a month is an equal part of it. */
export const usualOursInvested = (household) => oursInvested(household, 2026) / 12;
