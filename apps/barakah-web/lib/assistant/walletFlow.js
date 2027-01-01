/** What came into a wallet and what went out of it: money earned, spent, and moved from or to their other wallets. */
import { dayName } from "./formTime.js";

const clean = (t) => String(t || "").replace(/["`\n[\]*_]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
/**
 * Every wallet asked about, in its own money.
 * @param {object} c the question being answered: see Asked in formAnswer.js
 * @param {object[]} found the wallets it names
 * @param {{ start: string, end: string, name: string }} period
 * @param {"both" | "in" | "out"} way
 */
export function walletFlow(c, found, period, way) {
  const { sums, book, everyWallet } = c.figures, name = (id) => clean(everyWallet.find((w) => w.id === id)?.name) || "another wallet";
  const category = (id) => clean(book.categories.find((x) => x.id === id)?.name);
  return [...new Set(found.flatMap((m) => m.wallets || []))].map((w) => {
    const money = (n) => c.money(n, w.currency), rows = [];
    for (const e of book.entries) {
      if (!sums.hasCounted(e) || e.date < period.start || e.date > period.end) continue;
      if (e.wallet === w.id) rows.push({ e, n: e.type === "income" ? e.amount : -e.amount, what: e.type === "transfer" ? `to ${name(e.to)}` : category(e.category) });
      if (e.type === "transfer" && e.to === w.id) rows.push({ e, n: sums.arrived(e), what: `from ${name(e.wallet)}` });
    }
    const list = rows.filter((r) => way === "both" || (way === "in" ? r.n > 0 : r.n < 0)).sort((a, b) => (a.e.date < b.e.date ? 1 : a.e.date > b.e.date ? -1 : 0)), total = (up) => rows.filter((r) => (up ? r.n > 0 : r.n < 0)).reduce((n, r) => n + Math.abs(r.n), 0);
    const head = c.head(clean(w.name), period), said = way === "in" ? `**${money(total(true))}** came in` : way === "out" ? `**${money(total(false))}** went out` : `**${money(total(true))}** came in and **${money(total(false))}** went out`;
    if (!list.length) return `${head}\n\nNothing ${way === "in" ? "came in" : way === "out" ? "went out" : "came in or went out"} in that time.`;
    return [head, "", `${said}, in ${list.length} ${list.length === 1 ? "transaction" : "transactions"}${list.length > 1 ? ", latest first" : ""}:`, ...list.slice(0, 10).map(({ e, n, what }) => { const title = clean(e.note) || what; return `- ${dayName(e.date)}: ${n > 0 ? "+" : "−"}${money(Math.abs(n))}, **${title}**${title === what || !what ? "" : `, ${what}`}`; }), list.length > 10 ? `- …and ${list.length - 10} more in Daily` : ""].filter((x, i) => x || i === 1).join("\n");
  }).join("\n\n");
}
