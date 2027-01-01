/**
 * "We got a 5000 bonus, which goal should get it": money that came in, and a question about where it should go.
 * It is advice they want, so it is answered from their own figures here, never as a card and never by asking "rupees or dollars?".
 */
import { dailySums, moneyText } from "../../src/daily/book.js";
import { readDailyBook } from "../dailyBook.js";
import { amountsSaid } from "./amountSaid.js";
import { ratesFor } from "./dailyRates.js";
import { monthsOf } from "./dailyWords.js";
import { gateAssistantWrites } from "./ledgerWrite.js";
import { usualMonth } from "./usualMonth.js";
import { asksWhereItGoes } from "./whereItGoes.js";

const clean = (name) => String(name || "Other").replace(/[*"`\n[\]]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);

/** @returns {Promise<object | null>} */
export async function adviseWindfall({ message, ledger, member, policy, today }) {
  if (!member?.id || !asksWhereItGoes(message)) return null;
  const gate = gateAssistantWrites({ member, policy });
  if (!gate.ok || !gate.caps.ask) return null;
  const { book } = await readDailyBook(member.id), reply = (answer) => ({ answer, spoken: "Ideas for that money are on the screen. Nothing was added.", speak: answer.replace(/[*_]/g, ""), local: true, usedLlm: false });
  const nothing = "_Nothing was added. To write it down, say it without the question, such as “add 500 bonus”._";
  const order = ["Three months of spending kept ready, if you don't have that yet.", "A debt that charges you.", "The goal with the nearest date, or the one closest to done.", "Then long-term savings or investments."];
  if (!book?.wallets.length) return reply(`A good order for money that comes in:\n${order.map((x, i) => `${i + 1}. ${x}`).join("\n")}\n\nAdd your wallets and goals in Daily, and I can work it out with your own figures.`);
  const sums = dailySums(book, await ratesFor(book, ledger, today, true), today), unit = sums.currency, held = sums.balances(), convert = (n, from, to) => sums.convert(n, from, to);
  const show = (n) => moneyText(unit, Math.round(n * 100) / 100).replace(/[.,]00(?![\d.,])/, ""), open = book.wallets.filter((w) => !w.archived), has = (w) => sums.convert(held.get(w.id) || 0, w.currency, unit);
  const put = amountsSaid(message, unit, convert).filter((x) => x.amount > 0), n = put.length === 1 ? put[0].amount : 0;
  const ready = open.filter((w) => ["spending", "cash", "savings"].includes(w.kind)).reduce((a, w) => a + has(w), 0), { out } = usualMonth({ ...monthsOf(sums), today, single: true });
  const debts = open.filter((w) => w.kind === "debt" && has(w) < -0.004), goals = open.filter((w) => w.goal > 0).map((w) => ({ name: clean(w.name), more: sums.convert(w.goal, w.currency, unit) - has(w) })).filter((x) => x.more > 0.004).sort((a, b) => a.more - b.more);
  const after = (more) => (n ? (n >= more ? `. ${show(n)} would finish it` : `. ${show(n)} would leave ${show(more - n)}`) : "");
  const lines = [
    out > 0 && (ready >= out * 3 ? `**Money kept ready:** ${show(ready)}, about ${(ready / out).toFixed(1)} months of spending, so this part is done.` : `**Money kept ready:** ${show(Math.max(0, ready))} now. Three months of spending is ${show(out * 3)}, so ${show(out * 3 - Math.max(0, ready))} is to go.`),
    debts.length && `**Debts:** ${debts.map((w) => `${clean(w.name)}, ${show(-has(w))}`).join("; ")}. One that charges you is often worth clearing first.`,
    ...goals.slice(0, 5).map((g) => `**${g.name}:** ${show(g.more)} to go${after(g.more)}.`),
  ].filter(Boolean);
  const first = goals[0] && `**${goals[0].name}** is the goal closest to done, with ${show(goals[0].more)} to go. If another has a date you must meet, that one comes first.`;
  return reply([first || "No goal in your Daily is waiting for money now.", lines.map((x) => `- ${x}`).join("\n"), nothing].filter(Boolean).join("\n\n"));
}
