import { randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { PUT as SAVE_DAILY } from "../api/daily.js";
import { GET, POST } from "../api/receipts.js";
import { createSession } from "../lib/auth.js";
import { sql, withHousehold } from "../lib/db.js";
import { JSON_BODY_MAX_LEDGER_BYTES } from "../lib/http.js";
import { checkReceipt, cleanName, keepReceiptsOf, kindOf, RECEIPT_MAX_BODY, RECEIPT_MAX_BYTES, RECEIPTS_PER_ENTRY } from "../lib/receipts.js";
import { protectAll } from "../lib/vault.js";

const ORIGIN = "http://localhost";
const cookies = {};
const headers = (who, more = {}) => ({ origin: ORIGIN, host: "localhost", "content-type": "application/json", cookie: cookies[who] || "", "x-real-ip": randomBytes(4).toString("hex"), ...more });
const get = async (who, query = "") => {
  const res = await GET(new Request(`${ORIGIN}/api/receipts${query}`, { headers: headers(who) }));
  return { status: res.status, ...(await res.json()) };
};
const post = async (who, body, more = {}) => {
  const res = await POST(new Request(`${ORIGIN}/api/receipts`, { method: "POST", headers: headers(who, more), body: JSON.stringify(body) }));
  return { status: res.status, ...(await res.json()) };
};

const book = (entries) => ({
  version: 1,
  wallets: [{ id: "w1", name: "Checking", kind: "spending", icon: "creditcard.fill", color: "#3D7A9A", currency: "USD", opening: 0, inNetWorth: true, archived: false }],
  groups: [{ id: "giving", name: "Giving", color: "#5F9A46", type: "expense" }],
  categories: [{ id: "charity", name: "Charity", group: "giving", icon: "heart.fill" }],
  entries: entries.map((id) => ({ id, type: "expense", amount: 50, wallet: "w1", category: "charity", note: "Masjid", date: "2026-12-20" })),
  bills: [],
  budget: { startDay: 1, other: true, savings: false, debt: false, plain: true, hidden: [], order: [], sections: [] },
  settings: { currency: "USD", overviewColor: "#145C5F", budgetColor: "#145C5F", walletsColor: "#145C5F", decimals: true, roundTotals: true, expenseCategory: "charity", incomeCategory: "charity", transferCategory: "charity" },
});
const saveDaily = async (who, entries, base = null) => {
  const res = await SAVE_DAILY(new Request(`${ORIGIN}/api/daily`, { method: "PUT", headers: headers(who), body: JSON.stringify({ book: book(entries), expectedUpdatedAt: base }) }));
  return res.json();
};

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), randomBytes(64)]);
const PDF = Buffer.concat([Buffer.from("%PDF-1.7\n"), randomBytes(64)]);
const file = (bytes, more = {}) => ({ entry: "gift1", name: "Masjid receipt.png", data: bytes.toString("base64"), ...more });

beforeEach(async () => {
  await sql(`delete from household_members`);
  await sql(`delete from rate_limit_buckets`);
  for (const [who, role] of [["owner", "owner"], ["viewer", "viewer"]]) {
    await sql(`insert into household_members (id, email, name, password_hash, role, totp_enabled_at) values ($1, $2, $3, 'x', $4, now())`, [`r-${who}`, `${who}@test.local`, who, role]);
    cookies[who] = (await createSession(`r-${who}`)).cookie.split(";")[0];
  }
});

describe("what a receipt may be", () => {
  it("knows a file by its first bytes, and refuses everything else", () => {
    expect(kindOf(PNG)).toBe("image/png");
    expect(kindOf(PDF)).toBe("application/pdf");
    expect(kindOf(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2]))).toBe("image/jpeg");
    expect(kindOf(Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBPVP8 ")]))).toBe("image/webp");
    for (const bad of ['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', "<!doctype html><script>x</script>", "GIF89a....", "MZ\x90\x00"]) {
      expect(kindOf(Buffer.from(bad))).toBe("");
      expect(checkReceipt(file(Buffer.from(bad))).problem).toMatch(/photo|PDF/);
    }
  });

  it("fits the largest receipt inside what the server accepts at all", () => {
    // Base64 makes a file about a third larger; the server refuses any request over its cap first.
    expect(RECEIPT_MAX_BODY + 1024).toBeLessThanOrEqual(JSON_BODY_MAX_LEDGER_BYTES);
    expect(Math.ceil(RECEIPT_MAX_BYTES / 3) * 4 + 1024).toBeLessThanOrEqual(RECEIPT_MAX_BODY);
  });

  it("refuses a file over the limit, a bad transaction id and broken data", () => {
    const big = Buffer.concat([PNG, Buffer.alloc(RECEIPT_MAX_BYTES)]);
    expect(checkReceipt(file(big))).toMatchObject({ status: 413 });
    for (const entry of ["", "../x", "a b", "x".repeat(65), 5]) expect(checkReceipt(file(PNG, { entry })).problem).toMatch(/transaction/);
    expect(checkReceipt({ entry: "gift1", data: "not base64!" }).problem).toMatch(/not valid/);
  });

  it("keeps only a plain name", () => {
    expect(cleanName("../../etc/passwd")).toBe("....etcpasswd");
    expect(cleanName("a\u0000b\nc")).toBe("abc");
    expect(cleanName("   ")).toBe("Receipt");
    expect(cleanName("x".repeat(200))).toHaveLength(80);
  });
});

describe("receipts on the member's own Daily", () => {
  it("needs a sign-in, and a same-site request to add or remove", async () => {
    expect((await get("nobody", "?entry=gift1")).status).toBe(401);
    expect((await post("nobody", file(PNG))).status).toBe(401);
    expect((await post("owner", file(PNG), { origin: "https://evil.test" })).status).toBe(403);
  });

  it("adds only to a transaction already saved, then lists, opens and removes it", async () => {
    expect((await post("owner", file(PNG))).status).toBe(404);
    await saveDaily("owner", ["gift1"]);
    const added = await post("owner", file(PNG));
    expect(added).toMatchObject({ status: 201, receipt: { name: "Masjid receipt.png", kind: "image/png", size: PNG.length } });
    expect((await get("owner", "?entry=gift1")).receipts).toEqual([expect.objectContaining({ id: added.receipt.id, name: "Masjid receipt.png" })]);
    expect((await get("owner")).counts).toEqual({ gift1: 1 });
    const opened = await get("owner", `?id=${added.receipt.id}`);
    expect(Buffer.from(opened.data, "base64").equals(PNG)).toBe(true);
    expect(opened.kind).toBe("image/png");
    expect((await post("owner", { action: "remove", id: added.receipt.id })).status).toBe(200);
    expect((await get("owner", `?id=${added.receipt.id}`)).status).toBe(404);
  });

  it("stores the file and its name sealed, never readable in the database", async () => {
    await saveDaily("owner", ["gift1"]);
    await post("owner", file(PDF, { name: "Zakat foundation 2026.pdf" }));
    const [row] = await sql(`select body::text as body from daily_receipts`);
    expect(row.body).not.toContain(PDF.toString("base64").slice(0, 40));
    expect(row.body).not.toContain("Zakat foundation");
    expect(JSON.parse(row.body)).toMatchObject({ pq: 1 });
  });

  it("is never reached by anyone else, even with the receipt's id", async () => {
    await saveDaily("owner", ["gift1"]);
    const { receipt } = await post("owner", file(PNG));
    await saveDaily("viewer", ["gift1"]);
    expect((await get("viewer", `?id=${receipt.id}`)).status).toBe(404);
    expect((await get("viewer", "?entry=gift1")).receipts).toEqual([]);
    expect((await post("viewer", { action: "remove", id: receipt.id })).status).toBe(404);
    expect((await get("owner", `?id=${receipt.id}`)).status).toBe(200);
  });

  it("allows a few per transaction", async () => {
    await saveDaily("owner", ["gift1"]);
    for (let i = 0; i < RECEIPTS_PER_ENTRY; i++) expect((await post("owner", file(Buffer.concat([PNG, Buffer.from([i])])))).status).toBe(201);
    expect((await post("owner", file(PNG))).status).toBe(409);
  });

  it("goes when its transaction is deleted from Daily", async () => {
    const first = await saveDaily("owner", ["gift1", "gift2"]);
    await post("owner", file(PNG));
    await post("owner", file(PNG, { entry: "gift2" }));
    await saveDaily("owner", ["gift2"], first.updatedAt);
    expect((await get("owner")).counts).toEqual({ gift2: 1 });
  });

  it("is sealed again with everything else when the keys are renewed", async () => {
    await saveDaily("owner", ["gift1"]);
    const { receipt } = await post("owner", file(PNG));
    await protectAll();
    const opened = await get("owner", `?id=${receipt.id}`);
    expect(Buffer.from(opened.data, "base64").equals(PNG)).toBe(true);
  });
});

it("keeps a receipt added on another device just after an older save", async () => {
  const first = await saveDaily("owner", ["gift1"]);
  await sql(`select pg_sleep(0.01)`);
  // The other device saves a new transaction and its receipt before the older save has cleaned up.
  await saveDaily("owner", ["gift1", "gift2"], first.updatedAt);
  await sql(`select pg_sleep(0.01)`);
  expect((await post("owner", file(PNG, { entry: "gift2" }))).status).toBe(201);
  const [{ household_id: home, id }] = await sql(`select household_id, id from household_members where role = 'owner'`);
  await withHousehold(home, () => keepReceiptsOf(id, book(["gift1"]), first.updatedAt));
  expect((await get("owner", "?entry=gift2")).receipts).toHaveLength(1);
});
