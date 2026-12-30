import { randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { POST } from "../api/auth/confirm.js";
import { createSession, hashPassword } from "../lib/auth.js";
import { sql } from "../lib/db.js";
import { freshBook } from "../src/daily/book.js";
import { importInto, readImport } from "../src/daily/table.js";

const SAMPLE = "Date,Type,Amount,Currency,Category,Wallet,To wallet,Note\n2026-03-01,Income,5000,USD,Salary,Checking,,March pay\n2026-03-02,Expense,42.50,USD,Groceries,Checking,,Weekly shop\n2026-03-05,Transfer,500,USD,Transfer,Checking,Savings,To savings\n";

describe("proving it is you before removing an import", () => {
  let cookie = "";
  beforeEach(async () => {
    for (const table of ["household_members", "rate_limit_buckets"]) await sql(`delete from ${table}`);
    await sql(`insert into household_members (id, email, name, password_hash, role) values ('c1', 'c1@test.local', 'Sam', $1, 'owner')`, [hashPassword("long-test-password")]);
    cookie = (await createSession("c1")).cookie.split(";")[0];
  });
  const ask = (body, who = cookie, ip = randomBytes(4).toString("hex")) => POST(new Request("http://localhost/api/auth/confirm", {
    method: "POST", body: JSON.stringify(body),
    headers: { origin: "http://localhost", host: "localhost", "content-type": "application/json", cookie: who, "x-real-ip": ip },
  }));

  it("says yes only to the right password", async () => {
    expect((await ask({ password: "wrong-password" })).status).toBe(401);
    expect(await (await ask({ password: "long-test-password" })).json()).toEqual({ ok: true });
  });

  it("refuses someone who is not signed in", async () => {
    expect((await ask({ password: "long-test-password" }, "")).status).toBe(401);
  });

  it("stops guessing after a few tries", async () => {
    const tries = [];
    for (let i = 0; i < 9; i += 1) tries.push((await ask({ password: `guess-${i}` }, cookie, "203.0.113.9")).status);
    expect(tries.at(-1)).toBe(429);
  });
});

describe("the sample import file", () => {
  it("imports cleanly: income, an expense and a transfer", () => {
    const out = importInto(readImport(SAMPLE), freshBook());
    expect(out.added).toBe(3);
    expect(out.book.entries.map((e) => e.type).sort()).toEqual(["expense", "income", "transfer"]);
  });
});
