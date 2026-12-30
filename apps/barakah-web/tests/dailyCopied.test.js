import { describe, expect, it } from "vitest";
import { copiedBefore, copyId } from "../src/daily/copied.js";
import { dailySums, freshBook, sendAsks } from "../src/daily/book.js";
import { applyDailySend, planDailySends } from "../src/daily/send.js";
import { listFor } from "../src/homes.js";
import { normalizeYear } from "../src/model.js";

const today = "2026-12-21";
const line = (id, label, amount, category) => ({ id, label, amount, category, createdAt: "2025-03-01T10:00:00.000Z" });
function ledger() {
  const y25 = normalizeYear({}, "2025");
  y25.items = [line("c", "School", 90000.5, "education"), line("d", "Lunch", 1000, "restaurants"), line("e", "Books", 400, "education")];
  y25.income = [line("a", "Rent from flat", 120000, "rent-income")];
  return { years: { 2025: y25 }, customCategories: { expense: [], income: [], invest: [], fixed: [], zakat: [] }, audit: [] };
}
/** A Daily that already holds two of the typed expenses, copied in by an earlier version. */
function book() {
  const b = freshBook();
  b.wallets.push({ id: "in-main", name: "Rupees main", kind: "spending", icon: "creditcard.fill", color: "#3D7A9A", currency: "INR", country: "IN", opening: 0, inNetWorth: true, archived: false });
  const entry = (from, category, amount) => ({ id: copyId(2025, "IN", "expense", from), type: "expense", wallet: "in-main", category, amount, note: "", date: "2025-12-31" });
  b.entries.push(entry("c", "education", 90000.5), entry("d", "restaurant", 1000));
  return b;
}

describe("entries copied into Daily before", () => {
  it("are found by the id they were given, and nothing else is", () => {
    expect(copiedBefore(ledger(), book().entries.map((x) => x.id), "IN", 2025).sort()).toEqual(["c", "d"]);
    expect(copiedBefore(ledger(), [], "IN", 2025)).toEqual([]);
    expect(copiedBefore(ledger(), book().entries.map((x) => x.id), "IN", 2024)).toEqual([]);
    expect(copiedBefore(ledger(), book().entries.map((x) => x.id), "US", 2025)).toEqual([]);
  });

  it("are replaced by a send, so the same money is not counted twice", () => {
    const [state, daily] = [ledger(), book()];
    const spent = () => listFor(state.years[2025], "IN", "expense").reduce((sum, x) => sum + x.amount, 0);
    const replace = copiedBefore(state, daily.entries.map((x) => x.id), "IN", 2025);
    const asks = sendAsks(dailySums(daily, { INR: 92 }, today), "IN", 2025).map((ask) => ({ ...ask, member: "m1", owner: true, replace }));
    expect(planDailySends(state, asks).ok).not.toBe(false);
    expect(applyDailySend(state, { asks }).ok).toBe(true);
    // The two copied ones were replaced by Daily's; the typed one Daily never had stays.
    expect(spent()).toBe(90000.5 + 1000 + 400);
    expect(state.years[2025].items.map((x) => x.id).filter((id) => ["c", "d"].includes(id))).toEqual([]);
    expect(state.years[2025].items.some((x) => x.id === "e")).toBe(true);
  });
});
