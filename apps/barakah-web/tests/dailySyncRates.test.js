import { randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Each server copy may fetch its own live rate; two loads can see slightly different numbers.
const live = vi.hoisted(() => ({ rates: { INR: 85.1 } }));
vi.mock("../lib/rates.js", async (real) => ({ ...(await real()), liveRates: async () => live.rates }));

const { LEDGER } = await import("../e2e/household.js");
const { GET, PUT } = await import("../api/daily.js");
const { createSession } = await import("../lib/auth.js");
const { sql } = await import("../lib/db.js");
const { readLedgerRow, writeLedger } = await import("../lib/ledgerStore.js");
const { freshBook } = await import("../src/daily/book.js");
const { normalizeState } = await import("../src/model.js");

const YEAR = new Date().getUTCFullYear();
const day = `${YEAR}-01-01`;
const cookies = {};
const head = (who) => ({ origin: "http://localhost", host: "localhost", "content-type": "application/json", cookie: cookies[who], "x-real-ip": randomBytes(4).toString("hex") });
const put = async (book) => (await PUT(new Request("http://localhost/api/daily", { method: "PUT", headers: head("owner"), body: JSON.stringify({ book, expectedUpdatedAt: null }) }))).json();
const get = async () => (await GET(new Request(`http://localhost/api/daily?today=${YEAR}-06-01`, { headers: head("owner") }))).json();

function mixedBook() {
  const book = freshBook();
  const w = (id, currency, country) => ({ id, name: id, kind: "spending", icon: "creditcard.fill", color: "#3D7A9A", currency, country, opening: 0, inNetWorth: true, archived: false });
  // A dollar card used in India: its amounts are converted with the live rate.
  book.wallets = [w("bank", "USD", "US"), w("rupees", "INR", "IN"), w("card", "USD", "IN")];
  book.entries = [
    { id: "a", type: "income", amount: 5000, wallet: "bank", category: "salary", note: "", date: day },
    { id: "b", type: "expense", amount: 123.45, wallet: "card", category: "groceries", note: "", date: day },
    { id: "c", type: "expense", amount: 900, wallet: "rupees", category: "groceries", note: "", date: day },
  ];
  return book;
}

describe("loading Daily with a mixed-currency wallet", () => {
  beforeEach(async () => {
    for (const table of ["household_members", "rate_limit_buckets", "daily_books"]) await sql(`delete from ${table}`);
    await sql(`insert into household_ledger (id, payload) values (1, '{}'::jsonb) on conflict (id) do nothing`);
    await sql(`insert into household_members (id, email, name, password_hash, role, totp_enabled_at) values ('r-owner', 'owner@test.local', 'owner', 'x', 'owner', now())`);
    cookies.owner = (await createSession("r-owner")).cookie.split(";")[0];
    const state = normalizeState(structuredClone(LEDGER));
    const year = state.years[state.activeYear];
    state.years = { [YEAR]: { ...year, id: String(YEAR), label: String(YEAR), items: [], income: [], usaItems: [], usaIncome: [], usaInvestItems: [], indiaInvestItems: [], usaFixed: [], indiaFixed: [] } };
    state.activeYear = String(YEAR);
    await writeLedger({ ledger: state, memberId: "r-owner" });
    live.rates = { INR: 85.1 };
  });

  it("does not rewrite Family on a plain reload", async () => {
    const first = await put(mixedBook());
    expect(first, JSON.stringify(first)).toMatchObject({ ok: true });
    const saved = (await readLedgerRow()).updated_at;
    expect((await get()).barakah).toBeUndefined();
    expect((await readLedgerRow()).updated_at).toEqual(saved);
  });

  it("does not rewrite Family when another server copy sees a slightly different live rate the same day", async () => {
    expect((await put(mixedBook())).ok).toBe(true);
    const saved = (await readLedgerRow()).updated_at;
    live.rates = { INR: 85.37 };
    expect((await get()).barakah).toBeUndefined();
    live.rates = { INR: 84.96 };
    expect((await get()).barakah).toBeUndefined();
    expect((await readLedgerRow()).updated_at).toEqual(saved);
  });
});
