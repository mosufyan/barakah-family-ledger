/**
 * Two made-up households, and plain sums over them that use none of the app's own code. The tests of the assistant's
 * form set the app's answers beside these sums.
 */
export const TODAY = "2026-11-18";
const pad = (n) => String(n).padStart(2, "0"), day = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const cents = (n) => Math.round(n * 100) / 100;
/** The same "random" numbers every time. */
const dice = (seed) => () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };

/** name, group and usual size of what is bought, for each shop. */
const BUYS = [["groceries", "Hillside Market", 62, 6], ["groceries", "Corner Greens", 18, 3], ["restaurant", "Olive Table", 41, 2], ["coffee", "Bean Yard", 4, 7], ["fuel", "Northway Fuel", 48, 2], ["clothes", "Threadbox", 70, 1], ["health", "Dentist", 85, 0.4], ["subscriptions", "Streamly", 11, 1], ["education", "School fees", 240, 1], ["sadaqah", "Food bank", 25, 1], ["gifts", "Present", 35, 0.5]];

function person({ id, name, role, seed, scale, currency, far, farCurrency, farRate, salary }) {
  const roll = dice(seed), entries = [];
  let n = 0;
  const add = (date, type, category, amount, note, wallet, more = {}) => { if (date <= TODAY) entries.push({ id: `${id}e${(n += 1)}`, date, type, category, amount: cents(amount), note, wallet, ...more }); };
  for (const y of [2025, 2026]) for (let m = 1; m <= 12; m += 1) {
    add(day(y, m, 1), "income", "salary", salary * (y === 2026 ? 1.05 : 1), "Salary", "bank");
    if (m === 6) add(day(y, m, 20), "income", "bonus", salary * 0.4, "Bonus", "bank");
    add(day(y, m, 2), "expense", "rent", 900 * scale, "Rent", "bank");
    for (const [category, note, size, times] of BUYS) for (let i = 0; i < Math.floor(times + roll()); i += 1) add(day(y, m, 1 + Math.floor(roll() * 28)), "expense", category, size * scale * (0.6 + roll() * 0.8), note, roll() < 0.3 ? "cash" : "bank");
    if (far) { add(day(y, m, 9), "expense", "groceries", 35 * farRate * (0.7 + roll() * 0.6), "Bazaar", "farbank"); if (m % 2) add(day(y, m, 11), "expense", "electricity", 20 * farRate * (0.7 + roll() * 0.6), "Power board", "farbank"); add(day(y, m, 5), "transfer", "transfer", 60, "Sent home", "bank", { to: "farbank", toAmount: cents(60 * farRate) }); }
    add(day(y, m, 3), "transfer", "transfer", 120, "To savings", "bank", { to: "roof" });
    add(day(y, m, 4), "transfer", "transfer", 80, "Fund", "bank", { to: "fund" });
    add(day(y, m, 6), "transfer", "transfer", 150, "Van payment", "bank", { to: "vanloan" });
    add(day(y, m, 7), "transfer", "transfer", 100, "Cash out", "bank", { to: "cash" });
  }
  const wallets = [["bank", "Maple Bank", "spending", currency, 9000], ["cash", "Cash", "cash", currency, 4000], ["roof", "New roof", "savings", currency, 500, 9000], ["fund", "Index fund", "investing", currency, 1500], ["vanloan", "Van loan", "debt", currency, -6000], ...(far ? [["farbank", "Far Bank", "spending", farCurrency, 40000]] : [])];
  return { id, name, role, entries, wallets };
}

const build = (home) => ({ ...home, people: home.people.map((p, i) => person({ seed: 101 + i * 977 + home.seed, currency: home.currency, far: home.far, farCurrency: home.farCurrency, farRate: home.farRate, ...p })) });
export const HOUSEHOLDS = [
  build({ seed: 7, homes: ["GB", "PK"], currency: "GBP", far: true, farCurrency: "PKR", farRate: 350, perDollar: { GBP: 0.8, PKR: 280 }, countryOf: { PKR: "PK", GBP: "GB" }, people: [{ id: "a1", name: "Maryam Test", role: "owner", scale: 1, salary: 3400 }, { id: "a2", name: "Yusuf Test", role: "contributor", scale: 0.5, salary: 1900 }, { id: "a3", name: "Hana Test", role: "viewer", scale: 0.2, salary: 300 }] }),
  build({ seed: 4000, homes: ["US"], currency: "USD", far: false, perDollar: {}, countryOf: { USD: "US" }, people: [{ id: "b1", name: "Idris Sample", role: "owner", scale: 1.3, salary: 5200 }, { id: "b2", name: "Safiya Sample", role: "editor", scale: 0.7, salary: 4100 }] }),
];

/* ---------- Plain sums ---------- */

export const walletsOf = (p) => Object.fromEntries(p.wallets.map(([id, name, kind, currency, opening, goal]) => [id, { id, name, kind, currency, opening, goal: goal || 0 }]));
/** An amount in the household's first money. */
export const into = (home, amount, currency, to = home.currency) => (currency === to ? amount : (amount / (home.perDollar[currency] || 1)) * (home.perDollar[to] || 1));
const GIVING = ["sadaqah"], GROWS = ["investing"];
/** What one person's entries come to. `test` picks entries; the sign and the kind come from `measure`. */
export function plainSum(home, p, measure, { from = "0000", to = "9999", country = "", test = () => true, unit = home.currency } = {}) {
  const w = walletsOf(p), own = country ? Object.keys(home.countryOf).find((c) => home.countryOf[c] === country) : "";
  let total = 0;
  for (const e of p.entries) {
    if (e.date < from || e.date > to || !test(e, w)) continue;
    const money = w[e.wallet].currency, amount = into(home, e.amount, money, unit);
    if (own && money !== own) continue;
    if (measure === "spending" && e.type === "expense") total += amount;
    if (measure === "income" && e.type === "income") total += amount;
    if (measure === "saved") total += e.type === "income" ? amount : e.type === "expense" ? -amount : 0;
    if (measure === "given" && e.type === "expense" && GIVING.includes(e.category)) total += amount;
    if (measure === "invested" && e.type === "transfer") total += (GROWS.includes(w[e.to].kind) ? 1 : 0) * amount - (GROWS.includes(w[e.wallet].kind) ? 1 : 0) * amount;
    if (measure === "paid_off" && e.type === "transfer" && w[e.to].kind === "debt") total += amount;
    if (measure === "count" && e.type === "expense") total += 1;
  }
  return total;
}
/** What a wallet holds at the end of a day, in its own money. */
export function plainBalance(p, id, on = TODAY) {
  let held = walletsOf(p)[id].opening;
  for (const e of p.entries) {
    if (e.date > on) continue;
    if (e.wallet === id) held += e.type === "income" ? e.amount : -e.amount;
    if (e.type === "transfer" && e.to === id) held += e.toAmount ?? e.amount;
  }
  return held;
}
export const plainFamily = (home, measure, given) => home.people.filter((p) => p.role !== "viewer").reduce((n, p) => n + plainSum(home, p, measure, given), 0);
