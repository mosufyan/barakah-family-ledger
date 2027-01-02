// Adds what Zakat from 2027 on can show to the made-up family of seed.mjs: accounts that are not counted, a card, loans
// and money sent home. For scripts/test-zakat.sh only, never a real site.
const BASE = `http://127.0.0.1:${Number(process.env.FILM_PORT)}`;
const jar = new Map();
const call = async (method, path, data) => {
  const answer = await fetch(BASE + path, { method, headers: { "content-type": "application/json", origin: BASE, cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") }, body: data && JSON.stringify(data) });
  for (const line of answer.headers.getSetCookie()) { const [pair] = line.split(";"), at = pair.indexOf("="); jar.set(pair.slice(0, at), pair.slice(at + 1)); }
  const said = await answer.json();
  if (!answer.ok) throw new Error(`${method} ${path}: ${answer.status} ${JSON.stringify(said)}`);
  return said;
};
const today = new Date().toLocaleDateString("en-CA");
await call("POST", "/api/auth/login", { email: "amina@example.test", password: "made-up-family-only-1" });
const { book, updatedAt } = await call("GET", `/api/daily?today=${today}`);
const w = (id, name, kind, icon, color, currency, country, opening, more = {}) => ({ id, name, kind, icon, color, currency, country, opening, inNetWorth: false, archived: false, ...more });
book.wallets.push(
  w("lifeins", "Family Insurance Plan", "savings", "shield.fill", "#2C7FB8", "INR", "IN", 260000),
  w("giftus", "Gift Cards", "cash", "giftcard.fill", "#1F8F78", "USD", "US", 180),
  w("visa", "Travel Credit Card", "debt", "creditcard.fill", "#C2475A", "USD", "US", -640),
  w("carloan", "Car Loan", "debt", "car.fill", "#B8743F", "USD", "US", -9000),
  w("homeloan", "House Loan", "debt", "house.fill", "#8C6BB8", "INR", "IN", -900000),
  w("sentin", "Sent to India", "other", "paperplane.fill", "#3F8FCB", "USD", "US", 0),
);
book.entries.push({ id: "zk-sent", type: "transfer", amount: 1500, wallet: "checking", to: "sentin", category: "transfer", note: "Sent home", date: "2026-10-04" });
await call("PUT", "/api/daily", { expectedUpdatedAt: updatedAt, book, today });
console.log("zakat seeded");
