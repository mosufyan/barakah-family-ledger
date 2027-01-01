/**
 * Four made-up people with what makes sums go wrong: growth written in for gold and property, wallets with nearly the
 * same name, two moneys, a card, one odd month, and costs that come once a year. With them, plain sums that use none of
 * the app's own code.
 */
export const DAY = "2026-10-31";
const two = (n) => String(n).padStart(2, "0"), cents = (n) => Math.round(n * 100) / 100;
const dice = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const KIND_GROWS = new Set(["investing", "retirement", "children"]);

function made({ id, main, far, per, size, seed, pay, rent, loan, loanPay, pot, goal, potPay }) {
  const roll = dice(seed), entries = [], rate = per[far] / per[main];
  let n = 0;
  const add = (date, type, category, amount, note, wallet, to, toAmount) => { if (date <= DAY) entries.push({ id: `${id}${(n += 1)}`, date, type, category, amount: cents(amount), note, wallet, ...(to ? { to } : {}), ...(toAmount ? { toAmount: cents(toAmount) } : {}) }); };
  for (const y of [2025, 2026]) for (let m = 1; m <= 12; m += 1) {
    const on = (d) => `${y}-${two(m)}-${two(d)}`, some = (x) => x * size * (0.8 + roll() * 0.4);
    add(on(1), "income", "salary", pay, "Pay", "current");
    if (m % 2) add(on(8), "income", "income", pay * 0.05 * rate, "Room let", "farbank");
    add(on(2), "expense", "rent", rent, "Landlord", "current");
    for (const d of [4, 11, 19, 26]) add(on(d), "expense", "groceries", some(55), d === 11 ? "Quince Foods" : "Harbour Shop", d === 19 ? "card" : "current");
    for (const d of [6, 21]) add(on(d), "expense", "restaurant", some(24), "Blue Lamp", d === 6 ? "purse" : "card");
    for (const d of [9, 23]) add(on(d), "expense", "fuel", some(31), "Westgate Pumps", "current");
    add(on(12), "expense", "subscriptions", 12.5 * size, "Filmbox", "card");
    add(on(14), "expense", "groceries", some(20) * rate, "Bazaar Lane", "farbank");
    if (m === 1) add(on(17), "expense", "education", 900 * size, "Year fees", "current");
    if (m === 3) add(on(20), "expense", "fitrah", 9 * size, "Fitrah", "purse");
    if (m === 3) add(on(22), "expense", "zakat", 210 * size, "Zakat", "current");
    add(on(3), "transfer", "transfer", 90 * size, "Cash out", "current", "purse"); add(on(5), "transfer", "transfer", 150 * size, "Card payment", "current", "card");
    add(on(7), "transfer", "transfer", loanPay, "Boat payment", "current", "loan"); add(on(10), "transfer", "transfer", potPay, "Put by", "current", "pot"); add(on(10), "transfer", "transfer", 30 * size, "Trip", "current", "trip");
    add(on(13), "transfer", "transfer", 40 * size, "Sent over", "current", "farbank", 40 * size * rate);
    if (m === 9) add(on(28), "income", "profit", 2600 * size, "Gold value up", "gold");
    if (m === 9) add(on(28), "income", "profit", 700 * size, "Flat value up", "flat");
  }
  // One odd month: a lot taken out of the pot.
  add("2026-08-15", "transfer", "transfer", potPay * 4, "Roof leak", "pot", "current");
  const wallets = [["current", "Pelham Current", "spending", main, 7000 * size], ["purse", "Purse", "cash", main, 900 * size], ["card", "Orchid Card", "debt", main, -150 * size], ["loan", "Boat loan", "debt", main, -loan], ["pot", pot, "savings", main, 2500 * size, goal], ["trip", "Tarn trip", "savings", main, 100 * size, 2400 * size], ["farbank", "Tarn Bank", "spending", far, 300 * size * rate], ["gold", "Gold", "investing", main, 4000 * size], ["flat", "Flat share", "investing", main, 9000 * size]];
  return { id, name: `Person ${id.toUpperCase()}`, role: "owner", entries, wallets, about: { rent, loan, loanPay, goal, potPay, pot } };
}
const build = (x) => ({ homes: [x.home, x.farHome], currency: x.main, perDollar: x.per, people: [made(x)], far: x.far, bills: [] });
export const FAMILIES = [
  build({ id: "k", main: "CAD", home: "CA", far: "TRY", farHome: "TR", per: { CAD: 1.4, TRY: 42 }, size: 1, seed: 11, pay: 4100, rent: 1250, loan: 14200, loanPay: 260, pot: "Rainy day", goal: 9000, potPay: 220 }),
  build({ id: "m", main: "AED", home: "AE", far: "LKR", farHome: "LK", per: { AED: 3.6725, LKR: 300 }, size: 4, seed: 77, pay: 17500, rent: 5200, loan: 61000, loanPay: 1100, pot: "Safety buffer", goal: 40000, potPay: 900 }),
  build({ id: "r", main: "EUR", home: "FR", far: "MAD", farHome: "MA", per: { EUR: 0.9, MAD: 9.5 }, size: 0.8, seed: 401, pay: 2750, rent: 790, loan: 7300, loanPay: 145, pot: "Emergency pot", goal: 6000, potPay: 130 }),
  build({ id: "w", main: "SGD", home: "SG", far: "IDR", farHome: "ID", per: { SGD: 1.3, IDR: 16000 }, size: 1.7, seed: 2025, pay: 6900, rent: 2300, loan: 25500, loanPay: 480, pot: "Buffer", goal: 15000, potPay: 350 }),
];

/* ---------- Plain sums ---------- */

const swap = (home, n, from, to) => (n / (home.perDollar[from] ?? 1)) * (home.perDollar[to] ?? 1);
export const money = swap;
const walletOf = (p, id) => p.wallets.find((w) => w[0] === id);
/** Everything of one type between two days that fits, in the person's own money. */
export function add(home, p, type, from, to, fits = () => true) {
  let sum = 0;
  for (const e of p.entries) if (e.type === type && e.date >= from && e.date <= to && fits(e)) sum += swap(home, e.amount, walletOf(p, e.wallet)[3], home.currency);
  return sum;
}
export function held(p, id, on = DAY) {
  let n = walletOf(p, id)[4];
  for (const e of p.entries) { if (e.date > on) continue; if (e.wallet === id) n += e.type === "income" ? e.amount : -e.amount; if (e.to === id) n += e.toAmount ?? e.amount; }
  return n;
}
/** The six finished months up to DAY. */
export const SIX = [5, 6, 7, 8, 9, 10].map((m) => [`2026-${two(m)}-01`, `2026-${two(m)}-31`]);
/** The mean of six, without one that is far from five that agree. Written apart from the app's own. */
export function plainUsual(six) {
  const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length;
  for (let i = 0; i < six.length; i += 1) {
    const s = [...six].sort((a, b) => a - b), mid = (s[2] + s[3]) / 2, rest = six.filter((_, j) => j !== i), far = Math.abs(six[i] - mid);
    if (mid && far > Math.abs(mid) / 2 && rest.every((x) => Math.abs(x - mid) * 3 < far)) return mean(rest);
  }
  return mean(six);
}
export const grows = (p, id) => KIND_GROWS.has(walletOf(p, id)[2]);
export const usualSpend = (home, p, fits) => plainUsual(SIX.map(([a, b]) => add(home, p, "expense", a, b, fits)));
export const usualIncome = (home, p) => plainUsual(SIX.map(([a, b]) => add(home, p, "income", a, b, (e) => !grows(p, e.wallet))));
/** Months of payments until nothing is left, counted one by one. */
export function monthsOf(left, pay) { let n = 0; while (left > 0.005 && n < 5000) { left -= pay; n += 1; } return n; }
/** Paid in each month, and grown each month. */
export function growing(start, put, rate, months) { let n = start; for (let i = 0; i < months; i += 1) n = n * (1 + rate / 1200) + put; return n; }
/** Moved into savings, investments and debts in a usual month, less what came back out. */
export const usualAside = (home, p) => { const pot = (id) => id && ["savings", "investing", "retirement", "children", "debt"].includes(walletOf(p, id)[2]); return plainUsual(SIX.map(([a, b]) => add(home, p, "transfer", a, b, (e) => pot(e.to) && !pot(e.wallet)) - add(home, p, "transfer", a, b, (e) => pot(e.wallet) && !pot(e.to)))); };
