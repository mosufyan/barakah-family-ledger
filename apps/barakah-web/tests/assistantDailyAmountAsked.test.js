import { expect, it } from "vitest";
import { dayGiven, handleDailyRequest } from "../lib/assistant/daily.js";
import { DEFAULT_ASSISTANT_POLICY as policy } from "../lib/assistant/policy.js";
import { writeDailyBook } from "../lib/dailyBook.js";
import { sql } from "../lib/db.js";
import { freshBook } from "../src/daily/book.js";
import { addDays } from "../src/daily/day.js";

it("Daily takes a plain number as the answer to “How much was it?”", async () => {
  const member = { id: "how-much", role: "owner" };
  await sql(`insert into household_members (id, email, name, password_hash, role) values ($1, 'how-much@test.local', 'Owner', 'x', 'owner') on conflict (id) do nothing`, [member.id]);
  const today = dayGiven();
  const book = freshBook();
  book.wallets = [{ id: "bank", name: "Everyday bank", kind: "spending", currency: "USD", icon: "creditcard.fill", color: "#3D7A9A", opening: 1000, inNetWorth: true, archived: false }];
  await writeDailyBook({ memberId: member.id, book });
  const ask = (message, pending = "") => handleDailyRequest({ message, pending, place: "daily", today, ledger: {}, member, policy });
  for (const [first, answer, amount] of [
    ["add coffee to Daily", "45", 45], ["add coffee to Daily", "4.50 dollars", 4.5], ["add 10-15 dollars for coffee to Daily", "12", 12],
    ["add 20 dollars and 30 dollars for coffee to Daily", "50", 50], ["add 10 to 15 dollars for coffee to Daily yesterday", "150", 150],
  ]) {
    const asked = await ask(first);
    expect(asked.answer, first).toMatch(/^How much/);
    const got = await ask(answer, asked.pending);
    const entry = got.draft?.intent?.payload;
    expect(entry, `${first} / ${answer}: ${got.answer}`).toMatchObject({ amount, category: "coffee", date: /yesterday/.test(first) ? addDays(today, -1) : today });
    expect(entry.note).not.toMatch(/\d/);
  }
});
