// Fills a LOCAL in-memory test server with a made-up two-country family. Never a real site.
//   FILM_PORT=3029 FILM_MAIL=<mail log> node seed.mjs   (server.sh must be running)
import { readFileSync, writeFileSync } from "node:fs";
import { freshBook } from "../../../barakah-web/src/daily/book.js";
import { codeFor } from "../../../barakah-web/tests/helpers/totp.js";

const BASE = `http://127.0.0.1:${Number(process.env.FILM_PORT)}`;
const mail = () => { try { return readFileSync(process.env.FILM_MAIL, "utf8").replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))); } catch { return ""; } };
/* The books below are written for 2026. In a later month they move on by whole months, so the newest one is always
 * the month it is now and every film still has something in it. */
// This Mac's own day, as the app in the simulator has it: on New Year's Eve the world clock can be a year ahead.
const NOW = new Date().toLocaleDateString("en-CA");
const LAST = Math.max(2026, Number(NOW.slice(0, 4))), ON = Math.max(0, (Number(NOW.slice(0, 4)) - 2026) * 12 + Number(NOW.slice(5, 7)) - 12);
const later = (date) => {
  if (!ON || !date) return date;
  const [y, m, d] = date.split("-").map(Number), at = y * 12 + m - 1 + ON, year = Math.floor(at / 12), month = (at % 12) + 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(Math.min(d, new Date(Date.UTC(year, month, 0)).getUTCDate())).padStart(2, "0")}`;
};
const TODAY = new Date().toISOString().slice(0, 10) > "2026-12-28" ? "2026-12-28" : new Date().toISOString().slice(0, 10);

export const OWNER = { name: "Amina Rahman", email: "amina@example.test", password: "made-up-family-only-1" };
const EDITOR = { name: "Yusuf Rahman", email: "yusuf@example.test", password: "made-up-family-only-2" };
const VIEWER = { name: "Maryam Rahman", email: "maryam@example.test", password: "made-up-family-only-3" };

function client() {
  const jar = new Map();
  return async (method, path, data) => {
    const res = await fetch(BASE + path, {
      method, headers: { origin: BASE, "content-type": "application/json", "x-real-ip": `seed-${Math.random()}`, cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
    for (const line of res.headers.getSetCookie()) { const [pair] = line.split(";"); const at = pair.indexOf("="); jar.set(pair.slice(0, at), pair.slice(at + 1)); }
    const text = await res.text(); let body; try { body = JSON.parse(text); } catch { body = text; }
    if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${text.slice(0, 300)}`);
    return body;
  };
}

/* ---------- The family's years (Family) ---------- */
const row = (id, label, amount, category, date = "") => ({ id, label, amount, category, date });
/** What one dollar bought, set for each year. */
const RATES = { [LAST - 2]: 83.4, [LAST - 1]: 86.9, [LAST]: 88.4 };
function year(id, k) {
  const n = (v) => Math.round(v * k);
  return {
    id, label: id,
    items: [
      row(`${id}-i1`, "Support for parents", n(300000), "family", `${id}-06-01`),
      row(`${id}-i2`, "House upkeep", n(54000), "home", `${id}-04-10`),
      row(`${id}-i3`, "Zakat", n(95000), "zakat", `${id}-03-20`),
      row(`${id}-i4`, "Eid shopping", n(42000), "shopping", `${id}-04-02`),
      row(`${id}-i5`, "Electricity", n(33600), "electricity", `${id}-07-01`),
      row(`${id}-i6`, "Charity", n(60000), "donations", `${id}-09-01`),
    ],
    income: [row(`${id}-n1`, "Rent received", n(384000), "income", `${id}-01-05`)],
    usaItems: [
      row(`${id}-u1`, "Rent", n(27600), "rent", `${id}-01-01`),
      row(`${id}-u2`, "Groceries", n(8900), "groceries", `${id}-05-01`),
      row(`${id}-u3`, "School fees", n(7200), "education", `${id}-08-20`),
      row(`${id}-u4`, "Flights to India", n(3100), "flight", `${id}-07-02`),
      row(`${id}-u5`, "Car costs", n(2900), "car", `${id}-08-09`),
      row(`${id}-u6`, "Restaurants", n(2400), "restaurants", `${id}-10-09`),
      row(`${id}-u7`, "Charity", n(2000), "donations", `${id}-03-09`),
    ],
    usaIncome: [row(`${id}-s1`, "Salary", n(141000), "income", `${id}-01-31`)],
    indiaInvestItems: [row(`${id}-v1`, "Mutual fund SIP", n(240000), "mutual-funds", `${id}-02-01`), row(`${id}-v2`, "PPF", n(150000), "ppf", `${id}-03-01`)],
    usaInvestItems: [row(`${id}-w1`, "Index funds", n(9600), "etf", `${id}-02-01`), row(`${id}-w2`, "401(k)", n(14500), "401k", `${id}-02-01`)],
    // Nothing in the old lists of fixed costs, so no clip shows the row that offers to make them repeating.
    indiaFixed: [], usaFixed: [],
    monthlyInvestInr: 32500, monthlyInvestUsd: 1000,
    zakatAssets: [
      { id: `${id}-z1`, category: "cash", label: "Savings accounts", amount: n(18400), currency: "USD", country: "US" },
      { id: `${id}-z2`, category: "gold-jewelry", label: "Gold bangles", grams: 85, karat: "22", liveRatePerGram: 128, amount: 9973, currency: "USD", country: "US" },
      { id: `${id}-z3`, category: "silver", label: "Silver coins", grams: 400, liveRatePerGram: 1.55, amount: 620, currency: "USD", country: "US" },
      { id: `${id}-z4`, category: "stocks", label: "Index funds", amount: n(38600), currency: "USD", country: "US" },
      { id: `${id}-z5`, category: "cash", label: "India savings", amount: n(310000), currency: "INR", country: "IN" },
      { id: `${id}-z6`, category: "mutual-funds", label: "Mutual funds", amount: n(640000), currency: "INR", country: "IN" },
      { id: `${id}-z7`, category: "debt-cards", label: "Credit card", amount: n(1240), currency: "USD", country: "US" },
    ],
    summary: { fxRate: RATES[id] },
  };
}
const LEDGER = {
  activeYear: String(LAST), onboardingDone: true,
  years: { [LAST - 2]: year(String(LAST - 2), 0.82), [LAST - 1]: year(String(LAST - 1), 0.91), [LAST]: year(String(LAST), 1) },
  audit: [],
};
// In January nobody has typed their Zakat yet, so the new year offers to copy the one before.
if (NOW.slice(5, 7) === "01") LEDGER.years[LAST].zakatAssets = [];
// The checks only: categories Family had of its own.
if (process.env.FILM_CONSOLE) LEDGER.customCategories = { expense: [{ id: "custom-pet-care", label: "Pet care" }], income: [{ id: "custom-tutoring", label: "Tutoring" }], invest: [], fixed: [], zakat: [] };

/* ---------- Amina's Daily ---------- */
let seed = 20261228;
const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const between = (a, b, step = 1) => Math.round((a + rnd() * (b - a)) / step) * step;
const pick = (list) => list[Math.floor(rnd() * list.length)];
let count = 0;
const nid = (p) => `${p}${String(++count).padStart(5, "0")}`;
const day = (m, d) => `2026-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

function makeBook() {
  const book = freshBook();
  book.settings.countries = ["US", "IN"];
  // Two more groups, so the month has nine colours.
  book.groups.splice(6, 0, { id: "kids", name: "Children", color: "#C27A2C", type: "expense" }, { id: "kin", name: "Family support", color: "#7A5FA0", type: "expense" });
  book.categories.push(
    { id: "school", name: "School fees", group: "kids", icon: "graduationcap.fill" },
    { id: "activities", name: "Activities", group: "kids", icon: "figure.run" },
    { id: "toys", name: "Toys and books", group: "kids", icon: "gamecontroller.fill" },
    { id: "parents", name: "Parents", group: "kin", icon: "person.2.fill" },
    { id: "relatives", name: "Relatives", group: "kin", icon: "envelope.fill" },
  );
  const w = (id, name, kind, icon, color, currency, country, opening, more = {}) => ({ id, name, kind, icon, color, currency, country, opening, inNetWorth: true, archived: false, ...more });
  book.wallets = [
    w("checking", "Everyday Checking", "spending", "building.columns.fill", "#3D7A9A", "USD", "US", 3850),
    w("card", "Cashback Card", "spending", "creditcard.fill", "#8C6BB8", "USD", "US", 0),
    w("cashus", "Cash", "cash", "banknote.fill", "#5F9A46", "USD", "US", 220),
    w("rainy", "Rainy Day Savings", "savings", "umbrella.fill", "#2FB79A", "USD", "US", 12500, { goal: 25000 }),
    w("hajj", "Hajj Fund", "savings", "moon.stars.fill", "#DDA033", "USD", "US", 6200, { goal: 18000 }),
    w("broker", "Index Funds", "investing", "chart.line.uptrend.xyaxis", "#4F8FBF", "USD", "US", 38600, { invest: "etf", cash: 1200, start: 31500, valuedOn: TODAY }),
    w("k401", "401(k)", "retirement", "briefcase.fill", "#C27A2C", "USD", "US", 96400, { invest: "401k", inNetWorth: false }),
    w("college", "College Fund 529", "children", "graduationcap.fill", "#E0664C", "USD", "US", 14200, { invest: "529-plan", start: 14900 }),
    w("inbank", "India Savings", "spending", "building.columns.fill", "#C75F93", "INR", "IN", 185000),
    w("incash", "India Cash", "cash", "banknote.fill", "#5F9A46", "INR", "IN", 12000),
    w("infd", "Fixed Deposit", "savings", "lock.fill", "#3D7A9A", "INR", "IN", 300000),
    w("inmf", "Mutual Funds SIP", "investing", "chart.pie.fill", "#2FB79A", "INR", "IN", 640000, { invest: "mutual-funds", start: 540000, cash: 25000 }),
    w("inppf", "PPF", "retirement", "leaf.fill", "#DDA033", "INR", "IN", 420000, { invest: "ppf" }),
  ];
  book.settings.wallet = "checking";

  const E = [];
  const add = (type, date, amount, wallet, category, note, more = {}) => { if (date <= TODAY) E.push({ id: nid("e"), type, amount, wallet, category, note, date, ...more }); };
  const usPay = () => (rnd() < 0.55 ? "card" : "checking");

  // Repeating bills: each month's copy carries the bill's id.
  const B = [];
  const bill = (id, type, amount, wallet, category, note, repeats, startDay, more = {}) => {
    let next = null;
    for (let m = 1; m <= 13; m++) {
      const d = repeats === "monthEnd" ? new Date(Date.UTC(2026, m, 0)).getUTCDate() : startDay;
      const date = m === 13 ? `2027-01-${String(repeats === "monthEnd" ? 31 : startDay).padStart(2, "0")}` : day(m, d);
      if (date <= TODAY) E.push({ id: nid("e"), type, amount, wallet, category, note, date, bill: id, ...more });
      else if (!next) next = date;
    }
    B.push({ id, type, amount, wallet, category, note, repeats, start: day(1, repeats === "monthEnd" ? 31 : startDay), next, ...more });
  };
  bill("b-salary", "income", 9200, "checking", "salary", "Salary", "monthEnd", 31);
  bill("b-rent", "expense", 2350, "checking", "rent", "Rent", "month", 1);
  bill("b-net", "expense", 70, "card", "internet", "Home internet", "month", 5);
  bill("b-phone", "expense", 85, "card", "phone", "Phone plan", "month", 12);
  bill("b-ins", "expense", 142, "checking", "insurance", "Car insurance", "month", 15);
  bill("b-school", "expense", 640, "checking", "school", "School fees", "month", 3);
  bill("b-stream", "expense", 18, "card", "subscriptions", "Films and shows", "month", 8);
  bill("b-save", "transfer", 500, "checking", "transfer", "To Rainy Day", "month", 2, { to: "rainy" });
  bill("b-hajj", "transfer", 300, "checking", "transfer", "Hajj savings", "month", 2, { to: "hajj" });
  bill("b-invest", "transfer", 800, "checking", "transfer", "Index funds", "month", 4, { to: "broker" });
  bill("b-529", "transfer", 200, "checking", "transfer", "College fund", "month", 4, { to: "college" });
  bill("b-inrent", "income", 32000, "inbank", "income", "Rent received", "month", 5);
  bill("b-parents", "expense", 25000, "inbank", "parents", "Support for parents", "month", 7);
  bill("b-sip", "transfer", 20000, "inbank", "transfer", "Monthly SIP", "month", 10, { to: "inmf" });
  bill("b-ppf", "transfer", 12500, "inbank", "transfer", "PPF", "month", 10, { to: "inppf" });

  const shops = ["Fresh Basket", "Green Valley Market", "Corner Grocer", "Halal Meats", "Spice Bazaar", "Weekly shop"];
  const eats = ["Kabob House", "Biryani Point", "Noodle Bar", "Pizza night", "Falafel Corner", "Family dinner"];
  for (let m = 1; m <= 12; m++) {
    const last = new Date(Date.UTC(2026, m, 0)).getUTCDate();
    const d = () => between(1, last);
    // Second income, extras
    add("income", day(m, 15), 3100, "checking", "salary", "Yusuf's salary");
    if (m % 3 === 0) add("income", day(m, 20), between(40, 95), "card", "cashback", "Card cashback");
    add("income", day(m, last), between(18, 34), "rainy", "interest", "Savings profit share");
    if (m === 3 || m === 12) add("income", day(m, 18), m === 3 ? 2500 : 4000, "checking", "bonus", m === 3 ? "Spring bonus" : "Year-end bonus");
    // Housing
    add("expense", day(m, 18), [168, 152, 118, 96, 104, 148, 186, 192, 141, 98, 112, 158][m - 1], "checking", "electricity", "Electricity");
    add("expense", day(m, 20), between(41, 58), "checking", "water", "Water");
    if (rnd() < 0.7) add("expense", day(m, d()), between(22, 64), usPay(), "supplies", pick(["Cleaning supplies", "Kitchen things", "Light bulbs", "Laundry soap"]));
    if (m === 4 || m === 10) add("expense", day(m, 11), m === 4 ? 310 : 185, "checking", "repairs", m === 4 ? "Plumber" : "Dishwasher repair");
    // Food
    for (let i = 0; i < 6; i++) add("expense", day(m, d()), between(48, 164), usPay(), "groceries", pick(shops));
    for (let i = 0; i < 4; i++) add("expense", day(m, d()), between(24, 86), "card", "restaurant", pick(eats));
    for (let i = 0; i < 5; i++) add("expense", day(m, d()), between(4, 8, 0.25), pick(["card", "cashus"]), "coffee", pick(["Coffee", "Chai", "Coffee with a friend"]));
    for (let i = 0; i < 2; i++) add("expense", day(m, d()), between(6, 19), "cashus", "snacks", pick(["Bakery", "Ice cream", "Samosas"]));
    // Transport
    for (let i = 0; i < 3; i++) add("expense", day(m, d()), between(36, 58), "card", "fuel", "Fuel");
    add("expense", day(m, d()), between(8, 24), "card", "parking", "Parking");
    if (rnd() < 0.5) add("expense", day(m, d()), between(14, 38), "card", "taxi", "Ride home");
    if (m === 2 || m === 9) add("expense", day(m, 9), m === 2 ? 420 : 780, "checking", "car", m === 2 ? "Tyres" : "Car service");
    if (m === 6) add("expense", day(6, 14), 3180, "card", "flight", "Flights to Hyderabad");
    // Lifestyle
    for (let i = 0; i < 2; i++) add("expense", day(m, d()), between(28, 140), "card", "shopping", pick(["Household shop", "Online order", "Pharmacy and more", "Kitchenware"]));
    if (rnd() < 0.7) add("expense", day(m, d()), between(35, 160), "card", "clothes", pick(["Kids' clothes", "Winter coat", "Shoes", "Eid clothes"]));
    add("expense", day(m, d()), between(25, 120), "checking", "health", pick(["Pharmacy", "Dentist", "Doctor visit", "Glasses"]));
    add("expense", day(m, d()), between(22, 45), "cashus", "haircut", "Haircut");
    if (m === 3 || m === 5 || m === 12) add("expense", day(m, 19), between(80, 240), "card", "gifts", m === 3 ? "Eid gifts" : m === 5 ? "Eid al-Adha gifts" : "Wedding gift");
    // Children
    add("expense", day(m, 6), 120, "checking", "activities", pick(["Swimming lessons", "Football club", "Quran class"]));
    if (rnd() < 0.75) add("expense", day(m, d()), between(14, 62), "card", "toys", pick(["Story books", "Board game", "Craft kit", "Lego set"]));
    // Entertainment
    add("expense", day(m, 22), 11, "card", "subscriptions", "Music");
    if (rnd() < 0.6) add("expense", day(m, d()), between(28, 54), "card", "cinema", "Cinema");
    add("expense", day(m, d()), between(20, 60), "card", "sports", pick(["Gym", "Badminton court", "Swimming pool"]));
    if (m === 8) add("expense", day(8, 2), 1460, "card", "travel", "Lake cabin, 4 nights");
    if (m === 11) add("expense", day(11, 26), 640, "card", "travel", "Weekend away");
    if (rnd() < 0.6) add("expense", day(m, d()), between(18, 70), "card", "hobby", pick(["Garden plants", "Calligraphy pens", "Camera film"]));
    // Giving
    add("expense", day(m, 1), 60, "checking", "charity", "Orphan sponsorship");
    add("expense", day(m, d()), between(40, 130, 5), "checking", "charity", pick(["Mosque fund", "Food bank", "Water well", "Refugee relief"]));
    if (m === 3) add("expense", day(3, 12), 2450, "checking", "zakat", "Zakat for the year");
    if (m === 3) add("expense", day(3, 16), 48, "cashus", "charity", "Fitrah");
    if (m === 5) add("expense", day(5, 24), 390, "checking", "charity", "Qurbani");
    // Family support (from the USA)
    if (m % 2 === 0) add("expense", day(m, 16), between(100, 250, 25), "checking", "relatives", pick(["Help for a cousin", "Niece's school books", "Aunt's medicine"]));
    // Everything else
    if (rnd() < 0.4) add("expense", day(m, d()), between(3, 15), "checking", "fees", "Bank fee");
    add("expense", day(m, d()), between(9, 48), usPay(), "other", pick(["Post office", "Key cutting", "Dry cleaning", "Passport photos"]));
    // Card paid off, money sent home, cash taken out
    add("transfer", day(m, 25), between(1500, 2100, 10), "checking", "transfer", "Pay the card", { to: "card" });
    add("transfer", day(m, 9), 500, "checking", "transfer", "Sent to India", { to: "inbank", toAmount: 500 * 88 + between(-300, 500, 50) });
    add("transfer", day(m, 13), 120, "checking", "transfer", "Cash", { to: "cashus" });
    // Before the 4th, when the monthly ones go out, a new year would have nothing invested yet.
    if (m === 12 && Number(NOW.slice(8)) < 4) { add("transfer", day(m, 1), 800, "checking", "transfer", "Index funds", { to: "broker" }); add("transfer", day(m, 1), 200, "checking", "transfer", "College fund", { to: "college" }); }
    // India
    add("expense", day(m, 12), between(2400, 3600, 10), "inbank", "electricity", "Electricity, Hyderabad house");
    add("expense", day(m, 8), 4500, "inbank", "repairs", "House maintenance");
    add("expense", day(m, 21), between(2000, 6000, 500), "inbank", "charity", pick(["Masjid", "Madrasa", "Widow support"]));
    add("expense", day(m, d()), between(900, 2600, 50), "incash", "groceries", "Groceries for parents");
    if (m % 3 === 1) add("expense", day(m, 14), between(3500, 9000, 500), "inbank", "health", "Father's medicine");
    if (m === 4) add("expense", day(4, 18), 18500, "inbank", "tax", "Property tax");
    if (m === 6 || m === 7) {
      for (let i = 0; i < 5; i++) add("expense", day(m, d()), between(600, 4200, 50), "incash", pick(["restaurant", "shopping", "taxi", "gifts", "clothes"]), pick(["Charminar outing", "Auto rickshaw", "Sweets", "Bangles and gifts", "Family lunch"]));
      add("transfer", day(m, 16), 30000, "inbank", "transfer", "Cash for the visit", { to: "incash" });
    }
    if (m === 9) add("transfer", day(9, 19), 100000, "inbank", "transfer", "New fixed deposit", { to: "infd" });
    if (m === 3) add("expense", day(3, 12), 32000, "inbank", "zakat", "Zakat in India");
  }
  // The last days look lived in.
  add("expense", "2026-12-27", 86.4, "card", "groceries", "Fresh Basket");
  // Early in a later month the films look at the month before, which this one moves into.
  if (ON) add("expense", "2026-11-27", 86.4, "card", "groceries", "Fresh Basket");
  add("expense", "2026-12-27", 5.5, "cashus", "coffee", "Chai");
  add("expense", "2026-12-28", 42, "card", "fuel", "Fuel");
  add("expense", "2026-12-26", 150, "checking", "charity", "Winter relief");
  // The year before, a little smaller, so every comparison has something to show.
  for (const [i, x] of E.filter((e) => e.type !== "transfer" && !e.date.endsWith("02-29")).entries()) {
    const { bill: _, ...past } = x;
    E.push({ ...past, id: `past-${i}`, date: x.date.replace("2026", "2025"), amount: Math.max(1, Math.round(x.amount * (0.65 + ((i * 7) % 5) / 10))) });
  }
  if (ON) for (const x of E) x.date = later(x.date);
  if (ON) for (const x of B) Object.assign(x, { start: later(x.start), next: later(x.next) });
  book.entries = E.filter((x) => x.date <= (ON ? NOW : TODAY)).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  book.bills = B;

  // A plan for each country.
  const lines = (pairs) => Object.entries(pairs).map(([category, amount]) => ({ category, amount }));
  book.budget.sections = [
    { id: "s-bills", name: "Bills", fixed: true, country: "US", lines: lines({ rent: 2350, internet: 70, phone: 85, insurance: 142, electricity: 150, water: 55, school: 640 }) },
    { id: "s-food", name: "Food", fixed: false, country: "US", lines: lines({ groceries: 650, restaurant: 260, coffee: 40, snacks: 30 }) },
    { id: "s-go", name: "Getting around", fixed: false, country: "US", lines: lines({ fuel: 160, parking: 25, taxi: 30 }) },
    { id: "s-life", name: "Everyday life", fixed: false, country: "US", lines: lines({ shopping: 200, clothes: 120, health: 100, activities: 120, toys: 50, sports: 60, subscriptions: 30 }) },
    { id: "s-in", name: "Hyderabad house", fixed: true, country: "IN", lines: lines({ parents: 25000, repairs: 4500, electricity: 3200 }) },
  ];
  book.budget.plain = true;
  return book;
}

/* ---------- Run ---------- */
const owner = client();
await owner("POST", "/api/auth/bootstrap/start", {});
let token = "";
for (let i = 0; i < 40 && !token; i++) {
  await new Promise((r) => setTimeout(r, 500));
  const all = [...mail().matchAll(/#bootstrap=([A-Za-z0-9._%~-]+)/g)];
  if (all.length) token = decodeURIComponent(all[all.length - 1][1]);
}
await owner("POST", "/api/auth/bootstrap", { ...OWNER, ledger: LEDGER, token });
// The made-up owner also runs the made-up service, to allow voice and generous limits (as the browser tests do).
const { secret } = await owner("POST", "/api/auth/mfa/setup", { password: OWNER.password });
// The made-up console's key, for scripts/test-console.sh only.
if (process.env.FILM_CONSOLE) writeFileSync(process.env.FILM_CONSOLE, secret, { mode: 0o600 });
// The codes below are for the half minute before and this one, so not at the very end of it.
if (Date.now() % 30000 > 18000) await new Promise((r) => setTimeout(r, 30000 - (Date.now() % 30000)));
const step = Math.floor(Date.now() / 30000);
const { recoveryCodes } = await owner("POST", "/api/auth/mfa/enable", { code: codeFor(secret, { stepOffset: -1 }), secret });
await owner("POST", "/api/console/become", { password: "made-up-console-only-1", code: codeFor(secret, { now: step * 30000 }) });
await owner("POST", "/api/auth/mfa/disable", { password: OWNER.password, code: recoveryCodes[0] });
const wait = (step + 2) * 30000 - Date.now() + 600;
await new Promise((r) => setTimeout(r, Math.max(0, wait)));
const con = client();
await con("POST", "/api/console/login", { email: OWNER.email, password: "made-up-console-only-1", code: codeFor(secret, { now: (step + 2) * 30000 }) });
await con("PUT", "/api/console/assistant", { defaults: { assistant: true, smart: true, aloud: true, live: true, limits: { questions: 200, smart: 100, chats: 50, aloud: 50, liveTalks: 20, liveMinutes: 100 } } });
// A start link for the film about starting a household. It works once, on this made-up server only.
if (process.env.FILM_START_FILE) {
  const { link } = await con("POST", "/api/console/starts", { email: "karim@example.test", householdName: "Karim's home" });
  writeFileSync(process.env.FILM_START_FILE, link, { mode: 0o600 });
}
await con("POST", "/api/console/logout", {});

const book = makeBook();
const saved = await owner("PUT", "/api/daily", { expectedUpdatedAt: null, book, today: ON ? NOW : TODAY });
console.log("daily saved", book.entries.length, "entries", saved.barakah ? "(Family updated)" : "");

// Receipts: small made-up pictures drawn here.
const receipt = (name) => new URL(`./${name}.jpg`, import.meta.url);
// The checks only: a photo in the corner of each page. The films keep the letter.
if (process.env.FILM_CONSOLE) await owner("POST", "/api/auth/avatar", { avatarData: `data:image/jpeg;base64,${readFileSync(receipt("photo")).toString("base64")}` });
const give = async (find, name) => {
  const entry = [...book.entries].reverse().find(find);
  await owner("POST", "/api/receipts", { entry: entry.id, name: `${name}.jpg`, data: readFileSync(receipt(name)).toString("base64") });
  return entry;
};
await give((e) => e.note === "Zakat for the year", "zakat-receipt");
const sponsored = await give((e) => e.note === "Orphan sponsorship", "sponsorship-receipt");
// Early in a month the films look at the one before, so that one has it too.
if (Number((ON ? NOW : TODAY).slice(8)) < 15) await give((e) => e.note === "Orphan sponsorship" && e.date < `${sponsored.date.slice(0, 7)}-01`, "sponsorship-receipt");
await give((e) => e.note === "Qurbani", "qurbani-receipt");

// Two more people.
const people = {};
for (const [who, role] of [[EDITOR, "editor"], [VIEWER, "viewer"]]) {
  const made = await owner("POST", "/api/invites", { email: who.email, role, name: who.name });
  let token = made.invite?.link ? decodeURIComponent(made.invite.link.split("#invite=")[1]) : "";
  for (let i = 0; i < 40 && !token; i++) {
    await new Promise((r) => setTimeout(r, 500));
    const part = mail().split("=====").filter((m) => m.includes(who.email)).pop() || "";
    const all = [...part.matchAll(/#invite=([A-Za-z0-9._%~-]+)/g)];
    if (all.length) token = decodeURIComponent(all[all.length - 1][1]);
  }
  const them = client();
  await them("POST", "/api/auth/register", { inviteToken: token, password: who.password, name: who.name, email: who.email });
  people[role] = them;
}
// Yusuf lets everyone look at his Daily. It has no transactions, so Family's figures stay as they are.
const his = { ...freshBook(), wallets: [{ id: "his", name: "Yusuf's Checking", kind: "spending", icon: "building.columns.fill", color: "#3D7A9A", currency: "USD", country: "US", opening: 1240, inNetWorth: true, archived: false }] };
await people.editor("PUT", "/api/daily", { expectedUpdatedAt: null, book: his, today: ON ? NOW : TODAY });
await people.editor("POST", "/api/daily", { on: true, private: [], everyone: { edit: false } });
// One invite still waiting.
await owner("POST", "/api/invites", { email: "khadija@example.test", role: "viewer", name: "Khadija Rahman" });

// A question for the owner from the editor, and one sign-in that failed.
await people.editor("POST", "/api/assistant/live/escalate", { message: "Can you add the school fees for January?", locale: "en-US" });
await client()("POST", "/api/auth/login", { email: OWNER.email, password: "not-the-password" }).catch(() => {});

const ledger = await owner("GET", "/api/ledger");
const y = ledger.ledger.years[LAST];
console.log(`${LAST}:`, Object.fromEntries(Object.entries(y).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, v.length])));
console.log("done");
