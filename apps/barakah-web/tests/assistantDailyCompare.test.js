/** Years and months side by side in Daily. These used to list the latest transactions instead. */
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { handleDailyRequest } from "../lib/assistant/daily.js";
import { readDaily } from "../lib/assistant/dailyWords.js";
import { DEFAULT_ASSISTANT_POLICY as policy } from "../lib/assistant/policy.js";
import { runRealtimeLedgerTool } from "../lib/assistant/voiceRealtime.js";
import { LEDGER } from "../e2e/household.js";
import { readDailyBook, writeDailyBook } from "../lib/dailyBook.js";
import { sql } from "../lib/db.js";
import { freshBook } from "../src/daily/book.js";

// The made-up household lives in December 2026, so the server's clock stands there too, whatever today is.
beforeAll(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-21T18:00:00Z") }); });
afterAll(() => { vi.useRealTimers(); });

const today = "2026-12-21";
let n = 0;
const entry = (date, amount, category, type = "expense") => ({ id: `e${++n}`, date, amount, category, note: "", type, wallet: "bank" });
function book(entries) {
  const made = freshBook();
  made.wallets = [{ id: "bank", name: "Everyday bank", kind: "spending", currency: "USD", icon: "creditcard.fill", color: "#3D7A9A", opening: 0, inNetWorth: true, archived: false }];
  made.entries = entries;
  return made;
}
const both = book([
  entry("2025-02-01", 4000, "salary", "income"), entry("2025-03-02", 900, "rent"), entry("2025-11-04", 40, "groceries"),
  entry("2026-12-01", 5200, "salary", "income"), entry("2026-11-05", 300, "groceries"), entry("2026-12-02", 1650, "rent"), entry("2026-12-19", 127, "groceries"),
  // Not yet: it is in no total "so far".
  entry("2026-12-30", 999, "groceries"),
]);
const ask = (message, of = both) => readDaily(message, { book: of, today, rate: 85 }).message;

it("compares years, however it is said", () => {
  for (const said of ["Compare the last two years", "compare the last 2 years", "compare the last couple of years", "Compare 2025 and 2026", "compare this year with last year", "How does this year compare to last year?", "how did I do year over year"]) {
    const answer = ask(said);
    expect(answer, said).toContain("- 2025: $4,000.00 earned, $940.00 spent, **$3,060.00** left");
    expect(answer, said).toContain("- 2026 so far: $5,200.00 earned, $2,077.00 spent, **$3,123.00** left");
    expect(answer, said).toContain("You spent $1,137.00 more in 2026 so far than in 2025.");
    expect(answer, said).toMatch(/```mermaid\nxychart-beta[\s\S]+x-axis \["2025", "2026"\][\s\S]+bar \[4000, 5200\]\n {2}line \[940, 2077\]/);
  }
});

it("compares one thing, or only what came in or went out", () => {
  for (const said of ["Compare groceries over the last two years", "What did I spend on groceries in 2025 vs 2026"]) expect(ask(said), said).toContain("- 2025: **$40.00**\n- 2026 so far: **$427.00**");
  expect(ask("2025 vs 2026 income")).toContain("You earned $1,200.00 more in 2026 so far than in 2025.");
  expect(ask("year by year spending")).toContain("- 2025: **$940.00**\n- 2026 so far: **$2,077.00**");
});

it("says yes or no to the question that was asked", () => {
  for (const [said, word] of [
    ["Did I spend more this year than last year?", "Yes"], ["Did I spend less this year than last year?", "No"], ["Did I spend more last year than this year?", "No"],
    ["Did I earn less this year than last year?", "No"], ["is my spending higher than last month?", "Yes"], ["Did I spend more in December than November?", "Yes"], ["Did I spend more in November than December?", "No"],
  ]) expect(ask(said), said).toMatch(new RegExp(`^${word}\\. `));
});

it("compares months, each in the year that was said", () => {
  for (const said of ["compare the last two months", "compare this month with last month"]) expect(ask(said), said).toMatch(/November 2026: .*\$300\.00 spent[\s\S]*December 2026 so far: .*\$1,777\.00 spent/);
  expect(ask("compare November 2025 and November 2026").split("\n\n")[0]).toBe("You spent **$40.00** in November 2025 and **$300.00** in November 2026: $260.00 more in November 2026.");
  expect(ask("compare November 2025 and December 2026")).toContain("**$40.00** in November 2025");
  expect(ask("compare February and March 2025")).toContain("**$900.00** in March 2025");
});

it("counts in words", () => {
  expect(ask("how much did I spend in the last two years")).toContain("You spent **$3,017.00** in Daily in the last 2 years.");
  // The last two months are the finished ones, October and November. December is still running.
  expect(ask("how much did I spend in the last two months")).toContain("You spent **$300.00** in Daily in the last 2 months.");
  expect(ask("show my last two transactions").match(/^- /gm)).toHaveLength(2);
});

it("says what is missing, and leaves years it does not have to Family", async () => {
  const from2026 = book([entry("2026-02-03", 14.5, "groceries")]);
  expect(ask("compare the last two years", from2026)).toMatch(/^There is nothing in your Daily for 2025 to compare with:\n- 2026 so far: /);
  const member = { id: "compares", role: "owner" };
  await sql(`insert into household_members (id, email, name, password_hash, role) values ($1, 'compares@test.local', 'Owner', 'x', 'owner') on conflict (id) do nothing`, [member.id]);
  const asked = (message, place = "") => handleDailyRequest({ message, place, today, ledger: LEDGER, member, policy });
  const live = async (question) => (await runRealtimeLedgerTool({ toolName: "ledger_read", args: { question }, today, ledger: LEDGER, members: [member], member, policy, llmQuotaAvailable: false })).caption;

  await writeDailyBook({ memberId: member.id, book: from2026 });
  // Null: Family answers it, with both years and its chart. It used to be a list of the latest transactions.
  expect(await asked("Compare the last two years", "daily")).toBeNull();
  expect(await live("Compare the last two years")).toMatch(/Year-by-year snapshot \*\*2025–2026\*\*[\s\S]+```mermaid/);
  expect((await asked("Did I spend more this year than last year?", "daily")).answer).toMatch(/^There is nothing in your Daily for 2025[\s\S]+\*\*For your whole family\*\*\nYes\. /);
  // Asked for by name, it stays with Daily.
  expect((await asked("Compare the last two years in Daily")).answer).toMatch(/^There is nothing in your Daily for 2025/);

  await writeDailyBook({ memberId: member.id, book: both, baseUpdatedAt: (await readDailyBook(member.id)).updatedAt });
  expect((await asked("Compare the last two years", "daily")).answer).toContain("- 2025: $4,000.00 earned");
  expect((await asked("Compare my spending over the last two years")).answer).toContain("- 2025: **$940.00**");
  // Nobody said whose, and Daily is not open: the family's.
  expect(await live("Compare the last two years")).toContain("Year-by-year snapshot");
});
